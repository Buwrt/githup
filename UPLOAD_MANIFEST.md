# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-29（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 224 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.22.apk`（本体，1.3MB）+ `apk/githup-v1.2.22.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.22.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.22` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.22` / `versionCode 1002022` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`bdb001e0b90e29b27f06bea10cf9a70e4fb5d48ca7a4abec29085f850c322434`
- APK 大小：`1455471` B
- 源码指纹 `src_sha256`：`b5d9a43827d1e28e99139c1f680fb160b1fa37dfb2cc0629307958e6a5223534`
- 官方签名证书未变（可直接覆盖安装）

## 本轮内容

**修复文档 HTML 标签未正确识别 + 升版本 1.2.22**

### 用户反馈

同一个仓库，电脑网页显示正常，App 文档里却把 `<a class="mention" ...>` 
这类 HTML 标签原文显示出来。

### 真因

marked v12 的 renderer.link 第三参数已经是 parseInline 渲染好的 HTML 片段，
mdLink 仍一律 U.esc(text) 二次转义；inlineExtras 又在 parse 之前对整份源文本
跑 @/#/SHA 正则，往已有 HTML 标签里补 <a>、把属性 hex 撕成假 commit 链接。

### 改法

- `js/md.js`：mdLink 用 label 原样交给 DOMPurify；已是 <a> 不套壳；
  inlineExtras 先保护 <a>…</a> 整段、再按标签切段只在纯文本上自动链接；
  alt 取纯文本；renderer.html 只剔除不安全标签自身；
- 版本号 1.2.21 / 1002021 → 1.2.22 / 1002022；
- CSS、词条、guard、主体与整体算法全部不变。

### 验证

HTML 渲染 27 项：内联 HTML 不再显示成字面文本、@DeepLine 正常成链接、
无嵌套空 <a>、strong/span 保留、@/#/SHA 自动链接不回归、属性不被撕、
script 与事件属性仍被拦、代码块不受影响；既有回归全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号 1.2.22 / 1002022。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
