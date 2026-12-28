// Kho hình việc (#1166, thuộc #1131) — MỘT nguồn cho màn «Chọn hình cho việc» (Bàn bm-thiet-lap-con › them-468cr8si), form «Ba Mẹ tự thêm»,
// Sửa việc và hình việc ở danh sách của Ba Mẹ (hinhNv) lẫn của con (màn gửi hình, chi tiết việc). 55 hình theo 5 nhóm: Học 10 · Năng khiếu 10 · Vận động 10 · Giúp Ba Mẹ 15 · Khác 10.
// Mã (`tasks.hinh`) = nhãn bỏ dấu, nối «_» (vd «Đàn piano» → dan_piano) — kho việc «Một ngày của con» (#1165) dùng chung mã này.
// `ic` = tên icon trong icon.json / icon-net.json (Phosphor 2.1.1, MIT — assets/icon3d/NGUON.md); có bản 3D (icon-3d.ts) thì ô chọn hình hiện 3D.
// File thuần dữ liệu (không import React Native) để test bằng node --test.
import type { TenIcon, MauBt } from "./ui";

export type NhomHinh = "hoc" | "nang_khieu" | "van_dong" | "giup_ba_me" | "khac";
export type HinhViec = { ma: string; nhan: string; nhom: NhomHinh; ic: TenIcon; tu: string };

export const NHOM_HINH_VIEC: { gia: NhomHinh; chu: string; mau: MauBt }[] = [
  { gia: "hoc", chu: "Học", mau: "tim" },
  { gia: "nang_khieu", chu: "Năng khiếu", mau: "xanh" },
  { gia: "van_dong", chu: "Vận động", mau: "cam" },
  { gia: "giup_ba_me", chu: "Giúp Ba Mẹ", mau: "lam" },
  { gia: "khac", chu: "Khác", mau: "xanh" },
];

const h = (nhom: NhomHinh, ma: string, nhan: string, ic: TenIcon, tu = ""): HinhViec => ({ ma, nhan, nhom, ic, tu });

/** Thứ tự = thứ tự trên Bàn. `tu` = từ khoá tìm thêm ngoài nhãn (có dấu, viết thường). */
export const KHO_HINH: HinhViec[] = [
  h("hoc", "sach", "Sách", "sach", "đọc sách truyện"),
  h("hoc", "cay_but", "Cây bút", "but", "viết chữ tập viết"),
  h("hoc", "vo_ghi", "Vở ghi", "vo_ghi", "bài tập về nhà ghi chép"),
  h("hoc", "may_tinh", "Máy tính", "may_bo_tui", "toán tính nhẩm"),
  h("hoc", "chu_abc", "Chữ ABC", "chu_abc", "chữ cái đánh vần"),
  h("hoc", "ngoai_ngu", "Ngoại ngữ", "ngoai_ngu", "tiếng anh english từ vựng"),
  h("hoc", "tu_duy", "Tư duy", "tu_duy", "câu đố logic"),
  h("hoc", "thi_nghiem", "Thí nghiệm", "thi_nghiem", "khoa học"),
  h("hoc", "robot", "Robot", "robot", "aiirob"),
  h("hoc", "lap_trinh", "Lập trình", "lap_trinh", "code máy tính"),
  h("nang_khieu", "dan_piano", "Đàn piano", "dan_piano", "tập đàn organ phím nhạc cụ"),
  h("nang_khieu", "dan_guitar", "Đàn guitar", "dan_guitar", "tập đàn ghi ta ukulele nhạc cụ"),
  h("nang_khieu", "trong", "Trống", "trong", "nhịp nhạc cụ"),
  h("nang_khieu", "hat", "Hát", "hat", "ca hát micro"),
  h("nang_khieu", "nhac", "Nhạc", "nhac", "âm nhạc nghe nhạc"),
  h("nang_khieu", "ve_tranh", "Vẽ tranh", "ve_tranh", "tô màu hội hoạ"),
  h("nang_khieu", "co_ve", "Cọ vẽ", "co_ve", "tô màu vẽ"),
  h("nang_khieu", "thu_cong", "Thủ công", "thu_cong", "cắt dán kéo gấp giấy"),
  h("nang_khieu", "lego", "Lego", "lego", "xếp hình lắp ráp"),
  h("nang_khieu", "may_anh", "Máy ảnh", "camera", "chụp ảnh"),
  h("van_dong", "chay_bo", "Chạy bộ", "chay", "thể dục thể thao"),
  h("van_dong", "boi", "Bơi", "boi", "bơi lội hồ bơi thể thao"),
  h("van_dong", "bong_da", "Bóng đá", "bong_da", "đá bóng banh thể thao"),
  h("van_dong", "bong_ro", "Bóng rổ", "bong_ro", "thể thao"),
  h("van_dong", "da_cau_cau_long", "Đá cầu / cầu lông", "cau_long", "vợt thể thao"),
  h("van_dong", "bong_ban", "Bóng bàn", "bong_ban", "vợt thể thao"),
  h("van_dong", "nhay_day", "Nhảy dây", "nhay_day", "thể dục"),
  h("van_dong", "dap_xe", "Đạp xe", "dap_xe", "xe đạp"),
  h("van_dong", "yoga", "Yoga", "yoga", "thể dục giãn cơ"),
  h("van_dong", "hit_dat_tap_ta", "Hít đất, tập tạ", "ta", "thể dục gym"),
  h("giup_ba_me", "quet_nha", "Quét nhà", "lau", "chổi dọn dẹp"),
  h("giup_ba_me", "lau_nha", "Lau nhà", "binh_xit", "dọn dẹp"),
  h("giup_ba_me", "lau_ban", "Lau bàn", "lap_lanh_sach", "dọn dẹp"),
  h("giup_ba_me", "do_rac", "Đổ rác", "thung_rac", "dọn dẹp"),
  h("giup_ba_me", "may_giat", "Máy giặt", "may_giat", "giặt đồ quần áo"),
  h("giup_ba_me", "phoi_do", "Phơi đồ", "moc_ao", "quần áo giặt"),
  h("giup_ba_me", "gap_quan_ao", "Gấp quần áo", "ao_gap", "xếp đồ"),
  h("giup_ba_me", "rua_chen", "Rửa chén", "chen", "rửa bát dọn bếp"),
  h("giup_ba_me", "nau_com", "Nấu cơm", "noi", "nấu ăn bếp núc"),
  h("giup_ba_me", "nhat_rau", "Nhặt rau", "la", "rau củ bếp núc nấu ăn"),
  h("giup_ba_me", "tuoi_cay", "Tưới cây", "giot_nuoc", "cây cối nước"),
  h("giup_ba_me", "chau_cay", "Chậu cây", "chau_cay", "trồng cây cối"),
  h("giup_ba_me", "cho_thu_cung_an", "Cho thú cưng ăn", "chan_thu", "chó mèo cún thú cưng"),
  h("giup_ba_me", "di_cho", "Đi chợ", "gio_hang", "mua sắm siêu thị"),
  h("giup_ba_me", "cham_ba_me", "Chăm Ba Mẹ", "tay_tim", "đấm lưng bóp vai"),
  h("khac", "danh_rang", "Đánh răng", "rang", "vệ sinh"),
  h("khac", "tam_goi", "Tắm gội", "tam", "tự tắm vệ sinh"),
  h("khac", "day_dung_gio", "Dậy đúng giờ", "bao_thuc", "báo thức buổi sáng"),
  h("khac", "di_ngu", "Đi ngủ", "trang_ngu", "ngủ sớm buổi tối"),
  h("khac", "uong_nuoc", "Uống nước", "ly_nuoc", "nước"),
  h("khac", "soan_cap", "Soạn cặp", "ba_lo", "cặp sách đi học"),
  h("khac", "don_giuong", "Dọn giường", "giuong", "gấp chăn"),
  h("khac", "goi_ong_ba", "Gọi Ông Bà", "goi_dien", "điện thoại hỏi thăm"),
  h("khac", "viet_thiep", "Viết thiệp", "phong_bi", "thư thiệp"),
  h("khac", "yeu_thuong", "Yêu thương", "tim", "ôm hôn"),
];

/** Mã gần nghĩa người khác hay gõ (vd trong issue/bộ việc) → mã trong kho. */
const BI_DANH: Record<string, string> = { nau_an: "nau_com", giat_do: "may_giat", doc_sach: "sach", tap_dan: "dan_piano", the_thao: "bong_da" };

const THEO_MA = new Map(KHO_HINH.map((x) => [x.ma, x]));
/** Mã hình (`tasks.hinh`) → hình trong kho (nhận cả bí danh); không có ⇒ undefined (mã cũ do hang-ngay › HINH lo). */
export const hinhTrongKho = (ma: string | null | undefined): HinhViec | undefined => (ma ? THEO_MA.get(ma) ?? THEO_MA.get(BI_DANH[ma] ?? "") : undefined);
export const mauNhomHinh = (n: NhomHinh): MauBt => NHOM_HINH_VIEC.find((x) => x.gia === n)!.mau;
/** Mã hình CŨ (`tasks.hinh` của bộ nhiệm vụ + 6 ô form cũ) → icon + màu viên — giữ nguyên để việc đã tạo ra hình như trước (chuyển từ hang-ngay, #1166). */
const HINH_CU: Record<string, [TenIcon, MauBt]> = {
  choi: ["lau", "lam"], ban_chai: ["tia", "xanh"], sach: ["sach", "xanh"], cap: ["mu", "tim"], rob: ["game", "tim"], cay: ["tia", "xanh"], bat: ["chen", "lam"],
  ao: ["lau", "lam"], rac: ["lau", "xam"], ban_an: ["chen", "cam"], ban_hoc: ["ban", "lam"], vo: ["but", "tim"], but: ["but", "tim"], the_tu: ["sach", "tim"],
  day: ["chay", "cam"], the_duc: ["chay", "cam"], rau: ["coc", "xanh"], ngu: ["trang_ngu", "tim"],
  // hình chọn ở «Ba Mẹ tự thêm» (thiết kế 6pjz1stu / bwlkjyw5 lưu thẳng tên icon)
  lau: ["lau", "lam"], chay: ["chay", "cam"], tim: ["tim", "do"], camera: ["camera", "lam"],
};
/** Mã hình → [icon, màu viên]: mã cũ trước, rồi mã kho; không biết ⇒ undefined. */
export const hinhMa = (ma: string | null | undefined): [TenIcon, MauBt] | undefined => {
  if (!ma) return undefined;
  const k = hinhTrongKho(ma);
  return HINH_CU[ma] ?? (k ? [k.ic, mauNhomHinh(k.nhom)] : undefined);
};
/** 8 ô hình nhanh ở form «Ba Mẹ tự thêm» và Sửa việc (Bàn them-bwlkjyw5 v21); đủ kho ở «Xem tất cả». */
export const HINH_NHANH = ["sach", "tuoi_cay", "dan_piano", "chay_bo", "rua_chen", "ve_tranh", "danh_rang", "bong_da"];
/** Icon hình việc bên Con: CHỈ mã của kho 55 hình (mã cũ của bộ nhiệm vụ giữ icon theo nhóm như trước); việc tự chấm (tu_dong) giữ icon theo nhóm.
 *  «sach» vừa là mã cũ vừa là mã kho (ô nhanh đầu + mặc định của form, kho việc #1165) ⇒ tính là mã kho: Con thấy quyển sách như Ba Mẹ chọn
 *  (việc danh mục Học cũ đổi «mũ» → «sách», khớp hình Ba Mẹ thấy ở hinhNv).
 *  null ⇒ dùng icon theo nhóm (NHOM_NV). */
export const icHinhViec = (x: { hinh?: string | null; bang_chung?: string }): TenIcon | null =>
  (x.bang_chung === "tu_dong" || (HINH_CU[x.hinh ?? ""] && !THEO_MA.has(x.hinh ?? "")) ? null : hinhTrongKho(x.hinh)?.ic ?? null);


export const boDauHinh = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/\s+/g, " ").trim();
const thuong = (t: string) => t.toLowerCase().normalize("NFC").replace(/\s+/g, " ").trim();
const tuCua = (x: HinhViec) => thuong(`${x.nhan} ${x.tu} ${NHOM_HINH_VIEC.find((n) => n.gia === x.nhom)!.chu}`).split(/[\s,/]+/).filter(Boolean);
const TU_CO_DAU = new Map(KHO_HINH.map((x) => [x.ma, tuCua(x)]));
const TU_KHONG_DAU = new Map(KHO_HINH.map((x) => [x.ma, tuCua(x).map(boDauHinh)]));
/** Lọc kho theo ô tìm + chip nhóm (null = Tất cả). Mỗi chữ gõ phải là đầu một từ của nhãn / từ khoá / tên nhóm;
 *  gõ có dấu thì so có dấu («đàn» không ra «Đánh răng»), gõ không dấu thì so bỏ dấu. */
export function locKhoHinh(tim: string, nhom: NhomHinh | null): HinhViec[] {
  const cac = thuong(tim).split(/[\s,/]+/).filter(Boolean);
  const loc = (chat: boolean) => KHO_HINH.filter((x) => cac.every((c) => {
    const coDau = chat && boDauHinh(c) !== c;
    return (coDau ? TU_CO_DAU : TU_KHONG_DAU).get(x.ma)!.some((t) => t.startsWith(coDau ? c : boDauHinh(c)));
  }));
  // Chọn cách so trên CẢ kho rồi mới lọc chip: «đàn» + chip Khác ⇒ trống, không rơi sang so bỏ dấu ra «Đánh răng».
  const chat = loc(true);
  const ra = chat.length ? chat : loc(false);   // gõ dở / thiếu dấu («đan», «tươi») ⇒ so bỏ dấu
  return nhom ? ra.filter((x) => x.nhom === nhom) : ra;
}
