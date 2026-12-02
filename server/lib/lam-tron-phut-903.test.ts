// #903 (Nghi test 01/12, bản 84 / agent Windows 0.2.46) — MỘT quy tắc làm tròn phút cho «đã chơi», «còn của giới hạn ngày», nhật ký «đã dùng gì»:
//   1. Giới hạn ngày 45, đã chơi 9 phút mà web ghi «còn 35 phút»: phần còn lấy 45 − 9,4 phút lẻ rồi làm tròn xuống riêng ⇒ lệch 1 phút với «đã chơi 9».
//   2. Nhật ký «13′ · −9 sao»: hai lần báo «1 phút» cách nhau dưới 60 giây (nhịp đồng bộ lệch vài giây) bị coi là TRÙNG cả phút ⇒ mất sao trừ.
// Mốc giờ truyền vào (có giây lẻ) — không dùng đồng hồ thật.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const la = await import("./luat-app.ts");
const v = await import("./vi.ts");
const qg = await import("./quy-gio.ts");
const ss = await import("./so-sao.ts");
const { dongBo, taoPolicy } = await import("./may-con.ts");
const { homNayDung } = await import("./hom-nay-dung.ts");
const { boSoCon, boSoTuQuy } = await import("./bo-so.ts");
const { conGioiHanNgay } = await import("./quy-doi-sao.ts");
const { q } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

type MayRow = Parameters<typeof dongBo>[0];
const VN = (s: string) => new Date(`${s}+07:00`);
const sauGiay = (d: Date, giay: number) => new Date(d.getTime() + giay * 1000);

async function nha(sao: number, gioiHan = 45) {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Máy ảo", saoKhoiDau: 0 });
  await v.dieuChinhTay(fam, con, sao, "Sao thử", bm);
  const mayId = (await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "AIIGROW-CON")).deviceId as string;
  await la.datLuat(fam, { muc: "roblox.exe", ten: "Roblox", loai: "giai_tri", nhom: "game" });
  if (gioiHan) await qg.luuGioiHan(fam, con, { gioiHanNgayThuong: gioiHan, gioiHanCuoiTuan: gioiHan }, bm);
  const may = async () => (await q<Record<string, unknown>>(`select * from devices where id = $1`, [mayId]))[0] as MayRow;
  return { fam, bm, con, mayId, may };
}

/** Bất biến làm tròn: «đã chơi» + «còn» = giới hạn ngày ở MỌI nơi phát số (bộ số, hom-nay › choi, giờ chơi, khối gioiHan gửi máy). */
async function kiemLamTron(nhan: string, n: Awaited<ReturnType<typeof nha>>, now: Date, gioiHan: number) {
  const qy = await qg.quyHomNay(n.con, now), so = boSoTuQuy(qy);
  assert.deepEqual(so, await boSoCon(n.con, now), `${nhan}: bộ số`);
  assert.equal(so.gioiHanNgay, gioiHan, `${nhan}: giới hạn ngày`);
  assert.equal(so.conNgay, conGioiHanNgay(gioiHan, so.daChoi), `${nhan}: «còn» phải = giới hạn − «đã chơi» (đã chơi ${so.daChoi}, còn ${so.conNgay})`);
  assert.equal(so.daChoi, await ss.phutDaTruHomNay(q, n.con, "Asia/Ho_Chi_Minh", now), `${nhan}: «đã chơi» = sao trừ hôm nay`);
  const sh = qg.soHomNay(qy), gm = qg.gioiHanMay(qy.gioiHan);
  assert.deepEqual([sh.daChoi, sh.conNgay, sh.gioiHanNgay], [so.daChoi, so.conNgay, gioiHan], `${nhan}: soHomNay (web Ba Mẹ)`);
  assert.deepEqual([gm.daChoi, gm.conNgay, gm.ngayPhut], [so.daChoi, so.conNgay, gioiHan], `${nhan}: khối gioiHan gửi máy Con / khay`);
  if (so.conNgay! > 0) assert.equal(qy.gioiHan.cau, `Còn ${so.conNgay} phút hôm nay`, `${nhan}: câu máy Con`);
  if (so.sao > so.conNgay! && so.conNgay! > 0) assert.equal(so.phutChoiDuoc, so.conNgay, `${nhan}: phút chơi được = phần còn của giới hạn`);
  return { qy, so };
}

test("daTinhTrongCuaSo (thuần): chỉ tính phần GIAO NHAU của đoạn đã ghi với cửa sổ", () => {
  const t0 = VN("2026-12-01T11:06:17");
  const doan = (cuoiGiay: number, phut: number) => ({ luc: sauGiay(t0, cuoiGiay), phut });
  // đoạn (−2″, 58″] và cửa sổ (58″, 118″] ⇒ không giao
  assert.equal(ss.daTinhTrongCuaSo([doan(58, 1)], sauGiay(t0, 58), sauGiay(t0, 118)), 0);
  // đoạn (0, 60″] và cửa sổ (58″, 118″] ⇒ giao 2 giây (trước đây tính cả 1 phút)
  assert.ok(Math.abs(ss.daTinhTrongCuaSo([doan(60, 1)], sauGiay(t0, 58), sauGiay(t0, 118)) - 2 / 60) < 1e-9);
  // trùng hẳn (hai máy song song cùng khung) ⇒ đủ 1 phút
  assert.equal(ss.daTinhTrongCuaSo([doan(118, 1)], sauGiay(t0, 58), sauGiay(t0, 118)), 1);
  // đoạn dài trùm cửa sổ, mốc cuối SAU cửa sổ (máy kia đã báo phần chơi sau) ⇒ đủ cả cửa sổ
  assert.equal(ss.daTinhTrongCuaSo([doan(300, 5)], sauGiay(t0, 58), sauGiay(t0, 118)), 1);
  assert.equal(ss.daTinhTrongCuaSo([], t0, sauGiay(t0, 60)), 0);
});

test("#903 ca 1: giới hạn 45, chơi 9 phút 24 giây (mốc giây lẻ) ⇒ «đã chơi 9» + «còn 36» = 45 — không còn «còn 35»", async () => {
  const n = await nha(53);
  const t0 = VN("2026-12-01T11:06:17");
  for (let i = 1; i <= 9; i++) await ss.truPhutChoi(n.con, 1, sauGiay(t0, i * 60), { muc: "roblox.exe", may: n.mayId });
  await ss.truPhutChoi(n.con, 0.4, sauGiay(t0, 9 * 60 + 24), { muc: "roblox.exe", may: n.mayId });   // 24 giây của phút thứ 10 đang dở
  const now = sauGiay(t0, 9 * 60 + 31);
  const { qy, so } = await kiemLamTron("9′24″", n, now, 45);
  assert.deepEqual([so.sao, so.daChoi, so.conNgay, so.phutChoiDuoc, so.lyDo], [44, 9, 36, 36, "gioi_han_ngay"]);
  assert.equal(so.cau.con, "còn 44 sao · hôm nay chơi được 36 phút (theo giới hạn giờ chơi)");
  assert.equal(so.cau.daChoi, "Hôm nay đã chơi 9 phút · −9 sao");
  assert.deepEqual([qy.gioiHan.daChoi, qy.gioiHan.conNgay, qy.gioiHan.phutToiDa, qy.conPhut], [9, 36, 36, 36]);
  const dd = await homNayDung(n.fam, n.con, now);
  assert.deepEqual([dd.choi.daChoi, dd.choi.conNgay, dd.choi.gioiHanNgay, dd.choi.conPhut], [9, 36, 45, 36], "web «Hôm nay» / «Đã dùng gì»");
  const pol = await taoPolicy(await n.may(), n.con, { gioMaySai: false }, now);
  const soMay = (pol.sao as unknown as { so: import("./quy-doi-sao.ts").BoSo }).so;
  assert.deepEqual([soMay.daChoi, soMay.conNgay, soMay.phutChoiDuoc], [9, 36, 36], "Policy máy Con / khay");
  // đủ giây của phút thứ 10 ⇒ cả hai số cùng nhảy: 10 + 35
  await ss.truPhutChoi(n.con, 0.6, sauGiay(t0, 600), { muc: "roblox.exe", may: n.mayId });
  const sau = (await kiemLamTron("10′00″", n, sauGiay(t0, 601), 45)).so;
  assert.deepEqual([sau.sao, sau.daChoi, sau.conNgay], [43, 10, 35]);
});

test("#903 ca 1 (quét từng nhịp 24 giây tới hết giới hạn): «đã chơi» + «còn» luôn = giới hạn; hết đúng lúc trừ đủ sao của giới hạn", async () => {
  const n = await nha(80, 10);
  const t0 = VN("2026-12-01T15:00:07");
  let khoaLuc: number | null = null;
  for (let i = 1; i <= 27; i++) {
    await ss.truPhutChoi(n.con, 0.4, sauGiay(t0, i * 24), { muc: "roblox.exe", may: n.mayId });
    const { qy, so } = await kiemLamTron(`nhịp ${i}`, n, sauGiay(t0, i * 24 + 1), 10);
    assert.equal(so.daChoi, Math.min(10, Math.floor(i * 0.4 + 1e-6)), `nhịp ${i}: phút trọn`);
    if (qy.gioiHan.hetNgay && khoaLuc === null) khoaLuc = i;
    assert.equal(qy.gioiHan.hetNgay, so.daChoi >= 10, `nhịp ${i}: hết ngày ⇔ đã trừ đủ 10 sao`);
    if (qy.gioiHan.hetNgay) assert.deepEqual([so.phutChoiDuoc, so.lyDo, so.cau.phut], [0, "het_gio_ngay", "hôm nay đã chơi đủ 10 phút (theo giới hạn giờ chơi)"]);
  }
  assert.equal(khoaLuc, 25, "khoá ở nhịp thứ 25 (đủ 10 phút), không sớm hơn 1 phút");
});

test("#903: phần lẻ mang từ hôm qua sang (0,7 phút) không làm «đã chơi» và «còn» lệch nhau", async () => {
  const n = await nha(60);
  const qua = VN("2026-11-30T23:50:11");
  await ss.truPhutChoi(n.con, 0.7, qua, { muc: "roblox.exe", may: n.mayId });            // hôm qua: 42 giây lẻ, chưa đủ phút
  const t0 = VN("2026-12-01T08:10:43");
  for (let i = 1; i <= 8; i++) await ss.truPhutChoi(n.con, 1, sauGiay(t0, i * 60), { muc: "roblox.exe", may: n.mayId });
  await ss.truPhutChoi(n.con, 0.5, sauGiay(t0, 510), { muc: "roblox.exe", may: n.mayId });   // hôm nay 8,5 phút + 0,7 mang sang ⇒ 9 sao
  const { so } = await kiemLamTron("mang sang", n, sauGiay(t0, 515), 45);
  assert.deepEqual([so.daChoi, so.conNgay, so.sao], [9, 36, 51]);
});

test("#903 ca 2: agent báo từng phút với nhịp lệch giây (58″ / 62″ / 55″…) ⇒ không mất phút; nhật ký cộng lại = «đã chơi»", async () => {
  for (const nhip of [[58, 62], [55, 65], [45, 75], [60], [59]]) {
    const n = await nha(60);
    const ngay = "2026-12-01";
    let t = VN("2026-12-01T11:06:17");
    for (let i = 1; i <= 13; i++) {
      t = sauGiay(t, nhip[(i - 1) % nhip.length]);
      // agent gửi TỔNG phút trong ngày của app + mốc cuối khung giờ chơi; máy chủ nhận trễ 3 giây
      await dongBo(await n.may(), { usage: [{ muc: "roblox.exe", phut: i, day: ngay, cuoiLuc: t.toISOString() }] }, sauGiay(t, 3));
    }
    const now = sauGiay(t, 20), nhan = `nhịp ${nhip.join("/")}″`;
    const { so } = await kiemLamTron(nhan, n, now, 45);
    // 02/12 (nghiệm thu kb-903 ca B): MỘT máy báo phần tăng của bộ đếm của nó ⇒ đoạn của chính máy không bị coi là trùng: 13 phút máy đo = 13 sao
    // ở MỌI nhịp (trước 01/12 mất cả phút: 13′ chỉ trừ 7 sao; 01/12 còn mất đúng số giây «trùng»: nhịp 62/58 ⇒ 9 phút báo chỉ trừ 8)
    assert.equal(so.daChoi, 13, `${nhan}: sao trừ`);
    const dd = await homNayDung(n.fam, n.con, now);
    const dong = dd.dung.filter((x) => x.tinhGio);
    assert.deepEqual(dong.map((x) => [x.ten, x.phut]), [["Roblox", 13]], `${nhan}: dòng nhật ký`);
    assert.equal(dong.reduce((a, x) => a + x.sao, 0), so.daChoi, `${nhan}: nhật ký cộng lại ≠ «đã chơi»`);
    assert.equal(dd.choi.daChoi, so.daChoi);
    assert.equal(so.sao, 60 - so.daChoi);
  }
});

test("#903 ca 2: hai máy chơi SONG SONG vẫn không trừ đôi; nối tiếp sát nhau không mất phút", async () => {
  const n = await nha(60, 0);
  const t0 = VN("2026-12-01T19:00:09");
  // song song: máy A và phiên web báo cùng khung, lệch nhau 20 giây ⇒ 5 phút + 20 giây đuôi, không phải 10 phút
  for (let i = 1; i <= 5; i++) {
    await ss.truPhutChoi(n.con, 1, sauGiay(t0, i * 60), { muc: "roblox.exe", may: n.mayId });
    await ss.truPhutChoi(n.con, 1, sauGiay(t0, i * 60 + 20), { muc: "youtube.com" });
  }
  assert.equal((await boSoCon(n.con, sauGiay(t0, 330))).daChoi, 5);
  // nối tiếp: nghỉ 10 phút rồi chơi 5 phút, mỗi lần báo cách 57 giây ⇒ trừ thêm 4 (mất 12 giây trùng, không mất 4 phút)
  const t1 = sauGiay(t0, 900);
  for (let i = 1; i <= 5; i++) await ss.truPhutChoi(n.con, 1, sauGiay(t1, i * 57), { muc: "roblox.exe", may: n.mayId });
  const so = await boSoCon(n.con, sauGiay(t1, 300));
  assert.equal(so.daChoi, 10);   // 5 + 20″ + 4′48″ = 10 phút 8 giây ⇒ 10 phút trọn
  assert.equal(so.sao, 50);
});

test("#903 (02/12): nhịp 62/58″ máy báo 9 phút ⇒ trừ đúng 9 sao (nghiệm thu kb-903 ca B); hai máy song song qua đồng bộ vẫn không trừ đôi", async () => {
  const n = await nha(53);
  const ngay = "2026-12-01";
  let t = VN("2026-12-01T13:06:17");
  for (let i = 1; i <= 9; i++) {
    t = sauGiay(t, [62, 58][(i - 1) % 2]);
    await dongBo(await n.may(), { usage: [{ muc: "roblox.exe", phut: i, day: ngay, cuoiLuc: sauGiay(t, -3).toISOString() }] }, t);
  }
  await dongBo(await n.may(), { usage: [{ muc: "roblox.exe", phut: 9, day: ngay, cuoiLuc: t.toISOString() }] }, sauGiay(t, 24));
  const { so } = await kiemLamTron("62/58″", n, sauGiay(t, 24), 45);
  assert.deepEqual([so.daChoi, so.conNgay, so.sao], [9, 36, 44]);
  const dd = await homNayDung(n.fam, n.con, sauGiay(t, 24));
  assert.deepEqual(dd.dung.filter((x) => x.tinhGio).map((x) => [x.ten, x.phut, x.sao]), [["Roblox", 9, 9]]);

  // máy thứ hai của cùng bé chơi CÙNG khung ⇒ đoạn của máy kia vẫn là trùng (kênh khác) — 5 phút song song chỉ trừ ~5, không 10
  const m = await nha(60, 0);
  const may2 = (await g.ghepMay(await g.taoMaGhep(m.fam, m.con, "windows"), "windows", "AIIGROW-CON-2")).deviceId as string;
  const docMay = async (id: string) => (await q<Record<string, unknown>>(`select * from devices where id = $1`, [id]))[0] as MayRow;
  let u = VN("2026-12-01T19:00:09");
  for (let i = 1; i <= 5; i++) {
    u = sauGiay(u, 60);
    await dongBo(await m.may(), { usage: [{ muc: "roblox.exe", phut: i, day: ngay, cuoiLuc: u.toISOString() }] }, sauGiay(u, 1));
    await dongBo(await docMay(may2), { usage: [{ muc: "roblox.exe", phut: i, day: ngay, cuoiLuc: sauGiay(u, 10).toISOString() }] }, sauGiay(u, 11));
  }
  const so2 = await boSoCon(m.con, sauGiay(u, 30));
  assert.ok(so2.daChoi >= 5 && so2.daChoi <= 6, `song song 5 phút (lệch 10″) trừ ${so2.daChoi}`);

  // MỘT máy, hai app «Tính phút» cùng đếm (mỗi phút báo +1 cho mỗi app) ⇒ phần chồng cả phút với đoạn trước của chính máy vẫn là trùng: 5 phút ⇒ ~5 sao
  const k = await nha(60, 0);
  let x = VN("2026-12-01T20:00:09");
  for (let i = 1; i <= 5; i++) {
    x = sauGiay(x, 60);
    await dongBo(await k.may(), { usage: [{ muc: "roblox.exe", phut: i, day: ngay, cuoiLuc: x.toISOString() }, { muc: "minecraft.exe", phut: i, day: ngay, cuoiLuc: x.toISOString() }] }, sauGiay(x, 2));
  }
  const so3 = await boSoCon(k.con, sauGiay(x, 30));
  assert.ok(so3.daChoi >= 5 && so3.daChoi <= 7, `hai app cùng lúc trên một máy 5 phút trừ ${so3.daChoi} (không được ~10)`);
});

test("#903: phút chơi mà KHÔNG trừ được sao (hết sao lúc báo bù) vẫn ăn vào giới hạn ngày", async () => {
  const n = await nha(5, 30);
  const t0 = VN("2026-12-01T09:00:13");
  await ss.truPhutChoi(n.con, 40, sauGiay(t0, 2400), { muc: "roblox.exe", may: n.mayId });   // báo bù 40 phút, chỉ có 5 sao để trừ
  await ss.choVay(n.fam, n.con, 30, n.bm, { mucDich: "choi" }, undefined, sauGiay(t0, 2460));
  const qy = await qg.quyHomNay(n.con, sauGiay(t0, 2470));
  assert.deepEqual([qy.phutTruHomNay, qy.gioiHan.ngayPhut, qy.gioiHan.daChoi, qy.gioiHan.conNgay, qy.conPhut], [5, 60, 40, 20, 20]);
});

test("#903: lượt và giới hạn ngày hết gần như cùng lúc ⇒ lý do là hết ngày, không báo «nghỉ, chơi tiếp lúc…»", async () => {
  const n = await nha(100, 30);
  await qg.luuGioiHan(n.fam, n.con, { gioiHanNgayThuong: 30, gioiHanCuoiTuan: 30, phutMoiLuot: 15 }, n.bm);
  const t0 = VN("2026-12-01T15:00:05");
  for (let i = 1; i <= 15; i++) await ss.truPhutChoi(n.con, 1, sauGiay(t0, i * 60), { muc: "roblox.exe", may: n.mayId });
  const t1 = sauGiay(t0, 30 * 60);                                                           // nghỉ đủ 15 phút, lượt 2
  for (let i = 1; i <= 14; i++) await ss.truPhutChoi(n.con, 1, sauGiay(t1, i * 60), { muc: "roblox.exe", may: n.mayId });
  await ss.truPhutChoi(n.con, 0.5, sauGiay(t1, 870), { muc: "roblox.exe", may: n.mayId });   // 29,5 phút: lượt còn 0,5 ⇒ nghỉ; ngày còn 0,5
  const qy = await qg.quyHomNay(n.con, sauGiay(t1, 875));
  assert.deepEqual([qy.phutTruHomNay, qy.gioiHan.lyDoKhoa, qy.gioiHan.hetNgay, qy.conPhut], [29, "het_gio_ngay", true, 0]);
});
