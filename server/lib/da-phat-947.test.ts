// #947 «Đã phát gần đây»: GET con/:id/da-phat (đường HTTP Ba Mẹ) liệt kê lần Ba Mẹ «Phát quà», huỷ được trong 24 giờ, sau đó chỉ xem.
// Đồng hồ cố định: hàm lõi nhận `now`; đường HTTP (new Date() bên trong) chạy dưới t.mock.timers.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const v = await import("./vi.ts");
const pt = await import("./phan-thuong.ts");
const { taoNha, taoBaMe } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");
const { xuLyM } = await import("./api-m.ts");

const NOW = new Date("2026-11-20T10:00:00+07:00");
const sau = (gio: number) => new Date(NOW.getTime() + gio * 3600_000);

async function nha(sao: number) {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Ken" });
  if (sao) await v.dieuChinhTay(fam, con, sao, "thưởng", bm);
  const kem = await pt.taoQua(fam, { ten: "Đi ăn kem", loai: "dac_quyen", diem: 100 });
  return { fam, bm, con, kem };
}
const http = async (ai: string) => {
  const tok = await taoPhien(ai);
  return async (duong: string, body?: unknown) => {
    const r = await xuLyM(new Request(`http://x/api/m/${duong}`, body === undefined ? { headers: { authorization: `Bearer ${tok}` } }
      : { method: "POST", headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" }, body: JSON.stringify(body) }), duong.split("/"));
    return { status: r.status, d: (await r.json()) as Record<string, any> };
  };
};

test("HTTP: phát ⇒ có trong da-phat (ứng, huyDuoc); huỷ ⇒ trạng thái huy, sao về như cũ", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { bm, con, kem } = await nha(80);
  const m = await http(bm);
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
  const lai = (await m(`con/${con}/da-phat`)).d.ds;
  assert.equal(lai[0].trangThai, "huy");
  assert.equal(lai[0].huyDuoc, false);
});

test("HTTP: «Chỉ trông con» không huỷ được lần Ba Mẹ phát; Con nhà khác ⇒ không xem được", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { fam, bm, con, kem } = await nha(500);
  const r = await pt.phatQua(fam, kem, con, bm, NOW);
  const ba = await http(await taoBaMe(fam, "Bà Hoa", "trong_giup"));
  assert.equal((await ba(`con/${con}/da-phat`)).status, 200, "trông con vẫn xem được");
  assert.equal((await ba(`phieu/${r.phieu}/huy`, {})).status, 403);
  assert.equal(await v.soDu(con), 400, "sổ không đổi");
  const khac = await nha(0);
  assert.notEqual((await (await http(khac.bm))(`con/${con}/da-phat`)).status, 200);
});

test("quá 24 giờ ⇒ huyDuoc false và huỷ 409; trong 24 giờ huỷ được; quà con tự đổi không vào danh sách", async () => {
  const { fam, bm, con, kem } = await nha(500);
  const r = await pt.phatQua(fam, kem, con, bm, NOW);
  await pt.doiQua(con, kem, NOW);   // con tự đổi (chờ trao) — không phải lần Ba Mẹ phát
  assert.equal((await pt.daPhat(con, sau(2))).length, 1);
  assert.equal((await pt.daPhat(con, sau(2)))[0].huyDuoc, true);
  assert.equal((await pt.daPhat(con, sau(25)))[0].huyDuoc, false);
  await assert.rejects(pt.huyPhieu(fam, r.phieu, bm, sau(25)), (e: { ma?: string }) => e.ma === "da_xu_ly");
  await pt.huyPhieu(fam, r.phieu, bm, sau(2));
  assert.equal(await v.soDu(con), 400, "hoàn 100 (phiếu con tự đổi vẫn giữ 100)");
});

test("con đã trả bớt phần ứng ⇒ huyDuoc false (khớp huyPhieu da_tieu); quà phút chơi ⇒ huyDuoc false", async () => {
  const a = await nha(80);
  const r = await pt.phatQua(a.fam, a.kem, a.con, a.bm, NOW);
  assert.equal((await pt.daPhat(a.con, sau(1)))[0].huyDuoc, true);
  await v.dieuChinhTay(a.fam, a.con, 30, "thưởng", a.bm);   // sao kiếm trả nợ trước ⇒ phần ứng đã trả
  assert.equal((await pt.daPhat(a.con, sau(1)))[0].huyDuoc, false);
  await assert.rejects(pt.huyPhieu(a.fam, r.phieu, a.bm, sau(1)), (e: { ma?: string }) => e.ma === "da_tieu");
  const b = await nha(500);
  const phut = await pt.taoQua(b.fam, { ten: "Thêm 15 phút chơi", loai: "phut", diem: 15, phut: 15 });
  await pt.phatQua(b.fam, phut, b.con, b.bm, NOW);
  assert.equal((await pt.daPhat(b.con, sau(1)))[0].huyDuoc, false);
});

test("máy Con: huỷ lần «Phát quà» ⇒ tin «Ba Mẹ đã huỷ quà», ví ghi «đã huỷ»; từ chối phiếu con đổi vẫn là «đã từ chối»", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { tinCho } = await import("./hoc-vien.ts");
  const { fam, bm, con, kem } = await nha(500);
  const r = await pt.phatQua(fam, kem, con, bm, NOW);
  await pt.huyPhieu(fam, r.phieu, bm, sau(1));
  const doi = await pt.doiQua(con, kem, sau(1));
  await pt.huyPhieu(fam, doi.phieu, bm, sau(1));
  const tin = (await tinCho(con)).ds.filter((x) => x.loai === "huy_qua").map((x) => x.tieu).sort();
  assert.deepEqual(tin, ["Ba Mẹ đã huỷ quà · đã hoàn 100 sao", "Ba Mẹ đã từ chối · đã hoàn 100 sao"]);
  const vq = (await pt.viQua(con)).daTuChoi;
  assert.deepEqual(vq.map((x) => [x.id, x.ba_me_phat, x.hoan]).sort(), [[doi.phieu, false, 100], [r.phieu, true, 100]].sort());
});

test("huỷ lần «Phát quà · ứng 20» ⇒ máy Con báo hoàn đúng 80 sao về ví (không phải 100)", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { tinCho } = await import("./hoc-vien.ts");
  const { fam, bm, con, kem } = await nha(80);
  const r = await pt.phatQua(fam, kem, con, bm, NOW);
  await pt.huyPhieu(fam, r.phieu, bm, sau(1));
  assert.equal(await v.soDu(con), 80);
  assert.deepEqual((await tinCho(con)).ds.filter((x) => x.loai === "huy_qua").map((x) => x.tieu), ["Ba Mẹ đã huỷ quà · đã hoàn 80 sao"]);
  assert.deepEqual((await pt.viQua(con)).daTuChoi.map((x) => x.hoan), [80]);
});

test("#963: tin «đã huỷ» / «đã trao» mang id phiếu — máy Con chỉ đóng hộp chờ của đúng phiếu (phiếu khác cùng tên quà giữ nguyên)", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { tinCho } = await import("./hoc-vien.ts");
  const { fam, bm, con, kem } = await nha(500);
  const phat = await pt.phatQua(fam, kem, con, bm, NOW);
  const doi = await pt.doiQua(con, kem, sau(1));   // con tự đổi cùng quà ⇒ phiếu khác, đang chờ Ba Mẹ trao
  await pt.huyPhieu(fam, phat.phieu, bm, sau(1));
  const tin = (await tinCho(con)).ds.filter((x) => x.loai === "huy_qua" || x.loai === "xac_nhan_qua");
  assert.deepEqual(tin.map((x) => [x.loai, x.phieu]).sort(), [["huy_qua", phat.phieu], ["xac_nhan_qua", phat.phieu]].sort());
  assert.ok(!tin.some((x) => x.phieu === doi.phieu), "phiếu con đang chờ chưa có tin nào");
});

test("#947: tin «đã trao» của lần «Phát quà» mang sao trước / sau thật (43 → 0 · ứng 7) và cờ huy khi Ba Mẹ đã huỷ", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: NOW });
  const { tinCho } = await import("./hoc-vien.ts");
  const { fam, bm, con } = await nha(43);
  const qua50 = await pt.taoQua(fam, { ten: "Xem phim", loai: "dac_quyen", diem: 50 });
  const r = await pt.phatQua(fam, qua50, con, bm, NOW);
  assert.equal(r.ung, 7);
  const trao = () => tinCho(con).then((x) => x.ds.find((y) => y.loai === "xac_nhan_qua" && y.phieu === r.phieu)!);
  const a = await trao();
  assert.deepEqual(a.sao, { gia: 50, truoc: 43, sau: 0, ung: 7 });
  assert.equal(a.huy, undefined);
  await pt.huyPhieu(fam, r.phieu, bm, sau(1));
  const b = await trao();
  assert.deepEqual(b.sao, { gia: 50, truoc: 43, sau: 0, ung: 7 }, "số lúc phát giữ nguyên — không đọc lại ví sau khi huỷ");
  assert.equal(b.huy, true);
  // con tự đổi rồi Ba Mẹ «Đã trao» ⇒ không có sao trước / sau (khay giữ cách cũ)
  const n2 = await nha(120);
  const doi = await pt.doiQua(n2.con, n2.kem, NOW);
  await pt.xacNhanPhieu(n2.fam, doi.phieu, n2.bm, NOW);
  const c = (await tinCho(n2.con)).ds.find((y) => y.loai === "xac_nhan_qua")!;
  assert.equal(c.sao, undefined);
  assert.equal(c.huy, undefined);
  // quà «Thêm N phút» phát luôn ⇒ +N sao cộng sau lần trừ, không gửi số trước / sau (máy Con dùng nhánh phút)
  const n3 = await nha(40);
  const phut = await pt.taoQua(n3.fam, { ten: "Thêm 30 phút", loai: "phut", diem: 30, phut: 30 });
  await pt.phatQua(n3.fam, phut, n3.con, n3.bm, NOW);
  assert.equal((await tinCho(n3.con)).ds.find((y) => y.loai === "xac_nhan_qua")!.sao, undefined);
});
