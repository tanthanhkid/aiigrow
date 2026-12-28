import { test } from "node:test";
import assert from "node:assert/strict";
import { dauLanTai, loiTrangChan, tenTrangChan, tieuDeTrangChan } from "./trang-chan.ts";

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

test("#1479 mỗi lần tải một tiêu đề khác, phần nhìn thấy giữ nguyên", () => {
  const t = Date.UTC(2026, 11, 28, 9, 0, 0);
  assert.notEqual(dauLanTai(t), dauLanTai(t + 1000));
  assert.match(dauLanTai(t), /^[\u200b\u200c]{12}$/);
  assert.equal((tieuDeTrangChan("youtube.com") + dauLanTai(t)).replace(/[\u200b\u200c]/g, ""), "AiiGrow · Trang youtube.com chưa được mở");
});

test("#1478 lời trên trang chặn theo lý do; lý do lạ ⇒ chưa có trong danh sách", () => {
  assert.equal(loiTrangChan("het_sao").dau, "Hết sao rồi");
  assert.match(loiTrangChan("het_sao").dong.join(" "), /cho vay sao/);
  assert.match(loiTrangChan(["gioi_han", "x"]).dong[0], /đủ giờ/);
  for (const la of [undefined, "", "<b>", "toString"]) assert.match(loiTrangChan(la).dong[0], /chưa có trong danh sách/);
});
