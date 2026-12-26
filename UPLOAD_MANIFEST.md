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
- APK SHA-256：`c79c562ae477d8ce27e2aec6443797c0cbdcf1eaabedadc8d53b41f2c17630b0`
- APK 大小：`1418255` B
- 源码指纹 `src_sha256`：`45e36efe80b0a3ad7fcda25532579df1390b6bd0c58882ff1942b809d8319f13`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**「更多」菜单分类与管理**

### 为什么之前「好多用不了」

不是没有接口：菜单里的入口绝大多数对应真实 GitHub REST / GraphQL 接口。
用不了主要是三类前提没满足：令牌权限不够（管理员/写入/Projects 范围）、
仓库没开对应功能（Discussions / 告警 / Pages）、或需要 Copilot / Codespaces 订阅。
旧版把这些项平铺在一起，点进去才撞 403/404，看起来就像功能是假的。

### 改法

- 17 项分四组：浏览 / 协作与数据 / 管理 / 外链与分享；组可折叠
- 每项可隐藏，新增「管理入口」面板与「我的 → 设置 → 菜单管理」，可恢复默认
- 按 `permissions.admin` / `push` / 登录态 / `has_discussions` 前置判定，
  缺权限的项标出中文原因，点了给提示，不再进页面后才报错
- **删除无官方接口的占位**：Copilot「能力说明」页签与死分支整段删掉；
  Copilot Chat、真推送、远程登出、Wiki/blame/compare 等一律不摆假按钮
- 弹层加防叠加保护；`UI.groupMenu` / `UI.menuManage` 为纯界面层，不碰业务

### 验证

jsdom 17 项交互断言（分组/折叠/隐藏/不可用提示/管理/恢复默认/防叠加）全过，
权限判定 8 项断言全过，6 个前端文件 `node --check` 全过。
主体与整体算法（下载换道、SHA/guard 校验、静默更新比对、版本号裁决、
日志清理）一行未动。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
