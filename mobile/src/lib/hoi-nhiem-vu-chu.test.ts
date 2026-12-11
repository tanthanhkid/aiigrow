// #1136: đếm chữ (< 5 chữ ⇒ hỏi lại), «mở máy lại» sau ≥ 30 phút ở nền, giữ / bỏ câu trả lời chờ gửi theo mã lỗi.
import { test } from "node:test";
import assert from "node:assert/strict";
import { demChu, duChu, giuLaiKhiLoi, laMoMayLai, NEN_TOI_THIEU_MS } from "./hoi-nhiem-vu-chu.ts";

test("đếm chữ theo khoảng trắng; ≥ 5 chữ mới coi là đã ghi nhiệm vụ", () => {
  assert.equal(demChu(""), 0);
  assert.equal(demChu("   \n "), 0);
  assert.equal(demChu("Bài tập Toán"), 3);
  assert.equal(duChu("Bài tập Toán trang"), false);
  assert.equal(duChu("  Bài tập\nToán  trang 25 "), true);
});

test("mở máy lại: chỉ khi đã xuống nền ≥ 30 phút", () => {
  const t = 1_800_000_000_000;
  assert.equal(laMoMayLai(null, t), false);
  assert.equal(laMoMayLai(t - NEN_TOI_THIEU_MS + 1, t), false);
  assert.equal(laMoMayLai(t - NEN_TOI_THIEU_MS, t), true);
});

test("hàng chờ: lỗi mạng / 401 / 409 / 5xx giữ lại; 400 bỏ", () => {
  assert.equal(giuLaiKhiLoi(0), true);
  assert.equal(giuLaiKhiLoi(401), true);
  assert.equal(giuLaiKhiLoi(409), true);
  assert.equal(giuLaiKhiLoi(503), true);
  assert.equal(giuLaiKhiLoi(400), false);
});
