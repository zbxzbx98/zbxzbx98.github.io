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

test('角色动态分配，保留原装备序号和锁，不建议同时洗四件', () => {
  const r = solveCharacter(four(fresh), 'gj44', globalRules)
  near(r.expected.stoneOnly, 49.36378858)
  assert.equal(r.gearActions.length, 1)
  assert.equal(r.graph.mode, 'adaptive')
  checkForecast(r.gearActions[0].preview)
  const max = '0gj15,0wd0,0wd0'
  const current = [max, max, '1gj1,0wd0,1uy1', max].join('/')
  const next = solveCharacter(current, 'gj60', globalRules)
  assert.equal(next.action, '3u1,3u3,3sz')
  near(next.expected.stoneOnly, 88)
  near(next.gearActions[0].preview.done, 0.01 / 0.88)
  assert.equal(solveCharacter(current, 'gj46', globalRules).action, 'd0')
  near(solveCharacter(four(fresh), 'dr44', globalRules).expected.stoneOnly, 45.219425935)
})

test('相同输入复用单件结果，对比与模拟可关闭分布', () => {
  const r = solveCharacter(four(fresh), 'uy44,gj44', { ...globalRules, preview: false })
  assert.equal(r.graph.perGearSolves, 1)
  assert.equal(r.gearActions.length, 4)
  assert.ok(r.gearActions.every((g) => !g.preview && !g.stonePreview))
  near(r.expected.stoneOnly, 4 * solve(fresh, 'uy11,gj11', globalRules).expected.stoneOnly)
})

test('校验无效栏位和重复目标', () => {
  assert.throws(() => solve('0uy1,1gj2', 'uy1', globalRules))
  assert.throws(() => solve(fresh, 'uyuy1', globalRules))
  assert.throws(() => solveCharacter(four(fresh), 'gjgj40', globalRules))
  assert.throws(() => solve('1uy1,1gj1,1dr1', 'gj10', globalRules))
})
