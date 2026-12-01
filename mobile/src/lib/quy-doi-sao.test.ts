import assert from "node:assert/strict";
import { test } from "node:test";
import { cauConSao, cauPhutChoi, saoBiGiu, saoKhaDungTu } from "./quy-doi-sao.ts";
import { saoTuMayChu } from "./con-diu.ts";

test("cùng ca với server/lib/quy-doi-sao.test.ts", () => {
  assert.equal(saoKhaDungTu(-5), 0);
  assert.equal(saoBiGiu(49, 38), 11);
  assert.equal(cauConSao(49, 49), "còn 49 sao = 49 phút chơi");
  assert.equal(cauPhutChoi(1020, 1020), "= 1.020 phút chơi");
  assert.equal(cauConSao(49, 38), "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)");
  assert.equal(cauConSao(0, 0), "còn 0 sao = 0 phút chơi");
});
test("app Con: 49 sao kẹp 38 phút ⇒ số to vẫn 49, câu ghi lý do (không còn «38 sao = 38 phút»)", () => {
  const s = saoTuMayChu({ sao: 49, no: 0, phutCon: 38, saoTieuDuoc: 49 }, null);
  assert.equal(s.sao, 49); assert.equal(s.phutChoiDuoc, 38);
  assert.equal(s.cau.phut, "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)");
});
test("vay khi hết sao: nợ không trừ phút", () => {
  const s = saoTuMayChu({ sao: 0, no: 15, phutCon: 15, saoTieuDuoc: 15 }, null);
  assert.equal(s.sao, 15); assert.equal(s.cau.phut, "còn 15 sao = 15 phút chơi"); assert.equal(s.cau.no, "Đang nợ Ba Mẹ 15 sao");
});
