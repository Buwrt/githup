# Hypriv 1.0.0 · 发布签名（公钥侧材料）

> 本文件夹 2026-12-01 新建，用于存放**可以公开**的签名证书材料。
> **私钥 keystore 与口令不在这里，也不应该进这个仓库。**

## 结论先说

`Buwrt/githup` 是 **Public** 仓库，而它自己的 `.gitignore` 已经写着：

> 签名密钥与口令：绝对不能进仓库，进了仓库等于把签名权送给所有人

所以本次只在 `signing/` 里放**公钥证书、指纹、签名摘要与校验脚本**。
`hypriv-release.jks` 和 `PASSWORD.txt` **没有、也不会**提交到本仓库。

原因不是流程麻烦：谁拿到这把私钥 + 口令，谁就能给
`com.huijui.sunext.edition` 签发同名更新包，Android 系统照样接受；
而且文件一旦进 Public 仓库的 git 历史，**删文件也收不回**，只能整把证书轮换。

## 私钥实际在哪

| 位置 | 内容 | 可见性 |
| --- | --- | --- |
| `Buwrt/HuiJuiSU-Next-Edition` → `signing/private/` | keystore + 口令 | **Private**（仅因该库已私有才入库） |
| GitHub Actions Secrets（4 个） | 同一把钥匙 | 仅 CI runner 内解码，用完销毁 |

那把是固定自签证书，CI 每次构建签名一致，Release 可覆盖更新。
主库说明里明确写着「不要把仓库转回 Public」——这条对 githup 同样适用。

## 本文件夹内容

| 文件 | 可公开 | 用途 |
| --- | --- | --- |
| `hypriv-release-cert.pem` | ✅ | 公钥证书（PEM），`keytool -exportcert` 产物 |
| `hypriv-release-fingerprints.txt` | ✅ | SHA-256 / SHA-1 指纹、Subject、有效期 |
| `RELEASE-SIGNATURE.txt` | ✅ | `apksigner verify --print-certs` 输出，只含 digest |
| `verify-apk-signature.sh` | ✅ | 校验某个 APK 是否由这把证书签名 |
| `verify_apk_cert.py` | ✅ | 无 build-tools 时，纯标准库只读解析 APK Signing Block v2/v3 取证书摘要 |
| `README.md` | ✅ | 本说明 |

## 证书信息

| 项 | 值 |
| --- | --- |
| 别名 | `hypriv-release` |
| 算法 | RSA 3072（PKCS12） |
| 有效期 | 2026-12-01 → 2126-11-07（36500 天） |
| SHA-256 | `77:FE:EE:28:7E:CF:4A:CA:05:BB:A4:F6:DE:76:0F:14:02:C1:36:1A:41:AB:D3:4A:5D:59:2C:30:C4:56:59:14` |
| SHA-1 | `23:14:BB:B7:1B:CE:B0:40:E0:0A:C9:50:F8:02:61:44:4D:B9:65:18` |

## 校验用法

```bash
sh signing/verify-apk-signature.sh Hypriv-1.0.0-arm64-release.apk
```

脚本用 `apksigner`（或退化为 `keytool`）读出 APK 签名证书的 SHA-256，
与本目录指纹文件比对：一致返回 0，不一致或无签名返回 2。
它只读 APK，不签名、不修改、不刷写。

## 如果确实要把私钥也放进这个库

需要先把 `Buwrt/githup` **转为 Private**，并确认没有公开 fork / 缓存副本，
然后由仓库所有者明确确认，我才会补推 `hypriv-release.jks` + `PASSWORD.txt`。
即便如此，更推荐的做法仍是：**私钥只留在私有库 + Actions Secrets，
公开库只保留这里的校验材料**——职责分开，风险最小。

> 这是自签证书，不是 Google Play / 官方分发签名；
> 它只保证「同一仓库每次构建签名一致」，不提供官方背书。
