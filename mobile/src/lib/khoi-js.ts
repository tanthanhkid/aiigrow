// Bản web tách JS theo màn; bộ nạp của Expo chỉ chờ sự kiện `load` của thẻ <script>. Tệp về rỗng / hỏng vẫn bắn `load` mà không đăng ký module nào
// ⇒ «Requiring unknown module "885"», trắng cả trang tới khi tải lại (#1529). Ở đây: kiểm khối ĐÃ ĐĂNG KÝ module, chưa thì nạp lại
// (đường kèm ?thu= để không lấy bản hỏng trong cache), hết lượt thì báo LoiTaiKhoi cho màn lỗi (lib/man-loi.tsx).

type BoNap = ((duong: string | readonly string[]) => Promise<void>) & { isReady?: (ds: readonly string[]) => boolean };
type DinhNghia = (...thamSo: unknown[]) => unknown;
/** Hai hàm toàn cục của Metro (bản web dựng không tiền tố). */
export type ToanCuc = { __d?: DinhNghia; __loadBundleAsync?: BoNap };

/** Nghỉ trước mỗi lượt nạp lại (ms). Ít lượt: máy chủ đã bỏ bản cũ thì nạp lại cũng không có. */
const NGHI = [300, 1200];

export class LoiTaiKhoi extends Error {
  name = "LoiTaiKhoi";
}

/** Lỗi do thiếu mã của màn (không phải lỗi trong màn) ⇒ phải tải lại trang, dựng lại màn không đủ: React.lazy giữ lỗi cũ. */
export const laLoiKhoi = (e: unknown) => e instanceof Error
  && (e.name === "LoiTaiKhoi" || e.name === "AsyncRequireError" || /^Requiring unknown module/.test(e.message));

/** `srcDangChay`: src của thẻ script đang chạy. `cho`: nghỉ giữa hai lượt (test truyền hàm giả).
 *  `doiSo`: số khối đang nạp đổi (màn chờ). */
export function canhKhoi(g: ToanCuc, srcDangChay: () => string | null | undefined, cho: (ms: number) => Promise<void>, doiSo: (dangNap: number) => void = () => {}) {
  const dGoc = g.__d, napGoc = g.__loadBundleAsync;
  if (!dGoc || !napGoc) return;
  const duongCua = (u: string) => decodeURIComponent(new URL(u, "http://x").pathname);   // tên tệp có [con]: src có thể mã hoá %5B
  const daChay = new Set<string>(), dangNap = new Map<string, Promise<void>>();
  g.__d = (...a) => {
    const src = srcDangChay();
    if (src) daChay.add(duongCua(src));
    return dGoc(...a);
  };
  const nap = async (duong: string) => {
    const khoa = duongCua(duong);
    let loi: unknown;
    for (let lan = 0; lan <= NGHI.length; lan++) {
      if (lan) await cho(NGHI[lan - 1]);
      try { await napGoc(lan ? `${duong}${duong.includes("?") ? "&" : "?"}thu=${lan}` : duong); loi = undefined; } catch (e) { loi = e; }
      if (daChay.has(khoa)) return;
    }
    throw new LoiTaiKhoi(`Không tải được ${khoa}: ${loi instanceof Error ? loi.message : "tệp về nhưng không có module nào"}`);
  };
  const moi: BoNap = (duong) => {
    if (typeof duong !== "string") return napGoc(duong);
    let p = dangNap.get(duong);
    if (!p) {
      p = nap(duong).finally(() => { dangNap.delete(duong); doiSo(dangNap.size); });
      dangNap.set(duong, p);
      doiSo(dangNap.size);
    }
    return p;
  };
  if (napGoc.isReady) moi.isReady = napGoc.isReady;
  g.__loadBundleAsync = moi;
}
