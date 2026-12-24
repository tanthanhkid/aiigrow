// #1406: bộ gõ tiếng Việt trong tài khoản Windows của con. Agent bật sẵn mỗi lần con đăng nhập rồi báo qua dong-bo › `status.boGo`:
//   "windows" = bộ gõ có sẵn của Windows đã bật · "roi" = UniKey / EVKey đang chạy · "loi" = không bật được cái nào. Không có trường = agent cũ / chưa biết.
// "loi" ⇒ MỘT cảnh báo mỗi máy kèm cách sửa; báo lại "windows" / "roi" ⇒ cảnh báo tự hết (đã đọc + bỏ khoá, lần sau hỏng lại thì báo mới).
import { q, type Q } from "./db.ts";
import { canhBao } from "./nhat-ky.ts";

export const LOAI_BO_GO = "bo_go_loi";
const khoaBoGo = (mayId: string) => `bo_go_loi:${mayId}`;
export type BoGo = "windows" | "roi" | "loi";

export const docBoGo = (v: unknown): BoGo | null => (v === "windows" || v === "roi" || v === "loi" ? v : null);

export const cauBoGoLoi = (tenMay: string) =>
  `${tenMay}: chưa bật được bộ gõ tiếng Việt trong tài khoản của con. Cách sửa: đăng nhập tài khoản của con, mở Cài đặt (Settings) › Thời gian & ngôn ngữ (Time & language) › Ngôn ngữ (Language), thêm Tiếng Việt`;

/** Gọi sau khi dongBo lưu status, khi giá trị đổi so với lần trước hoặc đang là "loi" (có khoá ⇒ không lặp). */
export async function capNhatCanhBaoBoGo(may: { id: string; family_id: string; name: string; child_id: string | null }, boGo: BoGo, t: Q = q) {
  if (boGo !== "loi") {
    await t(`update alerts set da_doc = true, khoa = null where family_id = $1 and khoa = $2`, [may.family_id, khoaBoGo(may.id)]);
    return;
  }
  await canhBao(may.family_id, LOAI_BO_GO, "chu_y", cauBoGoLoi(may.name), { con: may.child_id, may: may.id, khoa: khoaBoGo(may.id), chiTiet: { mayId: may.id } }, t);
}
