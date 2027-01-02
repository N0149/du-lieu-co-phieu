import { NextResponse } from "next/server";
import { fetchAndCacheFinancialStatements } from "@/lib/financial-statements-db";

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

    const { searchParams } = new URL(request.url);
    const period = (searchParams.get("period") || "quarter").toLowerCase() as "quarter" | "annual";

    if (period !== "quarter" && period !== "annual") {
      return NextResponse.json({ error: "Invalid period. Must be 'quarter' or 'annual'" }, { status: 400 });
    }

    // Offline-First: Checks local SQLite first, fallbacks to online fetch + auto cache
    const data = await fetchAndCacheFinancialStatements(ticker, period);

    if (!data) {
      return NextResponse.json(
        {
          symbol: ticker,
          period,
          fiscalDates: [],
          cdkt: [],
          kqkd: [],
          lctt: [],
        },
        {
          headers: {
            "Cache-Control": "public, max-age=60, stale-while-revalidate=300",
          },
        }
      );
    }

    return NextResponse.json(
      {
        symbol: ticker,
        period,
        ...data,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
        },
      }
    );
  } catch (error) {
    console.error(`[api/financials] Error fetching financial statements:`, error);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi tải báo cáo tài chính" },
      { status: 500 }
    );
  }
}
