// node --test src/lib/app-web-chu.test.ts — «App & web» 15/11 (#262 / #258): chế độ cũ ⇒ mới, câu phụ một hàng danh sách.
import { test } from "node:test";
import assert from "node:assert/strict";
import { cauKyBoi, cheDoTu, hangCua, phuHomNay, TEN_CHE_DO, TEN_NHOM, type DanhSach, type DongDs } from "./app-web-chu.ts";

test("chế độ: mo_het giữ; chi_app_duoc_phep / null / thiếu ⇒ Theo danh sách", () => {
  assert.equal(cheDoTu({ cheDo: "mo_het" }), "mo_het");
  assert.equal(cheDoTu({ cheDoChan: "mo_het" }), "mo_het");
  assert.equal(cheDoTu({ cheDoChan: "chi_app_duoc_phep" }), "theo_danh_sach");
  assert.equal(cheDoTu(null), "theo_danh_sach");
  assert.equal(TEN_CHE_DO.theo_danh_sach, "Theo danh sách");
  assert.equal(TEN_NHOM.khong_tinh_phut, "Không trừ sao");
});

const h = (x: Partial<DongDs>): DongDs => ({ ten: "Roblox", kieu: "app", nhom: "tinh_phut", muc: ["roblox.exe"], phutHomNay: 0, theoCaNha: false, ...x });

test("câu phụ: cả hai nhóm chỉ ghi phút (không «−N sao»); chưa dùng; chờ khớp", () => {
  assert.equal(phuHomNay(h({ phutHomNay: 39 })), "Hôm nay 39 phút");
  assert.equal(phuHomNay(h({ nhom: "khong_tinh_phut", phutHomNay: 25 })), "Hôm nay 25 phút");
  assert.equal(phuHomNay(h({})), "Hôm nay chưa dùng");
  assert.equal(phuHomNay(h({}), true), "Hôm nay chưa vào");
  assert.equal(phuHomNay(h({ choKhop: true, phutHomNay: 5 })), "Chờ máy của con báo app này");
});

test("#1394: mục tự động có nhãn «Tự động · trang học» / «Tự động · app học» trước câu phút", () => {
  assert.equal(phuHomNay(h({ ten: "edu.vn", kieu: "web", nhom: "khong_tinh_phut", muc: ["edu.vn"], tuDong: "trang_hoc" }), true), "Tự động · trang học · Hôm nay chưa vào");
  assert.equal(phuHomNay(h({ ten: "Khan Academy", nhom: "khong_tinh_phut", phutHomNay: 12, tuDong: "app_hoc" })), "Tự động · app học · Hôm nay 12 phút");
});

test("hangCua: Trừ sao trước, rồi Không trừ sao", () => {
  const ds = { app: { tinhPhut: [h({ ten: "A" })], khongTinhPhut: [h({ ten: "B", nhom: "khong_tinh_phut" })] }, web: { tinhPhut: [], khongTinhPhut: [] } } as unknown as DanhSach;
  assert.deepEqual(hangCua(ds, "app").map((x) => x.ten), ["A", "B"]);
  assert.deepEqual(hangCua(ds, "web"), []);
});

test("#1482: nguồn gốc tệp .exe — có người ký, không có, không biết (bản cũ) ⇒ thẻ như cũ", () => {
  assert.equal(cauKyBoi("cai_app", "VNG CORPORATION"), "Ký bởi VNG CORPORATION");
  assert.equal(cauKyBoi("cai_app", ""), "Không rõ nguồn gốc");
  assert.equal(cauKyBoi("cai_app", null), null);
  assert.equal(cauKyBoi("cai_app", undefined), null);
  assert.equal(cauKyBoi("mo_web", ""), null);
});

test("#1506: chỉ lời xin trang web từ máy Windows mới có «Cho cài app từ trang này»", async () => {
  const { coOCaiApp } = await import("./app-web-chu.ts");
  assert.equal(coOCaiApp({ loai: "mo_web", nen_tang: "windows" }), true);
  for (const y of [{ loai: "mo_web", nen_tang: "macos" }, { loai: "mo_web" }, { loai: "mo_web", nen_tang: null }, { loai: "cai_app", nen_tang: "windows" }]) assert.equal(coOCaiApp(y), false);
});
