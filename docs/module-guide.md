# 三人分工与平台任务拆分

> 请把“成员A / 成员B / 成员C”替换为小组三人的真实姓名和 GitHub 用户名。
> 代码已经按三个模块拆分；本文件用于说明每个人的责任边界、Issue 拆分、PR 归属和评审安排。

## 1. 分工总览

| 成员 | 角色 | 负责模块 | 主要文件 | 不负责 |
|---|---|---|---|---|
| 成员A | 图片采集、屏幕截图与裁剪 | 图片读取、方向处理、框选、裁剪、压缩、浏览器屏幕共享截图 | `js/image/crop.js`、`js/image/capture.js`、`css/crop.css`、`tests/image-crop.test.mjs`、`tests/capture.test.mjs`、`js/image/README.md` | 复习调度、页面流程、IndexedDB |
| 成员B | 查询、调度、统计与快捷键 | 分类树、分类过滤、到期队列、随机队列、复习间隔、正确率、Shift+N 快捷键匹配 | `js/core/query.js`、`schedule.js`、`stats.js`、`shortcuts.js`、`tests/core-*.test.mjs`、`tests/shortcut.test.mjs` | 图片裁剪、页面渲染、删除确认 |
| 成员C | 界面、存储与集成 | 页面、添加向导、快捷截图/粘贴接入、复习会话、正确/错误/撤销交互、IndexedDB、删除、文档 | `index.html`、`css/style.css`、`js/app/`、`docs/`、`README.md` | 复习间隔算法、裁剪几何算法 |

## 2. 模块边界与接口

### 图片裁剪模块输出

```js
loadImageSource(file, maxSide?) -> Promise<{ canvas, name, width, height, ... }>
new CropEditor({ container, onChange })
  .setSource(source)
  .getSelection() -> { x, y, width, height } | null
  .clearSelection()
  .cropToBlob(options) -> Promise<Blob | null>
  .destroy()
normalizeSelection(start, end, maxWidth, maxHeight) -> { x, y, width, height }
```

约束：不读写 IndexedDB，不直接操作全局状态；裁剪坐标单位为源画布像素。

### 查询调度模块输出

```js
normalizeCategory / categoryParts / categoryLabel
filterByCategory(questions, path)
buildCategoryTree(questions)
buildDueQueue(questions, today, path?)
buildRandomQueue(questions, path, count?, rng?)
sortByNewest(questions)

toDateString / addDays / initialSchedule / applyResult / isDue / daysOverdue
calculateCorrectRate(reviews) / calculateOverview(questions, reviews, today) / formatCorrectRate
```

约束：全部为纯函数；不依赖 DOM、IndexedDB 或浏览器状态。`applyResult` 只在最终提交时调用。

### 界面集成模块输出

- `storage.js`：`getAllQuestions`、`getAllReviews`、`addQuestion`、`saveReviewResult`、`deleteQuestion`；
- `app.js`：视图状态、事件委托、Add 向导、会话状态、正确/错误/撤销、删除确认；
- 约定：界面集成模块不重复实现查询调度模块的调度/过滤算法；只调用其返回结果。

## 3. Issue 拆分建议

### 图片裁剪模块的 Issue

| 编号 | 标题 | 验收 |
|---|---|---|
| A-1 | 支持读取 JPG/PNG/WebP 并规范方向与尺寸 | 手机竖拍照片方向正确；最长边不超过 1600px |
| A-2 | 实现题目/答案矩形框选组件 | 鼠标拖动可框选；反向拖拽正确；选区可清除 |
| A-3 | 裁剪并压缩为 JPEG Blob | 预览清晰；单张体积可控；透明背景不出现黑底 |
| A-4 | 补充裁剪几何测试 | `normalizeSelection` 覆盖反向、越界、零尺寸 |

### 查询调度模块的 Issue

| 编号 | 标题 | 验收 |
|---|---|---|
| B-1 | 分类路径规范与分类过滤 | 父分类包含全部子分类；空路径返回全部 |
| B-2 | 构建多级分类树并统计数量 | 节点计数为子树题目总数；无分类不丢失 |
| B-3 | 今日复习队列与随机队列 | 到期优先；随机不打乱原数组；不重复 |
| B-4 | 实现错误次数/连续答对与下次复习日期 | 首次明天；错误 +1；正确逐步延长；上限 30 天 |
| B-5 | 正确率与概览统计 | 正确率按已提交结果统计；无记录显示“—” |

### 界面集成模块的 Issue

| 编号 | 标题 | 验收 |
|---|---|---|
| C-1 | 页面框架与导航（今日复习/错题本/随机练习/统计） | 四个视图可切换；空状态正常 |
| C-2 | 添加错题向导（题目→答案→分类） | 可上传、框选、预览、保存；支持同图/另一张答案图 |
| C-3 | 分类树浏览全部错题 | 点击父分类显示其下全部错题 |
| C-4 | 复习/练习会话与正确/错误/撤销 | 显示答案后才出现按钮；改选/撤销不重复计数；提交后更新计划 |
| C-5 | 本地存储与删除确认 | 刷新后数据仍在；删除同时清图片和复习记录 |
| C-6 | 统计页、README、操作截图与集成测试 | 显示“正确率”；文档步骤可复现 |

## 4. PR 拆分与 Review 安排

建议每人 2—3 个 PR，不要一个人一次性提交所有内容：

| PR | 作者 | 内容 | Reviewer |
|---|---|---|---|
| `feat/crop-component` | 成员A | `js/image/crop.js`、`css/crop.css`、A 测试 | 成员B 或 C |
| `feat/query-and-schedule` | 成员B | `js/core/*`、B 测试 | 成员C 或 A |
| `feat/app-shell-and-storage` | 成员C | `index.html`、`css/style.css`、`js/app/*` | 成员A 或 B |
| `feat/correct-wrong-undo` | 成员C | 结果按钮、撤销、提交逻辑 | 成员B |
| `docs/readme-and-guide` | 成员C（或轮换） | README、docs、截图 | 成员A/B |

评审轮换：A 审 B、B 审 C、C 审 A；每个 PR 至少 1 个 Approve。每次 Review 至少确认：

- 是否只改了本模块范围；
- 是否有测试/手动验证；
- 是否引入了真实考试题或个人信息；
- 是否保留“提交前可撤销、提交后才更新”的语义。

## 5. 在 GitHub 上形成三个人贡献记录

最稳妥的流程：

1. 项目发起人先建立空仓库，并推送一个**最小初始提交**（README、LICENSE、目录结构、docs，不含全部模块实现），或者按团队实际情况先推送基础骨架；
2. 成员A 从 `main` 建分支，提交自己模块和测试，开 PR，由 B/C Review 后合并；
3. 成员B 同样提交查询/调度/统计模块，开 PR；
4. 成员C 提交界面/存储/文档，最后完成集成 PR；
5. 每人都至少有一个功能 PR、一次 review、一次测试或文档改动。

如果时间非常紧、所有文件需要由一个人先一次性推送到 `main`，则另外两位成员应各自完成：

- 在本人负责模块内做一次**真实的**测试补充、边界修复或文档修订；
- 从 `main` 建分支，提交 PR，由另一人 Review；
- 不要把“改错别字/只改 README 标题”当作唯一贡献。

> 说明：本项目在本地已先完成可运行版本，方便两天内交付；GitHub 上具体由谁提交哪些文件，应按你们真实的分工执行，不要伪造作者或合并记录。

## 6. 48 小时协作节奏（可按实际情况压缩）

| 时间 | 目标 |
|---|---|
| 0—2h | 建仓库、配置成员、确定数据结构和接口；建 Issue/看板 |
| 2—12h | A 完成裁剪；B 完成纯函数；C 搭页面与存储；各自提交首版 PR |
| 12—20h | 完成添加向导与会话流程；互相 Review，合并第一轮 |
| 20—30h | 补分类浏览、随机练习、删除确认、统计；补测试 |
| 30—40h | 发布 v0.1.0；更新 README、截图、演示脚本 |
| 40—48h | 报告、答辩演示和最终检查 |

## 7. Definition of Done

- [ ] 公开仓库，README 可按步骤运行；
- [ ] LICENSE、CONTRIBUTING、Issue/PR 模板存在；
- [ ] 每人至少 1 个功能 PR、1 次 Review、1 项测试或文档；
- [ ] `npm test` 通过；
- [ ] 添加错题、分类浏览、随机练习、正确/错误/撤销、到期复习、删除流程可用；
- [ ] 三人都能讲清自己负责的模块与一次具体修改；
- [ ] 仓库不包含真实考试题、私人图片、学号或密钥。
