// node --test src/lib/kho-hinh-nen.test.ts — #1180: bảng mã hình của app Con Windows / Mac / iOS (sinh bằng scripts/xuat-hinh-viec.py) còn khớp kho-hinh.ts.
// Đỏ ⇒ đã sửa KHO_HINH / BI_DANH / HINH_CU mà chưa chạy lại `python3 scripts/xuat-hinh-viec.py`.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { icHinhViec, KHO_HINH } from "./kho-hinh.ts";

const goc = new URL("../../../", import.meta.url);
const doc = (p: string) => readFileSync(new URL(p, goc), "utf8");
const NEN = {
  win: { tep: "agent-win/src/AiiGrow.Core/HinhViecKho.g.cs", cap: /\["(\w+)"\] = "(\w+)"/g },
  mac: { tep: "agent-mac/Sources/AiiGrowCore/HinhViecKho.swift", cap: /"(\w+)": "(\w+)"/g },
  ios: { tep: "mobile/ios-khien/ConCore/HinhViecKho.swift", cap: /"(\w+)": "(\w+)"/g },
};

/** Bảng `kho` (55 dòng đầu) + bí danh của tệp sinh. */
const bang = (src: string, cap: RegExp) => new Map([...src.matchAll(cap)].map((m) => [m[1], m[2]]));

for (const [nen, { tep, cap }] of Object.entries(NEN)) {
  test(`${nen}: mã kho → icon khớp KHO_HINH`, () => {
    const b = bang(doc(tep), cap);
    for (const x of KHO_HINH) assert.equal(b.get(x.ma), x.ic, `${tep}: ${x.ma}`);
  });
  test(`${nen}: luật như icHinhViec (mã cũ, tự chấm, bí danh)`, () => {
    const src = doc(tep);
    const cu = src.match(/(?:MaCu|maCu)[^{\[]*[{\[]([^}\]]*)[}\]]/)![1];
    const maCu = new Set([...cu.matchAll(/"(\w+)"/g)].map((m) => m[1]));
    // «sach» vừa mã cũ vừa mã kho ⇒ tính là mã kho (icHinhViec ra «sach») — không được nằm trong bảng mã cũ của nền
    assert.equal(icHinhViec({ hinh: "sach" }), "sach");
    assert.ok(!maCu.has("sach"), `${tep}: «sach» là mã kho, không phải mã cũ`);
    for (const m of ["ban_chai", "cay", "bat", "choi", "lau", "tim", "camera", "rob", "ngu"]) {
      assert.equal(icHinhViec({ hinh: m }), null);
      assert.ok(maCu.has(m), `${tep}: thiếu mã cũ ${m}`);
    }
    assert.ok(/bangChung (?:==|!=) "tu_dong"/.test(src), `${tep}: thiếu luật tự chấm`);
    assert.equal(bang(src, cap).get("tap_dan"), "dan_piano");
  });
}

test("ảnh icon kho có đủ ở cả ba nền", () => {
  for (const ic of new Set(KHO_HINH.map((x) => x.ic))) {
    for (const p of [`agent-win/src/AiiGrow.Tray/Assets/hinhviec/${ic}.png`, `agent-mac/Sources/AiiGrowTray/HinhViec/${ic}.png`,
      `agent-ios/TaiNguyen/Diu.xcassets/hv_${ic}.imageset/hv_${ic}.png`]) assert.ok(existsSync(new URL(p, goc)), `thiếu ${p}`);
  }
});
