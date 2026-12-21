import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createCaptureFileName,
  fitWithin,
  isScreenCaptureSupported,
} from '../js/image/capture.js';

test('屏幕捕获支持检测：根据 mediaDevices.getDisplayMedia 判断', () => {
  assert.equal(isScreenCaptureSupported({ navigator: { mediaDevices: { getDisplayMedia() {} } } }), true);
  assert.equal(isScreenCaptureSupported({ navigator: { mediaDevices: {} } }), false);
  assert.equal(isScreenCaptureSupported({ navigator: {} }), false);
  assert.equal(isScreenCaptureSupported({}), false);
  assert.equal(isScreenCaptureSupported(null), false);
});

test('截图文件名：使用本地时间并保持 PNG 扩展名', () => {
  const date = new Date(2026, 11, 21, 9, 30, 45);
  assert.equal(createCaptureFileName(date), '屏幕截图-20261221-093045.png');
});

test('截图尺寸适配：最长边不超过上限，小图保持原尺寸', () => {
  assert.deepEqual(fitWithin(3840, 2160, 1600), { width: 1600, height: 900, scale: 0.4166666666666667 });
  assert.deepEqual(fitWithin(800, 600, 1600), { width: 800, height: 600, scale: 1 });
  assert.deepEqual(fitWithin(1000, 4000, 1600), { width: 400, height: 1600, scale: 0.4 });
  assert.deepEqual(fitWithin(0, 0, 1600), { width: 0, height: 0, scale: 1 });
});
