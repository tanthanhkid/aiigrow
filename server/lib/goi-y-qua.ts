// #1157: MỘT nguồn cho tên + giá quà gợi ý và MỘT trần giá sao — dùng chung bởi phan-thuong.ts (kiểm quà, mẫu Admin), qua-bang-gia.ts
// (quà mặc định, thư viện) và app (đọc qua GET /api/m/qua/goi-y). Không import gì để hai file trên cùng dùng được (tránh vòng import).

/** Trần giá sao của MỘT quà — máy chủ chặn, app đọc `tranSao` để chặn cùng số (trước: máy chủ 100.000, app 999). 9.999 đủ cho AiiCafe 100k (1.000 sao). */
export const TRAN_SAO_QUA = 9_999;
/** Câu lỗi khi giá sao sai — báo đúng con số trần. */
export const LOI_TRAN_SAO = `Số sao của quà là số nguyên từ 1 đến ${TRAN_SAO_QUA.toLocaleString("vi-VN")}`;

export type GoiYQua = { ma: string; ten: string; loai: "qua" | "dac_quyen"; diem: number; mo_ta?: string; hinh?: string; chi_cuoi_tuan?: boolean };

/** Quà nhà (Ba Mẹ tự trao, không tốn tiền) — mỗi quà MỘT tên ở mọi màn. Thứ tự = thứ tự gợi ý trên màn. */
export const GOI_Y_QUA_NHA: GoiYQua[] = [
  { ma: "bua_toi", ten: "Chọn món bữa tối", loai: "dac_quyen", diem: 50, mo_ta: "Con chọn, Ba Mẹ nấu", hinh: "bua_toi" },
  { ma: "an_kem", ten: "Đi ăn kem", loai: "dac_quyen", diem: 100, mo_ta: "Ba Mẹ trao", hinh: "kem" },
  { ma: "do_choi_nho", ten: "Đồ chơi nhỏ", loai: "qua", diem: 200, mo_ta: "Ba Mẹ chọn mua", hinh: "do_choi" },
  { ma: "xem_phim", ten: "Đi xem phim", loai: "dac_quyen", diem: 300, chi_cuoi_tuan: true, mo_ta: "Chỉ cuối tuần", hinh: "phim" },
  { ma: "game_cung_ba", ten: "Chơi game cùng Ba", loai: "dac_quyen", diem: 150, mo_ta: "1 giờ · cuối tuần", chi_cuoi_tuan: true, hinh: "game" },
  { ma: "thuc_them_30", ten: "Thức thêm 30 phút", loai: "dac_quyen", diem: 100, mo_ta: "Tối thứ 7", hinh: "dong_ho" },
  { ma: "ngu_nuong", ten: "Ngủ nướng Chủ nhật", loai: "dac_quyen", diem: 80, hinh: "ngu" },
];
export const goiY = (ma: string) => GOI_Y_QUA_NHA.find((x) => x.ma === ma)!;

/** Giá sao gợi ý (chip) ở form tạo quà nhà. */
export const SAO_GOI_Y = [50, 100, 200, 300];

/** JSON cho app: GET /api/m/qua/goi-y. */
export const goiYRa = () => ({
  tranSao: TRAN_SAO_QUA, saoGoiY: SAO_GOI_Y,
  ds: GOI_Y_QUA_NHA.map((m) => ({ ma: m.ma, ten: m.ten, sao: m.diem, loai: m.loai, moTa: m.mo_ta ?? null, hinh: m.hinh ?? null, chiCuoiTuan: !!m.chi_cuoi_tuan })),
});
