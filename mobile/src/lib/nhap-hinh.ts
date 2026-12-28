// #1467: bài hình con đang soạn trong app AiiGrow Con (Android, màn con chạy trong WebView). Máy yếu có thể tắt màn lúc camera đang mở ⇒ trang tải lại
// từ đầu; giữ hình + chữ đã có trong localStorage theo lượt làm để quay lại không mất. Chỉ một bài, tối đa một ngày, gửi xong thì xoá.
// Trình duyệt thường và app AiiGrow: không lưu gì. Thuần (không React / Expo) để test.
import type { KhayHinh } from "./anh-bang-chung";
import type { AnhNop } from "./api-tre";
import { laWebViewAndroid } from "./web-view.ts";

export type NhapHinh = { khay: KhayHinh<AnhNop>; chu: string };
export type KhoChu = Pick<Storage, "getItem" | "setItem" | "removeItem">;
const KHOA = "aiig_tre_nhap_hinh";
const HAN_MS = 24 * 3600_000;

/** Kho của WebView Android («; wv)» trong tên trình duyệt); nơi khác ⇒ null. */
export function khoNhapHinh(ten: string | undefined = globalThis.navigator?.userAgent): KhoChu | null {
  if (!laWebViewAndroid(ten)) return null;
  try { return globalThis.localStorage ?? null; } catch { return null; }
}

export function docNhapHinh(kho: KhoChu | null, luot: string, bay: number): NhapHinh | null {
  if (!kho) return null;
  try {
    const o = JSON.parse(kho.getItem(KHOA) ?? "null") as { luot: string; luc: number; ds: AnhNop[]; trong: number | null; chu: string } | null;
    if (!o) return null;
    if (!(bay - o.luc < HAN_MS)) { kho.removeItem(KHOA); return null; }
    if (o.luot !== luot || !Array.isArray(o.ds)) return null;
    return { khay: { ds: o.ds.filter((a) => typeof a?.base64 === "string"), trong: typeof o.trong === "number" ? o.trong : null }, chu: typeof o.chu === "string" ? o.chu : "" };
  } catch { return null; }
}

/** Bài trống ⇒ xoá bản lưu của chính lượt đó. Hết chỗ ⇒ bỏ qua (hình vẫn còn trên màn). */
export function ghiNhapHinh(kho: KhoChu | null, luot: string, b: NhapHinh, bay: number): void {
  if (!kho) return;
  if (!b.khay.ds.length && !b.chu.trim()) { xoaNhapHinh(kho, luot); return; }
  try { kho.setItem(KHOA, JSON.stringify({ luot, luc: bay, ds: b.khay.ds, trong: b.khay.trong, chu: b.chu })); } catch { xoaNhapHinh(kho, luot); }
}

export function xoaNhapHinh(kho: KhoChu | null, luot: string): void {
  try { if (kho && (JSON.parse(kho.getItem(KHOA) ?? "null") as { luot?: string } | null)?.luot === luot) kho.removeItem(KHOA); } catch { /* bỏ qua */ }
}

/** Mở app: bản lưu quá hạn hoặc hỏng thì xoá, dù con không quay lại lượt đó. */
export function donNhapHinh(kho: KhoChu | null, bay: number): void {
  if (!kho) return;
  try {
    const chu = kho.getItem(KHOA);
    if (chu === null) return;
    let luc: unknown;
    try { luc = (JSON.parse(chu) as { luc?: unknown } | null)?.luc; } catch { /* hỏng ⇒ xoá */ }
    if (typeof luc !== "number" || !(bay - luc < HAN_MS)) kho.removeItem(KHOA);
  } catch { /* bỏ qua */ }
}

/** Gộp các lần lưu gần nhau (hình nặng, con gõ từng chữ): `dat` chờ `treMs` rồi ghi bản cuối · `ngay` ghi luôn bản đang chờ · `bo` bỏ bản đang chờ. */
export function hoanGhi<T>(ghi: (b: T) => void, treMs = 500) {
  let cho: { b: T } | null = null;
  let hen: ReturnType<typeof setTimeout> | null = null;
  const tat = () => { if (hen !== null) clearTimeout(hen); hen = null; };
  const ngay = () => { tat(); const c = cho; cho = null; if (c) ghi(c.b); };
  return { dat: (b: T) => { cho = { b }; tat(); hen = setTimeout(ngay, treMs); }, ngay, bo: () => { tat(); cho = null; } };
}
