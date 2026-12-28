# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-26（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 223 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.21.apk`（本体，1.3MB）+ `apk/githup-v1.2.21.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.21.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.21` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.21` / `versionCode 1002021` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`8a9c2cfb09d35f3ed4f97968e34e7756b582526e4486f1ffb26106eec44cbc09`
- APK 大小：`1441019` B
- 源码指纹 `src_sha256`：`b8eab3cc8f3528aec4e0fbb6dcd2d4b37c41cbd0bf537edeb529686d9a89a9d6`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**已装应用自动识别：问后端 + 本地算分（第 22 节）**

### 需求

不是搜名字搜出来的，是「问后端 + 本地算分」；后端不是官方的也可以。

### 改法

- 新增 `js/lib-match.js`：识别引擎（纯函数可测）；
  · 每批 ≤25，POST `https://api.github-store.org/v1/external-match`，
    body `{platform:"android", candidates:[{packageName, appLabel,
    signingFingerprint?, installerKind, manifestHint?}]}`，**不带账号令牌**；
  · 解析 `matches[] → {owner, repo, confidence, source, stars, description}`，
    兼容 results / full_name / score 等别名；
  · 本地加权四条与封顶 0.35、裁决三段完全对齐上游；
  · 失败重试一次（退避 2s），仍失败降级 `/search/repositories` + 同一套算分；
  · 结果缓存 Store.libMatchRecords（auto/pending/none/confirmed/skipped/unlinked），
    none 七天后再试，skipped 不再反复弹；隐私开关关掉零出网；
  · 自动关联前先 `/repos/{o}/{r}` 验证，再取 Release APK 写台账；
- `AppLibrary.java`：scan() 增量补 4 个匿名特征字段；
- `page-library.js`：选中应用改走「为 X 搜索仓库」弹层（预填搜索框、
  转圈、候选卡、可信度/星数/来源、四条兜底）；⋯ 菜单增 3 项；
  进页面 10 分钟节流自动识别，不阻塞渲染；原 askRepo 手动链路保留；
- `css/miuix.css` 第 22 节、`index.html` 一行脚本、33 条英文词条。

### 主体与整体算法

下载换道、SHA 与 guard 校验、静默更新比对、版本号裁决、日志清理、
Release 窗口与多信号裁决、TAB_KEYS / 路由 / 台账字段全部不变；
第 16/17/18/19/20/21 节能力、默认 5 关 12 开、页签横向滚动、
凸起跟手拖拽、代码字号、附件上传入口全部保留。

### 性能

规则 319 → 343，全站 1033 条；guard 41 → 42 条；
不新增 `backdrop-filter`、不新增渐变；识别请求分批 + 10 分钟节流。

### 验证

识别引擎 45 项（上游 recognition_test.dart 同向量、POST 口径、58 个应用分 3 批、
缓存状态、重试与降级、隐私开关、自动关联）、弹层交互 18 项、
第 18 节 26 项 computed-style 回归、Chromium 浅/深弹层冒烟全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
