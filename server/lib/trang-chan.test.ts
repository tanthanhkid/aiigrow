import { test } from "node:test";
import assert from "node:assert/strict";
import { tenTrangChan, tieuDeTrangChan } from "./trang-chan.ts";

test("#741 trang chặn tiếng Việt: lọc tên miền ?trang=, tiêu đề tab có dấu cách", () => {
  assert.equal(tenTrangChan("TikTok.com"), "tiktok.com");
  assert.equal(tenTrangChan("www.youtube.com"), "youtube.com");
  assert.equal(tenTrangChan("*.poki.com"), "poki.com");
  assert.equal(tenTrangChan(["m.youtube.com", "x.com"]), "m.youtube.com");
  for (const sai of [undefined, "", "tiktok", "<script>a.b</script>", "javascript:alert(1)", "a..com", "tiktok com", "x".repeat(101) + ".vn"])
    assert.equal(tenTrangChan(sai), null, String(sai));
  assert.equal(tieuDeTrangChan("tiktok.com"), "AiiGrow · Trang tiktok.com chưa được mở");
  assert.match(tieuDeTrangChan(null), / /);
});
