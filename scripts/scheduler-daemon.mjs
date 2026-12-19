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

const PYTHON_CMD = process.platform === "win32" ? "python" : "python3";

let lastRunValuationDate = "";
let lastRunCandlesDate = "";
let lastRunIntradayEodDate = "";
let lastRunPriceChangesDate = "";
let lastRunScreenerDate = "";
let lastRunInsiderDate1206 = "";
let lastRunInsiderDate1836 = "";
let lastRunDisclosures1200 = "";
let lastRunDisclosures1800 = "";
let lastRunDisclosures2030 = "";
let lastRunReports2000 = "";
let lastRunFunds2100 = "";
let lastRunShareholdersMonth = "";
let lastRunPowerDataDate0730 = "";
let lastRunDividendDaily = "";
let lastRunPePbWeek = "";
let lastRunCtckQuarter = "";
let lastRunIndustryWeek = "";
let lastRunMacroWeek = "";
let lastRunSeafoodWeek = "";

function getVnNowParts() {
  // Luôn tính theo múi giờ Việt Nam GMT+7 bất kể múi giờ hệ điều hành VPS (UTC)
  const vn = new Date(Date.now() + 7 * 60 * 60 * 1000);
  const year = vn.getUTCFullYear();
  const monthNum = vn.getUTCMonth() + 1;
  const month = String(monthNum).padStart(2, "0");
  const day = String(vn.getUTCDate()).padStart(2, "0");
  const dateStr = `${year}-${month}-${day}`;
  return {
    dateStr,
    monthStr: `${year}-${month}`,
    monthNum,
    dayOfMonth: vn.getUTCDate(),
    dayOfWeek: vn.getUTCDay(), // 0 = CN, 1 = T2 ... 6 = T7
    hours: vn.getUTCHours(),
    minutes: vn.getUTCMinutes(),
  };
}

function runCommand(cmd, taskName) {
  const timeStr = new Date().toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
  console.log(`\n[${timeStr}] ⏳ ĐANG KÍCH HOẠT NHIỆM VỤ TỰ ĐỘNG: ${taskName}...`);
  console.log(`> ${cmd}`);

  exec(cmd, { cwd: ROOT_DIR }, (error, stdout) => {
    const finishTime = new Date().toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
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
  const { dateStr, monthStr, monthNum, dayOfMonth, dayOfWeek, hours, minutes } = getVnNowParts();

  // 0. Dữ liệu Ngành Điện NSMO & Hồ chứa EAV: 07:30 sáng hàng ngày
  if (hours === 7 && minutes === 30 && lastRunPowerDataDate0730 !== dateStr) {
    lastRunPowerDataDate0730 = dateStr;
    runCommand(`${PYTHON_CMD} scripts/sync_nganh_dien_offline.py`, "NGÀNH ĐIỆN NSMO & HỒ CHỨA EAV (07:30 SÁNG)");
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

  // 3c. Biên dịch lại Snapshot Bộ lọc Cổ phiếu (/bo-loc): 16:32 hàng ngày (Sau khi có giá & định giá mới)
  if (hours === 16 && minutes === 32 && lastRunScreenerDate !== dateStr) {
    lastRunScreenerDate = dateStr;
    runCommand("node scripts/sync-screener-snapshot.mjs", "SNAPSHOT BỘ LỌC CỔ PHIẾU /BO-LOC (16:32 CHIỀU)");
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

  // 9. Các tác vụ định kỳ hàng tuần (Chủ nhật rạng sáng giờ VN — thấp điểm truy cập, không ảnh hưởng tốc độ web)
  if (dayOfWeek === 0 && hours === 2 && minutes === 30 && lastRunPePbWeek !== dateStr) {
    lastRunPePbWeek = dateStr;
    runCommand("node scripts/sync-market-stats.mjs --mode=pe-pb", "ĐỊNH GIÁ P/E & P/B VN-INDEX (CHỦ NHẬT 02:30)");
  }

  if (dayOfWeek === 0 && hours === 3 && minutes === 0 && lastRunIndustryWeek !== dateStr) {
    lastRunIndustryWeek = dateStr;
    runCommand("node scripts/sync-industry-data.mjs", "ĐÁNH GIÁ NGÀNH ICB (CHỦ NHẬT 03:00)");
  }

  if (dayOfWeek === 0 && hours === 3 && minutes === 30 && lastRunMacroWeek !== dateStr) {
    lastRunMacroWeek = dateStr;
    runCommand("node scripts/sync-macro-data.mjs", "DỮ LIỆU KINH TẾ VĨ MÔ (CHỦ NHẬT 03:30)");
  }

  if (dayOfWeek === 0 && hours === 4 && minutes === 0 && lastRunSeafoodWeek !== dateStr) {
    lastRunSeafoodWeek = dateStr;
    runCommand("node scripts/sync-thuy-san-vasep.mjs", "NGÀNH THỦY SẢN VASEP (CHỦ NHẬT 04:00)");
  }

  // 10. Tác vụ định kỳ hàng quý: Ngày 10 & 25 các tháng đầu quý (Tháng 1, 4, 7, 10 lúc 04:30 sáng giờ VN)
  // Khớp thời điểm HOSE công bố thị phần tuần đầu quý và 41 CTCK hoàn tất BCTC quý cuối tháng đầu quý
  const isQuarterlyMonth = monthNum === 1 || monthNum === 4 || monthNum === 7 || monthNum === 10;
  if (
    isQuarterlyMonth &&
    (dayOfMonth === 10 || dayOfMonth === 25) &&
    hours === 4 &&
    minutes === 30 &&
    lastRunCtckQuarter !== dateStr
  ) {
    lastRunCtckQuarter = dateStr;
    runCommand(
      "node scripts/sync-market-stats.mjs --mode=ctck",
      "MARGIN 41 CTCK & THỊ PHẦN MÔI GIỚI HOSE (ĐỊNH KỲ QUÝ 04:30)",
    );
  }
}

console.log("===================================================================");
console.log("   🚀 MARKET DATA SCHEDULER DAEMON ĐANG HOẠT ĐỘNG (GMT+7)");
console.log("===================================================================");
console.log(" Lịch trình đã thiết lập:");
console.log("   • 07:30 hàng ngày           : Đồng bộ Ngành Điện NSMO & 16 Hồ chứa EAV");
console.log("   • 12:00 / 18:00 / 20:30     : Cập nhật Công bố thông tin 3 Sàn");
console.log("   • 12:06 / 18:36 hàng ngày   : Cập nhật Giao dịch nội bộ");
console.log("   • 15:15 T2-T6               : Chốt Sổ lệnh đóng cửa & Khớp lệnh 3 Sàn (EOD)");
console.log("   • 15:35 hàng ngày           : Đồng bộ Nến kỹ thuật EOD");
console.log("   • 16:16 / 16:25 / 16:32     : Định giá ➔ Biến động giá ➔ Snapshot Bộ lọc /bo-loc");
console.log("   • 20:00 / 21:00 / 22:30     : Báo cáo CTCK ➔ Quỹ Mở Fmarket ➔ Lịch sử Cổ tức");
console.log("   • Chủ nhật 02:30–04:00      : P/E-P/B VN-Index ➔ Ngành ICB ➔ Vĩ mô ➔ Thủy sản");
console.log("   • Ngày 10 & 25 T1/T4/T7/T10 : Margin 41 CTCK & Thị phần môi giới HOSE (Quý)");
console.log("   • Ngày 1 hàng tháng 23:00   : Cơ cấu Cổ đông lớn & Công ty con");
console.log("-------------------------------------------------------------------");
console.log(`[${new Date().toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}] Daemon đang canh thời gian thực... (Kiểm tra mỗi 30s)`);

// Kiểm tra mỗi 30 giây
setInterval(checkAndRunSchedule, 30000);
checkAndRunSchedule();
