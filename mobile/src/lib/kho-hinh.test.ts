// node --test src/lib/kho-hinh.test.ts — #1166: kho 55 hình việc (mã, nhóm, icon, tìm/lọc, mã cũ).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boDauHinh, HINH_NHANH, hinhMa, hinhTrongKho, icHinhViec, KHO_HINH, locKhoHinh } from "./kho-hinh.ts";

const ICON = JSON.parse(readFileSync(new URL("./icon.json", import.meta.url), "utf8")) as Record<string, string>;
const ICON_NET = JSON.parse(readFileSync(new URL("./icon-net.json", import.meta.url), "utf8")) as Record<string, string>;

test("55 hình: Học 10 · Năng khiếu 10 · Vận động 10 · Giúp Ba Mẹ 15 · Khác 10, mã không trùng", () => {
  assert.equal(KHO_HINH.length, 55);
  const dem = (n: string) => KHO_HINH.filter((x) => x.nhom === n).length;
  assert.deepEqual([dem("hoc"), dem("nang_khieu"), dem("van_dong"), dem("giup_ba_me"), dem("khac")], [10, 10, 10, 15, 10]);
  assert.equal(new Set(KHO_HINH.map((x) => x.ma)).size, 55);
});

test("mã = nhãn bỏ dấu nối «_» (chung với kho việc #1165)", () => {
  for (const x of KHO_HINH) assert.equal(x.ma, boDauHinh(x.nhan).replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, ""), x.nhan);
});

test("mọi hình có icon đặc + icon nét (icon.json / icon-net.json)", () => {
  for (const x of KHO_HINH) { assert.ok(ICON[x.ic], `icon.json thiếu ${x.ic}`); assert.ok(ICON_NET[x.ic], `icon-net.json thiếu ${x.ic}`); }
});

test("có hình cho tập đàn, vẽ, tưới cây, thú cưng, nấu ăn, giặt đồ, đọc sách, thể thao", () => {
  for (const ma of ["dan_piano", "dan_guitar", "ve_tranh", "tuoi_cay", "cho_thu_cung_an", "nau_com", "may_giat", "sach", "bong_da"]) assert.ok(hinhTrongKho(ma), ma);
  assert.equal(hinhTrongKho("nau_an")?.ma, "nau_com", "bí danh nau_an");
  assert.equal(hinhTrongKho("giat_do")?.ma, "may_giat", "bí danh giat_do");
});

test("tìm: có dấu so có dấu, không dấu so bỏ dấu, theo đầu từ; lọc theo nhóm", () => {
  const ma = (t: string, n: Parameters<typeof locKhoHinh>[1] = null) => locKhoHinh(t, n).map((x) => x.ma);
  assert.deepEqual(ma("đàn"), ["dan_piano", "dan_guitar"], "«đàn» không ra «Đánh răng»");
  assert.ok(ma("dan").includes("danh_rang") && ma("dan").includes("dan_piano"), "không dấu: khớp rộng");
  assert.deepEqual(ma("bóng"), ["bong_da", "bong_ro", "bong_ban"]);
  assert.deepEqual(ma("chổi"), ["quet_nha"]);
  assert.deepEqual(ma("tưới"), ["tuoi_cay"]);
  assert.deepEqual(ma("  "), KHO_HINH.map((x) => x.ma), "ô tìm trống ⇒ cả kho");
  assert.equal(ma("", "giup_ba_me").length, 15);
  assert.deepEqual(ma("đàn", "van_dong"), []);
  assert.deepEqual(ma("đàn", "khac"), [], "chip Khác + «đàn» không rơi sang so bỏ dấu ra «Đánh răng»");
  assert.deepEqual(ma("đàn", "hoc"), [], "chip Học + «đàn» không ra «Chữ ABC» (đánh vần)");
  assert.deepEqual(ma("xyz"), []);
  assert.ok(ma("đan").includes("dan_piano") && ma("đan").includes("dan_guitar"), "thiếu dấu ⇒ so bỏ dấu");
  assert.deepEqual(ma("tươi"), ["tuoi_cay"]);
});

test("mã cũ vẫn ra như trước; mã kho ra icon + màu nhóm; lạ ⇒ không có", () => {
  assert.deepEqual(hinhMa("choi"), ["lau", "lam"]);
  assert.deepEqual(hinhMa("bat"), ["chen", "lam"]);
  assert.deepEqual(hinhMa("sach"), ["sach", "xanh"], "mã cũ «sach» giữ màu cũ");
  assert.deepEqual(hinhMa("dan_piano"), ["dan_piano", "xanh"]);
  assert.deepEqual(hinhMa("tuoi_cay"), ["giot_nuoc", "lam"]);
  assert.equal(hinhMa("khong_co"), undefined);
  assert.equal(hinhMa(null), undefined);
  assert.equal(icHinhViec({ hinh: "ve_tranh" }), "ve_tranh");
  assert.equal(icHinhViec({ hinh: "" }), null);
  assert.equal(icHinhViec({ hinh: "ban_chai" }), null, "bên Con: mã cũ giữ icon theo nhóm như trước");
  assert.equal(icHinhViec({ hinh: "sach" }), "sach", "«sach» (ô nhanh đầu / mặc định form) ⇒ Con thấy quyển sách Ba Mẹ chọn");
  assert.equal(icHinhViec({ hinh: "nau_an" }), "noi", "bí danh bên Con");
  assert.equal(icHinhViec({ hinh: "dan_piano", bang_chung: "tu_dong" }), null, "việc tự chấm giữ icon theo nhóm");
});

test("8 ô hình nhanh đều thuộc kho", () => {
  assert.equal(HINH_NHANH.length, 8);
  for (const ma of HINH_NHANH) assert.ok(hinhTrongKho(ma), ma);
});
