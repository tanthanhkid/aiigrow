// node --test src/lib/nhap-hinh.test.ts — #1467: màn bị tắt giữa chừng, quay lại không mất hình đã chọn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { docNhapHinh, donNhapHinh, ghiNhapHinh, hoanGhi, khoNhapHinh, xoaNhapHinh, type KhoChu } from "./nhap-hinh.ts";

const taoKho = (day = false): KhoChu & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => { if (day) throw new Error("đầy"); m.set(k, v); }, removeItem: (k) => { m.delete(k); } };
};
const hinh = (base64: string) => ({ mime: "image/jpeg", base64, nguon: "chup" as const });
const bai = { khay: { ds: [hinh("a"), hinh("b")], trong: 1 }, chu: "Con xếp sách rồi" };
const T = 1_000_000;

test("quay lại đúng lượt thì còn nguyên hình, thứ tự và chữ", () => {
  const k = taoKho();
  ghiNhapHinh(k, "l1", bai, T);
  assert.deepEqual(docNhapHinh(k, "l1", T + 60_000), bai);
  assert.equal(docNhapHinh(k, "l2", T), null, "lượt khác không thấy");
  assert.ok(docNhapHinh(k, "l1", T), "hỏi lượt khác không làm mất");
});

test("gửi xong, bỏ hết hình hoặc quá một ngày thì xoá", () => {
  const k = taoKho();
  ghiNhapHinh(k, "l1", bai, T);
  xoaNhapHinh(k, "l2");
  assert.equal(k.m.size, 1);
  xoaNhapHinh(k, "l1");
  assert.equal(k.m.size, 0);
  ghiNhapHinh(k, "l1", bai, T);
  ghiNhapHinh(k, "l1", { khay: { ds: [], trong: null }, chu: " " }, T);
  assert.equal(k.m.size, 0);
  ghiNhapHinh(k, "l1", bai, T);
  assert.equal(docNhapHinh(k, "l1", T + 24 * 3600_000), null);
  assert.equal(k.m.size, 0);
});

test("hết chỗ / bản lưu hỏng không làm hỏng màn", () => {
  assert.doesNotThrow(() => ghiNhapHinh(taoKho(true), "l1", bai, T));
  const k = taoKho();
  k.m.set("aiig_tre_nhap_hinh", "{hỏng");
  assert.equal(docNhapHinh(k, "l1", T), null);
});

test("trình duyệt thường không lưu", () => {
  assert.equal(khoNhapHinh("Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36"), null);
  assert.equal(khoNhapHinh(undefined), null);
  assert.equal(docNhapHinh(null, "l1", T), null);
});

test("mở app: chỉ xoá bản lưu quá hạn hoặc hỏng", () => {
  const k = taoKho();
  ghiNhapHinh(k, "l1", bai, T);
  donNhapHinh(k, T + 60_000);
  assert.deepEqual(docNhapHinh(k, "l1", T + 60_000), bai);
  donNhapHinh(k, T + 24 * 3600_000);
  assert.equal(k.m.size, 0);
  k.m.set("aiig_tre_nhap_hinh", "{hỏng");
  donNhapHinh(k, T);
  assert.equal(k.m.size, 0);
  assert.doesNotThrow(() => { donNhapHinh(k, T); donNhapHinh(null, T); });
});

test("gộp lần lưu: chờ rồi ghi bản cuối, mở camera / ẩn trang thì ghi ngay, gửi xong thì bỏ", (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const da: string[] = [];
  const g = hoanGhi<string>((b) => { da.push(b); }, 500);
  g.dat("a"); t.mock.timers.tick(300); g.dat("ab"); t.mock.timers.tick(499);
  assert.deepEqual(da, []);
  t.mock.timers.tick(1);
  assert.deepEqual(da, ["ab"]);
  g.dat("abc"); g.ngay();
  assert.deepEqual(da, ["ab", "abc"]);
  g.ngay(); t.mock.timers.tick(1000);
  assert.deepEqual(da, ["ab", "abc"], "không ghi lại bản đã ghi");
  g.dat("x"); g.bo(); t.mock.timers.tick(1000);
  assert.deepEqual(da, ["ab", "abc"]);
});
