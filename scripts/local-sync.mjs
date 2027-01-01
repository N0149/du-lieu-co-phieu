/**
 * LOCAL DATA SYNCHRONIZATION RUNNER
 * 
 * Script đồng bộ dữ liệu tổng hợp chạy trên máy tính cá nhân (Local):
 * 1. git pull: Kéo dữ liệu mới nhất (BCTC/Alerts) từ GitHub Actions về
 * 2. Thị trường: Đồng bộ chỉ số (indices) & danh mục mã (manifest)
 * 3. Biến động giá: Tính % 1W, 1M, 3M, 6M, 1Y, YTD cho hơn 1.500 mã
 * 4. Định giá: Cập nhật P/E, P/B, Market Cap Top 150 mã
 * 5. Cảng biển & Hàng hải: Lịch tàu, sản lượng, giá cước vận tải biển
 * 6. Google Drive: Cập nhật snapshot danh mục tài liệu & báo cáo PDF
 * 7. Báo cáo phân tích CTCK: Cập nhật báo cáo ngành & doanh nghiệp
 * 8. git push: Tự động commit & push các file dữ liệu sạch lên GitHub
 * 
 * Cách dùng:
 *   node scripts/local-sync.mjs             # Chạy đồng bộ (tự động bỏ qua nếu vừa chạy < 2 giờ)
 *   node scripts/local-sync.mjs --force     # Chạy ngay lập tức, bỏ qua kiểm tra thời gian
 *   node scripts/local-sync.mjs --skip-git  # Chỉ cập nhật dữ liệu, không pull/push Git
 */

import fs from 'node:fs';
import path from 'node:path';
import https from 'node:https';
import { spawnSync, execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const SYNC_STATE_FILE = path.join(DATA_DIR, '.last_local_sync.json');

// Danh sách các file/thư mục dữ liệu được phép commit & push tự động
const TRACKED_DATA_TARGETS = [
  'data/longlive_indices.json',
  'data/longlive_manifest.json',
  'data/stock_exchanges.json',
  'data/stock_price_changes.json',
  'data/screener_stocks_snapshot.json',
  'data/dividend_history.db',
  'data/business_plans.db',
  'data/reports-snapshot.json',
  'data/company_reports_snapshot.json',
  'data/industry_reports_snapshot.json',
  'data/industry-reports.json',
  'data/company_reports_summary.json',
  'data/widata_archive/reports/',
  'data/maritime/',
  'data/maritime.db',
  'data/evaluation_cache/',
  'data/company_profiles.db',
  'data/funds_snapshot.json',
  'data/disclosures_snapshot.json',
  'data/disclosures_30d.json',
  'data/corporate_disclosures.db',
  'data/news_snapshot.json',
  'data/insider_actions_snapshot.json',
  'data/r2_content_manifest.json',
  'data/nganh_dien/',
  'data/industry/',
  'data/macro/',
  'data/thuy_san_vasep_snapshot.json',
  'data/pe_pb_vnindex.json',
  'data/ctck_margin_lending.json',
  'data/brokerage_share_hose.json',
  'data/nghien_cuu_ai_live_prices.json',
  'data/world_market_snapshot.json',
  'data/commodities_snapshot.json',
  'data/foreign_flow_snapshot.json',
  'lib/funds-data.ts',
];

function isFileOlderThanDays(relPath, maxAgeDays) {
  try {
    const fullPath = path.join(ROOT_DIR, relPath);
    if (!fs.existsSync(fullPath)) return true;
    const ageMs = Date.now() - fs.statSync(fullPath).mtimeMs;
    return ageMs >= maxAgeDays * 24 * 60 * 60 * 1000;
  } catch {
    return true;
  }
}

function logHeader(title) {
  console.log(`\n======================================================`);
  console.log(`  ${title}`);
  console.log(`======================================================`);
}

function fetchAndSave(url, dest) {
  return new Promise((resolve, reject) => {
    console.log(`[Fetch] Đang tải ${url}...`);
    https.get(url, (res) => {
      if (res.statusCode !== 200) {
        return reject(new Error(`Failed to fetch ${url}: HTTP ${res.statusCode}`));
      }
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        fs.writeFileSync(dest, data, 'utf-8');
        console.log(`[Fetch] -> Đã lưu: ${path.relative(ROOT_DIR, dest)}`);
        resolve();
      });
    }).on('error', reject);
  });
}

function runCommand(cmd, args, description) {
  console.log(`\n[Bước] ${description}...`);
  console.log(`> ${cmd} ${args.join(' ')}`);
  const start = Date.now();
  const res = spawnSync(cmd, args, {
    cwd: ROOT_DIR,
    stdio: 'inherit',
    shell: true,
    env: process.env,
  });
  const duration = ((Date.now() - start) / 1000).toFixed(1);
  if (res.status !== 0) {
    console.warn(`⚠️ [Cảnh báo] ${description} kết thúc với mã lỗi ${res.status} (${duration}s)`);
    return false;
  }
  console.log(`✅ [Thành công] ${description} (${duration}s)`);
  return true;
}

// Kiểm tra điều kiện chạy: mỗi ngày tối đa 1 lần vào buổi tối (từ 17:00 giờ VN trở đi, sau khi chốt phiên)
function shouldRun(isForce) {
  if (isForce) return true;

  const now = new Date();
  const vnTime = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
  const vnHour = vnTime.getHours();
  const vnDateStr = `${vnTime.getFullYear()}-${String(vnTime.getMonth() + 1).padStart(2, '0')}-${String(vnTime.getDate()).padStart(2, '0')}`;

  if (vnHour < 17) {
    console.log(`ℹ️ [Bỏ qua] Hiện tại là ${vnHour}h (trước 17:00). Tác vụ tự động chỉ chạy vào buổi tối sau giờ đóng cửa sàn.`);
    console.log(`👉 Nếu muốn chạy ngay, vui lòng dùng cờ: --force`);
    return false;
  }

  try {
    if (fs.existsSync(SYNC_STATE_FILE)) {
      const state = JSON.parse(fs.readFileSync(SYNC_STATE_FILE, 'utf-8'));
      const lastRunVn = new Date(new Date(state.last_success_at).toLocaleString('en-US', { timeZone: 'Asia/Ho_Chi_Minh' }));
      const lastDateStr = `${lastRunVn.getFullYear()}-${String(lastRunVn.getMonth() + 1).padStart(2, '0')}-${String(lastRunVn.getDate()).padStart(2, '0')}`;

      if (lastDateStr === vnDateStr && lastRunVn.getHours() >= 17) {
        console.log(`ℹ️ [Bỏ qua] Hôm nay (${vnDateStr}) đã đồng bộ buổi tối rồi (lúc ${lastRunVn.getHours()}h${String(lastRunVn.getMinutes()).padStart(2, '0')}).`);
        console.log(`👉 Nếu muốn chạy lại ngay, vui lòng dùng cờ: --force`);
        return false;
      }
    }
  } catch (e) {
    // Nếu file hỏng thì chạy bình thường
  }
  return true;
}

async function syncMarketManifest() {
  console.log('\n[Bước] Đồng bộ Chỉ số & Danh mục cổ phiếu từ LongLiveStock...');
  try {
    const indicesDest = path.join(DATA_DIR, 'longlive_indices.json');
    const manifestDest = path.join(DATA_DIR, 'longlive_manifest.json');
    
    await fetchAndSave('https://longlivestock.com/data/indices.json', indicesDest);
    await fetchAndSave('https://longlivestock.com/data/manifest.json', manifestDest);

    // Merge mã custom nếu có
    const customPath = path.join(DATA_DIR, 'custom_stocks_manifest.json');
    if (fs.existsSync(customPath)) {
      const manifest = JSON.parse(fs.readFileSync(manifestDest, 'utf8'));
      const custom = JSON.parse(fs.readFileSync(customPath, 'utf8'));
      const existing = new Set((manifest.items || []).map(i => i.t.toUpperCase()));
      let mergedCount = 0;
      for (const c of custom) {
        if (!existing.has(c.t.toUpperCase())) {
          manifest.items.push(c);
          mergedCount++;
        }
      }
      manifest.count = manifest.items.length;
      fs.writeFileSync(manifestDest, JSON.stringify(manifest, null, 2), 'utf8');
      console.log(`[Merge] Đã hợp nhất ${mergedCount} mã tùy chỉnh vào manifest (Tổng: ${manifest.count} mã)`);
    }
    console.log('✅ [Thành công] Đồng bộ Chỉ số & Danh mục cổ phiếu hoàn tất');
  } catch (err) {
    console.warn('⚠️ [Cảnh báo] Lỗi tải Manifest thị trường:', err.message);
  }
}

async function main() {
  const args = process.argv.slice(2);
  const isForce = args.includes('--force');
  const skipGit = args.includes('--skip-git');

  logHeader('LOCAL DATA PIPELINE RUNNER - DỮ LIỆU ĐẦU TƯ');
  console.log(`⏰ Thời gian: ${new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' })} (GMT+7)`);
  console.log(`⚙️ Chế độ: ${isForce ? 'Bắt buộc chạy (--force)' : 'Tự động kiểm tra thời gian'}`);

  if (!shouldRun(isForce)) {
    process.exit(0);
  }

  // Bước 1: Pull cập nhật mới nhất từ GitHub Actions về (tự dọn rebase dở dang nếu có)
  if (!skipGit) {
    console.log('\n[Git] Đồng bộ mã nguồn và dữ liệu từ GitHub...');
    try {
      const gitDir = path.join(ROOT_DIR, '.git');
      const indexLock = path.join(gitDir, 'index.lock');
      if (fs.existsSync(indexLock)) {
        const lockAgeMs = Date.now() - fs.statSync(indexLock).mtimeMs;
        if (lockAgeMs > 30 * 60 * 1000) {
          console.warn('⚠️ [Git] Phát hiện file .git/index.lock bị kẹt quá 30 phút -> tự động dọn sạch.');
          fs.unlinkSync(indexLock);
        }
      }
      if (
        fs.existsSync(path.join(gitDir, 'rebase-merge')) ||
        fs.existsSync(path.join(gitDir, 'rebase-apply'))
      ) {
        console.warn('⚠️ [Git] Phát hiện phiên rebase bị treo từ lần trước -> tự động hủy sạch.');
        spawnSync('git', ['rebase', '--abort'], { cwd: ROOT_DIR, stdio: 'inherit' });
      }
      if (fs.existsSync(path.join(gitDir, 'MERGE_HEAD'))) {
        spawnSync('git', ['merge', '--abort'], { cwd: ROOT_DIR, stdio: 'inherit' });
      }

      execSync('git fetch origin main', { cwd: ROOT_DIR, stdio: 'inherit' });
      try {
        execSync('git pull --autostash --rebase -X ours origin main', {
          cwd: ROOT_DIR,
          stdio: 'inherit',
        });
        console.log('✅ [Git] Đồng bộ nhánh main từ GitHub thành công.');
      } catch (pullErr) {
        console.warn('⚠️ [Git] Rebase trước khi đồng bộ gặp xung đột -> hủy rebase để đồng bộ tiếp:', pullErr.message);
        spawnSync('git', ['rebase', '--abort'], { cwd: ROOT_DIR, stdio: 'inherit' });
      }
    } catch (err) {
      console.warn('⚠️ [Git] Cảnh báo khi git fetch/pull: ' + err.message);
    }
  }

  // Bước 2: Đồng bộ Manifest & Chỉ số thị trường
  await syncMarketManifest();

  // Bước 3: Tính toán % biến động giá cổ phiếu (1W, 1M, 3M, 1Y, YTD)
  runCommand('node', ['scripts/sync-price-changes.mjs'], 'Tính toán Biến động giá cổ phiếu (1.530 mã)');

  // Bước 4: Định giá P/E, P/B, Vốn hóa Top 150
  runCommand('node', ['scripts/crawl-direct-market.mjs', '--mode=valuation'], 'Định giá P/E, P/B Top 150 mã');

  // Bước 5: Cảng biển & Hàng hải
  runCommand('python', ['scripts/cangbien/run_pipeline.py'], 'Cào Lịch tàu Cảng biển & Giá cước Logistics');

  // Bước 6: Google Drive Snapshot
  runCommand('node', ['scripts/sync-direct.mjs'], 'Đồng bộ Snapshot Google Drive Báo cáo phân tích');

  // Bước 7: Báo cáo phân tích CTCK mới nhất
  runCommand('node', ['scripts/sync-daily-reports.mjs'], 'Cập nhật Báo cáo phân tích Doanh nghiệp & Ngành');

  // Bước 8: Dữ liệu Quỹ Mở Fmarket (70 quỹ)
  runCommand('node', ['scripts/sync-funds.mjs'], 'Đồng bộ Dữ liệu Quỹ Mở Fmarket (70 quỹ)');

  // Bước 9: Công bố thông tin 3 sàn (HOSE, HNX, UPCoM)
  runCommand('node', ['scripts/sync-disclosures.mjs'], 'Đồng bộ Công bố thông tin 3 sàn (HOSE, HNX, UPCoM)');

  // Bước 9a: Snapshot Tin tức RSS & Giao dịch nội bộ (fallback tức thì cho VPS)
  runCommand('node', ['scripts/sync-news-snapshots.mjs'], 'Đồng bộ Snapshot Tin tức RSS & Giao dịch nội bộ');

  // Bước 9b2: Đồng bộ snapshot giá đóng cửa mới nhất cho Kho Nghiên cứu AI (/nghien-cuu-ai SSR)
  runCommand('node', ['scripts/sync-nghien-cuu-ai-prices.mjs'], 'Đồng bộ Snapshot giá Kho Nghiên cứu AI (nghien_cuu_ai_live_prices.json)');

  // Bước 9b3: Đồng bộ bảng giá 52 Hàng hóa hàng ngày (/hang-hoa & /thi-truong)
  runCommand('node', ['scripts/sync-commodities.mjs'], 'Đồng bộ Bảng giá 52 Hàng hóa & Cước Vận tải Biển (commodities_snapshot.json)');

  // Bước 9b4: Đồng bộ Giao dịch Khối ngoại 3 sàn & Thanh khoản VN-Index (/thi-truong)
  runCommand('node', ['scripts/sync-foreign-flow.mjs'], 'Đồng bộ Giao dịch Khối ngoại & Thanh khoản VN-Index (foreign_flow_snapshot.json)');

  // Bước 9c: Dữ liệu Ngành Điện NSMO & Hồ chứa EAV (hàng ngày, chạy nhanh ~5s)
  const pyBin = process.platform === 'win32' ? 'python' : 'python3';
  runCommand(pyBin, ['scripts/sync_nganh_dien_offline.py'], 'Đồng bộ Ngành Điện NSMO & Hồ chứa EAV');

  // Bước 9d: Định giá P/E & P/B VN-Index hàng ngày
  runCommand('node', ['scripts/sync-market-stats.mjs', '--mode=pe-pb'], 'Đồng bộ P/E & P/B VN-Index hàng ngày');

  // Bước 9e: Margin 41 CTCK & Thị phần môi giới HOSE (định kỳ quý, kiểm tra lại nếu file cũ >= 25 ngày)
  if (
    isFileOlderThanDays('data/ctck_margin_lending.json', 25) ||
    isFileOlderThanDays('data/brokerage_share_hose.json', 25)
  ) {
    runCommand('node', ['scripts/sync-market-stats.mjs', '--mode=ctck'], 'Đồng bộ Margin CTCK & Thị phần HOSE (định kỳ quý)');
  }

  // Bước 9f: Các bộ dữ liệu theo tuần/ngày (Nến EOD Top 150, Vĩ mô, Thủy sản, Cổ tức, Kế hoạch KD, BCTC Delta)
  if (isFileOlderThanDays('data/price_history/MWG.json', 1)) {
    runCommand('node', ['scripts/sync-daily-candles.mjs', '--top=150'], 'Đồng bộ Nến kỹ thuật EOD Top 150 mã (price_history)');
  }
  runCommand(
    'node',
    ['scripts/sync-earnings-smart.mjs', '--mode=delta', '--concurrency=2', '--delay=200'],
    'Đồng bộ Delta BCTC mã vừa công bố'
  );
  if (isFileOlderThanDays('data/dividend_history.db', 7)) {
    runCommand('node', ['scripts/sync-all-dividends.mjs'], 'Đồng bộ Lịch sử Cổ tức toàn thị trường (định kỳ tuần)');
  }
  if (isFileOlderThanDays('data/business_plans.db', 14)) {
    runCommand('node', ['scripts/crawl-business-plans.mjs'], 'Đồng bộ Kế hoạch Kinh doanh ĐHĐCĐ (định kỳ 2 tuần)');
  }
  if (isFileOlderThanDays('data/macro/summary.json', 6)) {
    runCommand('node', ['scripts/sync-macro-data.mjs'], 'Đồng bộ Kinh tế Vĩ mô (định kỳ tuần)');
  }
  if (isFileOlderThanDays('data/thuy_san_vasep_snapshot.json', 6)) {
    runCommand('node', ['scripts/sync-thuy-san-vasep.mjs'], 'Đồng bộ Ngành Thủy sản VASEP (định kỳ tuần)');
  }

  // Bước 9g: Chạy cuối cùng sau khi đã cập nhật BCTC Delta, Nến EOD, Cổ tức & Kế hoạch KD
  // để Ngành ICB (/nganh) và Snapshot Bộ lọc (/bo-loc & MCP) luôn phản ánh 100% dữ liệu tươi nhất
  runCommand('node', ['scripts/sync-industry-data.mjs', '--skip-manifest'], 'Đồng bộ Đánh giá Ngành ICB & KQKD chuẩn');
  runCommand('node', ['scripts/sync-screener-snapshot.mjs'], 'Biên dịch Snapshot Bộ lọc Cổ phiếu (screener_stocks_snapshot.json)');

  // Bước 10: Đồng bộ kho tài liệu (BCTC, BCTN, AGM, Charts) lên Cloudflare R2
  runCommand('node', ['scripts/sync-to-r2.mjs'], 'Đồng bộ kho tài liệu BCTC, BCTN, AGM & Charts lên Cloudflare R2');

  // Cập nhật mốc thời gian thành công
  try {
    fs.writeFileSync(SYNC_STATE_FILE, JSON.stringify({
      last_success_at: new Date().toISOString(),
      updated_by: 'local-runner',
    }, null, 2), 'utf-8');
  } catch (e) {}

  // Bước 11: Git Commit & Push dữ liệu sạch lên GitHub (chống kẹt xung đột JSON với GitHub Actions)
  if (!skipGit) {
    console.log('\n[Git] Kiểm tra và đẩy dữ liệu mới lên GitHub...');
    let hasStagedChanges = false;
    try {
      for (const target of TRACKED_DATA_TARGETS) {
        if (fs.existsSync(path.join(ROOT_DIR, target))) {
          spawnSync('git', ['add', '-f', target], { cwd: ROOT_DIR });
        }
      }
      execSync('git diff --cached --quiet', { cwd: ROOT_DIR, stdio: 'pipe' });
      console.log('ℹ️ [Git] Không có dữ liệu mới cần commit.');
    } catch {
      hasStagedChanges = true;
    }

    if (hasStagedChanges) {
      try {
        const timestamp = new Date().toLocaleString('vi-VN', { timeZone: 'Asia/Ho_Chi_Minh' });
        const commitMsg = `chore(local-sync): auto update market, maritime & drive data (${timestamp})`;
        execSync(`git commit -m "${commitMsg}"`, { cwd: ROOT_DIR, stdio: 'inherit' });
        console.log(`✅ [Git] Đã commit dữ liệu mới: ${commitMsg}`);

        // Đồng bộ với origin/main: giữ nguyên các file chỉ có trên GitHub Actions (ví dụ bctc_cloud_status.json)
        // và ưu tiên phiên bản snapshot vừa cào mới nhất tại local nếu hai bên cùng chạm 1 file JSON.
        execSync('git fetch origin main', { cwd: ROOT_DIR, stdio: 'inherit' });
        try {
          execSync('git rebase --autostash -X theirs origin/main', { cwd: ROOT_DIR, stdio: 'inherit' });
        } catch (rebaseErr) {
          console.warn('⚠️ [Git] Rebase gặp xung đột (ví dụ file nhị phân .db) -> chuyển sang merge -X ours an toàn...');
          spawnSync('git', ['rebase', '--abort'], { cwd: ROOT_DIR, stdio: 'inherit' });
          execSync('git merge --no-edit -X ours origin/main', { cwd: ROOT_DIR, stdio: 'inherit' });
        }

        execSync('git push origin main', { cwd: ROOT_DIR, stdio: 'inherit' });
        console.log('🚀 [Git] ĐÃ PUSH THÀNH CÔNG DỮ LIỆU MỚI LÊN GITHUB REPOSITORY!');
      } catch (pushErr) {
        console.error('❌ [Git] Lỗi khi commit/push:', pushErr.message);
        process.exitCode = 1;
      }
    }
  }

  logHeader('HOÀN TẤT ĐỒNG BỘ DỮ LIỆU TẠI LOCAL!');
}

main().catch(console.error);
