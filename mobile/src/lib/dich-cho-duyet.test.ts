import { test } from "node:test";
import assert from "node:assert/strict";
import { dichTuThamSo, timDich } from "./dich-cho-duyet.ts";
import { chonBe, datBeDangChon } from "./chon-be.ts";

const cd = {
  yeuCau: [{ id: "y1", child_id: "c1" }, { id: "y5", child_id: "c2", gop_ids: ["y4", "y5"] }],
  nhiemVu: [{ id: "l1", child_id: "c1" }],
  phieu: [{ id: "ph1", child_id: "c2" }],
};

test("#1054 tham số Chờ duyệt ⇒ đích", () => {
  assert.deepEqual(dichTuThamSo({ xin: "y1" }), { loai: "xin", id: "y1" });
  assert.deepEqual(dichTuThamSo({ nop: ["l1", "l2"] }), { loai: "nop", id: "l1" });
  assert.deepEqual(dichTuThamSo({ qua: "ph1" }), { loai: "qua", id: "ph1" });
  assert.equal(dichTuThamSo({}), null);
  assert.equal(dichTuThamSo({ xin: "" }), null);
});

test("#1054 tìm đúng mục; lời xin gộp tìm theo id lần xin cũ; không còn ⇒ null (không lấy mục khác)", () => {
  assert.equal(timDich(cd, { loai: "xin", id: "y1" })?.id, "y1");
  assert.equal(timDich(cd, { loai: "xin", id: "y4" })?.id, "y5");
  assert.equal(timDich(cd, { loai: "xin", id: "y9" }), null);
  assert.equal(timDich(cd, { loai: "nop", id: "l1" })?.id, "l1");
  assert.equal(timDich(cd, { loai: "nop", id: "y1" }), null);
  assert.equal(timDich(cd, { loai: "qua", id: "ph1" })?.child_id, "c2");
  assert.equal(timDich({ yeuCau: [], nhiemVu: [] }, { loai: "qua", id: "ph1" }), null);
});

test("#1054 bé đang chọn: ?con= > đã lưu > bé đầu; bé đã xoá ⇒ bé đầu", () => {
  const ds = [{ id: "c1" }, { id: "c2" }, { id: "c3" }];
  assert.equal(chonBe(ds, undefined, null), "c1");
  assert.equal(chonBe(ds, undefined, "c3"), "c3");
  assert.equal(chonBe(ds, "c2", "c3"), "c2");
  assert.equal(chonBe(ds, "c9", "c3"), "c3");
  assert.equal(chonBe(ds, undefined, "c9"), "c1");
  assert.equal(chonBe([], undefined, "c1"), null);
  assert.equal(chonBe(undefined, "c1", "c1"), null);
});

test("#1054 lưu bé đang chọn vào localStorage (web)", () => {
  const kho = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => kho.get(k) ?? null, setItem: (k: string, v: string) => { kho.set(k, v); } };
  datBeDangChon("c2");
  assert.equal(kho.get("aiigrow.be-dang-chon"), "c2");
});
