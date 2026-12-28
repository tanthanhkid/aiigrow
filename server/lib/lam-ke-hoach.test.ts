// #1464 — con LÀM kế hoạch đã duyệt: chặn trước ngày đầu / sau ngày cuối / đủ số lần, nhờ làm lại, duyệt sau hạn, chọn lại, xoá.
// Đi qua đúng hàm định tuyến của con (xuLyConSao) và Ba Mẹ (xuLyKeHoachM); mốc giờ truyền vào, không dùng đồng hồ thật.
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const { xuLyKeHoachM } = await import("./ke-hoach.ts");
const { xuLyConSao } = await import("./api-sao.ts");
const { batLoi } = await import("./api.ts");
const g = await import("./gia-dinh.ts");
const nv = await import("./nhiem-vu.ts");
const { nopKhay, tongQuan } = await import("./hoc-vien.ts");
const { soDu } = await import("./vi.ts");
const { newId, one, q } = await import("./db.ts");
const { anhGia, taoNha } = await import("./test-fixtures/nha.ts");

type Kq = { status: number; body: any };
type Nha = { fam: string; bm: string; con: string };
const luc = (iso: string) => new Date(iso);
const NOW = luc("2026-12-28T03:00:00Z");               // thứ Hai 28/12/2026, 10:00 giờ VN
const CUOI = luc("2027-01-03T16:59:59Z");              // Chủ Nhật 03/01, 23:59:59 giờ VN
const HET = luc("2027-01-03T17:00:00Z");               // đúng 0 giờ thứ Hai 04/01
const doc = async (r: Response | null): Promise<Kq> => { assert.ok(r, "không có đường này"); return { status: r.status, body: await r.json() }; };
const yc = (duong: string, body?: unknown) => new Request(`http://app.vidu/${duong}`, { method: body === undefined ? "GET" : "POST" });
const cua = async (con: string, duong: string, body?: Record<string, unknown>, now = NOW): Promise<Kq> => {
  try { return await doc(await xuLyConSao(con, null, yc(duong, body), duong.split("/"), body ?? {}, { now })); } catch (e) { return doc(batLoi(e)); }
};
const bme = async (nha: Nha, duong: string, body?: Record<string, unknown>, now = NOW): Promise<Kq> => {
  try { return await doc(await xuLyKeHoachM({ id: nha.bm, family_id: nha.fam }, yc(duong, body), duong.split("/"), body ?? {}, now)); } catch (e) { return doc(batLoi(e)); }
};
const loiCua = (r: Kq) => [r.status, r.body.error];
const RUA = { ten: "Rửa chén", soLan: 3, cach: "anh" }, VIET = { ten: "Viết thư cho bà", soLan: 1, cach: "van_ban" };

async function nhaMoi(tz?: string): Promise<Nha> {
  const nha = await taoNha("Lan", tz);
  return { ...nha, con: await g.taoCon(nha.fam, { ten: "An" }) };
}
let so = 0;
/** Con lập, Ba Mẹ duyệt (mỗi lần 5 sao; `bo` = số việc cuối bị bỏ). Mặc định tuần 28/12–03/01. */
async function daDuyet(nha: Nha, viec: unknown[] = [RUA], khoang: { loai: string; ngay: string } = { loai: "tuan", ngay: "2026-12-28" }, bo = 0) {
  const k = (await cua(nha.con, "ke-hoach", { khoa: `k${++so}`, ...khoang, viec, gui: true })).body.keHoach;
  const giu = k.viec.slice(0, k.viec.length - bo), thoi = k.viec.slice(k.viec.length - bo);
  const r = await bme(nha, `ke-hoach/${k.id}/duyet`, { ban: 1, viec: giu.map((x: any) => ({ id: x.id, sao: 5 })), bo: bo ? thoi.map((x: any) => x.id) : [] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  return r.body.keHoach;
}
const xem = async (con: string, id: string, now = NOW) => (await cua(con, `ke-hoach/${id}`, undefined, now)).body.keHoach;
const batDau = (con: string, task: string, now = NOW) => cua(con, `nhiem-vu/${task}/bat-dau`, {}, now);
const nop = (con: string, luot: string, now = NOW, b: Record<string, unknown> = { anh: [anhGia(`h${++so}`)] }) => cua(con, `luot/${luot}/nop`, b, now);
/** «Khoe Ba Mẹ» trọn một lần: bắt đầu + nộp hình. → id lượt */
async function khoe(con: string, task: string, now = NOW): Promise<string> {
  const { luot } = (await batDau(con, task, now)).body, r = await nop(con, luot, now);
  assert.deepEqual([r.status, r.body.trang_thai], [200, "cho_duyet"], JSON.stringify(r.body));
  return luot;
}
/** Lượt đang làm đặt thẳng vào CSDL (máy thứ hai, máy giữ lượt cũ). */
async function luotDo(con: string, task: string) {
  const id = newId();
  await q(`insert into submissions(id, task_id, child_id, trang_thai, bat_dau_luc) values ($1,$2,$3,'dang_lam',$4)`, [id, task, con, NOW]);
  return id;
}
const ttLuot = async (id: string) => (await one<{ trang_thai: string }>(`select trang_thai from submissions where id = $1`, [id]))!.trang_thai;

test("trước ngày bắt đầu: gọi thẳng API vẫn 409; đúng 0 giờ ngày đầu thì gửi được", async () => {
  const nha = await nhaMoi(), k = await daDuyet(nha, [RUA], { loai: "tuan", ngay: "2027-01-04" }), task = k.viec[0].taskId;
  assert.deepEqual([k.trangThai, k.batDauLuc, k.viec[0].tinhTrang, k.viec[0].guiDuoc], ["da_duyet", HET.toISOString(), "chua_toi_ngay", false]);
  const r = await batDau(nha.con, task, CUOI);
  assert.deepEqual(loiCua(r), [409, "chua_toi_ngay"]);
  assert.match(r.body.message, /04\/01/);
  const cu = await luotDo(nha.con, task);
  assert.deepEqual(loiCua(await nop(nha.con, cu, CUOI)), [409, "chua_toi_ngay"]);
  assert.equal(await khoe(nha.con, task, HET), cu);
  assert.deepEqual([(await xem(nha.con, k.id, HET)).trangThai, (await xem(nha.con, k.id, HET)).viec[0].luotCho], ["dang_lam", [cu]]);
});

test("ngày cuối: 23:59:59 còn gửi được, đúng 0 giờ hôm sau thì không; bắt đầu trước 0 giờ mà gửi sau 0 giờ cũng không", async () => {
  const nha = await nhaMoi(), k = await daDuyet(nha), task = k.viec[0].taskId;
  await khoe(nha.con, task, CUOI);
  const { luot } = (await batDau(nha.con, task, luc("2027-01-03T16:58:00Z"))).body;
  for (const now of [HET, luc("2027-01-03T17:01:00Z")]) {
    const r = await nop(nha.con, luot, now);
    assert.deepEqual(loiCua(r), [409, "qua_han"]);
    assert.match(r.body.message, /hết hạn/);
    assert.deepEqual(loiCua(await batDau(nha.con, task, now)), [409, "qua_han"]);
  }
  const x = await xem(nha.con, k.id, HET);
  assert.deepEqual([x.trangThai, x.viec[0].tinhTrang, x.viec[0].guiDuoc, x.viec[0].soLanLo, x.viec[0].luotCho.length], ["het_han", "cho_duyet", false, 2, 1]);
});

test("ngày tính theo múi giờ của gia đình", async () => {
  const nha = await nhaMoi("America/New_York");          // NOW = 22:00 Chủ Nhật 27/12 ở New York
  const k = await daDuyet(nha, [RUA], { loai: "ngay", ngay: "2026-12-28" }), task = k.viec[0].taskId;
  assert.deepEqual(loiCua(await batDau(nha.con, task, luc("2026-12-28T04:59:59Z"))), [409, "chua_toi_ngay"]);
  await khoe(nha.con, task, luc("2026-12-28T05:00:00Z"));
  await khoe(nha.con, task, luc("2026-12-29T04:59:59Z"));
  assert.deepEqual(loiCua(await batDau(nha.con, task, luc("2026-12-29T05:00:00Z"))), [409, "qua_han"]);
});

test("việc 3 lần, làm trong cùng một ngày: lần 4 bị chặn; một bài bị từ chối thì gửi lại được", async () => {
  const nha = await nhaMoi(), k = await daDuyet(nha), task = k.viec[0].taskId;
  const v = async (now = NOW) => (await xem(nha.con, k.id, now)).viec[0];
  const a = await khoe(nha.con, task);
  await nv.duyet(nha.fam, a, nha.bm);
  const b = await khoe(nha.con, task);
  let x = await v();
  assert.deepEqual([x.daLam, x.saoDuoc, x.luotCho, x.tinhTrang, x.guiDuoc], [1, 5, [b], "cho_duyet", true]);
  const c = await khoe(nha.con, task);
  x = await v();
  assert.deepEqual([x.daLam, x.luotCho, x.tinhTrang, x.guiDuoc], [1, [b, c], "cho_duyet", false]);
  assert.deepEqual(loiCua(await batDau(nha.con, task)), [409, "du_so_lan"]);
  // máy khác còn giữ một lượt đang làm: không mở tiếp, không gửi được
  const thua = await luotDo(nha.con, task);
  assert.deepEqual(loiCua(await batDau(nha.con, task)), [409, "du_so_lan"]);
  assert.deepEqual(loiCua(await nop(nha.con, thua)), [409, "du_so_lan"]);
  await nv.tuChoi(nha.fam, b, nha.bm, "Chưa sạch", false, luc("2026-12-28T04:00:00Z"));
  // #1466: lỗi da_nop nói rõ lượt đang chờ hay đã bị từ chối ⇒ app không báo «đã gửi» nhầm
  for (const [s, tt] of [[b, "tu_choi"], [c, "cho_duyet"]]) {
    const r = await nop(nha.con, s);
    assert.deepEqual([...loiCua(r), r.body.trangThai], [409, "da_nop", tt]);
  }
  x = await v();
  assert.deepEqual([x.luotCho, x.guiDuoc, x.tuChoi], [[c], true, { lyDo: "Chưa sạch", luc: "2026-12-28T04:00:00.000Z" }]);
  const d = await khoe(nha.con, task, luc("2026-12-28T05:00:00Z"));
  assert.equal((await v()).tuChoi, null);
  await nv.duyet(nha.fam, c, nha.bm);
  await nv.duyet(nha.fam, d, nha.bm);
  const ke = await xem(nha.con, k.id);
  assert.deepEqual([ke.viec[0].tinhTrang, ke.viec[0].guiDuoc, ke.daLam, ke.tongLan, ke.saoDuoc, ke.saoToiDa], ["xong", false, 3, 3, 15, 15]);
  assert.deepEqual(loiCua(await batDau(nha.con, task)), [409, "du_so_lan"]);
});

test("Ba Mẹ nhờ làm lại: con thấy lời nhắn, gửi lại khi còn hạn (vẫn là lần đó); hết hạn thì không gửi được nữa", async () => {
  const nha = await nhaMoi(), k = await daDuyet(nha, [{ ...RUA, soLan: 1 }, { ...RUA, ten: "Lau bàn" }]), [t1, t2] = k.viec.map((x: any) => x.taskId);
  const a = await khoe(nha.con, t1);
  await nv.nhoLamLai(nha.fam, a, nha.bm, { lyDo: "Mờ", loiNhan: "Chụp rõ hơn nhé" }, NOW);
  const v = (await xem(nha.con, k.id)).viec[0];
  assert.deepEqual([v.tinhTrang, v.guiDuoc, v.lamLai], ["lam_lai", true, { luot: a, loiNhan: "Chụp rõ hơn nhé", lyDo: "Mờ" }]);
  assert.equal((await batDau(nha.con, t1)).body.luot, a);
  assert.equal((await nop(nha.con, a, CUOI)).status, 200);
  // nhờ làm lại / bổ sung trước hạn, con gửi sau hạn
  const b = await khoe(nha.con, t2), c = await khoe(nha.con, t2);
  await nv.nhoLamLai(nha.fam, b, nha.bm, {}, NOW);
  await nv.tuChoi(nha.fam, c, nha.bm, "Thiếu một góc", true, NOW);
  for (const s of [b, c]) assert.deepEqual(loiCua(await nop(nha.con, s, HET)), [409, "qua_han"]);
  assert.deepEqual(loiCua(await batDau(nha.con, t2, HET)), [409, "qua_han"]);
  const het = (await xem(nha.con, k.id, HET)).viec[1];
  assert.deepEqual([het.tinhTrang, het.guiDuoc, het.lamLai, het.soLanLo], ["het_han", false, null, 3]);
  // đã hết hạn thì Ba Mẹ không nhờ làm lại được nữa (con không gửi lại được), vẫn từ chối / duyệt được
  await assert.rejects(nv.nhoLamLai(nha.fam, a, nha.bm, {}, HET), { ma: "ke_hoach_het_han" });
  await assert.rejects(nv.tuChoi(nha.fam, a, nha.bm, "Mờ", true, HET), { ma: "ke_hoach_het_han" });
  assert.equal(await ttLuot(a), "cho_duyet");
  await nv.tuChoi(nha.fam, a, nha.bm, "Mờ", false, HET);
  assert.equal(await ttLuot(a), "tu_choi");
});

for (const tuDuyet of [0, 1]) test(`gửi trước hạn, Ba Mẹ duyệt sau hạn: cộng đủ sao; cron không tự hết hạn / tự duyệt bài của kế hoạch (nv_tu_duyet_qua_han = ${tuDuyet})`, async () => {
  const nha = await nhaMoi();
  await q(`update families set cau_hinh = $2::text::jsonb where id = $1`, [nha.fam, JSON.stringify({ nv_tu_duyet_qua_han: tuDuyet })]);
  const k = await daDuyet(nha), task = k.viec[0].taskId;
  const thuong = await nv.taoNv(nha.fam, { ten: "Đánh răng", diem: 7, bang_chung: "xong", giao_cho: nha.con });
  const a = await khoe(nha.con, task, CUOI), b = await nv.batDau(nha.con, thuong, CUOI);
  await nv.nop(nha.con, b, {}, CUOI);
  const muon = luc("2027-01-20T03:00:00Z");
  await nv.quetQuaHan(muon);
  await nv.quetQuaHan(muon);
  assert.deepEqual([await ttLuot(a), await ttLuot(b)], ["cho_duyet", tuDuyet ? "duoc_duyet" : "het_han"]);      // nhiệm vụ thường vẫn theo luật cũ
  assert.equal((await q(`select 1 from alerts where family_id = $1 and loai = 'nhac_duyet' and khoa = $2`, [nha.fam, `nhac:${a}`])).length, 1);
  assert.ok((await nv.choDuyet(nha.fam)).some((x) => x.id === a && x.sao === 5));
  const truoc = await soDu(nha.con);
  await assert.rejects(nv.duyet(nha.fam, a, nha.bm, { diem: 9 }), { ma: "sao_theo_ke_hoach" });
  await nv.duyet(nha.fam, a, nha.bm, { diem: 5 });
  assert.equal(await soDu(nha.con), truoc + 5);
  const x = await xem(nha.con, k.id, muon);
  assert.deepEqual([x.trangThai, x.saoDuoc, x.viec[0].daLam, x.viec[0].tinhTrang, x.viec[0].soLanLo], ["het_han", 5, 1, "het_han", 2]);
});

test("mất mạng tới lúc hết hạn mới gửi: không nhận, báo hết hạn, kể cả khi cron đã đóng lượt", async () => {
  const nha = await nhaMoi(), k = await daDuyet(nha, [RUA, { ...RUA, ten: "Lau bàn" }]);
  const a: string = (await batDau(nha.con, k.viec[0].taskId, CUOI)).body.luot, b: string = (await batDau(nha.con, k.viec[1].taskId, CUOI)).body.luot;
  assert.deepEqual(loiCua(await nop(nha.con, a, HET)), [409, "qua_han"]);
  const sau = luc("2027-01-06T03:00:00Z");
  await nv.quetQuaHan(sau);
  assert.equal(await ttLuot(b), "het_han");
  const r = await nop(nha.con, b, sau);
  assert.deepEqual(loiCua(r), [409, "qua_han"]);
  assert.match(r.body.message, /Kế hoạch đã hết hạn/);
  assert.equal((await q(`select 1 from evidence where child_id = $1`, [nha.con])).length, 0);
});

test("xoá: đang làm / sắp tới bị từ chối; hết hạn thì ẩn với con, ví sao, bài đã gửi và màn của Ba Mẹ còn nguyên", async () => {
  const nha = await nhaMoi(), em = await g.taoCon(nha.fam, { ten: "Bình" });
  const k = await daDuyet(nha), toi = await daDuyet(nha, [RUA], { loai: "tuan", ngay: "2027-01-11" }), task = k.viec[0].taskId;
  const a = await khoe(nha.con, task), b = await khoe(nha.con, task);
  await nv.duyet(nha.fam, a, nha.bm);
  const dang = await cua(nha.con, `ke-hoach/${k.id}/xoa`, {});
  assert.deepEqual([...loiCua(dang), dang.body.trangThai], [409, "chua_het_han", "dang_lam"]);
  assert.deepEqual(loiCua(await cua(nha.con, `ke-hoach/${toi.id}/xoa`, {})), [409, "chua_het_han"]);
  assert.deepEqual(loiCua(await cua(em, `ke-hoach/${k.id}/xoa`, {}, HET)), [404, "khong_thay"]);
  const vi = await soDu(nha.con);
  assert.deepEqual((await cua(nha.con, `ke-hoach/${k.id}/xoa`, {}, HET)).body, { ok: true });
  assert.deepEqual((await cua(nha.con, `ke-hoach/${k.id}/xoa`, {}, HET)).body, { ok: true });          // bấm lại vì mất phản hồi
  assert.deepEqual(loiCua(await cua(em, `ke-hoach/${k.id}/xoa`, {}, HET)), [404, "khong_thay"]);
  assert.equal(await soDu(nha.con), vi);
  assert.deepEqual((await cua(nha.con, "ke-hoach", undefined, HET)).body.ds.map((x: any) => x.id), [toi.id]);
  assert.deepEqual(loiCua(await cua(nha.con, `ke-hoach/${k.id}`, undefined, HET)), [404, "khong_thay"]);
  const bm = (await bme(nha, `ke-hoach/${k.id}`, undefined, HET)).body.keHoach;
  assert.deepEqual([bm.trangThai, bm.daLam, bm.saoDuoc, bm.viec[0].luotCho], ["het_han", 1, 5, [b]]);
  assert.ok((await bme(nha, "ke-hoach", undefined, HET)).body.ds.some((x: any) => x.id === k.id));
  await nv.duyet(nha.fam, b, nha.bm);                     // bài gửi trước hạn còn chờ: vẫn duyệt và cộng sao
  assert.equal(await soDu(nha.con), vi + 5);
});

test("chọn lại kế hoạch hết hạn: bản mới chờ duyệt, không chép sao và việc Ba Mẹ đã bỏ; bản cũ còn nguyên", async () => {
  const nha = await nhaMoi(), em = await g.taoCon(nha.fam, { ten: "Bình" });
  const cu = await daDuyet(nha, [RUA, VIET, { ...RUA, ten: "Tưới cây" }], undefined, 1);
  await nv.duyet(nha.fam, await khoe(nha.con, cu.viec[0].taskId), nha.bm);
  const lap = { khoa: "chon-lai", loai: "tuan", ngay: "2027-01-04", chonLaiTu: cu.id, gui: true };
  assert.deepEqual(loiCua(await cua(nha.con, "ke-hoach", { ...lap, ngay: "2027-01-11" })), [409, "chua_het_han"]);
  assert.deepEqual(loiCua(await cua(em, "ke-hoach", lap, HET)), [404, "khong_thay"]);
  assert.deepEqual(loiCua(await cua(nha.con, "ke-hoach", { ...lap, ngay: "2026-12-28" }, HET)), [400, "khoang_da_qua"]);
  const truoc = await xem(nha.con, cu.id, HET);
  const r = await cua(nha.con, "ke-hoach", lap, HET), moi = r.body.keHoach;
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([moi.trangThai, moi.ban, moi.daDuyet, moi.chonLaiTu, moi.tuNgay, moi.saoToiDa, moi.saoDuoc], ["cho_duyet", 1, false, cu.id, "2027-01-04", null, 0]);
  assert.deepEqual(moi.viec.map((x: any) => [x.ten, x.soLan, x.cach, x.sao, x.taskId, x.daLam]), [["Rửa chén", 3, "anh", null, null, 0], ["Viết thư cho bà", 1, "van_ban", null, null, 0]]);
  assert.deepEqual(await xem(nha.con, cu.id, HET), truoc);
  assert.equal((await cua(nha.con, "ke-hoach", lap, HET)).body.keHoach.id, moi.id);          // bấm hai lần ⇒ một kế hoạch
  // con sửa trên màn rồi mới gửi
  const sua = (await cua(nha.con, "ke-hoach", { ...lap, khoa: "chon-lai-sua", viec: [{ ...RUA, soLan: 1 }] }, HET)).body.keHoach;
  assert.deepEqual([sua.viec.length, sua.viec[0].soLan, sua.chonLaiTu], [1, 1, cu.id]);
});

test("nhiệm vụ mỗi ngày vẫn chạy như trước: giới hạn ngày riêng, không cộng lẫn với kế hoạch; việc kế hoạch không hiện ở máy bản cũ", async () => {
  const nha = await nhaMoi(), k = await daDuyet(nha);
  const thuong = await nv.taoNv(nha.fam, { ten: "Rửa chén", diem: 7, bang_chung: "anh", giao_cho: nha.con, toi_da_ngay: 1, phut_toi_thieu: 10 });
  await khoe(nha.con, k.viec[0].taskId);
  await khoe(nha.con, k.viec[0].taskId);
  const { luot } = (await batDau(nha.con, thuong)).body;
  assert.deepEqual(loiCua(await nop(nha.con, luot)), [409, "chua_du_gio"]);
  assert.equal((await nop(nha.con, luot, luc("2026-12-28T03:10:00Z"))).status, 200);
  assert.deepEqual(loiCua(await batDau(nha.con, thuong, luc("2026-12-28T04:00:00Z"))), [409, "du_hom_nay"]);
  assert.equal((await batDau(nha.con, thuong, luc("2026-12-29T03:00:00Z"))).status, 200);
  assert.deepEqual((await nv.nvCuaCon(nha.con, NOW, { kemTuCham: true })).map((x) => x.id), [thuong]);
  assert.deepEqual((await tongQuan(nha.con, NOW)).nhiemVu.map((x) => x.id), [thuong]);
});

test("cách khoe đúng như con đã chọn, cả trên máy tính; bé khác không làm hộ được", async () => {
  const nha = await nhaMoi(), em = await g.taoCon(nha.fam, { ten: "Bình" });
  const k = await daDuyet(nha, [{ ten: "Đọc truyện", soLan: 1, cach: "ghi_am" }, VIET]), [doc1, viet] = k.viec.map((x: any) => x.taskId);
  assert.deepEqual(loiCua(await batDau(em, doc1)), [404, "khong_thay"]);
  const a = (await batDau(nha.con, doc1)).body.luot, b = (await batDau(nha.con, viet)).body.luot;
  await assert.rejects(nopKhay(nha.con, a, {}, NOW), { ma: "thieu_ghi_am" });
  assert.deepEqual(await nopKhay(nha.con, a, { ghiAm: { mime: "audio/mpeg", base64: Buffer.from("tieng-doc").toString("base64") } }, NOW), { trangThai: "cho_duyet", nghiTrung: false });
  assert.deepEqual(loiCua(await nop(nha.con, b, NOW, {})), [400, "thieu_chu"]);
  assert.equal((await nop(nha.con, b, NOW, { ghiChu: "Con viết thư kể chuyện ở lớp" })).status, 200);
});
