/**
 * 屏幕截图读取
 * ------------------------------------------------------------
 * 负责：
 *   - 检查浏览器是否支持屏幕捕获
 *   - 通过浏览器的共享屏幕选择框获取当前画面
 *   - 截取当前帧，缩放并生成 PNG File，交给添加错题流程
 *
 * 说明：浏览器出于安全限制，必须在用户授权后共享；
 * 不能在用户未操作时静默截屏，也不能注册系统级全局快捷键。
 * 生成的 File 只在本机处理，不会上传服务器。
 */

const DEFAULT_MAX_SIDE = 1600;
const CAPTURE_FILE_PREFIX = '屏幕截图';

const pad = (value) => String(value).padStart(2, '0');

/** 当前环境是否提供 getDisplayMedia（需要 HTTPS 或 localhost）。 */
export function isScreenCaptureSupported(env = globalThis) {
  return Boolean(env?.navigator?.mediaDevices?.getDisplayMedia);
}

/** 生成稳定的截图文件名，例如：屏幕截图-20261221-093045.png */
export function createCaptureFileName(date = new Date()) {
  const stamp = [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('');
  const time = [pad(date.getHours()), pad(date.getMinutes()), pad(date.getSeconds())].join('');
  return `${CAPTURE_FILE_PREFIX}-${stamp}-${time}.png`;
}

/** 把任意尺寸等比缩放到最长边不超过 maxSide。 */
export function fitWithin(width, height, maxSide = DEFAULT_MAX_SIDE) {
  const safeWidth = Math.max(0, Number(width) || 0);
  const safeHeight = Math.max(0, Number(height) || 0);
  const longest = Math.max(safeWidth, safeHeight);
  if (!longest) return { width: 0, height: 0, scale: 1 };
  const scale = Math.min(1, maxSide / longest);
  return {
    width: Math.max(1, Math.round(safeWidth * scale)),
    height: Math.max(1, Math.round(safeHeight * scale)),
    scale,
  };
}

function waitForVideoFrame(video) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      resolve();
    };
    if (typeof video.requestVideoFrameCallback === 'function') {
      video.requestVideoFrameCallback(finish);
      setTimeout(finish, 400);
    } else {
      setTimeout(finish, 150);
    }
  });
}

/**
 * 弹出浏览器的共享选择框并截取当前帧。
 * 用户取消或拒绝授权时抛出 NotAllowedError / AbortError。
 * @returns {Promise<File>} PNG 图片文件
 */
export async function captureScreenFrame({ maxSide = DEFAULT_MAX_SIDE, fileName } = {}) {
  if (!isScreenCaptureSupported()) {
    throw new Error('当前浏览器不支持屏幕截图，请改用“选择题目图片”或粘贴截图');
  }

  const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: false });
  try {
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;

    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('等待屏幕画面超时')), 10000);
      video.addEventListener(
        'loadedmetadata',
        () => {
          clearTimeout(timer);
          resolve();
        },
        { once: true },
      );
      video.addEventListener(
        'error',
        () => {
          clearTimeout(timer);
          reject(new Error('读取屏幕画面失败'));
        },
        { once: true },
      );
    });

    await video.play();
    await waitForVideoFrame(video);

    const sourceWidth = video.videoWidth;
    const sourceHeight = video.videoHeight;
    if (!sourceWidth || !sourceHeight) throw new Error('未读取到屏幕画面');

    const { width, height } = fitWithin(sourceWidth, sourceHeight, maxSide);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('无法创建截图画布');
    context.drawImage(video, 0, 0, width, height);

    const blob = await new Promise((resolve, reject) => {
      canvas.toBlob((result) => {
        if (result) resolve(result);
        else reject(new Error('生成截图失败'));
      }, 'image/png');
    });

    return new File([blob], fileName || createCaptureFileName(), { type: 'image/png' });
  } finally {
    for (const track of stream.getTracks()) track.stop();
  }
}
