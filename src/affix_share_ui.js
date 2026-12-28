import { h } from 'vue'
import { ElMessage, ElMessageBox } from 'element-plus'
import { decodeCase } from './affix_share.mjs'

export async function copyCaseText(code, advice) {
  const text = advice ? code + '\n' + advice : code
  try {
    await navigator.clipboard.writeText(text)
  } catch {
    // 部分内嵌浏览器没有 Clipboard API。仍不允许复制时，提供可长按的完整文本。
    const field = document.createElement('textarea')
    field.value = text
    field.readOnly = true
    field.style.cssText = 'position:fixed;top:0;left:0;opacity:0'
    document.body.appendChild(field)
    let copied = false
    try {
      field.select()
      field.setSelectionRange(0, text.length)
      copied = document.execCommand('copy')
    } catch {
      // 交给下方的手动复制弹窗。
    } finally {
      field.remove()
    }
    if (!copied) {
      const box = h('textarea', {
        readonly: true, value: text, rows: advice ? 6 : 2, 'aria-label': '排查码',
        style: 'width:100%;box-sizing:border-box;font-size:16px;resize:vertical',
        onFocus: e => e.target.select(),
      })
      await ElMessageBox.alert(box, '请手动复制排查码', { confirmButtonText: '关闭' }).catch(() => {})
      return
    }
  }
  ElMessage.success(advice ? '已复制排查码和下一步建议' : '已复制排查码，暂无计算建议')
}

export async function promptCase(checkCode) {
  let cancelled = false
  try {
    const { value } = await ElMessageBox.prompt('粘贴短码或整段分享文本。导入会替换对应页签的装备、目标和计算设置。', '导入排查码', {
      inputType: 'textarea',
      inputPlaceholder: 'XL1-…',
      confirmButtonText: '导入',
      cancelButtonText: '取消',
      inputValidator(value) {
        try {
          decodeCase(value)
          return true
        } catch (err) {
          return err.message
        }
      },
      // SDK 较慢时仍能取消，避免关窗后才覆盖用户刚修改的输入。
      async beforeClose(action, box, done) {
        if (action !== 'confirm') {
          cancelled = true
          return done()
        }
        if (!checkCode) return done()
        if (box.confirmButtonLoading) return
        const input = box.inputValue
        box.confirmButtonLoading = true
        try {
          const ok = await checkCode(input.trim().split(/\s+/, 1)[0])
          if (!cancelled && ok && input === box.inputValue) done()
        } finally {
          box.confirmButtonLoading = false
        }
      },
    })
    return decodeCase(value)
  } catch {
    return null
  }
}
