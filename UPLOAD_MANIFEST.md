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
- APK SHA-256：`08a0682a0d372177ebd63d46be774094c6eeddaf326b1fbca44b0deb232bb673`
- APK 大小：`1445603` B
- 源码指纹 `src_sha256`：`b1b6f7f7b3665474d155e54804badcf693d151753db63bdef79b129b6f5ce108`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**去掉应用库搜索栏下方的说明文字**

### 需求

不显示「手写或中文输入不会边写边搜；写完或点「搜索」再开始」这一行字。

### 改法

- `js/page-library.js`：删掉 `<div class="mg-manage-note lib-hint">` 提示行；
- `css/miuix.css`：删掉 `.lib-hint` 规则；
- `js/i18n-strings.js`：删掉对应英文词条。

### 行为完全不变

输入框固定不重建、只重画 `#lib-list`、composition 组字保护、900ms 防抖、
回车 / 点搜索提交并收键盘、清除保持焦点、折叠分组不整页重绘；
第 16/17/18/19/20/21/22/23/24 节其余优化、后端仓库目录检索、卡顿修复、
整体算法（下载换道、SHA 与 guard 校验、静默更新比对、版本号裁决、日志清理、
Release 窗口多信号裁决）全部原样。

### 性能

规则 358 → 357，全站 1047 条；guard 42 条；不新增 `backdrop-filter`、渐变。

### 验证

搜索交互 37 项、第 18 节 26 项 computed-style 回归、
Chromium 浅/深搜索栏冒烟全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
