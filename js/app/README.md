# 界面集成模块 · 界面、本地存储与集成

负责文件：

- `index.html`
- `css/style.css`
- `js/app/storage.js`
- `js/app/app.js`
- `README.md`、`CONTRIBUTING.md`、`docs/`、`.github/`、`tests/` 的集成与文档部分

## 本模块做什么

1. 搭建四个页面：今日复习 / 错题本 / 随机练习 / 统计；
2. 实现添加错题向导：上传 → 框选题目 → 框选答案 → 分类保存；
3. 实现复习/练习会话：显示答案、正确/错误、撤销、改选、下一题/完成；
4. 在点击“下一题/完成”时，事务性地更新题目调度并追加复习记录；
5. 使用 IndexedDB 保存题目和图片 Blob，删除时清理关联复习记录；
6. 实现分类浏览、随机练习设置、正确率统计和删除确认；
7. 在页面内响应 `Shift+N` 快捷键和“截图添加”按钮，调用屏幕捕获并把截图载入添加错题向导；支持在添加第一步用 `Ctrl+V` 粘贴截图；输入框内不触发快捷键。

## 集成约束

- 图片裁剪、屏幕截图调用 `js/image/crop.js`、`js/image/capture.js`；
- 快捷键匹配和输入框避让调用 `js/core/shortcuts.js`；
- 分类、队列、调度、统计全部调用 `js/core/`，不在 `app.js` 中重写算法；
- 只有最终提交才调用 `saveReviewResult`；撤回/改选只改变界面状态；
- 图片以 Blob 存在 IndexedDB，不转 base64 塞进 localStorage。

## 数据流

```text
添加错题：
  File / 截图 File / 粘贴 File → loadImageSource → CropEditor → cropToBlob (x2)
       → addQuestion → IndexedDB → 错题本

快捷截图：
  Shift+N / 截图添加按钮 → getDisplayMedia → 当前帧 Canvas → PNG File
       → 添加错题第一步（用户授权；取消时留在当前页面）

复习/随机练习：
  buildDueQueue / buildRandomQueue → session.queue
       → 显示题目 → 显示答案 → 正确/错误 → 撤销/改选
       → 下一题/完成 → applyResult → saveReviewResult → 刷新界面

删除：
  确认 → deleteQuestion → 删除题目与 reviews(questionId) → 刷新统计
```

## 验证

- `npm test`：纯函数测试；
- 手动验收清单：[docs/manual-test.md](../../docs/manual-test.md)；
- 浏览器端已实际走通上传、裁剪、保存、分类浏览、随机练习、正确→撤销→改选提交、到期复习、统计和删除；
- 快捷截图已验证：`Shift+N`、按钮、`Ctrl+V` 粘贴截图（屏幕捕获在自动化测试中使用模拟流，真实使用时由浏览器弹出共享选择框）。

## 边界

- 不做云同步、账号、导出备份；
- 不支持 OCR 和自动判分；
- 删除不可恢复；
- 图片是本地 IndexedDB 数据，不跨浏览器/设备。

更完整的设计说明见 [docs/architecture.md](../../docs/architecture.md)，GitHub 流程见 [docs/github-guide.md](../../docs/github-guide.md)。
