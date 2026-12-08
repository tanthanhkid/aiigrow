import { test } from "node:test";
import assert from "node:assert/strict";
import { phutBaMe } from "./ma-ba-me.ts";

test("#1091 ô Đặt thời lượng: 1–720 phút, còn lại null", () => {
  assert.equal(phutBaMe("30"), 30);
  assert.equal(phutBaMe(" 1 "), 1);
  assert.equal(phutBaMe("720"), 720);
  for (const x of ["", "0", "721", "abc", "1.5", "-5"]) assert.equal(phutBaMe(x), null, x);
});
