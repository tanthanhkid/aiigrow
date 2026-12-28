// node --test src/lib/web-view.test.ts — #1467: màn con trong AiiGrow Con (WebView Android) không có micro ⇒ không mời «Thu tiếng».
import { test } from "node:test";
import assert from "node:assert/strict";
import { laWebViewAndroid, thuTiengDuoc } from "./web-view.ts";

const WV = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36";
const CHROME = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36";

test("WebView Android: có MediaRecorder vẫn không thu tiếng", () => {
  assert.equal(laWebViewAndroid(WV), true);
  assert.equal(thuTiengDuoc(true, WV), false);
});

test("trình duyệt khác theo máy có micro hay không", () => {
  assert.equal(laWebViewAndroid(CHROME), false);
  assert.equal(laWebViewAndroid(undefined), false);
  assert.equal(thuTiengDuoc(true, CHROME), true);
  assert.equal(thuTiengDuoc(true, undefined), true);
  assert.equal(thuTiengDuoc(false, CHROME), false);
});
