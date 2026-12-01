#!/bin/sh
# Hypriv 发布包签名校验（只读、防御性）
#
# 用法：
#   sh signing/verify-apk-signature.sh <path-to-apk>
#
# 用 apksigner（优先）或 keytool 读出 APK 签名证书的 SHA-256，
# 与 signing/hypriv-release-fingerprints.txt 里的指纹比对。
#   exit 0 = 由这把固定自签证书签名
#   exit 2 = 指纹不一致 / 未签名 / 工具缺失 / 参数错误
#
# 严格只读：不签名、不修改 APK、不写设备、不刷写、不联网。

set -u

APK="${1:-}"
DIR=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
FP_FILE="$DIR/hypriv-release-fingerprints.txt"

if [ -z "$APK" ] || [ ! -f "$APK" ]; then
    echo "用法: sh $0 <path-to-apk>" >&2
    exit 2
fi
if [ ! -f "$FP_FILE" ]; then
    echo "ERROR: 找不到指纹文件: $FP_FILE" >&2
    exit 2
fi

# 期望值：从指纹文件取 SHA-256，去冒号、转小写
EXPECT=$(grep -i "sha256 Fingerprint=" "$FP_FILE" | head -1 \
    | sed 's/.*=//' | tr -d ':\r\n ' | tr 'A-F' 'a-f')
if [ -z "$EXPECT" ]; then
    echo "ERROR: 无法从指纹文件解析 SHA-256" >&2
    exit 2
fi

ACTUAL=""
APKSIGNER=$(command -v apksigner 2>/dev/null || true)
PYTHON=$(command -v python3 2>/dev/null || true)
KEYTOOL=$(command -v keytool 2>/dev/null || true)

if [ -n "$APKSIGNER" ]; then
    LINE=$("$APKSIGNER" verify --print-certs "$APK" 2>/dev/null \
        | grep -i "certificate SHA-256 digest" | head -1)
    ACTUAL=$(printf '%s' "$LINE" | sed 's/.*digest: *//' \
        | tr -d ' \r\n' | tr 'A-F' 'a-f')
elif [ -n "$PYTHON" ] && [ -f "$DIR/verify_apk_cert.py" ]; then
    # 纯标准库解析 APK Signing Block v2/v3，无需 Android build-tools
    ACTUAL=$("$PYTHON" "$DIR/verify_apk_cert.py" "$APK" 2>/dev/null \
        | tr -d ' \r\n' | tr 'A-F' 'a-f')
elif [ -n "$KEYTOOL" ]; then
    # keytool -jarfile 只能读 v1 (JAR) 签名；v2/v3 包请用上面两种
    LINE=$("$KEYTOOL" -printcert -jarfile "$APK" 2>/dev/null \
        | grep -i "SHA256:" | head -1)
    ACTUAL=$(printf '%s' "$LINE" | sed 's/.*: *//' \
        | tr -d ':\r\n ' | tr 'A-F' 'a-f')
else
    echo "ERROR: 需要 apksigner、python3 或 keytool 之一" >&2
    exit 2
fi

if [ -z "$ACTUAL" ]; then
    echo "ERROR: 未能从 APK 读出签名证书 SHA-256（可能未签名或工具输出格式不同）" >&2
    exit 2
fi

echo "APK       : $APK"
echo "expected  : $EXPECT"
echo "actual    : $ACTUAL"

if [ "$ACTUAL" = "$EXPECT" ]; then
    echo "PASS: 该 APK 由 Hypriv 固定自签证书签名（RSA 3072，有效期至 2126-11-07）。"
    echo "注意：这只证明签名一致，不证明已获得 Root，也不提供官方背书。"
    exit 0
fi

echo "FAIL: 签名证书指纹不一致，可能不是本证书签发，或 APK 被重新签名。" >&2
exit 2
