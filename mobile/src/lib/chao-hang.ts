// Hằng dùng chung cho màn Chào (chao.tsx, splash.tsx, anh-chao.tsx, anh-chao.web.tsx) — không theo platform.
// bm1-welcome v18 «Welcome video — logo giọt vàng» (#1117, cân lại #1125): nền kem, thẻ navy bo 30 chứa ảnh động intro ở nửa trên. Splash them-9x9mlv6a (#1125).
/** Nền màn (kem). */
export const KEM_NEN = "#ECE4D9";
/** Nền thẻ navy và ô logo. */
export const NAVY_THE = "#0b1a36";
/** Lề trái/phải của màn. */
export const LE_CHAO = 20;
/** Chiều cao khung ảnh ở thẻ rộng 335 (khổ 375). Bàn: khung 330, tiêu đề kéo lên -34 đè dải mờ; ở đây khung 296 và tiêu đề ngay dưới
 * (cùng vị trí trên màn, chữ không đè ảnh — cổng DE-ANH). */
export const CAO_KHUNG = 296;
/** Bề rộng tối đa của cột Chào trên web / máy tính bảng; hai bên là nền kem. */
export const RONG_COT_CHAO = 480;
/** #1125 (Bàn sửa 10/12 `.khung .vd{left:0;width:335px;height:595px;top:-100px}`): ảnh rộng ĐÚNG bằng thẻ 335 (không tràn hai bên ⇒ tay Grow không bị cắt
 * mép phải), cao 595 (tệp gốc 375×666 thu theo tỉ lệ), lệch lên 100. */
export const THE_RONG = 335;
export const ANH_CAO = 595;
export const ANH_LEN = 100;
/** Khung ảnh rộng bằng thẻ, cao tỉ lệ theo bề rộng ⇒ mọi khổ màn thấy cùng một phần ảnh như Bàn; không cần đo. */
export const KHUNG_TI_LE = THE_RONG / CAO_KHUNG;
export const ANH_TI_LE = THE_RONG / ANH_CAO;
/** Ảnh lệch lên ANH_LEN/CAO_KHUNG chiều cao khung (top % tính theo chiều cao khung). */
export const ANH_TOP = `${(-100 * ANH_LEN) / CAO_KHUNG}%`;
/** Dải chuyển mép dưới khung ảnh vào nền navy của thẻ. */
export const DAI_MO = `linear-gradient(180deg, rgba(11,26,54,0), ${NAVY_THE})`;
/** Splash (them-9x9mlv6a, #1125): thẻ navy 264×330 bo 40; ảnh intro phóng 1,09 (409×726) đặt lệch (-84, -120) để Grow + chậu cây + giọt vàng đầy thẻ như Bàn. */
export const SPLASH = { rong: 264, cao: 330, bo: 40, anhRong: 409, anhCao: 726, anhTrai: -84, anhLen: -120 } as const;
