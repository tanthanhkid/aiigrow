// #1464: hai máy cùng gửi lần cuối — tranh chấp thật trên nhiều kết nối, cần AIIGROW_TEST_PG_URL (CSDL thử riêng), không đặt thì bỏ qua.
import { after, test } from "node:test";
import assert from "node:assert/strict";

const URL_PG = process.env.AIIGROW_TEST_PG_URL;
(process.env as Record<string, string>).NODE_ENV = "test";
if (URL_PG) process.env.DATABASE_URL = URL_PG; else delete process.env.DATABASE_URL;

const NOW = new Date("2026-12-28T03:00:00.000Z");
const hong = (kq: PromiseSettledResult<unknown>[]) => kq.flatMap((x) => (x.status === "rejected" ? [String((x.reason as { ma?: string }).ma)] : []));

test("hai máy cùng gửi lần cuối ⇒ chỉ một bài vào (hai lượt khác nhau, hoặc cùng một lượt)", { skip: !URL_PG && "cần AIIGROW_TEST_PG_URL" }, async () => {
  const kh = await import("./ke-hoach.ts"), nv = await import("./nhiem-vu.ts"), g = await import("./gia-dinh.ts"), { newId, q } = await import("./db.ts");
  const { anhGia, taoNha } = await import("./test-fixtures/nha.ts");
  const { fam, bm } = await taoNha(), con = await g.taoCon(fam, { ten: "An" });
  const viec = Array.from({ length: 8 }, (_, i) => ({ ten: `Việc ${i}`, soLan: 2, cach: "anh" }));
  const { id } = await kh.lapKeHoach(con, { khoa: "lam", loai: "tuan", ngay: "2026-12-28", viec, gui: true }, NOW);
  const ds = await q<{ id: string }>(`select id from ke_hoach_viec where ke_hoach_id = $1`, [id]);
  await kh.duyetKeHoach(fam, id, bm, { ban: 1, viec: ds.map((x) => ({ id: x.id, sao: 5 })) }, NOW);
  for (const [i, { id: task }] of (await q<{ id: string }>(`select id from tasks where ke_hoach_id = $1`, [id])).entries()) {
    const gui = (luot: string, may: string) => nv.nop(con, luot, { anh: [anhGia(`${task}-${may}`)] }, NOW);
    const [a, b] = await Promise.all([nv.batDau(con, task, NOW), nv.batDau(con, task, NOW)]);
    assert.equal(a, b, "hai máy cùng bắt đầu ⇒ một lượt");
    assert.deepEqual(hong(await Promise.allSettled([gui(a, "m1"), gui(b, "m2")])), ["da_nop"]);
    // lần cuối: mỗi máy giữ một lượt riêng
    const luot = [newId(), newId()];
    for (const l of luot) await q(`insert into submissions(id, task_id, child_id, trang_thai, bat_dau_luc) values ($1,$2,$3,'dang_lam',$4)`, [l, task, con, NOW]);
    assert.deepEqual(hong(await Promise.allSettled(luot.map((l) => gui(l, l)))), ["du_so_lan"], `việc ${i}`);
    assert.equal((await q(`select 1 from submissions where task_id = $1 and trang_thai = 'cho_duyet'`, [task])).length, 2);
  }
});

after(() => { if (URL_PG) setImmediate(() => process.exit(0)); });
