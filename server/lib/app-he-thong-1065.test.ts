// #1065: «Thêm app» của Ba Mẹ không lẫn chứng chỉ / Cortana / tiện ích Intel…; app bé dùng nhiều có phút dùng để đưa lên đầu.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const la = await import("./luat-app.ts");
const am = await import("./app-may.ts");
const g = await import("./gia-dinh.ts");
const { xuLyMay } = await import("./api-may.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

// tên thật Ba Mẹ thấy khi test 08/12 + gói Store / tên tệp agent báo cho chúng
const HE_THONG: [string, string][] = [
  ["comodo ecc certification authority", "COMODO ECC Certification Authority"],
  ["appup.intelgraphicsexperience", "IntelGraphicsExperience"],
  ["", "IntelGraphicsExperience"],
  ["microsoft.549981c3f5f10", "Cortana"],
  ["microsoft.windows.cortana", ""],
  ["appup.inteloptanememoryandstoragemanagement", "Intel® Optane™ Memory and Storage Management"],
  ["", "Intel Optane Memory"],
  ["", "Intel® Graphics Command Center"],
  ["realtekaudioconsole.exe", "Realtek Audio Console"],
  ["", "Microsoft Edge Update"],
  ["", "Microsoft Edge WebView2 Runtime"],
  ["microsoft.vclibs.140.00", "Microsoft.VCLibs.140.00"],
  ["", "Get Help"],
  ["", "Windows Feature Experience Pack"],
  ["", "Root Certificates Update"],
];
// tên rộng dễ lọc nhầm — lời xin của bé với các app này vẫn phải tới Ba Mẹ
const KHONG_LOC: [string, string][] = [["certmaker.exe", "Certificate Maker"], ["nvidia share.exe", "NVIDIA GeForce Experience"], ["tips.exe", "Tips"],
  ["amdrsserv.exe", "AMD Software: Adrenalin Edition Center"], ["widgets.exe", "Widgets"],
  ["microsoft.getstarted", "Tips"], ["advancedmicrodevicesinc-2.amdradeonsoftware", "AMD Radeon Software"], ["javaw.exe", "Java(TM) Platform SE binary"], ["", "Java 8 Update 381"],
  ["dolbylaboratories.dolbyaccess", "Dolby Access"]];
const APP_THAT: [string, string][] = [
  ["robloxplayerbeta.exe", "Roblox Player"], ["microsoft.minecraftuwp", "Minecraft"], ["scratch 3.exe", "Scratch 3"], ["zalo.exe", "Zalo"],
  ["msedge.exe", "Microsoft Edge"], ["chrome.exe", "Google Chrome"], ["notepad.exe", "Notepad"], ["mspaint.exe", "Paint"], ["discord.exe", "Discord"],
  ["microsoft.windowsstore", "Microsoft Store"], ["zoom.exe", "Zoom Workplace"], ["duolingo.exe", "Duolingo"], ["intelligent.exe", "Intelligent Tutor"],
];

test("#1065 chứng chỉ, Cortana, tiện ích Intel / Realtek, runtime Windows là hệ thống", () => {
  for (const [muc, ten] of HE_THONG) assert.equal(la.laCongCuHeThong(muc, ten), true, `${muc} · ${ten}`);
});

test("#1065 app thật của bé (game, chat, học, trình duyệt, Notepad / Paint) không bị lọc nhầm", () => {
  for (const [muc, ten] of [...APP_THAT, ...KHONG_LOC]) assert.equal(la.laCongCuHeThong(muc, ten), false, `${muc} · ${ten}`);
});

test("#1065 Ba Mẹ đã xếp một mục (luật riêng) ⇒ vẫn hiện như app thường, không bị ẩn thành hệ thống", () => {
  const luat = [{ child_id: "c1", muc: "microsoft.549981c3f5f10", loai: "hoc" as const, nhom: "cho_phep" }];
  assert.equal(am.trangThaiApp("microsoft.549981c3f5f10", "c1", luat, la.allowlistHieuLuc(), "Cortana").trangThai, "cho_phep");
  assert.equal(am.trangThaiApp("microsoft.549981c3f5f10", "c1", [], la.allowlistHieuLuc(), "Cortana").trangThai, "he_thong");
});

test("#1065 GET may/:id/ung-dung?phutCon: app hệ thống trả he_thong; phutDung của ĐÚNG bé đó, 30 ngày theo lịch gia đình; không gửi phutCon ⇒ không có phutDung", async () => {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Bi" });
  const anh = await g.taoCon(fam, { ten: "Bo" });
  const ghep = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Máy của Bi");
  const ds = [
    { khoa: "exe:c:\\roblox\\robloxplayerbeta.exe", muc: "RobloxPlayerBeta.exe", ten: "Roblox Player", nguon: "start" },
    { khoa: "appx:microsoft.minecraftuwp_8wekyb3d8bbwe", muc: "microsoft.minecraftuwp", ten: "Minecraft", nguon: "store" },
    { khoa: "appx:appup.intelgraphicsexperience_8j3eq9eme6ctt", muc: "appup.intelgraphicsexperience", ten: "IntelGraphicsExperience", nguon: "store" },
    { khoa: "exe:c:\\comodo\\cert.exe", muc: "cert.exe", ten: "COMODO ECC Certification Authority", nguon: "registry" },
  ];
  const r = await xuLyMay(new Request("http://may.test/api/device/ung-dung", { method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${ghep.token}` }, body: JSON.stringify({ du: true, bam: "c".repeat(64), ds }) }), ["ung-dung"]);
  assert.equal(r.status, 200);
  const { q } = await import("./db.ts");
  const them = (be: string, ngay: string, muc: string, phut: number) =>
    q(`insert into usage(device_id, child_id, ngay, muc, loai, phut) values ($1, $2, $3, $4, 'chua_phan_loai', $5)`, [ghep.deviceId, be, ngay, muc, phut]);
  await them(con, "2026-12-08", "robloxplayerbeta.exe", 40);
  await them(con, "2026-11-09", "robloxplayerbeta.exe", 15);     // ngày đầu của 30 ngày (08/12 giờ VN, 06:00 = 07/12 UTC)
  await them(con, "2026-11-08", "robloxplayerbeta.exe", 99);     // ngày thứ 31 — không tính
  await them(anh, "2026-12-07", "microsoft.minecraftuwp", 300);  // anh dùng chung máy — không tính cho Bi
  const kq = await am.dsAppMay(fam, ghep.deviceId, null, true, con, new Date("2026-12-08T06:00:00+07:00"));
  const theo = (ten: string) => kq.ds.find((a) => a.ten === ten)!;
  assert.equal(theo("Roblox Player").phutDung, 55);
  assert.equal(theo("Minecraft").phutDung, 0);
  assert.equal(theo("Minecraft").trangThai, "chua_xep");
  assert.equal(theo("IntelGraphicsExperience").trangThai, "he_thong");
  assert.equal(theo("COMODO ECC Certification Authority").trangThai, "he_thong");
  // qua API (app gửi ?phutCon=; số phút theo đồng hồ thật nên chỉ kiểm có / không); màn «Ứng dụng trên máy» không gửi ⇒ không có phutDung
  const { xuLyM } = await import("./api-m.ts");
  const { taoPhien } = await import("./auth.ts");
  const tok = await taoPhien(bm);
  const goi = async (duong: string) => (await (await xuLyM(new Request(`http://app.test/api/m/${duong}`, { headers: { authorization: `Bearer ${tok}` } }),
    duong.split("?")[0].split("/"))).json()) as { ds: { ten: string; phutDung?: number }[] };
  assert.equal((await goi(`may/${ghep.deviceId}/ung-dung?gon=1&phutCon=${con}`)).ds.find((a) => a.ten === "Roblox Player")?.phutDung === undefined, false);
  assert.equal((await goi(`may/${ghep.deviceId}/ung-dung?gon=1`)).ds.find((a) => a.ten === "Roblox Player")?.phutDung, undefined);
});
