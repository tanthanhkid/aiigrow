// #967 — lệnh khoá / mở máy lúc máy Con mất mạng: máy chủ trả `choMang` để app báo «Đã gửi — <máy> sẽ nhận khi có mạng» thay vì «Đã mở lại máy».
// Máy im lặng > 10 phút (Windows / Mac / Android) ⇒ chưa nhận; máy vừa đồng bộ ⇒ không có trong danh sách. Mốc giờ đặt thẳng vào last_seen (không chờ đồng hồ thật).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { taoPhien } = await import("./auth.ts");
const { xuLyM } = await import("./api-m.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { q } = await import("./db.ts");
const { mayChoMang } = await import("./may-mat-mang.ts");

async function m(duong: string, tok: string, body: unknown) {
  const r = await xuLyM(new Request(`http://app.test/api/m/${duong}`, {
    method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify(body),
  }), duong.split("/"));
  return { status: r.status, body: await r.json() };
}

test("con/:id/khoa + may/:id/khoa: máy mất mạng ⇒ choMang có tên máy; máy vừa đồng bộ ⇒ rỗng / false", async () => {
  const { fam, bm } = await taoNha("Mẹ Hà");
  const con = await g.taoCon(fam, { ten: "Ken" });
  const tok = await taoPhien(bm);
  const lap = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop của Ken");
  const may = (await q<{ id: string }>(`select id from devices where family_id = $1`, [fam]))[0].id;

  // máy vừa báo về ⇒ lệnh tới ngay
  await q(`update devices set last_seen = now() where id = $1`, [may]);
  let r = await m(`con/${con}/khoa`, tok, { khoa: false });
  assert.deepEqual([r.status, r.body.choMang], [200, []]);
  r = await m(`may/${may}/khoa`, tok, { khoa: false });
  assert.deepEqual([r.status, r.body.choMang, r.body.khoa], [200, false, false]);

  // máy im 25 phút ⇒ chưa nhận
  await q(`update devices set last_seen = now() - interval '25 minutes' where id = $1`, [may]);
  r = await m(`con/${con}/khoa`, tok, { khoa: false });
  assert.deepEqual(r.body.choMang, ["Laptop của Ken"], "mở lại máy lúc máy mất mạng ⇒ app báo «Đã gửi»");
  r = await m(`con/${con}/khoa`, tok, { khoa: true });
  assert.deepEqual([r.body.soMay, r.body.choMang], [1, ["Laptop của Ken"]]);
  r = await m(`may/${may}/khoa`, tok, { khoa: true });
  assert.deepEqual([r.body.khoa, r.body.choMang], [true, true]);
  assert.ok(lap.token);
});

test("mayChoMang theo mốc giờ truyền vào: 9 phút chưa tính, 11 phút tính; iPad quá 4 phút là chưa nhận (#1071); máy chưa liên lạc không tính", async () => {
  const { fam } = await taoNha("Ba Nam");
  const con = await g.taoCon(fam, { ten: "Su" });
  await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "PC của Su");
  await g.ghepMay(await g.taoMaGhep(fam, con, "ios"), "ios", "iPad của Su");
  const now = new Date("2026-12-04T10:00:00Z");
  await q(`update devices set last_seen = $2 where family_id = $1`, [fam, new Date("2026-12-04T09:51:00Z")]);
  assert.deepEqual(await mayChoMang(fam, { con }, now), ["iPad của Su"], "app trên iPad không mở ⇒ lệnh khoá chưa tới, không báo «Đã khoá»");
  await q(`update devices set last_seen = $2 where family_id = $1`, [fam, new Date("2026-12-04T09:57:00Z")]);
  assert.deepEqual(await mayChoMang(fam, { con }, now), [], "iPad đang mở app: nhịp 3 phút");
  await q(`update devices set last_seen = $2 where family_id = $1`, [fam, new Date("2026-12-04T09:49:00Z")]);
  assert.deepEqual(await mayChoMang(fam, { con }, now), ["PC của Su", "iPad của Su"]);
  await q(`update devices set last_seen = null where family_id = $1`, [fam]);
  assert.deepEqual(await mayChoMang(fam, { con }, now), []);
});
