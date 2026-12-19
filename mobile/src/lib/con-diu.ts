// Luật thuần của phía Con bản «Dịu» (không import React Native ⇒ chạy thẳng `node --test src/lib/con-diu.test.ts`):
// đọc mã ghép từ QR, xếp lỗi ghép máy, trạng thái nhập PIN theo bé (L13 — API S3 `dang-nhap-be`), sổ sao 15/11 (1 sao = 1 phút, vay sao, số âm), quà gần nhất.

import { docBoSo, type BoSo } from "./quy-doi-sao.ts";

/** QR trên máy Ba Mẹ = link cài `<máy chủ>/tai?g=<token gói>&ma=<6 số>` (server/lib/ghep-may.ts). Cũng nhận 6 số trần.
 *  → `{ma}` (ghép bằng mã 6 số) / `{goi}` (chỉ có token gói ⇒ `ghep-goi`) / null (QR lạ). */
export function maTuQr(s: string | null | undefined): { ma?: string; goi?: string } | null {
  const t = String(s ?? "").trim();
  if (/^\d{6}$/.test(t.replace(/\s/g, ""))) return { ma: t.replace(/\s/g, "") };
  try {
    const u = new URL(t);
    const ma = (u.searchParams.get("ma") ?? "").replace(/\D/g, "");
    // #1086: QR / link ghép iPhone `https://<máy chủ>/cai/<token>` (lib/chuyen-doi.ts huongDanCai("ios")) — token trong đường dẫn
    const goi = u.searchParams.get("g") ?? tokenTuDuongCai(u.pathname) ?? "";
    if (ma.length === 6) return { ma, ...(goi ? { goi } : {}) };
    if (goi) return { goi };
  } catch { /* không phải URL */ }
  return null;
}

/** Token gói cài trong đường `/cai/<token>` (16–128 ký tự base64url) — như ios-khien/ConCore/LienKet.swift. Sai dạng ⇒ null. */
export function tokenTuDuongCai(duong: string | null | undefined): string | null {
  const m = /^\/?cai\/([A-Za-z0-9_-]{16,128})\/?$/.exec(String(duong ?? ""));
  return m ? m[1] : null;
}

export type LoiGhep = "sai" | "het_han" | "mat_mang" | "khoa" | "khac";
/** Mã lỗi `POST /api/device/ghep` ⇒ màn: «Mã chưa đúng» (05) · «Mã hết hạn rồi» (06) · «Chưa ghép được — mất mạng» (07). */
export function loaiLoiGhep(ma: string | undefined): LoiGhep {
  if (ma === "ma_sai") return "sai";
  if (ma === "ma_het_han" || ma === "ma_da_dung") return "het_han";
  if (ma === "mat_mang") return "mat_mang";
  if (ma === "ghep_tam_khoa") return "khoa";
  return "khac";
}

/** Số lần thử mã ghép còn lại trên máy này (máy chủ đếm theo IP, tối đa 10 / 15 phút — màn chỉ đếm lùi từ 5 cho dễ hiểu). */
export const GHEP_THU_TOI_DA = 5;

/** Trạng thái màn PIN sau một lần gửi `dang-nhap-be` (S3): vào được / sai còn N lần / chờ N giây / cần PIN / lỗi khác. */
export type KetQuaPin = { loai: "vao" } | { loai: "sai"; conLan: number } | { loai: "cho"; denMs: number } | { loai: "can_pin" } | { loai: "loi"; cau: string };
export function ketQuaPin(loi: { ma?: string; message?: string; them?: Record<string, unknown> } | null, now = Date.now()): KetQuaPin {
  if (!loi) return { loai: "vao" };
  const them = loi.them ?? {};
  if (loi.ma === "pin_sai") return { loai: "sai", conLan: Math.max(0, Number(them.conLan ?? 0)) };
  if (loi.ma === "pin_tam_khoa") {
    // ưu tiên choGiay (khoảng tương đối — không lệch theo đồng hồ máy); thiếu mới dùng khoaDen (giờ máy chủ)
    const giay = Number(them.choGiay);
    if (Number.isFinite(giay) && giay > 0) return { loai: "cho", denMs: now + giay * 1000 };
    const den = typeof them.khoaDen === "string" ? Date.parse(them.khoaDen) : Number.NaN;
    return { loai: "cho", denMs: Number.isFinite(den) ? den : now + 15_000 };
  }
  if (loi.ma === "can_pin") return { loai: "can_pin" };
  return { loai: "loi", cau: loi.message || "Chưa vào được — thử lại nhé." };
}

/** Bé đang bị chờ (ho-so trả `khoaDen` / `choGiay`) ⇒ mốc hết chờ (ms) hoặc null. */
export function choTuHoSo(c: { khoaDen?: string; choGiay?: number }, now = Date.now()): number | null {
  if (c.choGiay && c.choGiay > 0) return now + c.choGiay * 1000;      // tương đối — không lệch theo đồng hồ máy
  if (c.khoaDen) { const d = Date.parse(c.khoaDen); if (Number.isFinite(d) && d > now) return d; }
  return null;
}

// ---------------------------------------------------------------- sổ sao 15/11 (#263–#266): 1 sao = 1 phút, vay sao, số dư âm

/** Số kiểu Việt có dấu trừ thật «−» (U+2212) và chấm hàng nghìn: −1.020 (khớp server/lib/so-sao.ts › soVN). */
export const soVN = (n: unknown) => { const x = Math.round(Number(n ?? 0)) || 0; return `${x < 0 ? "\u2212" : ""}${Math.abs(x).toLocaleString("en-US").replace(/,/g, ".")}`; };
/** «18 sao» / «−20 sao». */
export const soSao = (n: number) => `${soVN(n)} sao`;

/** Dòng sổ sao gần đây (kid/sao › lichSu — máy chủ mới). `sao` = delta sổ cái (vay +N, trả nợ −N, chơi −N, nhiệm vụ +N). */
export type DongSao = { id: string; loai: string; kieu: string; sao: number; luc: string; chuThich?: string | null; tenNguoi?: string | null };
/** Phút từng app hôm nay (kid/sao › appHomNay — máy chủ mới): «Roblox 30 phút · −30 sao». */
export type AppHomNay = { ten: string; muc: string; kieu?: "app" | "web"; phut: number; nhom: "tinh_phut" | "khong_tinh_phut"; sao: number; dangMo?: boolean };
/** GET /api/kid/sao (15/11). Trường nào thiếu (máy chủ cũ) ⇒ suy từ kid/quy. */
export type SaoMayChu = { /** #903: bộ số duy nhất (server/lib/bo-so.ts) */ so?: BoSo; sao?: number; saoTieuDuoc?: number; no?: number; phutCon?: number; saoVayChuaTieu?: number; hetSao?: boolean; canhBaoNo?: boolean;
  cau?: { soDu?: string; phut?: string; no?: string | null }; mucVay?: number[]; vayMacDinh?: number; phutChoiHomNay?: number; khoa?: boolean;
  lichSu?: DongSao[]; appHomNay?: AppHomNay[] };
/** Phần kid/quy cần cho sổ sao (máy chủ cũ / «hôm nay chơi N phút» / Ba Mẹ khoá). */
export type QuySao = { so?: BoSo; sao?: number; quy?: { conPhut?: number; daDung?: number; khoa?: boolean } | null } | null;
/** #903: sổ sao của Con trên app = BỘ SỐ máy chủ (`so`): `sao` = sao khả dụng · `phutChoiDuoc` = phút chơi được lúc này (đã kẹp giới hạn) ·
 *  `daChoi` = đã chơi hôm nay. Không còn `phutCon` (lúc là sao, lúc là phút đã kẹp). `hetSao` = không còn sao; `choiDuoc` = còn phút chơi lúc này. */
export type SaoCon = { sao: number; no: number; phutChoiDuoc: number; saoVayChuaTieu: number; hetSao: boolean; choiDuoc: boolean; daChoi: number; khoa: boolean; so: BoSo;
  mucVay: number[]; vayMacDinh: number; cau: { soDu: string; phut: string; no: string | null };
  /** máy chủ mới mới có (null = chưa có — màn bỏ phần đó) */ lichSu: DongSao[] | null; appHomNay: AppHomNay[] | null };

export const MUC_VAY = [10, 15, 30];
/** Viết hoa chữ đầu một câu của bộ số («còn 49 sao…» ⇒ «Còn 49 sao…»). */
export const hoaDau = (s: string) => (s ? s[0].toLocaleUpperCase("vi") + s.slice(1) : s);
/** «Đang nợ Ba Mẹ 20 sao» (không nợ ⇒ null). */
export const cauNo = (no: number) => (no > 0 ? `Đang nợ Ba Mẹ ${soVN(no)} sao` : null);

/** #433 A12: dải «Mất mạng» trên Nhà của Con. Đang nợ (số dư âm) ⇒ nói nợ, không «vẫn có −15 sao»; còn sao vay chưa tiêu thì nói thêm. */
export function cauMatMangTre(ten: string, s: { sao: number; no: number }) {
  const sau = "Bài nộp tự gửi khi có mạng.";
  if (s.no > 0)
    return `Mất mạng rồi — ${ten} đang nợ Ba Mẹ ${soSao(s.no)}${s.sao > 0 ? `, còn ${soSao(s.sao)} để chơi` : ""}. ${sau}`;
  return `Mất mạng rồi — ${ten} vẫn có ${soSao(Math.max(0, s.sao))}. ${sau}`;
}

export function saoTuMayChu(s: SaoMayChu | null, q: QuySao): SaoCon {
  // #903: mọi số từ bộ số máy chủ (kid/sao › so; không có kid/sao ⇒ kid/quy / kid/nha › so; máy chủ cũ ⇒ docBoSo dựng từ trường cũ)
  const so = docBoSo(s?.so || !q?.so ? s ?? q : q);
  const muc = Array.isArray(s?.mucVay) && s!.mucVay!.length ? s!.mucVay! : MUC_VAY;
  return {
    sao: so.sao, no: so.no, phutChoiDuoc: so.phutChoiDuoc, saoVayChuaTieu: so.saoVayChuaTieu, hetSao: so.hetSao, choiDuoc: so.choiDuoc,
    daChoi: so.daChoi, khoa: !!(s?.khoa ?? q?.quy?.khoa), so,
    mucVay: muc, vayMacDinh: s?.vayMacDinh && muc.includes(s.vayMacDinh) ? s.vayMacDinh : muc.includes(15) ? 15 : muc[0],
    cau: { soDu: so.cau.sao, phut: so.cau.con, no: so.cau.no },
    lichSu: Array.isArray(s?.lichSu) ? s!.lichSu! : null, appHomNay: Array.isArray(s?.appHomNay) ? s!.appHomNay! : null,
  };
}

/** Tỉ lệ vòng «N sao còn lại»: sao còn trên (sao còn + sao đã tiêu để chơi hôm nay). */
export const tiVong = (s: Pick<SaoCon, "sao" | "daChoi">) => s.sao / Math.max(1, s.sao + s.daChoi);

/** Dòng lịch sử sao cho Con (cdt-vi-qua): «Ba Mẹ cho vay 50 sao · −50» (nợ tăng), «Trả nợ 20 sao · Dọn phòng · +20», «Chơi Roblox 20 phút · −20». */
export function dongLichSu(x: DongSao): { chu: string; so: string } {
  const n = Math.abs(Math.round(Number(x.sao) || 0));
  const ct = x.chuThich ? ` · ${x.chuThich}` : "";
  const ai = x.tenNguoi || "Ba Mẹ";
  switch (x.kieu) {
    case "vay": return { chu: `${ai} cho vay ${soVN(n)} sao${ct}`, so: `\u2212${soVN(n)}` };
    case "hoan_vay": return { chu: `${ai} rút lại ${soVN(n)} sao vay`, so: `+${soVN(n)}` };
    case "tra_no": return { chu: `Trả nợ ${soVN(n)} sao${ct}`, so: `+${soVN(n)}` };
    default: return { chu: x.chuThich || (x.kieu === "choi" ? `Chơi ${soVN(n)} phút` : x.kieu === "nhiem_vu" ? "Nhiệm vụ" : x.kieu === "khoi_dau" ? "Sao khởi đầu" : "Sao"),
      so: `${x.sao < 0 ? "\u2212" : "+"}${soVN(n)}` };
  }
}

/** Màn «Được duyệt» khi đang nợ: sao nhiệm vụ trả nợ trước. `saoSau` = số dư sau khi duyệt, `diem` = sao vừa được.
 *  ⇒ `truoc` (số dư trước), `traNo` (phần trả nợ), `conNo` (nợ còn lại = phần âm của số dư sau). */
export function traNoKhiDuyet(saoSau: number, diem: number) {
  const truoc = saoSau - diem;
  const traNo = truoc < 0 ? Math.min(diem, -truoc) : 0;
  return { truoc, traNo, conNo: Math.max(0, -saoSau) };
}

/** #810: «Được duyệt» khi máy chủ gửi sao KHẢ DỤNG (không âm) + nợ + sổ gần đây: phần trả nợ = dòng «tra_no» mới nhất của sổ (nhiệm vụ đang nợ ⇒
 *  máy chủ ghi trừ nợ ngay sau dòng nhiệm vụ), số trước = sau − (điểm − trả nợ), kẹp 0; nợ còn = `no` máy chủ. Không có sổ ⇒ không đoán trả nợ. */
export function traNoTuSo(saoSau: number, diem: number, no: number, lichSu: { kieu: string; sao: number }[] | null) {
  const dau = lichSu?.[0];
  const traNo = dau && dau.kieu === "tra_no" ? Math.min(diem, Math.max(0, -dau.sao)) : 0;
  return { truoc: Math.max(0, saoSau - (diem - traNo)), traNo, conNo: Math.max(0, no) };
}

/** «= 15 phút chơi hoặc đổi quà · con sẽ nợ 15 sao» (bảng xin vay). Nợ sau vay = nợ đang có + số vay (như máy chủ `cho-vay/xem-truoc`). */
export const cauVay = (soSaoVay: number, noDangCo = 0) => `= ${soVN(soSaoVay)} phút chơi hoặc đổi quà · con sẽ nợ ${soVN(Math.max(0, noDangCo) + soSaoVay)} sao`;

/** Quà gần nhất chưa đủ sao (thanh «tới mốc» ở Ví quà: «Chọn món bữa tối 50 sao · còn 10»). Đủ hết ⇒ quà rẻ nhất. */
export function quaGanNhat<T extends { diem: number; ten: string }>(qua: T[], sao: number): (T & { conThieu: number }) | null {
  const ds = [...qua].sort((a, b) => a.diem - b.diem);
  const x = ds.find((q) => q.diem > sao) ?? ds[0];
  return x ? { ...x, conThieu: Math.max(0, x.diem - sao) } : null;
}

/** «Còn thiếu 150 sao» / «Đủ sao rồi! Bấm để đổi» / «Đã trừ 100 sao · chờ Ba Mẹ trao». */
export function phuQua(q: { diem: number; du: boolean; conThieu: number; choTraoTu?: string | null }) {
  if (q.choTraoTu) return `Đã trừ ${q.diem} sao · chờ Ba Mẹ trao`;
  return q.du ? "Đủ sao rồi! Bấm để đổi" : `Còn thiếu ${q.conThieu} sao`;
}

/** Nhãn điều kiện nhỏ cạnh tên quà: «Mã QR» (voucher), «T7, CN» (chỉ cuối tuần), «Còn 1 bộ» (tồn kho), «Ba Mẹ trao» (quà thường). */
export function nhanQua(q: { loai: string; chi_cuoi_tuan?: boolean; chiCuoiTuan?: boolean; tonKho?: number | null }) {
  if (q.loai === "voucher") return "Mã QR";
  if (q.chiCuoiTuan ?? q.chi_cuoi_tuan) return "T7, CN";
  if (q.tonKho != null && q.tonKho > 0 && q.tonKho <= 3) return `Còn ${q.tonKho} ${q.tonKho === 1 ? "bộ" : "món"}`;
  return null;
}

/** #1160: lý do quà mờ ở «Đổi quà» của Con (máy chủ #1157 `kid/cua-hang` › `lyDo` + `lyDoChu`). Máy chủ cũ chưa gửi ⇒ suy từ dữ liệu sẵn có theo
 *  cùng thứ tự ưu tiên: «Hết hàng» · «Hết lượt tháng này» · «Chỉ Thứ 7, CN» (chỉ khi biết hôm nay có phải cuối tuần — gốc `cuoiTuan`) · «Thiếu N sao».
 *  null = đổi được. `thieu_sao` vẫn chạm được (xin Ba Mẹ cho vay); ba lý do kia Con không tự gỡ được ⇒ không chạm. */
export type LyDoQuaCon = "het_hang" | "du_thang" | "chi_cuoi_tuan" | "thieu_sao";
const CHU_LY_DO: Record<Exclude<LyDoQuaCon, "thieu_sao">, string> = { het_hang: "Hết hàng", du_thang: "Hết lượt tháng này", chi_cuoi_tuan: "Chỉ Thứ 7, CN" };
export function lyDoQuaCon(q: { diem: number; du: boolean; conThieu: number; lyDo?: string | null; lyDoChu?: string | null; doiDuoc?: boolean; hetHang?: boolean;
  tonKho?: number | null; ton_kho?: number | null; toiDaThang?: number | null; toi_da_thang?: number | null; daDoiThang?: number; chiCuoiTuan?: boolean; chi_cuoi_tuan?: boolean },
  cuoiTuan?: boolean): { ma: LyDoQuaCon; chu: string } | null {
  const chuThieu = () => `Thiếu ${soVN(Math.max(1, q.conThieu || 0))} sao`;
  if (q.lyDo !== undefined || q.doiDuoc !== undefined) {           // máy chủ #1157
    const ma = q.lyDo as LyDoQuaCon | null | undefined;
    if (!ma) return null;
    return { ma, chu: q.lyDoChu || (ma === "thieu_sao" ? chuThieu() : CHU_LY_DO[ma] ?? "Chưa đổi được") };
  }
  const ton = q.tonKho ?? q.ton_kho ?? null, toiDa = q.toiDaThang ?? q.toi_da_thang ?? null;
  if (q.hetHang || (ton !== null && ton <= 0)) return { ma: "het_hang", chu: CHU_LY_DO.het_hang };
  if (toiDa && (q.daDoiThang ?? 0) >= toiDa) return { ma: "du_thang", chu: CHU_LY_DO.du_thang };
  if ((q.chiCuoiTuan ?? q.chi_cuoi_tuan) && cuoiTuan === false) return { ma: "chi_cuoi_tuan", chu: CHU_LY_DO.chi_cuoi_tuan };
  if (!q.du) return { ma: "thieu_sao", chu: chuThieu() };
  return null;
}

/** «Thứ Năm · 19:30» (dòng dưới lời chào). */
export function thuGio(d = new Date()) {
  const THU = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
  return `${THU[d.getDay()]} · ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Chữ cái trên avatar: chữ đầu của tên («Bảo Anh» → B, như thiết kế); máy có hai bé trùng chữ đầu («Bảo Anh», «Bảo Minh») ⇒ dùng chữ đầu
 *  của tiếng cuối (A, M) để phân biệt khi chọn tên. */
export function chuAvt(ten: string, cacTen: string[] = []) {
  const tach = (t: string) => t.trim().split(/\s+/).filter(Boolean);
  const dau = (t: string) => (tach(t)[0] ?? "?").charAt(0).toUpperCase();
  const cuoi = (t: string) => (tach(t).pop() ?? "?").charAt(0).toUpperCase();
  const trung = cacTen.filter((t) => t !== ten && dau(t) === dau(ten)).length > 0;
  return trung ? cuoi(ten) : dau(ten);
}
