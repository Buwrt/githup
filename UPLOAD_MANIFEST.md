# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-10（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 220 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.21.apk`（本体，1.3MB）+ `apk/githup-v1.2.21.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.21.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.21` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.21` / `versionCode 1002021` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`7cc427251996417353fa63700e386fb212732fc647b189924c55323d6a1afb0d`
- APK 大小：`1341615` B
- 源码指纹 `src_sha256`：`5a7bdc97734ef55da79f2756bc69c78ff45fc14dbe4983910f65a795ff12217c`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

下载通道「加速9」（界面名，MIRRORS 第 11 条 / 下标 10）换源：
`https://ghproxy.imciel.com/` → `https://github.akams.cn/`。
后者是免费的 URL 前缀型 GitHub 反向代理，多来源标注支持 Release / Raw /
Archive；本机出口对所有第三方代理返回 403，无法逐字节验证，因此如实
标为「未实测·待观察」，仍留在第二组候选，不置顶、不进已验证 10 条。
序号、通道名「加速9」、VERIFY_COUNT、换道逻辑、直连兜底全部不变。
tools/probe-channels.py 同步替换；CHANGELOG 里的历史实测记录保留作归档。

同时保留上一轮的「错误日志一天只留一份」与 Sync fork 状态条自动消失。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
