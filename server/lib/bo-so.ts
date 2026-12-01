// #903: BỘ SỐ «sao / phút» của một Con — MỘT nguồn ở máy chủ. Mọi phản hồi có số sao / phút chơi đều mang khoá `so` (BoSo) dựng TẠI ĐÂY từ
// quyHomNay (sổ sao `points` + giới hạn giờ chơi lúc `now`, ngày theo múi giờ gia đình); công thức nằm ở lib/quy-doi-sao.ts › tinhBoSo.
// Bảng nơi phát `so` (test bất biến lib/bo-so.test.ts gọi đủ và so từng đôi):
//   Ba Mẹ   GET gia-dinh › con[] · con/:id · con/:id/vi · con/:id/vi-sao · con/:id/quy · con/:id/gio-choi · con/:id/hom-nay (và .choi) ·
//           may/:id/con › ds[] · yeu-cau/:id · POST cho-vay / tang-sao / hoan-tac (kết quả)
//   Con     kid/sao · kid/quy · kid/nha · kid/toi · kid/cua-hang · device/hoc-vien/tong-quan
//   Máy     Policy dong-bo › sao.so (Windows / Android / iOS / Mac) · chon-con › ds[]
// Trường cũ (soDu, sao, phutCon, conPhut, phutChoiHomNay…) GIỮ cho app / agent đã phát; app mới chỉ đọc `so`.
import { q, type Q } from "./db.ts";
import { tinhBoSo, type BoSo } from "./quy-doi-sao.ts";

export type { BoSo };

/** Phần của `Quy` (quy-gio › quyHomNay) mà bộ số cần. */
type QuySo = { soSao: { phutCon: number; no: number }; phutTruHomNay: number;
  gioiHan: { apDung: boolean; phutToiDa: number | null; conNgay: number | null; conLuot: number | null; ngayPhut: number | null; lyDoKhoa: string | null; nghiDenGio: string | null } };

/** Bộ số từ một `Quy` đã tính (không đọc DB thêm). */
export const boSoTuQuy = (qy: QuySo): BoSo => tinhBoSo({ tong: qy.soSao.phutCon, no: qy.soSao.no, daChoi: qy.phutTruHomNay, gioiHan: qy.gioiHan });

/** Bộ số của Con lúc `now` — dùng ở nơi chưa có sẵn `Quy`. `t` = giao dịch đang mở (số sau khi ghi). */
export async function boSoCon(con: string, now = new Date(), t: Q = q): Promise<BoSo> {
  const { quyHomNay } = await import("./quy-gio.ts");   // nạp lười: quy-gio → so-sao → … → bo-so là vòng import
  // không dựng được `Quy` (cấu hình giới hạn / lịch của Con hỏng) ⇒ lùi về bộ số chỉ từ sổ sao: `so` là số để hiển thị, không được làm hỏng
  // giao dịch cho vay / tặng sao hay cả danh sách chọn bé
  return quyHomNay(con, now, t).then(boSoTuQuy, () => boSoKhongGioiHan(con, t));
}

/** Lùi khi không dựng được `Quy` (cấu hình giới hạn của Con hỏng…): bộ số chỉ từ sổ sao, coi như không giới hạn, đã chơi 0 — để một bé lỗi
 *  không làm hỏng cả danh sách (may/:id/con). Chỉ dùng trong `.catch`. */
export async function boSoKhongGioiHan(con: string, t: Q = q): Promise<BoSo> {
  const r = (await t<{ s: number; n: number }>(
    `select coalesce(sum(delta), 0)::int as s, coalesce(sum(delta) filter (where loai in ('vay', 'tra_no')), 0)::int as n from points where child_id = $1`, [con]))[0];
  return tinhBoSo({ tong: r.s, no: r.n, daChoi: 0, gioiHan: null });
}
