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
- APK SHA-256：`5f974b4188abb975511ea7f1eb9ed033b5ef4a21109eb853620bb008fd46952f`
- APK 大小：`1414851` B
- 源码指纹 `src_sha256`：`01c89c5a25d59b1f626843f4b58ac28e20ebf06eb5fb866f0f50ff9703d288e2`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**官网功能完整形态收口**：逐项核查、修虚构、补打折、删占位

核查方式：对 GitHub GraphQL `Mutation` 做 introspection（286 个 mutation），
并对照 REST 官方文档逐个端点核实，不靠猜。

### 一、修掉两处「写了但根本不存在」的接口

| 原写法 | 真实情况 |
|---|---|
| `lockDiscussion` / `unlockDiscussion` | 不存在；真名 `lockLockable` /
`unlockLockable`，输入字段 `lockableId`（不是 `discussionId`） |
| `/repos/{F}/copilot/agent-tasks` | 不存在；真端点
`GET/POST /agents/repos/{owner}/{repo}/tasks`（公开预览） |
| `assignees: [copilot-swe-agent]` | 官方要求 `copilot-swe-agent[bot]`，
少了 `[bot]` 会 422 |

### 二、补齐打折的能力（都核实为真接口）

- **Projects**：新增 `updateProjectV2ItemPosition` 拖拽排序（上移 / 下移，
  `afterId` 省略即置顶）、`unarchiveProjectV2Item` 取消归档、
  `updateProjectV2DraftIssue` 草稿编辑、`createProjectV2Field` /
  `deleteProjectV2Field` 字段增删、`updateProjectV2View` 视图布局。
  文件头原先误写「拖拽做不到」已订正；议题置顶 `pinIssue`/`unpinIssue`
  本来就在 `issue-extras.js` 里，不再列为做不到。
- **代码搜索**：改用 `application/vnd.github.text-match+json`，
  结果卡片显示 `text_matches` 命中片段（官网那个代码预览就是它）。
- **Codespaces**：新增转发端口列表与端口可见性修改。
- **Copilot**：指派表单补模型 / 自定义代理；新增「启动任务」
  （`POST /agents/repos/.../tasks`，可自动开 PR）、任务详情与产物 PR 跳转。

### 三、官网没开放接口的，按口径不制作

删除「通知推送」说明页及其设置入口 / 顶层路由，删除「远程登出会话」说明块。
Copilot Chat 对话、真·服务器推送、Wiki/blame/compare、Projects 工作流
（GraphQL 只有 `deleteProjectV2Workflow`，没有创建 / 更新写接口）
仍不摆任何假按钮，只在文件头如实列明。

保留：Discussions 全套、Insights、Security、高级设置、PR 完整形态、
设备锁双通道、归类修正、讨论区 GraphQL 修复、MIUIX 视觉层等全部不变。

验证：36 项静态断言 + 9 个页面 jsdom 渲染冒烟全过，`node --check` 全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
