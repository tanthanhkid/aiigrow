// #554: action ngoài phải ghim bằng SHA 40 ký tự — thẻ (@v4) đổi được nội dung sau lưng, mà workflow có quyền ghi issue / phát bản.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const GOC = new URL("../../.github/", import.meta.url).pathname;
const tep = readdirSync(GOC, { recursive: true }).filter((t) => /\.ya?ml$/.test(t));

test("mọi `uses:` trong .github ghim SHA đầy đủ (trừ workflow / action của chính repo)", () => {
  const dong = tep.flatMap((t) => readFileSync(join(GOC, t), "utf8").split("\n").map((d, i) => ({ o: `${t}:${i + 1}`, m: d.match(/^\s*(?:-\s+)?uses:\s*["']?([^\s"'#]+)/)?.[1] })))
    .filter((d) => d.m && !d.m.startsWith("./"));
  assert.ok(dong.length > 0, "không đọc được workflow nào");
  assert.deepEqual(dong.filter((d) => !/@[0-9a-f]{40}$/.test(d.m) && !/^docker:.*@sha256:[0-9a-f]{64}$/.test(d.m)).map((d) => `${d.o} ${d.m}`), []);
});
