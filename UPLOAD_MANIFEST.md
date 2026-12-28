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
- APK SHA-256：`3ea06388bb62c211c3bec43cfe9c17cb1dbea3f700f9093aadebffe380b24b89`
- APK 大小：`1444879` B
- 源码指纹 `src_sha256`：`a47c7b897e83d3a06ba3d58c52ce986b89fa573609307c39f797d0ee575922a7`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**修「搜索应用」还没写完就开始（输入防抖 + 局部重绘）**

### 需求

应用库界面的搜索框，还没写完就直接开始搜 / 整页重绘。

### 根因

`qEl.oninput` 直接调 `render()`：每敲一个字就 `libSync()` 对账、
`LibMatch.autoRun()` 一轮，并 `host.innerHTML` 把输入框自己重建 ——
失焦、光标归零、软键盘闪一下；列表还按半截关键字过滤成空白。

### 改法

- 抽出 `listHtml(items)` / `bindList(items)` / `paintList()`；
  列表独立成 `<div id="lib-body">`，输入框 DOM 常驻；
- `oninput` 只启 350ms 防抖计时器，停下才 `CTX.query = ...; paintList()`；
- 清空立即恢复全量；按「搜索/回车」立即应用并 `blur()`；
  输入框加 `type="search"` + `enterkeyhint="search"`；
- 无匹配显示「没有匹配的应用」空态；过滤字段补上包名；
- 折叠分组改走 `paintList()`，同样不重建输入框。

### 主体与整体算法

下载换道、SHA 与 guard 校验、静默更新比对、版本号裁决、日志清理、
Release 窗口与多信号裁决、TAB_KEYS / 路由 / 台账字段全部不变；
第 16/17/18/19/20/21/22/23 节能力、后端仓库目录、识别引擎、
轻量扫描、默认 5 关 12 开、页签横向滚动、凸起跟手拖拽全部保留。

### 性能

只改 `js/page-library.js`；规则 351 条（全站 1041 条），guard 42 条；
不新增磨砂与渐变；输入期间零对账、零整页重绘。

### 验证

搜索交互 28 项（未写完不搜 / 不重绘 / 不失焦、350ms 防抖、回车即搜、
清空恢复、折叠不重建、空结果态、整体算法保留）、
第 18 节 26 项 computed-style 回归全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
