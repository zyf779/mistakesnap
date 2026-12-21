/**
 * 查询调度模块 — 分类查询、错题列表与练习队列
 * ------------------------------------------------------------
 * 纯函数模块，不依赖 DOM 或 IndexedDB。
 */

/** 把分类数组规范为固定三项字符串，去掉首尾空格。 */
export function normalizeCategory(category = []) {
  const source = Array.isArray(category) ? category : [];
  return [0, 1, 2].map((index) => String(source[index] ?? '').trim());
}

/** 分类中实际填写的层级，按“科目 → 章节 → 知识点”顺序。 */
export function categoryParts(category = []) {
  return normalizeCategory(category).filter(Boolean);
}

/** 用于界面展示的分类文本。 */
export function categoryLabel(category = []) {
  const parts = categoryParts(category);
  return parts.length ? parts.join(' / ') : '未分类';
}

/**
 * 按分类前缀过滤。
 * path 为空表示全部；选中父分类时自动包含所有子分类。
 */
export function filterByCategory(questions = [], path = []) {
  const prefix = (Array.isArray(path) ? path : []).filter(Boolean);
  if (prefix.length === 0) return [...questions];

  return questions.filter((question) => {
    const parts = categoryParts(question.category);
    return prefix.every((segment, index) => parts[index] === segment);
  });
}

/**
 * 根据题目构建多级分类树。
 * 每个节点的 count 为该节点及其子节点下的题目总数。
 * 返回节点：{ name, path, count, children }。
 */
export function buildCategoryTree(questions = []) {
  const roots = new Map();

  for (const question of questions) {
    const parts = categoryParts(question.category);
    if (parts.length === 0) continue;

    let level = roots;
    const path = [];

    for (const name of parts) {
      path.push(name);
      const key = path.join('\u0000');
      let node = level.get(key);

      if (!node) {
        node = { name, path: [...path], count: 0, children: [], _childrenMap: new Map() };
        level.set(key, node);
      }

      node.count += 1;
      level = node._childrenMap;
    }
  }

  const finalize = (map) => {
    const nodes = [...map.values()].map((node) => {
      const children = finalize(node._childrenMap);
      const cleaned = {
        name: node.name,
        path: node.path,
        count: node.count,
        children,
      };
      return cleaned;
    });

    nodes.sort((a, b) => a.name.localeCompare(b.name, 'zh-CN'));
    return nodes;
  };

  return finalize(roots);
}

/** 未分类题目数量。 */
export function countUncategorized(questions = []) {
  return questions.filter((question) => categoryParts(question.category).length === 0).length;
}

/**
 * 今日复习队列：到期/逾期题目。
 * 排序：复习日期更早（逾期更久）优先，其次错误次数更多，最后 ID 稳定排序。
 */
export function buildDueQueue(questions = [], today, path = []) {
  return filterByCategory(questions, path)
    .filter((question) => Boolean(question.nextReviewAt) && question.nextReviewAt <= today)
    .sort((a, b) => {
      const dateCompare = a.nextReviewAt.localeCompare(b.nextReviewAt);
      if (dateCompare !== 0) return dateCompare;
      const wrongCompare = (Number(b.wrongCount) || 0) - (Number(a.wrongCount) || 0);
      if (wrongCompare !== 0) return wrongCompare;
      return String(a.id).localeCompare(String(b.id));
    });
}

/**
 * 随机练习队列。
 * 先按分类范围过滤，再用 Fisher-Yates 洗牌；count <= 0 表示全部。
 * rng 参数便于单元测试注入确定性随机数。
 */
export function buildRandomQueue(questions = [], path = [], count = 0, rng = Math.random) {
  const queue = filterByCategory(questions, path);

  for (let index = queue.length - 1; index > 0; index -= 1) {
    const randomIndex = Math.floor(rng() * (index + 1));
    [queue[index], queue[randomIndex]] = [queue[randomIndex], queue[index]];
  }

  const limit = Number(count) > 0 ? Math.min(Number(count), queue.length) : queue.length;
  return queue.slice(0, limit);
}

/** 列表排序：最近添加优先，用于“全部错题”列表的默认顺序。 */
export function sortByNewest(questions = []) {
  return [...questions].sort((a, b) => {
    const aTime = a.createdAt || '';
    const bTime = b.createdAt || '';
    return bTime.localeCompare(aTime);
  });
}
