/**
 * 图片裁剪模块 — 图片读取、题目/答案框选与裁剪压缩
 * ------------------------------------------------------------
 * 浏览器模块：使用 Canvas 把原图规范到最长边 1600px 左右，
 * 让用户用矩形框选题目或答案区域，裁剪出 JPEG Blob。
 * 纯几何函数放在文件前半部分，便于 Node 单元测试。
 */

export const MAX_IMAGE_SIDE = 1600;
const MIN_SELECTION_SIZE = 12; // 以裁剪源画布像素计
const DEFAULT_MIME = 'image/jpeg';
const DEFAULT_QUALITY = 0.86;

export function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

/**
 * 将拖拽起点和终点规范成位于画布范围内的正向矩形。
 * 返回 { x, y, width, height }，单位为源画布像素。
 */
export function normalizeSelection(start, end, maxWidth, maxHeight) {
  const x1 = clamp(Math.min(start.x, end.x), 0, maxWidth);
  const y1 = clamp(Math.min(start.y, end.y), 0, maxHeight);
  const x2 = clamp(Math.max(start.x, end.x), 0, maxWidth);
  const y2 = clamp(Math.max(start.y, end.y), 0, maxHeight);
  return { x: x1, y: y1, width: x2 - x1, height: y2 - y1 };
}

/** 校验并返回可接受的图片 MIME 类型说明（仅用于提示）。 */
export function isSupportedImageFile(file) {
  if (!file) return false;
  if (file.type) {
    return ['image/jpeg', 'image/png', 'image/webp', 'image/bmp', 'image/gif'].includes(file.type);
  }
  return /\.(jpe?g|png|webp|bmp|gif)$/i.test(file.name || '');
}

/**
 * 读取图片文件并缩放为用于框选/裁剪的源画布。
 * 使用 createImageBitmap 应用手机照片的 EXIF 方向；不支持时回退到 <img>。
 * @param {File} file
 * @param {number} maxSide
 */
export async function loadImageSource(file, maxSide = MAX_IMAGE_SIDE) {
  if (!file) throw new Error('请选择图片文件');
  if (!isSupportedImageFile(file)) {
    throw new Error('请选择 JPG、PNG、WebP 等常见图片格式');
  }

  let drawable;
  let width;
  let height;

  try {
    if (typeof createImageBitmap === 'function') {
      drawable = await createImageBitmap(file, { imageOrientation: 'from-image' });
      width = drawable.width;
      height = drawable.height;
    } else {
      throw new Error('createImageBitmap unavailable');
    }
  } catch {
    const objectUrl = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.decoding = 'async';
      image.src = objectUrl;
      if (typeof image.decode === 'function') {
        await image.decode();
      } else {
        await new Promise((resolve, reject) => {
          image.onload = resolve;
          image.onerror = () => reject(new Error('图片读取失败'));
        });
      }
      drawable = image;
      width = image.naturalWidth;
      height = image.naturalHeight;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  if (!width || !height) throw new Error('图片没有有效尺寸');

  const scale = Math.min(1, maxSide / Math.max(width, height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));

  const context = canvas.getContext('2d');
  if (!context) throw new Error('浏览器无法创建绘图画布');
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(drawable, 0, 0, canvas.width, canvas.height);

  if (typeof drawable.close === 'function') drawable.close();

  return {
    canvas,
    name: file.name || '图片',
    originalWidth: width,
    originalHeight: height,
    width: canvas.width,
    height: canvas.height,
  };
}

/**
 * 从源画布裁剪出选区并压缩为 Blob。
 * @param {HTMLCanvasElement} sourceCanvas
 * @param {{x:number,y:number,width:number,height:number}} selection
 */
export async function cropSourceToBlob(
  sourceCanvas,
  selection,
  { mime = DEFAULT_MIME, quality = DEFAULT_QUALITY } = {},
) {
  if (!sourceCanvas) throw new Error('没有源图片');
  if (!selection) throw new Error('还没有框选区域');

  const rect = normalizeSelection(
    { x: selection.x, y: selection.y },
    { x: selection.x + selection.width, y: selection.y + selection.height },
    sourceCanvas.width,
    sourceCanvas.height,
  );

  if (rect.width < 1 || rect.height < 1) throw new Error('框选区域太小');

  const output = document.createElement('canvas');
  output.width = Math.max(1, Math.round(rect.width));
  output.height = Math.max(1, Math.round(rect.height));

  const context = output.getContext('2d');
  if (!context) throw new Error('浏览器无法创建裁剪画布');
  // 统一铺白底，避免透明区域在 JPEG 中变黑。
  context.fillStyle = '#ffffff';
  context.fillRect(0, 0, output.width, output.height);
  context.imageSmoothingEnabled = true;
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    sourceCanvas,
    rect.x,
    rect.y,
    rect.width,
    rect.height,
    0,
    0,
    output.width,
    output.height,
  );

  return new Promise((resolve, reject) => {
    output.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('图片裁剪失败，请重试'));
      },
      mime,
      quality,
    );
  });
}

/**
 * 可复用的矩形框选组件。
 * 用法：
 *   const editor = new CropEditor({ container, onChange });
 *   editor.setSource(await loadImageSource(file));
 *   const blob = await editor.cropToBlob();
 */
export class CropEditor {
  constructor({ container, onChange = () => {} } = {}) {
    if (!container) throw new Error('CropEditor 需要 container');
    this.container = container;
    this.onChange = onChange;
    this.source = null;
    this.selection = null;
    this.dragging = false;
    this.dragStart = null;

    this.container.innerHTML = `
      <div class="crop-editor">
        <div class="crop-empty" data-role="empty">还没有选择图片</div>
        <div class="crop-stage" data-role="stage" hidden>
          <canvas class="crop-canvas" data-role="canvas"></canvas>
          <div class="crop-selection" data-role="selection" hidden></div>
        </div>
        <div class="crop-actions">
          <span class="crop-hint" data-role="hint">在图片上拖动框选区域</span>
          <button type="button" class="btn btn-quiet btn-small" data-role="clear" disabled>清除选区</button>
        </div>
      </div>`;

    this.emptyEl = this.container.querySelector('[data-role="empty"]');
    this.stageEl = this.container.querySelector('[data-role="stage"]');
    this.canvasEl = this.container.querySelector('[data-role="canvas"]');
    this.selectionEl = this.container.querySelector('[data-role="selection"]');
    this.clearButton = this.container.querySelector('[data-role="clear"]');

    this.handlePointerDown = this.handlePointerDown.bind(this);
    this.handlePointerMove = this.handlePointerMove.bind(this);
    this.handlePointerUp = this.handlePointerUp.bind(this);
    this.handlePointerCancel = this.handlePointerCancel.bind(this);
    this.handleResize = this.handleResize.bind(this);

    this.stageEl.addEventListener('pointerdown', this.handlePointerDown);
    this.stageEl.addEventListener('pointermove', this.handlePointerMove);
    this.stageEl.addEventListener('pointerup', this.handlePointerUp);
    this.stageEl.addEventListener('pointercancel', this.handlePointerCancel);
    this.clearButton.addEventListener('click', () => this.clearSelection());
    window.addEventListener('resize', this.handleResize);
  }

  /** 传入 loadImageSource 的结果；传 null 清空。 */
  setSource(source) {
    this.source = source || null;
    this.clearSelection(false);

    if (!this.source) {
      this.emptyEl.hidden = false;
      this.stageEl.hidden = true;
      this.clearButton.disabled = true;
      this.onChange(null);
      return;
    }

    this.emptyEl.hidden = true;
    this.stageEl.hidden = false;
    this.canvasEl.width = this.source.canvas.width;
    this.canvasEl.height = this.source.canvas.height;
    const context = this.canvasEl.getContext('2d');
    context.drawImage(this.source.canvas, 0, 0);
    this.clearButton.disabled = true;
    this.onChange(null);
  }

  getSelection() {
    return this.selection ? { ...this.selection } : null;
  }

  hasSelection() {
    return Boolean(this.selection);
  }

  clearSelection(notify = true) {
    this.selection = null;
    this.dragging = false;
    this.dragStart = null;
    this.selectionEl.hidden = true;
    this.clearButton.disabled = true;
    if (notify) this.onChange(null);
  }

  handleResize() {
    this.drawSelection();
  }

  clientToCanvas(clientX, clientY) {
    const rect = this.canvasEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return { x: 0, y: 0 };
    const x = ((clientX - rect.left) / rect.width) * this.canvasEl.width;
    const y = ((clientY - rect.top) / rect.height) * this.canvasEl.height;
    return {
      x: clamp(x, 0, this.canvasEl.width),
      y: clamp(y, 0, this.canvasEl.height),
    };
  }

  handlePointerDown(event) {
    if (!this.source) return;
    if (event.button !== undefined && event.button !== 0) return;
    event.preventDefault();
    this.dragging = true;
    this.dragStart = this.clientToCanvas(event.clientX, event.clientY);
    this.selection = { x: this.dragStart.x, y: this.dragStart.y, width: 0, height: 0 };
    this.selectionEl.hidden = false;
    this.drawSelection();
    this.clearButton.disabled = true;
    this.onChange(null);
    try {
      this.stageEl.setPointerCapture(event.pointerId);
    } catch {
      /* 某些浏览器/指针设备不支持 capture，不影响基本拖动 */
    }
  }

  handlePointerMove(event) {
    if (!this.dragging || !this.dragStart) return;
    event.preventDefault();
    const point = this.clientToCanvas(event.clientX, event.clientY);
    this.selection = normalizeSelection(
      this.dragStart,
      point,
      this.canvasEl.width,
      this.canvasEl.height,
    );
    this.drawSelection();
  }

  handlePointerUp(event) {
    if (!this.dragging) return;
    event.preventDefault();
    this.dragging = false;
    const point = this.clientToCanvas(event.clientX, event.clientY);
    const rect = normalizeSelection(
      this.dragStart,
      point,
      this.canvasEl.width,
      this.canvasEl.height,
    );

    try {
      this.stageEl.releasePointerCapture(event.pointerId);
    } catch {
      /* ignore */
    }

    this.selection =
      rect.width >= MIN_SELECTION_SIZE && rect.height >= MIN_SELECTION_SIZE ? rect : null;
    this.dragStart = null;

    if (!this.selection) {
      this.selectionEl.hidden = true;
      this.clearButton.disabled = true;
      this.onChange(null);
      return;
    }

    this.drawSelection();
    this.clearButton.disabled = false;
    this.onChange(this.getSelection());
  }

  handlePointerCancel() {
    this.dragging = false;
    this.dragStart = null;
    if (!this.selection || this.selection.width < MIN_SELECTION_SIZE) {
      this.selection = null;
      this.selectionEl.hidden = true;
      this.clearButton.disabled = true;
      this.onChange(null);
    }
  }

  drawSelection() {
    if (!this.selection || !this.source) {
      this.selectionEl.hidden = true;
      return;
    }
    const rect = this.canvasEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const scaleX = rect.width / this.canvasEl.width;
    const scaleY = rect.height / this.canvasEl.height;

    this.selectionEl.style.left = `${this.selection.x * scaleX}px`;
    this.selectionEl.style.top = `${this.selection.y * scaleY}px`;
    this.selectionEl.style.width = `${this.selection.width * scaleX}px`;
    this.selectionEl.style.height = `${this.selection.height * scaleY}px`;
    this.selectionEl.hidden = false;
  }

  async cropToBlob(options = {}) {
    if (!this.source || !this.selection) return null;
    return cropSourceToBlob(this.source.canvas, this.selection, options);
  }

  destroy() {
    this.stageEl.removeEventListener('pointerdown', this.handlePointerDown);
    this.stageEl.removeEventListener('pointermove', this.handlePointerMove);
    this.stageEl.removeEventListener('pointerup', this.handlePointerUp);
    this.stageEl.removeEventListener('pointercancel', this.handlePointerCancel);
    window.removeEventListener('resize', this.handleResize);
    this.container.innerHTML = '';
  }
}
