import { NextResponse } from "next/server";
import { getPeersComparisonData } from "@/lib/peers-service";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const symbolsParam = searchParams.get("symbols") || "";
    const period = (searchParams.get("period") || "quarter").toLowerCase() as "quarter" | "annual";

    const symbols = Array.from(
      new Set(
        symbolsParam
          .split(",")
          .map((s) => s.trim().toUpperCase())
          .filter((s) => /^[A-Z0-9]{2,6}$/.test(s))
      )
    ).slice(0, 15);

    if (symbols.length === 0) {
      return NextResponse.json({ error: "Missing 'symbols' query parameter" }, { status: 400 });
    }

    const data = await getPeersComparisonData(symbols, period);
    return NextResponse.json(
      {
        period,
        count: data.length,
        peers: data,
      },
      {
        headers: {
          "Cache-Control": "public, max-age=300, stale-while-revalidate=3600",
        },
      }
    );
  } catch (error) {
    console.error("[api/peers] Error fetching peer data:", error);
    return NextResponse.json(
      { error: "Lỗi máy chủ khi tải dữ liệu so sánh ngành" },
      { status: 500 }
    );
  }
}
