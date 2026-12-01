// #877 / #876 — định danh SĐT / email: một hàm chuẩn hoá (lib/dinh-danh.ts) cho mọi chỗ ghi và so; dữ liệu cũ lưu dạng khác được chuẩn hoá lúc mở DB.
// Qua API /api/m/* trên PGlite.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { q } = await import("./db.ts");
const { bamMatKhau } = await import("./auth.ts");
const { chuanDinhDanh, chuanHoaDinhDanhCu, dinhDanhLuuChuan } = await import("./dinh-danh.ts");

type Kq = { status: number; body: any };
let soIp = 0;
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}): Promise<Kq> => {
  const req = new Request(`http://app.vidu/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.8.77.${++soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() };
};
let soDt = 0;
const sdt = () => `0966${String(++soDt).padStart(6, "0")}`;
async function dangKy(ten: string, so = sdt()) {
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("dang-ky", { body: { dinhDanh: so, ma: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const tok = r.body.token as string;
  const id = (await m("toi", { tok })).body.baMe.id as string;
  const fam = (await q<{ family_id: string }>(`select family_id from parents where id = $1`, [id]))[0].family_id;
  return { tok, so, id, fam };
}

test("chuanDinhDanh: SĐT +84 / 84 / dấu cách / chấm / gạch ⇒ 0xxxxxxxxx; email ⇒ chữ thường; dòng đã lưu giữ hậu tố #roi:", () => {
  for (const x of ["0923456776", "+84923456776", "84923456776", "+84 923 456 776", "0923.456.776", "0923-456-776", " 0923 456 776 "])
    assert.equal(chuanDinhDanh(x), "0923456776", x);
  assert.equal(chuanDinhDanh(" Co.Nam@Vidu.VN "), "co.nam@vidu.vn");
  assert.equal(chuanDinhDanh("fb:123"), null);
  assert.equal(chuanDinhDanh("12345"), null);
  assert.equal(dinhDanhLuuChuan("+84923456776#roi:p1"), "0923456776#roi:p1");
  assert.equal(dinhDanhLuuChuan("0923456776"), null, "đã chuẩn ⇒ không đổi");
  assert.equal(dinhDanhLuuChuan("fb:123"), null);
  assert.equal(dinhDanhLuuChuan("xoa:p9"), null);
});

test("chuẩn hoá dữ liệu cũ: parents / loi_moi / ba_me_mxh về dạng chuẩn; chạy lại không đổi gì; trùng tài khoản khác thì để nguyên", async () => {
  const ba = await dangKy("Mẹ Hoa");
  const ins = (id: string, dd: string, vai = "ba_me") =>
    q(`insert into parents(id, family_id, dinh_danh, ten, vai) values ($1, $2, $3, $1, $4)`, [id, ba.fam, dd, vai]);
  await ins("cu1", "+84 977 000 001");
  await ins("cu2", "Co.Ba@Vidu.VN");
  await ins("cu3", "84977000003#roi:cu3", "roi");
  await ins("cu4", "fb:999");
  await ins("cu5", "+84977000005");             // trùng với tài khoản chuẩn bên dưới
  await ins("cu6", "0977000005");
  await q(`insert into ba_me_mxh(nguon, sub, parent_id, email) values ('google', 'g877', 'cu4', 'Bac.Bay@Gmail.COM')`);
  await q(`insert into loi_moi(id, family_id, ma_hash, vai, ten_goi, nguoi, het, dinh_danh) values ('lm877', $1, 'h877', 'ba_me', '', $2, now() + interval '1 day', '+84 977 000 009')`,
    [ba.fam, ba.id]);
  const lan1 = await chuanHoaDinhDanhCu(q);
  assert.deepEqual(lan1, { parents: 3, loiMoi: 1, email: 1, trung: 1 });
  const dd = Object.fromEntries((await q<{ id: string; dinh_danh: string }>(`select id, dinh_danh from parents where id like 'cu%'`)).map((x) => [x.id, x.dinh_danh]));
  assert.deepEqual(dd, { cu1: "0977000001", cu2: "co.ba@vidu.vn", cu3: "0977000003#roi:cu3", cu4: "fb:999", cu5: "+84977000005", cu6: "0977000005" });
  assert.equal((await q<{ dinh_danh: string }>(`select dinh_danh from loi_moi where id = 'lm877'`))[0].dinh_danh, "0977000009");
  assert.equal((await q<{ email: string }>(`select email from ba_me_mxh where sub = 'g877'`))[0].email, "bac.bay@gmail.com");
  const lan2 = await chuanHoaDinhDanhCu(q);
  assert.deepEqual({ ...lan2, trung: 0 }, { parents: 0, loiMoi: 0, email: 0, trung: 0 }, "chạy lại không đổi gì");
  await q(`delete from loi_moi where id = 'lm877'`);
  await q(`delete from parents where id like 'cu%'`);
});

test("#877 ca tái hiện: 0923456776 đã là người nhà nhưng lưu dạng khác (+84, có dấu cách) ⇒ mời lại bị chặn; sau chuẩn hoá đăng nhập bằng 0923456776 được", async () => {
  const ba = await dangKy("Mẹ Nghi");
  await q(`insert into parents(id, family_id, dinh_danh, ten, vai, pass_hash) values ('gv877', $1, '+84 923 456 776', 'Giáo viên AiiLab', 'ba_me', $2)`,
    [ba.fam, await bamMatKhau("matkhau123")]);
  // chưa chuẩn hoá: đăng nhập bằng dạng chuẩn không thấy tài khoản (so `dinh_danh = $chuẩn`) — đây là lỗi dữ liệu cũ
  assert.equal((await m("dang-nhap", { body: { dinhDanh: "0923456776", matKhau: "matkhau123" } })).status, 401);
  // mời lại — mọi cách gõ — bị chặn, kể cả trước khi chuẩn hoá
  for (const go of ["0923456776", "+84923456776", "0923 456 776"]) {
    const r = await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: go, quyen: "ba_me", tenGoi: "Giáo viên" } });
    assert.equal(r.status, 409, go);
    assert.equal(r.body.error, "da_trong_nha");
    assert.match(r.body.message, /Giáo viên AiiLab.*đã ở trong nhà rồi/);
  }
  assert.equal((await m("thanh-vien", { tok: ba.tok })).body.loiMoi.length, 0, "không sinh lời mời");
  await chuanHoaDinhDanhCu(q);
  assert.equal((await q<{ dinh_danh: string }>(`select dinh_danh from parents where id = 'gv877'`))[0].dinh_danh, "0923456776");
  const dn = await m("dang-nhap", { body: { dinhDanh: "+84 923 456 776", matKhau: "matkhau123" } });
  assert.equal(dn.status, 200, JSON.stringify(dn.body));
  const r = await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: "0923456776", quyen: "ba_me" } });
  assert.equal(r.body.error, "da_trong_nha");
  // người nhà đó không thấy lời mời nào vào chính nhà mình
  assert.deepEqual((await m("moi/cho-toi", { tok: dn.body.token })).body.ds, []);
});

test("mời qua email Google đã gắn vào tài khoản SĐT ⇒ người được mời thấy lời mời (gõ hoa / thường đều khớp) và nhận được", async () => {
  const ba = await dangKy("Ba Minh");
  const ong = await dangKy("Ông Tư");
  await q(`insert into ba_me_mxh(nguon, sub, parent_id, email, lien_ket) values ('google', 'g877b', $1, 'ong.tu@gmail.com', true)`, [ong.id]);
  const moi = await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: "Ong.Tu@Gmail.com", quyen: "trong_giup", tenGoi: "Ông nội" } });
  assert.equal(moi.status, 200, JSON.stringify(moi.body));
  assert.equal(moi.body.dinhDanh, "ong.tu@gmail.com", "lưu dạng chuẩn");
  const cho = (await m("moi/cho-toi", { tok: ong.tok })).body.ds;
  assert.deepEqual(cho.map((x: any) => x.id), [moi.body.id]);
  // email Facebook (chưa chắc xác minh) KHÔNG dùng để khớp lời mời
  const co = await dangKy("Cô Út");
  await q(`insert into ba_me_mxh(nguon, sub, parent_id, email, lien_ket) values ('facebook', 'f877b', $1, 'co.ut@vidu.vn', true)`, [co.id]);
  await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: "co.ut@vidu.vn", quyen: "trong_giup" } });
  assert.deepEqual((await m("moi/cho-toi", { tok: co.tok })).body.ds, []);
  // nhận bằng id
  const nhan = await m("moi/nhan", { tok: ong.tok, body: { id: moi.body.id } });
  assert.equal(nhan.status, 200, JSON.stringify(nhan.body));
  assert.equal((await q<{ family_id: string }>(`select family_id from parents where id = $1`, [ong.id]))[0].family_id, ba.fam);
  // mời lại email đó bây giờ ⇒ đã là người nhà
  assert.equal((await m("thanh-vien/moi", { tok: ba.tok, body: { dinhDanh: "ONG.TU@gmail.com", quyen: "ba_me" } })).body.error, "da_trong_nha");
});
