// Hằng dùng chung cho màn Chào (chao.tsx, anh-chao.tsx, anh-chao.web.tsx) — không theo platform.
// bm1-welcome v18 «Welcome video — logo giọt vàng» (#1117): nền kem, thẻ navy bo 30 chứa ảnh động intro ở nửa trên.
/** Nền màn (kem). */
export const KEM_NEN = "#ECE4D9";
/** Nền thẻ navy và ô logo. */
export const NAVY_THE = "#0b1a36";
/** Lề trái/phải của màn; ảnh intro rộng bằng thẻ + 2 lề (Bàn: ảnh 375 đặt lệch -20 trong thẻ 335). */
export const LE_CHAO = 20;
/** Chiều cao khung ảnh trong thẻ. Bàn: khung 330, tiêu đề kéo lên -34 đè dải mờ; ở đây khung 296 và tiêu đề ngay dưới
 * (cùng vị trí trên màn, chữ không đè ảnh — cổng DE-ANH). */
export const CAO_KHUNG = 296;
/** Bề rộng tối đa của cột Chào trên web / máy tính bảng; hai bên là nền kem. */
export const RONG_COT_CHAO = 480;
/** Tệp ảnh gốc 375×666, Bàn đặt lên trên 118 để khung 330 thấy Grow + chậu cây. */
export const ANH_RONG = 375;
export const ANH_CAO = 666;
export const ANH_LEN = 118;
/** Kích thước ảnh theo bề rộng thẻ: rộng = thẻ + 2 lề, giữ tỉ lệ và độ lệch như Bàn. */
export const kichThuocAnh = (rongThe: number) => {
  const w = rongThe + 2 * LE_CHAO;
  return { left: -LE_CHAO, top: (-ANH_LEN * w) / ANH_RONG, width: w, height: (ANH_CAO * w) / ANH_RONG };
};
/** Dải chuyển mép dưới khung ảnh vào nền navy của thẻ. */
export const DAI_MO = `linear-gradient(180deg, rgba(11,26,54,0), ${NAVY_THE})`;
