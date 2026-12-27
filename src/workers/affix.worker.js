/**
 * 洗词条策略计算 Worker
 *
 * 把耗时的 MDP 求解放到 Web Worker 中执行，避免阻塞页面。
 *
 * 加载方式说明：
 * Vite dev（rolldown）不会把 src 下的 CommonJS 源文件转换成 ESM，
 * 直接 import 会因 module/require 未定义而报错。因此这里用 `?raw` 在构建期
 * 把算法源码作为字符串内联进来，再在函数作用域内以 module/require 垫片求值。
 *
 * 用 `?raw` 而非运行时 fetch 的原因：
 * 1) 内联 Worker（Blob）里没有可用的 import.meta.url，无法解析外部文件；
 * 2) 双击打开 html（file://）时浏览器禁止 fetch 本地文件。
 * 这样 Worker 完全自包含，构建产物不再依赖额外的算法文件。
 *
 * 消息协议（主线程 -> Worker）：
 *   { id, type: 'single' | 'character', current, target, options? }
 * 回复：
 *   { id, ok: true, result }          计算完成
 *   { id, ok: true, progress: info }  进度回调（仅角色版）
 *   { id, ok: false, error }          计算失败
 */

import solverSource from '../affix_solver.js?raw'
import allocationSource from '../affix_allocation.js?raw'
import charSolverSource from '../affix_4gear_solver.js?raw'

// 模块名 -> 源码（构建期内联）
const SOURCES = {
  'affix_solver.js': solverSource,
  'affix_allocation.js': allocationSource,
  'affix_4gear_solver.js': charSolverSource,
}

// 依赖均为打包时内联的同步 CommonJS 模块，角色求解器复用单件的结果摘要。
const moduleCache = new Map()
function loadCjsModule(id) {
  const name = id.replace(/^\.\//, '')
  if (moduleCache.has(name)) return moduleCache.get(name)
  if (!Object.prototype.hasOwnProperty.call(SOURCES, name)) throw new Error('未知算法模块：' + name)
  const module = { exports: {} }
  const factory = new Function('module', 'exports', 'require', SOURCES[name])
  factory(module, module.exports, loadCjsModule)
  moduleCache.set(name, module.exports)
  return module.exports
}

self.onmessage = (e) => {
  const { id, type, current, target, options } = e.data || {}
  // 求解器的洗练规则：'global' = 新规则（改造结果完全相同时重抽数值）；'cn' = 旧规则
  // 界面上的国服版 / 国际服版由视图层映射为 'global'，旧版映射为 'cn'
  const ruleVersion = options?.ruleVersion === 'global' ? 'global' : 'cn'

  try {
    const { solve } = loadCjsModule('affix_solver.js')
    const { solveCharacter } = loadCjsModule('affix_4gear_solver.js')
    if (type === 'single') {
      const result = solve(current, target, {
        epsilon: 1e-9,
        maxIterations: 10000,
        digits: 6,
        ruleVersion,
        preview: options?.preview !== false,
        // 秘钥使用概率阈值 p（0~1，默认 0.1）
        p: typeof options?.p === 'number' ? options.p : 0.1,
      })
      self.postMessage({ id, ok: true, result })
    } else if (type === 'character') {
      const result = solveCharacter(current, target, {
        epsilon: 1e-9,
        maxGlobalStates: options?.maxGlobalStates ?? 500000,
        maxTransitionsPerAction: options?.maxTransitionsPerAction ?? 500000,
        digits: 6,
        ruleVersion,
        preview: options?.preview !== false,
        p: typeof options?.p === 'number' ? options.p : 0.1,
        // 是否启用“更精确策略计算”（改进分配候选对比，更慢）
        usePrecise: options?.usePrecise !== false,
        solve,
        onProgress(info) {
          self.postMessage({ id, ok: true, progress: info })
        },
      })
      self.postMessage({ id, ok: true, result })
    } else {
      self.postMessage({ id, ok: false, error: '未知计算类型: ' + type })
    }
  } catch (err) {
    self.postMessage({
      id,
      ok: false,
      error: err && err.message ? err.message : String(err),
    })
  }
}
