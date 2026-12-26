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
- APK SHA-256：`6baa3e448f11bd78bbd12409ebab1f5e3e4e5b5b99d76285d331b1dc10ec034d`
- APK 大小：`1425591` B
- 源码指纹 `src_sha256`：`b69f4a8fa8e4e660e4e21d5587f110cc75b09eb0e25f0ea52825028c26255e05`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**底栏圆形点击动画（第 19 节）**

### 现象

装上只摘掉 `.tab:active` 淡底的那枚包后，点底栏仍看到一块淡淡的正方形；
但点击反馈不能没有，所以不能简单把动画一起删掉。

### 根因

第 18.4 节的淡底规则虽已清掉，Android WebView 仍可能给 `<button>` 补一层
矩形按压高亮；同版本换包若未覆盖安装，旧规则也还在。
底栏 `.tab` 是等分矩形格、`border-radius: 0`、`#tabbar` 不裁切，
任何铺在格子上的底色都会露出方角。

### 改法（只动一个文件）

- 双保险：`#tabbar .tab` 与 `#tabbar .tab:active` 背景锁死 `transparent !important`，
  再声明 `-webkit-tap-highlight-color: transparent`；
- 点击动画：非选中格 `::before` 画一枚 `999px` 圆，常态 `opacity:0 / scale(.82)`，
  `:active` 时 `opacity:1 / scale(1)`，带 .18s/.28s 过渡，松手淡出；
  与 `.tab-ind` 同形同色，像指示器提前亮起；选中格不重复叠色；
- 图标与文字 `z-index:1` 浮在圆上；原有图标 `scale(.86)`、文字 `scale(.94)` 保留；
- 不给 `#tabbar` 加 `overflow:hidden`，指示器外扩 6px 的玻璃环保住；
- 动效开关的 `*::before` 全局规则自动覆盖新动画，关动效时同步失效。

### 主体与整体算法

不新增文件、入口、词条、类名；不改 DOM / 路由 / API / 下载换道 /
SHA 与 guard 校验 / 静默更新比对 / 版本号裁决 / 日志清理。
第 16/17/18 节能力、六色强调色、三档圆角、动效开关、页签横向滚动、
分组菜单管理、附件上传入口全部保留。

### 性能

规则 294 → 299，全站 989 条；不新增 `backdrop-filter`、不新增渐变，
伪元素只在按下时短暂合成一层，不增加常驻重绘。

### 验证

Chromium 移动设备模拟（is_mobile + has_touch）强制 `:active`：
格子背景 `rgba(0,0,0,0)`、tap 高亮透明、`::before` 为 999px 圆且 opacity 1 / scale 1；
截图确认只有两枚圆、无方角；第 18 节 26 项 computed-style 回归断言全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
