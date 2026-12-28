// Giám sát + lọc web: agent gửi tổng theo (ngày, tên miền) ⇒ thống kê cho Ba Mẹ; cho phép / chặn từng trang; dịch sang `windows.web` cho agent.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const web = await import("./web.ts");
const { xuLyMay } = await import("./api-may.ts");
const { xuLyM } = await import("./api-m.ts");
const { taoPhien } = await import("./auth.ts");
const { chinhSachWindows } = await import("./agent-windows.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");
const { gioDiaPhuong } = await import("./gio.ts");
const { q } = await import("./db.ts");
const { luonChoiDuoc } = await import("./test-fixtures/nha.ts");

const HOM = gioDiaPhuong(new Date(), "Asia/Ho_Chi_Minh").ngay;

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
async function nha() {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Phi" });
  const ghep = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Laptop của Phi");
  return { fam, con, tok: ghep.token, mayId: ghep.deviceId, tokBm: await taoPhien(bm) };
}

test("tên miền sạch: bỏ www, chữ thường, từ chối IP / localhost / chuỗi lạ", () => {
  assert.equal(web.tenMienSach("WWW.GameK.vn"), "gamek.vn");
  assert.equal(web.tenMienSach("https://m.youtube.com/watch?v=1"), "m.youtube.com");
  for (const x of ["localhost", "192.168.1.1", "", "a b.com", "http://", "x"]) assert.equal(web.tenMienSach(x), null, x);
  // #964: địa chỉ mạng nội bộ (modem, máy in, máy trong nhà) không phải trang web
  for (const x of ["router.local", "nas.lan", "modem.home", "printer.internal", "app.localhost", "1.168.192.in-addr.arpa", "10.0.0.1"]) assert.equal(web.tenMienSach(x), null, x);
  assert.equal(web.tenMienSach("vuihoc.vn"), "vuihoc.vn");
});

test("agent gửi lịch sử web: lưu tổng theo ngày, gửi lại không cộng đôi, bỏ dòng sai / ngày quá cũ", async () => {
  const { tok, con, tokBm } = await nha();
  const ds = [{ ngay: HOM, tenMien: "gamek.vn", soLan: 5, giay: 600, lanCuoi: new Date().toISOString() },
    { ngay: HOM, tenMien: "youtube.com", soLan: 2, giay: 1200 },
    { ngay: HOM, tenMien: "192.168.0.1", soLan: 1, giay: 10 },
    { ngay: "2020-01-01", tenMien: "cu.com", soLan: 1, giay: 10 }, { ngay: "sai", tenMien: "x.com" }];
  assert.deepEqual((await goiMay("web/lich-su", tok, { ds })).body, { nhan: 2 });
  await goiMay("web/lich-su", tok, { ds });                                               // gửi lại y hệt
  await goiMay("web/lich-su", tok, { ds: [{ ngay: HOM, tenMien: "gamek.vn", soLan: 4, giay: 300 }] });   // số nhỏ hơn không đè
  const tk = (await goiBm(`con/${con}/web`, tokBm)).body;
  assert.equal(tk.top.length, 2);
  assert.deepEqual(tk.top.map((x: any) => [x.tenMien, x.giay, x.soLan]), [["youtube.com", 1200, 2], ["gamek.vn", 600, 5]]);
  assert.equal(tk.homNay.giay, 1800);
  assert.equal(tk.theoNgay.length, 7);
  assert.equal(tk.theoNgay.at(-1).ngay, HOM);
  assert.equal(tk.top[0].trangThai, "chua_xep");
  assert.equal(tk.cheDoWeb, "chi_cho_phep", "Con mới «Chặn app & web» (L4) ⇒ web chỉ cho phép");
  assert.equal(tk.mayLoc.length, 1);
});

test("Ba Mẹ cho phép / chặn / mặc định từng trang; thống kê phản ánh trạng thái; gia đình khác không đọc được", async () => {
  const { tok, con, tokBm } = await nha();
  await goiMay("web/lich-su", tok, { ds: [{ ngay: HOM, tenMien: "gamek.vn", soLan: 1, giay: 60 }, { ngay: HOM, tenMien: "scratch.mit.edu", soLan: 1, giay: 30 }] });
  assert.equal((await goiBm(`con/${con}/web/trang`, tokBm, { muc: "https://www.gamek.vn/", trangThai: "chan" })).status, 200);
  await goiBm(`con/${con}/web/trang`, tokBm, { muc: "scratch.mit.edu", trangThai: "cho_phep" });
  let tk = (await goiBm(`con/${con}/web`, tokBm)).body;
  // #262: «Chặn» (cũ) = bỏ khỏi danh sách ⇒ chưa xếp; Cho phép = Không tính phút
  const tt = Object.fromEntries(tk.top.map((x: any) => [x.tenMien, [x.trangThai, x.nhom]]));
  assert.deepEqual(tt, { "gamek.vn": ["chua_xep", null], "scratch.mit.edu": ["cho_phep", "khong_tinh_phut"] });
  // #1394: «edu» / «edu.vn» tự động «Không tính phút» (dòng ảo cả nhà) luôn có trong danh sách
  assert.deepEqual(tk.luat.map((x: any) => [x.tenMien, x.trangThai]), [["edu", "cho_phep"], ["edu.vn", "cho_phep"], ["scratch.mit.edu", "cho_phep"]]);
  assert.equal((await goiBm(`con/${con}/web/trang`, tokBm, { muc: "gamek.vn", nhom: "tinh_phut" })).body.nhom, "tinh_phut");
  await goiBm(`con/${con}/web/trang`, tokBm, { muc: "gamek.vn", trangThai: "mac_dinh" });
  tk = (await goiBm(`con/${con}/web`, tokBm)).body;
  assert.equal(tk.top.find((x: any) => x.tenMien === "gamek.vn").trangThai, "chua_xep");
  assert.equal((await goiBm(`con/${con}/web/trang`, tokBm, { muc: "khong hop le", trangThai: "chan" })).status, 400);
  assert.equal((await goiBm(`con/${con}/web/trang`, tokBm, { muc: "zoom.us", nhom: "tinh_phut" })).status, 409, "Allowlist hệ thống luôn mở, không xếp được");
  const lạ = await nha();
  assert.equal((await goiBm(`con/${con}/web`, lạ.tokBm)).status, 404);
});

test("dong-bo trả windows.web: chặn gamek.vn ⇒ nằm trong chan; giải trí chỉ mở khi còn quỹ / có phiên / đang mở; chỉ-cho-phép bật bằng web_chi_cho_phep", async () => {
  const { tok, con, tokBm } = await nha();
  await goiBm(`con/${con}/cau-hinh`, tokBm, { quy_ngay_thuong: 0, quy_cuoi_tuan: 0 });     // hết quỹ ⇒ trang Giải trí bị chặn
  await goiBm(`con/${con}/web/trang`, tokBm, { muc: "gamek.vn", trangThai: "chan" });          // (cũ) = không có trong danh sách
  await goiBm(`con/${con}/web/trang`, tokBm, { muc: "khanacademy.org", trangThai: "cho_phep" });
  await goiBm("luat", tokBm, { con, muc: "youtube.com", loai: "giai_tri", nhom: "video_ngan" });
  const db = (await goiMay("dong-bo", tok, {})).body;
  // L4: Con mới «Chặn app & web» ⇒ web chỉ cho phép; web luôn chặn (người lớn / cờ bạc / bạo lực) có trong chan ở mọi chế độ
  assert.equal(db.windows.web.cheDo, "chi_cho_phep");
  assert.equal(db.cheDoChan, "chi_app_duoc_phep");
  assert.deepEqual(db.windows.web.chan, ["youtube.com"], "Theo danh sách: gamek.vn ngoài danh sách đã bị chặn bởi chi_cho_phep");
  assert.ok(!db.windows.web.cho.includes("gamek.vn"));
  assert.ok(!db.windows.web.chan.includes("xnxx.com"), "không còn lưới web cấm cứng");
  assert.ok(db.windows.web.cho.includes("khanacademy.org") && db.windows.web.cho.includes("classroom.google.com"));
  assert.ok(!db.windows.web.cho.includes("explorer.exe"), "chỉ tên miền, không .exe");
  // phiên điểm đang chạy cho youtube.com ⇒ youtube.com chuyển sang danh sách mở
  const co = chinhSachWindows({ ...db, phien: { id: "p", muc: "youtube.com", conPhut: 10 } });
  assert.deepEqual(co.web.chan, []);
  assert.ok(co.web.cho.includes("youtube.com"));
  assert.equal(co.web.choKhiMo, undefined, "mở nhờ phiên điểm ⇒ không phải choKhiMo");
  // 05/11: còn quỹ (ngoài giờ ngủ) ⇒ trang Giải trí mở, không cần phiên
  const quy = chinhSachWindows({ ...db, serverTime: "2026-10-22T03:00:00.000Z", quy: { ...db.quy, conPhut: 20, dangNgu: false, dangHoc: false } });
  assert.ok(quy.web.cho.includes("youtube.com") && !quy.web.chan.includes("youtube.com"));
  // đang «mở» có hạn ⇒ youtube.com mở nhờ cửa sổ ⇒ có trong choKhiMo (agent chặn lại khi hết hạn lúc mất mạng)
  // giờ cố định 10:00 (VN): ngoài giờ ngủ thì «mở» mới có hiệu lực — không phụ thuộc lúc chạy test
  const trua = "2026-10-22T03:00:00.000Z";
  const mo = chinhSachWindows({ ...db, serverTime: trua }, undefined, undefined, { moDen: new Date(new Date(trua).getTime() + 30 * 60000) });
  assert.ok(mo.web.cho.includes("youtube.com"));
  // tên miền đi kèm của youtube.com (googlevideo, ytimg…) cũng chỉ mở theo cửa sổ có hạn
  assert.ok(mo.web.choKhiMo?.includes("youtube.com") && mo.web.choKhiMo.includes("googlevideo.com") && mo.web.choKhiMo.includes("ytimg.com"));
  assert.equal((await goiBm(`con/${con}/web`, tokBm)).body.cheDoWeb, "chi_cho_phep");
  // Ba Mẹ chọn «Mở hết» ⇒ web mở (chỉ chặn trang Ba Mẹ chặn + web luôn chặn), trang Giải trí mở
  assert.equal((await goiBm(`con/${con}/che-do-chan`, tokBm, { cheDo: "mo_het" })).status, 200);
  await luonChoiDuoc(con);                                           // route dùng đồng hồ thật — tránh giờ ngủ
  const mh = (await goiMay("dong-bo", tok, {})).body;
  assert.equal(mh.windows.web.cheDo, "mo");
  assert.equal(mh.windows.mode, "tu_do");
  // Nghi 07/11: «Mở hết» = dùng như bình thường — hết quỹ (đặt 0 ở đầu test) cũng KHÔNG chặn trang Giải trí.
  // Nghi 11/11: trang Ba Mẹ từng «Chặn» (gamek.vn) cũng mở — chỉ còn web luôn chặn
  assert.deepEqual(mh.windows.web.chan, [], "«Mở hết» hết quỹ vẫn xem youtube.com, trang Ba Mẹ từng chặn cũng mở");
  assert.ok(!mh.windows.web.chan.includes("xnxx.com"), "#258: Mở hết không chặn gì");
  assert.deepEqual([mh.windows.appTinhGio, mh.windows.quyConPhut, mh.quy], [undefined, undefined, null], "«Mở hết»: không quỹ giờ");
  // giờ ngủ + giờ học đang diễn ra cũng không chặn ở «Mở hết»
  const caNgay = { tu: "00:00", den: "23:59" };
  await q(`update children set lich = lich || $2::jsonb where id = $1`, [con, JSON.stringify({ ngu: caNgay, hoc: { ...caNgay, thu: [0, 1, 2, 3, 4, 5, 6] } })]);
  const dem = (await goiMay("dong-bo", tok, {})).body;
  assert.deepEqual([dem.windows.mode, dem.windows.locked, dem.windows.dangGioHoc, dem.windows.gioHoc], ["tu_do", false, undefined, null]);
  assert.deepEqual(dem.windows.web.chan, []);
  // «Khoá ngay» của Ba Mẹ vẫn khoá
  assert.equal((await goiBm(`con/${con}/khoa`, tokBm, {})).status, 200);
  assert.equal((await goiMay("dong-bo", tok, {})).body.windows.mode, "khoa");
  await goiBm(`con/${con}/khoa`, tokBm, { khoa: false });
  await luonChoiDuoc(con);
  assert.equal((await goiBm(`con/${con}/web`, tokBm)).body.cheDoWeb, "mo");
  // về «Theo danh sách» ⇒ web chỉ cho phép, gamek.vn (ngoài danh sách) không mở; danh sách «tạm nghỉ» dùng tiếp
  assert.equal((await goiBm(`con/${con}/che-do-chan`, tokBm, { cheDo: "chi_app_duoc_phep" })).status, 200);
  const lai = (await goiMay("dong-bo", tok, {})).body.windows.web;
  assert.ok(lai.cheDo === "chi_cho_phep" && !lai.cho.includes("gamek.vn") && lai.cho.includes("khanacademy.org"));
  // #262: Con cũ (che_do_chan null — trước khi chuyển dữ liệu) ⇒ Theo danh sách, không còn theo tham số web_chi_cho_phep
  await q(`update children set che_do_chan = null where id = $1`, [con]);
  assert.equal((await goiMay("dong-bo", tok, {})).body.windows.web.cheDo, "chi_cho_phep");
  assert.equal((await goiBm(`con/${con}/web`, tokBm)).body.cheDoWeb, "chi_cho_phep");
});

test("Chặn app & web + cho youtube.com ⇒ kèm tên miền video/ảnh (googlevideo, ytimg…); Ba Mẹ chặn đích danh thì không kèm", () => {
  const luat = (muc: string, loai: string) => ({ muc, loai }) as never;
  const p = { luat: [luat("youtube.com", "hoc"), luat("gstatic.com", "chan")], allowlistHeThong: ["classroom.google.com", "explorer.exe"], phien: null, webChiChoPhep: true } as never;
  const w = web.chinhSachWebCho(p);
  for (const m of ["youtube.com", "googlevideo.com", "ytimg.com", "ggpht.com", "accounts.google.com", "googleapis.com"]) assert.ok(w.cho.includes(m), m);
  assert.ok(!w.cho.includes("gstatic.com"), "Ba Mẹ chặn gstatic.com ⇒ không tự mở lại");
  assert.ok(!w.cho.includes("google.com"), "không mở cả google.com");
  assert.deepEqual(web.tenMienDiKem(["scratch.mit.edu"]), []);
});

test("#1481 nhà đã thêm Zalo (luật chat.zalo.me) ⇒ mở luôn zalo.me và zadn.vn để tải bộ cài; bỏ Zalo, Chặn hay hết quỹ thì đóng theo", () => {
  const cs = (...luat: { muc: string; loai: string }[]) => web.chinhSachWebCho({ luat, allowlistHeThong: [], phien: null, webChiChoPhep: true } as never);
  const zalo = (loai: string) => ({ muc: "chat.zalo.me", loai });
  assert.deepEqual(web.tenMienDiKem(["chat.zalo.me"]), ["zalo.me", "zadn.vn"]);
  assert.deepEqual(web.tenMienDiKem(["zalo.me"]), ["zadn.vn"], "không lặp mục đã có");
  assert.deepEqual(cs(zalo("hoc")).cho.filter((m) => /zalo|zadn/.test(m)), ["chat.zalo.me", "zadn.vn", "zalo.me"]);
  for (const w of [cs(), cs(zalo("chan")), cs(zalo("giai_tri"))]) assert.ok(!w.cho.some((m) => /zalo|zadn/.test(m)));
  assert.ok(!cs(zalo("hoc"), { muc: "zadn.vn", loai: "chan" }).cho.includes("zadn.vn"), "Ba Mẹ chặn đích danh thì không tự mở");
  assert.ok(!cs({ muc: "khongzalo.me", loai: "hoc" }).cho.includes("zalo.me"));
  for (const muc of ["id.zalo.me", "oa.zalo.me"]) {
    assert.ok(!web.tenMienDiKem([muc]).includes("zalo.me"), `${muc} không mở cả zalo.me`);
    assert.ok(!cs({ muc, loai: "hoc" }).cho.some((m) => m === "zalo.me" || m === "chat.zalo.me"), muc);
  }
});

test("#1329 thêm tiktok.com ⇒ mọi đường dẫn trong trang mở được: kèm tên miền video/ảnh; tên miền con (m.tiktok.com) cũng kèm", () => {
  const luat = (muc: string, loai: string) => ({ muc, loai }) as never;
  const w = web.chinhSachWebCho({ luat: [luat("tiktok.com", "hoc"), luat("roblox.com", "hoc")], allowlistHeThong: [], phien: null, webChiChoPhep: true } as never);
  for (const m of ["tiktok.com", "tiktokcdn.com", "tiktokv.com", "ttwstatic.com", "ibyteimg.com", "roblox.com", "rbxcdn.com"]) assert.ok(w.cho.includes(m), m);
  assert.ok(web.tenMienDiKem(["m.tiktok.com"]).includes("tiktokcdn.com"));
  // trang Trừ sao hết quỹ (bị chặn) thì không kèm gì
  const chan = web.chinhSachWebCho({ luat: [luat("tiktok.com", "giai_tri")], allowlistHeThong: [], phien: null, webChiChoPhep: true } as never);
  assert.ok(chan.chan.includes("tiktok.com") && !chan.cho.includes("tiktokcdn.com"));
});

// #563: đồng hồ cố định (không dùng giờ thật)
const T563 = new Date("2026-10-21T03:00:00Z"), HOM563 = "2026-10-21";

test("#563: lịch sử web 300 tên miền = MỘT câu upsert (không còn một câu mỗi dòng); dòng trùng trong lô gộp theo luật lớn nhất / sớm nhất", async () => {
  const { mayId } = await nha();
  const may = (await q<{ id: string; family_id: string }>(`select * from devices where id = $1`, [mayId]))[0] as never;
  const ds = Array.from({ length: 300 }, (_, i) => ({ ngay: HOM563, tenMien: `trang${i}.vn`, soLan: 1, giay: 10 }));
  const cau: string[] = [];
  (globalThis as any).__aiigDemCau = cau;
  try { assert.deepEqual(await web.nhanLichSuWeb(may, null, ds, T563), { nhan: 300 }); } finally { delete (globalThis as any).__aiigDemCau; }
  assert.equal(cau.filter((s) => /insert into web_nhat_ky/.test(s)).length, 1, cau.join("\n"));
  assert.equal(cau.length, 2, `tz gia đình + upsert — thực tế:\n${cau.join("\n")}`);
  const t1 = "2026-10-21T01:00:00.000Z", t2 = "2026-10-21T02:00:00.000Z";
  await web.nhanLichSuWeb(may, null, [
    { ngay: HOM563, tenMien: "trung.vn", soLan: 2, giay: 50, lanCuoi: t1, dauLuc: t2 },
    { ngay: HOM563, tenMien: "www.trung.vn", soLan: 7, giay: 20, lanCuoi: t2, dauLuc: t1 },
    { ngay: HOM563, tenMien: "trung.vn", soLan: 1, giay: 90 },
  ], T563);
  const r = (await q<{ so_lan: number; giay: number; lan_cuoi: Date; dau_luc: Date }>(
    `select so_lan, giay, lan_cuoi, dau_luc from web_nhat_ky where device_id = $1 and ten_mien = 'trung.vn'`, [mayId]))[0];
  assert.deepEqual([r.so_lan, r.giay, new Date(r.lan_cuoi).toISOString(), new Date(r.dau_luc).toISOString()], [7, 90, t2, t1]);
});

test("#563: lượt có trang «Tính phút» đọc luật MỘT lần cho cả lô; mốc giờ năm 0000 bị bỏ không làm hỏng lô; dọn quá 90 ngày trong cron", async () => {
  const { fam, con, mayId } = await nha();
  for (let i = 0; i < 5; i++) await q(`insert into app_rules(family_id, child_id, muc, ten, loai, nhom) values ($1, '', $2, $2, 'giai_tri', 'tinh_phut')`, [fam, `choi${i}.vn`]);
  const may = (await q<{ id: string; family_id: string }>(`select * from devices where id = $1`, [mayId]))[0] as never;
  const cau: string[] = [];
  (globalThis as any).__aiigDemCau = cau;
  try {
    await web.nhanLichSuWeb(may, con, Array.from({ length: 5 }, (_, i) => ({ ngay: HOM563, tenMien: `choi${i}.vn`, soLan: 1, giay: 30, lanCuoi: "0000-01-01T00:00:00Z" })), T563);
  } finally { delete (globalThis as any).__aiigDemCau; }
  assert.equal(cau.filter((s) => /from app_rules/.test(s)).length, 1, cau.join("\n"));
  assert.equal((await q(`select 1 from web_nhat_ky where device_id = $1 and ten_mien like 'choi%' and lan_cuoi is null`, [mayId])).length, 5);
  await q(`insert into web_nhat_ky(device_id, child_id, ngay, ten_mien, so_lan, giay) values ($1, $2, '2026-07-22', 'ngay-91.vn', 1, 1),
    ($1, $2, '2026-07-21', 'ngay-92.vn', 1, 1)`, [mayId, con]);
  assert.ok((await web.donWebCu(T563)) >= 1);
  const conLai = (await q<{ ten_mien: string }>(`select ten_mien from web_nhat_ky where device_id = $1`, [mayId])).map((x) => x.ten_mien);
  assert.ok(!conLai.includes("ngay-92.vn") && conLai.includes("ngay-91.vn") && conLai.includes("choi0.vn"), conLai.join(","));
});

test("#750: bí danh tên miền hai chiều + chuẩn hoá đường dẫn con", () => {
  assert.deepEqual(web.tenMienDiKem(["vioedu.vn"]), ["vio.edu.vn"]);
  assert.deepEqual(web.tenMienDiKem(["vio.edu.vn"]), ["vioedu.vn"]);
  assert.deepEqual(web.tenMienDiKem(["vioedu.vn", "vio.edu.vn"]), []);
  assert.deepEqual(web.chuanHoaDuongDan("https://www.youtube.com/kids?x=1"), { mien: "youtube.com", gopVe: { tu: "youtube.com/kids", ve: "youtube.com" } });
  assert.deepEqual(web.tenMienDiKem(["lop.vio.edu.vn"]), []);
  assert.deepEqual(web.chuanHoaDuongDan("https://u:pw@youtube.com:8080/kids"), { mien: "youtube.com", gopVe: { tu: "youtube.com/kids", ve: "youtube.com" } });
  const cc = web.chinhSachWebCho({ luat: [{ muc: "vioedu.vn", loai: "chan" } as never], allowlistHeThong: [], phien: null as never, webChiChoPhep: false });
  assert.ok(cc.chan.includes("vio.edu.vn") && cc.chan.includes("vioedu.vn"));
  assert.deepEqual(web.chuanHoaDuongDan("youtube.com/"), { mien: "youtube.com" });
  assert.deepEqual(web.chuanHoaDuongDan("scratch.mit.edu"), { mien: "scratch.mit.edu" });
  assert.deepEqual(web.chuanHoaDuongDan("khong hop le"), { mien: null });
  const cs = web.chinhSachWebCho({ luat: [{ muc: "vioedu.vn", loai: "hoc" } as never], allowlistHeThong: [], phien: null as never, webChiChoPhep: true });
  assert.ok(cs.cho.includes("vio.edu.vn") && cs.cho.includes("vioedu.vn"));
});
