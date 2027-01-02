// Danh sách app ĐÃ CÀI THẬT trên máy Con (lib/app-may.ts): agent gửi đủ / phần đổi, Ba Mẹ xem + đặt trạng thái theo định danh thật,
// agent Win/Mac nhận blockedApps kèm đường dẫn / băm / Team ID, Android nhận gói trong chinhSach.ungDung.chan.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { xuLyMay } = await import("./api-may.ts");
const { xuLyM } = await import("./api-m.ts");
const { taoPhien } = await import("./auth.ts");
const { taoNha, taoBaMe } = await import("./test-fixtures/nha.ts");
const am = await import("./app-may.ts");
const { xepMuc } = await import("./man-hinh.ts");

async function goiMay(duong: string, tok: string, body?: unknown) {
  const r = await xuLyMay(new Request(`http://may.test/api/device/${duong}`, { method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: JSON.stringify(body ?? {}) }), duong.split("/"));
  return { status: r.status, body: await r.json() };
}
async function goiBm(duong: string, tok: string, body?: unknown) {
  const r = await xuLyM(new Request(`http://app.test/api/m/${duong}`, { method: body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${tok}` }, body: body === undefined ? undefined : JSON.stringify(body) }), duong.split("?")[0].split("/"));
  return { status: r.status, body: await r.json() };
}
async function nha(nen = "windows") {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Phi" });
  const ghep = await g.ghepMay(await g.taoMaGhep(fam, con, nen), nen, "Máy của Phi");
  return { fam, bm, con, tok: ghep.token, mayId: ghep.deviceId, tokBm: await taoPhien(bm) };
}

const ROBLOX = { khoa: "exe:c:\\users\\phi\\appdata\\local\\roblox\\versions\\v1\\robloxplayerbeta.exe", muc: "RobloxPlayerBeta.exe", ten: "Roblox Player",
  nguon: "start", nhaPhatHanh: "Roblox Corporation", duongDan: "C:\\Users\\phi\\AppData\\Local\\Roblox\\Versions\\v1\\RobloxPlayerBeta.exe",
  thuMuc: "C:\\Users\\phi\\AppData\\Local\\Roblox", phienBan: "0.650", sha256: "AB".repeat(32), icon: Buffer.from("png").toString("base64") };
const MINECRAFT = { khoa: "appx:microsoft.minecraftuwp_8wekyb3d8bbwe", muc: "microsoft.minecraftuwp", ten: "Minecraft", nguon: "store", nhaPhatHanh: "Mojang" };
const SCRATCH = { khoa: "exe:c:\\program files\\scratch 3\\scratch 3.exe", muc: "scratch 3.exe", ten: "Scratch 3", nguon: "registry" };
const NOTEPAD = { khoa: "exe:c:\\windows\\system32\\notepad.exe", muc: "notepad.exe", ten: "Notepad", nguon: "start" };
const GAME = { khoa: "exe:c:\\games\\geometrydash.exe", muc: "geometrydash.exe", ten: "Geometry Dash", nguon: "registry" };

test("agent gửi đủ ⇒ lưu; phần đổi chỉ nhận khi bamTruoc khớp, lệch ⇒ 409 can_gui_du; app sai bị bỏ, icon quá lớn bị bỏ icon", async () => {
  const { tok, mayId, tokBm } = await nha();
  const r1 = await goiMay("ung-dung", tok, { du: true, bam: "a".repeat(64), ds: [ROBLOX, MINECRAFT, { khoa: "x", ten: "thiếu muc" }, { ...SCRATCH, icon: "A".repeat(am.TOI_DA_ICON + 4) }] });
  assert.equal(r1.status, 200);
  assert.deepEqual(r1.body, { ok: true, bam: "a".repeat(64), soApp: 3, thieuIcon: [] });
  // lệch bam ⇒ đòi gửi đủ, không ghi gì
  const lech = await goiMay("ung-dung", tok, { du: false, bamTruoc: "c".repeat(64), bam: "b".repeat(64), them: [NOTEPAD], bo: [] });
  assert.equal(lech.status, 409);
  assert.equal(lech.body.error, "can_gui_du");
  // phần đổi đúng: thêm Notepad, bỏ Minecraft, đổi tên Scratch
  const r2 = await goiMay("ung-dung", tok, { du: false, bamTruoc: "a".repeat(64), bam: "b".repeat(64), them: [NOTEPAD, { ...SCRATCH, ten: "Scratch Desktop" }], bo: [MINECRAFT.khoa] });
  assert.equal(r2.status, 200);
  assert.equal(r2.body.soApp, 3);
  const ds = (await goiBm(`may/${mayId}/ung-dung`, tokBm)).body;
  assert.ok(ds.capNhatLuc);
  assert.deepEqual(ds.ds.map((x: any) => [x.ten, x.muc, x.trangThai]), [
    ["Notepad", "notepad.exe", "chua_xep"],          // #780: Notepad không còn ở allowlist — Ba Mẹ thấy và tự xếp
    ["Roblox Player", "robloxplayerbeta.exe", "chua_xep"],
    ["Scratch Desktop", "scratch 3.exe", "chua_xep"],   // #1394: tên .exe đổi được ⇒ app Windows không tự xếp
  ]);
  assert.equal(ds.ds.find((x: any) => x.muc === "scratch 3.exe").icon, null);
  assert.equal(ds.ds.find((x: any) => x.muc === "robloxplayerbeta.exe").icon, ROBLOX.icon);
  // gửi đủ lần nữa thay toàn bộ
  await goiMay("ung-dung", tok, { du: true, bam: "d".repeat(64), ds: [ROBLOX] });
  assert.equal((await goiBm(`may/${mayId}/ung-dung`, tokBm)).body.ds.length, 1);
  // gửi đủ mà thiếu ds ⇒ 400, không xoá sạch
  assert.equal((await goiMay("ung-dung", tok, { du: true, bam: "e".repeat(64) })).status, 400);
  assert.equal((await goiBm(`may/${mayId}/ung-dung`, tokBm)).body.ds.length, 1);
  // thiếu bam ⇒ 400
  assert.equal((await goiMay("ung-dung", tok, { du: true, ds: [] })).status, 400);
});

test("Ba Mẹ đặt Chặn theo định danh thật ⇒ blockedApps của máy có đường dẫn + thư mục + băm; Cho phép / Học tập vào allowedApps; bỏ ⇒ chưa xếp", async () => {
  const { tok, mayId, tokBm, con } = await nha();
  await goiMay("ung-dung", tok, { du: true, bam: "a".repeat(64), ds: [ROBLOX, MINECRAFT, SCRATCH] });
  // app không có trên máy ⇒ 404 (không cho gõ tay định danh)
  assert.equal((await goiBm(`may/${mayId}/ung-dung/dat`, tokBm, { khoa: "exe:c:\\game.exe", trangThai: "chan" })).status, 404);
  assert.equal((await goiBm(`may/${mayId}/ung-dung/dat`, tokBm, { khoa: ROBLOX.khoa, trangThai: "mo_het" })).status, 400);
  const dat = await goiBm(`may/${mayId}/ung-dung/dat`, tokBm, { khoa: ROBLOX.khoa, trangThai: "chan" });
  assert.equal(dat.status, 200);
  assert.equal(dat.body.muc, "robloxplayerbeta.exe");
  assert.equal(dat.body.con, con);                                       // máy riêng của Con ⇒ luật riêng của Con đó
  assert.equal(dat.body.truoc, null);
  // #262: «Chặn» (app cũ) = bỏ khỏi danh sách ⇒ chưa xếp; app ngoài danh sách vốn không mở ở «Theo danh sách»
  await goiBm(`may/${mayId}/ung-dung/dat`, tokBm, { khoa: MINECRAFT.khoa, trangThai: "cho_phep" });
  await goiBm(`may/${mayId}/ung-dung/dat`, tokBm, { khoa: SCRATCH.khoa, trangThai: "hoc" });
  const ds = (await goiBm(`may/${mayId}/ung-dung`, tokBm)).body.ds;
  assert.deepEqual(Object.fromEntries(ds.map((x: any) => [x.muc, x.trangThai])),
    { "robloxplayerbeta.exe": "chua_xep", "microsoft.minecraftuwp": "cho_phep", "scratch 3.exe": "hoc" });
  assert.deepEqual(Object.fromEntries(ds.map((x: any) => [x.muc, x.nhomDs])),
    { "robloxplayerbeta.exe": null, "microsoft.minecraftuwp": "khong_tinh_phut", "scratch 3.exe": "khong_tinh_phut" });
  const db = (await goiMay("dong-bo", tok, {})).body;
  assert.deepEqual(db.windows.blockedApps, [], "không còn luật Chặn");
  // gói Store không đuôi .exe vẫn vào allowedApps (biết là app nhờ danh sách thật); app bị Chặn không vào
  assert.ok(db.windows.allowedApps.includes("microsoft.minecraftuwp"));
  assert.ok(db.windows.allowedApps.includes("scratch 3.exe"));
  assert.ok(!db.windows.allowedApps.includes("robloxplayerbeta.exe"));
  assert.equal(db.danhSachApp.bam, "a".repeat(64));
  // gói Store không lọt vào danh sách web (chính sách trình duyệt) như một tên miền
  assert.ok(![...db.windows.web.chan, ...db.windows.web.cho].includes("microsoft.minecraftuwp"));
  // agent bị sửa gửi «youtube.com» như app không gỡ được luật web của Ba Mẹ
  await goiBm("luat", tokBm, { muc: "youtube.com", loai: "khong_tinh_phut" });
  await goiMay("ung-dung", tok, { du: false, bamTruoc: "a".repeat(64), bam: "c".repeat(64), them: [{ khoa: "x", muc: "youtube.com", ten: "x" }], bo: [] });
  assert.ok((await goiMay("dong-bo", tok, {})).body.windows.web.cho.includes("youtube.com"));
  await goiMay("ung-dung", tok, { du: false, bamTruoc: "c".repeat(64), bam: "a".repeat(64), them: [], bo: ["x"] });
  assert.equal(db.danhSachApp.yeuCau, null);
  // #258: «Mở hết» không chặn gì (kể cả lưới an toàn); về «Theo danh sách» thì chỉ danh sách mở
  assert.equal((await goiBm(`con/${con}/che-do-chan`, tokBm, { cheDo: "mo_het" })).status, 200);
  const mh = (await goiMay("dong-bo", tok, {})).body;
  assert.deepEqual([mh.windows.mode, mh.windows.blockedApps, mh.windows.web.cheDo], ["tu_do", [], "mo"]);
  assert.ok(!mh.windows.web.chan.includes("pornhub.com"), "Mở hết không chặn gì");
  assert.equal((await goiBm(`con/${con}/che-do-chan`, tokBm, { cheDo: "chi_app_duoc_phep" })).status, 200);
  const lai = (await goiMay("dong-bo", tok, {})).body;
  assert.deepEqual([lai.windows.blockedApps, lai.windows.web.cheDo], [[], "chi_cho_phep"]);
  assert.ok(lai.windows.web.cho.includes("youtube.com"));
  // «Cho phép» tính Tiện ích ở thời gian màn hình, «Học tập» tính Học tập
  const luat = [{ child_id: "", muc: "microsoft.minecraftuwp", ten: "Minecraft", loai: "hoc", nhom: "cho_phep" }, { child_id: "", muc: "scratch 3.exe", ten: "Scratch", loai: "hoc", nhom: "khac" }] as any;
  assert.equal(xepMuc("microsoft.minecraftuwp", luat).muc, "tien_ich");
  assert.equal(xepMuc("scratch 3.exe", luat).muc, "hoc");
  // bỏ luật ⇒ về chưa xếp, trả luật cũ để Hoàn tác
  await goiBm(`may/${mayId}/ung-dung/dat`, tokBm, { khoa: ROBLOX.khoa, trangThai: "tinh_phut" });
  const bo = await goiBm(`may/${mayId}/ung-dung/dat`, tokBm, { khoa: ROBLOX.khoa, trangThai: "bo" });
  assert.equal(bo.body.truoc.loai, "giai_tri");
  assert.equal((await goiBm(`may/${mayId}/ung-dung`, tokBm)).body.ds.find((x: any) => x.khoa === ROBLOX.khoa).trangThai, "chua_xep");
  assert.deepEqual((await goiMay("dong-bo", tok, {})).body.windows.blockedApps, []);
});

test("Làm mới: yeuCau đổi trong dong-bo; vai Chỉ xem không đặt được; máy nhà khác không thấy", async () => {
  const { tok, mayId, tokBm, fam } = await nha();
  const lm = await goiBm(`may/${mayId}/ung-dung/lam-moi`, tokBm, {});
  assert.equal(lm.status, 200);
  const db = (await goiMay("dong-bo", tok, {})).body;
  assert.equal(db.danhSachApp.yeuCau, lm.body.yeuCauLuc);
  assert.equal(db.danhSachApp.bam, null);
  const xem = await taoPhien(await taoBaMe(fam, "Bà", "xem"));
  assert.equal((await goiBm(`may/${mayId}/ung-dung`, xem)).status, 200);
  assert.equal((await goiBm(`may/${mayId}/ung-dung/dat`, xem, { khoa: "x", trangThai: "chan" })).status, 403);
  const khac = await nha();
  assert.equal((await goiBm(`may/${mayId}/ung-dung`, khac.tokBm)).status, 404);
});

test("Mac: bundle id + Team ID; luật Chặn cả nhà không có trong danh sách ⇒ chỉ muc; Android: gói lạ (ru.*) vẫn là app trong chinhSach.ungDung.chan", async () => {
  const mac = await nha("mac");
  const TELE = { khoa: "ru.keepcoder.Telegram", muc: "ru.keepcoder.Telegram", ten: "Telegram", nguon: "applications", teamId: "6n38vwS5bx", nhaPhatHanh: "Developer ID Application: Telegram FZ-LLC", duongDan: "/Applications/Telegram.app" };
  assert.equal((await goiMay("ung-dung", mac.tok, { du: true, bam: "e".repeat(64), ds: [TELE] })).status, 200);
  // #262: không còn luật Chặn ⇒ blockedApps luôn []; app trong danh sách (Không tính phút) vào allowedApps theo bundle id
  await goiBm(`may/${mac.mayId}/ung-dung/dat`, mac.tokBm, { khoa: "ru.keepcoder.telegram", trangThai: "khong_tinh_phut" });
  await goiBm("luat", mac.tokBm, { muc: "com.roblox.RobloxPlayer", loai: "chan" });       // (cũ) = bỏ khỏi danh sách
  const w = (await goiMay("dong-bo", mac.tok, {})).body.windows;
  assert.deepEqual(w.blockedApps, []);
  assert.ok(w.allowedApps.map((x: string) => x.toLowerCase()).includes("ru.keepcoder.telegram"));
  const an = await nha("android");
  await goiMay("ung-dung", an.tok, { du: true, bam: "f".repeat(64), ds: [{ khoa: "ru.ok.android", muc: "ru.ok.android", ten: "OK", nguon: "launcher" }] });
  await goiBm(`may/${an.mayId}/ung-dung/dat`, an.tokBm, { khoa: "ru.ok.android", trangThai: "khong_tinh_phut" });
  const nh = (await goiMay("nhip", an.tok, {})).body;
  assert.deepEqual(nh.chinhSach.ungDung.hoc.filter((x: any) => x.kieu === "app"), [{ muc: "ru.ok.android", kieu: "app" }]);
  assert.deepEqual(nh.chinhSach.ungDung.hoc.filter((x: any) => x.kieu === "web").map((x: any) => x.muc).sort(), ["edu", "edu.vn"], "#1394: trang học tự động");
  assert.deepEqual(nh.chinhSach.ungDung.chan, []);
  assert.equal(nh.danhSachApp.bam, "f".repeat(64));
  // package Android phân biệt hoa thường: giữ đúng com.UCMobile.intl từ máy tới chinhSach (luật vẫn lưu chữ thường)
  await goiMay("ung-dung", an.tok, { du: false, bamTruoc: "f".repeat(64), bam: "9".repeat(64), them: [{ khoa: "com.UCMobile.intl", muc: "com.UCMobile.intl", ten: "UC Browser", nguon: "launcher" }] });
  const ds = (await goiBm(`may/${an.mayId}/ung-dung`, an.tokBm)).body.ds;
  assert.ok(ds.some((x: any) => x.khoa === "com.UCMobile.intl" && x.muc === "com.UCMobile.intl"));
  assert.equal((await goiBm(`may/${an.mayId}/ung-dung/dat`, an.tokBm, { khoa: "com.UCMobile.intl", trangThai: "tinh_phut" })).status, 200);
  assert.equal((await goiBm(`may/${an.mayId}/ung-dung`, an.tokBm)).body.ds.find((x: any) => x.khoa === "com.UCMobile.intl").trangThai, "giai_tri");
  const cs2 = (await goiMay("nhip", an.tok, {})).body.chinhSach.ungDung.giaiTri;
  assert.ok(cs2.some((x: any) => x.muc === "com.UCMobile.intl" && x.kieu === "app"), JSON.stringify(cs2));
});

test("luồng xếp loại cũ: tên thật từ danh sách máy thay tên đoán ở «Chưa xếp»", async () => {
  const { tok, tokBm } = await nha();
  await goiMay("ung-dung", tok, { du: true, bam: "a".repeat(64), ds: [ROBLOX] });
  const { q } = await import("./db.ts");
  const may = (await q<{ id: string; child_id: string }>(`select id, child_id from devices where token_hash is not null order by created_at desc limit 1`))[0];
  await q(`insert into usage(device_id, child_id, ngay, muc, loai, phut) values ($1, $2, to_char(now(), 'YYYY-MM-DD'), 'robloxplayerbeta.exe', 'chua_phan_loai', 12)`, [may.id, may.child_id]);
  const l = (await goiBm("luat?thay=1", tokBm)).body;
  assert.equal(l.chuaXep.find((x: any) => x.muc === "robloxplayerbeta.exe")?.ten, "Roblox Player");
});

test("icon theo băm: gửi đủ không kèm ảnh giữ icon cũ khi iconBam trùng; băm mới không ảnh ⇒ thieuIcon", async () => {
  const { tok, mayId, tokBm } = await nha();
  const png = Buffer.from("png-that-96").toString("base64");
  const { createHash } = await import("node:crypto");
  const bamIcon = createHash("sha256").update(Buffer.from(png, "base64")).digest("hex");
  await goiMay("ung-dung", tok, { du: true, bam: "1".repeat(64), ds: [{ ...SCRATCH, icon: png }] });
  const r = await goiMay("ung-dung", tok, { du: true, bam: "2".repeat(64), ds: [{ ...SCRATCH, iconBam: bamIcon }, { ...NOTEPAD, iconBam: "f".repeat(64) }] });
  assert.deepEqual(r.body.thieuIcon, [NOTEPAD.khoa]);
  const ds = (await goiBm(`may/${mayId}/ung-dung`, tokBm)).body.ds;
  assert.equal(ds.find((x: any) => x.muc === "scratch 3.exe").icon, png);
  await goiMay("ung-dung", tok, { du: false, bamTruoc: "2".repeat(64), bam: "3".repeat(64), them: [{ ...NOTEPAD, icon: png, iconBam: "f".repeat(64) }], bo: [] });
  assert.equal((await goiBm(`may/${mayId}/ung-dung`, tokBm)).body.ds.find((x: any) => x.muc === "notepad.exe").icon, png);
});

test("sachApp: chặn định danh có «/» hoặc «..», team id sai bị bỏ, sha256 phải 64 hex; tên tệp có dấu / CJK hợp lệ", () => {
  assert.equal(am.sachApp({ khoa: "a", muc: "原神.exe", ten: "Genshin" })?.muc, "原神.exe");
  assert.equal(am.sachApp({ khoa: "a", muc: "Ho\u0323c.exe", ten: "H" })?.muc, "học.exe");     // NFD ⇒ NFC
  assert.equal(am.sachApp({ khoa: "a", muc: "Tom's Game.exe", ten: "T" })?.muc, "tom's game.exe");
  assert.equal(am.sachApp({ khoa: "a", muc: "../x.exe", ten: "X" }), null);
  assert.equal(am.sachApp({ khoa: "a", muc: "c:/x.exe", ten: "X" }), null);
  const a = am.sachApp({ khoa: "A", muc: "Game.EXE", ten: " Game ", teamId: "bad id!", sha256: "zz" })!;
  assert.deepEqual([a.khoa, a.muc, a.ten, a.team_id, a.sha256], ["a", "game.exe", "Game", null, null]);
});

test("#508 app Con cài MỚI sau danh sách đầu ⇒ «Cần Ba Mẹ để ý» (app_moi); app có sẵn lúc ghép máy không báo; xếp xong thì hết", async () => {
  const { fam, tok, mayId, tokBm } = await nha();
  const { canDeY } = await import("./can-de-y.ts");
  const { q } = await import("./db.ts");
  // danh sách đầu (lúc ghép máy): Roblox + Minecraft — Ba Mẹ chưa xếp nhưng KHÔNG phải «app mới cài»
  await goiMay("ung-dung", tok, { du: true, bam: "a".repeat(64), ds: [ROBLOX, MINECRAFT] });
  assert.equal((await canDeY(fam)).ds.filter((x) => x.loai === "app_moi").length, 0, "app có sẵn lúc ghép máy không báo");
  // lùi mốc danh sách đầu (lần gửi sau cách ≥ 2 phút) rồi Con cài thêm một game (#1394: app học có sẵn tự xếp nên không báo — test riêng tu-dong-hoc-1394)
  await q(`update devices set app_dau_luc = now() - interval '2 hours' where id = $1`, [mayId]);
  await q(`update app_may set dau_luc = now() - interval '2 hours' where device_id = $1`, [mayId]);
  const r = await goiMay("ung-dung", tok, { du: false, bamTruoc: "a".repeat(64), bam: "b".repeat(64), them: [GAME], bo: [] });
  assert.equal(r.status, 200);
  const moi = (await canDeY(fam)).ds.filter((x) => x.loai === "app_moi");
  assert.equal(moi.length, 1);
  assert.match(moi[0].tieu, /Phi cài 1 app mới/);
  assert.match(moi[0].phu, /Geometry Dash/);
  assert.equal(moi[0].so, 1);
  assert.equal(moi[0].den, `/ung-dung/${mayId}?loc=moi`);   // #1526: đúng danh sách app mới của máy
  assert.equal((await canDeY(fam)).soChuong, (await canDeY(fam)).ds.length, "số chuông = số mục, gồm app_moi");
  // Ba Mẹ xếp game vào «Không tính phút» ⇒ hết báo
  const dat = await goiBm(`may/${mayId}/ung-dung/dat`, tokBm, { khoa: GAME.khoa, trangThai: "khong_tinh_phut" });
  assert.equal(dat.status, 200);
  assert.equal((await canDeY(fam)).ds.filter((x) => x.loai === "app_moi").length, 0, "đã xếp ⇒ không còn báo");
});

test("#508 danh sách đầu RỖNG không đặt mốc «danh sách đầu»", async () => {
  const { tok, mayId } = await nha();
  const { q } = await import("./db.ts");
  await goiMay("ung-dung", tok, { du: true, bam: "a".repeat(64), ds: [] });
  assert.equal((await q<{ d: Date | null }>(`select app_dau_luc as d from devices where id = $1`, [mayId]))[0].d, null);
  await goiMay("ung-dung", tok, { du: true, bam: "b".repeat(64), ds: [ROBLOX, MINECRAFT] });
  assert.notEqual((await q<{ d: Date | null }>(`select app_dau_luc as d from devices where id = $1`, [mayId]))[0].d, null);
});

// #525: công cụ hệ thống / trình điều khiển / thành phần Windows không hiện ở «Thêm app», không thành app mới, không thành lời xin
const HE_THONG = [
  { khoa: "exe:c:\\windows\\system32\\cmd.exe", muc: "cmd.exe", ten: "Command Prompt", nguon: "start" },
  { khoa: "exe:c:\\program files\\git\\git-bash.exe", muc: "git-bash.exe", ten: "Git Bash", nguon: "start" },
  { khoa: "exe:c:\\windows\\system32\\charmap.exe", muc: "charmap.exe", ten: "Character Map", nguon: "start" },
  { khoa: "exe:c:\\program files\\codec tweak tool\\tweaktool.exe", muc: "tweaktool.exe", ten: "Codec Tweak Tool", nguon: "registry" },
  { khoa: "exe:c:\\program files\\lav filters\\lavaudio.exe", muc: "lavaudio.exe", ten: "LAV Audio Decoder", nguon: "registry" },
  { khoa: "exe:c:\\program files\\intel\\irst.exe", muc: "irst.exe", ten: "Intel Rapid Storage Technology", nguon: "registry" },
  { khoa: "exe:c:\\windows\\gamebar.exe", muc: "gamebar.exe", ten: "Xbox Game Bar", nguon: "start" },
];

test("#525 app hệ thống trả he_thong; app thật (Minecraft, Roblox, Scratch) vẫn chua_xep; không thành «app mới»", async () => {
  const { fam, tok, mayId, tokBm } = await nha();
  const { canDeY } = await import("./can-de-y.ts");
  const { q } = await import("./db.ts");
  await goiMay("ung-dung", tok, { du: true, bam: "a".repeat(64), ds: [ROBLOX, MINECRAFT] });
  await q(`update devices set app_dau_luc = now() - interval '2 hours' where id = $1`, [mayId]);
  await q(`update app_may set dau_luc = now() - interval '2 hours' where device_id = $1`, [mayId]);
  const r = await goiMay("ung-dung", tok, { du: false, bamTruoc: "a".repeat(64), bam: "b".repeat(64), them: HE_THONG, bo: [] });
  assert.equal(r.status, 200);
  const ds = (await goiBm(`may/${mayId}/ung-dung`, tokBm)).body.ds as { ten: string; trangThai: string }[];
  for (const a of HE_THONG) assert.equal(ds.find((x) => x.ten === a.ten)?.trangThai, "he_thong", a.ten);
  assert.equal(ds.find((x) => x.ten === "Minecraft")?.trangThai, "chua_xep");
  assert.equal(ds.find((x) => x.ten === "Roblox Player")?.trangThai, "chua_xep");
  assert.equal((await canDeY(fam)).ds.filter((x) => x.loai === "app_moi").length, 0, "công cụ hệ thống không thành «app mới cài»");
});

test("#525 lời xin «Storedesktopextension» không được tạo; lời xin app thật vẫn tạo", async () => {
  const { fam, con } = await nha();
  const yc = await import("./yeu-cau.ts");
  const bo = await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "Storedesktopextension", theoTen: true });
  assert.equal(bo.id, "");
  const bo2 = await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "storedesktopextension.exe", tenApp: "Windows Store Desktop Extension" });
  assert.equal(bo2.id, "");
  const that = await yc.guiYeuCau(con, null, { loai: "cai_app", giaTri: "Minecraft", theoTen: true });
  assert.ok(that.id);
  const cho = await yc.dsChoYc(fam);
  assert.deepEqual(cho.map((x) => x.gia_tri), ["Minecraft"]);
});

test("#560: ?gon=1 bỏ icon khỏi danh sách (chỉ iconBam); icon tải riêng theo băm, cache bất biến + 304", async () => {
  const { fam, tok, mayId, tokBm } = await nha();
  const png = Buffer.alloc(20_000, 7).toString("base64");
  const ds = Array.from({ length: 120 }, (_, i) => ({ khoa: `exe:c:\\a${i}.exe`, muc: `a${i}.exe`, ten: `App ${i}`, nguon: "start", icon: Buffer.alloc(20_000, i + 1).toString("base64") }));
  assert.equal((await goiMay("ung-dung", tok, { du: true, bam: "a".repeat(64), ds })).status, 200);
  const day = (await goiBm(`may/${mayId}/ung-dung`, tokBm)).body;
  const gon = (await goiBm(`may/${mayId}/ung-dung?gon=1`, tokBm)).body;
  assert.ok(day.ds.every((x: any) => x.icon && x.iconBam));
  assert.ok(gon.ds.every((x: any) => !("icon" in x) && /^[0-9a-f]{64}$/.test(x.iconBam)));
  assert.ok(JSON.stringify(gon).length < 60_000 && JSON.stringify(day).length > 1_000_000);
  const lay = (bam: string, h: Record<string, string> = {}, may = mayId) => xuLyM(new Request(`http://app.test/api/m/may/${may}/icon/${bam}`,
    { headers: { authorization: `Bearer ${tokBm}`, ...h } }), ["may", may, "icon", bam]);
  const r = await lay(gon.ds[0].iconBam);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("content-type"), "image/png");
  assert.match(r.headers.get("cache-control")!, /immutable/);
  assert.equal(Buffer.from(await r.arrayBuffer()).toString("base64"), day.ds[0].icon);
  assert.equal((await lay(gon.ds[0].iconBam, { "if-none-match": `"${gon.ds[0].iconBam}"` })).status, 304);
  assert.equal((await lay("f".repeat(64))).status, 404);
  const khac = await nha();
  assert.equal((await lay(gon.ds[0].iconBam, {}, khac.mayId)).status, 404);   // máy nhà khác ⇒ không đọc được
  void fam;
});
