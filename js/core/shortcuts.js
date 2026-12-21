/**
 * 快捷键规则（纯函数）
 * ------------------------------------------------------------
 * 负责：
 *   - 判断键盘事件是否匹配“截图添加错题”快捷键 Shift+N
 *   - 判断事件目标是否正在输入文字，避免在输入框里误触发
 *
 * 不依赖 DOM，可直接在 Node 中测试。
 */

export const QUICK_CAPTURE_SHORTCUT = 'Shift+N';

/**
 * 是否匹配截图添加快捷键。
 * 规则：仅 Shift + N；不带 Ctrl / Alt / Meta；忽略长按重复和输入法组合态。
 */
export function isQuickCaptureShortcut(event) {
  if (!event || event.repeat || event.isComposing) return false;
  if (!event.shiftKey || event.ctrlKey || event.altKey || event.metaKey) return false;
  return String(event.key || '').toLowerCase() === 'n';
}

/**
 * 判断事件目标是否是可编辑区域。
 * 文本类 input、textarea、select 和 contenteditable 都视为输入区域；
 * 按钮、复选框、单选框、文件选择框不算输入区域。
 */
export function isTypingTarget(target) {
  if (!target) return false;
  const tagName = String(target.tagName || '').toLowerCase();
  if (tagName === 'textarea' || tagName === 'select') return true;
  if (tagName === 'input') {
    const type = String(target.type || 'text').toLowerCase();
    return ![
      'button',
      'checkbox',
      'color',
      'file',
      'hidden',
      'image',
      'radio',
      'range',
      'reset',
      'submit',
    ].includes(type);
  }
  return target.isContentEditable === true;
}
