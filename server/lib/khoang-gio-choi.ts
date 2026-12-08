// #1056: khoảng số phút Ba Mẹ đặt cho giờ chơi — MỘT nguồn cho máy chủ (gioi-han-choi.ts kiểm) và app (mobile/src/lib/gioi-han.ts
// KHOANG_NGAY / KHOANG_LUOT; mobile/src/lib/gioi-han.test.ts so hai bên, lệch là test đỏ). File không import gì để app test đọc được.
/** Giới hạn mỗi ngày (ngày thường / T7–CN), phút. */
export const GH_NGAY = { min: 10, max: 720 } as const;
/** Mỗi lượt chơi liền tối đa (= phút nghỉ), phút. */
export const GH_LUOT = { min: 5, max: 240 } as const;
