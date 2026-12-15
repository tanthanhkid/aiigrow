// node --test src/lib/goi-y-web.test.ts — #1156: gợi ý trang web theo 5 nhóm, không theo tuổi; mặc định Giải trí = Trừ sao, còn lại Không trừ sao.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DM_WEB } from "./danh-muc-lan-dau.ts";
import { doanTenWeb, GOI_Y_WEB, goiYWebTheoNhom, luuYTuoi, macDinhWeb, NHOM_WEB, timGoiYWeb, trongGoiYWeb } from "./goi-y-web.ts";

test("5 nhóm đúng thứ tự, mặc định theo nhóm", () => {
  assert.deepEqual(NHOM_WEB.map((n) => n.ten), ["Học tập", "Tra cứu", "Liên lạc học tập", "Sáng tạo", "Giải trí"]);
  assert.deepEqual(NHOM_WEB.map((n) => n.macDinh), ["khong_tinh_phut", "khong_tinh_phut", "khong_tinh_phut", "khong_tinh_phut", "tinh_phut"]);
  for (const n of NHOM_WEB) assert.ok(GOI_Y_WEB.some((w) => w.nhom === n.ma), `nhóm ${n.ten} có trang`);
});

test("danh sách: tên miền thường, không www, không trùng", () => {
  const muc = GOI_Y_WEB.map((w) => w.muc);
  assert.equal(new Set(muc).size, muc.length);
  for (const m of muc) assert.match(m, /^[a-z0-9.-]+\.[a-z]{2,}$/);
  for (const m of muc) assert.ok(!m.startsWith("www."));
});

test("mặc định từng trang", () => {
  assert.equal(macDinhWeb("olm.vn"), "khong_tinh_phut");
  assert.equal(macDinhWeb("youtubekids.com"), "tinh_phut");
  assert.equal(macDinhWeb("OLM.VN"), "khong_tinh_phut");
  assert.equal(macDinhWeb("tiktok.com"), null);
  assert.equal(trongGoiYWeb("vnedu.vn")?.nhom, "lien_lac");
});

test("bỏ trang đã có và trang đang ở kết quả; nhóm hết trang thì ẩn", () => {
  const giaiTri = GOI_Y_WEB.filter((w) => w.nhom === "giai_tri").map((w) => w.muc);
  const n = goiYWebTheoNhom((m) => m === "olm.vn" || giaiTri.includes(m), new Set(["google.com"]));
  assert.ok(!n.some((x) => x.ma === "giai_tri"));
  assert.ok(!n.flatMap((x) => x.ds).some((w) => w.muc === "olm.vn" || w.muc === "google.com"));
  assert.equal(n[0].ten, "Học tập");
});

test("tìm: theo tên miền, link dán, chữ không dấu ở dòng phụ; dưới 2 ký tự không khớp", () => {
  assert.deepEqual(timGoiYWeb("khan").map((w) => w.muc), ["khanacademy.org"]);
  assert.deepEqual(timGoiYWeb("https://www.olm.vn/bai-tap").map((w) => w.muc), ["olm.vn"]);
  assert.ok(timGoiYWeb("so lien lac").some((w) => w.muc === "vnedu.vn"));
  assert.deepEqual(timGoiYWeb("k"), []);
});

test("lưu ý 13+: chỉ khi con nhỏ hơn 13, nhận cả tên miền con", () => {
  assert.equal(luuYTuoi("m.tiktok.com", 9), "TikTok dành cho từ 13 tuổi.");
  assert.equal(luuYTuoi("youtube.com", 13), null);
  assert.equal(luuYTuoi("youtube.com", null), null);
  assert.equal(luuYTuoi("olm.vn", 8), null);
});

test("gợi ý phủ hết danh mục web Lần đầu (tìm ở Thêm web không mất trang nào)", () => {
  for (const w of DM_WEB) assert.ok(trongGoiYWeb(w.ten), `${w.ten} có trong gợi ý`);
});

test("#1329 gõ tên chưa có dấu chấm ⇒ đoán tên miền: trang quen ra đúng địa chỉ, không biết ⇒ .com / .vn", () => {
  assert.deepEqual(doanTenWeb("tiktok").map((w) => w.muc), ["tiktok.com"]);
  assert.deepEqual(doanTenWeb("TikTok ").map((w) => w.muc), ["tiktok.com"]);
  assert.deepEqual(doanTenWeb("tik tok").map((w) => w.muc), ["tiktok.com"]);
  assert.deepEqual(doanTenWeb("roblox").map((w) => w.muc), ["roblox.com"]);
  assert.ok(doanTenWeb("tiktok")[0].quen);
  assert.deepEqual(doanTenWeb("tikt").map((w) => w.muc), ["tiktok.com"]);
  assert.deepEqual(doanTenWeb("tik").map((w) => w.muc), ["tiktok.com", "tiki.vn"]);
  assert.deepEqual(doanTenWeb("vuihoc").map((w) => [w.muc, w.quen]), [["vuihoc.com", false], ["vuihoc.vn", false]]);
  assert.deepEqual(doanTenWeb("tiktok.com"), []);
  assert.deepEqual(doanTenWeb("t"), []);
  assert.deepEqual(doanTenWeb("192"), []);
  assert.deepEqual(doanTenWeb("localhost"), []);
  assert.deepEqual(doanTenWeb("a_b"), []);
  // lưu ý tuổi vẫn áp cho tên miền đoán ra
  assert.equal(luuYTuoi(doanTenWeb("tiktok")[0].muc, 9), "TikTok dành cho từ 13 tuổi.");
});
