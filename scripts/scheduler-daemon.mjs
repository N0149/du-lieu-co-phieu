/**
 * Market Data Scheduler Daemon
 * Tiến trình ngầm tự động kích hoạt bot theo đúng lịch trình đã cấu hình:
 *   1. 12:06 hàng ngày: Cập nhật Giao dịch nội bộ Lần 1 (Bắt tin sáng, đón đầu phiên chiều)
 *   2. 16:16 hàng ngày: Cập nhật Chỉ số Định giá (P/E, P/B, Vốn hóa, Điểm 360°)
 *   3. 16:25 hàng ngày: Cập nhật Hiệu suất Biến động giá (1W, 1M, 3M, 6M, 1Y, 3Y, YTD)
 *   4. 18:36 hàng ngày: Cập nhật Giao dịch nội bộ Lần 2 (Chốt tin chiều & cả ngày)
 *   5. 21:00 hàng ngày: Cập nhật Dữ liệu Quỹ Mở Fmarket (70 quỹ mở & Top Holdings)
 *   6. 23:00 ngày 1 hàng tháng: Cập nhật Cơ cấu cổ đông lớn & Công ty con
 *
 * Cách chạy:
 *   node scripts/scheduler-daemon.mjs
 *   # hoặc: pnpm scheduler
 */

import { exec } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, "..");

let lastRunValuationDate = "";
let lastRunCandlesDate = "";
let lastRunIntradayEodDate = "";
let lastRunPriceChangesDate = "";
let lastRunInsiderDate1206 = "";
let lastRunInsiderDate1836 = "";
let lastRunDisclosures1200 = "";
let lastRunDisclosures1800 = "";
let lastRunDisclosures2030 = "";
let lastRunReports2000 = "";
let lastRunFunds2100 = "";
let lastRunShareholdersMonth = "";
let lastRunChinaNewsDate0645 = "";
let lastRunDividendDaily = "";

function runCommand(cmd, taskName) {
  const timeStr = new Date().toLocaleTimeString("vi-VN");
  console.log(`\n[${timeStr}] ⏳ ĐANG KÍCH HOẠT NHIỆM VỤ TỰ ĐỘNG: ${taskName}...`);
  console.log(`> ${cmd}`);

  exec(cmd, { cwd: ROOT_DIR }, (error, stdout, stderr) => {
    const finishTime = new Date().toLocaleTimeString("vi-VN");
    if (error) {
      console.error(`[${finishTime}] ❌ LỖI KHI CHẠY ${taskName}:`, error.message);
      return;
    }
    console.log(`[${finishTime}] ✅ HOÀN THÀNH XUẤT SẮC: ${taskName}`);
    if (stdout.trim()) {
      console.log(stdout.trim().split("\n").slice(-3).join("\n"));
    }
  });
}

function checkAndRunSchedule() {
  const now = new Date();
  const dateStr = now.toISOString().split("T")[0]; // YYYY-MM-DD
  const monthStr = dateStr.slice(0, 7); // YYYY-MM
  const dayOfMonth = now.getDate();
  const hours = now.getHours();
  const minutes = now.getMinutes();

  // 0. Điểm tin Trung Quốc 24h (AI & Kinh tế): 06:45 sáng hàng ngày (1 lần/ngày bảo toàn API)
  if (hours === 6 && minutes === 45 && lastRunChinaNewsDate0645 !== dateStr) {
    lastRunChinaNewsDate0645 = dateStr;
    runCommand("node scripts/news/sync-china-news.mjs", "ĐIỂM TIN TRUNG QUỐC 24H (06:45 SÁNG)");
  }

  // 1. Giao dịch nội bộ Lần 1: 12:06 trưa hàng ngày (Đón đầu phiên chiều)
  if (hours === 12 && minutes === 6 && lastRunInsiderDate1206 !== dateStr) {
    lastRunInsiderDate1206 = dateStr;
    runCommand("node scripts/crawl-direct-market.mjs --mode=insider", "GIAO DỊCH NỘI BỘ LẦN 1 (12:06 TRƯA)");
  }

  // 2. Công bố thông tin 3 Sàn Lần 1: 12:00 trưa hàng ngày
  if (hours === 12 && minutes === 0 && lastRunDisclosures1200 !== dateStr) {
    lastRunDisclosures1200 = dateStr;
    runCommand("node scripts/sync-disclosures.mjs", "CÔNG BỐ THÔNG TIN 3 SÀN (12:00 TRƯA)");
  }

  // 2b. Chốt Sổ lệnh đóng cửa & Lịch sử khớp lệnh 3 Sàn (EOD 1 lần/ngày): 15:15 chiều T2-T6
  const dayOfWeek = now.getDay();
  if (dayOfWeek >= 1 && dayOfWeek <= 5 && hours === 15 && minutes === 15 && lastRunIntradayEodDate !== dateStr) {
    lastRunIntradayEodDate = dateStr;
    runCommand("node scripts/sync-intraday-eod.mjs", "CHỐT SỔ LỆNH ĐÓNG CỬA & KHỚP LỆNH 3 SÀN (15:15 CHIỀU)");
  }

  // 3a. Đồng bộ Nến kỹ thuật EOD (1 ngày 1 lần): 15:35 hàng ngày (Sau khi phiên ATC chốt nến ngày)
  if (hours === 15 && minutes === 35 && lastRunCandlesDate !== dateStr) {
    lastRunCandlesDate = dateStr;
    runCommand("node scripts/sync-daily-candles.mjs", "NẾN KỸ THUẬT EOD 1 NGÀY/LẦN (15:35 CHIỀU)");
  }

  // 3. Chỉ số định giá: 16:16 hàng ngày (Sau phiên ATC)
  if (hours === 16 && minutes === 16 && lastRunValuationDate !== dateStr) {
    lastRunValuationDate = dateStr;
    runCommand("node scripts/crawl-direct-market.mjs --mode=valuation", "CHỈ SỐ ĐỊNH GIÁ (16:16)");
  }

  // 3b. Biến động giá 1W, 1M, 3M, 6M, 1Y, 3Y, YTD: 16:25 hàng ngày (Sau khi chốt giá ATC)
  if (hours === 16 && minutes === 25 && lastRunPriceChangesDate !== dateStr) {
    lastRunPriceChangesDate = dateStr;
    runCommand("node scripts/sync-price-changes.mjs", "HIỆU SUẤT BIẾN ĐỘNG GIÁ (16:25 CHIỀU)");
  }

  // 4. Công bố thông tin 3 Sàn Lần 2: 18:00 chiều (Bắt trọn BCTC & Giải trình sau phiên)
  if (hours === 18 && minutes === 0 && lastRunDisclosures1800 !== dateStr) {
    lastRunDisclosures1800 = dateStr;
    runCommand("node scripts/sync-disclosures.mjs", "CÔNG BỐ THÔNG TIN 3 SÀN (18:00 CHIỀU)");
  }

  // 5. Giao dịch nội bộ Lần 2: 18:36 tối hàng ngày (Chốt tin chiều & cả ngày)
  if (hours === 18 && minutes === 36 && lastRunInsiderDate1836 !== dateStr) {
    lastRunInsiderDate1836 = dateStr;
    runCommand("node scripts/crawl-direct-market.mjs --mode=insider", "GIAO DỊCH NỘI BỘ LẦN 2 (18:36 TỐI)");
  }

  // 6a. Báo cáo phân tích CTCK (1 ngày 1 lần): 20:00 tối hàng ngày
  if (hours === 20 && minutes === 0 && lastRunReports2000 !== dateStr) {
    lastRunReports2000 = dateStr;
    runCommand("node scripts/sync-daily-reports.mjs", "BÁO CÁO PHÂN TÍCH CỔ PHIẾU & NGÀNH (20:00 TỐI)");
  }

  // 6b. Công bố thông tin 3 Sàn Lần 3: 20:30 tối (Quét chốt ngày)
  if (hours === 20 && minutes === 30 && lastRunDisclosures2030 !== dateStr) {
    lastRunDisclosures2030 = dateStr;
    runCommand("node scripts/sync-disclosures.mjs", "CÔNG BỐ THÔNG TIN 3 SÀN (20:30 TỐI)");
  }

  // 6c. Dữ liệu Quỹ Mở Fmarket (70 quỹ): 21:00 tối hàng ngày
  if (hours === 21 && minutes === 0 && lastRunFunds2100 !== dateStr) {
    lastRunFunds2100 = dateStr;
    runCommand("node scripts/sync-funds.mjs", "DỮ LIỆU QUỸ MỞ FMARKET (21:00 TỐI)");
  }

  // 7. Cơ cấu cổ đông lớn & Công ty con: Ngày 1 hàng tháng lúc 23:00
  if (dayOfMonth === 1 && hours === 23 && minutes === 0 && lastRunShareholdersMonth !== monthStr) {
    lastRunShareholdersMonth = monthStr;
    runCommand("node scripts/crawl-direct-market.mjs --mode=shareholders", "CỔ ĐÔNG & CÔNG TY CON (NGÀY 1 HÀNG THÁNG)");
  }

  // 8. Lịch sử Cổ tức toàn bộ 3 Sàn: 22:30 tối hàng ngày (1 lần/ngày)
  if (hours === 22 && minutes === 30 && lastRunDividendDaily !== dateStr) {
    lastRunDividendDaily = dateStr;
    runCommand("node scripts/sync-all-dividends.mjs", "LỊCH SỬ CỔ TỨC TOÀN BỘ 3 SÀN (22:30 HÀNG NGÀY)");
  }
}

console.log("===================================================================");
console.log("   🚀 MARKET DATA SCHEDULER DAEMON ĐANG HOẠT ĐỘNG");
console.log("===================================================================");
console.log(" Lịch trình đã thiết lập:");
console.log("   • 12:00 hàng ngày           : Cập nhật Công bố thông tin 3 Sàn (Lần 1)");
console.log("   • 12:06 hàng ngày           : Cập nhật Giao dịch nội bộ (Lần 1 - Đón phiên chiều)");
console.log("   • 15:15 T2-T6               : Chốt Sổ lệnh đóng cửa & Khớp lệnh 3 Sàn (EOD ~1.520 mã)");
console.log("   • 15:35 hàng ngày           : Đồng bộ Nến kỹ thuật EOD (1 ngày/lần, lưu cache đĩa 0ms)");
console.log("   • 16:16 hàng ngày           : Cập nhật Chỉ số Định giá (P/E, P/B, Điểm 360°)");
console.log("   • 18:00 hàng ngày           : Cập nhật Công bố thông tin 3 Sàn (Lần 2 - Bắt BCTC/Giải trình)");
console.log("   • 18:36 hàng ngày           : Cập nhật Giao dịch nội bộ (Lần 2 - Chốt ngày)");
console.log("   • 20:00 hàng ngày           : Cập nhật Báo cáo phân tích Cổ phiếu & Ngành (1 ngày 1 lần)");
console.log("   • 20:30 hàng ngày           : Cập nhật Công bố thông tin 3 Sàn (Lần 3 - Chốt tối)");
console.log("   • 21:00 hàng ngày           : Cập nhật Dữ liệu Quỹ Mở Fmarket (70 Quỹ)");
console.log("   • 22:30 hàng ngày           : Đồng bộ Lịch sử Cổ tức toàn bộ 3 Sàn (1 lần/ngày)");
console.log("   • 23:00 ngày 1 hàng tháng   : Cập nhật Cơ cấu Cổ đông & Công ty con");
console.log("-------------------------------------------------------------------");
console.log(`[${new Date().toLocaleTimeString("vi-VN")}] Daemon đang canh thời gian thực... (Kiểm tra mỗi 30s)`);

// Kiểm tra mỗi 30 giây
setInterval(checkAndRunSchedule, 30000);
checkAndRunSchedule();
