// Phần THUẦN của «App & web» 15/11 (#262 / #258) — tên chế độ / nhóm, kiểu dữ liệu GET con/:id/danh-sach, câu phụ một hàng. Không gọi mạng (test: app-web-chu.test.ts).
import { chuPhut } from "./chu-phut.ts";

export type CheDo = "theo_danh_sach" | "mo_het";
export type Nhom = "tinh_phut" | "khong_tinh_phut";
export type Kieu = "app" | "web";

export const TEN_CHE_DO: Record<CheDo, string> = { mo_het: "Mở hết", theo_danh_sach: "Theo danh sách" };
export const TEN_NHOM: Record<Nhom, string> = { tinh_phut: "Trừ sao", khong_tinh_phut: "Không trừ sao" };
/** Câu phụ của một nhóm (thiết kế: «1 phút chơi = 1 sao» / «Vào thoải mái»). */
export const PHU_NHOM: Record<Nhom, string> = { tinh_phut: "1 phút chơi = 1 sao", khong_tinh_phut: "Vào thoải mái" };
/** Chấm màu của nhóm (MỘT bộ với nút «Trừ sao» / «Không trừ sao» ở yeu-cau-web): Trừ sao = vàng #D9AE57 · Không trừ sao = navy #0A1629 (bàn bm-ung-dung 20/11). */
// màu nhóm: Trừ sao vàng, Không trừ sao navy (tệp chạy thẳng bằng node --test, không nạp mau.ts)
export const MAU_NHOM: Record<Nhom, string> = { tinh_phut: "#D9AE57", khong_tinh_phut: "#0A1629" };

/** Giá trị cũ của máy chủ (`chi_app_duoc_phep`, null) ⇒ «Theo danh sách». */
export const cheDoTu = (x: { cheDo?: string | null; cheDoChan?: string | null } | null | undefined): CheDo =>
  (x?.cheDo ?? x?.cheDoChan) === "mo_het" ? "mo_het" : "theo_danh_sach";

/** `tuDong` (#1394): máy chủ tự xếp «Không trừ sao» — trang_hoc (mọi trang .edu / .edu.vn) · app_hoc (app học máy báo lên); Ba Mẹ đổi / bỏ thì hết nhãn. */
export type DongDs = { ten: string; kieu: Kieu; nhom: Nhom; muc: string[]; phutHomNay: number; theoCaNha: boolean; choKhop?: boolean; tuDong?: "trang_hoc" | "app_hoc" };

/** #1394: nhãn nhỏ cho mục tự động — Ba Mẹ biết vì sao mục nằm ở «Không trừ sao». */
const NHAN_TU_DONG: Record<NonNullable<DongDs["tuDong"]>, string> = { trang_hoc: "Tự động · trang học", app_hoc: "Tự động · app học" };
/** #1018: lời xin tệp HTML trên máy — loai mo_tep, kieu «tep», muc = URL file:///, ten = tên tệp. */
export type XinDs = { id: string; loai: "mo_web" | "cai_app" | "mo_tep"; kieu: Kieu | "tep"; muc: string | null; ten: string | null; lyDo: string | null; luc: string; may: string | null;
  /** #1482: người ký của tệp .exe («» = không có chữ ký hợp lệ; máy chủ / máy con bản cũ không gửi) */ kyBoi?: string | null;
  /** #1506: máy của con cài được app từ trang này (Windows, agent đủ mới — máy chủ xét) */ caiAppDuoc?: boolean };
/** #1506: lời xin trang web từ máy Windows có agent đủ mới ⇒ Ba Mẹ chọn thêm được «Cho cài app từ trang này». */
export const coOCaiApp = (y: { loai: string; cai_app_duoc?: boolean }) => y.loai === "mo_web" && y.cai_app_duoc === true;
/** Dòng nguồn gốc của tệp .exe con xin mở; không biết ⇒ null, thẻ giữ như cũ. */
export const cauKyBoi = (loai: string, kyBoi: string | null | undefined): string | null =>
  loai !== "cai_app" || typeof kyBoi !== "string" ? null : kyBoi.trim() ? `Ký bởi ${kyBoi.trim()}` : "Không rõ nguồn gốc";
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
  nguoiBoQua: string | null; may: string | null; /** #1506 */ caiAppDuoc?: boolean };

/** Mọi hàng của một kiểu (Trừ sao trước). */
export const hangCua = (d: DanhSach, kieu: Kieu) => [...d[kieu].tinhPhut, ...d[kieu].khongTinhPhut];

/** «Hôm nay 39 phút» (cả hai nhóm — bàn them-g7g1cel5@v11 bỏ «−N sao») / «Hôm nay chưa dùng». */
export const phuHomNay = (h: Pick<DongDs, "nhom" | "phutHomNay" | "choKhop" | "tuDong">, web?: boolean) =>
  (h.tuDong && NHAN_TU_DONG[h.tuDong] ? `${NHAN_TU_DONG[h.tuDong]} · ` : "")
  + (h.choKhop ? "Chờ máy của con báo app này" : !h.phutHomNay ? `Hôm nay chưa ${web ? "vào" : "dùng"}` : `Hôm nay ${chuPhut(h.phutHomNay)}`);
