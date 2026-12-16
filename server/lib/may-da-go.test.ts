// Máy đã rời danh sách mà vẫn gọi về ⇒ đúng một lần báo, không chứa thông tin nhận ra gia đình; các ca bình thường (gỡ từ xa đang chờ, tự khôi phục,
// cài lại, vài lượt gọi dở) không báo. Đồng hồ: gọi thẳng ghiMayDaGoGoi với mốc giờ; lúc gỡ lùi bằng SQL.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const dg = await import("./may-da-go.ts");
const { bangM4b } = await import("./tuan-thu.ts");
const { xuLyMay } = await import("./api-may.ts");
const { sha } = await import("./auth.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
await bangM4b();

const PHUT = 60_000, T0 = new Date("2026-12-16T03:00:00Z");
type Dong = { token_hash: string; ma: string; so_lan: number; ban: string | null; nen: string; ly_do: string | null; bao_luc: Date | null };
const dau = async (tok: string) => (await q<Dong>(`select * from may_da_go where token_hash = $1`, [sha(tok)]))[0];
const luiGo = (tok: string, luc: Date) => q(`update may_da_go set luc = $2 where token_hash = $1`, [sha(tok), luc]);
async function dv(duong: string, tok: string, body: unknown = {}) {
  const r = await xuLyMay(new Request(`http://app.test/api/device/${duong}`, { method: "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify(body) }), duong.split("/"));
  return r.status;
}
const dongBo = (tok: string) => dv("dong-bo", tok, { status: { agent: "windows", version: "0.2.63", cheDo: "chan" } });
let so = 0;
async function may(o: { maMay?: string; fam?: string; con?: string } = {}) {
  const fam = o.fam ?? (await taoNha(`DaGo${++so}`)).fam, con = o.con ?? await g.taoCon(fam, { ten: `Bé Bí Mật ${so}` });
  const r = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "MAY-BI-MAT", "t", Date.now(), o.maMay);
  assert.equal(await dongBo(r.token), 200);
  return { fam, con, id: r.deviceId, tok: r.token };
}
/** Máy gọi mỗi phút trong `phut` phút kể từ `tu`. → số dòng log sự kiện đã in. */
async function goiDeu(tok: string, phut: number, tu: Date) {
  const cu = console.error, log: string[] = [];
  console.error = (...a: unknown[]) => { log.push(a.join(" ")); };
  try { for (let i = 0; i < phut; i++) await dg.ghiMayDaGoGoi(tok, new Date(+tu + i * PHUT)); } finally { console.error = cu; }
  return log.filter((x) => x.includes("may_da_go_van_goi"));
}

test("xoá bằng đường bất kỳ (kể cả câu SQL trực tiếp) ⇒ có dấu; gọi mỗi phút cả ngày ⇒ đúng MỘT sự kiện, không có tên / token", async () => {
  const m = await may();
  assert.equal(await dau(m.tok), undefined);
  await q(`delete from devices where id = $1`, [m.id]);
  assert.equal(await dongBo(m.tok), 401);
  assert.equal((await dau(m.tok)).so_lan, 1, "lượt gọi thật qua API được đếm");
  await q(`update may_da_go set so_lan = 0, goi_dau = null, goi_cuoi = null`); await luiGo(m.tok, T0);
  const log = await goiDeu(m.tok, 1440, new Date(+T0 + PHUT));
  assert.equal(log.length, 1);
  const x = JSON.parse(log[0]);
  assert.deepEqual([x.suKien, x.ma, x.nen, x.ban, x.lyDo], ["may_da_go_van_goi", dg.maMayBam(m.id), "windows", "0.2.63", "khong_ro"]);
  for (const kin of [m.tok, sha(m.tok), m.id, m.fam, m.con, "BI-MAT", "Bí Mật"]) assert.ok(!log[0].includes(kin), `lộ ${kin}`);
  const d = await dau(m.tok);
  assert.equal(d.so_lan, 1440);
  assert.ok(d.bao_luc);
});

test("dưới ngưỡng ⇒ không báo: vài lượt gọi dở, gọi dồn dập ngay sau khi gỡ, chưa qua thời gian tự khôi phục", async () => {
  const m = await may();
  await q(`delete from devices where id = $1`, [m.id]); await luiGo(m.tok, T0);
  assert.equal((await goiDeu(m.tok, 85, T0)).length, 0, "85 phút đầu: có thể đang tự khôi phục");
  assert.equal((await dau(m.tok)).bao_luc, null);
  assert.equal((await goiDeu(m.tok, 10, new Date(+T0 + 86 * PHUT))).length, 1);
  const n = await may();
  await q(`delete from devices where id = $1`, [n.id]); await luiGo(n.tok, T0);
  assert.equal((await goiDeu(n.tok, 9, new Date(+T0 + 600 * PHUT))).length, 0, "9 lượt");
  assert.equal((await goiDeu(n.tok, 15, new Date(+T0 + 610 * PHUT))).length, 0, "24 lượt nhưng chưa kéo dài 30 phút");
});

test("gỡ từ xa đang chờ máy nhận lệnh ⇒ token còn dùng được, không có dấu; token lạ ⇒ không ghi dòng nào", async () => {
  const m = await may();
  await q(`insert into lenh_may(id, family_id, device_id, token_hash, loai) values ('l-dago', $1, $2, $3, 'go')`, [m.fam, m.id, sha(m.tok)]);
  for (let i = 0; i < 12; i++) assert.equal(await dongBo(m.tok), 200);
  assert.equal(await dau(m.tok), undefined);
  const truoc = (await q(`select 1 from may_da_go`)).length;
  assert.equal(await dongBo("token-la"), 401);
  assert.equal((await q(`select 1 from may_da_go`)).length, truoc);
});

test("máy trùng mã bị cất rồi tự về ⇒ dấu biến mất; cất mà KHÔNG về được ⇒ báo với lý do riêng", async () => {
  const ma = "ab".repeat(32), a = await may({ maMay: ma });
  const b = await may({ maMay: ma, fam: a.fam, con: a.con });
  assert.ok(await dau(a.tok), "cất = token hết hiệu lực");
  await q(`update may_tam_go set luc = luc - interval '6 minutes' where device_id = $1`, [a.id]);
  assert.equal(await dongBo(a.tok), 200);
  assert.equal(await dau(a.tok), undefined);
  assert.equal(await dongBo(b.tok), 200);
  const c = await may({ maMay: "cd".repeat(32) });
  await may({ maMay: "cd".repeat(32), fam: c.fam, con: c.con });
  await luiGo(c.tok, T0);
  const log = await goiDeu(c.tok, 120, new Date(+T0 + PHUT));
  assert.equal(log.length, 1);
  assert.equal(JSON.parse(log[0]).lyDo, "trung_ma_chua_khoi_phuc");
});

test("đổi token của cùng dòng máy ⇒ token cũ có dấu, token mới không; dấu cũ 180 ngày không gọi ⇒ dọn", async () => {
  const m = await may();
  await q(`update devices set token_hash = $2 where id = $1`, [m.id, sha("moi-toanh")]);
  assert.equal((await dau(m.tok)).ma, dg.maMayBam(m.id));
  assert.equal(await dau("moi-toanh"), undefined);
  await q(`update devices set name = 'x' where id = $1`, [m.id]);
  assert.equal(await dongBo("moi-toanh"), 200);
  await luiGo(m.tok, new Date(+T0 - 181 * 86_400_000));
  await dg.donMayDaGo(T0);
  assert.equal(await dau(m.tok), undefined);
});

test("gỡ qua đường có sự kiện ⇒ lý do lấy từ sự kiện của đúng máy đó", async () => {
  const m = await may(), k = await may();
  await g.goMay(k.fam, k.id);
  await luiGo(k.tok, T0);
  assert.equal(JSON.parse((await goiDeu(k.tok, 120, new Date(+T0 + PHUT)))[0]).lyDo, "go_may", "máy gỡ thường không bị ghi là đường xoá lạ");
  await q(`insert into events(id, family_id, device_id, loai, chi_tiet) values ('e-dago', $1, $2, 'go_may', '{"cach":"xoa_han"}')`, [m.fam, m.id]);
  await q(`delete from devices where id = $1`, [m.id]); await luiGo(m.tok, T0);
  const log = await goiDeu(m.tok, 120, new Date(+T0 + PHUT));
  assert.equal(JSON.parse(log[0]).lyDo, "go_may:xoa_han");
});
