/**
 * 查询调度模块 — 正确率与概览统计
 * ------------------------------------------------------------
 * “正确率”按已提交的结果统计：正确次数 ÷ 提交总次数。
 * 提交前撤销/改选不会产生记录；只有点击“下一题/完成”才计入。
 */

import { addDays } from './schedule.js?v=20261221';

/** 计算已提交结果中的正确率；没有记录时 rate 为 null。 */
export function calculateCorrectRate(reviews = []) {
  const total = reviews.length;
  const correct = reviews.filter((review) => review.result === 'correct').length;
  return {
    total,
    correct,
    wrong: total - correct,
    rate: total > 0 ? correct / total : null,
  };
}

/** 首页/统计页的总体卡片。 */
export function calculateOverview(questions = [], reviews = [], today) {
  const dueCount = questions.filter(
    (question) => Boolean(question.nextReviewAt) && question.nextReviewAt <= today,
  ).length;
  const overdueCount = questions.filter(
    (question) => Boolean(question.nextReviewAt) && question.nextReviewAt < today,
  ).length;

  let upcomingCount = 0;
  for (const question of questions) {
    if (!question.nextReviewAt) continue;
    if (question.nextReviewAt > today && question.nextReviewAt <= addDays(today, 3)) {
      upcomingCount += 1;
    }
  }

  return {
    totalQuestions: questions.length,
    dueCount,
    overdueCount,
    upcomingCount,
    ...calculateCorrectRate(reviews),
  };
}

/** 正确率文本：无记录时显示 “—”。 */
export function formatCorrectRate(rate) {
  if (rate === null || rate === undefined || Number.isNaN(rate)) return '—';
  return `${Math.round(rate * 100)}%`;
}
