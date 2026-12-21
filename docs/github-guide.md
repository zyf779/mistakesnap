# GitHub 建仓、添加成员与三人协作步骤

> 适用：愿意用 GitHub 完成课程项目的小组。若老师指定 Gitee / AtomGit，Git 命令相同，把 `origin` 地址换成对应平台的仓库地址即可。
>
> 仓库名建议：`mistakesnap`；描述：`MistakeSnap — 图片错题剪贴本（本地优先，框选题目/答案，按错误次数安排复习）`。

## 一、项目发起人：创建 GitHub 仓库

### 1. 在 GitHub 网页上新建仓库

1. 登录 GitHub，点击右上角 `+` → **New repository**；
2. Repository name 填 `mistakesnap`；
3. 选择 **Public**（课程项目需要公开，方便老师和同学访问）；
4. **不要勾选** “Add a README file”“Add .gitignore”“Choose a license”——本地已经有这些文件，勾选会导致首次推送冲突；
5. 点击 **Create repository**；
6. 复制页面上的仓库地址，例如：

```text
https://github.com/<owner>/mistakesnap.git
```

### 2. 配置本机 Git 身份

在项目目录中设置 Git 用户名和邮箱。邮箱建议使用 GitHub 账号绑定的邮箱；若不想公开邮箱，可在 GitHub → Settings → Emails 中找到 noreply 邮箱。

```powershell
cd "C:\Users\lenovo\OneDrive\Desktop\计算机系统开源导论\项目"
git config user.name "你的名字或GitHub用户名"
git config user.email "你的GitHub邮箱"
```

也可以加 `--global` 设置成全局默认。

### 3. 初始化并推送 `main`

如果目录中还没有 `.git`：

```powershell
git init -b main
git add .
git commit -m "chore: initial MistakeSnap v0.1.0"
git remote add origin https://github.com/<owner>/mistakesnap.git
git branch -M main
git push -u origin main
```

第一次推送可能要求登录。推荐让 Git Credential Manager 弹出浏览器授权；或者在 GitHub → Settings → Developer settings → Personal access tokens 创建 token 后，用 token 作为 HTTPS 密码（不要提交到仓库）。

推送后刷新 GitHub，应能看到 `index.html`、`js/`、`docs/` 等文件；提交历史中有一条初始提交。

### 4. 添加其他两名成员

1. 打开仓库 → **Settings** → **Collaborators**（或 **Collaborators and teams**）；
2. 点击 **Add people**；
3. 输入两位成员的 GitHub 用户名/邮箱，发送邀请；
4. 两位成员登录 GitHub，在通知或邮件中点击 **Accept invitation**；
5. 确认 Settings 的 Collaborators 列表中显示三位成员。

> 加为 Collaborator 后，成员可以直接 clone 仓库、创建分支并 push 分支；不要直接把 `main` 的写权限当作“各自随便推 main”。
>
> 如果老师要求使用 Fork 流程，成员也可以先 Fork 再提 PR；不过三人小团队直接加 Collaborator 更便于两天内完成。

### 5. 保护 `main` 分支

建议在 Settings → **Branches** → **Add branch protection rule**：

- Branch name pattern：`main`
- 勾选 **Require a pull request before merging**
- **Require approvals**：1
- 勾选 **Require status checks to pass before merging**，并在搜索中选择 `test`（首次 CI 运行后出现）
- 勾选 **Require conversation resolution before merging**
- 可选：禁止 force push、禁止直接删除

这样每个人都要走“分支 → PR → 另一人 Review → 合并”。

### 6. 开启 GitHub Pages（可选，强烈建议）

1. 仓库 → **Settings** → **Pages**；
2. Build and deployment → Source 选择 **Deploy from a branch**；
3. Branch 选择 `main`，文件夹选择 `/ (root)`，点击 Save；
4. 等待一分钟左右，页面会给出访问地址，通常是：

```text
https://<owner>.github.io/mistakesnap/
```

打开链接即可直接给老师演示（要使用 HTTPS 链接，不要用本地 `file://`）。

### 7. 添加仓库信息

在仓库首页右侧 About 区域：

- Description：`MistakeSnap — 图片错题剪贴本：框选题目/答案，按错误次数安排复习`
- Topics：`mistakesnap`、`错题本`、`vanilla-js`、`indexeddb`、`local-first`、`education`
- 可选：在 README 中补充真实的 GitHub 仓库地址、Pages 访问地址，并把 Tests 徽章换成 `.github/workflows/test.yml` 的 Actions 徽章。

## 二、其他成员：如何拉取代码并添加自己的代码

### 1. 接受邀请

先接受 Collaborator 邀请，确保 Settings → Collaborators 里能看到自己。

### 2. 克隆仓库

```powershell
git clone https://github.com/<owner>/mistakesnap.git
cd mistakesnap
git config user.name "成员姓名"
git config user.email "成员GitHub邮箱"
```

### 3. 每次开发前同步主分支

```powershell
git checkout main
git pull origin main
```

### 4. 新建自己的功能分支

不要直接在 `main` 上改；按模块和任务起分支：

```powershell
# 成员A：图片裁剪
git checkout -b feat/member-a-crop

# 成员B：查询、复习调度、统计
git checkout -b feat/member-b-schedule

# 成员C：界面、存储、集成
git checkout -b feat/member-c-ui
```

### 5. 修改自己负责的文件

只在本人模块范围内修改，避免多人同时改同一文件：

| 成员 | 主要修改文件 |
|---|---|
| 成员A | `js/member-a/crop.js`、`css/crop.css`、`tests/member-a-crop.test.mjs`、`samples/` |
| 成员B | `js/member-b/query.js`、`schedule.js`、`stats.js`、`tests/member-b-*.test.mjs` |
| 成员C | `index.html`、`css/style.css`、`js/member-c/app.js`、`storage.js`、`README.md`、`docs/` |

需要改其他成员模块时，先在 Issue 里沟通，并请对应成员 Review。

### 6. 本地测试

```powershell
npm test
python -m http.server 8080
```

打开 <http://localhost:8080>，按自己的改动走一遍手动流程。界面改动请截图。

### 7. 提交并推送分支

```powershell
git status
git add js/member-a/crop.js css/crop.css tests/member-a-crop.test.mjs
git commit -m "feat: 完善题目框选与裁剪交互"
git push -u origin feat/member-a-crop
```

提交信息建议使用动词开头，例如 `feat:`、`fix:`、`test:`、`docs:`、`chore:`。

### 8. 在 GitHub 上创建 Pull Request

1. 打开仓库首页，通常会看到 “Compare & pull request” 提示；也可以进入 **Pull requests** → **New pull request**；
2. Base 选 `main`，Compare 选自己的分支；
3. 填写标题和说明：
   - 改了什么；
   - 对应哪个 Issue（写 `Closes #1`）；
   - 如何测试/验证；
   - 界面改动附截图。
4. 在右侧 **Reviewers** 选择另一名成员；
5. 点击 **Create pull request**。

### 9. 互相 Review

Reviewer 打开 PR → **Files changed**：

- 看改动是否只涉及本人模块；
- 看是否引入真实考试题、个人信息、密钥；
- 看是否保持“提交前可撤销、提交才更新”的规则；
- 可以点行号写评论；
- 确认无误后点 **Review changes** → **Approve**；有问题选 **Request changes**。

作者根据评论修改后再次 push 同一分支，PR 会自动更新。

### 10. 合并与同步

PR 获得 Approve 且 CI 通过后，由作者或 Reviewer 点击 **Merge pull request**（推荐 **Squash and merge**，历史更清晰），删除远端分支。

然后每个人在本地同步：

```powershell
git checkout main
git pull origin main
git branch -d feat/member-a-crop
```

## 三、三个人如何各自形成可见贡献

本项目的代码已经按 A/B/C 三个模块准备好，模块边界清楚。建议按以下两种方式之一在 GitHub 上留下真实、可核验的三人贡献：

### 方式一：完整基线 + 每人一次真实 PR（最稳妥）

1. 发起人把当前完整项目推到 `main` 作为团队共同基线；
2. 成员A 认领裁剪模块，在本人分支做一次真实的测试补充/边界修复/体验优化后开 PR；
3. 成员B 认领查询与调度模块，做同类 PR；
4. 成员C 认领界面/存储/文档，做同类 PR；
5. 三人互相 Review 并合并；每人的 PR、commit、Review 记录都可见。

示例可认领的真实改动：

- A：补充裁剪选区边界测试，或修复特定图片方向/超小选区的问题；
- B：补充随机队列/复习间隔边界测试，或增加按日期筛选/统计；
- C：补充删除/撤销流程测试，完善 README 截图和手动验收清单。

### 方式二：骨架基线 + 三个模块 PR（若希望从第一次提交就按模块归属）

1. 发起人只推送最小骨架（`README.md`、`LICENSE`、`.github/`、docs、空的目录或占位说明）；
2. 三名成员拿到项目文件后，各自在分支上合并自己负责模块的代码和测试；
3. 分别开 PR，互相 Review 后合并。

> 注意：不要伪造作者、伪造合并记录或让一个人代替三个人提交。课程如果要求“每人贡献”，请按真实情况操作；即使采用方式一，每个人也应当确实完成自己的模块 Review 和至少一次真实修改。

## 四、Issue、看板与里程碑

建议至少建以下 Issues（标题可按实际调整）：

1. `[A] 图片读取、方向处理与缩放`
2. `[A] 矩形框选与裁剪压缩`
3. `[B] 多级分类树与分类过滤`
4. `[B] 到期队列、随机队列与复习间隔`
5. `[B] 正确率与统计`
6. `[C] 添加错题向导与正确/错误/撤销交互`
7. `[C] 分类浏览、随机练习与删除确认`
8. `[C] README、手动验收与 Pages 部署`

在仓库 **Projects** 里建一个看板（Todo / Doing / Review / Done），把 Issue 拖进去；在 **Milestones** 建 `v0.1.0`，关联所有 Issue。PR 描述里写 `Closes #编号`，合并后 Issue 会自动关闭。

## 五、常见问题

**Q1：`git push` 提示没有权限**
确认已接受 Collaborator 邀请，且远程地址是 `<owner>/mistakesnap.git`，不是原项目或别人的仓库。

**Q2：`git push` 要求输入密码**
GitHub 不再支持账号密码推送。使用 Git Credential Manager 浏览器登录，或创建 Personal Access Token 作为密码；不要把 token 写入仓库。

**Q3：提交后 GitHub 上不显示自己的头像/贡献**
检查 `git config user.email` 是否与 GitHub 账号邮箱一致（或使用 GitHub 提供的 noreply 邮箱）。

**Q4：`git pull` 提示冲突**
先在 `main` 上 `git pull`，再切回自己的分支 `git rebase main` 或 `git merge main`，解决冲突后提交；小团队建议每天开始前先同步一次。

**Q5：Pages 部署后 404**
确认 Pages 的 Source 是 `main` 的 `/ (root)`，且 `index.html` 位于根目录；等待 Actions/Pages 部署完成。

**Q6：直接双击 `index.html` 打不开功能**
ES Modules 在 `file://` 下会被拦截，请使用 `python -m http.server 8080` 或 Pages 地址。

**Q7：成员本地看到的数据不一样**
这是本地优先设计的预期：数据保存在各自浏览器的 IndexedDB 里，不跨设备同步。演示时请在同一台电脑、同一浏览器中进行。
