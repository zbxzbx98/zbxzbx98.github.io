# 胜利女神：NIKKE 装备洗练计算器

> Gear Affix Reroll Calculator for NIKKE (Goddess of Victory)

计算单件或四件装备的石头与秘钥期望，提供逐件建议和下一步概率预览。

Compare expected stone and key costs, inspect the next roll’s outcomes, and choose which piece to reroll first.

---

## 中文

### 功能

#### 1. 单装备词条计算

- 输入当前装备 3 个栏位的状态（词条、阶数、是否锁定；每件装备最多锁定 2 栏）。
- 每行可合并多个词条。单件目标 `bsbj11` 要求暴击伤害或暴击率任一达到 11 阶。各行必须同时满足，词条不能跨行重复。
- 计算结果：
  - **全石头期望**：完全不用秘钥时的期望石头消耗；
  - **秘钥策略石头期望 / 秘钥期望**：允许使用秘钥锁时的期望消耗；
  - **下一步操作**：锁定/变更效果/变更数值/解锁的具体步骤（秘钥锁为一次性、石头锁为永久，解锁免费）。
- **对比变更**：把洗练后得到的词条填入，对比变更前后期望，确认后一键替换原装备。
- **攒资源时间**按国服和旧版每天 3.3877 石、18 秘钥，国际服每次拦截 1.4033 石、6 秘钥（每天 3、4 或 5 次）估算。日产只影响时间折算。
- **秘钥阈值 p** 默认为 0.1。只有按全石头期望衡量的改善概率严格大于 p 时，才允许使用秘钥锁。设为 1 即禁用秘钥锁。

#### 2. 角色装备词条计算

- 四件装备分别输入状态，目标按四件装备**合计**计算（最多 5 个目标，单个总阶数 ≤ 60、全部总阶数 ≤ 180、按单栏最高 15 阶折算栏位 ≤ 12）。
- **合并目标按阶数求和**。角色目标 `bsbj11` 可由暴击伤害 6 阶和暴击率 5 阶共同达成，即使它们在同一件上。最低覆盖件数只统计不同装备。`gj4@4` 要求四件各有攻击力，选择「至少 4 件」时不足 4 阶的目标会自动提高到 4 阶。
- 页面按装备顺序列出四件建议，区分「已达标」和「未分配目标」。展开「查看分布」可查看概率、是否建议应用、剩余期望及最大改善。注意区分「本次角色达标」和「本次子目标达标」。改善按后续期望减少量计算，未扣本次费用。
- 「复制排查码」生成输入短码，有结果时另附明文建议。「导入排查码」从剪贴板读取装备、目标及计算设置，只在本地校验，忽略附带建议，不自动计算。短码不含账号、存档名或 API Key。

#### 3. 洗词条模拟器

- **随机模拟**：按游戏词条概率随机生成装备与目标。在原有获得词条概率基础上，每个目标有 20% 概率再与一个随机未使用词条合并成**双词条目标**（如 `gj+mz`）；只允许 2 词条合并，词条被前面目标用完时不再合并。
- **自定义模拟**：手动输入当前装备与目标（支持多选合并），可**读取云存档**（仅 toy 部署）。
- 实际洗练操作：变更效果/变更数值、石头锁/秘钥锁、保留或应用洗练结果，通关后与初始期望对比实际消耗。

#### 4. 云存档（仅 B站 toy 部署）

- 单装备/角色状态与目标保存到 B站 Toy 云存储（`affix_single_` / `affix_char_`），秘钥阈值单独存储（`affix_key_p`），登录用户跨设备同步；未登录使用默认值。

### 核心算法

#### 游戏数值模型

| 项目 | 数值 |
| --- | --- |
| 词条 | 9 种：优越代码伤害/攻击力/暴击伤害/防御力（权重 0.10）；蓄力伤害/蓄力速度/暴击率/命中率/最大装弹数（权重 0.12） |
| 阶数 | 1~15，出现概率：1~5 阶各 12%、6~10 阶各 7%、11~15 阶各 1% |
| 栏位获得概率 | 栏位1=100%、栏位2=50%、栏位3=30%（无放回抽取，词条不重复） |
| 洗练费用 | 0/1/2 锁对应 1/2/3 石头 |
| 石头锁 | 第 1/2 个锁 2/3 石头（永久，解锁免费） |
| 秘钥锁 | 第 1/2 个锁 20/30 秘钥（一次性，本次洗练后自动解除） |

#### 洗练规则与单件求解

国服版与国际服版均使用新规则。全新装备首次变更效果时，获得的词条固定为 11 阶，必须应用。后续洗练可以保留原结果。新规则下，若某栏抽到与原来完全相同的词条和阶数，会排除原阶数重抽数值。旧版允许重复。

1. **状态压缩**。按目标归属、词条权重和阶数区间归类，保留达标分界和新规则所需的概率分界。合并成员按剩余数量参与无放回抽取，抽中一个成员后仍可能抽到另一个。
2. **计算转移**。枚举免费解锁、永久石头锁、一次性秘钥锁及混合上锁，再选择变更效果（`xg`）或变更数值（`sz`）。计算每种结果时比较应用和保留两种选择，并考虑洗后仍生效的永久锁。
3. **求解期望**。先从低成本状态反推初值，再用 Bellman 迭代校正。先求全石头策略，再按阈值筛选秘钥动作。允许秘钥时优先最小化石头期望，石头期望相同再比较秘钥期望。

#### 四件装备怎样选择下一步

**单个非合并目标**由四件共同求解。每件有全空、缺少目标词条、已有 1 至 15 阶共 17 种状态。忽略装备排列后共有 4,845 种组合。总阶数和最低覆盖件数同时满足时，剩余消耗为零。比较各件首步时，将本次费用与各结果按概率加权的后续最优期望相加，再映射回原装备序号。并列最低时任选其一即可。

**多目标或合并目标**使用有计算量上限的动态分配。先筛选符合栏位和覆盖限制的候选方案，缓存单件求解结果，再比较不同处理顺序。洗出额外阶数或同时命中多个目标时，可以调整其他装备的任务。两种资源策略可能选中不同分配。「使用更精确策略计算」会扩大搜索范围，仍无法保证全局最优。大型合并目标还可能按阶数区间下界估算贡献。

例如，角色目标为 `uy44,gj44,dr22` 时，装备四的初始目标可能是 `uy10,gj11,dr7`。如果其他装备能补足装弹数，装备四可以只承担优越和攻击。因此「本轮参考」可能建议先锁住优越，而固定单件目标建议直接洗效果。初始单件消耗只供对照，不能直接相加推算动态总期望。洗完一件后更新状态再计算。

#### 工程实现

- 计算运行在 **Web Worker**（`src/workers/affix.worker.js`）中，避免阻塞页面，支持进度回调与取消。
- `src/affix_solver.js` 求解单件，`src/affix_4gear_solver.js` 处理四件状态和候选分配，`src/affix_allocation.js` 比较动态方案。
- 页面：`src/views/AffixCalc.vue`；模拟器：`src/components/AffixSimulator.vue`。

---

## English

### Features

#### 1. Single Gear Calculator

- Input the current gear's 3 slots (affix, tier, lock status; at most 2 slots can be locked).
- A single-gear target such as `bsbj11` requires either Crit Damage or Crit Rate to reach tier 11. All target rows must be satisfied, and each affix can appear in only one row.
- Results:
  - **All-stone expectation**: expected stones without using any keys;
  - **Key-strategy stone/key expectation**: expected cost when key locks are allowed;
  - **Next action**: concrete steps (lock / reroll effect `xg` / reroll value `sz` / unlock). Key locks are one-time, stone locks are permanent, unlocking is free.
- **Compare change**: fill in the affixes you actually rolled to compare expectation before/after, then apply with one click.
- Saving time uses 3.3877 stones and 18 keys per day for CN and legacy, or 1.4033 stones and 6 keys per interception for global (3, 4 or 5 runs per day). Income only affects time estimates.
- Key locks require a probability of improvement strictly above p, measured against the stone-only policy. The default is 0.1. Setting p to 1 disables key locks.

#### 2. Character (4-Gear) Calculator

- Input all four gears; targets are summed across the whole character (up to 5 targets, each ≤ 60 tiers, total ≤ 180 tiers, slots ≤ 12).
- Merged targets sum member tiers, even on one piece. For example, Crit Damage 6 and Crit Rate 5 satisfy `bsbj11` but cover only one piece. The target `gj4@4` requires Attack on all four pieces. The UI raises the tier target to at least the requested coverage.
- Each piece shows its next action, completion or lack of an assigned target. Forecasts distinguish character completion from local completion and show outcomes, probabilities, remaining costs and the largest improvement before the current roll fee.
- Copying a case produces a short input code and separate advice when available. Clipboard import validates the code locally and restores only gear, targets and settings. It ignores advice and leaves calculation to the user. The code excludes account details, save names and API keys.

#### 3. Affix Reroll Simulator

- **Random simulation**: generates random gears and targets with game probabilities. On top of the previous affix-draw probabilities, each target has a **20% chance to merge with one random unused affix into a 2-affix target** (e.g. `gj+mz`); only 2-affix merges are allowed, and no merge is added once all affixes are used up.
- **Custom simulation**: manually input gears and targets (multi-select merging supported), with **cloud-save loading** (toy deployment only).
- Actual washing play: reroll effect/value, stone/key locks, keep or apply results, and compare actual spending against the initial expectation after clearing.

#### 4. Cloud Save (Bilibili Toy deployment only)

- Single/character gear states and targets are saved to Bilibili Toy cloud storage (`affix_single_` / `affix_char_`); the key threshold is stored separately (`affix_key_p`). Synced across devices for logged-in users; defaults are used when logged out.

### Core Algorithm

#### Game Value Model

| Item | Value |
| --- | --- |
| Affixes | 9 kinds: uy/gj/bs/fy (weight 0.10); xl/xs/bj/mz/dr (weight 0.12) |
| Tiers | 1–15; draw probabilities: tiers 1–5 each 12%, 6–10 each 7%, 11–15 each 1% |
| Slot acquisition | slot1=100%, slot2=50%, slot3=30% (drawing without replacement, no duplicate affixes) |
| Wash cost | 1/2/3 stones for 0/1/2 locks |
| Stone lock | 2/3 stones for the 1st/2nd lock (permanent, free to unlock) |
| Key lock | 20/30 keys for the 1st/2nd lock (one-time, auto-released after the wash) |

#### Rules and single-gear solver

CN and global use the same reroll rules. On fresh gear the first effect roll grants tier 11 for each acquired affix and must be accepted. Later rolls allow keeping the old result. When a slot rolls the same affix at the same tier, the new rules redraw the tier excluding its old value. Legacy rules allow exact repeats.

1. The finite-state MDP groups affixes by target, weight and tier interval. Boundaries preserve target thresholds and tier probabilities. Drawing one member of a merged group leaves its other members available.
2. Legal actions include free unlocks, permanent stone locks, temporary key locks, mixed locks and effect or value rerolls. The solver compares accepting and keeping each outcome with the resulting permanent locks.
3. The solver propagates initial values from low-cost states and refines them with Bellman updates. It solves the stone-only policy first, then filters key actions by p and minimizes expected stones with expected keys as the tie-breaker.

#### Choosing the first piece

**One unmerged target.** Each piece is fresh, missing the target, or holding it at tier 1–15. Ignoring permutations gives 4,845 combinations. The exact solver checks both total tiers and coverage. It prices each first roll using its fee plus the probability-weighted optimal remaining cost, then maps ties and differences back to the original pieces.

**Multiple or merged targets.** A bounded search compares feasible allocations and processing orders, reusing single-gear results. Extra tiers or simultaneous hits can shift work between pieces. The two resource policies may choose different allocations. Higher precision expands the search without guaranteeing a global optimum. Large merged groups may use lower bounds of tier intervals.

For example, an initial assignment of `uy10,gj11,dr7` can shift Ammo Capacity to another piece. The character strategy may then favor locking Elemental Damage even if the fixed single-gear strategy rerolls immediately. The other suggestions use local targets. The initial per-piece costs need not add up to the dynamic total. Update the gear and recalculate after each roll.

#### Engineering

- Computation runs in a **Web Worker** (`src/workers/affix.worker.js`) to keep the UI responsive, with progress callbacks and cancellation.
- Solver files include `src/affix_solver.js` (single gear), `src/affix_4gear_solver.js` (character) and `src/affix_allocation.js` (dynamic allocation).
- Page: `src/views/AffixCalc.vue`; simulator: `src/components/AffixSimulator.vue`.
