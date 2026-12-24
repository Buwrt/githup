# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-25（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 223 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.21.apk`（本体，1.3MB）+ `apk/githup-v1.2.21.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.21.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.21` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.21` / `versionCode 1002021` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`99b58aa63372f9ed1a84146c5118c730272143dbaec529332970514304250d16`
- APK 大小：`1389991` B
- 源码指纹 `src_sha256`：`d08019429bc25abccc151e59c433fb8fb344dd6bcd98c79e592836f332564d0f`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**让小米 / 红米 / 一加 / OPPO / 真我 / 红魔 / 魅族 都能用人脸解锁**

### 先说清楚为什么不能「直接适配一加人脸」

这几家的 2D 人脸几乎都只注册给【系统锁屏】，不进 Android
`BiometricPrompt` 的 authenticator 列表。`BiometricManager.canAuthenticate
(BIOMETRIC_WEAK)` 在这些机型上通常就是 `BIOMETRIC_ERROR_NONE_ENROLLED`。
这是厂商 HAL / 框架策略，需要厂商签名权限或私有 SDK，第三方 App 拿不到；
反射隐藏 API 各 ROM 路径不同、不稳，也不该做。**App 强开不了厂商人脸。**

但同一张人脸在【系统自己的锁屏验证界面】里完全可用 —— 这就是覆盖七家的
通用通道。所以本轮不是把上一轮修掉的东西改回去，而是**双通道**：

| 通道 | 触发 | 特点 |
|---|---|---|
| BiometricPrompt（主） | 遮罩「验证」 | 图标是 githup，不多任务卡，
只用系统开放给第三方的生物 |
| 系统锁屏验证（备） | 遮罩「用系统锁屏验证（人脸）」/ 自动回退 |
厂商人脸/指纹/密码全可用，图标是设置、多一张卡，但遮罩堵住绕过 |

### 具体改动

- `JsBridge.biometricCapability()`：探测 `BIOMETRIC_STRONG | BIOMETRIC_WEAK`，
  返回 strong / weak / none / unknown 给前端显示，不泄露任何生物数据。
- `promptDeviceLock()`：探测为 none、系统低于 28、或 BiometricPrompt
  构造/认证抛异常时，**自动落到系统锁屏通道**；不再弹一个必然失败的
  「未注册生物」框。
- 新增 `confirmSystemLock()` 桥与 `promptSystemLock()`，走
  `startActivityForResult`，`onActivityResult` 接结果；只有 RESULT_OK 才撤遮罩，
  取消/失败遮罩不撤、不自动换回生物识别框，由用户自己再选。
- 前端遮罩加第二颗按钮 + 按能力档给中文提示（none 档直接说
  「请点下面第二颗按钮」），并列出七家品牌说明为什么。
- 设置 → 账号与设备 → 安全与会话 增加「小米/红米/一加/OPPO/真我/红魔/魅族
  的人脸怎么用」说明块；英文补 7 条词条。

**防绕过照旧**：开关与验证状态在原生内存，`onResume` 复查、`onPause` 标记重验，
前端全屏遮罩只有认证成功回调 `OnDeviceUnlocked()` 才撤。系统锁屏那条通道
虽然会在最近任务里多一张卡，但切回 githup 卡仍会被遮罩挡住。

不引 androidx / 第三方依赖，App 碰不到也存不了任何生物数据。

保留：设备锁重做、归类修正、讨论区 GraphQL 修复、MIUIX 视觉层、
静默更新口径、应用库后台感知新版、PR 编辑文件等全部不变。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
