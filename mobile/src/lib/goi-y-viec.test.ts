import { test } from "node:test";
import assert from "node:assert/strict";
import { goiYTheoMuc, mucForm, type ViecGoiY } from "./goi-y-viec.ts";

const v = (ma: string, muc: ViecGoiY["muc"], xemThem = false): ViecGoiY => ({ ma, muc, ten: ma, sao: 10, hinh: "sach", xemThem });
const KHO = [v("h1", "hoc"), v("h2", "hoc"), v("h3", "hoc"), v("d1", "van_dong"), v("g1", "giup"), v("gx", "giup", true), v("k1", "khac"), v("h4", "hoc")];

test("đã chọn mục ⇒ chỉ việc của mục đó, bỏ kho «Xem thêm», tối đa N", () => {
  assert.deepEqual(goiYTheoMuc(KHO, "hoc").map((x) => x.ma), ["h1", "h2", "h3", "h4"]);
  assert.deepEqual(goiYTheoMuc(KHO, "hoc", 2).map((x) => x.ma), ["h1", "h2"]);
  assert.deepEqual(goiYTheoMuc(KHO, "giup_ba_me").map((x) => x.ma), ["g1"]);
  assert.deepEqual(goiYTheoMuc(KHO, "khac").map((x) => x.ma), ["k1"]);
});

test("chưa chọn mục ⇒ xen Học · Vận động · Giúp Ba Mẹ, không có Khác", () => {
  assert.deepEqual(goiYTheoMuc(KHO, null).map((x) => x.ma), ["h1", "d1", "g1", "h2", "h3", "h4"]);
  assert.deepEqual(goiYTheoMuc([], null), []);
});

test("bỏ việc tự chấm «Học 1 bài với AiiRob»", () => {
  const rob: ViecGoiY = { ma: "hoc_5", muc: "hoc", ten: "Học 1 bài với AiiRob", sao: 20, hinh: "robot" };
  assert.deepEqual(goiYTheoMuc([rob, ...KHO], "hoc").map((x) => x.ma), ["h1", "h2", "h3", "h4"]);
  assert.ok(!goiYTheoMuc([rob, ...KHO], null).some((x) => x.ma === "hoc_5"));
});

test("mục kho → chip mục của form", () => {
  assert.equal(mucForm("giup"), "giup_ba_me");
  assert.equal(mucForm("hoc"), "hoc");
});
