import test from 'node:test';
import assert from 'node:assert/strict';

import {
  clamp,
  normalizeSelection,
  isSupportedImageFile,
} from '../js/image/crop.js';

test('clamp：把数值限制在区间内', () => {
  assert.equal(clamp(-3, 0, 10), 0);
  assert.equal(clamp(12, 0, 10), 10);
  assert.equal(clamp(4, 0, 10), 4);
});

test('normalizeSelection：支持反向拖拽、边界限制和零尺寸', () => {
  assert.deepEqual(
    normalizeSelection({ x: 100, y: 80 }, { x: 20, y: 10 }, 200, 120),
    { x: 20, y: 10, width: 80, height: 70 },
  );

  assert.deepEqual(
    normalizeSelection({ x: -10, y: 130 }, { x: 250, y: 140 }, 200, 120),
    { x: 0, y: 120, width: 200, height: 0 },
  );

  assert.deepEqual(
    normalizeSelection({ x: 20, y: 20 }, { x: 20, y: 20 }, 100, 100),
    { x: 20, y: 20, width: 0, height: 0 },
  );
});

test('isSupportedImageFile：接受常见图片、拒绝非图片', () => {
  assert.equal(isSupportedImageFile({ type: 'image/png', name: 'a.png' }), true);
  assert.equal(isSupportedImageFile({ type: 'image/jpeg', name: 'a.jpg' }), true);
  assert.equal(isSupportedImageFile({ type: 'application/pdf', name: 'a.pdf' }), false);
  assert.equal(isSupportedImageFile({ type: '', name: 'photo.webp' }), true);
  assert.equal(isSupportedImageFile(null), false);
});
