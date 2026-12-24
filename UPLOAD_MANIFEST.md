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
- APK SHA-256：`fd5992883aa4929580f60ad78f153413faa97f6ea45a070bd9a5e0ddd7d80232`
- APK 大小：`1386439` B
- 源码指纹 `src_sha256`：`90b0ee428baaf7d2b8924736b8bc32987ff91bc19d23c7a05c8893831c53cc2a`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**修讨论区报错 + 把账号级功能从仓库挪回「我的」设置**

### 一、讨论区 GraphQL 报错

截图里 `Expected NAME, actual: (none) ("") at [1, 307]` 的根因：
`DISC_LIST` 查询串长 307 字符，**少了一个右花括号**，解析器在末尾
期待 NAME 却遇到 EOF。补上后花括号平衡为 0，已拿真实 GitHub GraphQL
API 验证通过（Buwrt/githup 返回 hasDiscussionsEnabled=false，页面会
正常显示「这个仓库没有开启 Discussions」而不是报错卡）。

同时改了出错卡片：不再把接口返回的英文原文摊在用户脸上，主卡只给
「怎么了 + 怎么办」的中文说明（按 403 / 404 / 429 / 网络 分别给不同
建议），原始报错收进可折叠的「技术细节」，排查时还能展开看。

### 二、归类：账号级 vs 仓库级

上一轮把 10 个页面全挂进了仓库「更多」菜单，其中 4 个其实跟着登录
账号走、不属于任何一个仓库：

| 移到「我的 → 设置 → 账号与设备」 | 留在仓库「更多」 |
|---|---|
| Copilot、通知推送、安全与会话、Codespaces | 讨论、仓库数据、安全告警、
项目看板、代码搜索、高级设置 |

- `app.js`：新增 4 个顶层 case 与 RESERVED 项，`EXTRA_PAGES` 只留 6 个
  仓库级页面；这些页面不再接受 `/owner/repo/xxx` 形式的仓库深链接。
- `page-repo.js`：更多菜单移除 4 行，菜单从 18 项缩到 14 项。
- `page-user.js`：设置页新增「账号与设备」分组，四行点击走 `/copilot`、
  `/notifpush`、`/sessions`、`/codespaces`；原有设置项一个没动。
- `i18n-strings.js` 补 8 条英文词条。

保留：MIUIX 视觉层、外观面板、静默更新口径、应用库后台感知新版、
设备锁、PR 编辑文件、代码搜索、Codespaces 等已做功能全部不变。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
