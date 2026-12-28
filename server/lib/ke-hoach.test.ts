// #1461 «Kế hoạch của con» — phần máy chủ: lập, gửi, sửa, duyệt, nhờ sửa. Đi qua đúng hàm định tuyến của con (xuLyConSao) và Ba Mẹ (xuLyKeHoachM),
// mốc giờ truyền vào (không dùng đồng hồ thật).
import { test } from "node:test";
import assert from "node:assert/strict";

(process.env as Record<string, string>).NODE_ENV = "test";
delete process.env.DATABASE_URL;
const kh = await import("./ke-hoach.ts");
const { xuLyConSao } = await import("./api-sao.ts");
const { xuLyM } = await import("./api-m.ts");
const { batLoi } = await import("./api.ts");
const { taoPhien } = await import("./auth.ts");
const g = await import("./gia-dinh.ts");
const nv = await import("./nhiem-vu.ts");
const push = await import("./push.ts");
const { tinCho } = await import("./hoc-vien.ts");
const { dsThongBao, idGomVao, thongBaoDayDu } = await import("./thong-bao.ts");
const { canDeY } = await import("./can-de-y.ts");
const { cauSuKien } = await import("./nhat-ky-ca-nha.ts");
const { chepThietLap } = await import("./chep-thiet-lap.ts");
const { xemDanhMuc } = await import("./danh-muc-viec.ts");
const { newId, one, q } = await import("./db.ts");
const { taoBaMe, taoNha } = await import("./test-fixtures/nha.ts");

type Kq = { status: number; body: any };
const NOW = new Date("2026-12-28T03:00:00.000Z");      // thứ Hai 28/12/2026, 10:00 giờ VN
const luc = (iso: string) => new Date(iso);
const doc = async (r: Response | null): Promise<Kq> => { assert.ok(r, "không có đường này"); return { status: r.status, body: await r.json() }; };
const yc = (duong: string, body?: unknown) => new Request(`http://app.vidu/${duong}`, { method: body === undefined ? "GET" : "POST" });
const tach = (duong: string) => duong.split("?")[0].split("/");
const cua = async (con: string, duong: string, body?: Record<string, unknown>, now = NOW, khay = false): Promise<Kq> => {
  try { return await doc(await xuLyConSao(con, null, yc(duong, body), tach(duong), body ?? {}, { khay, now })); } catch (e) { return doc(batLoi(e)); }
};
const bme = async (nha: { fam: string; bm: string }, duong: string, body?: Record<string, unknown>, now = NOW): Promise<Kq> => {
  try { return await doc(await kh.xuLyKeHoachM({ id: nha.bm, family_id: nha.fam }, yc(duong, body), tach(duong), body ?? {}, now)); } catch (e) { return doc(batLoi(e)); }
};
const loiCua = (r: Kq) => [r.status, r.body.error];
const VIEC = [{ ten: "Rửa chén", soLan: 3, cach: "anh" }, { ten: "Đọc truyện", soLan: 2, cach: "ghi_am" }, { ten: "Viết thư cho bà", soLan: 1, cach: "van_ban" }, { ten: "Tưới cây", soLan: 5, cach: "anh" }];
let soKhoa = 0;
async function nhaMoi() {
  const nha = await taoNha();
  return { ...nha, con: await g.taoCon(nha.fam, { ten: "An" }) };
}
/** Lập và gửi luôn một kế hoạch tuần này. */
async function daGui(con: string, viec: unknown[] = VIEC, them: Record<string, unknown> = {}) {
  const r = await cua(con, "ke-hoach", { khoa: `k${++soKhoa}`, loai: "tuan", ngay: "2026-12-28", viec, gui: true, ...them });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.keHoach.trangThai, r.body.keHoach.ban], ["cho_duyet", 1]);
  return r.body.keHoach;
}
const duyetHet = (k: any, sao = 5) => ({ ban: k.ban, viec: k.viec.map((x: any) => ({ id: x.id, sao })) });
/** Sự kiện do CSDL ghi giờ thật ⇒ kéo về mốc của test, để test chạy ngày nào cũng như nhau. */
const suKienLuc = (fam: string, l = NOW) => q(`update events set created_at = $2 where family_id = $1`, [fam, l]);
const suKien = async (fam: string, loai: string) => (await q<{ chi_tiet: any }>(`select chi_tiet from events where family_id = $1 and loai = $2 order by seq`, [fam, loai])).map((x) => x.chi_tiet);

test("khoảng thời gian: ngày, tuần (thứ Hai → Chủ Nhật, vắt năm mới), tháng (tháng 2 thường và nhuận)", () => {
  assert.deepEqual(kh.khoangCua("ngay", "2026-12-31"), { loai: "ngay", tuNgay: "2026-12-31", denNgay: "2026-12-31" });
  for (const d of ["2026-12-28", "2026-12-31", "2027-01-03"]) assert.deepEqual(kh.khoangCua("tuan", d), { loai: "tuan", tuNgay: "2026-12-28", denNgay: "2027-01-03" }, d);
  assert.deepEqual(kh.khoangCua("thang", "2027-02-10"), { loai: "thang", tuNgay: "2027-02-01", denNgay: "2027-02-28" });
  assert.equal(kh.khoangCua("thang", "2028-02-29").denNgay, "2028-02-29");
  assert.equal(kh.khoangCua("thang", "2026-12-15").denNgay, "2026-12-31");
  assert.deepEqual([kh.tenKhoang(kh.khoangCua("ngay", "2026-12-31")), kh.tenKhoang(kh.khoangCua("tuan", "2026-12-31")), kh.tenKhoang(kh.khoangCua("thang", "2027-02-10"))],
    ["ngày 31/12", "tuần 28/12–03/01", "tháng 02/2027"]);
});

test("mốc chọn nhanh theo múi giờ gia đình, không theo UTC", () => {
  const m = kh.mocKeHoach(luc("2026-12-31T17:30:00Z"), "Asia/Ho_Chi_Minh");        // 00:30 ngày 01/01 ở VN
  assert.deepEqual([m.homNay, m.ngayMai, m.tuanNay.tuNgay, m.tuanToi.tuNgay, m.thangNay.denNgay, m.thangToi.denNgay],
    ["2027-01-01", "2027-01-02", "2026-12-28", "2027-01-04", "2027-01-31", "2027-02-28"]);
  assert.equal(kh.mocKeHoach(luc("2026-12-31T17:30:00Z"), "America/New_York").homNay, "2026-12-31");
});

test("lập đủ 3 loại: đúng ngày đầu, ngày cuối, hạn; khoảng đã qua hoặc ngày sai bị từ chối", async () => {
  const { con } = await nhaMoi();
  const ca = [["ngay", "2026-12-28", "2026-12-28", "2026-12-28", "2026-12-28T17:00:00.000Z"], ["ngay", "2027-01-20", "2027-01-20", "2027-01-20", "2027-01-20T17:00:00.000Z"],
    ["tuan", "2026-12-30", "2026-12-28", "2027-01-03", "2027-01-03T17:00:00.000Z"], ["thang", "2027-02-10", "2027-02-01", "2027-02-28", "2027-02-28T17:00:00.000Z"]];
  for (const [loai, ngay, tu, den, han] of ca) {
    const r = await cua(con, "ke-hoach", { khoa: `k${++soKhoa}`, loai, ngay, viec: VIEC });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const k = r.body.keHoach;
    assert.deepEqual([k.loai, k.tuNgay, k.denNgay, k.han, k.trangThai, k.ban], [loai, tu, den, han, "nhap", 0]);
  }
  const lap = (b: Record<string, unknown>) => cua(con, "ke-hoach", { khoa: `k${++soKhoa}`, viec: VIEC, ...b });
  assert.deepEqual(loiCua(await lap({ loai: "ngay", ngay: "2026-12-27" })), [400, "khoang_da_qua"]);
  assert.deepEqual(loiCua(await lap({ loai: "tuan", ngay: "2026-12-27" })), [400, "khoang_da_qua"]);
  assert.deepEqual(loiCua(await lap({ loai: "thang", ngay: "2026-11-30" })), [400, "khoang_da_qua"]);
  assert.deepEqual(loiCua(await lap({ loai: "ngay", ngay: "2027-02-30" })), [400, "ngay_sai"]);
  assert.deepEqual(loiCua(await lap({ loai: "ngay", ngay: "2029-01-01" })), [400, "khoang_qua_xa"]);
  assert.deepEqual(loiCua(await lap({ loai: "nam", ngay: "2027-01-01" })), [400, "loai_sai"]);
  assert.deepEqual(loiCua(await cua(con, "ke-hoach", { loai: "ngay", ngay: "2026-12-28" })), [400, "thieu_khoa"]);
});

test("việc: thiếu tên, số lần, cách khoe sai bị từ chối; gửi kế hoạch không có việc bị từ chối", async () => {
  const { con, ...nha } = await nhaMoi();
  const lap = (viec: unknown, them = {}) => cua(con, "ke-hoach", { khoa: `k${++soKhoa}`, loai: "ngay", ngay: "2026-12-28", viec, ...them });
  assert.deepEqual(loiCua(await lap([{ ten: "  ", soLan: 1, cach: "anh" }])), [400, "thieu_ten"]);
  for (const soLan of [0, -1, 1.5, "3", null]) assert.deepEqual(loiCua(await lap([{ ten: "Vẽ", soLan, cach: "anh" }])), [400, "so_lan_sai"]);
  for (const cach of ["xong", "tu_dong", undefined, "constructor"]) assert.deepEqual(loiCua(await lap([{ ten: "Vẽ", soLan: 1, cach }])), [400, "cach_sai"]);
  assert.deepEqual(loiCua(await lap([], { gui: true })), [400, "chua_co_viec"]);
  const nhap = (await lap([])).body.keHoach;
  assert.deepEqual(loiCua(await cua(con, `ke-hoach/${nhap.id}/gui`, { ban: 0 })), [400, "chua_co_viec"]);
  assert.equal((await suKien(nha.fam, "gui_ke_hoach")).length, 0);
});

test("nháp: con sửa được, Ba Mẹ không thấy; gửi rồi thì Ba Mẹ thấy và có thông báo", async () => {
  const { con, ...nha } = await nhaMoi();
  const k = (await cua(con, "ke-hoach", { khoa: "nhap1", loai: "ngay", ngay: "2026-12-29", viec: [VIEC[0]] })).body.keHoach;
  const sua = await cua(con, `ke-hoach/${k.id}`, { loai: "thang", ngay: "2027-01-05", viec: [{ ...k.viec[0], soLan: 9 }, VIEC[1]] });
  assert.deepEqual([sua.body.keHoach.tuNgay, sua.body.keHoach.viec.map((x: any) => x.soLan), sua.body.keHoach.viec[0].id], ["2027-01-01", [9, 2], k.viec[0].id]);
  assert.deepEqual((await bme(nha, "ke-hoach")).body.ds, []);
  assert.deepEqual(loiCua(await bme(nha, `ke-hoach/${k.id}`)), [404, "khong_thay"]);
  assert.deepEqual(loiCua(await bme(nha, `ke-hoach/${k.id}/duyet`, { ban: 0, viec: [] })), [404, "khong_thay"]);
  const gui = await cua(con, `ke-hoach/${k.id}/gui`, { ban: 0 }, NOW, true);          // cùng đường trên máy tính
  assert.deepEqual([gui.body.keHoach.trangThai, gui.body.keHoach.ban, gui.body.keHoach.doi], ["cho_duyet", 1, null]);
  const ds = (await bme(nha, `ke-hoach?con=${con}&trangThai=cho_duyet`)).body.ds;
  assert.deepEqual(ds.map((x: any) => [x.id, x.tenCon, x.viec.length]), [[k.id, "An", 2]]);
  assert.deepEqual(loiCua(await cua(con, `ke-hoach/${k.id}`, { viec: [] })), [409, "da_gui"]);
  assert.deepEqual((await suKien(nha.fam, "gui_ke_hoach")).map((x) => [x.ke_hoach, x.khoang, x.so_viec]), [[k.id, "tháng 01/2027", 2]]);
});

test("duyệt cả 4 việc: sao theo mỗi lần làm, chưa cộng sao, tạo dòng tasks đúng hạn; duyệt rồi không ai sửa được", async () => {
  const { con, ...nha } = await nhaMoi();
  const k = await daGui(con);
  const r = await bme(nha, `ke-hoach/${k.id}/duyet`, duyetHet(k));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.deepEqual([r.body.keHoach.trangThai, r.body.keHoach.daDuyet, r.body.keHoach.suaDuoc, r.body.keHoach.saoToiDa], ["dang_lam", true, false, 55]);
  const tasks = await q<any>(`select ten, diem, bang_chung, giao_cho, han, family_id from tasks where ke_hoach_id = $1 order by ten`, [k.id]);
  assert.equal(tasks.length, 4);
  for (const t of tasks) assert.deepEqual([t.diem, t.giao_cho, t.family_id, new Date(t.han).toISOString()], [5, con, nha.fam, "2027-01-03T17:00:00.000Z"]);
  assert.equal((await one<{ n: number }>(`select count(*)::int as n from ke_hoach_viec v join tasks t on t.id = v.task_id where v.ke_hoach_id = $1 and t.ten = v.ten and t.bang_chung = v.cach`, [k.id]))!.n, 4);
  assert.equal((await one<{ n: number }>(`select count(*)::int as n from points where child_id = $1 and loai = 'nhiem_vu'`, [con]))!.n, 0);
  // con sửa sau khi duyệt, kể cả gửi lại y nguyên ⇒ 409
  assert.deepEqual(loiCua(await cua(con, `ke-hoach/${k.id}/gui`, { ban: 1, viec: [VIEC[0]] })), [409, "da_duyet"]);
  assert.deepEqual(loiCua(await cua(con, `ke-hoach/${k.id}/gui`, { ban: 0, viec: k.viec })), [409, "da_duyet"]);
  assert.deepEqual(loiCua(await cua(con, `ke-hoach/${k.id}`, { viec: [VIEC[0]] })), [409, "da_duyet"]);
  assert.deepEqual(loiCua(await bme(nha, `ke-hoach/${k.id}/nho-sua`, { ban: 1, viec: [k.viec[0].id], loiNhan: "Bớt nhé" })), [409, "da_xu_ly"]);
  // Ba Mẹ sửa việc của kế hoạch qua đường nhiệm vụ thường ⇒ không thấy
  const task = (await one<{ id: string }>(`select id from tasks where ke_hoach_id = $1 limit 1`, [k.id]))!.id;
  await assert.rejects(nv.suaNv(nha.fam, task, { diem: 99 }), { ma: "khong_thay" });
  await assert.rejects(nv.luuNv(nha.fam, task, { apCho: [con] }), { ma: "khong_thay" });
});

test("duyệt 3 bỏ 1: việc bị bỏ vẫn lưu và báo con; bỏ cả 4, thiếu sao, sao sai bị từ chối", async () => {
  const { con, ...nha } = await nhaMoi();
  const k = await daGui(con), id = k.viec.map((x: any) => x.id), duyet = (b: Record<string, unknown>) => bme(nha, `ke-hoach/${k.id}/duyet`, { ban: 1, ...b });
  assert.deepEqual(loiCua(await duyet({ viec: [], bo: id })), [400, "con_it_nhat_mot"]);
  assert.deepEqual(loiCua(await duyet({ viec: [{ id: id[0], sao: 5 }] })), [400, "sao_sai"]);
  for (const sao of [0, 1.5, 1001, "5", null]) assert.deepEqual(loiCua(await duyet({ viec: [{ id: id[0], sao }], bo: id.slice(1) })), [400, "sao_sai"]);
  assert.deepEqual(loiCua(await duyet({ viec: [{ id: id[0], sao: 5 }], bo: id })), [400, "viec_sai"]);
  assert.deepEqual(loiCua(await duyet({ viec: [{ id: "la", sao: 5 }], bo: id.slice(1) })), [400, "viec_sai"]);
  assert.deepEqual(loiCua(await bme(nha, `ke-hoach/${k.id}/duyet`, { viec: [] })), [400, "thieu_ban"]);
  assert.equal((await one<{ n: number }>(`select count(*)::int as n from tasks where ke_hoach_id = $1`, [k.id]))!.n, 0);
  const r = await duyet({ viec: [{ id: id[0], sao: 5 }, { id: id[1], sao: 10 }, { id: id[2], sao: 1 }], bo: [id[3]] });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.keHoach.saoToiDa, 3 * 5 + 2 * 10 + 1);
  const cuaCon = (await cua(con, `ke-hoach/${k.id}`)).body.keHoach;
  assert.deepEqual(cuaCon.viec.map((x: any) => [x.ten, x.baMeBo, x.sao]), [["Rửa chén", false, 5], ["Đọc truyện", false, 10], ["Viết thư cho bà", false, 1], ["Tưới cây", true, null]]);
  assert.equal((await one<{ n: number }>(`select count(*)::int as n from tasks where ke_hoach_id = $1`, [k.id]))!.n, 3);
  const tin = (await tinCho(con)).ds.find((x) => x.loai === "duyet_ke_hoach");
  assert.deepEqual([tin?.tieu, tin?.noi], ["Ba Mẹ đã duyệt kế hoạch tuần 28/12–03/01", "Ba Mẹ bỏ 1 việc: «Tưới cây»"]);
});

test("nhờ sửa: phải chọn việc và có lời nhắn (chỉ dấu cách coi như trống); con thấy lời nhắn rồi gửi lại", async () => {
  const { con, ...nha } = await nhaMoi();
  const k = await daGui(con), a = k.viec[0].id, nho = (b: Record<string, unknown>) => bme(nha, `ke-hoach/${k.id}/nho-sua`, { ban: 1, ...b });
  assert.deepEqual(loiCua(await nho({ viec: [a] })), [400, "thieu_loi_nhan"]);
  assert.deepEqual(loiCua(await nho({ viec: [a], loiNhan: " \n\u00a0 " })), [400, "thieu_loi_nhan"]);
  assert.deepEqual(loiCua(await nho({ viec: [], loiNhan: "Bớt nhé" })), [400, "chua_chon_viec"]);
  assert.deepEqual(loiCua(await nho({ viec: ["la"], loiNhan: "Bớt nhé" })), [400, "viec_sai"]);
  assert.equal((await nho({ viec: [a], loiNhan: " Bớt còn 2 lần nhé " })).status, 200);
  const xem = (await cua(con, `ke-hoach/${k.id}`)).body.keHoach;
  assert.deepEqual([xem.trangThai, xem.loiNhan, xem.nguoiXuLy, xem.suaDuoc, xem.viec.map((x: any) => x.canSua)], ["can_sua", "Bớt còn 2 lần nhé", "Lan", true, [true, false, false, false]]);
  assert.equal((await tinCho(con)).ds.find((x) => x.loai === "nho_sua_ke_hoach")?.noi, "«Bớt còn 2 lần nhé»");
  // đang chờ con sửa ⇒ chưa duyệt được
  assert.deepEqual(loiCua(await bme(nha, `ke-hoach/${k.id}/duyet`, duyetHet(k))), [409, "da_xu_ly"]);
  assert.deepEqual(loiCua(await cua(con, `ke-hoach/${k.id}/gui`, { ban: 1 })), [409, "chua_doi"]);
  const lai = await cua(con, `ke-hoach/${k.id}/gui`, { ban: 1, viec: [{ ...k.viec[0], soLan: 2 }, ...k.viec.slice(1)] });
  assert.deepEqual([lai.body.keHoach.trangThai, lai.body.keHoach.ban, lai.body.keHoach.loiNhan, lai.body.keHoach.viec.some((x: any) => x.canSua)], ["cho_duyet", 2, null, false]);
});

test("con đang mở màn sửa thì Ba Mẹ nhờ sửa ⇒ 409 duoc_nho_sua, không ghi gì, lời nhắn còn nguyên (#1463)", async () => {
  const { con, ...nha } = await nhaMoi();
  const k = await daGui(con), viec = [{ ...k.viec[0], soLan: 2 }, ...k.viec.slice(1)];
  assert.equal((await bme(nha, `ke-hoach/${k.id}/nho-sua`, { ban: 1, viec: [k.viec[0].id], loiNhan: "Bớt nhé" })).status, 200);
  const r = await cua(con, `ke-hoach/${k.id}/gui`, { ban: 1, trangThai: "cho_duyet", viec });
  assert.deepEqual([...loiCua(r), r.body.ban, r.body.trangThai], [409, "duoc_nho_sua", 1, "can_sua"]);
  const xem = (await cua(con, `ke-hoach/${k.id}`)).body.keHoach;
  assert.deepEqual([xem.trangThai, xem.ban, xem.loiNhan, xem.viec[0].soLan, xem.viec[0].canSua], ["can_sua", 1, "Bớt nhé", 3, true]);
  assert.equal((await suKien(nha.fam, "gui_lai_ke_hoach")).length, 0);
  // đã đọc lời nhắn (app thấy can_sua) ⇒ gửi được; app không gửi trường này chạy như cũ (test «nhờ sửa» ở trên)
  const lai = await cua(con, `ke-hoach/${k.id}/gui`, { ban: 1, trangThai: "can_sua", viec });
  assert.deepEqual([lai.status, lai.body.keHoach.trangThai, lai.body.keHoach.ban], [200, "cho_duyet", 2]);
  // đang chờ duyệt thật ⇒ trường này không cản
  const nua = await cua(con, `ke-hoach/${k.id}/gui`, { ban: 2, trangThai: "cho_duyet", viec: viec.slice(1) });
  assert.deepEqual([nua.status, nua.body.keHoach.ban], [200, 3]);
});

test("con sửa lúc chờ duyệt: tăng bản, lưu đổi / thêm / bỏ; Ba Mẹ đang xem bản 1 mà duyệt hoặc nhờ sửa ⇒ 409, không duyệt nhầm", async () => {
  const { con, ...nha } = await nhaMoi();
  const k = await daGui(con), v = k.viec;
  const r = await cua(con, `ke-hoach/${k.id}/gui`, { ban: 1, loai: "tuan", ngay: "2027-01-04", viec: [{ ...v[0], soLan: 2 }, v[1], v[2], { ten: "Gấp đồ", soLan: 1, cach: "anh" }] }, luc("2026-12-28T04:00:00Z"));
  assert.equal(r.status, 200, JSON.stringify(r.body));
  for (const [ten, b] of [["duyet", duyetHet(k)], ["nho-sua", { ban: 1, viec: [v[0].id], loiNhan: "Bớt nhé" }]] as const) {
    const cu = await bme(nha, `ke-hoach/${k.id}/${ten}`, b);
    assert.deepEqual([...loiCua(cu), cu.body.ban], [409, "da_sua_ban_moi", 2]);
  }
  assert.equal((await one<{ n: number }>(`select count(*)::int as n from tasks where ke_hoach_id = $1`, [k.id]))!.n, 0);
  const x = (await bme(nha, `ke-hoach/${k.id}`)).body.keHoach;
  assert.deepEqual([x.trangThai, x.ban, x.tuNgay], ["cho_duyet", 2, "2027-01-04"]);
  assert.deepEqual(x.viec.map((y: any) => [y.ten, y.nhan]), [["Rửa chén", "doi"], ["Đọc truyện", null], ["Viết thư cho bà", null], ["Gấp đồ", "moi"]]);
  assert.deepEqual(x.doi.doi, [{ id: v[0].id, truoc: { ten: "Rửa chén", soLan: 3, cach: "anh" }, sau: { ten: "Rửa chén", soLan: 2, cach: "anh" } }]);
  assert.deepEqual([x.doi.them.map((y: any) => y.ten), x.doi.bo.map((y: any) => y.ten), x.doi.khoang.truoc.tuNgay, x.doi.khoang.sau.tuNgay], [["Gấp đồ"], ["Tưới cây"], "2026-12-28", "2027-01-04"]);
  assert.deepEqual(x.lichSu.map((y: any) => [y.ban, y.luc, y.doi === null]), [[1, NOW.toISOString(), true], [2, "2026-12-28T04:00:00.000Z", false]]);
  assert.equal((await suKien(nha.fam, "gui_lai_ke_hoach")).length, 1);
  const d = await bme(nha, `ke-hoach/${k.id}/duyet`, duyetHet(x));
  assert.deepEqual([d.status, d.body.keHoach.trangThai, d.body.keHoach.batDauSau], [200, "da_duyet", 7]);
  // máy khác của con còn giữ bản 1, gửi nội dung khác ⇒ không ghi đè
  const k2 = await daGui(con);
  await cua(con, `ke-hoach/${k2.id}/gui`, { ban: 1, viec: k2.viec.slice(0, 2) });
  assert.deepEqual(loiCua(await cua(con, `ke-hoach/${k2.id}/gui`, { ban: 1, viec: k2.viec.slice(0, 3) })), [409, "da_sua_ban_moi"]);
});

test("hai người lớn duyệt cùng lúc: một lần thành công, người kia được báo đã xử lý", async () => {
  const { con, ...nha } = await nhaMoi();
  const ba = await taoBaMe(nha.fam, "Hùng");
  const k = await daGui(con);
  const kq = await Promise.all([nha.bm, ba].map((bm) => bme({ fam: nha.fam, bm }, `ke-hoach/${k.id}/duyet`, duyetHet(k))));
  assert.deepEqual(kq.map((x) => x.status).sort(), [200, 409]);
  const thua = kq.find((x) => x.status === 409)!;
  assert.deepEqual([thua.body.error, thua.body.trangThai, thua.body.laToi], ["da_xu_ly", "da_duyet", false]);
  assert.ok(["Lan", "Hùng"].includes(thua.body.nguoiXuLy));
  assert.equal((await one<{ n: number }>(`select count(*)::int as n from tasks where ke_hoach_id = $1`, [k.id]))!.n, 4);
  assert.equal((await suKien(nha.fam, "duyet_ke_hoach")).length, 1);
});

test("bấm gửi hai lần liền: một kế hoạch, một thông báo (lập mới, gửi nháp, gửi lại)", async () => {
  const { con, ...nha } = await nhaMoi();
  const lap = { khoa: "hai-lan", loai: "ngay", ngay: "2026-12-28", viec: VIEC, gui: true };
  const [a, b] = await Promise.all([cua(con, "ke-hoach", lap), cua(con, "ke-hoach", lap)]);
  assert.deepEqual([a.status, b.status, a.body.keHoach.id === b.body.keHoach.id, b.body.keHoach.ban], [200, 200, true, 1]);
  assert.equal((await cua(con, "ke-hoach")).body.ds.length, 1);
  assert.equal((await suKien(nha.fam, "gui_ke_hoach")).length, 1);
  const n = (await cua(con, "ke-hoach", { ...lap, khoa: "nhap-hai-lan", gui: false })).body.keHoach;
  const gui = { ban: 0, viec: [...VIEC, { ten: "Quét nhà", soLan: 1, cach: "anh" }] };          // việc mới chưa có id
  const g2 = await Promise.all([cua(con, `ke-hoach/${n.id}/gui`, gui), cua(con, `ke-hoach/${n.id}/gui`, gui)]);
  assert.deepEqual(g2.map((x) => [x.status, x.body.keHoach.ban, x.body.keHoach.viec.length]), [[200, 1, 5], [200, 1, 5]]);
  assert.equal((await suKien(nha.fam, "gui_ke_hoach")).length, 2);
  const lai = { ban: 1, viec: VIEC.slice(0, 2) };
  const g3 = await Promise.all([cua(con, `ke-hoach/${n.id}/gui`, lai), cua(con, `ke-hoach/${n.id}/gui`, lai)]);
  assert.deepEqual(g3.map((x) => [x.status, x.body.keHoach.ban]), [[200, 2], [200, 2]]);
  assert.equal((await suKien(nha.fam, "gui_lai_ke_hoach")).length, 1);
});

test("con nhà khác, bé khác trong nhà, gia đình khác: không thấy và không làm được gì", async () => {
  const { con, ...nha } = await nhaMoi(), khac = await nhaMoi();
  const em = await g.taoCon(nha.fam, { ten: "Bình" });
  const k = await daGui(con);
  for (const c of [em, khac.con]) {
    assert.deepEqual((await cua(c, "ke-hoach")).body.ds, []);
    assert.deepEqual(loiCua(await cua(c, `ke-hoach/${k.id}`)), [404, "khong_thay"]);
    assert.deepEqual(loiCua(await cua(c, `ke-hoach/${k.id}`, { viec: [] })), [404, "khong_thay"]);
    assert.deepEqual(loiCua(await cua(c, `ke-hoach/${k.id}/gui`, { ban: 1, viec: [VIEC[0]] })), [404, "khong_thay"]);
  }
  assert.deepEqual((await bme(khac, `ke-hoach?con=${con}`)).body.ds, []);
  assert.deepEqual(loiCua(await bme(khac, `ke-hoach/${k.id}`)), [404, "khong_thay"]);
  assert.deepEqual(loiCua(await bme(khac, `ke-hoach/${k.id}/duyet`, duyetHet(k))), [404, "khong_thay"]);
  assert.deepEqual(loiCua(await bme(khac, `ke-hoach/${k.id}/nho-sua`, { ban: 1, viec: [k.viec[0].id], loiNhan: "x" })), [404, "khong_thay"]);
  // id việc của kế hoạch khác không chen vào được
  const k2 = await daGui(em, [VIEC[0]]);
  assert.deepEqual(loiCua(await cua(em, `ke-hoach/${k2.id}/gui`, { ban: 1, viec: [{ ...k.viec[1] }] })), [400, "viec_sai"]);
});

test("tới hạn mà chưa duyệt ⇒ hết hạn đúng 0 giờ hôm sau; duyệt trễ khi còn trong khoảng vẫn được", async () => {
  const { con, ...nha } = await nhaMoi();
  const k = await daGui(con), k2 = await daGui(con);
  const phutCuoi = luc("2027-01-03T16:59:00Z"), quaHan = luc("2027-01-03T17:00:00Z");
  assert.equal((await cua(con, `ke-hoach/${k.id}`, undefined, phutCuoi)).body.keHoach.trangThai, "cho_duyet");
  const x = (await cua(con, `ke-hoach/${k.id}`, undefined, quaHan)).body.keHoach;
  assert.deepEqual([x.trangThai, x.daDuyet, x.suaDuoc, x.conNgay], ["het_han", false, false, 0]);
  assert.deepEqual(loiCua(await bme(nha, `ke-hoach/${k.id}/duyet`, duyetHet(k), quaHan)), [409, "het_han"]);
  assert.deepEqual(loiCua(await bme(nha, `ke-hoach/${k.id}/nho-sua`, { ban: 1, viec: [k.viec[0].id], loiNhan: "x" }, quaHan)), [409, "het_han"]);
  assert.deepEqual(loiCua(await cua(con, `ke-hoach/${k.id}/gui`, { ban: 1, viec: [VIEC[0]] }, quaHan)), [409, "het_han"]);
  const tre = await bme(nha, `ke-hoach/${k2.id}/duyet`, duyetHet(k2), phutCuoi);
  assert.deepEqual([tre.status, tre.body.keHoach.trangThai, tre.body.keHoach.conNgay], [200, "dang_lam", 1]);
  assert.equal((await bme(nha, `ke-hoach/${k2.id}`, undefined, quaHan)).body.keHoach.trangThai, "het_han");
});

test("nhiệm vụ mỗi ngày không lẫn việc của kế hoạch, cả khi con đang làm dở việc đó", async () => {
  const { con, ...nha } = await nhaMoi(), tok = await taoPhien(nha.bm);
  const em = await g.taoCon(nha.fam, { ten: "Bình" });
  await nv.taoNv(nha.fam, { ten: "Đánh răng", diem: 5, bang_chung: "xong", giao_cho: con });
  const k = await daGui(con);
  assert.equal((await bme(nha, `ke-hoach/${k.id}/duyet`, duyetHet(k))).status, 200);
  await q(`update tasks set han = null where ke_hoach_id = $1`, [k.id]);       // không nhờ hạn (theo giờ thật) mà lọt qua phép thử
  assert.deepEqual((await nv.nvCuaCon(con, NOW, { kemTuCham: true })).map((x) => x.ten), ["Đánh răng"]);
  const r = await xuLyM(new Request("http://app.vidu/api/m/nhiem-vu", { headers: { authorization: `Bearer ${tok}` } }), ["nhiem-vu"]);
  assert.deepEqual((await r.json()).ds.map((x: any) => x.ten), ["Đánh răng"]);
  assert.ok(!(await tinCho(con)).ds.some((x) => x.loai === "nhiem_vu_moi" || (x.loai === "giao_nhiem_vu" && x.noi.includes("Rửa chén"))));
  assert.ok(!JSON.stringify(await xemDanhMuc(nha.fam, con, true)).includes("Viết thư cho bà"));
  await nv.chanTrungTen(nha.fam, "Rửa chén", [con]);                              // Ba Mẹ vẫn giao được việc thường cùng tên
  const task = (await one<{ id: string }>(`select id from tasks where ke_hoach_id = $1 and ten = 'Rửa chén'`, [k.id]))!.id;
  await nv.batDau(con, task, NOW);                                                // làm bài của kế hoạch: lam-ke-hoach.test.ts
  assert.deepEqual((await nv.nvCuaCon(con, NOW, { kemTuCham: true })).map((x) => x.ten), ["Đánh răng"]);
  // «Giống <con trước>» thay việc của Con đích: việc kế hoạch không bị xoá, không bị chép sang bé khác
  await chepThietLap(nha.fam, con, { tu: em }, nha.bm);
  await chepThietLap(nha.fam, em, { tu: con }, nha.bm);
  const con4 = await q<{ giao_cho: string; bat: boolean }>(`select giao_cho, bat from tasks where family_id = $1 and ten in ('Rửa chén', 'Đọc truyện', 'Viết thư cho bà', 'Tưới cây')`, [nha.fam]);
  assert.deepEqual(con4, Array.from({ length: 4 }, () => ({ giao_cho: con, bat: true })));
});

test("quyền: «Chỉ trông con» xem được, không duyệt / nhờ sửa được", async () => {
  const { con, ...nha } = await nhaMoi();
  const k = await daGui(con), tok = await taoPhien(await taoBaMe(nha.fam, "Hoa", "trong_giup"));
  const goi = async (duong: string, body?: unknown) => {
    const r = await xuLyM(new Request(`http://app.vidu/api/m/${duong}`, { method: body ? "POST" : "GET", headers: { authorization: `Bearer ${tok}`, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined }), duong.split("/"));
    return { status: r.status, body: await r.json() as any };
  };
  assert.equal((await goi(`ke-hoach/${k.id}`)).body.keHoach.id, k.id);
  for (const d of ["duyet", "nho-sua"]) assert.deepEqual(loiCua(await goi(`ke-hoach/${k.id}/${d}`, duyetHet(k))), [403, "chi_xem"]);
});

test("thông báo Ba Mẹ: dòng thời gian mở đúng kế hoạch; đẩy theo công tắc của từng người, không đẩy cho «Chỉ trông con»", async () => {
  const { con, ...nha } = await nhaMoi();
  const ba = await taoBaMe(nha.fam, "Hùng"), hoa = await taoBaMe(nha.fam, "Hoa", "trong_giup");
  // gọi thẳng hàm lập (không qua route) để lượt đẩy nền của route không chen vào bộ gửi giả bên dưới
  const k = await kh.lapKeHoach(con, { khoa: "day", loai: "tuan", ngay: "2026-12-28", viec: VIEC, gui: true }, NOW);
  assert.equal(k.vuaGui?.ban, 1);
  const bm = (await one<any>(`select * from parents where id = $1`, [nha.bm]))!;
  await suKienLuc(nha.fam);
  const dong = (await dsThongBao(bm, NOW)).ds.find((x) => x.keHoach === k.id);
  assert.deepEqual([dong?.tieu, dong?.phu, dong?.nhom, dong?.den], ["An gửi kế hoạch tuần 28/12–03/01", "4 việc · chờ Ba Mẹ duyệt", "nhiem_vu", `/cho-duyet?con=${con}`]);
  assert.equal(cauSuKien("gui_ke_hoach", (await suKien(nha.fam, "gui_ke_hoach"))[0], null)?.tieu, "Gửi kế hoạch tuần 28/12–03/01");
  const may: Record<string, string> = { [nha.bm]: "a".repeat(64), [ba]: "b".repeat(64), [hoa]: "c".repeat(64) };
  for (const [id, token] of Object.entries(may)) await push.dangKyPushToken(id, { token, loai: "apns" });
  await q(`insert into ba_me_tb(parent_id, tat) values ($1, '["nhiem_vu"]'::jsonb)`, [ba]);
  const nhan: { token: string; tin: any }[] = [];
  push.datBoGuiPush({ apns: async (token, _moi, tin) => { nhan.push({ token, tin }); return "ok"; } });
  try {
    assert.equal(await kh.dayBaMe({ fam: nha.fam, con, id: k.id, ban: 2, khoang: "tuần 28/12–03/01", soViec: 4 }), 1);
  } finally { push.datBoGuiPush(); }
  assert.deepEqual(nhan.map((x) => [x.token, x.tin.title, x.tin.data.den, x.tin.data.keHoach]), [[may[nha.bm], "An đã sửa kế hoạch tuần 28/12–03/01", "/cho-duyet", k.id]]);
});

test("lập lại cùng mã: y nguyên ⇒ trả bản cũ; con đã sửa thêm ⇒ 409 kèm id, bản để gửi tiếp, không mất việc mới", async () => {
  const { con, ...nha } = await nhaMoi();
  const lap = { khoa: "mat-mang", loai: "tuan", ngay: "2026-12-28", viec: VIEC.slice(0, 2), gui: true };
  const k = (await cua(con, "ke-hoach", lap)).body.keHoach;
  const lai = await cua(con, "ke-hoach", { ...lap, ngay: "2026-12-30" });          // ngày khác trong cùng tuần vẫn là cùng khoảng
  assert.deepEqual([lai.status, lai.body.keHoach.id, lai.body.keHoach.ban], [200, k.id, 1]);
  for (const khac of [{ viec: VIEC.slice(0, 3) }, { ngay: "2027-01-04" }, { loai: "ngay" }]) {
    const r = await cua(con, "ke-hoach", { ...lap, ...khac });
    assert.deepEqual([...loiCua(r), r.body.id, r.body.ban, r.body.trangThai], [409, "da_gui", k.id, 1, "cho_duyet"]);
    assert.deepEqual(r.body.viec, k.viec.map((x: any) => ({ id: x.id, ten: x.ten, soLan: x.soLan, cach: x.cach })));   // #1463: có id để gửi tiếp
  }
  const tiep = await cua(con, `ke-hoach/${k.id}/gui`, { ban: 1, loai: "tuan", ngay: "2026-12-28", viec: VIEC.slice(0, 3) });
  assert.deepEqual([tiep.status, tiep.body.keHoach.ban, tiep.body.keHoach.viec.length], [200, 2, 3]);
  assert.equal((await cua(con, "ke-hoach")).body.ds.length, 1);
  assert.equal((await suKien(nha.fam, "gui_ke_hoach")).length, 1);
});

test("409 da_gui kèm việc có id: app gửi tiếp theo id ⇒ Ba Mẹ chỉ thấy đúng phần đổi (#1463)", async () => {
  const { con } = await nhaMoi();
  const lap = { khoa: "mat-phan-hoi", loai: "tuan", ngay: "2026-12-28", viec: VIEC.slice(0, 2), gui: true };
  const k = (await cua(con, "ke-hoach", lap)).body.keHoach;
  const sua = [{ ...VIEC[0], soLan: 2 }, VIEC[1]];
  const r = await cua(con, "ke-hoach", { ...lap, viec: sua });
  assert.deepEqual(loiCua(r), [409, "da_gui"]);
  const luu = await cua(con, `ke-hoach/${k.id}`, { viec: sua });          // lưu tiếp nháp khi đã gửi: cùng lỗi, cùng các trường
  assert.deepEqual([...loiCua(luu), luu.body.id, luu.body.ban, luu.body.trangThai, luu.body.viec], [409, "da_gui", k.id, 1, "cho_duyet", r.body.viec]);
  const gui = await cua(con, `ke-hoach/${k.id}/gui`, { ban: r.body.ban, viec: sua.map((x, i) => ({ ...x, id: r.body.viec[i].id })) });
  assert.equal(gui.status, 200);
  const d = gui.body.keHoach.doi;
  assert.deepEqual([d.them.length, d.bo.length, d.doi.map((x: any) => [x.id, x.truoc.soLan, x.sau.soLan])], [0, 0, [[k.viec[0].id, 3, 2]]]);
});

test("quá hạn mà chưa duyệt: dòng «chờ Ba Mẹ duyệt» thôi tính vào chuông, theo giờ của nhà (#1463)", async () => {
  const { con, ...nha } = await nhaMoi();
  const bm = (await one<any>(`select * from parents where id = $1`, [nha.bm]))!;
  const k = await daGui(con);
  await suKienLuc(nha.fam);
  const xem = async (now: Date) => {
    const c = await canDeY(nha.fam, now), tb = await thongBaoDayDu(bm, c.ds, now);
    return [tb.ds.find((x) => x.keHoach === k.id)?.moi, tb.soChuaDoc, c.soChuong];
  };
  assert.deepEqual(await xem(luc("2027-01-03T16:59:00Z")), [true, 1, 1]);          // 23:59 Chủ Nhật ở VN: còn duyệt được
  assert.deepEqual(await xem(luc("2027-01-03T17:00:00Z")), [false, 0, 0]);         // sang thứ Hai
});

test("chuông: còn bài chờ duyệt vẫn đếm kế hoạch; dòng thời gian gom đúng kế hoạch; duyệt / nhờ sửa ⇒ số giảm ngay", async () => {
  const { con, ...nha } = await nhaMoi();
  const bm = (await one<any>(`select * from parents where id = $1`, [nha.bm]))!;
  // một bài con đã nộp, đang chờ duyệt
  const bai = await nv.taoNv(nha.fam, { ten: "Đánh răng", diem: 5, bang_chung: "xong", giao_cho: con });
  await q(`insert into submissions(id, task_id, child_id, trang_thai, bat_dau_luc, nop_luc) values ($1,$2,$3,'cho_duyet',$4,$4)`, [newId(), bai, con, NOW]);
  const a = await daGui(con), b = await daGui(con);
  const moc = NOW;
  const xem = async () => { await suKienLuc(nha.fam); const c = await canDeY(nha.fam, NOW); return { c, tb: await thongBaoDayDu(bm, c.ds, moc) }; };
  const dau = await xem();
  const muc = dau.c.ds.filter((x) => x.loai === "ke_hoach");
  assert.deepEqual(muc.map((x) => [x.id, x.keHoach, x.con, x.nut, x.den]).sort(), [a.id, b.id].map((id) => [`ke_hoach:${id}`, id, con, "Duyệt", `/cho-duyet?con=${con}`]).sort());
  assert.deepEqual([muc[0].tieu, muc[0].phu], ["An gửi kế hoạch tuần 28/12–03/01", "10:00 · 4 việc"]);
  assert.deepEqual([dau.c.so.tong, dau.c.so.nopBai, dau.c.so.deY, dau.c.so.keHoach, dau.c.so.viecQua, dau.c.soChuong, dau.c.soTheoCon[con]], [3, 1, 2, 2, 1, 3, 2]);
  // mỗi kế hoạch hiện đúng một lần: ở «Cần Ba Mẹ để ý», dòng thời gian của nó được gom
  assert.deepEqual(dau.tb.ds.filter((x) => x.keHoach).map((x) => x.gom), [true, true]);
  assert.equal(dau.tb.soChuaDoc, 3);
  // không có mục kế hoạch (chỉ còn bài nộp) ⇒ dòng kế hoạch không bị bài nộp gom mất, đọc bài nộp không kéo theo
  const chiBai = dau.c.ds.filter((x) => x.loai === "nop_bai");
  assert.deepEqual((await thongBaoDayDu(bm, chiBai, moc)).ds.filter((x) => x.keHoach).map((x) => x.gom), [false, false]);
  assert.ok(!idGomVao(chiBai[0].id, dau.c.ds, dau.tb.ds).some((id) => dau.tb.ds.find((x) => x.id === id)?.keHoach));
  const dongA = dau.tb.ds.find((x) => x.keHoach === a.id)!.id;
  assert.deepEqual(idGomVao(`ke_hoach:${a.id}`, dau.c.ds, dau.tb.ds), [dongA]);
  await bme(nha, `ke-hoach/${a.id}/duyet`, duyetHet(a));
  const sau1 = await xem();
  assert.deepEqual([sau1.c.soChuong, sau1.tb.soChuaDoc, sau1.c.soTheoCon[con]], [2, 2, 1]);
  await bme(nha, `ke-hoach/${b.id}/nho-sua`, { ban: 1, viec: [b.viec[0].id], loiNhan: "Bớt nhé" });
  const sau2 = await xem();
  assert.deepEqual([sau2.c.soChuong, sau2.tb.soChuaDoc, sau2.c.so.keHoach], [1, 1, 0]);
  // con gửi lại ⇒ lại cần Ba Mẹ; qua hạn ⇒ tự hết
  await cua(con, `ke-hoach/${b.id}/gui`, { ban: 1, viec: b.viec.slice(0, 2) });
  assert.equal((await canDeY(nha.fam, NOW)).ds.find((x) => x.loai === "ke_hoach")?.tieu, "An đã sửa kế hoạch tuần 28/12–03/01");
  assert.equal((await canDeY(nha.fam, luc("2027-01-03T17:00:00Z"))).so.keHoach, 0);
});

test("lọc trạng thái trước khi cắt 200: kế hoạch cũ đang chờ vẫn thấy", async () => {
  const { con, ...nha } = await nhaMoi();
  const cho = await daGui(con), xong = await daGui(con);
  await bme(nha, `ke-hoach/${xong.id}/duyet`, duyetHet(xong));
  await q(`insert into ke_hoach(id, family_id, child_id, loai, tu_ngay, den_ngay, trang_thai, ban, created_at)
           select 'cu-' || $1::text || '-' || n, $1::text, $2::text, 'ngay', '2026-12-01', '2026-12-01', 'da_duyet', 1, $3::timestamptz + interval '1 hour' from generate_series(1, 205) n`, [nha.fam, con, NOW]);
  const loc = async (t: string) => (await bme(nha, `ke-hoach?trangThai=${t}`)).body.ds.map((x: any) => x.id);
  assert.deepEqual(await loc("cho_duyet"), [cho.id]);
  assert.deepEqual(await loc("dang_lam"), [xong.id]);
  assert.equal((await loc("het_han")).length, 200);
  assert.deepEqual(await loc("nhap"), []);
});

test("con xoá được nháp, không xoá được kế hoạch đã gửi hay của bé khác", async () => {
  const { con, ...nha } = await nhaMoi(), em = await g.taoCon(nha.fam, { ten: "Bình" });
  const n = (await cua(con, "ke-hoach", { khoa: "bo", loai: "ngay", ngay: "2026-12-28", viec: VIEC })).body.keHoach, k = await daGui(con);
  assert.deepEqual(loiCua(await cua(em, `ke-hoach/${n.id}/xoa`, {})), [404, "khong_thay"]);
  assert.deepEqual((await cua(con, `ke-hoach/${n.id}/xoa`, {})).body, { ok: true });
  assert.deepEqual(loiCua(await cua(con, `ke-hoach/${n.id}`)), [404, "khong_thay"]);
  assert.deepEqual(loiCua(await cua(con, `ke-hoach/${k.id}/xoa`, {})), [409, "da_gui"]);
  assert.deepEqual((await cua(con, "ke-hoach")).body.ds.map((x: any) => x.id), [k.id]);
});
