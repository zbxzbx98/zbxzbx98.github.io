import test from 'node:test'
import assert from 'node:assert/strict'
import { encodeCase, decodeCase, formatAdvice } from '../src/affix_share.mjs'

const gearsOf = text => text.split('/').map(line => ({
  slots: line.split(',').map(t => ({ effect: t.slice(1, 3), tier: +t.slice(3), locked: t[0] === '1' })),
}))
const current = '0fy1,0gj1,0uy14/0fy1,0uy1,0gj11/0gj1,0dr1,0uy1/0fy1,0uy1,0wd0'
const targets = ['uy', 'gj', 'dr'].map((name, i) => ({ effects: [name], tier: i === 2 ? 22 : 44, minGears: 1 }))
const character = {
  mode: 'character', gears: gearsOf(current), targets,
  ruleVersion: 'cn', p: 0.1, usePrecise: true, intDailyRuns: 3,
}
const single = {
  ...character, mode: 'single', gears: [character.gears[3]], usePrecise: false,
  targets: ['gj', 'uy', 'dr'].map((name, i) => ({ effects: [name], tier: [11, 10, 7][i], minGears: 1 })),
}
const merged = {
  ...character, gears: gearsOf('1gj1,0wd0,1dr15/0wd0,0wd0,0wd0/0wd0,0wd0,0wd0/0wd0,0wd0,0wd0'),
  targets: [{ effects: ['bj','bs'], tier: 15, minGears: 4 }, { effects: ['gj'], tier: 4, minGears: 3 }],
  p: 0.99, ruleVersion: 'global', usePrecise: false, intDailyRuns: 5,
}

test('单件和四件排查码可整段粘贴，建议、存档、账号字段不参与导入', () => {
  for (const item of [single, character, merged, { ...single, targets: [], ruleVersion: 'legacy', p: 1 }]) {
    const code = encodeCase(item)
    assert.ok(code.length < 60)
    assert.equal(code, encodeCase({ ...item, apiKey: 'private', saveName: 'private', result: {} }))
    assert.deepEqual(decodeCase(code), item)
    assert.deepEqual(decodeCase('  ' + code + '\r\n建议已被改写，' + encodeCase(merged)), item)
  }
})

test('动作按原顺序显示，区分解锁、两种锁、已达标和未分配', () => {
  const steps = [{ tokens: ['1u2', '1S1', '1s3', '1xg'], badge: '本轮参考' },
    { tokens: ['2sz'] }, { tokens: ['d0'] }, { tokens: ['d0'], unassigned: true }]
  assert.equal(formatAdvice([{ rows: steps }]), '两种策略　①（本轮参考）解锁2→石头锁1→秘钥锁3→变更效果 ｜ ②变更数值 ｜ ③已达标 ｜ ④无目标')
  assert.equal(formatAdvice([{ rows: [{ tokens: ['xg'] }] }, { stone: true, rows: [{ tokens: ['S2', 'sz'] }] }]),
    '允许秘钥　变更效果\n全石头　石头锁2→变更数值')
})

test('拒绝残缺、误改、错误版本和非法输入', () => {
  const code = encodeCase(character)
  for (let i = 0; i < code.length; i++) {
    assert.throws(() => decodeCase(code.slice(0, i)))
    assert.throws(() => decodeCase(code.slice(0, i) + (code[i] === 'X' ? 'Y' : 'X') + code.slice(i + 1)))
  }
  for (const input of ['0gj1,0gj2,0wd0', '1gj1,1uy2,1dr3', '0wd0,0gj1,0wd0', '0gj16,0wd0,0wd0']) {
    assert.throws(() => encodeCase({ ...single, gears: gearsOf(input) }))
  }
  assert.throws(() => encodeCase({ ...single, targets: [single.targets[0], single.targets[0]] }))
  assert.throws(() => encodeCase({ ...single, targets: merged.targets }))
  assert.throws(() => encodeCase({ ...character, targets: [{ effects: ['gj'], tier: 2, minGears: 4 }] }))
})
