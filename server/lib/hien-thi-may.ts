// #657: MỘT trạng thái hiển thị cho mỗi máy ở mọi màn Ba Mẹ (Máy trong nhà, chi tiết máy, Hồ sơ Con, Màn hình, Cả nhà) và MỘT nguồn số «cần sửa».
// Thứ tự ưu tiên: đang gỡ · đang tắt (máy báo tắt / chưa có nhịp) · mất mạng (im quá ngưỡng, hoặc im > 10 phút hôm nay) · cần sửa (thiếu quyền bảo vệ /
// lệch chuẩn — việc Ba Mẹ làm được) · bảo vệ. Máy mất mạng / tắt KHÔNG phải «cần sửa» (không có gì để sửa trên màn Sửa).
export type HienThiMay = "dang_go" | "tat" | "mat_mang" | "can_sua" | "bao_ve";

export function hienThiMay(x: { trangThai: string; baoVe?: string | null; dangGo?: boolean; matMang?: boolean; coThieu?: boolean }): HienThiMay {
  if (x.dangGo) return "dang_go";
  if (x.trangThai === "tat_may" || x.trangThai === "chua_co_nhip") return "tat";
  if (x.trangThai === "ngoai_vong" || x.matMang) return "mat_mang";
  // #1072: «Chưa bảo vệ» CÓ mục thiếu kèm cách sửa (iPhone/iPad chưa / bị thu hồi quyền Thời gian sử dụng) cũng là việc Ba Mẹ phải sửa;
  // «Chưa bảo vệ» không có việc gì để làm (máy chưa báo quyền) giữ như cũ
  if (x.baoVe === "mot_phan" || x.trangThai === "lech_chuan" || (x.baoVe === "chua" && x.coThieu === true)) return "can_sua";
  return "bao_ve";
}

/** Cảnh báo chỉ để biết (sự việc đã xảy ra / AiiGrow đã tự xử lý / máy mất mạng đã có dòng riêng): không nút «Sửa», không tính vào «cần sửa». */
export const LOAI_CHI_BIET = ["go_may", "may_chuyen_nha", "may_tro_lai", "het_han_nhiem_vu", "lech_gio", "bang_chung_trung", "doi_che_do", "mo_khan_cap", "nhac_duyet",
  "dns_vuot_gio", "may_go_chan_hosts", "may_ngoai_vong", "offline_lau"];
/** Cảnh báo CHƯA đọc, trong 7 ngày, mức chú ý / nghiêm trọng, không thuộc loại chỉ để biết ⇒ Ba Mẹ cần sửa. MỘT hàm cho chuông, Cả nhà và màn Cảnh báo. */
export function canSuaCanhBao(a: { loai: string; muc: string; da_doc: boolean; created_at: Date | string }, now = new Date()): boolean {
  if (a.da_doc || LOAI_CHI_BIET.includes(a.loai)) return false;
  if (now.getTime() - new Date(a.created_at).getTime() > 7 * 86_400_000) return false;
  return a.loai === "quen_pin" || a.loai === "pin_bi_do" || a.muc === "chu_y" || a.muc === "nghiem_trong";
}

/** #1282: máy có ít nhất một bé được dùng (công tắc «Bé được dùng máy này» = bảng nối device_children). Máy không còn bé nào dùng (máy cũ bỏ hết bé)
 *  KHÔNG sinh / hiện thông báo ở đâu cả (Thông báo, chuông, Hôm nay). Một đoạn SQL dùng chung; `d` = bí danh bảng devices trong câu gọi. */
export const sqlMayCoBe = (d = "d") => `exists (select 1 from device_children dcb where dcb.device_id = ${d}.id)`;
/** #1282: bỏ mục gắn với máy không còn bé nào dùng (`khongBe` = id các máy đó). Mục không gắn máy / gắn máy đã gỡ (không có trong tập) giữ nguyên. */
export const boMucMayKhongBe = <T extends { may?: string | null }>(ds: T[], khongBe: ReadonlySet<string>): T[] =>
  khongBe.size ? ds.filter((x) => !x.may || !khongBe.has(x.may)) : ds;
