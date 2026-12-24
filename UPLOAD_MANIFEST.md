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
- APK SHA-256：`d2be3a7f9a033785a650a0b4bebd78d0e46d8cfbcbfc3170dc66c42946d32138`
- APK 大小：`1411983` B
- 源码指纹 `src_sha256`：`67def9a95d8464581d1bb3182a65cd49af4362847d0c868156def2e2a4f299b1`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**把 A 类模块从「打折版」升级到官网完整形态**

上一轮交付的 8 个模块大多是只读或半套：Discussions 只能发帖回复、
Insights 只有 7 个概览数字、Security 只有一个「标记忽略」、Projects 只读、
高级设置 5 页、PR 只能改单个文件、搜索只有关键字、Codespaces 只能列表。
本轮按官网形态逐项补齐，并补上此前判定错误、其实有公开 API 的 Copilot 云代理。

| 模块 | 本轮补齐 |
|---|---|
| Discussions | 编辑/删除/关闭/重开/锁定/解锁、8 种表情与增删、赞/取消赞、
投票、楼中楼回复、评论编辑删除、标答案/取消答案、标签增删、分类/排序/状态/全文搜索 |
| Insights | Pulse 区间、浏览/克隆/热门路径/来源站点、贡献者曲线、
52 周提交、每周增删行、语言占比、SBOM 包列表、社区健康度 |
| Security | 公告 GHSA/CVE/CVSS/CWE/受影响与修复版本、规则与位置、密钥状态、
四档状态筛选、忽略原因选择、重开、安全更新 PR 入口 |
| Projects | 从只读改为可读写：看板/表格双视图、改状态、文本/数字/日期字段、
草稿条目与转议题、归档/移除/添加条目、新建/改名/删除项目、分页 |
| 高级设置 | 从 5 页扩到 9 页：分支保护全开关、规则集、Webhook 增删改/ping/
投递重投、Pages 建更删与自定义域名/HTTPS、部署密钥、Actions 密钥与变量、
环境及环境级变量、Actions 权限与自托管 Runner、协作者 |
| 代码搜索 | path / language / filename / extension 限定、分页、结果跳转 |
| Codespaces | 机器规格列表、devcontainer 路径、启动/停止/删除、日志导出、密钥 |
| PR | diff 查看、编辑/新建/删除文件、行内评论与 suggestion、审阅
（评论/批准/请求修改）、请求审阅者、解决对话说明、合并/关闭/重开 |
| Copilot 云代理 | suggestedActors 探测、把 Issue 指派给 Copilot
（目标仓库/基分支/附加说明）、任务状态（公开预览 API） |

**仍不摆假按钮**（官网有但没给第三方开放接口）：Copilot Chat 对话、
真·服务器推送、远程登出会话、Wiki / blame / compare、Projects 拖拽自动化与工作流、
议题置顶的写接口。这些在说明页里写清原因并给网页端入口。

改动集中在 `page-extras.js`（63 KB → 140 KB / 1747 行）与
`i18n-strings.js`（补 293 条英文词条）；归类、设备锁双通道、讨论区 GraphQL
修复、MIUIX 视觉层、静默更新口径等全部保留。

断言 34 项（完整形态覆盖清单 + 十页 smoke + 关键交互）全过，
既有 54 + 34 项回归也全过。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
