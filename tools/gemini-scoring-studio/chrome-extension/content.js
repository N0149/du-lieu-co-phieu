/**
 * Content Script gắn thanh công cụ Gemini Scoring Studio trực tiếp lên https://gemini.google.com/*
 * - Nút "▶ Nạp mã": lấy mã kế tiếp (hoặc mã gõ tay) -> tự đính kèm 1 file {TICKER}_DATA_ALL.md + điền prompt kèm giá live
 * - Nút "💾 Lưu báo cáo": trích xuất chuẩn Markdown (giữ nguyên bảng biểu & LaTeX) gửi thẳng về Local Studio
 *   để lưu .md + backup .docx lên Google Drive + cập nhật JSON điểm động
 * - Nút "📋 Lưu Clipboard": lưu trực tiếp sau khi bấm nút Copy của Gemini (dự phòng 100% chuẩn)
 */

;(function initGeminiScoringDock() {
  if (document.getElementById('dldt-gemini-dock')) return

  let activeTicker = ''
  let activePrice = null
  let activeEventContext = null // { slug, ticker, eventType, title, dateIso, sourceUrl, priceAtEvent }
  let activePdfJob = null // { jobId, ticker, scope, targetSubdir, suggestedOutName, pdfPaths }
  let dockMode = localStorage.getItem('dldt_dock_mode') === 'pdf' ? 'pdf' : 'score'
  let isBusy = false

  function studioApi(method, path, body = null) {
    return new Promise((resolve) => {
      chrome.runtime.sendMessage({ type: 'STUDIO_API', method, path, body }, (resp) => {
        if (chrome.runtime.lastError) {
          resolve({ ok: false, offline: true, error: chrome.runtime.lastError.message })
        } else {
          resolve(resp || { ok: false, offline: true, error: 'Không có phản hồi từ Extension' })
        }
      })
    })
  }

  // =========================================================================
  // 1. Tạo giao diện Dock nổi (có thể kéo thả & thu gọn)
  // =========================================================================
  const dock = document.createElement('div')
  dock.id = 'dldt-gemini-dock'
  dock.innerHTML = `
    <div class="dldt-hdr" id="dldt-drag-handle">
      <div class="dldt-title">
        <span class="dldt-dot" id="dldt-dot"></span>
        <span>Scoring Studio</span>
      </div>
      <div style="display:flex;gap:2px;">
        <button class="dldt-icon-btn" id="dldt-open-studio" title="Mở bảng điều khiển Studio (localhost:3456)">🖥️</button>
        <button class="dldt-icon-btn" id="dldt-min-btn" title="Thu gọn / Mở rộng">—</button>
      </div>
    </div>
    <div class="dldt-body">
      <div class="dldt-mode-tabs">
        <button class="dldt-mode-tab" id="dldt-tab-score" type="button">⭐ Chấm điểm</button>
        <button class="dldt-mode-tab" id="dldt-tab-pdf" type="button">📄 PDF → MD</button>
      </div>

      <div class="dldt-meta">
        <span id="dldt-queue-info">Đang kết nối Studio...</span>
        <span id="dldt-active-tag" style="color:#34d399;font-weight:700;"></span>
      </div>

      <!-- CHẾ ĐỘ 1: CHẤM ĐIỂM CỔ PHIẾU -->
      <div id="dldt-panel-score" style="display:flex;flex-direction:column;gap:8px;">
        <div class="dldt-row" id="dldt-event-row" style="display:none;">
          <button class="dldt-btn dldt-btn-purple" id="dldt-load-event-btn">⚡ Nạp cập nhật tin mới</button>
        </div>

        <div class="dldt-row">
          <input class="dldt-input" id="dldt-ticker-input" maxlength="3" placeholder="Auto" title="Để trống để tự lấy mã kế tiếp, hoặc gõ mã 3 ký tự (VD: POW)" />
          <button class="dldt-btn dldt-btn-blue" id="dldt-load-btn">▶ Nạp mã kế tiếp</button>
        </div>

        <div class="dldt-row">
          <button class="dldt-btn dldt-btn-primary" id="dldt-save-btn">💾 Lưu báo cáo này</button>
          <button class="dldt-btn" id="dldt-save-clip-btn" style="flex:0.45;" title="Lưu từ nội dung bạn vừa bấm nút Copy của Gemini">📋 Clip</button>
        </div>

        <div class="dldt-row">
          <button class="dldt-btn dldt-btn-teal" id="dldt-append-btn" title="Bôi đen 1 đoạn rồi bấm để chỉ nối đoạn đó; hoặc không bôi đen để nối cả câu trả lời mới nhất vào cuối file gốc">➕ Nối vào bài</button>
        </div>

        <div class="dldt-row">
          <button class="dldt-btn" id="dldt-newchat-btn" title="Mở cuộc trò chuyện mới để nạp mã tiếp theo">🆕 Chat mới</button>
          <button class="dldt-btn dldt-btn-amber" id="dldt-publish-btn">🚀 Đẩy Web</button>
        </div>
      </div>

      <!-- CHẾ ĐỘ 2: BÓC TÁCH PDF BCTC / BCTN -> MARKDOWN -->
      <div id="dldt-panel-pdf" style="display:none;flex-direction:column;gap:8px;">
        <div class="dldt-row">
          <button class="dldt-btn dldt-btn-sky" id="dldt-paste-bctc-btn" title="Dán câu lệnh chuyển đổi BCTC (PDF -> MD) vào ô chat Gemini">📊 Dán lệnh BCTC</button>
          <button class="dldt-btn dldt-btn-purple" id="dldt-paste-bctn-btn" title="Dán câu lệnh chuyển đổi BCTN (PDF -> MD) vào ô chat Gemini">📘 Dán lệnh BCTN</button>
        </div>

        <div class="dldt-row">
          <input class="dldt-input" id="dldt-pdf-ticker-input" maxlength="3" placeholder="Auto" title="Để trống để tự nhận diện mã CK từ file tải về, hoặc gõ mã 3 chữ (VD: KGM)" />
          <select id="dldt-pdf-target-select" style="flex:1;background:#0b1120;border:1px solid rgba(255,255,255,0.14);color:#e2e8f0;border-radius:8px;padding:6px 7px;font-size:11.5px;outline:none;">
            <option value="AUTO">🎯 Tự chọn thư mục</option>
            <option value="Quy_4_2026">Quy_4_2026</option>
            <option value="BCTC_2026">BCTC_2026</option>
            <option value="AGM_2027">AGM_2027</option>
            <option value="BCTN_2027">BCTN_2027</option>
            <option value="Quy_3_2026">Quy_3_2026</option>
            <option value="Ban_Nien_2026">Ban_Nien_2026</option>
            <option value="BCTC_2025">BCTC_2025</option>
            <option value="BCTN_2026">BCTN_2026</option>
            <option value="BCTN_2025">BCTN_2025</option>
            <option value="AGM_2026">AGM_2026</option>
          </select>
        </div>

        <div class="dldt-row">
          <button class="dldt-btn dldt-btn-primary" id="dldt-pdf-grab-dl-btn" title="Lấy ngay file .md vừa tải trong Downloads, đổi tên chuẩn và chuyển vào ket_qua_trich_xuat">📥 Bắt Downloads</button>
          <button class="dldt-btn" id="dldt-pdf-clip-btn" style="flex:0.48;" title="Lưu trực tiếp sau khi bấm Copy trên thanh Canvas">📋 Clip</button>
        </div>

        <div class="dldt-row">
          <button class="dldt-btn" id="dldt-pdf-newchat-btn">🆕 Chat mới</button>
          <button class="dldt-btn" id="dldt-pdf-open-studio-btn">⚙️ Lịch sử</button>
        </div>
      </div>

      <div class="dldt-status" id="dldt-status">
        Sẵn sàng! Chọn <b>Neon Cao</b>, bấm <b>▶ Nạp mã kế tiếp</b> rồi bấm <b>Enter</b>.
      </div>
    </div>
  `
  document.body.appendChild(dock)

  const $dot = dock.querySelector('#dldt-dot')
  const $queueInfo = dock.querySelector('#dldt-queue-info')
  const $activeTag = dock.querySelector('#dldt-active-tag')
  const $tabScore = dock.querySelector('#dldt-tab-score')
  const $tabPdf = dock.querySelector('#dldt-tab-pdf')
  const $panelScore = dock.querySelector('#dldt-panel-score')
  const $panelPdf = dock.querySelector('#dldt-panel-pdf')
  const $tickerInput = dock.querySelector('#dldt-ticker-input')
  const $eventRow = dock.querySelector('#dldt-event-row')
  const $loadEventBtn = dock.querySelector('#dldt-load-event-btn')
  const $loadBtn = dock.querySelector('#dldt-load-btn')
  const $saveBtn = dock.querySelector('#dldt-save-btn')
  const $saveClipBtn = dock.querySelector('#dldt-save-clip-btn')
  const $appendBtn = dock.querySelector('#dldt-append-btn')
  const $newChatBtn = dock.querySelector('#dldt-newchat-btn')
  const $publishBtn = dock.querySelector('#dldt-publish-btn')
  const $pdfTickerInput = dock.querySelector('#dldt-pdf-ticker-input')
  const $pdfTargetSelect = dock.querySelector('#dldt-pdf-target-select')
  const $pasteBctcBtn = dock.querySelector('#dldt-paste-bctc-btn')
  const $pasteBctnBtn = dock.querySelector('#dldt-paste-bctn-btn')
  const $pdfGrabDlBtn = dock.querySelector('#dldt-pdf-grab-dl-btn')
  const $pdfClipBtn = dock.querySelector('#dldt-pdf-clip-btn')
  const $pdfNewChatBtn = dock.querySelector('#dldt-pdf-newchat-btn')
  const $pdfOpenStudioBtn = dock.querySelector('#dldt-pdf-open-studio-btn')
  const $status = dock.querySelector('#dldt-status')
  const $minBtn = dock.querySelector('#dldt-min-btn')
  const $openStudio = dock.querySelector('#dldt-open-studio')

  function setStatus(html, type = '') {
    $status.className = 'dldt-status' + (type ? ' ' + type : '')
    $status.innerHTML = html
  }

  function setButtonsDisabled(disabled) {
    isBusy = disabled
    $loadBtn.disabled = disabled
    $loadEventBtn.disabled = disabled
    $saveBtn.disabled = disabled
    $saveClipBtn.disabled = disabled
    $appendBtn.disabled = disabled
    $publishBtn.disabled = disabled
    $pasteBctcBtn.disabled = disabled
    $pasteBctnBtn.disabled = disabled
    $pdfGrabDlBtn.disabled = disabled
    $pdfClipBtn.disabled = disabled
  }

  let lastStatusData = null
  let lastSeenAutoDlId = null

  function applyDockMode(mode) {
    dockMode = mode === 'pdf' ? 'pdf' : 'score'
    localStorage.setItem('dldt_dock_mode', dockMode)
    const isPdf = dockMode === 'pdf'
    $panelScore.style.display = isPdf ? 'none' : 'flex'
    $panelPdf.style.display = isPdf ? 'flex' : 'none'
    $tabScore.className = 'dldt-mode-tab' + (!isPdf ? ' active-score' : '')
    $tabPdf.className = 'dldt-mode-tab' + (isPdf ? ' active-pdf' : '')
    updateQueueInfoBanner()
  }

  function updateQueueInfoBanner() {
    if (!lastStatusData) return
    const d = lastStatusData
    if (dockMode === 'pdf') {
      const ps = d.pdfSummary || {}
      const watchTag = ps.autoWatchDownloads ? '👀 Tự canh Downloads' : 'Canh thủ công'
      $queueInfo.textContent = `${watchTag} · Đích: ${ps.targetSubdir || 'AUTO'}`
      if (ps.targetSubdir && $pdfTargetSelect && document.activeElement !== $pdfTargetSelect) {
        const hasOpt = Array.from($pdfTargetSelect.options).some((o) => o.value === ps.targetSubdir)
        if (hasOpt) $pdfTargetSelect.value = ps.targetSubdir
      }
      if (ps.lastAutoDownload && ps.lastAutoDownload.id !== lastSeenAutoDlId) {
        const isFirstSync = lastSeenAutoDlId === null
        lastSeenAutoDlId = ps.lastAutoDownload.id
        if (!isFirstSync) {
          const ev = ps.lastAutoDownload
          setStatus(
            `✅ <b>Tự động đổi tên & lưu:</b> <code>${ev.fileName}</code> (${ev.sizeKB} KB) → <code>${ev.targetSubdir}</code>`,
            'ok'
          )
        }
      }
    } else {
      const qNote = d.customQueue?.length ? `Ưu tiên: ${d.customQueue.length}` : `Q3 chưa chấm: ${d.richUnscoredCount}`
      $queueInfo.textContent = `${qNote} · Đã có: ${d.scoredCount}`
    }
  }

  $tabScore.addEventListener('click', () => applyDockMode('score'))
  $tabPdf.addEventListener('click', () => applyDockMode('pdf'))
  applyDockMode(dockMode)

  // Kéo thả Dock
  ;(function enableDrag() {
    const handle = dock.querySelector('#dldt-drag-handle')
    let dragging = false
    let startX = 0
    let startY = 0
    let origLeft = 0
    let origTop = 0

    handle.addEventListener('mousedown', (e) => {
      if (e.target.closest('button')) return
      dragging = true
      const rect = dock.getBoundingClientRect()
      startX = e.clientX
      startY = e.clientY
      origLeft = rect.left
      origTop = rect.top
      dock.style.right = 'auto'
      dock.style.left = `${origLeft}px`
      dock.style.top = `${origTop}px`
      e.preventDefault()
    })

    window.addEventListener('mousemove', (e) => {
      if (!dragging) return
      const nx = Math.max(8, Math.min(window.innerWidth - dock.offsetWidth - 8, origLeft + (e.clientX - startX)))
      const ny = Math.max(8, Math.min(window.innerHeight - 48, origTop + (e.clientY - startY)))
      dock.style.left = `${nx}px`
      dock.style.top = `${ny}px`
    })

    window.addEventListener('mouseup', () => {
      dragging = false
    })
  })()

  $minBtn.addEventListener('click', () => {
    dock.classList.toggle('minimized')
    $minBtn.textContent = dock.classList.contains('minimized') ? '+' : '—'
  })

  $openStudio.addEventListener('click', () => {
    window.open('http://localhost:3456', '_blank')
  })

  $tickerInput.addEventListener('input', () => {
    const val = $tickerInput.value.trim().toUpperCase()
    $loadBtn.textContent = val ? `▶ Nạp ${val}` : '▶ Nạp mã kế tiếp'
  })

  $tickerInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      handleLoadNext()
    }
  })

  // =========================================================================
  // 2. Đồng bộ trạng thái với Local Studio
  // =========================================================================
  async function refreshStatus() {
    const res = await studioApi('GET', '/api/status')
    if (!res.ok) {
      $dot.className = 'dldt-dot offline'
      $queueInfo.textContent = 'Studio chưa chạy'
      return
    }
    const d = res.data
    lastStatusData = d
    $dot.className = 'dldt-dot online'
    updateQueueInfoBanner()
    const pending = d.pendingDeploy?.length || 0
    $publishBtn.textContent = pending > 0 ? `🚀 Đẩy (${pending})` : '🚀 Đẩy Web'

    if (d.activeEventJob) {
      $eventRow.style.display = 'flex'
      const attNote = d.activeEventJob.attachmentCount > 0 ? ` +${d.activeEventJob.attachmentCount} file` : ''
      $loadEventBtn.textContent = `⚡ Nạp cập nhật ${d.activeEventJob.ticker}${attNote}`
    } else {
      $eventRow.style.display = 'none'
    }
  }

  refreshStatus()
  setInterval(refreshStatus, 3500)

  // =========================================================================
  // 3. Tìm ô nhập liệu Gemini, đính kèm file .md & điền prompt
  // =========================================================================
  function findGeminiEditor() {
    const selectors = [
      'rich-textarea .ql-editor[contenteditable="true"]',
      'div.ql-editor[contenteditable="true"]',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"][aria-label*="Gemini"]',
      'div[contenteditable="true"]',
    ]
    for (const sel of selectors) {
      const el = document.querySelector(sel)
      if (el && el.offsetParent !== null) return el
    }
    return null
  }

  function countAttachedChips() {
    return document.querySelectorAll(
      'uploader-file-preview, [data-test-id*="file"], .file-preview-card, .attachment-preview, button[aria-label*="Remove"], button[aria-label*="Xóa tệp"]'
    ).length
  }

  function base64ToFile(base64, fileName, mimeType) {
    const binStr = atob(base64)
    const bytes = new Uint8Array(binStr.length)
    for (let i = 0; i < binStr.length; i++) bytes[i] = binStr.charCodeAt(i)
    return new File([bytes], fileName, { type: mimeType || 'application/octet-stream', lastModified: Date.now() })
  }

  async function attachMultipleFilesToGemini(files) {
    if (!files || !files.length) return false
    const beforeCount = countAttachedChips()
    const editor = findGeminiEditor()

    // Chiến lược 1: Paste toàn bộ danh sách file (ngữ cảnh .md + ảnh chụp / PDF) vào ô soạn thảo Gemini
    if (editor) {
      editor.focus()
      try {
        const dt = new DataTransfer()
        for (const f of files) dt.items.add(f)
        const pasteEvt = new ClipboardEvent('paste', {
          clipboardData: dt,
          bubbles: true,
          cancelable: true,
        })
        editor.dispatchEvent(pasteEvt)
      } catch {}
    }

    await new Promise((r) => setTimeout(r, 450))
    if (countAttachedChips() > beforeCount) return true

    // Chiến lược 2: Gán trực tiếp vào <input type="file"> ẩn của Gemini
    const fileInputs = Array.from(document.querySelectorAll('input[type="file"]'))
    for (const inp of fileInputs) {
      try {
        const dt = new DataTransfer()
        for (const f of files) dt.items.add(f)
        inp.files = dt.files
        inp.dispatchEvent(new Event('change', { bubbles: true }))
        inp.dispatchEvent(new Event('input', { bubbles: true }))
        await new Promise((r) => setTimeout(r, 450))
        if (countAttachedChips() > beforeCount) return true
      } catch {}
    }

    // Chiến lược 3: Drag & Drop giả lập
    const dropTarget =
      editor?.closest('input-container, .input-area-container, main, form') || editor || document.body
    try {
      const dt = new DataTransfer()
      for (const f of files) dt.items.add(f)
      dropTarget.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true, cancelable: true }))
      dropTarget.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true }))
      dropTarget.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }))
    } catch {}

    await new Promise((r) => setTimeout(r, 450))
    return countAttachedChips() > beforeCount
  }

  async function attachFileToGemini(fileName, content) {
    const file = new File([content], fileName, { type: 'text/markdown', lastModified: Date.now() })
    return attachMultipleFilesToGemini([file])
  }

  async function handleLoadEventJob() {
    if (isBusy) return
    setButtonsDisabled(true)
    setStatus('⏳ Đang tải gói cập nhật tin mới (ngữ cảnh + ảnh/PDF)...')
    try {
      const res = await studioApi('GET', '/api/event/active')
      if (!res.ok || !res.data?.job) {
        setStatus('❌ Không có gói cập nhật nào đang chờ. Hãy đóng gói bên tab "⚡ Cập nhật tin mới" ở Studio trước.', 'err')
        refreshStatus()
        return
      }
      const job = res.data.job
      activeTicker = job.ticker
      activePrice = job.priceAtEvent
      activeEventContext = {
        slug: job.slug,
        ticker: job.ticker,
        eventType: job.eventType,
        title: job.title,
        dateIso: job.dateIso,
        sourceUrl: job.sourceUrl,
        priceAtEvent: job.priceAtEvent,
      }
      $activeTag.textContent = `⚡ ${job.ticker} (${job.priceAtEvent}k)`
      $saveBtn.textContent = `⚡ Lưu cập nhật ${job.ticker}`

      const filesToAttach = [
        new File([job.contextContent], job.contextFileName, { type: 'text/markdown', lastModified: Date.now() }),
      ]
      for (const att of job.attachments || []) {
        if (att.base64) {
          filesToAttach.push(base64ToFile(att.base64, att.name, att.mimeType))
        }
      }

      const attached = await attachMultipleFilesToGemini(filesToAttach)
      const filled = fillGeminiPrompt(job.prompt)

      if (attached && filled) {
        setStatus(
          `✅ Đã đính kèm <b>${filesToAttach.length} file</b> (${job.contextFileName}${job.attachments?.length ? ` + ${job.attachments.length} ảnh/PDF` : ''}) & điền prompt cập nhật <b>${job.ticker}</b>. Bấm <b>Enter</b> để Neon Cao tính lại điểm!`,
          'ok'
        )
      } else {
        setStatus(
          `⚠️ Đã điền prompt cập nhật <b>${job.ticker}</b>. Nếu ảnh/PDF chưa tự đính kèm, kéo file từ <code>bundles/events/</code> vào ô chat.`,
          ''
        )
      }
    } finally {
      setButtonsDisabled(false)
    }
  }

  function fillGeminiPrompt(promptText) {
    const editor = findGeminiEditor()
    if (!editor) return false
    editor.focus()

    // Xóa nội dung cũ (nếu có) và chèn văn bản mới sạch sẽ
    const selection = window.getSelection()
    const range = document.createRange()
    range.selectNodeContents(editor)
    selection.removeAllRanges()
    selection.addRange(range)

    const inserted = document.execCommand && document.execCommand('insertText', false, promptText)
    if (!inserted) {
      editor.textContent = promptText
    }
    editor.dispatchEvent(new InputEvent('input', { bubbles: true, inputType: 'insertText', data: promptText }))
    return true
  }

  async function handleLoadNext() {
    if (isBusy) return
    setButtonsDisabled(true)
    const manualSym = $tickerInput.value.trim().toUpperCase()
    setStatus(manualSym ? `⏳ Đang gom hồ sơ & lấy giá live cho <b>${manualSym}</b>...` : '⏳ Đang lấy mã kế tiếp & gom file...')

    try {
      const res = manualSym
        ? await studioApi('GET', `/api/bundle/${encodeURIComponent(manualSym)}`)
        : await studioApi('POST', '/api/queue/next', {})

      if (!res.ok) {
        setStatus(`❌ ${res.data?.error || res.error || 'Lỗi kết nối Local Studio'}`, 'err')
        return
      }

      const b = res.data
      activeTicker = b.ticker
      activePrice = b.price
      $activeTag.textContent = `${b.ticker} (${b.price ?? '?'}k)`
      $tickerInput.value = ''
      $loadBtn.textContent = '▶ Nạp mã kế tiếp'

      const attached = await attachFileToGemini(b.fileName, b.bundleContent)
      const filled = fillGeminiPrompt(b.prompt)

      if (attached && filled) {
        setStatus(
          `✅ Đã đính kèm <b>${b.fileName}</b> (${b.includedFiles.length} file, ${b.fileSizeKB} KB) & điền prompt giá <b>${b.price ?? '?'}k</b>. Bấm <b>Enter</b> để chạy!`,
          'ok'
        )
      } else if (filled) {
        setStatus(
          `⚠️ Đã điền prompt <b>${b.ticker} (${b.price ?? '?'}k)</b>. Nếu file chưa tự đính kèm, kéo <b>${b.fileName}</b> từ thư mục <code>bundles/</code> vào ô chat.`,
          ''
        )
      } else {
        try {
          await navigator.clipboard.writeText(b.prompt)
        } catch {}
        setStatus(`⚠️ Đã gom <b>${b.fileName}</b> & copy prompt vào Clipboard. Hãy dán vào ô chat Gemini.`, '')
      }
      refreshStatus()
    } finally {
      setButtonsDisabled(false)
    }
  }

  // =========================================================================
  // 4. Chuyển đổi DOM câu trả lời Gemini -> Markdown chuẩn (giữ bảng & LaTeX)
  // =========================================================================
  function nodeToMd(node, ctx = { listDepth: 0 }) {
    if (!node) return ''
    if (node.nodeType === Node.TEXT_NODE) {
      return node.nodeValue || ''
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return ''

    const tag = node.tagName.toLowerCase()
    if (
      [
        'script',
        'style',
        'button',
        'svg',
        'mat-icon',
        'model-thoughts',
        'thought-process',
        'executable-code',
        'code-execution-result',
      ].includes(tag)
    ) {
      return ''
    }

    // Bỏ qua toàn bộ khung "Quá trình suy nghĩ / Thinking" & tool code execution của Gemini Neon Cao
    const cls = typeof node.className === 'string' ? node.className.toLowerCase() : ''
    const testId = (node.getAttribute?.('data-test-id') || '').toLowerCase()
    if (
      cls.includes('thought') ||
      cls.includes('thinking') ||
      cls.includes('code-execution') ||
      testId.includes('thought') ||
      node.closest?.('model-thoughts, .thoughts-container, [data-test-id*="thought"]')
    ) {
      return ''
    }

    // KaTeX / MathJax công thức toán học
    if (node.classList?.contains('katex-display') || node.classList?.contains('math-block')) {
      const ann = node.querySelector('annotation[encoding="application/x-tex"]')
      if (ann?.textContent) return `\n$$\n${ann.textContent.trim()}\n$$\n`
    }
    if (node.classList?.contains('katex') || node.classList?.contains('math-inline')) {
      const ann = node.querySelector('annotation[encoding="application/x-tex"]')
      if (ann?.textContent) return `$${ann.textContent.trim()}$`
    }

    // Code block (loại bỏ khối code python nháp tính toán ngầm của Gemini, chỉ giữ scoring-params / json)
    if (tag === 'pre' || node.classList?.contains('code-block') || tag === 'code-block') {
      const codeEl = node.querySelector('code') || node
      const langClass = (codeEl.className || '').match(/language-([a-z0-9_-]+)/i)
      const langHeader = node.querySelector('.code-block-decoration span, .header span')?.textContent?.trim() || ''
      const lang = (langClass?.[1] || langHeader || '').replace(/[^a-z0-9_-]/gi, '').toLowerCase()
      const rawCode = (codeEl.textContent || '').trim()
      if (
        lang === 'python' ||
        lang === 'py' ||
        /^(?:#\s*|import\s+|price\s*=|shares\s*=|print\()/m.test(rawCode)
      ) {
        return ''
      }
      return `\n\`\`\`${lang}\n${rawCode}\n\`\`\`\n\n`
    }

    if (tag === 'code') {
      return `\`${(node.textContent || '').trim()}\``
    }

    // Bảng biểu -> Markdown GFM Table
    if (tag === 'table') {
      const rows = Array.from(node.querySelectorAll('tr'))
      if (!rows.length) return ''
      const mdRows = rows.map((tr) => {
        const cells = Array.from(tr.querySelectorAll('th, td')).map((cell) =>
          childrenToMd(cell, ctx).replace(/\n+/g, ' ').replace(/\|/g, '\\|').trim()
        )
        return `| ${cells.join(' | ')} |`
      })
      const colCount = Math.max(1, rows[0].querySelectorAll('th, td').length)
      const sep = `| ${Array(colCount).fill('---').join(' | ')} |`
      if (mdRows.length >= 1) {
        mdRows.splice(1, 0, sep)
      }
      return `\n${mdRows.join('\n')}\n\n`
    }

    if (tag === 'br') return '\n'
    if (tag === 'hr') return '\n---\n\n'

    const inner = childrenToMd(node, ctx)

    if (/^h[1-6]$/.test(tag)) {
      const lvl = Number(tag[1])
      return `\n${'#'.repeat(lvl)} ${inner.trim()}\n\n`
    }
    if (tag === 'strong' || tag === 'b') {
      const t = inner.trim()
      return t ? `**${t}**` : ''
    }
    if (tag === 'em' || tag === 'i') {
      const t = inner.trim()
      return t ? `*${t}*` : ''
    }
    if (tag === 'p') {
      const t = inner.trim()
      return t ? `${t}\n\n` : ''
    }
    if (tag === 'blockquote') {
      const lines = inner.trim().split('\n').map((l) => `> ${l}`)
      return `\n${lines.join('\n')}\n\n`
    }
    if (tag === 'ul' || tag === 'ol') {
      const items = Array.from(node.children).filter((c) => c.tagName?.toLowerCase() === 'li')
      const out = items
        .map((li, idx) => {
          const prefix = tag === 'ol' ? `${idx + 1}. ` : '- '
          const indent = '  '.repeat(ctx.listDepth)
          return `${indent}${prefix}${childrenToMd(li, { listDepth: ctx.listDepth + 1 }).trim()}`
        })
        .join('\n')
      return `\n${out}\n\n`
    }

    return inner
  }

  function childrenToMd(el, ctx) {
    let out = ''
    for (const child of el.childNodes) {
      out += nodeToMd(child, ctx)
    }
    return out
  }

  function extractLatestResponseMarkdown() {
    // Ưu tiên chọn đúng vùng .markdown của câu trả lời chính (loại bỏ hoàn toàn model-thoughts)
    const primary = Array.from(
      document.querySelectorAll(
        'model-response message-content .markdown, message-content .markdown, .model-response-text .markdown'
      )
    ).filter(
      (el) =>
        !el.closest('model-thoughts, .thoughts-container, [data-test-id*="thought"]') &&
        (el.textContent || '').trim().length > 200
    )

    const fallback = Array.from(document.querySelectorAll('model-response')).filter(
      (el) => (el.textContent || '').trim().length > 200
    )

    const candidates = primary.length > 0 ? primary : fallback
    if (!candidates.length) return null
    const latest = candidates[candidates.length - 1]
    const md = nodeToMd(latest)
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    return md
  }

  async function sendReportToStudio(markdown) {
    const isEventMode = Boolean(activeEventContext) || /```(?:scoring-update|scoring_update)/i.test(markdown)
    if (isEventMode) {
      const tickerHint = activeEventContext?.ticker || $tickerInput.value.trim().toUpperCase() || activeTicker || ''
      const res = await studioApi('POST', '/api/event/apply', {
        slug: activeEventContext?.slug || '',
        ticker: tickerHint,
        eventType: activeEventContext?.eventType || '',
        title: activeEventContext?.title || '',
        dateIso: activeEventContext?.dateIso || '',
        sourceRef: activeEventContext?.sourceUrl || '',
        priceAtEvent: activeEventContext?.priceAtEvent || activePrice,
        markdown,
        saveDocx: true,
      })
      if (!res.ok) {
        setStatus(`❌ ${res.data?.error || res.error || 'Lỗi áp dụng cập nhật sự kiện'}`, 'err')
        return
      }
      const d = res.data
      const ev = d.event
      const sign = ev.fundamentalDelta > 0 ? '+' : ''
      const docxBadge = d.docxStatus === 'saved' ? 'Đã nối Word Drive gốc ✅' : `Word: ${d.docxStatus}`
      activeEventContext = null
      $saveBtn.textContent = '💾 Lưu báo cáo này'
      setStatus(
        `✅ <b>Đã cập nhật ${d.ticker}:</b> ${ev.oldScoreAtSamePrice}đ → <b>${ev.newScoreAtSamePrice}đ (${sign}${ev.fundamentalDelta}đ)</b><br/>${docxBadge} · Tổng ${d.totalEvents} sự kiện`,
        'ok'
      )
      refreshStatus()
      return
    }

    const tickerHint = $tickerInput.value.trim().toUpperCase() || activeTicker || ''
    const res = await studioApi('POST', '/api/save-report', {
      markdown,
      tickerHint,
      priceHint: activePrice,
      saveDocx: true,
    })

    if (!res.ok) {
      setStatus(`❌ ${res.data?.error || res.error || 'Lỗi lưu báo cáo'}`, 'err')
      return
    }

    const d = res.data
    const verifyText = d.verified
      ? 'Khớp công thức 100% ✅'
      : d.paramsSaved
        ? `Tính lại ${d.calcScore}đ (kiểm tra trong Studio)`
        : 'Chưa đủ 7 tham số (sửa nhanh trong Studio)'
    const docxBadge = d.docxStatus === 'saved' ? 'Drive .docx OK' : `Word: ${d.docxStatus}`

    setStatus(
      `✅ Đã lưu <b>${d.ticker}</b> (<b>${d.score ?? '—'}đ</b>) · .md + ${docxBadge}<br/>${verifyText}`,
      'ok'
    )
    refreshStatus()
  }

  async function handleSaveFromDom() {
    if (isBusy) return
    setButtonsDisabled(true)
    setStatus('⏳ Đang trích xuất báo cáo & lưu .md + .docx Drive...')
    try {
      // Thử ưu tiên đọc Markdown từ nút Copy native của Gemini nếu tìm thấy, nếu không thì parse DOM trực tiếp
      const md = extractLatestResponseMarkdown()
      if (!md || md.length < 200) {
        setStatus('❌ Không tìm thấy nội dung báo cáo trên trang. Hãy đợi Gemini viết xong hoặc bấm Copy rồi bấm <b>📋 Clip</b>.', 'err')
        return
      }
      await sendReportToStudio(md)
    } finally {
      setButtonsDisabled(false)
    }
  }

  async function handleSaveFromClipboard() {
    if (isBusy) return
    setButtonsDisabled(true)
    setStatus('⏳ Đang đọc Clipboard & lưu báo cáo...')
    try {
      const md = await navigator.clipboard.readText()
      if (!md || md.length < 200) {
        setStatus('❌ Clipboard đang trống/ngắn. Bấm nút <b>Sao chép (Copy)</b> ở cuối câu trả lời Gemini trước rồi bấm <b>📋 Clip</b>.', 'err')
        return
      }
      await sendReportToStudio(md)
    } catch (e) {
      setStatus('❌ Không đọc được Clipboard: ' + (e?.message || e), 'err')
    } finally {
      setButtonsDisabled(false)
    }
  }

  function handleNewChat() {
    activeTicker = ''
    activePrice = null
    activeEventContext = null
    $activeTag.textContent = ''
    $saveBtn.textContent = '💾 Lưu báo cáo này'
    const newChatBtn =
      document.querySelector('a[href="/app"], button[aria-label*="Cuộc trò chuyện mới"], button[aria-label*="New chat"]')
    if (newChatBtn) {
      newChatBtn.click()
      setStatus('🆕 Đã mở cuộc trò chuyện mới. Bấm <b>▶ Nạp mã kế tiếp</b>!')
    } else {
      window.location.href = 'https://gemini.google.com/app'
    }
  }

  async function handlePublish() {
    if (isBusy) return
    setButtonsDisabled(true)
    setStatus('⏳ Đang đồng bộ Cloudflare R2 & đẩy code lên Vercel (10–25 giây)...')
    try {
      const res = await studioApi('POST', '/api/publish', {})
      if (!res.ok) {
        setStatus(`❌ ${res.data?.error || res.error || 'Lỗi đẩy lên web'}`, 'err')
        return
      }
      setStatus('🎉 <b>Đã đẩy lên Web thành công!</b> dulieudautu.com sẽ cập nhật sau 1–2 phút.', 'ok')
      refreshStatus()
    } finally {
      setButtonsDisabled(false)
    }
  }

  $loadBtn.addEventListener('click', handleLoadNext)
  $loadEventBtn.addEventListener('click', handleLoadEventJob)
  $saveBtn.addEventListener('click', handleSaveFromDom)
  $saveClipBtn.addEventListener('click', handleSaveFromClipboard)
  $newChatBtn.addEventListener('click', handleNewChat)
  $publishBtn.addEventListener('click', handlePublish)

  // =========================================================================
  // 5. NỐI BỔ SUNG VÀO CUỐI BÀI NGHIÊN CỨU (BÔI ĐEN / CÂU TRẢ LỜI CỤ THỂ)
  // =========================================================================
  const NON_TICKER_WORDS = new Set([
    'VND', 'USD', 'CEO', 'PDF', 'DOC', 'ALL', 'PRO', 'VIP', 'ROE', 'ROA',
    'EPS', 'NAV', 'YOY', 'QOQ', 'AGM', 'BCT', 'GDP', 'CPI', 'FED', 'FDI',
    'HOSE', 'HNX', 'OTC', 'BCTC', 'BCTN', 'SOTP', 'ROIC', 'WACC', 'CAGR',
  ])

  function extractTickerFromText(text) {
    if (!text) return ''
    // Mã cổ phiếu luôn viết IN HOA 3 ký tự (tránh bắt nhầm chữ tiếng Việt viết thường như "tốt", "giá", "mới")
    const patterns = [
      /(?:cổ phiếu|Cổ phiếu|CỔ PHIẾU|mã|Mã|chấm điểm|Chấm điểm|định giá|Định giá|phân tích(?:\s+cổ phiếu|\s+định giá)?|Phân tích(?:\s+cổ phiếu|\s+định giá)?)\s+([A-Z0-9]{3})\b/,
      /\b([A-Z0-9]{3})_(?:DATA_ALL|Q3|BN|BCTN|ChiTiet)\b/,
      /\((?:HOSE|HNX|UPCOM|UPCoM)[:\s]+([A-Z0-9]{3})\)/,
      /\b([A-Z]{3})\b(?=\s+(?:giá|V\d|v\d|điểm|diem|tụt|tăng|giảm|đạt))/,
    ]
    for (const re of patterns) {
      const m = text.match(re)
      if (m && m[1] && m[1] === m[1].toUpperCase()) {
        const cand = m[1]
        if (!NON_TICKER_WORDS.has(cand)) return cand
      }
    }
    return ''
  }

  function resolveTargetTicker(contextText = '') {
    const manual = $tickerInput.value.trim().toUpperCase()
    if (/^[A-Z0-9]{3}$/.test(manual)) return manual
    if (activeTicker && /^[A-Z0-9]{3}$/.test(activeTicker)) return activeTicker

    // Quét tiêu đề cuộc trò chuyện đang mở trong sidebar Gemini & document.title
    const activeConvEls = document.querySelectorAll(
      'a[aria-current="page"], .conversation.selected, [data-test-id="conversation"].selected, .conversation-title'
    )
    for (const el of activeConvEls) {
      const t = extractTickerFromText(el.textContent || '')
      if (t) return t
    }
    const fromTitle = extractTickerFromText(document.title || '')
    if (fromTitle) return fromTitle

    // Quét nội dung câu hỏi / đoạn trích hiện tại
    const fromCtx = extractTickerFromText(contextText)
    if (fromCtx) return fromCtx

    // Quét các tin nhắn gần nhất trong cuộc chat
    const queries = Array.from(document.querySelectorAll('user-query, .user-query-container'))
    for (let i = queries.length - 1; i >= Math.max(0, queries.length - 4); i--) {
      const t = extractTickerFromText(queries[i].textContent || '')
      if (t) return t
    }
    return ''
  }

  /**
   * Tìm câu hỏi của người dùng ngay phía trên một khối model-response (hoặc 1 node bên trong nó)
   */
  function findQuestionForNode(node) {
    const respEl = node?.nodeType === Node.ELEMENT_NODE
      ? node.closest?.('model-response, response-container')
      : node?.parentElement?.closest?.('model-response, response-container')

    if (respEl) {
      // Tìm trong cùng turn container trước
      const turn = respEl.closest('.conversation-container, [data-turn-id], .turn-container')
      if (turn) {
        const q = turn.querySelector('user-query, .query-text, [data-test-id="user-query"]')
        if (q?.textContent?.trim()) return q.textContent.trim().slice(0, 300)
      }
      // Hoặc tìm user-query gần nhất đứng trước trong DOM
      const allTurns = Array.from(document.querySelectorAll('user-query, model-response'))
      const idx = allTurns.indexOf(respEl)
      for (let i = idx - 1; i >= 0; i--) {
        if (allTurns[i].tagName.toLowerCase() === 'user-query') {
          const txt = (allTurns[i].textContent || '').trim()
          if (txt) return txt.slice(0, 300)
        }
      }
    }

    const allQueries = Array.from(document.querySelectorAll('user-query'))
    if (allQueries.length) {
      return (allQueries[allQueries.length - 1].textContent || '').trim().slice(0, 300)
    }
    return ''
  }

  /**
   * Chuyển vùng bôi đen (Range) thành Markdown chuẩn (giữ nguyên bảng biểu, in đậm, gạch đầu dòng, LaTeX)
   */
  function selectionRangeToMarkdown(range) {
    if (!range || range.collapsed) return ''
    const frag = range.cloneContents()
    const wrapper = document.createElement('div')
    wrapper.appendChild(frag)

    // Nếu người dùng bôi đen 1 phần bảng (chỉ có <tr> hoặc <td> mà không kèm <table>), tự bọc <table> lại
    const hasTopTr = Array.from(wrapper.children).some((c) => ['tr', 'tbody', 'thead'].includes(c.tagName?.toLowerCase()))
    if (hasTopTr) {
      const tbl = document.createElement('table')
      while (wrapper.firstChild) tbl.appendChild(wrapper.firstChild)
      wrapper.appendChild(tbl)
    }

    const md = nodeToMd(wrapper)
      .replace(/\n{3,}/g, '\n\n')
      .trim()
    return md || (range.toString() || '').trim()
  }

  // Nút nổi mini tự hiện cạnh vùng bôi đen
  const selPopover = document.createElement('button')
  selPopover.id = 'dldt-sel-popover'
  selPopover.type = 'button'
  selPopover.textContent = '➕ Nối vào bài'
  document.body.appendChild(selPopover)

  let cachedSelection = null // { markdown, question, ticker }

  function hideSelectionPopover() {
    selPopover.style.display = 'none'
    cachedSelection = null
    $appendBtn.classList.remove('selection-active')
    $appendBtn.textContent = '➕ Nối vào bài'
  }

  function refreshSelectionState() {
    const sel = window.getSelection()
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      hideSelectionPopover()
      return
    }
    const text = sel.toString().trim()
    if (text.length < 15) {
      hideSelectionPopover()
      return
    }

    const range = sel.getRangeAt(0)
    const anchorEl =
      range.commonAncestorContainer.nodeType === Node.ELEMENT_NODE
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement

    // Bỏ qua nếu đang bôi đen bên trong hộp Scoring Studio hoặc ô nhập liệu
    if (!anchorEl || anchorEl.closest('#dldt-gemini-dock, #dldt-sel-popover, rich-textarea, input, textarea')) {
      hideSelectionPopover()
      return
    }

    const md = selectionRangeToMarkdown(range)
    if (!md || md.length < 15) {
      hideSelectionPopover()
      return
    }

    const question = findQuestionForNode(anchorEl)
    const guessedTicker = resolveTargetTicker(`${question}\n${md.slice(0, 600)}`)
    cachedSelection = { markdown: md, question, ticker: guessedTicker }

    // Đổi trạng thái nút trong hộp Studio
    $appendBtn.classList.add('selection-active')
    $appendBtn.textContent = guessedTicker ? `✂️ Nối phần bôi đen (${guessedTicker})` : '✂️ Nối phần bôi đen'

    // Đặt vị trí nút nổi mini ngay phía trên vùng bôi đen
    const rect = range.getBoundingClientRect()
    if (rect.width > 0 || rect.height > 0) {
      selPopover.textContent = guessedTicker ? `➕ Nối vào ${guessedTicker}` : '➕ Nối đoạn bôi đen'
      selPopover.style.display = 'inline-flex'
      const popW = selPopover.offsetWidth || 140
      const left = Math.max(12, Math.min(window.innerWidth - popW - 12, rect.left + rect.width / 2 - popW / 2))
      const top = Math.max(10, rect.top > 48 ? rect.top - 38 : rect.bottom + 8)
      selPopover.style.left = `${left}px`
      selPopover.style.top = `${top}px`
    }
  }

  let selDebounce = null
  document.addEventListener('mouseup', () => {
    clearTimeout(selDebounce)
    selDebounce = setTimeout(refreshSelectionState, 60)
  })
  document.addEventListener('keyup', (e) => {
    if (e.shiftKey) {
      clearTimeout(selDebounce)
      selDebounce = setTimeout(refreshSelectionState, 80)
    }
  })
  document.addEventListener('mousedown', (e) => {
    if (!e.target.closest?.('#dldt-sel-popover, #dldt-append-btn')) {
      selPopover.style.display = 'none'
    }
  })

  async function executeAppendSection({ markdown, question, tickerHint, mode }) {
    if (isBusy) return
    const ticker = tickerHint || resolveTargetTicker(`${question}\n${markdown.slice(0, 600)}`)
    if (!ticker) {
      setStatus(
        '⚠️ Chưa tự nhận diện được mã CK 3 ký tự. Hãy gõ mã (VD: <b>DRI</b>) vào ô <b>Auto</b> trên hộp Studio rồi bấm lại!',
        'err'
      )
      $tickerInput.focus()
      return
    }

    setButtonsDisabled(true)
    setStatus(`⏳ Đang nối vào cuối hồ sơ <b>${ticker}</b> (.md + Word Drive)...`)
    try {
      const res = await studioApi('POST', '/api/append-section', {
        ticker,
        markdown,
        question,
        mode,
        saveDocx: true,
      })

      if (!res.ok) {
        setStatus(`❌ ${res.data?.error || res.error || 'Lỗi nối nội dung'}`, 'err')
        return
      }

      const d = res.data
      if (d.duplicate) {
        setStatus(`ℹ️ ${d.message}`, '')
      } else {
        const kb = (d.addedChars / 1024).toFixed(1)
        const docxTxt = d.docxStatus === 'saved' ? `<b>${d.filename}</b> (Drive OK)` : `Word: ${d.docxStatus}`
        setStatus(
          `✅ <b>Đã nối ${mode === 'selection' ? 'đoạn bôi đen' : 'câu trả lời'}</b> (+${kb} KB) vào cuối ${docxTxt} · Mục bổ sung #${d.appendCount}`,
          'ok'
        )
      }
      window.getSelection()?.removeAllRanges()
      hideSelectionPopover()
      refreshStatus()
    } finally {
      setButtonsDisabled(false)
    }
  }

  // Click nút nổi ngay cạnh đoạn bôi đen (mousedown preventDefault để KHÔNG làm mất vùng chọn!)
  selPopover.addEventListener('mousedown', (e) => e.preventDefault())
  selPopover.addEventListener('click', () => {
    if (!cachedSelection) return
    executeAppendSection({
      markdown: cachedSelection.markdown,
      question: cachedSelection.question,
      tickerHint: cachedSelection.ticker,
      mode: 'selection',
    })
  })

  // Click nút thông minh trong hộp Studio (tự ưu tiên đoạn đang bôi đen; nếu không bôi đen thì nối câu mới nhất)
  $appendBtn.addEventListener('mousedown', (e) => e.preventDefault())
  $appendBtn.addEventListener('click', () => {
    if (cachedSelection && cachedSelection.markdown.length >= 15) {
      executeAppendSection({
        markdown: cachedSelection.markdown,
        question: cachedSelection.question,
        tickerHint: cachedSelection.ticker,
        mode: 'selection',
      })
      return
    }

    const md = extractLatestResponseMarkdown()
    if (!md || md.length < 30) {
      setStatus('❌ Chưa thấy nội dung câu trả lời để nối. Hãy bôi đen đoạn cần lưu hoặc đợi Gemini viết xong.', 'err')
      return
    }
    const responses = Array.from(document.querySelectorAll('model-response'))
    const lastResp = responses[responses.length - 1]
    const question = findQuestionForNode(lastResp)
    executeAppendSection({
      markdown: md,
      question,
      tickerHint: resolveTargetTicker(`${question}\n${md.slice(0, 600)}`),
      mode: 'message',
    })
  })

  // Gắn nút nhỏ "➕ Nối câu này" ngay dưới từng câu trả lời Gemini trong cuộc chat
  function injectPerMessageAppendButtons() {
    const responses = document.querySelectorAll('model-response')
    responses.forEach((resp) => {
      if (resp.dataset.dldtAppendBound === '1') return
      const mdEl = resp.querySelector('message-content .markdown, .markdown')
      if (!mdEl || (mdEl.textContent || '').trim().length < 80) return
      resp.dataset.dldtAppendBound = '1'

      const bar = document.createElement('div')
      bar.className = 'dldt-msg-append-bar'
      const btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'dldt-msg-append-btn'
      btn.textContent = '➕ Nối câu trả lời này vào hồ sơ'
      btn.addEventListener('click', async () => {
        const md = nodeToMd(mdEl).replace(/\n{3,}/g, '\n\n').trim()
        if (!md || md.length < 30) return
        const question = findQuestionForNode(resp)
        const tickerHint = resolveTargetTicker(`${question}\n${md.slice(0, 600)}`)
        btn.disabled = true
        const oldTxt = btn.textContent
        btn.textContent = '⏳ Đang nối...'
        try {
          await executeAppendSection({ markdown: md, question, tickerHint, mode: 'message' })
          btn.textContent = '✅ Đã nối vào hồ sơ'
          setTimeout(() => {
            btn.textContent = oldTxt
            btn.disabled = false
          }, 2500)
        } catch {
          btn.textContent = oldTxt
          btn.disabled = false
        }
      })
      bar.appendChild(btn)
      mdEl.parentElement?.appendChild(bar)
    })
  }

  let obsTimer = null
  const chatObserver = new MutationObserver(() => {
    clearTimeout(obsTimer)
    obsTimer = setTimeout(injectPerMessageAppendButtons, 600)
  })
  chatObserver.observe(document.body, { childList: true, subtree: true })
  setTimeout(injectPerMessageAppendButtons, 1200)

  // =========================================================================
  // 6. CHẾ ĐỘ BÓC TÁCH PDF BCTC / BCTN -> MARKDOWN (2 NÚT DÁN LỆNH + TỰ BẮT DOWNLOADS)
  // =========================================================================
  const BUILTIN_PDF_PROMPTS = {
    bctc: [
      'Hãy giúp tôi chuyển đổi đợt Báo cáo tài chính (PDF) tiếp theo sang định dạng Markdown (.md).',
      '- Dùng `read_file` đọc trực tiếp các trang BCTC (Báo cáo tình hình tài chính, Báo cáo KQKD, Báo cáo LCTT, Thuyết minh chi tiết).',
      '- Bảo toàn 100% tính chính xác của các con số, mã số, cột thuyết minh, số cuối kỳ/đầu năm, kỳ này/kỳ trước. Giữ nguyên 100% nội dung các chú thích chân trang, ghi chú đánh dấu sao (*), dấu (**) ..... Định dạng bảng chuẩn.',
      '- Lược bỏ phần chữ lý thuyết về chính sách kế toán áp dụng (Mục "Chuẩn mực và chính sách kế toán áp dụng") để tiết kiệm dung lượng, chỉ giữ lại tiêu đề tóm lược.',
      '- NỐI THÊM PHẦN GIẢI TRÌNH: Nếu mã cổ phiếu có file PDF giải trình kèm theo, dùng `read_file` đọc và nối thêm một mục riêng ở cuối file Markdown nói về lí do thay đổi doanh thu, lợi nhuận.',
    ].join('\n'),
    bctn: [
      'Hãy giúp tôi chuyển đổi 01 Báo cáo thường niên (PDF) tiếp theo sang định dạng Markdown (.md) để làm cơ sở dữ liệu phân tích chuyên sâu cổ phiếu',
      '',
      '1. ĐỌC CUỐN CHIẾU THEO CỤM TRANG: Không đọc toàn bộ file trong 1 lần. Hãy gọi `read_file` theo từng cụm 10–12 trang cho đến hết Mục V (Quản trị công ty).',
      '',
      '2. NGẮT ĐỌC SỚM: BỎ QUA toàn bộ phần *Báo cáo tài chính kiểm toán*. Dừng gọi `read_file` ngay khi chạm đến trang bắt đầu phần Báo cáo tài chính.',
      '',
      '3. XỬ LÝ SONG NGỮ: Nếu báo cáo trình bày song ngữ Việt - Anh, CHỈ trích xuất đầy đủ phần tiếng Việt (chỉ giữ tên tiếng Anh của cổ đông/đối tác nước ngoài và thuật ngữ kỹ thuật đi kèm), bỏ qua đoạn dịch tiếng Anh để tiết kiệm bộ nhớ.',
      '',
      'YÊU CẦU BẢO TOÀN DỮ LIỆU (Bảo toàn 100% dữ liệu chi tiết):',
      '',
      'Chuyển đổi đầy đủ 100% nội dung từ trang đầu đến hết phần Quản trị công ty. Bảo toàn 100% dữ liệu chi tiết, KHÔNG viết lướt các đoạn giải trình và phải trích xuất đầy đủ, trình bày toàn bộ số liệu dạng bảng bằng Markdown Table chuẩn, giữ nguyên đơn vị tính và số lẻ chính xác như bản gốc.',
    ].join('\n'),
  }

  async function handlePastePdfPrompt(type) {
    let promptText = BUILTIN_PDF_PROMPTS[type] || BUILTIN_PDF_PROMPTS.bctc
    // Đồng bộ prompt mới nhất từ server nếu server đang mở
    try {
      const res = await studioApi('GET', '/api/pdf/prompts')
      if (res.ok && res.data?.prompts?.[type]) {
        promptText = res.data.prompts[type]
      }
    } catch {}

    const ok = fillGeminiPrompt(promptText)
    if (ok) {
      setStatus(
        `✅ Đã dán lệnh <b>${type === 'bctn' ? 'Báo cáo Thường niên (BCTN)' : 'Báo cáo Tài chính (BCTC)'}</b>! Kéo file PDF vào rồi bấm <b>Enter</b>. Khi xong chỉ cần bấm <b>Xuất/Tải xuống</b> — Studio sẽ tự đổi tên & cất đúng thư mục!`,
        'ok'
      )
    } else {
      try {
        await navigator.clipboard.writeText(promptText)
      } catch {}
      setStatus('📋 Đã copy câu lệnh vào Clipboard — bấm Ctrl+V vào ô chat Gemini.', '')
    }
  }

  $pdfTargetSelect.addEventListener('change', async () => {
    const val = $pdfTargetSelect.value
    await studioApi('POST', '/api/pdf/config', { targetSubdir: val })
    setStatus(
      val === 'AUTO'
        ? '🎯 Đã bật chế độ <b>Tự nhận diện thư mục đích</b> (BCTC Q3 / BCTC 2025 / BCTN / Bán niên...).'
        : `📂 Mọi file tải về sẽ được lưu cố định vào thư mục <code>${val}</code>.`,
      'ok'
    )
    refreshStatus()
  })

  async function handleGrabLatestDownload() {
    if (isBusy) return
    setButtonsDisabled(true)
    setStatus('⏳ Đang tìm file .md mới tải trong Downloads, đổi tên chuẩn & lưu...')
    try {
      const ticker = $pdfTickerInput.value.trim().toUpperCase()
      const targetSubdir = $pdfTargetSelect.value || 'AUTO'
      const res = await studioApi('POST', '/api/pdf/grab-download', { ticker, targetSubdir })
      if (!res.ok) {
        setStatus(`❌ ${res.data?.error || res.error || 'Chưa thấy file tải về trong Downloads'}`, 'err')
        return
      }
      const d = res.data
      lastSeenAutoDlId = d.id
      $pdfTickerInput.value = ''
      setStatus(
        `✅ <b>Đã đổi tên & lưu:</b> <code>${d.fileName}</code> (${d.sizeKB} KB) → <code>ket_qua_trich_xuat\\${d.targetSubdir}</code>`,
        'ok'
      )
      refreshStatus()
    } finally {
      setButtonsDisabled(false)
    }
  }

  async function handleSavePdfFromClip() {
    if (isBusy) return
    setButtonsDisabled(true)
    setStatus('⏳ Đang đọc Clipboard từ Canvas & lưu file .md...')
    try {
      const md = await navigator.clipboard.readText()
      if (!md || md.length < 100) {
        setStatus('❌ Clipboard đang trống/ngắn. Bấm nút <b>Sao chép (Copy)</b> trên Canvas trước rồi bấm <b>📋 Clip</b>!', 'err')
        return
      }
      const ticker = $pdfTickerInput.value.trim().toUpperCase() || resolveTargetTicker(md.slice(0, 1200))
      const targetSubdir = $pdfTargetSelect.value === 'AUTO' ? '' : $pdfTargetSelect.value
      const res = await studioApi('POST', '/api/pdf/save-md', {
        ticker,
        targetSubdir,
        markdown: md,
        moveToDone: false,
      })
      if (!res.ok) {
        setStatus(`❌ ${res.data?.error || res.error || 'Lỗi lưu file Markdown'}`, 'err')
        return
      }
      const d = res.data
      $pdfTickerInput.value = ''
      setStatus(`✅ <b>Đã lưu ${d.fileName}</b> (${d.sizeKB} KB) → <code>${d.targetSubdir}</code>`, 'ok')
      refreshStatus()
    } catch (e) {
      setStatus('❌ Không đọc được Clipboard: ' + (e?.message || e), 'err')
    } finally {
      setButtonsDisabled(false)
    }
  }

  $pasteBctcBtn.addEventListener('click', () => handlePastePdfPrompt('bctc'))
  $pasteBctnBtn.addEventListener('click', () => handlePastePdfPrompt('bctn'))
  $pdfGrabDlBtn.addEventListener('click', handleGrabLatestDownload)
  $pdfClipBtn.addEventListener('click', handleSavePdfFromClip)
  $pdfNewChatBtn.addEventListener('click', () => {
    $pdfTickerInput.value = ''
    handleNewChat()
  })
  $pdfOpenStudioBtn.addEventListener('click', () => window.open('http://localhost:3456', '_blank'))
})()
