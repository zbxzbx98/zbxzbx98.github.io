// node --test tests/affix.test.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { solve } = require('../src/affix_solver.js')
const { solveCharacter } = require('../src/affix_4gear_solver.js')

const fresh = '0wd0,0wd0,0wd0'
const four = (gear) => Array(4).fill(gear).join('/')
const globalRules = { ruleVersion: 'global', epsilon: 1e-9, p: 0.1 }
const near = (x, y) => assert.ok(Math.abs(x - y) < 1e-7, x + ' vs ' + y)

function checkForecast(f) {
  near(
    f.rows.reduce((sum, row) => sum + row.probability, 0),
    1,
  )
  assert.ok(f.rows.every((row) => row.probability > 0 && Number.isFinite(row.remaining)))
  near(
    f.done,
    f.rows.filter((r) => !r.remaining).reduce((a, b) => a + b.probability, 0),
  )
  if (f.best) near(f.best.remaining, Math.min(...f.rows.map((row) => row.remaining)))
}

test('空装首洗所有目标均为 11 阶，强制应用', () => {
  const r = solve(fresh, 'gj15', globalRules)
  near(r.expected.stoneOnly, 92.844560689)
  near(r.preview.hit, 0.181473898908)
  assert.equal(r.preview.done, 0)
  assert.ok(
    r.preview.rows.every((x) => x.apply && (!x.label.includes('攻击') || x.label.includes('攻击11阶'))),
  )
  checkForecast(r.preview)
  near(solve(fresh, 'gj1', globalRules).expected.stoneOnly, 5.510434316)
  near(
    solve(fresh, 'gj11', { ruleVersion: 'cn' }).expected.stoneOnly,
    1 / r.preview.hit + (1 - r.preview.hit) * 19,
  )
})

test('按原阶出现率区分 1、6、11 阶，较差结果可保留', () => {
  for (const [tier, cost, p] of [
    [1, 88, 0.12],
    [6, 88.081967213, 0.07],
    [11, 88.144467213, 0.01],
  ]) {
    const r = solve('0gj' + tier + ',0wd0,0wd0', 'gj15', globalRules)
    near(r.expected.stoneOnly, cost)
    near(r.preview.done, 0.01 / (1 - p))
    assert.equal(r.action, 'sz')
    assert.ok(r.preview.rows.some((x) => !x.apply))
    checkForecast(r.preview)
  }
})

test('秘钥门槛依全石头策略衡量改善，解锁保留原槽序号', () => {
  const current = '0uy11,0gj6,0wd0'
  const r = solve(current, 'uy11,gj11', globalRules)
  assert.equal(r.action, 's1,sz')
  assert.equal(r.stoneOnlyAction, 'S1,sz')
  near(r.expected.withKeysStone, 37.2)
  near(r.expected.withKeysKeys, 28.61538461538)
  near(r.preview.gate, 0.65 / 0.93)
  near(r.preview.improved, 0.05 / 0.93)
  assert.ok(r.preview.rows.some((row) => row.savesKeys))
  checkForecast(r.preview)
  checkForecast(r.stonePreview)
  const blocked = solve(current, 'uy11,gj11', { ...globalRules, p: 1 })
  assert.equal(blocked.action, r.stoneOnlyAction)
  assert.equal(blocked.expected.withKeysKeys, 0)
  assert.deepEqual(solve('0gj1,1fy11,1bs1', 'gj15', globalRules).preUnlock, [2, 3])
})

test('三目标与独立原型一致，概率质量为 1', () => {
  const r = solve('0fy12,0xl12,0bj12', 'uy15,gj15,dr15', globalRules)
  assert.equal(r.approx, false)
  near(r.expected.stoneOnly, 431.950292933)
  near(r.expected.withKeysStone, 427.632013054)
  near(r.expected.withKeysKeys, 509.850774448)
  checkForecast(r.preview)
  checkForecast(r.stonePreview)
})

test('角色合并求和，单件仍按任一成员达标', () => {
  const item = '0bs1,0bj1,0wd0'
  assert.equal(solve(item, 'bsbj2', globalRules).action, 'sz')
  const r = solveCharacter(four(item), 'bsbj10', globalRules)
  near(r.expected.stoneOnly, 1)
  assert.equal(r.action, '1sz')
  near(r.gearActions[0].preview.done, 1)
  assert.equal(solveCharacter(four(item), 'bsbj8', globalRules).action, 'd0')
  // 合并的两个 10% 成员同时重现时也要无放回，不能重复抽同一成员。
  const same = solve('0gj1,0uy1,0wd0', 'uygj4', { ...globalRules, sumMembers: true })
  near(same.expected.stoneOnly, 1)
  checkForecast(same.preview)
  const merged = solve('0gj4,0uy5,0wd0', 'uygj13,dr11', globalRules)
  checkForecast(merged.preview)
  checkForecast(merged.stonePreview)
})

test('单目标保留四件原顺序和锁，相同状态并列，满阶不建议解锁', () => {
  const r = solveCharacter(four(fresh), 'gj44', globalRules)
  near(r.expected.stoneOnly, 49.36378858)
  assert.deepEqual(
    r.gearActions.map((g) => g.gear),
    [1, 2, 3, 4],
  )
  for (const g of r.gearActions) {
    assert.deepEqual(g.keyTokens, [g.gear + 'xg'])
    assert.deepEqual(g.stoneTokens, g.keyTokens)
    near(g.extraStone, 0)
    checkForecast(g.preview)
  }
  assert.equal(r.graph.mode, 'adaptive')
  const max = '1gj15,0wd0,0wd0'
  const current = [max, max, '1gj1,0wd0,1uy1', max].join('/')
  const next = solveCharacter(current, 'gj60', globalRules)
  assert.equal(next.action, '3u1,3u3,3sz')
  near(next.expected.stoneOnly, 88)
  near(next.gearActions[2].preview.done, 0.01 / 0.88)
  assert.deepEqual(
    next.gearActions.map((g) => g.keyTokens),
    [['d0'], ['d0'], ['3u1', '3u3', '3sz'], ['d0']],
  )
  assert.equal(solveCharacter(current, 'gj46', globalRules).action, 'd0')
  near(solveCharacter(four(fresh), 'dr44', globalRules).expected.stoneOnly, 45.219425935)
})

test('同一子目标复用价值表，动态分配优于固定平分，模拟可关闭分布', () => {
  const computed = []
  const r = solveCharacter(four(fresh), 'uy44,gj44', {
    ...globalRules,
    preview: false,
    solve(current, target, options) {
      const result = solve(current, target, options)
      if (result && target) computed.push(target)
      return result
    },
  })
  assert.equal(r.graph.mode, 'allocation')
  assert.ok(r.graph.portfolios > 0 && r.graph.branches > r.graph.portfolios)
  assert.equal(r.graph.perGearSolves, new Set(computed).size)
  assert.equal(computed.filter((t) => t === 'uy11,gj11').length, 1)
  assert.equal(r.gearActions.length, 4)
  assert.ok(r.gearActions.every((g) => !g.preview && !g.stonePreview))
  const fixed = solve(fresh, 'uy11,gj11', globalRules).expected
  assert.ok(r.expected.stoneOnly < 4 * fixed.stoneOnly)
  assert.ok(r.expected.withKeysStone < 4 * fixed.withKeysStone)
  assert.ok(r.expected.withKeysStone <= r.expected.stoneOnly)
})

test('总阶数够了仍须满足最低覆盖件数，旧规则也支持', () => {
  const held = '1gj11,0wd0,0wd0'
  const current = [held, held, fresh, held].join('/')
  for (const ruleVersion of ['global', 'cn']) {
    const options = { ruleVersion }
    assert.equal(solveCharacter(current, 'gj4', options).action, 'd0')
    const need = solveCharacter(current, 'gj4@4', options)
    assert.equal(need.action, '3xg')
    near(need.expected.stoneOnly, solve(fresh, 'gj1', options).expected.stoneOnly)
    near(need.gearActions[2].preview.done, need.gearActions[2].preview.hit)
    assert.deepEqual(
      need.gearActions.map((g) => g.keyTokens),
      [['d0'], ['d0'], ['3xg'], ['d0']],
    )
    assert.ok(solveCharacter(four(held), 'gj4@4', options).gearActions.every((g) => g.keyTokens[0] === 'd0'))
    assert.equal(solveCharacter(four(held), 'gj4@4', options).action, 'd0')
  }
  near(
    solveCharacter(four(fresh), 'gj4@4', globalRules).expected.stoneOnly,
    4 * solve(fresh, 'gj1', globalRules).expected.stoneOnly,
  )
  assert.throws(() => solveCharacter(current, 'gj4@5', globalRules))
  assert.throws(() => solveCharacter(current, 'gj4@4,uy1@4,dr3@4,bj2@2', globalRules), /覆盖件数/)
})

test('合并阶数可在同件累计，覆盖必须来自不同装备', () => {
  const pair = '0bs11,0bj11,0wd0'
  const current = [pair, fresh, fresh, fresh].join('/')
  assert.equal(solveCharacter(current, 'bsbj22', globalRules).action, 'd0')
  const next = solveCharacter(current, 'bsbj22@2', globalRules)
  const one = solve(fresh, 'bsbj1', globalRules)
  near(next.expected.stoneOnly, one.expected.stoneOnly)
  assert.match(next.action, /^[234]xg$/)
  assert.equal(
    solveCharacter([pair, '0bj1,0wd0,0wd0', fresh, fresh].join('/'), 'bsbj22@2', globalRules).action,
    'd0',
  )
  const r = solveCharacter(four(fresh), 'bsbj22@2', globalRules)
  const g = r.gearActions.find((g) => g.keyTokens.join(',') === r.action)
  assert.equal(g.localKey, false)
  checkForecast(g.preview)
  near(g.preview.done, 0)
  // 空装首洗同时出两条 11 阶，仍要从别件洗出任意一条，剩余成本应与该子问题相等。
  const both = g.preview.rows.filter((x) => x.label.includes('暴率') && x.label.includes('暴伤'))
  assert.ok(both.length > 0)
  for (const x of both) near(x.remaining, one.expected.withKeysStone)
})

test('同次命中两个目标可立即完成，概率按三栏不放回合算', () => {
  const r = solveCharacter(four(fresh), 'uy1,gj1', globalRules)
  const g = r.gearActions.find((g) => g.keyTokens.join(',') === r.action)
  assert.equal(g.localKey, false)
  assert.equal(r.gearActions.filter((g) => g.preview).length, 2)
  const sub = r.gearActions.find((g) => g.localKey)
  near(sub.preview.done, solve(fresh, 'gj1', globalRules).preview.done)
  assert.equal(r.gearActions.filter((g) => g.keyTokens[0] === 'd0').length, 2)
  checkForecast(g.preview)
  checkForecast(g.stonePreview)
  const pBoth =
    2 * solve(fresh, 'gj1', globalRules).preview.hit - solve(fresh, 'uygj1', globalRules).preview.hit
  near(g.preview.done, pBoth)
  near(g.preview.bestProbability, pBoth)
  near(g.preview.best.remaining, 0)
})

test('多目标分别限制覆盖，不能靠合并、交换或快速模式绕开', () => {
  const initial = '0gj11,0uy11,0wd0'
  const missing = '0gj11,0wd0,0wd0'
  const current = [initial, missing, initial, initial].join('/')
  for (const usePrecise of [false, true]) {
    const opts = { ...globalRules, usePrecise, p: 1 }
    assert.equal(solveCharacter(current, 'gj4@4,uy4@3', opts).action, 'd0')
    const r = solveCharacter(current, 'gj4@4,uy4@4', opts)
    assert.equal(r.action, r.stoneOnlyAction)
    assert.ok(r.action.split(',').every((x) => x.startsWith('2')))
    near(r.expected.stoneOnly, solve(missing, 'gj1,uy1', opts).expected.stoneOnly)
    near(r.expected.withKeysKeys, 0)
    assert.deepEqual(
      r.gearActions.map((g) => g.keyTokens[0] === 'd0'),
      [true, false, true, true],
    )
    const full = solveCharacter(four(fresh), 'gj1@4,uy1@3,dr1@3,bs1@2', opts)
    for (const [name, count] of [
      ['gj', 4],
      ['uy', 3],
      ['dr', 3],
      ['bs', 2],
    ]) {
      assert.equal(full.detail.filter((g) => g.subTargets.includes(name)).length, count)
    }
  }
})

test('求解预算在建图前检查，批量查询不改变槽序及各自的永久锁', () => {
  let count
  const opts = {
    ...globalRules,
    acceptSize: (n) => {
      count = n
      return false
    },
  }
  assert.equal(solve(fresh, 'uy11,gj11', opts), null)
  assert.ok(count > 0)
  const second = '1fy1,0gj6,1dr2'
  let cached
  solve(fresh, 'gj11,uy11', { ...globalRules, batch: [second], onBatch: (_, r) => (cached = r) })
  const independent = solve(second, 'gj11,uy11', globalRules)
  assert.equal(cached.action, independent.action)
  assert.deepEqual(cached.preUnlock, independent.preUnlock)
  near(cached.expected.withKeysStone, independent.expected.withKeysStone)
  checkForecast(cached.preview)
})

test('校验无效栏位和重复目标', () => {
  assert.throws(() => solve('0uy1,1gj2', 'uy1', globalRules))
  assert.throws(() => solve(fresh, 'uyuy1', globalRules))
  assert.throws(() => solveCharacter(four(fresh), 'gjgj40', globalRules))
  assert.throws(() => solve('1uy1,1gj1,1dr1', 'gj10', globalRules))
})

test('覆盖件数决定最低阶数和可选的属性范围，减少件数保留更高的目标', () => {
  const { charTierOptions, setTargetCoverage } = require('../src/affix_tier_ranges.js')
  const target = { effects: ['gj'], tier: 3 }
  setTargetCoverage(target, 4)
  assert.equal(target.tier, 4)
  const options = charTierOptions(target.effects, target.minGears)
  assert.ok(options.slice(0, 3).every((opt) => opt.disabled))
  assert.equal(options[3].disabled, false)
  assert.equal(options[3].label, '阶数4（19.08%）')
  assert.equal(charTierOptions(['bs', 'bj'], 4)[3].label, '阶数4')
  setTargetCoverage(target, 1)
  assert.equal(target.tier, 4)
  assert.equal(charTierOptions(target.effects, target.minGears)[3].label, '阶数4（6.88%~19.08%）')
  target.tier = 44
  setTargetCoverage(target, 4)
  assert.equal(target.tier, 44)
  const old = solveCharacter(four(fresh), 'gj3@4,uy1@4', globalRules)
  assert.deepEqual(
    old.coverage.map((t) => t.req),
    [4, 4],
  )
  near(old.expected.stoneOnly, solveCharacter(four(fresh), 'gj4@4,uy4@4', globalRules).expected.stoneOnly)
})

test('初始单件期望分别取两种策略的分配，已满足或无目标的装备消耗为零', () => {
  const gear = ['0gj5,0uy4,0wd0', '0gj1,0uy11,1dr1', fresh, fresh]
  const options = { ...globalRules, usePrecise: false, p: 0, preview: false }
  const result = solveCharacter(gear.join('/'), 'gj7,uy10', options)
  const d = result.detail[1]
  assert.notEqual(d.subTargets, d.keyTargets)
  const stone = solve(gear[1], d.subTargets, options).expected
  const key = solve(gear[1], d.keyTargets, options).expected
  near(d.expected.stoneOnly, stone.stoneOnly)
  near(d.expected.withKeysStone, key.withKeysStone)
  near(d.expected.withKeysKeys, key.withKeysKeys)
  assert.ok(d.expected.withKeysKeys > 0)
  for (const i of [0, 2, 3]) {
    assert.equal(result.detail[i].cost, '0/0-0')
    assert.deepEqual(result.detail[i].expected, { stoneOnly: 0, withKeysStone: 0, withKeysKeys: 0 })
  }
})

test('单目标逐件比较先洗一次的期望，含拒绝和首洗强制应用', () => {
  const current = ['0gj1,0wd0,0wd0', '0gj8,0wd0,0wd0', '0gj13,0wd0,0wd0', fresh].join('/')
  for (const ruleVersion of ['global', 'cn']) {
    const r = solveCharacter(current, 'gj44', { ruleVersion })
    const v = r.expected.stoneOnly
    for (const g of r.gearActions) {
      const f = g.preview
      checkForecast(f)
      const expected = 1 + f.rows.reduce((sum, x) => sum + x.probability * (x.apply ? x.remaining : v), 0)
      near(g.extraStone, expected - v)
    }
    near(r.gearActions.find((g) => g.keyTokens.join(',') === r.action).extraStone, 0)
    assert.ok(r.gearActions.some((g) => g.extraStone > 0.1))
    const silent = solveCharacter(current, 'gj44', { ruleVersion, preview: false })
    assert.deepEqual(
      silent.gearActions.map((g) => g.keyTokens),
      r.gearActions.map((g) => g.keyTokens),
    )
    assert.ok(silent.gearActions.every((g) => !g.preview && !g.stonePreview))
  }
})

test('两种策略逐件返回解锁、洗法和概率，其余件沿用各自子目标', () => {
  const current = '1fy1,0gj1,0wd0'
  const r = solveCharacter(four(current), 'gj4@4,uy4@4', globalRules)
  const one = solve(current, 'gj1,uy1', globalRules)
  assert.equal(r.gearActions.length, 4)
  for (const g of r.gearActions) {
    for (const [tokens, unlock, action, preview] of [
      [g.keyTokens, one.preUnlock, one.action, g.preview],
      [g.stoneTokens, one.stoneOnlyPreUnlock, one.stoneOnlyAction, g.stonePreview],
    ]) {
      assert.deepEqual(
        tokens,
        [...unlock.map((n) => 'u' + n), ...action.split(',')].map((x) => g.gear + x),
      )
      checkForecast(preview)
    }
    assert.ok(g.localKey && g.localStone)
  }
  const merged = solveCharacter(four('0bs1,0bj1,0wd0'), 'bsbj10', globalRules)
  assert.deepEqual(
    merged.gearActions.map((g) => g.stoneTokens),
    [['1sz'], ['d0'], ['d0'], ['d0']],
  )
})
