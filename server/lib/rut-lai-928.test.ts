// #928 — nhận lời mời người nhà an toàn: «Không nhận» (từ chối), rút lại «Mang các bé theo» / «Bỏ nhà cũ» trong 7 ngày về ĐÚNG như trước,
// máy mồ côi về trạng thái an toàn + báo Ba Mẹ. Qua API /api/m/* trên PGlite thật; dữ liệu nhà gieo vào MỌI bảng có family_id.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyM } = await import("./api-m.ts");
const { q } = await import("./db.ts");
const tv = await import("./thanh-vien.ts");
const rl = await import("./rut-lai-nha.ts");
const { gieo, demBang } = await import("./test-fixtures/gieo-nha.ts");

type Kq = { status: number; body: any };
let soIp = 0;
const m = async (duong: string, o: { tok?: string; body?: unknown } = {}): Promise<Kq> => {
  const req = new Request(`http://app.vidu/api/m/${duong}`, {
    method: o.body === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", "x-real-ip": `10.9.0.${++soIp % 250}`, ...(o.tok ? { authorization: `Bearer ${o.tok}` } : {}) },
    body: o.body === undefined ? undefined : JSON.stringify(o.body),
  });
  const r = await xuLyM(req, duong.split("/"));
  return { status: r.status, body: await r.json() };
};
let soDt = 0;
const sdt = () => `0955${String(++soDt).padStart(6, "0")}`;
async function dangKy(ten: string, so = sdt()) {
  const otp = await m("otp", { body: { dinhDanh: so } });
  const r = await m("dang-ky", { body: { dinhDanh: so, ma: otp.body.ma, ten, matKhau: "matkhau123" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return { tok: r.body.token as string, so };
}
const famCua = async (tok: string) => {
  const id = (await m("toi", { tok })).body.baMe.id;
  return { id, fam: (await q<{ family_id: string }>(`select family_id from parents where id = $1`, [id]))[0].family_id };
};
const moi = async (tok: string, so: string, quyen = "ba_me") => (await m("thanh-vien/moi", { tok, body: { dinhDanh: so, quyen, tenGoi: "Người nhà" } })).body.id as string;
const luatCua = async (fam: string) => (await q<{ child_id: string; muc: string; loai: string }>(
  `select child_id, muc, loai from app_rules where family_id = $1 order by child_id, muc`, [fam])).map((x) => `${x.child_id}|${x.muc}|${x.loai}`);

test("#928 mọi bảng chuyển nhà có khoá để rút lại", () => {
  for (const b of [...tv.BANG_CHUYEN_NHA, "alerts"]) assert.ok(rl.KHOA_BANG[b], `KHOA_BANG thiếu ${b}`);
});

test("#928 «Không nhận, ở lại nhà của tôi»: nhà, bé, máy giữ nguyên; lời mời bị từ chối, không dùng lại được", async () => {
  const a = await dangKy("Mẹ Ngọc"), b = await dangKy("Ba Phúc");
  const { fam: famA } = await famCua(a.tok), { id: idB, fam: famB } = await famCua(b.tok);
  const conB = (await m("con", { tok: b.tok, body: { ten: "Bé Phúc" } })).body.id;
  await gieo(famB, conB, `may-${idB}`, idB);
  const truoc = await demBang(famB);
  const id = await moi(a.tok, b.so);
  assert.equal((await m("moi/cho-toi", { tok: b.tok })).body.ds.length, 1);
  const r = await m("moi/tu-choi", { tok: b.tok, body: { id } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await famCua(b.tok)).fam, famB);
  assert.deepEqual(await demBang(famB), truoc, "nhà mình không đổi gì");
  const lm = (await q<{ tu_choi_luc: Date | null; huy_luc: Date | null; dung_luc: Date | null }>(`select tu_choi_luc, huy_luc, dung_luc from loi_moi where id = $1`, [id]))[0];
  assert.ok(lm.tu_choi_luc && lm.huy_luc && !lm.dung_luc);
  assert.equal((await m("moi/cho-toi", { tok: b.tok })).body.ds.length, 0, "lời mời không còn hiện");
  assert.equal((await m("moi/nhan", { tok: b.tok, body: { id, huong: "mang_theo" } })).status >= 400, true, "lời mời đã từ chối không nhận lại được");
  assert.equal((await q(`select 1 from events where family_id = $1 and loai = 'tu_choi_loi_moi'`, [famA])).length, 1, "nhà mời biết bị từ chối");
  // lời mời của người khác (không gửi tới số mình) không từ chối được
  const c = await dangKy("Cô Khác");
  const idC = await moi(a.tok, c.so);
  assert.equal((await m("moi/tu-choi", { tok: b.tok, body: { id: idC } })).status, 404);
});

test("#928 rút lại «Mang các bé theo» trong 7 ngày: bé, máy, luật, sổ sao, dữ liệu về đúng nhà cũ; nhà mời như trước", async () => {
  const a = await dangKy("Mẹ Thu"), b = await dangKy("Ba Hải");
  const { fam: famA } = await famCua(a.tok), { id: idB, fam: famB } = await famCua(b.tok);
  const conA = (await m("con", { tok: a.tok, body: { ten: "Bé Thu" } })).body.id;
  const conB = (await m("con", { tok: b.tok, body: { ten: "Bé Hải" } })).body.id;
  const mayB = `may-${idB}`;
  const dem = await gieo(famB, conB, mayB, idB);
  await q(`insert into points(id, child_id, delta, loai, ly_do) values ('p928', $1, 9, 'nhiem_vu', 'x')`, [conB]);
  await q(`insert into app_rules(family_id, child_id, muc, ten, loai) values ($1, '', 'youtube.com', 'YouTube', 'giai_tri'), ($2, '', 'roblox.exe', 'Roblox', 'giai_tri')`, [famA, famB]);
  const tokenHash = (await q<{ token_hash: string }>(`select token_hash from devices where id = $1`, [mayB]))[0].token_hash;
  const truocA = await demBang(famA), truocB = await demBang(famB);
  const luatA = await luatCua(famA), luatB = await luatCua(famB);
  const vaiB = (await q<{ vai: string }>(`select vai from parents where id = $1`, [idB]))[0].vai;

  const r = await m("moi/nhan", { tok: b.tok, body: { id: await moi(a.tok, b.so), huong: "mang_theo" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.ok(r.body.rutLaiDen, "trả hạn rút lại");
  assert.equal((await famCua(b.tok)).fam, famA);
  assert.ok((await q(`select 1 from families where id = $1 and cho_xoa_den is not null`, [famB])).length, "nhà cũ còn làm vỏ chờ xoá");
  // trong 7 ngày nhà mời có thêm dữ liệu của bé mang theo ⇒ về theo bé
  await q(`insert into messages(id, family_id, child_id, noi_dung) values ('tin928', $1, $2, 'chào')`, [famA, conB]);
  await q(`insert into tasks(id, family_id, ten, diem, giao_cho) values ('viec928', $1, 'Đọc sách', 5, $2)`, [famA, conB]);
  await q(`insert into tasks(id, family_id, ten, diem) values ('viecA928', $1, 'Việc nhà A', 5)`, [famA]);
  const xem = (await m("moi/rut-lai", { tok: b.tok })).body.rutLai;
  assert.deepEqual([xem.kieu, xem.soBe, xem.soMay], ["mang_theo", 1, 1]);
  // số ngày còn lại tính theo mốc truyền vào (không theo đồng hồ thật)
  const het = Date.parse(r.body.rutLaiDen);
  assert.equal((await rl.xemRutLai({ id: idB, family_id: famA } as never, new Date(het - 6.5 * 86_400_000)))?.conNgay, 7);
  assert.equal((await rl.xemRutLai({ id: idB, family_id: famA } as never, new Date(het - 0.2 * 86_400_000)))?.conNgay, 1);
  // nhà mời trong 7 ngày: máy của nhà mời gắn riêng bé mang theo, bé nhà mời dùng máy mang theo ⇒ rút lại không kéo đồ của nhà mời đi
  await q(`insert into devices(id, family_id, platform, name, token_hash, child_id) values ('mayA928', $1, 'windows', 'Laptop A', 'th-mayA928', $2)`, [famA, conB]);
  await q(`insert into device_children(device_id, child_id, family_id) values ('mayA928', $1, $2)`, [conB, famA]);
  await q(`insert into events(id, family_id, child_id, device_id, loai) values ('evA928', $1, $2, $3, 'doi_nguoi_may')`, [famA, conA, mayB]);

  const rr = await m("moi/rut-lai", { tok: b.tok, body: {} });
  assert.equal(rr.status, 200, JSON.stringify(rr.body));
  assert.equal((await famCua(b.tok)).fam, famB);
  assert.equal((await q<{ vai: string }>(`select vai from parents where id = $1`, [idB]))[0].vai, vaiB, "quyền cũ");
  assert.equal((await m("toi", { tok: b.tok })).body.baMe.laChuNha, true);
  assert.equal((await q(`select 1 from families where id = $1 and cho_xoa_den is null`, [famB])).length, 1, "bỏ mốc xoá");
  const sauB = await demBang(famB), sauA = await demBang(famA);
  for (const t of tv.BANG_CHUYEN_NHA) {
    if (t === "events") { assert.ok(sauB[t] >= dem[t], "events về thiếu"); continue; }
    const them = t === "messages" || t === "tasks" ? 1 : 0;                    // dòng mới của bé trong 7 ngày về theo bé
    assert.equal(sauB[t], truocB[t] + them, `bảng ${t} nhà cũ không về đúng`);
    assert.equal(sauA[t], truocA[t] + (t === "tasks" || t === "devices" ? 1 : 0), `bảng ${t} nhà mời không như trước`);
  }
  assert.deepEqual(await luatCua(famB), luatB, "luật nhà cũ (cả luật «cả nhà») về nguyên văn");
  assert.deepEqual(await luatCua(famA), luatA, "luật nhà mời như trước");
  const may = (await q<{ family_id: string; token_hash: string; child_id: string | null }>(`select family_id, token_hash, child_id from devices where id = $1`, [mayB]))[0];
  assert.deepEqual([may.family_id, may.token_hash, may.child_id], [famB, tokenHash, conB], "máy về nhà cũ, token giữ nguyên, vẫn gắn bé");
  assert.equal((await q(`select 1 from points where child_id = $1 and delta = 9`, [conB])).length, 1, "sổ sao còn");
  assert.deepEqual((await m("gia-dinh", { tok: a.tok })).body.con.map((c: any) => c.id), [conA], "nhà mời chỉ còn bé của mình");
  assert.deepEqual((await m("gia-dinh", { tok: b.tok })).body.con.map((c: any) => c.id), [conB]);
  assert.equal((await q<{ family_id: string }>(`select family_id from devices where id = 'mayA928'`))[0].family_id, famA, "máy của nhà mời ở lại");
  assert.equal((await q<{ family_id: string }>(`select family_id from events where id = 'evA928'`))[0].family_id, famA, "dữ liệu bé nhà mời ở lại");
  assert.equal((await q(`select 1 from device_children where device_id = 'mayA928'`)).length, 0, "nối lệch nhà được bỏ");
  // không còn rút lại lần hai; cron không xoá nhà đã rút lại
  assert.equal((await m("moi/rut-lai", { tok: b.tok, body: {} })).status, 409);
  await rl.donNhaChoXoa(new Date("2099-01-01T00:00:00Z"));
  assert.equal((await q(`select 1 from families where id = $1`, [famB])).length, 1);
});

test("#928 rút lại «Bỏ nhà cũ»: nhà cũ còn nguyên trong 7 ngày, về lại đúng như trước", async () => {
  const a = await dangKy("Mẹ Yến"), b = await dangKy("Ba Long");
  const { fam: famA } = await famCua(a.tok), { id: idB, fam: famB } = await famCua(b.tok);
  const conB = (await m("con", { tok: b.tok, body: { ten: "Bé Long" } })).body.id;
  await gieo(famB, conB, `may-${idB}`, idB);
  await q(`delete from devices where family_id = $1`, [famB]);
  await q(`delete from dns_thiet_bi where family_id = $1`, [famB]);
  const truoc = await demBang(famB);
  // lời mời nhà cũ còn chờ ⇒ bị huỷ (không ai vào được vỏ nhà)
  const moiCu = (await m("thanh-vien/moi", { tok: b.tok, body: { quyen: "trong_giup" } })).body.id;
  const r = await m("moi/nhan", { tok: b.tok, body: { id: await moi(a.tok, b.so), huong: "bo_nha_cu" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await famCua(b.tok)).fam, famA);
  assert.ok((await q(`select 1 from loi_moi where id = $1 and huy_luc is not null`, [moiCu])).length, "lời mời nhà cũ bị huỷ");
  assert.equal((await m("moi/rut-lai", { tok: b.tok })).body.rutLai.kieu, "bo");
  const rr = await m("moi/rut-lai", { tok: b.tok, body: {} });
  assert.equal(rr.status, 200, JSON.stringify(rr.body));
  assert.equal((await famCua(b.tok)).fam, famB);
  const sau = await demBang(famB);
  for (const t of Object.keys(truoc)) if (!["events", "loi_moi", "audit"].includes(t)) assert.equal(sau[t], truoc[t], `bảng ${t} không như trước`);
  assert.deepEqual((await m("gia-dinh", { tok: b.tok })).body.con.map((c: any) => c.id), [conB]);
  assert.equal((await m("gia-dinh", { tok: a.tok })).body.con.length, 0);
  assert.ok((await q(`select 1 from loi_moi where id = $1 and huy_luc is null`, [moiCu])).length, "lời mời nhà cũ còn hạn mở lại");
});

test("#928 rút lại không bỏ nhà mời không người lớn: còn bé / máy của nhà mời ⇒ chặn; mình là chủ nhà ⇒ chuyển cho Ba Mẹ còn lại", async () => {
  const a = await dangKy("Mẹ Kim"), b = await dangKy("Ba Lâm"), c = await dangKy("Bà Nhàn");
  const { id: idA, fam: famA } = await famCua(a.tok), { id: idB, fam: famB } = await famCua(b.tok), { fam: famC } = await famCua(c.tok);
  await m("con", { tok: a.tok, body: { ten: "Bé Kim" } });
  const conB = (await m("con", { tok: b.tok, body: { ten: "Bé Lâm" } })).body.id;
  await gieo(famB, conB, `may-${idB}`, idB);
  assert.equal((await m("moi/nhan", { tok: b.tok, body: { id: await moi(a.tok, b.so), huong: "mang_theo" } })).status, 200);
  // A (chủ nhà mời) sang nhà C; chủ nhà famA chuyển cho B
  await q(`update parents set family_id = $2 where id = $1`, [idA, famC]);
  await q(`update families set chu_id = $2 where id = $1`, [famA, idB]);
  const chan = await m("moi/rut-lai", { tok: b.tok, body: {} });
  assert.deepEqual([chan.status, chan.body.error], [409, "can_nguoi_giu_nha"]);
  assert.equal((await famCua(b.tok)).fam, famA, "chưa đổi gì");
  // có Ba Mẹ khác vào nhà mời ⇒ rút lại được, chủ nhà chuyển cho người đó
  const d = await dangKy("Ba Dũng");
  assert.equal((await m("moi/nhan", { tok: d.tok, body: { id: await moi(b.tok, d.so) } })).status, 200);
  const idD = (await famCua(d.tok)).id;
  const rr = await m("moi/rut-lai", { tok: b.tok, body: {} });
  assert.equal(rr.status, 200, JSON.stringify(rr.body));
  assert.equal((await famCua(b.tok)).fam, famB);
  assert.equal((await q<{ chu_id: string }>(`select chu_id from families where id = $1`, [famA]))[0].chu_id, idD);
});

test("#928 quá 7 ngày: không rút lại được, cron xoá hẳn nhà cũ", async () => {
  const a = await dangKy("Mẹ Hạnh"), b = await dangKy("Ba Tín");
  const { id: idB, fam: famB } = await famCua(b.tok);
  const conB = (await m("con", { tok: b.tok, body: { ten: "Bé Tín" } })).body.id;
  await gieo(famB, conB, `may-${idB}`, idB);
  const r = await m("moi/nhan", { tok: b.tok, body: { id: await moi(a.tok, b.so), huong: "mang_theo" } });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const sau8 = new Date(Date.parse(r.body.rutLaiDen) + 86_400_000);      // mốc cron truyền vào: sau hạn rút lại một ngày
  // hạn trôi qua (đưa mốc về quá khứ thay vì chờ đồng hồ thật)
  const bmB = { id: idB, ten: "Ba Tín", family_id: (await famCua(b.tok)).fam } as never;
  assert.equal(await rl.xemRutLai(bmB, sau8), null);
  await assert.rejects(rl.rutLai(bmB, sau8), (e: any) => e.ma === "khong_rut_lai_duoc" || e.code === "khong_rut_lai_duoc" || /rút lại/.test(e.message));
  assert.equal(await rl.donNhaChoXoa(sau8) >= 1, true);
  assert.equal((await q(`select 1 from families where id = $1`, [famB])).length, 0);
  assert.equal((await q(`select 1 from devices where id = $1`, [`may-${idB}`])).length, 1, "máy đã mang theo không bị xoá theo nhà cũ");
});

test("#928 máy mồ côi: nhà không còn người lớn ⇒ giữ luật bé + báo người lớn đã rời; nhà không còn bé ⇒ chờ gán + báo; báo một lần", async () => {
  const a = await dangKy("Mẹ Mai"), b = await dangKy("Ba Đông");
  const { fam: famA } = await famCua(a.tok), { id: idB, fam: famB } = await famCua(b.tok);
  const conB = (await m("con", { tok: b.tok, body: { ten: "Bé Đông" } })).body.id;
  await gieo(famB, conB, `may-${idB}`, idB);
  // dữ liệu cũ (trước #877): người lớn duy nhất đã sang nhà khác, máy + bé ở lại không ai quản lý
  await q(`update parents set family_id = $2 where id = $1`, [idB, famA]);
  await q(`insert into events(id, family_id, loai, nguoi) values ('roi928', $1, 'roi_nha', $2)`, [famB, idB]);
  const ds = await rl.quetMayMoCoi([famB]);
  assert.deepEqual(ds, [{ id: `may-${idB}`, ly_do: "khong_nguoi_lon" }]);
  const may = (await q<{ child_id: string | null; khoa_may: Record<string, unknown> }>(`select child_id, khoa_may from devices where id = $1`, [`may-${idB}`]))[0];
  assert.equal(may.child_id, conB, "máy giữ luật của bé (không mở thêm)");
  assert.equal((await q(`select 1 from alerts where family_id = $1 and loai = 'may_mo_coi'`, [famA])).length, 1, "người lớn đã rời được báo ở nhà hiện tại");
  assert.deepEqual(await rl.quetMayMoCoi([famB]), [], "không báo lặp");

  // nhà còn Ba Mẹ nhưng không còn bé: máy ghép từ lâu ⇒ chờ gán (dùng chung, không bé) + báo
  const c = await dangKy("Mẹ Vân");
  const { id: idC, fam: famC } = await famCua(c.tok);
  const conC = (await m("con", { tok: c.tok, body: { ten: "Bé Vân" } })).body.id;
  await gieo(famC, conC, `may-${idC}`, idC);
  await q(`update devices set created_at = '2026-01-01T00:00:00Z' where id = $1`, [`may-${idC}`]);
  await q(`delete from children where id = $1`, [conC]);
  const ds2 = await rl.quetMayMoCoi([famC], new Date("2026-06-01T00:00:00Z"));
  assert.deepEqual(ds2, [{ id: `may-${idC}`, ly_do: "khong_be" }]);
  const mc = (await q<{ child_id: string | null; dung_chung: boolean }>(`select child_id, dung_chung from devices where id = $1`, [`may-${idC}`]))[0];
  assert.deepEqual([mc.child_id, mc.dung_chung], [null, true], "máy chờ Ba Mẹ gán bé");
  assert.equal((await q(`select 1 from alerts where family_id = $1 and loai = 'may_mo_coi'`, [famC])).length, 1);
});

test("#928 sau «Mang các bé theo» / «Bỏ nhà cũ» không có máy mồ côi", async () => {
  const a = await dangKy("Mẹ Sen"), b = await dangKy("Ba Sơn");
  const { fam: famA } = await famCua(a.tok), { id: idB, fam: famB } = await famCua(b.tok);
  const conB = (await m("con", { tok: b.tok, body: { ten: "Bé Sơn" } })).body.id;
  await gieo(famB, conB, `may-${idB}`, idB);
  assert.equal((await m("moi/nhan", { tok: b.tok, body: { id: await moi(a.tok, b.so), huong: "mang_theo" } })).status, 200);
  assert.deepEqual(await rl.quetMayMoCoi([famA, famB]), []);
  const may = (await q<{ family_id: string; khoa_may: Record<string, unknown> }>(`select family_id, khoa_may from devices where id = $1`, [`may-${idB}`]))[0];
  assert.equal(may.family_id, famA);
  assert.notEqual(may.khoa_may?.khoa_ngay, true, "máy vẫn được quản lý bình thường");
});

test("#928 mời ra người vừa mang các bé vào (còn hạn rút lại) ⇒ họ về nhà cũ cùng các bé", async () => {
  const a = await dangKy("Mẹ Quế"), b = await dangKy("Ba Tùng");
  const { id: idB, fam: famB } = await famCua(b.tok), { fam: famA } = await famCua(a.tok);
  const conB = (await m("con", { tok: b.tok, body: { ten: "Bé Tùng" } })).body.id;
  await gieo(famB, conB, `may-${idB}`, idB);
  assert.equal((await m("moi/nhan", { tok: b.tok, body: { id: await moi(a.tok, b.so), huong: "mang_theo" } })).status, 200);
  const r = await m(`thanh-vien/${idB}/moi-ra`, { tok: a.tok, body: {} });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await q<{ family_id: string }>(`select family_id from parents where id = $1`, [idB]))[0].family_id, famB);
  assert.equal((await q<{ family_id: string }>(`select family_id from children where id = $1`, [conB]))[0].family_id, famB, "bé về nhà cũ");
  assert.equal((await m("gia-dinh", { tok: a.tok })).body.con.length, 0);
  assert.equal(famA === famB, false);
});

test("#928 rút lại khi nhà mời chỉ còn mình, không bé / máy khác ⇒ nhà mời bị xoá, không bỏ nhà rỗng", async () => {
  const a = await dangKy("Mẹ Hồng"), b = await dangKy("Ba Nam");
  const { id: idA, fam: famA } = await famCua(a.tok), { id: idB, fam: famB } = await famCua(b.tok), { fam: famX } = await famCua((await dangKy("Cô X")).tok);
  const conB = (await m("con", { tok: b.tok, body: { ten: "Bé Nam" } })).body.id;
  await gieo(famB, conB, `may-${idB}`, idB);
  assert.equal((await m("moi/nhan", { tok: b.tok, body: { id: await moi(a.tok, b.so), huong: "mang_theo" } })).status, 200);
  await q(`update parents set family_id = $2 where id = $1`, [idA, famX]);
  assert.equal((await m("moi/rut-lai", { tok: b.tok, body: {} })).status, 200);
  assert.equal((await q(`select 1 from families where id = $1`, [famA])).length, 0);
});
