import DOMPurify from 'isomorphic-dompurify'

const SANITIZE_CONFIG = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input', 'textarea', 'button'],
  FORBID_ATTR: ['onerror', 'onload', 'onclick', 'onmouseover', 'onfocus', 'onblur', 'onsubmit'],
  ADD_ATTR: ['target', 'rel', 'colspan', 'rowspan'],
}

/**
 * Làm sạch chuỗi HTML trước khi render bằng dangerouslySetInnerHTML
 * để ngăn chặn tấn công XSS từ nội dung Markdown / dữ liệu ngoài.
 */
export function sanitizeHtml(dirty: string | null | undefined): string {
  if (!dirty) return ''
  return DOMPurify.sanitize(dirty, SANITIZE_CONFIG)
}
