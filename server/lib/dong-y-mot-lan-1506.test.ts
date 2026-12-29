// #1506: trên Windows, con xin cài một app thì Ba Mẹ chỉ phải đồng ý MỘT lần rồi con tải, cài, dùng lâu dài.
// Mỗi ràng buộc an toàn một bài: không ký / khác người ký / tệp thứ hai vẫn xin riêng; app đi kèm không tự vào; Ba Mẹ gỡ là hết; giới hạn tuổi nhắc đúng một lần.
import { test, afterEach } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { xuLyM } = await import("./api-m.ts");
const { xuLyMay } = await import("./api-may.ts");
const { xuLyCon } = await import("./api-con.ts");
const { taoPhien } = await import("./auth.ts");
const { q } = await import("./db.ts");
const { tenBoCai, tenGonBoCai } = await import("./ten-bo-cai.ts");
const { datTai, ipCongKhai, linkTai, timTepTai, urlDuocTai } = await import("./tim-tep-tai.ts");
const { timChoTrangCai } = await import("./dong-y-mot-lan.ts");
const { tenAppGioiHan } = await import("./gioi-han-tuoi.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const goi = (xuLy: (r: Request, p: string[]) => Promise<Response>, goc: string) => async (tok: string, duong: string, body?: unknown) => {
  const r = await xuLy(new Request(`http://x/api/${goc}/${duong}`, {
    method: body === undefined ? "GET" : "POST", headers: { "content-type": "application/json", authorization: `Bearer ${tok}` },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), duong.split("?")[0].split("/"));
  return { status: r.status, body: (await r.json()) as any };
};
const m = goi(xuLyM, "m"), dv = goi(xuLyMay, "device"), kid = goi(xuLyCon, "kid");
const H1 = "a".repeat(64), H2 = "b".repeat(64), H3 = "c".repeat(64);
const VNG = "VNG CORPORATION";
afterEach(() => datTai(null));

async function nha(tuoi = 15) {
  const { fam, bm } = await taoNha("Lan");
  const con = await g.taoCon(fam, { ten: "Bảo Anh" });
  await q(`update children set nam_sinh = $2 where id = $1`, [con, new Date().getFullYear() - tuoi]);
  const tok = await taoPhien(bm);
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop");
  return { fam, con, tok, token: may.token as string };
}
const win = async (token: string) => (await dv(token, "dong-bo", {})).body.windows;
const app = (muc: string, ten: string) => ({ khoa: muc, muc, ten, nguon: "registry", duongDan: `C:\\Users\\Be\\AppData\\Local\\Programs\\${ten}\\${muc}` });
const baoApp = async (token: string, ...ds: object[]) => { const r = await dv(token, "ung-dung", { du: true, bam: "d".repeat(64), ds }); assert.equal(r.status, 200, JSON.stringify(r.body)); };
const mucApp = async (tok: string, con: string) => { const d = (await m(tok, `con/${con}/danh-sach`)).body; return [...d.app.tinhPhut, ...d.app.khongTinhPhut].map((x: any) => ({ ten: x.ten, nhom: x.nhom, muc: [...x.muc].sort() })); };
/** Ba Mẹ đồng ý bộ cài Zalo (băm H1, VNG ký). */
async function duyetBoCai(tok: string, token: string, o: { nhom?: string; muc?: string; sha?: string; ky?: string; ten?: string } = {}) {
  const r = (await dv(token, "xin-duyet", { muc: o.muc ?? "ZaloSetup.exe", ten: o.ten ?? "Zalo", sha256: o.sha ?? H1, kyBoi: o.ky ?? VNG })).body;
  const d = await m(tok, `yeu-cau/${r.id}/dong-y`, { nhom: o.nhom ?? "tinh_phut" });
  assert.equal(d.status, 200, JSON.stringify(d.body));
  return r.id as string;
}
const daCai = async (token: string, them: object = {}) => (await dv(token, "app-da-cai", { sha256: H1, muc: "zalo.exe", ten: "Zalo", kyBoi: VNG, ...them })).body;

test("đồng ý bộ cài ⇒ app chính vào danh sách cùng nhóm đã chọn, một dòng cho Ba Mẹ", async () => {
  for (const nhom of ["tinh_phut", "khong_tinh_phut"]) {
    const { con, tok, token } = await nha();
    await duyetBoCai(tok, token, { nhom });
    await baoApp(token, app("zalo.exe", "Zalo"));
    assert.deepEqual(await daCai(token), { them: true, muc: "zalo.exe" });
    assert.deepEqual(await mucApp(tok, con), [{ ten: "Zalo", nhom, muc: ["zalo.exe", "zalosetup.exe"] }]);
    if (nhom === "khong_tinh_phut") assert.ok((await win(token)).allowedApps.includes("zalo.exe"));
    assert.deepEqual(await daCai(token), { them: true, muc: "zalo.exe" }, "máy báo lại ⇒ không đổi gì");
  }
});

test("app đi kèm, app khác người ký, bộ cài chưa đồng ý ⇒ không tự thêm", async () => {
  const { con, tok, token } = await nha();
  await baoApp(token, app("zalo.exe", "Zalo"), app("kem.exe", "App Kèm"));
  assert.equal((await daCai(token)).lyDo, "chua_duyet");
  await duyetBoCai(tok, token);
  assert.equal((await daCai(token, { kyBoi: "Game Ltd" })).lyDo, "khac_nguoi_ky");
  assert.equal((await daCai(token, { kyBoi: "" })).lyDo, "thieu");
  assert.equal((await daCai(token, { muc: "chua-thay.exe" })).lyDo, "chua_thay");
  assert.equal((await daCai(token)).them, true);
  assert.equal((await daCai(token, { muc: "kem.exe", ten: "App Kèm" })).lyDo, "da_dung", "mỗi lần đồng ý một app");
  assert.ok(!(await mucApp(tok, con)).some((x) => x.muc.includes("kem.exe")));
});

test("bộ cài không có chữ ký hợp lệ ⇒ không kéo theo app nào", async () => {
  const { tok, token } = await nha();
  await duyetBoCai(tok, token, { ky: "" });
  await baoApp(token, app("zalo.exe", "Zalo"));
  assert.equal((await daCai(token)).lyDo, "khac_nguoi_ky");
});

test("Ba Mẹ gỡ app ⇒ hết quyền cả app lẫn bộ cài; máy báo lại không tự thêm; đồng ý lần nữa thì được", async () => {
  const { con, tok, token } = await nha();
  await duyetBoCai(tok, token, { nhom: "khong_tinh_phut" });
  await baoApp(token, app("zalo.exe", "Zalo"));
  await daCai(token);
  assert.equal((await m(tok, `con/${con}/danh-sach/bo`, { muc: ["zalo.exe"] })).status, 200);   // chỉ gỡ app, app Ba Mẹ bản cũ
  const w = await win(token);
  assert.ok(!w.allowedApps.includes("zalo.exe"));
  assert.equal(w.boCai, undefined, "bộ cài cũng hết: chạy lại không mở được app");
  assert.equal((await daCai(token)).them, false);
  assert.deepEqual(await mucApp(tok, con), []);
  const x = (await dv(token, "xin-duyet", { muc: "zalo.exe", ten: "Zalo" })).body;
  assert.equal(x.trang_thai, "cho", "con xin lại được");
  await m(tok, `yeu-cau/${x.id}/bo-qua`, {});
  await duyetBoCai(tok, token);
  assert.equal((await daCai(token)).them, true);
});

test("Ba Mẹ đã tự xếp app rồi ⇒ giữ nguyên nhóm", async () => {
  const { con, tok, token } = await nha();
  await baoApp(token, app("zalo.exe", "Zalo"));
  await m(tok, `con/${con}/danh-sach`, { muc: "zalo.exe", ten: "Zalo", kieu: "app", nhom: "khong_tinh_phut" });
  await duyetBoCai(tok, token, { nhom: "tinh_phut" });
  assert.equal((await daCai(token)).them, true);
  assert.equal((await q<{ loai: string }>(`select loai from app_rules where child_id = $1 and muc = 'zalo.exe'`, [con]))[0].loai, "hoc");
});

// ------------------------------------------------ «Cho cài app từ trang này»

async function choTrang(tok: string, token: string, mien = "zalo.me", them: object = { choCaiApp: true }) {
  const r = (await dv(token, "xin-duyet", { muc: mien, kieu: "web" })).body;
  const d = await m(tok, `yeu-cau/${r.id}/dong-y`, { nhom: "tinh_phut", ...them });
  return { id: r.id as string, ...d };
}
const xinTuTrang = async (token: string, trangCai: string, them: object = {}) =>
  (await dv(token, "xin-duyet", { muc: "ZaloSetup.exe", ten: "Zalo", sha256: H1, kyBoi: VNG, trangCai, ...them })).body;

test("cho cài app từ trang ⇒ bộ cài ký số đầu tiên không phải xin; tệp thứ hai xin riêng", async () => {
  const { con, tok, token } = await nha();
  const t = await choTrang(tok, token);
  assert.deepEqual((await win(token)).trangCai, [{ id: t.id, mien: "zalo.me", url: [] }]);
  const a = await xinTuTrang(token, t.id);
  assert.equal(a.trang_thai, "dong_y", JSON.stringify(a));
  const w = await win(token);
  assert.deepEqual(w.boCai, [{ ten: "zalosetup.exe", sha256: H1 }]);
  assert.equal(w.trangCai, undefined, "lượt đã dùng");
  const st = (await dv(token, `yeu-cau/${a.id}`)).body;
  assert.equal(st.ketQua ?? st.trang_thai, st.ketQua ? "da_them" : "dong_y");
  // khác tệp (cùng hay khác nhà phát hành) ⇒ lời xin mới chờ Ba Mẹ
  assert.equal((await xinTuTrang(token, t.id, { muc: "Khac.exe", ten: "Khac", sha256: H2, kyBoi: "Game Ltd" })).trang_thai, "cho");
  assert.equal((await xinTuTrang(token, t.id, { muc: "Zalo2.exe", ten: "Zalo Hai", sha256: H3 })).trang_thai, "cho");
  // rồi app chính vào danh sách như bộ cài Ba Mẹ đồng ý tay
  await baoApp(token, app("zalo.exe", "Zalo"));
  assert.equal((await daCai(token)).them, true);
  assert.deepEqual((await mucApp(tok, con)).map((x) => x.nhom), ["tinh_phut"]);
  // không gửi thông báo «con xin» cho lời xin đã tự đồng ý
  assert.equal((await q(`select 1 from events where child_id = $1 and loai = 'gui_yeu_cau' and chi_tiet->>'yc' = $2`, [con, a.id])).length, 0);
});

test("chỉ cho xem trang ⇒ như trước: không lượt cài, tệp phải xin", async () => {
  const { tok, token } = await nha();
  const t = await choTrang(tok, token, "zalo.me", {});
  assert.equal(t.body.trangCai, undefined);
  assert.equal((await win(token)).trangCai, undefined);
  assert.equal((await xinTuTrang(token, t.id)).trang_thai, "cho");
});

test("tệp không ký, lượt của bé khác, trang đã gỡ, app điện thoại của con ⇒ xin như thường", async () => {
  const { con, tok, token } = await nha();
  const t = await choTrang(tok, token);
  for (const kyBoi of ["", undefined]) assert.equal((await xinTuTrang(token, t.id, { kyBoi, sha256: kyBoi === "" ? H2 : H3 })).trang_thai, "cho");
  const kia = await nha();
  assert.equal((await xinTuTrang(kia.token, t.id)).trang_thai, "cho");
  assert.equal((await kid(token, "xin-duyet", { muc: "ZaloSetup.exe", ten: "Zalo", sha256: H1, kyBoi: VNG, trangCai: t.id })).body.trang_thai, "cho");
  await m(tok, `con/${con}/danh-sach/bo`, { muc: ["zalo.me"] });
  assert.equal((await win(token)).trangCai, undefined);
  assert.equal((await xinTuTrang(token, t.id)).trang_thai, "cho");
});

test("Ba Mẹ gỡ bộ cài lấy từ trang ⇒ cùng tệp không tự được lại", async () => {
  const { con, tok, token } = await nha();
  const t = await choTrang(tok, token);
  assert.equal((await xinTuTrang(token, t.id)).trang_thai, "dong_y");
  await m(tok, `con/${con}/danh-sach/bo`, { muc: ["zalosetup.exe"] });
  assert.equal((await xinTuTrang(token, t.id)).trang_thai, "cho");
});

test("«Thêm luôn» lời xin trang đã bỏ qua cũng chọn được «cho cài app»; hết hạn ⇒ thôi", async () => {
  const { con, tok, token } = await nha();
  const r = (await dv(token, "xin-duyet", { muc: "zalo.me", kieu: "web" })).body;
  await m(tok, `yeu-cau/${r.id}/bo-qua`, {});
  assert.equal((await m(tok, `yeu-cau/${r.id}/them-luon`, { nhom: "tinh_phut", choCaiApp: true })).status, 200);
  assert.equal((await win(token)).trangCai?.length, 1);
  await q(`update trang_cai set het_han = now() - interval '1 minute' where child_id = $1`, [con]);
  assert.equal((await win(token)).trangCai, undefined);
  assert.equal((await xinTuTrang(token, r.id)).trang_thai, "cho");
});

test("giới hạn tuổi: nhắc một lần lúc cho trang; app tuổi khác từ trang đó vẫn phải hỏi", async () => {
  const { con, tok, token } = await nha(9);
  const x = await choTrang(tok, token, "telegram.org");
  assert.equal(x.status, 409);
  assert.equal(x.body.error, "can_xac_nhan_tuoi", JSON.stringify(x.body));
  const t = await m(tok, `yeu-cau/${x.id}/dong-y`, { nhom: "tinh_phut", choCaiApp: true, xacNhanTuoi: true });
  assert.equal(t.status, 200);
  const TG = { muc: "tsetup-x64.6.2.exe", ten: "Telegram Desktop", kyBoi: "Telegram FZ-LLC" };
  assert.equal((await xinTuTrang(token, x.id, { muc: "tiktok.exe", ten: "TikTok", kyBoi: "TikTok Pte", sha256: H2 })).trang_thai, "cho", "app khác có giới hạn tuổi");
  assert.equal((await xinTuTrang(token, x.id, TG)).trang_thai, "dong_y", "Telegram đã nhắc ở trang");
  await baoApp(token, app("telegram.exe", "Telegram Desktop"));
  assert.equal((await daCai(token, { muc: "telegram.exe", ten: "Telegram Desktop", kyBoi: TG.kyBoi })).them, true, "không nhắc lần hai");
  assert.equal((await mucApp(tok, con)).length, 1);
});

test("giới hạn tuổi: bộ cài mang tên app 13+ ⇒ nhắc lúc đồng ý; tên không lộ ra tới lúc cài xong ⇒ không tự thêm app", async () => {
  const { tok, token } = await nha(9);
  const r = (await dv(token, "xin-duyet", { muc: "tsetup.exe", ten: "Telegram Desktop", sha256: H1, kyBoi: "Telegram FZ-LLC" })).body;
  assert.equal((await m(tok, `yeu-cau/${r.id}/dong-y`, { nhom: "tinh_phut" })).status, 409);
  await duyetBoCai(tok, token, { muc: "la.exe", ten: "Trình tải", sha: H2, ky: "Discord Inc." });
  await baoApp(token, app("discord.exe", "Discord"));
  assert.equal((await daCai(token, { sha256: H2, muc: "discord.exe", ten: "Discord", kyBoi: "Discord Inc." })).lyDo, "can_xac_nhan_tuoi");
  assert.equal(tenAppGioiHan("DiscordSetup.exe"), "Discord");
  assert.equal(tenAppGioiHan("Scratch Desktop"), null);
});

// ------------------------------------------------ tên trên thẻ xin

test("thẻ xin ghi tên app, không ghi tên tệp", async () => {
  for (const [tho, ten] of [["ZaloSetup-26.11.12.exe", "Zalo"], ["MinecraftInstaller.exe", "Minecraft"], ["Telegram Desktop", "Telegram Desktop"], ["ZoomInstallerFull (1).exe", "Zoom"], ["Notepad++", "Notepad++"], ["tsetup-x64.6.2.1.exe", ""], ["setup.exe", ""]])
    assert.equal(tenGonBoCai(tho), ten, tho);
  assert.equal(tenBoCai("tsetup-x64.6.2.1", "tsetup-x64.6.2.1.exe", "Telegram FZ-LLC"), "Bộ cài của Telegram FZ-LLC");
  assert.equal(tenBoCai("setup", "setup.exe", ""), null);
  const { con, tok, token } = await nha();
  await dv(token, "xin-duyet", { muc: "ZaloSetup-26.11.12.exe", ten: "ZaloSetup-26.11.12", sha256: H1, kyBoi: VNG });   // agent cũ gửi tên tệp
  assert.deepEqual((await m(tok, `con/${con}/danh-sach`)).body.dangXin.map((x: any) => x.ten), ["Zalo"]);
  assert.equal((await q<{ t: string }>(`select chi_tiet->>'gia_tri' as t from events where child_id = $1 and loai = 'gui_yeu_cau'`, [con]))[0].t, "Zalo");
});

// ------------------------------------------------ tìm địa chỉ tải qua chuyển hướng

const TRANG: Record<string, { status: number; location?: string; type?: string; disposition?: string; than?: string }> = {
  "https://minecraft.net/": { status: 301, location: "https://www.minecraft.net/en-us" },
  "https://www.minecraft.net/en-us": { status: 200, type: "text/html", than: `<a href="/en-us/download">Tải</a> <a href="https://aka.ms/MCWhatsApp">x</a>` },
  "https://www.minecraft.net/en-us/download": { status: 200, type: "text/html", than: `{"url":"https:\\/\\/aka.ms\\/minecraftClientWindows"} <a href="https://aka.ms/minecraftClientMac">mac</a> <a href="https://quangcao.example/download">y</a>` },
  "https://aka.ms/minecraftClientWindows": { status: 301, location: "https://launcher.mojang.com/download/MinecraftInstaller.exe?ref=mcnet" },
  "https://launcher.mojang.com/download/MinecraftInstaller.exe?ref=mcnet": { status: 200, type: "application/x-msdownload" },
  "https://quangcao.example/download": { status: 200, type: "text/html", than: `<a href="https://la.example/game.exe">g</a>` },
  "https://la.example/game.exe": { status: 200, type: "application/octet-stream" },
};
const giaMang = async (u: string) => { const r = TRANG[u]; if (!r) throw new Error("không có"); return r; };

test("trang tải dẫn sang tên miền khác ⇒ đúng các địa chỉ của chuỗi đó, không đi tiếp ở trang ngoài", async () => {
  assert.deepEqual((await timTepTai("minecraft.net", { tai: giaMang })).sort(), ["https://aka.ms/minecraftClientWindows", "https://launcher.mojang.com/download/MinecraftInstaller.exe"]);
  assert.deepEqual(await timTepTai("khong-vao-duoc.example", { tai: giaMang }), []);
  const { tok, token } = await nha();
  datTai(giaMang);
  const t = await choTrang(tok, token, "minecraft.net");
  await timChoTrangCai((await q<{ family_id: string }>(`select c.family_id from trang_cai g join children c on c.id = g.child_id where g.id = $1`, [t.id]))[0].family_id, t.id);
  const w = await win(token);
  assert.equal(w.trangCai[0].url.length, 2);
  const cho = new Set<string>(w.web.cho);
  if (cho.has("minecraft.net")) assert.equal(w.web.tai.length, 2); else assert.equal(w.web.tai, undefined, "trang chưa mở (hết sao) ⇒ địa chỉ tải cũng chưa mở");
  for (const ngoai of ["aka.ms", "launcher.mojang.com"]) assert.ok(!cho.has(ngoai), "không mở cả tên miền");
});

test("trang «Không trừ sao» đang mở ⇒ máy con được mở đúng các địa chỉ tải; gỡ trang ⇒ đóng", async () => {
  const { con, tok, token } = await nha();
  const t = await choTrang(tok, token, "minecraft.net", { nhom: "khong_tinh_phut", choCaiApp: true });
  await q(`update trang_cai set url = $2 where id = $1`, [t.id, ["https://aka.ms/minecraftClientWindows"]]);
  assert.deepEqual((await win(token)).web.tai, ["https://aka.ms/minecraftClientWindows"]);
  await m(tok, `con/${con}/danh-sach/bo`, { muc: ["minecraft.net"] });
  assert.equal((await win(token)).web.tai, undefined);
});

test("máy chủ không bị dẫn vào mạng nội bộ", () => {
  for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.1.1", "169.254.169.254", "100.64.0.1", "::1", "fd00::1", "fe80::1", "::ffff:10.0.0.1", "0.0.0.0", "x"]) assert.equal(ipCongKhai(ip), false, ip);
  for (const ip of ["1.1.1.1", "2606:4700::1111"]) assert.equal(ipCongKhai(ip), true, ip);
  for (const u of ["file:///etc/passwd", "https://127.0.0.1/a.exe", "https://[::1]/a.exe", "https://a.example:8443/x", "https://u:p@a.example/", "https://localhost/", "ftp://a.example/"]) assert.equal(urlDuocTai(u), null, u);
  assert.deepEqual(linkTai(`<a href="/app.dmg">m</a><a href="/linux/app">l</a><a href="/gioi-thieu">g</a><a href="/pc/App.exe">w</a>`, "https://a.example/").map((u) => u.pathname), ["/pc/App.exe"]);
});
