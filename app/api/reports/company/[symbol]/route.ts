import { NextResponse } from "next/server";
import { deduplicateCompanyReports, fetchAndCacheCompanyReports } from "@/lib/company-reports-service";

export const dynamic = "force-dynamic";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ symbol: string }> }
) {
  try {
    const { symbol } = await params;
    const ticker = symbol?.toUpperCase().trim();

    if (!ticker || !/^[A-Z0-9]{2,6}$/.test(ticker)) {
      return NextResponse.json({ error: "Mã cổ phiếu không hợp lệ" }, { status: 400 });
    }

    const rawReports = await fetchAndCacheCompanyReports(ticker);
    const reports = deduplicateCompanyReports(rawReports);

    return NextResponse.json(
      {
        symbol: ticker,
        total: reports.length,
        reports,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=3600, stale-while-revalidate=86400",
        },
      }
    );
  } catch (error) {
    console.error(`[api/reports/company] Error querying reports for symbol:`, error);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi tải báo cáo phân tích" },
      { status: 500 }
    );
  }
}
