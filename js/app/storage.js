/**
 * 界面集成模块 — 本地存储（IndexedDB）
 * ------------------------------------------------------------
 * 图片以 Blob 形式直接保存在 IndexedDB，避免 localStorage 的容量限制。
 * 数据只保存在当前浏览器；不上传服务器。
 */

const DB_NAME = 'mistakesnap';
const DB_VERSION = 1;
const QUESTIONS = 'questions';
const REVIEWS = 'reviews';

let dbPromise = null;

function openDatabase() {
  if (dbPromise) return dbPromise;

  dbPromise = new Promise((resolve, reject) => {
    if (!('indexedDB' in window)) {
      reject(new Error('当前浏览器不支持 IndexedDB，无法保存错题'));
      return;
    }

    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(QUESTIONS)) {
        const questionsStore = db.createObjectStore(QUESTIONS, { keyPath: 'id' });
        questionsStore.createIndex('createdAt', 'createdAt', { unique: false });
        questionsStore.createIndex('nextReviewAt', 'nextReviewAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(REVIEWS)) {
        const reviewsStore = db.createObjectStore(REVIEWS, { keyPath: 'id' });
        reviewsStore.createIndex('questionId', 'questionId', { unique: false });
        reviewsStore.createIndex('reviewedAt', 'reviewedAt', { unique: false });
      }
    };

    request.onblocked = () => {
      reject(new Error('数据库被其他页面占用，请关闭其他标签页后重试'));
    };
    request.onerror = () => reject(request.error || new Error('打开本地数据库失败'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });

  return dbPromise;
}

function requestToPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('数据库操作失败'));
  });
}

function transactionDone(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error || new Error('数据库事务失败'));
    transaction.onabort = () => reject(transaction.error || new Error('数据库事务已取消'));
  });
}

export async function getAllQuestions() {
  const db = await openDatabase();
  const transaction = db.transaction(QUESTIONS, 'readonly');
  const store = transaction.objectStore(QUESTIONS);
  return requestToPromise(store.getAll());
}

export async function getAllReviews() {
  const db = await openDatabase();
  const transaction = db.transaction(REVIEWS, 'readonly');
  const store = transaction.objectStore(REVIEWS);
  const reviews = await requestToPromise(store.getAll());
  return reviews.sort((a, b) => String(a.reviewedAt).localeCompare(String(b.reviewedAt)));
}

export async function addQuestion(question) {
  const db = await openDatabase();
  const transaction = db.transaction(QUESTIONS, 'readwrite');
  transaction.objectStore(QUESTIONS).add(question);
  await transactionDone(transaction);
  return question;
}

export async function updateQuestion(question) {
  const db = await openDatabase();
  const transaction = db.transaction(QUESTIONS, 'readwrite');
  transaction.objectStore(QUESTIONS).put(question);
  await transactionDone(transaction);
  return question;
}

/**
 * 原子地提交一次结果：更新题目调度，同时添加一条复习/练习记录。
 * 注意：调用前界面已经完成“正确/错误”的最终选择；
 * 撤回和改选发生在提交前，不会调用本函数。
 */
export async function saveReviewResult(updatedQuestion, review) {
  const db = await openDatabase();
  const transaction = db.transaction([QUESTIONS, REVIEWS], 'readwrite');
  transaction.objectStore(QUESTIONS).put(updatedQuestion);
  transaction.objectStore(REVIEWS).add(review);
  await transactionDone(transaction);
  return { updatedQuestion, review };
}

/**
 * 删除单道错题及其关联的全部复习记录。
 * 题目记录里包含图片 Blob，因此记录删除后图片也会一起释放。
 */
export async function deleteQuestion(questionId) {
  const db = await openDatabase();
  const transaction = db.transaction([QUESTIONS, REVIEWS], 'readwrite');

  transaction.objectStore(QUESTIONS).delete(questionId);

  const reviewsStore = transaction.objectStore(REVIEWS);
  const index = reviewsStore.index('questionId');
  const cursorRequest = index.openCursor(IDBKeyRange.only(questionId));
  cursorRequest.onsuccess = () => {
    const cursor = cursorRequest.result;
    if (cursor) {
      cursor.delete();
      cursor.continue();
    }
  };

  await transactionDone(transaction);
}

/** 清空全部数据（用于设置页/调试；当前界面未暴露入口，但保留 API）。 */
export async function clearAllData() {
  const db = await openDatabase();
  const transaction = db.transaction([QUESTIONS, REVIEWS], 'readwrite');
  transaction.objectStore(QUESTIONS).clear();
  transaction.objectStore(REVIEWS).clear();
  await transactionDone(transaction);
}

/** 供测试/调试读取数据库名称。 */
export const databaseName = DB_NAME;
