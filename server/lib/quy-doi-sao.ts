// #903: MỘT chỗ quy đổi sao ⇄ phút chơi (server là nguồn chuẩn; bản sao pure cho app Ba Mẹ ở mobile/src/lib/quy-doi-sao.ts, test cùng ca).
//   • 1 sao = 1 phút «Tính phút» (SAO_MOI_PHUT) — số nguyên, làm tròn MỘT lần ở đây.
//   • sao khả dụng = sao tiêu được (≥ 0; nợ Ba Mẹ hiện riêng, không trừ vào đây).
//   • phút chơi được hôm nay = min(sao khả dụng, phần còn của giới hạn ngày / lượt) — giới hạn nhỏ hơn sao ⇒ hai số khác nhau CÓ LÝ DO và phải ghi lý do.
export const SAO_MOI_PHUT = 1;

/** Số sao khả dụng (≥ 0, nguyên) từ tổng sổ cái. */
export const saoKhaDungTu = (tong: number) => Math.max(0, Math.round(Number(tong) || 0));
/** Sao → phút chơi theo tỉ lệ (chưa tính giới hạn). */
export const phutTuSao = (sao: number) => Math.round(saoKhaDungTu(sao) / SAO_MOI_PHUT);
/** Phút chơi được hôm nay: sao quy ra phút, kẹp theo phần còn của giới hạn (null = không giới hạn; làm tròn xuống như máy Con khoá). */
export function phutChoiDuoc(sao: number, conGioiHan: number | null | undefined): number {
  const tuSao = phutTuSao(sao);
  return conGioiHan == null ? tuSao : Math.max(0, Math.min(tuSao, Math.floor(conGioiHan + 1e-6)));
}
/** Sao còn nhưng chưa chơi được hôm nay vì giới hạn (0 khi không bị kẹp). */
export const saoBiGiu = (sao: number, phutChoi: number) => Math.max(0, phutTuSao(sao) - Math.max(0, Math.floor(Number(phutChoi) + 1e-6)));

const so = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
/** «= 49 phút chơi» · bị giới hạn: «hôm nay chơi được 38 phút (theo giới hạn giờ chơi)». */
export function cauPhutChoi(sao: number, phutChoi: number): string {
  return saoBiGiu(sao, phutChoi) > 0 ? `hôm nay chơi được ${so(Math.max(0, Math.floor(Number(phutChoi) + 1e-6)))} phút (theo giới hạn giờ chơi)` : `= ${so(phutTuSao(sao))} phút chơi`;
}
/** «còn 49 sao = 49 phút chơi» · bị giới hạn: «còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)». */
export function cauConSao(sao: number, phutChoi: number): string {
  const s = saoKhaDungTu(sao);
  return saoBiGiu(s, phutChoi) > 0 ? `còn ${so(s)} sao · ${cauPhutChoi(s, phutChoi)}` : `còn ${so(s)} sao ${cauPhutChoi(s, phutChoi)}`;
}
