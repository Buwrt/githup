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
- APK SHA-256：`1cfb257149c8fc4ce3bcb2fcdd839a93b51779045697816c80e9f4b551344734`
- APK 大小：`1419083` B
- 源码指纹 `src_sha256`：`7ebf8aa3644d7c8ac0ae631bc28fb2620a54328b8dff83bba40cb1226036dac7`
- 官方签名证书未变（同版本换包，可直接覆盖安装）

## 本轮内容

**修复「高级设置」页签栏滑不动**

### 根因

不是 touch 事件被吞：`.seg` 基础样式是 `overflow:hidden` +
`button{flex:1;white-space:nowrap}`。9 个页签均分一屏宽度，
超出的部分被直接裁掉，容器里根本没有可滚动的内容 —— 所以怎么滑都不动。
截图里「变量与」被切断正是这一刀。

### 改法

- `segBar()` 在页签数 >= 5 时自动加 `seg-scroll` 类
- `.seg.seg-scroll` 横向滚动 + 惯性 + `overscroll-behavior-x:contain`，
  滚动条隐藏；按钮改 `flex:none; width:auto` 按文字宽排开
- `scrollSegActive()` 直接赋值 `scrollLeft` 把选中项带到视野中间（instant，
  不依赖 CSS smooth，避免接口重绘时「滚过去又弹回最左」）
- 补 `.on` 选中态高亮；等分小控件（三档主题等）完全不变

### 验证

jsdom 10 项断言（9 项齐全 / 末项可达 / 点击滚动 / 等分控件不变）全过，
2 个前端文件 `node --check` 与 CSS 花括号平衡全过。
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
