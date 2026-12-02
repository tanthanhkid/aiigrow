// «Thế giới giả» cho bộ nghiệm thu (server/nghiem-thu): nạp TRƯỚC máy chủ Next bằng `node --import` (NODE_OPTIONS), không sửa mã sản phẩm.
//   1. Đồng hồ giả: Date / Date.now đọc mốc trong tệp NT_GIO_TEP (ISO, đứng yên) — kịch bản đặt giờ bằng cách ghi tệp (đọc lại ≤150 ms).
//      Tệp rỗng / không có ⇒ giờ thật. Không dùng đồng hồ thật trong kịch bản: mọi mốc do kịch bản đặt (có giây lẻ khi cần «giữa phút»).
//   2. Mạng ngoài giả: Resend (thư) ⇒ ghi vào NT_THU_TEP (mỗi dòng một JSON) để kịch bản đọc mã / link trong thư; JWKS Google ⇒ khoá công khai
//      NT_GOOGLE_JWK do bộ chạy sinh; Facebook Graph ⇒ token «fb-<id>» hợp lệ; FCM / APNs / Expo push ⇒ ghi lại, trả OK.
//      Mọi địa chỉ ngoài khác ⇒ lỗi (không bao giờ gọi mạng thật).
import { readFileSync, appendFileSync } from "node:fs";

const TEP_GIO = process.env.NT_GIO_TEP, TEP_THU = process.env.NT_THU_TEP;
const DateThat = Date, bayThat = DateThat.now.bind(DateThat);
let moc = null, lanDoc = -1e12;
const gio = () => {
  const r = bayThat();
  if (TEP_GIO && r - lanDoc > 150) {
    lanDoc = r;
    try { const s = readFileSync(TEP_GIO, "utf8").trim(); moc = s ? DateThat.parse(s) : null; } catch { moc = null; }
  }
  return moc ?? r;
};
globalThis.Date = new Proxy(DateThat, {
  construct: (t, a, nt) => Reflect.construct(t, a.length ? a : [gio()], nt),
  apply: () => new DateThat(gio()).toString(),
  get: (t, k, r) => (k === "now" ? gio : Reflect.get(t, k, r)),
});

const ghi = (loai, du) => { if (TEP_THU) try { appendFileSync(TEP_THU, JSON.stringify({ loai, luc: new DateThat(gio()).toISOString(), ...du }) + "\n"); } catch { /* bỏ */ } };
const fetchThat = globalThis.fetch;
const tra = (j, status = 200) => new Response(JSON.stringify(j), { status, headers: { "content-type": "application/json" } });
globalThis.fetch = async (vao, init) => {
  const url = String(vao instanceof Request ? vao.url : vao), u = new URL(url);
  if (["localhost", "127.0.0.1", "::1", "[::1]"].includes(u.hostname)) return fetchThat(vao, init);
  const than = init?.body ? (() => { try { return JSON.parse(String(init.body)); } catch { return String(init.body); } })() : null;
  if (u.host === "api.resend.com") { ghi("thu", { den: than?.to, tieuDe: than?.subject, text: than?.text, html: than?.html }); return tra({ id: `thu-${bayThat()}` }); }
  if (u.host === "www.googleapis.com" && u.pathname.includes("certs")) return tra({ keys: process.env.NT_GOOGLE_JWK ? [JSON.parse(process.env.NT_GOOGLE_JWK)] : [] });
  if (u.host === "graph.facebook.com") {
    if (u.pathname.endsWith("/debug_token")) { const t = u.searchParams.get("input_token") ?? "";
      return tra({ data: t.startsWith("fb-") ? { is_valid: true, app_id: process.env.FACEBOOK_APP_ID, user_id: t.slice(3), expires_at: Math.floor(gio() / 1000) + 3600 } : { is_valid: false } }); }
    if (u.pathname.endsWith("/me")) { const t = u.searchParams.get("access_token") ?? "";
      return t.startsWith("fb-") ? tra({ id: t.slice(3), name: `Facebook ${t.slice(3)}`, email: `${t.slice(3)}@fb.thu` }) : tra({ error: { message: "bad" } }, 400); }
  }
  if (["fcm.googleapis.com", "oauth2.googleapis.com", "api.push.apple.com", "api.sandbox.push.apple.com", "exp.host"].includes(u.host)) {
    ghi("day", { host: u.host, duong: u.pathname, than }); return tra(u.host === "oauth2.googleapis.com" ? { access_token: "gia", expires_in: 3600 } : { ok: true });
  }
  ghi("chan", { url });
  throw new Error(`nghiem-thu: mạng ngoài bị chặn (${u.host})`);
};
