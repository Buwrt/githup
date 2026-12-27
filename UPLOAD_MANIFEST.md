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
- APK SHA-256：`3cf2fdcda5e0161ef0fc3800136bbe127a9b6737f97f8a245e915e1549cb6e1d`
- APK 大小：`1430303` B
- 源码指纹 `src_sha256`：`319843ec1ab0bab900239ff837ceadb27fbdd4c46ac1f86a5eb9faa798f03ece`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**标签栏顺序：拖拽改凸起跟手（第 21 节）**

### 需求

按住哪一行后面的三横杠，哪一行就凸起并随之移动。

### 改法

- `js/ui.js`：拖拽逻辑从「move 时提前 insertBefore 插位」改成
  「浮起跟手 + 让位 + 松手落位」；
  · `startDrag` 记录起始 Y、行高、其它行中线缓存、home 与 target；
  · `onMove` 只给拖动行设 `transform: translateY(dy)`，按缓存中线预测落点，
    调 `layout(t)` 让其它行 `±行高` 平移让位；
  · `onEnd` 清凸起态与所有 transform，才真正 `insertBefore` / `appendChild`，
    刷新 # 序号、写 `Store.tabOrder`、toast；
- `css/miuix.css` 第 21 节：`.dragging` 加 `position:relative` / `z-index:5` /
  主色 1px 描边 / 抬升阴影 / `will-change` / `transition:none`；
  手柄 `scale(1.12)` + 主色描边；让位行 0.14s 弹性缓动；
  深色阴影加深；`data-motion="off"` 时让位无动画。

### 主体与整体算法

默认顺序、显隐开关、恢复默认、「更多」固定在最后、`TAB_KEYS`、
`orderedTabs()`、路由校验、页面缓存与重画链路全部不变；
不改 DOM 结构 / 路由 / API / 下载换道 / SHA 与 guard 校验 /
静默更新比对 / 版本号裁决 / 日志清理。
第 16/17/18/19/20 节能力、默认 5 关 12 开、页签横向滚动、
底栏圆形点击动画、代码字号、附件上传入口全部保留。

### 性能

规则 316 → 319，全站 1009 条；不新增 `backdrop-filter`、不新增渐变。

### 验证

jsdom 拖拽 25 项（按住凸起、跟手 transform、让位方向、移动中不动 DOM、
松手落位、touch 路、原地不写盘、显隐、恢复默认）、
第 18 节 26 项 computed-style 回归、ui.js 语法检查全过；
Chromium 浅色/深色面板渲染冒烟（z-index/阴影/手柄 1.12/无过渡）通过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
