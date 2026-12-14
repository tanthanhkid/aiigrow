// #1298 — Ba Mẹ tự đổi năm sinh ở «Sửa hồ sơ» (POST con/:id/sua {namSinh}): máy chủ kiểm khoảng năm (bé 3–18 tuổi, như lúc tạo),
// chỉ người lớn có quyền sửa của ĐÚNG nhà đó; đổi năm thì nhóm Nhí/Teen theo tuổi tính lại (nhóm Ba Mẹ tự chọn khác tuổi thì giữ),
// cảnh báo trang 13+ theo năm mới. Gọi API trực tiếp (không qua app).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { q } = await import("./db.ts");
const { namSinhHopLe } = await import("./gia-dinh.ts");
const { canhBaoTuoi } = await import("./gioi-han-tuoi.ts");

type Kq = { status: number; body: any };
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}): Promise<Kq> => {
  const req = new Request(`http://app.vidu/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() };
};
let soDt = 0;
const sdt = () => `0955${String(++soDt).padStart(6, "0")}`;
async function dangKy(ten: string) {
  const so = sdt();
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("dang-ky", { body: { dinhDanh: so, ma: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
}
async function vaoNha(chuTok: string, quyen: "ba_me" | "trong_giup", ten: string) {
  const so = sdt();
  const moi = await m("thanh-vien/moi", { tok: chuTok, body: { dinhDanh: so, quyen, tenGoi: ten } });
  assert.equal(moi.status, 200, JSON.stringify(moi.body));
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("moi/dang-ky", { body: { ma: moi.body.ma, dinhDanh: so, otp: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.token as string;
}
const hoSo = async (id: string) => (await q<{ nam_sinh: number | null; nhom: string; ten: string }>(`select nam_sinh, nhom, ten from children where id = $1`, [id]))[0];
const nam = new Date().getFullYear();

test("namSinhHopLe: bé 3–18 tuổi theo năm truyền vào; số dạng chuỗi 4 chữ số nhận; còn lại nam_sinh_sai", () => {
  assert.equal(namSinhHopLe(2017, 2026), 2017);
  assert.equal(namSinhHopLe("2008", 2026), 2008);
  assert.equal(namSinhHopLe(2023, 2026), 2023);
  for (const v of [2007, 2024, 2017.5, "20x7", "", null, true, {}]) assert.throws(() => namSinhHopLe(v, 2026), (e: { ma?: string }) => e.ma === "nam_sinh_sai", String(v));
});

test("#1298 Ba Mẹ đổi năm sinh: lưu + nhật ký; nhóm theo tuổi tính lại; cảnh báo 13+ theo năm mới; năm sai không lưu gì", async () => {
  const lan = await dangKy("Mẹ Lan");
  const con = (await m("con", { tok: lan, body: { ten: "Bảo Anh", namSinh: nam - 9 } })).body.id;
  assert.deepEqual([(await hoSo(con)).nam_sinh, (await hoSo(con)).nhom], [nam - 9, "nhi"]);
  assert.equal(canhBaoTuoi(["tiktok.com"], (await hoSo(con)).nam_sinh).length, 1, "9 tuổi ⇒ có cảnh báo 13+");

  const r = await m(`con/${con}/sua`, { tok: lan, body: { ten: "Bảo Anh", namSinh: nam - 14 } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  let c = await hoSo(con);
  assert.deepEqual([c.nam_sinh, c.nhom], [nam - 14, "teen"], "nhóm đang theo tuổi ⇒ đổi sang Teen");
  assert.equal((await m(`con/${con}`, { tok: lan })).body.namSinh, nam - 14, "GET con/:id trả năm mới (màn Sửa hồ sơ đọc lại)");
  assert.equal(canhBaoTuoi(["tiktok.com"], c.nam_sinh).length, 0, "14 tuổi ⇒ hết cảnh báo 13+");
  const ev = await q<{ d: any }>(`select chi_tiet as d from events where child_id = $1 and loai = 'doi_nam_sinh_con'`, [con]);
  assert.equal(ev.length, 1);
  const d = typeof ev[0].d === "string" ? JSON.parse(ev[0].d) : ev[0].d;
  assert.deepEqual([d.tu, d.den], [nam - 9, nam - 14]);

  // gửi lại cùng năm ⇒ không ghi thêm nhật ký
  assert.equal((await m(`con/${con}/sua`, { tok: lan, body: { ten: "Bảo Anh", namSinh: nam - 14 } })).status, 200);
  assert.equal((await q(`select 1 from events where child_id = $1 and loai = 'doi_nam_sinh_con'`, [con])).length, 1);

  // năm ngoài khoảng / sai dạng ⇒ 400 nam_sinh_sai, KHÔNG lưu tên đi kèm
  for (const v of [nam - 19, nam - 2, "abc", null]) {
    const x = await m(`con/${con}/sua`, { tok: lan, body: { ten: "Tên Mới", namSinh: v } });
    assert.equal(x.status, 400, `${v}: ${JSON.stringify(x.body)}`);
    assert.equal(x.body.error, "nam_sinh_sai");
  }
  c = await hoSo(con);
  assert.deepEqual([c.ten, c.nam_sinh], ["Bảo Anh", nam - 14], "năm sai ⇒ tên và năm giữ nguyên");

  // Ba Mẹ đã tự chọn nhóm khác tuổi ⇒ đổi năm không đè nhóm
  await m(`con/${con}/sua`, { tok: lan, body: { nhom: "nhi" } });
  await m(`con/${con}/sua`, { tok: lan, body: { namSinh: nam - 15 } });
  c = await hoSo(con);
  assert.deepEqual([c.nam_sinh, c.nhom], [nam - 15, "nhi"]);

  // không gửi namSinh (bản app cũ) ⇒ năm giữ nguyên
  await m(`con/${con}/sua`, { tok: lan, body: { ten: "Bảo Anh" } });
  assert.equal((await hoSo(con)).nam_sinh, nam - 15);

  // Con chưa có năm sinh ⇒ đặt được, nhóm theo tuổi
  const moi = (await m("con", { tok: lan, body: { ten: "Bin" } })).body.id;
  assert.equal((await hoSo(moi)).nam_sinh, null);
  assert.equal((await m(`con/${moi}/sua`, { tok: lan, body: { ten: "Bin", namSinh: String(nam - 12) } })).status, 200);
  assert.deepEqual([(await hoSo(moi)).nam_sinh, (await hoSo(moi)).nhom], [nam - 12, "teen"]);
});

test("#1298 quyền: «Như Ba Mẹ» đổi được; «Chỉ trông con» 403; nhà khác 404 — năm sinh không đổi", async () => {
  const lan = await dangKy("Mẹ Lan");
  const tuan = await vaoNha(lan, "ba_me", "Ba Tuấn");
  const hoa = await vaoNha(lan, "trong_giup", "Bà Hoa");
  const con = (await m("con", { tok: lan, body: { ten: "Na", namSinh: nam - 8 } })).body.id;

  assert.equal((await m(`con/${con}/sua`, { tok: tuan, body: { namSinh: nam - 7 } })).status, 200);
  assert.equal((await hoSo(con)).nam_sinh, nam - 7);

  const chan = await m(`con/${con}/sua`, { tok: hoa, body: { namSinh: nam - 10 } });
  assert.equal(chan.status, 403, JSON.stringify(chan.body));
  assert.equal((await hoSo(con)).nam_sinh, nam - 7);

  const khac = await dangKy("Mẹ Khác");
  const ngoai = await m(`con/${con}/sua`, { tok: khac, body: { namSinh: nam - 10 } });
  assert.equal(ngoai.status, 404, JSON.stringify(ngoai.body));
  assert.equal((await hoSo(con)).nam_sinh, nam - 7);
});
