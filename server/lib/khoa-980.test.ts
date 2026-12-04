// #980 — nhịp máy Con Android (POST /api/device/nhip) mang hạn khoá `chinhSach.khoaHetLuc` + tên máy `chinhSach.may.ten`
// để app Con ghi «Khoá tới HH:MM» và mục «Thông tin máy». Không hạn ⇒ null; mở khoá ⇒ null.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { taoPhien } = await import("./auth.ts");
const { xuLyM } = await import("./api-m.ts");
const { xuLyMay } = await import("./api-may.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

async function goi(f: typeof xuLyM, goc: string, duong: string, o: { tok?: string; body?: unknown } = {}) {
  const r = await f(new Request(`http://app.test/api/${goc}/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  }), duong.split("?")[0].split("/"));
  return { status: r.status, body: await r.json() };
}
const m = (d: string, o?: { tok?: string; body?: unknown }) => goi(xuLyM, "m", d, o);
const dv = (d: string, o?: { tok?: string; body?: unknown }) => goi(xuLyMay, "device", d, o);

test("#980: nhịp Android trả chinhSach.khoaHetLuc (có hạn / không hạn / mở khoá) và chinhSach.may.ten", async () => {
  const { fam, bm } = await taoNha("Mẹ Hoa");
  const con = await g.taoCon(fam, { ten: "Na" });
  const tok = await taoPhien(bm);
  const dt = await g.ghepMay(await g.taoMaGhep(fam, con, "android"), "android", "Điện thoại của Na");
  const nhip = async () => {
    const r = await dv("nhip", { tok: dt.token, body: { thoiDiem: new Date().toISOString() } });
    assert.equal(r.status, 200);
    return r.body.chinhSach;
  };

  const c0 = await nhip();
  assert.deepEqual([c0.khoaNgay, c0.khoaHetLuc, c0.may.ten], [false, null, "Điện thoại của Na"]);

  const den = new Date(Date.now() + 45 * 60_000).toISOString();
  assert.equal((await m(`con/${con}/khoa`, { tok, body: { khoa: true, den } })).status, 200);
  const c1 = await nhip();
  assert.deepEqual([c1.khoaNgay, c1.khoaHetLuc], [true, den], "có hạn ⇒ app Con ghi «Khoá tới HH:MM»");

  assert.equal((await m(`con/${con}/khoa`, { tok, body: { khoa: true } })).status, 200);
  const c2 = await nhip();
  assert.equal(c2.khoaNgay, true);
  assert.ok("khoaHetLuc" in c2, "luôn có trường (agent phân biệt máy chủ cũ)");
  assert.equal(c2.khoaHetLuc, null, "không hạn ⇒ «Khoá tới khi Ba Mẹ mở»");

  assert.equal((await m(`con/${con}/khoa`, { tok, body: { khoa: false } })).status, 200);
  const c3 = await nhip();
  assert.deepEqual([c3.khoaNgay, c3.khoaHetLuc], [false, null]);
});
