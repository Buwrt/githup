# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-20（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 220 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.21.apk`（本体，1.3MB）+ `apk/githup-v1.2.21.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.21.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.21` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.21` / `versionCode 1002021` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`bce6c954fde21b442c02fdf3391678c80124a99454bda4e0af8585acc73d8118`
- APK 大小：`1348191` B
- 源码指纹 `src_sha256`：`c62eea3e087e9b3a339c2b268c710fa8734cae4f8d20b2590ab5a47ddad0c2d2`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**应用库叠加 Release 窗口 + 多信号裁决**（口径参照
`komi-store/komi-store` 的 `InstalledAppsRepositoryImpl` / `GithubReleaseWindow` /
`UpdateVerdict` / `VersionMath`），不改表结构、不取消任何现有机制。
只动 `app/src/main/assets/web/js/page-library.js` 与
`app/src/main/java/com/hubmobile/app/AppLibrary.java` 两个文件。

为什么：FolkPatch 的 tag 是纯数字构建号（115478）、APK 的 versionName 是
短 commit hash（c458d7e1），两套体系 `codeOf` 都认不出来，旧链路
`vCode > curCode` 恒为 0 > 115477 → 永远报无更新；komi 靠 Release 窗口、
资产绑定与 published_at / digest / versionCode 多信号裁决能判出来。

叠加内容：
1. `/repos/{o}/{r}/releases?per_page=10`，按 published_at 降序；
   预发布双重判定（flag 或 tag 标记任一命中即算）。
2. 窗口内逐个解析可安装 APK，最新一版没包就回退到更旧的一版；
   附加身份闸，避免「只有一份 APK 就信它」把别的应用选进来。
3. 多信号裁决：tag / 构建号 / versionCode / published_at /
   releaseId / assetId / digest / skipped_tag；空窗口 = 拉取失败，
   保留旧状态并回落原来的 `/releases/latest`。
4. `libSetLatest` 多带一个可选 `windowNewer`（旧版无此字段默认 false）；
   `vCode` 增加构建号兜底；短 commit hash 不再被当成身份词。

不取消：台账、`/releases/latest`、存储匹配优先、codeOf / pickAsset、
变体 / ABI / 正则 / 跳过此版 / 忽略更新、`libUpdateCount` 角标全部保留。

保留上一轮的「设备码登录做完整」「加速9 换源 github.akams.cn」
「错误日志一天只留一份」与 Sync fork 状态条自动消失。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
