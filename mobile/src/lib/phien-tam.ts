// #1076: phiên Ba Mẹ trên máy của Con (máy có token thiết bị `may`) chỉ là phiên TẠM. Luật thuần (không import React Native ⇒ chạy thẳng
// `node --test src/lib/phien-tam.test.ts`); phần gắn vào app ở lib/phien.tsx (hẹn giờ, AppState, mở app) và app/index.tsx (cửa vào).
//  - Mở app (app native mở nguội / tải lại trang web) mà còn token Ba Mẹ cạnh token máy ⇒ bỏ phiên Ba Mẹ (đăng xuất, huỷ push) rồi vào /tre.
//  - Đang dùng: tự thoát sau 15 phút kể từ lúc đăng nhập, hoặc khi rời app (nền) từ 30 giây trở lên.
//  - Push Ba Mẹ không đăng ký trên máy có token máy.

/** Phiên tạm dài nhất kể từ lúc Ba Mẹ đăng nhập trên máy của con. */
export const HAN_PHIEN_TAM_MS = 15 * 60_000;
/** Rời app (nền) lâu hơn ngần này ⇒ hết phiên tạm. Không thoát ngay khi vừa rời: chọn ảnh / mở trình duyệt cũng đưa app xuống nền một lúc. */
export const ROI_APP_TOI_DA_MS = 30_000;

/** Phiên Ba Mẹ đang mở trên máy có token máy (máy của con) ⇒ phiên tạm. */
export const laPhienTam = (coPhienBaMe: boolean, coTokenMay: boolean) => coPhienBaMe && coTokenMay;

/** Mở app: token Ba Mẹ còn sót cạnh token máy là phiên tạm của lần trước ⇒ phải bỏ trước khi vào. */
export const boPhienKhiMo = (coTokenBaMe: boolean, coTokenMay: boolean) => coTokenBaMe && coTokenMay;

/** Phiên tạm bắt đầu lúc `batDau` đã hết chưa (lúc `bayGio`; `roiLuc` = lúc app xuống nền, null khi đang mở). Mốc giờ truyền vào, không đọc đồng hồ. */
export function phienTamHet(batDau: number, bayGio: number, roiLuc: number | null): boolean {
  if (bayGio - batDau >= HAN_PHIEN_TAM_MS) return true;
  return roiLuc !== null && bayGio - roiLuc >= ROI_APP_TOI_DA_MS;
}

/** Cửa vào `/`: null = còn đang nạp. Máy có token máy ⇒ /tre (phiên Ba Mẹ sót đã bị bỏ lúc mở app, nên `co` ở đây chỉ còn là phiên tạm
 * vừa đăng nhập — các màn quay về «/» khi đang trong phiên tạm vẫn ở app Ba Mẹ). */
export function duongVao(o: { san: boolean; co: boolean; tokenMay: boolean; mayCon: boolean | null }): "/hom-nay" | "/tre" | "chao" | null {
  if (!o.san) return null;
  if (o.co) return "/hom-nay";
  if (o.tokenMay) return "/tre";
  if (o.mayCon === null) return null;
  return o.mayCon ? "/tre" : "chao";
}
