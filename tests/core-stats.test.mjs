import test from 'node:test';
import assert from 'node:assert/strict';

import {
  calculateCorrectRate,
  calculateOverview,
  formatCorrectRate,
} from '../js/core/stats.js';

test('calculateCorrectRate：按提交结果计算正确率', () => {
  assert.deepEqual(calculateCorrectRate([]), { total: 0, correct: 0, wrong: 0, rate: null });

  const stats = calculateCorrectRate([
    { result: 'correct' },
    { result: 'wrong' },
    { result: 'correct' },
  ]);
  assert.deepEqual(stats, { total: 3, correct: 2, wrong: 1, rate: 2 / 3 });
});

test('formatCorrectRate：无记录显示破折号，有记录四舍五入', () => {
  assert.equal(formatCorrectRate(null), '—');
  assert.equal(formatCorrectRate(0), '0%');
  assert.equal(formatCorrectRate(2 / 3), '67%');
});

test('calculateOverview：累计题目、待复习、逾期、未来三天与正确率', () => {
  const questions = [
    { nextReviewAt: '2026-12-21' },
    { nextReviewAt: '2026-12-19' },
    { nextReviewAt: '2026-12-23' },
    { nextReviewAt: '2026-12-20' },
    { nextReviewAt: '2026-12-28' },
  ];
  const reviews = [{ result: 'correct' }, { result: 'wrong' }];

  const overview = calculateOverview(questions, reviews, '2026-12-21');
  assert.equal(overview.totalQuestions, 5);
  assert.equal(overview.dueCount, 3);
  assert.equal(overview.overdueCount, 2);
  assert.equal(overview.upcomingCount, 1);
  assert.equal(overview.total, 2);
  assert.equal(overview.correct, 1);
  assert.equal(overview.rate, 0.5);
});
