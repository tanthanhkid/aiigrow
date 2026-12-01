// #876 — mời người nhà qua email ⇒ máy chủ gửi thư mời qua Resend HTTP API (lib/mail.ts). fetch giả, không gọi mạng. Qua API /api/m/* trên PGlite.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { datFetchMail, guiMail, thuMoi } = await import("./mail.ts");

type Kq = { status: number; body: any };
let soIp = 0;
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}): Promise<Kq> => {
  const req = new Request(`http://app.vidu/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.8.76.${++soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() };
};
let soDt = 0;
async function dangKy(ten: string) {
  const so = `0977${String(++soDt).padStart(6, "0")}`;
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("dang-ky", { body: { dinhDanh: so, ma: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
}

type Goi = { url: string; init: RequestInit };
const goi: Goi[] = [];
let traVe = () => new Response(JSON.stringify({ id: "re_1" }), { status: 200 });
datFetchMail((async (url: string | URL | Request, init?: RequestInit) => { goi.push({ url: String(url), init: init! }); return traVe(); }) as typeof fetch);
/** Thư gửi nền (không chặn API) ⇒ chờ tới khi fetch giả được gọi đủ `n` lần (tối đa 2 giây, không dùng giờ hệ thống làm mốc nghiệp vụ). */
const doiGoi = async (n: number) => { for (let i = 0; i < 200 && goi.length < n; i++) await new Promise((r) => setImmediate(r)); };

test("mời qua email (có RESEND_API_KEY; MAIL_TU mặc định aiicafe.vn) ⇒ gửi thư Resend: ai mời, nhà nào, link mời, link tải app; «Gửi lại» gửi thư link mới; mời SĐT không gửi thư", async () => {
  process.env.RESEND_API_KEY = "re_thu_877";
  delete process.env.MAIL_TU;                      // mặc định khong-tra-loi@aiicafe.vn
  const tok = await dangKy("Mẹ Lan");
  goi.length = 0;
  const r = await m("thanh-vien/moi", { tok, body: { dinhDanh: "Ong.Ba@Vidu.VN", quyen: "trong_giup", tenGoi: "Ông bà" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  await doiGoi(1);
  assert.equal(goi.length, 1);
  assert.equal(goi[0].url, "https://api.resend.com/emails");
  assert.equal(goi[0].init.method, "POST");
  assert.equal((goi[0].init.headers as Record<string, string>).authorization, "Bearer re_thu_877");
  const thu = JSON.parse(String(goi[0].init.body));
  assert.equal(thu.from, "AiiGrow <khong-tra-loi@aiicafe.vn>");
  assert.deepEqual(thu.to, ["ong.ba@vidu.vn"]);
  assert.match(thu.subject, /Mẹ Lan mời bạn vào Nhà Mẹ Lan trên AiiGrow/);
  // link trong thư lấy gốc từ cấu hình (AIIGROW_APP_URL, mặc định aiigrow.aiilab.vn) — KHÔNG từ Host của yêu cầu (app.vidu)
  assert.ok(thu.text.includes(`https://aiigrow.aiilab.vn/moi?ma=${r.body.ma}`), "thư có link mời");
  assert.ok(thu.html.includes(`https://aiigrow.aiilab.vn/moi?ma=${r.body.ma}`));
  assert.ok(!thu.text.includes("app.vidu"));
  assert.match(thu.text, /Chỉ trông con/);
  assert.match(thu.text, /https:\/\/aiigrow\.aiilab\.vn\/tai/);
  // Gửi lại ⇒ thư mới mang link mới
  const lai = await m(`thanh-vien/moi/${r.body.id}/gui-lai`, { tok, body: {} });
  assert.equal(lai.status, 200, JSON.stringify(lai.body));
  await doiGoi(2);
  assert.equal(goi.length, 2);
  assert.ok(JSON.parse(String(goi[1].init.body)).text.includes(`moi?ma=${lai.body.ma}`));
  assert.notEqual(lai.body.lienKet, r.body.lienKet);
  // trần 3 thư / người nhận / ngày: «Gửi lại» thêm 2 lần ⇒ chỉ 1 thư nữa; lời mời vẫn gửi lại được (link chia sẻ)
  for (let i = 0; i < 2; i++) assert.equal((await m(`thanh-vien/moi/${r.body.id}/gui-lai`, { tok, body: {} })).status, 200);
  for (let i = 0; i < 50; i++) await new Promise((x) => setImmediate(x));
  assert.equal(goi.length, 3);
  // mời SĐT ⇒ không gửi thư
  assert.equal((await m("thanh-vien/moi", { tok, body: { dinhDanh: "0912345678", quyen: "ba_me" } })).status, 200);
  for (let i = 0; i < 50; i++) await new Promise((x) => setImmediate(x));
  assert.equal(goi.length, 3);
});

test("thiếu RESEND_API_KEY ⇒ không gửi, lời mời vẫn tạo được; Resend báo lỗi / lỗi mạng ⇒ guiMail trả false, không ném", async () => {
  delete process.env.RESEND_API_KEY;
  delete process.env.MAIL_TU;
  const tok = await dangKy("Ba Huy");
  goi.length = 0;
  const r = await m("thanh-vien/moi", { tok, body: { dinhDanh: "co.ut@vidu.vn", quyen: "ba_me" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  for (let i = 0; i < 50; i++) await new Promise((x) => setImmediate(x));
  assert.equal(goi.length, 0);
  const env = { RESEND_API_KEY: "k", MAIL_TU: "Thử <a@b.vn>" };
  const t = thuMoi({ den: "x@vidu.vn", ai: "A <b>", nha: "", tenQuyen: "Như Ba Mẹ", lienKet: "https://x/moi?ma=1", taiApp: "https://x/tai", gio: 72 });
  assert.ok(t.html.includes("A &lt;b&gt;"), "thoát HTML tên người mời");
  assert.equal(await guiMail({ ...t, den: "a<b@vidu.vn>" }, env), false, "địa chỉ lạ không gửi");
  traVe = () => new Response("bad", { status: 422 });
  assert.equal(await guiMail(t, env), false);
  traVe = () => { throw new Error("mạng"); };
  assert.equal(await guiMail(t, env), false);
  traVe = () => new Response("{}", { status: 200 });
  assert.equal(await guiMail(t, env), true);
});
