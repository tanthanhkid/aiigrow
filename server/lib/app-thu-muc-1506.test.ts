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

test("app_chua_mo: cảnh báo chú ý có tên app, cùng mã không báo đôi; tên lạ ⇒ câu chung", async () => {
  const { fam, token } = await nha();
  const bao = async (ma: string, chiTiet: object) => (await dv(token, "su-kien", { ds: [{ ma, loai: "app_chua_mo", luc: "2026-12-29T08:00:00Z", chiTiet }] })).body.nhan;
  assert.equal(await bao("m1", { app: "hocve.exe" }), 1);
  assert.equal(await bao("m1", { app: "hocve.exe" }), 0);
  assert.equal(await bao("m2", { app: "<b>x</b>\n" }), 1);
  assert.equal(await bao("m3", {}), 1);
  const cb = await q<{ loai: string; muc: string; noi_dung: string }>(`select loai, muc, noi_dung from alerts where family_id = $1 order by created_at, id`, [fam]);
  assert.equal(cb.length, 3);
  assert.ok(cb.every((x) => x.loai === "may_app_chua_mo" && x.muc === "chu_y"));
  assert.equal(cb.filter((x) => x.noi_dung.startsWith("App hocve.exe Ba Mẹ đã cho chưa mở được trên ")).length, 1);
  assert.equal(cb.filter((x) => x.noi_dung.startsWith("Một app Ba Mẹ đã cho chưa mở được trên ")).length, 2);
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
