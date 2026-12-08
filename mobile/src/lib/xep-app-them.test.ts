import { test } from "node:test";
import assert from "node:assert/strict";
import { diemPhoBien, laAppHeThong, soThuTuThem, type AppXep } from "./xep-app-them.ts";

test("#1065: app bé dùng nhiều lên đầu, rồi app phổ biến với trẻ, còn lại theo tên; trình duyệt (không có nút xếp) cuối dù dùng nhiều", () => {
  const ds: AppXep[] = [
    { ten: "7-Zip", muc: "7zfm.exe" },
    { ten: "Adobe Acrobat", muc: "acrobat.exe" },
    { ten: "Zalo", muc: "zalo.exe" },
    { ten: "Minecraft", muc: "microsoft.minecraftuwp" },
    { ten: "Google Chrome", muc: "chrome.exe", trinhDuyet: true, phutDung: 300 },
    { ten: "Notepad", muc: "notepad.exe", phutDung: 3 },
    { ten: "Roblox Player", muc: "robloxplayerbeta.exe", phutDung: 55 },
    { ten: "Scratch 3", muc: "scratch 3.exe" },
  ];
  assert.deepEqual([...ds].sort(soThuTuThem).map((a) => a.ten),
    ["Roblox Player", "Notepad", "Minecraft", "Scratch 3", "Zalo", "7-Zip", "Adobe Acrobat", "Google Chrome"]);
});

test("#1065: điểm phổ biến so theo từ, không so chuỗi con", () => {
  assert.equal(diemPhoBien({ ten: "Microsoft Edge", muc: "msedge.exe" }), 1);
  assert.equal(diemPhoBien({ ten: "Knowledge Base", muc: "kb.exe" }), 0, "«edge» trong «knowledge» không tính");
  assert.equal(diemPhoBien({ ten: "Facebook", muc: "facebook.exe" }), 1);
  assert.equal(diemPhoBien({ ten: "Bookworm", muc: "bookworm.exe" }), 0);
  assert.equal(diemPhoBien({ ten: "Minecraft", muc: "microsoft.minecraftuwp" }), 1);
  assert.equal(diemPhoBien({ ten: "Cốc Cốc", muc: "browser.exe", trinhDuyet: true }), 1);
  assert.equal(diemPhoBien({ ten: "Chrome Remote Desktop", muc: "remoting_host.exe" }), 0, "không phải trình duyệt");
  assert.equal(diemPhoBien({ ten: "Xbox Identity Provider", muc: "microsoft.xboxidentityprovider" }), 0);
  assert.equal(diemPhoBien({ ten: "WordPad", muc: "wordpad.exe" }), 0);
  assert.equal(diemPhoBien({ ten: "Microsoft Word", muc: "winword.exe" }), 1);
});

test("#1065: app hệ thống (máy chủ gắn he_thong) không hiện ở Thêm app", () => {
  assert.equal(laAppHeThong({ trangThai: "he_thong" }), true);
  assert.equal(laAppHeThong({ trangThai: "chua_xep" }), false);
  assert.equal(laAppHeThong({}), false);
});
