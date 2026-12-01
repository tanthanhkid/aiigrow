// #903: MỘT chỗ quy đổi sao ⇄ phút chơi và MỘT bộ số «sao / phút» cho mọi màn (BoSo).
// File THUẦN (không import) — bản ở mobile/src/lib/quy-doi-sao.ts là BẢN CHÉP Y NGUYÊN (test server/lib/bo-so.test.ts so từng byte).
// Máy chủ dựng BoSo ở lib/bo-so.ts (từ quyHomNay) và gắn vào mọi phản hồi dưới khoá `so`; app / khay chỉ đọc `so`, không tự tính lại.
//   • 1 sao = 1 phút «Tính phút» (SAO_MOI_PHUT) — số nguyên, làm tròn MỘT lần ở đây.
//   • sao khả dụng = sao tiêu được (≥ 0; nợ Ba Mẹ hiện riêng, không trừ vào đây).
//   • phút chơi được lúc này = min(sao khả dụng, phần còn của giới hạn ngày / lượt) — giới hạn nhỏ hơn sao ⇒ hai số khác nhau CÓ LÝ DO và phải ghi lý do.
//   • đã chơi hôm nay = số sao đã trừ vì chơi hôm nay (sổ sao, ngày theo múi giờ gia đình).
//   • phần còn của giới hạn ngày = giới hạn − đã chơi hôm nay (conGioiHanNgay) — phút trọn, không làm tròn riêng từng số.
export const SAO_MOI_PHUT = 1;

/** Số sao khả dụng (≥ 0, nguyên) từ tổng sổ cái. */
export const saoKhaDungTu = (tong: number) => Math.max(0, Math.round(Number(tong) || 0));
/** Sao → phút chơi theo tỉ lệ (chưa tính giới hạn). */
export const phutTuSao = (sao: number) => Math.round(saoKhaDungTu(sao) / SAO_MOI_PHUT);
const xuong = (x: number) => Math.max(0, Math.floor((Number(x) || 0) + 1e-6));
/** Phút chơi được: sao quy ra phút, kẹp theo phần còn của giới hạn (null = không giới hạn; làm tròn xuống như máy Con khoá). */
export function phutChoiDuoc(sao: number, conGioiHan: number | null | undefined): number {
  const tuSao = phutTuSao(sao);
  return conGioiHan == null ? tuSao : Math.min(tuSao, xuong(conGioiHan));
}
/** QUY TẮC LÀM TRÒN PHÚT — MỘT chỗ (#903 vòng 01/12): phút chơi đếm theo PHÚT TRỌN, đủ 60 giây mới thành 1 phút = 1 sao trừ; giây lẻ của phút đang
 *  dở CHƯA tính ở bất kỳ số nào. «Đã chơi hôm nay» = số sao đã trừ vì chơi hôm nay (số nguyên) và phần còn của giới hạn ngày = giới hạn − đã chơi,
 *  cùng số nguyên đó ⇒ «đã chơi» + «còn» LUÔN bằng giới hạn (trước đây phần còn lấy giới hạn − phút lẻ rồi làm tròn xuống riêng: 45 − 9,4 ⇒ «còn 35»
 *  cạnh «đã chơi 9»). Máy chủ (gioi-han-choi › gioiHanCua) dựng `conNgay` bằng hàm này; tinhBoSo và các bản chép chỉ nhận số nguyên đã khớp. */
export const conGioiHanNgay = (ngayPhut: number, daChoi: number) => Math.max(0, Math.round(Number(ngayPhut) || 0) - Math.max(0, Math.round(Number(daChoi) || 0)));
/** Sao còn nhưng chưa chơi được lúc này vì giới hạn (0 khi không bị kẹp). */
export const saoBiGiu = (sao: number, phutChoi: number) => Math.max(0, phutTuSao(sao) - xuong(phutChoi));

const so = (n: number) => { const x = Math.round(Number(n) || 0); return `${x < 0 ? "−" : ""}${String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`; };
/** «= 49 phút chơi» · bị giới hạn: «hôm nay chơi được 38 phút (theo giới hạn giờ chơi)». */
export function cauPhutChoi(sao: number, phutChoi: number): string {
  return saoBiGiu(sao, phutChoi) > 0 ? `hôm nay chơi được ${so(xuong(phutChoi))} phút (theo giới hạn giờ chơi)` : `= ${so(phutTuSao(sao))} phút chơi`;
}
/** «còn 49 sao = 49 phút chơi» · bị giới hạn: «còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)». */
export function cauConSao(sao: number, phutChoi: number): string {
  const s = saoKhaDungTu(sao);
  return saoBiGiu(s, phutChoi) > 0 ? `còn ${so(s)} sao · ${cauPhutChoi(s, phutChoi)}` : `còn ${so(s)} sao ${cauPhutChoi(s, phutChoi)}`;
}

// ---------------------------------------------------------------- BoSo: bộ số duy nhất

/** Vì sao phút chơi được nhỏ hơn số sao (null = không bị kẹp và còn sao). */
export type LyDoSo = "het_sao" | "het_gio_ngay" | "dang_nghi" | "gioi_han_ngay" | "gioi_han_luot";
/** Phần giới hạn giờ chơi cần cho bộ số (lib/gioi-han-choi.ts › GioiHanChoi). */
export type GioiHanSo = { apDung: boolean; phutToiDa: number | null; conNgay: number | null; conLuot?: number | null; ngayPhut: number | null;
  lyDoKhoa?: string | null; nghiDenGio?: string | null };
/** BỘ SỐ của một Con lúc này — mọi màn (web / app Ba Mẹ, app Con, khay Windows, Android, iOS, Mac) hiện đúng các số này. */
export type BoSo = {
  /** sao khả dụng (tiêu được, ≥ 0) — con số «N sao» ở MỌI màn */ sao: number;
  /** nợ Ba Mẹ còn lại (≥ 0) */ no: number;
  /** phần sao vay chưa tiêu (nằm trong `sao`) */ saoVayChuaTieu: number;
  /** phút «Tính phút» đã chơi hôm nay = số sao đã trừ vì chơi hôm nay */ daChoi: number;
  /** = daChoi (1 sao = 1 phút) — tên riêng để màn ghi «−N sao» khỏi tự quy đổi */ saoTru: number;
  /** phút chơi được LÚC NÀY = min(sao, phần còn của giới hạn ngày / lượt); 0 khi đang nghỉ / hết giới hạn ngày */ phutChoiDuoc: number;
  /** sao còn mà chưa chơi được lúc này vì giới hạn (= sao − phutChoiDuoc) */ saoBiGiu: number;
  /** lý do phutChoiDuoc < sao, hoặc het_sao */ lyDo: LyDoSo | null;
  /** giới hạn ngày hôm nay (đã cộng sao vay để chơi) · phần còn (làm tròn xuống) — null = không giới hạn ngày */ gioiHanNgay: number | null; conNgay: number | null;
  hetSao: boolean; /** phutChoiDuoc > 0 */ choiDuoc: boolean;
  /** câu dựng sẵn — màn ghép thêm lời riêng, KHÔNG ghép lại số */
  cau: { /** «49 sao» */ sao: string; /** «= 49 phút chơi» / «hôm nay chơi được 38 phút (theo giới hạn giờ chơi)» / «đang nghỉ giữa hai lượt, chơi tiếp lúc 15:30» */ phut: string;
    /** «còn 49 sao = 49 phút chơi» / «còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)» */ con: string;
    /** «Hôm nay đã chơi 7 phút · −7 sao» */ daChoi: string; /** «Đang nợ Ba Mẹ 20 sao» (không nợ ⇒ null) */ no: string | null };
};

/** Công thức DUY NHẤT của bộ số. `tong` = tổng sổ cái · `no` = tổng (vay + tra_no) · `daChoi` = sao đã trừ vì chơi hôm nay · `gioiHan` = trạng thái giới hạn lúc này. */
export function tinhBoSo(v: { tong: number; no: number; daChoi: number; gioiHan?: GioiHanSo | null }): BoSo {
  const sao = saoKhaDungTu(v.tong), no = Math.max(0, Math.round(Number(v.no) || 0)), daChoi = Math.max(0, Math.round(Number(v.daChoi) || 0));
  const gh = v.gioiHan && v.gioiHan.apDung ? v.gioiHan : null;
  const phut = phutChoiDuoc(sao, gh ? gh.phutToiDa : null), giu = sao - phut;
  const theoLuot = !!gh && gh.conLuot != null && (gh.conNgay == null || gh.conLuot < gh.conNgay);
  const lyDo: LyDoSo | null = sao <= 0 ? "het_sao" : giu <= 0 || !gh ? null
    : gh.lyDoKhoa === "het_gio_ngay" ? "het_gio_ngay" : gh.lyDoKhoa === "dang_nghi" ? "dang_nghi" : theoLuot ? "gioi_han_luot" : "gioi_han_ngay";
  // câu trung tính — màn Ba Mẹ lẫn màn Con đều in được (câu riêng cho Con «mai chơi tiếp nhé» ở khối `gioiHan.cau`)
  const cauPhut = lyDo === "het_gio_ngay" ? (gh!.ngayPhut != null ? `hôm nay đã chơi đủ ${so(gh!.ngayPhut)} phút (theo giới hạn giờ chơi)` : "hôm nay đã hết giờ chơi (theo giới hạn giờ chơi)")
    : lyDo === "dang_nghi" ? (gh!.nghiDenGio ? `đang nghỉ giữa hai lượt, chơi tiếp lúc ${gh!.nghiDenGio}` : "đang nghỉ giữa hai lượt chơi")
    : lyDo === "gioi_han_luot" ? `lượt này chơi được ${so(phut)} phút (theo giới hạn mỗi lượt)`
    : cauPhutChoi(sao, phut);
  return {
    sao, no, saoVayChuaTieu: Math.min(sao, no), daChoi, saoTru: daChoi, phutChoiDuoc: phut, saoBiGiu: giu, lyDo,
    gioiHanNgay: gh ? gh.ngayPhut : null, conNgay: gh && gh.conNgay != null ? xuong(gh.conNgay) : null,
    hetSao: sao <= 0, choiDuoc: phut > 0,
    cau: { sao: `${so(sao)} sao`, phut: cauPhut, con: giu > 0 ? `còn ${so(sao)} sao · ${cauPhut}` : `còn ${so(sao)} sao ${cauPhut}`,
      daChoi: `Hôm nay đã chơi ${so(daChoi)} phút · −${so(daChoi)} sao`, no: no > 0 ? `Đang nợ Ba Mẹ ${so(no)} sao` : null },
  };
}

/** Đọc `so` từ một phản hồi máy chủ; máy chủ cũ (chưa có `so`) ⇒ dựng từ trường cũ bằng CÙNG công thức: có `saoTieuDuoc` ⇒ đó là sao khả dụng và
 *  `phutChoiDuoc` / `phutCon` là phút đã kẹp; không có ⇒ sao khả dụng = lớn nhất của `sao` / `soDu` / `phutCon` (bản rất cũ: `sao` = tiêu được − nợ,
 *  `phutCon` = tiêu được). Không có gì ⇒ bộ số 0. */
export function docBoSo(x: unknown): BoSo {
  const o = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const s = o.so as BoSo | undefined;
  if (s && typeof s === "object" && typeof s.sao === "number" && typeof s.phutChoiDuoc === "number" && s.cau) return s;
  const n = (k: string) => (typeof o[k] === "number" && Number.isFinite(o[k] as number) ? (o[k] as number) : null);
  const tong = n("saoTieuDuoc") ?? Math.max(n("sao") ?? 0, n("soDu") ?? 0, n("phutCon") ?? 0);
  const kep = n("phutChoiDuoc") ?? (n("saoTieuDuoc") !== null ? n("phutCon") : null);
  return tinhBoSo({ tong, no: n("no") ?? 0, daChoi: n("phutChoiHomNay") ?? n("daChoi") ?? 0,
    gioiHan: kep !== null && kep < saoKhaDungTu(tong) ? { apDung: true, phutToiDa: kep, conNgay: kep, ngayPhut: null } : null });
}
