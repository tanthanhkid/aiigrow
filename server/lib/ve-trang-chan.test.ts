// #1487: vé của trang /trang-chan — máy chủ chỉ nhận đúng máy + đúng bé + đúng tên miền + còn hạn; ba việc: xem, xin mở, xin vay 10 sao.
// «Ca N» = số ca trong mục «Cách kiểm tra» của issue.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const g = await import("./gia-dinh.ts");
const yc = await import("./yeu-cau.ts");
const v = await import("./ve-trang-chan.ts");
const { datLuat } = await import("./luat-app.ts");
const { datCheDoChan } = await import("./che-do-chan.ts");
const { trangThaiSao } = await import("./so-sao.ts");
const { xuLyMay } = await import("./api-may.ts");
const { q, newId } = await import("./db.ts");
const { taoNha } = await import("./test-fixtures/nha.ts");

const M = "tiktok.com", KHOA = "khoa-cua-tab-0001";
async function nha(sao = 0) {
  const { fam, bm } = await taoNha();
  const con = await g.taoCon(fam, { ten: "Bin", saoKhoiDau: sao });
  const may = await g.ghepMay(await g.taoMaGhep(fam, con, "windows"), "windows", "Máy của Bin");
  const goi = async (duong: string, b: unknown) => {
    const r = await xuLyMay(new Request(`http://x/api/device/${duong}`, { method: "POST", headers: { authorization: `Bearer ${may.token}`, "content-type": "application/json" }, body: JSON.stringify(b) }), duong.split("/"));
    return { status: r.status, ...(await r.json()) } as any;
  };
  const ve = async (trang = M, ly?: string) => (await goi("trang-chan/ve", { trang, ly })).ve as string;
  return { fam, bm, con, may: may.deviceId, goi, ve };
}
const lam = (ve: unknown, viec = "xem", them: Record<string, unknown> = {}, ip = "1.1.1.1", now = new Date()) => v.xuLyTrangChan({ trang: M, ve, khoa: KHOA, viec, ...them }, ip, now);
const hong = (ma: string, status = 401) => (e: any) => e.ma === ma && e.status === status;
const loiXin = (con: string) => q<{ id: string; loai: string; gia_tri: string | null; phut: number | null; ly_do: string; device_id: string }>(
  `select id, loai, gia_tri, phut, ly_do, device_id from requests where child_id = $1 order by created_at`, [con]);

test("ca 1, 2, 5: vé đúng ⇒ chưa xin → gửi có lý do đúng trang đúng bé đúng máy → đang chờ; gửi lại / vé mới cho cùng trang không tạo lời xin thứ hai", async () => {
  const n = await nha();
  const ve = await n.ve();
  assert.match(ve, /^[\w-]{40,}$/);
  assert.equal((await q(`select 1 from ve_trang_chan where ve_bam = $1`, [ve])).length, 0, "chỉ lưu băm của vé");
  assert.deepEqual(await lam(ve), { trangThai: "chua_xin", trang: M });
  const r = await lam(ve, "xin", { lyDo: "xem bài tập Khoa học" });
  assert.equal(r.trangThai, "dang_cho");
  assert.equal(r.lyDo, "xem bài tập Khoa học");
  assert.match(r.gio!, /^\d\d:\d\d$/);
  await Promise.all([lam(ve, "xin"), lam(ve, "xin")]);
  const ve2 = await n.ve();                                       // đóng tab rồi vào lại
  assert.equal((await lam(ve2)).trangThai, "dang_cho");
  assert.equal((await lam(ve2, "xin")).lyDo, "xem bài tập Khoa học");
  const ds = await loiXin(n.con);
  assert.equal(ds.length, 1);
  assert.deepEqual([ds[0].loai, ds[0].gia_tri, ds[0].device_id], ["mo_web", M, n.may]);
});

test("ca 2: gửi song song từ đầu, không lý do ⇒ một lời xin, trang không hiện khung lời con", async () => {
  const n = await nha();
  const ve = await n.ve();
  const r = await Promise.all([lam(ve, "xin"), lam(ve, "xin"), lam(ve, "xin")]);
  assert.ok(r.every((x) => x.trangThai === "dang_cho" && x.lyDo === undefined));
  assert.equal((await loiXin(n.con)).length, 1);
});

test("ca 11: không vé, vé sai, đổi tên miền, việc lạ ⇒ từ chối và không có lời xin nào", async () => {
  const n = await nha();
  const ve = await n.ve();
  await assert.rejects(lam(undefined, "xin"), hong("ve_sai"));
  await assert.rejects(lam("a".repeat(43), "xin"), hong("ve_sai"));
  await assert.rejects(lam(ve, "xin", { trang: "youtube.com" }), hong("ve_sai"));
  await assert.rejects(lam(ve, "xin", { trang: undefined }), hong("ve_sai"));
  await assert.rejects(lam(ve, "duyet"), hong("viec_sai", 400));
  await assert.rejects(lam(ve, "vay", { trang: "youtube.com" }), hong("ve_sai"));
  assert.equal((await loiXin(n.con)).length, 0);
  assert.equal((await lam(ve)).trangThai, "chua_xin", "vé thật vẫn dùng được với đúng trang");
});

test("ca 11: địa chỉ kèm vé chép sang máy khác / trình duyệt khác ⇒ từ chối; tab mở vé đầu tiên vẫn dùng được", async () => {
  const n = await nha();
  const ve = await n.ve();
  await assert.rejects(lam(ve, "xem", { khoa: undefined }), hong("ve_sai"));
  await lam(ve);
  await assert.rejects(lam(ve, "xin", { khoa: "khoa-cua-may-khac" }), hong("ve_sai"));
  assert.equal((await loiXin(n.con)).length, 0);
  assert.equal((await lam(ve, "xin")).trangThai, "dang_cho");
});

test("vé hết hạn ⇒ ve_het_han; đến phút cuối vẫn dùng được", async () => {
  const n = await nha();
  const t0 = new Date();
  const { ve } = await v.capVe(n.may, n.con, { trang: M }, t0);
  assert.equal((await lam(ve, "xem", {}, "1.1.1.1", new Date(t0.getTime() + v.VE_PHUT * 60_000 - 1000))).trangThai, "chua_xin");
  await assert.rejects(lam(ve, "xin", {}, "1.1.1.1", new Date(t0.getTime() + v.VE_PHUT * 60_000)), hong("ve_het_han"));
  assert.equal((await loiXin(n.con)).length, 0);
});

test("ca 12: máy dùng chung — đổi bé, đăng xuất, bé cũ vào lại, Ba Mẹ dùng máy ⇒ vé trước hết tác dụng; gỡ máy ⇒ vé mất theo", async () => {
  const { fam } = await taoNha();
  const a = await g.taoCon(fam, { ten: "An" }), b = await g.taoCon(fam, { ten: "Bo" });
  const may = (await g.ghepMay(await g.taoMaGhep(fam, a, "windows"), "windows", "Máy chung")).deviceId;
  await q(`update devices set child_id = null where id = $1`, [may]);
  const vao = async (con: string | null, luc: Date) => {
    await q(`delete from kid_sessions where device_id = $1`, [may]);
    await q(`update devices set con_dang_dung = $2, dang_nhap_luc = $3, ba_me_den = null where id = $1`, [may, con, con ? luc : null]);
    if (con) await q(`insert into kid_sessions(id, child_id, device_id, expires_at) values ($1, $2, $3, now() + interval '1 hour')`, [newId(), con, may]);
  };
  const truoc = (giay: number) => new Date(Date.now() - giay * 1000);
  await vao(a, truoc(100));
  const cap = async (con: string, giay: number) => (await v.capVe(may, con, { trang: M }, truoc(giay))).ve;
  const ve1 = await cap(a, 90), ve2 = await cap(a, 90), ve3 = await cap(a, 90), ve4 = await cap(a, 90), ve5 = await cap(a, 90);
  assert.equal((await lam(ve1)).trangThai, "chua_xin");
  await vao(b, truoc(80));
  await assert.rejects(lam(ve1, "xin"), hong("doi_be"));
  await assert.rejects(lam(ve1, "xin"), hong("ve_sai"), "vé đã bị xoá");
  await vao(a, truoc(70));                                       // An quay lại: vé cấp trước lúc đổi người vẫn không dùng được
  await assert.rejects(lam(ve2, "xin"), hong("doi_be"));
  await vao(null, truoc(0));
  await assert.rejects(lam(ve3, "xin"), hong("doi_be"));
  await vao(a, truoc(100));
  await q(`update devices set ba_me_den = now() + interval '5 minutes' where id = $1`, [may]);
  await assert.rejects(lam(ve4, "xin"), hong("doi_be"));
  await vao(b, truoc(60));
  const veB = await cap(b, 50);                                  // cấp vé cho Bo ⇒ vé còn lại của An trên máy này bị xoá
  assert.equal((await q(`select 1 from ve_trang_chan where child_id = $1`, [a])).length, 0);
  await assert.rejects(lam(ve5, "xin"), hong("ve_sai"));
  assert.equal((await loiXin(a)).length + (await loiXin(b)).length, 0);
  assert.equal((await lam(veB, "xin")).trangThai, "dang_cho");
  assert.equal((await loiXin(b)).length, 1);
  await q(`delete from devices where id = $1`, [may]);
  await assert.rejects(lam(veB), hong("ve_sai"));
});

test("giới hạn tần suất: xem, gửi theo vé; vé sai theo nguồn; xin vé theo máy", async () => {
  const n = await nha();
  const now = new Date(Math.floor(Date.now() / 60_000) * 60_000 + 1000);
  const { ve } = await v.capVe(n.may, n.con, { trang: M }, now);
  const o = (viec: string, ip = "2.2.2.2", t = now) => lam(ve, viec, {}, ip, t);
  const nhieu = hong("qua_nhieu_lan", 429);
  for (let i = 0; i < v.DOC_MOI_PHUT; i++) await o("xem");
  await assert.rejects(o("xem"), nhieu);
  for (let i = 0; i < v.GUI_MOI_PHUT; i++) await o("xin");
  await assert.rejects(o("xin"), nhieu);
  assert.equal((await o("xem", "2.2.2.2", new Date(now.getTime() + 60_000))).trangThai, "dang_cho", "phút sau dùng tiếp được");
  for (let i = 0; i < v.VE_SAI_MOI_PHUT; i++) await assert.rejects(lam("b".repeat(43), "xem", {}, "3.3.3.3", now), hong("ve_sai"));
  await assert.rejects(lam("b".repeat(43), "xem", {}, "3.3.3.3", now), nhieu);
  await assert.rejects(lam("b".repeat(43), "xem", {}, "4.4.4.4", now), hong("ve_sai"), "nguồn khác không bị vạ lây");
  for (let i = 1; i < v.VE_MOI_MAY; i++) await v.capVe(n.may, n.con, { trang: M }, now);
  await assert.rejects(v.capVe(n.may, n.con, { trang: M }, now), nhieu);
  await v.capVe(n.may, n.con, { trang: M }, new Date(now.getTime() + 601_000));
  // cron dọn vé hết hạn quá một ngày và bộ đếm vé sai
  assert.ok(await v.donVeTrangChan(new Date(now.getTime() + 3 * 86_400_000)) >= v.VE_MOI_MAY);
  assert.equal((await q(`select 1 from pin_sai where khoa like 've\\_trang\\_sai:%'`)).length, 0);
});

test("ca 3: Ba Mẹ đồng ý ⇒ chờ máy báo đã mở mới có «Vào»; Tính phút kèm số sao, Không tính phút không kèm", async () => {
  const n = await nha(20);
  const ve = await n.ve();
  await lam(ve, "xin");
  await yc.dongY(n.fam, (await loiXin(n.con))[0].id, n.bm, { nhom: "tinh_phut" });
  assert.equal((await lam(ve)).trangThai, "dang_mo", "máy chưa nhận luật mới ⇒ chưa có nút Vào");
  assert.deepEqual((await n.goi("trang-chan/may", { ds: [{ trang: M, tinhTrang: "mo" }] })).trang, [M]);
  assert.deepEqual(await lam(ve), { trangThai: "dong_y", trang: M, truSao: true, sao: 20 });
  assert.equal((await lam(ve, "xin")).trangThai, "dong_y");
  assert.equal((await loiXin(n.con)).length, 1, "đã được mở thì không gửi thêm lời xin");
  await datLuat(n.fam, { con: n.con, muc: M, ten: M, loai: "hoc" } as never);
  assert.deepEqual(await lam(ve), { trangThai: "dong_y", trang: M, truSao: false });
});

test("đồng ý mà hết sao, trang có trừ sao ⇒ màn hết sao; máy báo mở từ trước không còn giá trị sau khi máy chủ thấy bị chặn", async () => {
  const n = await nha(0);
  const ve = await n.ve();
  await lam(ve, "xin");
  await n.goi("trang-chan/may", { ds: [{ trang: M, tinhTrang: "mo" }] });
  await yc.dongY(n.fam, (await loiXin(n.con))[0].id, n.bm, { nhom: "tinh_phut" });
  assert.equal((await lam(ve)).trangThai, "het_sao");
  await q(`insert into points(id, child_id, delta, loai, ly_do) values ($1, $2, 5, 'thuong', 'thử')`, [newId(), n.con]);
  assert.equal((await lam(ve)).trangThai, "dang_mo");
});

test("ca 4: chưa cho có / không lời nhắn ⇒ xin lại được, tạo lời xin mới; câu trả lời quá 7 ngày không hiện nữa", async () => {
  const n = await nha();
  const ve = await n.ve();
  await lam(ve, "xin");
  const id = (await loiXin(n.con))[0].id;
  const xong = (loiNhan: string | null, luc: string) => q(`update requests set trang_thai = 'bo_qua', loi_nhan = $2, xu_ly_luc = now() - $3::interval, created_at = created_at - $3::interval where id = $1`, [id, loiNhan, luc]);
  await yc.boQuaYc(n.fam, id, n.bm, { loiNhan: "Để cuối tuần nhé" });
  assert.equal((await lam(ve)).trangThai, "dang_cho", "Ba Mẹ còn Hoàn tác được trong 60 giây");
  await xong("Để cuối tuần nhé", "2 minutes");
  const r = await lam(ve);
  assert.deepEqual([r.trangThai, r.loiNhan], ["chua_cho", "Để cuối tuần nhé"]);
  await xong(null, "0 minutes");
  await q(`update requests set xu_ly_luc = now() - interval '2 days' where id = $1`, [id]);
  const r2 = await lam(ve);
  assert.equal(r2.loiNhan, undefined);
  assert.match(r2.gio!, /^\d\d:\d\d ngày \d\d\/\d\d$/);
  await q(`update requests set xu_ly_luc = now() - interval '8 days' where id = $1`, [id]);
  assert.equal((await lam(ve)).trangThai, "chua_xin");
  await q(`update requests set xu_ly_luc = now() - interval '1 hour', created_at = now() - interval '2 hours' where id = $1`, [id]);
  assert.equal((await lam(ve, "xin", { lyDo: "cuối tuần rồi" })).trangThai, "dang_cho");
  assert.equal((await loiXin(n.con)).length, 2);
});

test("ca 6: hết sao ⇒ xin vay đúng 10 sao, gửi trùng một lời xin; cho vay + máy mở lại ⇒ «cho vay» với số sao Ba Mẹ cho", async () => {
  const n = await nha(0);
  await datLuat(n.fam, { con: n.con, muc: M, ten: M, loai: "giai_tri" } as never);
  const ve = await n.ve(M, "het_sao");
  assert.deepEqual(await lam(ve), { trangThai: "het_sao", trang: M, truSao: true, sao: 0 });
  assert.equal((await lam(ve, "xin")).trangThai, "het_sao", "đã có trong danh sách ⇒ không gửi lời xin mở trang");
  const r = await Promise.all([lam(ve, "vay", { soSao: 500 }), lam(ve, "vay")]);
  assert.ok(r.every((x) => x.trangThai === "da_xin_vay" && x.soSao === 10));
  const ds = await loiXin(n.con);
  assert.deepEqual(ds.map((x) => [x.loai, x.phut]), [["vay_sao", 10]]);
  await yc.dongY(n.fam, ds[0].id, n.bm);
  assert.equal((await trangThaiSao(n.con)).sao, 10);
  assert.equal((await lam(ve)).trangThai, "dang_mo", "đã cộng sao nhưng máy chưa mở lại");
  await n.goi("trang-chan/may", { ds: [{ trang: M, tinhTrang: "mo" }] });
  assert.deepEqual(await lam(ve), { trangThai: "cho_vay", trang: M, truSao: true, sao: 10, soSao: 10 });
  assert.equal((await lam(ve, "vay")).trangThai, "cho_vay");
  assert.equal((await loiXin(n.con)).length, 1, "còn sao thì không gửi thêm lời xin vay");
});

test("ca 7: chưa cho vay ⇒ về hết sao kèm lời nhắn, xin vay lại được", async () => {
  const n = await nha(0);
  await datLuat(n.fam, { con: n.con, muc: M, ten: M, loai: "giai_tri" } as never);
  const ve = await n.ve(M, "het_sao");
  await lam(ve, "vay");
  await yc.tuChoiYc(n.fam, (await loiXin(n.con))[0].id, n.bm, "Con làm nhiệm vụ trước nhé");
  assert.deepEqual(await lam(ve), { trangThai: "het_sao", trang: M, truSao: true, sao: 0, chuaChoVay: true, loiNhan: "Con làm nhiệm vụ trước nhé" });
  assert.equal((await lam(ve, "vay")).trangThai, "da_xin_vay");
  assert.equal((await loiXin(n.con)).length, 2);
});

const congSao = (con: string, delta: number, loai = "thuong") => q(`insert into points(id, child_id, delta, loai, ly_do) values ($1, $2, $3, $4, 'thử')`, [newId(), con, delta, loai]);
const may = (n: Awaited<ReturnType<typeof nha>>, tinhTrang: string) => n.goi("trang-chan/may", { ds: [{ trang: M, tinhTrang }] });

test("máy vừa hết sao, sổ máy chủ chưa kịp trừ còn 2 sao ⇒ màn hết sao, xin vay được; sao cộng sau đó ⇒ đang mở, máy báo lại «hết sao» khi chưa đồng bộ không kéo về", async () => {
  const n = await nha();
  await congSao(n.con, 2);
  await datLuat(n.fam, { con: n.con, muc: M, ten: M, loai: "giai_tri" } as never);
  const ve = await n.ve(M, "het_sao");
  assert.deepEqual(await lam(ve), { trangThai: "het_sao", trang: M, truSao: true, sao: 0 });
  assert.equal((await lam(ve, "vay")).trangThai, "da_xin_vay");
  await may(n, "het_sao");
  assert.equal((await lam(ve)).trangThai, "da_xin_vay");
  const ds = await loiXin(n.con);
  assert.deepEqual(ds.map((x) => [x.loai, x.phut]), [["vay_sao", 10]]);
  await yc.dongY(n.fam, ds[0].id, n.bm);
  assert.equal((await lam(ve)).trangThai, "dang_mo");
  await may(n, "het_sao");
  assert.equal((await lam(ve, "vay")).trangThai, "dang_mo");
  const ve2 = await n.ve(M, "het_sao");                           // vào lại trang khi máy vẫn chưa đồng bộ số sao mới
  assert.equal((await lam(ve2, "vay", { khoa: "khoa-cua-tab-0002" })).trangThai, "dang_mo");
  assert.equal((await loiXin(n.con)).length, 1, "không xin vay lần hai");
  await may(n, "mo");
  assert.equal((await lam(ve2, "xem", { khoa: "khoa-cua-tab-0002" })).trangThai, "cho_vay");
  await may(n, "het_sao");                                        // chơi hết số sao đó: lần hết sao mới, sổ máy chủ vẫn còn dư
  assert.equal((await lam(ve2, "xem", { khoa: "khoa-cua-tab-0002" })).trangThai, "het_sao");
});

test("hết sao, được cộng sao, chơi hết số đó rồi mở lại trang trong 60 phút ⇒ là lần hết sao mới, xin vay được", async () => {
  const n = await nha();
  await datLuat(n.fam, { con: n.con, muc: M, ten: M, loai: "giai_tri" } as never);
  const ve = await n.ve(M, "het_sao");
  assert.equal((await lam(ve)).trangThai, "het_sao");
  await congSao(n.con, 10, "nhiem_vu");
  const tab2 = (v2: string, khoa: string) => lam(v2, "xem", { khoa });
  assert.equal((await tab2(await n.ve(M, "het_sao"), "khoa-cua-tab-0002")).trangThai, "dang_mo", "vừa cộng, máy chưa kịp nhận");
  await congSao(n.con, -9, "choi");                               // sổ còn dư 1 sao, máy đã hết
  assert.equal((await tab2(await n.ve(M, "het_sao"), "khoa-cua-tab-0003")).trangThai, "het_sao");
  await congSao(n.con, 5, "nhiem_vu");
  assert.equal((await tab2(await n.ve(M, "het_sao"), "khoa-cua-tab-0004")).trangThai, "dang_mo");
});

test("Ba Mẹ mở khẩn cấp lúc con hết sao ⇒ máy báo mở là có nút «Vào»; hết hạn mở thì về hết sao; trang chưa có trong danh sách vẫn phải xin", async () => {
  const tt = await import("./tuan-thu.ts");
  const n = await nha(), k = await nha();
  await datLuat(n.fam, { con: n.con, muc: M, ten: M, loai: "giai_tri" } as never);
  const ve = await n.ve(M, "het_sao");
  await tt.moKhanCap(n.fam, n.may, { phut: 30 }, n.bm);
  assert.equal((await lam(ve)).trangThai, "het_sao", "máy chưa mở ⇒ chưa có nút «Vào»");
  await may(n, "mo");
  assert.deepEqual(await lam(ve), { trangThai: "dong_y", trang: M, truSao: false });
  assert.equal((await lam(ve, "xem", {}, "1.1.1.1", new Date(Date.now() + 31 * 60_000))).trangThai, "het_sao");
  const ve2 = await k.ve();
  await tt.moKhanCap(k.fam, k.may, { phut: 30 }, k.bm);
  await may(k, "mo");
  assert.equal((await lam(ve2)).trangThai, "chua_xin");
});

test("sao bị trừ sau lúc máy báo hết sao không tính là được cộng", async () => {
  const n = await nha();
  await congSao(n.con, 5);
  await datLuat(n.fam, { con: n.con, muc: M, ten: M, loai: "giai_tri" } as never);
  const ve = await n.ve(M, "het_sao");
  await congSao(n.con, -2, "choi");
  assert.equal((await lam(ve)).trangThai, "het_sao");
  await congSao(n.con, 5);
  assert.equal((await lam(ve)).trangThai, "dang_mo");
});

test("Ba Mẹ chuyển «Mở hết» lúc trang đang chờ hoặc đang hết sao ⇒ máy báo mở là có nút «Vào»; về «Theo danh sách» thì xét lại như cũ", async () => {
  const n = await nha();
  const ve = await n.ve();
  await lam(ve, "xin");
  await datCheDoChan(n.fam, n.con, "mo_het", n.bm);
  assert.equal((await lam(ve)).trangThai, "dang_mo", "máy chưa nhận chế độ mới ⇒ chưa có nút «Vào»");
  await may(n, "mo");
  assert.deepEqual(await lam(ve), { trangThai: "dong_y", trang: M, truSao: false });
  assert.deepEqual(await lam(ve), { trangThai: "dong_y", trang: M, truSao: false }, "lời báo của máy không bị xoá");
  await datCheDoChan(n.fam, n.con, "theo_danh_sach", n.bm);
  assert.equal((await lam(ve)).trangThai, "dang_cho");

  const k = await nha(0);
  await datLuat(k.fam, { con: k.con, muc: M, ten: M, loai: "giai_tri" } as never);
  const ve2 = await k.ve(M, "het_sao");
  assert.equal((await lam(ve2)).trangThai, "het_sao");
  await datCheDoChan(k.fam, k.con, "mo_het", k.bm);
  await may(k, "mo");
  assert.deepEqual(await lam(ve2), { trangThai: "dong_y", trang: M, truSao: false });
  assert.equal((await lam(ve2, "vay")).trangThai, "dong_y");
  assert.equal((await loiXin(k.con)).length, 0);
});

test("đường máy: cần token máy; tên trang sai ⇒ 400; máy báo tình trạng lạ ⇒ bỏ qua; máy khác không đổi được vé này", async () => {
  const n = await nha(), k = await nha();
  const ve = await n.ve();
  const r = await xuLyMay(new Request("http://x/api/device/trang-chan/ve", { method: "POST", body: "{}" }), ["trang-chan", "ve"]);
  assert.equal(r.status, 401);
  for (const t of ["", "khong phai mien", "a..b", 5, null]) assert.equal((await n.goi("trang-chan/ve", { trang: t })).error, "web_sai");
  assert.deepEqual((await n.goi("trang-chan/may", {})).trang, [M], "khay vừa chạy lại hỏi được trang nào còn vé");
  await n.goi("trang-chan/may", { ds: [{ trang: M, tinhTrang: "la" }, null, { trang: 5 }] });
  assert.deepEqual((await k.goi("trang-chan/may", { ds: [{ trang: M, tinhTrang: "mo" }] })).trang, []);
  assert.equal((await q<{ may_thay: string }>(`select may_thay from ve_trang_chan where device_id = $1`, [n.may]))[0].may_thay, "chua_co");
  assert.equal((await lam(ve)).trangThai, "chua_xin");
});
