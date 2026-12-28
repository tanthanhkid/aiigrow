// node --test src/lib/ke-hoach-con.test.ts — #1462: khoảng ngày + hạn, lịch, nháp, nhãn «Đã đổi» / «Mới thêm», gửi / gửi lại khi mất phản hồi. Không dùng giờ máy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { boViec, cauHan, cauLamLuc, chonDuoc, chonNhanh, chuanKhoang, coDoi, congNgay, docNhap, doiLoai, ghiLanGui, guiKeHoach, khoangCua, layLai, nhanViec, nhapMoi, nhapTu,
  oLich, phuViec, suaViec, thangKe, themViec, tieuKeHoach, viecGiu, type KeHoach, type MocKh, type Nhap } from "./ke-hoach-con.ts";
import { taoKhoaGui } from "./khoe-ba-me.ts";

const mocCua = (homNay: string): MocKh => {
  const tuanNay = khoangCua("tuan", homNay), thangNay = khoangCua("thang", homNay);
  return { homNay, ngayMai: congNgay(homNay, 1), tuanNay, tuanToi: khoangCua("tuan", congNgay(tuanNay.denNgay, 1)), thangNay, thangToi: khoangCua("thang", congNgay(thangNay.denNgay, 1)) };
};
const MOC = mocCua("2026-12-26");                              // thứ Bảy, cuối năm: tuần tới và tháng sau đều sang năm mới
const tuoiCay = { ten: "Tưới cây", soLan: 3, cach: "anh" as const }, dan = { ten: "Tập đàn 15 phút", soLan: 3, cach: "ghi_am" as const }, boi = { ten: "Đi bơi", soLan: 1, cach: "anh" as const };
const keHoach = (o: Partial<KeHoach> = {}): KeHoach => ({ id: "kh1", ...khoangCua("tuan", "2026-12-28"), trangThai: "cho_duyet", daDuyet: false, ban: 1, suaDuoc: true, batDauSau: 2, conNgay: 9,
  loiNhan: null, nguoiXuLy: null, xuLyLuc: null, guiLuc: "2026-12-26T12:30:00.000Z", saoToiDa: null,
  viec: [tuoiCay, dan].map((v, i) => ({ ...v, id: `v${i + 1}`, sao: null, baMeBo: false, canSua: false, nhan: null })), ...o });
const loi = (ma: string, them?: Record<string, unknown>) => Object.assign(new Error(ma), { ma, them });

test("khoảng và hạn đổi theo 1 ngày / 1 tuần / 1 tháng", () => {
  const n = nhapMoi("k", "tuan", MOC);
  assert.equal(cauHan(khoangCua(n.loai, n.ngay)), "Hạn: hết Chủ Nhật 3/1");
  const ngay = doiLoai(n, "ngay", MOC), thang = doiLoai(n, "thang", MOC);
  assert.equal(cauHan(khoangCua(ngay.loai, ngay.ngay)), "Hạn: hết ngày 27/12");
  assert.equal(cauHan(khoangCua(thang.loai, thang.ngay)), "Hạn: hết ngày 31/1");
  assert.deepEqual(chonNhanh("tuan", MOC).map((x) => `${x.chu} ${x.phu}`), ["Tuần này 21/12 – 27/12", "Tuần tới 28/12 – 3/1", "Tuần sau nữa 4/1 – 10/1"]);
  assert.deepEqual(chonNhanh("ngay", MOC).map((x) => `${x.chu} ${x.phu}`), ["Hôm nay 26/12", "Ngày mai 27/12"]);
  assert.deepEqual(chonNhanh("thang", MOC).map((x) => `${x.chu} ${x.phu}`), ["Tháng này đến 31/12", "Tháng sau 1/1 – 31/1"]);
  assert.equal(cauLamLuc(khoangCua("tuan", "2026-12-30")), "Làm hôm nào cũng được, từ thứ Hai 28/12 tới hết Chủ Nhật 3/1.");
  assert.equal(cauLamLuc(khoangCua("ngay", "2026-12-27")), "Làm trong ngày Chủ Nhật 27/12.");
  assert.equal(khoangCua("thang", "2028-02-10").denNgay, "2028-02-29");
  assert.equal(khoangCua("tuan", "2027-01-03").tuNgay, "2026-12-28", "Chủ Nhật thuộc tuần bắt đầu từ thứ Hai trước đó");
});

test("tên kế hoạch tính «hôm nay» từ máy chủ", () => {
  assert.equal(tieuKeHoach(keHoach()), "Tuần tới · 28/12 – 3/1");
  assert.equal(tieuKeHoach(keHoach({ batDauSau: 0, conNgay: 4 })), "Tuần này · 28/12 – 3/1");
  assert.equal(tieuKeHoach(keHoach({ batDauSau: 0, conNgay: 0 })), "Tuần 28/12 – 3/1", "đã hết hạn: không biết hôm nay");
  const ngay = khoangCua("ngay", "2026-12-27");
  assert.equal(tieuKeHoach({ ...ngay, batDauSau: 1, conNgay: 2 }), "Ngày mai · Chủ Nhật 27/12");
  assert.equal(tieuKeHoach({ ...ngay, batDauSau: 0, conNgay: 1 }), "Hôm nay · Chủ Nhật 27/12");
  assert.equal(tieuKeHoach({ ...khoangCua("ngay", "2027-01-02"), batDauSau: 7, conNgay: 8 }), "Thứ Bảy 2/1");
  assert.equal(tieuKeHoach({ ...khoangCua("thang", "2027-01-01"), batDauSau: 6, conNgay: 37 }), "Tháng sau · 1/1 – 31/1");
  assert.equal(tieuKeHoach({ ...khoangCua("thang", "2027-03-01"), batDauSau: 65, conNgay: 96 }), "Tháng 3/2027");
});

test("lịch: cột đầu là thứ Hai; ngày đã qua và quá xa không chọn được", () => {
  const o = oLich("2027-01-15");
  assert.equal(o.indexOf("2027-01-01"), 4, "1/1/2027 là thứ Sáu");
  assert.equal(o.length, 4 + 31);
  assert.equal(chonDuoc("2026-12-25", MOC.homNay), false);
  assert.equal(chonDuoc("2026-12-26", MOC.homNay), true);
  assert.equal(chonDuoc("2027-12-27", MOC.homNay), true);
  assert.equal(chonDuoc("2027-12-28", MOC.homNay), false);
  assert.equal(thangKe("2026-12-26", -1, MOC.homNay), null, "tháng trước đã qua hết");
  assert.equal(thangKe("2026-12-26", 1, MOC.homNay), "2027-01-01");
  assert.equal(thangKe("2027-12-01", 1, MOC.homNay), null);
});

test("đang lập: thêm, sửa, bỏ việc; đổi loại giữ việc; nháp đọc lại đúng, để qua ngày thì về khoảng mới", () => {
  let n = themViec(themViec(nhapMoi("k", "ngay", MOC), tuoiCay), dan);
  n = suaViec(n, "m1", { ...tuoiCay, soLan: 1 });
  assert.deepEqual(n.viec.map((v) => v.soLan), [1, 3]);
  n = boViec(n, "m1");
  assert.equal(viecGiu(n.viec).length, 1);
  assert.equal(n.viec.length, 1, "chưa gửi ⇒ xoá hẳn");
  assert.equal(themViec(n, boi).viec[1].k, "m3");
  assert.equal(doiLoai(n, "thang", MOC).viec, n.viec);
  assert.deepEqual(docNhap(JSON.stringify(n)), n);
  for (const hong of [null, "", "{", "{}", '{"khoa":"k","loai":"nam","ngay":"2026-12-27","viec":[]}', '{"khoa":"k","loai":"ngay","ngay":"2026-12-27","viec":[{}]}']) assert.equal(docNhap(hong), null);
  assert.equal(chuanKhoang(n, mocCua("2026-12-27")), n);
  const sau = chuanKhoang(n, mocCua("2026-12-30"));
  assert.equal(sau.ngay, "2026-12-31");
  assert.equal(sau.viec, n.viec);
});

test("sửa kế hoạch đã gửi: nhãn Đã đổi / Mới thêm, bỏ rồi lấy lại", () => {
  const kh = keHoach();
  let n = nhapTu(kh);
  assert.equal(coDoi(n.viec, kh.viec), false);
  n = themViec(suaViec(n, "v1", { ...tuoiCay, soLan: 2 }), boi);
  assert.deepEqual(n.viec.map((v) => nhanViec(v, kh.viec)), ["doi", null, "moi"]);
  assert.equal(phuViec(n.viec[0], kh.viec[0]), "2 lần, trước là 3 lần");
  assert.equal(phuViec({ ...tuoiCay, soLan: 2, cach: "van_ban" }, kh.viec[0]), "2 lần · viết vài câu");
  assert.equal(nhanViec({ ...tuoiCay, k: "v1", id: "v1" }, kh.viec), null, "sửa rồi trả về như cũ ⇒ hết nhãn");
  const bo = boViec(nhapTu(kh), "v2");
  assert.equal(viecGiu(bo.viec).length, 1);
  assert.equal(coDoi(bo.viec, kh.viec), true);
  const lai = layLai(bo, "v2");
  assert.equal(viecGiu(lai.viec).length, 2);
  assert.equal(coDoi(lai.viec, kh.viec), false);
});

// ---------------------------------------------------------------- gửi
type Loi = [string, Record<string, unknown> | undefined];
/** Máy chủ giả: trả lần lượt các câu trả lời, ghi lại lời gọi. */
const mayChu = (...tra: (KeHoach | Error)[]) => {
  const goi: Loi[] = [];
  return { goi, f: async <T>(duong: string, body?: unknown): Promise<T> => {
    goi.push([duong, body as Loi[1]]);
    const t = tra[goi.length - 1];
    if (t instanceof Error) throw t;
    return { keHoach: t } as T;
  } };
};
const dangLap = (): Nhap => themViec(themViec({ ...nhapMoi("khoa-1", "tuan", MOC) }, tuoiCay), dan);

test("gửi lần đầu: lưu + gửi trong một lời gọi, kèm khoá của bản nháp", async () => {
  const m = mayChu(keHoach());
  assert.equal((await guiKeHoach(m.f, ghiLanGui(dangLap()))).loai, "xong");
  assert.deepEqual(m.goi, [["ke-hoach", { khoa: "khoa-1", loai: "tuan", ngay: "2026-12-28", viec: [tuoiCay, dan], gui: true }]]);
});

test("mất phản hồi rồi con sửa tiếp: 409 da_gui ⇒ lấy lại kế hoạch, gửi tiếp với đúng id từng việc", async () => {
  const lan1 = ghiLanGui(dangLap());
  // đổi tên + số lần việc 1, bỏ việc 2, thêm việc 3 — khớp theo tên sẽ sai, phải nhờ lần gửi đã ghi
  const n = ghiLanGui(themViec(boViec(suaViec(lan1, "m1", { ten: "Tưới hoa", soLan: 2, cach: "anh" }), "m2"), boi));
  const m = mayChu(loi("da_gui", { id: "kh1", ban: 1, trangThai: "cho_duyet" }), keHoach(), keHoach({ ban: 2 }));
  assert.equal((await guiKeHoach(m.f, n)).loai, "xong");
  assert.equal(m.goi[1][0], "ke-hoach/kh1");
  assert.deepEqual(m.goi[2], ["ke-hoach/kh1/gui", { ban: 1, loai: "tuan", ngay: "2026-12-28", viec: [{ id: "v1", ten: "Tưới hoa", soLan: 2, cach: "anh" }, boi] }]);
});

test("sửa lại mà lần gửi trước mất phản hồi: gửi tiếp trên bản mới; máy khác sửa thì không đè", async () => {
  const lan1 = ghiLanGui(themViec(nhapTu(keHoach()), boi));
  const n = ghiLanGui(suaViec(lan1, "m1", { ...boi, soLan: 4 }));
  const ban2 = keHoach({ ban: 2, viec: [...keHoach().viec, { ...boi, id: "v3", sao: null, baMeBo: false, canSua: false, nhan: "moi" }] });
  const m = mayChu(loi("da_sua_ban_moi", { ban: 2 }), ban2, keHoach({ ban: 3 }));
  assert.equal((await guiKeHoach(m.f, n)).loai, "xong");
  assert.deepEqual((m.goi[2][1]?.viec as { id?: string }[]).map((v) => v.id), ["v1", "v2", "v3"]);
  assert.equal(m.goi[2][1]?.ban, 2);
  const khac = mayChu(loi("da_sua_ban_moi", { ban: 2 }), keHoach({ ban: 2, viec: keHoach().viec.slice(0, 1) }));
  const r = await guiKeHoach(khac.f, n);
  assert.ok(r.loai === "mo" && r.bao === "ban_moi" && !r.giu);
  assert.equal(khac.goi.length, 2, "không gửi đè");
});

test("Ba Mẹ vừa duyệt / nhờ sửa / hết hạn: mở kế hoạch, không gửi đè", async () => {
  const n = ghiLanGui(suaViec(nhapTu(keHoach()), "v1", { ...tuoiCay, soLan: 2 }));
  const duyet = mayChu(loi("da_duyet", { ban: 1 }), keHoach({ trangThai: "da_duyet", daDuyet: true, suaDuoc: false }));
  const r = await guiKeHoach(duyet.f, n);
  assert.ok(r.loai === "mo" && r.bao === "da_duyet" && !r.giu);
  assert.equal(duyet.goi.length, 2);
  const het = await guiKeHoach(mayChu(loi("het_han"), keHoach({ trangThai: "het_han", suaDuoc: false })).f, n);
  assert.ok(het.loai === "mo" && het.bao === "het_han");
  // lập mới, mất phản hồi, Ba Mẹ đã nhờ sửa trong lúc đó ⇒ giữ phần con đang sửa, gắn id
  const moi = suaViec(ghiLanGui(dangLap()), "m1", { ...tuoiCay, soLan: 1 });
  const sua = await guiKeHoach(mayChu(loi("da_gui", { id: "kh1", ban: 1 }), keHoach({ trangThai: "can_sua" })).f, ghiLanGui(moi));
  assert.ok(sua.loai === "mo" && sua.bao === "can_sua");
  assert.deepEqual([sua.giu?.id, sua.giu?.ban, sua.giu?.viec.map((v) => v.id)], ["kh1", 1, ["v1", "v2"]]);
});

test("chưa đổi gì so với bản máy chủ ⇒ coi như đã gửi; mất mạng và lỗi dữ liệu ném ra cho màn", async () => {
  const n = ghiLanGui(nhapTu(keHoach()));
  assert.equal((await guiKeHoach(mayChu(loi("chua_doi"), keHoach()).f, n)).loai, "xong");
  await assert.rejects(guiKeHoach(mayChu(loi("mat_mang")).f, n), /mat_mang/);
  await assert.rejects(guiKeHoach(mayChu(loi("da_sua_ban_moi"), loi("mat_mang")).f, n), /mat_mang/);
  await assert.rejects(guiKeHoach(mayChu(loi("ten_dai")).f, dangLap()), /ten_dai/);
});

test("bấm gửi hai lần liền ⇒ một lời gọi; ghiLanGui không lặp nội dung y hệt, giữ tối đa 5 lần", async () => {
  const khoa = taoKhoaGui(), m = mayChu(keHoach());
  const gui = async () => (await guiKeHoach(m.f, dangLap())).loai === "xong";
  assert.deepEqual(await Promise.all([khoa(gui), khoa(gui)]), [true, false]);
  assert.equal(m.goi.length, 1);
  let n = ghiLanGui(dangLap());
  assert.equal(ghiLanGui(n), n);
  for (let i = 4; i < 12; i++) n = ghiLanGui(suaViec(n, "m1", { ...tuoiCay, soLan: i }));
  assert.equal(n.daGui?.length, 5);
});
