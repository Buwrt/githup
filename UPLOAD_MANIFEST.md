# 源码与 APK 上传清单 · Buwrt/githup

> 本文件由同步流程写入，用于直接核对「源码和 APK 到底传没传」。
> 同步时间：2026-12-25（北京时间）

## 这个库里有什么

| 类别 | 位置 | 状态 |
|---|---|---|
| 源码 | `app/src/main/`、`tools/`、`apk/`、工作流等（仓库共 222 个文件） | ✅ 已上传 |
| 本版 APK | `apk/githup-v1.2.21.apk`（本体，1.3MB）+ `apk/githup-v1.2.21.apk.sha256` | ✅ 已上传（三库同一枚包） |
| 校验清单 | `apk/githup-v1.2.21.apk.sha256`、`version.json` | ✅ 已上传 |
| Release 附件 | Releases → `v1.2.21` | ✅ 已上传 |

## 本版产物

- 版本 `1.2.21` / `versionCode 1002021` / 包名 `com.hubmobile.app` / 软件名 `githup`
- APK SHA-256：`4d00733605d8a03d4c82a0bcebb3654a92d8bf833dcf30a24032f5ad9034517d`
- APK 大小：`1385211` B
- 源码指纹 `src_sha256`：`63ea645878510d67710a558ba82b852a0772d9a323106c94be1ab6cef1222067`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**按官网功能清单补齐（新增 `page-extras.js`，10 个页面）**

入口按合适的位置挂：仓库「更多」菜单、仓库设置页「高级设置」按钮、
PR 详情页的操作菜单；路由在 `app.js` 的 `EXTRA_PAGES` 注册。

真做的（走官方 REST / GraphQL，403/404 都给中文说明卡）：
1. Discussions：列表/分类筛选/发帖/详情/回复/点赞/标为答案（GraphQL）
2. Insights：浏览/克隆/提交活跃/贡献者/语言占比/依赖图 SBOM
3. Security：Dependabot、代码扫描、密钥扫描三类告警 + 标记忽略
4. Projects：Projects V2 看板只读浏览
5. 高级设置：分支保护只读、Webhooks 增删改与测试投递、Pages 启停、
   部署密钥增删、Actions 变量增删改 + 密钥只读列表
6. 仓库内代码搜索（/search/code，点结果直接跳文件）
7. Codespaces：列表、新建、启动/停止/删除
8. PR 里直接编辑文件并提交到 PR 来源分支
9. 设备锁：JsBridge 用系统 KeyguardManager 确认设备凭据，
   PIN/图案/指纹/人脸由系统验证，App 不接触生物数据

只给说明卡 + 网页端入口（不摆假按钮）：
- Copilot Chat / 把 Issue 指派给 Copilot / Copilot 代码评审：官方内部接口 + 订阅
- 远程登出会话：GitHub 没有公开 REST 接口
- 秒级真推送：GitHub 不向第三方客户端推事件，Webhook 要自建服务器，
  而本软件要求不增添任何服务器；现有 15 分钟后台轮询 + 系统通知已是上限

英文界面补 177 条词条；`guard/assets.sha` 41 条；
MIUIX 视觉层、应用库后台感知、Release 窗口、议题关闭提示、设备码登录、
加速9 换源、错误日志一天一份、Sync fork 状态条自动消失全部保留。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
