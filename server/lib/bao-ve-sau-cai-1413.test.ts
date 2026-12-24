// #1413: sau khi cài máy Windows — chờ con đăng nhập lần đầu không phải «chưa được bảo vệ»; mất bảo vệ thật vẫn báo; giờ phát sinh không nhảy theo mỗi lần đồng bộ.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { dongBo } = await import("./may-con.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { canDeY } = await import("./can-de-y.ts");
const { chiTietTuanThu } = await import("./tuan-thu.ts");
const { CHO_CON_MS, dangChoCon, kemMocBaoVe, thieuTuLuc } = await import("./bao-ve-may.ts");

const T0 = Date.parse("2026-12-24T02:00:00Z");
const sau = (phut: number) => new Date(T0 + phut * 60_000);
const DU = { dichVu: true, khay: true, chanThat: true };
const st = (quyen: Record<string, boolean>, them: Record<string, unknown> = {}) => ({ agent: "windows", cheDo: "chan", quyen, choCon: false, khayChuaRo: false, ...them });

async function mayMoi() {
  const { fam } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Bin" });
  const r = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "PC-BIN");
  return {
    dongBo: async (status: Record<string, unknown>, luc: Date) => { await dongBo((await g.mayTuToken(r.token))!, { status } as never, luc); },
    muc: async (luc: Date) => (await canDeY(fam, luc)).ds.filter((x) => x.loai === "chua_bao_ve"),
    may: async (luc: Date) => chiTietTuanThu(fam, r.deviceId, luc),
    dong: async () => (await g.mayTuToken(r.token))!,
  };
}

test("vừa cài, Ba Mẹ còn ở tài khoản mình ⇒ «chờ con đăng nhập», không vào «Cần Ba Mẹ để ý»; con vào ⇒ bảo vệ đầy đủ", async () => {
  const m = await mayMoi();
  await m.dongBo(st({ ...DU, phienCon: false }, { choCon: true }), sau(0));
  await m.dongBo(st({ ...DU, phienCon: false }, { choCon: true }), sau(3));
  assert.deepEqual(await m.muc(sau(3)), []);
  const cho = await m.may(sau(3));
  assert.equal(cho.choCon, true);
  assert.equal(cho.canSua, false);
  assert.match(cho.baoVeCau, /chờ con đăng nhập/);
  // cả khi máy đang ở màn đăng nhập (không ai dùng) cũng chưa nói «Bảo vệ đầy đủ»
  await m.dongBo(st(DU, { choCon: true }), sau(5));
  assert.equal((await m.may(sau(5))).choCon, true);
  await m.dongBo(st(DU), sau(10));
  const xong = await m.may(sau(10));
  assert.equal(xong.baoVe, "day_du");
  assert.equal(xong.choCon, false);
});

test("đang chờ con mà thiếu quyền khác ⇒ vẫn báo ngay", async () => {
  const m = await mayMoi();
  await m.dongBo(st({ ...DU, phienCon: false, appLocker: false }, { choCon: true }), sau(0));
  assert.equal((await m.muc(sau(0))).length, 1);
  assert.deepEqual((await m.may(sau(0))).baoVeThieu.map((x) => x.ma).sort(), ["appLocker", "phienCon"]);
});

test("chờ quá 24 giờ mà vẫn dùng tài khoản khác ⇒ báo Ba Mẹ; agent không gửi choCon (máy cập nhật) ⇒ không bao giờ chờ", async () => {
  const m = await mayMoi();
  await m.dongBo(st({ ...DU, phienCon: false }, { choCon: true }), sau(0));
  await m.dongBo(st({ ...DU, phienCon: false }, { choCon: true }), new Date(T0 + CHO_CON_MS));
  assert.equal((await m.muc(new Date(T0 + CHO_CON_MS))).length, 1);
  const cu = await mayMoi();
  await cu.dongBo({ agent: "windows", cheDo: "chan", quyen: { ...DU, phienCon: false } }, sau(0));
  assert.equal((await cu.muc(sau(0))).length, 1);
});

test("mất khay: báo ngay, giờ phát sinh giữ nguyên qua các lần đồng bộ; có lại ⇒ tự hết; hỏng lần nữa ⇒ giờ mới", async () => {
  const m = await mayMoi();
  await m.dongBo(st(DU), sau(0));
  await m.dongBo(st({ ...DU, khay: false }), sau(10));
  await m.dongBo(st({ ...DU, khay: false }), sau(13));
  const muc = await m.muc(sau(13));
  assert.equal(muc.length, 1);
  assert.equal(muc[0]!.luc, sau(10).toISOString());
  assert.match(muc[0]!.phu, /tài khoản của con/);
  await m.dongBo(st(DU), sau(14));
  assert.deepEqual(await m.muc(sau(14)), []);
  await m.dongBo(st({ ...DU, khay: false }), sau(30));
  assert.equal((await m.muc(sau(30)))[0]!.luc, sau(30).toISOString());
});

test("dịch vụ khởi động lại lúc khay đang mất (khayChuaRo) ⇒ không xoá cảnh báo; máy đang đủ thì khayChuaRo không tạo cảnh báo", async () => {
  const m = await mayMoi();
  await m.dongBo(st(DU, { khayChuaRo: true }), sau(0));
  assert.deepEqual(await m.muc(sau(0)), []);
  await m.dongBo(st({ ...DU, khay: false }), sau(5));
  await m.dongBo(st(DU, { khayChuaRo: true }), sau(6));
  assert.equal((await m.muc(sau(6)))[0]?.luc, sau(5).toISOString());
  // con đăng xuất / máy ở màn đăng nhập (agent gửi khay: true vì không ai dùng) ⇒ vẫn giữ, giờ phát sinh không đổi
  await m.dongBo(st(DU, { khayChuaRo: true, childSessionActive: false }), sau(7));
  assert.equal((await m.muc(sau(7)))[0]?.luc, sau(5).toISOString());
  await m.dongBo(st(DU), sau(8));
  assert.deepEqual(await m.muc(sau(8)), []);
  // hạ về agent cũ (không gửi khayChuaRo) ⇒ cờ cũ không giữ cảnh báo mãi
  await m.dongBo(st({ ...DU, khay: false }, { khayChuaRo: true }), sau(9));
  await m.dongBo({ agent: "windows", cheDo: "chan", quyen: DU }, sau(10));
  assert.deepEqual(await m.muc(sau(10)), []);
});

test("mốc: máy đã thiếu từ trước khi có mốc ⇒ lấy lần liên lạc trước; mốc agent tự gửi không được dùng", () => {
  const quyen = (s: Record<string, unknown>) => (s.quyen as Record<string, boolean> | undefined) ?? null;
  const s = kemMocBaoVe({ quyen: { khay: false } }, { quyen: { khay: false, appLocker: false }, quyenThieuTu: { khay: "2030-01-01T00:00:00Z" } }, quyen, sau(0), sau(5));
  assert.deepEqual(s.quyenThieuTu, { khay: sau(0).toISOString(), appLocker: sau(5).toISOString() });
  assert.equal(thieuTuLuc({ status: s, last_seen: sau(5) }, ["khay", "appLocker"]).toISOString(), sau(0).toISOString());
  assert.equal(thieuTuLuc({ status: {}, last_seen: sau(5) }, ["khay"]).toISOString(), sau(5).toISOString());
  assert.equal(dangChoCon({ status: { choCon: true }, last_seen: sau(0) }), false);
});
