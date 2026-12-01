// #902 — khay bé chỉ báo «Ba Mẹ thêm / chặn web» theo tin rõ của máy chủ (không đoán từ chênh lệch danh sách):
// thêm web ⇒ tin them_web đúng tên miền; chặn ⇒ chan_web; mở khoá / mở khẩn cấp ⇒ không có tin web.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { taoPhien } = await import("./auth.ts");
const { xuLyM } = await import("./api-m.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { tinCho, tinWeb } = await import("./hoc-vien.ts");

async function m(duong: string, o: { tok?: string; body?: unknown } = {}) {
  const r = await xuLyM(new Request(`http://app.test/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  }), duong.split("?")[0].split("/"));
  return { status: r.status, body: await r.json() };
}
const web = (ds: Awaited<ReturnType<typeof tinCho>>["ds"]) => ds.filter((x) => x.loai === "them_web" || x.loai === "chan_web");

test("chữ tin web: cho phép / chặn / danh sách nhiều trang; sự kiện cũ không cờ web ⇒ bỏ qua", () => {
  assert.deepEqual(tinWeb("doi_luat_web", { muc: "vio.edu.vn", trang_thai: "giai_tri", them: true }),
    { loai: "them_web", tieu: "Ba Mẹ vừa cho phép thêm web", noi: "vio.edu.vn. Con mở lại trình duyệt nếu trang chưa vào được nhé." });
  assert.deepEqual(tinWeb("doi_luat_web", { muc: "roblox.com", trang_thai: "mac_dinh", chan: true }),
    { loai: "chan_web", tieu: "Ba Mẹ vừa chặn thêm web", noi: "roblox.com. Con mở lại trình duyệt nếu trang chưa đổi nhé." });
  const ds = ["a.com", "b.com", "c.com", "d.com", "e.com"].map((ten) => ({ ten, nhom: "tinh_phut", web: true }));
  assert.equal(tinWeb("them_vao_danh_sach", { ds })?.noi, "a.com, b.com, c.com và 2 trang khác. Con mở lại trình duyệt nếu trang chưa vào được nhé.");
  assert.equal(tinWeb("them_vao_danh_sach", { ds: [{ ten: "Roblox", nhom: "tinh_phut" }] }), null, "app (không cờ web) ⇒ không báo");
});

test("Ba Mẹ thêm web ⇒ bé có tin them_web đúng tên miền; mở khoá / mở khẩn cấp ⇒ không có tin web; chặn ⇒ chan_web", async () => {
  const { fam, bm } = await taoNha("Mẹ Nghi");
  const con = await g.taoCon(fam, { ten: "Bé A" });
  const con2 = await g.taoCon(fam, { ten: "Bé B" });
  const tok = await taoPhien(bm);
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "AIIGROW-CON");

  // khoá rồi mở khoá + mở khẩn cấp: danh sách cho/chặn đổi nhưng KHÔNG có tin web
  await m(`con/${con}/khoa`, { tok, body: { khoa: true, den: new Date(Date.now() + 3_600_000).toISOString() } });
  await m(`con/${con}/khoa`, { tok, body: { khoa: false } });
  assert.equal((await m(`may/${may.deviceId}/mo-khan-cap`, { tok, body: { phut: 15 } })).status, 200);
  assert.equal(web((await tinCho(con, null, may.deviceId)).ds).length, 0, "mở khoá / mở khẩn cấp ⇒ không báo web");

  // thêm trang web (đường web/trang)
  assert.equal((await m(`con/${con}/web/trang`, { tok, body: { muc: "vio.edu.vn", trangThai: "cho_phep" } })).status, 200);
  let w = web((await tinCho(con, null, may.deviceId)).ds);
  assert.equal(w.length, 1);
  assert.deepEqual([w[0].loai, w[0].tieu], ["them_web", "Ba Mẹ vừa cho phép thêm web"]);
  assert.match(w[0].noi, /^vio\.edu\.vn\. Con mở lại/);

  // thêm bằng danh sách (web + app) ⇒ chỉ tên miền được liệt kê
  assert.equal((await m(`con/${con}/danh-sach`, { tok, body: { nhom: "tinh_phut", muc: "youtube.com", kieu: "web" } })).status, 200);
  w = web((await tinCho(con, null, may.deviceId)).ds);
  assert.ok(w.some((x) => x.loai === "them_web" && /^youtube\.com\./.test(x.noi)), "tin danh sách nêu youtube.com, không nêu tên miền đi kèm");
  assert.ok(!w.some((x) => /ggpht|googlevideo|ytimg/.test(x.noi)), "tên miền đi kèm tự sinh không bị liệt kê");

  // chặn (mục đang có luật)
  await m(`con/${con}/web/trang`, { tok, body: { muc: "roblox.com", trangThai: "cho_phep" } });
  assert.equal((await m(`con/${con}/web/trang`, { tok, body: { muc: "roblox.com", trangThai: "chan" } })).status, 200);
  w = web((await tinCho(con, null, may.deviceId)).ds);
  assert.ok(w.some((x) => x.loai === "chan_web" && /^roblox\.com\./.test(x.noi)));

  // lặp lại / bấm đôi / «Bỏ» mục chưa có luật ⇒ không thêm tin
  const truoc = web((await tinCho(con, null, may.deviceId)).ds).length;
  await m(`con/${con}/web/trang`, { tok, body: { muc: "vio.edu.vn", trangThai: "cho_phep" } });
  await m(`con/${con}/web/trang`, { tok, body: { muc: "chua-co-luat.com", trangThai: "chan" } });
  await m(`con/${con}/danh-sach`, { tok, body: { nhom: "khong_tinh_phut", muc: "youtube.com", kieu: "web" } });
  assert.equal(web((await tinCho(con, null, may.deviceId)).ds).length, truoc, "không đổi luật thật ⇒ không tin mới");

  // cả nhà ⇒ Con khác cũng có tin; đặt cho một Con ⇒ Con khác không
  assert.equal(web((await tinCho(con2, null, null)).ds).length, 0, "đặt riêng một Con ⇒ Con khác không có tin");
  assert.equal((await m(`con/${con}/web/trang`, { tok, body: { muc: "khanacademy.org", trangThai: "cho_phep", caNha: true } })).status, 200);
  assert.ok(web((await tinCho(con2, null, null)).ds).some((x) => /^khanacademy\.org\./.test(x.noi)), "cả nhà ⇒ Con khác cũng được báo");
});
