// #1064: Báo cáo chọn tuần (lùi từng tuần) và lọc theo máy — baoCaoTuan(…, { lui, may }) + GET con/:id/bao-cao?lui=&may=.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const bc = await import("./bao-cao.ts");
const g = await import("./gia-dinh.ts");
const { xuLyM } = await import("./api-m.ts");
const { taoPhien } = await import("./auth.ts");
const { q, newId } = await import("./db.ts");
const { xuatCsvBaoCao } = await import("./xuat-csv.ts");
const { dauTuan, congNgay } = await import("./gio.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const VN = (s: string) => new Date(`${s}+07:00`);
const loi = async (p: Promise<unknown>, ma: string) => assert.rejects(p, (e: { ma?: string }) => e.ma === ma);

async function dung(con: string, may: string, ngay: string, muc: string, loai: string, phut: number) {
  await q(`insert into usage(device_id, child_id, ngay, muc, loai, phut) values ($1, $2, $3, $4, $5, $6)`, [may, con, ngay, muc, loai, phut]);
}
/** dòng sổ `choi` (1 sao = 1 phút) ghi máy phát sinh — như so-sao › truChoi; `loai` khác để thử dòng không rõ máy (doi_gio, hoan) */
async function choi(con: string, may: string | null, luc: Date, phut: number, loai = "choi") {
  await q(`insert into points(id, child_id, delta, loai, ly_do, ref, created_at, device_id) values ($1, $2, $3, $4, 'Chơi', null, $5, $6)`,
    [newId(), con, -phut, loai, luc, may]);
}

async function nha() {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Ken" });
  const laptop = (await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop")).deviceId;
  const pc = (await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Máy bàn")).deviceId;
  return { fam, bm, con, laptop, pc };
}

test("lui: tuần này (T2 → CN, gồm ngày chưa tới) · lui=1 tuần trước · so với tuần liền trước nó; homNay theo giờ gia đình", async () => {
  const { fam, con, laptop } = await nha();
  const now = VN("2026-12-09T10:00:00");   // Thứ Tư 9/12 ⇒ tuần này 7/12 – 13/12
  await choi(con, laptop, VN("2026-12-08T09:00:00"), 30);     // tuần này
  await choi(con, laptop, VN("2026-12-01T09:00:00"), 50);     // tuần trước (30/11 – 6/12)
  await choi(con, laptop, VN("2026-11-24T09:00:00"), 70);     // hai tuần trước
  const nay = await bc.baoCaoTuan(fam, con, now);
  assert.equal(nay.homNay, "2026-12-09");
  assert.equal(nay.tuanNay.dau, "2026-12-07");
  assert.deepEqual(nay.tuanNay.giaiTriTheoNgay.map((x) => x.ngay), ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]);
  assert.equal(nay.tuanNay.tongGiaiTri, 30);
  assert.equal(nay.tuanTruoc.tongGiaiTri, 50);
  const truoc = await bc.baoCaoTuan(fam, con, now, false, { lui: 1 });
  assert.equal(truoc.tuanNay.dau, "2026-11-30");
  assert.equal(truoc.tuanNay.tongGiaiTri, 50);
  assert.equal(truoc.tuanTruoc.tongGiaiTri, 70, "so với tuần liền trước tuần đang xem");
  assert.equal(truoc.homNay, "2026-12-09", "homNay vẫn là hôm nay thật");
  // bay=1 + lui: cửa sổ 7 ngày lùi đúng 7 ngày
  const bay = await bc.baoCaoTuan(fam, con, now, true, { lui: 1 });
  assert.equal(bay.tuanNay.dau, "2026-11-26");
});

test("luiTuan: số lạ / âm / thập phân ⇒ 0, quá 52 ⇒ 52", () => {
  assert.equal(bc.luiTuan(null), 0);
  assert.equal(bc.luiTuan("abc"), 0);
  assert.equal(bc.luiTuan("-3"), 0);
  assert.equal(bc.luiTuan("1.5"), 0);
  assert.equal(bc.luiTuan("2"), 2);
  assert.equal(bc.luiTuan(999), 52);
});

test("may: phút chơi + «Dùng nhiều nhất» chỉ của máy đó; sao kiếm / vay là sổ của Con; danh sách máy của Con", async () => {
  const { fam, con, laptop, pc } = await nha();
  const now = VN("2026-12-09T10:00:00");
  await choi(con, laptop, VN("2026-12-08T09:00:00"), 30);
  await choi(con, pc, VN("2026-12-08T15:00:00"), 20);
  await choi(con, pc, VN("2026-12-09T08:00:00"), 15);
  await dung(con, laptop, "2026-12-08", "roblox.exe", "giai_tri", 30);
  await dung(con, pc, "2026-12-08", "minecraft.exe", "giai_tri", 35);
  await dung(con, pc, "2026-12-09", "aiirob", "hoc", 40);
  const tatCa = await bc.baoCaoTuan(fam, con, now);
  assert.equal(tatCa.tuanNay.tongGiaiTri, 65);
  assert.deepEqual(tatCa.may.map((x) => x.ten).sort(), ["Laptop", "Máy bàn"]);
  assert.equal(tatCa.mayChon, null);
  const r = await bc.baoCaoTuan(fam, con, now, false, { may: pc });
  assert.equal(r.mayChon, pc);
  assert.equal(r.tuanNay.tongGiaiTri, 35);
  assert.deepEqual(r.tuanNay.giaiTriTheoNgay.slice(0, 3).map((x) => x.phut), [0, 20, 15]);
  assert.ok(r.tuanNay.giaiTriTheoNgay.every((x) => x.vay === 0), "không chia sao vay theo máy");
  assert.deepEqual(r.tuanNay.dungNhieu.map((x) => x.muc).sort(), ["aiirob", "minecraft.exe"]);
  assert.equal(r.tuanNay.phutKhongTinhPhut, 40);
  const l = await bc.baoCaoTuan(fam, con, now, false, { may: laptop });
  assert.equal(l.tuanNay.tongGiaiTri, 30);
  assert.deepEqual(l.tuanNay.dungNhieu.map((x) => x.muc), ["roblox.exe"]);
});

test("choiTheoNgay: dòng không rõ máy chia theo tỷ lệ phút giải trí đo được của máy trong ngày", () => {
  const ds = [{ ngay: "d1", may: "a", phut: 10 }, { ngay: "d1", may: "", phut: 30 }, { ngay: "d2", may: "", phut: 20 }, { ngay: "d3", may: "b", phut: 5 }];
  const doMay = [{ ngay: "d1", may: "a", phut: 20 }, { ngay: "d1", may: "b", phut: 40 }];
  assert.deepEqual(bc.choiTheoNgay(ds, null), { d1: 40, d2: 20, d3: 5 });
  assert.deepEqual(bc.choiTheoNgay(ds, "a", doMay), { d1: 10 + 10, d2: 0, d3: 0 }, "d1: 30 × 20/60; d2 không đo được ⇒ không chia");
  assert.deepEqual(bc.choiTheoNgay(ds, "b", doMay), { d1: 20, d2: 0, d3: 5 });
  // máy «a» đã gỡ / ghép lại (id cũ không còn) ⇒ phút của «a» coi như không rõ máy, chia cho máy còn lại theo phút đo
  assert.deepEqual(bc.choiTheoNgay(ds, "b", doMay, ["b"]), { d1: 40, d2: 0, d3: 5 });
});

test("may: dòng sổ cũ không ghi máy (trước #810) và hoàn phút vẫn vào máy theo usage — tổng các máy = mọi máy", async () => {
  const { fam, con, laptop, pc } = await nha();
  const now = VN("2026-12-09T10:00:00");
  await choi(con, null, VN("2026-12-08T09:00:00"), 60);              // dòng cũ không rõ máy
  await choi(con, null, VN("2026-12-08T11:00:00"), -12, "hoan");     // hoàn 12 phút (delta +12), không rõ máy
  await dung(con, laptop, "2026-12-08", "roblox.exe", "giai_tri", 30);
  await dung(con, pc, "2026-12-08", "minecraft.exe", "giai_tri", 10);
  const tatCa = (await bc.baoCaoTuan(fam, con, now)).tuanNay.tongGiaiTri;
  const l = (await bc.baoCaoTuan(fam, con, now, false, { may: laptop })).tuanNay.tongGiaiTri;
  const p = (await bc.baoCaoTuan(fam, con, now, false, { may: pc })).tuanNay.tongGiaiTri;
  assert.equal(tatCa, 48);
  assert.equal(l, 36, "48 × 30/40");
  assert.equal(p, 12, "48 × 10/40");
});

test("CSV theo tuần + máy đang xem", async () => {
  const { fam, con, laptop, pc } = await nha();
  const now = VN("2026-12-09T10:00:00");
  await choi(con, laptop, VN("2026-12-01T09:00:00"), 50);
  await choi(con, pc, VN("2026-12-01T10:00:00"), 7);
  const r = await xuatCsvBaoCao(fam, con, now, { lui: 1, may: laptop });
  assert.match(r.tenTep, /-2026-11-30\.csv$/);
  assert.ok(r.noiDung.includes("50"), "phút của Laptop tuần trước");
});

test("may không thuộc Con / Con nhà khác ⇒ 404", async () => {
  const { fam, con } = await nha();
  const khac = await nha();
  await loi(bc.baoCaoTuan(fam, con, VN("2026-12-09T10:00:00"), false, { may: khac.laptop }), "khong_thay_may");
  await loi(bc.baoCaoTuan(fam, khac.con, VN("2026-12-09T10:00:00")), "khong_thay");
});

test("API GET con/:id/bao-cao?lui=&may=: lùi tuần, lọc máy, máy lạ 404", async () => {
  // đường API dùng new Date() bên trong (t.mock.timers với Date làm tiến trình test không thoát ở tệp này) ⇒ test không tự đọc đồng hồ:
  // lấy «hôm nay» do máy chủ trả rồi đặt dòng sổ theo tuần đó
  const { bm, con, laptop, pc } = await nha();
  const tok = await taoPhien(bm);
  const goi = async (duong: string) => {
    const r = await xuLyM(new Request(`http://x/api/m/${duong}`, { headers: { authorization: `Bearer ${tok}` } }), duong.split("?")[0].split("/"));
    return { status: r.status, body: (await r.json()) as any };
  };
  const dau0 = await goi(`con/${con}/bao-cao`);
  const t2Truoc = congNgay(dauTuan(dau0.body.homNay as string), -7);
  await choi(con, laptop, VN(`${t2Truoc}T12:00:00`), 25);
  await choi(con, pc, VN(`${t2Truoc}T13:00:00`), 10);
  const nay = await goi(`con/${con}/bao-cao`);
  // mỗi lần gọi so với «hôm nay» của CHÍNH lần đó (qua nửa đêm CN → T2 giữa hai lần gọi không làm test đỏ)
  const t2Cua = (r: { body: { homNay: string } }, lui = 0) => congNgay(dauTuan(r.body.homNay), -7 * lui);
  assert.equal(nay.status, 200);
  assert.equal(nay.body.tuanNay.dau, t2Cua(nay));
  assert.equal(nay.body.may.length, 2);
  const truoc = await goi(`con/${con}/bao-cao?lui=1`);
  assert.equal(truoc.body.tuanNay.dau, t2Cua(truoc, 1));
  const theoMay = await goi(`con/${con}/bao-cao?lui=1&may=${encodeURIComponent(laptop)}`);
  // số phút gắn với tuần dòng sổ đã đặt: chỉ so khi tuần chưa sang (lần chạy vắt qua nửa đêm CN thì bỏ qua phần này)
  if (t2Cua(truoc, 1) === t2Truoc) assert.equal(truoc.body.tuanNay.tongGiaiTri, 35);
  if (t2Cua(theoMay, 1) === t2Truoc) assert.equal(theoMay.body.tuanNay.tongGiaiTri, 25);
  assert.equal(theoMay.body.mayChon, laptop);
  const sai = await goi(`con/${con}/bao-cao?may=khong-co`);
  assert.equal(sai.status, 404);
  assert.equal(sai.body.error, "khong_thay_may");
  const am = await goi(`con/${con}/bao-cao?lui=-2`);
  assert.equal(am.body.tuanNay.dau, t2Cua(am), "lui âm ⇒ tuần này");
});
