# 参与贡献

感谢你愿意参与 MistakeSnap。这个项目是一个纯前端、本地优先的图片错题本，目标是让每个人都能保存和复习自己的错题，而不依赖内置题库或 OCR。

## 开发环境

- 浏览器：Chrome / Edge 桌面版；
- 本地服务：`python -m http.server 8080` 或 `npx serve .`；
- 单元测试：Node.js 20+，运行 `npm test`；
- 无需安装任何运行时依赖，也不需要构建。

请先阅读 [README.md](README.md) 和 [docs/architecture.md](docs/architecture.md)。

## 分支和提交规范

- `main` 分支保持可运行；不要直接向 `main` 推送代码；
- 每个任务从 `main` 创建独立分支：
  - `feat/模块-简述`，例如 `feat/crop-question-image`；
  - `fix/模块-简述`，例如 `fix/delete-review-records`；
  - `docs/内容`、`test/内容`。
- 提交信息使用简短的动词开头：
  - `feat: 支持从同一张图框选答案`
  - `fix: 删除错题时同步清理复习记录`
  - `test: 补充随机队列边界用例`
  - `docs: 更新复习规则说明`

## 修改范围

- 成员A：`js/image/`、`css/crop.css`、`tests/image-*.test.mjs`、`tests/capture.test.mjs`；
- 成员B：`js/core/`、`tests/core-*.test.mjs`、`tests/shortcut.test.mjs`；
- 成员C：`js/app/`、`css/style.css`、`index.html`、`docs/`、`README.md`。

跨模块修改请先在 Issue 中说明，并请对应模块负责人 Review。共享接口（题目记录结构、模块参数）变更时，先更新 [docs/architecture.md](docs/architecture.md)。

## Pull Request 要求

1. 关联对应的 Issue（例如 `Closes #12`）；
2. 只做一件事，控制改动范围；
3. 说明改了什么、为什么改、如何验证；
4. 附截图或测试输出（界面改动必须附截图）；
5. 至少由另一名成员 Review 后合并；
6. 合并前确认 `npm test` 通过，并确认没有把真实考试题、图片或个人信息提交进仓库。

## 提交内容与隐私

- 不要在仓库中提交真实考试题、真实错题照片、姓名、学号、手机号等个人信息；
- 演示或测试图片使用虚构内容（参考 `samples/demo-page.png`）；
- 用户图片只由浏览器本地读取，不要新增上传服务器或云同步逻辑。

## 报告问题

请使用 `.github/ISSUE_TEMPLATE/` 中的模板，说明：

- 复现步骤；
- 浏览器和操作系统；
- 期望行为与实际行为；
- 必要截图或控制台报错。

## 行为准则

参与讨论和 Review 时保持礼貌、对事不对人；欢迎指出问题和提出改进建议。
