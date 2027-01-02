// #1526: bấm «Chọn» ở dòng «cài N app mới» ra đúng N app đó, xếp được nhiều app một lượt. #1527: app đi kèm Windows không phải «con cài app mới»,
// nhưng vẫn theo luật chặn; app đổi thư mục / máy đọc lỗi gói Store không thành app mới; app con cài thật không bị nuốt.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { q } = await import("./db.ts");
const { xuLyMay } = await import("./api-may.ts");
const { xuLyM } = await import("./api-m.ts");
const { taoPhien } = await import("./auth.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { canDeY, demCanDeY } = await import("./can-de-y.ts");
const { laAppKemWindows } = await import("./app-kem-windows.ts");
const { laCongCuHeThong } = await import("./luat-app.ts");
const { tenAppDep } = await import("./ten-app.ts");

type App = { khoa: string; muc: string; ten: string; nguon?: string };
const store = (goi: string, ten: string): App => ({ khoa: `appx:${goi.toLowerCase()}_8wekyb3d8bbwe`, muc: goi, ten, nguon: "store" });
const exe = (duong: string, ten: string): App => ({ khoa: `exe:${duong.toLowerCase()}`, muc: duong.split("\\").pop()!, ten, nguon: "start" });
const ROBLOX = exe("c:\\users\\an\\appdata\\local\\roblox\\versions\\v1\\RobloxPlayerBeta.exe", "Roblox");
const MINECRAFT = store("Microsoft.MinecraftUWP", "Minecraft");
const GAME = exe("c:\\games\\geometrydash.exe", "Geometry Dash");
const SCRATCH = exe("c:\\program files\\scratch 3\\scratch 3.exe", "Scratch 3");
const KEM = [store("Microsoft.WindowsMaps", "WindowsMaps"), store("Clipchamp.Clipchamp", "Clipchamp"), store("MicrosoftCorporationII.QuickAssist", "QuickAssist"),
  exe("c:\\users\\an\\appdata\\local\\microsoft\\onedrive\\OneDrive.exe", "Microsoft OneDrive"), store("Microsoft.BingWeather", "BingWeather"), store("Microsoft.BingNews", "News"),
  store("Microsoft.MicrosoftSolitaireCollection", "Solitaire & Casual Games"), store("Microsoft.GamingApp", "Xbox")];

async function goi(duong: string, tok: string, body?: unknown, may = false) {
  const r = await (may ? xuLyMay : xuLyM)(new Request(`http://app.test/api/${may ? "device" : "m"}/${duong}`, { method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: body === undefined ? undefined : JSON.stringify(body) }), duong.split("?")[0].split("/"));
  return { status: r.status, body: await r.json() };
}
let soBam = 0;
const bamMoi = () => (++soBam).toString(16).padStart(64, "0");
/** Máy đã ghép 2 giờ trước với danh sách đầu `dau`; `gui` = gửi đủ, `doi` = gửi phần đổi. */
async function may(fam: string, con: string | string[], dau: App[], nen = "windows") {
  const m = await g.ghepMay(await (Array.isArray(con) ? g.taoMaGhep(fam, null, nen, { conDs: con }) : g.taoMaGhep(fam, con, nen)), nen, "Máy thử");
  let bam = "";
  const gui = async (ds: App[]) => { const r = await goi("ung-dung", m.token, { du: true, bam: bam = bamMoi(), ds }, true); assert.equal(r.status, 200); };
  const doi = async (them: App[], bo: App[] = []) => {
    const truoc = bam;
    const r = await goi("ung-dung", m.token, { du: false, bamTruoc: truoc, bam: bam = bamMoi(), them, bo: bo.map((a) => a.khoa) }, true);
    assert.equal(r.status, 200);
  };
  await gui(dau);
  await q(`update devices set app_dau_luc = now() - interval '2 hours' where id = $1`, [m.deviceId]);
  await q(`update app_may set dau_luc = now() - interval '2 hours' where device_id = $1`, [m.deviceId]);
  return { id: m.deviceId, gui, doi };
}
async function nha(soCon = 1) {
  const { fam, bm } = await taoNha();
  const con: string[] = [];
  for (let i = 0; i < soCon; i++) con.push(await g.taoCon(fam, { ten: ["An", "Bình"][i] }));
  return { fam, con, tok: await taoPhien(bm) };
}
const dongMoi = async (fam: string) => (await canDeY(fam)).ds.filter((x) => x.loai === "app_moi");
const dsMay = async (tok: string, id: string, them = "") => (await goi(`may/${id}/ung-dung?gon=1${them}`, tok)).body.ds as (App & { moi?: boolean; trangThai: string; tenHien?: string })[];
const tenMoi = async (tok: string, id: string, them = "") => (await dsMay(tok, id, them)).filter((a) => a.moi).map((a) => a.ten).sort();

test("#1527 app đi kèm Windows hiện ra sau lúc ghép ⇒ không báo; Roblox cài cùng lượt ⇒ báo đúng 1; luật chặn không đổi", async () => {
  const { fam, con, tok } = await nha();
  const m = await may(fam, con[0], [SCRATCH]);
  await m.doi(KEM);
  assert.deepEqual(await dongMoi(fam), [], "con không cài gì ⇒ không có dòng app mới");
  assert.equal((await canDeY(fam)).soChuong, (await canDeY(fam)).ds.length);
  await m.doi([ROBLOX]);
  const [d] = await dongMoi(fam);
  assert.equal(d.tieu, "An cài 1 app mới");
  assert.match(d.phu, /^Roblox · /);
  const ds = await dsMay(tok, m.id);
  for (const a of KEM) {
    const x = ds.find((y) => y.khoa === a.khoa)!;
    assert.equal(x.trangThai, "chua_xep", `${a.ten}: vẫn chờ Ba Mẹ xếp như trước, không thành app hệ thống`);
    assert.equal(laCongCuHeThong(a.muc.toLowerCase(), "x"), false);
  }
});

test("#1527 so đúng định danh: app con tự cài, app nền tảng khác không bị coi là app kèm Windows", async () => {
  for (const m of ["robloxplayerbeta.exe", "microsoft.minecraftuwp", "microsoft.4297127d64ec6", "spotifyab.spotifymusic", "bytedancepte.ltd.tiktok", "microsoft.windowsmapsx", "xbox.exe", ""])
    assert.equal(laAppKemWindows(m), false, m);
  const { fam, con } = await nha();
  const m = await may(fam, con[0], [{ khoa: "vn.a", muc: "vn.a", ten: "A" }], "android");
  await m.doi([{ khoa: "notepad.exe", muc: "notepad.exe", ten: "Tên trùng" }]);
  assert.equal((await dongMoi(fam))[0]?.so, 1, "danh sách chỉ áp cho máy Windows");
});

test("#1527 tên dễ đọc thay tên kỹ thuật của gói Store; tên thật của app giữ nguyên", async () => {
  assert.equal(tenAppDep("microsoft.windowsmaps", "WindowsMaps"), "Bản đồ Windows");
  assert.equal(tenAppDep("microsoftcorporationii.quickassist", "QuickAssist"), "Quick Assist");
  assert.equal(tenAppDep("com.zing.zalo", "Zalo"), "Zalo");
  assert.equal(tenAppDep("microsoft.windowsmaps", "Maps"), "Maps");
  const { fam, con, tok } = await nha();
  const m = await may(fam, con[0], [KEM[0], ROBLOX]);
  const ds = await dsMay(tok, m.id);
  assert.deepEqual(ds.map((a) => [a.ten, a.tenHien]), [["Roblox", undefined], ["WindowsMaps", "Bản đồ Windows"]], "`ten` giữ nguyên để khớp theo tên");
});

test("#1527 app tự cập nhật sang thư mục mới (đổi khoa, cùng lượt) không thành app mới; cài bản thứ hai ở chỗ khác vẫn báo", async () => {
  const { fam, con } = await nha();
  const m = await may(fam, con[0], [ROBLOX, GAME]);
  const v2 = { ...ROBLOX, khoa: ROBLOX.khoa.replace("v1", "v2") };
  await m.doi([v2], [ROBLOX]);
  assert.deepEqual(await dongMoi(fam), [], "phần đổi");
  assert.equal((await q<{ moi: boolean }>(`select dau_luc > now() - interval '1 hour' as moi from app_may where device_id = $1 and khoa = $2`, [m.id, v2.khoa]))[0].moi, true,
    "dau_luc không đổi nghĩa (dong-y-mot-lan.ts dựa vào nó)");
  const v3 = { ...ROBLOX, khoa: ROBLOX.khoa.replace("v1", "v3") };
  await m.gui([v3, GAME]);
  assert.deepEqual(await dongMoi(fam), [], "gửi đủ");
  await m.doi([{ ...GAME, khoa: "exe:d:\\khac\\geometrydash.exe" }]);
  assert.equal((await dongMoi(fam))[0]?.so, 1, "bản cũ còn nguyên ⇒ bản mới là cài thêm");
});

test("#1527 cùng tên tệp nhưng khác app (launcher.exe) thay nhau trong một lượt ⇒ vẫn báo app mới", async () => {
  const { fam, con } = await nha();
  const a = exe("c:\\games\\a\\launcher.exe", "Game A"), b = exe("c:\\games\\b\\launcher.exe", "Game B");
  const m = await may(fam, con[0], [a, SCRATCH]);
  await m.doi([b], [a]);
  assert.match((await dongMoi(fam))[0].phu, /^Game B/);
});

test("#1527 máy đọc lỗi gói Store (mất hết rồi về lại) ⇒ không thành loạt app mới; app con cài trong lúc đó vẫn báo", async () => {
  const { fam, con, tok } = await nha();
  const cu = ["A", "B", "C"].map((x) => store(`Hang.App${x}`, `App ${x}`));
  for (const kieu of ["doi", "gui"] as const) {
    const m = await may(fam, con[0], [SCRATCH, MINECRAFT, ...cu]);
    if (kieu === "doi") await m.doi([], [MINECRAFT, ...cu]); else await m.gui([SCRATCH]);
    await m.doi([GAME]);                                                // một lượt nữa vẫn chưa đọc được Store
    const moiCai = store("Hang.GameMoi", "Game mới");
    if (kieu === "doi") await m.doi([MINECRAFT, ...cu, moiCai]); else await m.gui([SCRATCH, GAME, MINECRAFT, ...cu, moiCai]);
    assert.deepEqual(await tenMoi(tok, m.id), ["Game mới", "Geometry Dash"], kieu);
    // đọc lại được rồi ⇒ gỡ riêng một app rồi cài lại là cài mới
    await m.doi([], [MINECRAFT]);
    await m.doi([MINECRAFT]);
    assert.deepEqual(await tenMoi(tok, m.id), ["Game mới", "Geometry Dash", "Minecraft"], kieu);
  }
});

test("#1526 «Chọn» mở đúng app mới của đúng máy; số = danh sách; xếp 1 còn 2; xếp nhiều app một lượt ⇒ hết dòng, số chuông giảm", async () => {
  const { fam, con, tok } = await nha(2);
  const a = await may(fam, con[0], [SCRATCH, ...KEM.slice(0, 2)]), b = await may(fam, con[1], [SCRATCH]);
  await a.doi([ROBLOX, MINECRAFT, GAME, KEM[2]]);
  await b.doi([ROBLOX]);
  const ds = await dongMoi(fam), cuaA = ds.find((x) => x.con === con[0])!, cuaB = ds.find((x) => x.con === con[1])!;
  assert.deepEqual([cuaA.den, cuaB.den], [`/ung-dung/${a.id}?loc=moi`, `/ung-dung/${b.id}?loc=moi`]);
  assert.deepEqual(await tenMoi(tok, a.id), ["Geometry Dash", "Minecraft", "Roblox"]);
  assert.deepEqual(await tenMoi(tok, b.id), ["Roblox"]);
  assert.deepEqual([cuaA.so, cuaA.tieu, cuaB.so], [3, "An cài 3 app mới", 1]);
  const chuong = (await canDeY(fam)).soChuong;
  assert.equal((await goi(`may/${a.id}/ung-dung/dat`, tok, { khoa: GAME.khoa, trangThai: "tinh_phut" })).status, 200);
  assert.equal((await dongMoi(fam)).find((x) => x.con === con[0])?.so, 2);
  const r = await goi(`may/${a.id}/ung-dung/dat-nhieu`, tok, { ds: [{ khoa: ROBLOX.khoa, trangThai: "tinh_phut" }, { khoa: MINECRAFT.khoa, trangThai: "khong_tinh_phut" }, { khoa: "exe:da-go.exe", trangThai: "tinh_phut" }] });
  assert.equal(r.status, 200);
  assert.deepEqual([r.body.xong.map((x: { muc: string }) => x.muc), r.body.loi.map((x: { khoa: string }) => x.khoa)], [["robloxplayerbeta.exe", "microsoft.minecraftuwp"], ["exe:da-go.exe"]]);
  const sau = await dsMay(tok, a.id);
  assert.deepEqual([ROBLOX, MINECRAFT].map((x) => sau.find((y) => y.khoa === x.khoa)?.trangThai), ["giai_tri", "hoc"]);
  const c = await canDeY(fam);
  assert.deepEqual(c.ds.filter((x) => x.loai === "app_moi").map((x) => x.con), [con[1]], "xếp cho An không đụng dòng của Bình");
  assert.equal(c.soChuong, chuong - 1);
  assert.equal(demCanDeY(c.ds, { con: con[0] }), 0);
});

test("#1526 xếp nhiều app: danh sách rỗng / nhóm sai / máy nhà khác ⇒ lỗi, không ghi gì", async () => {
  const { fam, con, tok } = await nha(), khac = await nha();
  const m = await may(fam, con[0], [SCRATCH]);
  await m.doi([ROBLOX, GAME]);
  const dat = (t: string, ds: unknown) => goi(`may/${m.id}/ung-dung/dat-nhieu`, t, { ds });
  assert.equal((await dat(tok, [])).status, 400);
  assert.ok((await dat(tok, [{ khoa: ROBLOX.khoa, trangThai: "tinh_phut" }, { khoa: GAME.khoa, trangThai: "chan" }])).status >= 400);
  assert.equal((await dat(khac.tok, [{ khoa: ROBLOX.khoa, trangThai: "tinh_phut" }])).status, 404);
  assert.equal((await dongMoi(fam))[0].so, 2);
});

test("#1526 / #338 máy dùng chung: chọn bé nào danh sách cũng khớp số; xếp cho một bé ⇒ chỉ bé đó được luật, dòng báo bớt app", async () => {
  const { fam, con, tok } = await nha(2);
  const m = await may(fam, con, [SCRATCH]);
  await m.doi([ROBLOX, GAME]);
  const [d] = await dongMoi(fam);
  assert.deepEqual([d.con, d.so, d.den], [null, 2, `/ung-dung/${m.id}?loc=moi`]);
  for (const c of con) assert.equal((await tenMoi(tok, m.id, `&con=${c}`)).length, 2);
  await goi(`may/${m.id}/ung-dung/dat-nhieu`, tok, { con: con[1], ds: [{ khoa: ROBLOX.khoa, trangThai: "tinh_phut" }] });
  assert.equal((await dongMoi(fam))[0].so, 1);
  for (const c of con) assert.deepEqual(await tenMoi(tok, m.id, `&con=${c}`), ["Geometry Dash"]);
  const tt = async (c: string) => (await dsMay(tok, m.id, `&con=${c}`)).find((a) => a.khoa === ROBLOX.khoa)?.trangThai;
  assert.deepEqual([await tt(con[0]), await tt(con[1])], ["chua_xep", "giai_tri"]);
});
