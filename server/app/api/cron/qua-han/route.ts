// GET /api/cron/qua-han — #433 B2: mỗi 30 phút (VPS /etc/cron.d/aiigrow, mẫu scripts/vps/aiigrow.cron) quét lượt nhiệm vụ chờ duyệt của MỌI gia đình:
// nhắc Ba Mẹ lượt chờ quá `nv_nhac_gio`, hết hạn (ghi sự kiện + cảnh báo) hoặc tự duyệt lượt quá `nv_het_han_gio`, đóng lượt dở của việc đã tắt /
// hết hạn (lib/nhiem-vu.ts › quetQuaHan). Trước đây chỉ chạy khi Ba Mẹ mở «Chờ duyệt». Khoá như /api/cron/don-kiem-toan: có CRON_SECRET thì bắt buộc
// «Authorization: Bearer <CRON_SECRET>» (prod thiếu biến ⇒ 503); gọi lặp vô hại (nhắc / hết hạn có khoá một lần mỗi lượt).
import { timingSafeEqual } from "node:crypto";
import { json, loi, batLoi } from "@/lib/api.ts";
import { bearer } from "@/lib/auth.ts";
import { quetQuaHan } from "@/lib/nhiem-vu.ts";
import { traTheLoaiChPlay } from "@/lib/the-loai-ch-play.ts";

export const dynamic = "force-dynamic";

function dungKhoa(req: Request, khoa: string) {
  const a = Buffer.from(khoa), b = Buffer.from(bearer(req) ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function GET(req: Request) {
  try {
    const khoa = process.env.CRON_SECRET;
    // route này ghi (đóng lượt, có thể tự duyệt cộng sao) ⇒ prod thiếu CRON_SECRET thì không mở cho ai gọi
    if (!khoa && process.env.NODE_ENV === "production") return loi("khong_quyen", "Chưa đặt CRON_SECRET", 503);
    if (khoa && !dungKhoa(req, khoa)) return loi("khong_quyen", "Sai khoá cron", 401);
    const kq = await quetQuaHan();
    // #1396: thể loại CH Play còn thiếu / hết hạn (lượt tra sau khi máy gửi danh sách bị lỗi mạng, hết giờ) — tối đa ~25 giây, lỗi không làm hỏng cron
    const chPlay = await traTheLoaiChPlay().catch((e) => { console.error("cron: tra thể loại CH Play lỗi", e); return null; });
    return json({ ok: true, ...kq, chPlay });
  } catch (e) {
    return batLoi(e);
  }
}
