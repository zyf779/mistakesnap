/**
 * 界面集成模块 — 界面、页面流程与集成
 * ------------------------------------------------------------
 * 负责：
 *   - 页面导航与四个视图：今日复习 / 错题本 / 随机练习 / 统计
 *   - 添加错题向导（上传 → 框选题目 → 框选答案 → 分类保存）
 *   - 复习/随机练习会话与“正确/错误/撤销/下一题”交互
 *   - 删除错题确认与 IndexedDB 集成
 *   - 图片 Object URL 缓存与回收
 *
 * 说明：图片裁剪在 image/crop.js；查询/调度/统计在 core/。
 */

import {
  CropEditor,
  loadImageSource,
} from '../image/crop.js?v=20261221';
import {
  captureScreenFrame,
  isScreenCaptureSupported,
} from '../image/capture.js?v=20261221f';
import {
  isQuickCaptureShortcut,
  isTypingTarget,
  QUICK_CAPTURE_SHORTCUT,
} from '../core/shortcuts.js?v=20261221f';
import {
  normalizeCategory,
  categoryParts,
  categoryLabel,
  filterByCategory,
  buildCategoryTree,
  buildDueQueue,
  buildRandomQueue,
  sortByNewest,
} from '../core/query.js?v=20261221';
import {
  toDateString,
  initialSchedule,
  addDays,
  applyResult,
  isDue,
  daysOverdue,
} from '../core/schedule.js?v=20261221';
import {
  calculateOverview,
  formatCorrectRate,
} from '../core/stats.js?v=20261221';
import {
  getAllQuestions,
  getAllReviews,
  addQuestion,
  saveReviewResult,
  deleteQuestion,
} from './storage.js?v=20261221';

const app = document.querySelector('#app');
const modalRoot = document.querySelector('#modalRoot');
const toastEl = document.querySelector('#toast');
const headerAddButton = document.querySelector('#headerAddBtn');

const state = {
  questions: [],
  reviews: [],
  view: 'review', // review | browse | practice | stats | add
  selectedBrowsePath: [],
  selectedPracticePath: [],
  practiceCount: 0,
  session: null,
  add: null,
  loading: true,
  error: null,
  deletingId: null,
};

const objectUrlCache = new Map();
let toastTimer = null;
let capturePending = false;

const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character]));

const pathKey = (path = []) => JSON.stringify(path || []);
const encodePath = (path = []) => encodeURIComponent(JSON.stringify(path || []));
const decodePath = (value = '[]') => {
  try {
    const parsed = JSON.parse(decodeURIComponent(value));
    return Array.isArray(parsed) ? parsed.filter(Boolean) : [];
  } catch {
    return [];
  }
};
const today = () => toDateString();
const prettyDate = (dateString) => {
  if (!dateString) return '—';
  const parts = dateString.split('-');
  if (parts.length !== 3) return dateString;
  return `${Number(parts[1])}月${Number(parts[2])}日`;
};

function makeId(prefix = 'q') {
  if (globalThis.crypto?.randomUUID) return `${prefix}-${crypto.randomUUID()}`;
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function findQuestion(id) {
  return state.questions.find((question) => question.id === id) || null;
}

function getImageUrl(question, kind = 'question') {
  const key = `${question.id}:${kind}`;
  if (objectUrlCache.has(key)) return objectUrlCache.get(key);
  const blob = kind === 'answer' ? question.answerBlob : question.questionBlob;
  if (!blob) return '';
  const url = URL.createObjectURL(blob);
  objectUrlCache.set(key, url);
  return url;
}

function revokeQuestionUrls(id) {
  for (const kind of ['question', 'answer']) {
    const key = `${id}:${kind}`;
    if (objectUrlCache.has(key)) {
      URL.revokeObjectURL(objectUrlCache.get(key));
      objectUrlCache.delete(key);
    }
  }
}

function toast(message, tone = 'info') {
  if (!toastEl) return;
  toastEl.textContent = message;
  toastEl.dataset.tone = tone;
  toastEl.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('is-visible'), 2800);
}

/* ---------------------------------------------------------------------------
 * 数据加载与总体渲染
 * ------------------------------------------------------------------------- */

async function loadData() {
  state.loading = true;
  state.error = null;
  render();

  try {
    const [questions, reviews] = await Promise.all([getAllQuestions(), getAllReviews()]);
    state.questions = sortByNewest(questions);
    state.reviews = reviews;
    state.loading = false;
    state.error = null;
    render();
  } catch (error) {
    state.loading = false;
    state.error = error?.message || '读取本地数据失败';
    render();
  }
}

function highlightNav(view) {
  document.querySelectorAll('[data-nav]').forEach((button) => {
    const active = button.dataset.nav === view;
    button.classList.toggle('is-active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
}

function render() {
  if (state.loading) {
    app.innerHTML = `
      <section class="state-screen">
        <div class="loading-ring" aria-hidden="true"></div>
        <h1 class="page-title">正在打开错题本</h1>
        <p class="page-subtitle">读取本地数据中…</p>
      </section>`;
    highlightNav('');
    return;
  }

  if (state.error) {
    app.innerHTML = `
      <section class="state-screen">
        <div class="eyebrow">加载失败</div>
        <h1 class="page-title">无法打开本地错题</h1>
        <p class="page-subtitle">${escapeHtml(state.error)}</p>
        <div class="hero-actions">
          <button class="btn btn-primary" data-action="retry-load">重新加载</button>
          <button class="btn btn-ghost" data-action="show-storage-help">存储说明</button>
        </div>
      </section>`;
    highlightNav('');
    return;
  }

  if (state.session) {
    highlightNav(state.session.mode);
    renderSession();
    return;
  }

  if (state.view === 'review') {
    highlightNav('review');
    renderReview();
  } else if (state.view === 'browse') {
    highlightNav('browse');
    renderBrowse();
  } else if (state.view === 'practice') {
    highlightNav('practice');
    renderPracticeSetup();
  } else if (state.view === 'stats') {
    highlightNav('stats');
    renderStats();
  } else if (state.view === 'add') {
    highlightNav('');
    renderAdd();
  } else {
    state.view = 'review';
    highlightNav('review');
    renderReview();
  }
}

/* ---------------------------------------------------------------------------
 * 导航
 * ------------------------------------------------------------------------- */

function leaveSessionIfNeeded() {
  if (!state.session) return true;
  if (state.session.committing) {
    toast('正在保存本题结果，请稍候', 'info');
    return false;
  }
  if (!state.session.done && state.session.selectedResult) {
    const confirmed = window.confirm('当前题的选择还没有提交，退出后不会保存。');
    if (!confirmed) return false;
  }
  const mode = state.session.mode;
  state.session = null;
  state.view = mode === 'practice' ? 'practice' : 'review';
  return true;
}

function navigate(view) {
  if (view === 'add') {
    openAddView();
    return;
  }
  if (!leaveSessionIfNeeded()) return;
  if (state.view === 'add') cleanupAdd();
  state.view = view;
  if (view === 'review') {
    // 重新进入时从新数据生成今日列表
  }
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function openAddView() {
  if (!leaveSessionIfNeeded()) return;
  if (state.view === 'add' && state.add) return;
  cleanupAdd();
  initAddState();
  state.view = 'add';
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

/* ---------------------------------------------------------------------------
 * 今日复习
 * ------------------------------------------------------------------------- */

function renderScheduleBadge(question) {
  const currentToday = today();
  const overdue = daysOverdue(question, currentToday);
  if (overdue > 0) return `<span class="badge badge-danger">逾期 ${overdue} 天</span>`;
  if (isDue(question, currentToday)) return `<span class="badge badge-warm">今日到期</span>`;
  return `<span class="badge badge-cool">${prettyDate(question.nextReviewAt)} 复习</span>`;
}

function renderQuestionCard(question) {
  const cat = categoryLabel(question.category);
  return `
    <article class="q-card" data-id="${escapeHtml(question.id)}">
      <button type="button" class="q-thumb" data-action="open-detail" data-id="${escapeHtml(question.id)}" aria-label="查看错题详情">
        <img src="${getImageUrl(question, 'question')}" alt="错题图片" loading="lazy" />
      </button>
      <div class="q-body">
        <div class="q-topline">
          <span class="q-category" title="${escapeHtml(cat)}">${escapeHtml(cat)}</span>
          ${renderScheduleBadge(question)}
        </div>
        <div class="q-meta">
          <span>错误 <strong>${Number(question.wrongCount) || 0}</strong> 次</span>
          <span class="dot-sep"></span>
          <span>连续答对 <strong>${Number(question.correctStreak) || 0}</strong> 次</span>
        </div>
        <div class="q-actions">
          <button type="button" class="btn btn-quiet btn-small" data-action="open-detail" data-id="${escapeHtml(question.id)}">查看</button>
          <button type="button" class="btn btn-quiet btn-small btn-danger-text" data-action="delete-question" data-id="${escapeHtml(question.id)}">删除</button>
        </div>
      </div>
    </article>`;
}

function renderReview() {
  const overview = calculateOverview(state.questions, state.reviews, today());
  const due = buildDueQueue(state.questions, today());
  const dateLabel = new Intl.DateTimeFormat('zh-CN', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  }).format(new Date());

  app.innerHTML = `
    <section class="view review-view">
      <div class="hero">
        <div class="hero-copy">
          <div class="eyebrow">${escapeHtml(dateLabel)}</div>
          <h1 class="page-title">今日复习</h1>
          ${
            state.questions.length
              ? `<p class="hero-note">按错误次数和连续答对情况安排复习。今天有 <strong>${overview.dueCount}</strong> 道题等待回顾。</p>`
              : `<p class="hero-note">还没有错题。添加第一张题目图片，开始建立自己的错题本。</p>`
          }
          <div class="hero-actions">
            ${
              due.length
                ? `<button type="button" class="btn btn-primary btn-lg" data-action="start-review">开始复习 · ${due.length} 题</button>`
                : ''
            }
            ${
              state.questions.length
                ? `<button type="button" class="btn btn-ghost btn-lg" data-action="go-practice">随机练习</button>`
                : `<button type="button" class="btn btn-primary btn-lg" data-action="go-add">添加第一道错题</button>`
            }
            ${
              state.questions.length
                ? `<button type="button" class="btn btn-quiet btn-lg" data-action="go-browse">查看全部错题</button>`
                : ''
            }
          </div>
        </div>
        <div class="hero-mark" aria-hidden="true">
          <span class="crop-corner top-left"></span>
          <span class="crop-corner top-right"></span>
          <span class="crop-corner bottom-left"></span>
          <span class="crop-corner bottom-right"></span>
          <span class="hero-mark-number">${overview.dueCount}</span>
          <span class="hero-mark-label">待复习</span>
        </div>
      </div>

      <div class="stat-grid">
        <div class="stat-card tone-teal">
          <span class="stat-label">今日待复习</span>
          <span class="stat-value">${overview.dueCount}</span>
          <span class="stat-note">含已逾期题目</span>
        </div>
        <div class="stat-card tone-coral">
          <span class="stat-label">已逾期</span>
          <span class="stat-value">${overview.overdueCount}</span>
          <span class="stat-note">优先安排回顾</span>
        </div>
        <div class="stat-card tone-amber">
          <span class="stat-label">未来 3 天</span>
          <span class="stat-value">${overview.upcomingCount}</span>
          <span class="stat-note">即将到期</span>
        </div>
        <div class="stat-card tone-slate">
          <span class="stat-label">错题总数</span>
          <span class="stat-value">${overview.totalQuestions}</span>
          <span class="stat-note">已保存的错题</span>
        </div>
      </div>

      <section class="section-block">
        <div class="section-heading">
          <div>
            <div class="eyebrow">Review queue</div>
            <h2>今日待复习</h2>
          </div>
          <span class="section-count">${due.length} 题</span>
        </div>
        ${
          due.length
            ? `<div class="question-list">${due.map(renderQuestionCard).join('')}</div>`
            : state.questions.length
              ? `<div class="empty-card">
                  <div class="empty-symbol">✓</div>
                  <h3>今天没有到期错题</h3>
                  <p>可以休息一下，或者选择一个分类随机练习。</p>
                  <div class="empty-actions">
                    <button type="button" class="btn btn-primary" data-action="go-practice">去随机练习</button>
                    <button type="button" class="btn btn-ghost" data-action="go-browse">浏览错题本</button>
                  </div>
                </div>`
              : `<div class="empty-card">
                  <div class="empty-symbol">＋</div>
                  <h3>从第一道错题开始</h3>
                  <p>上传一张试卷或作业照片，框选题目和答案即可保存。</p>
                  <div class="empty-actions">
                    <button type="button" class="btn btn-primary" data-action="go-add">添加错题</button>
                  </div>
                </div>`
        }
      </section>
    </section>`;
}

/* ---------------------------------------------------------------------------
 * 分类树与错题本
 * ------------------------------------------------------------------------- */

function renderTreeMarkup(questions, selectedPath, action) {
  const nodes = buildCategoryTree(questions);
  const activeKey = pathKey(selectedPath);
  const rootActive = selectedPath.length === 0;

  const renderNodes = (list, depth) =>
    list
      .map(
        (node) => `
      <div class="tree-branch">
        <button type="button"
          class="tree-node-btn ${pathKey(node.path) === activeKey ? 'is-active' : ''}"
          data-action="${action}"
          data-path="${encodePath(node.path)}"
          style="--depth:${depth}">
          <span class="tree-name">${escapeHtml(node.name)}</span>
          <span class="tree-count">${node.count}</span>
        </button>
        ${
          node.children.length
            ? `<div class="tree-children">${renderNodes(node.children, depth + 1)}</div>`
            : ''
        }
      </div>`,
      )
      .join('');

  return `
    <div class="tree" role="tree" aria-label="错题分类">
      <button type="button"
        class="tree-node-btn tree-root-btn ${rootActive ? 'is-active' : ''}"
        data-action="${action}"
        data-path="${encodePath([])}">
        <span class="tree-name">全部错题</span>
        <span class="tree-count">${questions.length}</span>
      </button>
      <div class="tree-children">${renderNodes(nodes, 1)}</div>
    </div>`;
}

function renderBrowse() {
  if (state.questions.length === 0) {
    app.innerHTML = `
      <section class="view">
        <div class="view-heading">
          <div><div class="eyebrow">错题本</div><h1 class="page-title">全部错题</h1></div>
          <button type="button" class="btn btn-primary" data-action="go-add">＋ 添加错题</button>
        </div>
        <div class="empty-card">
          <div class="empty-symbol">≡</div>
          <h3>错题本还是空的</h3>
          <p>添加第一道错题后，可以在这里按科目、章节、知识点查看全部错题。</p>
          <div class="empty-actions"><button type="button" class="btn btn-primary" data-action="go-add">添加第一道错题</button></div>
        </div>
      </section>`;
    return;
  }

  let selectedPath = state.selectedBrowsePath.filter(Boolean);
  if (selectedPath.length && filterByCategory(state.questions, selectedPath).length === 0) {
    selectedPath = [];
    state.selectedBrowsePath = [];
  }

  const scope = sortByNewest(filterByCategory(state.questions, selectedPath));
  const title = selectedPath.length ? categoryLabel(selectedPath) : '全部错题';

  app.innerHTML = `
    <section class="view">
      <div class="view-heading">
        <div>
          <div class="eyebrow">错题本</div>
          <h1 class="page-title">${escapeHtml(title)}</h1>
          <p class="page-subtitle">按科目、章节、知识点浏览全部错题，选中父分类会包含其下所有子分类。</p>
        </div>
        <div class="heading-actions">
          <button type="button" class="btn btn-ghost" data-action="practice-current" ${scope.length ? '' : 'disabled'}>随机练习当前分类</button>
          <button type="button" class="btn btn-primary" data-action="go-add">＋ 添加错题</button>
        </div>
      </div>

      <div class="browse-layout">
        <aside class="panel category-panel">
          <div class="panel-heading">
            <h2>分类</h2>
            <span class="panel-caption">${state.questions.length} 题</span>
          </div>
          ${renderTreeMarkup(state.questions, selectedPath, 'select-browse')}
        </aside>
        <div class="browse-main">
          <div class="list-toolbar">
            <div><strong>${scope.length}</strong> 道错题</div>
            <div class="toolbar-right">
              <button type="button" class="btn btn-ghost btn-small" data-action="practice-current" ${scope.length ? '' : 'disabled'}>随机练习</button>
            </div>
          </div>
          ${
            scope.length
              ? `<div class="question-list">${scope.map(renderQuestionCard).join('')}</div>`
              : `<div class="empty-card"><div class="empty-symbol">∅</div><h3>这个分类下暂时没有错题</h3><p>可以切换其他分类，或添加一道新错题。</p></div>`
          }
        </div>
      </div>
    </section>`;
}

/* ---------------------------------------------------------------------------
 * 随机练习设置
 * ------------------------------------------------------------------------- */

function renderPracticeSetup() {
  if (state.questions.length === 0) {
    app.innerHTML = `
      <section class="view">
        <div class="view-heading">
          <div><div class="eyebrow">随机练习</div><h1 class="page-title">随机练习</h1></div>
        </div>
        <div class="empty-card">
          <div class="empty-symbol">↻</div>
          <h3>还没有可以练习的错题</h3>
          <p>先添加错题，再回来选择科目、章节或知识点进行随机练习。</p>
          <div class="empty-actions"><button type="button" class="btn btn-primary" data-action="go-add">添加错题</button></div>
        </div>
      </section>`;
    return;
  }

  let selectedPath = state.selectedPracticePath.filter(Boolean);
  if (selectedPath.length && filterByCategory(state.questions, selectedPath).length === 0) {
    selectedPath = [];
    state.selectedPracticePath = [];
  }

  const scope = filterByCategory(state.questions, selectedPath);
  const title = selectedPath.length ? categoryLabel(selectedPath) : '全部错题';

  app.innerHTML = `
    <section class="view">
      <div class="view-heading">
        <div>
          <div class="eyebrow">随机练习</div>
          <h1 class="page-title">随机练习</h1>
          <p class="page-subtitle">先选择分类范围，再按随机顺序练习；练习结果会更新错误次数和复习计划。</p>
        </div>
      </div>
      <div class="browse-layout">
        <aside class="panel category-panel">
          <div class="panel-heading">
            <h2>练习范围</h2>
            <span class="panel-caption">${state.questions.length} 题</span>
          </div>
          ${renderTreeMarkup(state.questions, selectedPath, 'select-practice')}
        </aside>
        <div class="practice-setup panel">
          <div class="eyebrow">Practice scope</div>
          <h2>${escapeHtml(title)}</h2>
          <p class="practice-scope-note">包含 ${scope.length} 道错题，顺序将在开始时随机打乱。</p>
          <label class="field practice-count-field">
            <span>本轮题数</span>
            <select id="practiceCount">
              <option value="0" ${state.practiceCount === 0 ? 'selected' : ''}>全部（${scope.length} 题）</option>
              <option value="10" ${state.practiceCount === 10 ? 'selected' : ''}>10 题</option>
              <option value="20" ${state.practiceCount === 20 ? 'selected' : ''}>20 题</option>
            </select>
          </label>
          <button type="button" class="btn btn-primary btn-lg" data-action="start-practice" ${scope.length ? '' : 'disabled'}>开始随机练习</button>
          <button type="button" class="btn btn-quiet" data-action="go-browse">先去错题本看看</button>
        </div>
      </div>
    </section>`;
}

/* ---------------------------------------------------------------------------
 * 统计
 * ------------------------------------------------------------------------- */

function renderStats() {
  const overview = calculateOverview(state.questions, state.reviews, today());
  const tree = buildCategoryTree(state.questions);
  const maxCount = Math.max(1, ...tree.map((node) => node.count));

  app.innerHTML = `
    <section class="view">
      <div class="view-heading">
        <div>
          <div class="eyebrow">Statistics</div>
          <h1 class="page-title">统计</h1>
          <p class="page-subtitle">查看错题数量、已提交练习次数与正确率。</p>
        </div>
        <button type="button" class="btn btn-ghost" data-action="go-browse">查看错题本</button>
      </div>

      <div class="stat-grid stat-grid-stats">
        <div class="stat-card tone-teal">
          <span class="stat-label">错题总数</span>
          <span class="stat-value">${overview.totalQuestions}</span>
          <span class="stat-note">保存在本地的错题</span>
        </div>
        <div class="stat-card tone-coral">
          <span class="stat-label">今日待复习</span>
          <span class="stat-value">${overview.dueCount}</span>
          <span class="stat-note">已到期或已逾期</span>
        </div>
        <div class="stat-card tone-amber">
          <span class="stat-label">已提交次数</span>
          <span class="stat-value">${overview.total}</span>
          <span class="stat-note">正确 ${overview.correct} · 错误 ${overview.wrong}</span>
        </div>
        <div class="stat-card tone-slate">
          <span class="stat-label">正确率</span>
          <span class="stat-value">${formatCorrectRate(overview.rate)}</span>
          <span class="stat-note">按已提交的结果计算</span>
        </div>
      </div>

      <div class="stats-grid">
        <section class="panel">
          <div class="panel-heading">
            <h2>按科目分布</h2>
            <span class="panel-caption">一级分类</span>
          </div>
          ${
            tree.length
              ? `<div class="bar-list">
                  ${tree
                    .map(
                      (node) => `
                    <div class="bar-row">
                      <div class="bar-label"><span>${escapeHtml(node.name)}</span><strong>${node.count}</strong></div>
                      <div class="bar-track"><span style="width:${Math.max(4, Math.round((node.count / maxCount) * 100))}%"></span></div>
                    </div>`,
                    )
                    .join('')}
                </div>`
              : `<div class="empty-card compact"><h3>暂无分类数据</h3><p>添加错题并填写科目后，这里会显示分布。</p></div>`
          }
        </section>
      </div>
    </section>`;
}

/* ---------------------------------------------------------------------------
 * 复习/练习会话
 * ------------------------------------------------------------------------- */

function startSession(mode, queue = null) {
  let questions;
  if (mode === 'review') {
    questions = buildDueQueue(state.questions, today());
  } else {
    questions = queue || buildRandomQueue(state.questions, state.selectedPracticePath, state.practiceCount);
  }

  if (!questions.length) {
    toast(mode === 'review' ? '今天没有到期错题' : '这个范围暂时没有错题', 'info');
    return;
  }

  state.session = {
    mode,
    queue: questions.map((question) => question.id),
    index: 0,
    answerShown: false,
    selectedResult: null,
    results: [],
    done: false,
    committing: false,
  };
  state.view = mode === 'review' ? 'review' : 'practice';
  render();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function renderSession() {
  const session = state.session;
  if (!session) return;

  if (session.done) {
    const total = session.results.length;
    const correct = session.results.filter((result) => result === 'correct').length;
    const rate = total ? correct / total : null;
    app.innerHTML = `
      <section class="session-view">
        <div class="session-summary panel">
          <div class="summary-mark">✓</div>
          <div class="eyebrow">${session.mode === 'review' ? '今日复习' : '随机练习'} · 本轮结束</div>
          <h1 class="page-title">本轮完成</h1>
          <div class="summary-stats">
            <div><span>题数</span><strong>${total}</strong></div>
            <div><span>正确</span><strong>${correct}</strong></div>
            <div><span>错误</span><strong>${total - correct}</strong></div>
            <div><span>正确率</span><strong>${formatCorrectRate(rate)}</strong></div>
          </div>
          <div class="hero-actions">
            <button type="button" class="btn btn-primary" data-action="finish-session">${session.mode === 'review' ? '返回今日复习' : '返回随机练习'}</button>
          </div>
        </div>
      </section>`;
    return;
  }

  const question = findQuestion(session.queue[session.index]);
  if (!question) {
    // 防御：队列中的题目被删除或丢失时，直接推进。
    session.index += 1;
    if (session.index >= session.queue.length) session.done = true;
    render();
    return;
  }

  const total = session.queue.length;
  const isLast = session.index === total - 1;
  const category = categoryLabel(question.category);
  const progress = Math.round((session.index / total) * 100);

  app.innerHTML = `
    <section class="session-view">
      <div class="session-topbar">
        <button type="button" class="btn btn-quiet btn-small" data-action="exit-session">← 退出</button>
        <span class="session-mode-label">${session.mode === 'review' ? '复习计划' : '随机练习'}</span>
        <span class="session-progress-text">${session.index + 1} / ${total}</span>
      </div>
      <div class="progress-track" aria-hidden="true"><span style="width:${progress}%"></span></div>

      <article class="session-card">
        <div class="session-meta">
          <span class="q-category">${escapeHtml(category)}</span>
          <span class="badge badge-warm">错误 ${Number(question.wrongCount) || 0} 次</span>
        </div>
        <div class="session-image-wrap">
          <img class="session-image" src="${getImageUrl(question, 'question')}" alt="题目图片" />
        </div>

        ${
          !session.answerShown
            ? `<div class="reveal-row">
                <button type="button" class="btn btn-primary btn-lg" data-action="show-answer">显示答案</button>
              </div>`
            : `<div class="answer-block">
                <div class="answer-caption">答案</div>
                <div class="session-image-wrap answer-wrap">
                  <img class="session-image" src="${getImageUrl(question, 'answer')}" alt="答案图片" />
                </div>
                <div class="result-row">
                  <button type="button" class="result-btn result-correct ${session.selectedResult === 'correct' ? 'is-selected' : ''}" data-action="result" data-result="correct">正确</button>
                  <button type="button" class="result-btn result-wrong ${session.selectedResult === 'wrong' ? 'is-selected' : ''}" data-action="result" data-result="wrong">错误</button>
                </div>
                <div class="session-controls">
                  ${session.selectedResult ? `<button type="button" class="btn btn-quiet" data-action="undo-result">撤销</button>` : ''}
                  <button type="button" class="btn btn-primary" data-action="next-question" ${session.selectedResult ? '' : 'disabled'}>${isLast ? '完成' : '下一题'}</button>
                </div>
              </div>`
        }
      </article>
    </section>`;
}

async function handleNextQuestion() {
  const session = state.session;
  if (!session || session.committing || !session.selectedResult) return;
  const question = findQuestion(session.queue[session.index]);
  if (!question) {
    session.index += 1;
    if (session.index >= session.queue.length) session.done = true;
    render();
    return;
  }

  session.committing = true;
  try {
    const updated = applyResult(question, session.selectedResult, today());
    const review = {
      id: makeId('r'),
      questionId: question.id,
      result: session.selectedResult,
      mode: session.mode,
      reviewedAt: new Date().toISOString(),
      reviewDate: today(),
    };
    await saveReviewResult(updated, review);

    state.questions = state.questions.map((item) => (item.id === updated.id ? updated : item));
    state.reviews.push(review);
    session.results.push(session.selectedResult);
    session.index += 1;
    session.answerShown = false;
    session.selectedResult = null;
    session.committing = false;
    if (session.index >= session.queue.length) session.done = true;
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  } catch (error) {
    session.committing = false;
    toast(`保存失败：${error?.message || '未知错误'}`, 'error');
    render();
  }
}

/* ---------------------------------------------------------------------------
 * 添加错题向导
 * ------------------------------------------------------------------------- */

function initAddState() {
  state.add = {
    step: 1,
    source: null,
    sourceName: '',
    questionSelection: null,
    questionBlob: null,
    questionPreviewUrl: null,
    answerSource: null,
    answerSourceIsSame: true,
    answerName: '',
    answerSelection: null,
    answerBlob: null,
    answerPreviewUrl: null,
    categoryDraft: ['', '', ''],
    editor: null,
    saving: false,
  };
}

function destroyAddEditor() {
  if (state.add?.editor) {
    state.add.editor.destroy();
    state.add.editor = null;
  }
}

function revokeAddPreviewUrls() {
  if (state.add?.questionPreviewUrl) {
    URL.revokeObjectURL(state.add.questionPreviewUrl);
    state.add.questionPreviewUrl = null;
  }
  if (state.add?.answerPreviewUrl) {
    URL.revokeObjectURL(state.add.answerPreviewUrl);
    state.add.answerPreviewUrl = null;
  }
}

function cleanupAdd() {
  destroyAddEditor();
  revokeAddPreviewUrls();
  state.add = null;
}

function ensureAddPreviewUrls() {
  if (!state.add) return;
  if (state.add.questionBlob && !state.add.questionPreviewUrl) {
    state.add.questionPreviewUrl = URL.createObjectURL(state.add.questionBlob);
  }
  if (state.add.answerBlob && !state.add.answerPreviewUrl) {
    state.add.answerPreviewUrl = URL.createObjectURL(state.add.answerBlob);
  }
}

function renderAddSteps(current) {
  const steps = [
    ['1', '框选题目'],
    ['2', '框选答案'],
    ['3', '分类保存'],
  ];
  return `
    <ol class="stepper" aria-label="添加错题步骤">
      ${steps
        .map(
          ([number, label], index) => `
        <li class="step-item ${Number(number) === current ? 'is-current' : ''} ${Number(number) < current ? 'is-done' : ''}">
          <span class="step-number">${Number(number) < current ? '✓' : number}</span>
          <span class="step-label">${label}</span>
        </li>`,
        )
        .join('')}
    </ol>`;
}

function renderAdd() {
  if (!state.add) return;
  destroyAddEditor();

  const { step } = state.add;
  const heading = `
    <div class="view-heading add-heading">
      <div>
        <h1 class="page-title">添加错题</h1>
        <p class="page-subtitle">上传试卷或作业照片，框选题目与答案，再选择分类即可保存；也可以按 ${QUICK_CAPTURE_SHORTCUT} 截图或粘贴截图。</p>
      </div>
      <button type="button" class="btn btn-quiet" data-action="cancel-add">返回错题本</button>
    </div>
    ${renderAddSteps(step)}`;

  if (step === 1) {
    app.innerHTML = `
      <section class="view add-view">
        ${heading}
        <div class="panel add-panel">
          <div class="panel-heading">
            <h2>题目图片</h2>
            <span class="panel-caption">第一步</span>
          </div>
          <div class="add-toolbar">
            <label class="file-chip">
              <input type="file" id="questionFileInput" accept="image/jpeg,image/png,image/webp" />
              <span>${state.add.source ? '更换图片' : '选择题目图片'}</span>
            </label>
            <button type="button" class="btn btn-quiet" data-action="capture-screen" aria-keyshortcuts="${QUICK_CAPTURE_SHORTCUT}" title="快捷键 ${QUICK_CAPTURE_SHORTCUT}">截图添加</button>
            ${state.add.source ? `<span class="file-meta">${escapeHtml(state.add.sourceName)}</span>` : ''}
          </div>
          ${
            state.add.source
              ? `<div id="addQuestionCrop"></div>
                 <div class="panel-actions">
                   <button type="button" class="btn btn-primary" data-action="save-question-image" disabled>下一步：框选答案</button>
                 </div>`
              : `<div class="upload-empty">
                   <div class="upload-icon">▣</div>
                   <h3>上传一张包含错题的照片或截图</h3>
                   <p>支持 JPG、PNG、WebP。按 ${QUICK_CAPTURE_SHORTCUT} 截图，或直接粘贴截图。</p>
                 </div>`
          }
        </div>
      </section>`;

    if (state.add.source) {
      const container = app.querySelector('#addQuestionCrop');
      const editor = new CropEditor({
        container,
        onChange: (selection) => {
          if (!state.add) return;
          state.add.questionSelection = selection;
          const button = app.querySelector('[data-action="save-question-image"]');
          if (button) button.disabled = !selection;
        },
      });
      state.add.editor = editor;
      editor.setSource(state.add.source);
    }
    return;
  }

  if (step === 2) {
    if (!state.add.answerSource) {
      state.add.answerSource = state.add.source;
      state.add.answerSourceIsSame = true;
    }
    app.innerHTML = `
      <section class="view add-view">
        ${heading}
        <div class="panel add-panel">
          <div class="panel-heading">
            <h2>答案图片</h2>
            <span class="panel-caption">第二步</span>
          </div>
          <div class="answer-source-bar">
            <span class="source-pill">${state.add.answerSourceIsSame ? '当前：题目原图' : `当前：${escapeHtml(state.add.answerName || '另一张图片')}`}</span>
            <div class="add-toolbar">
              <label class="file-chip">
                <input type="file" id="answerFileInput" accept="image/jpeg,image/png,image/webp" />
                <span>上传另一张答案图</span>
              </label>
              ${
                !state.add.answerSourceIsSame
                  ? `<button type="button" class="btn btn-quiet btn-small" data-action="use-same-answer-image">改用题目原图</button>`
                  : ''
              }
            </div>
          </div>
          <div id="addAnswerCrop"></div>
          <div class="panel-actions">
            <button type="button" class="btn btn-ghost" data-action="add-back">上一步</button>
            <button type="button" class="btn btn-primary" data-action="save-answer-image" disabled>下一步：分类保存</button>
          </div>
        </div>
      </section>`;

    const container = app.querySelector('#addAnswerCrop');
    const editor = new CropEditor({
      container,
      onChange: (selection) => {
        if (!state.add) return;
        state.add.answerSelection = selection;
        const button = app.querySelector('[data-action="save-answer-image"]');
        if (button) button.disabled = !selection;
      },
    });
    state.add.editor = editor;
    editor.setSource(state.add.answerSource);
    return;
  }

  // Step 3
  ensureAddPreviewUrls();
  const suggestions = collectCategorySuggestions();
  app.innerHTML = `
    <section class="view add-view">
      ${heading}
      <div class="panel add-panel">
        <div class="panel-heading">
          <h2>分类与保存</h2>
          <span class="panel-caption">第三步</span>
        </div>
        <div class="preview-pair">
          <figure class="preview-card">
            <figcaption>题目</figcaption>
            <img src="${state.add.questionPreviewUrl}" alt="题目截图预览" />
          </figure>
          <figure class="preview-card">
            <figcaption>答案</figcaption>
            <img src="${state.add.answerPreviewUrl}" alt="答案截图预览" />
          </figure>
        </div>
        <div class="field-grid">
          <label class="field">
            <span>科目</span>
            <input data-field="subject" list="subjectSuggestions" placeholder="如：高等数学" value="${escapeHtml(state.add.categoryDraft[0])}" autocomplete="off" />
          </label>
          <label class="field">
            <span>章节</span>
            <input data-field="chapter" list="chapterSuggestions" placeholder="如：极限" value="${escapeHtml(state.add.categoryDraft[1])}" autocomplete="off" />
          </label>
          <label class="field">
            <span>知识点</span>
            <input data-field="knowledge" list="knowledgeSuggestions" placeholder="如：洛必达法则" value="${escapeHtml(state.add.categoryDraft[2])}" autocomplete="off" />
          </label>
        </div>
        <datalist id="subjectSuggestions">${suggestions[0].map((name) => `<option value="${escapeHtml(name)}"></option>`).join('')}</datalist>
        <datalist id="chapterSuggestions">${suggestions[1].map((name) => `<option value="${escapeHtml(name)}"></option>`).join('')}</datalist>
        <datalist id="knowledgeSuggestions">${suggestions[2].map((name) => `<option value="${escapeHtml(name)}"></option>`).join('')}</datalist>
        <div class="field-hint">可只填科目；填写知识点前请先填写章节。科目留空时归入“未分类”。</div>
        <div class="form-error" id="addError" role="alert" hidden></div>
        <div class="panel-actions">
          <button type="button" class="btn btn-ghost" data-action="add-back">上一步</button>
          <button type="button" class="btn btn-primary" data-action="save-question">保存错题</button>
        </div>
      </div>
    </section>`;
}

function collectCategorySuggestions() {
  const levels = [new Set(), new Set(), new Set()];
  for (const question of state.questions) {
    const parts = normalizeCategory(question.category);
    parts.forEach((value, index) => {
      if (value) levels[index].add(value);
    });
  }
  return levels.map((set) => [...set].sort((a, b) => a.localeCompare(b, 'zh-CN')));
}

function showAddError(message) {
  const box = app.querySelector('#addError');
  if (!box) {
    toast(message, 'error');
    return;
  }
  box.textContent = message;
  box.hidden = !message;
  if (message) box.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

async function handleQuestionFile(file) {
  if (!state.add || !file) return;
  try {
    const source = await loadImageSource(file);
    if (!state.add) return;
    revokeAddPreviewUrls();
    state.add.source = source;
    state.add.sourceName = file.name;
    state.add.questionSelection = null;
    state.add.questionBlob = null;
    state.add.answerSource = null;
    state.add.answerSourceIsSame = true;
    state.add.answerName = '';
    state.add.answerSelection = null;
    state.add.answerBlob = null;
    state.add.step = 1;
    render();
    return true;
  } catch (error) {
    toast(error?.message || '图片读取失败', 'error');
    return false;
  }
}

async function startQuickCapture() {
  if (capturePending) return;
  if (!isScreenCaptureSupported()) {
    toast('当前浏览器不支持屏幕截图，请使用“选择题目图片”或粘贴截图', 'error');
    return;
  }
  if (state.loading || state.error) {
    toast('数据还在加载，请稍后再试', 'info');
    return;
  }
  if (state.view === 'add' && state.add && state.add.step !== 1) {
    toast(`请先完成当前错题，或返回第一步后再按 ${QUICK_CAPTURE_SHORTCUT}`, 'info');
    return;
  }
  if (state.view !== 'add') {
    openAddView();
    if (state.view !== 'add') return;
  }
  capturePending = true;
  toast('请选择要截取的屏幕、窗口或标签页', 'info');
  try {
    const file = await captureScreenFrame();
    const imported = await handleQuestionFile(file);
    if (imported) toast('截图已载入，请框选题目区域', 'success');
  } catch (error) {
    if (error?.name === 'NotAllowedError' || error?.name === 'AbortError') {
      toast('已取消屏幕截图', 'info');
    } else {
      toast(`截图失败：${error?.message || '未知错误'}`, 'error');
    }
  } finally {
    capturePending = false;
  }
}

async function handleAnswerFile(file) {
  if (!state.add || !file) return;
  try {
    const source = await loadImageSource(file);
    if (!state.add) return;
    if (state.add.answerPreviewUrl) {
      URL.revokeObjectURL(state.add.answerPreviewUrl);
      state.add.answerPreviewUrl = null;
    }
    state.add.answerSource = source;
    state.add.answerName = file.name;
    state.add.answerSourceIsSame = false;
    state.add.answerSelection = null;
    state.add.answerBlob = null;
    render();
  } catch (error) {
    toast(error?.message || '图片读取失败', 'error');
  }
}

async function handleSaveQuestionImage() {
  if (!state.add?.editor?.hasSelection()) {
    toast('请先在图片上框选题目区域', 'error');
    return;
  }
  try {
    const blob = await state.add.editor.cropToBlob();
    if (!blob) throw new Error('题目裁剪失败');
    if (state.add.questionPreviewUrl) {
      URL.revokeObjectURL(state.add.questionPreviewUrl);
      state.add.questionPreviewUrl = null;
    }
    state.add.questionBlob = blob;
    state.add.step = 2;
    if (!state.add.answerSource) {
      state.add.answerSource = state.add.source;
      state.add.answerSourceIsSame = true;
    }
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  } catch (error) {
    toast(error?.message || '题目裁剪失败', 'error');
  }
}

async function handleSaveAnswerImage() {
  if (!state.add?.editor?.hasSelection()) {
    toast('请先在图片上框选答案区域', 'error');
    return;
  }
  try {
    const blob = await state.add.editor.cropToBlob();
    if (!blob) throw new Error('答案裁剪失败');
    if (state.add.answerPreviewUrl) {
      URL.revokeObjectURL(state.add.answerPreviewUrl);
      state.add.answerPreviewUrl = null;
    }
    state.add.answerBlob = blob;
    state.add.step = 3;
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
  } catch (error) {
    toast(error?.message || '答案裁剪失败', 'error');
  }
}

async function handleSaveQuestion() {
  if (!state.add || state.add.saving) return;
  const subjectInput = app.querySelector('[data-field="subject"]');
  const chapterInput = app.querySelector('[data-field="chapter"]');
  const knowledgeInput = app.querySelector('[data-field="knowledge"]');

  const subject = (subjectInput?.value || '').trim() || '未分类';
  const chapter = (chapterInput?.value || '').trim();
  const knowledge = (knowledgeInput?.value || '').trim();

  if (knowledge && !chapter) {
    showAddError('填写知识点前请先填写章节。');
    chapterInput?.focus();
    return;
  }
  if (!state.add.questionBlob || !state.add.answerBlob) {
    showAddError('题目或答案截图还没有准备好，请返回上一步重新裁剪。');
    return;
  }

  showAddError('');
  state.add.saving = true;
  const saveButton = app.querySelector('[data-action="save-question"]');
  if (saveButton) {
    saveButton.disabled = true;
    saveButton.textContent = '保存中…';
  }

  try {
    const category = normalizeCategory([subject, chapter, knowledge]);
    const schedule = initialSchedule(today());
    const nowIso = new Date().toISOString();
    const question = {
      id: makeId('q'),
      category,
      questionBlob: state.add.questionBlob,
      answerBlob: state.add.answerBlob,
      wrongCount: schedule.wrongCount,
      correctStreak: schedule.correctStreak,
      lastReviewedAt: schedule.lastReviewedAt,
      nextReviewAt: schedule.nextReviewAt,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await addQuestion(question);
    state.questions = sortByNewest([...state.questions, question]);
    state.selectedBrowsePath = categoryParts(category);
    cleanupAdd();
    state.view = 'browse';
    render();
    window.scrollTo({ top: 0, behavior: 'auto' });
    toast('错题已保存', 'success');
  } catch (error) {
    state.add.saving = false;
    if (saveButton) {
      saveButton.disabled = false;
      saveButton.textContent = '保存错题';
    }
    showAddError(`保存失败：${error?.message || '未知错误'}`);
  }
}

/* ---------------------------------------------------------------------------
 * 详情与删除
 * ------------------------------------------------------------------------- */

function openModal(html) {
  modalRoot.innerHTML = `
    <div class="modal-backdrop" data-role="modal-backdrop">
      <div class="modal" role="dialog" aria-modal="true">
        ${html}
      </div>
    </div>`;
  document.body.classList.add('modal-open');
}

function closeModal() {
  modalRoot.innerHTML = '';
  document.body.classList.remove('modal-open');
}

function openDetailModal(id) {
  const question = findQuestion(id);
  if (!question) {
    toast('这道错题不存在或已被删除', 'error');
    return;
  }
  const cat = categoryLabel(question.category);
  openModal(`
    <div class="modal-head">
      <div>
        <div class="eyebrow">错题详情</div>
        <h2>${escapeHtml(cat)}</h2>
      </div>
      <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">×</button>
    </div>
    <div class="modal-body">
      <div class="detail-images">
        <figure class="detail-image">
          <figcaption>题目</figcaption>
          <img src="${getImageUrl(question, 'question')}" alt="题目图片" />
        </figure>
        <figure class="detail-image">
          <figcaption>答案</figcaption>
          <img src="${getImageUrl(question, 'answer')}" alt="答案图片" />
        </figure>
      </div>
      <div class="detail-meta-grid">
        <div><span>错误次数</span><strong>${Number(question.wrongCount) || 0}</strong></div>
        <div><span>连续答对</span><strong>${Number(question.correctStreak) || 0}</strong></div>
        <div><span>下次复习</span><strong>${prettyDate(question.nextReviewAt)}</strong></div>
        <div><span>最近复习</span><strong>${question.lastReviewedAt ? prettyDate(question.lastReviewedAt) : '尚未复习'}</strong></div>
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-quiet" data-action="close-modal">关闭</button>
        <button type="button" class="btn btn-danger" data-action="delete-question" data-id="${escapeHtml(question.id)}">删除错题</button>
      </div>
    </div>`);
}

function openDeleteConfirm(id) {
  const question = findQuestion(id);
  if (!question) return;
  openModal(`
    <div class="modal-head">
      <div>
        <div class="eyebrow">删除确认</div>
        <h2>删除这道错题？</h2>
      </div>
      <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">×</button>
    </div>
    <div class="modal-body">
      <p class="confirm-text">题目截图、答案截图以及这道题的复习记录都会一起删除，且无法恢复。</p>
      <div class="confirm-preview">
        <img src="${getImageUrl(question, 'question')}" alt="待删除错题预览" />
      </div>
      <div class="modal-actions">
        <button type="button" class="btn btn-quiet" data-action="close-modal">取消</button>
        <button type="button" class="btn btn-danger" data-action="confirm-delete" data-id="${escapeHtml(question.id)}">确认删除</button>
      </div>
    </div>`);
}

async function handleDeleteQuestion(id) {
  if (state.deletingId) return;
  state.deletingId = id;
  const button = document.querySelector('[data-action="confirm-delete"]');
  if (button) {
    button.disabled = true;
    button.textContent = '删除中…';
  }
  try {
    await deleteQuestion(id);
    revokeQuestionUrls(id);
    state.questions = state.questions.filter((question) => question.id !== id);
    state.reviews = state.reviews.filter((review) => review.questionId !== id);
    if (state.selectedBrowsePath.length && filterByCategory(state.questions, state.selectedBrowsePath).length === 0) {
      state.selectedBrowsePath = [];
    }
    if (state.selectedPracticePath.length && filterByCategory(state.questions, state.selectedPracticePath).length === 0) {
      state.selectedPracticePath = [];
    }
    closeModal();
    render();
    toast('错题已删除', 'success');
  } catch (error) {
    if (button) {
      button.disabled = false;
      button.textContent = '确认删除';
    }
    toast(`删除失败：${error?.message || '未知错误'}`, 'error');
  } finally {
    state.deletingId = null;
  }
}

/* ---------------------------------------------------------------------------
 * 事件处理
 * ------------------------------------------------------------------------- */

async function handleAction(actionElement, event) {
  const action = actionElement.dataset.action;
  const id = actionElement.dataset.id;

  switch (action) {
    case 'go-review':
      navigate('review');
      break;
    case 'go-browse':
      navigate('browse');
      break;
    case 'go-practice':
      navigate('practice');
      break;
    case 'go-stats':
      navigate('stats');
      break;
    case 'go-add':
      openAddView();
      break;
    case 'capture-screen':
      await startQuickCapture();
      break;
    case 'retry-load':
      loadData();
      break;
    case 'select-browse':
      if (state.session) break;
      state.selectedBrowsePath = decodePath(actionElement.dataset.path);
      render();
      break;
    case 'select-practice':
      if (state.session) break;
      state.selectedPracticePath = decodePath(actionElement.dataset.path);
      render();
      break;
    case 'practice-current': {
      if (!state.session) {
        state.selectedPracticePath = [...state.selectedBrowsePath];
        navigate('practice');
      }
      break;
    }
    case 'start-review':
      startSession('review');
      break;
    case 'start-practice':
      startSession('practice');
      break;
    case 'open-detail':
      openDetailModal(id);
      break;
    case 'delete-question':
      event.preventDefault();
      openDeleteConfirm(id);
      break;
    case 'confirm-delete':
      await handleDeleteQuestion(id);
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'show-answer':
      if (state.session) {
        state.session.answerShown = true;
        render();
        requestAnimationFrame(() => {
          app.querySelector('.answer-block')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
      }
      break;
    case 'result':
      if (state.session && state.session.answerShown) {
        state.session.selectedResult = actionElement.dataset.result;
        render();
      }
      break;
    case 'undo-result':
      if (state.session) {
        state.session.selectedResult = null;
        render();
      }
      break;
    case 'next-question':
      await handleNextQuestion();
      break;
    case 'exit-session':
      if (leaveSessionIfNeeded()) {
        render();
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
      break;
    case 'finish-session': {
      const mode = state.session?.mode || 'review';
      state.session = null;
      state.view = mode === 'practice' ? 'practice' : 'review';
      render();
      window.scrollTo({ top: 0, behavior: 'auto' });
      break;
    }
    case 'cancel-add':
      cleanupAdd();
      state.view = 'browse';
      render();
      window.scrollTo({ top: 0, behavior: 'auto' });
      break;
    case 'add-back':
      if (!state.add) break;
      destroyAddEditor();
      if (state.add.step === 3) {
        state.add.step = 2;
      } else if (state.add.step === 2) {
        state.add.step = 1;
      } else {
        cleanupAdd();
        state.view = 'browse';
        render();
        window.scrollTo({ top: 0, behavior: 'auto' });
        break;
      }
      render();
      break;
    case 'save-question-image':
      await handleSaveQuestionImage();
      break;
    case 'save-answer-image':
      await handleSaveAnswerImage();
      break;
    case 'use-same-answer-image':
      if (state.add) {
        state.add.answerSource = state.add.source;
        state.add.answerSourceIsSame = true;
        state.add.answerName = '';
        state.add.answerSelection = null;
        state.add.answerBlob = null;
        if (state.add.answerPreviewUrl) {
          URL.revokeObjectURL(state.add.answerPreviewUrl);
          state.add.answerPreviewUrl = null;
        }
        render();
      }
      break;
    case 'save-question':
      await handleSaveQuestion();
      break;
    case 'show-storage-help':
      openModal(`
        <div class="modal-head">
          <div><div class="eyebrow">本地存储</div><h2>关于数据保存</h2></div>
          <button type="button" class="modal-close" data-action="close-modal" aria-label="关闭">×</button>
        </div>
        <div class="modal-body">
          <p class="confirm-text">MistakeSnap 不连接服务器，图片与复习记录保存在当前浏览器的 IndexedDB 中。清除浏览器站点数据、更换浏览器或使用无痕模式时，数据不会保留。</p>
          <div class="modal-actions"><button type="button" class="btn btn-primary" data-action="close-modal">知道了</button></div>
        </div>`);
      break;
    default:
      break;
  }
}

document.addEventListener('click', (event) => {
  const actionElement = event.target.closest('[data-action]');
  if (!actionElement) return;
  handleAction(actionElement, event).catch((error) => {
    console.error(error);
    toast(error?.message || '操作失败', 'error');
  });
});

document.addEventListener('change', async (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement)) return;

  if (target.id === 'questionFileInput') {
    const file = target.files?.[0];
    target.value = '';
    await handleQuestionFile(file);
    return;
  }
  if (target.id === 'answerFileInput') {
    const file = target.files?.[0];
    target.value = '';
    await handleAnswerFile(file);
    return;
  }
  if (target.id === 'practiceCount') {
    state.practiceCount = Number(target.value) || 0;
  }
});

document.addEventListener('input', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLElement) || !state.add) return;
  const field = target.dataset.field;
  if (!field) return;
  const index = { subject: 0, chapter: 1, knowledge: 2 }[field];
  if (index !== undefined) {
    state.add.categoryDraft[index] = target.value;
  }
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && modalRoot.innerHTML) {
    closeModal();
    return;
  }
  if (modalRoot.innerHTML || event.defaultPrevented) return;
  if (!isQuickCaptureShortcut(event)) return;
  if (isTypingTarget(event.target)) return;
  event.preventDefault();
  startQuickCapture();
});

document.addEventListener('paste', async (event) => {
  if (state.view !== 'add' || !state.add || state.add.step !== 1 || capturePending) return;
  if (isTypingTarget(event.target)) return;
  const items = Array.from(event.clipboardData?.items || []);
  const imageItem = items.find((item) => item.kind === 'file' && String(item.type || '').startsWith('image/'));
  if (!imageItem) return;
  const file = imageItem.getAsFile();
  if (!file) return;
  event.preventDefault();
  const imported = await handleQuestionFile(file);
  if (imported) toast('已从剪贴板导入截图，请框选题目区域', 'success');
});

document.querySelectorAll('[data-nav]').forEach((button) => {
  button.addEventListener('click', () => navigate(button.dataset.nav));
});

headerAddButton?.addEventListener('click', () => openAddView());

modalRoot.addEventListener('click', (event) => {
  if (event.target.matches('[data-role="modal-backdrop"]')) closeModal();
});

window.addEventListener('beforeunload', () => {
  for (const url of objectUrlCache.values()) URL.revokeObjectURL(url);
  revokeAddPreviewUrls();
});

loadData();
