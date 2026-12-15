// node --test src/lib/vong-tai.test.ts — #1327: vòng quay kéo-tải-lại tắt khi tải xong hoặc khi quá hạn (đồng hồ giả, không chờ thật).
import { test } from "node:test";
import assert from "node:assert/strict";
import { choVongTai, VONG_TOI_DA_MS } from "./vong-tai.ts";

/** Đồng hồ giả: ghi lại hẹn giờ, `chay()` bắn hẹn còn lại. */
function dongHo() {
  const hen: { fn: () => void; ms: number; huy: boolean }[] = [];
  return {
    hen,
    henGio: (fn: () => void, ms: number) => { const h = { fn, ms, huy: false }; hen.push(h); return h; },
    huyGio: (h: never) => { (h as unknown as { huy: boolean }).huy = true; },
    chay: () => { for (const h of hen) if (!h.huy) h.fn(); },
  };
}

test("tải xong trước hạn ⇒ thôi chờ ngay, huỷ hẹn giờ", async () => {
  const dh = dongHo();
  await choVongTai(Promise.resolve("ok"), VONG_TOI_DA_MS, dh.henGio, dh.huyGio);
  assert.equal(dh.hen.length, 1);
  assert.equal(dh.hen[0].ms, VONG_TOI_DA_MS);
  assert.equal(dh.hen[0].huy, true);
});

test("tải lỗi ⇒ vẫn thôi chờ (không ném lỗi ra vòng quay)", async () => {
  const dh = dongHo();
  await choVongTai(Promise.reject(new Error("mất mạng")), 500, dh.henGio, dh.huyGio);
  assert.equal(dh.hen[0].huy, true);
});

test("tải chậm ⇒ quá hạn thì thôi chờ dù lần tải chưa xong", async () => {
  const dh = dongHo();
  let xong = false;
  const cho = choVongTai(new Promise(() => {}), 500, dh.henGio, dh.huyGio).then(() => { xong = true; });
  await Promise.resolve();
  assert.equal(xong, false);
  dh.chay();
  await cho;
  assert.equal(xong, true);
});

test("không có lần tải (undefined) ⇒ thôi chờ ngay", async () => {
  const dh = dongHo();
  await choVongTai(undefined, 500, dh.henGio, dh.huyGio);
  assert.equal(dh.hen[0].huy, true);
});

test("hạn mặc định ngắn (≤ 1,5 giây)", () => {
  assert.ok(VONG_TOI_DA_MS > 0 && VONG_TOI_DA_MS <= 1500);
});
