// #887 «Phát quà cho con»: Ba Mẹ phát không cần máy của con; thiếu sao tự ứng (vay) trong MỘT giao dịch; huỷ hoàn sao + gỡ phần ứng.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const v = await import("./vi.ts");
const ss = await import("./so-sao.ts");
const pt = await import("./phan-thuong.ts");
const { q, one } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const loi = async (p: Promise<unknown>, ma: string) => assert.rejects(p, (e: { ma?: string }) => e.ma === ma);
async function nha(sao: number, gia = 100, qua: Record<string, unknown> = {}) {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Ken" });
  if (sao) await v.dieuChinhTay(fam, con, sao, "thưởng", bm);
  const quaId = await pt.taoQua(fam, { ten: "Đi ăn kem", loai: "dac_quyen", diem: gia, ...qua });
  return { fam, bm, con, quaId };
}
const lyDo = async (con: string) => (await q<{ ly_do: string; loai: string; delta: number }>(`select ly_do, loai, delta from points where child_id = $1 order by created_at, id`, [con]));

test("con 80 sao, quà 100 ⇒ ứng 20: nợ 20, sao rỗng −20, có dòng vay + đổi quà, phiếu đã trao", async () => {
  const { fam, bm, con, quaId } = await nha(80);
  const r = await pt.phatQua(fam, quaId, con, bm);
  assert.equal(r.ung, 20);
  assert.equal(r.trangThai, "da_trao");
  const st = await ss.trangThaiSao(con);
  assert.equal(st.no, 20);
  assert.equal(st.sao, 0);
  assert.equal(st.saoRong, -20);
  const ds = await lyDo(con);
  assert.ok(ds.some((x) => x.loai === "vay" && x.delta === 20 && x.ly_do.startsWith("Ba Mẹ cho vay 20 sao")));
  assert.ok(ds.some((x) => x.loai === "doi_qua" && x.delta === -100));
  const p = await one<{ trang_thai: string; ba_me_phat: boolean }>(`select trang_thai, ba_me_phat from redemptions where id = $1`, [r.phieu]);
  assert.equal(p!.trang_thai, "da_trao");
  assert.equal((await pt.dsPhieuCho(fam)).length, 0, "không vào hàng chờ trao");
});

test("con 150 sao, quà 100 ⇒ còn 50, không có dòng vay", async () => {
  const { fam, bm, con, quaId } = await nha(150);
  const r = await pt.phatQua(fam, quaId, con, bm);
  assert.equal(r.ung, 0);
  assert.equal(await v.soDu(con), 50);
  assert.equal((await lyDo(con)).filter((x) => x.loai === "vay").length, 0);
});

test("huỷ phiếu vừa phát ⇒ sao về 80, không còn nợ; huỷ quá hạn ⇒ 409", async () => {
  const { fam, bm, con, quaId } = await nha(80);
  const r = await pt.phatQua(fam, quaId, con, bm);
  const h = await pt.huyPhieu(fam, r.phieu, bm);
  assert.equal(h.goVay, 20);
  const st = await ss.trangThaiSao(con);
  assert.equal(st.no, 0);
  assert.equal(await v.soDu(con), 80);
  await loi(pt.huyPhieu(fam, r.phieu, bm), "da_xu_ly");
  const r2 = await pt.phatQua(fam, quaId, con, bm);
  await loi(pt.huyPhieu(fam, r2.phieu, bm, new Date(Date.now() + (pt.HAN_HUY_PHAT_GIAY + 5) * 1000)), "da_xu_ly");
});

test("Con đã tiêu hết sao sau khi phát ⇒ huỷ 409 da_tieu, sổ không đổi", async () => {
  const { fam, bm, con, quaId } = await nha(80);
  const r = await pt.phatQua(fam, quaId, con, bm);
  await v.dieuChinhTay(fam, con, 30, "thưởng", bm);   // sao kiếm +30 trả nợ trước ⇒ nợ còn 0 (đã trả bớt)
  await loi(pt.huyPhieu(fam, r.phieu, bm), "da_tieu");
  assert.equal((await one<{ trang_thai: string }>(`select trang_thai from redemptions where id = $1`, [r.phieu]))!.trang_thai, "da_trao");
});

test("tối đa/tháng vẫn tính lần Ba Mẹ phát; hết hàng, voucher, quà áp cho Con khác bị chặn; tồn kho trừ 1", async () => {
  const a = await nha(500, 100, { toi_da_thang: 1, ton_kho: 3 });
  await pt.phatQua(a.fam, a.quaId, a.con, a.bm);
  await loi(pt.doiQua(a.con, a.quaId), "du_thang");
  assert.equal((await one<{ ton_kho: number }>(`select ton_kho from rewards where id = $1`, [a.quaId]))!.ton_kho, 2);
  const b = await nha(500, 100, { ton_kho: 1 });
  await pt.phatQua(b.fam, b.quaId, b.con, b.bm);
  await loi(pt.phatQua(b.fam, b.quaId, b.con, b.bm), "het_hang");
  const c = await nha(500, 100, { loai: "voucher", menh_gia: 50000 });
  await loi(pt.phatQua(c.fam, c.quaId, c.con, c.bm), "voucher_can_thanh_toan");
  const d = await nha(500);
  const khac = await g.taoCon(d.fam, { ten: "Mia" });
  const qk = await pt.taoQua(d.fam, { ten: "Riêng Mia", loai: "qua", diem: 10, ap_cho: [khac] });
  await loi(pt.phatQua(d.fam, qk, d.con, d.bm), "khong_thay");
});

test("Con không thuộc nhà ⇒ 404; huỷ phiếu chờ trao thường vẫn hoạt động", async () => {
  const a = await nha(200), b = await nha(200);
  await loi(pt.phatQua(a.fam, a.quaId, b.con, a.bm), "khong_thay");
  const r = await pt.doiQua(a.con, a.quaId) as { phieu: string };
  assert.equal((await pt.huyPhieu(a.fam, r.phieu, a.bm)).goVay, 0);
  assert.equal(await v.soDu(a.con), 200);
});

test("con đang nợ cũ 10: phát ứng 20 rồi huỷ ⇒ chỉ gỡ đúng 20, nợ cũ 10 còn nguyên", async () => {
  const { fam, bm, con, quaId } = await nha(0);
  await ss.choVay(fam, con, 90, bm);   // con có 90 sao vay ⇒ nợ 90, sao tiêu được 90
  const sao = await v.soDu(con);
  assert.equal(sao, 90);
  const r = await pt.phatQua(fam, quaId, con, bm);
  assert.equal(r.ung, 10);
  assert.equal((await ss.trangThaiSao(con)).no, 100);
  const h = await pt.huyPhieu(fam, r.phieu, bm);
  assert.equal(h.goVay, 10);
  assert.equal((await ss.trangThaiSao(con)).no, 90);
  assert.equal(await v.soDu(con), 90);
});
