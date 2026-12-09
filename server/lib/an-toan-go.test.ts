// An toàn & gỡ cài đặt (Thanh 22/10: «khi cần gỡ thì gỡ được, không muốn nó bị dính trong đó»):
//  • chế độ Giám sát / Chặn thật do Ba Mẹ chọn từ xa (POST may/:id/che-do) ⇒ dong-bo.windows.cheDo
//  • «Gỡ máy này» an toàn (POST may/:id/go): máy đã đồng bộ ⇒ lệnh gỡ, chỉ xoá khi agent báo xong; xoá hẳn có điều kiện.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const { taoPhien, bamMatKhau } = await import("./auth.ts");
const { xuLyMay } = await import("./api-may.ts");
const { xuLyM } = await import("./api-m.ts");
const { q } = await import("./db.ts");
const { taoNha, taoBaMe } = await import("./test-fixtures/nha.ts");
const { LENH_GO_TAY_APPLOCKER } = await import("./may-con.ts");
const { readFileSync } = await import("node:fs");

/** Đọc hằng LenhGoTayAppLocker trong agent-win (AnToan.cs): nối các dòng chuỗi "…" + … ; bỏ thoát \" và \\. */
function lenhGoTayTrongAgent(): string {
  const cs = readFileSync(new URL("../../agent-win/src/AiiGrow.Core/AnToan.cs", import.meta.url), "utf8").split("\n");
  const i = cs.findIndex((d) => d.includes("const string LenhGoTayAppLocker"));
  let kq = "";
  for (let j = i + 1; j < cs.length; j++) {
    const m = /^\s*"(.*)"\s*([+;])\s*$/.exec(cs[j]);
    if (!m) break;
    kq += m[1].replace(/\\(["\\])/g, "$1");
    if (m[2] === ";") break;
  }
  return kq;
}

type Kq = { status: number; body: any };
async function goi(f: typeof xuLyMay, goc: string, duong: string, o: { tok?: string; body?: unknown; hdr?: Record<string, string> } = {}): Promise<Kq> {
  const req = new Request(`http://app.test/api/${goc}/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}), ...(o.hdr ?? {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await f(req, duong.split("/"));
  return { status: r.status, body: await r.json() };
}
const dv = (d: string, o?: { tok?: string; body?: unknown; hdr?: Record<string, string> }) => goi(xuLyMay, "device", d, o);
const m = (d: string, o?: { tok?: string; body?: unknown }) => goi(xuLyM, "m", d, o);

async function nha(ten = "Lan") {
  const { fam, bm } = await taoNha(ten);
  await q(`update parents set pass_hash = $2 where id = $1`, [bm, await bamMatKhau("matkhau123")]);
  const con = await g.taoCon(fam, { ten: "Ken" });
  return { fam, bm, con, bmTok: await taoPhien(bm) };
}
const ghep = async (fam: string, con: string, ten = "PC của Ken") => g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", ten);
/** Máy ghép TRƯỚC 25/10 (trước khi máy mới vào thẳng Chặn thật): cột còn mặc định — Ba Mẹ chưa chọn chế độ. */
const mayCu = (id: string) => q(`update devices set che_do = 'giam-sat', che_do_ba_me = false where id = $1`, [id]);

test("chế độ (thiết kế 05/11): máy luôn chặn thật — máy cũ chưa chọn / đã để giám sát cũng nhận «chan»; chỉ còn đặt được «chan»; Người trông giúp và nhà khác bị chặn", async () => {
  const { fam, con, bmTok } = await nha();
  const may = await ghep(fam, con);
  await mayCu(may.deviceId);
  // máy ghép trước, Ba Mẹ chưa chọn ⇒ vẫn nhận «chan» (bỏ «Giám sát / Chặn thật» khỏi màn Ba Mẹ)
  assert.equal((await dv("dong-bo", { tok: may.token, body: {} })).body.windows.cheDo, "chan");

  const xem = await taoPhien(await taoBaMe(fam, "Bà", "trong_giup"));
  const r403 = await m(`may/${may.deviceId}/che-do`, { tok: xem, body: { cheDo: "chan" } });
  assert.deepEqual([r403.status, r403.body.error], [403, "chi_xem"]);
  const khac = await nha("Mai");
  assert.equal((await m(`may/${may.deviceId}/che-do`, { tok: khac.bmTok, body: { cheDo: "chan" } })).status, 404);
  assert.equal((await m(`may/${may.deviceId}/che-do`, { tok: bmTok, body: { cheDo: "tat" } })).body.error, "che_do_sai");
  const gs = await m(`may/${may.deviceId}/che-do`, { tok: bmTok, body: { cheDo: "giam-sat" } });
  assert.deepEqual([gs.status, gs.body.error], [409, "che_do_bo"]);

  const ba = await taoPhien(await taoBaMe(fam, "Ba", "ba_me"));
  assert.deepEqual((await m(`may/${may.deviceId}/che-do`, { tok: ba, body: { cheDo: "chan" } })).body, { cheDo: "chan", doi: true });
  assert.equal((await dv("dong-bo", { tok: may.token, body: {} })).body.windows.cheDo, "chan");
  assert.deepEqual((await m(`may/${may.deviceId}/che-do`, { tok: bmTok, body: { cheDo: "chan" } })).body, { cheDo: "chan", doi: false });
  // máy Ba Mẹ từng để «Giám sát» (dữ liệu cũ) ⇒ vẫn gửi «chan»
  await q(`update devices set che_do = 'giam-sat', che_do_ba_me = true where id = $1`, [may.deviceId]);
  assert.equal((await dv("dong-bo", { tok: may.token, body: {} })).body.windows.cheDo, "chan");
  assert.equal((await q(`select 1 from events where family_id = $1 and loai = 'doi_che_do'`, [fam])).length, 1);
  assert.equal((await q(`select 1 from alerts where family_id = $1 and loai = 'doi_che_do'`, [khac.fam])).length, 0);
});

test("gỡ máy này: chỉ Ba Mẹ + mật khẩu; máy đã đồng bộ ⇒ lệnh gỡ, KHÔNG xoá tới khi agent báo xong; đang gỡ ⇒ policy ép giám sát", async () => {
  const { fam, con, bmTok } = await nha();
  const may = await ghep(fam, con);
  await dv("dong-bo", { tok: may.token, body: {} });
  await m(`may/${may.deviceId}/che-do`, { tok: bmTok, body: { cheDo: "chan" } });

  { const r = await m(`may/${may.deviceId}/go`, { tok: bmTok, body: { matKhau: "sai" } }); assert.equal(r.body.error, "sai_mat_khau"); assert.match(r.body.message, /nhận mã gửi tới/); }
  // L6: Người trông giúp không gỡ được (chặn ở cổng quyền); Ba Mẹ khác (không phải người tạo nhà) gỡ được — xem dưới
  const tg = await taoBaMe(fam, "Bà", "trong_giup");
  await q(`update parents set pass_hash = $2 where id = $1`, [tg, await bamMatKhau("matkhau123")]);
  assert.equal((await m(`may/${may.deviceId}/go`, { tok: await taoPhien(tg), body: { matKhau: "matkhau123" } })).body.error, "chi_xem");
  const khac = await nha("Mai");
  assert.equal((await m(`may/${may.deviceId}/go`, { tok: khac.bmTok, body: { matKhau: "matkhau123" } })).status, 404);

  const r = (await m(`may/${may.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } })).body;
  assert.equal(r.trangThai, "dang_go");
  assert.equal(r.lapLai, false);
  assert.equal((await q(`select 1 from devices where id = $1`, [may.deviceId])).length, 1, "chưa xoá khi agent chưa báo xong");
  const tt = (await m(`may/${may.deviceId}/tuan-thu`, { tok: bmTok })).body;
  assert.equal(tt.dangGo.lenhId, r.id);
  assert.equal(tt.daDongBo, true);
  assert.equal(tt.coTheXoaHan, false);
  // bấm lại ⇒ cùng một lệnh
  assert.equal((await m(`may/${may.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } })).body.id, r.id);
  // máy còn liên lạc ⇒ không xoá hẳn được
  assert.equal((await m(`may/${may.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123", xoaHan: true } })).body.error, "chua_duoc_xoa_han");

  const p = (await dv("dong-bo", { tok: may.token, body: {} })).body;
  assert.deepEqual(p.lenh, [{ id: r.id, loai: "go" }]);
  assert.equal(p.windows.cheDo, "giam-sat", "đang gỡ ⇒ ép giám sát dù Ba Mẹ đã chọn chặn");

  assert.deepEqual((await dv(`lenh/${r.id}/xong`, { tok: may.token, body: {} })).body, { ok: true, lapLai: false });
  assert.equal((await q(`select 1 from devices where id = $1`, [may.deviceId])).length, 0, "agent báo xong ⇒ xoá máy");
  assert.equal((await dv("dong-bo", { tok: may.token, body: {} })).status, 401);
});

test("xoá hẳn: máy chưa đồng bộ lần nào ⇒ cần xoaHan; đang gỡ > 7 ngày không liên lạc ⇒ được xoá hẳn, lệnh chờ huỷ", async () => {
  const { fam, con, bmTok } = await nha();
  // (a) ghép xong nhưng agent chưa từng dong-bo / nhịp
  const moi = await ghep(fam, con, "PC mới");
  const c = await m(`may/${moi.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } });
  assert.deepEqual([c.status, c.body.error], [409, "can_xoa_han"]);
  const tt0 = (await m(`may/${moi.deviceId}/tuan-thu`, { tok: bmTok })).body;
  assert.deepEqual([tt0.daDongBo, tt0.coTheXoaHan, tt0.dangGo], [false, true, null]);
  assert.equal((await m(`may/${moi.deviceId}/go`, { tok: bmTok, body: { matKhau: "sai", xoaHan: true } })).body.error, "sai_mat_khau");
  const x = (await m(`may/${moi.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123", xoaHan: true } })).body;
  assert.deepEqual(x, { trangThai: "da_xoa", canGoTaiMay: false });
  assert.equal((await q(`select 1 from devices where id = $1`, [moi.deviceId])).length, 0);

  // (b) đã đồng bộ, có lệnh gỡ, rồi im lặng > 7 ngày
  const cu = await ghep(fam, con, "PC cũ");
  await dv("nhip", { tok: cu.token, body: { phienBan: "1.4.0", appQuanLyBat: true } });
  const l = (await m(`may/${cu.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } })).body;
  assert.equal(l.trangThai, "dang_go");
  await q(`update lenh_may set created_at = now() - interval '8 days' where id = $1`, [l.id]);
  await q(`update devices set last_seen = now() - interval '8 days' where id = $1`, [cu.deviceId]);
  assert.equal((await m(`may/${cu.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123", xoaHan: true } })).body.error, "chua_duoc_xoa_han",
    "nhịp gần đây vẫn tính là còn liên lạc");
  await q(`update tuan_thu_may set nhip_cuoi = now() - interval '8 days' where device_id = $1`, [cu.deviceId]);
  assert.equal((await m(`may/${cu.deviceId}/tuan-thu`, { tok: bmTok })).body.coTheXoaHan, true);
  const x2 = (await m(`may/${cu.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123", xoaHan: true } })).body;
  assert.deepEqual(x2, { trangThai: "da_xoa", canGoTaiMay: true });
  assert.equal((await q<{ trang_thai: string }>(`select trang_thai from lenh_may where id = $1`, [l.id]))[0].trang_thai, "huy");
  // agent cũ nếu còn sống: token hết hiệu lực; báo xong lệnh đã huỷ không làm gì thêm
  assert.equal((await dv("dong-bo", { tok: cu.token, body: {} })).status, 401);
  assert.equal((await q(`select 1 from events where family_id = $1 and loai = 'go_may' and chi_tiet->>'cach' = 'xoa_han'`, [fam])).length, 2);
});

test("#858: máy đã im > 30 ngày từ trước khi gửi lệnh gỡ ⇒ xoá hẳn được ngay (10 ngày thì chưa); máy cài lại thành dòng mới cùng tên ⇒ banMoi + xoá hẳn bản cũ; Huỷ gỡ", async () => {
  const { fam, con, bmTok } = await nha();
  // (a) máy im 10 ngày rồi Ba Mẹ mới gửi lệnh gỡ ⇒ vẫn cho lệnh 7 ngày để tới máy (laptop cất tủ); im > 30 ngày ⇒ xoá hẳn ngay
  const tat = await ghep(fam, con, "PC tắt");
  await dv("nhip", { tok: tat.token, body: { phienBan: "1.4.0", appQuanLyBat: true } });
  await q(`update devices set last_seen = now() - interval '10 days' where id = $1`, [tat.deviceId]);
  await q(`update tuan_thu_may set nhip_cuoi = now() - interval '10 days' where device_id = $1`, [tat.deviceId]);
  const l = (await m(`may/${tat.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } })).body;
  assert.equal(l.trangThai, "dang_go");
  const t0 = (await m(`may/${tat.deviceId}/tuan-thu`, { tok: bmTok })).body;
  assert.deepEqual([t0.coTheXoaHan, t0.choMayBat, t0.banMoi], [false, true, null], "web ghi «Chờ máy bật để gỡ»");
  await q(`update devices set last_seen = now() - interval '31 days' where id = $1`, [tat.deviceId]);
  await q(`update tuan_thu_may set nhip_cuoi = now() - interval '31 days' where device_id = $1`, [tat.deviceId]);
  const t1 = (await m(`may/${tat.deviceId}/tuan-thu`, { tok: bmTok })).body;
  assert.equal(t1.coTheXoaHan, true);
  // máy liên lạc sau lúc gửi lệnh ⇒ không còn «chờ máy bật»
  await dv("nhip", { tok: tat.token, body: { phienBan: "1.4.0", appQuanLyBat: true } });
  assert.equal((await m(`may/${tat.deviceId}/tuan-thu`, { tok: bmTok })).body.choMayBat, false);

  // (b) máy cài lại (agent cũ không gửi ma_may) ⇒ dòng mới cùng tên; lệnh gỡ gửi nhầm dòng cũ ⇒ banMoi, xoá hẳn ngay
  const cu = await ghep(fam, con, "MAYTINH4");
  await dv("dong-bo", { tok: cu.token, body: {} });
  await q(`update devices set last_seen = now() - interval '2 days', created_at = now() - interval '20 days' where id = $1`, [cu.deviceId]);
  const moi = await ghep(fam, con, "maytinh4");
  await dv("dong-bo", { tok: moi.token, body: {} });
  const lc = (await m(`may/${cu.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } })).body;
  const t2 = (await m(`may/${cu.deviceId}/tuan-thu`, { tok: bmTok })).body;
  assert.deepEqual([t2.coTheXoaHan, t2.banMoi], [true, { id: moi.deviceId, ten: "maytinh4" }]);
  // dòng mới không bị coi là bản cũ của chính nó; máy cùng tên nhưng chưa có lệnh gỡ thì không gợi ý gì
  const t3 = (await m(`may/${moi.deviceId}/tuan-thu`, { tok: bmTok })).body;
  assert.deepEqual([t3.banMoi, t3.dangGo], [null, null]);
  const x = (await m(`may/${cu.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123", xoaHan: true } })).body;
  assert.deepEqual(x, { trangThai: "da_xoa", canGoTaiMay: false }, "AiiGrow trên máy là dòng mới ⇒ không nhắc gỡ tại máy");
  assert.equal((await q<{ trang_thai: string }>(`select trang_thai from lenh_may where id = $1`, [lc.id]))[0].trang_thai, "huy");
  assert.equal((await dv("dong-bo", { tok: moi.token, body: {} })).body.windows.cheDo, "chan", "dòng mới không dính lệnh gỡ");

  // (c) Huỷ gỡ: lệnh chờ huỷ, máy về chặn thật; Người trông giúp không huỷ được; nhà khác 404
  const may = await ghep(fam, con, "PC huỷ");
  await dv("dong-bo", { tok: may.token, body: {} });
  const lh = (await m(`may/${may.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } })).body;
  assert.equal((await dv("dong-bo", { tok: may.token, body: {} })).body.windows.cheDo, "giam-sat");
  const tg = await taoPhien(await taoBaMe(fam, "Bà", "trong_giup"));
  assert.equal((await m(`may/${may.deviceId}/go/huy`, { tok: tg, body: {} })).status, 403);
  assert.equal((await m(`may/${may.deviceId}/go/huy`, { tok: (await nha("Mai")).bmTok, body: {} })).status, 404);
  assert.deepEqual((await m(`may/${may.deviceId}/go/huy`, { tok: bmTok, body: {} })).body, { ok: true, huy: true });
  assert.deepEqual((await m(`may/${may.deviceId}/go/huy`, { tok: bmTok, body: {} })).body, { ok: true, huy: false });
  const p = (await dv("dong-bo", { tok: may.token, body: {} })).body;
  assert.deepEqual([p.lenh, p.windows.cheDo], [[], "chan"]);
  assert.equal((await q<{ trang_thai: string }>(`select trang_thai from lenh_may where id = $1`, [lh.id]))[0].trang_thai, "huy");
  assert.equal((await q(`select 1 from events where family_id = $1 and loai = 'huy_lenh_go' and device_id = $2`, [fam, may.deviceId])).length, 1);
  assert.equal((await m(`may/${may.deviceId}/tuan-thu`, { tok: bmTok })).body.dangGo, null);

  // (d) agent ĐÃ nhận lệnh và đang gỡ thì Ba Mẹ bấm Huỷ ⇒ agent báo xong vẫn được nhận, máy rời danh sách (không kẹt «mất mạng» mãi)
  const ld = (await m(`may/${may.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } })).body;
  assert.deepEqual((await dv("dong-bo", { tok: may.token, body: {} })).body.lenh, [{ id: ld.id, loai: "go" }]);
  await m(`may/${may.deviceId}/go/huy`, { tok: bmTok, body: {} });
  assert.deepEqual((await dv(`lenh/${ld.id}/xong`, { tok: may.token, body: {} })).body, { ok: true, lapLai: false });
  assert.equal((await q(`select 1 from devices where id = $1`, [may.deviceId])).length, 0);

  // (d2) lệnh đã huỷ rồi Ba Mẹ gửi lệnh mới ⇒ «xong» muộn của lệnh cũ không được nhận; lệnh mới vẫn chạy
  const may2 = await ghep(fam, con, "PC gửi lại");
  await dv("dong-bo", { tok: may2.token, body: {} });
  const c1 = (await m(`may/${may2.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } })).body;
  await m(`may/${may2.deviceId}/go/huy`, { tok: bmTok, body: {} });
  const c2 = (await m(`may/${may2.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } })).body;
  assert.notEqual(c1.id, c2.id);
  assert.deepEqual((await dv(`lenh/${c1.id}/xong`, { tok: may2.token, body: {} })).body, { ok: true, lapLai: true });
  assert.equal((await q(`select 1 from devices where id = $1`, [may2.deviceId])).length, 1);
  assert.deepEqual((await dv(`lenh/${c2.id}/xong`, { tok: may2.token, body: {} })).body, { ok: true, lapLai: false });

  // (d3) dòng mới cùng tên nhưng chưa đồng bộ lần nào (cài hỏng) ⇒ không coi là cài lại
  const cu2 = await ghep(fam, con, "PC cài hỏng");
  await dv("dong-bo", { tok: cu2.token, body: {} });
  await q(`update devices set last_seen = now() - interval '2 days', created_at = now() - interval '20 days' where id = $1`, [cu2.deviceId]);
  await ghep(fam, con, "PC cài hỏng");
  await m(`may/${cu2.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } });
  assert.equal((await m(`may/${cu2.deviceId}/tuan-thu`, { tok: bmTok })).body.banMoi, null);

  // (e) máy cùng tên nhưng là điện thoại / dòng cũ mới im < 24 giờ ⇒ không coi là cài lại
  const dt1 = await g.ghepMay(await g.taoMaGhep(fam, con, "ios"), "ios", "iPhone");
  await dv("nhip", { tok: dt1.token, body: { phienBan: "1.4.0" } });
  await q(`update devices set last_seen = now() - interval '2 days', created_at = now() - interval '20 days' where id = $1`, [dt1.deviceId]);
  await q(`update tuan_thu_may set nhip_cuoi = now() - interval '2 days' where device_id = $1`, [dt1.deviceId]);
  await g.ghepMay(await g.taoMaGhep(fam, con, "ios"), "ios", "iPhone");
  await m(`may/${dt1.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } });
  assert.deepEqual(((b) => [b.banMoi, b.coTheXoaHan])((await m(`may/${dt1.deviceId}/tuan-thu`, { tok: bmTok })).body), [null, false]);
  const ngu = await ghep(fam, con, "PC ngủ");
  await dv("dong-bo", { tok: ngu.token, body: {} });
  await q(`update devices set last_seen = now() - interval '2 hours', created_at = now() - interval '20 days' where id = $1`, [ngu.deviceId]);
  await ghep(fam, con, "pc ngủ");
  await m(`may/${ngu.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } });
  assert.equal((await m(`may/${ngu.deviceId}/tuan-thu`, { tok: bmTok })).body.banMoi, null);
});

test("máy MỚI ghép vào thẳng Chặn thật (Thanh 25/10); máy dùng chung chỉ khi đã chọn Con: đồng bộ đầu đã gửi cheDo chan; điện thoại không có chế độ", async () => {
  const { fam, con, bmTok } = await nha();
  const may = await ghep(fam, con);
  assert.equal((await dv("dong-bo", { tok: may.token, body: { status: { agent: "windows", cheDo: "giam-sat" } } })).body.windows.cheDo, "chan");
  const tt = (await m(`may/${may.deviceId}/tuan-thu`, { tok: bmTok })).body;
  assert.deepEqual([tt.cheDo, tt.cheDoMay, tt.cheDoBaMeChon], ["chan", "giam-sat", "chan"], "app thấy «đang chờ máy nhận Chặn thật», không phải lời nhắc bật");
  assert.equal((await q(`select 1 from events where family_id = $1 and loai = 'ghep_may' and chi_tiet->>'cheDo' = 'chan'`, [fam])).length, 1);
  assert.equal((await q(`select 1 from events where family_id = $1 and loai = 'doi_che_do'`, [fam])).length, 0);
  const mac = await g.ghepMay(await g.taoMaGhep(fam, con, "mac"), "mac", "Mac của Ken");
  assert.equal((await dv("dong-bo", { tok: mac.token, body: {} })).body.windows.cheDo, "chan");
  const dt = await g.ghepMay(await g.taoMaGhep(fam, con, "android"), "android", "Điện thoại của Ken");
  assert.deepEqual((await q<{ che_do: string; che_do_ba_me: boolean }>(`select che_do, che_do_ba_me from devices where id = $1`, [dt.deviceId]))[0],
    { che_do: "giam-sat", che_do_ba_me: false });
  // máy dùng chung chưa chọn Con: không ép chặn (luật rỗng sẽ khoá nhầm cả nhà); Con chọn tên ⇒ «chan»
  await g.taoCon(fam, { ten: "Mi" });                          // #267: máy chung = ≥ 2 Con
  const chung = await g.ghepMay(await g.taoMaGhep(fam, null, "windows"), "windows", "PC phòng khách");
  assert.equal((await dv("dong-bo", { tok: chung.token, body: {} })).body.windows.cheDo, "giam-sat");
  const pc = (await dv("chon-con", { tok: chung.token, body: { con } })).body.phienCon;
  assert.equal((await dv("dong-bo", { tok: chung.token, body: {}, hdr: { "x-phien-con": pc } })).body.windows.cheDo, "chan");
  // phiên Con hết ⇒ thả ra (gửi rõ giam-sat, không để agent kẹt «chan» với luật rỗng)
  await q(`delete from kid_sessions where device_id = $1`, [chung.deviceId]);
  assert.equal((await dv("dong-bo", { tok: chung.token, body: {}, hdr: { "x-phien-con": pc } })).body.windows.cheDo, "giam-sat");
});

test("chế độ thật do agent báo: app thấy chế độ máy báo (cheDoMay) bên cạnh lựa chọn; giá trị lạ bỏ qua", async () => {
  const { fam, con, bmTok } = await nha();
  const may = await ghep(fam, con);
  await mayCu(may.deviceId);
  assert.equal((await dv("dong-bo", { tok: may.token, body: { status: { agent: "windows", cheDo: "chan" } } })).body.windows.cheDo, "chan");
  let tt = (await m(`may/${may.deviceId}/tuan-thu`, { tok: bmTok })).body;
  assert.deepEqual([tt.cheDo, tt.cheDoMay, tt.cheDoBaMeChon], ["chan", "chan", null]);
  assert.deepEqual((await m(`may/${may.deviceId}/che-do`, { tok: bmTok, body: { cheDo: "chan" } })).body, { cheDo: "chan", doi: false });
  assert.equal((await q(`select 1 from events where family_id = $1 and loai = 'doi_che_do'`, [fam])).length, 0);
  await dv("dong-bo", { tok: may.token, body: { status: { cheDo: "tat-het" } } });
  tt = (await m(`may/${may.deviceId}/tuan-thu`, { tok: bmTok })).body;
  assert.equal(tt.cheDoMay, null);
});

test("gỡ tại máy: POST device/da-go (Bearer) ⇒ máy rời gia đình như gỡ từ xa; lệnh gỡ đang chờ thành xong; gọi lại ⇒ 401", async () => {
  const { fam, con, bmTok } = await nha();
  const may = await ghep(fam, con);
  await dv("dong-bo", { tok: may.token, body: {} });
  const l = (await m(`may/${may.deviceId}/go`, { tok: bmTok, body: { matKhau: "matkhau123" } })).body;
  assert.equal(l.trangThai, "dang_go");
  assert.equal((await dv("da-go", { tok: "token-la", body: {} })).status, 401);
  assert.deepEqual((await dv("da-go", { tok: may.token, body: {} })).body, { ok: true });
  assert.equal((await q(`select 1 from devices where id = $1`, [may.deviceId])).length, 0);
  assert.equal((await q<{ trang_thai: string }>(`select trang_thai from lenh_may where id = $1`, [l.id]))[0].trang_thai, "xong");
  assert.equal((await m(`may/${may.deviceId}/tuan-thu`, { tok: bmTok })).status, 404, "app thấy «không còn trong gia đình»");
  assert.equal((await dv("da-go", { tok: may.token, body: {} })).status, 401);
  // agent (nếu còn chạy) báo xong lệnh cũ ⇒ ok, không ghi đôi
  assert.deepEqual((await dv(`lenh/${l.id}/xong`, { tok: may.token, body: {} })).body, { ok: true, lapLai: true });
  const ev = await q<{ chi_tiet: any }>(`select chi_tiet from events where family_id = $1 and loai = 'go_may'`, [fam]);
  assert.deepEqual(ev.map((e) => e.chi_tiet.cach), ["tai_may"]);
  // gỡ tại máy = mức chu_y (ai có admin gỡ tại máy mà Ba Mẹ không biết thì nên thấy rõ), không phải thong_tin lặng lẽ
  assert.deepEqual((await q<{ muc: string }>(`select muc from alerts where family_id = $1 and loai = 'go_may'`, [fam])).map((a) => a.muc), ["chu_y"]);
  // máy chưa có lệnh gỡ cũng gỡ tại máy được
  const may2 = await ghep(fam, con, "PC 2");
  assert.deepEqual((await dv("da-go", { tok: may2.token, body: {} })).body, { ok: true });
  assert.equal((await q(`select 1 from devices where id = $1`, [may2.deviceId])).length, 0);
});

test("#1093 gỡ bằng mã Ba Mẹ lúc mất mạng: POST device/da-go {cach: ma_ba_me} ⇒ máy rời gia đình, sự kiện cach=ma_ba_me, báo mức thông tin", async () => {
  const { fam, con } = await nha();
  const may = await ghep(fam, con, "Điện thoại Ken");
  assert.deepEqual((await dv("da-go", { tok: may.token, body: { cach: "ma_ba_me" } })).body, { ok: true });
  assert.equal((await q(`select 1 from devices where id = $1`, [may.deviceId])).length, 0);
  assert.deepEqual((await q<{ chi_tiet: any }>(`select chi_tiet from events where family_id = $1 and loai = 'go_may'`, [fam])).map((e) => e.chi_tiet.cach), ["ma_ba_me"]);
  assert.deepEqual((await q<{ muc: string }>(`select muc from alerts where family_id = $1 and loai = 'go_may'`, [fam])).map((a) => a.muc), ["thong_tin"]);
  assert.equal((await dv("da-go", { tok: may.token, body: { cach: "ma_ba_me" } })).status, 401, "báo lại sau khi đã gỡ ⇒ 401 (agent coi như đã báo)");
});

test("gỡ từ xa gặp lỗi: agent báo sự kiện go_loi_applocker / quyen_admin_loi ⇒ Ba Mẹ thấy cảnh báo mức chu_y, máy CHƯA bị xoá", async () => {
  const { fam, con } = await nha();
  const may = await ghep(fam, con);
  await dv("dong-bo", { tok: may.token, body: {} });
  const ds = [
    { ma: "e-applocker", loai: "go_loi_applocker", luc: new Date().toISOString(), chiTiet: {} },
    { ma: "e-quyen", loai: "quyen_admin_loi", luc: new Date().toISOString(), chiTiet: {} },
  ];
  assert.deepEqual((await dv("su-kien", { tok: may.token, body: { ds } })).body, { nhan: 2 });
  const al = await q<{ loai: string; muc: string }>(
    `select loai, muc from alerts where family_id = $1 and loai in ('may_go_loi_applocker','may_quyen_admin_loi') order by loai`, [fam]);
  assert.deepEqual(al, [{ loai: "may_go_loi_applocker", muc: "chu_y" }, { loai: "may_quyen_admin_loi", muc: "chu_y" }]);
  // cảnh báo AppLocker kèm cách gỡ TAY (PowerShell quyền quản trị) — đúng lệnh agent in ra (SystemCleanup.LenhGoTayAppLocker)
  const [nd] = await q<{ noi_dung: string }>(`select noi_dung from alerts where family_id = $1 and loai = 'may_go_loi_applocker'`, [fam]);
  assert.match(nd.noi_dung, /PowerShell bằng quyền quản trị/);
  assert.ok(nd.noi_dung.includes(LENH_GO_TAY_APPLOCKER));
  assert.equal(LENH_GO_TAY_APPLOCKER, lenhGoTayTrongAgent(), "lệnh gỡ tay ở máy chủ phải giống hệt agent-win");
  // báo lỗi gỡ KHÔNG xoá máy — máy còn trong gia đình để lần sau thử lại
  assert.equal((await q(`select 1 from devices where id = $1`, [may.deviceId])).length, 1);
  // gửi lại cùng ma ⇒ không ghi trùng
  assert.deepEqual((await dv("su-kien", { tok: may.token, body: { ds } })).body, { nhan: 0 });
});
