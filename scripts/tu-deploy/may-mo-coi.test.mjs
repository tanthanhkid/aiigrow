import { test } from "node:test";
import assert from "node:assert/strict";
import { dongBang, maTrong, thanMoi, tinhViec } from "./may-mo-coi.mjs";

const may = (ma, o = {}) => ({ ma, nen: "windows", ban: "0.2.63", lyDo: "khong_ro", soLan: 90, goLuc: "2026-12-16T01:00:00Z", goiDau: "2026-12-16T01:01:00Z", goiCuoi: "2026-12-16T03:00:00Z", ...o });

test("máy gọi mãi ⇒ một issue; máy mới ⇒ thêm vào issue đang mở, không mở issue thứ hai", () => {
  const a = may("aaa"), b = may("bbb");
  assert.deepEqual(tinhViec([a, b], []), { loai: "tao", ds: [a, b] });
  const mo = { number: 7, state: "OPEN", body: thanMoi([a]), closedAt: null };
  assert.equal(tinhViec([{ ...a, soLan: 9000, goiCuoi: "2026-12-20T00:00:00Z" }], [mo]), null);
  assert.deepEqual([tinhViec([a, b], [mo]).loai, tinhViec([a, b], [mo]).so, tinhViec([a, b], [mo]).ds], ["them", 7, [b]]);
});

test("issue đã đóng: máy im thì thôi, còn gọi quá 24 giờ sau khi đóng ⇒ issue mới", () => {
  const dong = { number: 7, state: "CLOSED", body: thanMoi([may("aaa")]), closedAt: "2026-12-16T04:00:00Z" };
  assert.equal(tinhViec([may("aaa", { goiCuoi: "2026-12-17T03:00:00Z" })], [dong]), null);
  assert.equal(tinhViec([may("aaa", { goiCuoi: "2026-12-17T05:00:00Z" })], [dong]).loai, "tao");
});

test("thân issue đọc lại được mã; chuỗi lạ do máy gửi lên không vào được issue", () => {
  assert.deepEqual(maTrong(thanMoi([may("a-_1"), may("b2")])), ["a-_1", "b2"]);
  const d = dongBang(may("ok", { ban: "x @ai | <b>0912345678 Bé An</b>", lyDo: "go_may:a b", nen: null }));
  assert.ok(!/@|<b>|0912|Bé/.test(d)); assert.ok(d.includes("| ? | ? | ? |"));
});
