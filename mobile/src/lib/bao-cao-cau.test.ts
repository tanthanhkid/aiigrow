// node --test src/lib/bao-cao-cau.test.ts — #1324 câu «sao vay» tab Báo cáo (mốc ngày truyền vào, không dùng đồng hồ thật).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cauGrowVay, cauXinVay, phutChoiBangVay, thuCua } from "./bao-cao-cau.ts";

// tuần T2 14/12/2026 → CN 20/12; hôm nay T3 15/12
const tuan = (phut: number[], vay: number[] = []) => phut.map((p, i) => ({ ngay: `2026-12-${String(14 + i).padStart(2, "0")}`, phut: p, vay: vay[i] ?? 0 }));
const HOM_NAY = "2026-12-15";

test("thuCua theo lịch thuần: 14/12/2026 Thứ Hai, 15/12 Thứ Ba", () => {
  assert.equal(thuCua("2026-12-14"), 1);
  assert.equal(thuCua("2026-12-15"), 2);
});

test("bé mới 0 phút, vay 20 sao để đổi quà ⇒ không nói ngày (không «Thứ Hai»), không «chơi bằng 20 sao vay»", () => {
  const c = cauGrowVay({ ten: "Mi", ngay: tuan([0, 0, 0, 0, 0, 0, 0]), homNay: HOM_NAY, saoVay: 20, lui: false });
  assert.equal(c, "Tuần này Ba Mẹ cho Mi vay 20 sao.");
  assert.ok(!/Thứ Hai|chơi bằng/.test(c));
});

test("có phút chơi trả bằng sao vay ⇒ «chơi bằng N sao vay» theo phút thật, không theo tổng vay", () => {
  const ngay = tuan([30, 45, 0, 0, 0, 0, 0], [0, 15, 0, 0, 0, 0, 0]);
  assert.equal(phutChoiBangVay(ngay), 15);
  assert.equal(cauGrowVay({ ten: "Mi", ngay, homNay: HOM_NAY, saoVay: 40, lui: false }), "Hôm nay Mi chơi 45 phút. Tuần này chơi bằng 15 sao vay.");
});

test("có chơi nhưng toàn sao tự kiếm, vay để đổi quà ⇒ nói rõ không dùng để chơi; lọc theo máy ⇒ chỉ nói số vay", () => {
  const ngay = tuan([50, 0, 0, 0, 0, 0, 0]);
  assert.equal(cauGrowVay({ ten: "Mi", ngay, homNay: HOM_NAY, saoVay: 20, lui: false }), "Thứ Hai Mi chơi 50 phút. Tuần này Ba Mẹ cho Mi vay 20 sao, không dùng để chơi.");
  assert.equal(cauGrowVay({ ten: "Mi", ngay, homNay: HOM_NAY, saoVay: 20, lui: true, tenMay: "iPad" }), "Thứ Hai Mi chơi 50 phút trên iPad. Tuần đó Ba Mẹ cho Mi vay 20 sao.");
});

test("dòng xin vay: có sao vay mà không lời xin ⇒ «Ba Mẹ tự cho vay», không «Không xin vay tuần này»", () => {
  assert.equal(cauXinVay({ xin: { so: 0, cho: 0 }, saoVay: 20, lanVay: 1, lui: false }), "Ba Mẹ tự cho vay 1 lần");
  assert.equal(cauXinVay({ xin: { so: 2, cho: 1 }, saoVay: 20, lui: false }), "Ba Mẹ cho vay 1 trong 2 lần xin");
  assert.equal(cauXinVay({ xin: { so: 0, cho: 0 }, saoVay: 0, lui: true }), "Không xin vay tuần đó");
});
