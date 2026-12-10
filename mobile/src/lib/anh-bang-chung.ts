/** #1158: ảnh bằng chứng của Con — mấy ảnh cần chụp, hàng ảnh đã chụp (tối đa 3), dòng nhắc an toàn. Thuần để test (không React).
 *  Việc «trước và sau» (tên / mô tả có «trước … sau», vd «Lau sàn, chụp trước và sau») cần 2 ảnh; còn lại 1 ảnh. Mỗi lượt gửi tối đa 3 ảnh. */
export const ANH_TOI_DA_LUOT = 3;
export const NHAC_AN_TOAN = "Chụp việc đã làm, đừng chụp mặt hay giấy tờ";

const TRUOC_SAU = /trước\s*(?:và|&|\/|-|–|hoặc)?\s*(?:khi\s+)?sau/iu;

/** Số ảnh cần chụp trước khi sang «Xem lại ảnh»: 2 cho việc trước/sau, 1 cho việc khác. */
export function soAnhCan(nv: { ten?: string | null; mo_ta?: string | null } | null | undefined): number {
  if (!nv) return 1;
  return TRUOC_SAU.test(`${nv.ten ?? ""} ${nv.mo_ta ?? ""}`.normalize("NFC")) ? 2 : 1;   // NFC: chữ gõ kiểu Unicode tổ hợp
}

/** Thêm ảnh vào hàng (đủ 3 thì bỏ qua ảnh mới — không đè ảnh cũ). */
export function themAnh<T>(ds: readonly T[], a: T): T[] {
  return ds.length >= ANH_TOI_DA_LUOT ? [...ds] : [...ds, a];
}

/** Bỏ ảnh ở vị trí i (✕ trên ảnh / «Chụp lại» bỏ ảnh vừa chụp). Vị trí lạ ⇒ giữ nguyên. */
export function boAnh<T>(ds: readonly T[], i: number): T[] {
  return i < 0 || i >= ds.length ? [...ds] : ds.filter((_, k) => k !== i);
}

/** Chữ trên thẻ khung chụp: «Ảnh 1/2 · Dọn giường» — đang chụp ảnh thứ `da + 1` trên tổng `can` (chụp thêm quá số cần ⇒ tổng theo ảnh đang chụp). */
export function tieuKhungChup(da: number, can: number, ten?: string | null): string {
  const so = da + 1;
  const tong = Math.max(can, so);
  return ten ? `Ảnh ${so}/${tong} · ${ten}` : `Ảnh ${so}/${tong}`;
}

/** Đủ ảnh để sang «Xem lại ảnh» chưa. */
export const duAnh = (da: number, can: number) => da >= can;
