// #947 «Đã phát gần đây»: GET con/:id/da-phat (đường HTTP Ba Mẹ) liệt kê lần Ba Mẹ «Phát quà», huỷ được trong 24 giờ, sau đó chỉ xem.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const v = await import("./vi.ts");
const pt = await import("./phan-thuong.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");
const { xuLyM } = await import("./api-m.ts");

async function nha(sao: number) {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Ken" });
  if (sao) await v.dieuChinhTay(fam, con, sao, "thưởng", bm);
  const kem = await pt.taoQua(fam, { ten: "Đi ăn kem", loai: "dac_quyen", diem: 100 });
  const tok = await taoPhien(bm);
  const m = async (duong: string, body?: unknown) => {
    const r = await xuLyM(new Request(`http://x/api/m/${duong}`, body === undefined ? { headers: { authorization: `Bearer ${tok}` } }
      : { method: "POST", headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" }, body: JSON.stringify(body) }), duong.split("/"));
    return { status: r.status, d: (await r.json()) as Record<string, any> };
  };
  return { fam, bm, con, kem, m };
}

test("phát ⇒ có trong da-phat (ứng, huyDuoc); huỷ qua HTTP ⇒ trạng thái huy, sao về như cũ", async () => {
  const { con, kem, m } = await nha(80);
  const r = await m(`qua/${kem}/phat`, { con });
  assert.equal(r.status, 200);
  assert.equal(r.d.ung, 20);
  const ds = (await m(`con/${con}/da-phat`)).d.ds;
  assert.equal(ds.length, 1);
  assert.equal(ds[0].id, r.d.phieu);
  assert.equal(ds[0].ten, "Đi ăn kem");
  assert.equal(ds[0].diem, 100);
  assert.equal(ds[0].ung, 20);
  assert.equal(ds[0].trangThai, "da_trao");
  assert.equal(ds[0].huyDuoc, true);
  assert.equal((await m(`phieu/${r.d.phieu}/huy`, {})).status, 200);
  assert.equal(await v.soDu(con), 80);
  const sau = (await m(`con/${con}/da-phat`)).d.ds;
  assert.equal(sau[0].trangThai, "huy");
  assert.equal(sau[0].huyDuoc, false);
});

test("quá 24 giờ ⇒ huyDuoc false và huỷ 409; quà con tự đổi không vào danh sách; Con nhà khác ⇒ không xem được", async () => {
  const { fam, bm, con, kem, m } = await nha(500);
  const r = await pt.phatQua(fam, kem, con, bm);
  await pt.doiQua(con, kem);   // con tự đổi (chờ trao) — không phải lần Ba Mẹ phát
  await q(`update redemptions set xu_ly_luc = $2, created_at = $2 where id = $1`, [r.phieu, new Date(Date.now() - 25 * 3600_000)]);
  const ds = (await m(`con/${con}/da-phat`)).d.ds;
  assert.equal(ds.length, 1);
  assert.equal(ds[0].huyDuoc, false);
  assert.equal((await m(`phieu/${r.phieu}/huy`, {})).status, 409);
  const khac = await nha(0);
  assert.notEqual((await khac.m(`con/${con}/da-phat`)).status, 200);
});

test("trong 24 giờ vẫn huỷ được (không còn hạn 5 phút); quà phút chơi đã cộng ⇒ huyDuoc false", async () => {
  const { fam, bm, con, kem } = await nha(500);
  const r = await pt.phatQua(fam, kem, con, bm);
  const sau2Gio = new Date(Date.now() + 2 * 3600_000);
  assert.equal((await pt.daPhat(con, sau2Gio))[0].huyDuoc, true);
  await pt.huyPhieu(fam, r.phieu, bm, sau2Gio);
  assert.equal(await v.soDu(con), 500);
  const phut = await pt.taoQua(fam, { ten: "Thêm 15 phút chơi", loai: "phut", diem: 15, phut: 15 });
  await pt.phatQua(fam, phut, con, bm);
  assert.equal((await pt.daPhat(con)).find((x) => x.loai === "phut")!.huyDuoc, false);
});
