// #1167: gợi ý dưới ô «Tên việc» của form «Ba Mẹ tự thêm» (lib/tu-them-viec — Giao việc lẫn Lần đầu) lấy từ CÙNG kho việc của màn
// «Một ngày của con» (GET nhiem-vu/kho — server/lib/kho-viec.ts), theo mục đang chọn. Chọn gợi ý ⇒ form điền tên, sao, hình của việc đó. Hàm thuần — node --test.
import type { MucViec } from "./muc-viec.ts";

export type MucKho = "hoc" | "van_dong" | "giup" | "khac";
export type ViecGoiY = { ma: string; muc: MucKho; ten: string; sao: number; hinh: string; xemThem?: boolean };
export const SO_GOI_Y = 6;

const MUC_KHO: Record<MucViec, MucKho> = { hoc: "hoc", van_dong: "van_dong", giup_ba_me: "giup", khac: "khac" };
/** Mục của việc trong kho → chip mục trên form. */
export const mucForm = (m: MucKho): MucViec => (m === "giup" ? "giup_ba_me" : m);

/** Gợi ý theo mục: đã chọn mục ⇒ các việc đầu của mục đó (bỏ kho «Xem thêm»); chưa chọn ⇒ xen lần lượt Học · Vận động · Giúp Ba Mẹ.
 *  Bỏ «Học 1 bài với AiiRob»: việc tự chấm (tu_dong, máy chủ tạo qua kho / danh mục) — tạo qua form tự thêm sẽ thành việc nộp ảnh thường. */
export function goiYTheoMuc(ds: ViecGoiY[], muc: MucViec | null, so = SO_GOI_Y): ViecGoiY[] {
  const chinh = ds.filter((v) => !v.xemThem && !/AiiRob/.test(v.ten));
  if (muc) return chinh.filter((v) => v.muc === MUC_KHO[muc]).slice(0, so);
  const nhom = (["hoc", "van_dong", "giup"] as const).map((m) => chinh.filter((v) => v.muc === m));
  const ra: ViecGoiY[] = [];
  for (let i = 0; ra.length < so && nhom.some((n) => i < n.length); i++) for (const n of nhom) if (n[i] && ra.length < so) ra.push(n[i]);
  return ra;
}
