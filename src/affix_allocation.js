'use strict'

// 四件逐件求解。每行是一件装备的最低贡献，每列是一个角色目标。
// 同一件上的合并成员可以相加，但在覆盖约束里始终只计一件。
const gears = [0, 1, 2, 3]
const slots = (value) => Math.ceil(value / 15)
const total = (a) => a.reduce((s, x) => s + x, 0)
const empty = '0wd0,0wd0,0wd0'
const met = (have, need) => need.every((x, j) => have[j] >= x)
const tierCost = [0, 0, 0.14, 0.31, 0.56, 0.92, 1.5, 2, 2.8, 4.2, 7.3, 17, 22, 30, 45, 88]
const zero = { stone: 0, keyStone: 0, keys: 0 }

function validRow(row, targets) {
  return total(row.map(slots)) <= 3 && row.every((x, j) => x >= 0 && slots(x) <= targets[j].names.length)
}

function feasible(rows, targets) {
  return (
    rows.every((r) => validRow(r, targets)) &&
    targets.every(
      (t, j) => total(rows.map((r) => r[j])) >= t.req && rows.filter((r) => r[j] > 0).length >= t.minGears,
    )
  )
}

// 给定每件保留的物理栏数，优先保留已有阶数，再摊平缺口。
// 枚举最多 4^4 种容量向量，合并词条可集中到少数装备上。
function columns(t, j, cur) {
  const max = Math.min(3, t.names.length, slots(t.req))
  const list = []
  function add(widths) {
    if (widths.length < 4) {
      for (let k = 0; k <= max; k++) add([...widths, k])
      return
    }
    if (total(widths) * 15 < t.req || widths.filter(Boolean).length < t.minGears) return
    const floor = widths.map((k) => (k ? (k - 1) * 15 + 1 : 0))
    if (total(floor) > Math.max(4, t.req)) return
    const a = widths.map((k, g) => Math.max(floor[g], Math.min(15 * k, cur[g][j])))
    while (total(a) < t.req) {
      let best = -1
      for (const g of gears) {
        if (a[g] >= widths[g] * 15) continue
        if (best < 0 || a[g] / widths[g] < a[best] / widths[best]) best = g
      }
      a[best]++
    }
    // 多余阶数不应成为其他词条洗练时的保留义务。
    for (const g of gears.slice().sort((x, y) => a[y] - a[x])) {
      a[g] -= Math.min(a[g] - floor[g], Math.max(0, total(a) - t.req))
    }
    list.push(a)
  }
  add([])
  return list
}

// 仅用于候选排序，不用估价替代最终的单件期望。
function rankRow(row, have, targets, blank) {
  let work = 0,
    held = 0,
    count = 0
  for (let j = 0; j < row.length; j++) {
    const x = row[j]
    if (!x) continue
    if (x <= have[j]) {
      held += 1 + Math.min(x, 15) / 20
      continue
    }
    const width = slots(x)
    const tier = Math.ceil(x / width)
    const acquisition = have[j] ? 0 : 0.55 / targets[j].weight
    work += acquisition + tierCost[tier] * width * (blank && tier <= 11 ? 0.83 : 1)
    count++
  }
  return work * (1 + 0.72 * held + 0.38 * Math.max(0, count - 1))
}

// 用四件剩余栏数作为 DP 键。每种容量保留不同分配，保证后续目标仍有位置。
function layouts(targets, cur, rank, precise) {
  const initial = cur.map((row) => row.map(() => 0))
  let beam = [[{ rows: initial, widths: [0, 0, 0, 0], score: 0 }]]
  for (const [j, t] of targets.entries()) {
    const next = new Map()
    const choices = columns(t, j, cur)
    for (const group of beam)
      for (const prev of group)
        for (const col of choices) {
          const widths = prev.widths.map((n, g) => n + slots(col[g]))
          if (widths.some((x) => x > 3)) continue
          const code = widths.reduce((x, n) => x * 4 + n, 0)
          const rows = prev.rows.map((row, g) => {
            const a = row.slice()
            a[j] = col[g]
            return a
          })
          const score = rank(rows)
          let bin = next.get(code)
          if (!bin) next.set(code, (bin = []))
          const limit = precise ? 3 : 1
          if (bin.length === limit && bin[limit - 1].score <= score) continue
          bin.push({ rows, widths, score })
          bin.sort((a, b) => a.score - b.score)
          if (bin.length > limit) bin.pop()
        }
    beam = next.values()
  }
  return [...beam]
    .flat()
    .sort((a, b) => a.score - b.score)
    .slice(0, precise ? 40 : 8)
    .map((x) => x.rows)
}

// 交换不同装备承担的词条，或者跨件转移同一目标的阶数。
// 始终校验物理栏数、每种效果的数量上限、总阶数与覆盖件数。
function neighbors(base, targets, cur, add) {
  for (const g of gears)
    for (const h of gears) {
      if (g === h) continue
      for (let j = 0; j < targets.length; j++) {
        const x = base[g][j],
          y = base[h][j]
        if (!x) continue
        const changes = new Set([1, 2, x, x - cur[g][j], cur[h][j] - y, x - 10, 11 - y])
        for (const amount of changes) {
          if (amount <= 0 || amount > x) continue
          const rows = base.map((row) => row.slice())
          rows[g][j] -= amount
          rows[h][j] += amount
          add(rows)
        }
        for (let k = 0; k < targets.length; k++) {
          if (!base[h][k] || k === j || base[h][j] || base[g][k]) continue
          const rows = base.map((row) => row.slice())
          rows[h][j] = x
          rows[g][j] = 0
          rows[g][k] = base[h][k]
          rows[h][k] = 0
          add(rows)
        }
      }
    }
}

function allocate({ gearTexts, cur, targets, candidates, solveGear, options }) {
  const precise = options.usePrecise !== false
  const progress = options.onProgress
  const rank = (rows) => total(rows.map((row, g) => rankRow(row, cur[g], targets, gearTexts[g] === empty)))
  const format = (row) =>
    row
      .map((x, j) => (x ? targets[j].name + x : ''))
      .filter(Boolean)
      .join(',')
  const pool = [],
    seen = new Set()
  function add(rows) {
    if (!feasible(rows, targets)) return
    const code = rows.join('/')
    if (seen.has(code)) return
    seen.add(code)
    pool.push({ rows, score: rank(rows) })
  }
  for (const rows of candidates) add(rows)
  const seeds = pool.slice()
  for (const rows of layouts(targets, cur, rank, precise)) add(rows)
  pool.sort((a, b) => a.score - b.score)
  if (!pool.length) throw Error('目标阶数和覆盖件数无法同时满足，请检查栏位。')
  for (const plan of pool.slice(0, precise ? 4 : 1)) neighbors(plan.rows, targets, cur, add)
  pool.sort((a, b) => a.score - b.score)

  // 固定工作量预算而非墙钟超时：同样的输入在不同设备上有相同结果。
  // 耗时主要随三栏组合数平方变化。只缓存费用、首步和展示数据，不保留图。
  const cache = new Map()
  const inputs = [...new Set(gearTexts)]
  const params = {
    scratch: {},
    ruleVersion: options.ruleVersion,
    p: options.p ?? 0.1,
    sumMembers: true,
    preview: options.preview !== false,
  }
  const stats = { mode: 'allocation', gears: 4, perGearSolves: 0, branches: 0, portfolios: 0, plans: 0 }
  let work = 0,
    solves = 0
  const price = (n) => 0.025 + (n / 1200) ** 2
  const cacheId = (gear, token) => gear + '|' + token
  function cachedCost(g, row) {
    return met(cur[g], row) ? zero : cache.get(cacheId(gearTexts[g], format(row)))
  }
  function local(g, row, limit, mandatory = false) {
    const known = cachedCost(g, row)
    if (known) return known
    const token = format(row)
    if (!mandatory && (work >= limit || solves >= 48)) return null
    const record = (gear, result) => {
      const { stoneOnly: stone, withKeysStone: keyStone, withKeysKeys: keys } = result.expected
      cache.set(cacheId(gear, token), { stone, keyStone, keys, result })
    }
    const result = solveGear(gearTexts[g], token, {
      ...params,
      batch: inputs,
      onBatch: record,
      sumLimit: precise ? 2450 : 1300,
      acceptSize(n) {
        if (!mandatory && work + price(n) > limit) return false
        work += price(n)
        return true
      },
    })
    if (!result) return null
    record(gearTexts[g], result)
    stats.perGearSolves++
    solves++
    return cache.get(cacheId(gearTexts[g], token))
  }

  const betterKey = (a, b) =>
    a.keyStone < b.keyStone - 1e-8 || (Math.abs(a.keyStone - b.keyStone) < 1e-8 && a.keys < b.keys - 1e-8)
  function totals(rows, subset, limit, mandatory = false) {
    let stone = 0,
      keyStone = 0,
      keys = 0,
      grouped = false
    let first,
      active = 0
    for (const g of subset) {
      const r = local(g, rows[g], limit, mandatory)
      if (!r) return null
      stone += r.stone
      keyStone += r.keyStone
      keys += r.keys
      if (!r.result) continue
      active++
      grouped ||= r.result.approx
      if (!first) first = { g, r }
    }
    const plan = { stone, keyStone, keys, grouped, rows }
    if (first) {
      plan.all = step(first.g, first.r.result, false, active > 1)
      plan.key = step(first.g, first.r.result, true, active > 1)
    }
    return plan
  }
  function step(g, r, key, localOnly) {
    const unlock = key ? r.preUnlock : r.stoneOnlyPreUnlock
    const action = key ? r.action : r.stoneOnlyAction
    const tokens = [...unlock.map((i) => 'u' + i), ...action.split(',')].map((t) => String(g + 1) + t)
    return { g, tokens, preview: key ? r.preview : r.stonePreview, localOnly }
  }

  if (progress) progress({ phase: 'compare' })
  const evaluated = []
  // 优先保留原有可行方案；对相同装备的排列只做一次成本比较。
  const tried = new Set()
  const staticLimit = precise ? (targets.length >= 3 ? 1.95 : 1.15) : 0.37
  for (const candidate of [...seeds, ...pool]) {
    const sig = candidate.rows
      .map((row, g) => gearTexts[g] + '|' + row)
      .sort()
      .join('/')
    if (tried.has(sig)) continue
    tried.add(sig)
    const plan = totals(candidate.rows, gears, staticLimit, !evaluated.length)
    if (plan) evaluated.push(plan)
    if (plan?.stone <= 1 + 1e-9 || evaluated.length >= (precise ? 6 : 2) || tried.size > 24) break
  }
  stats.plans = evaluated.length
  let best = evaluated.reduce((a, b) => (b.stone < a.stone - 1e-8 ? b : a))
  let keyBest = evaluated.reduce((a, b) => (betterKey(b, a) ? b : a))

  // 固定一个处理顺序，从后往前求解。前面已经完成的件只记已保证的贡献。
  // 每个出口是一个约束合法的后续方案，可用本次的超额阶数换掉后续工作。
  function required(g, before, after, base, rows) {
    const other = before.map((i) => base[i])
    for (const i of after) other.push(met(cur[i], rows[i]) ? cur[i] : rows[i])
    const need = []
    for (let j = 0; j < targets.length; j++) {
      const shortage = targets[j].minGears - other.filter((row) => row[j] > 0).length
      if (shortage > 1) return null
      need.push(Math.max(0, shortage, targets[j].req - total(other.map((row) => row[j]))))
    }
    return validRow(need, targets) ? need : null
  }

  const budget = work + (precise ? 5 : 1.45)
  function sequence(plan, order) {
    const base = plan.rows
    let tail = { ...zero, rows: base }
    for (let i = 3; i >= 0; i--) {
      const g = order[i],
        before = order.slice(0, i),
        after = order.slice(i + 1)
      const r = local(g, base[g], budget, true)
      const fallback = {
        stone: r.stone + tail.stone,
        keyStone: r.keyStone + tail.keyStone,
        keys: r.keys + tail.keys,
        all: r.result ? step(g, r.result, false, tail.stone > 0) : tail.all,
        key: r.result ? step(g, r.result, true, tail.keyStone > 0) : tail.key,
        grouped: tail.grouped || r.result?.approx,
        rows: base,
      }
      if (!r.result || !after.length || work >= budget) {
        tail = fallback
        continue
      }
      const exits = []
      function offer(need, next) {
        if (!need || !next) return
        // 相同或更低要求并且两种口径均不更贵时才剪枝。
        if (exits.some((e) => met(need, e.need) && e.stone <= next.stone && !betterKey(next, e))) return
        exits.push({ need, ...next })
      }
      offer(base[g], tail)
      offer(required(g, before, after, base, cur), zero)
      const triedNeeds = new Set()
      // 优先利用已求过的子问题，再给相邻阶数和跨件交换留出计算量。
      const alternatives = []
      function consider(rows, score) {
        const need = required(g, before, after, base, rows)
        if (!need) return
        const sig = after.map((i) => rows[i]).join('/')
        if (triedNeeds.has(sig)) return
        triedNeeds.add(sig)
        const cached = after.every((i) => cachedCost(i, rows[i]))
        alternatives.push({ need, rows, score, cached })
      }
      // 若本件同时出了两条合并成员，可能一次释放多件装备的任务。
      // 先试只留下覆盖所需的最低贡献，避免只能从相邻方案挪一两阶。
      for (let j = 0; j < targets.length; j++) {
        if (!after.some((h) => base[h][j])) continue
        const rows = base.map((row) => row.slice())
        let keep = targets[j].minGears - 1 - before.filter((h) => base[h][j]).length
        const carriers = after.slice().sort((a, b) => cur[b][j] - cur[a][j] || base[b][j] - base[a][j])
        for (const h of carriers) {
          if (!base[h][j]) continue
          rows[h][j] = keep > 0 ? 1 : 0
          keep--
        }
        consider(rows, -1)
      }
      for (const { rows, score } of pool) consider(rows, score)
      alternatives.sort((a, b) => Number(b.cached) - Number(a.cached) || a.score - b.score)
      const limit = Math.min(budget, work + (precise ? 0.75 : 0.13))
      for (const alt of alternatives.slice(0, 32)) {
        if (exits.length >= (precise ? 6 : 4)) break
        offer(alt.need, totals(alt.rows, after, limit))
      }
      if (exits.length === 1) {
        tail = fallback
        continue
      }
      if (progress) progress({ phase: 'allocation', gear: g + 1 })
      // 组合太多时先减少出口数。不能为节省内存删掉最低覆盖条件。
      let result
      while (exits.length >= 2) {
        result = solveGear(gearTexts[g], '', {
          ...params,
          continuation: { targets, exits },
          sumLimit: precise ? 1450 : 800,
          acceptSize(n, level) {
            if (work + price(n) > budget - (i > 0 ? (precise ? 1.6 : 0.45) : 0) || level > 2) return false
            work += price(n)
            return true
          },
        })
        if (result) break
        exits.splice(Math.max(1, Math.floor(exits.length * 0.65)))
      }
      if (!result) {
        tail = fallback
        continue
      }
      stats.portfolios++
      stats.branches += exits.length
      const { stoneOnly: stone, withKeysStone: keyStone, withKeysKeys: keys } = result.expected
      // 起点就决定换件时，其他件的提示也应采用选中的后续分配。
      function continueWith(exit, strategy) {
        const next = exit?.[strategy]
        if (!next) return
        const rows = base.slice()
        rows[g] = exit.need
        for (const h of after) rows[h] = (next.rows || exit.rows)[h]
        return { ...next, rows }
      }
      const improved = {
        stone,
        keyStone,
        keys,
        rows: base,
        all: result.stoneOnlyAction
          ? step(g, result, false, false)
          : continueWith(exits[result.stoneExit], 'all'),
        key: result.action ? step(g, result, true, false) : continueWith(exits[result.keyExit], 'key'),
        grouped: result.approx || exits.some((e) => e.grouped),
      }
      // 即使合并分档有误差，也保留已知更省的可行策略。
      if (fallback.stone < stone - 1e-8) {
        improved.stone = fallback.stone
        improved.all = fallback.all
      }
      if (betterKey(fallback, improved)) {
        improved.keyStone = fallback.keyStone
        improved.keys = fallback.keys
        improved.key = fallback.key
      }
      tail = improved
    }
    return tail
  }

  const anchor = best,
    keyAnchor = keyBest
  const priority = (g) =>
    met(cur[g], anchor.rows[g])
      ? -1
      : (gearTexts[g] === empty ? 100 : 0) + total(anchor.rows[g]) - total(cur[g])
  const order = gears.slice().sort((a, b) => priority(b) - priority(a))
  const searches = [[anchor, order]]
  if (keyAnchor !== anchor) searches.push([keyAnchor, order])
  if (precise && new Set(gearTexts).size > 1) {
    const active = order.filter((g) => !met(cur[g], anchor.rows[g]))
    const inactive = order.filter((g) => met(cur[g], anchor.rows[g]))
    if (active.length > 1) searches.push([anchor, [...active.reverse(), ...inactive]])
  }
  for (const [plan, seq] of searches) {
    if (work >= budget || best.stone <= 1 + 1e-9) break
    const trial = sequence(plan, seq)
    if (
      trial.all &&
      (trial.stone < best.stone - 1e-8 ||
        (Math.abs(trial.stone - best.stone) <= 1e-8 && best.all.localOnly && !trial.all.localOnly))
    )
      best = trial
    if (
      trial.key &&
      (betterKey(trial, keyBest) ||
        (!betterKey(keyBest, trial) && keyBest.key.localOnly && !trial.key.localOnly))
    )
      keyBest = trial
  }
  if (!best.all || !keyBest.key) throw Error('分配方案未找到可执行的下一步。')
  const fmt = (x) => Number(x.toFixed(options.digits ?? 6))
  const formatCost = (stone, key) => fmt(stone.stone) + '/' + fmt(key.keyStone) + '-' + fmt(key.keys)
  const cost = formatCost(best, keyBest)
  const action = keyBest.key.tokens.join(',')
  const stoneRows = best.all.rows || best.rows
  const keyRows = keyBest.key.rows || keyBest.rows
  // 保留动态策略的首步与概率。其余装备展示各自初始子目标的独立建议，
  // 直接复用已选方案的单件结果，不能把非首选装备一律当作达标。
  function gearStep(g, first, rows, withKeys) {
    if (first.g === g) return first
    const local = cachedCost(g, rows[g])
    return local.result ? step(g, local.result, withKeys, true) : null
  }
  const gearActions = gears.map((g) => {
    const key = gearStep(g, keyBest.key, keyRows, true)
    const stone = gearStep(g, best.all, stoneRows, false)
    return {
      gear: g + 1,
      keyTokens: key?.tokens ?? ['d0'],
      stoneTokens: stone?.tokens ?? ['d0'],
      preview: key?.preview,
      stonePreview: stone?.preview,
      localKey: key?.localOnly,
      localStone: stone?.localOnly,
    }
  })
  return {
    action,
    stoneOnlyAction: best.all.tokens.join(','),
    cost,
    text: cost + '|' + action,
    expected: { stoneOnly: best.stone, withKeysStone: keyBest.keyStone, withKeysKeys: keyBest.keys },
    approx: true,
    groupedTiers: !!(best.grouped || keyBest.grouped),
    gearActions,
    graph: stats,
    coverage: targets.map((t, j) => ({
      name: t.name,
      req: t.req,
      minGears: t.minGears,
      covered: cur.filter((row) => row[j] > 0).length,
    })),
    // 两种策略可能选中不同的初始分配。只取已算过的单件费用，已达标的为零。
    // 这些是固定子目标的期望，动态换件后的总期望不能按此直接相加。
    detail: gears.map((g) => {
      const stone = cachedCost(g, stoneRows[g])
      const key = cachedCost(g, keyRows[g])
      return {
        gear: g + 1,
        subTargets: format(stoneRows[g]),
        keyTargets: format(keyRows[g]),
        cost: formatCost(stone, key),
        expected: { stoneOnly: stone.stone, withKeysStone: key.keyStone, withKeysKeys: key.keys },
      }
    }),
  }
}
module.exports = { allocate }
