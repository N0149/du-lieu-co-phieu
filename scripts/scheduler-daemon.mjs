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
let lastRunDisclosures0930 = "";
let lastRunDisclosures1200 = "";
let lastRunDisclosures1430 = "";
let lastRunDisclosures1645 = "";
let lastRunDisclosures1800 = "";
let lastRunDisclosures2030 = "";
let lastRunEarningsDeltaKey = "";
let lastRunEarningsNightBatch = "";
let lastRunBusinessPlansWeek = "";
let lastRunValuationFullWeek = "";
let lastRunReports2000 = "";
let lastRunFunds2100 = "";
let lastRunShareholdersMonth = "";
let lastRunPowerDataDate0730 = "";
let lastRunPowerDataDate1330 = "";
let lastRunPowerDataDate2100 = "";
let lastRunCommodities0630 = "";
let lastRunCommodities1535 = "";
let lastRunDividendDaily = "";
let lastRunForeignFlowDaily = "";
let lastRunPePbDaily = "";
let lastRunIndustryDaily = "";
let lastRunPePbWeek = "";
let lastRunCtckQuarter = "";
let lastRunIndustryWeek = "";
let lastRunMacroWeek = "";
let lastRunMacroMonthly = "";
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

  // Nhận diện mùa cao điểm BCTC: Tháng 1–2 (Q4 & Kiểm toán), 4–5 (Q1), 7–8 (Q2), 10–11 (Q3), và từ 26/12 (đón sớm Q4)
  const isEarningsSeason =
    monthNum === 1 ||
    monthNum === 2 ||
    monthNum === 4 ||
    monthNum === 5 ||
    monthNum === 7 ||
    monthNum === 8 ||
    monthNum === 10 ||
    monthNum === 11 ||
    (monthNum === 12 && dayOfMonth >= 26);

  // 0a. MÙA BCTC — Quét vét theo lô nhỏ (tối đa 250 mã chưa có số) lúc 01:30 sáng thấp điểm (concurrency=2, không nghẽn mạng)
  if (isEarningsSeason && hours === 1 && minutes === 30 && lastRunEarningsNightBatch !== dateStr) {
    lastRunEarningsNightBatch = dateStr;
    runCommand(
      "node scripts/sync-earnings-smart.mjs --mode=missing-batch --limit=250 --concurrency=2 --delay=220 --rebuild-screener",
      "QUÉT VÉT BCTC MÙA BÁO CÁO (01:30 SÁNG · LÔ 250 MÃ AN TOÀN)"
    );
  }

  // 0b. MÙA BCTC — Tăng cường quét CBTT 3 Sàn thêm 3 khung giờ vàng nộp BCTC: 09:30, 14:30, 16:45
  if (isEarningsSeason && hours === 9 && minutes === 30 && lastRunDisclosures0930 !== dateStr) {
    lastRunDisclosures0930 = dateStr;
    runCommand("node scripts/sync-disclosures.mjs", "CÔNG BỐ THÔNG TIN 3 SÀN MÙA BCTC (09:30 SÁNG)");
  }
  if (isEarningsSeason && hours === 14 && minutes === 30 && lastRunDisclosures1430 !== dateStr) {
    lastRunDisclosures1430 = dateStr;
    runCommand("node scripts/sync-disclosures.mjs", "CÔNG BỐ THÔNG TIN 3 SÀN MÙA BCTC (14:30 CHIỀU)");
  }
  if (isEarningsSeason && hours === 16 && minutes === 45 && lastRunDisclosures1645 !== dateStr) {
    lastRunDisclosures1645 = dateStr;
    runCommand("node scripts/sync-disclosures.mjs", "CÔNG BỐ THÔNG TIN 3 SÀN MÙA BCTC (16:45 SAU PHIÊN)");
  }

  // 0c. MÙA BCTC — Đánh tỉa DELTA thông minh (chỉ cào đúng mã vừa ra CBTT/PDF, ~10-25s/lượt, không bao giờ nghẽn mạng)
  // Chạy sau các khung CBTT đúng 8 phút: 09:38, 12:08, 14:38, 16:53, 18:08, 20:38 (ngoài mùa chỉ chạy 1 lần lúc 20:38)
  const deltaSlots = isEarningsSeason
    ? [
        { h: 9, m: 38, rebuild: false },
        { h: 12, m: 8, rebuild: false },
        { h: 14, m: 38, rebuild: false },
        { h: 16, m: 53, rebuild: true },
        { h: 18, m: 8, rebuild: false },
        { h: 20, m: 38, rebuild: true },
      ]
    : [{ h: 20, m: 38, rebuild: true }];

  for (const slot of deltaSlots) {
    const slotKey = `${dateStr}-${slot.h}:${slot.m}`;
    if (hours === slot.h && minutes === slot.m && lastRunEarningsDeltaKey !== slotKey) {
      lastRunEarningsDeltaKey = slotKey;
      const rebuildFlag = slot.rebuild ? " --rebuild-screener" : "";
      runCommand(
        `node scripts/sync-earnings-smart.mjs --mode=delta --concurrency=2 --delay=200${rebuildFlag}`,
        `ĐỒNG BỘ DELTA BCTC MÃ MỚI RA (${String(slot.h).padStart(2, "0")}:${String(slot.m).padStart(2, "0")})`
      );
    }
  }

  // 0d. Kế hoạch Kinh doanh (ĐHĐCĐ): Thứ 7 hàng tuần lúc 03:00 sáng (thấp điểm)
  if (dayOfWeek === 6 && hours === 3 && minutes === 0 && lastRunBusinessPlansWeek !== dateStr) {
    lastRunBusinessPlansWeek = dateStr;
    runCommand(
      "node scripts/crawl-business-plans.mjs",
      "KẾ HOẠCH KINH DOANH ĐHĐCĐ TOÀN THỊ TRƯỜNG (THỨ 7 · 03:00)"
    );
  }

  // 0d2. Quét định giá toàn bộ 1.560 mã (phủ ngoài Top 150): Thứ 7 hàng tuần lúc 02:00 sáng (thấp điểm)
  if (dayOfWeek === 6 && hours === 2 && minutes === 0 && lastRunValuationFullWeek !== dateStr) {
    lastRunValuationFullWeek = dateStr;
    runCommand(
      "node scripts/crawl-direct-market.mjs --mode=valuation --all",
      "ĐỊNH GIÁ TOÀN THỊ TRƯỜNG 1.560 MÃ (THỨ 7 · 02:00)"
    );
  }

  // 0e. Bảng giá 52 Hàng hóa Toàn cầu (/hang-hoa): 2 lượt/ngày
  //     - 06:30 sáng VN: Chốt trọn phiên Mỹ/Âu (CME/ICE/NYMEX/COMEX) đêm trước
  //     - 15:35 chiều VN: Chốt trọn phiên Trung Quốc (SHFE/DCE/CZCE) buổi chiều
  if (hours === 6 && minutes === 30 && lastRunCommodities0630 !== dateStr) {
    lastRunCommodities0630 = dateStr;
    runCommand("node scripts/sync-commodities.mjs", "BẢNG GIÁ 52 HÀNG HÓA TOÀN CẦU — CHỐT PHIÊN MỸ/ÂU (06:30 SÁNG)");
  }
  if (hours === 15 && minutes === 35 && lastRunCommodities1535 !== dateStr) {
    lastRunCommodities1535 = dateStr;
    runCommand("node scripts/sync-commodities.mjs", "BẢNG GIÁ 52 HÀNG HÓA TOÀN CẦU — CHỐT PHIÊN TRUNG QUỐC (15:35 CHIỀU)");
  }

  // 0. Dữ liệu Ngành Điện NSMO, Hồ chứa EAV & NOAA ENSO: 3 lượt/ngày (07:30 sáng chốt T-1, 13:30 bắt Solar Valley, 21:00 chốt SMP đỉnh tối)
  if (hours === 7 && minutes === 30 && lastRunPowerDataDate0730 !== dateStr) {
    lastRunPowerDataDate0730 = dateStr;
    runCommand(`${PYTHON_CMD} scripts/sync_nganh_dien_offline.py`, "NGÀNH ĐIỆN NSMO, EAV & ENSO (07:30 SÁNG)");
  }
  if (hours === 13 && minutes === 30 && lastRunPowerDataDate1330 !== dateStr) {
    lastRunPowerDataDate1330 = dateStr;
    runCommand(`${PYTHON_CMD} scripts/sync_nganh_dien_offline.py`, "NGÀNH ĐIỆN NSMO SMP SOLAR VALLEY (13:30 CHIỀU)");
  }
  if (hours === 21 && minutes === 0 && lastRunPowerDataDate2100 !== dateStr) {
    lastRunPowerDataDate2100 = dateStr;
    runCommand(`${PYTHON_CMD} scripts/sync_nganh_dien_offline.py`, "NGÀNH ĐIỆN NSMO CHỐT SMP ĐỈNH TỐI (21:00 TỐI)");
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

  // 3d. Khối ngoại 3 sàn & Thanh khoản VN-Index (/thi-truong): 16:40 chiều T2-T6
  if (dayOfWeek >= 1 && dayOfWeek <= 5 && hours === 16 && minutes === 40 && lastRunForeignFlowDaily !== dateStr) {
    lastRunForeignFlowDaily = dateStr;
    runCommand("node scripts/sync-foreign-flow.mjs", "GIAO DỊCH KHỐI NGOẠI & THANH KHOẢN VN-INDEX (16:40 CHIỀU)");
  }

  // 4. Công bố thông tin 3 Sàn Lần 2: 18:00 chiều (Bắt trọn BCTC & Giải trình sau phiên)
  if (hours === 18 && minutes === 0 && lastRunDisclosures1800 !== dateStr) {
    lastRunDisclosures1800 = dateStr;
    runCommand("node scripts/sync-disclosures.mjs", "CÔNG BỐ THÔNG TIN 3 SÀN (18:00 CHIỀU)");
  }

  // 4b. Định giá P/E & P/B VN-Index hàng ngày sau phiên: 18:10 chiều T2-T6
  if (dayOfWeek >= 1 && dayOfWeek <= 5 && hours === 18 && minutes === 10 && lastRunPePbDaily !== dateStr) {
    lastRunPePbDaily = dateStr;
    runCommand("node scripts/sync-market-stats.mjs --mode=pe-pb", "ĐỊNH GIÁ P/E & P/B VN-INDEX HÀNG NGÀY (18:10)");
  }

  // 4b2. Đánh giá Ngành ICB & Định giá theo ngành (/nganh) hàng ngày sau phiên: 18:15 chiều T2-T6
  if (dayOfWeek >= 1 && dayOfWeek <= 5 && hours === 18 && minutes === 15 && lastRunIndustryDaily !== dateStr) {
    lastRunIndustryDaily = dateStr;
    runCommand("node scripts/sync-industry-data.mjs", "ĐÁNH GIÁ NGÀNH ICB HÀNG NGÀY (18:15)");
  }

  // 4c. Kinh tế Vĩ mô ngày công bố TCTK (Ngày 6 & 7 hàng tháng lúc 19:00)
  if ((dayOfMonth === 6 || dayOfMonth === 7) && hours === 19 && minutes === 0 && lastRunMacroMonthly !== dateStr) {
    lastRunMacroMonthly = dateStr;
    runCommand("node scripts/sync-macro-data.mjs", "DỮ LIỆU KINH TẾ VĨ MÔ KỲ CÔNG BỐ TCTK (NGÀY 6-7 HÀNG THÁNG)");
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

  // 7. Cơ cấu cổ đông lớn & Công ty con toàn thị trường: Ngày 1 hàng tháng lúc 23:00
  if (dayOfMonth === 1 && hours === 23 && minutes === 0 && lastRunShareholdersMonth !== monthStr) {
    lastRunShareholdersMonth = monthStr;
    runCommand("node scripts/crawl-direct-market.mjs --mode=shareholders --all", "CỔ ĐÔNG & CÔNG TY CON TOÀN THỊ TRƯỜNG (NGÀY 1 HÀNG THÁNG)");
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
console.log("   • 06:30 & 15:35 hàng ngày   : Đồng bộ Bảng giá 52 Hàng hóa Toàn cầu (/hang-hoa)");
console.log("   • 07:30 / 13:30 / 21:00     : Đồng bộ Ngành Điện NSMO (SMP 48 chu kỳ), EAV & NOAA ENSO");
console.log("   • MÙA BCTC (T1-2/4-5/7-8/10-11): CBTT 6 lần/ngày (09:30/12:00/14:30/16:45/18:00/20:30)");
console.log("   • MÙA BCTC (Đánh tỉa Delta) : +8 phút sau CBTT chỉ cào mã mới ra (0 nghẽn mạng)");
console.log("   • MÙA BCTC (01:30 sáng)     : Quét vét tối đa 250 mã chưa có số (thấp điểm)");
console.log("   • Thứ 7 03:00 sáng          : Cập nhật Kế hoạch Kinh doanh ĐHĐCĐ");
console.log("   • 12:00 / 18:00 / 20:30     : Cập nhật Công bố thông tin 3 Sàn (ngày thường)");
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
