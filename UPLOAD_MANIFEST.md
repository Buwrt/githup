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
- APK SHA-256：`5de355882247ae1225a75671ce863f4f075e979f7a041da10764253f85a3581a`
- APK 大小：`1426559` B
- 源码指纹 `src_sha256`：`460b294d7ac58a7008df03e23bd6db4b2233901cdf543ddbd7abd1b5b227425d`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**代码字号全覆盖（第 20 节）**

### 现象

设置 → 外观 → 代码字号 切 12 / 13 / 15 / 17，界面字几乎不动，像开关是假的。

### 根因

写入链路本来是好的：Store.set → App.applyCodeFont → 根节点 inline `--code-font`，
jsdom 连点四档可复现变量从 12px 到 17px 精确变化。
问题在覆盖面 —— 基础 CSS 里只有 5 个容器读 `var(--code-font)`，
Actions 日志 `.lg2-*`、PR diff 预览、PR 编辑文件 textarea、代码搜索片段、
表格内代码、指纹列、差异统计、文件头等仍是写死 10~13px，所以「根本控制不了」。

### 改法

- `css/miuix.css` 第 20 节：零散固定值改成 `calc(var(--code-font, 13px) * .92 / .85 / .77)`，
  保留原有层级比例；五核心容器兜底统一；新增 `.ap-font-pv` / `.ap-font-note` 样式；
- `js/page-detail.js`：动态注入的日志样式 `.lg2-lines` / `.lg2-hittx` 改接变量；
- `js/page-extras.js`：PR diff 预览、PR 编辑框两处 inline 字号改接变量；
- `js/page-user.js`：外观面板加等宽预览行与当前 px 值，点档位即时刷新 + toast。

### 主体与整体算法

不新增文件、入口、词条、类名；不改 DOM 结构 / 路由 / API / 下载换道 /
SHA 与 guard 校验 / 静默更新比对 / 版本号裁决 / 日志清理。
第 16/17/18/19 节能力、六色强调色、三档圆角、动效开关、页签横向滚动、
分组菜单管理、底栏圆形点击动画、附件上传入口全部保留。

### 性能

规则 299 → 307，全站 997 条；不新增 `backdrop-filter`、不新增渐变。

### 验证

jsdom 点击链路 4 档、Chromium 13 个代码容器 computed-style 单调联动、
第 18 节 26 项断言与 4 个 js 语法检查全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
