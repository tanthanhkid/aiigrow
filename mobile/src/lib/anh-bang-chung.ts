/** Hình bằng chứng của Con (#1158, #1460) — cần mấy hình, khay hình (tối đa 3, chụp và chọn từ thư viện trộn được), câu báo còn thiếu, mức nén.
 *  Thuần để test (không React / Expo). Việc «trước và sau» (tên / mô tả có «trước … sau», vd «Lau sàn, chụp trước và sau») cần 2 hình; còn lại 1 hình. */
export const ANH_TOI_DA_LUOT = 3;
export const NHAC_AN_TOAN = "Con đừng chụp mặt hay giấy tờ nhé.";

const TRUOC_SAU = /trước\s*(?:và|&|\/|-|–|hoặc)?\s*(?:khi\s+)?sau/iu;

/** Số hình tối thiểu để gửi được: 2 cho việc trước/sau, 1 cho việc khác. */
export function soAnhCan(nv: { ten?: string | null; mo_ta?: string | null } | null | undefined): number {
  if (!nv) return 1;
  return TRUOC_SAU.test(`${nv.ten ?? ""} ${nv.mo_ta ?? ""}`.normalize("NFC")) ? 2 : 1;   // NFC: chữ gõ kiểu Unicode tổ hợp
}

/** Khay hình: `ds` theo thứ tự gửi; `trong` = ô vừa bỏ của việc trước/sau — hình thêm kế tiếp lấp đúng ô đó để giữ thứ tự trước → sau. */
export type KhayHinh<T> = { ds: T[]; trong: number | null };
export const khayRong = <T>(): KhayHinh<T> => ({ ds: [], trong: null });

/** Còn thêm được mấy hình. */
export const conCho = (da: number) => Math.max(0, ANH_TOI_DA_LUOT - da);

/** Thêm một hoặc nhiều hình: chỉ nhận đủ số ô còn trống (lấy các hình đầu), không đè hình cũ. */
export function themHinh<T>(k: KhayHinh<T>, moi: readonly T[]): KhayHinh<T> {
  const nhan = moi.slice(0, conCho(k.ds.length));
  if (!nhan.length) return k;
  const o = k.trong !== null && k.trong < k.ds.length ? k.trong : k.ds.length;
  return { ds: [...k.ds.slice(0, o), ...nhan, ...k.ds.slice(o)], trong: null };
}

/** Dấu × bỏ đúng hình ở vị trí i. `giuCho` (việc trước/sau): nhớ ô vừa bỏ. Vị trí lạ ⇒ giữ nguyên. */
export function boHinh<T>(k: KhayHinh<T>, i: number, giuCho = false): KhayHinh<T> {
  if (i < 0 || i >= k.ds.length) return k;
  const ds = k.ds.filter((_, n) => n !== i);
  return { ds, trong: giuCho && i < ds.length ? i : null };
}

/** Đủ hình để gửi chưa. */
export const duAnh = (da: number, can: number) => da >= can;

/** Câu trên nút gửi khi còn thiếu hình; null = đủ. */
export function cauThieu(da: number, can: number): string | null {
  if (duAnh(da, can)) return null;
  return can > 1 ? `Việc này cần ${can} hình trước và sau. Con thêm ${can - da} hình nữa nhé.` : "Con thêm ít nhất 1 hình rồi mới gửi được.";
}

/** Nén lần lượt từng nguồn (không song song: hình 12 MB giải mã tốn bộ nhớ) tới khi hết ô trống. Hình không mở được ⇒ đếm `hong`; ra đúng tệp đã có trong
 *  khay hoặc vừa nhận ⇒ đếm `trung`, không chiếm ô; hết ô ⇒ phần còn lại đếm `bo`. `daCo` = tệp (base64) đang có trong khay. */
export async function nhanHinh<T>(ds: readonly T[], daCo: readonly string[], nen: (x: T) => Promise<string>) {
  const moi: string[] = [];
  let hong = 0, trung = 0, i = 0;
  for (; i < ds.length && conCho(daCo.length + moi.length); i++) {
    let b64: string;
    try { b64 = await nen(ds[i]); } catch { hong++; continue; }
    if (daCo.includes(b64) || moi.includes(b64)) trung++; else moi.push(b64);
  }
  return { moi, hong, trung, bo: ds.length - i };
}

/** Câu sau khi lấy hình: hình không mở được / đã có trong bài / chọn quá số ô trống; null = không cần báo. `nhan` = số hình đã thêm, `bo` = số hình thừa. */
export function cauSauKhiLay(o: { nhan: number; hong: number; trung: number; bo: number }): { chu: string; loi: boolean } | null {
  if (o.hong) return { chu: o.nhan ? `Có ${o.hong} hình chưa mở được. Con chọn hình khác nhé.` : "Hình này chưa mở được. Con chọn hình khác nhé.", loi: true };
  if (o.trung) return { chu: "Hình này con đã chọn rồi. Con chọn hình khác nhé.", loi: true };
  if (o.bo) return { chu: `Mỗi lần gửi nhiều nhất ${ANH_TOI_DA_LUOT} hình nên chỉ thêm ${o.nhan} hình.`, loi: false };
  return null;
}

// ---------------------------------------------------------------- nén
/** Mỗi hình gửi lên ≤ 300 KB (máy chủ nhận ≤ 400 KB). */
export const HINH_TOI_DA_BYTE = 300 * 1024;
/** Thử lần lượt [cạnh dài, chất lượng JPEG] tới khi đủ nhẹ. Cố định ⇒ cùng một hình luôn ra cùng một tệp, máy chủ nhận ra hình đã gửi (nghi_trung). */
export const MUC_NEN: readonly (readonly [number, number])[] = [[1280, 0.72], [1280, 0.6], [1280, 0.45], [1280, 0.32], [1280, 0.2], [960, 0.3], [640, 0.3]];

export const byteCua = (b64: string) => Math.floor((b64.length * 3) / 4) - (b64.endsWith("==") ? 2 : b64.endsWith("=") ? 1 : 0);
export const duNhe = (b64: string) => b64.length > 0 && byteCua(b64) <= HINH_TOI_DA_BYTE;

/** Cạnh cần thu để cạnh dài ≤ `canh` (giữ tỉ lệ); null = đã đủ nhỏ hoặc chưa biết cỡ. */
export function thuNho(rong: number, cao: number, canh: number): { width: number } | { height: number } | null {
  if (Math.max(rong, cao) <= canh) return null;
  return rong >= cao ? { width: canh } : { height: canh };
}
