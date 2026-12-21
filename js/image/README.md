# 图片裁剪模块 · 图片读取与框选裁剪

负责文件：

- `js/image/crop.js`
- `js/image/capture.js`
- `css/crop.css`
- `tests/image-crop.test.mjs`
- `tests/capture.test.mjs`
- `samples/`（虚构示例图片）

## 本模块做什么

1. 读取 JPG/PNG/WebP 等图片，按最长边 1600px 缩放，并处理手机照片方向；
2. 在图片上拖动矩形框选题目/答案，坐标映射到源画布像素；
3. 把选区裁剪并压缩成 JPEG Blob；
4. 提供可复用的 `CropEditor` 和纯几何函数 `normalizeSelection`；
5. 通过浏览器 `getDisplayMedia` 和 Canvas 截取当前屏幕帧，生成 PNG File 交给添加错题流程；
6. 提供截图文件名、尺寸适配和屏幕捕获支持检测等可测试辅助函数。

## 对外接口

```js
loadImageSource(file) -> Promise<{ canvas, name, width, height, ... }>
new CropEditor({ container, onChange })
  .setSource(source)
  .getSelection() -> { x, y, width, height } | null
  .hasSelection() -> boolean
  .clearSelection()
  .cropToBlob() -> Promise<Blob | null>
  .destroy()

// capture.js
isScreenCaptureSupported(env?) -> boolean
createCaptureFileName(date?) -> string
fitWithin(width, height, maxSide?) -> { width, height, scale }
captureScreenFrame({ maxSide?, fileName? }) -> Promise<File>
```

本模块不读写 IndexedDB，不维护页面状态。题目/答案截图是两张独立 JPEG，支持从同一张原图或两张不同原图分别框选。

## 验证

```powershell
node --test tests/image-crop.test.mjs tests/capture.test.mjs
```

手动验证：

- [ ] 上传竖拍手机照片，方向正确、最长边不超过 1600px；
- [ ] 正向和反向拖拽都能得到正确矩形；
- [ ] 选区过小时不生成结果；
- [ ] 点击“清除选区”后需要重新框选；
- [ ] 题目和答案可以分别从同一张图或两张图裁剪；
- [ ] 在添加页点击“截图添加”或按 Shift+N，授权共享后截图进入题目框选区；
- [ ] 取消共享选择框时，页面不报错、不产生坏数据。

## 边界

- 不支持 PDF、HEIC；
- 不做旋转、透视校正、抠图；
- 裁剪输出为 JPEG，统一铺白底；
- 选区使用源画布像素坐标，因此不受 CSS 缩放影响；
- 屏幕截图需要浏览器用户授权（`getDisplayMedia`），只支持 HTTPS/localhost，截取的是共享画面当前帧，不是系统级静默截图；
- 截图最长边限制为 1600px，与 `loadImageSource` 的缩放策略一致。

更完整的模块接口见 [docs/module-guide.md](../../docs/module-guide.md) 和 [docs/architecture.md](../../docs/architecture.md)。
