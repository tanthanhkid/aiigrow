// #1461: tranh chấp thật trên nhiều kết nối (PGlite một kết nối không lộ ra) — cần AIIGROW_TEST_PG_URL (CSDL thử riêng), không đặt thì bỏ qua.
import { after, test } from "node:test";
import assert from "node:assert/strict";

const URL_PG = process.env.AIIGROW_TEST_PG_URL;
(process.env as Record<string, string>).NODE_ENV = "test";
if (URL_PG) process.env.DATABASE_URL = URL_PG; else delete process.env.DATABASE_URL;

const NOW = new Date("2026-12-28T03:00:00.000Z");
const VIEC = [{ ten: "Rửa chén", soLan: 3, cach: "anh" }, { ten: "Đọc truyện", soLan: 2, cach: "ghi_am" }];
const skip = !URL_PG && "cần AIIGROW_TEST_PG_URL";
/** Mã lỗi của mọi lượt hỏng; lỗi CSDL (deadlock…) không có `ma` ⇒ ra «undefined» và test đỏ. */
const hong = (kq: PromiseSettledResult<unknown>[]) => kq.flatMap((x) => (x.status === "rejected" ? [String((x.reason as { ma?: string }).ma)] : []));

test("lập + gửi 5 lần cùng lúc cùng mã ⇒ một kế hoạch, một thông báo; hai người lớn duyệt cùng lúc ⇒ một lần", { skip }, async () => {
  const kh = await import("./ke-hoach.ts"), g = await import("./gia-dinh.ts"), { q } = await import("./db.ts");
  const { taoBaMe, taoNha } = await import("./test-fixtures/nha.ts");
  const { fam, bm } = await taoNha(), ba = await taoBaMe(fam), con = await g.taoCon(fam, { ten: "An" });
  const lap = { khoa: "pg1", loai: "tuan", ngay: "2026-12-28", viec: VIEC, gui: true };
  const kq = await Promise.all(Array.from({ length: 5 }, () => kh.lapKeHoach(con, lap, NOW)));
  assert.equal(new Set(kq.map((x) => x.id)).size, 1);
  assert.equal(kq.filter((x) => x.vuaGui).length, 1);
  assert.equal((await q(`select 1 from events where family_id = $1 and loai = 'gui_ke_hoach'`, [fam])).length, 1);
  const id = kq[0].id, viec = (await q<{ id: string }>(`select id from ke_hoach_viec where ke_hoach_id = $1`, [id])).map((x) => ({ id: x.id, sao: 5 }));
  const d = await Promise.allSettled([bm, ba, bm, ba].map((n) => kh.duyetKeHoach(fam, id, n, { ban: 1, viec }, NOW)));
  assert.deepEqual(hong(d), ["da_xu_ly", "da_xu_ly", "da_xu_ly"]);
  assert.equal((await q(`select 1 from tasks where ke_hoach_id = $1`, [id])).length, 2);
});

test("con gửi bản mới đúng lúc Ba Mẹ duyệt ⇒ chỉ một bên thắng, không deadlock, không duyệt nhầm bản", { skip }, async () => {
  const kh = await import("./ke-hoach.ts"), g = await import("./gia-dinh.ts"), { q } = await import("./db.ts");
  const { taoNha } = await import("./test-fixtures/nha.ts");
  const { fam, bm } = await taoNha(), con = await g.taoCon(fam, { ten: "An" });
  for (let i = 0; i < 8; i++) {
    const { id } = await kh.lapKeHoach(con, { khoa: `dua${i}`, loai: "tuan", ngay: "2026-12-28", viec: VIEC, gui: true }, NOW);
    const viec = (await q<{ id: string }>(`select id from ke_hoach_viec where ke_hoach_id = $1`, [id])).map((x) => ({ id: x.id, sao: 5 }));
    const kq = await Promise.allSettled([kh.duyetKeHoach(fam, id, bm, { ban: 1, viec }, NOW), kh.guiKeHoach(con, id, { ban: 1, viec: VIEC.slice(0, 1) }, NOW)]);
    const [ma] = hong(kq), [k] = await q<{ trang_thai: string; ban: number }>(`select trang_thai, ban from ke_hoach where id = $1`, [id]);
    assert.equal(hong(kq).length, 1);
    if (ma === "da_duyet") assert.deepEqual([k.trang_thai, k.ban], ["da_duyet", 1]);
    else assert.deepEqual([ma, k.trang_thai, k.ban], ["da_sua_ban_moi", "cho_duyet", 2]);
    assert.equal((await q(`select 1 from tasks where ke_hoach_id = $1`, [id])).length, ma === "da_duyet" ? 2 : 0);
  }
});

after(() => { if (URL_PG) setImmediate(() => process.exit(0)); });
