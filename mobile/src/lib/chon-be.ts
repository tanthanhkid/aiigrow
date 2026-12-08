// #1054: bé đang chọn ở ba tab Việc & quà · App & web · Báo cáo — MỘT giá trị dùng chung, nhớ qua tải lại trang (web: localStorage;
// native không có localStorage ⇒ chỉ nhớ trong phiên). Thuần (không React) để test; hook ở be-dang-chon.ts.
const KHOA = "aiigrow.be-dang-chon";
let dang: string | null | undefined;   // undefined = chưa đọc kho
const ngheDs = new Set<() => void>();

export const docBeDangChon = (): string | null => {
  if (dang === undefined) {
    try { dang = globalThis.localStorage?.getItem(KHOA) ?? null; } catch { dang = null; }
  }
  return dang;
};
export function datBeDangChon(id: string) {
  if (docBeDangChon() === id) return;
  dang = id;
  try { globalThis.localStorage?.setItem(KHOA, id); } catch { /* đầy bộ nhớ / bị chặn: giữ trong RAM */ }
  ngheDs.forEach((f) => f());
}
export const ngheBeDangChon = (f: () => void) => { ngheDs.add(f); return () => { ngheDs.delete(f); }; };

/** Bé hiện ra: ?con= chưa áp (mở từ màn của một bé) > bé đã lưu > bé đầu. Bé không còn trong nhà (đã xoá) ⇒ bỏ qua. */
export function chonBe(ds: readonly { id: string }[] | undefined, vao: string | undefined, luu: string | null): string | null {
  if (!ds?.length) return null;
  const co = (id?: string | null) => !!id && ds.some((c) => c.id === id);
  return co(vao) ? vao! : co(luu) ? luu! : ds[0].id;
}
