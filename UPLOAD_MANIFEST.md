# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-20（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 220 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.21.apk`（本体，1.3MB）+ `apk/githup-v1.2.21.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.21.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.21` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.21` / `versionCode 1002021` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`6239ec7ca542fd8172a83ab6be949145612a62ae3f01ecff910e9f45844d79e7`
- APK 大小：`1351739` B
- 源码指纹 `src_sha256`：`8da97d502422aead4ee1446805a7389128371ee9a745bd2d6ed4a65be486e58f`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**应用库不用点「检查更新」也能先知道新版**：把 Release 窗口检测挂到
`NotifWatchReceiver` 已有的 15 分钟后台轮询链上，不改 Manifest、不新增权限。
新增 `app/src/main/java/com/hubmobile/app/ReleaseWatch.java`，改
`NotifWatchReceiver.java` / `app.js` / `page-user.js` / `page-library.js`。

原状：静默检查被 LibBadge.refresh(6h) 节流，且只在 WebView 活着
（App 前台）由 30 分钟 setInterval 触发；后台那条 15 分钟链只问
/notifications。灭屏、锁屏、App 没打开时一轮都不会跑 → 必须自己点。

叠加内容：
1. checkOnce 的 finally 里顺带跑 ReleaseWatch.check()，通知链路中途
   return 也不会跳过；独立吞异常，不影响原轮询与链式调度。
2. 每个 owner/repo 一次 `/releases?per_page=10`，带 If-None-Match；
   304 不耗 GitHub 配额，所以 15 分钟一轮几乎零成本。
3. 与前端同口径的窗口裁决：预发布双重判定、窗口内回退找 APK、
   tag/构建号/versionCode/published_at/releaseId/assetId/digest/skipped 多信号。
4. 发现新包 → lib.setLatest 写台账 has_update → 角标；并发系统通知
   （专用 channel githup_release_updates），点通知用 route extra 直达 /library。
5. 前台：LibBadge 节流 6 小时 → 15 分钟，角标 5 分钟刷一次本地台账，
   visibilitychange 回前台立即刷新（后台已写台账则秒显）。

不取消：台账、`/releases/latest`、存储匹配优先、「检查更新 / 检查全部」菜单、
`libUpdateCount` 角标、GitHub 通知后台轮询与链式调度全部保留。

边界：GitHub 不向客户端推送 Release 事件（Webhook 需自建服务器），
所以是 15 分钟级准实时 + 系统通知，Doze / 部分 ROM 可能推迟。

保留上一轮的「应用库叠加 Release 窗口」「设备码登录做完整」
「加速9 换源 github.akams.cn」「错误日志一天只留一份」
与 Sync fork 状态条自动消失。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
