// Sổ sao khi nhiều yêu cầu tới CÙNG LÚC (hai Ba Mẹ cùng bấm, bấm đúp, máy gửi lại): không cộng hai lần, không trừ quá, không trả nợ hai lần.
// PGlite chỉ có một kết nối nên các giao dịch luôn nối đuôi nhau — bỏ khoá vẫn xanh. Cần Postgres thật: AIIGROW_TEST_PG_URL (CI: mobile.yml › kiem).
import { after, test } from "node:test";
import assert from "node:assert/strict";

const URL_PG = process.env.AIIGROW_TEST_PG_URL;
(process.env as Record<string, string>).NODE_ENV = "test";
if (URL_PG) process.env.DATABASE_URL = URL_PG; else delete process.env.DATABASE_URL;
const o = { skip: !URL_PG && "cần AIIGROW_TEST_PG_URL" };

const nap = async () => ({
  g: await import("./gia-dinh.ts"), v: await import("./vi.ts"), nv: await import("./nhiem-vu.ts"), pt: await import("./phan-thuong.ts"),
  ss: await import("./so-sao.ts"), db: await import("./db.ts"), nha: await import("./test-fixtures/nha.ts"),
});
/** Chạy cùng lúc → số lượt thành công + mã lỗi của các lượt còn lại (lỗi không có mã = lỗi thật, ném ra). */
async function cungLuc(viec: (() => Promise<unknown>)[]) {
  const kq = await Promise.allSettled(viec.map((f) => f()));
  const loi = kq.flatMap((k) => (k.status === "rejected" ? [k.reason as { ma?: string }] : []));
  for (const e of loi) if (!e.ma) throw e;
  return { duoc: kq.length - loi.length, loi: [...new Set(loi.map((e) => e.ma))] };
}
const VONG = 6;   // tranh chấp cần trúng nhịp ⇒ lặp vài vòng, mỗi vòng một bé mới

test("nhiều lượt trừ cùng lúc: chỉ trừ trong số sao đang có", o, async () => {
  const { g, v, nha } = await nap();
  const { fam, bm } = await nha.taoNha();
  for (let i = 0; i < VONG; i++) {
    const con = await g.taoCon(fam, { ten: `Bé ${i}` });
    const dau = await v.dieuChinhTay(fam, con, 100, "Điểm thử", bm);
    const tru = Math.floor(dau / 2) + 1;                          // đủ cho đúng một lượt
    const r = await cungLuc(Array.from({ length: 4 }, () => () => v.dieuChinhTay(fam, con, -tru, "Trừ thử", bm)));
    assert.deepEqual(r, { duoc: 1, loi: ["khong_du_diem"] });
    assert.equal(await v.soDu(con), dau - tru);
  }
});

test("duyệt cùng một lượt nhiều lần cùng lúc: cộng sao đúng một lần", o, async () => {
  const { g, v, nv, nha } = await nap();
  const { fam, bm } = await nha.taoNha();
  const t = await nv.taoNv(fam, { ten: "Rửa chén", diem: 10, nhom: "viec_nha", bang_chung: "anh" });
  for (let i = 0; i < VONG; i++) {
    const con = await g.taoCon(fam, { ten: `Bé ${i}` });
    const s = await nv.batDau(con, t);
    await nv.nop(con, s, { anh: [nha.anhGia(`ss-${s}`)] });
    const dau = await v.soDu(con);
    const r = await cungLuc(Array.from({ length: 4 }, () => () => nv.duyet(fam, s, bm)));
    assert.deepEqual(r, { duoc: 1, loi: ["da_xu_ly"] });
    assert.equal(await v.soDu(con), dau + 10);
  }
});

test("đang nợ mà nhiều khoản cộng tới cùng lúc: trả đúng số nợ, phần dư về ví", o, async () => {
  const { g, v, ss, nha } = await nap();
  const { fam, bm } = await nha.taoNha();
  for (let i = 0; i < VONG; i++) {
    const con = await g.taoCon(fam, { ten: `Bé ${i}` });
    await ss.choVay(fam, con, 10, bm);
    const dau = await v.soDu(con);
    await cungLuc(Array.from({ length: 4 }, () => () => v.dieuChinhTay(fam, con, 10, "Cộng thử", bm)));
    assert.equal(await v.noCua(con), 0);
    assert.equal(await v.soDu(con), dau + 40 - 10, "chỉ một khoản đi trả nợ");
  }
});

test("món quà cuối cùng, hai bé đổi cùng lúc: một bé được, tồn kho không âm, bé kia không mất sao", o, async () => {
  const { g, v, pt, db, nha } = await nap();
  const { fam, bm } = await nha.taoNha();
  for (let i = 0; i < VONG; i++) {
    const cons = [await g.taoCon(fam, { ten: `Anh ${i}` }), await g.taoCon(fam, { ten: `Em ${i}` })];
    for (const c of cons) await v.dieuChinhTay(fam, c, 100, "Điểm thử", bm);
    const dau = (await Promise.all(cons.map((c) => v.soDu(c)))).reduce((a, b) => a + b);
    const qua = await pt.taoQua(fam, { ten: `Quà ${i}`, loai: "qua", diem: 60, ton_kho: 1 });
    assert.deepEqual(await cungLuc(cons.map((c) => () => pt.doiQua(c, qua))), { duoc: 1, loi: ["het_hang"] });
    assert.equal((await db.one<{ ton_kho: number }>(`select ton_kho from rewards where id = $1`, [qua]))!.ton_kho, 0);
    assert.equal((await Promise.all(cons.map((c) => v.soDu(c)))).reduce((a, b) => a + b), dau - 60);
  }
});

// hồ kết nối postgres.js của db.ts giữ tiến trình sống sau khi test xong
after(() => { if (URL_PG) setImmediate(() => process.exit()); });
