/**
 * 查询调度模块 — 复习调度
 * ------------------------------------------------------------
 * 只包含纯函数：不依赖 DOM、不直接访问 IndexedDB。
 *
 * 规则（按自然日计算）：
 *   1. 首次导入：wrongCount = 1，correctStreak = 0，明天复习；
 *   2. 选择“错误”：wrongCount + 1，correctStreak 清零，明天复习；
 *   3. 选择“正确”：correctStreak + 1，间隔 =
 *        min(基础间隔 × 2^(correctStreak - 1), 30 天)
 *      基础间隔：错 1 次 = 3 天，错 2 次 = 2 天，错 3 次及以上 = 1 天。
 *
 * “正确/错误”由用户在查看答案后按键选择；只有点击“下一题/完成”才提交。
 */

export const MAX_REVIEW_INTERVAL_DAYS = 30;

/** 把本地日期格式化为 YYYY-MM-DD。 */
export function toDateString(date = new Date()) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** 解析 YYYY-MM-DD 为本地中午，避免夏令时造成的日期偏移。 */
export function parseDateString(dateString) {
  if (typeof dateString !== 'string') {
    throw new TypeError('日期必须是 YYYY-MM-DD 字符串');
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateString);
  if (!match) {
    throw new TypeError(`无效日期：${dateString}`);
  }
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(`${dateString}T12:00:00`);
  // Date 可能将不存在的日期自动进位，例如把 4 月 31 日转换为 5 月 1 日。
  if (date.getFullYear() !== year || date.getMonth() !== monthIndex || date.getDate() !== day) {
    throw new TypeError(`无效日期：${dateString}`);
  }
  return date;
}

/** 在日期字符串上增加若干自然日。 */
export function addDays(dateString, days) {
  const date = parseDateString(dateString);
  date.setDate(date.getDate() + days);
  return toDateString(date);
}

/** 计算 to - from 相差的自然日数量。 */
export function daysBetween(fromDateString, toDateStringValue) {
  const from = parseDateString(fromDateString);
  const to = parseDateString(toDateStringValue);
  return Math.round((to.getTime() - from.getTime()) / 86400000);
}

/** 错误次数对应的基础间隔（天）。错得越多，基础间隔越短。 */
export function baseIntervalDays(wrongCount) {
  const count = Number(wrongCount) || 1;
  if (count <= 1) return 3;
  if (count === 2) return 2;
  return 1;
}

/** 新导入错题的初始调度。 */
export function initialSchedule(today = toDateString()) {
  return {
    wrongCount: 1,
    correctStreak: 0,
    lastReviewedAt: null,
    nextReviewAt: addDays(today, 1),
  };
}

/**
 * 根据一次最终结果更新题目调度。
 * @param {object} question 原题（包含 wrongCount / correctStreak）
 * @param {'correct'|'wrong'} result 用户按下的最终结果
 * @param {string} today YYYY-MM-DD
 * @param {string} nowIso 提交时间
 */
export function applyResult(question, result, today = toDateString(), nowIso = new Date().toISOString()) {
  if (result !== 'correct' && result !== 'wrong') {
    throw new TypeError('result 必须是 correct 或 wrong');
  }

  const currentWrong = Math.max(1, Number(question.wrongCount) || 1);
  const currentStreak = Math.max(0, Number(question.correctStreak) || 0);

  if (result === 'wrong') {
    return {
      ...question,
      wrongCount: currentWrong + 1,
      correctStreak: 0,
      lastReviewedAt: today,
      nextReviewAt: addDays(today, 1),
      updatedAt: nowIso,
    };
  }

  const nextStreak = currentStreak + 1;
  const base = baseIntervalDays(currentWrong);
  const interval = Math.min(
    Math.round(base * 2 ** (nextStreak - 1)),
    MAX_REVIEW_INTERVAL_DAYS,
  );

  return {
    ...question,
    wrongCount: currentWrong,
    correctStreak: nextStreak,
    lastReviewedAt: today,
    nextReviewAt: addDays(today, interval),
    updatedAt: nowIso,
  };
}

/** 是否到期（已到期或已逾期）。 */
export function isDue(question, today = toDateString()) {
  return Boolean(question.nextReviewAt) && question.nextReviewAt <= today;
}

/** 逾期天数；未逾期返回 0。 */
export function daysOverdue(question, today = toDateString()) {
  if (!question.nextReviewAt) return 0;
  return Math.max(0, daysBetween(question.nextReviewAt, today));
}

/** 给界面用的间隔说明，避免界面重复实现规则。 */
export function intervalDescription(wrongCount) {
  const base = baseIntervalDays(wrongCount);
  return `基础间隔 ${base} 天，连续答对逐步延长，最长 ${MAX_REVIEW_INTERVAL_DAYS} 天`;
}
