// #1103: «Cần Ba Mẹ để ý» trên Trang chủ của một bé không hiện app mới / mục của máy dùng chung mà bé đó không dùng.
// Mục không gắn Con nhưng gắn máy ⇒ cacCon = các Con nối với máy (device_children); số theo bé (soTheoCon) và soCaNha đếm theo đó.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const cdy = await import("./can-de-y.ts");
const { q } = await import("./db.ts");
const { ghiNoi } = await import("./may-nhieu-con.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

test("app mới của máy dùng chung chỉ lên Trang chủ các bé dùng máy đó, không lên bé khác", async () => {
  const { fam } = await taoNha();
  const an = await g.taoCon(fam, { ten: "An" });
  const binh = await g.taoCon(fam, { ten: "Bình" });
  const ao = await g.taoCon(fam, { ten: "Máy ảo" });
  const may = await g.ghepMay(await g.taoMaGhep(fam, an, "windows"), "windows", "maytinh2");
  await ghiNoi(q, { id: may.deviceId, family_id: fam }, [an, binh]);   // máy chung An + Bình
  await q(`update devices set app_dau_luc = now() - interval '2 hours' where id = $1`, [may.deviceId]);
  await q(`insert into app_may(device_id, khoa, muc, ten, dau_luc) values ($1, 'exe:c:\\games\\roblox.exe', 'robloxplayerbeta.exe', 'Roblox', now() - interval '10 minutes')`, [may.deviceId]);

  const c = await cdy.canDeY(fam);
  const moi = c.ds.filter((x) => x.loai === "app_moi");
  assert.equal(moi.length, 1, JSON.stringify(c.ds));
  assert.equal(moi[0].con, null, "máy chung ⇒ không gắn một bé");
  assert.deepEqual([...(moi[0].cacCon ?? [])].sort(), [an, binh].sort());
  assert.ok(cdy.mucCuaCon(moi[0], an) && cdy.mucCuaCon(moi[0], binh));
  assert.equal(cdy.mucCuaCon(moi[0], ao), false, "bé Máy ảo không dùng máy này");
  // số ở tiêu đề «Cần Ba Mẹ để ý» = số thẻ hiện ra của từng bé
  assert.equal(c.soTheoCon[an], cdy.demCanDeY(c.ds, { con: an, boNopBai: true }));
  assert.ok(c.soTheoCon[binh] >= 1);
  assert.equal(c.soTheoCon[ao] ?? c.soCaNha, cdy.demCanDeY(c.ds, { con: ao, boNopBai: true }));
  assert.equal(cdy.demCanDeY(c.ds, { con: ao, boNopBai: true }), 0);
  assert.equal(c.soCaNha, 0, "mục máy chung không còn là mục cả nhà");
});

test("mucCuaCon: gắn bé ⇒ đúng bé; không gắn bé, không cacCon ⇒ mọi bé (cả nhà)", () => {
  assert.equal(cdy.mucCuaCon({ con: "a" }, "a"), true);
  assert.equal(cdy.mucCuaCon({ con: "a" }, "b"), false);
  assert.equal(cdy.mucCuaCon({ con: null }, "b"), true);
  assert.equal(cdy.mucCuaCon({ con: null, cacCon: ["a"] }, "b"), false);
});
