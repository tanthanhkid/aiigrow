// GET /api/cron/mat-nhip — #1359: mỗi 10 phút (VPS /etc/cron.d/aiigrow, mẫu scripts/vps/aiigrow.cron) quét máy Con im quá ngưỡng của MỌI gia đình
// (lib/tuan-thu.ts › quetMatNhip): đánh dấu «ngoài vòng», ghi cảnh báo + đẩy thông báo về điện thoại Ba Mẹ (máy bị xoá app / tắt AiiGrow).
// Trước đây chỉ quét khi có nhịp của máy khác trong nhà hoặc Ba Mẹ mở màn tuân thủ ⇒ nhà một máy bị xoá app thì không ai được báo.
// Khoá như /api/cron/qua-han: có CRON_SECRET thì bắt buộc «Authorization: Bearer <CRON_SECRET>» (prod thiếu biến ⇒ 503); gọi lặp vô hại
// (mỗi lần mất nhịp chỉ cảnh báo + đẩy một lần — khoá ngoai_vong:<máy>:<nhịp cuối>).
import { timingSafeEqual } from "node:crypto";
import { json, loi, batLoi } from "@/lib/api.ts";
import { bearer } from "@/lib/auth.ts";
import { quetMatNhip } from "@/lib/tuan-thu.ts";

export const dynamic = "force-dynamic";

function dungKhoa(req: Request, khoa: string) {
  const a = Buffer.from(khoa), b = Buffer.from(bearer(req) ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  try {
    const khoa = process.env.CRON_SECRET;
    if (!khoa && process.env.NODE_ENV === "production") return loi("khong_quyen", "Chưa đặt CRON_SECRET", 503);
    if (khoa && !dungKhoa(req, khoa)) return loi("khong_quyen", "Sai khoá cron", 401);
    return json({ ok: true, moi: (await quetMatNhip(null)).length });
  } catch (e) {
    return batLoi(e);
  }
}
