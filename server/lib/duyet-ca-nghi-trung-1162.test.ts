// #1162: «Duyệt cả» (POST /api/m/duyet-hang-loat) không duyệt lượt có ảnh nghi trùng — máy chủ tự bỏ qua (không tin danh sách app gửi),
// trả `boQua` để app báo; lượt đó còn chờ, Ba Mẹ mở xem rồi duyệt từng lượt được như thường.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const nv = await import("./nhiem-vu.ts");
const g = await import("./gia-dinh.ts");
const v = await import("./vi.ts");
const { one } = await import("./db.ts");
const { taoNha, anhGia } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");

const m = async (tok: string, duong: string, body?: unknown) => {
  const r = await xuLyM(new Request(`http://x/api/m/${duong}`, {
    method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), duong.split("?")[0].split("/"));
  return { status: r.status, body: (await r.json()) as any };
};
const tt = async (id: string) => (await one<{ trang_thai: string }>(`select trang_thai from submissions where id = $1`, [id]))!.trang_thai;

test("3 lượt chờ, 1 lượt nghi trùng: «Duyệt cả» chỉ duyệt 2, lượt nghi trùng còn chờ và có trong boQua; duyệt riêng lượt đó vẫn được", async () => {
  const { fam, bm } = await taoNha();
  const tok = await taoPhien(bm);
  const con = await g.taoCon(fam, { ten: "Ken" });
  const t = await nv.taoNv(fam, { ten: "Lau sàn", diem: 10, nhom: "viec_nha", toi_da_ngay: 10 });
  const nop = async (hat: string) => { const s = await nv.batDau(con, t); return { s, kq: await nv.nop(con, s, { anh: [anhGia(hat)] }) }; };
  const truoc = await nop("san");
  await nv.duyet(fam, truoc.s, bm);
  const a = await nop("a"), b = await nop("b"), trung = await nop("san");
  assert.deepEqual([a.kq.nghi_trung, b.kq.nghi_trung, trung.kq.nghi_trung], [false, false, true]);
  const soTruoc = await v.soDu(con);

  const r = await m(tok, "duyet-hang-loat", { ids: [a.s, trung.s, b.s], loiKhen: "Giỏi lắm con!" });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.daDuyet, r.body.sao, r.body.boQua], [2, 20, [trung.s]]);
  assert.deepEqual([await tt(a.s), await tt(b.s), await tt(trung.s)], ["duoc_duyet", "duoc_duyet", "cho_duyet"]);
  assert.equal(await v.soDu(con), soTruoc + 20, "chỉ cộng sao của 2 lượt đã duyệt");
  const cho = (await m(tok, "cho-duyet")).body.nhiemVu;
  assert.deepEqual(cho.map((x: any) => [x.id, x.nghi_trung]), [[trung.s, true]], "lượt nghi trùng còn trong hộp chờ duyệt, kèm cờ");

  // gửi lại cả loạt (vd hàng đợi mất mạng) ⇒ lượt đã duyệt bỏ qua im lặng, lượt nghi trùng vẫn không duyệt
  const r2 = await m(tok, "duyet-hang-loat", { ids: [a.s, trung.s] });
  assert.deepEqual([r2.body.daDuyet, r2.body.sao, r2.body.boQua], [0, 0, [trung.s]]);

  // Ba Mẹ mở xem rồi duyệt riêng ⇒ được
  assert.equal((await m(tok, `luot/${trung.s}/duyet`, {})).status, 200);
  assert.equal(await tt(trung.s), "duoc_duyet");
});

test("lượt nghi trùng bị «Nhờ làm lại», Con nộp ảnh mới ⇒ hết cờ nghi trùng, «Duyệt cả» duyệt được", async () => {
  const { fam, bm } = await taoNha();
  const tok = await taoPhien(bm);
  const con = await g.taoCon(fam, { ten: "Bill" });
  const t = await nv.taoNv(fam, { ten: "Tưới cây", diem: 10, nhom: "viec_nha", toi_da_ngay: 10 });
  const s0 = await nv.batDau(con, t);
  await nv.nop(con, s0, { anh: [anhGia("cay")] });
  await nv.duyet(fam, s0, bm);
  const s = await nv.batDau(con, t);
  assert.equal((await nv.nop(con, s, { anh: [anhGia("cay")] })).nghi_trung, true);
  assert.equal((await m(tok, `luot/${s}/lam-lai`, { lyDo: "Ảnh cũ" })).body.trangThai, "lam_lai");
  assert.equal((await nv.nop(con, s, { anh: [anhGia("cay-moi")] })).nghi_trung, false);
  assert.equal((await one<{ nghi_trung: boolean }>(`select nghi_trung from submissions where id = $1`, [s]))!.nghi_trung, false);
  const r = await m(tok, "duyet-hang-loat", { ids: [s] });
  assert.deepEqual([r.body.daDuyet, r.body.boQua], [1, []]);
});
