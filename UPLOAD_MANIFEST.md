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
- APK SHA-256：`9f00759d61b8e105f14cf5f651cd4f680d3df00f947dba4aff2f7d80c5437c34`
- APK 大小：`1453035` B
- 源码指纹 `src_sha256`：`26b9892779455f4c9bbe882e66526ec08acd78fc1b1b76bd292f7a5f37f64662`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**修复切页延迟 5~6 秒与「突然什么都点不了」**

### 用户反馈

从主页切到搜索，点击后要延迟约 5~6 秒才切换；
用着用着突然什么都点不了，点什么都没反应。

### 真因（代码里确实存在）

目录图片全量预取的每个完成回调都排一次 pump，并发从 2 路指数膨胀
到 2→4→8→16→32，50 张图的 base64 回调挤进同一帧；
Java 侧 runOnUiThread → evaluateJavascript 再逐张注入大字符串，
WebView 主线程被长任务占满，点击事件只能排队。
残留的 #sheet-root / #viewer-root 全屏层也会造成「点什么都没反应」。

### 改法

- `js/page-repo.js`：`pumpScheduled` 一次只排一个 pump，每轮让出一帧；
  并发 3 → 2；缩略图改 `queuePaint` 攒一帧批量刷；
  `RepoImage.cancel()` 清定时器 + gen 代际号作废在途回调；
- `js/app.js`：`Router.render` 一进来就 cancel 上一代预取；
  末尾加全屏层残留自救（超过 20 秒 + 连点 3 次 + 无路由变化才收），
  不动设备锁遮罩与强制弹层；
- CSS、词条、guard、主体与整体算法全部不变。

### 验证

卡顿修复 13 项：50 张目录同一毫秒最多 2 个请求、组间有让帧间隔、
切页后请求数立即停止增长、Router.render 同步执行、
残留 sheet / viewer 均能自救；全量缓存 15 项、图片 29 项、
搜索 37 项、第 18 节 26 项回归全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
