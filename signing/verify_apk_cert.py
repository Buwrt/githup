#!/usr/bin/env python3
"""从 APK Signing Block 读出签名证书 DER 并算 SHA-256（只读、纯标准库）

用途：在没有 Android build-tools / apksigner 的环境里，也能核对
「某个 APK 是否由 Hypriv 固定自签证书签名」。

只读：不签名、不修改 APK、不写设备、不联网、不刷写。
支持 APK Signature Scheme v2 / v3 / v3.1 的 signer certificates；
若只有 v1 (JAR) 签名，会明确报错并提示用 keytool / apksigner。

用法：
  python3 signing/verify_apk_cert.py <path-to-apk>
输出：单行 64 位小写 hex（证书 SHA-256），失败 exit=2。
"""
from __future__ import annotations

import hashlib
import struct
import sys

MAGIC = b"APK Sig Block 42"
V2_ID = 0x7109871A
V3_ID = 0xF05368C0
V31_ID = 0x1B93AD61


def u32(b: bytes, o: int) -> tuple[int, int]:
    if o + 4 > len(b):
        raise ValueError("u32 越界")
    return struct.unpack_from("<I", b, o)[0], o + 4


def u64(b: bytes, o: int) -> tuple[int, int]:
    if o + 8 > len(b):
        raise ValueError("u64 越界")
    return struct.unpack_from("<Q", b, o)[0], o + 8


def lp(b: bytes, o: int) -> tuple[bytes, int]:
    """读一个 u32 长度前缀的块"""
    n, o = u32(b, o)
    if n > len(b) - o:
        raise ValueError("长度前缀越界")
    return b[o:o + n], o + n


def first_cert_from_signer_block(value: bytes) -> bytes | None:
    """v2/v3 signer block: sequence of signers -> signed_data -> certificates[0]"""
    try:
        seq, _ = lp(value, 0)          # signers sequence
        signer, _ = lp(seq, 0)         # first signer
        signed_data, _ = lp(signer, 0)  # signed data
        off = 0
        _digests, off = lp(signed_data, off)
        certs, off = lp(signed_data, off)
        c_off = 0
        cert, c_off = lp(certs, c_off)
        return cert
    except (ValueError, struct.error):
        return None


def extract(path: str) -> str:
    with open(path, "rb") as f:
        data = f.read()

    eocd = data.rfind(b"PK\x05\x06")
    if eocd < 0:
        raise ValueError("不是有效 ZIP/APK：找不到 EOCD")
    cd_off = struct.unpack_from("<I", data, eocd + 16)[0]

    foot = cd_off - 24
    if foot < 0 or data[foot + 8:foot + 24] != MAGIC:
        raise ValueError("未找到 APK Signing Block（可能只有 v1 JAR 签名）")
    block_size, _ = u64(data, foot)
    block_start = cd_off - block_size - 8
    if block_start < 8:
        raise ValueError("Signing Block 偏移异常")

    pairs_end = foot
    off = block_start + 8
    ids = []
    while off + 8 <= pairs_end:
        plen, pstart = u64(data, off)
        pid = struct.unpack_from("<I", data, pstart)[0] if pstart + 4 <= len(data) else None
        ids.append(pid)
        val_start = pstart + 4
        val_end = off + 8 + plen
        if pid in (V2_ID, V3_ID, V31_ID):
            cert = first_cert_from_signer_block(data[val_start:val_end])
            if cert:
                return hashlib.sha256(cert).hexdigest()
        off = val_end

    raise ValueError(
        f"Signing Block 中未解析出证书；pairs ids={[hex(i) for i in ids if i]}"
    )


def main() -> int:
    if len(sys.argv) != 2:
        print("用法: python3 verify_apk_cert.py <path-to-apk>", file=sys.stderr)
        return 2
    try:
        print(extract(sys.argv[1]))
        return 0
    except Exception as e:
        print(f"ERROR: {e}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    sys.exit(main())
