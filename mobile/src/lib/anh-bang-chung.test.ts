// node --test src/lib/anh-bang-chung.test.ts — #1158: số ảnh cần chụp, hàng ảnh tối đa 3, bỏ ảnh bằng ✕ / «Chụp lại», chữ «Ảnh 1/2 · …».
import { test } from "node:test";
import assert from "node:assert/strict";
import { ANH_TOI_DA_LUOT, boAnh, duAnh, NHAC_AN_TOAN, soAnhCan, themAnh, tieuKhungChup } from "./anh-bang-chung.ts";

test("việc trước/sau cần 2 ảnh, việc khác 1 ảnh", () => {
  assert.equal(soAnhCan({ ten: "Lau sàn nhà", mo_ta: "Lau sàn khoảng 100 m², chụp trước và sau." }), 2);
  assert.equal(soAnhCan({ ten: "Dọn phòng (trước & sau)", mo_ta: "" }), 2);
  assert.equal(soAnhCan({ ten: "Dọn bàn học", mo_ta: "Chụp trước sau khi dọn" }), 2);
  assert.equal(soAnhCan({ ten: "Rửa chén sau bữa ăn", mo_ta: "" }), 1);          // có «sau» nhưng không có «trước»
  assert.equal(soAnhCan({ ten: "Đánh răng trước khi ngủ", mo_ta: null }), 1);     // có «trước» nhưng không có «sau»
  assert.equal(soAnhCan({ ten: "Làm bài tập", mo_ta: "Ôn bài trước, sau đó làm bài" }), 1);  // «trước, sau đó» là trình tự, không phải trước/sau
  assert.equal(soAnhCan({ ten: "Lau bàn", mo_ta: "Chụp trước và sau".normalize("NFD") }), 2);  // chữ tổ hợp (NFD)
  assert.equal(soAnhCan(null), 1);
});

test("hàng ảnh tối đa 3, ảnh thứ 4 không đè ảnh cũ", () => {
  let ds: string[] = [];
  for (const a of ["a", "b", "c", "d"]) ds = themAnh(ds, a);
  assert.deepEqual(ds, ["a", "b", "c"]);
  assert.equal(ANH_TOI_DA_LUOT, 3);
});

test("bỏ ảnh theo vị trí; vị trí lạ giữ nguyên; không sửa mảng gốc", () => {
  const goc = ["a", "b", "c"];
  assert.deepEqual(boAnh(goc, 1), ["a", "c"]);
  assert.deepEqual(boAnh(goc, goc.length - 1), ["a", "b"]);   // «Chụp lại» = bỏ ảnh vừa chụp
  assert.deepEqual(boAnh(goc, 5), ["a", "b", "c"]);
  assert.deepEqual(boAnh(goc, -1), ["a", "b", "c"]);
  assert.deepEqual(goc, ["a", "b", "c"]);
});

test("chữ khung chụp «Ảnh i/n · tên» và đủ ảnh", () => {
  assert.equal(tieuKhungChup(0, 2, "Dọn giường"), "Ảnh 1/2 · Dọn giường");
  assert.equal(tieuKhungChup(1, 2, "Dọn giường"), "Ảnh 2/2 · Dọn giường");
  assert.equal(tieuKhungChup(0, 1, "Rửa chén"), "Ảnh 1/1 · Rửa chén");
  assert.equal(tieuKhungChup(2, 2, null), "Ảnh 3/3");                         // chụp thêm ảnh thứ 3 (tối đa)
  assert.equal(duAnh(1, 2), false);
  assert.equal(duAnh(2, 2), true);
  assert.match(NHAC_AN_TOAN, /đừng chụp mặt hay giấy tờ/);
});
