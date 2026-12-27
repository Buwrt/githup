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
- APK SHA-256：`54ce7c95b3e380c203055d335498eacad9ceedfa991bb847b16816566620c65b`
- APK 大小：`1429611` B
- 源码指纹 `src_sha256`：`1bdaa00bf45a2a5f2692ce4b4b160a65a21b093fe155500713d69a7350e269be`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**标签栏顺序：上下箭头改三横杠拖拽（第 21 节）**

### 需求

把「更多 → 管理入口 → 标签栏顺序」里的 ↑↓ 两枚箭头换成三个横杠，
用户拖动就能随意调节顺序。

### 改法

- `js/ui.js`：每行右侧渲染一枚 `.mg-drag`（three-bars 图标 + aria-label）；
  移除两枚 `.mg-mv` 与逐格位移逻辑；
- 拖拽走 `touch` + `mouse` 双路：手柄 `touch-action:none`，
  `touchstart/touchmove` preventDefault 挡住页面滚动；
  move 按其它行的中线把拖动行实时 `insertBefore`，并即时刷新 # 序号；
  `touchend/mouseup` 才写 `Store.tabOrder` 并 toast；
  不用 HTML5 drag&drop —— 手机 WebView 上那套基本拖不动；
- `css/miuix.css` 第 21 节：手柄 34×30、grab 光标、SVG 16px、
  拖动行 accent 淡底、拖动中其它行不吃点击；深色走抬升底；
- `js/i18n-strings.js`：提示文案换成「拖动右侧三横杠调整顺序」，
  补 `拖动排序` 英文词条。

### 主体与整体算法

默认顺序、显隐开关、恢复默认、「更多」固定在最后、`TAB_KEYS`、
`orderedTabs()`、路由校验、页面缓存与重画链路全部不变；
不改 DOM 结构 / 路由 / API / 下载换道 / SHA 与 guard 校验 /
静默更新比对 / 版本号裁决 / 日志清理。
第 16/17/18/19/20 节能力、默认 5 关 12 开、页签横向滚动、
底栏圆形点击动画、代码字号、附件上传入口全部保留。

### 性能

规则 314 → 316，全站 1006 条；不新增 `backdrop-filter`、不新增渐变。

### 验证

jsdom 拖拽 25 项（mouse 路拖到顶/拖到底、touch 路、原地按下不写盘、
拖拽不误切显隐、点手柄不切显隐、恢复默认）、
第 18 节 26 项 computed-style 回归、3 个 js 语法检查全过；
Chromium 浅色/深色面板渲染冒烟（`touch-action:none`、SVG 16px、无箭头）通过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
