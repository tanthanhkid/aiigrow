// #1336: hai máy Windows khác nhau cài từ cùng một ảnh (trùng MachineGuid ⇒ trùng maMay, thường trùng cả tên máy) phải cùng tồn tại; ghép lại
// chính máy đó không sinh dòng trùng; máy sang nhà khác thì nhà cũ hết quyền. Giả lập «cùng một máy» = sau khi ghép lại KHÔNG dùng token cũ nữa.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const lm = await import("./lenh-may.ts");
const tm = await import("./may-trung-ma.ts");
const { bangM4b } = await import("./tuan-thu.ts");
const { xuLyMay } = await import("./api-may.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
await bangM4b();

async function dv(duong: string, o: { tok?: string; body?: unknown } = {}) {
  const req = new Request(`http://app.test/api/device/${duong}`, {
    method: "POST", headers: { "content-type": "application/json", ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) }, body: JSON.stringify(o.body ?? {}),
  });
  const r = await xuLyMay(req, duong.split("/"));
  return { status: r.status, body: await r.json() as any };
}
type Ghep = { deviceId: string; token: string };
let soMa = 0;
const maMoi = () => (++soMa).toString(16).padStart(64, "0");
async function nha(ten: string) {
  const { fam } = await taoNha(ten);
  return { fam, con1: await g.taoCon(fam, { ten: `${ten} Một` }), con2: await g.taoCon(fam, { ten: `${ten} Hai` }) };
}
async function ghep(fam: string, con: string, maMay: string, tenMay = "DESKTOP-ANH"): Promise<Ghep> {
  const r = await dv("ghep", { body: { ma: await g.taoMaGhep(fam, con, "windows"), nen: "windows", tenMay, maMay } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body;
}
const dongBo = async (m: Ghep) => (await dv("dong-bo", { tok: m.token, body: { status: { agent: "windows", cheDo: "chan" } } })).status;
const dsMay = async (fam: string) => (await q<{ id: string }>(`select id from devices where family_id = $1`, [fam])).map((x) => x.id).sort();
const conCua = async (id: string) => (await q<{ child_id: string | null }>(`select child_id from devices where id = $1`, [id]))[0]?.child_id;
/** Lùi lúc cất máy qua khoảng đệm khôi phục (DEM_KHOI_PHUC_MS). */
const quaDem = (id: string) => q(`update may_tam_go set luc = luc - interval '6 minutes' where device_id = $1`, [id]);
const soSuKien = async (fam: string, loai: string) => (await q(`select 1 from events where family_id = $1 and loai = $2`, [fam, loai])).length;

test("cùng nhà, khác Con, trùng cả maMay lẫn tên máy ⇒ cả hai còn trong nhà, hai token độc lập, không báo chuyển nhà", async () => {
  const { fam, con1, con2 } = await nha("KhacCon"), ma = maMoi();
  const a = await ghep(fam, con1, ma);
  assert.equal(await dongBo(a), 200);
  const b = await ghep(fam, con2, ma);
  assert.deepEqual(await dsMay(fam), [a.deviceId, b.deviceId].sort(), "máy A không mất kể cả khi đang tắt");
  for (const m of [b, a, b]) assert.equal(await dongBo(m), 200);
  assert.deepEqual([await conCua(a.deviceId), await conCua(b.deviceId)], [con1, con2]);
  assert.equal(await soSuKien(fam, "may_chuyen_nha"), 0);
  // ghép lại A (khôi phục / cài lại) ⇒ thay đúng dòng A, không đụng B
  const a2 = await ghep(fam, con1, ma);
  for (const m of [a2, b]) assert.equal(await dongBo(m), 200);
  assert.deepEqual(await dsMay(fam), [a2.deviceId, b.deviceId].sort());
});

test("gói cài (ghep-goi) đi cùng đường: khác Con trùng maMay ⇒ giữ cả hai", async () => {
  const { fam, con1, con2 } = await nha("GoiCai"), ma = maMoi();
  const a = await ghep(fam, con1, ma);
  const gc = await lm.taoGoiCai(fam, { con: con2, nen: "windows" }, "https://app.test");
  const b = (await dv("ghep-goi", { body: { token: gc.token, nen: "windows", tenMay: "DESKTOP-ANH", maMay: ma } })).body as Ghep;
  for (const m of [a, b]) assert.equal(await dongBo(m), 200);
  assert.deepEqual(await dsMay(fam), [a.deviceId, b.deviceId].sort());
});

test("cùng nhà, cùng Con, khác tên máy ⇒ giữ cả hai; Ba Mẹ đổi tên hiển thị không làm máy ghép lại thành dòng trùng", async () => {
  const { fam, con1 } = await nha("KhacTen"), ma = maMoi();
  const a = await ghep(fam, con1, ma, "PC-PHONG-KHACH");
  const b = await ghep(fam, con1, ma, "PC-PHONG-NGU");
  for (const m of [a, b]) assert.equal(await dongBo(m), 200);
  assert.equal((await dsMay(fam)).length, 2);

  const ma2 = maMoi(), n = await nha("DoiTen");
  const c = await ghep(n.fam, n.con1, ma2);
  await g.doiTenMay(n.fam, c.deviceId, "Máy học bài");
  const c2 = await ghep(n.fam, n.con1, ma2, "desktop-anh");
  assert.deepEqual(await dsMay(n.fam), [c2.deviceId]);
  // máy ghép trước #1336 (chưa có ten_ghep): so với tên trong sự kiện ghép
  await q(`update devices set ten_ghep = null where id = $1`, [c2.deviceId]);
  await g.doiTenMay(n.fam, c2.deviceId, "Máy học bài");
  const c3 = await ghep(n.fam, n.con1, ma2);
  assert.deepEqual(await dsMay(n.fam), [c3.deviceId]);
});

test("cùng nhà, cùng Con, trùng cả tên: máy kia còn chạy ⇒ tự về sau khi máy mới đồng bộ, cùng id + token + Con + tên + bí mật mã offline", async () => {
  const { fam, con1 } = await nha("CungCon"), ma = maMoi();
  const a = await ghep(fam, con1, ma);
  assert.equal(await dongBo(a), 200);
  await g.doiTenMay(fam, a.deviceId, "Máy phòng khách");
  await q(`update devices set offline_secret = 'bi-mat-a' where id = $1`, [a.deviceId]);
  await q(`insert into requests(id, child_id, device_id, loai, gia_tri, het_han) values ('xin1336', $1, $2, 'mo_web', 'vidu.vn', '2099-01-01')`, [con1, a.deviceId]);
  const b = await ghep(fam, con1, ma);
  assert.deepEqual(await dsMay(fam), [b.deviceId]);
  await quaDem(a.deviceId);
  assert.equal(await dongBo(a), 401, "máy mới chưa đồng bộ: có thể là dịch vụ cũ của chính máy đang cài");
  assert.equal(await dongBo(b), 200);
  // hai yêu cầu song song của máy A ⇒ khôi phục đúng một lần
  assert.deepEqual(await Promise.all([dongBo(a), dongBo(a)]), [200, 200]);
  assert.equal(await dongBo(b), 200);
  assert.deepEqual(await dsMay(fam), [a.deviceId, b.deviceId].sort());
  const d = (await q<{ name: string; child_id: string; dung_chung: boolean; offline_secret: string; ma_may: string }>(`select * from devices where id = $1`, [a.deviceId]))[0];
  assert.deepEqual([d.name, d.child_id, d.dung_chung, d.offline_secret, d.ma_may], ["Máy phòng khách", con1, false, "bi-mat-a", ma]);
  assert.equal((await q<{ device_id: string }>(`select device_id from requests where id = 'xin1336'`))[0].device_id, a.deviceId, "lời xin về lại máy A");
  assert.equal((await q(`select 1 from may_tam_go where device_id = $1`, [a.deviceId])).length, 0);
  assert.equal(await soSuKien(fam, "may_tro_lai"), 1);
  assert.deepEqual((await q<{ loai: string }>(`select loai from alerts where family_id = $1 and device_id = $2`, [fam, a.deviceId])).map((x) => x.loai), ["may_tro_lai"],
    "cảnh báo «vừa được ghép lại» báo nhầm đã bỏ");
});

test("ghép lại chính máy đó nhiều lần ⇒ luôn một dòng, token cũ hết hiệu lực", async () => {
  const { fam, con1 } = await nha("GhepLai"), ma = maMoi();
  let cuoi = await ghep(fam, con1, ma);
  for (let i = 0; i < 3; i++) {
    assert.equal(await dongBo(cuoi), 200);
    cuoi = await ghep(fam, con1, ma);
    assert.deepEqual(await dsMay(fam), [cuoi.deviceId]);
  }
  assert.equal(await dongBo(cuoi), 200);
  assert.equal((await dv("dong-bo", { tok: "token-la" })).status, 401);
});

test("máy chuyển nhà: nhà cũ hết máy, không điều khiển được máy ở nhà mới; máy KHÁC trùng maMay ở nhà cũ còn chạy ⇒ về nhà cũ, không đụng nhà mới", async () => {
  const A = await nha("NhaA"), B = await nha("NhaB"), ma = maMoi();
  const cu = await ghep(A.fam, A.con1, ma);
  assert.equal(await dongBo(cu), 200);
  const moi = await ghep(B.fam, B.con1, ma);
  assert.deepEqual([await dsMay(A.fam), await dsMay(B.fam)], [[], [moi.deviceId]]);
  assert.equal(await g.mayTuToken(cu.token), undefined);
  await assert.rejects(g.doiTenMay(A.fam, moi.deviceId, "x"), (e: any) => e.ma === "khong_thay");
  assert.equal(await dongBo(moi), 200);
  assert.deepEqual(await dsMay(A.fam), [], "máy đã chuyển chỉ dùng token mới ⇒ nhà cũ không có lại máy");

  await quaDem(cu.deviceId);
  // token cũ vẫn được gọi ⇒ đó là một máy khác, về đúng nhà A; máy ở nhà B không đổi
  assert.equal(await dongBo(cu), 200);
  assert.deepEqual([await dsMay(A.fam), await dsMay(B.fam)], [[cu.deviceId], [moi.deviceId]]);
  assert.equal(await conCua(cu.deviceId), A.con1);
  assert.equal(await dongBo(moi), 200);
  assert.ok(!(await q<{ noi_dung: string }>(`select noi_dung from alerts where family_id = $1`, [A.fam])).some((x) => x.noi_dung.includes("NhaB")), "không lộ nhà mới");
  // sau đó chuyển nhà THẬT ⇒ nhà A vẫn được báo
  await ghep(B.fam, B.con2, ma);
  assert.deepEqual(await dsMay(A.fam), []);
  assert.equal((await q(`select 1 from alerts where family_id = $1 and loai = 'may_chuyen_nha'`, [A.fam])).length, 1);
});

test("lượt gọi dở của dịch vụ cũ ngay sau khi ghép lại ⇒ không sinh máy ma; ghép lại liền hai lần ⇒ chờ máy mới nhất đồng bộ", async () => {
  const { fam, con1 } = await nha("GoiDo"), ma = maMoi();
  const a = await ghep(fam, con1, ma);
  assert.equal(await dongBo(a), 200);
  const b = await ghep(fam, con1, ma);
  assert.equal(await dongBo(b), 200);
  assert.equal(await dongBo(a), 401, "còn trong khoảng đệm");
  const c = await ghep(fam, con1, ma);
  await quaDem(a.deviceId);
  assert.equal(await dongBo(a), 401, "máy C chưa đồng bộ");
  assert.deepEqual(await dsMay(fam), [c.deviceId]);
  assert.equal(await dongBo(c), 200);
  assert.equal(await dongBo(a), 200);
  assert.deepEqual(await dsMay(fam), [a.deviceId, c.deviceId].sort());
});

test("bản chụp cất trước khi bảng có thêm cột not null ⇒ vẫn khôi phục được, cột mới nhận mặc định", async () => {
  const { fam, con1 } = await nha("CotMoi"), ma = maMoi();
  const a = await ghep(fam, con1, ma);
  assert.equal(await dongBo(a), 200);
  const b = await ghep(fam, con1, ma);
  assert.equal(await dongBo(b), 200);
  await quaDem(a.deviceId);
  await q(`update may_tam_go set may = may - 'khoa_may', tuan_thu = tuan_thu - 'van_de' where device_id = $1`, [a.deviceId]);
  assert.equal(await dongBo(a), 200);
  assert.deepEqual((await q<{ khoa_may: unknown }>(`select khoa_may from devices where id = $1`, [a.deviceId]))[0].khoa_may, {});
});

test("máy mới ghép xong mà không bao giờ đồng bộ ⇒ quá hạn ghép lại (60 phút) máy cũ vẫn về được; Con đã xoá ⇒ về mà chưa gắn Con", async () => {
  const { fam, con1, con2 } = await nha("QuaHan"), ma = maMoi();
  const a = await ghep(fam, con1, ma);
  await ghep(fam, con1, ma);
  const luc = new Date((await q<{ luc: Date }>(`select luc from may_tam_go where device_id = $1`, [a.deviceId]))[0].luc).getTime();
  assert.equal(await tm.khoiPhucMay(a.token, new Date(luc + g.GHEP_LAI_MS - 1)), undefined);
  await q(`delete from children where id = $1`, [con1]);
  const m = await tm.khoiPhucMay(a.token, new Date(luc + g.GHEP_LAI_MS + 1));
  assert.deepEqual([m?.id, m?.child_id, m?.dung_chung], [a.deviceId, null, true]);
  assert.ok(con2);
});

test("cron: dòng giữ lại mà im từ lúc máy sau ghép vào > 30 ngày ⇒ cất; máy bật lên thì tự về; máy có liên lạc sau đó không bị cất", async () => {
  const { fam, con1, con2 } = await nha("Cron"), ma = maMoi();
  const a = await ghep(fam, con1, ma);
  assert.equal(await dongBo(a), 200);
  const b = await ghep(fam, con2, ma);
  assert.equal(await dongBo(b), 200);
  const dat = (id: string, tao: string, thay: string) => q(`update devices set created_at = $2, last_seen = $3 where id = $1`, [id, new Date(tao), new Date(thay)]);
  await q(`delete from tuan_thu_may where device_id = any($1::text[])`, [[a.deviceId, b.deviceId]]);
  const NOW = new Date("2026-06-01T00:00:00Z");
  await dat(b.deviceId, "2026-04-10T00:00:00Z", "2026-05-31T00:00:00Z");
  await dat(a.deviceId, "2026-04-01T00:00:00Z", "2026-04-12T00:00:00Z");       // còn liên lạc 2 ngày SAU khi B ghép ⇒ máy khác
  await tm.donMayGhepLai(NOW);
  assert.equal((await dsMay(fam)).length, 2);
  await dat(a.deviceId, "2026-04-01T00:00:00Z", "2026-04-09T00:00:00Z");
  await tm.donMayGhepLai(new Date("2026-05-05T00:00:00Z"));
  assert.equal((await dsMay(fam)).length, 2, "chưa quá 30 ngày");
  await tm.donMayGhepLai(NOW);
  assert.deepEqual(await dsMay(fam), [b.deviceId]);
  assert.equal(await dongBo(a), 200);
  assert.deepEqual(await dsMay(fam), [a.deviceId, b.deviceId].sort());
});
