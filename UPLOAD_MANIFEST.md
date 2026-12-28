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
- APK SHA-256：`c1a3488147752f689973ead18855837c64109c3aafc2980364c44dd07cd43b2e`
- APK 大小：`1450455` B
- 源码指纹 `src_sha256`：`f2229d7d904a86e9f290ba701a2582fbc876ce52077535915255f9330a8e6b16`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**文件树图片改本地 data URI + 目录预取（第 25 节）**

### 需求

在 NIX769/githup-miuix 的 preview/ 目录点开 png，出现破图，打开瞬间看不了；
README 里的图却正常。要让文件树里的图片也能瞬间显示。

### 根因

文件页原来直接 `<img src="https://raw.githubusercontent.com/...">`；
该域名在国内常被解析到 127.0.0.1，WebView 自取必裂。Java ImageProxy 只在
磁盘缓存命中或需要令牌时接手，而文件树图片从未进过预热名单 → 必然放行。
README 的图能显示，是因为 md.js 会把它们换成本地 data URI。

### 改法

- `js/page-repo.js`：新增 `RepoImage` 模块（内存 LRU 12 张 / 6MB）；
  进目录延后 400ms、限量 8 张、单张 ≤2MB 低并发预取，
  按 `owner/repo@ref:path` 缓存，并同步 `NativeBridge.prefetchImages` 填磁盘缓存；
  图片行挂 `data-imgkey`，取回后换成 22px `.file-thumb` 缩略图；
  `showImageFile` 命中缓存零网络贴 data URI，未命中依次走
  `/contents` → `/git/blobs/{sha}` → `Native.httpB64`，
  全失败给中文错误卡 + 重试 + 用浏览器打开；点图看大图与保存同样用 data URI；
- `css/miuix.css` 第 25 节：`.repo-img` / `.repo-img-stage` / 加载态 / 错误态 / `.file-thumb`；
- `js/i18n-strings.js` 8 条英文词条。

### 主体与整体算法

下载 / 分享 / 编辑 / 路由 / 台账字段、下载换道、SHA 与 guard 校验、
静默更新比对、版本号裁决、日志清理、Release 窗口与多信号裁决全部不变；
第 16/17/18/19/20/21/22/23/24 节能力、后端仓库目录检索、卡顿修复、
应用库搜索手写保护全部保留。

### 性能

规则 357 → 366，全站 1056 条；guard 42 条；不新增 `backdrop-filter`、渐变；
预取延后且限量，不与首屏列表抢主线程。

### 验证

图片交互 29 项、搜索交互 37 项、第 18 节 26 项 computed-style 回归、
Chromium 浅/深图片页冒烟全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
