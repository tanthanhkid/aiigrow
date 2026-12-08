// #1066: «Nhật ký cả nhà» không lộ tên kỹ thuật — tên app đẹp («Notepad», «Microsoft Edge»), dòng đổi nhóm ghi «từ … thành …»,
// tên máy Ba Mẹ đặt (tên hiện tại), tên máy hệ điều hành tự đặt («DESKTOP-M01CK08») ⇒ «Laptop của <bé>».
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { nhatKyCaNha, cauSuKien, tenMayNk, tenMucNk } = await import("./nhat-ky-ca-nha.ts");
const { ghiSuKien } = await import("./nhat-ky.ts");
const la = await import("./luat-app.ts");
const { doiNhomDanhSach } = await import("./che-do-chan.ts");

test("#1066 tên app: tên tệp / mã gói ⇒ tên đẹp; tên Ba Mẹ gõ, tên miền giữ nguyên", () => {
  assert.equal(tenMucNk("notepad.exe"), "Notepad");
  assert.equal(tenMucNk("msedge.exe"), "Microsoft Edge");
  assert.equal(tenMucNk("com.google.android.youtube"), "YouTube");
  assert.equal(tenMucNk("Từ điển"), "Từ điển");
  assert.equal(tenMucNk("youtube.com"), "youtube.com");
  assert.equal(cauSuKien("them_vao_danh_sach", { ds: [{ ten: "notepad.exe", nhom: "khong_tinh_phut" }] }, "Mẹ Lan")?.tieu, "Mẹ Lan thêm Notepad vào danh sách");
  assert.equal(cauSuKien("dat_luat_app", { muc: "msedge.exe", loai: "giai_tri" }, "Mẹ Lan")?.tieu, "Mẹ Lan chuyển Microsoft Edge sang «Trừ sao»");
  assert.equal(cauSuKien("doi_nhom_danh_sach", { muc: ["msedge.exe"], ten: null, nhom: "tinh_phut" }, "Mẹ Lan")?.tieu, "Mẹ Lan chuyển Microsoft Edge sang «Trừ sao»",
    "sự kiện cũ không có nhom_cu ⇒ «chuyển … sang …»");
});

test("#1066 tên máy: tên Ba Mẹ đặt giữ nguyên; tên hệ điều hành tự đặt ⇒ «Laptop của <bé>»", () => {
  assert.equal(tenMayNk("Máy học bài", "windows", "Bảo Anh"), "Máy học bài");
  assert.equal(tenMayNk("DESKTOP-M01CK08", "windows", "Bảo Anh"), "Laptop của Bảo Anh");
  assert.equal(tenMayNk("AIIGROW-CON", "mac", null), "MacBook");
  assert.equal(tenMayNk("AIIGROW-CON", null, "Bảo Anh"), "máy của Bảo Anh");
  assert.equal(tenMayNk("maytinh6", null, null), "maytinh6");
  assert.equal(tenMayNk("PC-2", "windows", "Bảo Anh"), "PC-2", "tên Ba Mẹ đặt có gạch / số vẫn giữ");
  assert.equal(tenMayNk("Laptop-Ken", "windows", "Ken"), "Laptop-Ken", "tên Ba Mẹ đặt chữ thường giữ nguyên");
  assert.equal(tenMayNk("PC-2024", "windows", "Ken"), "PC-2024", "tên Ba Mẹ đặt HOA + số giữ nguyên");
  assert.equal(tenMayNk("desktop-abc12.local", "windows", "Ken"), "Laptop của Ken", "tên kỹ thuật chữ thường (.local) vẫn nhận ra");
  assert.equal(tenMayNk("SM-T225", "android", "Bảo Anh"), "Điện thoại của Bảo Anh", "mã máy của hãng ⇒ tên đẹp");
  assert.equal(cauSuKien("doi_ten_may", { tu: "Máy học bài", den: "DESKTOP-AB12" }, "Ba Hùng")?.tieu, "Ba Hùng đổi tên máy");
  assert.equal(tenMayNk("DESKTOP-ABC12", null, null), "một máy", "không biết bé / loại máy ⇒ không lộ tên kỹ thuật");
  assert.equal(cauSuKien("doi_ten_may", { tu: "DESKTOP-M01CK08", den: "Máy học bài" }, "Ba Hùng")?.tieu, "Ba Hùng đặt tên máy «Máy học bài»");
  assert.equal(cauSuKien("doi_ten_may", { tu: "Máy cũ", den: "Máy học bài" }, "Ba Hùng")?.tieu, "Ba Hùng đổi tên máy «Máy cũ» thành «Máy học bài»");
});

test("#1066 API: đổi nhóm ghi «từ … thành …»; khoá máy hiện tên máy Ba Mẹ đặt, không phải tên hệ điều hành", async () => {
  const { fam, bm } = await taoNha("Mẹ Lan");
  const con = await g.taoCon(fam, { ten: "Bảo Anh" }, bm);
  await la.datLuat(fam, { con, muc: "msedge.exe", ten: "msedge.exe", loai: "khong_tinh_phut" });
  await doiNhomDanhSach(fam, con, { muc: "msedge.exe", nhom: "tinh_phut" }, bm);
  const may = (await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "DESKTOP-M01CK08")).deviceId;
  await ghiSuKien(fam, "khoa_may", { ten: "DESKTOP-M01CK08" }, { con, may, nguoi: bm });
  let ds = (await nhatKyCaNha(fam)).ds.map((x: { tieu: string }) => x.tieu);
  assert.ok(ds.includes("Mẹ Lan đổi Microsoft Edge từ «Không trừ sao» thành «Trừ sao»"), ds.join(" | "));
  assert.ok(ds.includes("Mẹ Lan khoá Laptop của Bảo Anh"), ds.join(" | "));
  assert.ok(!ds.some((t: string) => /msedge\.exe|DESKTOP-/.test(t)), "không lộ tên kỹ thuật");
  await g.doiTenMay(fam, may, "Máy học bài", bm);
  ds = (await nhatKyCaNha(fam)).ds.map((x: { tieu: string }) => x.tieu);
  assert.ok(ds.includes("Mẹ Lan khoá Máy học bài"), "đổi tên sau ⇒ dòng cũ dùng tên mới: " + ds.join(" | "));
  assert.ok(!ds.some((t: string) => /DESKTOP-/.test(t)), "sau khi đổi tên cũng không lộ tên kỹ thuật: " + ds.join(" | "));
});
