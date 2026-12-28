// XL1 只编码表单字段，不包含存档、用户数据或求解器内部状态。
// 每个字符表示 0..63。版本内不要调整下列表的顺序。
const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_'
const effects = ['wd', 'uy', 'gj', 'bs', 'fy', 'xl', 'xs', 'bj', 'mz', 'dr']
const rules = ['cn', 'global', 'legacy']

function check(ok) {
  if (!ok) throw Error('排查码不完整或格式有误，请重新复制。')
}

function digit(n) {
  check(Number.isInteger(n) && n >= 0 && n < 64)
  return alphabet[n]
}

// 两位校验码用于发现转发、抄写中的误改。
function checksum(body) {
  let n = 0
  for (const c of body) n = (n * 67 + c.charCodeAt(0)) % 4093
  return digit(n >> 6) + digit(n & 63)
}

export function encodeCase({ gears, targets, ruleVersion, intDailyRuns, p, usePrecise }) {
  const character = gears.length === 4
  const percent = Math.round((p ?? 0.1) * 100)
  const list = targets.filter(t => t.effects.length)
  check((character || gears.length === 1) && rules.includes(ruleVersion) && percent >= 0 && percent <= 100)
  const flags = rules.indexOf(ruleVersion) + (character ? 4 : 0) + (character && usePrecise ? 8 : 0)
  let body = digit(flags) + digit(intDailyRuns) + digit(percent >> 6) + digit(percent & 63)
  for (const { slots } of gears) {
    check(slots.length === 3)
    for (const { effect, tier, locked } of slots) {
      check(effects.includes(effect))
      body += digit(effects.indexOf(effect) + (locked ? 16 : 0)) + digit(tier)
    }
  }
  body += digit(list.length)
  for (const t of list) {
    body += digit(t.tier) + digit(t.effects.length + 10 * ((t.minGears || 1) - 1))
    for (const effect of t.effects) body += digit(effects.indexOf(effect))
  }
  const code = 'XL1-' + body + checksum(body)
  decodeCase(code)
  return code
}

export function decodeCase(text) {
  check(typeof text === 'string' && text.length <= 2048)
  // 允许直接粘贴整段。只读第一项，后面的明文建议不能改变计算。
  const code = text.trim().split(/\s+/, 1)[0]
  if (!code.startsWith('XL1-')) throw Error('请先复制以 XL1- 开头的洗练排查码。')
  const body = code.slice(4, -2)
  check(code.slice(-2) === checksum(body))
  let pos = 0
  function read() {
    const n = alphabet.indexOf(body[pos++])
    check(n >= 0)
    return n
  }
  const flags = read()
  const character = !!(flags & 4)
  const ruleVersion = rules[flags & 3]
  const intDailyRuns = read()
  const p = (read() * 64 + read()) / 100
  check(flags < 16 && ruleVersion && [3, 4, 5].includes(intDailyRuns) && p <= 1)
  const gears = Array.from({ length: character ? 4 : 1 }, () => {
    const used = new Set()
    const slots = Array.from({ length: 3 }, () => {
      const field = read()
      const effect = effects[field & 15]
      const locked = !!(field & 16)
      const tier = read()
      check(field < 32 && effect && !used.has(effect))
      if (effect === 'wd') check(!locked && tier === 0)
      else {
        check(tier >= 1 && tier <= 15)
        used.add(effect)
      }
      return { effect, tier, locked }
    })
    check((slots[0].tier || !used.size) && !slots.every(s => s.locked))
    return { slots }
  })
  const count = read()
  check(count <= (character ? 5 : 3))
  const seen = new Set()
  const targets = Array.from({ length: count }, () => {
    const tier = read()
    const size = read()
    const minGears = Math.floor(size / 10) + 1
    check(size % 10 && minGears <= (character ? 4 : 1) && tier >= minGears && tier <= (character ? 60 : 15))
    const names = Array.from({ length: size % 10 }, () => {
      const name = effects[read()]
      check(name && name !== 'wd' && !seen.has(name))
      seen.add(name)
      return name
    })
    return { effects: names, tier, minGears }
  })
  check(targets.reduce((n, t) => n + Math.max(t.minGears, Math.ceil(t.tier / 15)), 0) <= 12)
  check(pos === body.length)
  return {
    mode: character ? 'character' : 'single',
    gears, targets, ruleVersion, intDailyRuns, p, usePrecise: !!(flags & 8),
  }
}

// 仅供聊天中直接阅读。与排查码分行，导入时不解析这些操作。
export function formatAdvice(groups) {
  function describe(token) {
    const t = token.replace(/^[1-4]/, '')
    if (t === 'xg') return '变更效果'
    if (t === 'sz') return '变更数值'
    if (t === 'd0') return '已达标'
    return ({ u: '解锁', S: '石头锁', s: '秘钥锁' })[t[0]] + t[1]
  }
  return groups.map(({ rows, stone }) => {
    const name = groups.length === 1 ? '两种策略' : stone ? '全石头' : '允许秘钥'
    const steps = rows.map(({ tokens, unassigned, badge }, i) => {
      const gear = rows.length === 1 ? '' : '①②③④'[i]
      const action = unassigned ? '无目标' : tokens.map(describe).join('→') || '已达标'
      return gear + (badge ? '（' + badge + '）' : '') + action
    })
    return name + '　' + steps.join(' ｜ ')
  }).join('\n')
}
