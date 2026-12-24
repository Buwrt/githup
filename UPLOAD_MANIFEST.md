# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-25（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 221 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.21.apk`（本体，1.3MB）+ `apk/githup-v1.2.21.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.21.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.21` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.21` / `versionCode 1002021` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`526bc5e95fdc96fd3424553cc2a5246ae0a107da48cf67453d175e0e7dcde603`
- APK 大小：`1354015` B
- 源码指纹 `src_sha256`：`a32b6a7d6ae38ac12d5646834e99ff338e7ace270a5339550ac7cffe9344cb2a`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**修复「创建失败：Issues has been disabled in this repository.」**

根因：GitHub 的 Issues 开关是仓库级的 `has_issues` 字段，关掉后
`POST /repos/{o}/{r}/issues` 返回 410；而旧版没有前置判断，
照常渲染议题 tab、新建 FAB 与编辑弹层，让用户填完标题正文才被一句
英文原始错误打回，且不知道怎么办。源码设置页本来就写着
「议题开关 GitHub 未开放 REST API，需要前往网页端设置」——
客户端**无法代替用户开启 Issues**，所以修复方向是「别白写 + 给出口」。

只动 `app/src/main/assets/web/js/page-repo.js` 与
`app/src/main/assets/web/js/i18n-strings.js`（补 7 条英文词条）。

叠加的四层（都不取消原有能力）：
1. `has_issues === false` 时 tab 栏不渲染「议题」（`TAB_KEYS` 不动，
   路由校验照旧；字段缺失按开启处理，零回归）。
2. Issues tab 的 FAB 隐藏；从 URL 直接进来则出说明卡 +
   「在浏览器打开设置」，不再发注定 410 的列表请求。
3. `newIssue()` 入口前置拦截：中文说明 + 去网页端设置，不打开编辑弹层。
4. 提交 catch 识别 410 或 GitHub 两种禁用文案：中文可行动提示、
   在表单顶部插提示条（不叠弹层），已写标题和正文原样保留。

保留：议题开启时 tab / FAB / 编辑弹层 / 提交 / 成功跳转全部不变；
普通错误（404/422 等）仍按原口径显示；应用库后台感知新版、
Release 窗口、设备码登录做完整、加速9 换源、错误日志一天一份、
Sync fork 状态条自动消失均保留。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
