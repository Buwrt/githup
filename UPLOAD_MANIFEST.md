# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-26（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 224 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.21.apk`（本体，1.3MB）+ `apk/githup-v1.2.21.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.21.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.21` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.21` / `versionCode 1002021` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`b7728e93f95eb840cb22b73c6b453c40aa9c61efa54a1d1ffe009cfce22e50a5`
- APK 大小：`1444215` B
- 源码指纹 `src_sha256`：`b829cd0a1a5589c91d69a5046d8d7519a5274944bab5f9d6f495af60111517e0`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**「为 X 搜索仓库」改后端仓库目录 + 修应用库卡顿（第 23 节）**

### 需求

他问的是「后端仓库目录」，我问的是「识别接口 + GitHub 按名字搜」，
两条路根本不是一回事；要跟 GitApps 一样，并修好应用库特别卡。

### 改法

- `js/lib-match.js`：新增目录层 `catalogSearch(query, offset)`，
  `GET https://api.github-store.org/v1/search?q=&platform=android&limit=30&offset=0`；
  `parseBackendRepo` 对齐上游 `_parseBackendRepo`（fullName / owner.avatarUrl /
  stargazersCount / downloadCount / latestReleaseTag / language / hasInstallersAndroid）；
  `catalogCandidates` 把目录项套进原有本地算分，`linkCatalog` 点选即关联；
  目录不可达才 `githubSearchPage` 降级并合并名称精确命中；
- `js/page-library.js`：弹层初始与搜索框改走 `doCatalog()`，状态行
  「找到 N 个仓库，点选即关联 · backend」，卡片显示头像/★/↓/tag/语言/可信度；
  「重新识别」才走 external-match 匿名裁决，两条路不再混；
- `AppLibrary.java`：scan() 回到轻量字段，新增 `scanFeatures(pkgsJson)`
  只对 ≤25 个目标包名算签名指纹/installerKind/manifestHint/lastUpdateTime；
- `JsBridge.java`：新增 `libScanLite()` / `libScanFeatures()`；
- `lib-match.js` 的 autoRun 用 libScanLite + `setTimeout(0)` 首帧后执行，
  recognize 每批先 `withFeatures(batch)` 补特征，10 分钟节流不变；
- `css/miuix.css` 第 23 节、`i18n-strings.js` 3 条词条。

### 主体与整体算法

下载换道、SHA 与 guard 校验、静默更新比对、版本号裁决、日志清理、
Release 窗口与多信号裁决、TAB_KEYS / 路由 / 台账字段全部不变；
第 16/17/18/19/20/21/22 节能力、默认 5 关 12 开、页签横向滚动、
凸起跟手拖拽、代码字号、附件上传入口全部保留。

### 性能

规则 343 → 351，全站 1041 条；guard 42 条；不新增 `backdrop-filter`、渐变；
进页面不再同步全量算指纹，指纹按批 ≤25 个取。

### 验证

目录层 38 项（中文「云析」命中 37 个仓库、字段解析、降级精确命中、点选即关联、
轻量扫描与按需特征）、弹层交互 13 项、第 18 节 26 项 computed-style 回归、
Chromium 浅/深目录卡片冒烟全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
