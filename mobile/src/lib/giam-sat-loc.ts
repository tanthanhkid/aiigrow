// Lọc riêng tư cho lỗi app gửi lên Sentry (cùng luật với server/instrumentation.ts): không tên con, không token, không PIN / mã, không
// tham số đường dẫn. Hàm thuần, không import React Native ⇒ `node --test src/lib/giam-sat-loc.test.ts`.

/** Phần của sự kiện Sentry mà bộ lọc đụng tới. */
export type SuKien = {
  message?: string;
  request?: { url?: string };
  user?: unknown;
  breadcrumbs?: unknown;
  extra?: unknown;
  server_name?: string;
  transaction?: string;
  contexts?: Record<string, Record<string, unknown> | undefined>;
  exception?: { values?: { type?: string; value?: string }[] };
};

/** Bỏ tham số sau ? và #, thay id trong đường dẫn (hồ sơ con, máy, lời xin…) bằng :id. */
export const locDuong = (u: string) => u.split(/[?#]/)[0].replace(/\/[^/]*\d[^/]{5,}(?=\/|$)/g, "/:id");

/** Che chữ có thể là dữ liệu của nhà dùng app trong câu báo lỗi. */
export const locChu = (v: string) => v
  .replace(/https?:\/\/[^\s"'<>)]+/g, locDuong)
  .replace(/Bearer\s+\S+/gi, "Bearer [ẩn]")
  .replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, "[email]")
  .replace(/«[^»]*»/g, "«…»")
  .replace(/[“][^”]*[”]/g, "“…”")
  .replace(/\b[0-9a-f]{16,}\b/gi, "[id]")
  .replace(/\+?\d[\d .-]{7,}\d/g, "[số]")
  .slice(0, 500);

/** beforeSend: sửa tại chỗ rồi trả lại chính sự kiện. */
export function locSuKien<T extends SuKien>(e: T): T {
  delete e.user;
  delete e.extra;
  delete e.server_name;
  e.breadcrumbs = [];
  if (e.request) e.request = e.request.url ? { url: locDuong(e.request.url) } : {};
  if (e.transaction) e.transaction = locDuong(e.transaction);
  if (e.message) e.message = locChu(e.message);
  for (const x of e.exception?.values ?? []) if (x.value) x.value = locChu(x.value);
  // tên máy thường là «iPhone của <tên người>»
  if (e.contexts?.device) delete e.contexts.device.name;
  return e;
}
