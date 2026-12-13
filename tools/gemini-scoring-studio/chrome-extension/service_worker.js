const STUDIO_BASE = 'http://127.0.0.1:3456'

chrome.action.onClicked.addListener(() => {
  chrome.tabs.create({ url: 'http://localhost:3456' })
})

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || msg.type !== 'STUDIO_API') return false

  const { method = 'GET', path = '/api/status', body = null } = msg
  const url = `${STUDIO_BASE}${path}`
  const opts = {
    method,
    headers: { 'Content-Type': 'application/json' },
  }
  if (body != null && method !== 'GET') {
    opts.body = JSON.stringify(body)
  }

  fetch(url, opts)
    .then(async (res) => {
      const text = await res.text()
      let data = null
      try {
        data = JSON.parse(text)
      } catch {
        data = { ok: res.ok, raw: text }
      }
      sendResponse({ ok: res.ok && data?.ok !== false, status: res.status, data })
    })
    .catch((err) => {
      sendResponse({
        ok: false,
        offline: true,
        error: 'Chưa bật Local Studio! Hãy chạy file Mo_Gemini_Scoring_Studio.bat trước.',
        detail: err?.message || String(err),
      })
    })

  return true // keep channel open for async response
})
