import { Suspense } from 'react';
import { Metadata } from 'next';
import { SiteHeader } from '@/components/site-header';
import { MacroDashboard } from '@/components/macro/MacroDashboard';
import { getMacroCatalog, getEnrichedMacroSummary, getMacroIndicator } from '@/lib/macro-service';

// ISR 15 phút trên VPS: đọc từ RAM cache 0ms, giảm tải CPU và phản hồi tức thì
export const revalidate = 900;

export const metadata: Metadata = {
  title: 'Dữ Liệu Kinh Tế Vĩ Mô Việt Nam & Toàn Cầu | Dữ Liệu Đầu Tư',
  description:
    'Theo dõi toàn diện các chỉ số kinh tế vĩ mô Việt Nam: GDP thực & danh nghĩa, Cung tiền M2, Tín dụng toàn hệ thống, Vốn đầu tư toàn xã hội, Vốn đầu tư NSNN, PMI, IIP, CPI lạm phát và kim ngạch xuất nhập khẩu.',
  alternates: {
    canonical: '/vi-mo',
  },
};

export default async function MacroPage() {
  const catalog = getMacroCatalog();
  const summary = getEnrichedMacroSummary();
  const preferredSlug = 'gdp-thuc';
  const defaultRecord = getMacroIndicator(preferredSlug) || getMacroIndicator('dau-tu-toan-xh');
  const defaultSlug = defaultRecord?.meta.slug || preferredSlug;

  if (!catalog || !defaultRecord) {
    return (
      <>
        <SiteHeader />
        <main className="min-h-screen bg-[#0f1218] py-12 px-4 text-[#F0F3F6]">
          <div className="mx-auto max-w-4xl text-center space-y-4">
            <h1 className="text-xl font-bold text-rose-400">Chưa có dữ liệu vĩ mô</h1>
            <p className="text-xs text-[#8B98A5]">
              Vui lòng chạy lệnh <code className="bg-white/10 px-2 py-1 rounded">npm run sync-macro</code> để đồng bộ dữ liệu vĩ mô lần đầu.
            </p>
          </div>
        </main>
      </>
    );
  }

  const defaultTf = defaultRecord.meta.defaultTimeFrame
  const defaultVt = defaultRecord.meta.defaultValueType
  const defaultDs = defaultRecord.datasets?.[defaultTf]?.[defaultVt]
  const hasMultipleDatasets =
    Object.values(defaultRecord.datasets || {}).reduce(
      (sum, tfObj) => sum + Object.keys(tfObj || {}).length,
      0
    ) > 1

  // Tối ưu SSR HTML/RSC: chỉ nhúng đúng dataset mặc định (~40KB thay vì ~196KB toàn bộ 5 khung)
  // MacroDashboard sẽ tự nạp ngầm phần còn lại ngay khi mount để đổi khung 0ms.
  const ssrRecord =
    defaultDs && hasMultipleDatasets
      ? {
          meta: defaultRecord.meta,
          datasets: {
            [defaultTf]: {
              [defaultVt]: defaultDs,
            },
          },
        }
      : defaultRecord

  return (
    <>
      <SiteHeader />
      <main className="min-h-screen bg-[#0f1218] pb-16 text-[#F0F3F6]">
        <div className="mx-auto max-w-[1720px] px-3 sm:px-6 pt-4">
          <Suspense
            fallback={
              <div className="flex h-96 items-center justify-center text-xs text-[#8B98A5]">
                Đang tải dữ liệu kinh tế vĩ mô...
              </div>
            }
          >
            <MacroDashboard
              initialCatalog={catalog.indicators}
              initialSummary={summary?.summary || []}
              initialRecord={ssrRecord}
              initialSlug={defaultSlug}
              initialRecordIsPartial={Boolean(defaultDs && hasMultipleDatasets)}
            />
          </Suspense>
        </div>
      </main>
    </>
  );
}
