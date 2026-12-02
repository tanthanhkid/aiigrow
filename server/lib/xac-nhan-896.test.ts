// #896: gỡ máy từ xa xác nhận lại theo ĐÚNG cách tài khoản đăng nhập (lib/xac-nhan-lai.ts) — ba loại tài khoản:
//   · có mật khẩu (SĐT / email đăng ký bằng OTP) ⇒ mật khẩu, hoặc mã 6 số gửi về chính SĐT / email;
//   · chỉ Google (tạo bằng Google, không mật khẩu) ⇒ đăng nhập lại đúng Google đã gắn; mật khẩu / mã không dùng được;
//   · chỉ Facebook ⇒ đăng nhập lại đúng Facebook.
// Google JWKS / Graph Facebook / Resend là bản giả (thay fetch) — không gọi mạng thật. Kênh gửi mã kiểm bằng env truyền thẳng (không đồng hồ thật
// cho phần giới hạn: truyền mốc giờ).
import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
delete process.env.RESEND_API_KEY;
const WEB = "web-896.apps.googleusercontent.com", FB_ID = "896", FB_BI = "bi-896";
process.env.GOOGLE_CLIENT_IDS = WEB; process.env.FACEBOOK_APP_ID = FB_ID; process.env.FACEBOOK_APP_SECRET = FB_BI;
const g = await import("./gia-dinh.ts");
const { xuLyM } = await import("./api-m.ts");
const { q, one } = await import("./db.ts");
const { bamMatKhau, taoPhien, baMeTuToken } = await import("./auth.ts");
const xn = await import("./xac-nhan-lai.ts");
const mail = await import("./mail.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

// ---- Google / Facebook giả
const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
const jwk = { ...publicKey.export({ format: "jwk" }), kid: "k896", alg: "RS256", use: "sig" };
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");
function jwt(tai: Record<string, unknown> = {}) {
  const bay = Math.floor(Date.now() / 1000);
  const dau = b64({ alg: "RS256", kid: "k896", typ: "JWT" });
  const than = b64({ iss: "https://accounts.google.com", aud: WEB, sub: "g896", email: "me.google@gmail.com", email_verified: true, name: "Mẹ Google", iat: bay, exp: bay + 3600, ...tai });
  return `${dau}.${than}.${sign("RSA-SHA256", Buffer.from(`${dau}.${than}`), privateKey).toString("base64url")}`;
}
const FB: Record<string, string> = { "fb-me": "7896", "fb-nguoi-khac": "7897" };
globalThis.fetch = (async (vao: string | URL | Request) => {
  const u = new URL(String(vao instanceof Request ? vao.url : vao));
  const tra = (j: unknown, status = 200, hdr: Record<string, string> = {}) => new Response(JSON.stringify(j), { status, headers: { "content-type": "application/json", ...hdr } });
  if (u.host === "www.googleapis.com") return tra({ keys: [jwk] }, 200, { "cache-control": "max-age=20000" });
  if (u.pathname.endsWith("/debug_token")) {
    const id = FB[u.searchParams.get("input_token") ?? ""];
    return tra({ data: id ? { is_valid: true, app_id: FB_ID, user_id: id, expires_at: Math.floor(Date.now() / 1000) + 3600 } : { is_valid: false } });
  }
  if (u.pathname.endsWith("/me")) { const id = FB[u.searchParams.get("access_token") ?? ""]; return tra({ id, name: "Ba Facebook" }); }
  throw new Error(`mạng thật bị chặn trong test: ${u}`);
}) as typeof fetch;

let soIp = 0;
async function m(duong: string, o: { tok?: string; body?: unknown } = {}) {
  const req = new Request(`http://x/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.8.${Math.floor(++soIp / 250)}.${soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() as any };
}
const ghep = async (fam: string, con: string, ten: string) => {
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", ten);
  await q(`update devices set status = '{"v":1}'::jsonb where id = $1`, [may.deviceId]);       // đã đồng bộ ⇒ gỡ = gửi lệnh
  return may.deviceId;
};
const soLenh = async (may: string) => (await q(`select 1 from lenh_may where device_id = $1 and loai = 'go'`, [may])).length;

/** Tài khoản SĐT có mật khẩu (đăng ký bằng OTP). */
async function nhaSdt(sdt: string) {
  const { fam, bm } = await taoNha("Lan");
  await q(`update parents set dinh_danh = $2, pass_hash = $3 where id = $1`, [bm, sdt, await bamMatKhau("matkhau123")]);
  const con = await g.taoCon(fam, { ten: "Ken" });
  return { fam, bm, con, tok: await taoPhien(bm) };
}

test("tài khoản có mật khẩu (SĐT): GET toi › xacNhan = mật khẩu + mã về SĐT; gỡ bằng mật khẩu, sai báo rõ; gỡ bằng mã 6 số; mã sai / mã mục đích khác bị từ chối", async () => {
  const { fam, con, tok } = await nhaSdt("0996123765");
  const toi = (await m("toi", { tok })).body.baMe;
  assert.deepEqual(toi.xacNhan, { matKhau: true, google: false, facebook: false, ma: "sdt", den: "0996 *** 765", henGio: null });

  const may1 = await ghep(fam, con, "PC 1");
  const sai = await m(`may/${may1}/go`, { tok, body: { matKhau: "sai" } });
  assert.deepEqual([sai.status, sai.body.error], [401, "sai_mat_khau"]);
  assert.match(sai.body.message, /Mật khẩu chưa đúng — thử lại hoặc nhận mã gửi tới 0996 \*\*\* 765/);
  assert.equal(await soLenh(may1), 0);
  assert.equal((await m(`may/${may1}/go`, { tok, body: { matKhau: "matkhau123" } })).body.trangThai, "dang_go");

  // quên mật khẩu ⇒ mã 6 số về chính SĐT đăng nhập (ngoài production mã trả trong phản hồi — chế độ thử)
  const may2 = await ghep(fam, con, "PC 2");
  const gui = await m("xac-nhan/gui-ma", { tok, body: {} });
  assert.equal(gui.status, 200, JSON.stringify(gui.body));
  assert.equal(gui.body.guiDen, "0996 *** 765"); assert.equal(gui.body.kenh, "sdt"); assert.match(gui.body.ma, /^\d{6}$/);
  const maSai = gui.body.ma === "000000" ? "111111" : "000000";
  const r1 = await m(`may/${may2}/go`, { tok, body: { ma: maSai } });
  assert.deepEqual([r1.status, r1.body.error], [401, "otp_sai"]);
  assert.equal(await soLenh(may2), 0);
  assert.equal((await m(`may/${may2}/go`, { tok, body: { ma: gui.body.ma } })).body.trangThai, "dang_go");
  // mã dùng một lần
  const may3 = await ghep(fam, con, "PC 3");
  assert.equal((await m(`may/${may3}/go`, { tok, body: { ma: gui.body.ma } })).body.error, "otp_het_han");
  // mã quên-mật-khẩu / đăng-ký (mục đích khác) không gỡ được máy
  await q(`update otp set muc_dich = 'quen_mk' where dinh_danh = '0996123765'`);
  const g2 = await m("xac-nhan/gui-ma", { tok, body: {} });
  await q(`update otp set muc_dich = 'quen_mk' where dinh_danh = '0996123765'`);
  assert.equal((await m(`may/${may3}/go`, { tok, body: { ma: g2.body.ma } })).body.error, "otp_het_han");
  // tài khoản không gắn Google ⇒ token Google bị từ chối, chỉ rõ cách đúng
  const gg = await m(`may/${may3}/go`, { tok, body: { idToken: jwt() } });
  assert.deepEqual([gg.status, gg.body.error], [409, "cach_khong_hop"]);
  assert.match(gg.body.message, /mật khẩu đăng nhập AiiGrow/);
  assert.equal(await soLenh(may3), 0);
  // sai mật khẩu / mã đều ghi sự kiện
  assert.ok((await q(`select 1 from events where family_id = $1 and loai = 'lenh_go_sai_mat_khau'`, [fam])).length >= 2);
});

test("tài khoản chỉ Google (không mật khẩu): xacNhan = Google; gỡ bằng đăng nhập lại đúng Google; Google khác / mật khẩu / mã đều không gỡ được", async () => {
  const vao = await m("dang-nhap/google", { body: { idToken: jwt() } });
  assert.equal(vao.status, 200, JSON.stringify(vao.body));
  const tok = vao.body.token as string;
  const toi = (await m("toi", { tok })).body.baMe;
  assert.equal(toi.coMatKhau, false);
  assert.deepEqual(toi.xacNhan, { matKhau: false, google: true, facebook: false, ma: null, den: "m***@gmail.com", henGio: null });
  const bm = (await baMeTuToken(tok))!;
  const con = await g.taoCon(bm.family_id, { ten: "Bin" });
  const may = await ghep(bm.family_id, con, "Laptop Bin");

  const mk = await m(`may/${may}/go`, { tok, body: { matKhau: "gi-cung-duoc" } });
  assert.deepEqual([mk.status, mk.body.error], [409, "chua_co_mat_khau"]);
  assert.match(mk.body.message, /Xác nhận bằng Google/);
  const gm = await m("xac-nhan/gui-ma", { tok, body: {} });
  assert.deepEqual([gm.status, gm.body.error], [409, "khong_gui_ma"]);
  assert.match(gm.body.message, /Xác nhận bằng Google/);
  assert.equal((await m(`may/${may}/go`, { tok, body: { ma: "123456" } })).body.error, "cach_khong_hop");
  // Google của người khác ⇒ 403
  const khac = await m(`may/${may}/go`, { tok, body: { idToken: jwt({ sub: "g-khac", email: "khac@gmail.com" }) } });
  assert.deepEqual([khac.status, khac.body.error], [403, "mxh_khong_khop"]);
  assert.equal(await soLenh(may), 0);
  // id_token cũ (lấy hơn 10 phút trước, vd của lần đăng nhập) không dùng lại được
  const bay = Math.floor(Date.now() / 1000);
  assert.equal((await m(`may/${may}/go`, { tok, body: { idToken: jwt({ iat: bay - 3000, exp: bay + 600 }) } })).body.error, "mxh_cu");
  assert.equal((await q(`select 1 from events where family_id = $1 and loai = 'lenh_go_sai_mat_khau'`, [bm.family_id])).length, 2);   // Google người khác + token cũ đều ghi sự kiện
  // đúng Google ⇒ gửi lệnh gỡ; xoá hẳn cũng đi qua cùng cách
  const ok = await m(`may/${may}/go`, { tok, body: { idToken: jwt() } });
  assert.equal(ok.body.trangThai, "dang_go", JSON.stringify(ok.body));
  const may2 = await ghep(bm.family_id, con, "Laptop 2");
  await q(`update devices set status = '{}'::jsonb where id = $1`, [may2]);                       // chưa đồng bộ ⇒ xoá hẳn được ngay
  assert.equal((await m(`may/${may2}/go`, { tok, body: { idToken: jwt(), xoaHan: true } })).body.trangThai, "da_xoa");
});

test("tài khoản chỉ Facebook: xacNhan = Facebook; gỡ bằng đúng Facebook; Facebook khác bị từ chối; không có cách mã", async () => {
  const vao = await m("dang-nhap/facebook", { body: { accessToken: "fb-me" } });
  assert.equal(vao.status, 200, JSON.stringify(vao.body));
  const tok = vao.body.token as string;
  assert.deepEqual((await m("toi", { tok })).body.baMe.xacNhan, { matKhau: false, google: false, facebook: true, ma: null, den: "Facebook", henGio: null });
  const bm = (await baMeTuToken(tok))!;
  const may = await ghep(bm.family_id, await g.taoCon(bm.family_id, { ten: "Na" }), "PC Na");
  assert.equal((await m(`may/${may}/go`, { tok, body: { accessToken: "fb-nguoi-khac" } })).body.error, "mxh_khong_khop");
  assert.equal((await m(`may/${may}/go`, { tok, body: { idToken: jwt() } })).body.error, "cach_khong_hop");
  assert.equal((await m(`may/${may}/go`, { tok, body: { accessToken: "fb-me" } })).body.trangThai, "dang_go");
});

test("tài khoản email có mật khẩu: production gửi mã qua email thật (Resend giả), KHÔNG trả mã; production thiếu khoá / SĐT ⇒ không có cách mã", async () => {
  const { bm } = await taoNha("Mai");
  await q(`update parents set dinh_danh = 'mai.ba@vidu.vn', pass_hash = $2 where id = $1`, [bm, await bamMatKhau("matkhau123")]);
  const ba = (await baMeTuToken(await taoPhien(bm)))!;
  const prod = { NODE_ENV: "production", RESEND_API_KEY: "re_thu_896" };
  assert.deepEqual(await xn.cachXacNhan(ba, prod), { matKhau: true, google: false, facebook: false, ma: "email", den: "m***@vidu.vn", henGio: null });
  assert.equal((await xn.cachXacNhan(ba, { NODE_ENV: "production" })).ma, null);                          // chưa có khoá gửi thư
  assert.equal((await xn.cachXacNhan(ba, { NODE_ENV: "production", AIIGROW_OTP_THU: "1" })).ma, null);     // chế độ thử không mở mã ở production

  const thu: { den: string; text: string }[] = [];
  mail.datFetchMail((async (_u: unknown, init?: RequestInit) => {
    const b = JSON.parse(String(init?.body)); thu.push({ den: b.to[0], text: b.text });
    return new Response("{}", { status: 200 });
  }) as typeof fetch);
  try {
    const now = Date.UTC(2026, 11, 1, 3, 0);
    const kq = await xn.guiMaXacNhan(ba, prod, now);
    assert.deepEqual(kq, { guiDen: "m***@vidu.vn", kenh: "email" });                                   // không có `ma`
    assert.equal(thu.length, 1); assert.equal(thu[0].den, "mai.ba@vidu.vn");
    const ma = /(\d{6})/.exec(thu[0].text)![1];
    assert.equal(await xn.xacNhanChinhChu(ba, { ma }, prod, now), "ma");
    // Resend từ chối ⇒ 503, không ghi mã mới
    mail.datFetchMail((async () => new Response("loi", { status: 500 })) as typeof fetch);
    await assert.rejects(xn.guiMaXacNhan(ba, prod, now), (e: any) => e.ma === "otp_chua_mo");   // gửi hỏng: không tính lượt
    assert.equal(await one(`select 1 from otp where dinh_danh = 'mai.ba@vidu.vn'`), undefined);
    // trần 3 mã / giờ cho một định danh
    mail.datFetchMail((async () => new Response("{}", { status: 200 })) as typeof fetch);
    await xn.guiMaXacNhan(ba, prod, now);
    await xn.guiMaXacNhan(ba, prod, now);
    await assert.rejects(xn.guiMaXacNhan(ba, prod, now), (e: any) => e.ma === "otp_gui_nhieu");
    // người ngoài xin mã đăng ký / quên mật khẩu cho email này không ăn vào trần mã xác nhận (bộ đếm riêng)
    const { guiOtp } = await import("./auth.ts");
    const mai2 = await taoNha("Mai2");
    await q(`update parents set dinh_danh = 'mai2@vidu.vn', pass_hash = $2 where id = $1`, [mai2.bm, await bamMatKhau("matkhau123")]);
    for (let i = 0; i < 3; i++) await guiOtp("mai2@vidu.vn", "dang_ky", `ip${i}`, now).catch(() => undefined);
    const ba2 = (await baMeTuToken(await taoPhien(mai2.bm)))!;
    assert.deepEqual(await xn.guiMaXacNhan(ba2, prod, now), { guiDen: "m***@vidu.vn", kenh: "email" });
  } finally { mail.datFetchMail(null); }

  // SĐT ở production: chưa có SMS ⇒ không có cách mã, gửi mã báo rõ dùng mật khẩu
  const sdt = await nhaSdt("0912000896");
  const baSdt = (await baMeTuToken(sdt.tok))!;
  assert.equal((await xn.cachXacNhan(baSdt, prod)).ma, null);
  await assert.rejects(xn.guiMaXacNhan(baSdt, prod, Date.UTC(2026, 11, 1, 3, 0)), (e: any) => e.ma === "khong_gui_ma" && /số điện thoại.*mật khẩu/.test(e.message));
});

test("tài khoản SĐT có mật khẩu đã gắn Google: chỉ mật khẩu hoặc mã — Google đang đăng nhập sẵn KHÔNG thay được mật khẩu", async () => {
  const { fam, bm, con, tok } = await nhaSdt("0933000896");
  await q(`insert into ba_me_mxh(nguon, sub, parent_id, email, lien_ket) values ('google', 'g-gan-896', $1, 'gan@gmail.com', true)`, [bm]);
  assert.deepEqual((await m("toi", { tok })).body.baMe.xacNhan, { matKhau: true, google: false, facebook: false, ma: "sdt", den: "0933 *** 896", henGio: null });
  const may = await ghep(fam, con, "PC gắn Google");
  assert.equal((await m(`may/${may}/go`, { tok, body: { idToken: jwt({ sub: "g-gan-896", email: "gan@gmail.com" }) } })).body.error, "cach_khong_hop");
  assert.equal(await soLenh(may), 0);
  assert.equal((await m(`may/${may}/go`, { tok, body: { matKhau: "matkhau123" } })).body.trangThai, "dang_go");
});

test("#896 (b) SĐT quên mật khẩu ở production (chưa có SMS): «Hẹn gỡ» sau 24 giờ không cần mật khẩu — báo cả nhà, chưa tới giờ máy chưa nhận lệnh, huỷ được; tới giờ thành lệnh gỡ", async () => {
  const lm = await import("./lenh-may.ts");
  const prod = { NODE_ENV: "production" };
  const { fam, bm, con, tok } = await nhaSdt("0912111896");
  const ba = (await baMeTuToken(tok))!;
  const c = await xn.cachXacNhan(ba, prod);
  assert.deepEqual([c.matKhau, c.ma, c.henGio], [true, null, xn.GIO_HEN_GO]);
  await assert.rejects(xn.guiMaXacNhan(ba, prod), (e: any) => e.ma === "khong_gui_ma" && /Hẹn gỡ sau 24 giờ/.test(e.message));
  const may = await ghep(fam, con, "PC Hẹn");
  const t0 = new Date("2026-12-02T09:15:00+07:00");
  const kq = await lm.henGoMay(ba, may, t0, prod);
  assert.deepEqual(kq, { trangThai: "hen_go", luc: new Date(t0.getTime() + 24 * 3600_000).toISOString(), lapLai: false });
  // gọi lại ⇒ cùng hẹn (không dời giờ)
  assert.equal((await lm.henGoMay(ba, may, new Date(t0.getTime() + 60_000), prod)).lapLai, true);
  const bao = await one<{ noi_dung: string; muc: string }>(`select noi_dung, muc from alerts where family_id = $1 and khoa like 'hen_go:%'`, [fam]);
  assert.equal(bao?.muc, "chu_y");
  assert.match(bao!.noi_dung, /hẹn gỡ AiiGrow khỏi PC Hẹn lúc 09:15 ngày 03\/12 \(không nhập mật khẩu\).*Huỷ hẹn gỡ/);
  // chưa tới giờ: máy không nhận lệnh, trang máy thấy hẹn, không «đang gỡ»
  const dev = (await one<any>(`select * from devices where id = $1`, [may]))!;
  assert.deepEqual(await lm.lenhCho(dev, new Date(t0.getTime() + 23 * 3600_000)), []);
  const tt = await lm.trangThaiGo(dev, new Date(t0.getTime() + 23 * 3600_000));
  assert.equal(tt.dangGo, null); assert.equal(tt.henGo?.luc, kq.luc);
  // huỷ ⇒ hết hẹn, tới giờ cũng không có lệnh
  assert.equal((await lm.huyGoMay(ba, may)).huy, true);
  assert.deepEqual(await lm.lenhCho(dev, new Date(t0.getTime() + 25 * 3600_000)), []);
  // hẹn lại ⇒ tới giờ máy nhận lệnh gỡ ở lượt đồng bộ
  const t1 = new Date(t0.getTime() + 26 * 3600_000);
  await lm.henGoMay(ba, may, t1, prod);
  const toi = new Date(t1.getTime() + 24 * 3600_000 + 1000);
  const lenh = await lm.lenhCho(dev, toi);
  assert.deepEqual(lenh.map((x) => x.loai), ["go"]);
  const tt2 = await lm.trangThaiGo(dev, toi);
  assert.ok(tt2.dangGo && !tt2.henGo);
  assert.equal(await soLenh(may), 1);
  // sự kiện hẹn / huỷ hẹn hiện trong nhật ký máy
  const { chiTietTuanThu } = await import("./tuan-thu.ts");
  const sk = (await chiTietTuanThu(fam, may, toi)).suKien.map((x: any) => x.loai);
  assert.ok(sk.includes("hen_go") && sk.includes("huy_hen_go"), sk.join(","));
  // trần 3 lần hẹn / máy / ngày (đã hẹn 2 lần trong ngày t1 ⇒ thêm 1 lần, lần sau 429)
  const may3 = await ghep(fam, con, "PC Trần");
  const t2 = new Date(t1.getTime() + 2 * 86_400_000);
  for (let i = 0; i < 3; i++) { await lm.henGoMay(ba, may3, t2, prod); await lm.huyGoMay(ba, may3); }
  await assert.rejects(lm.henGoMay(ba, may3, t2, prod), (e: any) => e.ma === "hen_go_nhieu");
  // qua đường HTTP: tài khoản xác nhận được ngay (ngoài production SĐT nhận được mã) ⇒ không dùng hẹn gỡ
  const khac = await nhaSdt("0912222896");
  const may2 = await ghep(khac.fam, khac.con, "PC 2");
  const r = await m(`may/${may2}/go`, { tok: khac.tok, body: { henGio: true } });
  assert.deepEqual([r.status, r.body.error], [409, "cach_khong_hop"]);
  assert.equal(await soLenh(may2), 0);
  void bm;
});
