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
- APK SHA-256：`3e8ae947a79fbe48c297198dd2d097ab2caa27aade6cd6074ffc78a520da9e7f`
- APK 大小：`1415431` B
- 源码指纹 `src_sha256`：`31a0aa51fc9a85c85c9c275b81fbf683bdf64cc28b8b6a242cb3521b480f5af5`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**修复「设置 → 外观 → 动效」开关**

### 根因

`appearanceSheet()` 里 `ap-motion` 分支：先 `Store.set` 把值翻转，
却把点击前的旧状态 `!off` 传给 `setSwitch` 和副标题三元。
于是实际状态与视觉开关永远相反、慢一拍 —— 用户看到的就是
「关掉后打不开、有时连关都关不掉」。玻璃胶囊那枚传的是新状态，本来就对。

### 改法

- 用 `wasOff` 记点击前是否关，`nowOn = wasOff` 即本次翻转后的新状态
- `Store.set('motion', nowOn ? 'on' : 'off')`，
  `setSwitch(b, nowOn, ...)` 与副标题同用 `nowOn`
- 只改 `app/src/main/assets/web/js/page-user.js` 一个文件

### 验证

jsdom 连续点击 6 次：`Store.motion` / `data-motion` / `data-on` /
开关视觉 / 副标题五处始终一致；同面板玻璃胶囊 3 次点击也正常。
主体与整体算法（下载换道、SHA/guard 校验、静默更新比对、
版本号裁决、日志清理）一行未动。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
