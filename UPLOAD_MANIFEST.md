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
- APK SHA-256：`68d8e66694cf7372e95b74d2ae4eb6fcd60c94d51b55c22e509180bb288b7553`
- APK 大小：`1454079` B
- 源码指纹 `src_sha256`：`1745cdc94dac9d9d785473919a82b672e8e869d2aac5609351a08f28d9f54b79`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**修复在途请求注入导致的卡屏（搜索结果点不进去）**

### 用户反馈

更新后仍有延迟；搜完项目等了一下，点其中一个项目点不进去、卡屏；
搜索卡屏十次有三到四次，之前没人反映过卡屏。

### 真因

上一轮只在前端停掉定时器与代际号，但已经提交给原生 8 线程池的图片请求
没法从 JS 撤回：回来照样 runOnUiThread → evaluateJavascript 把几 MB
base64 注入 WebView 主线程，正好把点搜索结果那一下顶掉。
是否撞上在途请求是随机的，对应「十次卡三四次」。

### 改法

- `js/api.js`：Native.http / httpB64 支持 tag 前缀，图片请求打 ri；
  新增 cancelTag(tag) 收 pending 并让 inflight 去重表正常清理；
- `java/.../JsBridge.java`：activeHttp / droppedHttp 并发集合 +
  cancelHttp(prefix)；http() 与 emitB64() 回调前过 dropIfCancelled；
- `js/page-repo.js`：cancel() 同步通知前后两端；单张上限 2MB → 512KB；
- `js/app.js`：卡住的全屏层自救 20 秒/3 次 → 8 秒/2 次；
- CSS、词条、guard、主体与整体算法全部不变。

### 验证

取消链路 19 项：切页后原生在途集合清空、前端 pending 清空、
再进同目录预取仍可跑（inflight 已清）、点击到 Router.go 仅 1ms；
卡顿修复 13 项、全量缓存 15 项、图片 29 项、搜索 37 项、
第 18 节 26 项回归全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
