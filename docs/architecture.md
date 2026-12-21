# MistakeSnap 架构与模块说明

## 1. 产品定位

MistakeSnap 是一个不内置题库、不做 OCR 的图片错题本：

- 用户上传试卷、作业或截图；
- 框选题目区域与答案区域，保存为两张裁剪图片；
- 按“科目 → 章节 → 知识点”建立多级分类；
- 在分类内浏览全部错题，或按错误次数/连续答对情况复习；
- 在指定分类内随机抽题练习；
- 用户查看答案后按“正确 / 错误”记录结果，提交前可撤销或改选；
- 全部数据保存在浏览器本地 IndexedDB。

项目刻意不做：

- 题库、OCR、自动判分、AI 推荐；
- 账号、后端、云同步、支付；
- 图片自由旋转、透视矫正、抠图；
- 回收站与跨设备同步。

## 2. 总体结构

```text
index.html
   │
   ├── css/style.css          界面集成模块：页面样式
   ├── css/crop.css           图片裁剪模块：裁剪组件样式
   │
   └── js/app/app.js     界面集成模块：界面与流程集成
         ├── js/image/crop.js      图片裁剪模块：图片读取、框选、裁剪、压缩
         ├── js/image/capture.js   图片裁剪模块：浏览器屏幕截图
         ├── js/core/query.js     查询调度模块：分类树、过滤、队列
         ├── js/core/schedule.js  查询调度模块：复习调度
         ├── js/core/stats.js     查询调度模块：正确率与概览
         ├── js/core/shortcuts.js 查询调度模块：Shift+N 快捷键匹配与输入框避让
         └── js/app/storage.js   界面集成模块：IndexedDB 存取
```

设计原则：

1. 图片裁剪模块和查询调度模块不直接操作页面状态；
2. 查询调度模块全部是纯函数，可在 Node 中独立测试；
3. 界面集成模块只通过公开函数调用图片裁剪模块和查询调度模块，不重复实现其算法；
4. 各模块通过明确的输入输出约定协作，避免多人同时修改同一文件。

## 3. 题目记录（questions）

IndexedDB 数据库：`mistakesnap`，版本 1。

`questions` object store（keyPath: `id`）：

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 题目唯一 ID，`q-...` |
| `category` | string[3] | `[科目, 章节, 知识点]`，未填写的层级为空字符串；科目留空时使用 `未分类` |
| `questionBlob` | Blob | 题目裁剪图（JPEG） |
| `answerBlob` | Blob | 答案裁剪图（JPEG） |
| `wrongCount` | number | 累计错误次数，初始为 1 |
| `correctStreak` | number | 上次答错后连续答对次数，初始为 0 |
| `lastReviewedAt` | string \| null | 最近一次提交结果的日期（YYYY-MM-DD） |
| `nextReviewAt` | string | 下次复习日期（YYYY-MM-DD） |
| `createdAt` | string | 创建时间（ISO） |
| `updatedAt` | string | 最近更新时间（ISO） |

### 为什么用 Blob + IndexedDB

localStorage 只适合少量文本，容量通常只有 5MB 左右；把图片转成 base64 存放很快会超限。IndexedDB 可以直接保存 Blob，也可以保存较大的题目集合，并能以事务方式同时更新题目和复习记录。

### 图片压缩

图片裁剪模块 在读取图片时先按最长边 1600px 缩放，并应用手机照片方向；裁剪输出为 JPEG，质量 0.86。这样在题目文字可读的前提下控制单张图片体积。

## 4. 复习记录（reviews）

`reviews` object store（keyPath: `id`），索引：`questionId`、`reviewedAt`。

| 字段 | 类型 | 说明 |
|---|---|---|
| `id` | string | 记录 ID，`r-...` |
| `questionId` | string | 关联题目 |
| `result` | `'correct' \| 'wrong'` | 用户按下的最终结果 |
| `mode` | `'review' \| 'practice'` | 来自复习计划还是随机练习 |
| `reviewedAt` | string | 提交时间（ISO） |
| `reviewDate` | string | 提交日期（YYYY-MM-DD） |

只有点击“下一题 / 完成”才调用 `saveReviewResult`，在一个 IndexedDB 事务里同时写入更新后的题目和一条复习记录。撤回、改选发生在提交前，不产生记录。

删除题目时，通过 `questionId` 索引删除它的所有复习记录，避免正确率统计出现无主记录。

## 5. 复习调度（查询调度模块）

模块：`js/core/schedule.js`。

```text
首次导入：wrongCount=1, correctStreak=0, nextReviewAt=明天
点击“错误”：wrongCount+1, correctStreak=0, nextReviewAt=明天
点击“正确”：correctStreak+1
  基础间隔 = wrongCount=1 ? 3天 : wrongCount=2 ? 2天 : 1天
  新间隔 = min(基础间隔 × 2^(correctStreak-1), 30天)
  nextReviewAt = 今天 + 新间隔
```

所有日期都按本地自然日、以 `YYYY-MM-DD` 字符串保存；与日期差值有关的计算使用本地中午以避免夏令时偏移。

## 6. 分类与队列（查询调度模块）

模块：`js/core/query.js`。

- `normalizeCategory(category)`：规范为 3 个字符串并清理首尾空格；
- `categoryParts(category)`：过滤空层级，用于展示与树形路径；
- `filterByCategory(questions, path)`：按路径前缀匹配，选中父分类自动包含所有子分类；
- `buildCategoryTree(questions)`：动态构建分类树，节点 `count` 为子树下的题目总数；
- `buildDueQueue(questions, today, path)`：筛选到期/逾期题目，按复习日期、错误次数排序；
- `buildRandomQueue(questions, path, count, rng)`：按分类过滤后用 Fisher-Yates 洗牌，`count <= 0` 表示全部，`rng` 可注入便于测试；
- `sortByNewest(questions)`：列表默认按创建时间倒序。

分类树没有单独建表，而是从 `category` 路径动态生成。这样导入时只需写入题目记录，不用预先维护分类表；代价是分类树是计算出来的，不能单独保存“空分类”。

## 7. 随机练习与复习的区别

| 项目 | 今日复习 | 随机练习 |
|---|---|---|
| 题目范围 | 所有 `nextReviewAt <= 今天` 的题 | 选定分类下的全部题（可选全部/10/20） |
| 顺序 | 到期/逾期优先，错误次数多优先 | Fisher-Yates 随机 |
| 结果记录 | 正确/错误提交后更新题目与复习计划 | 同样更新题目与复习计划 |
| 正确率 | 计入已提交结果 | 计入已提交结果 |
| 查看错题本 | 不改变任何复习数据 | — |

## 8. 添加错题向导

0. **快捷截图**：页面内按 `Shift+N` 或点击“截图添加” → `captureScreenFrame`（`getDisplayMedia`，需用户在浏览器弹窗中授权并选择屏幕/窗口/标签页）→ 当前帧 Canvas → PNG File；或在添加第一步按 `Ctrl+V` 粘贴剪贴板截图；取消或拒绝共享时保留当前页面和已有数据；
1. **选择题目图片**：`File` → `loadImageSource`（方向处理、缩放，得到规范源画布）；
2. **框选题目**：`CropEditor` 接收指针拖动，映射到源画布坐标，输出 `{x,y,width,height}`；
3. **确认题目**：`cropToBlob` 生成 JPEG Blob；
4. **框选答案**：默认复用题目源图，也可上传第二张图；同样框选并裁剪；
5. **分类保存**：填写科目/章节/知识点；校验后写入 IndexedDB；
6. **保存后**：进入错题本并定位到新分类。

题目与答案的裁剪区域都使用源画布像素坐标，避免 CSS 缩放导致坐标偏移。

## 9. 题目标题与分类

- 分类展示格式：`科目 / 章节 / 知识点`；
- 未填写科目时保存为 `未分类`；
- 知识点存在但章节为空时，界面阻止保存并提示先填写章节；
- 导入时如果分类不存在不会阻止保存，分类树会动态出现。

## 10. 错误处理

- IndexedDB 不可用、数据库打开失败：显示错误页和“重新加载”；
- 图片读取失败或格式不支持：Toast 提示；
- 屏幕截图被取消/拒绝授权：Toast 提示“已取消屏幕截图”，保留当前视图和已填数据；浏览器不支持 `getDisplayMedia` 时提示改用文件上传或粘贴；
- 粘贴内容不是图片：不拦截正常文本粘贴，不改变添加流程；
- 框选区域过小：不生成选区；
- 题目/答案裁剪失败：Toast 提示，保留当前步骤；
- 提交结果失败：保留当前题和选择，Toast 提示，可重试；
- 删除失败：恢复按钮，Toast 提示。

## 11. 已知设计取舍

1. 不做 OCR，因此无法搜索题目文字；换取了更低的实现风险和更好的公式/图形还原；
2. 不做自动判分，结果由用户按键记录；避免题库和答案格式解析的复杂度；
3. 使用本地 IndexedDB，不做云同步；换取“无需账号、图片不上传”的隐私与简单部署；
4. 提交前可撤销/改选，提交后不能跨题回退；保证记录、错误次数和复习计划的一致性；
5. 分类路径固定三级（JSON/数组结构可扩展），足够覆盖个人错题本，避免复杂分类管理；
6. 快捷截图采用页面内 `Shift+N` + 浏览器屏幕共享，而不是系统级全局快捷键；遵守浏览器安全模型，代价是必须停留在页面且需要一次授权选择，换来纯静态部署和不上传图片。

## 12. 后续扩展

- 图片重新裁剪/编辑；
- 导出备份（ZIP 或带图片的 JSON）；
- 题目搜索、按日期筛选；
- 更多统计（按知识点、按时间段）；
- 移动端手势与 PWA 离线安装；
- 如需系统级全局快捷键，可增加 Tauri/Electron 桌面客户端或浏览器扩展；
- 可选的“只练习，不改变复习计划”开关。
