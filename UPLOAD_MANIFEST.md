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
- APK SHA-256：`bb6f84371c27ef4cbd01419f3400c13af8d5efbef408fa3a0ee41e97050266fe`
- APK 大小：`1415263` B
- 源码指纹 `src_sha256`：`d2f8e24a03c991234185aba12aa035ed06c3822fffc068118ce7cd73f9b14ed0`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**不存在的接口：功能全部取消；打折的真接口：必须制作在合适位置**

### 一、整段取消（不换名续做）

| 取消的功能 | 原本的问题 |
|---|---|
| 讨论「锁定 / 解锁」 | 当初用的 `lockDiscussion` / `unlockDiscussion`
  在 GraphQL Mutation 里不存在；上一轮换成了 `lockLockable`，本轮按口径整个删掉 |
| Copilot「任务状态」（列表 / 详情） | 当初用的
  `/repos/.../copilot/agent-tasks` 不存在；上一轮换成了
  `/agents/repos/.../tasks`，本轮按口径整个删掉 |

连带清掉：菜单项、mutation 常量、`viewerCanLock` 查询字段、`data-ct` 绑定、
讨论页标题里的「锁定」字样、8 条废弃英文词条。

### 二、打折但真实存在的接口：保留 + 放到合适位置

| 能力 | 入口位置（页顶新增能力指引条写明） |
|---|---|
| Projects 上移/下移、取消归档、编辑草稿 | 项目看板 → 点条目 → 菜单 |
| Projects 字段管理、视图设置 | 项目看板 → ⋯ 项目操作 |
| 代码搜索命中片段（text-match） | 代码搜索页，结果卡片直接显示 |
| Codespaces 转发端口 / 改可见性 | Codespaces 页 → 点某个 Codespace → 转发的端口 |
| Copilot 启动任务（模型 / 自定义代理 / 自动开 PR） | Copilot 页 →「启动任务」页签 |

四个页面顶部统一加一条能力指引，用户不用猜藏在哪层弹层里。

保留：指派 Issue 给 Copilot（官方 `copilot-swe-agent[bot]`）、
Discussions 全套、Insights、Security、高级设置、PR 完整形态、
设备锁双通道、归类修正、MIUIX 视觉层等全部不变。

官网没开放接口的 Copilot Chat、真·服务器推送、远程登出会话、
Wiki/blame/compare、Projects 工作流仍不摆假按钮。

验证：52 项静态断言 + 9 个页面 jsdom 渲染冒烟全过，`node --check` 全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
