import { test } from "node:test";
import assert from "node:assert/strict";
import { namChonDuoc } from "./nam-sinh.ts";

test("#330: bánh xe năm sinh đúng bằng khoảng máy chủ nhận — không thiếu, không thừa năm nào", async () => {
  const { TUOI_CON } = await import("../../../server/lib/khoang-nam-sinh.ts");
  for (const nay of [2026, 2031]) {
    const nhan = Array.from({ length: 40 }, (_, k) => nay - 35 + k).filter((n) => nay - n >= TUOI_CON.min && nay - n <= TUOI_CON.max);
    assert.deepEqual(namChonDuoc(nay).map(Number), nhan, `năm ${nay}`);
  }
});
