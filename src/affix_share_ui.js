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

// 只在点击导入或对导入按钮执行粘贴时读取。只还原结构化字段，不展示或上传剪贴板原文。
export async function readClipboardCase(event) {
  let text
  try {
    text = event.clipboardData
      ? event.clipboardData.getData('text/plain')
      : await navigator.clipboard.readText()
  } catch {
    ElMessage.warning('无法读取剪贴板，请允许浏览器读取，或选中导入按钮后按 Ctrl+V 粘贴。')
    return null
  }
  if (!text?.trim()) {
    ElMessage.warning('剪贴板中没有文本，请先复制排查码。')
    return null
  }
  try {
    return decodeCase(text)
  } catch (err) {
    ElMessage.warning(err.message)
    return null
  }
}
