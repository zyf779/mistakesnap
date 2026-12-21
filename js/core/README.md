# 查询调度模块 · 分类查询、复习调度与统计

负责文件：

- `js/core/query.js`
- `js/core/schedule.js`
- `js/core/stats.js`
- `js/core/shortcuts.js`
- `tests/core-query.test.mjs`
- `tests/core-schedule.test.mjs`
- `tests/core-stats.test.mjs`
- `tests/shortcut.test.mjs`

## 本模块做什么

1. 把分类规范为 `[科目, 章节, 知识点]`，按路径前缀过滤（父分类自动包含子分类）；
2. 从题目动态构建多级分类树并统计子树数量；
3. 生成今日复习队列和随机练习队列（Fisher-Yates，可按数量截断）；
4. 根据累计错误次数与连续答对次数计算下次复习日期；
5. 计算正确率与首页/统计页概览；
6. 匹配“截图添加错题”快捷键 `Shift+N`，并判断事件目标是否处于文本输入状态。

本模块**全部是纯函数**，不依赖 DOM、IndexedDB 或浏览器状态，可直接用 Node 测试。

## 核心规则

```text
首次导入：wrongCount=1, correctStreak=0, 下次复习=明天
错误：wrongCount+1, correctStreak=0, 下次复习=明天
正确：correctStreak+1
  基础间隔：错误 1 次→3 天；2 次→2 天；3 次及以上→1 天
  间隔 = min(基础间隔 × 2^(correctStreak-1), 30)
```

`applyResult` 只在用户点击“下一题/完成”时调用；撤销、改选不会调用。

## 对外接口

```js
// query.js
normalizeCategory / categoryParts / categoryLabel
filterByCategory(questions, path)
buildCategoryTree(questions)
buildDueQueue(questions, today, path?)
buildRandomQueue(questions, path?, count?, rng?)
sortByNewest(questions)

// schedule.js
toDateString / parseDateString / addDays / daysBetween
initialSchedule / applyResult / isDue / daysOverdue / baseIntervalDays

// stats.js
calculateCorrectRate(reviews) / calculateOverview(questions, reviews, today) / formatCorrectRate

// shortcuts.js
QUICK_CAPTURE_SHORTCUT = 'Shift+N'
isQuickCaptureShortcut(event) / isTypingTarget(target)
```

## 验证

```powershell
node --test tests/core-query.test.mjs tests/core-schedule.test.mjs tests/core-stats.test.mjs tests/shortcut.test.mjs
```

## 边界

- 日期按本地自然日，保存为 `YYYY-MM-DD`；
- 分类固定最多三级；
- 正确率 = 正确提交次数 ÷ 已提交总次数（无记录时显示“—”）；
- 随机队列返回新数组，不修改传入的题目数组。

更完整的接口与流程见 [docs/module-guide.md](../../docs/module-guide.md) 和 [docs/architecture.md](../../docs/architecture.md)。
