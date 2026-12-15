# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-15（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 220 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.21.apk`（本体，1.3MB）+ `apk/githup-v1.2.21.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.21.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.21` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.21` / `versionCode 1002021` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`91a74690af5bd24ed77acd6f4c2be854f8f243f8cc5f957983b4ddf595ef5bf9`
- APK 大小：`1345691` B
- 源码指纹 `src_sha256`：`5a2817c7d1c0abcb8e8f64fecc1a40a65c51f2c78c1c7677c563e65dab2db72b`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**设备码登录入口做完整**（口径参照 SunsetRNE/Branchbase-Android 的
`core/src/auth/oauth.rs` 与 `OAuthStateMachine.kt`）：
只改 `app/src/main/assets/web/js/page-home.js` 与
`app/src/main/assets/web/js/i18n-strings.js` 两个前端文件。

1. 正确展示 8 位 `user_code`：字符格、进屏静默复制、自动打开
   `verification_uri?user_code=…`；点卡片可再复制一次。
2. `device_code` 轮询换令牌：`POST /login/oauth/access_token`
   带 `grant_type=urn:ietf:params:oauth:grant-type:device_code`，
   按 `interval` 轮询直到拿到 `access_token`。

配套口径：`authorization_pending` 继续、`slow_down` 间隔 +5s、
`expired_token`/`access_denied`/`device_flow_disabled`/
`incorrect_client_credentials` 给可行动的中文提示；429/5xx 不判死；
flowId 单次消费 + 10 分钟硬上限，取消/关弹层即抹掉 device_code；
`/user` 失败不作废已到手的令牌。只发公开 client_id，无 client_secret。

保留上一轮的「加速9 换源 github.akams.cn」「错误日志一天只留一份」
与 Sync fork 状态条自动消失。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
