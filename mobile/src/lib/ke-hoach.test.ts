// #1463: Ba Mẹ xem và duyệt kế hoạch của con — luật thuần (ke-hoach.ts). Không dùng đồng hồ máy.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  boViec, buocManXem, cacLanSua, cauNutDuyet, cuaBe, denMuc, denTuPush, doiSao, dongKeHoach, duocBo, duocGuiSua, khoangGon, layLai, phuViec, tenGan, thanDuyet, thuNgay,
  tienDo, tienDoViec, tongToiDa, type KeHoach, type ViecKh,
} from "./ke-hoach.ts";

const v = (id: string, soLan: number, o: Partial<ViecKh> = {}): ViecKh => ({ id, ten: `Việc ${id}`, soLan, cach: "anh", sao: null, baMeBo: false, canSua: false, nhan: null, ...o });
const VIEC = [v("v1", 3), v("v2", 2), v("v3", 1), v("v4", 2)];
const kh = (o: Partial<KeHoach> = {}): KeHoach => ({ id: "k1", con: "c1", tenCon: "An", loai: "tuan", tuNgay: "2026-12-28", denNgay: "2027-01-03", trangThai: "cho_duyet", daDuyet: false, ban: 1,
  batDauSau: 0, conNgay: 7, loiNhan: null, nguoiXuLy: null, xuLyLuc: null, guiLuc: "2026-12-28T03:00:00.000Z", viec: VIEC, saoToiDa: null, doi: null, ...o });

test("tổng tối đa = số lần × sao mỗi lần; gợi ý 10 sao cho việc một lần, 5 sao cho việc nhiều lần", () => {
  assert.deepEqual(tongToiDa(VIEC, {}, []), { soViec: 4, soLan: 8, sao: 45 });
  const chon = doiSao(VIEC[0], {}, 1);
  assert.deepEqual([chon, tongToiDa(VIEC, chon, []).sao], [{ v1: 6 }, 48]);
  assert.equal(cauNutDuyet(tongToiDa(VIEC, { v1: 1000 }, [])), "Duyệt 4 việc · tối đa 3.030 sao");
});

test("sao mỗi lần không xuống dưới 1, không quá 1.000", () => {
  assert.equal(doiSao(VIEC[0], { v1: 1 }, -1).v1, 1);
  assert.equal(doiSao(VIEC[0], { v1: 3 }, -10).v1, 1);
  assert.equal(doiSao(VIEC[0], { v1: 995 }, 10).v1, 1000);
});

test("bỏ việc thì trừ khỏi tổng, lấy lại thì hoàn đúng sao đã chọn; còn một việc thì không bỏ được", () => {
  const chon = { v1: 7 };
  let bo = boViec(VIEC, [], "v1");
  assert.deepEqual([bo, tongToiDa(VIEC, chon, bo)], [["v1"], { soViec: 3, soLan: 5, sao: 30 }]);
  assert.deepEqual(tongToiDa(VIEC, chon, layLai(bo, "v1")), { soViec: 4, soLan: 8, sao: 51 });
  assert.deepEqual(boViec(VIEC, bo, "la"), bo, "id lạ không làm gì");
  bo = boViec(VIEC, boViec(VIEC, bo, "v2"), "v3");
  assert.equal(duocBo(VIEC, bo), false);
  assert.deepEqual(boViec(VIEC, bo, "v4"), bo);
  assert.equal(tongToiDa(VIEC, chon, bo).soViec, 1);
});

test("thân gửi duyệt: đúng bản đang xem, việc bị bỏ nằm ở `bo`, không lẫn hai nhóm", () => {
  assert.deepEqual(thanDuyet(kh({ ban: 2 }), { v2: 8 }, ["v3", "khong-con"]), { ban: 2, viec: [{ id: "v1", sao: 5 }, { id: "v2", sao: 8 }, { id: "v4", sao: 5 }], bo: ["v3"] });
});

test("nút «Gửi cho con»: cần cả việc đã chọn và lời nhắn; chỉ dấu cách coi như chưa ghi", () => {
  assert.deepEqual([duocGuiSua([], "Bớt nhé"), duocGuiSua(["v1"], ""), duocGuiSua(["v1"], "  \n "), duocGuiSua(["v1"], " Bớt nhé ")], [false, false, false, true]);
});

test("con gửi bản mới khi đang xem bản cũ ⇒ phải hỏi; lời tải cũ về muộn không kéo màn lùi lại", () => {
  const x = (ban: number, trangThai: KeHoach["trangThai"] = "cho_duyet") => ({ ban, trangThai });
  assert.equal(buocManXem(x(1), x(2)), "hoi");
  assert.equal(buocManXem(x(1), x(1)), "thay");
  assert.equal(buocManXem(x(2), x(1)), "giu");
  assert.equal(buocManXem(x(1), x(1, "da_duyet")), "thay", "người lớn kia đã duyệt");
  assert.equal(buocManXem(x(1, "da_duyet"), x(1)), "giu", "vừa duyệt xong, lượt tải trước đó mới về");
  assert.equal(buocManXem(x(1, "can_sua"), x(2)), "thay", "con sửa xong gửi lại");
});

test("bốn đường vào: có keHoach thì mở đúng kế hoạch, không có thì theo den như cũ", () => {
  assert.equal(denMuc({ den: "/cho-duyet?con=c2", con: "c2", keHoach: "kh_9" }), "/ke-hoach/kh_9");
  assert.equal(denMuc({ den: "/diem-qua", con: "c2" }), "/diem-qua?con=c2&phan=qua");
  assert.equal(denMuc({ den: "/cho-duyet", keHoach: "../toi" }), "/cho-duyet", "id lạ không ghép vào đường dẫn");
  assert.equal(denTuPush({ den: "/cho-duyet", loai: "ke_hoach", keHoach: "k1", con: "c1" }), "/ke-hoach/k1");
  assert.deepEqual([denTuPush({ den: "/diem-qua" }), denTuPush({ den: "https://la.vidu" }), denTuPush({ keHoach: "k1" }), denTuPush(null)], ["/diem-qua?phan=qua", null, null, null]);
});

test("khung «con đã đổi gì»: đổi số lần, thêm, bỏ, đổi ngày; nhiều lần sửa thì mới nhất trước", () => {
  const n = (ten: string, soLan: number, cach: "anh" | "ghi_am" = "anh") => ({ ten, soLan, cach });
  const d2 = { them: [{ id: "v5", ...n("Đi bơi", 1) }], doi: [{ id: "v1", truoc: n("Tưới cây", 3), sau: n("Tưới cây", 2) }], bo: [{ id: "v4", ...n("Vẽ tranh", 1) }], khoang: null };
  const d3 = { them: [], doi: [{ id: "v2", truoc: n("Đọc", 2), sau: n("Đọc truyện", 2, "ghi_am") }], bo: [],
    khoang: { truoc: { loai: "tuan" as const, tuNgay: "2026-12-28", denNgay: "2027-01-03" }, sau: { loai: "ngay" as const, tuNgay: "2026-12-30", denNgay: "2026-12-30" } } };
  const mot = cacLanSua(kh({ ban: 2, doi: d2, guiLuc: "2026-12-28T12:50:00.000Z" }));
  assert.deepEqual(mot, [{ ban: 2, luc: "2026-12-28T12:50:00.000Z", dong: ["Tưới cây: 3 lần → 2 lần", "Mới thêm: Đi bơi", "Con đã bỏ: Vẽ tranh"] }]);
  const nhieu = cacLanSua(kh({ ban: 3, doi: d3, lichSu: [{ ban: 1, luc: "a", doi: null }, { ban: 2, luc: "b", doi: d2 }, { ban: 3, luc: "c", doi: d3 }] }));
  assert.deepEqual(nhieu.map((x) => x.ban), [3, 2]);
  assert.deepEqual(nhieu[0].dong, ["Thời gian: 28/12 – 3/1 → 30/12", "Đổi tên: Đọc → Đọc truyện", "Đọc truyện: chụp hình → thu tiếng"]);
  assert.deepEqual([cacLanSua(kh()), cacLanSua(kh({ ban: 2, doi: d2, trangThai: "da_duyet" }))], [[], []]);
  assert.equal(phuViec(v("v1", 2, { nhan: "doi" })), "Đã đổi · 2 lần · chụp hình");
});

test("ngày và tên khoảng lấy theo số ngày máy chủ tính, không theo giờ máy", () => {
  assert.deepEqual([thuNgay("2027-01-03"), thuNgay("2026-12-28"), khoangGon(kh())], ["Chủ Nhật 3/1", "Thứ Hai 28/12", "28/12 – 3/1"]);
  const ngay = { loai: "ngay" as const, tuNgay: "2026-12-30" };
  assert.deepEqual([tenGan(kh()), tenGan(kh({ batDauSau: 7, conNgay: 14 })), tenGan(kh({ batDauSau: 8, conNgay: 15 }))], ["Tuần này", "Tuần tới", "Tuần từ 28/12"]);
  assert.deepEqual([tenGan({ ...ngay, batDauSau: 0, conNgay: 1 }), tenGan({ ...ngay, batDauSau: 1, conNgay: 2 }), tenGan({ ...ngay, batDauSau: 2, conNgay: 3 })], ["Hôm nay", "Ngày mai", "Thứ Tư 30/12"]);
  assert.equal(tenGan({ loai: "thang", tuNgay: "2027-02-01", batDauSau: 35, conNgay: 63 }), "Tháng 2/2027");
});

test("theo dõi: máy chủ chưa trả số lần đã làm (#1464) ⇒ 0; có thì cộng đúng, bỏ việc Ba Mẹ đã bỏ", () => {
  const duyet = [v("v1", 3, { sao: 5 }), v("v2", 2, { sao: 10 }), v("v3", 1, { sao: 10, baMeBo: true })];
  assert.deepEqual(tienDo(kh({ viec: duyet })), { xong: 0, tong: 5, sao: 0, toiDa: 35 });
  const lam = [{ ...duyet[0], daLam: 2, saoDuoc: 10, luotCho: ["l7", "l8"] }, { ...duyet[1], daLam: 9 }, duyet[2]];
  assert.deepEqual(tienDoViec(lam[0]), { xong: 2, con: 1, sao: 10, cho: "l7" });
  assert.deepEqual(tienDo(kh({ viec: lam, saoToiDa: 35 })), { xong: 4, tong: 5, sao: 30, toiDa: 35 });
  assert.deepEqual(tienDoViec({ ...duyet[0], daLam: Number.NaN }), { xong: 0, con: 3, sao: 0, cho: null });
});

test("danh sách ở Việc & quà: chỉ của bé đang xem, chờ duyệt đứng đầu, đã qua để riêng", () => {
  const ds = [kh({ id: "a", trangThai: "dang_lam", conNgay: 2 }), kh({ id: "b", con: "c2" }), kh({ id: "c", ban: 2 }), kh({ id: "d", trangThai: "het_han" }), kh({ id: "e", trangThai: "can_sua" })];
  const r = cuaBe(ds, "c1");
  assert.deepEqual([r.hien.map((x) => x.id), r.qua.map((x) => x.id), r.cho], [["c", "e", "a"], ["d"], 1]);
  assert.deepEqual(dongKeHoach(ds[2]), { tieu: "Kế hoạch 1 tuần", phu: "Con đã sửa · 28/12 – 3/1 · 4 việc", nut: "Duyệt ›" });
  assert.equal(dongKeHoach(ds[2], true).nut, "Xem ›", "chỉ trông con");
  assert.deepEqual(dongKeHoach(ds[0]), { tieu: "Tuần này", phu: "Đang làm · còn 2 ngày", nut: "Xong 0/8 ›" });
});
