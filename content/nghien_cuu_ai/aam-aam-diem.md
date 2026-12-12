---
title: "[AAM] AAM điểm"
ticker: "AAM"
date: "12/12/2026"
score: 98.7
classification: "Kém Hấp Dẫn"
price: 7.81
targetPrice: 7.81
upside: 0
filename: "AAM điểm.docx"
---

```python
# Verify all basic metrics for AAM at price 7,810 VND
price = 7810
shares_issued = 12_346_411
treasury_shares = 1_895_229
shares_outstanding = 10_451_182
assert shares_issued - treasury_shares == shares_outstanding

mcap = shares_outstanding * price / 1e9  # tỷ VND
equity_q3 = 200_938_571_806 / 1e9
bvps = equity_q3 * 1e9 / shares_outstanding
pb = price / bvps

# Balance sheet Q3/2026 (tỷ VND)
cash_eq = 7_710_255_638 / 1e9
htm = 140_000_000_000 / 1e9
total_cash = cash_eq + htm
total_debt = 0.0
net_cash = total_cash - total_debt
net_cash_per_share = net_cash * 1e9 / shares_outstanding

total_liab = 1_994_828_662 / 1e9
net_net_cash = total_cash - total_liab
net_net_cash_ps = net_net_cash * 1e9 / shares_outstanding

# Post-Nov 16, 2026 Motilen divestment
motilen_shares = 420_512
motilen_sale_price = 8000
motilen_proceeds = motilen_shares * motilen_sale_price / 1e9
motilen_cost = 6_938_448_000 / 1e9
motilen_prov = 2_110_151_524 / 1e9
motilen_bv = motilen_cost - motilen_prov
motilen_q4_loss = motilen_bv - motilen_proceeds

net_cash_proforma = net_cash + motilen_proceeds
net_cash_proforma_ps = net_cash_proforma * 1e9 / shares_outstanding

# Biological assets + Inventory + VAT
bio_q3 = 17_691_794_449 / 1e9
inv_q3 = 1_966_214_748 / 1e9
vat_q3 = 4_328_220_045 / 1e9
ar_net_q3 = 1_117_883_757 / 1e9
clp_cost = 4_134_920_000 / 1e9
clp_shares = 237_082
clp_otc_val = clp_shares * 3400 / 1e9

# P&L 9M/2026 vs 9M/2025
rev_9m26 = 66_059_645_130 / 1e9
rev_9m25 = 161_146_360_913 / 1e9
gp_9m26 = 7_983_369_226 / 1e9
fin_rev_9m26 = 5_045_427_708 / 1e9
fin_exp_9m26 = 619_888_577 / 1e9
sga_9m26 = 4_149_670_243 / 1e9
other_net_9m26 = -793_108_948 / 1e9
ebt_9m26 = 7_466_129_166 / 1e9
npat_9m26 = 6_021_416_503 / 1e9
npat_9m25 = 2_736_058_656 / 1e9

# Core EBT 9M/2026 (ex-financial)
core_ebt_9m26 = gp_9m26 - sga_9m26 + other_net_9m26
fin_net_9m26 = fin_rev_9m26 - fin_exp_9m26

print(f"Market Cap: {mcap:.2f} ty | BVPS: {bvps:,.0f} d | P/B: {pb:.2f}x")
print(f"Net Cash Q3/26: {net_cash:.2f} ty ({net_cash_per_share:,.0f} d/cp) = {net_cash/mcap:.2f}x Mcap")
print(f"Net Cash after ALL liabilities: {net_net_cash:.2f} ty ({net_net_cash_ps:,.0f} d/cp)")
print(f"Motilen proceeds: {motilen_proceeds:.3f} ty | BV: {motilen_bv:.3f} ty | Q4 loss: {motilen_q4_loss:.3f} ty")
print(f"Net Cash Pro-forma (post Motilen): {net_cash_proforma:.2f} ty ({net_cash_proforma_ps:,.0f} d/cp) = {net_cash_proforma/mcap:.2f}x Mcap")
print(f"CLP cost: {clp_cost:.3f} ty | OTC value (~3,400d): {clp_otc_val:.3f} ty | Implied impairment risk: {clp_cost - clp_otc_val:.3f} ty")
print(f"9M/26 Rev: {rev_9m26:.2f} ty ({(rev_9m26/rev_9m25-1)*100:.1f}% YoY) | GP: {gp_9m26:.2f} ty (GPM {gp_9m26/rev_9m26*100:.1f}%)")
print(f"9M/26 Core EBT: {core_ebt_9m26:.2f} ty | Net Fin: {fin_net_9m26:.2f} ty | Total EBT: {ebt_9m26:.2f} ty | NPAT: {npat_9m26:.2f} ty (+{(npat_9m26/npat_9m25-1)*100:.1f}% YoY)")
```

```python
# Valuation & Scoring calculation for AAM at 7,810 VND
price = 7810
shares = 10_451_182
mcap = shares * price / 1e9  # 81.6237 tỷ

# Net Cash Pro-forma (after Nov 16, 2026 Motilen sale +3.364 tỷ)
net_cash_q3 = 147.7103
motilen_cash = 3.3641
net_cash_pf = net_cash_q3 + motilen_cash  # 151.0744 tỷ

# Operating Working Capital check
owc = 17.6918 + 1.9662 + 4.3282 + 1.1179 - 1.9948  # 23.1093 tỷ

# SOTP 3 Scenarios (tỷ VND)
# 1. Core business (Farming + OWC)
core_cons, core_base, core_bull = 12.0, 18.0, 24.0
# 2. Net Cash Pro-forma
cash_cons, cash_base, cash_bull = net_cash_pf, net_cash_pf, net_cash_pf
# 3. Financial investment remaining (CLP)
clp_cons, clp_base, clp_bull = 0.5, 0.8, 2.0
w_clp = 0.50
# 4. Fixed Assets + Land Use Rights (Vinh Long ponds + Tra Noc factory/cold storage/cheap lease)
land_cons, land_base, land_bull = 20.0, 45.0, 80.0
w_land = 0.25

sotp_cons = core_cons + cash_cons + clp_cons + land_cons
sotp_base = core_base + cash_base + clp_base + land_base
sotp_bull = core_bull + cash_bull + clp_bull + land_bull

# SOTP Chuẩn hóa = Core (Base) + Net Cash + sum(Hidden * W_catalyst)
sotp_std = core_base + net_cash_pf + (clp_base * w_clp) + (land_base * w_land)

print(f"OWC net: {owc:.2f} ty")
print(f"SOTP Thận trọng: {sotp_cons:.2f} ty ({sotp_cons*1e9/shares:,.0f} d/cp) | P/SOTP = {mcap/sotp_cons:.2f}x")
print(f"SOTP Cơ sở:      {sotp_base:.2f} ty ({sotp_base*1e9/shares:,.0f} d/cp) | P/SOTP = {mcap/sotp_base:.2f}x")
print(f"SOTP Lạc quan:   {sotp_bull:.2f} ty ({sotp_bull*1e9/shares:,.0f} d/cp) | P/SOTP = {mcap/sotp_bull:.2f}x")
print(f"SOTP Chuẩn hóa:  {sotp_std:.2f} ty ({sotp_std*1e9/shares:,.0f} d/cp) | P/SOTP_std = {mcap/sotp_std:.2f}x | Ratio = {sotp_std/mcap:.3f}x")

# --- SCORING ENGINES ---
# Normalized NPAT 2027F:
# Core farming NPAT: 3.0 ty
# Net interest income after 20% tax: 155 * 5.5% * 0.8 = 6.82 ty
# Total Normalized NPAT: 9.5 ty (conservative)
npat_2027f = 9.5  # tỷ
earnings_yield = (npat_2027f / mcap) * 100  # %

# Engine 1: Cash dividend yield (Y_div)
# 2026 AGM plan: >= 3% (300 VND/share), already paid interim 300 VND in Aug 2026.
# With 9M/2026 NPAT = 6.02 ty and FY26F ~ 8.1 ty (or 6-8 ty), expected sustainable cash dividend = 400 - 500 VND/cp?
# WAIT: Let's be conservative! Historical dividend: 2020-2021 (0%), 2022 (700d), 2023-2025 (0%), 2026 interim (300d).
# Because management is stingy with dividends historically (0% in 2023-2025 even with 100+ ty cash!), we should conservatively estimate annual expected cash dividend = 400 VND/cp (4%) or 300 VND/cp (3%)!
# Let's check 300 VND (3%) vs 400 VND (4%) vs 500 VND (5%).
# Wait: 2026 they already paid 300d in Aug 2026 based on 6M profit of 5.8 ty, and AGM explicitly resolved "từ 3% trở lên". With 2026F NPAT ~7-8 ty and 2027F ~9.5 ty, 400 VND/cp (4.18 ty total, payout ~44% of 9.5 ty) or 300 VND/cp (3.14 ty, payout ~33%) is very realistic. Let's check sensitivity for 350d or 400d!
for div_ps in [300, 400, 500]:
    y_div = (div_ps / price) * 100
    y_ret = earnings_yield - y_div
    # K_ROIC: AAM keeps retained earnings mainly in bank deposits (~5.5% pre-tax, ~4.4% after tax) + small fish farming!
    # Per skill instructions: "K_ROIC = 0,50 - 0,75: Doanh nghiệp giữ lại nhiều lợi nhuận nhưng chỉ gửi ngân hàng lãi suất thấp (4–6%/năm) hoặc đắp vào dự án kém hiệu quả."
    k_roic = 0.60
    eng2 = y_ret * k_roic
    
    # Engine 3: R_SOTP = min(8.0%, [(SOTP_std / Mcap)^(1/5) - 1] * 15%)
    r_sotp_std = min(8.0, (((sotp_std / mcap) ** (1/5)) - 1) * 100 * 0.15)
    # Full unlock (Level 3): Converging toward SOTP Base over 5 years (or using SOTP Base with higher realization)
    # Wait: Let's see how Level 1, 2, 3 are computed!
    r_sotp_full = (((sotp_base / mcap) ** (1/5)) - 1) * 100  # pure 5-yr convergence to SOTP Base? Wait, let's check both ways!
    
    print(f"\n--- Div = {div_ps} d/cp (Y_div = {y_div:.2f}%) ---")
    print(f"Earnings Yield = {earnings_yield:.2f}% | Y_ret = {y_ret:.2f}% | Eng2 (K={k_roic}) = {eng2:.2f}%")
    print(f"Eng3 (R_SOTP std) = {r_sotp_std:.2f}% | Pre-G total (L1) = {y_div + eng2:.2f}% | Pre-G total (L2) = {y_div + eng2 + r_sotp_std:.2f}%")
    for g in [0.75, 0.80, 0.85, 0.90]:
        cagr_l1 = (y_div + eng2) * g
        cagr_l2 = (y_div + eng2 + r_sotp_std) * g
        # Level 3: Full unlock - converging to SOTP_base over 5 years + dividends/earnings (avoiding double counting: if stock re-rates to SOTP_base over 5 yrs + Y_div, or adding capped/uncapped R_SOTP)
        # Wait: let's check what 100tr grows to in 1, 3, 5 yrs
        print(f"  G={g:.2f} -> L1: {cagr_l1:.2f}% ({cagr_l1*10:.1f} pts) | L2: {cagr_l2:.2f}% ({cagr_l2*10:.1f} pts)")
```

```python
# Final exact math verification for AAM at 7,810 VND
price = 7810
shares = 10_451_182
mcap = shares * price / 1e9  # 81.6237 tỷ

# Cash & Balance sheet
cash_q3 = 147.710255638  # tỷ
motilen_proceeds = 420_512 * 8000 / 1e9  # 3.364096 tỷ
net_cash_pf = cash_q3 + motilen_proceeds  # 151.07435 tỷ

# SOTP components (tỷ VND)
# Core business: Normalized NPAT 3.0 ty/yr
core_cons, core_base, core_bull = 12.0, 18.0, 24.0
# Net Cash Pro-forma
cash_val = net_cash_pf  # 151.07 tỷ
# CLP (237,082 shares, cost 4.135 ty, OTC ~3,400d)
clp_cons, clp_base, clp_bull = 0.50, 0.81, 2.00
w_clp = 0.50
# Land & Fixed Assets (Vinh Long ponds QSDD BV 16.96 ty, Factory/Cold Storage 2,500t orig 92.2 ty BV 2.87 ty, Tra Noc 3.5ha cheap lease to 2046)
land_cons, land_base, land_bull = 20.00, 45.00, 80.00
w_land = 0.25

sotp_cons = core_cons + cash_val + clp_cons + land_cons
sotp_base = core_base + cash_val + clp_base + land_base
sotp_bull = core_bull + cash_val + clp_bull + land_bull
sotp_std  = core_base + cash_val + (clp_base * w_clp) + (land_base * w_land)

# Forecast Normalized 2027F NPAT
# Core NPAT: 3.0 ty
# Interest income: 155 ty * 5.5% * (1 - 20%) = 6.82 ty
# Total Normalized NPAT: 9.50 ty (conservative)
npat_2027f = 9.50
eps_2027f = npat_2027f * 1e9 / shares
pe_fwd = price / eps_2027f
ey = (npat_2027f / mcap) * 100  # 11.6388%

# Expected Cash Dividend: 400 VND/cp/year (4% par; 2026 interim already 300d, AGM plan >=3%)
# Payout = 400 * 10.451M = 4.18 ty (~44% of normalized NPAT 9.5 ty)
div_ps = 400
y_div = (div_ps / price) * 100  # 5.1216%
y_ret = ey - y_div              # 6.5171%
k_roic = 0.60                   # Retained earnings mostly parked in bank deposits (~4.4% after tax)
eng2 = y_ret * k_roic           # 3.9103%

# Engine 3: R_SOTP (Standardized)
sotp_ratio_std = sotp_std / mcap  # 2.2141x
r_sotp_std = min(8.0, ((sotp_ratio_std ** (1/5)) - 1) * 100 * 0.15)  # 2.5844%

# Pre-G Totals
cagr_l1_pre = y_div + eng2               # 9.0319%
cagr_l2_pre = y_div + eng2 + r_sotp_std  # 11.6163%

# Level 3: Full Unlock (Price converges to SOTP Base over 5 years + Cash Dividend Y_div; no double counting of Y_ret)
# Wait: If we use G-score on Level 3 as well, or show raw unlock?
# Let's check: Price convergence CAGR = (sotp_base / mcap)^(1/5) - 1 = 21.36%
# Plus Y_div = 5.12% -> Total pre-G = 26.48%
# With G = 0.85 -> 22.51% (225.1 pts). With G = 0.80 -> 21.18% (211.8 pts).
cagr_price_l3 = ((sotp_base / mcap) ** (1/5) - 1) * 100
cagr_l3_pre = cagr_price_l3 + y_div

# G-Score proposed: 0.85 (Zero debt, no dilution/ESOP, modest executive pay, cleared Motilen cross-holding;
# deducted -0.15 for family control hoarding cash / low payout history 0% in 2023-2025, Motilen loss-cut optics, idle factory & low liquidity)
g_score = 0.85

cagr_l1 = cagr_l1_pre * g_score
cagr_l2 = cagr_l2_pre * g_score
cagr_l3 = cagr_l3_pre * g_score

def sim_100m(cagr_pct):
    r = cagr_pct / 100.0
    return 100*(1+r)**1, 100*(1+r)**3, 100*(1+r)**5

print(f"MCap: {mcap:.2f} ty | EPS 27F: {eps_2027f:,.0f} d | P/E 27F: {pe_fwd:.2f}x | EY: {ey:.2f}%")
print(f"Y_div: {y_div:.2f}% | Y_ret: {y_ret:.2f}% | Eng2 (K=0.60): {eng2:.2f}% | R_SOTP: {r_sotp_std:.2f}%")
print(f"SOTP Cons: {sotp_cons:.2f} ty ({sotp_cons*1e9/shares:,.0f} d/cp)")
print(f"SOTP Base: {sotp_base:.2f} ty ({sotp_base*1e9/shares:,.0f} d/cp)")
print(f"SOTP Bull: {sotp_bull:.2f} ty ({sotp_bull*1e9/shares:,.0f} d/cp)")
print(f"SOTP Std:  {sotp_std:.2f} ty ({sotp_std*1e9/shares:,.0f} d/cp) | P/SOTP_std = {mcap/sotp_std:.2f}x")
print("\n--- BEFORE G-SCORE (G = 1.00) ---")
for name, c in [("L1 (Phong thu)", cagr_l1_pre), ("L2 (Chuan hoa)", cagr_l2_pre), ("L3 (Mo khoa)", cagr_l3_pre)]:
    y1, y3, y5 = sim_100m(c)
    print(f"{name:15s}: CAGR = {c:5.2f}% | Score = {c*10:5.1f} | 1Y={y1:5.1f} | 3Y={y3:5.1f} | 5Y={y5:5.1f}")

print(f"\n--- WITH PROPOSED G-SCORE (G = {g_score:.2f}) ---")
for name, c in [("Bank 10%", 10.0), ("L1 (Phong thu)", cagr_l1), ("L2 (Chuan hoa)", cagr_l2), ("L3 (Mo khoa)", cagr_l3)]:
    y1, y3, y5 = sim_100m(c)
    print(f"{name:15s}: CAGR = {c:5.2f}% | Score = {c*10:5.1f} | 1Y={y1:5.1f} | 3Y={y3:5.1f} | 5Y={y5:5.1f}")

# Sensitivity table for user's own G-score (0.70, 0.80, 0.85, 0.90, 1.00)
print("\n--- SENSITIVITY BY USER'S G-SCORE (Level 2 Official Score) ---")
for g in [0.70, 0.75, 0.80, 0.85, 0.90, 0.95, 1.00]:
    print(f"G = {g:.2f} -> L2 CAGR = {cagr_l2_pre*g:5.2f}% -> Score = {cagr_l2_pre*g*10:5.1f} diem")
```

# BÁO CÁO PHÂN TÍCH CHUYÊN SÂU & CHẤM ĐIỂM ĐỊNH GIÁ: AAM (CTCP THỦY SẢN MEKONG)

- **Thị giá tham chiếu:** **7.810 VNĐ/cp** (ngày 11/12/2026)
- **Số cổ phiếu đang lưu hành:** **10.451.182 cp** *(tổng phát hành 12.346.411 cp, trừ 1.895.229 cổ phiếu quỹ)*
- **Vốn hóa thị trường:** **81,62 tỷ đồng** | **Vốn chủ sở hữu (Q3/2026):** **200,94 tỷ đồng** (BVPS: **19.226 đ/cp**, **P/B = 0,41x**)
- **Kết luận nhanh:** AAM là trường hợp **Net-Net ("điếu xì gà hút dở") kinh điển** với lượng tiền mặt ròng lên tới **151,07 tỷ đồng (~14.455 đ/cp, gấp 1,85 lần vốn hóa)** và 0 đồng nợ vay. Tuy nhiên, vì doanh nghiệp đã **ngừng hoàn toàn mảng chế biến xuất khẩu**, chuyển sang nuôi cá bán nguyên liệu quy mô nhỏ và **ôm ~75% tổng tài sản đi gửi tiết kiệm ngân hàng**, tốc độ sinh lời nội sinh bị kìm hãm nặng nề. Ở mức giá 7.810 đ/cp, **Điểm Chuẩn hóa chưa nhân G-Score là 116,2 điểm** và **Điểm Xếp hạng Đề xuất (G = 0,85) đạt 98,7 điểm** — nằm ngay ranh giới **LOẠI BỎ / CHỈ THEO DÕI CHỜ CÚ HÍCH (VALUE TRAP)**.

## PHẦN 1: PHÂN TÍCH CHUYÊN SÂU 5 TRỤ CỘT (FORENSIC ANALYSIS)

### Trụ cột 1: Chất lượng Tài chính & Bóc tách Bảng Cân đối (Forensic Balance Sheet)

1. **Cú chuyển dịch mô hình kinh doanh & Chất lượng lợi nhuận 9T/2026:**

  - **Ngừng chế biến xuất khẩu, chuyển sang "nuôi cá + gửi ngân hàng":** Doanh thu thuần 9T/2026 đạt **66,06 tỷ đồng (-59,0% YoY)**; trong đó doanh thu bán thành phẩm và doanh thu xuất khẩu đều bằng **0 đồng** (cùng kỳ 9T/2025 bán thành phẩm 71,65 tỷ, xuất khẩu 59,58 tỷ). Gần như 100% doanh thu (65,66 tỷ, tỷ trọng 99,4%) đến từ bán cá tra nguyên liệu nội địa, cộng thêm 0,40 tỷ dịch vụ cho thuê. Quy mô nhân sự thu gọn còn **48 người** (đầu năm 55 người).
  - **Vì sao doanh thu lao dốc -59% nhưng LNST 9T/2026 vẫn tăng +120,1% YoY (đạt 6,02 tỷ vs. 2,74 tỷ)?** Nhờ đóng mảng chế biến (vốn biên mỏng và tốn chi phí cố định), chi phí bán hàng giảm về **0 đồng** (cùng kỳ 3,81 tỷ), chi phí QLDN giảm xuống **4,15 tỷ** (-28,2% YoY), và đặc biệt "Chi phí khác" (phản ánh chi phí ngừng việc/vận hành dưới công suất nhà máy) giảm mạnh từ 8,87 tỷ xuống chỉ còn **0,79 tỷ**.
  - **Bóc tách Cốt lõi vs. Tài chính (9T/2026):**

    - *LNTT cốt lõi (nuôi cá + cho thuê):* `7,98 tỷ (LNG) - 4,15 tỷ (QLDN) - 0,79 tỷ (chi phí khác) = +3,04 tỷ đồng` (biên gộp cá nguyên liệu đạt 12,1%).
    - *Lợi nhuận tài chính ròng:* `5,05 tỷ (chủ yếu lãi tiền gửi) - 0,62 tỷ (trích dự phòng Motilen) = +4,43 tỷ đồng` (**chiếm 59,3% tổng LNTT 7,47 tỷ**).
    - *Điểm mù kế toán Q3/2026 cần lưu ý:* Dù nắm 140 tỷ tiền gửi có kỳ hạn tại 30/09/2026, AAM chỉ ghi nhận **222 triệu đồng** lãi tiền gửi trong Q3 (do BCTC quý tự lập không trích lãi dự thu như BCTC soát xét bán niên từng trích 2,48 tỷ). Với mặt bằng lãi suất tiền gửi doanh nghiệp ~5,5%/năm tại HDBank, Eximbank, Vikki, VietABank, lãi tiền gửi thực chất của AAM đạt **~8,0–8,5 tỷ/năm (~2,0–2,1 tỷ/quý)** và phần chưa hạch toán sẽ dồn vào Q4/2026 khi kiểm toán cuối năm.
  - **Dòng tiền (OCF):** OCF 9T/2026 dương **+15,30 tỷ đồng** (gấp 2,54 lần LNST), chủ yếu nhờ thu hẹp đàn cá tra nuôi ngắn hạn (giảm từ 29,32 tỷ đầu năm xuống 17,69 tỷ cuối Q3) và thu hồi 3,54 tỷ trả trước nhà cung cấp thức ăn Proconco để gom tiền gửi ngân hàng.
2. **Tiền mặt ròng (Net Cash) — "Pháo đài tiền mặt" siêu thực:**

  - Tại 30/09/2026: Tiền & tương đương tiền đạt **7,71 tỷ** + Tiền gửi có kỳ hạn ngắn hạn (HTM) **140,00 tỷ** = **147,71 tỷ đồng**; Tổng nợ vay ngắn và dài hạn = **0 đồng** => **Net Cash (Q3/2026) = 147,71 tỷ đồng (14.133 đ/cp = 1,81x vốn hóa)**.
  - **Cập nhật trọng yếu tháng 11/2026:** Ngày 16/11/2026, AAM công bố hoàn tất thoái sạch **420.512 cp (29,2% VĐL)** tại công ty liên kết duy nhất là **CTCP VLXD Motilen Cần Thơ** với giá **8.000 đ/cp**, thu về thêm **3,36 tỷ đồng tiền mặt**.

    - *Tác động P&L Q4/2026:* So với giá trị ghi sổ sau dự phòng tại 30/09 (`6,94 tỷ giá gốc - 2,11 tỷ dự phòng = 4,83 tỷ`), AAM sẽ ghi nhận thêm khoảng **1,46 tỷ đồng lỗ tài chính** vào Q4/2026 (sẽ được bù đắp hoàn toàn bởi phần lãi tiền gửi dồn về Q4).
    - *Tác động Tiền mặt:* **Net Cash Pro-forma tăng lên 151,07 tỷ đồng (14.455 đ/cp = 1,85x vốn hóa)**. Ngay cả khi trừ **toàn bộ 1,99 tỷ nợ phải trả** (phải trả người bán, lương tháng 13, quỹ KTPL, ký quỹ), lượng tiền ròng tuyệt đối vẫn đạt **149,08 tỷ đồng (14.264 đ/cp)**.
3. **Tài sản ẩn & "Của để dành" (Hidden Assets):**

  - **Vốn lưu động hoạt động sạch:** Ngoài tiền mặt, AAM còn **17,69 tỷ** cá tra đang nuôi ngắn hạn (dự phòng 0đ), **1,97 tỷ** nguyên vật liệu, **4,33 tỷ** thuế GTGT được khấu trừ và **1,12 tỷ** phải thu ròng (nợ xấu cũ 1,61 tỷ của Al Sarab Foodstuff đã trích dự phòng 100%) => Tổng vốn lưu động hoạt động ròng (sau trừ toàn bộ 1,99 tỷ nợ phải trả) là **23,11 tỷ đồng**.
  - **Tài sản cố định đã khấu hao gần hết:** Nguyên giá TSCĐ hữu hình **92,19 tỷ** đã khấu hao **89,32 tỷ (96,9%)**, giá trị còn lại chỉ **2,87 tỷ** (gồm 2 xe Camry/Lexus còn 1,93 tỷ và nâng cấp kho 25B 0,62 tỷ). Toàn bộ nhà máy chế biến 3 phân xưởng, băng chuyền IQF (nguyên giá 11,1 tỷ) và hệ thống kho lạnh 2.500 tấn (nguyên giá 9,9 tỷ) đã khấu hao về **0 đồng**.
  - **Quỹ đất vùng nuôi & Đất thuê KCN giá rẻ:**

    - *Quyền sử dụng đất (TSCĐ vô hình):* Nguyên giá **27,84 tỷ**, GTCL **16,96 tỷ**, gồm QSDĐ Ngư trường Đông Hậu (xã Ngãi Tứ, Vĩnh Long — vùng nuôi 150 ha, nguyên giá QSDĐ 18,33 tỷ), QSDĐ Ngư trường Tích Thiện (Trà Ôn, Vĩnh Long — vùng nuôi 57,91 ha, nguyên giá 6,31 tỷ), 02 lô đất Quới Phú Lợi (1,43 tỷ) và QSDĐ khác (1,77 tỷ). Ngoài ra, AAM trả trước 1,2 tỷ thuê 2,2 ha đất cồn Đông Hậu đến 08/2031.
    - *Đất thuê KCN Trà Nóc (TP Cần Thơ):* Tổng cộng **~3,50 ha** gồm 27.562 m² (thuê đến 31/12/2046, giá thuê lịch sử cực rẻ 4.200 đ/m²/năm + 0,2 USD phí hạ tầng), 5.666 m² (đến 09/2046) và 1.776 m² đất UBND TP Cần Thơ (đến 2054) — tổng nghĩa vụ tiền thuê chỉ **~470 triệu đồng/năm**.
  - **Khoản đầu tư dài hạn còn lại:** **237.082 cp (2,7% VĐL)** CTCP Thủy sản Cửu Long (CLP — đã hủy niêm yết, giao dịch OTC), giá gốc **4,13 tỷ đồng** (~17.441 đ/cp) và **chưa trích lập dự phòng**. Giá tham chiếu OTC gần nhất quanh 3.400 đ/cp (~0,81 tỷ) => Tiềm ẩn rủi ro trích lập/cắt lỗ khoảng **2,5–3,3 tỷ đồng** khi thực hiện thoái vốn theo NQ ĐHĐCĐ 2026.

### Trụ cột 2: Lợi thế Cạnh tranh (Moat) & Quản trị Doanh nghiệp (Governance)

- **Con hào kinh tế (Moat — Rất yếu):** Trong mảng thủy sản, AAM gần như không còn lợi thế cạnh tranh quy mô trước các "ông lớn" như VHC, ANV, IDI nên đã chủ động rút khỏi khâu chế biến xuất khẩu. Mảng nuôi cá tra nguyên liệu bán nội địa mang tính hàng hóa thuần túy (commodity), lợi nhuận hoàn toàn phụ thuộc vào chu kỳ giá cá nguyên liệu ĐBSCL (hiện thuận lợi ở vùng 35.000–38.500 đ/kg cuối tháng 11/2026 theo VASEP, nhưng dễ đảo chiều khi nguồn cung tăng).
- **Thẩm định Quản trị Doanh nghiệp (Vòng lọc Sinh tử):**

  - *Điểm cộng (Kỷ luật bảo toàn vốn tốt):* Không vay nợ; không phát hành tăng vốn pha loãng hay ESOP; không có giao dịch rút ruột qua phải thu/trả trước bên liên quan (công nợ bên liên quan = 0đ, khoản ứng nuôi cá cho ông Trần Văn Quang giảm từ 1,5 tỷ xuống 0,7 tỷ); thu nhập HĐQT/BGĐ/BKS rất khiêm tốn (tổng cộng chỉ **447,7 triệu đồng cho 11 người trong 6T/2026** và **309,2 triệu đồng trong Q3/2026**); đã dứt khoát thoái vốn Motilen để cắt nguồn lỗ liên kết.
  - *Điểm trừ (Rủi ro Bẫy giá trị & Công ty gia đình):*

    1. **Cơ cấu sở hữu gia đình cô đặc:** Ông Lương Hoàng Mãnh nắm 4,88 triệu cp (~46,7% lượng cp lưu hành) cùng các con (ông Lương Hoàng Duy — tân Chủ tịch HĐQT từ 15/01/2026; ông Lương Hoàng Khánh Duy — Phó Chủ tịch) chi phối tuyệt đối. Cổ đông thiểu số không thể thúc ép doanh nghiệp chia cổ tức đặc biệt hay thanh lý tài sản.
    2. **Sở hữu chéo nhạy cảm với Motilen Cần Thơ:** Trước khi AAM bán cắt lỗ 29,2% vốn Motilen ở giá 8.000 đ/cp (tháng 11/2026), chính Motilen Cần Thơ (có cùng trụ sở Lô 24 KCN Trà Nóc) lại gom mua thêm 263.200 cp AAM vào tháng 6/2026, nâng sở hữu lên 1.031.618 cp (~9,87% lượng cp lưu hành). Dù quy mô lỗ cắt giảm thêm chỉ 1,46 tỷ (<0,75% VCSH), tính minh bạch trong giao dịch này cần được trừ điểm thận trọng.
    3. **Lịch sử phân bổ vốn & cổ tức quá dè sẻn:** Dù sở hữu hơn 100 tỷ tiền mặt suốt nhiều năm, AAM **không chia cổ tức giai đoạn 2023–2025** (chỉ chia 700đ năm 2022 và mới tạm ứng 300đ đợt 1/2026). Ngoài ra, Công ty không trình bày kế hoạch tái đầu tư sinh lời cao, cũng không có lộ trình xử lý **1,895 triệu cổ phiếu quỹ** hay khối nhà máy/kho lạnh đang để trống.

### Trụ cột 3: Động lực Tăng trưởng (Catalysts) & Nghĩa vụ Tài chính Đất đai

- **Điểm rơi lợi nhuận 2026–2027:**

  - *Ngắn hạn (Q4/2026):* Giá cá tra nguyên liệu duy trì ở mức cao (35.000–38.500 đ/kg) hỗ trợ biên gộp thu hoạch đàn cá 17,69 tỷ còn lại; đồng thời lãi tiền gửi chưa ghi nhận trong Q3 sẽ được hạch toán dồn vào Q4 (~3,6–3,8 tỷ), đủ bù khoản lỗ thoái vốn Motilen (-1,46 tỷ). Dự phóng LNST cả năm 2026 đạt **~8,1 tỷ** (hoặc ~5,5–6,0 tỷ nếu kiểm toán yêu cầu trích trước dự phòng CLP).
  - *Trung hạn (2027F — Bình thường hóa):* Khối tiền gửi bình quân ~155 tỷ (lãi suất ~5,5%/năm, thuế suất 20%) tạo ra **~6,8 tỷ LNST tài chính chắc chắn mỗi năm**. Cộng với mảng nuôi cá tra nguyên liệu bình thường hóa (doanh thu ~90 tỷ, biên gộp 10%, trừ chi phí QLDN & duy trì ~5,5 tỷ, thuế suất ưu đãi 15%) tạo **~3,0 tỷ LNST cốt lõi** => **LNST hợp nhất bình thường hóa 2027F dự phóng thận trọng đạt ~9,5 tỷ đồng** (EPS ~909 đ/cp; P/E hợp nhất 2027F = **8,6x**).
- **Catalyst mở khóa thực sự (Chưa xuất hiện):** AAM chỉ thực sự được định giá lại nếu: (i) ĐHĐCĐ 2027 thông qua **nâng cổ tức tiền mặt lên 10%–20%+** hoặc chia cổ tức đặc biệt từ nguồn tiền mặt dư thừa; (ii) Khai thác cho thuê lại hiệu quả hệ thống kho lạnh 2.500 tấn & 3,5 ha đất KCN Trà Nóc; hoặc (iii) Xuất hiện thương vụ M&A / thoái vốn của nhóm cổ đông lớn.
- **Nghĩa vụ tài chính đất đai:** AAM không có dự án BĐS đang chờ quyết toán CPH hay nghĩa vụ nộp tiền sử dụng đất bổ sung. Tiền thuê đất KCN Trà Nóc trả hàng năm (~470 triệu/năm) nằm gọn trong chi phí hoạt động thường xuyên.

### Trụ cột 4: Định giá Chuẩn hóa (P/E Lõi Thực Tế & SOTP Chuẩn Hóa)

#### 1. P/E Lõi Thực Tế (Core Ex-Cash P/E)

- Vốn hóa thị trường (tại giá 7.810 đ/cp): **81,62 tỷ đồng**.
- Trừ 100% Tiền mặt ròng Pro-forma (sau thu tiền thoái Motilen ngày 16/11/2026): **-151,07 tỷ đồng** *(trước Motilen là -147,71 tỷ)*.
- **Vốn hóa Lõi (Core EV):** `81,62 - 151,07 =` **-69,45 tỷ đồng** *(Âm sâu ngay cả khi chưa trừ bất kỳ đồng nào từ đất đai hay vốn lưu động!)*.
- **P/E Lõi Thực Tế:** **ÂM (Negative EV)**. Về mặt lý thuyết kế toán, nhà đầu tư mua AAM đang mua 1 đồng tiền mặt với giá **0,54 đồng** và được tặng miễn phí mảng nuôi cá lãi ~3 tỷ/năm, 23,1 tỷ vốn lưu động ròng, nhà máy/kho lạnh và toàn bộ quỹ đất vùng nuôi.

#### 2. Định giá Từng phần (SOTP / RNAV) & SOTP Chuẩn Hóa

| Hạng mục tài sản / Mảng kinh doanh | Kịch bản Thận trọng (tỷ) | Kịch bản Cơ sở (tỷ) | Kịch bản Lạc quan (tỷ) | Trọng số $W_{\text{catalyst}}$ | Đóng góp SOTP Chuẩn hóa (tỷ) | Cơ sở định giá |
| --- | --- | --- | --- | --- | --- | --- |
| **1. Tiền mặt ròng Pro-forma (Net Cash)** | 151,07 | 151,07 | 151,07 | 1,00 | **151,07** | 147,71 tỷ (Q3/26) + 3,36 tỷ bán Motilen (16/11/26); 0đ nợ vay |
| **2. Mảng Cốt lõi (Nuôi cá + VLĐ ròng)** | 12,00 | 18,00 | 24,00 | 1,00 | **18,00** | 4x / 6x / 8x LNST lõi 3,0 tỷ (VLĐ ròng thực tế 23,11 tỷ) |
| **3. Đầu tư dài hạn còn lại (237k cp CLP)** | 0,50 | 0,81 | 2,00 | 0,50 | **0,41** | Giá gốc 4,13 tỷ; định giá Cơ sở theo OTC ~3.400 đ/cp |
| **4. QSDĐ Vĩnh Long + Kho lạnh/KCN Trà Nóc** | 20,00 | 45,00 | 80,00 | 0,25 | **11,25** | GTCL sổ sách 19,83 tỷ; $W = 0,25$ do chưa có lịch khai thác/thanh lý |
| **TỔNG GIÁ TRỊ (Tỷ VNĐ)** | **183,57** | **214,88** | **257,07** |  | **180,73** |  |
| **Giá trị trên mỗi cổ phiếu (VNĐ/cp)** | **17.565** | **20.561** | **24.598** |  | **17.293** | *Chia cho 10.451.182 cp đang lưu hành* |
| **Tỷ lệ Thị giá / SOTP (tại 7.810 đ)** | **0,44x** | **0,38x** | **0,32x** |  | **0,45x** | *SOTP Chuẩn hóa gấp **2,21x** vốn hóa hiện tại* |

So sánh Vốn hóa AAM với Tiền mặt ròng & Các mức định giá SOTP
### Trụ cột 5: Rủi ro Trọng yếu & Chỉ báo Sớm (Red Flags & Leading Indicators)

1. **Rủi ro "Bẫy giá trị vĩnh viễn" (Permanent Value Trap):** Rủi ro lớn nhất không phải mất vốn mà là **chi phí cơ hội** — nếu Ban lãnh đạo tiếp tục gửi 150+ tỷ ngân hàng hưởng lãi 5,5%/năm và chỉ chia cổ tức 300–400 đ/cp, thị giá AAM có thể đi ngang quanh 7.000–8.500 đ/cp suốt nhiều năm liền.
2. **Rủi ro trích lập dự phòng/cắt lỗ Thủy sản Cửu Long (CLP):** Nếu kiểm toán cuối năm 2026 hoặc thương vụ thoái vốn CLP buộc AAM trích lập/lỗ 2,5–3,3 tỷ đồng, lợi nhuận kế toán ngắn hạn sẽ sụt giảm (dù không ảnh hưởng dòng tiền thực).
3. **Rủi ro chu kỳ giá cá tra & dịch bệnh vùng nuôi:** Nếu giá cá tra nguyên liệu ĐBSCL quay đầu giảm dưới 28.000 đ/kg, mảng cốt lõi có thể hòa vốn hoặc lỗ nhẹ.
4. **Rủi ro thanh khoản cực thấp:** Khối lượng giao dịch bình quân của AAM rất nhỏ, gây khó khăn khi giải ngân hoặc thoát vị thế quy mô lớn.
5. **Chỉ báo sớm cần theo dõi trên BCTC Q4/2026 & ĐHĐCĐ 2027:**

  - Tỷ lệ cổ tức tiền mặt đề xuất cho cả năm 2026 & kế hoạch 2027 (chỉ hấp dẫn thực sự nếu nâng lên $\ge 8\% - 10\%$ trở lên).
  - Tiến độ xử lý 1,895 triệu cổ phiếu quỹ và kết quả thoái vốn CLP.
  - Doanh thu cho thuê kho lạnh/nhà xưởng (nếu AAM bắt đầu cho thuê 3,5 ha KCN Trà Nóc và kho lạnh 2.500 tấn thay vì bỏ không).

## PHẦN 2: CHẤM ĐIỂM CHUẨN HÓA (BENCHMARK TIẾT KIỆM LÃI KÉP 10%/NĂM = 100 ĐIỂM)

### 1. Bóc tách 3 Động cơ Lãi kép (Chu kỳ chuẩn 5 năm, tại giá 7.810 đ/cp)

- **Lợi suất Lợi nhuận Hợp nhất Dự phóng (Earnings Yield 2027F):** `9,50 tỷ / 81,62 tỷ` = **11,64%/năm**.
- **Động cơ 1 – Lãi kép Cổ tức Tiền mặt ($Y_{\text{div}}$):**

  - ĐHĐCĐ 2026 duyệt mức cổ tức *"từ 3% trở lên"* và đã tạm ứng 300 đ/cp tháng 8/2026. Với LNST bình thường hóa ~9,5 tỷ (~909 đ/cp), mức cổ tức tiền mặt kỳ vọng bền vững hàng năm là **400 đ/cp** (tỷ lệ chi trả ~44% LNST, cao hơn lịch sử 2023–2025 vốn bằng 0%).
  - $$
Y_{\text{div}} = \frac{400}{7.810} \times 100\% = \mathbf{5,12\%/\text{năm}}
$$
- **Động cơ 2 – Lãi kép Nội sinh từ Lợi nhuận Giữ lại ($Y_{\text{ret}} \times K_{\text{ROIC}}$):**

  - Lợi nhuận giữ lại trên vốn hóa: $Y_{\text{ret}} = 11,64\% - 5,12\% = \mathbf{6,52\%/\text{năm}}$.
  - **Hệ số hiệu quả tái đầu tư ($K_{\text{ROIC}}$) = 0,60:** Vì phần lợi nhuận giữ lại gần như **chỉ tiếp tục gửi ngân hàng lấy lãi suất thấp (~5,5% trước thuế / ~4,4% sau thuế)** thay vì tái đầu tư vào dự án ROIC cao (nằm đúng khung 0,50–0,75).
  - $$
\text{Động cơ 2} = 6,52\% \times 0,60 = \mathbf{3,91\%/\text{năm}}
$$
- **Động cơ 3 – Mở khóa Tài sản ngầm & Định giá lại ($R_{\text{SOTP}}$):**

  - Tỷ lệ SOTP Chuẩn hóa / Vốn hóa = `180,73 / 81,62 = 2,214x`.
  - $$
R_{\text{SOTP}} = \min\left(8,0\%,\ \left[(2,214)^{1/5} - 1\right] \times 15\%\right) = 17,23\% \times 15\% = \mathbf{2,58\%/\text{năm}}
$$
- **Tổng CAGR trước G-Score ($G = 1,00$):**

  - Cấp độ Phòng thủ ($R_{\text{SOTP}} = 0$): `5,12% + 3,91%` = **9,03%/năm (90,3 điểm)**.
  - Cấp độ Chuẩn hóa Thực tế: `5,12% + 3,91% + 2,58%` = **11,62%/năm (116,2 điểm)**.
  - Cấp độ Mở khóa Toàn diện *(hội tụ về SOTP Cơ sở 214,88 tỷ sau 5 năm = 21,36%/năm + cổ tức tiền mặt 5,12%/năm, không tính trùng lợi nhuận giữ lại)*: **26,48%/năm (264,8 điểm)**.

### 2. Bộ Nhân Quản trị & Bảo toàn vốn (G-Score) — Bảng tự chọn cho Nhà đầu tư

Mức **G-Score tham khảo đề xuất = 0,85** *(không nợ vay, không ESOP/pha loãng, thù lao lãnh đạo thấp giúp giữ nền điểm tốt; trừ 0,15 điểm do rủi ro bẫy giá trị ôm tiền không chia cổ tức giai đoạn 2023–2025, sở hữu gia đình cô đặc, thương vụ sở hữu chéo Motilen và thanh khoản rất thấp)*. Bạn có thể đối chiếu trực tiếp với mức G-Score theo nhận định cá nhân của mình:

| Mức G-Score cá nhân áp dụng | 0,70 | 0,75 | 0,80 | **0,85 (Đề xuất)** | 0,90 | 0,95 | 1,00 (Trung lập) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **CAGR Chuẩn hóa (Cấp 2)** | 8,13% | 8,71% | 9,29% | **9,87%** | 10,45% | 11,04% | 11,62% |
| **ĐIỂM XẾP HẠNG CHÍNH THỨC** | **81,3** | **87,1** | **92,9** | **98,7** | **104,5** | **110,4** | **116,2** |
| **Xếp loại quyết định** | Loại bỏ | Loại bỏ | Loại bỏ | **Loại bỏ / Theo dõi** | Theo dõi | Theo dõi | Theo dõi |

### 3. BẢNG TỔNG HỢP BẮT BUỘC

#### MÔ PHỎNG LÃI KÉP 100 TRIỆU ĐỒNG TRONG 5 NĂM (GỬI TIẾT KIỆM VS. ĐẦU TƯ AAM TẠI GIÁ 7.810 Đ/CP)

*(Tính theo mức G-Score tham khảo = **0,85**; trong ngoặc là giá trị khi G = 1,00)*

| Kịch bản Đầu tư (Gốc ban đầu: 100,0 triệu đồng) | Sau 1 năm (triệu) | Sau 3 năm (triệu) | Sau 5 năm (triệu) | CAGR Kỳ vọng (%/năm) | ĐIỂM QUY CHUẨN | Khuyến nghị |
| --- | --- | --- | --- | --- | --- | --- |
| **0. Gửi Tiết kiệm 10%/năm (Benchmark)** | **110,0** | **133,1** | **161,1** | **10,00%** | **100,0 ĐIỂM** | *Chuẩn so sánh gốc* |
| **1. AAM – Cấp độ Phòng thủ Tuyệt đối** *(Chỉ cổ tức + nội sinh, 0đ mở khóa tài sản)* | 107,7 *(109,0)* | 124,8 *(129,6)* | 144,7 *(154,1)* | 7,68% *(9,03%)* | **76,8 điểm** *(90,3)* | Kém gửi tiết kiệm |
| **2. AAM – Cấp độ Chuẩn hóa Thực tế (ĐIỂM XẾP HẠNG CHÍNH THỨC)** | **109,9** *(111,6)* | **132,6** *(139,1)* | **160,1** *(173,2)* | **9,87%** *(11,62%)* | **98,7 ĐIỂM** *(116,2)* | **LOẠI BỎ / CHỈ THEO DÕI** |
| **3. AAM – Cấp độ Mở khóa Toàn diện** *(Chia tiền/M&A hội tụ về SOTP Cơ sở 20.561đ)* | 122,5 *(126,5)* | 183,9 *(202,3)* | 276,0 *(323,7)* | 22,51% *(26,48%)* | **225,1 điểm** *(264,8)* | *Cần Catalyst cụ thể* |

### KẾT LUẬN HÀNH ĐỘNG

- **Tại mức giá 7.810 đ/cp (98,7 điểm chuẩn hóa):** **Không nên giải ngân tỷ trọng lớn**, chỉ đưa vào danh sách **Theo dõi (Watchlist)**. Dù AAM an toàn tuyệt đối về nguy cơ phá sản nhờ **151,07 tỷ tiền mặt ròng (14.455 đ/cp)**, hiệu suất sinh lời thực tế trên đồng vốn bị "khóa chặt" dưới 10%/năm vì doanh nghiệp gần như chỉ đóng vai trò một **quỹ tiền gửi ngân hàng hưởng lãi suất 5,5%/năm** kèm cổ tức nhỏ giọt.
- **Điều kiện để nâng hạng đầu tư:** Chỉ cân nhắc giải ngân nếu (1) ĐHĐCĐ công bố **chia cổ tức tiền mặt đột biến từ 1.000–1.500 đ/cp trở lên** (khi đó $Y_{\text{div}}$ tăng vọt lên 12,8%–19,2%/năm, đẩy điểm số lên thẳng vùng **160–200+ điểm**), hoặc (2) Thị giá chiết khấu sâu về vùng **5.500–6.000 đ/cp** tạo biên an toàn dòng tiền đủ lớn vượt xa mốc 100 điểm.
