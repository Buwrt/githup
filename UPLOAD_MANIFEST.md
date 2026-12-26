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
- APK SHA-256：`6e05c286552262e1f55d96faf76d405023b5a3ba9e4907e57423ac46edf06db7`
- APK 大小：`1425059` B
- 源码指纹 `src_sha256`：`d36768592e8bc609ceb0db7d1a592ba8f294814cbb186f14b8564b53904bcb5b`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**底栏按下态方块修复**

### 现象

点底部导航某一格时，圆形选中指示器后面冒出一块方形淡橙色块。

### 根因

第 18.4 节「零散 opacity 按压反馈收成统一淡底」写了
`.icon-btn:active, .tab:active, .row-act:active { background: var(--accent-subtle) }`；
而 `app.css` 里 `.tab` 是等分矩形格、`border-radius: 0`、`#tabbar` 不裁切，
选中态那枚圆则是独立的 `.tab-ind`（`999px` 圆角）。一按下，整格矩形被铺底，
方角就从圆的两侧露出来，松手即消失。Chromium 强制 `:active` 可复现。

### 改法（只动一个文件）

把 `.tab:active` 从该组合规则里摘出，只给 `.icon-btn` / `.row-act` 留淡底；
底栏按压反馈沿用 `app.css` 原有的图标 `scale(.86)`、文字 `scale(.94)` 与文字变色。
同时补一条注释写明为什么不给 `.tab` 补圆角、也不给 `#tabbar` 加 `overflow:hidden`。

### 主体与整体算法

不新增文件、入口、词条、类名；不改 DOM / 路由 / API / 下载换道 /
SHA 与 guard 校验 / 静默更新比对 / 版本号裁决 / 日志清理。
第 16/17/18 节其余能力、六色强调色、三档圆角、动效开关、页签横向滚动、
分组菜单管理、深色 `.row-act` 白底修复全部保留。

### 性能

规则数仍 294，全站 984 条；不新增 `backdrop-filter`、不新增渐变，
反而少一次按下时的整格重绘。

### 验证

Chromium 真实 CSS 强制 `:active` 复现与修复后对照；
第 18 节 26 项 computed-style 回归断言全过；旧 / 新按下态截图比对完成。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
