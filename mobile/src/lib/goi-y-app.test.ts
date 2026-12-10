// node --test src/lib/goi-y-app.test.ts — #1155: gợi ý app 4 nhóm, mặc định theo nhóm, bỏ app đã có.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GOI_Y_APP, goiYAppConLai, khoaApp, tatCaGoiYApp, timGoiYApp } from "./goi-y-app.ts";

test("đúng 4 nhóm theo thứ tự, mặc định: chỉ Giải trí trừ sao", () => {
  assert.deepEqual(GOI_Y_APP.map((g) => [g.ten, g.nhom]), [
    ["Học tập", "khong_tinh_phut"], ["Liên lạc học tập", "khong_tinh_phut"], ["Sáng tạo", "khong_tinh_phut"], ["Giải trí", "tinh_phut"],
  ]);
});
test("không trùng tên app giữa các nhóm, nhóm nào cũng có app", () => {
  const ten = tatCaGoiYApp().map((a) => khoaApp(a.ten));
  assert.equal(new Set(ten).size, ten.length);
  for (const g of GOI_Y_APP) assert.ok(g.ds.length >= 4, g.ten);
});
test("bỏ app đã có (không phân biệt dấu/hoa thường), nhóm hết app thì bỏ", () => {
  const giaiTri = GOI_Y_APP.find((g) => g.k === "giai_tri")!.ds.map((a) => a.ten.toUpperCase());
  const r = goiYAppConLai(["olm", "zoom ", ...giaiTri]);
  assert.deepEqual(r.map((g) => g.k), ["hoc_tap", "lien_lac", "sang_tao"]);
  assert.ok(!r[0].ds.some((a) => a.ten === "OLM"));
  assert.ok(!r[1].ds.some((a) => a.ten === "Zoom"));
  assert.equal(goiYAppConLai([]).length, 4);
});
test("tìm app trong danh sách trả nhóm mặc định", () => {
  assert.equal(timGoiYApp("roblox")?.nhom, "tinh_phut");
  assert.equal(timGoiYApp("Học với AiiRob")?.nhom, "khong_tinh_phut");
  assert.equal(timGoiYApp("App lạ"), null);
});
test("tên không có chữ Latin không trùng nhau", () => {
  assert.notEqual(khoaApp("抖音"), khoaApp("微信"));
  assert.equal(khoaApp(" 抖 音 "), "抖音");
  assert.equal(goiYAppConLai(["抖音"]).length, 4);
});
