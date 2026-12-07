// Phần THUẦN của «App & web» 15/11 (#262 / #258) — tên chế độ / nhóm, kiểu dữ liệu GET con/:id/danh-sach, câu phụ một hàng. Không gọi mạng (test: app-web-chu.test.ts).
import { chuPhut } from "./chu-phut.ts";

export type CheDo = "theo_danh_sach" | "mo_het";
export type Nhom = "tinh_phut" | "khong_tinh_phut";
export type Kieu = "app" | "web";

export const TEN_CHE_DO: Record<CheDo, string> = { mo_het: "Mở hết", theo_danh_sach: "Theo danh sách" };
export const TEN_NHOM: Record<Nhom, string> = { tinh_phut: "Tính phút", khong_tinh_phut: "Không tính phút" };
/** Câu phụ của một nhóm (thiết kế: «Trả bằng sao · 1 sao = 1 phút» / «Vào thoải mái»). */
export const PHU_NHOM: Record<Nhom, string> = { tinh_phut: "Trả bằng sao · 1 sao = 1 phút", khong_tinh_phut: "Vào thoải mái" };
/** Chấm màu của nhóm (MỘT bộ với nút «Tính phút» / «Không tính phút» ở yeu-cau-web): Tính phút = vàng #D9AE57 · Không tính phút = navy #0A1629 (bàn bm-ung-dung 20/11). */
// màu nhóm: Tính phút vàng, Không tính phút navy (tệp chạy thẳng bằng node --test, không nạp mau.ts)
export const MAU_NHOM: Record<Nhom, string> = { tinh_phut: "#D9AE57", khong_tinh_phut: "#0A1629" };

/** Giá trị cũ của máy chủ (`chi_app_duoc_phep`, null) ⇒ «Theo danh sách». */
export const cheDoTu = (x: { cheDo?: string | null; cheDoChan?: string | null } | null | undefined): CheDo =>
  (x?.cheDo ?? x?.cheDoChan) === "mo_het" ? "mo_het" : "theo_danh_sach";

export type DongDs = { ten: string; kieu: Kieu; nhom: Nhom; muc: string[]; phutHomNay: number; theoCaNha: boolean; choKhop?: boolean };
/** #1018: lời xin tệp HTML trên máy — loai mo_tep, kieu «tep», muc = URL file:///, ten = tên tệp. */
export type XinDs = { id: string; loai: "mo_web" | "cai_app" | "mo_tep"; kieu: Kieu | "tep"; muc: string | null; ten: string | null; lyDo: string | null; luc: string; may: string | null };
export type DanhSach = {
  con: { id: string; ten: string }; cheDo: CheDo; tenCheDo: string; tamNghi: boolean;
  app: { tinhPhut: DongDs[]; khongTinhPhut: DongDs[] }; web: { tinhPhut: DongDs[]; khongTinhPhut: DongDs[] };
  soMuc: { app: number; web: number; tinhPhut: number }; dangXin: XinDs[]; boQua: { so: number };
  /** #1018: tệp HTML trên máy Ba Mẹ đã cho mở (máy chủ cũ không gửi) */ tep?: TepDs[];
};
/** Một tệp đã cho mở: url file:///, tên tệp, đường dẫn đọc được (giải mã), lúc cho. */
export type TepDs = { url: string; ten: string; duong: string; sha256: string; luc: string };

/** Đường dẫn đọc được từ URL file:/// (bỏ «file:///», giải mã phần trăm) — «C:/Users/Bao Anh/Downloads/bai.html». */
export function duongTep(url: string | null | undefined): string {
  let d = String(url ?? "").replace(/^file:\/\/\//i, "");
  try { d = decodeURIComponent(d); } catch { /* giữ nguyên */ }
  return /^[a-z]:\//i.test(d) || !d ? d : `/${d}`;
}
/** Tên tệp từ URL file:/// (khúc cuối, đã giải mã). */
export const tenTep = (url: string | null | undefined) => duongTep(url).split("/").pop() || "tệp";
export type BoQua = { id: string; con: string; tenCon: string; loai: string; kieu: Kieu; muc: string | null; ten: string | null; lyDo: string | null; luc: string;
  nguoiBoQua: string | null; may: string | null };

/** Mọi hàng của một kiểu (Tính phút trước). */
export const hangCua = (d: DanhSach, kieu: Kieu) => [...d[kieu].tinhPhut, ...d[kieu].khongTinhPhut];

/** «Hôm nay 39 phút» (cả hai nhóm — bàn them-g7g1cel5@v11 bỏ «−N sao») / «Hôm nay chưa dùng». */
export const phuHomNay = (h: Pick<DongDs, "nhom" | "phutHomNay" | "choKhop">, web?: boolean) =>
  h.choKhop ? "Chờ máy của con báo app này" : !h.phutHomNay ? `Hôm nay chưa ${web ? "vào" : "dùng"}`
    : `Hôm nay ${chuPhut(h.phutHomNay)}`;
