// #1465 Con LÀM kế hoạch: mỗi việc hiện nút gì, câu tổng kết, khi nào tải lại, nói gì sau khi gửi bài. Thuần (không React / Expo) để test.
// Trạng thái và quyền gửi do máy chủ tính (docs/API-KE-HOACH.md › Làm kế hoạch): ở đây chỉ đọc `trangThai`, `tinhTrang`, `guiDuoc`, không tự suy từ giờ máy,
// không dùng luật nút của nhiệm vụ mỗi ngày (khoe-ba-me.ts).
import type { NvTreSao } from "./api-tre";
import { BAI_DONG, daToiRoi, type LoiGui } from "./hang-cho-nop.ts";
import { cauLamLuc, ngayThang, phuViec, TEN_LOAI, thuNgay, type CachKh, type KeHoach, type ViecKh } from "./ke-hoach-con.ts";

const DA_GUI: Record<CachKh, string> = { anh: "Con đã gửi hình", ghi_am: "Con đã gửi bài thu tiếng", van_ban: "Con đã gửi bài viết" };

/** `khoe` là nút bấm được; còn lại chỉ báo trạng thái. */
export type HangViec = { loai: "khoe" | "cho" | "xong" | "lo" | "mo"; chu: string; phu: string; /** lời Ba Mẹ hiện dưới việc */ loi: { chu: string; ai: string } | null };

/** Một việc trong kế hoạch đã duyệt. `choMang`: bài của việc này còn nằm trên máy, chưa tới máy chủ. */
export function hangViec(kh: Pick<KeHoach, "trangThai">, v: ViecKh, choMang = false): HangViec {
  const sao = v.sao ? `${v.soLan > 1 ? "mỗi lần " : ""}+${v.sao} sao` : null, cho = v.luotCho.length;
  const noi = (...x: (string | null | false)[]) => x.filter(Boolean).join(" · ");
  const baiCho = cho > 0 && `Chờ Ba Mẹ xem ${cho} bài`;
  if (choMang) return { loai: "cho", chu: "Chờ có mạng", phu: "Bài còn trong máy, có mạng thì tự gửi", loi: null };
  if (kh.trangThai === "da_duyet") return { loai: "mo", chu: "Chưa tới ngày", phu: noi(phuViec(v), sao), loi: null };
  if (kh.trangThai === "het_han") {
    const phu = `Đã làm ${v.daLam}/${v.soLan} lần · được ${v.saoDuoc} sao`;
    if (v.soLanLo > 0) return { loai: "lo", chu: `Lỡ ${v.soLanLo} lần`, phu: noi(phu, baiCho), loi: null };
    return cho ? { loai: "cho", chu: "Chờ Ba Mẹ xem", phu, loi: null } : { loai: "xong", chu: "Xong", phu, loi: null };
  }
  if (v.guiDuoc) {
    const lam = v.soLan > 1 ? `Đã làm ${v.daLam}/${v.soLan} lần` : "Chưa làm";
    const loi = v.lamLai ? { chu: v.lamLai.loiNhan?.trim() || v.lamLai.lyDo?.trim() || "Con làm lại việc này nhé.", ai: "Ba Mẹ nhờ làm lại" }
      : v.tuChoi ? { chu: v.tuChoi.lyDo?.trim() || "Con làm lại rồi khoe nhé.", ai: "Ba Mẹ chưa nhận bài trước" } : null;
    return { loai: "khoe", chu: "Khoe Ba Mẹ", phu: noi(v.lamLai && v.soLan === 1 ? "Làm lại" : lam, sao, baiCho), loi };
  }
  if (v.tinhTrang === "xong") return { loai: "xong", chu: "Xong", phu: `${v.daLam}/${v.soLan} lần · được ${v.saoDuoc} sao`, loi: null };
  return { loai: "cho", chu: "Chờ Ba Mẹ xem", phu: v.soLan > 1 ? `Đã làm ${v.daLam}/${v.soLan} lần · ${DA_GUI[v.cach].toLowerCase()}` : DA_GUI[v.cach], loi: null };
}

/** Thẻ navy đầu màn; `ti` = phần đã xong (0–1), chưa tới ngày thì không có thanh. */
export function theDau(kh: KeHoach): { to: string; nho: string; ti: number | null } {
  const ti = kh.tongLan ? kh.daLam / kh.tongLan : 0;
  if (kh.trangThai === "da_duyet") return { to: `Còn ${kh.batDauSau} ngày nữa bắt đầu`, nho: `Từ ${thuNgay(kh.tuNgay)}, con mới khoe Ba Mẹ được.`, ti: null };
  if (kh.trangThai === "het_han") return { to: `Con được ${kh.saoDuoc} sao`, nho: "Kế hoạch hết hạn rồi nên không gửi thêm được.", ti };
  return { to: `Còn ${kh.conNgay} ngày`, nho: `Xong ${kh.daLam}/${kh.tongLan} lần · được ${kh.saoDuoc}/${kh.saoToiDa ?? 0} sao`, ti };
}

/** Grow nói gì khi kế hoạch đã hết hạn. */
export function cauKetQua(kh: KeHoach): string {
  if (!kh.daDuyet) return "Kế hoạch này hết hạn khi Ba Mẹ chưa duyệt. Con chọn lại rồi gửi nhé.";
  if (kh.daLam >= kh.tongLan) return `Con làm xong cả ${kh.tongLan} lần. Giỏi lắm!`;
  if (kh.daLam) return `Con làm xong ${kh.daLam}/${kh.tongLan} lần. Giỏi lắm!`;
  return kh.viec.some((v) => v.luotCho.length) ? "Ba Mẹ còn đang xem bài của con." : "Lần này con chưa làm xong việc nào. Mình thử lại nhé!";
}
export const cauLamToi = (kh: KeHoach) => (kh.loai === "ngay" ? cauLamLuc(kh) : `Làm hôm nào cũng được, miễn xong trước hết ${thuNgay(kh.denNgay)}.`);
export const nhanHetHan = (kh: KeHoach) => `Hết hạn ${ngayThang(kh.denNgay)}`;

/** «Kế hoạch đã lập»: đang làm trước, rồi tới đã hết hạn, mới trước. Kế hoạch sắp tới nằm ở tab. */
export const dsDaLap = (ds: KeHoach[]) => {
  const loc = (t: KeHoach["trangThai"]) => ds.filter((x) => x.trangThai === t).sort((a, b) => b.denNgay.localeCompare(a.denNgay));
  return [...loc("dang_lam"), ...loc("het_han")];
};
/** «1 tuần · 3 việc · được 35 sao» */
export function phuDaLap(kh: KeHoach): string {
  const chung = `${TEN_LOAI[kh.loai]} · ${kh.viec.filter((v) => !v.baMeBo).length} việc`;
  return kh.trangThai !== "het_han" ? chung : `${chung} · ${kh.daDuyet ? `được ${kh.saoDuoc} sao` : "chưa được duyệt"}`;
}
export const cauXoa = (kh: KeHoach) => `Xóa rồi thì không chọn lại được. ${kh.saoDuoc > 0 ? `${kh.saoDuoc} sao` : "Sao"} con đã được vẫn còn.`;

// ---------------------------------------------------------------- tải lại khi qua 0 giờ

const CHO_LAU_MS = 5 * 60_000, CHO_LAI_MS = 60_000;
/** Bao lâu nữa thì tải lại để trạng thái tự đổi; null = không có mốc nào phía trước. `bay` là giờ máy, có thể lệch giờ máy chủ ⇒ máy chạy chậm vẫn hỏi
 *  lại ít nhất 5 phút một lần; máy chạy nhanh, tới mốc mà máy chủ chưa đổi thì mỗi phút hỏi lại. */
export function choTaiLai(ds: Pick<KeHoach, "trangThai" | "batDauLuc" | "han">[], bay: number): number | null {
  const con = ds.filter((x) => x.trangThai !== "het_han" && x.trangThai !== "nhap").map((x) => Date.parse(x.trangThai === "da_duyet" ? x.batDauLuc : x.han) - bay).filter(Number.isFinite);
  if (!con.length) return null;
  const gan = Math.min(...con);
  return gan <= 0 ? CHO_LAI_MS : Math.min(gan + 1000, CHO_LAU_MS);
}

// ---------------------------------------------------------------- gửi bài

/** Vì sao con được đưa về màn kế hoạch sau khi gửi bài (`?bao=`). */
export const CAU_BAI = {
  da_gui_bai: "Gửi rồi! Ba Mẹ sẽ xem bài của con.",
  cho_mang: "Mất mạng rồi. Bài của con vẫn còn trong máy, có mạng thì tự gửi nhé.",
  cho_ram: "Mất mạng rồi mà máy chưa lưu được bài. Con đừng tắt app, có mạng thì tự gửi nhé.",
  qua_han: "Kế hoạch đã hết hạn nên không gửi thêm được nữa. Sao con đã được vẫn còn nhé.",
  du_so_lan: "Việc này con đã gửi đủ số lần rồi.",
  chua_toi_ngay: "Chưa tới ngày làm kế hoạch này. Tới ngày con khoe Ba Mẹ nhé.",
  khong_thay: "Việc này không còn trong kế hoạch nữa.",
  bai_dong: "Bài này không gửi được nữa. Con xem lại việc này trong kế hoạch nhé.",
} as const;
export type BaoBai = keyof typeof CAU_BAI;
export const laBaoBai = (x: unknown): x is BaoBai => typeof x === "string" && Object.hasOwn(CAU_BAI, x);

/** Máy chủ trả lỗi khi gửi bài: bài đã tới từ trước (`daToiRoi`) ⇒ coi như gửi xong; lượt đã đóng hay bài không thể gửi được
 *  nữa ⇒ về kế hoạch, nói vì sao; lỗi khác (hình sai, máy chủ bận…) ⇒ null: ở lại màn gửi để con sửa hoặc bấm lại. */
export function baoSauGui(l: LoiGui): BaoBai | null {
  const { ma } = l;
  if (ma === "da_nop") return daToiRoi(l) ? "da_gui_bai" : BAI_DONG;
  return ma === "qua_han" || ma === "du_so_lan" || ma === "chua_toi_ngay" || ma === "khong_thay" || ma === BAI_DONG ? ma : null;
}
/** Lý do bài trong hàng chờ bị từ chối. Mã lạ thì dùng câu của máy chủ, không hiện mã. */
export const cauTuChoiBai = (l: { ma: string; cau: string }) => {
  const b = baoSauGui({ ma: l.ma });
  return b ? CAU_BAI[b] : l.cau.trim() || "Bài này chưa gửi được. Con làm lại rồi khoe nhé.";
};

/** Câu báo còn đúng lúc này không: «gửi rồi» chỉ khi còn bài Ba Mẹ chưa xem, «mất mạng» chỉ khi bài còn trên máy,
 *  «chưa tới ngày» chỉ khi chưa bắt đầu, «đủ số lần» chỉ khi việc đó (`viec`) chưa gửi lại được. */
export function cauBaoBai(bao: unknown, kh: KeHoach, soChoMang: number, viec?: string): string | null {
  if (!laBaoBai(bao)) return null;
  if (bao === "cho_mang" || bao === "cho_ram") return soChoMang ? CAU_BAI[bao] : null;
  if (bao === "chua_toi_ngay" && kh.trangThai !== "da_duyet") return null;
  if (bao === "du_so_lan" && kh.viec.some((v) => v.id === viec && v.guiDuoc)) return null;
  return bao === "da_gui_bai" && !kh.viec.some((v) => v.luotCho.length) ? null : CAU_BAI[bao];
}

/** Màn gửi bài cho một việc của kế hoạch: đúng cách con đã chọn khi lập. */
export const duongGui = (kh: string, viec: string, luot: string) => `/tre/chup/${encodeURIComponent(luot)}?${new URLSearchParams({ kh, viec })}`;

/** Việc của kế hoạch dưới dạng «nhiệm vụ» để dùng lại màn gửi bài (#1460). Lời nhờ làm lại chỉ của đúng lượt `luot`. */
export function viecThanhNv(v: ViecKh, luot: string): NvTreSao {
  const lai = v.lamLai?.luot === luot ? v.lamLai : null;
  return { id: v.taskId ?? v.id, ten: v.ten, mo_ta: "", nhom: "khac", diem: v.sao ?? 0, bang_chung: v.cach, bang_chung_ds: [v.cach], kieu: "thuong", toi_da_ngay: null, toi_da_tuan: null, phut_toi_thieu: 0,
    trang_thai_con: lai ? "can_bo_sung" : "san_sang", luot_dang: luot, hom_nay: 0, dang_cho: 0, loi_nhan: lai?.loiNhan ?? null, ly_do: lai?.lyDo ?? null };
}
