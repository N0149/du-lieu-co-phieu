import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

/**
 * GET /api/reports/[id]/content
 * Đã vô hiệu hóa xuất văn bản/Markdown thô nhằm bảo vệ bản quyền tài liệu bóc tách.
 * Người dùng có thể đọc trực tiếp trên website hoặc phân tích chuyên sâu thông qua kết nối MCP.
 */
export async function GET() {
  return NextResponse.json(
    {
      error: "RAW_CONTENT_DISABLED",
      message:
        "Tính năng xuất nội dung văn bản/Markdown thô đã bị tắt để bảo vệ bản quyền dữ liệu. Vui lòng đọc trực tiếp trên dulieudautu.com hoặc kết nối MCP (/ket-noi-mcp) để phân tích với AI.",
    },
    {
      status: 403,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow, noarchive",
      },
    }
  );
}
