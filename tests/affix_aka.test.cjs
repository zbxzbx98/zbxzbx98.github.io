const { test } = require('node:test')
const assert = require('node:assert/strict')
const { ARK_ORIGIN, ARK_ORIGIN2 } = require('../src/arcana_api.js')
const { fetchAkaCharacterList } = require('../src/affix_aka.js')

const path = '/third/bot/nikke/v1/getUserStatInfo'
const key = 'local-test-only'
const success = (data = []) => Response.json({ success: true, data })
const failure = (status) => new Response(null, { status })

test('国服直连成功不探测备用地址，空列表也有效', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => success())
  assert.deepEqual(await fetchAkaCharacterList(key), [])
  assert.equal(mock.mock.callCount(), 1)
  assert.equal(mock.mock.calls[0].arguments[0], ARK_ORIGIN + path)
})

test('外服断网切备用，后续优先使用成功地址，备用故障能切回', async (t) => {
  const urls = []
  const rows = [{ characterName: '测试' }]
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    urls.push(url)
    assert.equal(options.headers['X-API-KEY'], key)
    if (urls.length === 1) throw new TypeError('offline')
    if (urls.length === 3) return failure(502)
    return success(rows)
  })
  assert.deepEqual(await fetchAkaCharacterList(key, 1), rows)
  assert.deepEqual(await fetchAkaCharacterList(key, 0), rows)
  assert.deepEqual(urls, [
    ARK_ORIGIN + path + '?serverType=1',
    ARK_ORIGIN2 + path + '?serverType=1',
    ARK_ORIGIN2 + path,
    ARK_ORIGIN + path,
  ])
})

test('两边均不可用才提示，下一次可重新读取', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => failure(503))
  for (const invalid of [
    new Response('<html>'),
    Response.json({ success: true, data: {} }),
    Response.json({ success: false, message: '服务不可用' }),
    failure(404),
  ]) {
    const calls = mock.mock.callCount()
    mock.mock.mockImplementationOnce(async () => invalid)
    await assert.rejects(fetchAkaCharacterList(key), /阿卡服务暂时不可用/)
    assert.equal(mock.mock.callCount(), calls + 2)
  }
  mock.mock.mockImplementationOnce(async () => success())
  assert.deepEqual(await fetchAkaCharacterList(key), [])
})

test('密钥错误、限流和业务提示不重试，备用地址的密钥错误也保留', async (t) => {
  const mock = t.mock.method(globalThis, 'fetch', async () => failure(403))
  await assert.rejects(fetchAkaCharacterList(key), /API Key 无效/)
  mock.mock.mockImplementationOnce(async () => failure(429))
  await assert.rejects(fetchAkaCharacterList(key), /过于频繁/)
  mock.mock.mockImplementationOnce(async () => Response.json({ success: false, message: '未绑定角色' }))
  await assert.rejects(fetchAkaCharacterList(key), /未绑定角色/)
  assert.equal(mock.mock.callCount(), 3)
  mock.mock.mockImplementationOnce(async () => failure(504))
  await assert.rejects(fetchAkaCharacterList(key), /API Key 无效/)
  assert.equal(mock.mock.callCount(), 5)
})

test('响应体下载超时会中止读取并尝试另一地址', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] })
  let firstSignal
  const mock = t.mock.method(globalThis, 'fetch', async (_, { signal }) => {
    if (firstSignal) return success()
    firstSignal = signal
    return {
      ok: true,
      json: () => new Promise((_, reject) => signal.addEventListener('abort', () => reject(signal.reason))),
    }
  })
  const result = fetchAkaCharacterList(key)
  await Promise.resolve()
  t.mock.timers.tick(8000)
  assert.deepEqual(await result, [])
  assert.ok(firstSignal.aborted)
  assert.equal(mock.mock.callCount(), 2)
})
