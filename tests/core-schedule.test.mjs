import test from 'node:test';
import assert from 'node:assert/strict';

import {
  applyResult,
  baseIntervalDays,
  initialSchedule,
  addDays,
  daysBetween,
  isDue,
  daysOverdue,
  toDateString,
  parseDateString,
  MAX_REVIEW_INTERVAL_DAYS,
} from '../js/core/schedule.js';

test('日期工具：格式化、解析、加减日期与差值', () => {
  assert.equal(toDateString(new Date(2026, 11, 21, 10, 0, 0)), '2026-12-21');
  assert.equal(addDays('2026-12-21', 1), '2026-12-22');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2026-12-19', '2026-12-21'), 2);
  assert.equal(parseDateString('2026-12-21').getFullYear(), 2026);
});

for (const input of ['2026-02-29', '2026-04-31', '2026-13-01', '2026-00-01', '2026-01-00']) {
  test(`initialSchedule：拒绝不存在的日期 ${input}`, () => {
    assert.throws(() => initialSchedule(input), /无效日期/);
  });
}

test('initialSchedule：闰年允许 2 月 29 日，次日为 3 月 1 日', () => {
  assert.equal(initialSchedule('2028-02-29').nextReviewAt, '2028-03-01');
});

test('initialSchedule：首次导入后明天复习', () => {
  assert.deepEqual(initialSchedule('2026-12-21'), {
    wrongCount: 1,
    correctStreak: 0,
    lastReviewedAt: null,
    nextReviewAt: '2026-12-22',
  });
});

test('基础间隔：错 1 次 3 天，错 2 次 2 天，错 3 次及以上 1 天', () => {
  assert.equal(baseIntervalDays(1), 3);
  assert.equal(baseIntervalDays(2), 2);
  assert.equal(baseIntervalDays(3), 1);
  assert.equal(baseIntervalDays(8), 1);
});

test('选择错误：错误次数加一、连续答对清零、明天复习', () => {
  const question = { id: 'q1', wrongCount: 2, correctStreak: 4, nextReviewAt: '2026-12-21' };
  const updated = applyResult(question, 'wrong', '2026-12-21', '2026-12-21T08:00:00.000Z');
  assert.equal(updated.wrongCount, 3);
  assert.equal(updated.correctStreak, 0);
  assert.equal(updated.nextReviewAt, '2026-12-22');
  assert.equal(updated.lastReviewedAt, '2026-12-21');
  assert.equal(updated.updatedAt, '2026-12-21T08:00:00.000Z');
});

test('选择正确：按错误次数与连续答对延长间隔', () => {
  let question = { id: 'q1', wrongCount: 1, correctStreak: 0 };

  let updated = applyResult(question, 'correct', '2026-12-21');
  assert.equal(updated.correctStreak, 1);
  assert.equal(updated.nextReviewAt, '2026-12-24'); // 3 天

  updated = applyResult(updated, 'correct', '2026-12-21');
  assert.equal(updated.correctStreak, 2);
  assert.equal(updated.nextReviewAt, '2026-12-27'); // 6 天

  updated = applyResult(updated, 'correct', '2026-12-21');
  assert.equal(updated.correctStreak, 3);
  assert.equal(updated.nextReviewAt, '2027-01-02'); // 12 天
});

test('错误次数越多，基础间隔越短；最长不超过 30 天', () => {
  const q = { id: 'q3', wrongCount: 3, correctStreak: 0 };
  let updated = applyResult(q, 'correct', '2026-12-21');
  assert.equal(updated.nextReviewAt, '2026-12-22'); // 1 天

  updated = applyResult(updated, 'correct', '2026-12-21');
  assert.equal(updated.nextReviewAt, '2026-12-23'); // 2 天

  let long = { id: 'q4', wrongCount: 3, correctStreak: 8 };
  updated = applyResult(long, 'correct', '2026-12-21');
  assert.equal(updated.nextReviewAt, addDays('2026-12-21', MAX_REVIEW_INTERVAL_DAYS));
});

test('isDue / daysOverdue：到期与逾期判断', () => {
  assert.equal(isDue({ nextReviewAt: '2026-12-21' }, '2026-12-21'), true);
  assert.equal(isDue({ nextReviewAt: '2026-12-22' }, '2026-12-21'), false);
  assert.equal(daysOverdue({ nextReviewAt: '2026-12-18' }, '2026-12-21'), 3);
  assert.equal(daysOverdue({ nextReviewAt: '2026-12-22' }, '2026-12-21'), 0);
});

test('无效结果类型会抛错', () => {
  assert.throws(() => applyResult({ id: 'x' }, 'maybe', '2026-12-21'), /correct 或 wrong/);
});
