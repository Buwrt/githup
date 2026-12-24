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
- APK SHA-256：`797cb2281c11f761cda1f1de959410736d573fad9cd9ef8b3badae7a0f34466b`
- APK 大小：`1363265` B
- 源码指纹 `src_sha256`：`188f43e62ff0555c7b44c9c6a7f1c2129b9a7bc3772241ac0212a339af4328d8`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**按 NIX769/githup 的 README 路线图改写界面 + 固化启动更新口径**

### 一、MIUIX 视觉层（README 里 P1/P2 与外观面板那一档）

NIX769/githup 是 `Buwrt/githup` 的 fork，README 里立了 P0~P4 的
MIUIX（HyperOS 设计语言）路线图，并已落地一份 `css/miuix.css` 与
「设置 → 外观」面板。本轮把这份**已落地**的部分移植过来：

1. 新增 `app/src/main/assets/web/css/miuix.css`（21 KB / 661 行）：
   HyperOS 色板与大标题字重、卡片流与系统级圆角阴影、浅色 `#f5f5f5`
   与深色 `#000` 双主题、`cubic-bezier(.2,0,0,1)` 弹性缓动与按压缩放、
   六色强调色 / 三档圆角 / 动效关闭档、底栏与弹层组件样式。
2. `index.html` 在**所有样式最后**引入它，注明「只覆盖不修改，删掉这行
   即整体回滚」；`app.css` 一字节未动，浅色 theme-color 改 `#f5f5f5`。
3. `app.js` 深色 theme-color 改 `#000000`，新增 `App.applyAppearance()`，
   由 applyTheme 统一带着落 `data-accent / data-radius / data-motion`。
4. `page-user.js` 把设置页「主题外观 / iOS风格 / 代码字号」三行收成
   一行「外观」，点开是底部面板：深色模式、六色强调色、三档圆角、
   玻璃底栏、动效开关、代码字号，改完即时生效、摘要当场刷新、不重载。
5. `i18n-strings.js` 补 20 条英文词条，英文界面不冒中文。

**没有照搬 fork 的去署名改动**：`NIX769/githup` 把 QQ 群、赞赏码、
开源地址、反馈链接改成了它自己的。本轮只取外观面板那一段，
上述作者信息与我方近几十轮的下载位置、清理日志、当前形态等全部保留。

README 里 P3（完整组件库替换）、P4（图标重绘 / 字体排印 / 深色逐页校对）
仍是路线图，本轮未做；当前是「视觉层 + 外观面板」这一档。

### 二、启动更新口径（README 里那条「建议」）

先说事实：那段「打开软件的瞬间自动跟本仓库对比是不是最新版：已是最新版
时完全静默；有新版本才按版本号规则提醒；版本号不动也能发新版 —— 新包
传上去、改一下校验值，下次打开就收到提示（比对的是安装包指纹，不只是
版本号）」**本来就是本软件 README 与 updater.js 的既有能力**，
NIX769 fork 的 README 是从上游抄过去的。本轮不是新做，而是把它固化：

- `updater.js` 新增 `SILENT_WHEN_CURRENT`：`autoCheck` 在「没有更新 /
  拿不到数据 / 异常」三条路上直接返回，零 toast、零弹层。
- 新增纯函数 `contentUpdate(mine, expect)` 并导出，`check()` 用它判定
  「版本号没变但包换了」，读不到指纹时退化为只信版本号、不误报。
- 内容更新弹层补一句「版本号不用变，换包就会提醒 —— 比对的是安装包
  指纹，不只是版本号」，让这条口径在界面上看得见。
- 手动「检查更新」仍走 `manualCheck`，该给回执时照给。

保留：应用库后台感知新版、Release 窗口、议题关闭友好提示、设备码登录、
加速9 换源、错误日志一天一份、Sync fork 状态条自动消失全部不变。

按用户要求：先改 `Buwrt/githup-release`、再同步另两库；APK 只由私库构建，
三库发放页统一挂这同一枚包；版本号仍为 1.2.21 / 1002021。

## 三库关系

- `Buwrt/githup`：公开底座库，源码 + 底座 APK
- `Buwrt/githup-release`：私有构建 / 签名库，本版 APK 的唯一构建来源
- `Buwrt/2`：合并版源码仓（含 AI 引擎源码）。发放页统一挂私库构建的底座包，本版不含引擎

---
*以 `version.json` 为哈希权威；本文件不参与 APK 源码指纹计算。*
