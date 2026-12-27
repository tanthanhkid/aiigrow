/** Năm sinh chọn được trên bánh xe (cũ → mới): bé 3–18 tuổi, cùng luật máy chủ (server/lib/khoang-nam-sinh.ts) — nam-sinh.test.ts so hai bên. */
export const namChonDuoc = (namNay: number) => Array.from({ length: 16 }, (_, k) => String(namNay - 18 + k));
