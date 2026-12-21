# MistakeSnap · 错题剪贴本

> 不内置题库、不做 OCR 的图片错题本：**上传试卷照片 → 框选题目 → 框选答案 → 按错误次数安排复习。**

![Tests](https://img.shields.io/badge/tests-20%20passing-0f766e.svg)
![License](https://img.shields.io/badge/license-MIT-0f766e.svg)
![Version](https://img.shields.io/badge/version-v0.1.0-b57e2e.svg)

> 仓库：<https://github.com/zyf779/mistakesnap>（当前为团队协作基线，完整代码将由三位成员分别提交）
>
> 项目图标使用本地 `assets/favicon.svg`，界面不依赖任何在线字体或 CDN。

![MistakeSnap 今日复习界面](docs/screenshots/review-empty.png)

## 这是做什么的

错题常常散落在试卷、作业照片和聊天截图里。通用刷题 App 自带题库，无法贴合每个人的薄弱点；OCR 错题本又容易把公式、图形和手写内容识别错。

MistakeSnap 选择了一个更轻的路线：

- **不提供题库**：所有错题都由用户自己导入；
- **不做 OCR 和自动判分**：只保存“题目截图”和“答案截图”，复习时由用户按“正确 / 错误”记录结果；
- **本地优先**：图片以 Blob 存进浏览器 IndexedDB，不上传服务器；
- **按错误次数安排复习**：错得越多基础间隔越短，连续答对后逐步拉长；
- **多级分类**：按“科目 → 章节 → 知识点”浏览全部错题，也可以只针对某个分类随机练习。

## 功能

| 模块 | 说明 |
|---|---|
| 添加错题 | 上传 JPG/PNG/WebP 图片，框选题目区域，再从同一张图或另一张图框选答案区域 |
| 快捷截图 | 在页面内按 `Shift+N` 调用浏览器屏幕共享，截取当前帧进入添加；也可点“截图添加”或 `Ctrl+V` 粘贴截图 |
| 多级分类 | 导入时自动补建“科目 / 章节 / 知识点”，分类树显示子分类汇总数量 |
| 今日复习 | 显示今日待复习、已逾期、未来 3 天和错题总数，按到期/逾期与错误次数排序 |
| 全部错题 | 选择“全部错题”、科目、章节或知识点，查看对应范围的全部错题 |
| 随机练习 | 在指定分类范围内随机洗牌练习，可选全部 / 10 题 / 20 题 |
| 结果选择 | 显示答案后点击“正确”或“错误”；提交前可“撤销”或改选 |
| 复习计划 | 根据累计错误次数和连续答对次数计算下次复习日期，最长 30 天 |
| 正确率统计 | 正确率 = 正确提交次数 ÷ 已提交总次数；撤回、改选不会重复计数 |
| 删除错题 | 列表/详情页可删除单题；同时删除题目、答案图片和关联的复习记录 |
| 本地保存 | IndexedDB；刷新页面数据仍在，不上传服务器 |

**明确不做**：OCR、自动判分、内置题库、云同步、用户登录、回收站。

## 核心规则

### 复习间隔

每道错题记录 `wrongCount`（累计错误次数）和 `correctStreak`（连续答对次数）：

| 情况 | 更新 | 下次复习 |
|---|---|---|
| 首次导入 | `wrongCount = 1`，`correctStreak = 0` | 第 1 天后 |
| 点击“错误” | `wrongCount + 1`，`correctStreak = 0` | 第 1 天后 |
| 点击“正确” | `correctStreak + 1` | 今天 + `min(基础间隔 × 2^(correctStreak - 1), 30)` 天 |

基础间隔：

| 累计错误次数 | 基础间隔 |
|---|---|
| 1 次 | 3 天 |
| 2 次 | 2 天 |
| 3 次及以上 | 1 天 |

例如：首次导入的题明天复习；答对 1 次后 3 天后再复习；答对 2 次后 6 天后再复习；如果中途选“错误”，错误次数加 1，第二天重新复习。

### “正确 / 错误 / 撤销”的提交规则

- 显示答案后才出现“正确”“错误”按钮；
- 点击某个按钮后，“下一题 / 完成”才可用；
- 点击“撤销”会清除选择，按钮重新不可用；
- 点另一个按钮可以直接改选；
- **只有点击“下一题 / 完成”时，才提交最终选择并写入 IndexedDB**；
- 提交前撤回、改选不会产生额外记录，也不会重复更新错误次数或复习计划；
- 正确率按“已提交结果”计算，撤回和改选不计入。

## 快速开始

项目是纯静态网页，不需要后端、数据库和构建工具。

```powershell
# 进入项目目录
cd "C:\Users\lenovo\OneDrive\Desktop\计算机系统开源导论\项目"

# 启动本地静态服务器（任选一种）
python -m http.server 8080
# 或者：npx serve .
# Windows 也可以直接双击项目根目录的 start-local.bat：
# 自动启动本地服务并打开默认浏览器（需要 Python 3）
```

浏览器会自动打开 <http://localhost:8080>。如果服务已经在运行，脚本只会再次打开浏览器，不会重复启动服务；关闭控制台窗口即停止本地服务。推荐 Chrome / Edge 桌面版。

> 不要直接双击 `index.html`。ES Modules 在 `file://` 下通常会被浏览器拦截，使用本地 HTTP 服务或 GitHub Pages 即可。

### 测试

```powershell
npm test
# 等价于
node --test tests/image-crop.test.mjs tests/capture.test.mjs tests/core-query.test.mjs tests/core-schedule.test.mjs tests/core-stats.test.mjs tests/shortcut.test.mjs
```

当前 31 条单元测试覆盖裁剪几何、截图文件名与尺寸适配、快捷键匹配、分类过滤、分类树计数、到期队列、随机队列、复习间隔和正确率统计。

## 使用流程

### 1. 添加错题

1. 点击右上角“＋ 添加错题”；
2. 上传一张试卷/作业照片；
   - 或者按 `Shift+N`（页面内快捷键）→ 在浏览器弹出的共享选择框中选择屏幕/窗口/标签页 → 自动截取当前帧并进入第一步；
   - 也可以点击添加页的“截图添加”，或在添加第一步按 `Ctrl+V` 粘贴系统截图；
   - 如果取消共享或没有授权，仍然可以用“选择题目图片”上传；
3. 在图片上拖动框选题目区域，点击“下一步：框选答案”；
4. 从同一张图框选答案，或上传另一张答案图；
5. 填写科目、章节、知识点（可只填科目，留空归入“未分类”）；
6. 点击“保存错题”。

![框选题目](docs/screenshots/add-question-crop.png)

![分类保存](docs/screenshots/add-step3.png)

### 2. 今日复习

首页显示今日待复习和逾期数量。点击“开始复习”进入队列，先看题目图，点击“显示答案”后再选择“正确”或“错误”。

![今日复习](docs/screenshots/review-due.png)

### 3. 错题本

左侧分类树可选择“全部错题”、科目、章节或知识点；选中父分类时自动包含其下所有子分类。右侧列表支持查看详情和删除单题。

![分类浏览](docs/screenshots/browse-tree.png)

### 4. 随机练习

在“随机练习”页选择分类范围与题数，随机洗牌后开始。练习结果同样会更新错误次数、复习日期和正确率。

![随机练习设置](docs/screenshots/practice-setup.png)

### 5. 删除错题

列表或详情中的“删除”会弹出确认框；确认后题目、答案图片和这道题的复习记录一并删除，不可恢复。

![删除确认](docs/screenshots/delete-confirm.png)

### 6. 统计

“统计”页展示错题总数、今日待复习、已提交次数、正确率，以及按科目分布和当前复习规则。

![统计](docs/screenshots/stats.png)

## 数据与隐私

- 数据库：浏览器 IndexedDB，数据库名 `mistakesnap`；
- 题目记录 `questions` 中直接保存题目图片和答案图片的 Blob；
- 复习/练习记录保存在 `reviews` 中，用于正确率与统计；
- 删除题目时会同时删除其复习记录；
- 数据只存在当前浏览器、当前设备；清理站点数据、更换浏览器或使用无痕模式不会保留数据；
- 当前版本不提供云同步和导出备份，这是 v0.1.0 的已知限制。

> 仓库中的 `samples/demo-page.png` 是虚构测试图片，不是真实考试题；项目不内置任何题库。

## 技术栈

- HTML5 + CSS3 + 原生 JavaScript（ES Modules）
- Canvas：图片读取、框选、裁剪、压缩
- `getDisplayMedia`：浏览器屏幕共享截图（需用户授权，仅 HTTPS/localhost 可用）
- IndexedDB：本地保存图片 Blob 与复习记录
- Node.js 内置 `node:test`：纯函数单元测试
- 无运行时依赖、无构建步骤、无后端

浏览器要求：Chrome / Edge 等支持 ES Modules、Canvas `toBlob`、`createImageBitmap`、`getDisplayMedia` 和 IndexedDB 的现代浏览器。建议使用桌面版 Chrome/Edge。

> 快捷截图是**页面内快捷键**：必须先打开错题本页面并让页面获得焦点。浏览器会弹出共享屏幕/窗口选择框，用户确认后才能截图；网页无法注册系统级全局快捷键，也不能静默截屏。若需要“在任何软件中按一下快捷键就截图”，需要额外的桌面客户端或浏览器扩展。

## 目录结构

```text
项目/
├─ index.html
├─ css/
│  ├─ style.css              # 页面样式
│  └─ crop.css               # 裁剪组件样式
├─ js/
│  ├─ image/
│  │  ├─ crop.js             # 图片读取、框选、裁剪、压缩
│  │  └─ capture.js          # 浏览器屏幕共享截图
│  ├─ core/
│  │  ├─ query.js            # 分类树、分类过滤、到期/随机队列
│  │  ├─ schedule.js         # 错误次数、连续答对与复习间隔
│  │  ├─ stats.js            # 正确率与概览统计
│  │  └─ shortcuts.js        # Shift+N 快捷键匹配与输入框避让
│  └─ app/
│     ├─ storage.js          # IndexedDB 封装
│     └─ app.js              # 界面、向导、会话、删除与集成
├─ tests/                    # 单元测试
├─ docs/                     # 架构、测试清单、GitHub 操作指南
├─ samples/                  # 虚构演示图片
├─ .github/                  # Issue/PR 模板与 CI
├─ start-local.bat           # Windows 一键启动本地服务器（需要 Python 3）
├─ package.json
├─ LICENSE
└─ README.md
```

## 测试与验收

- 单元测试：`npm test`，覆盖裁剪几何、截图文件名与尺寸适配、快捷键匹配、分类查询、随机队列、复习调度和正确率统计；
- 手动验收清单：[docs/manual-test.md](docs/manual-test.md)；
- 浏览器端已验证：上传、题目/答案框选、保存、分类浏览、随机练习、正确→撤销→改选→错误提交、到期复习、正确率统计、删除确认、`Shift+N` 截图导入（模拟屏幕流）、`Ctrl+V` 粘贴截图。

## 已知限制与后续计划

- 不支持 OCR，图片里的文字不能搜索或编辑；
- 不支持 PDF、Word、HEIC 等格式；请先转为 JPG/PNG/WebP；
- 不支持云同步和导出备份；
- 没有回收站，删除不可恢复；
- 图片裁剪是矩形框选，不做旋转、透视校正和抠图；
- 快捷截图只在错题本页面内有效（`Shift+N`），不能在其他软件中全局触发；浏览器会弹出共享选择框，需要用户授权；
- 后续可考虑：图片重新裁剪、备份导出、按题型筛选、错题搜索、移动端手势优化、桌面端全局快捷键。

## 参与贡献

欢迎在 Issues 中提出问题和建议。提交代码前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md)；Issue/PR 模板位于 `.github/`。

## 许可证

本项目采用 [MIT License](LICENSE)。

## 版本

当前版本：v0.1.0（课程开源项目初始版本）。

GitHub 创建仓库、添加成员、分支与 PR 流程见 [docs/github-guide.md](docs/github-guide.md)。
