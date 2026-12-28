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
- APK SHA-256：`c551c87ec770ce543198ad70c3819728e2d916c836c2c56b454521fd737ccc31`
- APK 大小：`1445751` B
- 源码指纹 `src_sha256`：`6639b08920f54b0b4f39f8a579c69b79c17e1168d00003976f6f6f7c11f6743e`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**应用库搜索改提交式 + 手写输入法保护（第 24 节）**

### 需求

手写字还没写完就开始搜索、整页空白；写一个字符或数字手写键盘自动消失。
想用「搜索」页（第三张图）那种算法。

### 根因

旧 `qEl.oninput` 直接 `render()` 整页 `innerHTML` 重画，换掉 input 节点，
WebView 失焦 → 输入法面板收起；且 composition 中途拿半成品词过滤。
搜索页则是输入框固定、只重画 `#sres` 结果区，输入 900ms 防抖、回车提交。

### 改法

- `js/page-library.js`：拆出 `listHtml()` / `paintList()` / `bindSearch()`；
  搜索框固定不重建，结果只重画 `#lib-list`；
  `compositionstart/end` 保护手写与中文组字，`input` 用 900ms 防抖；
  回车 / 点「搜索」立即 `applyQuery` 并主动 blur 收键盘；
  清除只清不搜且保持焦点；折叠分组也走 `paintList()`；
  无结果显示空态，顶栏与搜索框始终在；
- `css/miuix.css` 第 24 节：搜索栏横排、清除按钮、按钮 `[hidden]` 显隐、深色适配；
- `js/i18n-strings.js` 3 条英文词条。

### 主体与整体算法

下载换道、SHA 与 guard 校验、静默更新比对、版本号裁决、日志清理、
Release 窗口与多信号裁决、TAB_KEYS / 路由 / 台账字段全部不变；
第 16/17/18/19/20/21/22/23 节能力、默认 5 关 12 开、页签横向滚动、
凸起跟手拖拽、代码字号、附件上传、后端仓库目录检索、卡顿修复全部保留。

### 性能

规则 351 → 358，全站 1048 条；guard 42 条；不新增 `backdrop-filter`、渐变；
输入时只重画列表区，不再整页重建。

### 验证

搜索交互 36 项（composition 中不过滤、节点不换、焦点不丢、900ms 防抖、
Enter/按钮提交、清除、折叠、静态检查）、第 18 节 26 项 computed-style 回归、
Chromium 浅/深搜索栏冒烟全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
