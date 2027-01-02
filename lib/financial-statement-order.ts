/**
 * Chuẩn hóa thứ tự dòng BCTC theo chuẩn VAS (TT200 / TT49 Ngân hàng / TT334 CTCK / TT232 Bảo hiểm)
 * Khắc phục triệt để tình trạng dữ liệu nguồn kbs+vci bị lưu theo thứ tự bảng chữ cái A-Z.
 * Đồng thời cung cấp hàm trích xuất chỉ tiêu cốt lõi cho Cặp Card Tóm Tắt Tài Chính (kiểu FireAnt).
 */

import type { RawFinancialStatementData } from "@/lib/financial-statements-db";

/**
 * Nhận diện doanh nghiệp chỉ công bố BCTC theo năm (hoặc số liệu quý đã ngừng/lạc hậu từ nhiều năm trước).
 * Ví dụ điển hình: NAS (quý dừng ở 2017, năm có đến 2025), VES, GVT, HLB...
 * Giúp tự động mở BCTC và Biểu đồ theo Năm mà không cần người dùng chọn thủ công.
 */
export function isAnnualFinancialCompany(
  quarterData?: { fiscalDates?: string[] } | null,
  annualData?: { fiscalDates?: string[] } | null
): boolean {
  const qDates = quarterData?.fiscalDates || [];
  const aDates = annualData?.fiscalDates || [];
  const qLen = qDates.length;
  const aLen = aDates.length;

  if (aLen === 0) return false;
  if (qLen === 0) return true;

  const latestQ = qDates[qLen - 1];
  const latestA = aDates[aLen - 1];
  const qYear = parseInt(latestQ.slice(0, 4), 10);
  const aYear = parseInt(latestA.slice(0, 4), 10);

  if (aYear > qYear) return true;
  if (qLen <= 4 && aLen >= 4 && aYear >= qYear) return true;

  return false;
}

export type CompanyFinancialSector = "normal" | "bank" | "securities" | "insurance";

function normalizeName(name: string): string {
  return String(name || "")
    .replace(/^_+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

export function detectFinancialSector(
  kqkd: any[][] = [],
  cdkt: any[][] = []
): CompanyFinancialSector {
  const kqNames = kqkd.map((r) => normalizeName(r[0]));
  const cdNames = cdkt.map((r) => normalizeName(r[0]));

  if (
    kqNames.some((n) => n.includes("thu nhập lãi thuần") || n.includes("chi phí dự phòng rủi ro tín dụng")) ||
    (cdNames.some((n) => n.includes("cho vay khách hàng")) &&
      cdNames.some((c) => c.includes("tiền gửi của khách hàng")))
  ) {
    return "bank";
  }

  if (
    kqNames.some((n) => n.includes("doanh thu phí bảo hiểm") || n.includes("bồi thường bảo hiểm")) ||
    cdNames.some((n) => n.includes("dự phòng nghiệp vụ bảo hiểm") || n === "dự phòng nghiệp vụ")
  ) {
    return "insurance";
  }

  if (
    kqNames.some(
      (n) =>
        n.includes("nghiệp vụ môi giới chứng khoán") ||
        n.includes("chi phí hoạt động tự doanh") ||
        n.includes("tài sản tài chính fvtpl") ||
        n === "doanh thu hoạt động"
    ) ||
    cdNames.some(
      (n) =>
        n.includes("tài sản của công ty chứng khoán") ||
        n.includes("cho vay hoạt động ký quỹ")
    ) ||
    (kqNames.length === 0 &&
      cdkt.some((r) => {
        const n = normalizeName(r[0]);
        return (
          (n.includes("tài sản tài chính ghi nhận thông qua lãi") || n.includes("tài sản tài chính fvtpl")) &&
          hasAnyNonZeroValue(r)
        );
      }))
  ) {
    return "securities";
  }

  return "normal";
}

function hasAnyNonZeroValue(row: any[]): boolean {
  for (let i = 3; i < row.length; i++) {
    const v = row[i];
    if (v != null && Number(v) !== 0 && !Number.isNaN(Number(v))) return true;
  }
  return false;
}

/**
 * Loại bỏ các dòng trùng tên hoàn toàn mà chỉ chứa toàn 0 / null (thường xuất hiện trong dữ liệu kbs+vci).
 */
function deduplicateEmptyDuplicateRows(rows: any[][]): any[][] {
  const counts = new Map<string, number>();
  for (const r of rows) {
    const k = normalizeName(r[0]);
    counts.set(k, (counts.get(k) || 0) + 1);
  }

  const seenNonEmpty = new Set<string>();
  const keptForKey = new Map<string, number>();
  const result: any[][] = [];

  for (const r of rows) {
    const k = normalizeName(r[0]);
    const total = counts.get(k) || 1;
    if (total === 1) {
      result.push(r);
      continue;
    }

    // Với tên dòng xuất hiện nhiều lần:
    // Nếu các dòng này là các mục con hợp lệ lặp lại trong CDKT (Nguyên giá, Giá trị hao mòn luỹ kế, Hàng tồn kho...)
    // thì không xóa ở CDKT — hàm này chỉ dùng cho KQKD.
    const nonZero = hasAnyNonZeroValue(r);
    if (nonZero) {
      seenNonEmpty.add(k);
      keptForKey.set(k, (keptForKey.get(k) || 0) + 1);
      result.push(r);
    } else if (!seenNonEmpty.has(k) && (keptForKey.get(k) || 0) === 0) {
      // Nếu chưa có dòng non-zero nào, kiểm tra xem phía sau có dòng non-zero cùng tên không
      const hasLaterNonZero = rows.some((other) => other !== r && normalizeName(other[0]) === k && hasAnyNonZeroValue(other));
      if (!hasLaterNonZero) {
        keptForKey.set(k, 1);
        result.push(r);
      }
    }
  }

  return result;
}

function getKqkdPriorityNormal(n: string): number {
  if (n === "doanh thu bán hàng và cung cấp dịch vụ" || n === "tổng doanh thu hoạt động kinh doanh" || n === "doanh số") return 10;
  if (n.includes("các khoản giảm trừ doanh thu")) return 20;
  if (n.includes("doanh thu thuần")) return 30;
  if (n === "giá vốn hàng bán" || n.startsWith("giá vốn")) return 40;
  if (n.includes("lợi nhuận gộp") || n.includes("lãi gộp")) return 50;
  if (n.includes("doanh thu hoạt động tài chính") || n.includes("thu nhập tài chính")) return 60;
  if (n === "chi phí tài chính") return 70;
  if (n.includes("chi phí lãi vay")) return 75;
  if (n.includes("liên doanh") || n.includes("liên kết")) {
    if (n.includes("trước 2015")) return 135;
    return 80;
  }
  if (n === "chi phí bán hàng") return 90;
  if (n === "chi phí quản lý doanh nghiệp" || n.includes("chi phí quản lý")) return 100;
  if (n.includes("lợi nhuận thuần từ hoạt động kinh doanh") || n.includes("lãi/(lỗ) từ hoạt động kinh doanh")) return 110;
  if (n === "thu nhập khác") return 120;
  if (n === "chi phí khác") return 125;
  if (n.includes("lợi nhuận khác") || n.includes("thu nhập khác, ròng")) return 130;
  if (n.includes("tổng lợi nhuận kế toán trước thuế") || n.includes("lợi nhuận kế toán trước thuế") || n.includes("lợi nhuận trước thuế")) return 140;
  if (n === "chi phí thuế thu nhập doanh nghiệp" || n === "chi phí thuế tndn") return 150;
  if (n.includes("thuế") && (n.includes("hiện hành") || n.includes("hiện thời"))) return 155;
  if (n.includes("thuế") && n.includes("hoãn lại")) return 158;
  if (n === "lợi nhuận sau thuế thu nhập doanh nghiệp" || n === "lãi/(lỗ) thuần sau thuế" || n === "lợi nhuận sau thuế") return 160;
  if (n.includes("cổ đông không kiểm soát") || n.includes("cổ đông thiểu số")) return 165;
  if (n.includes("cổ đông công ty mẹ") || n.includes("cổ đông của công ty mẹ") || n.includes("lợi nhuận sau thuế của công ty mẹ")) return 170;
  if (n.includes("lãi cơ bản trên cổ phiếu")) return 180;
  if (n.includes("lãi suy giảm trên cổ phiếu")) return 190;
  return 500;
}

function getKqkdPriorityBank(n: string): number {
  if (n.includes("thu nhập lãi và các khoản")) return 10;
  if (n.includes("chi phí lãi và các chi phí")) return 20;
  if (n === "thu nhập lãi thuần") return 30;
  if (n.includes("thu nhập từ hoạt động dịch vụ")) return 40;
  if (n.includes("chi phí hoạt động dịch vụ")) return 45;
  if (n.includes("lãi thuần từ hoạt động dịch vụ") || n.includes("lãi/(lỗ) thuần từ hoạt động dịch vụ")) return 50;
  if (n.includes("ngoại hối")) return 60;
  if (n.includes("chứng khoán kinh doanh")) return 70;
  if (n.includes("chứng khoán đầu tư")) return 80;
  if (n === "thu nhập khác") return 90;
  if (n === "chi phí khác") return 95;
  if (n.includes("lãi thuần từ hoạt động khác") || n.includes("hoạt động khác")) return 100;
  if (n.includes("góp vốn, mua cổ phần")) return 110;
  if (n === "tổng thu nhập hoạt động") return 120;
  if (n === "chi phí hoạt động") return 130;
  if (n.includes("trước chi phí dự phòng rủi ro tín dụng")) return 140;
  if (n.includes("dự phòng rủi ro tín dụng")) return 150;
  if (n.includes("tổng lợi nhuận kế toán trước thuế") || n.includes("lợi nhuận trước thuế")) return 160;
  if (n === "chi phí thuế thu nhập doanh nghiệp" || n === "chi phí thuế tndn") return 170;
  if (n.includes("thuế") && (n.includes("hiện hành") || n.includes("hiện thời"))) return 175;
  if (n.includes("thuế") && n.includes("hoãn lại")) return 178;
  if (n === "lợi nhuận sau thuế thu nhập doanh nghiệp" || n === "lãi/(lỗ) thuần sau thuế") return 180;
  if (n.includes("cổ đông không kiểm soát") || n.includes("cổ đông thiểu số")) return 185;
  if (n.includes("cổ đông công ty mẹ") || n.includes("cổ đông của công ty mẹ")) return 190;
  if (n.includes("lãi cơ bản trên cổ phiếu")) return 200;
  if (n.includes("lãi suy giảm trên cổ phiếu")) return 210;
  return 500;
}

function getKqkdPrioritySecurities(n: string): number {
  if (n === "doanh thu hoạt động") return 10;
  if (n.startsWith("lãi từ các tài sản tài chính ghi nhận")) return 12;
  if (n.startsWith("lãi bán các tài sản tài chính")) return 13;
  if (n.startsWith("chênh lệch tăng đánh giá lại")) return 14;
  if (n.startsWith("cổ tức, tiền lãi phát sinh")) return 15;
  if (n.startsWith("lãi từ các khoản đầu tư nắm giữ")) return 16;
  if (n.startsWith("lãi từ các khoản cho vay")) return 17;
  if (n.startsWith("lãi từ các tài sản tài chính sẵn sàng")) return 18;
  if (n.startsWith("lãi từ các công cụ")) return 19;
  if (n.includes("doanh thu nghiệp vụ môi giới")) return 20;
  if (n.includes("doanh thu nghiệp vụ bảo lãnh")) return 21;
  if (n.includes("doanh thu nghiệp vụ tư vấn")) return 22;
  if (n.includes("doanh thu lưu ký")) return 23;
  if (n.includes("doanh thu hoạt động tư vấn tài chính")) return 24;
  if (n.includes("doanh thu hoạt động ủy thác")) return 25;
  if (n.startsWith("doanh thu")) return 28;
  if (n.includes("các khoản giảm trừ doanh thu")) return 30;
  if (n === "doanh thu thuần về hoạt động kinh doanh") return 35;
  if (n === "chi phí hoạt động") return 40;
  if (n.startsWith("lỗ các tài sản tài chính") || n.startsWith("lỗ bán các tài sản") || n.startsWith("chênh lệch giảm đánh giá")) return 42;
  if (n.includes("cp dự phòng tstc") || n.includes("chi phí dự phòng")) return 45;
  if (n.includes("chi phí nghiệp vụ môi giới")) return 46;
  if (n.includes("chi phí hoạt động tự doanh")) return 47;
  if (n.includes("chi phí nghiệp vụ") || n.includes("chi phí hoạt động")) return 48;
  if (n.startsWith("lỗ ")) return 49;
  if (n === "kết quả hoạt động" || n.includes("lợi nhuận gộp")) return 55;
  if (n.includes("doanh thu hoạt động tài chính")) return 60;
  if (n === "chi phí tài chính") return 70;
  if (n === "chi phí lãi vay" || n.includes("chi phí lãi vay")) return 75;
  if (n.includes("liên doanh") || n.includes("liên kết")) return 80;
  if (n === "chi phí bán hàng") return 90;
  if (n === "chi phí quản lý doanh nghiệp") return 100;
  if (n.includes("thu nhập khác")) return 115;
  if (n.includes("chi phí khác")) return 118;
  if (n.includes("lợi nhuận khác")) return 120;
  if (n.includes("tổng lợi nhuận kế toán trước thuế") || n.includes("lợi nhuận trước thuế")) return 140;
  if (n === "lợi nhuận đã thực hiện") return 142;
  if (n === "lợi nhuận chưa thực hiện") return 144;
  if (n === "chi phí thuế thu nhập doanh nghiệp" || n === "chi phí thuế tndn") return 150;
  if (n.includes("thuế") && (n.includes("hiện hành") || n.includes("hiện thời"))) return 155;
  if (n.includes("thuế") && n.includes("hoãn lại")) return 158;
  if (n === "lợi nhuận sau thuế thu nhập doanh nghiệp" || n === "lãi/(lỗ) thuần sau thuế" || n === "lợi nhuận sau thuế") return 160;
  if (n.includes("cổ đông không kiểm soát") || n.includes("cổ đông thiểu số")) return 165;
  if (n.includes("cổ đông công ty mẹ") || n.includes("cổ đông của công ty mẹ")) return 170;
  if (n.includes("thu nhập (lỗ) toàn diện khác")) return 175;
  if (n.includes("tổng thu nhập toàn diện")) return 178;
  if (n.includes("lãi cơ bản trên cổ phiếu")) return 185;
  if (n.includes("lãi suy giảm trên cổ phiếu")) return 190;
  return 125;
}

function getKqkdPriorityInsurance(n: string): number {
  if (n === "doanh thu phí bảo hiểm thuần" || n === "doanh thu từ phí bảo hiểm") return 10;
  if (n.includes("thu phí bảo hiểm gốc")) return 12;
  if (n.includes("thu phí nhận tái bảo hiểm")) return 14;
  if (n.includes("phí nhượng tái bảo hiểm")) return 16;
  if (n === "doanh thu thuần từ hoạt động kinh doanh bảo hiểm") return 20;
  if (n.includes("tổng chi bồi thường")) return 30;
  if (n.includes("tổng chi trực tiếp hoạt động kinh doanh bảo hiểm")) return 35;
  if (n === "lợi nhuận gộp hoạt động kinh doanh bảo hiểm") return 45;
  if (n === "lợi nhuận thuần hoạt động kinh doanh bảo hiểm") return 50;
  if (n.includes("doanh thu hoạt động tài chính")) return 60;
  if (n === "chi phí tài chính") return 70;
  if (n === "lợi nhuận hoạt động tài chính") return 75;
  if (n === "chi phí bán hàng") return 90;
  if (n === "chi phí quản lý doanh nghiệp") return 100;
  if (n.includes("thu nhập khác")) return 115;
  if (n.includes("chi phí khác")) return 118;
  if (n.includes("lợi nhuận khác")) return 120;
  if (n.includes("tổng lợi nhuận kế toán trước thuế") || n.includes("lợi nhuận trước thuế")) return 140;
  if (n === "chi phí thuế thu nhập doanh nghiệp" || n === "chi phí thuế tndn") return 150;
  if (n.includes("thuế") && (n.includes("hiện hành") || n.includes("hiện thời"))) return 155;
  if (n.includes("thuế") && n.includes("hoãn lại")) return 158;
  if (n === "lợi nhuận sau thuế thu nhập doanh nghiệp" || n === "lãi/(lỗ) thuần sau thuế" || n === "lợi nhuận sau thuế") return 160;
  if (n.includes("cổ đông không kiểm soát") || n.includes("cổ đông thiểu số")) return 165;
  if (n.includes("cổ đông công ty mẹ") || n.includes("cổ đông của công ty mẹ")) return 170;
  if (n.includes("lãi cơ bản trên cổ phiếu")) return 180;
  if (n.includes("lãi suy giảm trên cổ phiếu")) return 190;
  return 125;
}

/**
 * Kiểm tra xem bảng KQKD có đang bị xếp sai thứ tự (ví dụ A-Z như kbs+vci) hay không.
 */
function isKqkdDisordered(rows: any[][], sector: CompanyFinancialSector): boolean {
  if (rows.length < 4) return false;
  const first = normalizeName(rows[0][0]);
  // Nếu dòng đầu tiên là Chi phí bán hàng / Chi phí hoạt động / Bồi thường... thì chắc chắn bị xếp A-Z
  if (
    first.startsWith("chi phí") ||
    first.startsWith("bồi thường") ||
    first.startsWith("chênh lệch")
  ) {
    return true;
  }

  // Kiểm tra vị trí Doanh thu vs Lợi nhuận trước thuế / LNST
  const revIdx = rows.findIndex((r) => {
    const n = normalizeName(r[0]);
    if (sector === "bank") return n.includes("thu nhập lãi và các khoản") || n === "thu nhập lãi thuần";
    if (sector === "securities") return n === "doanh thu hoạt động";
    if (sector === "insurance") return n.includes("doanh thu phí bảo hiểm") || n.includes("doanh thu thuần từ hoạt động kinh doanh bảo hiểm");
    return n.includes("doanh thu bán hàng") || n.includes("doanh thu thuần") || n.includes("tổng doanh thu hoạt động");
  });
  const costIdx = rows.findIndex((r) => {
    const n = normalizeName(r[0]);
    return n === "chi phí bán hàng" || n === "chi phí quản lý doanh nghiệp" || n === "chi phí hoạt động";
  });
  if (revIdx > 0 && costIdx >= 0 && costIdx < revIdx) return true;

  return false;
}

export function sortKqkdRows(rows: any[][], cdktRows: any[][] = []): any[][] {
  if (!rows || rows.length === 0) return [];
  const sector = detectFinancialSector(rows, cdktRows);

  if (!isKqkdDisordered(rows, sector)) {
    return rows;
  }

  const deduped = deduplicateEmptyDuplicateRows(rows);

  const getPriority = (n: string) => {
    if (sector === "bank") return getKqkdPriorityBank(n);
    if (sector === "securities") return getKqkdPrioritySecurities(n);
    if (sector === "insurance") return getKqkdPriorityInsurance(n);
    return getKqkdPriorityNormal(n);
  };

  return deduped
    .map((row, origIdx) => ({
      row,
      origIdx,
      priority: getPriority(normalizeName(row[0])),
    }))
    .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.origIdx - b.origIdx))
    .map((x) => x.row);
}

/**
 * Kiểm tra xem CDKT có đang bị xếp A-Z (như kbs+vci) hay không.
 */
function isCdktDisordered(rows: any[][]): boolean {
  if (rows.length < 10) return false;
  const first = normalizeName(rows[0][0]);
  // Chuẩn VAS: dòng đầu tiên luôn là Tài sản ngắn hạn / Tài sản / Tiền mặt tại quỹ (bank)
  if (
    first.includes("tài sản ngắn hạn") ||
    first.includes("tài sản của công ty chứng khoán") ||
    first === "tài sản" ||
    first.startsWith("a. tài sản") ||
    first.includes("tiền mặt, vàng bạc")
  ) {
    return false;
  }
  const tsnhIdx = rows.findIndex((r) => normalizeName(r[0]) === "tài sản ngắn hạn");
  const totalAssetIdx = rows.findIndex(
    (r) => normalizeName(r[0]) === "tổng cộng tài sản" || normalizeName(r[0]) === "tổng tài sản"
  );
  // Nếu Tài sản ngắn hạn nằm tận sâu (vd dòng 88) hoặc Tổng tài sản đứng trước Tài sản ngắn hạn -> A-Z
  if (tsnhIdx > 5) return true;
  if (totalAssetIdx >= 0 && tsnhIdx > totalAssetIdx) return true;
  // Ngân hàng / CTCK không có Tài sản ngắn hạn nhưng bị xếp A-Z
  if (
    first.startsWith("bảo lãnh") ||
    first.startsWith("bất động sản") ||
    first.startsWith("chi phí") ||
    first.startsWith("cam kết") ||
    first.startsWith("các khoản nợ") ||
    first.startsWith("các khoản cho vay") ||
    first.startsWith("cho vay") ||
    first.startsWith("chứng khoán") ||
    first.startsWith("cổ phiếu") ||
    first.startsWith("đầu tư") ||
    first.startsWith("dự phòng")
  ) {
    return true;
  }
  return false;
}

function getCdktPriorityNormal(n: string): number {
  // ── A. TÀI SẢN NGẮN HẠN ──
  if (n === "tài sản ngắn hạn") return 100;
  if (n === "tiền và các khoản tương đương tiền" || n === "tiền và tương đương tiền") return 110;
  if (n === "tiền") return 111;
  if (n === "các khoản tương đương tiền") return 112;
  if (n === "đầu tư tài chính ngắn hạn" || n === "đầu tư ngắn hạn" || n === "các khoản đầu tư tài chính ngắn hạn") return 120;
  if (n.includes("chứng khoán kinh doanh")) return 121;
  if (n.includes("dự phòng giảm giá") && (n.includes("chứng khoán") || n.includes("đầu tư ngắn hạn"))) return 122;
  if (n.includes("đầu tư nắm giữ đến ngày đáo hạn") || n.includes("đầu tư giữ đến ngày đáo hạn")) return 123;
  if (n === "các khoản phải thu ngắn hạn" || n === "các khoản phải thu") return 130;
  if (n.includes("phải thu ngắn hạn của khách hàng") || n === "phải thu khách hàng") return 131;
  if (n.includes("trả trước cho người bán ngắn hạn") || n === "trả trước cho người bán") return 132;
  if (n.includes("phải thu nội bộ ngắn hạn")) return 133;
  if (n.includes("tiến độ kế hoạch hợp đồng xây dựng")) return 134;
  if (n.includes("phải thu về cho vay ngắn hạn")) return 135;
  if (n.includes("phải thu ngắn hạn khác") || n === "các khoản phải thu khác") return 136;
  if (n.includes("dự phòng phải thu ngắn hạn")) return 137;
  if (n.includes("tài sản thiếu chờ xử lý")) return 138;
  if (n === "hàng tồn kho, ròng" || n === "hàng tồn kho") return 140;
  if (n.includes("dự phòng giảm giá hàng tồn kho")) return 142;
  if (n === "tài sản ngắn hạn khác" || n === "tài sản lưu động khác") return 150;
  if (n.includes("chi phí trả trước ngắn hạn")) return 151;
  if (n.includes("thuế gtgt được khấu trừ")) return 152;
  if (n.includes("thuế và các khoản khác phải thu")) return 153;
  if (n.includes("giao dịch mua bán lại trái phiếu")) return 154;

  // ── B. TÀI SẢN DÀI HẠN ──
  if (n === "tài sản dài hạn") return 200;
  if (n === "các khoản phải thu dài hạn" || n === "phải thu dài hạn") return 210;
  if (n.includes("phải thu dài hạn của khách hàng")) return 211;
  if (n.includes("trả trước cho người bán dài hạn") || n.includes("trả trước dài hạn người bán")) return 212;
  if (n.includes("vốn kinh doanh ở") && n.includes("đơn vị trực thuộc")) return 213;
  if (n.includes("phải thu nội bộ dài hạn") || n.includes("phải thu dài hạn nội bộ")) return 214;
  if (n.includes("phải thu về cho vay dài hạn")) return 215;
  if (n.includes("phải thu dài hạn khác")) return 216;
  if (n.includes("dự phòng phải thu dài hạn")) return 217;
  if (n === "tài sản cố định") return 220;
  if (n.includes("tài sản cố định hữu hình")) return 221;
  if (n.includes("tài sản cố định thuê tài chính")) return 224;
  if (n.includes("tài sản cố định vô hình")) return 227;
  if (n === "bất động sản đầu tư" || n === "giá trị ròng tài sản đầu tư") return 230;
  if (n === "nguyên giá") return 235;
  if (n.includes("hao mòn") || n.includes("khấu hao")) return 236;
  if (n === "tài sản dở dang dài hạn") return 240;
  if (n.includes("chi phí sản xuất, kinh doanh dở dang dài hạn")) return 241;
  if (n.includes("chi phí xây dựng cơ bản dở dang")) return 242;
  if (n === "đầu tư tài chính dài hạn" || n === "đầu tư dài hạn" || n === "góp vốn, đầu tư dài hạn") return 250;
  if (n.includes("đầu tư vào công ty con")) return 251;
  if (n.includes("đầu tư vào công ty liên doanh") || n.includes("liên kết")) return 252;
  if (n.includes("đầu tư góp vốn vào đơn vị khác") || n.includes("đầu tư dài hạn khác")) return 253;
  if (n.includes("dự phòng giảm giá đầu tư dài hạn") || n.includes("dự phòng đầu tư tài chính dài hạn")) return 254;
  if (n === "tài sản dài hạn khác") return 260;
  if (n.includes("chi phí trả trước dài hạn")) return 261;
  if (n.includes("tài sản thuế thu nhập hoãn lại")) return 262;
  if (n.includes("thiết bị, vật tư, phụ tùng")) return 263;
  if (n.includes("lợi thế thương mại")) return 264;

  // ── TỔNG CỘNG TÀI SẢN ──
  if (n === "tổng cộng tài sản" || n === "tổng tài sản") return 300;

  // ── C. NỢ PHẢI TRẢ ──
  if (n === "tổng nợ phải trả" || n === "nợ phải trả") return 400;
  if (n === "nợ ngắn hạn") return 410;
  if (n.includes("phải trả người bán ngắn hạn") || n === "phải trả người bán") return 411;
  if (n.includes("người mua trả tiền trước ngắn hạn") || n === "người mua trả tiền trước") return 412;
  if (n.includes("thuế và các khoản phải nộp")) return 413;
  if (n.includes("phải trả người lao động")) return 414;
  if (n.includes("chi phí phải trả ngắn hạn")) return 415;
  if (n.includes("phải trả nội bộ") && !n.includes("dài hạn")) return 416;
  if (n.includes("doanh thu chưa thực hiện ngắn hạn")) return 417;
  if (n.includes("phải trả ngắn hạn khác")) return 418;
  if (n.includes("vay và nợ thuê tài chính ngắn hạn") || n === "vay ngắn hạn") return 419;
  if (n.includes("dự phòng phải trả ngắn hạn")) return 420;
  if (n.includes("quỹ khen thưởng, phúc lợi")) return 421;
  if (n.includes("quỹ bình ổn giá")) return 422;

  if (n === "nợ dài hạn") return 450;
  if (n.includes("phải trả người bán dài hạn")) return 451;
  if (n.includes("người mua trả tiền trước dài hạn")) return 452;
  if (n.includes("chi phí phải trả dài hạn")) return 453;
  if (n.includes("phải trả nội bộ dài hạn") || n.includes("phải trả nội bộ về vốn")) return 454;
  if (n.includes("doanh thu chưa thực hiện dài hạn")) return 455;
  if (n.includes("phải trả dài hạn khác")) return 456;
  if (n.includes("vay và nợ thuê tài chính dài hạn") || n === "vay dài hạn") return 457;
  if (n.includes("trái phiếu chuyển đổi")) return 458;
  if (n.includes("thuế thu nhập hoãn lại phải trả")) return 459;
  if (n.includes("dự phòng phải trả dài hạn")) return 460;
  if (n.includes("quỹ phát triển khoa học và công nghệ")) return 461;

  // ── D. VỐN CHỦ SỞ HỮU ──
  if (n === "vốn chủ sở hữu") return 500;
  if (n === "vốn và các quỹ") return 505;
  if (n === "vốn góp của chủ sở hữu" || n === "vốn điều lệ") return 510;
  if (n.includes("cổ phiếu phổ thông")) return 511;
  if (n.includes("cổ phiếu ưu đãi")) return 512;
  if (n.includes("thặng dư vốn cổ phần")) return 513;
  if (n.includes("quyền chọn chuyển đổi")) return 514;
  if (n.includes("vốn khác")) return 515;
  if (n === "cổ phiếu quỹ") return 516;
  if (n.includes("chênh lệch đánh giá lại")) return 517;
  if (n.includes("chênh lệch tỷ giá")) return 518;
  if (n.includes("quỹ đầu tư phát triển")) return 519;
  if (n.includes("quỹ hỗ trợ sắp xếp")) return 520;
  if (n.includes("quỹ khác thuộc vốn chủ sở hữu")) return 521;
  if (n === "lợi nhuận sau thuế chưa phân phối" || n === "lãi chưa phân phối") return 525;
  if (n.includes("lnst chưa phân phối")) return 526;
  if (n.includes("nguồn vốn đầu tư xdcb")) return 527;
  if (n.includes("lợi ích của cổ đông") || n.includes("lợi ích cổ đông")) return 530;
  if (n.includes("nguồn kinh phí") || n.includes("vốn ngân sách nhà nước")) return 540;

  // ── TỔNG CỘNG NGUỒN VỐN ──
  if (n === "tổng cộng nguồn vốn" || n === "tổng nguồn vốn") return 600;

  // Mặc định cho các mục khác — TUYỆT ĐỐI không đẩy dòng Nợ/Phải trả/Vay sang khu vực Tài sản
  if (
    n.includes("nợ ") ||
    n.includes("phải trả") ||
    n.includes("vay ") ||
    n.includes("dự phòng phải trả")
  ) {
    return n.includes("dài hạn") ? 465 : 425;
  }
  if (n.includes("vốn ") || n.includes("quỹ ") || n.includes("lợi ích") || n.includes("lợi nhuận")) {
    return 535;
  }
  if (n.includes("ngắn hạn")) return 155;
  if (n.includes("dài hạn")) return 265;
  return 580;
}

/**
 * Sắp xếp lại CDKT theo chuẩn VAS khi phát hiện dữ liệu nguồn bị sắp theo A-Z.
 */
export function sortCdktRows(rows: any[][], kqkdRows: any[][] = []): any[][] {
  if (!rows || rows.length === 0) return [];
  const sector = detectFinancialSector(kqkdRows, rows);
  if (sector === "bank" || sector === "securities") {
    if (!isCdktDisordered(rows)) return rows;
    return rows
      .map((row, origIdx) => {
        const n = normalizeName(row[0]);
        let p = 200;
        // ── TÀI SẢN ──
        if (n === "tài sản ngắn hạn") p = 5;
        else if (n.includes("tiền mặt") || n.includes("tiền và các khoản tương đương tiền") || n === "tiền") p = 10;
        else if (n.includes("tiền gửi tại ngân hàng nhà nước")) p = 20;
        else if (n.includes("tiền gửi tại các tctd") || n.includes("cho vay các tctd")) p = 30;
        else if (n.includes("tài sản tài chính ghi nhận thông qua lãi") || n.includes("fvtpl")) p = 35;
        else if (n.includes("chứng khoán kinh doanh")) p = 40;
        else if (n.includes("đầu tư nắm giữ đến ngày đáo hạn") || n.includes("htm")) p = 45;
        else if (n.includes("cho vay khách hàng") || n === "các khoản cho vay" || n.includes("hoạt động ký quỹ")) p = 50;
        else if (n.includes("sẵn sàng để bán") || n.includes("afs")) p = 55;
        else if (n.includes("chứng khoán đầu tư")) p = 60;
        else if (n.includes("góp vốn, đầu tư dài hạn") || n.includes("đầu tư tài chính dài hạn")) p = 70;
        else if (n === "tài sản dài hạn") p = 75;
        else if (n.includes("tài sản cố định")) p = 80;
        else if (n === "tổng cộng tài sản" || n === "tổng tài sản") p = 300;
        // ── NỢ PHẢI TRẢ (luôn đứng sau 300) ──
        else if (n === "tổng nợ phải trả" || n === "nợ phải trả") p = 400;
        else if (n === "nợ ngắn hạn") p = 405;
        else if (n.includes("các khoản nợ chính phủ") || n.includes("nhnn")) p = 408;
        else if (n.includes("tiền gửi của khách hàng")) p = 410;
        else if (n.includes("tiền gửi và vay các tổ chức tín dụng") || n.includes("tiền gửi và vay các tctd")) p = 415;
        else if (n.includes("phát hành giấy tờ có giá")) p = 420;
        else if (n === "nợ dài hạn") p = 450;
        else if (
          n.includes("nợ ") ||
          n.includes("vay ") ||
          n.includes("phải trả") ||
          n.includes("ủy thác") ||
          n.includes("dự phòng phải trả")
        ) {
          p = 440;
        }
        // ── VỐN CHỦ SỞ HỮU (luôn đứng sau 500) ──
        else if (n === "vốn chủ sở hữu" || n === "vốn và các quỹ") p = 500;
        else if (n === "vốn điều lệ" || n === "vốn góp của chủ sở hữu" || n === "vốn của tổ chức tín dụng") p = 510;
        else if (n.includes("quỹ của tổ chức tín dụng") || n.includes("quỹ của tctd")) p = 515;
        else if (n.includes("lợi nhuận chưa phân phối") || n.includes("lợi nhuận sau thuế chưa phân phối")) p = 520;
        else if (
          n.includes("vốn ") ||
          n.includes("thặng dư") ||
          n.includes("cổ phiếu") ||
          n.includes("lợi ích cổ đông") ||
          n.includes("quỹ khác")
        ) {
          p = 530;
        } else if (n === "tổng cộng nguồn vốn" || n === "tổng nguồn vốn") p = 600;
        return { row, origIdx, p };
      })
      .sort((a, b) => (a.p !== b.p ? a.p - b.p : a.origIdx - b.origIdx))
      .map((x) => x.row);
  }

  if (!isCdktDisordered(rows)) {
    return rows;
  }

  // Ghép 4 cặp "Nguyên giá" / "Giá trị hao mòn lũy kế" về đúng dưới từng nhóm TSCĐ & BĐS đầu tư theo thứ tự chuẩn VAS
  const FIXED_ASSET_BASES = [221, 224, 227, 230];
  let nguyenGiaIdx = 0;
  let haoMonIdx = 0;

  return rows
    .map((row, origIdx) => {
      const n = normalizeName(row[0]);
      let priority = getCdktPriorityNormal(n);
      if (n === "nguyên giá") {
        const base = FIXED_ASSET_BASES[Math.min(nguyenGiaIdx, FIXED_ASSET_BASES.length - 1)];
        nguyenGiaIdx++;
        priority = base + 0.1;
      } else if (n.includes("hao mòn") || n === "giá trị hao mòn lũy kế" || n === "giá trị hao mòn luỹ kế") {
        const base = FIXED_ASSET_BASES[Math.min(haoMonIdx, FIXED_ASSET_BASES.length - 1)];
        haoMonIdx++;
        priority = base + 0.2;
      }
      return { row, origIdx, priority };
    })
    .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.origIdx - b.origIdx))
    .map((x) => x.row);
}

/**
 * Tìm một dòng trong bảng BCTC theo danh sách tên ưu tiên (khớp chính xác trước, rồi includes; ưu tiên dòng có dữ liệu).
 */
export function findFinancialRowValues(
  rows: any[][] | undefined,
  exactNames: string[],
  fallbackIncludes: string[] = []
): (number | null)[] | null {
  if (!rows || rows.length === 0) return null;

  for (const target of exactNames) {
    const normTarget = normalizeName(target);
    const matches = rows.filter((r) => normalizeName(r[0]) === normTarget);
    if (matches.length > 0) {
      const nonEmpty = matches.find(hasAnyNonZeroValue) || matches[0];
      return nonEmpty.slice(3) as (number | null)[];
    }
  }

  for (const kw of fallbackIncludes) {
    const normKw = normalizeName(kw);
    const matches = rows.filter((r) => normalizeName(r[0]).includes(normKw));
    if (matches.length > 0) {
      const nonEmpty = matches.find(hasAnyNonZeroValue) || matches[0];
      return nonEmpty.slice(3) as (number | null)[];
    }
  }

  return null;
}

export interface OverviewSummarySeries {
  key: string;
  label: string;
  bold?: boolean;
  isRatio?: boolean;
  /** Giá trị đầy đủ toàn bộ các kỳ (đơn vị tỷ đồng, hoặc lần nếu isRatio) */
  allValues: (number | null)[];
}

export interface FinancialOverviewDataset {
  sector: CompanyFinancialSector;
  allDates: string[];
  /** Chỉ số của 5 kỳ gần nhất có dữ liệu */
  displayIndices: number[];
  /** Nhãn kỳ hiển thị (ví dụ: Q3/2025, Q4/2025, ..., Q3/2026 hoặc 2021..2025) */
  displayLabels: string[];
  latestLabel: string;
  primaryKpiLabel: string;
  primaryKpiValue: number | null;
  primaryKpiYoY: number | null;
  secondaryKpiLabel: string;
  secondaryKpiValue: number | null;
  secondaryKpiYoY: number | null;
  chartPoints: Array<{
    period: string;
    date: string;
    bar1: number | null;
    bar2: number | null;
    line: number | null;
  }>;
  bar1Label: string;
  bar2Label: string;
  lineLabel: string;
  lineUnit: "%" | "x";
  tableRows: OverviewSummarySeries[];
}

function formatShortPeriod(isoDate: string, mode: "quarter" | "annual"): string {
  if (!isoDate) return "";
  const parts = isoDate.split("-");
  if (parts.length < 2) return isoDate;
  const year = parts[0];
  if (mode === "annual") return year;
  const month = parseInt(parts[1], 10);
  const q = Math.ceil(month / 3);
  return `Q${q}/${year}`;
}

function calcYoY(
  values: (number | null)[] | null,
  dates: string[],
  idx: number,
  mode: "quarter" | "annual"
): number | null {
  if (!values || idx < 0 || idx >= values.length) return null;
  const curr = values[idx];
  if (curr == null) return null;

  // Tìm kỳ cùng kỳ năm trước theo ngày thực tế (không so nhầm kỳ nếu thiếu quý/năm liền trước)
  const currDate = dates[idx];
  let prevIdx = -1;
  if (currDate && currDate.length >= 7) {
    const currYear = parseInt(currDate.slice(0, 4), 10);
    const currMonthDay = currDate.slice(4); // "-09-30"
    const expectedPrevDate = `${currYear - 1}${currMonthDay}`;
    const exactMatch = dates.indexOf(expectedPrevDate);
    if (exactMatch !== -1) {
      prevIdx = exactMatch;
    } else if (mode === "quarter") {
      // Thử khớp cùng quý năm trước
      const currQ = Math.ceil(parseInt(currDate.slice(5, 7), 10) / 3);
      const matchQ = dates.findIndex((d) => {
        if (!d || d.length < 7) return false;
        const y = parseInt(d.slice(0, 4), 10);
        const q = Math.ceil(parseInt(d.slice(5, 7), 10) / 3);
        return y === currYear - 1 && q === currQ;
      });
      if (matchQ !== -1) prevIdx = matchQ;
    } else {
      // Chế độ năm: chỉ khớp đúng năm tài chính liền trước (currYear - 1)
      const matchY = dates.findIndex((d) => {
        if (!d || d.length < 4) return false;
        return parseInt(d.slice(0, 4), 10) === currYear - 1;
      });
      if (matchY !== -1) prevIdx = matchY;
    }
  } else {
    prevIdx = mode === "quarter" ? idx - 4 : idx - 1;
  }

  if (prevIdx < 0 || prevIdx >= values.length) return null;
  const prev = values[prevIdx];
  if (prev == null || prev === 0) return null;
  return ((curr - prev) / Math.abs(prev)) * 100;
}

function toBilArr(arr: (number | null)[] | null, len: number): (number | null)[] {
  if (!arr) return new Array(len).fill(null);
  return Array.from({ length: len }, (_, i) => {
    const v = arr[i];
    if (v == null || Number.isNaN(Number(v))) return null;
    return Number(v) / 1_000_000_000;
  });
}

/**
 * Xây dựng dữ liệu cho Card 1: KẾT QUẢ KINH DOANH (5 kỳ gần nhất, kiểu FireAnt)
 */
export function buildIncomeOverviewDataset(
  data: RawFinancialStatementData | null | undefined,
  mode: "quarter" | "annual"
): FinancialOverviewDataset | null {
  if (!data || !Array.isArray(data.fiscalDates) || data.fiscalDates.length === 0 || !data.kqkd?.length) {
    return null;
  }

  const dates = data.fiscalDates;
  const len = dates.length;
  const kqkd = data.kqkd;
  const cdkt = data.cdkt || [];
  const sector = detectFinancialSector(kqkd, cdkt);

  let revRaw: (number | null)[] | null = null;
  let line2Raw: (number | null)[] | null = null;
  let line3Raw: (number | null)[] | null = null;
  let patRaw: (number | null)[] | null = null;
  let patParentRaw: (number | null)[] | null = null;

  let primaryLabel = "Doanh thu thuần";
  let line2Label = "Lợi nhuận gộp";
  let line3Label = "Lợi nhuận từ HĐKD";

  patRaw = findFinancialRowValues(
    kqkd,
    [
      "Lợi nhuận sau thuế thu nhập doanh nghiệp",
      "Lãi/(lỗ) thuần sau thuế",
      "Lợi nhuận sau thuế",
    ],
    ["lợi nhuận sau thuế thu nhập"]
  );
  patParentRaw =
    findFinancialRowValues(
      kqkd,
      [
        "Lợi nhuận sau thuế của cổ đông công ty mẹ",
        "Lợi nhuận của Cổ đông của Công ty mẹ",
        "Lợi nhuận sau thuế của Công ty mẹ",
      ],
      ["cổ đông công ty mẹ", "cổ đông của công ty mẹ"]
    ) || patRaw;

  if (sector === "bank") {
    primaryLabel = "Thu nhập lãi thuần";
    line2Label = "Tổng thu nhập hoạt động";
    line3Label = "LN trước dự phòng rủi ro";
    revRaw = findFinancialRowValues(kqkd, ["Thu nhập lãi thuần"], ["thu nhập lãi thuần"]);
    line2Raw = findFinancialRowValues(kqkd, ["Tổng thu nhập hoạt động"], ["tổng thu nhập hoạt động"]);
    line3Raw = findFinancialRowValues(
      kqkd,
      ["Lợi nhuận thuần từ hoạt động kinh doanh trước chi phí dự phòng rủi ro tín dụng"],
      ["trước chi phí dự phòng"]
    );
  } else if (sector === "securities") {
    primaryLabel = "Doanh thu hoạt động";
    line2Label = "Kết quả hoạt động";
    line3Label = "Lợi nhuận trước thuế";
    revRaw = findFinancialRowValues(
      kqkd,
      ["Doanh thu hoạt động", "Doanh thu thuần về hoạt động kinh doanh", "Doanh thu thuần về bán hàng và cung cấp dịch vụ"],
      ["doanh thu hoạt động"]
    );
    line2Raw = findFinancialRowValues(
      kqkd,
      ["Kết quả hoạt động", "Lợi nhuận gộp về bán hàng và cung cấp dịch vụ"],
      ["kết quả hoạt động"]
    );
    line3Raw = findFinancialRowValues(
      kqkd,
      ["Tổng lợi nhuận kế toán trước thuế", "Lợi nhuận kế toán trước thuế"],
      ["lợi nhuận kế toán trước thuế", "lợi nhuận trước thuế"]
    );
  } else if (sector === "insurance") {
    primaryLabel = "Doanh thu thuần BH";
    line2Label = "Lợi nhuận gộp BH";
    line3Label = "Lợi nhuận trước thuế";
    revRaw = findFinancialRowValues(
      kqkd,
      ["Doanh thu thuần từ hoạt động kinh doanh bảo hiểm", "Doanh thu phí bảo hiểm thuần"],
      ["doanh thu thuần từ hoạt động kinh doanh bảo hiểm", "doanh thu phí bảo hiểm thuần"]
    );
    line2Raw = findFinancialRowValues(
      kqkd,
      ["Lợi nhuận gộp hoạt động kinh doanh bảo hiểm", "Lợi nhuận thuần hoạt động kinh doanh bảo hiểm"],
      ["lợi nhuận gộp hoạt động kinh doanh bảo hiểm"]
    );
    line3Raw = findFinancialRowValues(
      kqkd,
      ["Tổng lợi nhuận kế toán trước thuế", "Lợi nhuận kế toán trước thuế"],
      ["lợi nhuận kế toán trước thuế"]
    );
  } else {
    revRaw = findFinancialRowValues(
      kqkd,
      [
        "Doanh thu thuần về bán hàng và cung cấp dịch vụ",
        "Doanh thu thuần",
        "Doanh thu bán hàng và cung cấp dịch vụ",
        "Tổng doanh thu hoạt động kinh doanh",
      ],
      ["doanh thu thuần"]
    );
    line2Raw = findFinancialRowValues(
      kqkd,
      ["Lợi nhuận gộp về bán hàng và cung cấp dịch vụ", "Lợi nhuận gộp", "Lãi gộp"],
      ["lợi nhuận gộp"]
    );
    line3Raw = findFinancialRowValues(
      kqkd,
      ["Lợi nhuận thuần từ hoạt động kinh doanh", "Lãi/(lỗ) từ hoạt động kinh doanh"],
      ["lợi nhuận thuần từ hoạt động kinh doanh"]
    );
  }

  const revBil = toBilArr(revRaw, len);
  const line2Bil = toBilArr(line2Raw, len);
  const line3Bil = toBilArr(line3Raw, len);
  const patBil = toBilArr(patRaw, len);
  const patParentBil = toBilArr(patParentRaw, len);

  // Tìm các kỳ có ít nhất 1 dữ liệu (bỏ các kỳ trailing hoàn toàn null)
  const validIndices: number[] = [];
  for (let i = 0; i < len; i++) {
    if (revBil[i] != null || patBil[i] != null) {
      validIndices.push(i);
    }
  }
  if (validIndices.length === 0) return null;

  const displayIndices = validIndices.slice(-5);
  const latestIdx = displayIndices[displayIndices.length - 1];
  const displayLabels = displayIndices.map((i) => formatShortPeriod(dates[i], mode));

  const chartPoints = displayIndices.map((i, k) => {
    const rawYoY = calcYoY(patRaw, dates, i, mode);
    const clampedYoY =
      rawYoY == null ? null : Math.max(-200, Math.min(300, rawYoY));
    return {
      period: displayLabels[k],
      date: dates[i],
      bar1: revBil[i],
      bar2: patBil[i],
      line: clampedYoY,
    };
  });

  const tableRows: OverviewSummarySeries[] = [
    {
      key: "rev",
      label: primaryLabel,
      bold: true,
      allValues: revBil,
    },
    {
      key: "line2",
      label: line2Label,
      allValues: line2Bil,
    },
    {
      key: "line3",
      label: line3Label,
      allValues: line3Bil,
    },
    {
      key: "pat",
      label: "Lợi nhuận sau thuế",
      bold: true,
      allValues: patBil,
    },
    {
      key: "pat_parent",
      label: "LNST cổ đông mẹ",
      allValues: patParentBil,
    },
  ];

  return {
    sector,
    allDates: dates,
    displayIndices,
    displayLabels,
    latestLabel: displayLabels[displayLabels.length - 1] || "",
    primaryKpiLabel: primaryLabel,
    primaryKpiValue: revBil[latestIdx],
    primaryKpiYoY: calcYoY(revRaw, dates, latestIdx, mode),
    secondaryKpiLabel: "Lợi nhuận sau thuế",
    secondaryKpiValue: patBil[latestIdx],
    secondaryKpiYoY: calcYoY(patRaw, dates, latestIdx, mode),
    chartPoints,
    bar1Label: primaryLabel,
    bar2Label: "Lợi nhuận sau thuế",
    lineLabel: "Tăng trưởng LNST (%)",
    lineUnit: "%",
    tableRows,
  };
}

/**
 * Xây dựng dữ liệu cho Card 2: TÀI SẢN & NGUỒN VỐN (Cân đối kế toán tóm tắt 5 kỳ, kiểu FireAnt)
 */
export function buildBalanceOverviewDataset(
  data: RawFinancialStatementData | null | undefined,
  mode: "quarter" | "annual"
): FinancialOverviewDataset | null {
  if (!data || !Array.isArray(data.fiscalDates) || data.fiscalDates.length === 0 || !data.cdkt?.length) {
    return null;
  }

  const dates = data.fiscalDates;
  const len = dates.length;
  const cdkt = data.cdkt;
  const kqkd = data.kqkd || [];
  const sector = detectFinancialSector(kqkd, cdkt);

  const totalAssetsRaw = findFinancialRowValues(
    cdkt,
    ["TỔNG CỘNG TÀI SẢN", "Tổng cộng tài sản", "TỔNG TÀI SẢN", "Tổng tài sản"],
    ["tổng cộng tài sản", "tổng tài sản"]
  );
  const equityRaw = findFinancialRowValues(
    cdkt,
    ["VỐN CHỦ SỞ HỮU", "Vốn chủ sở hữu"],
    ["vốn chủ sở hữu"]
  );
  const totalLiabRaw = findFinancialRowValues(
    cdkt,
    ["TỔNG NỢ PHẢI TRẢ", "NỢ PHẢI TRẢ", "Nợ phải trả"],
    ["tổng nợ phải trả", "nợ phải trả"]
  );

  // Tính Nợ phải trả nếu thiếu dòng tổng: Tổng tài sản - Vốn chủ sở hữu
  const effectiveLiabRaw: (number | null)[] = Array.from({ length: len }, (_, i) => {
    const l = totalLiabRaw?.[i];
    if (l != null) return Number(l);
    const a = totalAssetsRaw?.[i];
    const e = equityRaw?.[i];
    if (a != null && e != null) return Number(a) - Number(e);
    return null;
  });

  // Tính tỷ lệ Nợ / VCSH (lần) — trả null khi VCSH <= 0 (tránh hiển thị hệ số đòn bẩy âm vô nghĩa)
  const deRatioArr: (number | null)[] = Array.from({ length: len }, (_, i) => {
    const l = effectiveLiabRaw[i];
    const e = equityRaw?.[i];
    if (l == null || e == null || Number(e) <= 0) return null;
    return Number(l) / Number(e);
  });

  let row2Label = "Tiền & đầu tư ngắn hạn";
  let row2Raw: (number | null)[] | null = null;
  let row3Label = "Nợ phải trả";
  let row3Raw: (number | null)[] | null = effectiveLiabRaw;

  const computeCashAndStInv = (): (number | null)[] => {
    const cashRaw = findFinancialRowValues(
      cdkt,
      ["Tiền và các khoản tương đương tiền", "Tiền và tương đương tiền"],
      ["tiền và các khoản tương đương tiền", "tiền và tương đương tiền"]
    );
    const stInvRaw = findFinancialRowValues(
      cdkt,
      ["Đầu tư tài chính ngắn hạn", "Các khoản đầu tư tài chính ngắn hạn", "Đầu tư ngắn hạn"],
      ["đầu tư tài chính ngắn hạn", "đầu tư ngắn hạn"]
    );
    return Array.from({ length: len }, (_, i) => {
      const c = cashRaw?.[i];
      const inv = stInvRaw?.[i];
      if (c == null && inv == null) return null;
      return (Number(c) || 0) + (Number(inv) || 0);
    });
  };

  if (sector === "bank") {
    row2Label = "Cho vay khách hàng";
    row3Label = "Tiền gửi khách hàng";
    row2Raw = findFinancialRowValues(cdkt, ["Cho vay khách hàng"], ["cho vay khách hàng"]);
    row3Raw = findFinancialRowValues(cdkt, ["Tiền gửi của khách hàng"], ["tiền gửi của khách hàng"]);
  } else if (sector === "securities") {
    row2Label = "Tài sản tài chính FVTPL";
    row3Label = "Cho vay margin";
    row2Raw = findFinancialRowValues(
      cdkt,
      [
        "Các tài sản tài chính ghi nhận thông qua lãi/lỗ (FVTPL)",
        "Tài sản tài chính ghi nhận thông qua lãi/lỗ (FVTPL)",
        "Các tài sản tài chính ghi nhận thông qua lãi lỗ (FVTPL)",
      ],
      ["tài sản tài chính ghi nhận thông qua lãi", "fvtpl"]
    );
    row3Raw = findFinancialRowValues(
      cdkt,
      ["Các khoản cho vay", "Cho vay hoạt động ký quỹ"],
      ["các khoản cho vay"]
    );
  } else if (sector === "insurance") {
    row2Label = "Tiền & đầu tư ngắn hạn";
    row3Label = "Dự phòng nghiệp vụ BH";
    row2Raw = computeCashAndStInv();
    row3Raw =
      findFinancialRowValues(
        cdkt,
        ["Dự phòng nghiệp vụ", "Dự phòng nghiệp vụ bảo hiểm"],
        ["dự phòng nghiệp vụ"]
      ) || effectiveLiabRaw;
  } else {
    row2Raw = computeCashAndStInv();
  }

  const assetsBil = toBilArr(totalAssetsRaw, len);
  const row2Bil = toBilArr(row2Raw, len);
  const row3Bil = toBilArr(row3Raw, len);
  const equityBil = toBilArr(equityRaw, len);

  const validIndices: number[] = [];
  for (let i = 0; i < len; i++) {
    if (assetsBil[i] != null || equityBil[i] != null) {
      validIndices.push(i);
    }
  }
  if (validIndices.length === 0) return null;

  const displayIndices = validIndices.slice(-5);
  const latestIdx = displayIndices[displayIndices.length - 1];
  const displayLabels = displayIndices.map((i) => formatShortPeriod(dates[i], mode));

  const chartPoints = displayIndices.map((i, k) => ({
    period: displayLabels[k],
    date: dates[i],
    bar1: assetsBil[i],
    bar2: equityBil[i],
    line: deRatioArr[i],
  }));

  const tableRows: OverviewSummarySeries[] = [
    {
      key: "assets",
      label: "Tổng tài sản",
      bold: true,
      allValues: assetsBil,
    },
    {
      key: "row2",
      label: row2Label,
      allValues: row2Bil,
    },
    {
      key: "row3",
      label: row3Label,
      allValues: row3Bil,
    },
    {
      key: "equity",
      label: "Vốn chủ sở hữu",
      bold: true,
      allValues: equityBil,
    },
    {
      key: "de_ratio",
      label: "Nợ / Vốn chủ sở hữu",
      isRatio: true,
      allValues: deRatioArr,
    },
  ];

  return {
    sector,
    allDates: dates,
    displayIndices,
    displayLabels,
    latestLabel: displayLabels[displayLabels.length - 1] || "",
    primaryKpiLabel: "Tổng tài sản",
    primaryKpiValue: assetsBil[latestIdx],
    primaryKpiYoY: calcYoY(totalAssetsRaw, dates, latestIdx, mode),
    secondaryKpiLabel: "Vốn chủ sở hữu",
    secondaryKpiValue: equityBil[latestIdx],
    secondaryKpiYoY: calcYoY(equityRaw, dates, latestIdx, mode),
    chartPoints,
    bar1Label: "Tổng tài sản",
    bar2Label: "Vốn chủ sở hữu",
    lineLabel: "Nợ / VCSH (lần)",
    lineUnit: "x",
    tableRows,
  };
}
