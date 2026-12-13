---
title: "[ABI] ABI điểm"
ticker: "ABI"
date: "12/12/2026"
score: 148.7
classification: "Khả Quan"
price: 17.6
targetPrice: 17.6
upside: 0
filename: "ABI điểm.docx"
---

```python
import numpy as np

# === 1. THÔNG SỐ THỊ TRƯỜNG (12/12/2026) ===
price = 17600  # VND/cp (giá ngày 11/12/2026, đã điều chỉnh sau ngày GDKHQ 27/11/2026 cổ tức tiền mặt 1.500đ)
shares = 101_347_632
mkt_cap = price * shares / 1e9  # tỷ đồng

div_2025_cash = 1500 * shares / 1e9  # 152.021448 tỷ (trả 18/12/2026, chưa phản ánh trên BCTC 30/09/2026)

print(f"Vốn hóa thị trường: {mkt_cap:,.2f} tỷ đồng")
print(f"Cổ tức tiền mặt 2025 sắp chi trả (18/12/2026): {div_2025_cash:,.2f} tỷ đồng")

# === 2. BẢNG CÂN ĐỐI KẾ TOÁN 30/09/2026 (Đơn vị: tỷ VND) ===
cash_equiv = 170.166948
st_invest_total = 3806.609704  # gồm 3703.747 tỷ tiền gửi gốc + 102.862 tỷ lãi dự thu
st_deposit_principal = 3703.747292
accrued_interest = 102.862412
insurance_deposit = 8.000000  # ký quỹ bảo hiểm (TSDH)

total_cash_and_deposits_q3 = cash_equiv + st_invest_total  # 3976.78 tỷ
total_cash_and_deposits_adj = total_cash_and_deposits_q3 - div_2025_cash  # trừ 152.02 tỷ cổ tức

total_assets = 5159.127010
total_liab = 3203.773805
equity_q3 = 1955.353205
equity_adj_div = equity_q3 - div_2025_cash  # VCSH sau khi trừ cổ tức tiền mặt 2025

# Các khoản mục đặc thù bảo hiểm (30/09/2026)
reinsurance_assets = 480.403468  # DP phí nhượng tái 233.99 + DP bồi thường nhượng tái 246.41
tech_reserves_gross = 2175.606889  # DP phí 1426.80 + DP bồi thường 507.42 + DP dao động lớn 241.39
tech_reserves_net = tech_reserves_gross - reinsurance_assets  # 1695.20 tỷ
catastrophe_reserve = 241.390837  # Dự phòng dao động lớn (gồm 160.57 sức khỏe + 80.82 PNT)
unearned_rev_st = 299.914715  # Doanh thu chưa thực hiện ngắn hạn
unearned_comm_rev = 72.454994  # Doanh thu hoa hồng chưa được hưởng
deferred_comm_exp = 181.739794  # Chi phí hoa hồng chưa phân bổ
welfare_fund_bal = 76.354221  # Quỹ KTPL còn dư trên BCĐKT

fixed_assets = 164.350836  # TSCĐ HH 70.24 + TSCĐ VH 94.11 (trong đó QSDĐ nguyên giá 90.73 tỷ)
land_use_rights = 90.732385
other_lt_assets = 21.399767 + 19.177380  # CPTT DH + Phải thu DH khác (gồm 8 tỷ ký quỹ)

print(f"\n--- BẢNG CÂN ĐỐI KẾ TOÁN ---")
print(f"Tổng Tiền & Tiền gửi (30/09/2026): {total_cash_and_deposits_q3:,.2f} tỷ")
print(f"Tổng Tiền & Tiền gửi (sau trừ cổ tức 152 tỷ): {total_cash_and_deposits_adj:,.2f} tỷ (= {total_cash_and_deposits_adj/mkt_cap:.2f}x vốn hóa)")
print(f"VCSH 30/09/2026: {equity_q3:,.2f} tỷ -> BVPS = {equity_q3*1e9/shares:,.0f} đ -> P/B = {mkt_cap/equity_q3:.2f}x")
print(f"VCSH điều chỉnh sau cổ tức 2025: {equity_adj_div:,.2f} tỷ -> BVPS adj = {equity_adj_div*1e9/shares:,.0f} đ -> P/B adj = {mkt_cap/equity_adj_div:.2f}x")
print(f"Dự phòng dao động lớn (Của để dành): {catastrophe_reserve:,.2f} tỷ ({catastrophe_reserve/mkt_cap*100:.1f}% vốn hóa)")
print(f"VCSH adj + 80% DP dao động lớn (sau thuế): {equity_adj_div + 0.8*catastrophe_reserve:,.2f} tỷ -> P/B thực = {mkt_cap/(equity_adj_div + 0.8*catastrophe_reserve):.2f}x")

# Insurance Float (Nguồn vốn chiếm dụng ròng tạo lãi suất)
# Float = Tổng Tiền & Tiền gửi adj - (VCSH adj - Tài sản dài hạn cố định/vận hành)
surplus_cash_theoretical = equity_adj_div - (fixed_assets + 21.399767 + 11.177380) # không trừ 8 tỷ ký quỹ vì là tiền gửi
float_amount = total_cash_and_deposits_adj - surplus_cash_theoretical
print(f"Vốn tiền mặt thuộc cổ đông (VCSH adj - TSCĐ & TSDH): {surplus_cash_theoretical:,.2f} tỷ")
print(f"Insurance Float (Tiền gửi từ nguồn vốn bảo hiểm chiếm dụng): {float_amount:,.2f} tỷ")

# === 3. KẾT QUẢ KINH DOANH & CHẤT LƯỢNG LỢI NHUẬN ===
# Dữ liệu các năm & 9T/2026 (tỷ VND)
data_pnl = {
    '2023': {'net_prem_rev': 2018.416, 'fin_rev': 172.571, 'ins_exp': 1301.434, 'ga_exp': 581.255, 'ebt': 308.111, 'np': 246.347},
    '2024': {'net_prem_rev': 2153.285, 'fin_rev': 149.935, 'ins_exp': 1458.854, 'ga_exp': 588.722, 'ebt': 256.144, 'np': 204.717},
    '2025': {'net_prem_rev': 2452.663, 'fin_rev': 153.413, 'ins_exp': 1673.372, 'ga_exp': 616.208, 'ebt': 318.839, 'np': 254.308},
    '9M25': {'net_prem_rev': 1799.828, 'fin_rev': 110.861, 'ins_exp': 1193.586, 'ga_exp': 466.824, 'ebt': 250.543, 'np': 200.221},
    '9M26': {'net_prem_rev': 1948.207, 'fin_rev': 150.448, 'ins_exp': 1244.785, 'ga_exp': 520.962, 'ebt': 333.277, 'np': 266.233},
    'Q3_25': {'net_prem_rev': 609.290, 'fin_rev': 39.406, 'ins_exp': 419.600, 'ga_exp': 161.444, 'ebt': 67.731, 'np': 54.008},
    'Q3_26': {'net_prem_rev': 650.747, 'fin_rev': 57.919, 'ins_exp': 403.670, 'ga_exp': 199.585, 'ebt': 105.488, 'np': 84.353},
}

print("\n--- BÓC TÁCH LỢI NHUẬN NGHIỆP VỤ BẢO HIỂM VS TÀI CHÍNH ---")
for k, v in data_pnl.items():
    # Lợi nhuận gộp bảo hiểm = net_prem_rev - ins_exp
    # Lợi nhuận thuần nghiệp vụ bảo hiểm (Underwriting Profit) = net_prem_rev - ins_exp - ga_exp
    uw_profit = v['net_prem_rev'] - v['ins_exp'] - v['ga_exp']
    combined_ratio = (v['ins_exp'] + v['ga_exp']) / v['net_prem_rev'] * 100
    print(f"{k:5s} | DT thuần BH: {v['net_prem_rev']:7.1f} | LN nghiệp vụ BH: {uw_profit:6.1f} | Combined Ratio: {combined_ratio:5.1f}% | DT Tài chính: {v['fin_rev']:5.1f} | LNTT: {v['ebt']:5.1f} | LNST: {v['np']:5.1f}")

# Kiểm tra Q4/2025 và TTM (4 quý gần nhất: Q4/25 + 9M/26)
q4_25_ebt = data_pnl['2025']['ebt'] - data_pnl['9M25']['ebt']
q4_25_np = data_pnl['2025']['np'] - data_pnl['9M25']['np']
q4_25_fin = data_pnl['2025']['fin_rev'] - data_pnl['9M25']['fin_rev']
q4_25_rev = data_pnl['2025']['net_prem_rev'] - data_pnl['9M25']['net_prem_rev']
q4_25_ins = data_pnl['2025']['ins_exp'] - data_pnl['9M25']['ins_exp']
q4_25_ga = data_pnl['2025']['ga_exp'] - data_pnl['9M25']['ga_exp']
q4_25_uw = q4_25_rev - q4_25_ins - q4_25_ga

ttm_ebt = q4_25_ebt + data_pnl['9M26']['ebt']
ttm_np = q4_25_np + data_pnl['9M26']['np']
ttm_fin = q4_25_fin + data_pnl['9M26']['fin_rev']
ttm_uw = q4_25_uw + (data_pnl['9M26']['net_prem_rev'] - data_pnl['9M26']['ins_exp'] - data_pnl['9M26']['ga_exp'])

print(f"\nQ4/2025: DT thuần BH={q4_25_rev:.1f}, LN nghiệp vụ BH={q4_25_uw:.1f}, DT TC={q4_25_fin:.1f}, LNTT={q4_25_ebt:.1f}, LNST={q4_25_np:.1f}")
print(f"TTM (Q4/25-Q3/26): LN nghiệp vụ BH={ttm_uw:.1f}, DT TC={ttm_fin:.1f}, LNTT={ttm_ebt:.1f}, LNST={ttm_np:.1f}")
print(f"EPS TTM danh nghĩa: {ttm_np*1e9/shares:,.0f} đ -> P/E TTM danh nghĩa = {mkt_cap/ttm_np:.2f}x")

# === 4. TỶ LỆ TRÍCH QUỸ KHEN THƯỞNG PHÚC LỢI (KTPL) ===
ktpl_2024_booked_in_25 = 60.772825
ktpl_2025_booked_in_26 = 66.525000
ratio_ktpl_24 = ktpl_2024_booked_in_25 / data_pnl['2024']['np']
ratio_ktpl_25 = ktpl_2025_booked_in_26 / data_pnl['2025']['np']
avg_ktpl_ratio = (ratio_ktpl_24 + ratio_ktpl_25) / 2
print(f"\n--- QUỸ KHEN THƯỞNG PHÚC LỢI (KTPL) ---")
print(f"Trích KTPL năm 2024 (hạch toán 2025): {ktpl_2024_booked_in_25:.2f} / {data_pnl['2024']['np']:.2f} = {ratio_ktpl_24*100:.2f}% LNST")
print(f"Trích KTPL năm 2025 (hạch toán 2026): {ktpl_2025_booked_in_26:.2f} / {data_pnl['2025']['np']:.2f} = {ratio_ktpl_25*100:.2f}% LNST")
print(f"Bình quân 2 năm: {avg_ktpl_ratio*100:.2f}% LNST")

# Lưu ý: theo NĐ 366/2025/NĐ-CP và quy chế lương thưởng doanh nghiệp nhà nước/công ty con Agribank,
# quỹ KTPL thường bị khống chế theo tối đa 3 tháng lương thực hiện (~65-75 tỷ/năm khi nhân sự ổn định ~850 người),
# nên khi LNST tăng mạnh lên 320-360 tỷ, tỷ lệ trích KTPL/LNST có xu hướng giảm dần từ 29.7% -> 26.2% -> ~20-22%.
# Tuy nhiên, để thận trọng tối đa, ta kiểm tra cả mức 22% (theo trần 3 tháng lương) và mức 26% (theo tỷ lệ lịch sử 2025)!
sal_9m26 = 210.730  # Tiền chi trả NLĐ 9T/2026 (LCTT) -> cả năm ~280 tỷ -> 3 tháng lương ~70 tỷ!
sal_ga_9m26 = 181.178 + 95.278  # CP nhân công QLDN 6M + Q3 = 276.46 tỷ -> cả năm ~360-370 tỷ -> 3 tháng ~90 tỷ!
print(f"Tiền chi trả NLĐ 9T/2026 (LCTT): {sal_9m26:.1f} tỷ (ước cả năm ~{sal_9m26/3*4:.1f} tỷ)")
print(f"Chi phí nhân công QLDN 9T/2026 (TM 24): {sal_ga_9m26:.1f} tỷ (ước cả năm ~{sal_ga_9m26/3*4:.1f} tỷ)")

# === 5. LÃI SUẤT TIỀN GỬI THỰC TẾ ===
avg_dep_9m26 = (3553.79 + 3703.75) / 2  # ~3628.8 tỷ (chưa tính TĐ tiền 20-85 tỷ)
fin_rev_q3_annualized = data_pnl['Q3_26']['fin_rev'] * 4
fin_rev_9m_annualized = data_pnl['9M26']['fin_rev'] / 3 * 4
yield_q3_ann = fin_rev_q3_annualized / (3703.75 + 85.13) * 100
yield_9m_ann = fin_rev_9m_annualized / avg_dep_9m26 * 100
print(f"\n--- LÃI SUẤT TIỀN GỬI THỰC TẾ ---")
print(f"DT tài chính Q3/2026 quy năm: {fin_rev_q3_annualized:.1f} tỷ -> Lãi suất thực tế Q3/26 = {yield_q3_ann:.2f}%/năm")
print(f"DT tài chính 9T/2026 quy năm: {fin_rev_9m_annualized:.1f} tỷ -> Lãi suất bình quân 9T/26 = {yield_9m_ann:.2f}%/năm")
```

```python
import numpy as np

# === THÔNG SỐ CƠ BẢN ===
price = 17600
shares = 101_347_632
mkt_cap = price * shares / 1e9  # 1783.72 tỷ

# Điều chỉnh sau cổ tức tiền mặt 2025 (GDKHQ 27/11/2026, chi trả 18/12/2026)
div_2025 = 1500 * shares / 1e9  # 152.02 tỷ
equity_q3 = 1955.353
equity_adj = equity_q3 - div_2025  # 1803.33 tỷ
# Nếu trừ thêm dự phòng trích KTPL cho 9T/2026 (~22% của 266.23 = 58.6 tỷ, hoặc 25% = 66.6 tỷ)
ktpl_9m26_est = 60.0  # ước trích 9 tháng tương đương 3/4 của ~80 tỷ cả năm
equity_adj_net_ktpl = equity_adj - ktpl_9m26_est  # 1743.33 tỷ

catastrophe_res = 241.391
catastrophe_after_tax = catastrophe_res * 0.8  # 193.11 tỷ (tài sản ẩn thực tế)

# === DỰ PHÓNG KQKD 2026F & 2027F (BÌNH THƯỜNG HÓA) ===
# 9T/2026: DT thuần BH = 1948.2 tỷ (+8.2% YoY), LN nghiệp vụ BH = 182.5 tỷ (CR=90.6%), DT TC = 150.4 tỷ (+35.7% YoY), LNTT = 333.3 tỷ, LNST = 266.2 tỷ
# Q4/2025: DT thuần BH = 652.8 tỷ, LN nghiệp vụ BH = 23.7 tỷ (Q4 thường có chi phí quyết toán/thưởng cao hơn), DT TC = 42.6 tỷ, LNTT = 68.3 tỷ, LNST = 54.1 tỷ
# Dự phóng Q4/2026 thận trọng:
#   - DT thuần BH Q4/26 ~ 695 tỷ (+6.5% YoY) -> cả năm 2026F ~ 2643 tỷ (+7.8% YoY)
#   - LN nghiệp vụ BH Q4/26 ~ 27 tỷ (tương đương biên Q4/25) -> cả năm 2026F ~ 209.5 tỷ (CR ~92.1%)
#   - DT tài chính Q4/26 ~ 58.5 tỷ (tương đương Q3/26 57.9 tỷ vì tiền gửi ổn định ~3825 tỷ & lãi suất duy trì ~6%) -> cả năm 2026F ~ 209 tỷ
#   - LNTT 2026F ~ 209.5 + 209 + 0.5 = 419 tỷ -> LNST 2026F ~ 335 tỷ (vượt 20% KH 350 tỷ LNTT)
# Dự phóng 2027F (Cơ sở - tăng trưởng thận trọng 8% phí, lãi suất tiền gửi bình quân 5.8% trên danh mục ~4100 tỷ = 238 tỷ):
#   - DT thuần BH 2027F ~ 2855 tỷ (+8%)
#   - LN nghiệp vụ BH 2027F (giả định CR bình thường hóa về 93.0%, thận trọng hơn 2026!) ~ 200 tỷ
#   - DT tài chính 2027F ~ 235 tỷ (tiền gửi bình quân ~4050 tỷ * 5.8%)
#   - LNTT 2027F ~ 435 tỷ -> LNST 2027F ~ 348 tỷ

np_2026f = 335.0
np_2027f = 348.0
# Quỹ KTPL: Lịch sử 2024 là 60.8 tỷ (29.7%), 2025 là 66.5 tỷ (26.2%).
# Do quy định trần 3 tháng lương thực hiện (quỹ lương ~280-310 tỷ -> trần ~75-80 tỷ), tỷ lệ trên LNST 2026F-2027F vào khoảng 22-24%.
# Để cực kỳ thận trọng (theo đúng tiêu chí trừ KTPL của user), ta tính KTPL = 24% LNST (tương đương ~80.4 tỷ năm 2026F và ~83.5 tỷ năm 2027F)!
ktpl_rate = 0.24
owner_np_2026f = np_2026f * (1 - ktpl_rate)  # 254.6 tỷ
owner_np_2027f = np_2027f * (1 - ktpl_rate)  # 264.5 tỷ

# Lợi nhuận thực cổ đông bình thường hóa (chuẩn hóa 2026-2027F làm đầu vào định giá):
owner_np_norm = 260.0  # tỷ đồng/năm (tương ứng LNST kế toán ~342 tỷ, trừ 24% KTPL ~82 tỷ)

print("=== DỰ PHÓNG LỢI NHUẬN & P/E ===")
print(f"2026F: LNST kế toán = {np_2026f:.1f} tỷ -> P/E danh nghĩa = {mkt_cap/np_2026f:.2f}x")
print(f"2026F: LNST thực cổ đông (sau trừ {ktpl_rate*100:.0f}% KTPL) = {owner_np_2026f:.1f} tỷ -> P/E thực = {mkt_cap/owner_np_2026f:.2f}x")
print(f"2027F: LNST kế toán = {np_2027f:.1f} tỷ -> P/E danh nghĩa = {mkt_cap/np_2027f:.2f}x")
print(f"2027F: LNST thực cổ đông (sau trừ {ktpl_rate*100:.0f}% KTPL) = {owner_np_2027f:.1f} tỷ -> P/E thực = {mkt_cap/owner_np_2027f:.2f}x")
print(f"Chuẩn hóa (2026-2027F): Owner's Earnings = {owner_np_norm:.1f} tỷ -> Earnings Yield thực = {owner_np_norm/mkt_cap*100:.2f}%, P/E thực = {mkt_cap/owner_np_norm:.2f}x")

# === TÍNH P/E LÕI THỰC TẾ (ĐẶC THÙ BẢO HIỂM - KHÔNG ĐẾM TRÙNG FLOAT) ===
# Biên khả năng thanh toán tối thiểu theo NĐ 46/2023 = 25% phí giữ lại (~25% * 2500 = 625 tỷ).
# Để đáp ứng chuẩn an toàn cao (RBC 2028, biên an toàn ~1.3x-1.5x mức tối thiểu), giả định vốn tự có bắt buộc giữ lại trong mảng bảo hiểm = 850 tỷ (bao gồm 197 tỷ TSCĐ & TSDH + 653 tỷ tiền gửi bảo chứng).
# Khi đó, Tiền mặt dư thừa thực sự (Excess Cash) = VCSH điều chỉnh (1803.3) - 850 = 953.3 tỷ (hoặc nếu tính trên VCSH sau trừ KTPL 9T là 1743.3 - 850 = 893.3 tỷ).
excess_cash = 893.3  # tỷ (rất thận trọng!)
# Lãi sau thuế & sau KTPL từ phần Excess Cash (lãi suất 5.8%, thuế 20%, trừ 24% KTPL):
excess_cash_net_inc = excess_cash * 0.058 * 0.8 * (1 - ktpl_rate)  # 31.5 tỷ
core_mkt_cap = mkt_cap - excess_cash  # 890.4 tỷ
core_owner_np = owner_np_norm - excess_cash_net_inc  # 228.5 tỷ
core_pe = core_mkt_cap / core_owner_np

print(f"\n=== P/E LÕI THỰC TẾ (EX-EXCESS CASH CHUẨN BẢO HIỂM) ===")
print(f"Vốn tối thiểu giữ lại cho nghiệp vụ BH & RBC: 850.0 tỷ")
print(f"Tiền mặt dư thừa thực (Excess Cash, sau cổ tức 2025 & KTPL 9T): {excess_cash:.1f} tỷ")
print(f"Vốn hóa Lõi (Ex-Excess Cash): {core_mkt_cap:.1f} tỷ")
print(f"LNST thực cổ đông từ Excess Cash: {excess_cash_net_inc:.1f} tỷ")
print(f"LNST thực cổ đông Mảng Bảo hiểm + Float: {core_owner_np:.1f} tỷ")
print(f"P/E Lõi Thực Tế (Ex-Excess Cash): {core_pe:.2f}x")

# === ĐỊNH GIÁ SOTP / RNAV 3 KỊCH BẢN ===
# Cấu trúc SOTP cho Công ty Bảo hiểm Phi nhân thọ chất lượng cao (mô hình P/B + Franchise Value / DCF + Hidden Reserves):
# Lưu ý tránh tính trùng: Nếu định giá mảng Cốt lõi bảo hiểm (gồm Underwriting + Lãi Float + Lãi vốn tối thiểu 850 tỷ) bằng P/E (hoặc DCF), thì cộng thêm Excess Cash + Dự phòng dao động lớn (sau thuế) + Chênh lệch giá trị thị trường BĐS trụ sở (QSDĐ nguyên giá 90.7 tỷ)!
# Kiểm tra:
# 1. Giá trị Mảng Cốt lõi (Bảo hiểm + Float + Vốn tối thiểu 850 tỷ), tạo Owner's Earnings = 228.5 tỷ/năm:
#    - Thận trọng (P/E = 6.5x): 1,485 tỷ
#    - Cơ sở (P/E = 8.0x - thấp hơn trung bình ngành 10.2x vì sàn UPCoM & phụ thuộc Agribank): 1,828 tỷ
#    - Lạc quan (P/E = 9.5x - khi chuyển sàn HOSE 2027 & mở rộng 35 chi nhánh): 2,171 tỷ
# 2. Tiền mặt dư thừa (Excess Cash): 893.3 tỷ (W = 1.0 vì là tiền gửi Agribank thanh khoản 100%)
# 3. Tài sản ẩn 1: Dự phòng dao động lớn sau thuế (193.1 tỷ) -> bản chất là vốn dự trữ siêu thảm họa:
#    - Thận trọng: 0đ (không cộng) hoặc 30%
#    - Cơ sở: 193.1 tỷ (W_catalyst = 0.5 vì không chia ngay nhưng sinh lãi tiền gửi vĩnh viễn và tăng đệm vốn RBC) -> 96.6 tỷ
#    - Lạc quan: 193.1 tỷ (W = 0.8) -> 154.5 tỷ
# 4. Tài sản ẩn 2: Chênh lệch định giá lại QSDĐ & Trụ sở (Nguyên giá QSDĐ 90.7 tỷ + Nhà cửa 83.4 tỷ, nhiều tài sản mua từ lâu):
#    - Rất thận trọng: chỉ tính chênh lệch nhỏ +30 tỷ (Cơ sở) đến +60 tỷ (Lạc quan), W_catalyst = 0.3 (không bán trụ sở).

core_val_cons = core_owner_np * 6.5   # 1485.2
core_val_base = core_owner_np * 8.0   # 1828.0
core_val_opt  = core_owner_np * 9.5   # 2170.7

# Kiểm tra chéo bằng phương pháp P/B - ROE (Gordon Growth Model: P/B = (ROE - g)/(Ke - g))
# ROE thực thuộc cổ đông (sau KTPL): 260 / 1743 = 14.9% (ROE kế toán ~19%!)
# Nếu Ke = 12%, g = 5%: P/B hợp lý = (14.9% - 5%) / (12% - 5%) = 1.41x -> Equity Value = 1.41 * 1743 = 2,465 tỷ (~24,300 đ/cp)!
# Nếu cộng thêm 50% DP dao động lớn (97 tỷ) -> ~2,562 tỷ (~25,300 đ/cp)!
# So sánh SOTP Cơ sở của ta: 1828 + 893 = 2721 tỷ (chưa tính DP dao động lớn) -> hơi cao hơn P/B Gordon một chút vì 893 tỷ Excess Cash chỉ sinh lãi 5.8% (thấp hơn Ke 12%), nên không thể tính Excess Cash = 1.0x nếu phần Core tính 8.0x trên toàn bộ 228.5 tỷ?
# À ĐÚNG RỒI! Kiểm tra chéo Gordon Growth cực kỳ giá trị!
# Với Excess Cash 893 tỷ nằm trong ngân hàng lãi 5.8% (4.6% sau thuế, ~3.5% sau KTPL), nếu công ty KHÔNG chia hết ngay mà giữ lại, thị trường chỉ định giá Excess Cash ~0.8x-1.0x (1.0x là tối đa vì tiền mặt).
# Còn Core 228.5 tỷ trên 850 tỷ vốn -> ROIC/ROE lõi = 26.9%! Mảng lõi có ROE 27% xứng đáng P/E 8.0x (P/B lõi ~2.15x)!
# Tổng SOTP (Core 1828 + Excess Cash 893) = 2721 tỷ -> tương ứng P/E tổng thể trên Owner's Earnings (260 tỷ) = 10.46x, và P/E kế toán = 7.96x, P/B = 1.56x! Hoàn toàn hợp lý với doanh nghiệp ROE kế toán 19%, ROE thực cổ đông 15%!

sotp_cons = core_val_cons + excess_cash * 0.85  # 2244.5 tỷ (22,147 đ/cp)
sotp_base = core_val_base + excess_cash * 1.0 + catastrophe_after_tax * 0.5 + 30.0 * 0.3  # 2826.9 tỷ (27,893 đ/cp)
# SOTP Chuẩn hóa (thận trọng theo Seth Klarman - chiết khấu thanh khoản UPCoM và Excess Cash không rút hết ngay):
# Giả sử SOTP Chuẩn hóa dùng: Core DCF/PE 7.5x (1713.8 tỷ) + Excess Cash * 0.90 (804.0 tỷ) + DP dao động lớn (193.1 * 0.5 = 96.6 tỷ) + BĐS chênh lệch (30 * 0.3 = 9.0 tỷ)
sotp_std = core_owner_np * 7.5 + excess_cash * 0.90 + catastrophe_after_tax * 0.5 + 30.0 * 0.3  # 2623.3 tỷ
sotp_opt = core_val_opt + excess_cash * 1.0 + catastrophe_after_tax * 0.8 + 60.0 * 0.5  # 3248.5 tỷ

print(f"\n=== ĐỊNH GIÁ SOTP / RNAV ===")
print(f"Kịch bản Thận trọng: {sotp_cons:,.1f} tỷ ({sotp_cons*1e9/shares:,.0f} đ/cp, Upside {(sotp_cons/mkt_cap-1)*100:+.1f}%)")
print(f"SOTP Chuẩn hóa (Seth Klarman): {sotp_std:,.1f} tỷ ({sotp_std*1e9/shares:,.0f} đ/cp, Upside {(sotp_std/mkt_cap-1)*100:+.1f}%)")
print(f"Kịch bản Cơ sở (RNAV Cơ sở): {sotp_base:,.1f} tỷ ({sotp_base*1e9/shares:,.0f} đ/cp, Upside {(sotp_base/mkt_cap-1)*100:+.1f}%)")
print(f"Kịch bản Lạc quan: {sotp_opt:,.1f} tỷ ({sotp_opt*1e9/shares:,.0f} đ/cp, Upside {(sotp_opt/mkt_cap-1)*100:+.1f}%)")

# === PHẦN 2: HỆ ĐIỂM DUY NHẤT (BENCHMARK 10%/NĂM = 100 ĐIỂM) ===
# Công thức: Điểm = [ Y_div + (Y_ret * K_ROIC) + R_SOTP ] * G_Score * 10
# 1. Động cơ 1 - Cổ tức tiền mặt (Y_div):
#    - Năm 2025 vừa chia tiền mặt 1.500 đ/cp (tỷ lệ 15%). Kế hoạch 2026 tối thiểu 15%.
#    - Tuy nhiên, cần lưu ý lịch sử ABI hay chia cổ phiếu (2020-2024 chia CP để tăng vốn điều lệ lên 1.013 tỷ, năm 2025 dự kiến chia CP nhưng chuyển sang tiền mặt 15% vì vướng thủ tục).
#    - Nếu 2026 trở đi trả tiền mặt 1.500 đ/cp đều đặn: Y_div = 1500 / 17600 = 8.52%/năm!
#    - NHƯNG nếu thận trọng giả định ABI có thể xen kẽ chia cổ tức cổ phiếu để đạt mục tiêu vốn điều lệ/RBC 2028 (ví dụ 50% xác suất tiền mặt 1.500đ hoặc bình quân 1.000-1.500đ/năm)?
#    - Khoan đã! Nếu ABI chia cổ tức bằng cổ phiếu thì phần tiền KHÔNG bị mất đi mà vẫn giữ lại trong công ty (tức là chuyển từ Y_div sang Y_ret * K_ROIC)!
#    - Hãy kiểm tra cả 2 trường hợp (a) Cổ tức tiền mặt 1.500đ/cp (theo thực tế mới nhất 2025 & KH 2026 tối thiểu 15%) và (b) Cổ tức tiền mặt thận trọng 1.000đ/cp (nếu chia kết hợp CP/tiền mặt):

ey_real = owner_np_norm / mkt_cap * 100  # 14.58% (đã trừ 24% Quỹ KTPL!)

# Trường hợp chính (dựa trên thực tế ABI vừa chốt tiền mặt 1.500đ/cp tháng 11/2026 và KH 2026 tối thiểu 15%, nguồn tiền mặt 3.825 tỷ cực dư dả):
div_expected = 1500  # VND/cp
y_div = div_expected / price * 100  # 8.52%
y_ret = ey_real - y_div  # 14.58% - 8.52% = 6.05%

# K_ROIC:
# Phần lợi nhuận giữ lại (khoảng 108 tỷ/năm sau khi chia 152 tỷ cổ tức và 82 tỷ KTPL) được ABI:
# - Gửi ngân hàng Agribank ~5.8%/năm + làm vốn đệm mở rộng quy mô doanh thu bảo hiểm (tăng trưởng phí 8-14%/năm, ROE thực cổ đông ~14.9%, ROE kế toán ~19%).
# - Do tỷ trọng tiền gửi lớn và lãi suất gửi chỉ ~5.5-6%/năm (chưa khai thác đầu tư sinh lời cao hơn), nhưng kết hợp đòn bẩy Float giúp ROE thực cổ đông vẫn đạt ~15% -> K_ROIC phù hợp nằm trong khung 0.85 - 0.90 (theo rubric: 0.85-1.00 cho ROIC 12-20% kết hợp giữ tiền gửi dự phòng). Ta chọn thận trọng K_ROIC = 0.85!
k_roic = 0.85

# Động cơ 3 - R_SOTP:
# R_SOTP = min(8.0%, [(SOTP_std / Mkt_cap)^(1/5) - 1] * 15%)
# Khoan! Kiểm tra kỹ công thức trong skill:
# R_SOTP = min( 8,0%/năm , [ (SOTP Chuẩn hóa / Vốn hóa hiện tại)^(1/5) - 1 ] * 15% )
# Chú ý: Nếu [(SOTP/Mkt_cap)^(1/5) - 1] = 8.02% (tức 0.0802), nhân 15% = 1.20%/năm!
# Đúng rồi! Công thức ghi rõ: [ (SOTP Chuẩn hóa / Vốn hóa hiện tại)^(1/5) - 1 ] * 15% (tức là chiết khấu 85% tốc độ hội tụ, chỉ lấy 15% phần re-rating để cực kỳ bảo thủ, trần 8%/năm).
cagr_sotp_std = ((sotp_std / mkt_cap) ** (1/5) - 1) * 100  # %/năm nếu hội tụ 100% trong 5 năm
r_sotp_std = min(8.0, cagr_sotp_std * 0.15)

# Cấp độ 3 - Mở khóa toàn diện (hội tụ về RNAV Cơ sở trong 5 năm, hoặc tính full re-rating):
cagr_sotp_base = ((sotp_base / mkt_cap) ** (1/5) - 1) * 100

# G-Score:
# Trong skill ghi: "4. Bộ Nhân Kiểm Soát Quản Trị & Bảo Toàn Vốn (G-Score từ 0,0 đến 1,20): Phần này tôi sẽ tự đánh giá theo nhận định cá nhân"
# Lưu ý RẤT QUAN TRỌNG! Skill ghi "Phần này tôi sẽ tự đánh giá theo nhận định cá nhân", nên ta PHẢI:
# (1) Trình bày rõ Điểm Gốc trước G-Score (hay giả định G-Score = 1.00 làm mốc chuẩn trung tính) ĐỒNG THỜI đề xuất mức G-Score gợi ý kèm lập luận khách quan (ví dụ 0.90 - 0.95 do điểm cộng: minh bạch, nhóm 1A, Agribank hậu thuẫn, không rút ruột; điểm trừ: Quỹ KTPL lớn dù đã trừ vào LNST, chưa có HĐQT độc lập, phụ thuộc 75%+ vào kênh Agribank, sàn UPCoM thanh khoản thấp) để người dùng tự điều chỉnh dễ dàng!

def calc_levels(y_div, y_ret, k_roic, r_sotp_std, cagr_sotp_base, g_score):
    # Cấp độ 1: Phòng thủ tuyệt đối (R_SOTP = 0)
    cagr_1 = (y_div + y_ret * k_roic) * g_score
    score_1 = cagr_1 * 10
    # Cấp độ 2: Chuẩn hóa thực tế (ĐIỂM XẾP HẠNG CHÍNH THỨC)
    cagr_2 = (y_div + y_ret * k_roic + r_sotp_std) * g_score
    score_2 = cagr_2 * 10
    # Cấp độ 3: Mở khóa toàn diện (Hội tụ về RNAV Cơ sở trong 5 năm -> cộng full CAGR re-rating hoặc tối đa hóa mở khóa; lưu ý tránh tính trùng quá đà: ở đây ta dùng min(8%, cagr_sotp_base) hoặc dùng công thức mở khóa toàn diện = Y_div + Y_ret*K_ROIC + cagr_sotp_base * 0.5? Không, trong skill ghi "Hội tụ về RNAV Cơ sở", tức là lấy full tốc độ hội tụ về RNAV Cơ sở hoặc tính tổng lợi suất thực tế khi giá hội tụ về RNAV Cơ sở sau 5 năm!)
    # Hãy kiểm tra: Nếu giá hội tụ về RNAV Cơ sở sau 5 năm (cagr_sotp_base = 9.65%/năm), cộng cổ tức 8.52%/năm + tăng trưởng nội sinh giữ lại...
    # Để nhất quán với công thức Cấp 1 -> Cấp 2 -> Cấp 3:
    # Cấp 1: R_SOTP = 0
    # Cấp 2: R_SOTP = min(8%, cagr_sotp_std * 15%)
    # Cấp 3: Mở khóa toàn diện (100% hội tụ về RNAV Cơ sở trong 5 năm, giới hạn trần 8%/năm của R_SOTP hoặc tính đúng cagr_sotp_base * 100% nếu không áp trần? Nếu cộng cả Y_ret*K_ROIC và full cagr_sotp_base có thể hơi cao nhưng đó là định nghĩa "Mở khóa Toàn diện" - hội tụ toàn bộ định giá về RNAV Cơ sở trong 5 năm). Hãy xem con số cả hai:
    r_sotp_full = min(8.0, cagr_sotp_base) # áp trần 8.0%/năm theo công thức, hoặc không trần = 9.65%/năm
    cagr_3 = (y_div + y_ret * k_roic + r_sotp_full) * g_score
    score_3 = cagr_3 * 10
    return (cagr_1, score_1), (cagr_2, score_2), (cagr_3, score_3)

print(f"\n=== CHI TIẾT 3 ĐỘNG CƠ LÃI KÉP (TRƯỚC G-SCORE) ===")
print(f"Earnings Yield Thực (sau 24% KTPL): {ey_real:.2f}%/năm")
print(f"Động cơ 1 (Y_div - Cổ tức 1.500đ/cp): {y_div:.2f}%/năm")
print(f"Lợi nhuận giữ lại (Y_ret = EY - Y_div): {y_ret:.2f}%/năm")
print(f"Động cơ 2 (Y_ret * K_ROIC 0.85): {y_ret * k_roic:.2f}%/năm")
print(f"Tốc độ hội tụ 5 năm về SOTP Chuẩn hóa: {cagr_sotp_std:.2f}%/năm -> Động cơ 3 (R_SOTP = 15%): {r_sotp_std:.2f}%/năm")
print(f"Tốc độ hội tụ 5 năm về RNAV Cơ sở: {cagr_sotp_base:.2f}%/năm -> Mở khóa toàn diện (trần 8%): {min(8.0, cagr_sotp_base):.2f}%/năm")

for g in [1.00, 0.95, 0.90]:
    l1, l2, l3 = calc_levels(y_div, y_ret, k_roic, r_sotp_std, cagr_sotp_base, g)
    print(f"\nVới G-Score = {g:.2f}:")
    for idx, (name, (cagr, score)) in enumerate([("Cấp 1 (Phòng thủ)", l1), ("Cấp 2 (Chuẩn hóa - CHÍNH THỨC)", l2), ("Cấp 3 (Mở khóa toàn diện)", l3)], 1):
        v1 = 100 * (1 + cagr/100)**1
        v3 = 100 * (1 + cagr/100)**3
        v5 = 100 * (1 + cagr/100)**5
        print(f"  {idx}. {name:30s}: CAGR={cagr:5.2f}% | Điểm={score:5.1f} | 1Y={v1:5.1f}tr | 3Y={v3:5.1f}tr | 5Y={v5:5.1f}tr")

# Kiểm tra nhạy cảm nếu ABI chia cổ tức bằng CỔ PHIẾU thay vì tiền mặt (Y_div = 0%, toàn bộ 14.58% thành Y_ret * 0.85):
l1_sc, l2_sc, l3_sc = calc_levels(0.0, ey_real, k_roic, r_sotp_std, cagr_sotp_base, 1.00)
print(f"\n[Kiểm tra độ nhạy nếu chia 100% cổ tức bằng CỔ PHIẾU, G=1.00]:")
print(f"  Cấp 1: {l1_sc[1]:.1f} điểm | Cấp 2: {l2_sc[1]:.1f} điểm | Cấp 3: {l3_sc[1]:.1f} điểm")
```

Dưới đây là báo cáo phân tích chuyên sâu theo Khung 5 Trụ cột và chấm điểm theo **Hệ Điểm Lãi Kép Chuẩn Hóa (Benchmark gửi tiết kiệm 10%/năm = 100 điểm)** cho cổ phiếu **ABI (CTCP Bảo hiểm Ngân hàng Nông nghiệp – ABIC)** tại thị giá tham chiếu **17.600 đồng/cp** (ngày 11/12/2026).

> **Lưu ý cập nhật trọng yếu (đến ngày 12/12/2026):** Thay vì phương án ưu tiên trả cổ tức bằng cổ phiếu như tờ trình ĐHĐCĐ 2026, ABI đã chuyển sang **chi trả cổ tức năm 2025 bằng tiền mặt tỷ lệ 15% (1.500 đồng/cp)** với ngày GDKHQ là **27/11/2026**, ngày ĐKCC **30/11/2026** và ngày thanh toán **18/12/2026** (tổng chi **152,02 tỷ đồng** trên 101.347.632 cổ phiếu lưu hành). Thị giá **17.600 đồng/cp** (Vốn hóa **1.783,72 tỷ đồng**) đã phản ánh việc điều chỉnh trừ quyền cổ tức này. Do đó, toàn bộ số liệu Bảng Cân đối kế toán ngày 30/09/2026 dưới đây được **điều chỉnh trừ thẳng 152,02 tỷ đồng cổ tức tiền mặt** để phản ánh chính xác giá trị thuộc về nhà đầu tư mua tại thời điểm hiện tại.

## PHẦN 1: PHÂN TÍCH CHUYÊN SÂU 5 TRỤ CỘT (5-PILLAR FORENSIC ANALYSIS)

### Trụ cột 1: Chất lượng Tài chính & Bóc tách Bảng Cân đối (Forensic Balance Sheet)

#### 1. Chất lượng lợi nhuận & Bóc tách nghiệp vụ cốt lõi vs. tài chính

Khác với phần lớn doanh nghiệp bảo hiểm phi nhân thọ tại Việt Nam (thường có Combined Ratio quanh 97%–102%, hòa vốn nghiệp vụ và chỉ sống nhờ lãi tiền gửi), ABI sở hữu năng lực sinh lời xuất sắc từ **cả hai động cơ**:

| Chỉ tiêu (Tỷ VNĐ) | 2023 | 2024 *(Bão Yagi)* | 2025 | 9T/2025 | 9T/2026 | TTM *(4Q gần nhất)* |
| --- | --- | --- | --- | --- | --- | --- |
| Doanh thu thuần HĐKD bảo hiểm | 2.018,4 | 2.153,3 | 2.452,7 | 1.799,8 | 1.948,2 | 2.601,0 |
| Tổng chi phí HĐKD bảo hiểm | (1.301,4) | (1.458,9) | (1.673,4) | (1.193,6) | (1.244,8) | (1.724,6) |
| Chi phí Quản lý doanh nghiệp | (581,3) | (588,7) | (616,2) | (466,8) | (521,0) | (670,3) |
| **LN thuần nghiệp vụ BH (Underwriting)** | **135,7** | **105,7** | **163,1** | **139,4** | **182,5** | **206,1** |
| **Tỷ lệ kết hợp (Combined Ratio)** | **93,3%** | **95,1%** | **93,4%** | **92,3%** | **90,6%** | **92,1%** |
| Doanh thu hoạt động tài chính | 172,6 | 149,9 | 153,4 | 110,9 | 150,4 | 193,0 |
| **Lợi nhuận trước thuế (LNTT)** | **308,1** | **256,1** | **318,8** | **250,5** | **333,3** | **401,6** |
| **Lợi nhuận sau thuế (LNST kế toán)** | **246,3** | **204,7** | **254,3** | **200,2** | **266,2** | **320,3** |

*Ghi chú: Số liệu tổng hợp từ BCTC Quý 3/2026 và Báo cáo Thường niên 2025.*

- **Sức mạnh của "Động cơ kép":** Trong 9T/2026, lợi nhuận nghiệp vụ bảo hiểm đạt **182,5 tỷ** (+30,9% YoY, Combined Ratio cải thiện mạnh về **90,6%**) đồng thời doanh thu tài chính bật tăng lên **150,4 tỷ** (+35,7% YoY) nhờ lãi suất tiền gửi thực nhận trong Quý 3/2026 tăng lên bình quân **~6,11%/năm** (57,9 tỷ/quý, +47% YoY), đưa LNST 9T/2026 đạt **266,2 tỷ** (+33,0% YoY) và hoàn thành **95,2%** kế hoạch LNTT cả năm (350 tỷ).
- **Đối chiếu Dòng tiền (OCF & Tiền lãi thực thu):** Trong 9T/2026, Lưu chuyển tiền thuần từ HĐKD (OCF) đạt **+120,53 tỷ** (theo chuẩn kế toán bảo hiểm, khoản tiền lãi tiền gửi nhận được không nằm ở OCF mà hạch toán ở Dòng tiền đầu tư). Cộng thêm **+121,72 tỷ** tiền thu lãi tiền gửi thực thu, **tổng dòng tiền tạo ra từ vận hành thực đạt 242,25 tỷ**, khớp 91% với LNST 266,23 tỷ (phần chênh lệch chủ yếu là lãi dự thu tăng thêm +27,9 tỷ do chuyển sang gửi kỳ hạn dài hơn và phải thu bồi thường nhượng tái bảo hiểm tăng tạm thời +39,6 tỷ). Chất lượng tiền mặt rất cao.
- **Đầu tư mở rộng tài sản thực:** Trong 9T/2026, ABI chi **50,38 tỷ** mua sắm TSCĐ (so với chỉ 5,35 tỷ cùng kỳ 2025), nổi bật là mua mới **30,68 tỷ Quyền sử dụng đất** (nâng nguyên giá QSDĐ không khấu hao lên **90,73 tỷ**) và **11,64 tỷ Nhà cửa vật kiến trúc** phục vụ trụ sở chi nhánh.

#### 2. Bóc tách Bảng Cân đối & "Cạm bẫy Tiền mặt ròng" đặc thù ngành Bảo hiểm

Tại ngày 30/09/2026, ABI **không có 1 đồng nợ vay ngân hàng nào** và sở hữu khối Tiền & Tiền gửi cực lớn, nhưng cần bóc tách rạch ròi giữa **Tiền của cổ đông** và **Tiền chiếm dụng bảo hiểm (Insurance Float)** để không bị ảo giác định giá:

- **Tổng Tiền & Tiền gửi ngân hàng:** Tại 30/09/2026 đạt **3.976,78 tỷ** (gồm 170,17 tỷ tiền & tương đương tiền + 3.703,75 tỷ tiền gửi có kỳ hạn + 102,86 tỷ lãi dự thu; chưa kể 8 tỷ ký quỹ bảo hiểm). Sau khi trừ **152,02 tỷ** cổ tức tiền mặt 2025 chi trả ngày 18/12/2026, tổng danh mục tiền mặt điều chỉnh còn **3.824,76 tỷ** (**gấp 2,14 lần vốn hóa thị trường**).
- **Vốn chủ sở hữu thực & "Của để dành" (Hidden Equity):**

  - VCSH ghi sổ tại 30/09/2026 là **1.955,35 tỷ**. Sau khi trừ **152,02 tỷ** cổ tức tiền mặt 2025, VCSH điều chỉnh còn **1.803,33 tỷ** (BVPS = **17.794 đ/cp**, P/B điều chỉnh = **0,99x**). Nếu trừ tiếp ~**60 tỷ** dự phòng trích Quỹ Khen thưởng Phúc lợi (KTPL) phát sinh tương ứng với 9T/2026, **VCSH thực ròng đạt ~1.743,3 tỷ** (P/B thực = **1,02x**).
  - **Tài sản ẩn #1 – Dự phòng dao động lớn (241,39 tỷ):** Hàng năm ABI trích 1% phí bảo hiểm giữ lại vào quỹ này (gồm 160,57 tỷ nghiệp vụ sức khỏe + 80,82 tỷ phi nhân thọ). Về mặt kế toán, khoản này ghi vào Nợ phải trả làm giảm LNTT và VCSH; nhưng về bản chất kinh tế, đây là quỹ dự phòng siêu thảm họa mà ngay cả năm 2024 chịu siêu bão Yagi, ABI vẫn không phải đụng tới. Sau thuế TNDN 20%, phần **"của để dành" thuộc cổ đông đạt ~193,1 tỷ** (tương đương 10,8% vốn hóa), đưa P/B kinh tế thực tế về chỉ **~0,92x**.
  - **Tài sản ẩn #2 – Insurance Float siêu chất lượng (~2.218 tỷ):** Phần chênh lệch giữa tổng tiền gửi (3.825 tỷ) và vốn tiền mặt thuộc cổ đông (~1.606 tỷ sau khi trừ TSCĐ & TSDH) chính là **~2.218 tỷ tiền chiếm dụng từ hợp đồng bảo hiểm** (Dự phòng nghiệp vụ thuần 1.695 tỷ + Doanh thu chưa thực hiện 300 tỷ + Phải trả thuần). Vì Combined Ratio của ABI < 93%, **chi phí sử dụng nguồn vốn 2.218 tỷ này là ÂM** (tức là ABI vừa có lãi khi huy động Float, vừa được hưởng trọn ~5,8%–6%/năm lãi suất gửi ngân hàng trên khối tiền này).
- **Lưu ý Forensic CỰC QUAN TRỌNG – "Thuế ẩn" Quỹ Khen thưởng Phúc lợi (KTPL):**

  - Theo BCTC và Nghị quyết ĐHĐCĐ, tỷ lệ trích Quỹ KTPL từ LNST của ABI ở mức **rất cao**: Năm 2024 trích **60,77 tỷ / 204,72 tỷ LNST (29,7%)**; Năm 2025 trích **66,53 tỷ / 254,31 tỷ LNST (26,2%)**.
  - Về bản chất, đây là chi phí thưởng cho người lao động (chảy ra khỏi túi cổ đông), không phải lợi nhuận thuộc về cổ đông. Theo quy định DNNN/Nghị định 366/2025/NĐ-CP, quỹ KTPL bị khống chế theo trần 3 tháng lương thực hiện (với 847 nhân sự và tiền chi trả NLĐ ước ~281 tỷ/năm, trần trích tối đa khoảng **75–84 tỷ/năm**). Do đó, khi LNST tăng mạnh lên 335–350 tỷ, tỷ lệ KTPL/LNST dự kiến sẽ giảm dần về quanh **22%–24%**, nhưng **bắt buộc phải khấu trừ 24% khỏi LNST** khi định giá cổ phiếu cho cổ đông thiểu số.

### Trụ cột 2: Lợi thế Cạnh tranh (Moat) & Quản trị Doanh nghiệp (Governance)

- **Con hào kinh tế (Moat) độc quyền từ hệ sinh thái Agribank:**

  - Agribank (ngân hàng mẹ sở hữu 52,08% vốn) sở hữu mạng lưới lớn nhất Việt Nam tại khu vực Tam Nông. Kênh Bancassurance qua Agribank đóng góp **tối thiểu 75%** doanh thu phí bảo hiểm gốc của ABI.
  - Sản phẩm lõi **Bảo an tín dụng** (thuộc nhóm Bảo hiểm sức khỏe & tai nạn con người) chiếm **~65% tổng phí bảo hiểm gốc** (1.321,8 tỷ / 2.073,2 tỷ trong 9T/2026) và có tỷ lệ bồi thường gốc cực thấp (chỉ **25,8%** trong Q3/2026). Quy mô nhỏ lẻ, phân tán hàng triệu khoản vay nông thôn giúp ABI tránh được rủi ro tập trung và sở hữu biên lợi nhuận nghiệp vụ top đầu ngành (xếp loại **1A – 990/1.000 điểm** suốt 10 năm liên tiếp theo Thông tư 195).
- **Thẩm định Quản trị (Vòng lọc Sinh tử):**

  - **Kiểm tra giao dịch bên liên quan (Agribank):** Gần như 100% danh mục tiền gửi (3.713,7 tỷ ngắn hạn + 80,4 tỷ thanh toán + 8 tỷ ký quỹ) được gửi tại Agribank. Điểm tích cực đáng ghi nhận là lãi suất thực nhận bình quân Q3/2026 đạt **~6,11%/năm** (dải hợp đồng 4,5%–8,2%/năm) — **cao hơn cả lãi suất niêm yết tại quầy kỳ hạn 12 tháng của Agribank tháng 12/2026 (5,4%/năm)**. Điều này chứng minh **Agribank không ép lãi suất để rút ruột tiền gửi của ABI**. Về chi phí hoa hồng & hỗ trợ đại lý trả cho Agribank (336,7 tỷ trong 9T/2026), mức này tương ứng quy mô kênh Banca >75% doanh thu và vẫn để lại tỷ lệ lợi nhuận nghiệp vụ rất cao cho ABI.
  - **Minh bạch & Không pha loãng xấu:** Không có ESOP, không phát hành riêng lẻ giá rẻ. Cơ cấu cổ đông cô đặc và chất lượng với Agribank (52,08%), Tổng công ty Tái bảo hiểm Quốc gia VNR (8,55%) và quỹ ngoại giá trị AFC Vietnam Fund (6,69%). Đặc biệt, người nội bộ và người liên quan (như vợ Chủ tịch HĐQT, các Phó TGĐ mới bổ nhiệm) mua tăng tỷ lệ sở hữu trong năm 2025.
  - **Điểm trừ cần lưu ý:** (1) Chưa có thành viên HĐQT độc lập (là nút thắt kỹ thuật khiến việc chuyển sàn HOSE/HNX bị dời sang 2027); (2) Tỷ lệ trích Quỹ KTPL cao (~26% LNST); (3) Lịch sử chính sách cổ tức từng ưu tiên trả bằng cổ phiếu (2021–2024) để tăng vốn điều lệ, chỉ mới quay lại trả tiền mặt 15% cho năm 2025.

### Trụ cột 3: Động lực Tăng trưởng (Catalysts) & Bài toán Vốn

1. **Mặt bằng lãi suất tiền gửi nhích lên & Quy mô tiền gửi mở rộng (Catalyst gần nhất):** Lãi suất tiết kiệm nhóm Big4 đã thoát đáy (Agribank 12T lên 5,4%/năm tháng 12/2026), trong khi tổng danh mục tiền gửi của ABI hướng tới mốc **4.000+ tỷ** trong năm 2027. Doanh thu tài chính dự kiến nhảy vọt từ 153,4 tỷ (2025) lên **~209 tỷ (2026F)** và **~235 tỷ (2027F)** — tạo bệ phóng lợi nhuận cực chắc chắn.
2. **Mở rộng mạng lưới & Thúc đẩy tỷ lệ phủ dư nợ Agribank:** ABI đặt kế hoạch mở rộng từ 21 chi nhánh hiện tại lên **tối đa 35 chi nhánh** giai đoạn 2026–2030, nâng tỷ lệ dư nợ Agribank được bảo hiểm lên tối thiểu 41,4% (KH cá nhân ≥30%, KH doanh nghiệp ≥60%). Ngoài ra, **Nghị định 346/2026/NĐ-CP** (hiệu lực từ 20/10/2026) tăng mạnh mức hỗ trợ phí bảo hiểm nông nghiệp (từ 20% lên 50% với cá nhân ngoài hộ nghèo, lên tới 95% với hộ nghèo/cận nghèo) mở ra dư địa dài hạn đúng sở trường Tam Nông của ABI.
3. **Chuyển sàn niêm yết chính thức (HOSE/HNX) dự kiến năm 2027 & Mô hình Tổng công ty:** Hiện ABI giao dịch trên UPCoM với thanh khoản thấp (~34.000 cp/ngày), chịu chiết khấu thanh khoản lớn (P/E danh nghĩa 5,5x vs. trung bình ngành 10,2x). Khi hoàn tất bổ sung thành viên HĐQT độc lập và chuyển sàn năm 2027, ABI sẽ có cú hích định giá lại (Re-rating) rõ rệt.
4. **Bài toán vốn RBC (áp dụng 01/01/2028):** Vốn điều lệ 1.013,5 tỷ hiện đứng thứ 13/32 toàn ngành. ABI không cần phát hành cổ phiếu thu tiền làm pha loãng cổ đông mà hoàn toàn tự tài trợ tăng vốn bằng lợi nhuận giữ lại (hoặc chuyển đổi Quỹ ĐTPT 273,65 tỷ + LNST chưa phân phối 402,8 tỷ sau chia cổ tức 2025).

### Trụ cột 4: Định giá Chuẩn hóa (P/E Lõi Thực Tế & SOTP Chuẩn Hóa)

#### 1. Dự phóng Lợi nhuận Chuẩn hóa (đã khấu trừ Quỹ KTPL)

- **Dự phóng năm 2026F:** 9T/2026 LNTT đạt 333,3 tỷ. Giả định Quý 4/2026 thận trọng đạt ~85 tỷ LNTT (DT tài chính ~58,5 tỷ + LN nghiệp vụ BH ~26,5 tỷ do chi phí quyết toán cuối năm tương tự Q4/2025) $\rightarrow$ **LNTT 2026F ≈ 419 tỷ**, **LNST kế toán ≈ 335 tỷ**. *(Lưu ý: Số liệu Q4/2026 là ước tính chưa công bố, cần kiểm tra lại khi ra BCTC Q4).*
- **Dự phóng năm 2027F (Cơ sở):** Doanh thu thuần BH tăng 8% (~2.855 tỷ), giả định Combined Ratio bình thường hóa thận trọng về **93,0%** (LN nghiệp vụ ~200 tỷ), DT tài chính ~235 tỷ $\rightarrow$ **LNTT 2027F ≈ 435 tỷ**, **LNST kế toán ≈ 348 tỷ**.
- **Lợi nhuận Thực thuộc cổ đông (Owner's Earnings chuẩn hóa 2026–2027F):** Lấy bình quân LNST kế toán **342 tỷ**, **trừ thẳng 24% Quỹ KTPL (~82 tỷ/năm)** $\rightarrow$ **Owner's Earnings = 260,0 tỷ đồng/năm** (EPS thực cổ đông = **2.565 đ/cp**).

  - **P/E kế toán 2026F (danh nghĩa):** `1.783,7 / 335` = **5,32x** (2027F: **5,13x**).
  - **P/E Thực thuộc cổ đông (sau trừ 24% KTPL):** `1.783,7 / 260` = **6,86x** (Earnings Yield thực = **14,58%/năm**).

#### 2. P/E Lõi Thực Tế (Ex-Excess Cash – Điều chỉnh chuẩn Bảo hiểm)

Để **không tính trùng Insurance Float**, ta chỉ tách phần **Tiền mặt dư thừa thực sự (Excess Cash)** vượt trên mức vốn tự có bắt buộc phải giữ lại để đáp ứng Biên khả năng thanh toán và chuẩn RBC 2028 (giả định vốn tự có tối thiểu giữ lại trong mảng bảo hiểm là **850 tỷ**, cao hơn nhiều so với sàn pháp định 25% phí giữ lại ≈ 625 tỷ):

- **Tiền mặt dư thừa thực sự (Excess Cash):** VCSH thực ròng (`1.743,3 tỷ`, đã trừ cổ tức 2025 và dự phòng KTPL 9T/2026) $-$ Vốn tối thiểu duy trì nghiệp vụ & TSCĐ (`850 tỷ`) = **893,3 tỷ đồng**.
- **Vốn hóa Lõi (Ex-Excess Cash):** `1.783,7 - 893,3` = **890,4 tỷ đồng**.
- **LNST thực cổ đông của Mảng Bảo hiểm + Float:** Owner's Earnings (`260,0 tỷ`) $-$ Lãi ròng sau thuế & KTPL từ 893,3 tỷ Excess Cash (`893,3 × 5,8% × 80% × 76% = 31,5 tỷ`) = **228,5 tỷ đồng/năm**.
- $\Rightarrow$ **P/E Lõi Thực Tế (Ex-Excess Cash) = `890,4 / 228,5` = 3,90x!** *(Cực kỳ rẻ cho một mảng bảo hiểm cốt lõi có ROIC/ROE lõi trên 850 tỷ vốn lên tới ~26,9%/năm).*

#### 3. Định giá SOTP / RNAV Toàn diện (3 Kịch bản)

| Cấu phần Tài sản / Giá trị (Tỷ VNĐ) | Cơ sở tính & Trọng số Wcatalyst​ | Kịch bản Thận trọng | SOTP Chuẩn hóa *(Seth Klarman)* | Kịch bản Cơ sở *(RNAV Cơ sở)* | Kịch bản Lạc quan |
| --- | --- | --- | --- | --- | --- |
| **1. Mảng Cốt lõi (Bảo hiểm + Float 2.218 tỷ + Vốn tối thiểu 850 tỷ)** | Owner's Earnings lõi 228,5 tỷ × P/E *(6,5x / 7,5x / 8,0x / 9,5x)* | 1.485,3 | 1.713,8 | 1.828,0 | 2.170,8 |
| **2. Tiền mặt dư thừa (Excess Cash)** | 893,3 tỷ *(sau trừ cổ tức 2025 & KTPL 9T)* × *(0,85 / 0,90 / 1,0 / 1,0)* | 759,3 | 804,0 | 893,3 | 893,3 |
| **3. Tài sản ẩn: Dự phòng dao động lớn sau thuế** | 193,1 tỷ × Wcatalyst​ *(0,0 / 0,5 / 0,5 / 0,8)* | 0,0 | 96,6 | 96,6 | 154,5 |
| **4. Chênh lệch định giá lại QSDĐ & Trụ sở** | Ước tính thận trọng +30–60 tỷ × Wcatalyst​ *(0,0 / 0,3 / 0,3 / 0,5)* | 0,0 | 9,0 | 9,0 | 30,0 |
| **TỔNG GIÁ TRỊ DOANH NGHIỆP (Tỷ VNĐ)** |  | **2.244,5** | **2.623,3** | **2.826,8** | **3.248,5** |
| **Giá trị hợp lý mỗi cổ phiếu (VNĐ/cp)** | *Chia cho 101.347.632 cp* | **22.147** | **25.884** | **27.893** | **32.053** |
| **Biên an toàn / Upside so với giá 17.600 đ** |  | **+25,8%** | **+47,1%** | **+58,5%** | **+82,1%** |

*Kiểm tra chéo theo mô hình P/B – ROE (Gordon Growth):* Với ROE thực cổ đông ~14,9% (ROE kế toán ~19%), chi phí vốn $K_e = 12\%$, tăng trưởng dài hạn $g = 5\%$, P/B hợp lý đạt $(14,9\%-5\%)/(12\%-5\%) = 1,41\text{x} \rightarrow$ Giá trị vốn hóa hợp lý ~2.465 tỷ (+97 tỷ dự phòng dao động lớn $\approx$ **2.562 tỷ**), rất khớp với **SOTP Chuẩn hóa 2.623 tỷ (25.884 đ/cp)**.

### Trụ cột 5: Rủi ro Trọng yếu & Chỉ báo Sớm (Red Flags & Leading Indicators)

1. **Rủi ro chính sách cổ tức (Tiền mặt vs. Cổ phiếu):** Dù năm 2025 ABI vừa chuyển sang trả tiền mặt 15%, trước thềm áp dụng chuẩn vốn rủi ro **RBC (01/01/2028)**, ABI vẫn có thể quay lại trả cổ tức bằng cổ phiếu vào năm 2026–2027 để tăng vốn điều lệ. *Chỉ báo theo dõi:* Tờ trình phân phối lợi nhuận tại ĐHĐCĐ thường niên 2027.
2. **Rủi ro thiên tai, bão lũ cực đoan:** Địa bàn nông nghiệp – nông thôn dễ chịu ảnh hưởng của siêu bão, lũ lụt làm tăng đột biến tỷ lệ bồi thường tài sản/nông nghiệp/tàu thuyền. *Chỉ báo theo dõi:* Tỷ lệ bồi thường thuần giữ lại hàng quý (ngưỡng cảnh báo nếu vượt 36%) và Tỷ lệ kết hợp (Combined Ratio vượt 96%).
3. **Rủi ro phụ thuộc kênh Bancassurance Agribank & Quy định pháp lý:** Nếu Ngân hàng Nhà nước hoặc Bộ Tài chính siết chặt hơn nữa quy định bán bảo hiểm qua ngân hàng (bảo hiểm gắn khoản vay), tốc độ tăng trưởng sản phẩm Bảo an tín dụng sẽ chững lại. *Chỉ báo theo dõi:* Tốc độ tăng trưởng phí gốc nhóm Bảo hiểm sức khỏe & tai nạn con người (Thuyết minh 18.1) và biến động tỷ lệ hoa hồng + hỗ trợ đại lý trả cho Agribank (Thuyết minh 27).
4. **Rủi ro thanh khoản & Chậm tiến độ chuyển sàn:** Thanh khoản trung bình chỉ ~34.000 cp/phiên (~600 triệu đồng/ngày) gây khó khăn cho vốn lớn; nếu chưa bầu thành viên HĐQT độc lập trong năm 2027, tiến độ chuyển sàn HOSE có thể tiếp tục trễ hẹn.

## PHẦN 2: CHẤM ĐIỂM CHUẨN HÓA (BENCHMARK TIẾT KIỆM 10%/NĂM = 100 ĐIỂM)

### Chi tiết 3 Động cơ tạo Lãi kép (Tính trên LNST thực sau khi đã trừ 24% Quỹ KTPL)

- **Động cơ 1 – Cổ tức Tiền mặt ($Y_{\text{div}}$):** Giả định duy trì mức cổ tức tiền mặt **1.500 đồng/cp/năm** (tương đương thực hiện 2025 và kế hoạch tối thiểu 15% năm 2026):

$$
Y_{\text{div}} = \frac{1.500}{17.600} \times 100\% = \mathbf{8,52\%/\text{năm}}
$$
- **Động cơ 2 – Lãi kép Nội sinh từ Lợi nhuận Giữ lại ($Y_{\text{ret}} \times K_{\text{ROIC}}$):**

  - Lợi nhuận giữ lại trên Vốn hóa: $Y_{\text{ret}} = 14,58\% - 8,52\% = \mathbf{6,05\%/\text{năm}}$.
  - Hệ số hiệu quả tái đầu tư ($K_{\text{ROIC}}$): Phần vốn giữ lại dùng làm đệm mở rộng doanh thu bảo hiểm (đòn bẩy Float giúp ROE thực đạt ~14,9%), nhưng danh mục đầu tư tài chính chỉ gửi ngân hàng lợi suất ~5,8%/năm nên chọn mức thận trọng **$K_{\text{ROIC}} = 0,85$**.
  - $\Rightarrow$ Lãi kép nội sinh = $6,05\% \times 0,85 = \mathbf{5,15\%/\text{năm}}$.
- **Động cơ 3 – Mở khóa Tài sản & Định giá lại ($R_{\text{SOTP}}$):**

  - Tỷ lệ $\text{SOTP Chuẩn hóa} / \text{Vốn hóa} = 2.623,3 / 1.783,7 = 1,4707\text{x} \Rightarrow$ CAGR hội tụ 5 năm = **8,02%/năm**.
  - $R_{\text{SOTP}} = \min\left(8,0\%,\; 8,02\% \times 15\%\right) = \mathbf{1,20\%/\text{năm}}$.
  - *(Ở Cấp độ 3 – Mở khóa toàn diện hội tụ về RNAV Cơ sở 2.826,8 tỷ: CAGR hội tụ 5 năm = 9,65%/năm, áp trần 8,00%/năm).*
- **Hệ số Quản trị & Bảo toàn vốn (G-Score):** Do phần G-Score phụ thuộc đánh giá cá nhân của bạn, bảng dưới đây lấy **mốc chuẩn trung tính $G = 1,00$** làm cơ sở minh bạch, kèm bảng quy đổi theo các mức G-Score bạn có thể tự áp dụng *(gợi ý tham khảo: **0,95 – 1,00** vì ABI minh bạch, không rút ruột, xếp hạng 1A, nhưng thanh khoản UPCoM thấp, chưa có HĐQT độc lập và vẫn có rủi ro quay lại trả cổ tức bằng cổ phiếu)*.

| Mức G-Score tự chọn | Cấp độ 1: Phòng thủ | **Cấp độ 2: Chuẩn hóa (CHÍNH THỨC)** | Cấp độ 3: Mở khóa Toàn diện |
| --- | --- | --- | --- |
| **G = 1,00** *(Mốc chuẩn gốc)* | **136,7 điểm** | **148,7 điểm** | **216,7 điểm** |
| **G = 0,95** *(Chiết khấu nhẹ UPCoM)* | **129,8 điểm** | **141,3 điểm** | **205,8 điểm** |
| **G = 0,90** *(Thận trọng cao)* | **123,0 điểm** | **133,8 điểm** | **195,0 điểm** |

*(Kiểm tra độ nhạy chính sách cổ tức: Nếu năm 2026–2027 ABI quay lại chia 100% cổ tức bằng cổ phiếu thay vì tiền mặt, phần tiền giữ lại nhân $K_{\text{ROIC}} = 0,85$ sẽ làm Điểm Chuẩn hóa Cấp độ 2 ở mốc $G=1,00$ điều chỉnh nhẹ từ **148,7 điểm** xuống **135,9 điểm**).*

### MÔ PHỎNG LÃI KÉP 100 TRIỆU ĐỒNG TRONG 5 NĂM (GỬI TIẾT KIỆM VS. ĐẦU TƯ ABI – GIÁ 17.6, MỐC G-SCORE = 1,00)

| Phương án Đầu tư | Sau 1 năm | Sau 3 năm | Sau 5 năm | CAGR Kỳ vọng | **ĐIỂM QUY CHUẨN** |
| --- | --- | --- | --- | --- | --- |
| **0. Gửi Tiết kiệm 10%/năm (Đáo hạn gộp gốc + lãi)** | 110,0 tr | 133,1 tr | 161,1 tr | 10,00%/năm | **100,0 ĐIỂM** |
| **1. ABI – Cấp độ Phòng thủ Tuyệt đối** *(Chỉ dòng tiền nội sinh sau KTPL + cổ tức kép, 0đ re-rating)* | 113,7 tr | 146,9 tr | 189,8 tr | 13,67%/năm | **136,7 ĐIỂM** |
| **2. ABI – Cấp độ Chuẩn hóa Thực tế (ĐIỂM XẾP HẠNG CHÍNH THỨC)** | **114,9 tr** | **151,6 tr** | **200,0 tr** | **14,87%/năm** | **148,7 ĐIỂM** |
| **3. ABI – Cấp độ Mở khóa Toàn diện** *(Chuyển sàn HOSE 2027, hội tụ về RNAV Cơ sở 27.900 đ)* | 121,7 tr | 180,1 tr | 266,6 tr | 21,67%/năm | **216,7 ĐIỂM** |

Mô phỏng 100 triệu đồng sau 5 năm: Tiết kiệm 10% vs. ABI (Giá 17.6)
### Kết luận & Đánh giá Phân bổ Vốn

Tại thị giá **17.600 đồng/cp**, ABI đạt **148,7 điểm** (với $G=1,00$) hoặc **141,3 điểm** (với $G=0,95$) — nằm ngay ngưỡng giao thoa giữa **THEO DÕI / TỶ TRỌNG NHỎ (101–150 điểm)** và **ĐẦU TƯ TÍCH SẢN KHÁ (151–200 điểm)**:

- **Điểm sáng cốt lõi:** Chất lượng kinh doanh bảo hiểm thuộc nhóm tốt nhất sàn (Combined Ratio ~90,6%–93,4%), không nợ vay, tiền gửi tại Agribank an toàn gấp 2,14 lần vốn hóa, P/E lõi thực tế chỉ **3,90x**, P/B kinh tế < **1,0x** và được hỗ trợ bởi xu hướng nhích lên của lãi suất tiền gửi cùng câu chuyện chuyển sàn HOSE năm 2027.
- **Lý do điểm chưa bứt phá qua 170–200 điểm:** Sau khi thẳng tay bóc tách khoản trích **Quỹ Khen thưởng Phúc lợi (~24%–26% LNST)**, P/E thực thuộc cổ đông nâng từ 5,3x danh nghĩa lên **6,86x**, kéo lợi suất thực (Earnings Yield) về **14,58%/năm**; đồng thời đặc thù gửi tiết kiệm an toàn giới hạn hiệu suất tái đầu tư vốn giữ lại ($K_{\text{ROIC}} = 0,85$).
- **Hành động phù hợp:** Rất thích hợp làm cổ phiếu **phòng thủ – tích sản tỷ trọng vừa phải** trong danh mục (đặc biệt hấp dẫn hơn hẳn nếu thị trường rung lắc đưa giá về vùng **15.500 – 16.500 đ/cp**, khi đó điểm chuẩn hóa sẽ vượt ngưỡng **160–170 điểm**). Cần kiểm tra lại BCTC Quý 4/2026 (dự kiến cuối tháng 1/2027) để xác nhận lợi nhuận cả năm 2026 và tờ trình tỷ lệ trích KTPL/cổ tức tại ĐHĐCĐ 2027.
