// Hằng dùng chung cho màn Chào (chao.tsx, anh-chao.tsx, anh-chao.web.tsx) — không theo platform.
// bm1-welcome v18 «Welcome video — logo giọt vàng» (#1117): nền kem, thẻ navy bo 30 chứa ảnh động intro ở nửa trên.
/** Nền màn (kem). */
export const KEM_NEN = "#ECE4D9";
/** Nền thẻ navy và ô logo. */
export const NAVY_THE = "#0b1a36";
/** Lề trái/phải của màn; ảnh intro rộng bằng thẻ + 2 lề (Bàn: ảnh 375 đặt lệch -20 trong thẻ 335). */
export const LE_CHAO = 20;
/** Chiều cao khung ảnh ở khổ 375 (thẻ 335). Bàn: khung 330, tiêu đề kéo lên -34 đè dải mờ; ở đây khung 296 và tiêu đề ngay dưới
 * (cùng vị trí trên màn, chữ không đè ảnh — cổng DE-ANH). */
export const CAO_KHUNG = 296;
/** Bề rộng tối đa của cột Chào trên web / máy tính bảng; hai bên là nền kem. */
export const RONG_COT_CHAO = 480;
/** Tệp ảnh gốc 375×666, Bàn đặt lên trên 118 để khung 330 thấy Grow + chậu cây. */
export const ANH_RONG = 375;
export const ANH_CAO = 666;
export const ANH_LEN = 118;
/** Khung ảnh rộng bằng thẻ + 2 lề (tràn hai bên, thẻ cắt), cao tỉ lệ theo bề rộng ⇒ mọi khổ màn thấy cùng một phần ảnh như Bàn; không cần đo. */
export const KHUNG_TI_LE = ANH_RONG / CAO_KHUNG;
export const ANH_TI_LE = ANH_RONG / ANH_CAO;
/** Ảnh lệch lên ANH_LEN/CAO_KHUNG chiều cao khung (top % tính theo chiều cao khung). */
export const ANH_TOP = `${(-100 * ANH_LEN) / CAO_KHUNG}%`;
/** Dải chuyển mép dưới khung ảnh vào nền navy của thẻ. */
export const DAI_MO = `linear-gradient(180deg, rgba(11,26,54,0), ${NAVY_THE})`;
