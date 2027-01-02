import { test } from "node:test";
import assert from "node:assert/strict";
import { locChu, locDuong, locSuKien } from "./giam-sat-loc.ts";

test("đường dẫn: bỏ tham số, thay id; tên màn giữ nguyên", () => {
  assert.equal(locDuong("https://aiigrow.aiilab.vn/vi/1e5e4db2de4542d18aec?con=abc#x"), "https://aiigrow.aiilab.vn/vi/:id");
  assert.equal(locDuong("/ho-so/1e5e4db2de4542d18aec/pin"), "/ho-so/:id/pin");
  assert.equal(locDuong("/hom-nay"), "/hom-nay");
});

test("câu lỗi: che token, email, số điện thoại, tên trong ngoặc, id", () => {
  const v = locChu("Lỗi Bearer abc.def của ba@vidu.vn 0901 234 567 «Bé An» “Bé Bi” 1e5e4db2de4542d18aec https://a.vn/x?ten=An");
  for (const s of ["abc.def", "ba@vidu.vn", "0901", "Bé An", "Bé Bi", "1e5e4db2de4542d18aec", "ten=An"]) assert.ok(!v.includes(s), `còn lộ: ${s}`);
});

test("câu lỗi kỹ thuật giữ nguyên để còn đọc được", () => {
  assert.equal(locChu('Requiring unknown module "885".'), 'Requiring unknown module "885".');
  assert.equal(locChu("undefined is not an object (evaluating 'd.g.con')"), "undefined is not an object (evaluating 'd.g.con')");
});

test("sự kiện: bỏ người dùng, breadcrumb, extra, tên máy; giữ loại lỗi và model máy", () => {
  const e = locSuKien({
    user: { id: "1", ip_address: "1.2.3.4" }, breadcrumbs: [{ message: "bấm" }], extra: { a: 1 }, server_name: "may",
    request: { url: "https://aiigrow.aiilab.vn/hom-nay?con=x", headers: { authorization: "Bearer z" } } as { url: string },
    contexts: { device: { name: "iPhone của An", model: "iPhone15,2" } },
    exception: { values: [{ type: "TypeError", value: "hỏng «An»" }] },
  });
  assert.equal(e.user, undefined);
  assert.equal(e.extra, undefined);
  assert.equal(e.server_name, undefined);
  assert.deepEqual(e.breadcrumbs, []);
  assert.deepEqual(e.request, { url: "https://aiigrow.aiilab.vn/hom-nay" });
  assert.deepEqual(e.contexts?.device, { model: "iPhone15,2" });
  assert.deepEqual(e.exception?.values, [{ type: "TypeError", value: "hỏng «…»" }]);
});

test("sự kiện rỗng không làm bộ lọc hỏng", () => {
  assert.deepEqual(locSuKien({}), { breadcrumbs: [] });
});
