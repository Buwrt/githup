# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-04（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 218 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.21.apk`（本体）+ `apk/githup-v1.2.21.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.21.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.21` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.21` / `versionCode 1002021` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`29057da9b156b2a217f0ea6eb3c611557226f1c52b21ce4b78d521959b40da16`
- APK 大小：`1340443` B
- 源码指纹 `src_sha256`：`37ed00edf0ab6341594790e5ec9f2d5f92b7725c4a26fe15384a0f0fd4e3d274`
- 官方签名证书未变，可直接覆盖升级

## 本轮内容

Sync fork 状态条只在确实落后上游时出现；已是最新、比对失败、刚同步成功（5 分钟抑制）
一律整条移除。版本号升级到 1.2.21 / 1002021。本版按用户要求：先改
`Buwrt/githup-release`、再同步另两库；APK 只由私库构建，三库发放页统一挂这同一枚底座包。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。本版发放页统一挂私库构建的底座包，
  154MB 合并包暂不随本版发布

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
