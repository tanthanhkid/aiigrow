// #1506 (tiếp): máy báo app Ba Mẹ đã cho mà chưa kiểm được chữ ký; danh sách đủ app «Tính phút»; tệp mang tên app đã cho mà không phải app đó xin riêng.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { xuLyM } = await import("./api-m.ts");
const { xuLyMay } = await import("./api-may.ts");
const { taoPhien } = await import("./auth.ts");
const { q } = await import("./db.ts");
const { theoMaKyTu } = await import("./agent-windows.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const goi = (xuLy: (r: Request, p: string[]) => Promise<Response>, goc: string) => async (tok: string, duong: string, body: unknown = {}) => {
  const r = await xuLy(new Request(`http://x/api/${goc}/${duong}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify(body) }), duong.split("/"));
  return { status: r.status, body: (await r.json()) as any };
};
const m = goi(xuLyM, "m"), dv = goi(xuLyMay, "device");
async function nha() {
  const { fam, bm } = await taoNha("Lan");
  const con = await g.taoCon(fam, { ten: "Bi" });
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "PC Bi");
  return { fam, con, tok: await taoPhien(bm), token: may.token as string };
}

test("app_chua_mo: nhiều app cùng lỗi ⇒ một cảnh báo ghi đủ tên và việc cần làm; đã đọc ⇒ cảnh báo mới; cùng mã không tính lại", async () => {
  const { fam, token } = await nha();
  const bao = async (...ds: [string, object][]) => (await dv(token, "su-kien", { ds: ds.map(([ma, chiTiet]) => ({ ma, loai: "app_chua_mo", luc: "2026-12-29T08:00:00Z", chiTiet })) })).body.nhan;
  const cb = () => q<{ id: string; loai: string; muc: string; noi_dung: string }>(`select id, loai, muc, noi_dung from alerts where family_id = $1 order by created_at, id`, [fam]);
  assert.equal(await bao(["m1", { app: "hocve.exe" }]), 1);
  assert.equal(await bao(["m1", { app: "hocve.exe" }]), 0);
  let ds = await cb();
  assert.equal(ds.length, 1);
  assert.deepEqual([ds[0].loai, ds[0].muc], ["may_app_chua_mo", "chu_y"]);
  assert.match(ds[0].noi_dung, /^App hocve\.exe Ba Mẹ đã cho chưa mở được trên /);
  assert.match(ds[0].noi_dung, /Con mở app rồi bấm xin/);
  assert.equal(await bao(["m2", { app: "hocdan.exe" }], ["m3", { app: "hocdan.exe" }], ["m4", { app: "<b>x</b>\n" }], ["m5", { app: "c.exe" }], ["m6", { app: "d.exe" }]), 5);
  ds = await cb();
  assert.equal(ds.length, 1, "gộp vào cảnh báo chưa đọc");
  assert.match(ds[0].noi_dung, /^App hocve\.exe, hocdan\.exe, c\.exe và 2 app khác Ba Mẹ/);
  await q(`update alerts set da_doc = true where family_id = $1`, [fam]);
  assert.equal(await bao(["m7", {}]), 1);
  ds = await cb();
  assert.equal(ds.length, 2);
  assert.match(ds[1].noi_dung, /^Một app Ba Mẹ đã cho/);
});

test("app đã cho mà không tin được chữ ký: xin đúng tệp máy đã báo ⇒ chờ Ba Mẹ, đồng ý thì máy nhận băm", async () => {
  const { tok, token } = await nha();
  const sha = "a1".repeat(32);
  await dv(token, "ung-dung", { du: true, bam: "d".repeat(64), ds: [{ khoa: "tuky", muc: "tuky.exe", ten: "Tự Ký", nguon: "registry", sha256: sha, duongDan: "C:\\Users\\Be\\AppData\\Local\\Programs\\TuKy\\tuky.exe" }] });
  const x0 = (await dv(token, "xin-duyet", { muc: "tuky.exe", ten: "Tự Ký" })).body;
  assert.equal((await m(tok, `yeu-cau/${x0.id}/dong-y`, { nhom: "khong_tinh_phut" })).status, 200);
  const x = (await dv(token, "xin-duyet", { muc: "tuky.exe", ten: "tuky", sha256: sha, kyBoi: "" })).body;
  assert.equal(x.trang_thai, "cho", "app đã trong danh sách nhưng tệp này chưa được đồng ý");
  assert.equal((await m(tok, `yeu-cau/${x.id}/dong-y`, { nhom: "khong_tinh_phut" })).status, 200);
  assert.deepEqual((await dv(token, "dong-bo")).body.windows.boCai, [{ ten: x.muc, sha256: sha }]);
});

test("appDaCho: chỉ gửi khi có mục ngoài 40 mục playChoices, gồm mọi app «Tính phút», không gồm trang web", async () => {
  const { fam, con, token } = await nha();
  const them = (ds: string[]) => q(`insert into app_rules (family_id, child_id, muc, ten, loai, nhom) select $1, $2, x, x, 'giai_tri', 'game' from unnest($3::text[]) x`, [fam, con, ds]);
  const win = async () => (await dv(token, "dong-bo")).body.windows;
  const app = Array.from({ length: 39 }, (_, i) => `a${String(i).padStart(2, "0")}.exe`);
  await them([...app, "zz.example"]);
  assert.equal("appDaCho" in await win(), false, "đủ trong playChoices ⇒ gói như cũ");
  await them(["zzcuoi.exe"]);
  const w = await win();
  assert.equal(w.playChoices.length, 40, "agent cũ vẫn nhận đúng 40 mục");
  assert.equal(w.playChoices.includes("zzcuoi.exe"), false);
  assert.deepEqual(w.appDaCho, [...app, "zzcuoi.exe"]);
});

test("thứ tự danh sách app gửi agent: theo mã ký tự, y như `.sort()` mặc định", () => {
  const ds = ["zalo.exe", "a.exe", "ápp.exe", "đ.exe", "B.exe", "a-b.exe", "ab.exe", "10.exe", "9.exe", "\u{1F600}.exe", "\uFF21.exe", "a.exe"];
  assert.deepEqual([...ds].sort(theoMaKyTu), [...ds].sort());
});

test("tệp mang tên app Ba Mẹ đã cho ⇒ lời xin riêng, đồng ý thì chỉ thêm đúng tệp đó", async () => {
  const { con, tok, token } = await nha();
  const ds = [{ khoa: "hocve", muc: "hocve.exe", ten: "Học Vẽ", nguon: "registry", duongDan: "C:\\Users\\Be\\AppData\\Local\\Programs\\HocVe\\hocve.exe" }];
  await dv(token, "ung-dung", { du: true, bam: "d".repeat(64), ds });
  const x0 = (await dv(token, "xin-duyet", { muc: "hocve.exe", ten: "Học Vẽ" })).body;
  assert.equal((await m(tok, `yeu-cau/${x0.id}/dong-y`, { nhom: "khong_tinh_phut" })).status, 200);
  const sha = "e".repeat(64);
  const x = (await dv(token, "xin-duyet", { muc: "hocve.exe", ten: "hocve", sha256: sha, kyBoi: "" })).body;
  assert.equal(x.trang_thai, "cho");
  assert.notEqual(x.muc, "hocve.exe");
  assert.equal((await dv(token, "dong-bo")).body.windows.boCai?.length ?? 0, 0, "chưa đồng ý ⇒ chưa có băm nào");
  assert.equal((await m(tok, `yeu-cau/${x.id}/dong-y`, { nhom: "khong_tinh_phut" })).status, 200);
  assert.deepEqual((await dv(token, "dong-bo")).body.windows.boCai, [{ ten: x.muc, sha256: sha }]);
  assert.equal((await q(`select 1 from app_rules where child_id = $1 and muc = 'hocve.exe' and cardinality(bo_cai) > 0`, [con])).length, 0);
});
