import { ARK_ORIGIN_CANDIDATES } from './arcana_api.js'

const TIMEOUT_MS = 8000
let preferredOrigin = ''

// 直接用本次角色读取判断服务是否可用，避免额外探测。超时覆盖响应体下载。
async function readCharacters(url, apiKey) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  let response, data
  try {
    response = await fetch(url, {
      headers: { 'X-API-KEY': apiKey },
      signal: controller.signal,
      redirect: 'error',
    })
    if (response.ok) data = await response.json()
  } catch {
    // 网络中断、超时或代理返回了非 JSON 页面。
    return null
  } finally {
    clearTimeout(timer)
  }

  const status = response.status
  if (status === 401 || status === 403) throw new Error('API Key 无效或已过期（' + status + '）')
  if (status === 404 || status === 405 || status === 408 || status >= 500) return null
  if (status === 429) throw new Error('请求过于频繁，请稍后重试')
  if (!response.ok) throw new Error('请求失败（HTTP ' + status + '）')
  // 服务已经正确响应的业务错误不应重试，也不能用空列表覆盖缓存。
  if (data?.success === false) {
    if (/服务(?:暂时)?不可用|service unavailable/i.test(data.message || '')) return null
    throw new Error(data.message || '获取阿卡角色数据失败')
  }
  return data?.success === true && Array.isArray(data.data) ? data.data : null
}

export async function fetchAkaCharacterList(apiKey, serverType = 0) {
  const path = '/third/bot/nikke/v1/getUserStatInfo' + (serverType === 1 ? '?serverType=1' : '')
  const first = preferredOrigin
  const origins = first
    ? [first, ...ARK_ORIGIN_CANDIDATES.filter((origin) => origin !== first)]
    : ARK_ORIGIN_CANDIDATES
  for (const origin of origins) {
    const characters = await readCharacters(origin + path, apiKey)
    if (characters !== null) {
      preferredOrigin = origin
      return characters
    }
  }
  if (preferredOrigin === first) preferredOrigin = ''
  throw new Error('阿卡服务暂时不可用，两个地址均无法读取角色数据，请稍后重试。')
}
