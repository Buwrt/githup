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
- APK SHA-256：`55d8a106d1ca9a46ba0a45a62614ef87567f633fbc0cfe9947348b409b3557a5`
- APK 大小：`1388791` B
- 源码指纹 `src_sha256`：`8b806101510d8337bc138c369e01ccc5d36d9a45f440b7b8b3c946213f438105`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**设备锁：为什么没有人脸、图标为什么是「设置」、为什么切回来直接进**

三个现象是同一个设计的三面：上一版用的是
`KeyguardManager.createConfirmDeviceCredentialIntent()`。

1. 它启动的是「设置」里的系统 Activity：图标是齿轮、副标题才是 githup，
   最近任务里因此多出一张标题「设置」的白卡。
2. 它只认设备凭据，第三方 App 拿不到 `BIOMETRIC_WEAK` 那类弱生物入口，
   所以只有指纹/PIN，没有人脸选项。
3. 验证只在 JS 加载时触发一次，且系统确认 Activity 是独立 task ——
   从最近任务切回 githup 那张卡，App 已在前台、没人再验，就进去了。

本轮改法（不引 androidx / 第三方依赖）：

- API 28+ 用系统类 `android.hardware.biometrics.BiometricPrompt`，对话框叠在
  githup 自己的 Activity 上：图标是本 App、不新增任务卡；
  `setAllowedAuthenticators(BIOMETRIC_STRONG | BIOMETRIC_WEAK | DEVICE_CREDENTIAL)`，
  把系统允许第三方使用的人脸/指纹与 PIN/图案/密码兜底都列出来。
- Manifest 补 `android.permission.USE_BIOMETRIC`（普通权限，无需动态申请）。
- 开关、是否已验证、是否正在弹窗全放原生内存；`MainActivity.onResume` 复查、
  `onPause` 标记重验，API 24-27 的 Keyguard 兜底在 `onActivityResult` 接结果。
- 前端加全屏遮罩 + 「验证」按钮；只有原生认证成功回调
  `window.OnDeviceUnlocked()` 才撤遮罩，取消/失败一直挡着。
- 设置 → 账号与设备 → 安全与会话 →「打开 App 要先验证」开关联动同步原生。

**人脸的实话**：`BIOMETRIC_WEAK` 只是把系统开放给第三方的弱生物列出来。
部分厂商（含一些红米 / 一加）的 2D 人脸只注册给锁屏、不暴露给第三方 App，
这时系统只会出指纹 —— 能不能用人脸由手机系统决定，App 强开不了，
也不碰、不存任何生物数据。

保留：归类修正、讨论区 GraphQL 修复、MIUIX 视觉层、静默更新口径、
应用库后台感知新版、PR 编辑文件、代码搜索、Codespaces 等全部不变。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
