import assert from "node:assert/strict";
import { test } from "node:test";
import { boCuaMuc, mucCuaViec } from "./muc-viec.ts";

test("#1150: không chọn mục ⇒ bo null, nhóm «khac» (Việc khác)", () => {
  assert.deepEqual(boCuaMuc(null, ""), { bo: null, nhom: "khac" });
});

test("#1150: «Khác» + tên mục ⇒ bo «khac:<tên gọn>»; mục có sẵn ⇒ nhóm tương ứng", () => {
  assert.deepEqual(boCuaMuc("khac", "  Âm   nhạc "), { bo: "khac:Âm nhạc", nhom: "khac" });
  assert.deepEqual(boCuaMuc("giup_ba_me", ""), { bo: "giup_ba_me", nhom: "viec_nha" });
  assert.deepEqual(boCuaMuc("hoc", "bỏ qua"), { bo: "hoc", nhom: "hoc_tap" });
});

test("#1150: Sửa việc điền sẵn mục từ bo, bo trống / mã bộ việc thì suy từ nhóm", () => {
  assert.deepEqual(mucCuaViec({ bo: "khac:Âm nhạc", nhom: "khac" }), { muc: "khac", tenMuc: "Âm nhạc" });
  assert.deepEqual(mucCuaViec({ bo: "van_dong", nhom: "khac" }), { muc: "van_dong", tenMuc: "" });
  assert.deepEqual(mucCuaViec({ bo: "giup", nhom: "viec_nha" }), { muc: "giup_ba_me", tenMuc: "" });
  assert.deepEqual(mucCuaViec({ bo: null, nhom: "viec_nha" }), { muc: "giup_ba_me", tenMuc: "" });
  assert.deepEqual(mucCuaViec({ bo: "viec_nha", nhom: "doc_sach" }), { muc: "hoc", tenMuc: "" });
  assert.deepEqual(mucCuaViec({ bo: null, nhom: "khac" }), { muc: null, tenMuc: "" });
  assert.deepEqual(mucCuaViec({ nhom: "ky_nang" }), { muc: null, tenMuc: "" });
});
