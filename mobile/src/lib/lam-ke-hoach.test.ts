// node --test src/lib/lam-ke-hoach.test.ts — #1465: nút của từng việc, câu tổng kết, lúc nào tải lại, lời báo sau khi gửi bài. Không dùng giờ máy.
import { test } from "node:test";
import assert from "node:assert/strict";
import { khoangCua, type KeHoach, type ViecKh } from "./ke-hoach-con.ts";
import { baoSauGui, CAU_BAI, cauBaoBai, cauKetQua, cauLamToi, cauTuChoiBai, cauXoa, choTaiLai, dsDaLap, duongGui, hangViec, phuDaLap, theDau, viecThanhNv } from "./lam-ke-hoach.ts";

const viec = (o: Partial<ViecKh> = {}): ViecKh => ({ id: "v1", ten: "Tưới cây", soLan: 3, cach: "anh", sao: 5, baMeBo: false, canSua: false, nhan: null, taskId: "t1", tinhTrang: "con_lan", guiDuoc: true, daLam: 0, saoDuoc: 0,
  luotCho: [], lamLai: null, tuChoi: null, soLanLo: 0, ...o });
const keHoach = (o: Partial<KeHoach> = {}): KeHoach => ({ id: "kh2", ...khoangCua("tuan", "2026-12-21"), trangThai: "dang_lam", daDuyet: true, ban: 1, suaDuoc: false, batDauLuc: "2026-12-20T17:00:00.000Z", han: "2026-12-27T17:00:00.000Z",
  homNay: "2026-12-26", tongLan: 7, daLam: 5, saoDuoc: 25, saoToiDa: 40, batDauSau: 0, conNgay: 2, loiNhan: null, nguoiXuLy: null, xuLyLuc: null, guiLuc: null, viec: [viec()], ...o });
const LAM = keHoach(), HET = keHoach({ ...khoangCua("tuan", "2026-12-14"), trangThai: "het_han", conNgay: 0 }), TOI = keHoach({ ...khoangCua("tuan", "2026-12-28"), trangThai: "da_duyet", batDauSau: 2, batDauLuc: "2026-12-27T17:00:00.000Z", han: "2027-01-03T17:00:00.000Z" });
const gon = (h: ReturnType<typeof hangViec>) => [h.loai, h.chu, h.phu];

test("việc theo trạng thái: chưa tới ngày, khoe được, chờ Ba Mẹ, xong", () => {
  assert.deepEqual(gon(hangViec(TOI, viec({ tinhTrang: "chua_toi_ngay", guiDuoc: false }))), ["mo", "Chưa tới ngày", "3 lần · chụp hình · mỗi lần +5 sao"]);
  assert.deepEqual([0, 1, 2].map((daLam) => gon(hangViec(LAM, viec({ daLam })))), [0, 1, 2].map((n) => ["khoe", "Khoe Ba Mẹ", `Đã làm ${n}/3 lần · mỗi lần +5 sao`]));
  assert.deepEqual(gon(hangViec(LAM, viec({ soLan: 1, tinhTrang: "cho_duyet", guiDuoc: false, luotCho: ["l1"] }))), ["cho", "Chờ Ba Mẹ xem", "Con đã gửi hình"]);
  assert.deepEqual(gon(hangViec(LAM, viec({ daLam: 3, saoDuoc: 15, tinhTrang: "xong", guiDuoc: false }))), ["xong", "Xong", "3/3 lần · được 15 sao"]);
});

test("bài trước còn chờ mà máy chủ cho gửi ⇒ vẫn có nút; máy chủ không cho thì không có", () => {
  assert.deepEqual(gon(hangViec(LAM, viec({ daLam: 1, luotCho: ["l2"] }))), ["khoe", "Khoe Ba Mẹ", "Đã làm 1/3 lần · mỗi lần +5 sao · Chờ Ba Mẹ xem 1 bài"]);
  assert.equal(hangViec(LAM, viec({ daLam: 1, tinhTrang: "cho_duyet", guiDuoc: false, luotCho: ["l2", "l3"] })).loai, "cho");
  assert.equal(hangViec(LAM, viec(), true).chu, "Chờ có mạng");
});

test("Ba Mẹ nhờ làm lại / chưa nhận ⇒ thấy lời nhắn và gửi lại được", () => {
  const lai = hangViec(LAM, viec({ tinhTrang: "lam_lai", lamLai: { luot: "l7", loiNhan: "Con chụp rõ hơn nhé", lyDo: null } }));
  assert.deepEqual([lai.loai, lai.loi], ["khoe", { chu: "Con chụp rõ hơn nhé", ai: "Ba Mẹ nhờ làm lại" }]);
  assert.equal(hangViec(LAM, viec({ tuChoi: { lyDo: "Chưa tưới đủ", luc: "" } })).loi?.chu, "Chưa tưới đủ");
});

test("hết hạn: kết quả từng việc, lỡ mấy lần, không còn nút gửi dù còn lời nhờ làm lại", () => {
  assert.deepEqual(gon(hangViec(HET, viec({ daLam: 2, saoDuoc: 10, soLanLo: 1, tinhTrang: "het_han", guiDuoc: false, lamLai: { luot: "l7", loiNhan: "x", lyDo: null } }))), ["lo", "Lỡ 1 lần", "Đã làm 2/3 lần · được 10 sao"]);
  assert.equal(hangViec(HET, viec({ daLam: 3, saoDuoc: 15, tinhTrang: "het_han", guiDuoc: false })).loai, "xong");
  assert.equal(hangViec(HET, viec({ daLam: 2, luotCho: ["l2"], tinhTrang: "het_han", guiDuoc: false })).loai, "cho");
});

test("câu đầu màn và câu kết quả", () => {
  assert.deepEqual(theDau(TOI), { to: "Còn 2 ngày nữa bắt đầu", nho: "Từ thứ Hai 28/12, con mới khoe Ba Mẹ được.", ti: null });
  assert.deepEqual(theDau(LAM), { to: "Còn 2 ngày", nho: "Xong 5/7 lần · được 25/40 sao", ti: 5 / 7 });
  assert.equal(theDau(HET).to, "Con được 25 sao");
  assert.equal(cauLamToi(LAM), "Làm hôm nào cũng được, miễn xong trước hết Chủ Nhật 27/12.");
  assert.equal(cauKetQua(HET), "Con làm xong 5/7 lần. Giỏi lắm!");
  assert.equal(cauKetQua({ ...HET, daLam: 7 }), "Con làm xong cả 7 lần. Giỏi lắm!");
  assert.match(cauKetQua({ ...HET, daLam: 0 }), /thử lại/);
  assert.match(cauKetQua({ ...HET, daDuyet: false }), /chưa duyệt/);
});

test("Kế hoạch đã lập: đang làm trước, hết hạn mới trước; không có kế hoạch sắp tới", () => {
  const cu = { ...HET, id: "cu", ...khoangCua("ngay", "2026-12-13") };
  assert.deepEqual(dsDaLap([cu, TOI, HET, LAM]).map((x) => x.denNgay), ["2026-12-27", "2026-12-20", "2026-12-13"]);
  assert.equal(phuDaLap(LAM), "1 tuần · 1 việc");
  assert.equal(phuDaLap(HET), "1 tuần · 1 việc · được 25 sao");
  assert.equal(phuDaLap({ ...HET, daDuyet: false }), "1 tuần · 1 việc · chưa được duyệt");
  assert.equal(cauXoa(HET), "Xóa rồi thì không chọn lại được. 25 sao con đã được vẫn còn.");
});

test("qua 0 giờ: tải lại ngay sau mốc gần nhất; máy lệch giờ vẫn hỏi lại đều", () => {
  const moc = Date.parse(LAM.han);
  assert.equal(choTaiLai([LAM], moc - 3000), 4000);
  assert.equal(choTaiLai([TOI], moc - 3000), 4000, "0 giờ ngày đầu của kế hoạch sắp tới");
  assert.equal(choTaiLai([LAM], moc - 30 * 86_400_000), 300_000);
  assert.equal(choTaiLai([LAM], moc + 5000), 60_000, "máy chủ chưa qua ngày");
  assert.equal(choTaiLai([HET], moc), null);
  assert.equal(choTaiLai([], moc), null);
});

test("lời báo sau khi gửi: câu dễ hiểu, không lộ mã lỗi", () => {
  const daNop = (trangThai?: string) => baoSauGui({ ma: "da_nop", status: 409, message: "Con đã nộp rồi, đợi Ba Mẹ nhé", them: trangThai ? { trangThai } : {} });
  assert.deepEqual([undefined, "cho_duyet", "duoc_duyet", "tu_choi", "het_han"].map(daNop), ["da_gui_bai", "da_gui_bai", "da_gui_bai", "bai_dong", "bai_dong"]);
  assert.equal(cauTuChoiBai({ ma: "bai_dong", cau: "" }), CAU_BAI.bai_dong);
  assert.equal(cauBaoBai("bai_dong", LAM, 0), CAU_BAI.bai_dong);
  assert.equal(baoSauGui({ ma: "qua_han" }), "qua_han");
  assert.equal(baoSauGui({ ma: "bang_chung_cu" }), null, "sửa được ⇒ ở lại màn gửi");
  assert.equal(cauTuChoiBai({ ma: "du_so_lan", cau: "" }), CAU_BAI.du_so_lan);
  assert.equal(cauTuChoiBai({ ma: "la_hoac", cau: "Hình này hỏng rồi" }), "Hình này hỏng rồi");
  assert.doesNotMatch(cauTuChoiBai({ ma: "la_hoac", cau: "" }), /la_hoac/);
  const cho = { ...LAM, viec: [viec({ luotCho: ["l1"] })] };
  assert.deepEqual([cauBaoBai("da_gui_bai", cho, 0), cauBaoBai("da_gui_bai", LAM, 0), cauBaoBai("cho_mang", LAM, 1), cauBaoBai("cho_mang", LAM, 0), cauBaoBai("toString", LAM, 0)],
    [CAU_BAI.da_gui_bai, null, CAU_BAI.cho_mang, null, null]);
  assert.deepEqual([cauBaoBai("chua_toi_ngay", TOI, 0), cauBaoBai("chua_toi_ngay", LAM, 0)], [CAU_BAI.chua_toi_ngay, null], "tới ngày rồi thì thôi báo");
  assert.deepEqual([cauBaoBai("du_so_lan", { ...LAM, viec: [viec({ guiDuoc: false })] }, 0, "v1"), cauBaoBai("du_so_lan", LAM, 0, "v1")], [CAU_BAI.du_so_lan, null], "việc gửi lại được thì thôi báo");
});

test("mở màn gửi đúng việc, đúng cách; lời nhờ làm lại chỉ của đúng lượt", () => {
  assert.equal(duongGui("kh2", "v1", "l7"), "/tre/chup/l7?kh=kh2&viec=v1");
  const v = viec({ cach: "ghi_am", lamLai: { luot: "l7", loiNhan: "Đàn chậm lại", lyDo: null } });
  const nv = viecThanhNv(v, "l7");
  assert.deepEqual([nv.bang_chung_ds, nv.trang_thai_con, nv.loi_nhan, nv.diem], [["ghi_am"], "can_bo_sung", "Đàn chậm lại", 5]);
  assert.equal(viecThanhNv(v, "l8").loi_nhan, null);
});
