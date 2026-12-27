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
- APK SHA-256：`aa1aded5b156c432fc96e926c6e2dd043eb8e0b5f83bd112b0b1959c93c6a1b7`
- APK 大小：`1428867` B
- 源码指纹 `src_sha256`：`0918f1b96ea437128d359226000f96737e6552f098dee2f1a4c0212e7e9a0af7`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**标签栏顺序可管理（第 21 节）**

### 需求

仓库页「代码 / 议题 / 拉取请求 / Actions / 发布」能在「更多 → 管理入口」里调顺序，
默认就是现在的顺序；也能像菜单入口那样逐项打开或关闭。

### 改法

- `js/ui.js`：新增 `DEFAULT_TAB_ORDER` / `tabOrder()` / `setTabOrder()`；
  `menuManage(groups, title, opts)` 接 `opts.tabs`，在面板顶部渲染「标签栏顺序」组；
  点 ↑↓ 即时重排 DOM 与 # 序号，点整行切开关；恢复默认同时清两份偏好；
- 顺序存 `Store.tabOrder`，读时去重 / 补齐 / 丢弃陌生 key；
  显隐复用 `menuPrefs` 的 `tab_<key>` 前缀，不与「更多」里的项撞名；
- `js/page-repo.js`：`orderedTabs(repo)` 按偏好排好 TABS 并过滤，
  「更多」固定追加在最后；`headHtml` 用这份列表渲染；
  当前页被收起时 `activeTab` 回落到「更多」；
  `openMoreManage` 传 tabs，改动后清页面缓存 + `Router.reload()` 当场生效；
- `css/miuix.css` 第 21 节：管理行的 flex 布局与两枚箭头按钮（含禁用/按下/深色）；
- `js/i18n-strings.js`：补 3 条英文词条。

### 主体与整体算法

`TAB_KEYS` 不动、路由校验照旧、从 URL 直接进来仍有兜底页面；
不改 DOM 结构 / 路由 / API / 下载换道 / SHA 与 guard 校验 /
静默更新比对 / 版本号裁决 / 日志清理。
关了 Issues 的仓库仍按官网口径不摆议题栏；
第 16/17/18/19/20 节能力、默认 5 关 12 开、页签横向滚动、
底栏圆形点击动画、代码字号、附件上传入口全部保留。

### 性能

规则 307 → 314，全站 1004 条；不新增 `backdrop-filter`、不新增渐变。

### 验证

jsdom 管理面板 19 项（默认顺序 / 上移四次 / 开关 / 箭头不误触 / 恢复默认）、
顺序与显隐组合 12 项（含脏数据兜底、官网 Issues 口径叠加）、
第 18 节 26 项 computed-style 回归、4 个 js 语法检查全过；
Chromium 浅色/深色管理面板渲染冒烟通过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
