import assert from "node:assert/strict";
import { test } from "node:test";
import { canhKhoi, laLoiKhoi, type ToanCuc } from "./khoi-js.ts";

const K = "/_expo/static/js/web/[con]-abc.js";
/** Trình duyệt giả: `kq[i]` = lượt nạp thứ i trả gì («tot» đăng ký module, «rong» bắn load mà không có module, «loi» bắn error). */
const dung = (...kq: ("tot" | "rong" | "loi")[]) => {
  let src: string | null = null;
  const nap: string[] = [], nghi: number[] = [], module: unknown[] = [];
  const g: ToanCuc = {
    __d: (_f, id) => module.push(id),
    __loadBundleAsync: async (d) => {
      const k = kq[nap.length] ?? "rong";
      nap.push(d as string);
      await null;
      if (k === "loi") throw new Error("mất mạng");
      if (k === "tot") { src = `https://a.vn${encodeURI(d as string)}`; g.__d!(() => {}, 885, []); src = null; }
    },
  };
  canhKhoi(g, () => src, async (ms) => { nghi.push(ms); });
  return { g, nap, nghi, module };
};

test("khối đăng ký module ngay ⇒ nạp một lần", async () => {
  const t = dung("tot");
  await t.g.__loadBundleAsync!(K);
  assert.deepEqual([t.nap, t.nghi, t.module], [[K], [], [885]]);
});

test("#1529 tệp về rỗng (vẫn bắn load) ⇒ nạp lại bằng đường khác cache, có module thì xong", async () => {
  const t = dung("rong", "tot");
  await t.g.__loadBundleAsync!(K);
  assert.deepEqual([t.nap, t.nghi], [[K, `${K}?thu=1`], [300]]);
});

test("rớt mạng một nhịp ⇒ nạp lại", async () => {
  const t = dung("loi", "loi", "tot");
  await t.g.__loadBundleAsync!(K);
  assert.equal(t.nap.length, 3);
});

test("không bao giờ có module ⇒ dừng sau 3 lượt, báo lỗi khối; gọi lại thì thử lại từ đầu", async () => {
  const t = dung("rong", "loi", "rong", "tot");
  await assert.rejects(t.g.__loadBundleAsync!(K), (e) => laLoiKhoi(e));
  assert.equal(t.nap.length, 3);
  await t.g.__loadBundleAsync!(K);
  assert.equal(t.nap.length, 4);
});

test("hai màn cùng gọi một khối ⇒ nạp chung một lượt", async () => {
  const t = dung("tot");
  await Promise.all([t.g.__loadBundleAsync!(K), t.g.__loadBundleAsync!(K)]);
  assert.equal(t.nap.length, 1);
});

test("phân biệt lỗi thiếu mã với lỗi trong màn; thiếu bộ nạp (app native) ⇒ không đụng", () => {
  assert.equal(laLoiKhoi(new Error('Requiring unknown module "885".')), true);
  assert.equal(laLoiKhoi(new TypeError("x is undefined")), false);
  const g: ToanCuc = {};
  canhKhoi(g, () => null, async () => {});
  assert.deepEqual(g, {});
});
