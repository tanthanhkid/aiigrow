// Đẩy lỗi hệ thống lên Sentry (instrumentation.ts khởi tạo). Không có SENTRY_DSN ⇒ không làm gì, không nạp thư viện (test chạy nhẹ).
import { after } from "next/server";

export const baoLoiHeThong = (e: unknown) => guiSentry((S) => S.captureException(e));

/** Sự kiện có cấu trúc cần người xem (không phải ngoại lệ). `du` KHÔNG được chứa tên, SĐT, email, token. `nhom`: gộp vào một issue Sentry. */
export const baoSuKien = (ten: string, nhom: string, du: Record<string, unknown>) =>
  guiSentry((S) => S.captureMessage(ten, { level: "error", fingerprint: [nhom], extra: du }));

function guiSentry(lam: (s: typeof import("@sentry/nextjs")) => unknown) {
  if (!process.env.SENTRY_DSN) return;
  const gui = async () => {
    const Sentry = await import("@sentry/nextjs");
    lam(Sentry);
    await Sentry.flush(2000);
  };
  // after() giữ tiến trình sống tới khi gửi xong; ngoài request (script) thì gửi thẳng
  try { after(gui); } catch { void gui().catch(() => {}); }
}
