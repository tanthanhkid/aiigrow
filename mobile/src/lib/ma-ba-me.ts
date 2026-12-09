// #1091 «Mở máy cho Ba Mẹ» trên điện thoại — logic thuần (test bằng node --test, không kéo RN).
/** Trần thời lượng Ba Mẹ đặt — khớp máy chủ (server/lib/pin-be.ts › PHUT_BA_ME_TOI_DA). */
export const PHUT_BA_ME_TOI_DA = 720;
/** Ô «Đặt thời lượng» ⇒ số phút hợp lệ (1–720) hoặc null. */
export function phutBaMe(chu: string): number | null {
  if (!/^\d{1,4}$/.test(chu.trim())) return null;
  const n = Number(chu.trim());
  return n >= 1 && n <= PHUT_BA_ME_TOI_DA ? n : null;
}

// ---------------------------------------------------------------- #1096 iPhone mất mạng: máy tự kiểm mã, có mạng lại báo máy chủ
/** Kết quả máy tự kiểm mã (module khiên `kiemMaBaMeOffline`) ⇒ lỗi hiện như lỗi máy chủ (cùng mã + câu); `null` = mã đúng. */
export function loiMaOffline(r: { kq: string; conLan?: number; choGiay?: number }): { ma: string; cau: string; choGiay?: number } | null {
  const tamKhoa = { ma: "ma_tam_khoa", cau: "Nhập sai mã nhiều lần — đợi một lúc rồi thử lại", choGiay: r.choGiay ?? 600 };
  switch (r.kq) {
    case "dung": return null;
    case "sai": return r.conLan === 0 ? tamKhoa : { ma: "ma_sai", cau: `Mã chưa đúng · còn ${r.conLan ?? 0} lần thử` };
    case "choThuLai": return tamKhoa;
    case "daDung": return { ma: "ma_da_dung", cau: "Mã này đã dùng rồi — mở app Ba Mẹ lấy mã mới" };
    case "chuaCoBiMat": return { ma: "chua_co_bi_mat", cau: "Máy chưa nhận được mã của Ba Mẹ. Cần nối mạng một lần đã nhé." };
    default: return { ma: "mat_mang", cau: "Mất kết nối mạng — kiểm tra Wi‑Fi rồi thử lại nhé." };
  }
}

/** Việc làm lúc mất mạng chờ báo máy chủ — mỗi việc mang token máy lúc làm (gỡ máy xong token đã xoá trên máy). */
export type BaoBaMe =
  | { id: string; loai: "mo"; token: string; ma: string; luc: string; moLuc: string; phut: number | null; ketThuc?: string }
  | { id: string; loai: "go"; token: string; ma: string; luc: string };
export type KetQuaBao = "xong" | "bo" | "giu";
const BAO_TOI_DA = 20;

export const themBao = (ds: readonly BaoBaMe[], x: BaoBaMe): BaoBaMe[] => [...ds, x].slice(-BAO_TOI_DA);

/** «Kết thúc phiên» (mất mạng hoặc có mạng lại): mọi lượt mở chưa báo của token này mang mốc kết thúc — máy chủ không bật lại phiên đã xong.
 *  (`khoa-lai` lúc mất mạng do hàng chờ native phát lại — ConCore BaMeOffline.ketThucBaMeOffline.) */
export const ketThucBao = (ds: readonly BaoBaMe[], token: string, luc: string): BaoBaMe[] =>
  ds.map((x) => (x.loai === "mo" && x.token === token && !x.ketThuc ? { ...x, ketThuc: luc } : x));

/** Bỏ đúng việc vừa báo xong (theo id — ketThucBao thay bản ghi) — giữ việc thêm vào trong lúc đang báo. */
export const boViec = (ds: readonly BaoBaMe[], x: BaoBaMe): BaoBaMe[] => ds.filter((y) => y.id !== x.id);

/** HTTP ⇒ xử lý việc chờ: 2xx xong; mất mạng (0) / 408 / 429 / 5xx giữ lại; 409 `ma_da_dung` = đã báo rồi (lần trước mất trả lời) ⇒ xong;
 *  4xx khác (401 máy đã gỡ / mã sai, quá hạn báo) bỏ — máy chủ từ chối. */
export const ketQuaBao = (status: number): KetQuaBao =>
  (status >= 200 && status < 300) || status === 409 ? "xong" : status === 0 || status === 408 || status === 429 || status >= 500 ? "giu" : "bo";
