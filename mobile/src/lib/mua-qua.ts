// #1047: phần mua quà «Ba Mẹ mua» (voucher AiiCafe 20k/50k/100k, sách AiiLab, workshop AiiLab) CHƯA có cổng thanh toán ⇒ tắt trên app Ba Mẹ:
// ẩn nhóm / tab «Ba Mẹ mua», hai màn chi tiết mua (/thiet-lap/qua-mua, /vi/qua-mua — mở thẳng thì về màn quà), dòng «Quỹ phiếu quà AiiCafe».
// Máy chủ tắt cùng lúc (server/lib/mua-qua.ts): thư viện quà không còn nhóm ba_me_mua, voucher không hiện / không đổi được bên Con.
// Làm xong phần thanh toán ⇒ đổi thành true (cùng cờ máy chủ) — code mua giữ nguyên, không xoá.
export const MUA_QUA_BAT: boolean = false;
