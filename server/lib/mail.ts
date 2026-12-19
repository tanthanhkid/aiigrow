// Gửi email qua Resend HTTP API (https://resend.com/docs/api-reference/emails/send-email) — fetch thẳng, không SDK.
// Cấu hình qua env: RESEND_API_KEY (khoá gửi), MAIL_TU (địa chỉ gửi; mặc định MAIL_TU_MAC_DINH — domain aiicafe.vn đã xác minh trên Resend).
// Thiếu khoá ⇒ không gửi, cảnh báo một lần, KHÔNG lỗi API (lời mời vẫn tạo được, người mời vẫn chia sẻ link được).
import { dangEmail } from "./chuoi-tuyen-tinh.ts";

export type ThuGui = { den: string; tieuDe: string; html: string; text: string };
type Fetch = typeof fetch;

let fetchMail: Fetch = (...a) => fetch(...a);
let daGiaFetch = false;
/** Chỉ cho test: thay fetch (giả) — null ⇒ trả về fetch thật. */
export const datFetchMail = (f: Fetch | null) => { fetchMail = f ?? ((...a) => fetch(...a)); daGiaFetch = !!f; };

export const MAIL_TU_MAC_DINH = "AiiGrow <khong-tra-loi@aiicafe.vn>";

let daCanhBao = false;

/** → true khi Resend nhận thư; false khi chưa cấu hình / Resend từ chối / lỗi mạng (đã ghi log). Không ném lỗi. */
export async function guiMail(thu: ThuGui, env: Record<string, string | undefined> = process.env): Promise<boolean> {
  const khoa = env.RESEND_API_KEY?.trim(), tu = env.MAIL_TU?.trim() || MAIL_TU_MAC_DINH;
  if ((process.env.NODE_ENV === "test" || process.env.NODE_TEST_CONTEXT) && !daGiaFetch) return false;    // test không bao giờ gọi Resend thật (kể cả khi shell có khoá)
  if (!dangEmail(thu.den, /[\s<>,;:"()[\]\\]/)) { console.warn("[mail] địa chỉ nhận không hợp lệ — bỏ qua"); return false; }
  if (!khoa) {
    if (!daCanhBao) { daCanhBao = true; console.warn("[mail] Thiếu RESEND_API_KEY — bỏ qua gửi email"); }
    return false;
  }
  try {
    const r = await fetchMail("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${khoa}`, "content-type": "application/json" },
      body: JSON.stringify({ from: tu, to: [thu.den], subject: thu.tieuDe, html: thu.html, text: thu.text }),
      signal: AbortSignal.timeout(10_000),
    });
    if (!r.ok) { console.error(`[mail] Resend từ chối: HTTP ${r.status} ${(await r.text().catch(() => "")).slice(0, 200)}`); return false; }
    return true;
  } catch (e) {
    console.error("[mail] gửi lỗi", e instanceof Error ? e.message : e);
    return false;
  }
}

const thoat = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Thư mời người nhà (#876): ai mời, vào nhà nào, quyền gì, nút mở lời mời (link mời như khi chia sẻ qua Zalo) + link tải app. */
export function thuMoi(o: { den: string; ai: string; nha: string; tenQuyen: string; lienKet: string; taiApp: string; gio: number }): ThuGui {
  const nha = o.nha || "nhà";
  const tieuDe = `${o.ai} mời bạn vào ${nha} trên AiiGrow`;
  const text = [
    `${o.ai} mời bạn cùng trông con trong ${nha} trên AiiGrow (quyền «${o.tenQuyen}»).`,
    ``,
    `Mở lời mời: ${o.lienKet}`,
    `Tải app AiiGrow: ${o.taiApp}`,
    `Đăng nhập AiiGrow bằng đúng email này (hoặc Google cùng email) cũng thấy lời mời.`,
    `Lời mời hết hạn sau ${o.gio} giờ. Không quen người mời thì bỏ qua thư này.`,
  ].join("\n");
  const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.5;color:#222;max-width:480px">
<p><b>${thoat(o.ai)}</b> mời bạn cùng trông con trong <b>${thoat(nha)}</b> trên AiiGrow (quyền «${thoat(o.tenQuyen)}»).</p>
<p><a href="${thoat(o.lienKet)}" style="display:inline-block;background:#2f7d4f;color:#fff;text-decoration:none;padding:10px 18px;border-radius:10px">Mở lời mời</a></p>
<p style="color:#555;font-size:13px">Chưa có app? <a href="${thoat(o.taiApp)}">Tải AiiGrow</a>. Đăng nhập AiiGrow bằng đúng email này (hoặc Google cùng email) cũng thấy lời mời.<br>
Lời mời hết hạn sau ${o.gio} giờ. Không quen người mời thì bỏ qua thư này.</p></div>`;
  return { den: o.den, tieuDe, html, text };
}
