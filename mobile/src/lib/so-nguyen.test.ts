import assert from "node:assert/strict";
import { test } from "node:test";
import { docSoNguyen, LOI_SO_NGUYEN, loiSoNguyen, loiSoTrongKhoang, soCoDauGo, soNguyenGo } from "./so-nguyen.ts";

test("#743: gõ từng phím «2» «.» «5» giữ nguyên «2.5» (không dính thành 25), báo chỉ nhập số nguyên", () => {
  let o = "";
  for (const k of "2.5") o = soNguyenGo(o + k);
  assert.equal(o, "2.5");
  assert.ok(Number.isNaN(docSoNguyen(o)));
  assert.equal(loiSoNguyen(o), LOI_SO_NGUYEN);
  o = "";
  for (const k of "45.5") o = soNguyenGo(o + k);
  assert.equal(o, "45.5");
  assert.equal(loiSoNguyen(o), LOI_SO_NGUYEN);
  assert.equal(loiSoNguyen("3."), LOI_SO_NGUYEN);
  assert.equal(loiSoNguyen("2,5"), LOI_SO_NGUYEN);
});

test("số nguyên, trống, hàng nghìn", () => {
  assert.equal(soNguyenGo("a1b2"), "12");
  assert.equal(docSoNguyen("120"), 120);
  assert.equal(docSoNguyen(""), null);
  assert.equal(docSoNguyen("1.000"), 1000);
  assert.ok(Number.isNaN(docSoNguyen("2,500")), "dấu phẩy là thập phân kiểu Việt");
  assert.equal(loiSoNguyen("25"), null);
  assert.equal(loiSoNguyen(""), null);
});

test("#964: Tặng sao «-5» / «101» báo lỗi tại ô, không tự đổi số", () => {
  assert.equal(soCoDauGo("-5"), "-5");
  assert.equal(soCoDauGo("5-"), "5");
  assert.equal(loiSoTrongKhoang("-5", 100), "Số sao phải lớn hơn 0");
  assert.equal(loiSoTrongKhoang("0", 100), "Số sao phải lớn hơn 0");
  assert.equal(loiSoTrongKhoang("101", 100), "Tối đa 100 sao");
  assert.equal(loiSoTrongKhoang("10000", 9999), "Tối đa 9.999 sao");
  assert.equal(loiSoTrongKhoang("2.5", 100), LOI_SO_NGUYEN);
  assert.equal(loiSoTrongKhoang("100", 100), null);
  assert.equal(loiSoTrongKhoang("", 100), null);
});

test("#1056: ô tự nhập số sao của quà / việc — «-5» báo lỗi, không thành 5", async () => {
  const { loiSaoTu } = await import("./sao-tu-nhap.ts");
  assert.equal(soCoDauGo("-5"), "-5", "giữ dấu trừ trong ô");
  assert.deepEqual([soCoDauGo("\u22125"), soCoDauGo("\u201360"), soCoDauGo("\u20145"), soCoDauGo("\uFF0D5")], ["-5", "-60", "-5", "-5"], "dấu trừ kiểu chữ / gạch ngang dán vào");
  assert.equal(loiSaoTu("-5", 1000, true), "Số sao phải lớn hơn 0");
  assert.equal(loiSaoTu("0", 1000, true), "Số sao phải lớn hơn 0");
  assert.equal(loiSaoTu("-", 1000, true), "Số sao phải lớn hơn 0");
  assert.equal(loiSaoTu("1001", 1000, true), "Tối đa 1.000 sao");
  assert.equal(loiSaoTu("2.5", 1000, true), "Chỉ nhập số nguyên");
  assert.equal(loiSaoTu("", 1000, true), "Nhập số sao", "mở «Tự chọn…» mà chưa nhập");
  assert.equal(loiSaoTu("", 1000, false), null, "chưa mở ⇒ dùng chip");
  assert.equal(loiSaoTu("25", 1000, true), null);
});
