'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import Link from 'next/link'
import { SiteHeader } from '@/components/site-header'
import { AuthModal } from '@/components/auth/AuthModal'
import { useAuth } from '@/lib/use-auth'
import {
  Sparkles,
  Copy,
  Check,
  ExternalLink,
  Bot,
  Zap,
  ShieldCheck,
  HelpCircle,
  TrendingUp,
  Layers,
  MessageSquare,
  Info,
  Lock,
  ChevronDown,
  ChevronUp,
  RefreshCw,
  FileText,
  CheckCircle2,
  Cpu,
  ArrowLeft,
  Home,
  ChevronRight,
  Crown,
  Terminal,
  Activity,
  LogIn,
  Search,
} from 'lucide-react'

type Platform = 'gemini' | 'claude' | 'chatgpt' | 'grok' | 'ide'
type PromptCategory = 'all' | 'bctc' | 'vip_scoring' | 'macro' | 'sector'

interface McpUsageData {
  isLoggedIn: boolean
  email: string | null
  isVip: boolean
  isAdmin: boolean
  dailyLimit: number
  dailyUsed: number
  dailyRemaining: number
  tickerLimit: number
  tickersUsed: number
  tickers: string[]
  dateVn?: string
}

const CONNECT_INFO = {
  name: 'dulieudautu.com',
  url: 'https://www.dulieudautu.com/mcp',
  auth: 'OAuth 2.1 (RFC 7636 PKCE S256)',
  scope:
    '16 năm BCTC, Thuyết minh, BCTN, ĐHĐCĐ, 52 Hàng hóa, Khối ngoại 3 sàn, Định giá 19 ngành ICB, XNK Hải quan, Vĩ mô & RNAV',
}

const QUICK_TICKERS = ['MWG', 'HPG', 'FPT', 'VHC', 'GMD', 'MBB', 'REE', 'KBC']

const MCP_TOOLS = [
  {
    name: 'tra_cuu_ho_so_tai_chinh',
    title: 'Tra cứu & Tự động Đính kèm Toàn bộ Hồ sơ Cổ phiếu',
    desc: 'Công cụ chính chỉ cần gọi 1 lần duy nhất sẽ trả về đầy đủ: Thị giá, P/E thực tế sau Quỹ KTPL, P/B, ROE, RNAV, Thuyết minh BCTC, BCTN 2025/2026, Tài liệu ĐHĐCĐ AGM 2026, Nghiên cứu AI, 10 tin Công bố thông tin, Giao dịch nội bộ, Dòng tiền Quỹ mở và dữ liệu đặc thù ngành (Cảng biển, XNK, Điện, Thủy sản). Hỗ trợ lọc riêng theo BCTC / BCTN / AGM / AI_RESEARCH.',
    badge: 'All-in-One · Ưu tiên số 1',
    vipOnly: false,
  },
  {
    name: 'so_sanh_co_phieu',
    title: 'So sánh Đối đầu Cổ phiếu (Peer Comparison)',
    desc: 'Đối chiếu trực tiếp từ 2 đến 5 mã cổ phiếu (cùng ngành hoặc khác ngành): Định giá P/E & P/B, EPS, BVPS, Khả năng sinh lời (ROE, ROA, Biên LN gộp/ròng), Đòn bẩy nợ vay & Tiền mặt, Cổ tức tiền mặt, Tỷ lệ trích Quỹ KTPL và Điểm AI 360.',
    badge: 'Peer Benchmarking',
    vipOnly: false,
  },
  {
    name: 'du_lieu_thi_truong_va_vi_mo',
    title: 'Dữ liệu Toàn ngành, Khối ngoại, Định giá ICB, Vĩ mô & 52 Hàng hóa',
    desc: 'Tra cứu dữ liệu toàn cảnh thị trường & vĩ mô mới nhất: 52 Hàng hóa Thế giới & Trong nước (Năng lượng, Thép/HRC, Phân bón Urea/NaOH, Dệt may Sợi Cotton/PTA, Nông sản, Cước tàu BDI/WCI), Dòng tiền Khối ngoại 3 sàn & Thanh khoản VN-Index, Định giá & KQKD 19 Ngành ICB, Cảng biển, XNK Hải quan TCHQ, 70+ Quỹ mở, Ngành Điện, Thủy sản và 17 chỉ tiêu Vĩ mô VN.',
    badge: 'Macro, Foreign Flow & 52 Commodities',
    vipOnly: false,
  },
  {
    name: 'cham_diem_co_phieu',
    title: 'Chấm điểm & Xếp hạng Cổ phiếu Theo Thị giá Thực',
    desc: 'Tra kho nghiên cứu đã chấm sẵn của dulieudautu.com (hỗ trợ 1–5 mã cùng lúc) và tự động tính lại điểm động theo thị giá hôm nay, kèm Giá mục tiêu 5 năm, Vùng giá mua tối đa (150đ / 200đ), bảng nhạy G-Score và mô phỏng lãi kép 100 triệu đồng.',
    badge: 'VIP · Dynamic Scoring',
    vipOnly: true,
  },
  {
    name: 'tinh_diem_dinh_gia',
    title: 'Hộp đen Chấm điểm Định giá Độc quyền (3 Động cơ Lãi kép)',
    desc: 'Động cơ tính điểm định giá độc quyền chạy trên máy chủ cho các mã chưa có trong kho chấm sẵn hoặc khi cần giả định lại: AI bóc tách LNST lõi sau Quỹ KTPL, cổ tức tiền mặt 5 năm, tiền mặt ròng, tài sản ngoài lõi và SOTP/RNAV để máy chủ trả về Điểm Xếp Hạng & Giá mục tiêu 150đ / 200đ.',
    badge: 'VIP · Black-Box Engine',
    vipOnly: true,
  },
]

interface SamplePromptDef {
  id: string
  title: string
  category: Exclude<PromptCategory, 'all'>
  vipOnly?: boolean
  usesTicker?: boolean
  buildPrompt: (ticker: string) => string
}

const SAMPLE_PROMPTS: SamplePromptDef[] = [
  {
    id: 'cfo-quality',
    title: 'Soi chất lượng LNST & dòng tiền CFO',
    category: 'bctc',
    usesTicker: true,
    buildPrompt: (t) =>
      `Soi chất lượng lợi nhuận và dòng tiền kinh doanh CFO của ${t} trong 4 năm gần nhất. Tiền có thực về tài khoản không?`,
  },
  {
    id: 'bctn-strategy',
    title: 'Bóc tách chiến lược & dự án mới từ BCTN',
    category: 'bctc',
    usesTicker: true,
    buildPrompt: (t) =>
      `Bóc tách chiến lược dài hạn, kế hoạch đầu tư dự án mới và định hướng phát triển bền vững trong Báo Cáo Thường Niên của ${t}.`,
  },
  {
    id: 'debt-interest',
    title: 'Soi nợ vay và áp lực lãi vay',
    category: 'bctc',
    usesTicker: true,
    buildPrompt: (t) =>
      `Bóc tách cơ cấu nợ vay ngắn hạn, dài hạn và chi phí lãi vay của ${t}. Đánh giá sức khỏe tài chính hiện tại.`,
  },
  {
    id: 'ktpl-governance',
    title: 'Kiểm tra tỷ lệ trích Quỹ KTPL & ĐHĐCĐ',
    category: 'bctc',
    usesTicker: true,
    buildPrompt: (t) =>
      `Kiểm tra tỷ lệ trích Quỹ khen thưởng phúc lợi (KTPL), kế hoạch ĐHĐCĐ và đánh giá mức độ minh bạch với cổ đông nhỏ lẻ của ${t}.`,
  },
  {
    id: 'div-insider',
    title: 'Tra cứu cổ tức & giao dịch nội bộ',
    category: 'bctc',
    usesTicker: true,
    buildPrompt: (t) =>
      `Tra cứu lịch chia cổ tức, công bố thông tin mới nhất và các giao dịch mua bán của lãnh đạo/cổ đông lớn mã ${t} gần đây.`,
  },
  {
    id: 'vip-score-live',
    title: 'Chấm điểm & xếp hạng định giá theo thị giá hôm nay',
    category: 'vip_scoring',
    vipOnly: true,
    usesTicker: true,
    buildPrompt: (t) =>
      `Chấm điểm định giá, giá mục tiêu 5 năm và vùng giá mua 150đ/200đ cho mã ${t} (so sánh thêm với HPG và FPT) theo thị giá hôm nay.`,
  },
  {
    id: 'vip-rnav-blackbox',
    title: 'Bóc tách tài sản ngầm & tự chạy Hộp đen định giá',
    category: 'vip_scoring',
    vipOnly: true,
    usesTicker: true,
    buildPrompt: (t) =>
      `Đọc hồ sơ tài chính của ${t}, bóc tách tiền mặt ròng, tài sản ngầm / dự án dở dang rồi chạy công cụ tinh_diem_dinh_gia để tính điểm xếp hạng và mô phỏng 100 triệu trong 5 năm.`,
  },
  {
    id: 'peer-compare',
    title: 'So sánh đối đầu nhóm Thép (HPG vs HSG vs NKG)',
    category: 'sector',
    buildPrompt: () =>
      'So sánh đối đầu toàn diện 3 mã thép HPG, HSG và NKG: Biên lãi gộp, áp lực nợ vay, ROE và định giá P/E, P/B hiện tại.',
  },
  {
    id: 'macro-commodities',
    title: '52 Hàng hóa, Khối ngoại 3 sàn & Định giá ngành ICB',
    category: 'macro',
    buildPrompt: () =>
      'Cập nhật dòng tiền khối ngoại 3 sàn hôm nay, giá các hàng hóa tác động đến nhóm Dệt may & Thép (Sợi Cotton, PTA, HRC, Than cốc) và định giá P/E, P/B ngành Ngân hàng so với trung vị 5 năm.',
  },
  {
    id: 'customs-port',
    title: 'Bóc tách số liệu XNK Hải quan & Cảng biển',
    category: 'sector',
    buildPrompt: () =>
      'Bóc tách tình hình xuất khẩu thủy sản của VHC, cán cân xuất nhập khẩu mới nhất từ Tổng cục Hải quan và sản lượng DWT 12 tháng gần nhất của GMD.',
  },
]

const PROMPT_CATEGORIES: Array<{ id: PromptCategory; label: string }> = [
  { id: 'all', label: 'Tất cả (10)' },
  { id: 'bctc', label: 'BCTC & Dòng tiền' },
  { id: 'vip_scoring', label: 'Chấm điểm VIP' },
  { id: 'macro', label: 'Vĩ mô & Hàng hóa' },
  { id: 'sector', label: 'Ngành & Hải quan' },
]

const FAQ_ITEMS = [
  {
    q: 'Hạn mức tra cứu MCP là bao nhiêu? Làm sao để biết khi nào hết hạn mức?',
    a: 'Tài khoản thành viên miễn phí được tặng 5 câu hỏi trải nghiệm mỗi ngày (tối đa 3 mã cổ phiếu khác nhau/ngày, reset lúc 00:00 giờ Việt Nam). Hội viên VIP được nâng lên 45 câu hỏi/ngày (tối đa 15 mã cổ phiếu khác nhau/ngày) và mở khóa thêm 2 công cụ Chấm điểm Định giá độc quyền. Trong mỗi câu trả lời của AI (và ngay trên thẻ Trạng thái ở đầu trang này) đều hiển thị số lượt còn lại. Đặc biệt, nếu tài khoản miễn phí lỡ gọi công cụ chấm điểm VIP sẽ không bị trừ lượt dùng thử.',
  },
  {
    q: 'Chi phí sử dụng MCP là bao nhiêu? Có tốn phí chủ web không?',
    a: 'Chi phí là 0đ đối với máy chủ của dulieudautu.com cho 5 lượt/ngày miễn phí (hoặc theo gói Hội viên VIP từ 74.000đ/tháng nếu cần 45 lượt/ngày và chấm điểm AI). Toàn bộ quá trình suy luận AI được xử lý trực tiếp trên tài khoản Claude, ChatGPT, Gemini hoặc Grok của bạn.',
  },
  {
    q: 'Giao thức MCP (Model Context Protocol) là gì?',
    a: 'MCP là tiêu chuẩn kết nối mở do Anthropic khởi xướng (và được Google, OpenAI, xAI, Microsoft áp dụng), cho phép các mô hình AI lớn truy xuất an toàn dữ liệu chuyên sâu theo thời gian thực từ máy chủ bên ngoài mà không cần bạn phải tải file hay sao chép thủ công.',
  },
  {
    q: 'Dữ liệu và tài khoản của tôi có an toàn không?',
    a: 'Hoàn toàn an toàn. Kết nối sử dụng chuẩn OAuth 2.1 PKCE (RFC 7636 S256) kết hợp danh sách tên miền AI tin cậy (strict redirect URI whitelist). Mô hình AI chỉ có quyền ĐỌC (Read-Only) dữ liệu tài chính công khai khi bạn trực tiếp đặt câu hỏi.',
  },
  {
    q: 'Tôi phải làm gì nếu Claude báo "This connector has no tools available"?',
    a: 'Tại trang connector trong Cài đặt của Claude, hãy bấm vào nút ba chấm (⋯) cạnh chữ Disconnect, sau đó chọn "Refresh tools list" và đợi 3–5 giây để Claude đồng bộ lại danh sách 5 công cụ phân tích.',
  },
  {
    q: 'ChatGPT gói Team/Enterprise không thấy nút "Add custom MCP server"?',
    a: 'Với tài khoản ChatGPT Team hoặc Enterprise, quản trị viên (Admin) của không gian làm việc cần vào Workspace Settings ➔ Security/Data Controls để bật quyền "Allow custom MCP plugins" cho các thành viên.',
  },
]

export default function KetNoiMcpPage() {
  const { user, isLoggedIn, isVip, loading: authLoading } = useAuth()
  const [platform, setPlatform] = useState<Platform>('gemini')
  const [copiedItem, setCopiedItem] = useState<string | null>(null)
  const [expandedFaq, setExpandedFaq] = useState<number | null>(null)
  const [mounted, setMounted] = useState(false)
  const [authModalOpen, setAuthModalOpen] = useState(false)

  // Live health & usage states
  const [serverStatus, setServerStatus] = useState<'checking' | 'online' | 'degraded'>('checking')
  const [usage, setUsage] = useState<McpUsageData | null>(null)
  const [usageLoading, setUsageLoading] = useState(false)

  // Interactive prompt builder states
  const [selectedTicker, setSelectedTicker] = useState('MWG')
  const [customTickerInput, setCustomTickerInput] = useState('')
  const [promptCategory, setPromptCategory] = useState<PromptCategory>('all')
  const [geminiPrefix, setGeminiPrefix] = useState(true)

  const copyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setMounted(true)
    return () => {
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
    }
  }, [])

  // Tự đồng bộ toggle @dulieudautu.com khi chuyển qua lại tab Gemini
  useEffect(() => {
    setGeminiPrefix(platform === 'gemini')
  }, [platform])

  // Ping OAuth discovery metadata để kiểm tra trạng thái sống thực tế của MCP Server
  useEffect(() => {
    let active = true
    fetch('/.well-known/oauth-authorization-server', { cache: 'no-store' })
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active) return
        if (data?.authorization_endpoint && data?.token_endpoint) {
          setServerStatus('online')
        } else {
          setServerStatus('degraded')
        }
      })
      .catch(() => {
        if (active) setServerStatus('degraded')
      })
    return () => {
      active = false
    }
  }, [])

  const fetchUsage = useCallback(async () => {
    setUsageLoading(true)
    try {
      const res = await fetch('/api/mcp/usage', { cache: 'no-store' })
      if (res.ok) {
        const data = (await res.json()) as McpUsageData
        setUsage(data)
      }
    } catch {
      // Giữ trạng thái hiện tại
    } finally {
      setUsageLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!authLoading) {
      fetchUsage()
    }
  }, [authLoading, isLoggedIn, isVip, user?.id, fetchUsage])

  const serverUrl =
    mounted &&
    typeof window !== 'undefined' &&
    (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')
      ? `${window.location.origin}/mcp`
      : 'https://www.dulieudautu.com/mcp'

  const copyText = useCallback((text: string, label: string) => {
    const finish = () => {
      setCopiedItem(label)
      if (copyTimerRef.current) clearTimeout(copyTimerRef.current)
      copyTimerRef.current = setTimeout(() => setCopiedItem(null), 2000)
    }

    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(text)
        .then(finish)
        .catch(() => {
          try {
            const ta = document.createElement('textarea')
            ta.value = text
            ta.style.position = 'fixed'
            ta.style.opacity = '0'
            document.body.appendChild(ta)
            ta.focus()
            ta.select()
            document.execCommand('copy')
            document.body.removeChild(ta)
            finish()
          } catch {}
        })
    } else {
      try {
        const ta = document.createElement('textarea')
        ta.value = text
        ta.style.position = 'fixed'
        ta.style.opacity = '0'
        document.body.appendChild(ta)
        ta.focus()
        ta.select()
        document.execCommand('copy')
        document.body.removeChild(ta)
        finish()
      } catch {}
    }
  }, [])

  const effectiveTicker =
    customTickerInput.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5) || selectedTicker

  const filteredPrompts = SAMPLE_PROMPTS.filter(
    (p) => promptCategory === 'all' || p.category === promptCategory
  )

  const effectiveIsVip = usage?.isVip ?? isVip
  const effectiveIsAdmin = usage?.isAdmin ?? false
  const dailyLimit = usage?.dailyLimit ?? (effectiveIsVip ? 45 : 5)
  const dailyUsed = usage?.dailyUsed ?? 0
  const dailyRemaining = usage?.dailyRemaining ?? dailyLimit
  const tickerLimit = usage?.tickerLimit ?? (effectiveIsVip ? 15 : 3)
  const tickersUsed = usage?.tickersUsed ?? 0
  const dailyPct = dailyLimit > 0 ? Math.min(100, Math.round((dailyUsed / dailyLimit) * 100)) : 0
  const tickerPct = tickerLimit > 0 ? Math.min(100, Math.round((tickersUsed / tickerLimit) * 100)) : 0

  const claudeRemoteBridgeJson = `{
  "mcpServers": {
    "dulieudautu": {
      "command": "npx",
      "args": ["-y", "mcp-remote", "${serverUrl}"]
    }
  }
}`

  const ideHttpJson = `{
  "mcpServers": {
    "dulieudautu": {
      "url": "${serverUrl}"
    }
  }
}`

  const vscodeMcpJson = `{
  "servers": {
    "dulieudautu": {
      "type": "http",
      "url": "${serverUrl}"
    }
  }
}`

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#0e1117] text-[#f0f3f6] pb-24">
        {/* Navigation Breadcrumb Bar */}
        <div className="border-b border-white/5 bg-[#10131a] px-4 sm:px-6 py-2.5">
          <div className="max-w-5xl mx-auto flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 rounded-lg bg-white/5 hover:bg-white/10 px-2.5 py-1 text-[#ced7e0] hover:text-white transition-colors font-medium cursor-pointer"
                title="Quay lại Trang chủ"
              >
                <ArrowLeft className="size-3.5 text-emerald-400" />
                <span>Quay lại Trang chủ</span>
              </Link>
              <span className="text-white/20">/</span>
              <nav aria-label="Breadcrumb" className="hidden sm:flex items-center gap-1.5 text-[#9eacb9]">
                <Link href="/" className="hover:text-white transition-colors flex items-center gap-1">
                  <Home className="size-3" /> Trang chủ
                </Link>
                <ChevronRight className="size-3 text-white/30" />
                <span className="text-emerald-400 font-medium">Kết nối MCP AI</span>
              </nav>
            </div>

            <div className="hidden md:flex items-center gap-3 text-[11px] text-[#9eacb9]">
              <Link href="/stock/MWG" className="hover:text-white transition-colors">
                Phân tích cổ phiếu
              </Link>
              <span className="text-white/20">•</span>
              <Link href="/bo-loc" className="hover:text-white transition-colors">
                Bộ lọc
              </Link>
              <span className="text-white/20">•</span>
              <Link href="/bao-cao" className="hover:text-white transition-colors">
                Kho báo cáo
              </Link>
              <span className="text-white/20">•</span>
              <Link href="/nang-cap" className="text-amber-300 hover:text-amber-200 font-semibold transition-colors">
                Gói VIP
              </Link>
            </div>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            1. HEADER BANNER
        ────────────────────────────────────────────────────────────── */}
        <div className="border-b border-white/10 bg-[#141720]/90 backdrop-blur-md py-8 sm:py-10 px-4 sm:px-6">
          <div className="max-w-5xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 py-1 text-xs font-bold text-emerald-400">
                <Sparkles className="size-3.5" /> Giao thức Remote MCP (OAuth 2.1 PKCE)
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-2.5 py-1 text-[11px] text-[#ced7e0]">
                <span
                  className={`size-2 rounded-full ${
                    serverStatus === 'online'
                      ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]'
                      : serverStatus === 'checking'
                        ? 'bg-amber-400 animate-pulse'
                        : 'bg-red-400'
                  }`}
                />
                <span>
                  {serverStatus === 'online'
                    ? 'MCP Server trực tuyến · 5 công cụ sẵn sàng'
                    : serverStatus === 'checking'
                      ? 'Đang kiểm tra máy chủ MCP...'
                      : 'Máy chủ MCP đang bảo trì'}
                </span>
              </span>
            </div>

            <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">
              Kết nối Dữ Liệu Đầu Tư với <span className="text-emerald-400">Claude, ChatGPT, Gemini & Grok</span>
            </h1>

            <p className="text-sm sm:text-base text-[#9eacb9] max-w-3xl leading-relaxed">
              Biến trợ lý AI yêu thích của bạn thành <strong>Chuyên gia Phân tích Tài chính cấp cao (CFA)</strong>.
              AI sẽ tự động đọc 16 năm BCTC, Thuyết minh CAPEX & Lãi vay, Kế hoạch ĐHĐCĐ, 52 Hàng hóa, Hải quan TCHQ & Định giá RNAV của hơn 1.560+ mã cổ phiếu Việt Nam để trả lời bạn.
            </p>

            {/* Quick Connection URL Card */}
            <div className="pt-2">
              <div className="rounded-2xl border border-emerald-500/30 bg-emerald-950/20 p-3 sm:p-4 max-w-3xl">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                      Địa chỉ MCP Server chính thức:
                    </div>
                    <div className="font-mono text-sm sm:text-base text-white truncate">
                      {serverUrl}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => copyText(serverUrl, 'header-url')}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-500 transition-colors cursor-pointer shadow-sm"
                    >
                      {copiedItem === 'header-url' ? (
                        <>
                          <Check className="size-3.5" /> <span>Đã sao chép</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" /> <span>Sao chép URL</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyText(CONNECT_INFO.name, 'header-name')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-[#ced7e0] hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                    >
                      {copiedItem === 'header-name' ? (
                        <>
                          <Check className="size-3.5 text-emerald-400" /> <span>Đã chép tên</span>
                        </>
                      ) : (
                        <>
                          <Copy className="size-3.5" /> <span>Chép tên MCP</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ─────────────────────────────────────────────────────────────
            2. MAIN CONTAINER
        ────────────────────────────────────────────────────────────── */}
        <div className="max-w-5xl mx-auto px-4 sm:px-6 pt-8 space-y-10">
          {/* LIVE ACCOUNT & QUOTA STATUS CARD */}
          <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-xl border ${
                    effectiveIsVip
                      ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                      : 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                  }`}
                >
                  {effectiveIsVip ? <Crown className="size-4.5" /> : <Activity className="size-4.5" />}
                </span>
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-sm font-bold text-white">
                      Trạng thái tài khoản & Hạn mức MCP hôm nay
                    </h2>
                    {isLoggedIn && (
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          effectiveIsAdmin
                            ? 'bg-purple-500/20 text-purple-300 border border-purple-500/30'
                            : effectiveIsVip
                              ? 'bg-amber-500/20 text-amber-300 border border-amber-500/30'
                              : 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/25'
                        }`}
                      >
                        {effectiveIsAdmin ? 'Admin · Không giới hạn' : effectiveIsVip ? 'Hội viên VIP' : 'Miễn phí'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#9eacb9]">
                    {isLoggedIn
                      ? `Đang đăng nhập: ${usage?.email || user?.email || ''} (reset 00:00 giờ VN)`
                      : 'Đăng nhập tài khoản để nhận 5 lượt hỏi miễn phí mỗi ngày (hoặc nâng cấp VIP lên 45 lượt/ngày).'}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                {!isLoggedIn ? (
                  <button
                    type="button"
                    onClick={() => setAuthModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 px-3.5 py-2 text-xs font-bold text-white transition-colors cursor-pointer"
                  >
                    <LogIn className="size-3.5" />
                    <span>Đăng nhập miễn phí</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={fetchUsage}
                    disabled={usageLoading}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 px-3 py-2 text-xs font-medium text-[#ced7e0] transition-colors cursor-pointer disabled:opacity-50"
                    title="Làm mới hạn mức"
                  >
                    <RefreshCw className={`size-3.5 ${usageLoading ? 'animate-spin' : ''}`} />
                    <span>Làm mới</span>
                  </button>
                )}

                {!effectiveIsVip && (
                  <Link
                    href="/nang-cap"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-gradient-to-r from-amber-500/20 to-amber-600/15 hover:from-amber-500/30 hover:to-amber-600/25 px-3.5 py-2 text-xs font-bold text-amber-300 transition-colors"
                  >
                    <Crown className="size-3.5" />
                    <span>Nâng cấp VIP (từ 74k/tháng)</span>
                  </Link>
                )}
              </div>
            </div>

            {isLoggedIn && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {/* Daily Calls Meter */}
                <div className="rounded-xl border border-white/8 bg-black/30 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9eacb9]">Lượt gọi công cụ AI hôm nay</span>
                    <span className="font-mono font-bold text-white">
                      {effectiveIsAdmin ? 'Không giới hạn' : `${dailyUsed} / ${dailyLimit} lượt (còn ${dailyRemaining})`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        dailyPct >= 90 ? 'bg-red-400' : effectiveIsVip ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                      style={{ width: effectiveIsAdmin ? '12%' : `${dailyPct}%` }}
                    />
                  </div>
                </div>

                {/* Daily Unique Tickers Meter */}
                <div className="rounded-xl border border-white/8 bg-black/30 p-3 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#9eacb9]">Số mã cổ phiếu đã mở hôm nay</span>
                    <span className="font-mono font-bold text-white">
                      {effectiveIsAdmin ? `${tickersUsed} mã` : `${tickersUsed} / ${tickerLimit} mã`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        tickerPct >= 90 ? 'bg-red-400' : effectiveIsVip ? 'bg-amber-400' : 'bg-emerald-400'
                      }`}
                      style={{ width: effectiveIsAdmin ? '12%' : `${tickerPct}%` }}
                    />
                  </div>
                  {usage?.tickers && usage.tickers.length > 0 && (
                    <div className="flex flex-wrap gap-1 pt-0.5">
                      {usage.tickers.slice(0, 12).map((sym) => (
                        <span
                          key={sym}
                          className="rounded bg-white/8 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-300"
                        >
                          {sym}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* QUICK 3-STEP VISUAL OVERVIEW */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 text-xs font-black border border-emerald-500/30">
                1
              </span>
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-white">Sao chép URL MCP</div>
                <p className="text-[11px] text-[#9eacb9] leading-relaxed">
                  Dán <code className="text-emerald-300 font-mono">www.dulieudautu.com/mcp</code> vào mục Connectors / Plugins trên ứng dụng AI.
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 text-xs font-black border border-emerald-500/30">
                2
              </span>
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-white">Đăng nhập & Đồng ý</div>
                <p className="text-[11px] text-[#9eacb9] leading-relaxed">
                  Xác thực 1 lần qua Google hoặc Email (OAuth 2.1 PKCE) để tự đồng bộ hạn mức Free / VIP của bạn.
                </p>
              </div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 flex items-start gap-3">
              <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-emerald-500/20 text-emerald-400 text-xs font-black border border-emerald-500/30">
                3
              </span>
              <div className="space-y-0.5">
                <div className="text-xs font-bold text-white">Hỏi AI bằng tiếng Việt</div>
                <p className="text-[11px] text-[#9eacb9] leading-relaxed">
                  Chọn câu hỏi mẫu bên dưới, dán vào khung chat — AI tự động kéo BCTC 16 năm, BCTN, ĐHĐCĐ & chấm điểm.
                </p>
              </div>
            </div>
          </div>

          {/* CONNECTION INFO TABLE CARD (STEP 1 SUMMARY) */}
          <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 sm:p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                <span className="flex size-6 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 text-xs font-bold border border-emerald-500/30">
                  1
                </span>
                <span>Thông tin kết nối chuẩn (Dùng cho tất cả các nền tảng AI)</span>
              </h2>
              <span className="text-[11px] text-[#9eacb9] shrink-0">RFC 9728 & RFC 7591 Ready</span>
            </div>
            <p className="text-xs text-[#9eacb9] leading-relaxed">
              Sử dụng các thông tin sau để điền vào phần cài đặt Connector / Plugin của từng ứng dụng AI:
            </p>

            <div className="overflow-x-auto pt-1">
              <table className="w-full text-left text-xs border border-white/10 rounded-xl overflow-hidden">
                <tbody className="divide-y divide-white/10">
                  <tr className="bg-white/[0.02]">
                    <td className="py-2.5 px-3.5 font-semibold text-[#9eacb9] w-44">Tên hiển thị (Name)</td>
                    <td className="py-2.5 px-3.5 font-mono text-white flex items-center justify-between gap-2">
                      <span>{CONNECT_INFO.name}</span>
                      <button
                        type="button"
                        onClick={() => copyText(CONNECT_INFO.name, 'table-name')}
                        className="text-emerald-400 hover:text-emerald-300 font-sans inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedItem === 'table-name' ? <Check className="size-3" /> : <Copy className="size-3" />}
                        <span>{copiedItem === 'table-name' ? 'Đã chép' : 'Chép'}</span>
                      </button>
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3.5 font-semibold text-[#9eacb9]">Địa chỉ máy chủ (Server URL)</td>
                    <td className="py-2.5 px-3.5 font-mono text-emerald-400 flex items-center justify-between gap-2">
                      <span className="truncate">{serverUrl}</span>
                      <button
                        type="button"
                        onClick={() => copyText(serverUrl, 'table-url')}
                        className="text-emerald-400 hover:text-emerald-300 font-sans inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedItem === 'table-url' ? <Check className="size-3" /> : <Copy className="size-3" />}
                        <span>{copiedItem === 'table-url' ? 'Đã chép' : 'Chép'}</span>
                      </button>
                    </td>
                  </tr>
                  <tr className="bg-white/[0.02]">
                    <td className="py-2.5 px-3.5 font-semibold text-[#9eacb9]">Phương thức xác thực (Authentication)</td>
                    <td className="py-2.5 px-3.5 text-[#ced7e0]">
                      <span className="font-semibold text-white">{CONNECT_INFO.auth}</span> (Hệ thống tự động phát hiện, không cần cấu hình thêm)
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3.5 font-semibold text-[#9eacb9]">Quyền truy cập dữ liệu (Scope)</td>
                    <td className="py-2.5 px-3.5 text-[#9eacb9] leading-relaxed">
                      {CONNECT_INFO.scope}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* PLATFORM SELECTOR TABS */}
          <div className="space-y-4">
            <div className="flex border-b border-white/10 gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => setPlatform('gemini')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap border-b-2 ${
                  platform === 'gemini'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-400'
                    : 'border-transparent text-[#9eacb9] hover:text-white hover:bg-white/5'
                }`}
              >
                <Sparkles className="size-4" />
                <span>Google Gemini</span>
              </button>

              <button
                type="button"
                onClick={() => setPlatform('claude')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap border-b-2 ${
                  platform === 'claude'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-400'
                    : 'border-transparent text-[#9eacb9] hover:text-white hover:bg-white/5'
                }`}
              >
                <Bot className="size-4" />
                <span>Anthropic Claude</span>
              </button>

              <button
                type="button"
                onClick={() => setPlatform('chatgpt')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap border-b-2 ${
                  platform === 'chatgpt'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-400'
                    : 'border-transparent text-[#9eacb9] hover:text-white hover:bg-white/5'
                }`}
              >
                <Zap className="size-4" />
                <span>OpenAI ChatGPT</span>
              </button>

              <button
                type="button"
                onClick={() => setPlatform('grok')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap border-b-2 ${
                  platform === 'grok'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-400'
                    : 'border-transparent text-[#9eacb9] hover:text-white hover:bg-white/5'
                }`}
              >
                <Cpu className="size-4" />
                <span>xAI Grok</span>
              </button>

              <button
                type="button"
                onClick={() => setPlatform('ide')}
                className={`flex items-center gap-2 px-4 py-2.5 rounded-t-xl text-xs sm:text-sm font-bold transition-all cursor-pointer whitespace-nowrap border-b-2 ${
                  platform === 'ide'
                    ? 'bg-emerald-500/15 text-emerald-400 border-emerald-400'
                    : 'border-transparent text-[#9eacb9] hover:text-white hover:bg-white/5'
                }`}
              >
                <Terminal className="size-4" />
                <span>Cursor / VS Code / IDE</span>
              </button>
            </div>

            {/* TAB A: ANTHROPIC CLAUDE */}
            {platform === 'claude' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 sm:p-6 space-y-6">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-white flex flex-wrap items-center gap-2">
                      <span>Hướng dẫn từng bước kết nối dulieudautu.com với Claude</span>
                      <span className="text-xs font-normal text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Claude.ai & Claude Desktop
                      </span>
                    </h2>
                    <p className="text-xs text-[#9eacb9]">
                      Áp dụng cho tài khoản Claude trên trình duyệt web (claude.ai) và ứng dụng Claude Desktop trên máy tính.
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        2
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Mở menu tài khoản, chọn Settings</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Truy cập <a href="https://claude.ai" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline inline-flex items-center gap-0.5">claude.ai <ExternalLink className="size-3" /></a>. Bấm vào tên tài khoản ở <strong>góc dưới bên trái</strong> màn hình, sau đó chọn <strong>Settings</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        3
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Vào mục Connectors</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Trong cửa sổ Settings vừa mở, nhìn sang thanh menu bên trái ở nhóm <strong>Customize</strong>, chọn mục <strong>Connectors</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        4
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Thêm connector mới</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Bấm vào nút <strong>+ Add</strong> ở góc trên bên phải trang Connectors, rồi chọn <strong>Add custom connector</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        5
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Nhập tên và địa chỉ MCP Server</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Điền 2 ô thông tin kết nối theo bảng ở Bước 1:
                        </p>
                        <div className="space-y-1.5 rounded-xl bg-black/40 border border-white/10 p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#9eacb9]">Name:</span>
                            <span className="font-mono text-white font-bold">{CONNECT_INFO.name}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#9eacb9]">MCP server URL:</span>
                            <span className="font-mono text-emerald-400 truncate">{serverUrl}</span>
                          </div>
                        </div>
                        <p className="text-xs text-[#9eacb9]">
                          Bấm <strong>Continue</strong>. Claude sẽ tự động kiểm tra và bắt tay OAuth với máy chủ trong vài giây.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        6
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Giữ nguyên cấu hình đăng nhập, bấm Add</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Claude tự động nhận diện OAuth (cả <strong>Sign in now</strong> và <strong>Register automatically</strong> đều hiển thị <em className="text-emerald-400">Detected</em>). Giữ nguyên mặc định, kéo xuống cuối và bấm <strong>Add</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        7
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Bấm Connect</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Màn hình hiển thị thông báo <em>&quot;You&apos;re not connected to {CONNECT_INFO.name} yet&quot;</em>. Bấm nút <strong>Connect</strong> để chuyển sang trang cấp quyền tài khoản.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        8
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Đăng nhập & Cấp quyền tài khoản</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Trang xác thực của Dữ Liệu Đầu Tư sẽ mở ra. Đăng nhập bằng tài khoản <strong>Google hoặc Email</strong> của bạn, sau đó bấm <strong>Đồng ý và Tiếp tục</strong>.
                        </p>
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3 text-xs text-amber-200 flex items-start gap-2.5">
                          <Lock className="size-4 shrink-0 text-amber-400 mt-0.5" />
                          <div>
                            <strong>Lưu ý bảo mật:</strong> Chỉ xác thực khi trang đăng nhập có tên miền chính thức là <code className="text-emerald-300 font-mono">dulieudautu.com</code> trên thanh địa chỉ trình duyệt.
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        9
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Kết nối thành công & Quản lý Tool Permissions</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Bạn sẽ được tự động chuyển về lại Claude. Trang connector hiển thị danh sách <strong>5 công cụ phân tích</strong> tại mục <strong>Tool permissions</strong>.
                        </p>
                        <div className="space-y-2 pt-1">
                          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex items-start gap-2.5">
                            <CheckCircle2 className="size-4 shrink-0 text-emerald-400 mt-0.5" />
                            <div>
                              <strong>Quyền chạy công cụ:</strong> Chuyển từ <em>Needs approval</em> sang <strong>Always allow</strong> để Claude tự động bóc tách số liệu mượt mà không phải bấm xác nhận mỗi lần.
                            </div>
                          </div>
                          <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-200 flex items-start gap-2.5">
                            <RefreshCw className="size-4 shrink-0 text-blue-400 mt-0.5" />
                            <div>
                              <strong>Mẹo khi chưa thấy công cụ:</strong> Nếu màn hình báo <em>&quot;This connector has no tools available&quot;</em>, bấm nút ba chấm <strong>⋯</strong> cạnh Disconnect ➔ chọn <strong>Refresh tools list</strong>.
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        10
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Bật {CONNECT_INFO.name} trong cuộc trò chuyện</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Mở cuộc trò chuyện mới trên Claude, bấm dấu cộng <strong>+</strong> ở khung chat, chọn <strong>Connectors</strong> và bật công tắc <strong>{CONNECT_INFO.name}</strong>. Sau đó đặt câu hỏi:
                        </p>
                        <div className="rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-xs text-emerald-300">
                          &quot;Soi chất lượng LNST và dòng tiền CFO của {effectiveTicker} 4 năm gần nhất. Tiền có thực về tài khoản không?&quot;
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Optional: Claude Desktop Local Config Bridge */}
                <div className="rounded-2xl border border-white/10 bg-white/[0.02] p-4 sm:p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h4 className="text-xs font-bold text-white flex items-center gap-1.5">
                      <FileText className="size-3.5 text-[#9eacb9]" />
                      <span>Dành cho Claude Desktop cũ (cấu hình file claude_desktop_config.json qua mcp-remote)</span>
                    </h4>
                    <button
                      type="button"
                      onClick={() => copyText(claudeRemoteBridgeJson, 'claude-json')}
                      className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      {copiedItem === 'claude-json' ? <Check className="size-3" /> : <Copy className="size-3" />}
                      <span>{copiedItem === 'claude-json' ? 'Đã chép JSON' : 'Chép cấu hình'}</span>
                    </button>
                  </div>
                  <p className="text-[11px] text-[#9eacb9] leading-relaxed">
                    Khuyến nghị dùng trực tiếp mục <strong>Settings ➔ Connectors</strong> như hướng dẫn trên. Nếu muốn cấu hình thủ công qua file <code>claude_desktop_config.json</code> (yêu cầu máy có Node.js), hãy dùng cầu nối <code>mcp-remote</code> chuẩn OAuth:
                  </p>
                  <pre className="rounded-xl bg-black/60 p-3 text-xs font-mono text-emerald-400 overflow-x-auto border border-white/10">
                    {claudeRemoteBridgeJson}
                  </pre>
                </div>
              </div>
            )}

            {/* TAB B: OPENAI CHATGPT */}
            {platform === 'chatgpt' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 sm:p-6 space-y-6">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-white flex flex-wrap items-center gap-2">
                      <span>Hướng dẫn từng bước kết nối dulieudautu.com với ChatGPT</span>
                      <span className="text-xs font-normal text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        chatgpt.com & ChatGPT App
                      </span>
                    </h2>
                    <p className="text-xs text-[#9eacb9]">
                      Áp dụng cho ChatGPT trên trình duyệt (chatgpt.com) và ứng dụng ChatGPT trên điện thoại/máy tính.
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        2
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Vào mục Connectors / Plugins</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Truy cập <a href="https://chatgpt.com" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline inline-flex items-center gap-0.5">chatgpt.com <ExternalLink className="size-3" /></a>. Vào <strong>Settings ➔ Connectors / Apps</strong> (hoặc mục <strong>Plugins</strong> ở thanh bên trái).
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        3
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Thêm MCP server tùy chỉnh</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Bấm nút <strong>Add / Create</strong> ở góc trên bên phải, sau đó chọn <strong>Add custom MCP server</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        4
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Nhập tên và địa chỉ MCP Server</h3>
                        <div className="space-y-1.5 rounded-xl bg-black/40 border border-white/10 p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#9eacb9]">Name:</span>
                            <span className="font-mono text-white font-bold">{CONNECT_INFO.name}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#9eacb9]">Server URL:</span>
                            <span className="font-mono text-emerald-400 truncate">{serverUrl}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#9eacb9]">Authentication:</span>
                            <span className="font-mono text-white">OAuth (Tự động nhận diện)</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        5
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Xác nhận và tạo kết nối</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Tích vào ô <strong>I understand and want to continue</strong>, rồi bấm <strong>Create</strong>.
                        </p>
                        <div className="rounded-xl border border-blue-500/30 bg-blue-500/10 p-3 text-xs text-blue-200 flex items-start gap-2.5">
                          <Info className="size-4 shrink-0 text-blue-400 mt-0.5" />
                          <div>
                            ChatGPT luôn hiển thị cảnh báo chung <em>&quot;Custom MCP servers introduce risk&quot;</em> cho mọi máy chủ MCP bên ngoài. Máy chủ dulieudautu.com tuân thủ chuẩn OAuth 2.1 PKCE S256 và chỉ cấp quyền đọc dữ liệu tài chính.
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        6
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Đăng nhập & cấp quyền trên dulieudautu.com</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Bấm <strong>Connect</strong> ➔ đăng nhập bằng <strong>Google hoặc Email</strong> của bạn trên trang dulieudautu.com ➔ bấm <strong>Đồng ý và Tiếp tục</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        7
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Sử dụng {CONNECT_INFO.name} trong khung chat</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Mở cuộc trò chuyện mới, bật <strong>{CONNECT_INFO.name}</strong> ở thanh công cụ bên dưới khung chat và đặt câu hỏi:
                        </p>
                        <div className="rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-xs text-emerald-300">
                          &quot;Kiểm tra tỷ lệ trích Quỹ khen thưởng phúc lợi của {effectiveTicker} và kế hoạch ĐHĐCĐ năm nay thế nào?&quot;
                        </div>
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-[#9eacb9] flex items-start gap-2.5">
                          <HelpCircle className="size-4 shrink-0 text-emerald-400 mt-0.5" />
                          <div>
                            <strong>Gói Team / Enterprise:</strong> Nếu không thấy nút <em>Add custom MCP server</em>, Workspace Admin cần bật quyền cho phép thêm MCP tùy chỉnh trong phần cài đặt bảo mật.
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB C: GOOGLE GEMINI */}
            {platform === 'gemini' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 sm:p-6 space-y-6">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-white flex flex-wrap items-center gap-2">
                      <span>Hướng dẫn từng bước kết nối dulieudautu.com với Gemini</span>
                      <span className="text-xs font-normal text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        gemini.google.com
                      </span>
                    </h2>
                    <p className="text-xs text-[#9eacb9]">
                      Áp dụng cho Google Gemini trên trình duyệt máy tính và điện thoại.
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        2
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Mở Cài đặt trên Google Gemini</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Truy cập <a href="https://gemini.google.com" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline inline-flex items-center gap-0.5">gemini.google.com <ExternalLink className="size-3" /></a>. Bấm vào biểu tượng <strong>Cài đặt (bánh răng ⚙️)</strong> ở góc dưới bên trái màn hình.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        3
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Chọn Trí thông minh cá nhân ➔ Các ứng dụng có thể kết nối</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Chọn <strong>Trí thông minh cá nhân (Personal Intelligence)</strong> ➔ mở thẻ <strong>Các ứng dụng có thể kết nối (Connected Apps)</strong> ➔ nhấn nút <strong>+ Tùy chỉnh (+ Custom)</strong> ở góc trên bên phải.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        4
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Nhập URL máy chủ MCP</h3>
                        <div className="flex items-center gap-2 rounded-xl bg-black/40 border border-white/10 p-2.5 text-xs font-mono text-emerald-400">
                          <span className="truncate">{serverUrl}</span>
                          <button
                            type="button"
                            onClick={() => copyText(serverUrl, 'gemini-step-url')}
                            className="ml-auto text-xs text-[#9eacb9] hover:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                          >
                            {copiedItem === 'gemini-step-url' ? <Check className="size-3" /> : <Copy className="size-3" />}
                            <span>{copiedItem === 'gemini-step-url' ? 'Đã chép' : 'Chép'}</span>
                          </button>
                        </div>
                        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-300 leading-relaxed">
                          <strong className="text-amber-200">⚠️ Lưu ý bắt buộc:</strong> Phải giữ nguyên <code className="bg-black/40 px-1 py-0.5 rounded text-amber-200 font-mono">www.</code> là <code className="bg-black/40 px-1 py-0.5 rounded text-white font-mono">https://www.dulieudautu.com/mcp</code>. Tuyệt đối không xóa <code className="font-mono">www.</code> vì Google Gemini sẽ tự hủy token nếu gặp chuyển hướng tên miền.
                        </div>
                        <p className="text-xs text-[#9eacb9]">
                          Bấm <strong>Tiếp theo</strong> (không cần cấu hình phần Cài đặt bổ sung).
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        5
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Đồng ý & Liên kết tài khoản dulieudautu.com</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Tích vào ô chấp nhận kết nối ứng dụng tùy chỉnh ➔ bấm <strong>Kết nối</strong> ➔ đăng nhập tài khoản <strong>Google hoặc Email</strong> trên dulieudautu.com và bấm <strong>Đồng ý và Tiếp tục</strong> ➔ bấm <strong>Kết nối</strong> để lưu ứng dụng <strong>{CONNECT_INFO.name}</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        6
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Gọi @{CONNECT_INFO.name} trong khung chat Gemini</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Trong khung chat của Gemini, gõ <code className="bg-white/10 px-1.5 py-0.5 rounded text-emerald-400 font-bold font-mono">@{CONNECT_INFO.name}</code> (hoặc gõ <code className="bg-white/10 px-1.5 py-0.5 rounded text-emerald-400 font-bold font-mono">@</code> rồi chọn ứng dụng trong danh sách gợi ý), sau đó đặt câu hỏi:
                        </p>
                        <div className="rounded-xl border border-white/10 bg-black/40 p-3 font-mono text-xs text-emerald-300">
                          @{CONNECT_INFO.name} Bóc tách nợ vay ngắn hạn, nợ dài hạn và chi phí lãi vay của {effectiveTicker}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB D: XAI GROK */}
            {platform === 'grok' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 sm:p-6 space-y-6">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-white flex flex-wrap items-center gap-2">
                      <span>Hướng dẫn từng bước kết nối dulieudautu.com với Grok</span>
                      <span className="text-xs font-normal text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        grok.com
                      </span>
                    </h2>
                    <p className="text-xs text-[#9eacb9]">
                      Áp dụng cho tài khoản Grok trên trình duyệt web (grok.com).
                    </p>
                  </div>

                  <div className="space-y-5">
                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        2
                      </span>
                      <div className="space-y-1.5 flex-1">
                        <h3 className="font-bold text-white text-sm">Mở Plugins ➔ Connectors ➔ New Connector</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Truy cập <a href="https://grok.com" target="_blank" rel="noopener noreferrer" className="text-emerald-400 underline inline-flex items-center gap-0.5">grok.com <ExternalLink className="size-3" /></a> ➔ góc dưới bên trái chọn <strong>Plugins</strong> ➔ tab <strong>Connectors</strong> ➔ bấm <strong>New Connector</strong> ➔ chọn <strong>Custom</strong>.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        3
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Nhập tên và địa chỉ MCP Server</h3>
                        <div className="space-y-1.5 rounded-xl bg-black/40 border border-white/10 p-3 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#9eacb9]">Name:</span>
                            <span className="font-mono text-white font-bold">{CONNECT_INFO.name}</span>
                          </div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[#9eacb9]">Server URL:</span>
                            <span className="font-mono text-emerald-400 truncate">{serverUrl}</span>
                          </div>
                        </div>
                        <p className="text-xs text-[#9eacb9]">
                          Bấm <strong>Add Connector</strong>. Grok sẽ kiểm tra máy chủ rồi mở cửa sổ xác thực.
                        </p>
                      </div>
                    </div>

                    <div className="flex gap-4 items-start">
                      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/20 text-emerald-400 font-bold text-xs border border-emerald-500/30">
                        4
                      </span>
                      <div className="space-y-2 flex-1">
                        <h3 className="font-bold text-white text-sm">Đăng nhập & bật {CONNECT_INFO.name} trong khung chat</h3>
                        <p className="text-xs text-[#9eacb9] leading-relaxed">
                          Đăng nhập tài khoản <strong>Google hoặc Email</strong> trên dulieudautu.com và bấm <strong>Đồng ý và Tiếp tục</strong>. Sau khi báo <strong>Connector added successfully</strong>, mở chat mới ➔ bấm dấu <strong>+</strong> ➔ chọn <strong>Connectors</strong> ➔ bật <strong>{CONNECT_INFO.name}</strong>.
                        </p>
                        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-3 text-xs text-[#9eacb9]">
                          <em>Lưu ý: Nếu cửa sổ đăng nhập không tự mở, hãy cho phép trình duyệt bật pop-up từ grok.com rồi thử lại.</em>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* TAB E: CURSOR / VS CODE / WINDSURF / ANTIGRAVITY */}
            {platform === 'ide' && (
              <div className="space-y-6">
                <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 sm:p-6 space-y-5">
                  <div className="space-y-1">
                    <h2 className="text-lg font-bold text-white flex flex-wrap items-center gap-2">
                      <span>Kết nối nhanh cho Cursor, VS Code, Windsurf & Antigravity</span>
                      <span className="text-xs font-normal text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                        Streamable HTTP + OAuth 2.1
                      </span>
                    </h2>
                    <p className="text-xs text-[#9eacb9]">
                      Dành cho nhà đầu tư / lập trình viên phân tích cổ phiếu trực tiếp trong trình soạn thảo AI. Lần đầu chạy, IDE sẽ tự mở trình duyệt để bạn xác thực tài khoản dulieudautu.com.
                    </p>
                  </div>

                  {/* Cursor / Windsurf / Antigravity */}
                  <div className="rounded-xl border border-white/10 bg-black/30 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        1. Cursor (<code>~/.cursor/mcp.json</code>) · Windsurf · Antigravity
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(ideHttpJson, 'ide-http-json')}
                        className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedItem === 'ide-http-json' ? <Check className="size-3" /> : <Copy className="size-3" />}
                        <span>{copiedItem === 'ide-http-json' ? 'Đã chép' : 'Chép JSON'}</span>
                      </button>
                    </div>
                    <pre className="rounded-xl bg-black/60 p-3 text-xs font-mono text-emerald-400 overflow-x-auto border border-white/10">
                      {ideHttpJson}
                    </pre>
                  </div>

                  {/* VS Code */}
                  <div className="rounded-xl border border-white/10 bg-black/30 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-white">
                        2. VS Code Copilot MCP (<code>.vscode/mcp.json</code>)
                      </span>
                      <button
                        type="button"
                        onClick={() => copyText(vscodeMcpJson, 'vscode-json')}
                        className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
                      >
                        {copiedItem === 'vscode-json' ? <Check className="size-3" /> : <Copy className="size-3" />}
                        <span>{copiedItem === 'vscode-json' ? 'Đã chép' : 'Chép JSON'}</span>
                      </button>
                    </div>
                    <pre className="rounded-xl bg-black/60 p-3 text-xs font-mono text-emerald-400 overflow-x-auto border border-white/10">
                      {vscodeMcpJson}
                    </pre>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* ─────────────────────────────────────────────────────────────
              3. SUPPORTED MCP TOOLS SHOWCASE
          ────────────────────────────────────────────────────────────── */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <Layers className="size-5 text-emerald-400" />
                <span>Kho 5 Công Cụ Phân Tích Tài Chính Chuẩn CFA Tích Hợp Sẵn</span>
              </h2>
              <span className="text-xs text-[#9eacb9]">Tự động kích hoạt thông minh qua MCP</span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {MCP_TOOLS.map((tool) => (
                <div
                  key={tool.name}
                  className={`rounded-2xl border bg-[#141720] p-4 space-y-2 transition-colors ${
                    tool.vipOnly
                      ? 'border-amber-500/25 hover:border-amber-400/50'
                      : 'border-white/10 hover:border-emerald-500/40'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                        tool.vipOnly
                          ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
                          : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20'
                      }`}
                    >
                      {tool.badge}
                    </span>
                    <code className="text-[10px] text-[#9eacb9] font-mono truncate max-w-[140px]">
                      {tool.name}
                    </code>
                  </div>
                  <h3 className="text-sm font-bold text-white leading-snug">{tool.title}</h3>
                  <p className="text-xs text-[#9eacb9] leading-relaxed">{tool.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              4. INTERACTIVE PROMPT BUILDER
          ────────────────────────────────────────────────────────────── */}
          <div className="space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-bold text-white flex items-center gap-2">
                  <TrendingUp className="size-5 text-emerald-400" />
                  <span>Bộ Tạo Câu Hỏi Mẫu Thông Minh (Chọn mã ➔ Sao chép ➔ Dán vào AI)</span>
                </h2>
                <p className="text-xs text-[#9eacb9] mt-0.5">
                  Chọn hoặc nhập bất kỳ mã cổ phiếu nào để tự động tạo câu hỏi chuẩn — hỗ trợ tự chèn <code className="text-emerald-300 font-mono">@{CONNECT_INFO.name}</code> khi dùng Google Gemini.
                </p>
              </div>
            </div>

            {/* Interactive Controls Bar */}
            <div className="rounded-2xl border border-white/10 bg-[#141720] p-4 space-y-3">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                {/* Ticker quick chips + input */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold text-[#9eacb9] mr-1">Mã cổ phiếu:</span>
                  {QUICK_TICKERS.map((sym) => {
                    const active = !customTickerInput.trim() && selectedTicker === sym
                    return (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => {
                          setSelectedTicker(sym)
                          setCustomTickerInput('')
                        }}
                        className={`rounded-lg px-2.5 py-1 font-mono text-xs font-bold transition-colors cursor-pointer ${
                          active
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                            : 'bg-white/5 text-[#ced7e0] border border-white/8 hover:bg-white/10'
                        }`}
                      >
                        {sym}
                      </button>
                    )
                  })}
                  <div className="relative ml-1">
                    <Search className="size-3 text-[#64748b] absolute left-2.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={customTickerInput}
                      onChange={(e) => setCustomTickerInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 5))}
                      placeholder="Mã khác..."
                      aria-label="Nhập mã cổ phiếu tùy chọn"
                      className="w-24 rounded-lg border border-white/10 bg-black/40 pl-7 pr-2 py-1 font-mono text-xs text-white placeholder-[#64748b] outline-none focus:border-emerald-500/50"
                    />
                  </div>
                </div>

                {/* Gemini @prefix toggle */}
                <label className="inline-flex items-center gap-2 text-xs text-[#ced7e0] cursor-pointer select-none shrink-0">
                  <input
                    type="checkbox"
                    checked={geminiPrefix}
                    onChange={(e) => setGeminiPrefix(e.target.checked)}
                    className="size-3.5 rounded accent-emerald-500 cursor-pointer"
                  />
                  <span>
                    Tự chèn <code className="text-emerald-300 font-mono">@{CONNECT_INFO.name}</code> (cho Gemini)
                  </span>
                </label>
              </div>

              {/* Category Filter Pills */}
              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-white/8">
                {PROMPT_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setPromptCategory(cat.id)}
                    className={`rounded-full px-3 py-1 text-[11px] font-semibold transition-colors cursor-pointer ${
                      promptCategory === cat.id
                        ? 'bg-emerald-600 text-white'
                        : 'bg-white/5 text-[#9eacb9] hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {filteredPrompts.map((item) => {
                const rawPrompt = item.buildPrompt(effectiveTicker)
                const finalPrompt = geminiPrefix ? `@${CONNECT_INFO.name} ${rawPrompt}` : rawPrompt

                return (
                  <div
                    key={item.id}
                    className={`rounded-2xl border bg-[#141720] p-4 space-y-2.5 flex flex-col justify-between ${
                      item.vipOnly ? 'border-amber-500/25' : 'border-white/10'
                    }`}
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-emerald-400">{item.title}</span>
                        {item.vipOnly && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-bold text-amber-300 shrink-0">
                            <Crown className="size-2.5" /> VIP
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-[#f0f3f6] font-mono bg-black/40 p-2.5 rounded-xl border border-white/5 leading-relaxed">
                        {finalPrompt}
                      </p>
                    </div>
                    <div className="pt-1 flex items-center justify-between gap-2">
                      {item.usesTicker ? (
                        <span className="text-[10px] text-[#9eacb9]">
                          Đang áp dụng cho mã <strong className="text-white font-mono">{effectiveTicker}</strong>
                        </span>
                      ) : (
                        <span className="text-[10px] text-[#9eacb9]">Câu hỏi toàn thị trường / ngành</span>
                      )}
                      <button
                        type="button"
                        onClick={() => copyText(finalPrompt, `prompt-${item.id}`)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs text-[#ced7e0] hover:text-white hover:bg-white/10 transition-colors cursor-pointer shrink-0"
                      >
                        {copiedItem === `prompt-${item.id}` ? (
                          <>
                            <Check className="size-3 text-emerald-400" />
                            <span className="text-emerald-400 font-semibold">Đã chép câu hỏi</span>
                          </>
                        ) : (
                          <>
                            <Copy className="size-3" />
                            <span>Sao chép câu hỏi</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              5. FAQ SECTION
          ────────────────────────────────────────────────────────────── */}
          <div className="space-y-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <HelpCircle className="size-5 text-emerald-400" />
              <span>Câu hỏi thường gặp về kết nối MCP</span>
            </h2>

            <div className="space-y-2">
              {FAQ_ITEMS.map((item, idx) => {
                const isExpanded = expandedFaq === idx
                return (
                  <div
                    key={idx}
                    className="rounded-2xl border border-white/10 bg-[#141720] overflow-hidden transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => setExpandedFaq(isExpanded ? null : idx)}
                      className="w-full flex items-center justify-between p-4 text-left text-xs sm:text-sm font-semibold text-white hover:bg-white/[0.02] cursor-pointer"
                    >
                      <span>{item.q}</span>
                      {isExpanded ? (
                        <ChevronUp className="size-4 text-emerald-400 shrink-0 ml-2" />
                      ) : (
                        <ChevronDown className="size-4 text-[#9eacb9] shrink-0 ml-2" />
                      )}
                    </button>
                    {isExpanded && (
                      <div className="px-4 pb-4 pt-1 text-xs text-[#9eacb9] leading-relaxed border-t border-white/5">
                        {item.a}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          </div>

          {/* ─────────────────────────────────────────────────────────────
              6. SECURITY COMMITMENT & SUPPORT FOOTER
          ────────────────────────────────────────────────────────────── */}
          <div className="rounded-2xl border border-emerald-500/20 bg-gradient-to-br from-[#141720] to-emerald-950/20 p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h3 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="size-5 text-emerald-400" />
                  <span>Bảo mật dữ liệu tuyệt đối & Hỗ trợ kỹ thuật 24/7</span>
                </h3>
                <p className="text-xs text-[#9eacb9] leading-relaxed max-w-2xl">
                  Dữ Liệu Đầu Tư cam kết không lưu trữ lịch sử hội thoại riêng tư của bạn với Claude, ChatGPT, Gemini hay Grok.
                  Nếu bạn cần hỗ trợ cài đặt hoặc muốn tùy biến thêm chỉ tiêu tài chính, đừng ngần ngại liên hệ chuyên viên.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href="https://zalo.me/0983627018"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 transition-colors shadow-sm"
                >
                  <MessageSquare className="size-4" />
                  <span>Zalo hỗ trợ: 0983.627.018</span>
                </a>
                {!effectiveIsVip && (
                  <Link
                    href="/nang-cap"
                    className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/15 px-4 py-2.5 text-xs font-bold text-amber-300 hover:bg-amber-500/25 transition-colors"
                  >
                    <Crown className="size-3.5" />
                    <span>Xem gói VIP</span>
                  </Link>
                )}
                <Link
                  href={`/stock/${effectiveTicker}`}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-white/5 px-4 py-2.5 text-xs font-semibold text-[#ced7e0] hover:text-white hover:bg-white/10 transition-colors"
                >
                  <span>Xem hồ sơ {effectiveTicker}</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </main>

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        title="Đăng nhập để dùng MCP AI miễn phí"
        subtitle="Nhận ngay 5 lượt hỏi MCP mỗi ngày và đồng bộ tức thì quyền lợi Hội viên VIP trên Gemini, Claude, ChatGPT & Grok"
      />
    </>
  )
}
