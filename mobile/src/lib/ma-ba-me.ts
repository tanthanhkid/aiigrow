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
  | { loai: "mo"; token: string; ma: string; luc: string; moLuc: string; phut: number | null; ketThuc?: string }
  | { loai: "khoa_lai"; token: string; luc: string }
  | { loai: "go"; token: string; luc: string };
export type KetQuaBao = "xong" | "bo" | "giu";
const BAO_TOI_DA = 20;

export const themBao = (ds: readonly BaoBaMe[], x: BaoBaMe): BaoBaMe[] => [...ds, x].slice(-BAO_TOI_DA);

/** «Kết thúc phiên» lúc mất mạng: lượt mở chưa báo (của token này) mang mốc kết thúc — máy chủ không bật lại phiên đã xong; rồi báo `khoa-lai`. */
export function ketThucBao(ds: readonly BaoBaMe[], token: string, luc: string): BaoBaMe[] {
  const i = ds.findLastIndex((x) => x.loai === "mo" && x.token === token && !x.ketThuc);
  const moi = ds.map((x, j) => (j === i && x.loai === "mo" ? { ...x, ketThuc: luc } : x));
  return themBao(moi, { loai: "khoa_lai", token, luc });
}

/** Báo lần lượt theo thứ tự làm; `giu` (mất mạng / máy chủ lỗi tạm) ⇒ dừng, giữ phần còn lại cho lượt sau. → phần còn lại. */
export async function guiLanLuot(ds: readonly BaoBaMe[], gui: (x: BaoBaMe) => Promise<KetQuaBao>): Promise<BaoBaMe[]> {
  const con = [...ds];
  while (con.length) {
    if ((await gui(con[0])) === "giu") break;
    con.shift();
  }
  return con;
}

/** HTTP ⇒ xử lý việc chờ: 2xx xong; mất mạng (0) / 408 / 429 / 5xx giữ lại; 4xx khác (401 máy đã gỡ, mã đã dùng, quá hạn báo) bỏ. */
export const ketQuaBao = (status: number): KetQuaBao =>
  status >= 200 && status < 300 ? "xong" : status === 0 || status === 408 || status === 429 || status >= 500 ? "giu" : "bo";
