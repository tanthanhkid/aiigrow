// #1047: phần mua quà «Ba Mẹ mua» (voucher AiiCafe 20k/50k/100k, sách AiiLab, workshop AiiLab) CHƯA có cổng thanh toán ⇒ tắt (mặc định).
// Tắt thì: thư viện quà không còn nhóm ba_me_mua (không thêm được), quà mặc định không gieo voucher, quà loai «voucher» đã có trong kho
// không hiện ở danh sách quà Ba Mẹ / cửa hàng Con và Con không đổi được (dữ liệu giữ nguyên — bật lại là hiện lại), Ba Mẹ không tạo voucher mới.
// Làm xong phần thanh toán ⇒ bật bằng biến môi trường MUA_QUA_BAT=1 (cùng cờ app: mobile/src/lib/mua-qua.ts). Code mua giữ nguyên.
// Test chạy với MUA_QUA_BAT=1 (lib/test-fixtures/next-esm.mjs) để giữ phủ đường mua; test #1047 tắt bằng datMuaQua(false).
let bat = process.env.MUA_QUA_BAT === "1";

export const muaQuaBat = () => bat;

/** Chỉ cho test: đổi cờ trong tiến trình. */
export function datMuaQua(v: boolean) { bat = v; }

/** Quà này bị ẩn vì đang tắt mua quà (voucher AiiGrow bán). */
export const anViTatMua = (x: { loai: string }) => !bat && x.loai === "voucher";
