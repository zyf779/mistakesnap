import test from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeCategory,
  categoryParts,
  categoryLabel,
  filterByCategory,
  buildCategoryTree,
  countUncategorized,
  buildDueQueue,
  buildRandomQueue,
  sortByNewest,
} from '../js/core/query.js';

const questions = [
  { id: 'q1', category: ['高等数学', '极限', '洛必达法则'], wrongCount: 3, nextReviewAt: '2026-12-19', createdAt: '2026-12-18T10:00:00.000Z' },
  { id: 'q2', category: ['高等数学', '极限', '等价无穷小'], wrongCount: 1, nextReviewAt: '2026-12-21', createdAt: '2026-12-18T11:00:00.000Z' },
  { id: 'q3', category: ['高等数学', '积分', '换元法'], wrongCount: 2, nextReviewAt: '2026-12-20', createdAt: '2026-12-18T12:00:00.000Z' },
  { id: 'q4', category: ['线性代数', '矩阵', '逆矩阵'], wrongCount: 4, nextReviewAt: '2026-12-22', createdAt: '2026-12-18T13:00:00.000Z' },
  { id: 'q5', category: ['', '', ''], wrongCount: 1, nextReviewAt: '2026-12-21', createdAt: '2026-12-18T14:00:00.000Z' },
];

test('normalizeCategory / categoryParts / categoryLabel 处理空值与空格', () => {
  assert.deepEqual(normalizeCategory([' 高等数学 ', '极限']), ['高等数学', '极限', '']);
  assert.deepEqual(categoryParts(['高等数学', '', '洛必达法则']), ['高等数学', '洛必达法则']);
  assert.equal(categoryLabel(['高等数学', '极限', ' ']), '高等数学 / 极限');
  assert.equal(categoryLabel([]), '未分类');
});

test('filterByCategory：空路径返回全部，父分类包含子分类', () => {
  assert.equal(filterByCategory(questions, []).length, 5);

  const math = filterByCategory(questions, ['高等数学']).map((q) => q.id);
  assert.deepEqual(math, ['q1', 'q2', 'q3']);

  const limits = filterByCategory(questions, ['高等数学', '极限']).map((q) => q.id);
  assert.deepEqual(limits, ['q1', 'q2']);

  const leaf = filterByCategory(questions, ['高等数学', '极限', '洛必达法则']).map((q) => q.id);
  assert.deepEqual(leaf, ['q1']);
});

test('buildCategoryTree：节点计数包含所有子分类', () => {
  const tree = buildCategoryTree(questions);
  assert.equal(tree.length, 2);

  const math = tree.find((node) => node.name === '高等数学');
  assert.equal(math.count, 3);
  assert.equal(math.children.find((node) => node.name === '极限').count, 2);
  assert.equal(math.children.find((node) => node.name === '积分').count, 1);

  const linear = tree.find((node) => node.name === '线性代数');
  assert.equal(linear.count, 1);
  assert.equal(countUncategorized(questions), 1);
});

test('buildDueQueue：只取到期/逾期题目并按优先级排序', () => {
  const due = buildDueQueue(questions, '2026-12-21');
  assert.deepEqual(due.map((q) => q.id), ['q1', 'q3', 'q2', 'q5']);

  const dueMath = buildDueQueue(questions, '2026-12-21', ['高等数学']);
  assert.deepEqual(dueMath.map((q) => q.id), ['q1', 'q3', 'q2']);
});

test('buildRandomQueue：范围正确、不重复，count 限制数量，rng 可复现', () => {
  const values = [0.1, 0.9, 0.4, 0.7, 0.2, 0.6, 0.3, 0.8, 0.5];
  let index = 0;
  const rng = () => values[index++ % values.length];

  const allMath = buildRandomQueue(questions, ['高等数学'], 0, rng);
  assert.equal(allMath.length, 3);
  assert.deepEqual(new Set(allMath.map((q) => q.id)), new Set(['q1', 'q2', 'q3']));

  const limited = buildRandomQueue(questions, ['高等数学', '极限'], 2, () => 0.2);
  assert.equal(limited.length, 2);
  assert.equal(new Set(limited.map((q) => q.id)).size, 2);
});

test('sortByNewest：按创建时间倒序', () => {
  assert.deepEqual(sortByNewest(questions).map((q) => q.id), ['q5', 'q4', 'q3', 'q2', 'q1']);
});
