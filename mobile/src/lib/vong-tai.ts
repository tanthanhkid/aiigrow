// #1327: vòng quay «kéo để tải lại» (lib/ui › Man vongTai) — không giữ vòng quay tới nguồn chậm nhất của màn.

/** Vòng quay kéo-tải-lại tắt muộn nhất sau chừng này (ms) dù lần tải chưa xong hết — dữ liệu về sau vẫn vẽ lại
 *  (Trang chủ tải 8 nguồn một lượt; nguồn chậm không giữ vòng quay và khoảng hở phía trên dải trời). */
export const VONG_TOI_DA_MS = 1200;

type Hen = (fn: () => void, ms: number) => unknown;
type Huy = (t: never) => void;

/** Chờ lần tải của «kéo để tải lại»: xong (hay lỗi) trước `toiDa` ms thì thôi; quá hạn thì thôi chờ (vòng quay tắt, lần tải vẫn chạy tiếp).
 *  `hen` / `huy` truyền vào được để test không dùng đồng hồ thật. */
export function choVongTai(lan: unknown, toiDa = VONG_TOI_DA_MS, hen: Hen = setTimeout, huy: Huy = clearTimeout as Huy): Promise<void> {
  let t: unknown;
  const het = new Promise<void>((r) => { t = hen(r, toiDa); });
  return Promise.race([Promise.resolve(lan).then(() => undefined, () => undefined), het]).finally(() => huy(t as never));
}
