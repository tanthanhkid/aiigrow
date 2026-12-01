// #903 — TEST BẤT BIẾN «một nguồn số sao / phút»: với mỗi kịch bản, MỌI đường đọc (Ba Mẹ, Con, khay, Policy máy) trả CÙNG bộ số `so`
// (lib/bo-so.ts), và mọi trường cũ đứng cạnh `so` phải khớp `so` (app / agent đã phát vẫn đúng). Mốc giờ truyền vào — không dùng đồng hồ thật.
// Lệch từng gặp: #658 (ví / báo cáo / màn hình), #672 (Hôm nay vs Đã dùng), #700/#704/#705 (bốn nguồn «đã chơi», trần tự tính ở app),
// #810 (phút theo máy, sao sau vay), #903 (49 sao nhưng «= 38 phút chơi»: phút đã kẹp giới hạn bị in thành số sao).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const g = await import("./gia-dinh.ts");
const la = await import("./luat-app.ts");
const v = await import("./vi.ts");
const qg = await import("./quy-gio.ts");
const mc = await import("./may-con.ts");
const ss = await import("./so-sao.ts");
const pt = await import("./phan-thuong.ts");
const hv = await import("./hoc-vien.ts");
const tre = await import("./choi-tre.ts");
const yc = await import("./yeu-cau.ts");
const { homNay } = await import("./bao-cao.ts");
const { homNayDung } = await import("./hom-nay-dung.ts");
const { conMay } = await import("./may-nhieu-con.ts");
const { hoSoMay } = await import("./pin-be.ts");
const { boSoCon, boSoKhongGioiHan } = await import("./bo-so.ts");
const { tinhBoSo, docBoSo, conGioiHanNgay } = await import("./quy-doi-sao.ts");
const { xuLyConSao } = await import("./api-sao.ts");
const { one, q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { taoPhien } = await import("./auth.ts");
type BoSo = import("./quy-doi-sao.ts").BoSo;

const VN = (s: string) => new Date(`${s}+07:00`);
const sau = (d: Date, phut: number) => new Date(d.getTime() + phut * 60000);

async function nha(sao: number, tz = "Asia/Ho_Chi_Minh") {
  const { fam, bm } = await taoNha("Mẹ Lan", tz);
  const con = await g.taoCon(fam, { ten: "Máy ảo", saoKhoiDau: 0 });
  if (sao) await v.dieuChinhTay(fam, con, sao, "Sao thử", bm);
  const may = (await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "AIIGROW-CON")).deviceId as string;
  await la.datLuat(fam, { muc: "roblox.exe", ten: "Roblox", loai: "giai_tri", nhom: "game" });
  return { fam, bm, con, may };
}
/** Chơi «Tính phút» liên tục `phut` phút kể từ `tu` (mỗi phút một lần báo, như agent). */
async function choi(con: string, tu: Date, phut: number, may?: string) {
  for (let i = 1; i <= phut; i++) await ss.truPhutChoi(con, 1, sau(tu, i), { muc: "roblox.exe", may });
  return sau(tu, phut);
}
const kid = async (con: string, duong: string, now: Date) =>
  (await (await xuLyConSao(con, null, new Request(`http://x/api/kid/${duong}`), duong.split("/"), {}, { now }))!.json()) as Record<string, any>;

/** MỌI đường đọc số của Con lúc `now` → tên đường ⇒ phản hồi (đã có `so`). */
async function docHet(fam: string, con: string, may: string, now: Date) {
  const mayRow = (await one<any>(`select * from devices where id = $1`, [may]))!;
  const hn = await homNay(fam, con, now), dd = await homNayDung(fam, con, now), cm = await conMay(fam, may, now), hs = await hoSoMay(mayRow, now);
  const pol = await mc.taoPolicy(mayRow, con, { gioMaySai: false }, now), tq = await hv.tongQuan(con, now);
  const kq = await kid(con, "quy", now);
  return {
    "bo-so (nguồn)": { so: await boSoCon(con, now) },
    "Ba Mẹ gia-dinh › con[] / kid toi (homNay)": hn,
    "Ba Mẹ con/:id/hom-nay": dd,
    "Ba Mẹ con/:id/hom-nay › choi": dd.choi,
    "Ba Mẹ con/:id/gio-choi": await qg.gioChoiCua(fam, con, now),
    "Ba Mẹ con/:id/vi-sao": await ss.viSao(fam, con, {}, now),
    "Ba Mẹ may/:id/con › ds[]": cm.ds.find((x) => x.id === con)!,
    "Máy chon-con › con[]": (hs.con as any[]).find((x) => x.id === con)!,
    "Máy Policy › sao": pol.sao!,
    "Khay hoc-vien/tong-quan": tq,
    "Khay hoc-vien/tong-quan › soSao": tq.soSao,
    "Con kid/cua-hang": await pt.cuaHang(con, {}, now),
    "Khay hoc-vien/cua-hang": await hv.cuaHangKhay(con, now),
    "Con kid/nha": await tre.nhaTre({ id: con, family_id: fam, device_id: null }, now),
    "Con kid/sao": await kid(con, "sao", now),
    "Con kid/quy": kq,
    "Con kid/quy › soSao": kq.soSao,
  } as Record<string, Record<string, any>>;
}

/** Bất biến: mọi đường cùng `so`; trường cũ cạnh `so` khớp `so`; nội tại bộ số nhất quán. → bộ số. */
async function batBien(nhan: string, fam: string, con: string, may: string, now: Date): Promise<BoSo> {
  const het = await docHet(fam, con, may, now);
  const goc = het["bo-so (nguồn)"].so as BoSo;
  for (const [ten, r] of Object.entries(het)) {
    assert.ok(r.so, `${nhan} · ${ten}: thiếu khoá so`);
    assert.deepEqual(r.so, goc, `${nhan} · ${ten}: bộ số khác nguồn`);
    // trường cũ: «sao» / «soDu» / «saoTieuDuoc» luôn là SAO KHẢ DỤNG; «phutChoiHomNay» / «daChoi» / «phutChoi» của homNay là ĐÃ CHƠI
    for (const k of ["soDu", "saoTieuDuoc"]) if (typeof r[k] === "number") assert.equal(r[k], goc.sao, `${nhan} · ${ten}.${k} ≠ so.sao`);
    if (typeof r.sao === "number") assert.equal(r.sao, goc.sao, `${nhan} · ${ten}.sao ≠ so.sao`);
    if (typeof r.no === "number") assert.equal(r.no, goc.no, `${nhan} · ${ten}.no ≠ so.no`);
    for (const k of ["phutChoiHomNay", "daChoi"]) if (typeof r[k] === "number") assert.equal(r[k], goc.daChoi, `${nhan} · ${ten}.${k} ≠ so.daChoi`);
    if (typeof r.phutChoiDuoc === "number") assert.equal(r.phutChoiDuoc, goc.phutChoiDuoc, `${nhan} · ${ten}.phutChoiDuoc`);
    // app / agent CŨ đọc trường cũ qua docBoSo cũng ra cùng sao + phút chơi được (khi phản hồi có đủ trường cũ)
    if (typeof r.saoTieuDuoc === "number") {
      const cu = docBoSo({ ...r, so: undefined });
      assert.deepEqual([cu.sao, cu.phutChoiDuoc, cu.no], [goc.sao, goc.phutChoiDuoc, goc.no], `${nhan} · ${ten}: trường cũ lệch bộ số`);
    }
  }
  // trường cũ mang nghĩa «phút chơi được» (đã kẹp) — đúng bằng so.phutChoiDuoc, KHÔNG được coi là số sao
  assert.equal(het["Máy Policy › sao"].phutCon, goc.phutChoiDuoc, `${nhan}: Policy sao.phutCon`);
  assert.equal(het["Con kid/sao"].phutCon, goc.phutChoiDuoc, `${nhan}: kid/sao phutCon`);
  assert.equal(het["Ba Mẹ con/:id/hom-nay › choi"].conPhut, goc.phutChoiDuoc, `${nhan}: hom-nay choi.conPhut`);
  assert.equal(het["Ba Mẹ gia-dinh › con[] / kid toi (homNay)"].phutChoi, goc.daChoi, `${nhan}: gia-dinh phutChoi (đã chơi)`);
  assert.equal(het["Ba Mẹ may/:id/con › ds[]"].phutChoi, goc.phutChoiDuoc, `${nhan}: trang máy phutChoi (chơi được)`);
  // sổ cái: so.sao = tổng points (kẹp 0) · so.daChoi = tổng dòng choi hôm nay của trang máy cộng mọi máy
  assert.equal(goc.sao, Math.max(0, await v.soDu(con)), `${nhan}: so.sao ≠ sổ cái`);
  assert.equal(goc.no, await v.noCua(con), `${nhan}: so.no ≠ sổ cái`);
  // nội tại
  assert.equal(goc.saoTru, goc.daChoi);
  assert.equal(goc.saoBiGiu, goc.sao - goc.phutChoiDuoc);
  assert.ok(goc.phutChoiDuoc >= 0 && goc.phutChoiDuoc <= goc.sao && goc.sao >= 0 && goc.no >= 0 && goc.daChoi >= 0, `${nhan}: số âm / phút > sao`);
  assert.equal(goc.hetSao, goc.sao <= 0); assert.equal(goc.choiDuoc, goc.phutChoiDuoc > 0);
  assert.equal(goc.lyDo === null, goc.sao > 0 && goc.saoBiGiu === 0, `${nhan}: hai số khác nhau phải có lý do`);
  if (goc.conNgay !== null && goc.sao > 0) assert.ok(goc.phutChoiDuoc <= goc.conNgay, `${nhan}: phút chơi được vượt phần còn của giới hạn ngày`);
  // #903 (01/12) — một quy tắc làm tròn: «đã chơi» + «còn» = giới hạn ngày (không «đã chơi 9» cạnh «còn 35» của giới hạn 45)
  if (goc.gioiHanNgay !== null && goc.conNgay !== null) assert.equal(goc.conNgay, conGioiHanNgay(goc.gioiHanNgay, goc.daChoi), `${nhan}: «còn» ≠ giới hạn − «đã chơi»`);
  assert.ok(goc.cau.con.includes(`${goc.sao.toLocaleString("en-US").replace(/,/g, ".")} sao`), `${nhan}: câu phải ghi đúng số sao`);
  return goc;
}

test("#903 tái hiện ca 01/12: 49 sao, giới hạn ngày còn 38 phút, đã dùng 7 phút ⇒ MỌI màn «49 sao» + «hôm nay chơi được 38 phút», không nơi nào «38 sao»", async () => {
  const { fam, bm, con, may } = await nha(56);
  await qg.luuGioiHan(fam, con, { gioiHanNgayThuong: 45, gioiHanCuoiTuan: 45 }, bm);
  const now = await choi(con, VN("2026-12-01T11:00:00"), 7, may);   // thứ Ba 11:00–11:07: trừ 7 sao ⇒ còn 49; giới hạn 45 − 7 = 38
  const so = await batBien("#903", fam, con, may, now);
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.daChoi, so.saoBiGiu, so.lyDo, so.gioiHanNgay, so.conNgay], [49, 38, 7, 11, "gioi_han_ngay", 45, 38]);
  assert.equal(so.cau.sao, "49 sao");
  assert.equal(so.cau.con, "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)");
  assert.equal(so.cau.daChoi, "Hôm nay đã chơi 7 phút · −7 sao");
  // đúng chỗ Nghi thấy lệch: trang chủ (hom-nay › choi), trang máy, Policy khay — trước đây choi.conPhut = 38 bị in «còn 38 sao = 38 phút»
  const dd = await homNayDung(fam, con, now);
  assert.equal(dd.choi.so.sao, 49);
  assert.equal(dd.choi.conPhut, 38, "trường cũ conPhut là PHÚT đã kẹp — app mới không được in nó thành sao");
  // Ba Mẹ khoá máy rồi xem: số không đổi
  await mc.khoaNgay(fam, con, true, bm, null, now);
  const khoa = await batBien("#903 đang khoá", fam, con, may, now);
  assert.deepEqual([khoa.sao, khoa.phutChoiDuoc], [49, 38]);
});

test("bất biến: không giới hạn · vay khi hết sao · chơi sao vay · hoàn tác vay · kiếm sao trả nợ trước", async () => {
  const { fam, bm, con, may } = await nha(5);
  const t0 = VN("2026-11-18T15:00:00");
  let so = await batBien("mới", fam, con, may, t0);
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.daChoi, so.no, so.lyDo], [5, 5, 0, 0, null]);
  let now = await choi(con, t0, 8, may);                                   // chỉ có 5 sao ⇒ trừ 5, hết sao
  so = await batBien("hết sao", fam, con, may, now);
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.daChoi, so.hetSao, so.lyDo], [0, 0, 5, true, "het_sao"]);
  const vay = await ss.choVay(fam, con, 15, bm, { mucDich: "choi" }, undefined, now);
  assert.deepEqual(vay.so, await boSoCon(con, now), "kết quả cho vay mang đúng bộ số sau vay");
  so = await batBien("vừa vay", fam, con, may, now);
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.no, so.saoVayChuaTieu, so.daChoi], [15, 15, 15, 15, 5]);
  assert.equal(so.cau.no, "Đang nợ Ba Mẹ 15 sao");
  const ht = await ss.hoanTacVay(fam, vay.id, bm, sau(now, 0.5));
  assert.deepEqual(ht.so, await boSoCon(con, sau(now, 0.5)));
  so = await batBien("hoàn tác vay", fam, con, may, sau(now, 0.5));
  assert.deepEqual([so.sao, so.no, so.daChoi], [0, 0, 5]);
  await ss.choVay(fam, con, 10, bm, { mucDich: "choi" }, undefined, sau(now, 1));
  now = await choi(con, sau(now, 1), 4, may);                              // chơi 4 sao vay
  so = await batBien("chơi sao vay", fam, con, may, now);
  assert.deepEqual([so.sao, so.no, so.saoVayChuaTieu, so.daChoi], [6, 10, 6, 9]);
  await v.dieuChinhTay(fam, con, 7, "Thưởng dọn phòng", bm);               // kiếm 7 ⇒ trả nợ 7, sao tiêu được không đổi
  so = await batBien("kiếm sao trả nợ", fam, con, may, now);
  assert.deepEqual([so.sao, so.no, so.saoVayChuaTieu], [6, 3, 3]);
  const tang = await ss.tangSao(fam, con, 12, "Giỏi lắm", bm, now);        // tặng 12: trả nợ 3 còn lại, +9 sao
  assert.deepEqual(tang.so, await boSoCon(con, now));
  so = await batBien("tặng sao", fam, con, may, now);
  assert.deepEqual([so.sao, so.no], [15, 0]);
});

test("bất biến: giới hạn ngày + vay để chơi nới giới hạn · hết giới hạn ngày còn sao · mỗi lượt + đang nghỉ", async () => {
  const { fam, bm, con, may } = await nha(100);
  await qg.luuGioiHan(fam, con, { gioiHanNgayThuong: 20, gioiHanCuoiTuan: 60 }, bm);
  const t0 = VN("2026-11-18T15:00:00");                                    // thứ Tư
  let now = await choi(con, t0, 20, may);
  let so = await batBien("hết giới hạn ngày", fam, con, may, now);
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.daChoi, so.lyDo, so.conNgay, so.choiDuoc], [80, 0, 20, "het_gio_ngay", 0, false]);
  assert.equal(so.cau.con, "còn 80 sao · hôm nay đã chơi đủ 20 phút (theo giới hạn giờ chơi)");
  await ss.choVay(fam, con, 10, bm, { mucDich: "choi" }, undefined, now);  // vay để chơi ⇒ giới hạn hôm nay 30, còn 10
  so = await batBien("vay nới giới hạn", fam, con, may, now);
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.gioiHanNgay, so.conNgay, so.no, so.lyDo], [90, 10, 30, 10, 10, "gioi_han_ngay"]);
  // sáng hôm sau (giờ gia đình): đã chơi về 0, giới hạn về 20, sao giữ nguyên
  so = await batBien("sang ngày", fam, con, may, VN("2026-11-19T07:00:00"));
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.daChoi, so.gioiHanNgay, so.conNgay], [90, 20, 0, 20, 20]);

  // mỗi lượt 10 phút rồi nghỉ
  const b = await nha(40);
  await qg.luuGioiHan(b.fam, b.con, { phutMoiLuot: 10 }, b.bm);
  now = await choi(b.con, t0, 6, b.may);
  so = await batBien("giữa lượt", b.fam, b.con, b.may, now);
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.lyDo, so.gioiHanNgay], [34, 4, "gioi_han_luot", null]);
  assert.equal(so.cau.con, "còn 34 sao · lượt này chơi được 4 phút (theo giới hạn mỗi lượt)");
  now = await choi(b.con, now, 4, b.may);
  so = await batBien("đang nghỉ", b.fam, b.con, b.may, sau(now, 1));
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.lyDo], [30, 0, "dang_nghi"]);
  assert.match(so.cau.con, /^còn 30 sao · đang nghỉ giữa hai lượt, chơi tiếp lúc \d\d:\d\d$/);
});

test("bất biến: đổi quà giữ sao, Ba Mẹ từ chối ⇒ hoàn · «Mở hết» · Ba Mẹ trừ tay", async () => {
  const { fam, bm, con, may } = await nha(60);
  await qg.luuGioiHan(fam, con, { gioiHanNgayThuong: 30, gioiHanCuoiTuan: 30 }, bm);
  const now = await choi(con, VN("2026-11-18T15:00:00"), 3, may);
  const qua = await pt.taoQua(fam, { ten: "Kem", diem: 40 });
  const doi = await pt.doiQua(con, qua, now);
  let so = await batBien("giữ sao cho quà", fam, con, may, now);
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.daChoi], [17, 17, 3]);      // 57 − 40 giữ cho quà; giới hạn còn 27 > 17 ⇒ không kẹp
  await pt.huyPhieu(fam, doi.phieu, bm, now);
  so = await batBien("quà bị từ chối ⇒ hoàn", fam, con, may, now);
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.daChoi, so.lyDo], [57, 27, 3, "gioi_han_ngay"]);
  await v.dieuChinhTay(fam, con, -7, "Phạt", bm);
  so = await batBien("trừ tay", fam, con, may, now);
  assert.deepEqual([so.sao, so.phutChoiDuoc], [50, 27]);
  await q(`update children set che_do_chan = 'mo_het' where id = $1`, [con]);
  so = await batBien("Mở hết", fam, con, may, now);
  assert.deepEqual([so.sao, so.phutChoiDuoc, so.lyDo, so.gioiHanNgay], [50, 50, null, null]);   // Mở hết: không giới hạn, không trừ sao
});

test("bất biến: đổi ngày theo MÚI GIỜ GIA ĐÌNH (không theo giờ máy chủ / UTC)", async () => {
  // nhà ở Los Angeles (UTC−8 tháng 11): chơi 23:50–23:58 rồi 00:05–00:09 giờ nhà
  const { fam, bm, con, may } = await nha(100, "America/Los_Angeles");
  await qg.luuGioiHan(fam, con, { gioiHanNgayThuong: 30, gioiHanCuoiTuan: 30 }, bm);
  const toi = new Date("2026-11-18T23:50:00-08:00");
  let now = await choi(con, toi, 8, may);
  let so = await batBien("23:58 giờ nhà", fam, con, may, now);
  assert.deepEqual([so.sao, so.daChoi, so.conNgay, so.phutChoiDuoc], [92, 8, 22, 22]);
  now = await choi(con, new Date("2026-11-19T00:05:00-08:00"), 4, may);
  so = await batBien("00:09 giờ nhà — ngày mới", fam, con, may, now);
  assert.deepEqual([so.sao, so.daChoi, so.conNgay, so.phutChoiDuoc], [88, 4, 26, 26]);
  // cùng khoảnh khắc đó ở nhà Việt Nam là 15:09 chiều 19/11 — nhà VN chơi lúc 14:00 vẫn thuộc «hôm nay»
  const vn = await nha(100);
  await choi(vn.con, VN("2026-11-19T14:00:00"), 5, vn.may);
  so = await batBien("nhà VN cùng lúc", vn.fam, vn.con, vn.may, now);
  assert.equal(so.daChoi, 5);
});

test("bất biến: nhiều máy, nhiều bé — số đi theo BÉ, giống nhau trên mọi máy; chơi song song hai máy không trừ đôi", async () => {
  const { fam, bm, con, may } = await nha(50);
  const em = await g.taoCon(fam, { ten: "Em Bi", saoKhoiDau: 0 });
  await v.dieuChinhTay(fam, em, 20, "Sao thử", bm);
  const may2 = (await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "PC phòng khách")).deviceId as string;
  await q(`insert into device_children(device_id, child_id, family_id) values ($1, $2, $3) on conflict do nothing`, [may2, em, fam]);
  await qg.luuGioiHan(fam, con, { gioiHanNgayThuong: 25, gioiHanCuoiTuan: 25 }, bm);
  const t0 = VN("2026-11-18T15:00:00");
  for (let i = 1; i <= 6; i++) {                                           // hai máy báo cùng phút ⇒ chỉ trừ 1 sao / phút
    await ss.truPhutChoi(con, 1, sau(t0, i), { muc: "roblox.exe", may });
    await ss.truPhutChoi(con, 1, sau(t0, i), { muc: "roblox.exe", may: may2 });
  }
  let now = await choi(con, sau(t0, 6), 4, may2);
  await choi(em, t0, 3, may2);
  const a1 = await batBien("anh · máy 1", fam, con, may, now), a2 = await batBien("anh · máy 2", fam, con, may2, now);
  assert.deepEqual(a1, a2, "cùng bé, hai máy ⇒ cùng bộ số");
  assert.deepEqual([a1.sao, a1.daChoi, a1.phutChoiDuoc, a1.conNgay], [40, 10, 15, 15]);
  const e = await batBien("em · máy 2", fam, em, may2, now);
  assert.deepEqual([e.sao, e.daChoi, e.phutChoiDuoc, e.lyDo], [17, 3, 17, null]);
  // trang máy: tổng «đã chơi trên máy này» của mọi máy = so.daChoi
  const [m1, m2] = await Promise.all([conMay(fam, may, now), conMay(fam, may2, now)]);
  const tren = (cm: typeof m1, id: string) => cm.ds.find((x) => x.id === id)!.phutHomNay;
  assert.equal(tren(m1, con) + tren(m2, con), a1.daChoi, "phút đã chơi theo máy cộng lại = đã chơi hôm nay");
  // lời xin vay: màn xử lý của Ba Mẹ mang cùng bộ số
  const r = await yc.guiYeuCau(em, may2, { loai: "vay_sao", soSao: 10, mucDich: "choi" });
  assert.deepEqual((await yc.chiTietYc(fam, r.id, now)).so, e);
  now = sau(now, 1);
  assert.deepEqual(await batBien("anh · phút sau", fam, con, may, now), a1);
});

test("đường HTTP Ba Mẹ (con/:id, vi, quy, gia-dinh) mang `so` và trường cũ khớp `so`", async (t) => {
  const { fam, bm, con } = await nha(30);
  const now = VN("2026-11-18T15:00:00");
  await ss.choVay(fam, con, 10, bm, { mucDich: "choi" }, undefined, now);
  t.mock.timers.enable({ apis: ["Date"], now });   // route dùng new Date() bên trong ⇒ đóng băng đồng hồ ở mốc cố định
  const tok = await taoPhien(bm);
  const m = async (duong: string) => (await (await xuLyM(new Request(`http://x/api/m/${duong}`, { headers: { authorization: `Bearer ${tok}` } }), duong.split("/"))).json()) as Record<string, any>;
  const goc = await boSoCon(con, now);
  const gd = (await m("gia-dinh")).con.find((x: { id: string }) => x.id === con);
  for (const [ten, r] of Object.entries({ "con/:id": await m(`con/${con}`), "con/:id/vi": await m(`con/${con}/vi`), "con/:id/quy": await m(`con/${con}/quy`),
    "con/:id/gio-choi": await m(`con/${con}/gio-choi`), "con/:id/hom-nay": await m(`con/${con}/hom-nay`), "con/:id/vi-sao": await m(`con/${con}/vi-sao`), "gia-dinh": gd })) {
    assert.deepEqual(r.so, goc, `${ten}: so`);
    for (const k of ["sao", "soDu"]) if (typeof r[k] === "number") assert.equal(r[k], goc.sao, `${ten}.${k}`);
    if (typeof r.no === "number") assert.equal(r.no, goc.no, `${ten}.no`);
  }
  assert.deepEqual([goc.sao, goc.no, goc.saoVayChuaTieu], [40, 10, 10]);
});

test("trang máy: một bé không dựng được giới hạn ⇒ vẫn trả danh sách, bé đó lùi về bộ số chỉ từ sổ sao", async () => {
  const { fam, bm, con, may } = await nha(30);
  const em = await g.taoCon(fam, { ten: "Em Bi", saoKhoiDau: 0 });
  await v.dieuChinhTay(fam, em, 12, "Sao thử", bm);
  await q(`insert into device_children(device_id, child_id, family_id) values ($1, $2, $3) on conflict do nothing`, [may, em, fam]);
  await q(`update children set cau_hinh = '"hong"'::jsonb where id = $1`, [em]);   // cấu hình hỏng (chuỗi thay vì đối tượng)
  const now = VN("2026-11-18T15:00:00");
  const cm = await conMay(fam, may, now);
  assert.equal(cm.ds.find((x) => x.id === con)!.so.sao, 30);
  assert.equal(cm.ds.find((x) => x.id === em)!.so.sao, 12);
  assert.deepEqual(await boSoKhongGioiHan(em), tinhBoSo({ tong: 12, no: 0, daChoi: 0, gioiHan: null }));
  // các đường khác cũng không hỏng vì bé này: chọn bé trên máy, cửa hàng, cho vay (giao dịch vẫn ghi)
  const hs = await hoSoMay((await one<any>(`select * from devices where id = $1`, [may]))!, now);
  assert.equal((hs.con as any[]).find((x) => x.id === em).so.sao, 12);
  assert.equal((await pt.cuaHang(em, {}, now)).so.sao, 12);
  assert.equal((await ss.choVay(fam, em, 10, bm, { mucDich: "choi" }, undefined, now)).so.sao, 22);
  assert.equal(await v.soDu(em), 22);
});

test("công thức: bảng ca dùng chung cho mọi nền (server · app · khay Windows đọc cùng tệp bo-so-ca.json)", () => {
  const ca = JSON.parse(readFileSync(new URL("./test-fixtures/bo-so-ca.json", import.meta.url), "utf8")) as { ten: string; vao: Parameters<typeof tinhBoSo>[0]; ra: Partial<BoSo> & { cauCon: string; cauPhut: string } }[];
  assert.ok(ca.length >= 10);
  for (const c of ca) {
    const so = tinhBoSo(c.vao);
    const { cauCon, cauPhut, ...so0 } = c.ra;
    for (const [k, x] of Object.entries(so0)) assert.deepEqual((so as Record<string, unknown>)[k], x, `${c.ten}: ${k}`);
    assert.equal(so.cau.con, cauCon, `${c.ten}: câu «còn»`);
    assert.equal(so.cau.phut, cauPhut, `${c.ten}: câu phút`);
  }
});

test("bản chép công thức ở app (mobile/src/lib/quy-doi-sao.ts) giống máy chủ từng byte", () => {
  const doc = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
  assert.equal(doc("../../mobile/src/lib/quy-doi-sao.ts"), doc("./quy-doi-sao.ts"), "sửa công thức ⇒ chép y nguyên sang mobile/src/lib/quy-doi-sao.ts");
});

test("docBoSo: máy chủ cũ (không có `so`) ⇒ dựng từ trường cũ, không coi phút đã kẹp là sao", () => {
  const cu = docBoSo({ sao: 49, saoTieuDuoc: 49, phutCon: 38, no: 0, phutChoiHomNay: 7 });
  assert.deepEqual([cu.sao, cu.phutChoiDuoc, cu.daChoi, cu.saoBiGiu], [49, 38, 7, 11]);
  const vi = docBoSo({ soDu: 20, sao: 20, phutCon: 20, no: 5 });
  assert.deepEqual([vi.sao, vi.phutChoiDuoc, vi.no, vi.lyDo], [20, 20, 5, null]);
  assert.deepEqual([docBoSo(null).sao, docBoSo(undefined).cau.con], [0, "còn 0 sao = 0 phút chơi"]);
});
