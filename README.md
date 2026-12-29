# zbxzbx98.github.io — 个人工具集 / Personal Toolbox

基于 **Vue 3 + Vite + Element Plus** 的个人工具网站，部署于 GitHub Pages。当前包含以下工具：

A personal toolbox built with **Vue 3 + Vite + Element Plus**, deployed on GitHub Pages. It currently includes:

| 模块 / Module | 说明 / Description | 详细文档 / Details |
| --- | --- | --- |
| 胜利女神：NIKKE 装备洗练计算器 | 单件与四件洗练策略、资源期望、逐件建议和概率预览 | [docs/affix-calc.md](docs/affix-calc.md) |
| 国服前哨基地资源产出计算器 | 按主线进度计算前哨基地产出，附芯尘（红球）表查询 | [docs/nikke-calc.md](docs/nikke-calc.md) |
| 在线数独求解器 | 9×9 数独候选剪枝 + 回溯求解 | [docs/sudoku.md](docs/sudoku.md) |

> 另有 `toy` 分支，用于打包成单 HTML 部署到 **B站 Toy 平台**（含云存档功能，仅含两个 NIKKE 计算器）。详见「分支说明」。

> There is also a `toy` branch packaged into a single HTML file for the **Bilibili Toy platform** (with cloud-save support; it contains only the two NIKKE calculators). See "Branches" below.

---

## 1. 装备洗练计算器 / Gear Affix Reroll Calculator

输入当前装备和目标词条，比较**全石头**与**允许秘钥**两套策略的期望消耗。国服版和国际服版使用相同的新洗练规则，旧版可单独切换。

| 计算模式 | 目标与算法 | 如何看建议 |
| --- | --- | --- |
| 单装备 | 用有限状态马尔可夫决策过程（MDP）精确求解。合并目标 `bsbj11` 要求暴击伤害或暴击率任一达到 11 阶 | 查看解锁、上锁和洗练顺序 |
| 四件装备，单个非合并目标 | 在 4,845 个四件组合状态上精确求解，支持最低覆盖件数 | 比较先洗每件一次的总期望，标出最低、并列最低和额外消耗 |
| 四件装备，多目标或合并目标 | 合并成员的阶数可以累加。算法比较候选分配，并根据洗练结果动态调整剩余目标 | 「本轮参考」按四件方案计算，其他建议按各件初始目标计算。结果为近似估算 |

例如，`gj4@4` 表示攻击力合计至少 4 阶，且四件各有一条攻击力。即使一件已有 4 阶，其余三件仍需洗出攻击力。

- **逐件建议与概率预览**会区分已达标和未分配目标，列出结果分布、达标概率及改善最大的结果。每洗一次，更新词条后再计算下一步。
- **初始参考分配**列出固定子目标的单件消耗。动态分配下，各件期望之和可能与角色总期望不同。
- 支持秘钥阈值、攒资源时间估算、对比变更、随机与自定义模拟，以及通过剪贴板分享和导入排查码。

详细说明（功能与核心算法）：[docs/affix-calc.md](docs/affix-calc.md)

## 2. 前哨基地资源产出计算器 / Outpost Resource Output Calculator

根据主线**普通关卡**与**困难关卡**进度计算当前前哨基地的资源产出速度（信用点/战斗数据辑/芯尘，含战术学院加成），并附**芯尘表**查询——方便查看打到哪一关才能获得新的红球（芯尘）速率提升。

- 支持国服等级修正、升/降序、显示/隐藏 .5 档；
- 多语言：简中 / 繁中 / 英 / 日 / 韩；
- 数据搬运自 [doro112 的 nikkeoutpost](https://nikkeoutpost.netlify.app)。

详细说明：[docs/nikke-calc.md](docs/nikke-calc.md)

## 3. 数独求解器 / Sudoku Solver

一个很小的功能：输入 9×9 数独盘面（空格填 0），点击求解即可得到答案。使用候选数剪枝 + DFS 回溯。

详细说明：[docs/sudoku.md](docs/sudoku.md)

---

## 技术栈 / Tech Stack

- [Vue 3](https://vuejs.org/) + [Vite](https://vitejs.dev/) + [Element Plus](https://element-plus.org/)
- [vue-router](https://router.vuejs.org/)（main 用 history 模式 / toy 用 hash 模式）
- [three.js](https://threejs.org/) + [vanta](https://www.vantajs.com/)（页面背景动效）
- 产物形态（toy 分支）：`index.html` + 外置 `index.js` / `style.css`，入口为经典脚本（IIFE）
- Web Worker（洗练计算，避免阻塞界面）
- B站 Toy SDK（toy 分支云存档）

## 分支说明 / Branches

| 分支 | 用途 | 路由 | 页面 | 云存档 |
| --- | --- | --- | --- | --- |
| `main` | GitHub Pages 部署 | history 模式 | 开始页 / 主页 / 数独 / 资源产出 / 装备洗练 | 无 |
| `toy` | 构建 B站 Toy（单界面产物） | hash 模式 | 装备洗练 / 资源产出 / 阿卡网页版 | 有（Toy SDK 云存储） |

- `main` 分支由 GitHub Actions（`.github/workflows/pages.yml`）自动构建并部署到 GitHub Pages，并生成 `404.html` 支持前端路由刷新；
- `toy` 分支三个 Toy（装备洗练 / 资源产出 / 阿卡网页版）共用同一工程，用 `npm run build:<toy>` **一次只打包一个界面**（`affix` / `nikke` / `arcana`），产物在 `dist/`，上传到 B站 Toy 平台（`https://www.bilibili.com/toy/<slug>/index.html`）即可使用；
- 两个分支的装备计算器功能保持一致（除云存档外），请勿把 toy 的云存档相关改动与 main 搞混。

## 构建 / Build

```sh
npm install
npm run dev      # 本地开发
npm run build    # 生产构建（main：全部页面 -> dist/）
```

- `toy` 分支另有一套脚本，用 `<toy>` = `affix` / `nikke` / `arcana` 选择要打包的界面：`npm run build:affix`、`npm run dev:nikke` 等，不写时默认 `arcana`；

## 目录结构 / Structure

```
├─ src/
│  ├─ views/
│  │  ├─ AffixCalc.vue        # 装备洗练计算器（单装备/角色）
│  │  ├─ NikkeCalc.vue        # 前哨基地资源产出计算器
│  │  ├─ Solve.vue            # 数独求解器
│  │  ├─ Effect.vue           # 开始页
│  │  └─ Home.vue             # 主页
│  ├─ components/
│  │  ├─ AffixForecast.vue    # 下一步概率预览
│  │  └─ AffixSimulator.vue   # 洗词条模拟器
│  ├─ affix_solver.js         # 单件 MDP 与动态分配的后续成本
│  ├─ affix_4gear_solver.js   # 四件求解入口与单目标状态表
│  ├─ affix_allocation.js     # 多目标与合并目标的动态分配
│  ├─ affix_share.mjs         # 排查码编解码与建议文本
│  ├─ affix_share_ui.js       # 剪贴板读写
│  └─ workers/
│     └─ affix.worker.js      # 计算 Worker
├─ public/
│  └─ json/                   # chapters.json / outpost.json / languages.json
└─ docs/                      # 模块详细文档
```

## 免责声明 / Disclaimer

计算器仅用于估计词条期望和给出大致最优策略，不一定为绝对正确的策略；任何使用造成的石头/秘钥消耗由使用者自行承担。

The calculators are for estimation only and may not be perfectly optimal; any stone/key spending is at the user's own risk.

---

制作：zbxzbx98 ｜ Made by zbxzbx98  
开源许可证/License：MIT  
虽然本项目使用MIT协议开源，不过如果您在使用本项目中的内容或相关产品时，能顺带提及一下本项目地址/部署页面链接/制作者名称等相关内容的话，本人不胜感激！  
Although this project is open-sourced under the MIT license, I would greatly appreciate it if you could mention the project's address/deployment page link/creator's name and other relevant information when using the content or related products of this project.

