// #1460 «Khoe Ba Mẹ»: nút của một việc theo trạng thái, màn mở khi bấm, khoá chống gửi hai lần. Thuần (không React / Expo) để test.
import type { NvTreSao } from "./api-tre";

type LoaiNutKhoe = "khoe" | "cho" | "xong" | "vao_hoc";
const CHU: Record<LoaiNutKhoe, string> = { khoe: "Khoe Ba Mẹ", cho: "Chờ Ba Mẹ xem", xong: "Xong", vao_hoc: "Vào học" };

/** Nút của một việc ở danh sách. Chỉ «khoe» và «vao_hoc» bấm được. `dang_cho` đếm bài chờ của MỌI ngày nên không tự nó chặn: bài hôm qua chưa duyệt, hôm nay vẫn khoe tiếp.
 *  - Việc có số lần mỗi ngày (vd 3 lần): còn lượt là «Khoe Ba Mẹ» dù lần trước đang chờ; chỉ chặn khi máy chủ báo hết lượt (du_hom_nay / du_tuan).
 *  - Việc không đặt số lần: hôm nay đã gửi mà còn bài chờ ⇒ «Chờ Ba Mẹ xem»; duyệt xong thì khoe tiếp được. */
export function nutKhoe(x: Pick<NvTreSao, "trang_thai_con" | "dang_cho" | "hom_nay" | "toi_da_ngay" | "bang_chung" | "tu_cham">): { loai: LoaiNutKhoe; chu: string } {
  const loai: LoaiNutKhoe = x.trang_thai_con === "can_bo_sung" ? "khoe"
    : x.trang_thai_con === "du_hom_nay" || x.trang_thai_con === "du_tuan" || x.trang_thai_con === "da_xong" ? (x.dang_cho > 0 ? "cho" : "xong")
    : x.trang_thai_con === "san_sang" && !x.toi_da_ngay && x.hom_nay > 0 && x.dang_cho > 0 ? "cho"
    : x.tu_cham || x.bang_chung === "tu_dong" ? "vao_hoc" : "khoe";
  return { loai, chu: CHU[loai] };
}

/** Màn mở khi bấm «Khoe Ba Mẹ» với lượt `luot`: việc có phút tối thiểu ⇒ màn Đang làm (đủ phút mới gửi được); Ba Mẹ nhờ làm lại ⇒ máy chủ không tính
 *  phút nữa, vào thẳng màn gửi. */
export function duongKhoe(x: Pick<NvTreSao, "id" | "trang_thai_con" | "phut_toi_thieu">, luot: string): string {
  const dongHo = x.phut_toi_thieu > 0 && x.trang_thai_con !== "can_bo_sung";
  return `/tre/${dongHo ? "dang" : "chup"}/${luot}?nv=${x.id}`;
}

/** Khoá nút gửi: đang gửi hoặc đã gửi xong thì lần bấm sau bị bỏ qua; gửi lỗi thì mở khoá để bấm lại. `gui` trả true khi đã gửi / đã xếp hàng. */
export function taoKhoaGui() {
  let ban = false;
  return async (gui: () => Promise<boolean>): Promise<boolean> => {
    if (ban) return false;
    ban = true;
    let xong = false;
    try { xong = await gui(); } finally { if (!xong) ban = false; }
    return xong;
  };
}
