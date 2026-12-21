import test from 'node:test';
import assert from 'node:assert/strict';

import {
  isQuickCaptureShortcut,
  isTypingTarget,
} from '../js/core/shortcuts.js';

test('快捷键：只匹配 Shift+N，忽略其他组合与重复/输入法状态', () => {
  assert.equal(isQuickCaptureShortcut({ key: 'N', shiftKey: true }), true);
  assert.equal(isQuickCaptureShortcut({ key: 'n', shiftKey: true }), true);
  assert.equal(isQuickCaptureShortcut({ key: 'N', shiftKey: false }), false);
  assert.equal(isQuickCaptureShortcut({ key: 'N', shiftKey: true, ctrlKey: true }), false);
  assert.equal(isQuickCaptureShortcut({ key: 'N', shiftKey: true, altKey: true }), false);
  assert.equal(isQuickCaptureShortcut({ key: 'N', shiftKey: true, metaKey: true }), false);
  assert.equal(isQuickCaptureShortcut({ key: 'N', shiftKey: true, repeat: true }), false);
  assert.equal(isQuickCaptureShortcut({ key: 'N', shiftKey: true, isComposing: true }), false);
  assert.equal(isQuickCaptureShortcut({ key: 'M', shiftKey: true }), false);
  assert.equal(isQuickCaptureShortcut(null), false);
});

test('输入目标：文本框/可编辑区域需要避让，文件框和按钮允许触发', () => {
  assert.equal(isTypingTarget({ tagName: 'INPUT', type: 'text' }), true);
  assert.equal(isTypingTarget({ tagName: 'INPUT', type: 'search' }), true);
  assert.equal(isTypingTarget({ tagName: 'INPUT' }), true);
  assert.equal(isTypingTarget({ tagName: 'TEXTAREA' }), true);
  assert.equal(isTypingTarget({ tagName: 'SELECT' }), true);
  assert.equal(isTypingTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(isTypingTarget({ tagName: 'INPUT', type: 'file' }), false);
  assert.equal(isTypingTarget({ tagName: 'INPUT', type: 'checkbox' }), false);
  assert.equal(isTypingTarget({ tagName: 'BUTTON' }), false);
  assert.equal(isTypingTarget({ tagName: 'DIV' }), false);
  assert.equal(isTypingTarget(null), false);
});
