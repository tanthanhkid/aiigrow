import assert from "node:assert/strict";
import { test } from "node:test";
import { cauConSao, cauPhutChoi, phutChoiDuoc, phutTuSao, saoBiGiu, saoKhaDungTu } from "./quy-doi-sao.ts";

test("1 sao = 1 phút, không âm, làm tròn một lần", () => {
  assert.equal(saoKhaDungTu(-5), 0);
  assert.equal(saoKhaDungTu(48.6), 49);
  assert.equal(phutTuSao(49), 49);
  assert.equal(phutTuSao(-3), 0);
});
test("kẹp theo giới hạn ngày: 49 sao, còn 38 phút ⇒ chơi 38, giữ 11", () => {
  assert.equal(phutChoiDuoc(49, null), 49);
  assert.equal(phutChoiDuoc(49, 38), 38);
  assert.equal(phutChoiDuoc(49, 38.9999999), 39);
  assert.equal(phutChoiDuoc(49, 38.4), 38);
  assert.equal(phutChoiDuoc(10, 38), 10);
  assert.equal(phutChoiDuoc(49, -4), 0);
  assert.equal(saoBiGiu(49, 38), 11);
  assert.equal(saoBiGiu(49, 49), 0);
});
test("nợ / vay: sao khả dụng là sao tiêu được, nợ không trừ vào phút", () => {
  // vay 15 khi hết sao: tổng sổ 15, nợ 15 ⇒ chơi được 15 phút
  assert.equal(phutChoiDuoc(saoKhaDungTu(15), null), 15);
  // tiêu hết, sổ lệch âm ⇒ 0 phút
  assert.equal(phutChoiDuoc(saoKhaDungTu(-20), null), 0);
});
test("câu chữ: không bị giới hạn nói «= N phút chơi», bị giới hạn ghi lý do", () => {
  assert.equal(cauConSao(49, 49), "còn 49 sao = 49 phút chơi");
  assert.equal(cauPhutChoi(1020, 1020), "= 1.020 phút chơi");
  assert.equal(cauConSao(49, 38), "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)");
  assert.equal(cauConSao(0, 0), "còn 0 sao = 0 phút chơi");
});

test("saoKepGioiHan: 49 sao, giới hạn ngày còn 38 ⇒ sao 49, phutCon 38, câu ghi lý do", async () => {
  const { saoKepGioiHan } = await import("./quy-gio.ts");
  const st = { sao: 49, no: 0, phutCon: 49, saoVayChuaTieu: 0, hetSao: false, canhBaoNo: false };
  const gh = { apDung: true, lyDoKhoa: null, cau: null, phutToiDa: 38, conNgay: 38, conLuot: null, ngayPhut: 45, nghiDenGio: null };
  const kep = saoKepGioiHan({ soSao: st, conPhut: 38, phutTruHomNay: 7, gioiHan: gh } as never);
  assert.equal(kep.sao, 49); assert.equal(kep.saoTieuDuoc, 49); assert.equal(kep.phutCon, 38); assert.equal(kep.phutChoiDuoc, 38); assert.equal(kep.saoBiGiu, 11);
  assert.equal(kep.cau.phut, "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)");
  const ko = saoKepGioiHan({ soSao: st, conPhut: 49, phutTruHomNay: 7, gioiHan: { ...gh, apDung: false } } as never);
  assert.equal(ko.saoBiGiu, 0); assert.equal(ko.cau.phut, "còn 49 sao = 49 phút chơi");
  // #903: khối cũ và bộ số `so` đi cùng nhau, cùng số
  assert.deepEqual([kep.so.sao, kep.so.phutChoiDuoc, kep.so.daChoi, kep.phutChoiHomNay, kep.so.cau.con], [49, 38, 7, 7, kep.cau.phut]);
});

test("phút lẻ sát số nguyên không báo giới hạn giả", () => {
  assert.equal(saoBiGiu(49, 48.9999999), 0);
  assert.equal(cauConSao(49, 48.9999999), "còn 49 sao = 49 phút chơi");
});

test("câu chữ dùng cùng số đã làm tròn xuống với phút chơi", () => {
  assert.equal(cauConSao(49, 38.6), "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)");
});
