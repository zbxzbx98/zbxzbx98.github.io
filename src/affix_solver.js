'use strict'

/**
 * 随机装备洗词条最优策略求解器
 *
 * 主入口：
 *
 *   solve(currentState, target, options?)
 *
 * 示例：
 *
 *   const result = solve(
 *     '0gj11,1uy11,0wd0',
 *     'gj13,uy13,dr13'
 *   );
 *
 *   console.log(result.cost);
 *   console.log(result.action);
 *
 * 当前状态格式：
 *
 *   0gj11,1uy11,0wd0
 *
 * 每个栏位：
 *
 *   [锁定状态][词条代号][阶数]
 *
 *   0 = 未锁
 *   1 = 石头永久锁
 *
 * 目标格式：
 *
 *   gj13,uy13,dr13
 *
 * 表示：
 *
 *   攻击力 >= 13
 *   优越代码伤害 >= 13
 *   最大装弹数 >= 13
 *
 * options.p（可选，默认 0.1）：
 *
 *   秘钥使用概率阈值。秘钥策略下，只有当本次洗练有超过 p 的概率
 *   到达一个“更优”的状态时才允许使用秘钥锁；否则回退到石头锁动作
 *   （p=1 时秘钥策略退化为全石头策略）。
 *
 * 返回：
 *
 * {
 *   cost: "全石头期望/允许秘钥后的石头期望-秘钥期望",
 *   action: "s1,s2,xg",
 *
 *   // 如果需要先免费解除已有永久锁，会列在这里
 *   preUnlock: [1],
 *
 *   // 允许秘钥策略中新增加的秘钥锁
 *   keyLockSlots: [2],
 *
 *   stoneOnlyAction: "...",
 *   stoneOnlyPreUnlock: [...],
 *
 *   expected: {
 *      stoneOnly: ...,
 *      withKeysStone: ...,
 *      withKeysKeys: ...
 *   }
 * }
 */

const EFFECT = {
  uy: '优越',
  gj: '攻击',
  bs: '暴伤',
  fy: '防御',
  xl: '蓄伤',
  xs: '蓄速',
  bj: '暴率',
  mz: '命中',
  dr: '装弹',
}
const weight = (name) => (['uy', 'gj', 'bs', 'fy'].includes(name) ? 10 : 12)
const frequency = (tier) => (tier <= 5 ? 12 : tier <= 10 ? 7 : 1)
const rate = [1, 0.5, 0.3]
const pop = [0, 1, 1, 2, 1, 2, 2, 3]
const prices = [0, 2, 5] // 累计石锁价格，秘钥为十倍
const masks = Array.from({ length: 8 }, (_, occupied) =>
  [0, 1, 2, 3, 4, 5, 6].filter((mask) => !(mask & ~occupied)),
)
const bits = (mask) => [1, 2, 3].filter((i) => mask & (1 << (i - 1)))
const fmt = (x, digits) => String(Number(x.toFixed(digits)))

function parse(current, target, sum) {
  const used = new Set()
  const targets = target.trim()
    ? target.split(',').map((token) => {
        const match = token.trim().match(/^((?:uy|gj|bs|fy|xl|xs|bj|mz|dr)+)(\d+)$/)
        if (!match) throw Error('非法目标词条: ' + token)
        const names = match[1].match(/../g)
        const req = +match[2]
        for (const name of names) {
          if (used.has(name)) throw Error('目标词条重复: ' + name)
          used.add(name)
        }
        const limit = sum ? 15 * Math.min(3, names.length) : 15
        if (req < 1 || req > limit) throw Error('目标阶数必须为 1..' + limit + ': ' + token)
        return { names, req, sum: sum && names.length > 1 }
      })
    : []
  if (targets.reduce((n, t) => n + Math.ceil(t.req / 15), 0) > 3) throw Error('装备只有 3 个栏位。')
  if (targets.length === 3) {
    // 三个不同目标各需一栏，无法由同一目标的多成员一起达标。
    for (const t of targets) t.sum = false
  }
  used.clear()
  let lock = 0
  const slots = current.split(',').map((token, i) => {
    const match = token.trim().match(/^([01])(wd|uy|gj|bs|fy|xl|xs|bj|mz|dr)(\d+)$/)
    if (!match) throw Error('非法栏位: ' + token)
    const name = match[2],
      tier = +match[3]
    if (name === 'wd' ? tier !== 0 : tier < 1 || tier > 15) throw Error('非法阶数: ' + token)
    if (name !== 'wd') {
      if (used.has(name)) throw Error('当前装备存在重复词条: ' + name)
      used.add(name)
      if (+match[1]) lock |= 1 << i
    }
    return { name, tier }
  })
  if (slots.length !== 3) throw Error('当前装备必须恰好 3 个栏位。')
  if (lock === 7) throw Error('系统最多只能锁 2 个栏位。')
  return { slots, lock, targets }
}

// 一个状态只存三栏编号和锁掩码。只合并同目标、同权重的可交换成员。
// 单件目标按“任一达标”分组，角色合并目标按各成员的阶数相加。
function buildShapes(input, globalRules, level, options) {
  const { slots, targets } = input
  const groups = []
  const codes = [{ id: 0, group: 0, label: '空', mass: 1, target: -1 }]
  for (const name of Object.keys(EFFECT)) {
    const target = targets.findIndex((t) => t.names.includes(name))
    const w = weight(name)
    let g = groups.find((x) => x.target === target && x.w === w)
    if (!g) {
      g = { id: groups.length + 1, names: [], target, w, classes: [] }
      groups.push(g)
    }
    g.names.push(name)
  }
  for (const g of groups) {
    const t = targets[g.target]
    const label = t ? g.names.map((n) => EFFECT[n]).join('或') : '其他' + g.w + '%'
    // 同一阶出现率相同且对达标条件等价，排除旧阶后的转移也相同。
    // 大型合并目标按下界计贡献，保留实际起点和达标分界，避免高估。
    const cuts = new Set([1])
    if (t) {
      for (const boundary of t.thresholds || [t.req]) cuts.add(boundary)
      if (t.sum) for (const slot of slots) if (g.names.includes(slot.name)) cuts.add(slot.tier)
      if (level < 3) {
        if (globalRules && t.req !== 1) {
          cuts.add(6)
          cuts.add(11)
        }
        if (t.sum) {
          if (level < 2) {
            const step = level === 0 ? 1 : 3
            for (let i = 1; i < Math.min(16, t.req); i += step) cuts.add(i)
          }
        }
      }
      if (t.req > 15) {
        cuts.add(15)
        cuts.add(Math.ceil(t.req / Math.ceil(t.req / 15)))
      }
    }
    let c
    for (let i = 1; i <= 15; i++) {
      if (cuts.has(i)) {
        c = { id: codes.length, group: g.id, target: g.target, low: i, mass: 0 }
        g.classes.push(c)
        codes.push(c)
      }
      c.high = i
      c.mass += frequency(i)
    }
    for (const cls of g.classes) {
      cls.label = t ? label + cls.low + (cls.high === cls.low ? '' : '–' + cls.high) + '阶' : label
      cls.mass /= 100
    }
  }
  const initial = slots.map((slot) => {
    if (!slot.tier) return 0
    const g = groups.find((group) => group.names.includes(slot.name))
    return g.classes.find((c) => c.low <= slot.tier && slot.tier <= c.high).id
  })
  // 先计数，再分配数组。排除同一成员在两栏或三栏中重复出现的组合。
  const n = codes.length - 1
  let count = n * (1 + n) ** 2
  for (const g of groups) {
    const k = g.classes.length
    if (g.names.length === 1) count -= (2 + 3 * n) * k * k - 2 * k ** 3
    if (g.names.length === 2) count -= k ** 3
  }
  if (!initial[0])
    count += initial.reduce((v, x) => (x ? v * groups[codes[x].group - 1].classes.length : v), 1)
  if (count > 4300) return null
  if (level < 2 && count > options.sumLimit && targets.some((t) => t.sum)) return null
  if (options.acceptSize && !options.acceptSize(count, level)) return false
  const shapes = []
  let start = -1
  const left = [3, ...groups.map((g) => g.names.length)]
  const a = [0, 0, 0]
  function visit(i) {
    if (i < 3) {
      for (const c of codes) {
        if (!left[c.group]) continue
        // 第一栏空只能来自输入，之后只有洗数值才能保持这个效果组合。
        if (i === 0 && !c.id && initial[0]) continue
        if ((i ? a[0] === 0 : !c.id) && c.group !== codes[initial[i]].group) continue
        a[i] = c.id
        left[c.group]--
        if (!visit(i + 1)) return false
        left[c.group]++
      }
      return true
    }
    const values = targets.map((t, j) => {
      let v = 0
      for (const x of a) if (codes[x].target === j) v = t.sum ? v + codes[x].low : Math.max(v, codes[x].low)
      return v
    })
    // 当前件可随时停手。每个出口给出该件最低贡献和改洗剩余装备的成本。
    // 两种资源策略独立选择出口，满足多个条件时不能平均或重复计算。
    let exitStone, exitKey
    if (input.exits) {
      for (const exit of input.exits) {
        if (!exit.need.every((x, j) => values[j] >= x)) continue
        if (!exitStone || exit.stone < exitStone.stone) exitStone = exit
        if (
          !exitKey ||
          exit.keyStone < exitKey.keyStone - 1e-9 ||
          (Math.abs(exit.keyStone - exitKey.keyStone) <= 1e-9 && exit.keys < exitKey.keys)
        )
          exitKey = exit
      }
    }
    const goal = input.exits ? exitStone?.stone === 0 : targets.every((t, j) => values[j] >= t.req)
    if (a.every((x, k) => x === initial[k])) start = shapes.length
    const occ = (a[0] ? 1 : 0) | (a[1] ? 2 : 0) | (a[2] ? 4 : 0)
    shapes.push({ index: shapes.length, a: a.slice(), occ, goal, exitStone, exitKey, blocks: [] })
    return shapes.length <= 4300
  }
  if (!visit(0)) return null
  return { shapes, codes, groups, start, level }
}

// 固定保护掩码和洗法后，所有起点共用一个结果表。表中只存每个结果的
// 无条件概率，原阶排除在访问时计算。空间随状态数而非转移条数增长。
function buildBlocks(model, globalRules) {
  const { shapes, codes, groups } = model
  const B = codes.length
  const tables = Array.from({ length: 14 }, () => new Map())
  const byGroup = [null, ...groups]
  const group = Int16Array.from(codes, (c) => c.group)
  const count = [0, ...groups.map((g) => g.names.length)]
  const delta = new Float64Array(B * B)
  for (const old of codes) {
    if (!globalRules || old.target < 0) continue
    for (const next of byGroup[old.group].classes) {
      // 同成员的条件概率 / 边缘概率 - 1。粗分组仅用于超大组合。
      let prob = 0
      for (let t = old.low; t <= old.high; t++) {
        const p = frequency(t) / 100
        prob += ((p / old.mass) * (next.mass - (old === next ? p : 0))) / (1 - p)
      }
      delta[old.id * B + next.id] = Math.max(-1, prob / next.mass - 1)
    }
  }
  const repeated = groups.some((g) => g.target >= 0 && g.names.length > 1)
  for (const s of shapes) {
    const { a } = s
    for (const protect of masks[s.occ]) {
      for (let sz = 0; sz <= 1; sz++) {
        const d = protect * 2 + sz
        if (sz && !a.some((x, i) => codes[x].target >= 0 && !((protect >> i) & 1))) continue
        let sig = 0
        const left = count.slice()
        let w = 100
        for (let i = 0; i < 3; i++) {
          const fixed = (protect >> i) & 1,
            g = group[a[i]]
          sig = sig * (B + 1) + (fixed ? a[i] : sz ? g : 0)
          if (fixed) {
            left[g]--
            w -= byGroup[g].w
          }
        }
        let block = tables[d].get(sig)
        if (!block) {
          block = { rows: [], free: left.slice() }
          tables[d].set(sig, block)
        }
        s.blocks[d] = block
        let p = 1,
          blank = 1
        for (let i = 0; i < 3; i++) {
          if ((protect >> i) & 1) continue
          const c = codes[a[i]]
          if (!sz) {
            if (!c.id) {
              p *= 1 - rate[i]
              blank *= 1 - rate[i]
              continue
            }
            const g = byGroup[c.group]
            const hit = (rate[i] * left[c.group]-- * g.w) / w
            p *= hit
            blank *= hit
            if (c.target >= 0 && (c.low > 11 || c.high < 11)) blank = 0
            w -= g.w
          }
          p *= c.mass
        }
        s.base ??= new Float64Array(14)
        s.base[d] = p
        if (!d) s.blank = blank
        block.rows.push(s.index)
      }
    }
  }
  // 多个同权重的合并成员同时重现时，匹配事件不独立。按无放回
  // 匹配 k 个指定成员的概率 1/(n*(n-1)*...) 展开，最多三栏。
  function mergedRatio(a, block, x, y, z) {
    const i = group[a[0]],
      j = group[a[1]],
      k = group[a[2]]
    const n = block.free[i],
      m = block.free[j],
      l = block.free[k]
    const u = x ? x / n : 0,
      v = y ? y / m : 0,
      w = z ? z / l : 0
    const uv = u && v ? (u * y) / (m - (i === j)) : 0
    const uw = u && w ? (u * z) / (l - (i === k)) : 0
    const vw = v && w ? (v * z) / (l - (j === k)) : 0
    const uvw = uv && w ? (uv * z) / (l - (i === k) - (j === k)) : 0
    return Math.max(0, 1 + u + v + w + uv + uw + vw + uvw)
  }
  return function probability(s, t, d) {
    if (!s.occ) return t.blank
    const base = t.base[d]
    if (!globalRules || !base) return base
    const a = s.a,
      b = t.a
    const x = d & 2 ? 0 : delta[a[0] * B + b[0]]
    const y = d & 4 ? 0 : delta[a[1] * B + b[1]]
    const z = d & 8 ? 0 : delta[a[2] * B + b[2]]
    if (repeated && !(d & 1)) return base * mergedRatio(a, s.blocks[d], x, y, z)
    return base * (1 + x) * (1 + y) * (1 + z)
  }
}

// 同栏位、不同永久锁集合之间的前置费用。策略穷举所有保护集合，
// 包括免费解除旧锁。双新增锁允许混用，按模拟器先石锁再秘钥锁计费。
const plans = masks.map((valid) =>
  valid.map((lock) => {
    const actions = []
    for (const protect of valid) {
      const kept = protect & lock
      const buy = prices[pop[protect]] - prices[pop[kept]]
      for (let d = protect * 2; d <= protect * 2 + 1; d++) {
        const wash = 1 + pop[protect]
        actions.push({ d, keep: protect, stone: wash + buy, key: 0 })
        if (buy) actions.push({ d, keep: kept, stone: wash, key: buy * 10 })
        if (buy === 5) {
          for (const keep of [1, 2, 4]) {
            if (protect & keep) actions.push({ d, keep, stone: wash + 2, key: 30 })
          }
        }
      }
    }
    // 每个原锁集合至多 24 个秘钥动作，一位记录一个固定门槛判断。
    let bit = 1
    for (const a of actions) {
      if (!a.key) continue
      a.bit = bit
      bit *= 2
    }
    return actions
  }),
)

// 只为“永久锁是保护集合的子集”的组合分配累加器。
// 全石头每种三栏状态 14 项，含秘钥 38 项，避免为 7 × 14 项全部留内存。
const accumulator = masks[7].map(() => new Int8Array(14))
let keyStride = 0
for (const lock of masks[7]) {
  for (let d = 0; d < 14; d++) {
    if (((d >> 1) & lock) === lock) accumulator[lock][d] = keyStride++
  }
}

// 原地洗练允许拒绝较差结果。按后续成本升序确定状态，增量计算
// (洗练费用 + Σ已接受 pV) / Σ已接受 p。单独购锁/解锁只用于初值，
// 最终必须回到原动作集合校正。堆中每个状态至多出现一次。
function initialize(shapes, probability, ref, p, V, K, better, scratch) {
  const n = V.length
  const heap = new Int32Array(n),
    pos = new Int32Array(n).fill(-1)
  const stride = ref ? keyStride : 14
  const capacity = shapes.length * stride
  // 同一次请求内，全石头、秘钥以及其他候选串行复用，结果不引用这块内存。
  const length = (ref ? 3 : 2) * capacity
  if (!scratch.buffer || scratch.buffer.length < length) {
    scratch.buffer = new Float64Array(length)
  } else {
    scratch.buffer.fill(0, 0, length)
  }
  const sum = scratch.buffer.subarray(0, capacity)
  const mass = scratch.buffer.subarray(capacity, 2 * capacity)
  const keys = ref ? scratch.buffer.subarray(2 * capacity, length) : null
  let size = 0
  // 堆与动作选择使用相同的浮点并列规则，避免先确定石耗相等但秘钥更多的状态。
  const less = (u, v) => better(V[u], K[u], V[v], K[v])
  function place(i, u) {
    heap[i] = u
    pos[u] = i
  }
  function offer(u, v, k) {
    if (pos[u] === -2 || !better(v, k, V[u], K[u])) return
    V[u] = v
    K[u] = k
    let i = pos[u] < 0 ? size++ : pos[u]
    while (i > 0) {
      const parent = (i - 1) >> 1
      if (!less(u, heap[parent])) break
      place(i, heap[parent])
      i = parent
    }
    place(i, u)
  }
  for (const s of shapes) {
    if (!s.occ) continue
    for (const lock of masks[s.occ]) {
      const id = s.index * 7 + lock
      if (s.goal) {
        offer(id, 0, 0)
        continue
      }
      if (s.exitStone) {
        if (ref) offer(id, s.exitKey.keyStone, s.exitKey.keys)
        else offer(id, s.exitStone.stone, 0)
      }
      for (const protect of masks[s.occ]) {
        if ((protect & lock) !== lock) continue
        const price = 10 * (prices[pop[protect]] - prices[pop[lock]])
        if (price && (!ref || p === 1)) continue
        for (let d = protect * 2; d <= protect * 2 + 1; d++) {
          const block = s.blocks[d]
          if (!block) continue
          const a = s.index * stride + (ref ? accumulator[lock][d] : d)
          if (price) {
            let chance = 0
            const bound = ref[id] - 1e-11 * Math.max(1, ref[id])
            for (const t of block.rows) {
              if (ref[t * 7 + lock] < bound) chance += probability(s, shapes[t], d)
            }
            if (chance <= p + 1e-14) continue
            keys[a] = price
          }
          sum[a] = 1 + pop[protect]
        }
      }
    }
  }
  while (size) {
    const u = heap[0],
      last = heap[--size]
    let i = 0
    while (2 * i + 1 < size) {
      let next = 2 * i + 1
      if (next + 1 < size && less(heap[next + 1], heap[next])) next++
      if (!less(heap[next], last)) break
      place(i, heap[next])
      i = next
    }
    if (size) place(i, last)
    pos[u] = -2
    const target = shapes[Math.floor(u / 7)],
      lock = u % 7
    for (const mask of masks[target.occ]) {
      const id = target.index * 7 + mask
      if (pos[id] !== -2) offer(id, V[u] + prices[pop[lock]] - prices[pop[lock & mask]], K[u])
    }
    for (let d = 0; d < 14; d++) {
      if (!target.blocks[d] || ((d >> 1) & lock) !== lock || (!ref && d >> 1 !== lock)) continue
      const offset = ref ? accumulator[lock][d] : d
      for (const row of target.blocks[d].rows) {
        const id = row * 7 + lock,
          a = row * stride + offset
        if (pos[id] === -2 || !sum[a]) continue
        const q = probability(shapes[row], target, d)
        if (!q) continue
        mass[a] += q
        sum[a] += q * V[u]
        if (keys) keys[a] += q * K[u]
        offer(id, sum[a] / mass[a], keys ? keys[a] / mass[a] : 0)
      }
    }
  }
}

// 每次扫描对同一内容只算一次 (保留锁集合,保护集合,洗法) 的期望，
// 再给不同原锁状态复用。保留状态与起点相同时解析消去自环。
function optimize(model, probability, input, options, ref) {
  const { shapes } = model
  const p = options.p >= 0 && options.p <= 1 && typeof options.p === 'number' ? options.p : 0.1
  const V = new Float64Array(shapes.length * 7).fill(Infinity),
    K = new Float64Array(V.length)
  const eps = options.tieEps ?? 1e-11
  function better(v, k, w, l) {
    const tol = eps * Math.max(1, v, w)
    return w === Infinity || v < w - tol || (Math.abs(v - w) <= tol && k < l - eps * Math.max(1, k, l))
  }
  initialize(shapes, probability, ref, p, V, K, better, options.scratch || {})
  const sums = new Float64Array(98),
    keys = new Float64Array(98),
    mass = new Float64Array(98)
  const active = new Uint8Array(98)
  let iterations = 0,
    residual
  // 混锁先扣永久锁，不能把购锁本身当成洗出更好结果。
  const gateLimit = (id, retained) => {
    const v = Math.min(ref[id], ref[retained])
    return v - eps * Math.max(1, v)
  }
  // 先校正剩余成本低的状态，让它们在同一轮就能被前驱使用。
  const ordered = shapes.slice().sort((a, b) => V[a.index * 7] - V[b.index * 7])
  const blocked = ref ? new Uint32Array(V.length) : null
  const choices = new Array(V.length)
  do {
    residual = 0
    for (const s of ordered) {
      if (s.goal) continue
      active.fill(0)
      const offset = s.index * 7
      const valid = masks[s.occ]
      for (let index = 0; index < valid.length; index++) {
        const id = offset + valid[index]
        let best = (ref ? s.exitKey?.keyStone : s.exitStone?.stone) ?? Infinity
        let bestKeys = ref ? (s.exitKey?.keys ?? Infinity) : 0
        let chosen
        for (const a of plans[s.occ][index]) {
          const { d, keep, key } = a,
            block = s.blocks[d]
          if (!block || (key && (!ref || p === 1 || blocked[id] & a.bit))) continue
          const b = keep * 14 + d,
            retained = offset + keep
          if (key && !iterations) {
            const bound = gateLimit(id, retained)
            let chance = 0
            for (const row of block.rows) {
              if (ref[row * 7 + keep] < bound) chance += probability(s, shapes[row], d)
              if (chance > p + 1e-14) break
            }
            if (chance <= p + 1e-14) {
              blocked[id] |= a.bit
              continue
            }
          }
          if (!active[b]) {
            let den = 0,
              value = 0,
              token = 0
            const cap = V[retained],
              cost = K[retained]
            for (const row of block.rows) {
              const next = row * 7 + keep
              if (s.occ && !better(V[next], K[next], cap, cost)) continue
              const q = probability(s, shapes[row], d)
              if (!q) continue
              den += q
              value += q * V[next]
              token += q * K[next]
            }
            active[b] = 1
            mass[b] = den
            sums[b] = value
            keys[b] = token
          }
          let v = sums[b] + a.stone,
            k = keys[b] + key
          if (id === retained) {
            if (mass[b] < 1e-14) continue
            v /= mass[b]
            k /= mass[b]
          } else {
            v += (1 - mass[b]) * V[retained]
            k += (1 - mass[b]) * K[retained]
          }
          if (better(v, k, best, bestKeys)) {
            best = v
            bestKeys = k
            chosen = a
          }
        }
        if (!Number.isFinite(best)) throw Error('当前分配无法达成，请检查目标。')
        // 空装只可能是起点，首洗必出第一栏，没有转移会回到空装。
        if (s.occ) residual = Math.max(residual, Math.abs(best - V[id]), Math.abs(bestKeys - K[id]))
        V[id] = best
        K[id] = bestKeys
        choices[id] = chosen
      }
    }
    iterations++
    if (iterations >= (options.maxIterations ?? 500) && residual > 1e-8) throw Error('洗练策略未收敛。')
  } while (residual > Math.max(1e-8, options.epsilon ?? 0))
  return { V, K, ref, gateLimit, choices, iterations, better }
}

// 按“洗出什么”列出原始结果；是否应用由本轮结算后的锁状态决定。
function forecast(rows, baseline, forced) {
  rows.sort((a, b) => b.probability - a.probability)
  let improved = 0,
    done = 0,
    best = null,
    bestProbability = 0
  for (const row of rows) {
    if (row.remaining === 0) done += row.probability
    if (row.remaining < baseline - 1e-8) {
      improved += row.probability
      if (!best || row.remaining < best.remaining - 1e-8) {
        best = row
        bestProbability = row.probability
      } else if (Math.abs(row.remaining - best.remaining) < 1e-8) bestProbability += row.probability
    }
  }
  return { rows, improved, done, best, bestProbability, baseline, forced }
}

function describe(run, input, model, probability, preview) {
  const root = model.start * 7 + input.lock
  const a = run.choices[root]
  if (!a) return { action: '', unlock: [], newLocks: [] }
  const protect = a.d >> 1
  const newLocks = bits(protect & ~a.keep)
  const tokens = [...bits(a.keep & ~input.lock).map((n) => 'S' + n), ...newLocks.map((n) => 's' + n)]
  tokens.push(a.d & 1 ? 'sz' : 'xg')
  const plan = { action: tokens.join(','), unlock: bits(input.lock & ~protect), newLocks }
  if (preview) {
    const s = model.shapes[model.start],
      keep = s.index * 7 + a.keep
    const rows = []
    let hit = 0,
      gate = 0
    for (const row of s.blocks[a.d].rows) {
      const t = model.shapes[row],
        next = row * 7 + a.keep
      const q = probability(s, t, a.d)
      if (q <= 1e-15) continue
      if (t.a.some((x) => model.codes[x].target >= 0)) hit += q
      if (a.key && run.ref[next] < run.gateLimit(root, keep)) gate += q
      const label = t.a
        .map((x, i) => {
          const slot = input.slots[i],
            c = model.codes[x]
          if (!x) return '空'
          if ((protect >> i) & 1) return EFFECT[slot.name] + slot.tier + '阶'
          const g = model.groups[c.group - 1]
          if (!s.occ && c.target >= 0) return g.names.map((n) => EFFECT[n]).join('或') + '11阶'
          if (a.d & 1) {
            if (c.target < 0) return EFFECT[slot.name]
            return EFFECT[slot.name] + c.low + (c.low === c.high ? '' : '–' + c.high) + '阶'
          }
          return c.label
        })
        .join(' / ')
      const apply = !s.occ || run.better(run.V[next], run.K[next], run.V[keep], run.K[keep])
      const savesKeys =
        apply && s.occ && Math.abs(run.V[next] - run.V[keep]) < 1e-8 && run.K[next] < run.K[keep]
      rows.push({ label, probability: q, remaining: run.V[next], apply, savesKeys: !!savesKeys })
    }
    plan.preview = forecast(rows, s.occ ? run.V[keep] : run.V[root], !s.occ)
    plan.preview.hit = hit
    if (a.key) plan.preview.gate = gate
  }
  return plan
}

function solve(current, target, options = {}) {
  const input = parse(current, target, options.sumMembers === true)
  if (options.continuation) {
    const { targets, exits } = options.continuation
    const active = targets.map((_, j) => j).filter((j) => exits.some((exit) => exit.need[j]))
    input.exits = exits.map((exit, index) => ({ ...exit, index, need: active.map((j) => exit.need[j]) }))
    input.targets = active.map((j) => {
      const thresholds = [...new Set(exits.map((exit) => exit.need[j]).filter(Boolean))]
      const names = targets[j].names
      const sum = names.length > 1 && exits.some((e) => e.need[j] && e.need.filter(Boolean).length < 3)
      return { names, thresholds, req: Math.max(...thresholds), sum }
    })
  }
  const done =
    !input.exits &&
    input.targets.every(({ names, sum, req }) => {
      const tiers = input.slots.filter((s) => names.includes(s.name)).map((s) => s.tier)
      return sum ? tiers.reduce((v, x) => v + x, 0) >= req : tiers.some((x) => x >= req)
    })
  if (done) {
    return {
      cost: '0/0-0',
      action: '',
      text: '0/0-0|',
      preUnlock: [],
      keyLockSlots: [],
      stoneOnlyAction: '',
      stoneOnlyPreUnlock: [],
      expected: { stoneOnly: 0, withKeysStone: 0, withKeysKeys: 0 },
      iterations: { stoneOnly: 0, withKeys: 0 },
      stateCount: 1,
      approx: false,
    }
  }
  const globalRules = options.ruleVersion === 'global'
  // 4300 种三栏组合最多 30100 个含锁状态。普通独立目标只需第 0 级。
  // 超限只在大型合并组中发生，逐级减小分档数并在结果上标明近似。
  let model
  for (let level = 0; level <= 3 && !model; level++) {
    model = buildShapes(input, globalRules, level, options)
    if (model === false) return null
  }
  if (!model && options.continuation) return null
  if (!model) throw Error('合并目标组合超出计算规模。')
  const probability = buildBlocks(model, globalRules)
  const stone = optimize(model, probability, input, options, null)
  const key = options.p === 1 ? stone : optimize(model, probability, input, options, stone.V)
  const stateCount = model.shapes.reduce((n, s) => n + masks[s.occ].length, 0)
  function result(parsed, start) {
    const preview = options.preview !== false
    const context = { ...model, start }
    const stonePlan = describe(stone, parsed, context, probability, preview)
    const keyPlan = key === stone ? stonePlan : describe(key, parsed, context, probability, preview)
    const digits = options.digits ?? 6
    const root = start * 7 + parsed.lock
    const cost = fmt(stone.V[root], digits) + '/' + fmt(key.V[root], digits) + '-' + fmt(key.K[root], digits)
    return {
      cost,
      action: keyPlan.action,
      text: cost + '|' + keyPlan.action,
      preUnlock: keyPlan.unlock,
      keyLockSlots: keyPlan.newLocks,
      stoneOnlyAction: stonePlan.action,
      stoneOnlyPreUnlock: stonePlan.unlock,
      expected: { stoneOnly: stone.V[root], withKeysStone: key.V[root], withKeysKeys: key.K[root] },
      iterations: { stoneOnly: stone.iterations, withKeys: key === stone ? 0 : key.iterations },
      stateCount,
      approx: model.level > 0,
      preview: keyPlan.preview,
      stonePreview: stonePlan.preview,
      stoneExit: model.shapes[start].exitStone?.index,
      keyExit: model.shapes[start].exitKey?.index,
    }
  }
  // 同一子目标的其他初始装备共用价值表，只取所需的几行，随后释放整张图。
  if (options.batch && !input.exits && !model.level) {
    for (const other of options.batch) {
      if (other === current) continue
      const parsed = parse(other, target, options.sumMembers === true)
      const ids = parsed.slots.map((slot) => {
        if (!slot.tier) return 0
        const g = model.groups.find((group) => group.names.includes(slot.name))
        return g.classes.find((c) => c.low <= slot.tier && slot.tier <= c.high).id
      })
      const index = model.shapes.findIndex((s) => s.a.every((x, i) => x === ids[i]))
      if (index >= 0) options.onBatch(other, result(parsed, index))
    }
  }
  return result(input, model.start)
}

module.exports = { solve, forecast, EFFECT }
