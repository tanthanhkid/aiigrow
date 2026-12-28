// «Cố tình phá» + cổng giao diện cho MÀN CON (AiiGrow Kid, /tre/…) — luật 15/11 (#258 #262–#267): sao = phút, vay sao, «Mở hết» / «Theo danh sách», không giờ ngủ / ngoại lệ / web cấm cứng, không PIN — chép khung scripts/pha.mjs: bản WEB EXPORT trong một Chrome headless
// RIÊNG (hồ sơ tạm), chặn MỌI lời gọi /api (kid + device) bằng CDP Fetch và trả dữ liệu giả. Không gọi máy chủ thật.
//
//   EXPO_PUBLIC_API=http://localhost:8193 npx expo export --platform web --output-dir <thư mục>
//   PHA_CONG=8193 PHA_CDP=9501 node scripts/pha-tre.mjs <thư mục>                # kịch bản luồng chính + đếm chạm + mất mạng
//   PHA_CONG=8193 PHA_CDP=9501 node scripts/pha-tre.mjs <thư mục> --giao-dien    # cổng chuẩn giao diện trên mọi màn con-*
// GD_CHUP=<thư mục> [GD_CHUP_TAT_CA=1]: chụp màn (cổng). PHA_CHUP=<thư mục>: chụp bước SAI của kịch bản. Mã thoát 1 nếu có SAI / lỗi.
import http from "node:http";
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join, extname } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";

const DIR = process.argv[2] ?? "dist";
const CHROME = process.argv.slice(3).find((x) => !x.startsWith("--")) ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const CONG = Number(process.env.PHA_CONG ?? 8193), CDP = Number(process.env.PHA_CDP ?? 9501), GOC = `http://localhost:${CONG}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- web tĩnh (SPA: đường lạ → index.html)
const LOAI = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json",
  ".ttf": "font/ttf", ".woff2": "font/woff2", ".webp": "image/webp", ".svg": "image/svg+xml" };
const may = http.createServer((req, res) => {
  const p = decodeURIComponent((req.url ?? "/").split("?")[0]);
  let f = join(DIR, p);
  if (!existsSync(f) || statSync(f).isDirectory()) f = join(DIR, "index.html");
  res.writeHead(200, { "content-type": LOAI[extname(f)] ?? "application/octet-stream" });
  res.end(readFileSync(f));
}).listen(CONG);

// ---------------------------------------------------------------- dữ liệu giả (tên dài để lộ lỗi tràn / rớt dòng)
const bay = Date.now(), luc = (phut) => new Date(bay - phut * 60000).toISOString();
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const KEN = "Ngọc Bảo Anh", BILL = "Bill";
const capDo = { cap: 4, diemCapSau: 1000, conThieu: 160 };
const toi = (o = {}, them = {}) => ({ con: { id: "c1", ten: KEN, nhom: "nhi", avatar: "rob", daChao: true, ...o }, ...them, soDu: 45, diemChoDuyet: 0, tongKiem: 840, capDo,
  phutChoi: 45, tranNgay: 90, nhiemVuCho: 0, yeuCauCho: 1, nhiemVuXong: 2, homNayConDa: [],
  loiKhen: [{ id: "k1", noi_dung: "Giỏi lắm!", phan_hoi: null, created_at: luc(20) }] });
// phần quỹ còn lại ở kid/quy (máy chủ cũ): đã chơi 42 phút hôm nay; Ba Mẹ khoá máy = khoa
const quy = (o = {}) => ({ ngay: "2026-11-15", cuoiTuan: false, quyNgayPhut: 0, themPhut: 0, doiSaoPhut: 0, daDung: 42, conPhut: 45, tongPhut: 0,
  khoa: false, tyLe: { sao: 1, phut: 1 }, doiSao: { bat: false, toiDaNgay: 0, conDoiDuoc: 0 }, choXinThem: false, ...o });
// sổ sao 15/11 (GET kid/sao): 1 sao = 1 phút
const sao = (o = {}) => ({ sao: 45, no: 0, phutCon: 45, saoVayChuaTieu: 0, hetSao: false, canhBaoNo: false, phutChoiHomNay: 42, khoa: false, mucVay: [10, 15, 30], vayMacDinh: 15, ...o });
const nha = (o = {}) => ({ soDu: 45, sao: 45, diemChoDuyet: 0, tongKiem: 840, capDo, chuoiNgay: 6, mucTieu: { id: "q3", ten: "Bộ Lego xếp hình thành phố", diem: 500, conThieu: 455 },
  nhiemVuMo: 5, canBoSung: [], phutChoi: 45, tranNgay: 90, conPhut: 45, khung: { dang: true, den: "20:00", moLai: null, moMai: false },
  nghiDen: null, phien: null, phienToiDa: 30, nghiGiua: 60, quy: quy(), ...o });
const nv = (id, ten, nhom, diem, o = {}) => ({ id, ten, mo_ta: "", nhom, diem, bang_chung: "anh", kieu: "thuong", toi_da_ngay: null, toi_da_tuan: null,
  phut_toi_thieu: 0, trang_thai_con: "san_sang", luot_dang: null, hom_nay: 0, dang_cho: 0, ...o });
const DS_NV = [nv("t0", "Rửa chén sau bữa ăn", "viec_nha", 10, { toi_da_ngay: 3, hom_nay: 2 }), nv("t1", "Đọc sách 50 trang", "doc_sach", 10, { phut_toi_thieu: 20 }),
  nv("t2", "Học 1 bài tiếng Anh cùng chị", "hoc_tap", 20, { toi_da_ngay: 1, hom_nay: 1, dang_cho: 1, trang_thai_con: "du_hom_nay" }), nv("t3", "Lau sàn nhà", "viec_nha", 10, { toi_da_ngay: 1, hom_nay: 1, trang_thai_con: "du_hom_nay" }),
  nv("t4", "Tự xếp chăn gối", "ky_nang", 5, { bang_chung: "xong" }), nv("t5", "Đọc to 1 trang truyện", "doc_sach", 10, { bang_chung: "ghi_am" }),
  nv("t6", "Học 1 bài với AiiRob", "hoc_tap", 20, { bang_chung: "tu_dong", tu_cham: true })];
const yc = (id, loai, o = {}) => ({ id, child_id: "c1", loai, phut: null, gia_tri: null, ly_do: "Để làm bài tập", trang_thai: "cho", created_at: luc(25), xu_ly_luc: null,
  ly_do_tu_choi: null, het_han: luc(-1400), ...o });
// #1160: cửa hàng theo máy chủ #1157 (lyDo / lyDoChu / doiDuoc; ?kemHet=1 kèm quà Ba Mẹ mua đã hết). «Đi ăn kem» = quà nhà đang chờ trao, vẫn đổi được.
const Q1157 = (o) => ({ menh_gia: null, chi_cuoi_tuan: false, toi_da_thang: null, ton_kho: null, du: true, conThieu: 0, choTraoTu: null, bat: true, doiDuoc: true, lyDo: null, lyDoChu: null, ...o });
const CUA_HANG_1160 = { soDu: 520, sao: 520, cuoiTuan: false, qua: [
  Q1157({ id: "q1", ten: "Đi ăn kem", loai: "qua", diem: 50, choTraoTu: "2026-12-09T03:00:00.000Z" }),
  Q1157({ id: "q2", ten: "Đi xem phim", loai: "dac_quyen", diem: 300, chi_cuoi_tuan: true, doiDuoc: false, lyDo: "chi_cuoi_tuan", lyDoChu: "Chỉ Thứ 7, CN" }),
  Q1157({ id: "q6", ten: "Chọn món bữa tối", loai: "dac_quyen", diem: 50, toi_da_thang: 2, daDoiThang: 2, conLuotThang: 0, doiDuoc: false, lyDo: "du_thang", lyDoChu: "Hết lượt tháng này" }),
  Q1157({ id: "q5", ten: "Sách mới con chọn", loai: "qua", diem: 150, ton_kho: 0, tonKho: 0, hetHang: true, doiDuoc: false, lyDo: "het_hang", lyDoChu: "Hết hàng" }),
  Q1157({ id: "q3", ten: "Bộ Lego xếp hình thành phố", loai: "qua", diem: 800, du: false, conThieu: 280, doiDuoc: false, lyDo: "thieu_sao", lyDoChu: "Thiếu 280 sao" }),
  Q1157({ id: "q7", ten: "Thức thêm 30 phút", loai: "dac_quyen", diem: 100, bat: false })] };
const coBan = {
  "GET toi": toi(), "GET nha": nha(), "POST chao": { diemChaoMung: 10 }, "POST dang-xuat": { ok: true },
  "POST ho-so": { con: [{ id: "c1", ten: KEN, avatar: "rob", coPin: false }, { id: "c2", ten: BILL, avatar: "rob", coPin: false }] }, "POST chon-con": { phienCon: "tok-con" }, "POST dang-nhap-be": { phienCon: "tok-con" },
  "GET quy": { quy: quy(), sao: 45, phutDoiDuoc: 0, ngoaiLe: [], yeuCauCho: [] }, "GET sao": sao(), "POST xin-vay": { id: "y9", trang_thai: "cho" },
  "POST xin-duyet": { id: "y8", trang_thai: "cho", daCo: false, loai: "cai_app", muc: "com.google.android.youtube" },
  "POST ghep": { deviceId: "d1", token: "tok-may", dungChung: true },
  "GET nhiem-vu": { ds: DS_NV }, "POST nhiem-vu/t0/bat-dau": { luot: "l9" }, "POST luot/l9/nop": { trang_thai: "cho_duyet", nghi_trung: false },
  "POST luot/l2/nop": { trang_thai: "cho_duyet", nghi_trung: false }, "POST nhiem-vu/t4/bat-dau": { luot: "l8" }, "POST luot/l8/nop": { trang_thai: "cho_duyet" },
  "POST nhiem-vu/t1/bat-dau": { luot: "l6" },
  "GET luot": { ds: [{ id: "l1", trang_thai: "duoc_duyet", diem: 10, ly_do: null, loi_khen: "Giỏi lắm!", nop_luc: luc(30), ten: "Rửa chén sau bữa ăn" },
    { id: "l2", trang_thai: "can_bo_sung", diem: null, ly_do: "ảnh hơi mờ một chút", loi_khen: null, nop_luc: luc(90), ten: "Rửa chén sau bữa ăn" }] },
  "POST loi-khen/k1/phan-hoi": { ok: true },
  "GET tro-choi": { ds: [{ muc: "roblox.exe", ten: "Roblox", nhom: "game", giaPhut: 1 }] },
  "POST phien/xet": { duoc: true, nhom: "game", giaPhanNghin: 1000, phutToiDa: 30, soDu: 45, cau: null },
  "POST phien/mo": { id: "p1", duoc: true, phutToiDa: 30, soDu: 45, moi: true },
  "POST phien/nhip": { trangThai: "chay", phutDung: 25, conPhut: 5, diemTru: 25, soDu: 20, canhBao: 5, muc: "roblox.exe", toiDaPhut: 30, giaPhanNghin: 1000 },
  "POST phien/dung": { diemTru: 25, phutDung: 25.4, nghiDen: luc(-60), soDu: 20 },
  "GET yeu-cau": { ds: [yc("y1", "mo_web", { gia_tri: "scratch.mit.edu", trang_thai: "dong_y", xu_ly_luc: luc(3) }), yc("y2", "cai_app", { gia_tri: "Roblox", ly_do: "Bạn rủ chơi" }),
    yc("y3", "cai_app", { gia_tri: "Minecraft", trang_thai: "tu_choi", ly_do_tu_choi: "Cuối tuần nói chuyện nhé", xu_ly_luc: luc(300) })],
    lyDoNhanh: ["Để làm bài tập", "Bạn rủ chơi", "Hôm nay con ngoan", "Con làm xong việc rồi"] },
  "POST yeu-cau": { id: "y9", trang_thai: "cho" }, "POST yeu-cau/y2/huy": { ok: true },
  "GET cua-hang": { soDu: 520, sao: 520, qua: [
    { id: "q1", ten: "Đi ăn kem", loai: "qua", diem: 50, menh_gia: null, chi_cuoi_tuan: false, toi_da_thang: null, du: true, conThieu: 0 },
    { id: "q2", ten: "Đi xem phim cuối tuần", loai: "dac_quyen", diem: 300, menh_gia: null, chi_cuoi_tuan: true, toi_da_thang: null, du: true, conThieu: 0 },
    { id: "q3", ten: "Bộ Lego xếp hình thành phố", loai: "qua", diem: 800, menh_gia: null, chi_cuoi_tuan: false, toi_da_thang: null, du: false, conThieu: 280 }] },
  "POST doi/q1": { phieu: "r1", trangThai: "cho_trao" },
  "GET vi-qua": { voucher: [], daTrao: [{ id: "r3", ten: "Đi ăn kem", loai: "qua", diem: 50, xu_ly_luc: luc(2 * 1440) }],
    phieu: [{ id: "r2", ten: "Đi xem phim cuối tuần", loai: "dac_quyen", diem: 300, trang_thai: "giu", created_at: luc(9 * 1440) }] },
  "GET quy-tac": { lich: { ngayThuong: [{ tu: "17:00", den: "20:00" }], cuoiTuan: [{ tu: "09:00", den: "21:00" }] },
    tranNgay: 60, tranTuan: 420, phienToiDa: 30, nghiGiua: 60, giaPhut: { game: 0, video_ngan: 0, mxh: 0, phim_gd: 0 },
    nhiemVu: DS_NV.map((x) => ({ ten: x.ten, diem: x.diem })), qua: [{ ten: "Đi ăn kem", diem: 50 }, { ten: "Đi xem phim cuối tuần", diem: 300 }] },
  "GET thanh-tich": { chuoiNgay: 6, soDu: 45, tongKiem: 840, capDo, huyHieu: [
    { ma: "khoi_dau", ten: "Khởi đầu", mo_ta: "Nhiệm vụ đầu tiên được Ba Mẹ duyệt", dat: true, datLuc: luc(20000) },
    { ma: "mot_sach", ten: "Mọt sách", mo_ta: "5 lần đọc sách được duyệt", dat: true, datLuc: luc(6000) },
    { ma: "tay_dam_dang", ten: "Đôi tay đảm đang", mo_ta: "10 việc nhà được duyệt", dat: false, datLuc: null },
    { ma: "chuoi_7", ten: "Bền bỉ 7 ngày", mo_ta: "7 ngày liền có nhiệm vụ được duyệt", dat: false, datLuc: null }] },
  "GET lich-su": { ds: [{ delta: 10, loai: "nhiem_vu", ly_do: "Nhiệm vụ Rửa chén sau bữa ăn", created_at: luc(30) }, { delta: -25, loai: "phien", ly_do: "Chơi roblox.exe", created_at: luc(200) }] },
};
// #1420: tên nhiệm vụ dài tối đa 90 ký tự (thường · viết liền · tiếng Việt)
const TEN_DAI = ["Lorem Ipsum is simply dummy text of the printing and typesetting industry. Lorem Ipsum has", "m".repeat(90),
  "Dọn dẹp phòng ngủ, gấp chăn màn, xếp lại sách vở và quét sạch nhà trước khi Ba Mẹ về nhà"];
const NV_DAI = { ds: TEN_DAI.map((ten, i) => nv(`td${i}`, ten, "viec_nha", 100)) };
// #1462 «Kế hoạch»: máy chủ giả đang ở thứ Bảy 26/12/2026 (mốc cố định, không theo giờ máy chạy pha)
const kyKh = (loai, tuNgay, denNgay) => ({ loai, tuNgay, denNgay });
const MOC_KH = { homNay: "2026-12-26", ngayMai: "2026-12-27", tuanNay: kyKh("tuan", "2026-12-21", "2026-12-27"), tuanToi: kyKh("tuan", "2026-12-28", "2027-01-03"),
  thangNay: kyKh("thang", "2026-12-01", "2026-12-31"), thangToi: kyKh("thang", "2027-01-01", "2027-01-31") };
const viecKh = (id, ten, soLan, cach, o = {}) => ({ id, ten, soLan, cach, sao: null, baMeBo: false, canSua: false, nhan: null,
  taskId: null, tinhTrang: null, guiDuoc: false, daLam: 0, saoDuoc: 0, luotCho: [], lamLai: null, tuChoi: null, soLanLo: 0, ...o });
const VIEC_KH = [viecKh("v1", "Tưới cây", 3, "anh"), viecKh("v2", "Tập đàn 15 phút", 3, "ghi_am"), viecKh("v3", "Vẽ một bức tranh", 1, "anh")];
const keHoach = (o = {}) => ({ id: "kh1", con: "c1", tenCon: KEN, ...MOC_KH.tuanToi, trangThai: "cho_duyet", daDuyet: false, ban: 1, suaDuoc: true, batDauSau: 2, conNgay: 9, batDauLuc: "2026-12-27T17:00:00.000Z", han: "2027-01-03T17:00:00.000Z", tongLan: 7, daLam: 0, saoDuoc: 0, chonLaiTu: null, loiNhan: null,
  nguoiXuLy: null, xuLyLuc: null, guiLuc: "2026-12-26T12:30:00.000Z", taoLuc: "2026-12-26T12:00:00.000Z", viec: VIEC_KH, saoToiDa: null, doi: null, ...o });
const KH_DUYET = keHoach({ trangThai: "da_duyet", daDuyet: true, suaDuoc: false, saoToiDa: 30, tongLan: 6, nguoiXuLy: "Mẹ Lan",
  viec: [{ ...VIEC_KH[0], sao: 5, taskId: "tv1", tinhTrang: "chua_toi_ngay" }, { ...VIEC_KH[1], sao: 5, taskId: "tv2", tinhTrang: "chua_toi_ngay" }, { ...VIEC_KH[2], baMeBo: true }] });
const KH_NHO_SUA = keHoach({ trangThai: "can_sua", loiNhan: "Tuần tới nhà mình về bà 2 ngày. Con tưới cây 2 lần thôi nhé!", nguoiXuLy: "Mẹ Lan", xuLyLuc: "2026-12-26T12:42:00.000Z",
  viec: [{ ...VIEC_KH[0], canSua: true }, VIEC_KH[1], VIEC_KH[2]] });
const dsKh = (...ds) => ({ moc: MOC_KH, ds });
// #1465 «Kế hoạch» đang làm (đủ ba trạng thái việc), một kế hoạch đủ ba cách khoe, các kế hoạch đã hết hạn
const TUAN_NAY = { ...kyKh("tuan", "2026-12-21", "2026-12-27"), batDauSau: 0, conNgay: 2, batDauLuc: "2026-12-20T17:00:00.000Z", han: "2026-12-27T17:00:00.000Z" };
const dangLamKh = (o = {}) => keHoach({ id: "kh2", ...TUAN_NAY, trangThai: "dang_lam", daDuyet: true, suaDuoc: false, ...o });
const KH_LAM = dangLamKh({ tongLan: 7, daLam: 5, saoDuoc: 25, saoToiDa: 40, viec: [
  viecKh("b1", "Tập đàn 15 phút", 3, "ghi_am", { sao: 5, taskId: "tb1", tinhTrang: "con_lan", guiDuoc: true, daLam: 2, saoDuoc: 10 }),
  viecKh("b2", "Dọn góc học tập", 1, "anh", { sao: 10, taskId: "tb2", tinhTrang: "cho_duyet", luotCho: ["lb2"] }),
  viecKh("b3", "Tưới cây", 3, "anh", { sao: 5, taskId: "tb3", tinhTrang: "xong", daLam: 3, saoDuoc: 15 })] });
/** Ba việc, ba cách khoe; `doi` = phần đổi của từng việc theo id. */
const kh3Cach = (doi = {}, o = {}) => dangLamKh({ tongLan: 5, saoToiDa: 25, viec: [["a1", "Tưới cây", 3, "anh"], ["a2", "Tập đàn 15 phút", 1, "ghi_am"], ["a3", "Đọc xong 1 cuốn sách", 1, "van_ban"]]
  .map(([id, ten, lan, cach]) => viecKh(id, ten, lan, cach, { sao: 5, taskId: `t${id}`, tinhTrang: "con_lan", guiDuoc: true, ...doi[id] })), ...o });
const hetHanKh = (o = {}) => keHoach({ id: "kh5", ...kyKh("tuan", "2026-12-14", "2026-12-20"), batDauSau: 0, conNgay: 0, batDauLuc: "2026-12-13T17:00:00.000Z", han: "2026-12-20T17:00:00.000Z", trangThai: "het_han", daDuyet: true, suaDuoc: false,
  tongLan: 7, daLam: 6, saoDuoc: 35, saoToiDa: 40, viec: [
    viecKh("e1", "Tập đàn 15 phút", 3, "ghi_am", { sao: 5, taskId: "te1", tinhTrang: "het_han", daLam: 2, saoDuoc: 10, soLanLo: 1 }),
    viecKh("e2", "Dọn góc học tập", 1, "anh", { sao: 10, taskId: "te2", tinhTrang: "xong", daLam: 1, saoDuoc: 10 }),
    viecKh("e3", "Tưới cây", 3, "anh", { sao: 5, taskId: "te3", tinhTrang: "xong", daLam: 3, saoDuoc: 15 })], ...o });
const KH_HET = hetHanKh();
const DS_DA_LAP = dsKh(KH_LAM, KH_HET, hetHanKh({ id: "kh6", ...kyKh("ngay", "2026-12-13", "2026-12-13"), saoDuoc: 10, viec: KH_HET.viec.slice(0, 2) }),
  hetHanKh({ id: "kh7", ...kyKh("thang", "2026-11-01", "2026-11-30"), saoDuoc: 90 }));
coBan["GET ke-hoach/kh2"] = { keHoach: KH_LAM };
coBan["GET ke-hoach/kh5"] = { keHoach: KH_HET };
coBan["GET ke-hoach"] = dsKh(KH_LAM,
  { ...KH_DUYET, id: "kh3", ...kyKh("ngay", "2026-12-27", "2026-12-27"), batDauSau: 1, conNgay: 2 }, keHoach());
coBan["GET ke-hoach/kh1"] = { keHoach: keHoach() };
coBan["POST ke-hoach"] = { keHoach: keHoach() };
coBan["POST ke-hoach/kh1/gui"] = { keHoach: keHoach({ ban: 2 }) };
const KH_DAI = keHoach({ viec: TEN_DAI.map((ten, i) => viecKh(`d${i}`, ten, 100, "van_ban", { canSua: true })), trangThai: "can_sua", loiNhan: TEN_DAI[1], nguoiXuLy: "Mẹ Lan", xuLyLuc: "2026-12-26T12:42:00.000Z" });

let kb = { ...coBan };          // "METHOD đường" → dữ liệu | { status, body } | "mat_mang"
let matMang = false;
const nhatKy = [];

// ---------------------------------------------------------------- Chrome + CDP
const hoSo = mkdtempSync(join(tmpdir(), "aiig-pha-tre-"));
const ANH_TEP = join(hoSo, "bon-rua.png");
writeFileSync(ANH_TEP, Buffer.from(PNG, "base64"));
// Máy CI có lúc Chrome chạy mà 30 giây không ra trang nào (#1492) ⇒ giết rồi mở lại với hồ sơ mới, tối đa 3 lần; vẫn không được thì đỏ với câu rõ ràng.
let chrome, trang;
for (let lan = 1; lan <= 3 && !trang; lan++) {
  chrome = spawn(CHROME, ["--headless=new", "--use-mock-keychain", "--password-store=basic", `--remote-debugging-port=${CDP}`, `--user-data-dir=${join(hoSo, `ho-so-${lan}`)}`, "--no-first-run",
    "--no-default-browser-check", "--window-size=420,900", "--lang=vi-VN", "about:blank"], { stdio: "ignore" });
  for (let i = 0; i < 60 && !trang; i++) {
    try { trang = (await (await fetch(`http://127.0.0.1:${CDP}/json/list`, { signal: AbortSignal.timeout(5000) })).json()).find((x) => x.type === "page"); } catch { /* chờ Chrome */ }
    if (!trang) await sleep(500);
  }
  if (!trang) { console.log(`Chrome không ra trang nào (lần ${lan}/3)`); chrome.kill("SIGKILL"); await sleep(1000); }
}
if (!trang) { console.log("LỖI: Chrome headless không mở được sau 3 lần, chưa thử màn nào"); process.exit(1); }
const ws = new WebSocket(trang.webSocketDebuggerUrl);
await new Promise((r) => (ws.onopen = r));
let so = 0; const cho = {};
let khiChonTep = null;          // Page.fileChooserOpened → hàm xử lý (chụp bằng chứng trên web)
ws.onmessage = async (e) => {
  const m = JSON.parse(e.data);
  if (m.id && cho[m.id]) { cho[m.id](m.result ?? m.error); delete cho[m.id]; return; }
  if (process.env.PHA_GO && (m.method === "Runtime.exceptionThrown" || m.method === "Runtime.consoleAPICalled")) console.log("   [trang]", JSON.stringify(m.params.exceptionDetails?.exception?.description ?? m.params.args?.map((a) => a.value ?? a.description)).slice(0, 300));
  if (m.method === "Page.fileChooserOpened") { khiChonTep?.(m.params); return; }
  if (m.method !== "Fetch.requestPaused") return;
  const { requestId, request } = m.params;
  const d = new URL(request.url).pathname.replace(/^\/api\/(m|kid|device)\//, "");
  const khoa = `${request.method} ${d}`;
  let body = null; try { body = request.postData ? JSON.parse(request.postData) : null; } catch { /* không JSON */ }
  if (request.method === "OPTIONS") return goi("Fetch.fulfillRequest", { requestId, responseCode: 204, responseHeaders: [] });
  nhatKy.push({ m: request.method, d, body, matMang, auth: request.headers?.Authorization ?? request.headers?.authorization ?? null });
  const tl = matMang ? "mat_mang" : kb[khoa];
  if (tl?.tre) await sleep(tl.tre);                          // #1462: máy chủ trả lời chậm `tre` ms (dùng kèm {status, body})
  if (tl === "mat_mang") return goi("Fetch.failRequest", { requestId, errorReason: "InternetDisconnected" });
  const { status, data } = tl === undefined ? { status: 404, data: { error: "khong_co_duong", message: `pha-tre.mjs chưa giả ${khoa}` } }
    : tl && typeof tl === "object" && "status" in tl ? { status: tl.status, data: tl.body } : { status: 200, data: tl };
  if (tl === undefined) console.log("   (chưa giả)", khoa);
  if (tl?.roiMatMang) matMang = true;                        // trả xong câu này thì rớt mạng
  void goi("Fetch.fulfillRequest", { requestId, responseCode: status, responseHeaders: [{ name: "content-type", value: "application/json" }],
    body: Buffer.from(JSON.stringify(data)).toString("base64") });
};
const goi = (method, params = {}) => new Promise((r) => { cho[++so] = r; ws.send(JSON.stringify({ id: so, method, params })); });
await goi("Page.enable");
await goi("DOM.enable");
if (process.env.PHA_GO) await goi("Runtime.enable");
await goi("Fetch.enable", { patterns: [{ urlPattern: `${GOC}/api/*`, requestStage: "Request" }] });
await goi("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await goi("Emulation.setLocaleOverride", { locale: "vi-VN" });
const js = async (expr) => (await goi("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;
/** Chạy hàm trong trang với tham số truyền riêng (không ghép dữ liệu vào chuỗi mã). */
const goiHam = async (ham, ...ts) => { const { result } = await goi("Runtime.evaluate", { expression: "globalThis" });
  return (await goi("Runtime.callFunctionOn", { functionDeclaration: ham.toString(), objectId: result.objectId, arguments: ts.map((value) => ({ value })), returnByValue: true, awaitPromise: true })).result?.value; };
const chu = () => js("document.body.innerText");
/** Mở `duong` với phiên Con (token) + máy đã ghép; `daXem` = các lượt đã ăn mừng (mặc định l1 — Nhà không tự mở màn ăn mừng). */
const di = async (duong, o = {}) => {
  const { con = "tok-con", mayTok = "tok-may", daXem = ["l1"] } = o;
  await goi("Page.navigate", { url: `${GOC}/tre/chon-ten` });
  await sleep(300);
  await js(`(() => { localStorage.clear(); ${con ? `localStorage.setItem("aiig_con", ${JSON.stringify(con)});` : ""}
    ${mayTok ? `localStorage.setItem("aiig_may", ${JSON.stringify(mayTok)});` : ""} localStorage.setItem("aiig_tre_da_xem", ${JSON.stringify(JSON.stringify(daXem))}); })()`);
  await goi("Page.navigate", { url: `${GOC}${duong}` });
};
const doi = async (txt, ms = 8000) => { for (let t = 0; t < ms; t += 250) { if ((await chu())?.includes(txt)) return true; await sleep(250); } return false; };
const bamToaDo = async (r) => {
  await sleep(250);
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) { await goi("Input.dispatchMouseEvent", { type, x: r.x, y: r.y, button: "left", clickCount: 1 }); await sleep(80); }
  await sleep(400);
  return true;
};
let cham = 0;                   // đếm chạm (kịch bản ≤ 3 chạm)
/** Bấm vào chữ `txt` bằng chuột thật (CDP Input) — Pressable của react-native-web nghe pointer, không nghe .click(). */
const bam = async (txt) => {
  await sleep(150);
  const tim = `[...document.querySelectorAll("div,span")].filter((e) => e.innerText?.trim() === ${JSON.stringify(txt)}).pop()`;
  if (!(await js(`(() => { const el = ${tim}; if (!el) return false; const b = el.getBoundingClientRect(); if (b.top < 0 || b.bottom > innerHeight) el.scrollIntoView({ block: "center" }); return true; })()`))) return false;
  await sleep(300);                       // chờ cuộn + bố cục ổn định rồi mới đo lại toạ độ và bấm
  const r = await js(`(() => { const el = ${tim}; if (!el) return null; const b = el.getBoundingClientRect(); const v = window.visualViewport;
    return { x: b.x + b.width / 2 - (v?.offsetLeft ?? 0), y: b.y + b.height / 2 - (v?.offsetTop ?? 0) }; })()`);
  if (!r) return false;
  cham++;
  return bamToaDo(r);
};
/** Bấm phần tử có aria-label `nhan` (nút không chữ: nút chụp). */
const bamNhan = async (nhan) => {
  await sleep(150);
  const r = await js(`(() => { const el = [...document.querySelectorAll("[aria-label]")].filter((e) => e.getAttribute("aria-label") === ${JSON.stringify(nhan)} && e.getBoundingClientRect().width > 0).pop();
    if (!el) return null; const b = el.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (!r) return false;
  cham++;
  return bamToaDo(r);
};
/** Gõ vào ô có aria-label `nhan` (setter gốc + sự kiện input — React nhận như người gõ). */
const go = (nhan, gt) => js(`(() => { const i = [...document.querySelectorAll("input,textarea")].find((e) => e.getAttribute("aria-label") === ${JSON.stringify(nhan)});
  if (!i) return false; const s = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), "value").set; s.call(i, ${JSON.stringify(gt)});
  i.dispatchEvent(new Event("input", { bubbles: true })); return true; })()`);
/** Chụp bằng chứng trên web: bấm nút chụp ⇒ trình duyệt mở hộp chọn ảnh/camera ⇒ đưa tệp ảnh vào (như Con chụp xong). #1158: chụp xong chưa gửi —
 *  #1460: hình nằm ở «Hình của con», chỉ «Gửi Ba Mẹ xem» mới gửi (`chupVaGui`). `nut` = nút bấm ra hộp chọn («Chụp hình» / «Chọn từ thư viện»),
 *  `tep` rỗng = Con huỷ hộp chọn. Trả {capture, nhieu} của ô chọn tệp, null = không mở được hộp chọn. */
const layHinh = async (nut = "Chụp hình", tep = [ANH_TEP]) => {
  await goi("Page.setInterceptFileChooserDialog", { enabled: true });
  const mo = new Promise((ok) => { khiChonTep = ok; setTimeout(() => ok(null), 5000); });
  await bamNhan(nut);
  const p = await mo;
  khiChonTep = null;
  if (!p) return null;
  const { node } = await goi("DOM.describeNode", { backendNodeId: p.backendNodeId });
  if (tep.length) await goi("DOM.setFileInputFiles", { files: tep, backendNodeId: p.backendNodeId });
  return { capture: node.attributes.includes("capture"), nhieu: p.mode === "selectMultiple" };
};
const chupVaGui = async () => (await layHinh()) && (await doi("1/3 hình")) && (await bam("Gửi Ba Mẹ xem"));
/** Các tệp hình màu trơn (đỏ, lục, lam…) để kiểm đúng hình, đúng thứ tự. */
const MAU_HINH = { do: "#e00000", luc: "#00b000", lam: "#0000e0", vang: "#e0c000", den: "#101010" };
const tepMau = Object.fromEntries(Object.keys(MAU_HINH).map((k) => [k, join(hoSo, `hinh-${k}.png`)]));
const taoTepMau = async () => {
  for (const [k, mau] of Object.entries(MAU_HINH)) {
    const b64 = await js(`(() => { const c = document.createElement("canvas"); c.width = 60; c.height = 40; const x = c.getContext("2d"); x.fillStyle = "${mau}"; x.fillRect(0, 0, 60, 40); return c.toDataURL("image/png").split(",")[1]; })()`);
    writeFileSync(tepMau[k], Buffer.from(b64, "base64"));
  }
};
/** Tên màu + cỡ của từng hình trong bài đã gửi (giải mã JPEG thật trong trang). */
const docHinh = (anh) => goiHam(async function (ds, mauHinh) {
  return Promise.all(ds.map(async (u) => {
    const i = new Image(); i.src = u; await i.decode();
    const c = document.createElement("canvas"); c.width = c.height = 1; const x = c.getContext("2d"); x.drawImage(i, 0, 0, 1, 1); const p = x.getImageData(0, 0, 1, 1).data;
    const lech = (m) => [1, 3, 5].reduce((t, k, n) => t + Math.abs(parseInt(m.slice(k, k + 2), 16) - p[n]), 0);
    return { mau: Object.keys(mauHinh).sort((k, l) => lech(mauHinh[k]) - lech(mauHinh[l]))[0], rong: i.naturalWidth, cao: i.naturalHeight };
  }));
}, anh.map((a) => `data:${a.mime};base64,${a.base64}`), MAU_HINH);
/** Nút có nhãn `nhan` đang mờ? null = không có nút đó. */
const nutMo = (nhan) => goiHam(function (n) { const e = [...document.querySelectorAll("[role=button]")].filter((x) => x.getAttribute("aria-label") === n).pop();
  return e ? e.getAttribute("aria-disabled") === "true" : null; }, nhan);
await goi("Page.navigate", { url: "about:blank" });
await taoTepMau();

// ---------------------------------------------------------------- cổng chuẩn giao diện
if (process.argv.includes("--giao-dien")) {
  const { chayCong } = await import("./giao-dien.mjs");
  const M = (ten, duong, cho, tc = {}) => ({ ten, duong, cho, ...tc });
  const teen = { "GET toi": toi({ ten: BILL, nhom: "teen", id: "c2" }) };
  const khoa = { "GET nha": nha({ quy: quy({ khoa: true }) }), "GET quy": { quy: quy({ khoa: true }), sao: 45, phutDoiDuoc: 0, ngoaiLe: [], yeuCauCho: [] }, "GET sao": sao({ khoa: true }) };
  const hetSao = { "GET sao": sao({ sao: 0, phutCon: 0, hetSao: true }), "GET quy": { quy: quy({ conPhut: 0 }), sao: 0, phutDoiDuoc: 0, ngoaiLe: [], yeuCauCho: [] } };
  const moHet = { "GET toi": toi({}, { cheDo: "mo_het" }) };
  const dsMan = [
    M("con-chon-ten", "/tre/chon-ten", "Ai đang dùng máy?", { con: null }),
    M("con-chon-ten (điện thoại, #1183)", "/tre/chon-ten", "Gỡ máy này", { con: null, kb: { "POST ho-so": { con: [{ id: "c1", ten: KEN, avatar: "rob", coPin: false }, { id: "c2", ten: BILL, avatar: "rob", coPin: false }], dienThoai: true } } }),
    M("con-ma-go-may (#1183)", "/tre/ba-me?viec=go", "Mã gỡ máy", { con: null, kb: { "POST ho-so": { con: [], dienThoai: true } } }),
    M("con-da-go (#1183)", "/tre/da-go", "Đã gỡ máy", { con: null, mayTok: null }),
    M("con-chon-ten (ghép máy)", "/tre/chon-ten", "Mình giữ sao và phút chơi cùng con", { con: null, mayTok: null }),
    M("con-chao", "/tre/chao", "Nhận 10 sao"),
    M("con-trang", "/tre/nha", "Còn 45 sao = 45 phút chơi"),
    M("con-trang (Mở hết)", "/tre/nha", "Mở hết · không tính phút", { kb: moHet }),
    M("con-trang (Ba Mẹ khoá máy)", "/tre/nha", "Ba Mẹ đang khoá máy", { kb: khoa }),
    M("con-trang (teen)", "/tre/nha", "Chơi bằng sao · 1 sao = 1 phút", { kb: teen }),
    M("con-trang (mất mạng)", "/tre/nha", "Mất mạng rồi", { matMang: true }),
    M("con-xin-vay", "/tre/them-gio", "Xin Ba Mẹ cho vay sao"),
    M("con-xin-vay (hết sao)", "/tre/them-gio", "Hết sao rồi", { kb: hetSao }),
    M("con-het-sao", "/tre/het-phien", "Hết sao rồi", { kb: hetSao }),
    M("con-ba-me-khoa", "/tre/gio-ngu?ly=ba_me_khoa", "Ba Mẹ đang khoá máy", { kb: khoa }),
    M("con-nhiem-vu", "/tre/nhiem-vu", "Chưa làm"),
    M("con-nhiem-vu (tên dài, #1420)", "/tre/nhiem-vu", "Chưa làm", { kb: { "GET nhiem-vu": NV_DAI } }),
    M("con-nhiem-vu (trống)", "/tre/nhiem-vu", "Chưa có nhiệm vụ nào", { kb: { "GET nhiem-vu": { ds: [] } } }),
    M("con-ke-hoach (#1462)", "/tre/ke-hoach", "Sắp tới"),
    M("con-ke-hoach (trống, #1462)", "/tre/ke-hoach", "Con chưa có kế hoạch nào", { kb: { "GET ke-hoach": dsKh() } }),
    M("con-lap-ke-hoach (1 ngày, #1462)", "/tre/ke-hoach/lap?loai=ngay", "Con chọn ngày nào?"),
    M("con-lap-ke-hoach (1 tuần, #1462)", "/tre/ke-hoach/lap?loai=tuan", "Con chọn tuần nào?"),
    M("con-lap-ke-hoach (1 tháng, #1462)", "/tre/ke-hoach/lap?loai=thang", "Con chọn tháng nào?"),
    M("con-lap-ke-hoach (thêm việc, #1462)", "/tre/ke-hoach/lap?loai=tuan", "Con khoe với Ba Mẹ bằng cách nào?", { sau: async () => { await doi("Thêm việc"); await bamNhan("Thêm việc"); } }),
    M("con-lap-ke-hoach (lịch, #1462)", "/tre/ke-hoach/lap?loai=ngay", "Hạn của kế hoạch là hết ngày con chọn.", { sau: async () => { await doi("Ngày khác"); await bamNhan("Ngày khác, Xem lịch"); } }),
    M("con-ke-hoach-da-gui (#1462)", "/tre/ke-hoach/kh1", "Ba Mẹ đang xem kế hoạch của con!"),
    M("con-ke-hoach-gui-lai (#1462)", "/tre/ke-hoach/kh1", "Ba Mẹ sẽ xem bản con vừa sửa!", { kb: { "GET ke-hoach/kh1": { keHoach: keHoach({ ban: 2, viec: [{ ...VIEC_KH[0], nhan: "doi" }, VIEC_KH[1], { ...VIEC_KH[2], nhan: "moi" }] }) } } }),
    M("con-ke-hoach-duyet (bỏ 1 việc, #1462)", "/tre/ke-hoach/kh1", "Còn 2 ngày nữa bắt đầu", { kb: { "GET ke-hoach/kh1": { keHoach: KH_DUYET } } }),
    M("con-ke-hoach-dang-lam (#1465)", "/tre/ke-hoach/kh2", "Xong 5/7 lần"),
    M("con-ke-hoach-lam-lai (tên dài, #1465)", "/tre/ke-hoach/kh2", "Ba Mẹ nhờ làm lại", { kb: { "GET ke-hoach/kh2": { keHoach: dangLamKh({ tongLan: 300, saoToiDa: 15000, viec: TEN_DAI.map((ten, i) =>
      viecKh(`d${i}`, ten, 100, "anh", { sao: 50, taskId: `td${i}`, tinhTrang: "lam_lai", guiDuoc: true, luotCho: ["lx"], lamLai: { luot: `ll${i}`, loiNhan: TEN_DAI[1], lyDo: null } })) }) } } }),
    M("con-ke-hoach-het-han (#1465)", "/tre/ke-hoach/kh5", "Lỡ 1 lần"),
    M("con-ke-hoach-khoe-hinh (#1465)", "/tre/chup/la1?kh=kh2&viec=a1", "Con gửi hình bằng cách nào?", { kb: { "GET ke-hoach/kh2": { keHoach: kh3Cach() } } }),
    M("con-ke-hoach-khoe-luc-het-han (#1465)", "/tre/chup/la1?kh=kh5&viec=e1", "Kế hoạch hết hạn rồi"),
    M("con-ke-hoach-da-lap (#1465)", "/tre/ke-hoach/da-lap", "Tháng 11 · 1/11 – 30/11", { kb: { "GET ke-hoach": DS_DA_LAP } }),
    M("con-ke-hoach-da-lap (trống, #1465)", "/tre/ke-hoach/da-lap", "Con chưa lập kế hoạch nào", { kb: { "GET ke-hoach": dsKh() } }),
    M("con-ke-hoach-hoi-xoa (#1465)", "/tre/ke-hoach/kh5", "Con xóa kế hoạch này nhé?", { sau: async () => { await doi("Lỡ 1 lần"); await bamNhan("Xóa kế hoạch này"); } }),
    M("con-ke-hoach-nho-sua (tên dài, #1462)", "/tre/ke-hoach/kh1", "Ba Mẹ muốn con sửa 3 việc.", { kb: { "GET ke-hoach/kh1": { keHoach: KH_DAI } } }),
    M("con-sua-ke-hoach (tên dài, #1462)", "/tre/ke-hoach/lap?id=kh1", "Con chưa đổi gì so với bản đã gửi.", { kb: { "GET ke-hoach": dsKh(KH_DAI) } }),
    M("con-nv-chi-tiet", "/tre/nv/t0", "Hôm nay đã làm 2/3 lần"),
    M("con-nv-chi-tiet (AiiRob)", "/tre/nv/t6", "Học với AiiRob"),
    M("con-nv-dang", "/tre/dang/l9?nv=t1", "Đang đọc sách 50 trang"),
    M("con-chup", "/tre/chup/l9?nv=t0", "Con gửi hình bằng cách nào?"),
    M("con-chup (đã có hình, #1460)", "/tre/chup/l9?nv=t0", "2/3 hình", { sau: () => layHinh("Chọn từ thư viện", [tepMau.do, tepMau.lam]) }),
    M("con-chup (đủ 3 hình, #1460)", "/tre/chup/l9?nv=t0", "3/3 hình", { sau: () => layHinh("Chọn từ thư viện", [tepMau.do, tepMau.lam, tepMau.luc]) }),
    M("con-chup (tấm Thêm hình, #1460)", "/tre/chup/l9?nv=t0", "Thôi", { sau: async () => { await layHinh(); await doi("1/3 hình"); await bamNhan("Thêm hình"); } }),
    M("con-ghi-am", "/tre/chup/l9?nv=t5", "Bắt đầu ghi âm"),
    M("con-cho-duyet", "/tre/cho-duyet?diem=10", "Ba Mẹ đang xem nha!"),
    M("con-cho-duyet (mất mạng)", "/tre/cho-duyet?diem=10&xep=1", "Ba Mẹ đang xem nha!"),
    M("con-duoc-duyet", "/tre/duoc-duyet/l1", "Giỏi quá!"),
    M("con-chup-lai", "/tre/chup-lai/l2?nv=t0", "Làm lại xong vẫn được +10 sao"),
    M("con-chan-app", "/tre/chan-app?muc=com.google.android.youtube&ten=YouTube", "Xin Ba Mẹ mở YouTube"),
    M("con-chan-web", "/tre/chan-web?url=scratch.mit.edu", "Trang này chưa có trong danh sách"),
    M("con-chan-web (teen)", "/tre/chan-web?url=scratch.mit.edu", "Trang này chưa có trong danh sách", { kb: teen }),
    M("con-xin-phep", "/tre/xin-phep?loai=mo_web&gia=scratch.mit.edu&tu=chan-web", "Xin mở trang web"),
    M("con-xin-them (app)", "/tre/xin-phep?them=app&gia=YouTube", "Xin Ba Mẹ thêm YouTube"),
    M("con-xin-them (web)", "/tre/xin-phep?them=web&gia=scratch.mit.edu", "Xin Ba Mẹ mở trang này"),
    M("con-yeu-cau", "/tre/yeu-cau", "Ba Mẹ đã thêm"),
    M("con-yeu-cau (trống)", "/tre/yeu-cau", "chưa xin gì cả", { kb: { "GET yeu-cau": { ds: [], lyDoNhanh: [] } } }),
    M("con-gio-may", "/tre/gio-may?lech=61", "Giờ trên máy bị lệch", { kb: teen }),
    M("con-cua-hang", "/tre/cua-hang", "Quà con đổi được"),
    M("con-cua-hang (quà mờ #1160)", "/tre/cua-hang", "Hết lượt tháng này", { kb: { "GET cua-hang": CUA_HANG_1160 } }),
    M("con-cua-hang (trống)", "/tre/cua-hang", "Chưa có quà nào", { kb: { "GET cua-hang": { soDu: 45, qua: [] }, "GET nha": nha({ quy: quy({ doiSao: { bat: false, toiDaNgay: 30, conDoiDuoc: 30 } }) }) } }),
    M("con-doi-qua", "/tre/doi/q1", "Gửi Ba Mẹ đổi quà"),
    M("con-vi-qua", "/tre/vi-qua", "Đã trao"),
    // #947: quà Ba Mẹ phát rồi huỷ ⇒ «Ba Mẹ huỷ <ngày> · hoàn N sao» + nhãn «Đã huỷ» (không phải «Đã từ chối»); hoàn = giá − phần ứng đã gỡ
    M("con-vi-qua (đã huỷ)", "/tre/vi-qua", "Ba Mẹ huỷ", { kb: { "GET vi-qua": { voucher: [], phieu: [], daTrao: [],
      daTuChoi: [{ id: "r4", ten: "Đi ăn kem", loai: "dac_quyen", diem: 100, hoan: 80, ba_me_phat: true, xu_ly_luc: luc(60) }] } } }),
    M("con-vi-qua (trống)", "/tre/vi-qua", "Chưa có quà nào", { kb: { "GET vi-qua": { voucher: [], phieu: [], daTrao: [] } } }),
    M("con-quy-tac", "/tre/quy-tac", "App Tính phút trả bằng sao"),
    M("con-quy-tac (teen)", "/tre/quy-tac", "App Tính phút trả bằng sao", { kb: teen }),
    M("con-huy-hieu", "/tre/huy-hieu", "Cấp 4 · Mầm xanh"),
    M("con-win-cai", "/tre/cai?tep=MinecraftInstaller.exe", "Minecraft chưa có trong danh sách", { kb: teen }),
    M("con-nhac", "/tre/nhac?phut=5", "Còn 5 phút chơi"),
  ];
  const vao = async (m) => {
    kb = { ...coBan, ...(m.kb ?? {}) };
    matMang = !!m.matMang;
    await di(m.duong, { con: m.con === undefined ? "tok-con" : m.con, mayTok: m.mayTok === undefined ? "tok-may" : m.mayTok });
    if (m.sau) { await sleep(1500); await m.sau(); }
    const ok = await doi(m.cho, 8000);
    matMang = false;
    if (ok) return true;
    console.log(`    KHÔNG TẢI: chưa thấy «${m.cho}» ở ${m.duong}: ${(await chu())?.replace(/\s+/g, " ").slice(0, 160)}`);
    return false;
  };
  const tong = await chayCong({ goi, js, sleep, dsMan, vao });
  ws.close(); chrome.kill(); may.close();
  await sleep(500);
  try { rmSync(hoSo, { recursive: true, force: true }); } catch { /* Chrome còn giữ tệp */ }
  process.exit(tong ? 1 : 0);
}

// ---------------------------------------------------------------- kịch bản luồng chính
let sai = 0;
const kq = [];
const xet = async (dk, ten) => { kq.push([dk, ten]); console.log(`${dk ? "đạt" : "SAI"} ${ten}`); if (!dk) { sai++; console.log("    gọi: " + nhatKy.slice(-6).map((x) => `${x.m} ${x.d}`).join(" · ")); console.log("    màn: " + ((await chu()) ?? "").replace(/\s+/g, " ").slice(0, 400));
  if (process.env.PHA_CHUP) { const a = await goi("Page.captureScreenshot", { format: "png" }); writeFileSync(`${process.env.PHA_CHUP}/tre-sai-${kq.length}.png`, Buffer.from(a.data, "base64")); } } };
const kichBan = async (ten, fn) => { if (process.env.PHA_CHI && !ten.includes(process.env.PHA_CHI)) return; console.log(`\n# ${ten}`); kb = { ...coBan }; matMang = false; nhatKy.length = 0; cham = 0; try { await fn(); } catch (e) { await xet(false, `${ten}: lỗi ${e}`); } };
const coGoi = (d, dk = () => true) => nhatKy.some((x) => x.d === d && !x.matMang && dk(x.body ?? {}));

await kichBan("Chọn tên (bé chưa đặt PIN) → vào Nhà (máy dùng chung)", async () => {
  await di("/tre/chon-ten", { con: null });
  await xet(await doi("Ai đang dùng máy?"), "màn chọn tên");
  await xet(await doi(BILL), "hiện mọi hồ sơ trên máy");
  await xet(!(await chu()).includes("PIN"), "không còn nhắc PIN");
  await bam(KEN);
  await xet(await doi("Còn 45 sao = 45 phút chơi", 9000), "chạm tên ⇒ vào Nhà");
  await xet(coGoi("dang-nhap-be", (b) => b.con === "c1" && b.pin === undefined), "gửi dang-nhap-be đúng hồ sơ, không PIN");
  await xet(await doi("45 sao"), "sao luôn ở trên cùng");
  await xet(!(await chu()).includes("điểm"), "không còn chữ «điểm» ở Nhà");
});

await kichBan("Đường cũ /tre/pin ⇒ chọn tên", async () => {
  await di("/tre/pin", { con: null });
  await xet(await doi("Ai đang dùng máy?", 9000), "chuyển sang chọn tên");
});

await kichBan("Agent Windows mở khung Kid với ?phien= ⇒ vào thẳng Nhà, phiên xoá khỏi URL", async () => {
  await di("/tre?phien=tok-q", { con: null });
  await xet(await doi("Còn 45 sao = 45 phút chơi", 9000), "vào thẳng Nhà");
  await xet((await js("localStorage.getItem(\"aiig_con\")")) === "tok-q", "giữ phiên Con từ query");
  await xet(!(await js("location.href")).includes("phien="), "phiên không còn trên URL");
});

await kichBan("Hết sao ⇒ Xin Ba Mẹ cho vay sao (30 sao + lời nhắn), không còn «Thêm giờ» / đổi sao lấy phút", async () => {
  kb["GET sao"] = sao({ sao: 0, phutCon: 0, hetSao: true });
  await di("/tre/them-gio");
  await xet(await doi("Hết sao rồi · 0 sao = 0 phút"), "nói hết sao, 0 sao = 0 phút");
  await bam("30 sao");
  await go("Nhắn Ba Mẹ", "con làm nốt bài với bạn ạ");
  await bam("Xin Ba Mẹ cho vay 30 sao");
  await xet(coGoi("xin-vay", (b) => b.soSao === 30 && b.mucDich === "choi" && b.loiNhan === "con làm nốt bài với bạn ạ"), "gửi xin-vay 30 sao + lời nhắn");
  const chuMan = await chu();
  for (const cu of ["Thêm giờ", "Đổi 15 sao", "ngoại lệ", "giờ ngủ", "Giờ ngủ", "Giờ học", "chặn", "điểm"]) await xet(!chuMan.includes(cu), `không còn chữ «${cu}»`);
});

await kichBan("Ba Mẹ khoá máy ⇒ màn khoá, không giờ ngủ / ngoại lệ", async () => {
  kb["GET quy"] = { quy: quy({ khoa: true }), sao: 45, phutDoiDuoc: 0, ngoaiLe: [], yeuCauCho: [] };
  kb["GET sao"] = sao({ khoa: true });
  await di("/tre/them-gio");
  await xet(await doi("Ba Mẹ đang khoá máy", 9000), "xin vay lúc khoá ⇒ màn khoá");
  const chuMan = await chu();
  await xet(!/ngoại lệ|giờ ngủ|Giờ ngủ|giờ học/.test(chuMan), "không còn ngoại lệ / giờ ngủ / giờ học");
  await xet(await doi("Nhắn Ba Mẹ"), "lối nhắn Ba Mẹ");
});

await kichBan("«Mở hết» ⇒ Nhà ghi không tính phút", async () => {
  kb["GET toi"] = toi({}, { cheDo: "mo_het" });
  await di("/tre/nha");
  await xet(await doi("Mở hết · không tính phút", 9000), "thẻ Mở hết · không tính phút");
  await xet(!(await chu()).includes("Xin Ba Mẹ cho vay sao"), "Mở hết ⇒ không có nút vay sao");
});

// #1460 «Khoe Ba Mẹ»: danh sách mở thẳng màn gửi hình; chụp hoặc chọn từ thư viện, trộn được, tối đa 3 hình
const soLan = (d) => nhatKy.filter((x) => x.d === d && !x.matMang).length;
const baiGui = (d) => nhatKy.find((x) => x.d === d && !x.matMang)?.body ?? {};
await kichBan("#1460 Nút trên từng việc theo trạng thái; «Khoe Ba Mẹ» → chụp 1 hình → gửi ⇒ chờ duyệt, ≤ 3 chạm", async () => {
  kb["GET nhiem-vu"] = { ds: [...DS_NV, nv("t9", "Gấp quần áo", "viec_nha", 10, { trang_thai_con: "can_bo_sung", luot_dang: "l2", loi_nhan: "chụp rõ hơn nhé" })] };
  await di("/tre/nhiem-vu");
  await doi("Khoe xong việc vẫn ở đây, mai con làm tiếp.");
  await xet(coGoi("nhiem-vu"), "tải nhiệm vụ (kèm việc AiiRob tự chấm)");
  const nut = await js(`[...document.querySelectorAll("[role=button]")].map((e) => e.getAttribute("aria-label")).filter((x) => /^(Khoe Ba Mẹ|Vào học): /.test(x ?? ""))`);
  await xet(JSON.stringify(nut) === JSON.stringify(["Khoe Ba Mẹ: Gấp quần áo", "Khoe Ba Mẹ: Rửa chén sau bữa ăn", "Khoe Ba Mẹ: Đọc sách 50 trang", "Khoe Ba Mẹ: Tự xếp chăn gối", "Khoe Ba Mẹ: Đọc to 1 trang truyện", "Vào học: Học 1 bài với AiiRob"]),
    `chỉ việc chưa làm / nhờ làm lại / AiiRob có nút bấm, làm lại đứng đầu: ${JSON.stringify(nut)}`);
  const c = await chu();
  await xet(c.includes("Chờ Ba Mẹ xem") && c.includes("Con đã gửi hình") && c.includes("Xong") && c.includes("Đã làm 2/3 lần · +10 sao") && c.includes("Hôm nay 2/8"), "đã gửi ⇒ «Chờ Ba Mẹ xem», đủ hôm nay ⇒ «Xong», số việc đã khoe");
  cham = 0;
  await bamNhan("Khoe Ba Mẹ: Rửa chén sau bữa ăn");
  await xet(await doi("Con gửi hình bằng cách nào?") && await doi("+10"), "mở thẳng màn gửi hình");
  await xet(coGoi("nhiem-vu/t0/bat-dau") && soLan("nhiem-vu/t0/bat-dau") === 1, "máy chủ mở đúng một lượt");
  await xet(await doi("Con đừng chụp mặt hay giấy tờ nhé."), "dòng nhắc an toàn");
  const o = await layHinh("Chụp hình", [tepMau.do]);
  await xet(o?.capture === true, "«Chụp hình» mở camera của máy (capture)");
  await xet(await doi("1/3 hình") && await doi("Ba Mẹ xem xong là con được +10 sao."), "chụp xong ⇒ hình nằm trong bài, chưa gửi");
  await xet(!coGoi("luot/l9/nop"), "chưa bấm «Gửi Ba Mẹ xem» ⇒ chưa gửi gì");
  await go("Viết cho Ba Mẹ", "Con rửa sạch rồi ạ");
  await bam("Gửi Ba Mẹ xem");
  await xet(await doi("Ba Mẹ đang xem nha!", 9000) && await doi("Chờ duyệt") && !(await chu())?.includes("⏳"), "gửi xong ⇒ chờ Ba Mẹ duyệt (icon, không emoji ⏳)");
  const b = baiGui("luot/l9/nop");
  await xet(b.anh?.length === 1 && b.anh[0].mime === "image/jpeg" && b.anh[0].nguon === "chup" && b.ghiChu === "Con rửa sạch rồi ạ", "một hình JPEG, nguồn «chup», kèm lời con viết");
  await xet(cham <= 3, `từ danh sách tới gửi xong: ${cham} chạm`);
});

await kichBan("#1460 Chọn 2 hình từ thư viện + chụp thêm 1 ⇒ đủ 3 hình đúng thứ tự; đủ 3 thì khoá nút lấy hình", async () => {
  await di("/tre/chup/l9?nv=t0");
  await doi("Con gửi hình bằng cách nào?");
  await xet(await doi("Con thêm ít nhất 1 hình rồi mới gửi được.") && (await nutMo("Gửi Ba Mẹ xem")) === true, "chưa có hình ⇒ nút gửi mờ + nói còn thiếu gì");
  await bam("Gửi Ba Mẹ xem");
  await xet(!coGoi("luot/l9/nop"), "bấm nút mờ không gửi gì");
  const o = await layHinh("Chọn từ thư viện", [tepMau.do, tepMau.luc]);
  await xet(o?.capture === false && o.nhieu === true, "ô thư viện: chọn được nhiều hình, không ép mở camera");
  await xet(await doi("2/3 hình"), "thêm 2 hình");
  await layHinh("Chọn từ thư viện", []);
  await xet((await chu()).includes("2/3 hình"), "mở thư viện rồi huỷ ⇒ hình cũ còn nguyên");
  await bamNhan("Thêm hình");
  await xet(await doi("Thôi"), "ô «Thêm» hỏi chụp hay chọn");
  await sleep(600);                       // tấm trượt lên xong mới đo toạ độ nút trong tấm
  await xet(!!(await layHinh("Chụp hình", [tepMau.lam])) && await doi("3/3 hình"), "chụp thêm 1 ⇒ đủ 3");
  await sleep(500);
  await xet((await nutMo("Chụp hình")) === true && (await nutMo("Chọn từ thư viện")) === true && (await nutMo("Thêm hình")) === null, "đủ 3 hình ⇒ hai nút mờ, hết ô «Thêm»");
  await bam("Gửi Ba Mẹ xem");
  await doi("Ba Mẹ đang xem nha!", 9000);
  const b = baiGui("luot/l9/nop");
  await xet(JSON.stringify((await docHinh(b.anh ?? [])).map((x) => x.mau)) === '["do","luc","lam"]' && b.anh.map((a) => a.nguon).join() === "thu_vien,thu_vien,chup", "gửi đủ 3 hình đúng thứ tự + nguồn từng hình");
});

await kichBan("#1460 Đang có 2 hình mà chọn 3 hình nữa ⇒ chỉ thêm 1; × bỏ đúng hình", async () => {
  await di("/tre/chup/l9?nv=t0");
  await doi("Con gửi hình bằng cách nào?");
  await layHinh("Chọn từ thư viện", [tepMau.do, tepMau.luc]);
  await doi("2/3 hình");
  await layHinh("Chọn từ thư viện", [tepMau.lam, tepMau.vang, tepMau.den]);
  await xet(await doi("3/3 hình") && await doi("Mỗi lần gửi nhiều nhất 3 hình nên chỉ thêm 1 hình."), "chỉ thêm 1 hình và nói rõ");
  await bamNhan("Bỏ hình 2");
  await xet(await doi("2/3 hình"), "× ⇒ còn 2 hình");
  await bam("Gửi Ba Mẹ xem");
  await doi("Ba Mẹ đang xem nha!", 9000);
  await xet(JSON.stringify((await docHinh(baiGui("luot/l9/nop").anh ?? [])).map((x) => x.mau)) === '["do","lam"]', "bỏ đúng hình thứ 2");
});

await kichBan("#1460 Tệp hỏng ⇒ nhờ chọn hình khác; hình lớn được nén ≤ 300 KB, cạnh ≤ 1280, không còn EXIF; bấm Gửi hai lần ⇒ một bài", async () => {
  await di("/tre/chup/l9?nv=t0");
  await doi("Con gửi hình bằng cách nào?");
  const hong = join(hoSo, "hong.jpg"), lon = join(hoSo, "lon.jpg");
  writeFileSync(hong, Buffer.from("day khong phai hinh"));
  await layHinh("Chọn từ thư viện", [hong]);
  await xet(await doi("Hình này chưa mở được. Con chọn hình khác nhé.") && (await nutMo("Gửi Ba Mẹ xem")) === true, "tệp hỏng ⇒ báo, không thêm hình");
  // hình 4000×3000 nhiễu hạt (nén khó), chèn đoạn APP1 Exif như ảnh chụp từ điện thoại
  const goc = Buffer.from(await js(`(() => { const o = document.createElement("canvas"); o.width = 1000; o.height = 750; const x = o.getContext("2d"), d = x.createImageData(1000, 750);
    let s = 7; for (let i = 0; i < d.data.length; i++) { s = (s * 1103515245 + 12345) % 2147483648; d.data[i] = i % 4 === 3 ? 255 : s >> 16 & 255; } x.putImageData(d, 0, 0);
    const c = document.createElement("canvas"); c.width = 4000; c.height = 3000; const y = c.getContext("2d"); y.imageSmoothingEnabled = false; y.drawImage(o, 0, 0, 4000, 3000); return c.toDataURL("image/jpeg", 0.95).split(",")[1]; })()`), "base64");
  const exif = Buffer.concat([Buffer.from("Exif\0\0", "latin1"), Buffer.from([0x4d, 0x4d, 0, 0x2a, 0, 0, 0, 8, 0, 0, 0, 0, 0, 0])]);
  writeFileSync(lon, Buffer.concat([goc.subarray(0, 2), Buffer.from([0xff, 0xe1, 0, exif.length + 2]), exif, goc.subarray(2)]));
  await layHinh("Chọn từ thư viện", [lon]);
  await xet(await doi("1/3 hình", 20000), `nhận hình ${(statSync(lon).size / 1048576).toFixed(1)} MB`);
  // hai cú bấm liền nhau, không chờ vẽ lại
  const r = await js(`(() => { const e = [...document.querySelectorAll("[role=button]")].find((x) => x.getAttribute("aria-label") === "Gửi Ba Mẹ xem"); const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  await Promise.all(["mousePressed", "mouseReleased", "mousePressed", "mouseReleased"].map((type) => goi("Input.dispatchMouseEvent", { type, x: r.x, y: r.y, button: "left", clickCount: 1 })));
  await xet(await doi("Ba Mẹ đang xem nha!", 9000), "gửi được");
  await sleep(800);
  await xet(soLan("luot/l9/nop") === 1, `bấm hai lần ⇒ một bài (thấy ${soLan("luot/l9/nop")})`);
  const a = baiGui("luot/l9/nop").anh?.[0], buf = Buffer.from(a?.base64 ?? "", "base64"), [cd] = a ? await docHinh([a]) : [];
  await xet(buf.length > 0 && buf.length <= 300 * 1024 && Math.max(cd?.rong ?? 9999, cd?.cao ?? 9999) <= 1280 && !buf.includes("Exif"), `đã nén: ${Math.round(buf.length / 1024)} KB, ${cd?.rong}×${cd?.cao}, không EXIF`);
});

await kichBan("#1460 Rớt mạng ngay sau khi bấm «Khoe Ba Mẹ» ⇒ vẫn đúng cách nộp (Viết), bài gửi đủ khi có mạng; việc trước/sau vẫn đòi 2 hình", async () => {
  kb["GET nhiem-vu"] = { ds: [nv("t10", "Kể chuyện đi học", "hoc_tap", 10, { bang_chung: "van_ban", bang_chung_ds: ["van_ban"] }), nv("t7", "Lau sàn nhà", "viec_nha", 10, { mo_ta: "Lau sàn, chụp trước và sau", dang_cho: 1 })] };
  kb["POST nhiem-vu/t10/bat-dau"] = { status: 200, body: { luot: "l5" }, roiMatMang: true };
  kb["POST nhiem-vu/t7/bat-dau"] = { status: 200, body: { luot: "l7" }, roiMatMang: true };
  kb["POST luot/l5/nop"] = { trang_thai: "cho_duyet" };
  await di("/tre/nhiem-vu");
  await xet(await doi("Chưa làm · +10 sao · 1 bài đang chờ Ba Mẹ xem"), "bài hôm trước chưa duyệt ⇒ hôm nay vẫn khoe được");
  await bamNhan("Khoe Ba Mẹ: Kể chuyện đi học");
  await xet(await doi("Kể lại 2 câu về việc con đã làm") && !(await chu()).includes("Con gửi hình bằng cách nào?"), "mất mạng ⇒ màn Viết, không phải màn gửi hình");
  await go("Con đã làm gì?", "Hôm nay con học vẽ. Con vẽ con mèo.");
  await bam("Gửi Ba Mẹ");
  await xet(await doi("Lưu ở máy, gửi khi có mạng", 9000), "bài vào hàng chờ");
  matMang = false;
  for (let t = 0; t < 30 && !coGoi("luot/l5/nop"); t++) await sleep(500);
  await xet(coGoi("luot/l5/nop", (b) => b.cach === "van_ban" && b.ghiChu === "Hôm nay con học vẽ. Con vẽ con mèo."), "có mạng ⇒ gửi đúng bài viết");
  await di("/tre/nhiem-vu");
  await doi("Lau sàn nhà");
  await bamNhan("Khoe Ba Mẹ: Lau sàn nhà");
  await xet(await doi("Việc này cần 2 hình trước và sau."), "mất mạng ⇒ vẫn đòi 2 hình");
});

await kichBan("#1460 Khoe lại việc Ba Mẹ nhờ làm lại: thấy lời Ba Mẹ ở mọi cách nộp, đổi cách không mất hình, hình trùng bị bỏ", async () => {
  kb["GET nhiem-vu"] = { ds: [nv("t9", "Gấp quần áo", "viec_nha", 10, { bang_chung_ds: ["anh", "van_ban"], trang_thai_con: "can_bo_sung", luot_dang: "l2", ly_do: "chụp rõ hơn nhé", hom_nay: 1 })] };
  await di("/tre/nhiem-vu");
  await xet(await doi("Ba Mẹ nhờ làm lại: “chụp rõ hơn nhé”"), "danh sách hiện lý do Ba Mẹ ghi");
  await bamNhan("Khoe Ba Mẹ: Gấp quần áo");
  await xet(await doi("Con gửi hình bằng cách nào?") && await doi("Ba Mẹ: «chụp rõ hơn nhé»"), "mở màn gửi, có lời Ba Mẹ");
  await xet(!nhatKy.some((x) => x.d.endsWith("/bat-dau")), "dùng lại lượt cũ, không mở lượt mới");
  await layHinh("Chọn từ thư viện", [tepMau.do]);
  await doi("1/3 hình");
  await layHinh("Chọn từ thư viện", [tepMau.do]);
  await xet(await doi("Hình này con đã chọn rồi.") && (await chu()).includes("1/3 hình"), "chọn lại đúng hình đó ⇒ không thêm");
  await bamNhan("Nộp bằng viết");
  await xet(await doi("Con đã làm gì?") && await doi("Ba Mẹ: «chụp rõ hơn nhé»"), "đổi sang Viết vẫn thấy lời Ba Mẹ");
  await bamNhan("Nộp bằng ảnh");
  await xet(await doi("1/3 hình"), "quay lại Ảnh ⇒ hình còn nguyên");
  await bam("Gửi Ba Mẹ xem");
  await xet(await doi("Ba Mẹ đang xem nha!", 9000) && coGoi("luot/l2/nop", (b) => b.anh?.length === 1 && b.cach === "anh"), "gửi vào đúng lượt cũ");
});

await kichBan("#1460 Việc có phút tối thiểu ⇒ màn Đang làm; chưa đủ phút thì chưa mở được màn gửi", async () => {
  await di("/tre/nhiem-vu");
  await doi("ít nhất 20 phút");
  await bamNhan("Khoe Ba Mẹ: Đọc sách 50 trang");
  await xet(await doi("Đang đọc sách 50 trang") && await doi("Làm thêm 20 phút nữa là nộp được nhé"), "vào màn Đang làm có đồng hồ");
  await xet((await nutMo("Xong · gửi hình")) === true, "chưa đủ phút ⇒ nút gửi hình mờ");
  await bam("Xong · gửi hình");
  await xet(!(await chu()).includes("Con gửi hình bằng cách nào?"), "bấm nút mờ không mở màn gửi");
});

await kichBan("#1420 Tên nhiệm vụ dài hiện đủ ở danh sách, không cắt «…», không tràn ngang", async () => {
  kb["GET nhiem-vu"] = NV_DAI;
  await di("/tre/nhiem-vu");
  await doi(TEN_DAI[0]);
  // đo từng từ: khoảng trắng cuối dòng (white-space: pre-wrap) được phép thò ra ngoài khung, không phải chữ tràn
  for (const ten of TEN_DAI) {
    const r = await js(`(() => { const e = [...document.querySelectorAll("div,span")].filter((x) => x.textContent === ${JSON.stringify(ten)}).pop(); if (!e) return null;
      const b = e.getBoundingClientRect(), n = e.firstChild, g = document.createRange(); let phai = 0, day = 0;
      for (const m of n.data.matchAll(/\\S+/g)) {
        g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length);
        for (const c of g.getClientRects()) { phai = Math.max(phai, c.right); day = Math.max(day, c.bottom); }
      }
      return { cat: getComputedStyle(e).textOverflow === "ellipsis", ngang: phai > 0 && phai <= b.right + 1 && b.right <= innerWidth, doc: day <= b.bottom + 6, phai, le: b.right }; })()`);
    await xet(!!r && !r.cat && r.ngang && r.doc, `hiện đủ: ${ten.slice(0, 24)}… ${JSON.stringify(r)}`);
  }
});

// #1429: màn 320 hiện trọn chữ trên nút; từ 360 trở lên nút giữ nguyên (một dòng, cao và cỡ chữ như cũ)
await kichBan("#1429 Nút «Chơi bằng sao», «Gửi Ba Mẹ xem», hai nút lấy hình đủ chữ ở 320; 360 và 390 không đổi", async () => {
  const khoRong = (width) => goi("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 2, mobile: true });
  const doNut = (chu) => js(`(() => { const b = [...document.querySelectorAll("[role=button]")].find((x) => x.innerText.trim() === ${JSON.stringify(chu)}); if (!b) return null;
    const e = [...b.querySelectorAll("*")].filter((x) => x.textContent === ${JSON.stringify(chu)}).pop(); if (!e) return null;
    const q = b.getBoundingClientRect(), g = document.createRange(); g.selectNodeContents(e); const r = [...g.getClientRects()].filter((x) => x.width > 1);
    return { cat: getComputedStyle(e).textOverflow === "ellipsis" || e.scrollWidth > e.clientWidth + 1, trong: r.length > 0 && r.every((x) => x.left >= q.left && x.right <= q.right && x.top >= q.top && x.bottom <= q.bottom),
      trai: q.left, phai: q.right, cao: q.height, dong: new Set(r.map((x) => Math.round(x.top))).size, co: parseFloat(getComputedStyle(e).fontSize) }; })()`);
  const xetNut = async (chu, rong, cao, co) => {
    const r = await doNut(chu);
    await xet(!!r && !r.cat && r.trong && r.cao >= 44 && r.trai >= 0 && r.phai <= rong, `${rong}: «${chu}» đủ chữ trong nút ${JSON.stringify(r)}`);
    if (rong >= 360) await xet(r?.dong === 1 && Math.abs(r.cao - cao) < 1 && r.co === co, `${rong}: «${chu}» một dòng, cao ${cao}, cỡ ${co}`);
    return r;
  };
  try {
    for (const rong of [320, 360, 390]) {
      await khoRong(rong);
      await di("/tre/nha");
      await xet(await doi("Chơi bằng sao · 1 sao = 1 phút"), `${rong}: vào Nhà`);
      await xetNut("Chơi bằng sao · 1 sao = 1 phút", rong, 46, 15.5);
      await di("/tre/chup/l9?nv=t0");
      await doi("Con gửi hình bằng cách nào?");
      await sleep(800);
      await xet(await layHinh() && await doi("1/3 hình"), `${rong}: chụp ⇒ có hình`);
      await xetNut("Gửi Ba Mẹ xem", rong, 52, 17);
      const co = rong < 390 ? 13 : 14, c = await xetNut("Chụp hình", rong, 52, co), t = await xetNut("Chọn từ thư viện", rong, 52, co);
      await xet(!!c && !!t && c.phai <= t.trai, `${rong}: hai nút không đè nhau`);
    }
  } finally { await khoRong(390); }
});

// #1158: việc trước/sau cần đủ 2 hình; × bỏ hình nào thì hình thêm kế tiếp vào đúng chỗ đó (giữ thứ tự trước → sau)
await kichBan("Việc trước/sau: đủ 2 hình mới gửi được, × bỏ hình «trước» rồi thêm lại vẫn đứng đầu", async () => {
  kb["GET nhiem-vu"] = { ds: [...DS_NV, nv("t7", "Lau sàn nhà", "viec_nha", 10, { mo_ta: "Lau sàn, chụp trước và sau" })] };
  kb["POST luot/l7/nop"] = { trang_thai: "cho_duyet", nghi_trung: false };
  await di("/tre/chup/l7?nv=t7");
  await xet(await doi("Việc này cần 2 hình trước và sau. Con thêm 2 hình nữa nhé."), "nói cần 2 hình");
  await layHinh("Chụp hình", [tepMau.do]);
  await xet(await doi("Con thêm 1 hình nữa nhé.") && (await nutMo("Gửi Ba Mẹ xem")) === true, "mới 1 hình ⇒ chưa gửi được");
  await layHinh("Chọn từ thư viện", [tepMau.luc]);
  await xet(await doi("2/3 hình") && (await nutMo("Gửi Ba Mẹ xem")) === false, "đủ 2 hình ⇒ gửi được");
  await bamNhan("Bỏ hình 1");
  await xet(await doi("1/3 hình") && (await nutMo("Gửi Ba Mẹ xem")) === true, "× hình trước ⇒ lại thiếu 1");
  await layHinh("Chụp hình", [tepMau.lam]);
  await doi("2/3 hình");
  await bam("Gửi Ba Mẹ xem");
  await xet(await doi("Ba Mẹ đang xem nha!", 9000), "gửi xong ⇒ chờ duyệt");
  await xet(JSON.stringify((await docHinh(baiGui("luot/l7/nop").anh ?? [])).map((x) => x.mau)) === '["lam","luc"]', "hình trước mới vẫn đứng trước hình sau");
});

await kichBan("Việc «bấm Xong» ⇒ nộp không cần bằng chứng", async () => {
  await di("/tre/nv/t4");
  await doi("Bấm «Xong»");
  await bam("Khoe Ba Mẹ");
  await doi("Làm xong rồi thì bấm «Xong» là được, không cần ảnh!");
  await bam("Xong · gửi Ba Mẹ");
  await xet(await doi("Ba Mẹ đang xem nha!", 9000), "chờ Ba Mẹ duyệt");
  await xet(coGoi("luot/l8/nop", (b) => (b.anh == null || (Array.isArray(b.anh) && !b.anh.length)) && !b.ghiAm), "nộp không kèm ảnh / ghi âm");
});

// #1152: Ba Mẹ tick nhiều cách nộp (bang_chung_ds) ⇒ con thấy đủ các cách đã tick, cách chưa tick không hiện; gửi kèm `cach`.
// #1159: việc cũ loại «video» ⇒ màn gửi hình.
await kichBan("#1152 Việc nhiều cách nộp: con chọn một trong các cách Ba Mẹ tick; #1159 việc video cũ ⇒ gửi hình", async () => {
  kb["GET nhiem-vu"] = { ds: [...DS_NV, nv("t7", "Tưới cây", "viec_nha", 5, { bang_chung_ds: ["anh", "ghi_am"] }), nv("t8", "Nhảy dây 10 phút", "van_dong", 5, { bang_chung: "video" })] };
  await di("/tre/nhiem-vu");
  await xet(await doi("Gửi hình hoặc Ghi âm"), "danh sách ghi đủ các cách nộp của việc");
  await di("/tre/nv/t7");
  await xet(await doi("Ba Mẹ muốn xem — con chọn một") && await doi("Bản ghi âm") && await doi("Ảnh việc đã làm"), "chi tiết: mỗi cách một dòng");
  await di("/tre/chup/l9?nv=t7");
  await xet(await doi("Con gửi hình bằng cách nào?") && await doi("Tưới cây"), "mở theo cách đầu (hình)");
  const nut = () => js(`[...document.querySelectorAll('[role="tab"]')].map((e) => e.getAttribute("aria-label"))`);
  const ds = await nut();
  await xet(ds?.includes("Nộp bằng ảnh") && ds?.includes("Nộp bằng ghi âm") && !ds?.includes("Nộp bằng viết") && !ds?.includes("Nộp bằng xong"), `chỉ hiện cách đã tick: ${JSON.stringify(ds)}`);
  await xet(await chupVaGui(), "chụp ⇒ «Gửi Ba Mẹ xem»");
  await xet(await doi("Ba Mẹ đang xem nha!", 9000), "nộp ảnh ⇒ chờ duyệt");
  await xet(coGoi("luot/l9/nop", (b) => b.cach === "anh" && b.anh?.length === 1), "gửi kèm cách đã chọn");
  await di("/tre/chup/l9?nv=t7");
  await doi("Con gửi hình bằng cách nào?");
  await bamNhan("Nộp bằng ghi âm");
  await xet(await doi("Bắt đầu ghi âm") || await doi("Máy này chưa ghi âm được"), "đổi sang ghi âm");
  await di("/tre/chup/l9?nv=t0");
  await doi("Con gửi hình bằng cách nào?");
  await xet(!(await nut())?.length, "việc một cách ⇒ không hiện nút chọn cách");
  await di("/tre/chup/l9?nv=t8");
  await xet(await doi("Con gửi hình bằng cách nào?") && await doi("Nhảy dây 10 phút"), "#1159: việc cũ loại video ⇒ màn gửi hình");
});

await kichBan("Mất mạng lúc nộp ⇒ bài vào hàng chờ trên máy, có mạng lại tự gửi", async () => {
  await di("/tre/chup/l9?nv=t0");
  await doi("Con gửi hình bằng cách nào?");
  await sleep(800);
  matMang = true;
  await chupVaGui();
  await xet(await doi("Lưu ở máy, gửi khi có mạng", 9000), "báo bài nằm trong hàng chờ, không cần làm lại");
  await xet(await doi("Ảnh không mất"), "đã ghi bền ⇒ «Ảnh không mất»");
  matMang = false;
  let gui = false;
  for (let t = 0; t < 30 && !gui; t++) { await sleep(500); gui = coGoi("luot/l9/nop"); }
  await xet(gui, "có mạng lại ⇒ tự gửi bài cho Ba Mẹ");
  await sleep(1200);
  await xet(!(await chu()).includes("Lưu ở máy, gửi khi có mạng"), "gửi xong ⇒ hết băng mất mạng");
});

// #1077: hàng chờ ghi bền — tắt app lúc còn mất mạng, mở lại có mạng vẫn còn bài và tự gửi; bài gắn bé đã nộp (đổi bé ⇒ gửi bằng phiên bé đó)
await kichBan("Mất mạng lúc nộp → tắt app → mở lại có mạng ⇒ bài còn, tự gửi", async () => {
  await di("/tre/chup/l9?nv=t0");
  await doi("Con gửi hình bằng cách nào?");
  await sleep(800);
  matMang = true;
  await chupVaGui();
  await xet(await doi("Ảnh không mất", 9000), "bài vào hàng chờ, báo «Ảnh không mất»");
  const luu = await js(`(() => { try { return JSON.parse(localStorage.getItem("aiig_tre_hang") ?? "[]"); } catch { return []; } })()`);
  await xet(luu?.length === 1 && luu[0].luot === "l9" && luu[0].token === "tok-con" && luu[0].bai?.anh?.length === 1, "đã ghi bền trên máy kèm phiên của bé đã nộp");
  await goi("Page.navigate", { url: "about:blank" });            // tắt app khi vẫn mất mạng
  await sleep(500);
  matMang = false;
  nhatKy.length = 0;
  await goi("Page.navigate", { url: `${GOC}/tre/nha` });          // mở lại (giữ bộ nhớ máy)
  let gui = false;
  for (let t = 0; t < 30 && !gui; t++) { await sleep(500); gui = coGoi("luot/l9/nop", (b) => b.anh?.length === 1); }
  await xet(gui, "mở lại có mạng ⇒ tự gửi bài đã nộp lúc mất mạng");
  await xet(nhatKy.some((x) => x.d === "luot/l9/nop" && x.auth === "Bearer tok-con"), "gửi bằng phiên của bé đã nộp");
  await sleep(800);
  await xet(!(await js(`localStorage.getItem("aiig_tre_hang")`)), "gửi xong ⇒ xoá khỏi máy");
});

await kichBan("Bài chờ mạng của bé trước ⇒ «Đổi bé» rồi có mạng vẫn gửi bằng phiên bé đó, không bằng phiên bé đang dùng", async () => {
  const viec = { id: "c1_l9", luot: "l9", con: "c1", token: "tok-be-truoc", luc: Date.UTC(2099, 0, 1),   /* mốc cố định (không đồng hồ thật): sau giờ máy ⇒ không tính quá hạn */ bai: { anh: [{ mime: "image/jpeg", base64: "AAAA" }] } };
  await di("/tre/chon-ten", { con: "tok-be-sau" });
  await js(`localStorage.setItem("aiig_tre_hang", ${JSON.stringify(JSON.stringify([viec]))})`);
  kb["GET toi"] = toi({ ten: BILL, id: "c2" });
  nhatKy.length = 0;
  await goi("Page.navigate", { url: `${GOC}/tre/nha` });
  let gui = null;
  for (let t = 0; t < 30 && !gui; t++) { await sleep(500); gui = nhatKy.find((x) => x.d === "luot/l9/nop" && !x.matMang); }
  await xet(gui?.auth === "Bearer tok-be-truoc", `gửi bằng phiên bé đã nộp (thấy ${gui?.auth ?? "không gửi"})`);
  await xet(!nhatKy.some((x) => x.d === "luot/l9/nop" && x.auth === "Bearer tok-be-sau"), "không gửi bằng phiên bé đang dùng");
});

await kichBan("App lạ ⇒ Xin Ba Mẹ duyệt (một chạm, lời nhắn không bắt buộc)", async () => {
  await di("/tre/chan-app?muc=com.google.android.youtube&ten=YouTube");
  await doi("YouTube chưa có trong danh sách");
  cham = 0;
  await bam("Xin Ba Mẹ mở YouTube");
  await xet(coGoi("xin-duyet", (b) => b.muc === "com.google.android.youtube" && b.lyDo === ""), "gửi xin-duyet, không bắt lý do");
  await xet(cham <= 1, `xin duyệt: ${cham} chạm`);
  await xet(await doi("Ba Mẹ đã thêm"), "sang kết quả lời xin");
});

await kichBan("Trang web chưa có trong danh sách ⇒ xin Ba Mẹ mở ≤ 2 chạm (link điền sẵn); máy chủ cũ trả web_cam ⇒ vẫn êm, không còn màn «luôn chặn»", async () => {
  await di("/tre/chan-web?url=scratch.mit.edu");
  await doi("Trang này chưa có trong danh sách");
  cham = 0;
  await bam("Xin Ba Mẹ mở Scratch");
  await xet(await doi("Xin mở trang web"), "form đã điền sẵn");
  await bam("Xin Ba Mẹ mở scratch.mit.edu");
  await xet(coGoi("xin-duyet", (b) => b.muc === "scratch.mit.edu"), "gửi xin-duyet đúng trang");
  await xet(cham <= 2, `xin duyệt: ${cham} chạm (≤ 2)`);
  kb["POST xin-duyet"] = { status: 409, body: { error: "web_cam", message: "(máy chủ cũ) Trang này thuộc lưới an toàn" } };
  await di("/tre/xin-phep?loai=mo_web&gia=xxx.com");
  await doi("Xin mở trang web");
  await bam("Xin Ba Mẹ mở xxx.com");
  await xet(await doi("Ba Mẹ chưa thêm xxx.com lúc này. Con xin lại sau được nhé"), "web_cam cũ ⇒ «Ba Mẹ chưa thêm … lúc này»");
  await xet(!/luôn bị chặn|luôn chặn|Không xin mở được/.test(await chu()), "không còn màn web cấm cứng");
});

await kichBan("#422 Hôm nay ⇒ «Xin thêm app / web»: thẻ App (tên trần, kieu=app) · thẻ Trang web (kieu=web, web_sai hiện lời máy chủ) — cả Mở hết", async () => {
  await di("/tre/nha");
  await doi("Còn 45 sao = 45 phút chơi");
  await bam("Xin thêm app / web");
  await xet(await doi("App trên điện thoại"), "mở hộp, thẻ App trên máy");
  await bam("Minecraft");
  await bam("Xin Ba Mẹ thêm Minecraft");
  for (let t = 0; t < 9000 && !(await js("location.pathname")).startsWith("/tre/yeu-cau"); t += 250) await sleep(250);
  await xet((await js("location.pathname")).startsWith("/tre/yeu-cau"), "gửi xong về màn kết quả (yeu-cau)");
  await xet(coGoi("xin-duyet", (b) => b.muc === "Minecraft" && b.kieu === "app"), "xin-duyet kieu=app, tên trần");
  await xet(!coGoi("yeu-cau", (b) => b.loai === "cai_app"), "không rẽ sang yeu-cau cai_app");
  // máy chủ cũ bỏ qua kieu ⇒ tên trần thành lời xin web ⇒ huỷ lời xin nhầm, gửi yeu-cau cai_app
  nhatKy.length = 0;
  kb["POST xin-duyet"] = { id: "y7", trang_thai: "cho", daCo: false, loai: "mo_web", muc: "roblox" };
  kb["POST yeu-cau/y7/huy"] = { ok: true };
  await di("/tre/xin-phep?them=app");
  await doi("App trên điện thoại");
  await bam("Roblox");
  await bam("Xin Ba Mẹ thêm Roblox");
  for (let t = 0; t < 9000 && !coGoi("yeu-cau"); t += 250) await sleep(250);
  await xet(coGoi("yeu-cau/y7/huy") && coGoi("yeu-cau", (b) => b.loai === "cai_app" && b.giaTri === "Roblox"), "máy chủ cũ ⇒ huỷ lời xin web nhầm + yeu-cau cai_app");
  nhatKy.length = 0;
  kb["POST xin-duyet"] = { status: 400, body: { error: "web_sai", message: "Gõ địa chỉ trang web, ví dụ scratch.mit.edu" } };
  await di("/tre/xin-phep?them=web");
  await doi("Địa chỉ trang web");
  await go("Địa chỉ trang web", "scratch");
  await bam("Xin Ba Mẹ mở trang này");
  await xet(await doi("Gõ địa chỉ trang web, ví dụ scratch.mit.edu"), "web_sai ⇒ hiện câu của máy chủ");
  await xet(coGoi("xin-duyet", (b) => b.kieu === "web" && b.muc === "scratch"), "xin-duyet kieu=web");
  kb["GET toi"] = toi({}, { cheDo: "mo_het" });
  await di("/tre/nha");
  await doi("Mở hết · không tính phút");
  await xet((await chu()).includes("Xin thêm app / web"), "Mở hết vẫn có nút Xin thêm app / web");
});

await kichBan("Ba Mẹ bỏ qua lời xin ⇒ «Ba Mẹ chưa thêm … lúc này. Con xin lại sau được nhé!» + Xin lại", async () => {
  kb["GET yeu-cau"] = { ds: [yc("y3", "cai_app", { gia_tri: "YouTube", trang_thai: "tu_choi", ly_do_tu_choi: null, xu_ly_luc: luc(2) })], lyDoNhanh: ["Để làm bài tập"] };
  await di("/tre/yeu-cau");
  await xet(await doi("Ba Mẹ chưa thêm YouTube"), "tiêu đề «Ba Mẹ chưa thêm YouTube»");
  await xet((await chu()).replace(/\s+/g, " ").includes("Ba Mẹ chưa thêm YouTube lúc này. Con xin lại sau được nhé!"), "câu phụ đúng chữ");
  await xet(await doi("Xin lại"), "nút «Xin lại»");
  await xet(!(await chu()).includes("vào danh sách. Con xin lại được nhé"), "không còn câu cũ");
});

await kichBan("Đổi quà bằng sao → Đã gửi Ba Mẹ → quà chờ trao / đã trao (không phiếu AiiCafe)", async () => {
  await di("/tre/cua-hang");
  await doi("Đổi sao lấy giờ chơi hoặc quà");
  await xet(await doi("Thiếu 280 sao"), "món chưa đủ sao có dòng lý do «Thiếu N sao» (#1160)");
  await xet(!(await chu()).includes("AiiCafe"), "không còn phiếu AiiCafe");
  await bam("Đi ăn kem");
  await xet(await doi("Đổi là trừ sao ngay · Ba Mẹ từ chối thì hoàn"), "màn xác nhận đổi");
  await bam("Gửi Ba Mẹ đổi quà");
  await xet(await doi("Đã gửi Ba Mẹ"), "báo đã gửi Ba Mẹ");
  await xet(coGoi("doi/q1"), "gọi máy chủ đổi");
  await bam("Về Sao & quà");
  await xet(await doi("Chờ Ba Mẹ trao"), "quà chờ trao");
  await xet(await doi("Đã trao"), "quà đã trao");
});

await kichBan("#1160 quà mờ luôn có lý do · quà Ba Mẹ cất không hiện · quà nhà chờ trao vẫn đổi tiếp", async () => {
  kb["GET cua-hang"] = CUA_HANG_1160;
  await di("/tre/cua-hang");
  await xet(await doi("Quà con đổi được"), "màn Đổi quà");
  const t = (await chu()) ?? "";
  for (const c of ["Thiếu 280 sao", "Chỉ Thứ 7, CN", "Hết hàng", "Hết lượt tháng này"]) await xet(t.includes(c), `quà mờ có dòng «${c}»`);
  await xet(!t.includes("Thức thêm 30 phút"), "quà Ba Mẹ cất không hiện");
  await xet(t.includes("Chờ Ba Mẹ trao"), "quà nhà đã đổi vẫn còn trên danh sách, kèm «Chờ Ba Mẹ trao»");
  await bam("Hết lượt tháng này");
  await sleep(600);
  await xet(String(await js("location.pathname")) === "/tre/cua-hang", "chạm quà hết lượt không mở màn đổi");
  for (let i = 1; i <= 3; i++) {                      // quà nhà đổi 3 lần liên tiếp vẫn thấy và đổi được
    await di("/tre/cua-hang");
    await xet(await doi("Đi ăn kem"), `lần ${i}: vẫn thấy quà nhà`);
    await bam("Đi ăn kem");
    await xet(await doi("Gửi Ba Mẹ đổi quà"), `lần ${i}: mở màn đổi`);
    await xet(await doi("Con đã đổi món này, đang chờ Ba Mẹ trao"), `lần ${i}: màn đổi nói rõ quà đang chờ trao`);
    await bam("Gửi Ba Mẹ đổi quà");
    await xet(await doi("Đã gửi Ba Mẹ"), `lần ${i}: đã gửi Ba Mẹ`);
  }
  await xet(nhatKy.filter((x) => x.m === "POST" && x.d === "doi/q1").length === 3, "gọi máy chủ đổi đủ 3 lần");
});

await kichBan("Được duyệt ⇒ Nhà mở màn ăn mừng một lần, Con gửi lại biểu cảm", async () => {
  await di("/tre/nha", { daXem: [] });
  await xet(await doi("Giỏi quá! Ba Mẹ duyệt Rửa chén sau bữa ăn rồi!", 9000) && await doi("+10 sao"), "màn ăn mừng");
  await xet(await doi("«Giỏi lắm!»") && !/[😍🤗💪]/u.test((await chu()) ?? ""), "kèm lời khen, biểu cảm bằng icon");
  await bam("Cố lên");
  await bam("Về Hôm nay");
  await xet(coGoi("loi-khen/k1/phan-hoi", (b) => b.phanHoi === "Con sẽ cố gắng tiếp"), "gửi biểu cảm cho Ba Mẹ");
  await xet(await doi("Còn 45 sao = 45 phút chơi"), "về Nhà");
  await sleep(1500);
  await xet(!(await chu()).includes("Giỏi quá! Ba Mẹ duyệt"), "không mở lại màn ăn mừng lần hai");
});

await kichBan("Mất mạng ở Nhà ⇒ vẫn thấy sao + băng mất mạng; mở lần đầu mất mạng ⇒ Rob chờ, có mạng tự tải", async () => {
  await di("/tre/nha");
  await doi("Còn 45 sao = 45 phút chơi");
  matMang = true;
  await bam("Nhiệm vụ");
  await sleep(800);
  await bam("Hôm nay");
  await xet(await doi("Mất mạng rồi — Ngọc Bảo Anh vẫn có 45 sao"), "sao đã có vẫn hiện khi mất mạng");
  matMang = true;
  await di("/tre/nha");
  await xet(await doi("Bật Wi‑Fi rồi thử lại") && await doi("Thử lại"), "lần đầu mất mạng ⇒ Rob chờ mạng (có nút Thử lại), không màn trắng");
  matMang = false;
  await xet(await doi("Còn 45 sao = 45 phút chơi", 9000), "có mạng lại tự tải (≤ 5 giây)");
});

await kichBan("Hết phiên Con (401) ⇒ về chọn tên", async () => {
  kb["GET nha"] = { status: 401, body: { error: "chua_dang_nhap", message: "Chọn tên để vào nhé" } };
  await di("/tre/nha");
  await xet(await doi("Ai đang dùng máy?", 9000), "về màn chọn tên");
});

await kichBan("Đường cũ chỉ còn redirect (giữ cho link cũ — #572) ⇒ về đúng màn mới", async () => {
  const toi = async (dich) => { for (let t = 0; t < 9000; t += 250) { if ((await js("location.pathname + location.search")).startsWith(dich)) return true; await sleep(250); } return false; };
  await di("/tre/ngoai-le");
  await xet(await toi("/tre/them-gio"), "/tre/ngoai-le ⇒ /tre/them-gio");
  await di("/tre/ngoai-le?app=Roblox");
  await xet(await toi("/tre/xin-phep?loai=cai_app&gia=Roblox"), "/tre/ngoai-le?app=Roblox ⇒ /tre/xin-phep?loai=cai_app&gia=Roblox");
  await di("/tre/phien/p1");
  await xet(await toi("/tre/gio"), "/tre/phien/:id ⇒ /tre/gio");
});

// #903 — app Con đọc MỘT bộ số (kid/sao › so): 49 sao, giới hạn ngày còn 38 phút, đã chơi 7. Trường cũ cố ý sai (phutCon 38 từng bị in «38 sao»).
const SO_903 = (o = {}) => ({ sao: 49, no: 0, saoVayChuaTieu: 0, daChoi: 7, saoTru: 7, phutChoiDuoc: 38, saoBiGiu: 11, lyDo: "gioi_han_ngay", gioiHanNgay: 45, conNgay: 38, hetSao: false, choiDuoc: true,
  cau: { sao: "49 sao", phut: "hôm nay chơi được 38 phút (theo giới hạn giờ chơi)", con: "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)", daChoi: "Hôm nay đã chơi 7 phút · \u22127 sao", no: null }, ...o });
await kichBan("#903 Một bộ số phía Con: Nhà, Giờ chơi, Chơi bằng sao, Xin vay cùng «49 sao» + «hôm nay chơi được 38 phút»; hết giới hạn ngày ⇒ «Hôm nay chơi đủ rồi»", async () => {
  kb["GET sao"] = sao({ sao: 1, phutCon: 38, saoTieuDuoc: 38, phutChoiHomNay: 99, so: SO_903() });
  kb["GET nha"] = nha({ soDu: 1, sao: 1, conPhut: 38, so: SO_903() });
  kb["GET cua-hang"] = { ...(typeof kb["GET cua-hang"] === "object" ? kb["GET cua-hang"] : { qua: [] }), soDu: 1, sao: 1, so: SO_903() };
  for (const [man, duong, co] of [["Nhà", "/tre/nha", ["Còn 49 sao · hôm nay chơi được 38 phút", "Hôm nay chơi 7 phút"]], ["Giờ chơi", "/tre/gio", ["Còn 49 sao · hôm nay chơi được 38 phút", "Hôm nay chơi 7 phút"]],
    ["Chơi bằng sao", "/tre/choi", ["49 sao", "Chơi ngay · còn 38 phút", "hôm nay chơi được 38 phút (theo giới hạn giờ chơi)"]], ["Xin vay", "/tre/them-gio", ["49 sao", "Hôm nay chơi được 38 phút", "Hôm nay chơi 7 phút · \u22127 sao"]],
    ["Đổi quà", "/tre/cua-hang", ["49 sao"]]]) {
    await di(duong);
    for (const c of co) await xet(await doi(c), `${man}: «${c}»`);
    const c = await chu();
    await xet(!/(^|[^0-9.])38 sao/.test(c) && !c.includes("99 phút"), `${man}: không in phút đã kẹp thành sao / số từ trường cũ`);
  }
  // hết giới hạn ngày mà còn sao: không «Hết sao rồi», nói đúng lý do và vẫn đúng số sao
  const het = SO_903({ daChoi: 45, saoTru: 45, phutChoiDuoc: 0, saoBiGiu: 49, lyDo: "het_gio_ngay", conNgay: 0, choiDuoc: false,
    cau: { sao: "49 sao", phut: "hôm nay đã chơi đủ 45 phút (theo giới hạn giờ chơi)", con: "còn 49 sao · hôm nay đã chơi đủ 45 phút (theo giới hạn giờ chơi)", daChoi: "Hôm nay đã chơi 45 phút · \u221245 sao", no: null } });
  kb["GET sao"] = sao({ sao: 1, phutCon: 0, saoTieuDuoc: 0, hetSao: true, so: het });
  await di("/tre/gio");
  await xet(await doi("Hôm nay chơi đủ rồi"), "hết giới hạn ngày ⇒ màn «Hôm nay chơi đủ rồi» (không «Hết sao rồi»)");
  await xet(await doi("Còn 49 sao · hôm nay đã chơi đủ 45 phút (theo giới hạn giờ chơi)"), "vẫn ghi còn 49 sao + lý do");
  await xet(!(await chu()).includes("Hết sao rồi"), "không ghi «Hết sao rồi» khi còn sao");
  await di("/tre/choi");
  await xet(await doi("Chưa chơi tiếp được"), "nút «Chưa chơi tiếp được»");
});

// #1079 / #1091: mã Ba Mẹ trên máy Con chỉ «Đăng xuất» — hết phiên ngay, về chọn tên, không mở tạm; mã sai / hết hạn giữ nguyên
const goMa = async (ma) => { for (const k of ma) await bamNhan(k); };
await kichBan("Đăng xuất → Ba Mẹ nhập mã → «Đăng xuất» ⇒ hết phiên, về chọn tên, không mở tạm (#1079, #1091)", async () => {
  kb["POST ba-me-dang-xuat"] = { ok: true, khoa: true };
  await di("/tre/nha");
  await xet(await doi("Còn 45 sao = 45 phút chơi", 9000), "bé đang dùng máy");
  await bamNhan(`${KEN} — đổi người hoặc đăng xuất`);
  await bam("Đăng xuất");
  await xet(await doi("Ai đang dùng máy?", 9000), "Đăng xuất ⇒ màn chọn tên");
  await bam("Ba Mẹ nhập mã");
  await xet(await doi("Nhập mã rồi bấm «Đăng xuất»", 9000), "màn mã Ba Mẹ");
  const c = await chu();
  await xet(!c.includes("Mở tạm") && !c.includes("Mở máy cho Ba Mẹ"), "không còn nút mở tạm (#1091)");
  nhatKy.length = 0;
  await goMa("123456");
  await sleep(600);
  await xet(!coGoi("ba-me-mo") && !coGoi("ba-me-dang-xuat"), "gõ đủ 6 số KHÔNG tự gửi");
  await bam("Đăng xuất");
  await xet(await doi("Ai đang dùng máy?", 9000), "mã đúng ⇒ về chọn tên");
  await xet(coGoi("ba-me-dang-xuat", (b) => b.ma === "123456"), "mã + đăng xuất trong một lời gọi ba-me-dang-xuat");
  await xet(!coGoi("ba-me-mo"), "không gọi ba-me-mo (không bật mở tạm)");
  await xet(!(await chu()).includes("Ba Mẹ đang dùng"), "không vào «Ba Mẹ đang dùng» (mở tạm)");
  await xet((await js("localStorage.getItem(\"aiig_con\")")) === null, "phiên Con trên máy đã xoá");
  await di("/tre", { con: null });
  await xet(await doi("Ai đang dùng máy?", 9000), "mở lại app vẫn ở màn chọn tên (đã đăng xuất)");
});
await kichBan("Ba Mẹ nhập mã: mã sai / hết hạn / mất mạng giữ nguyên trạng thái (#1079, #1091)", async () => {
  kb["POST ba-me-dang-xuat"] = { status: 401, body: { error: "ma_sai", message: "Mã chưa đúng · còn 4 lần thử", conLan: 4 } };
  await di("/tre/ba-me");
  await xet(await doi("Nhập mã rồi bấm «Đăng xuất»", 9000), "màn mã Ba Mẹ");
  nhatKy.length = 0;
  await goMa("135790");
  await bam("Đăng xuất");
  await xet(await doi("Mã chưa đúng · còn 4 lần thử", 9000), "mã sai ⇒ báo, ở lại màn mã");
  await xet(!coGoi("dang-xuat") && (await doi("Nhập mã rồi bấm «Đăng xuất»")), "mã sai ⇒ không đăng xuất, còn ở màn mã");
  kb["POST ba-me-dang-xuat"] = { status: 409, body: { error: "ma_da_dung", message: "Mã này đã dùng rồi — mở app Ba Mẹ lấy mã mới" } };
  await goMa("654321");
  await bam("Đăng xuất");
  await xet(await doi("Mã này đã dùng rồi", 9000), "mã đã dùng / hết hạn ⇒ báo, ở lại màn mã");
  await xet(!coGoi("ba-me-mo") && !coGoi("dang-xuat"), "không mở tạm, không đăng xuất");
  matMang = true;
  await goMa("246802");
  await bam("Đăng xuất");
  await xet(await doi("Mất kết nối mạng", 9000), "mất mạng ⇒ báo thử lại, ở lại màn mã");
  matMang = false;
  await xet((await js("localStorage.getItem(\"aiig_con\")")) !== null, "mã sai / mất mạng ⇒ phiên Con trên máy còn nguyên");
});

await kichBan("Điện thoại: mã Ba Mẹ ⇒ Mở máy cho Ba Mẹ (đến khi kết thúc / đặt thời lượng) · Gỡ máy này có hộp xác nhận (#1091, #1183)", async () => {
  kb["POST ho-so"] = { ...kb["POST ho-so"], dienThoai: true };
  kb["POST ba-me-xac-thuc"] = { ve: "ve-1", hetGiay: 600 };
  kb["POST ba-me-mo"] = { baMeDung: { den: luc(-20), tu: luc(0) }, phut: 20 };
  await di("/tre/ba-me");
  await xet(await doi("Nhập mã rồi bấm «Xác nhận mã»", 9000), "điện thoại ⇒ nút «Xác nhận mã»");
  nhatKy.length = 0;
  await goMa("123456");
  await bam("Xác nhận mã");
  await xet(await doi("Ba Mẹ muốn làm gì với máy này?", 9000), "mã đúng ⇒ hai lựa chọn");
  await xet(coGoi("ba-me-xac-thuc", (b) => b.ma === "123456") && !coGoi("ba-me-mo") && !coGoi("ba-me-dang-xuat"), "chỉ xác thực, chưa đổi gì");
  await xet((await doi("Mở máy cho Ba Mẹ")) && (await doi("Gỡ máy này")) && (await doi("Đến khi kết thúc")) && (await doi("Đặt thời lượng")), "đủ lựa chọn");
  // Gỡ máy ⇒ hộp xác nhận; Hủy giữ nguyên
  await bam("Gỡ máy này");
  await xet(await doi("Gỡ máy này khỏi AiiGrow?", 9000), "hộp «Gỡ máy này khỏi AiiGrow?»");
  await bam("Hủy");
  await sleep(500);
  await xet(!coGoi("ba-me-go-may") && (await doi("Ba Mẹ muốn làm gì với máy này?")), "Hủy ⇒ không gỡ, còn ở bước chọn");
  // Đặt thời lượng 20 phút
  await bam("Đặt thời lượng");
  await sleep(300);
  await go("Số phút Ba Mẹ dùng", "20");
  await sleep(300);
  await bam("Mở máy cho Ba Mẹ");
  await xet(await doi("Ba Mẹ đang dùng", 9000), "mở ⇒ «Ba Mẹ đang dùng»");
  await xet(coGoi("ba-me-mo", (b) => b.ve === "ve-1" && b.phut === 20), "ba-me-mo {ve, phut: 20}");
  await xet(await doi("Kết thúc phiên"), "nút «Kết thúc phiên»");
  kb["POST khoa-lai"] = { ok: true };
  await bam("Kết thúc phiên");
  await xet(await doi("Ai đang dùng máy?", 9000), "kết thúc ⇒ về «Ai đang dùng máy?»");
});
await kichBan("Điện thoại: Đến khi kết thúc ⇒ phut null; Gỡ máy ⇒ rời gia đình (#1091)", async () => {
  kb["POST ho-so"] = { ...kb["POST ho-so"], dienThoai: true };
  kb["POST ba-me-xac-thuc"] = { ve: "ve-2", hetGiay: 600 };
  kb["POST ba-me-mo"] = { baMeDung: { den: luc(-1440), tu: luc(0) }, phut: 1440, denKhiKetThuc: true };
  await di("/tre/ba-me");
  await doi("Nhập mã rồi bấm «Xác nhận mã»", 9000);
  await goMa("123456");
  await bam("Xác nhận mã");
  await doi("Ba Mẹ muốn làm gì với máy này?", 9000);
  nhatKy.length = 0;
  await bam("Mở máy cho Ba Mẹ");
  await xet(await doi("đến khi kết thúc phiên", 9000), "đến khi kết thúc ⇒ không đồng hồ đếm");
  await xet(coGoi("ba-me-mo", (b) => b.ve === "ve-2" && b.phut === null), "ba-me-mo {ve, phut: null}");
  kb["POST ba-me-xac-thuc"] = { ve: "ve-3", hetGiay: 600 };
  kb["POST ba-me-go-may"] = { ok: true, daGo: true };
  await di("/tre/ba-me");
  await doi("Nhập mã rồi bấm «Xác nhận mã»", 9000);
  await goMa("654321");
  await bam("Xác nhận mã");
  await doi("Ba Mẹ muốn làm gì với máy này?", 9000);
  await bam("Gỡ máy này");
  await doi("Gỡ máy này khỏi AiiGrow?", 9000);
  await bam("Gỡ máy");
  let goi = false;
  for (let t = 0; t < 20 && !goi; t++) { await sleep(300); goi = coGoi("ba-me-go-may", (b) => b.ve === "ve-3"); }
  await xet(goi, "Gỡ máy ⇒ ba-me-go-may {ve}");
  await xet(await doi("Đã gỡ máy", 9000), "gỡ xong ⇒ màn «Đã gỡ máy» (#1140, #1183)");
  await xet((await js("localStorage.getItem(\"aiig_may\")")) === null && (await js("localStorage.getItem(\"aiig_con\")")) === null, "token máy + phiên Con trên máy đã xoá");
});

// #1183 điện thoại: «Ai đang dùng máy?» có hai nút đúng việc; «Mã gỡ máy» nhập đúng mã là gỡ luôn ⇒ «Đã gỡ máy»; «Mở máy cho Ba Mẹ» không có nút gỡ
await kichBan("Điện thoại: «Mở máy cho Ba Mẹ» / «Gỡ máy này» · mã gỡ máy gỡ luôn ⇒ «Đã gỡ máy» (#1183)", async () => {
  kb["POST ho-so"] = { ...kb["POST ho-so"], dienThoai: true };
  kb["POST ba-me-xac-thuc"] = { ve: "ve-4", hetGiay: 600 };
  kb["POST ba-me-go-may"] = { ok: true, daGo: true };
  await di("/tre/chon-ten", { con: null });
  await xet(await doi("Ai đang dùng máy?", 9000), "màn chọn tên");
  await xet((await doi("Mở máy cho Ba Mẹ")) && (await doi("Gỡ máy này")) && !(await chu()).includes("Ba Mẹ nhập mã"), "hai nút đúng việc, không còn «Ba Mẹ nhập mã»");
  // Mở máy cho Ba Mẹ: mã đúng ⇒ chỉ chọn thời lượng, không có nút gỡ
  await bam("Mở máy cho Ba Mẹ");
  await xet(await doi("Nhập mã rồi bấm «Xác nhận mã»", 9000), "«Mở máy cho Ba Mẹ» ⇒ màn nhập mã");
  await goMa("123456");
  await bam("Xác nhận mã");
  await xet(await doi("chọn thời gian Ba Mẹ dùng máy", 9000), "mã đúng ⇒ bước mở máy");
  const cMo = await chu();
  await xet(!cMo.includes("Gỡ máy") && !cMo.includes("Ba Mẹ muốn làm gì"), "đường mở máy không có nút gỡ");
  // Gỡ máy này: nhập mã + «Gỡ máy» ⇒ gỡ luôn
  kb["POST ba-me-xac-thuc"] = { ve: "ve-5", hetGiay: 600 };
  await di("/tre/chon-ten", { con: null });
  await doi("Ai đang dùng máy?", 9000);
  await bam("Gỡ máy này");
  await xet(await doi("Mã gỡ máy", 9000), "«Gỡ máy này» ⇒ màn «Mã gỡ máy»");
  await xet(await doi("Mã mở máy"), "chỉ chỗ lấy mã trong app Ba Mẹ");
  nhatKy.length = 0;
  await goMa("654321");
  await sleep(500);
  await xet(!coGoi("ba-me-xac-thuc") && !coGoi("ba-me-go-may"), "gõ đủ 6 số KHÔNG tự gửi");
  await bam("Gỡ máy");
  let goi = false;
  for (let t = 0; t < 20 && !goi; t++) { await sleep(300); goi = coGoi("ba-me-go-may", (b) => b.ve === "ve-5"); }
  await xet(coGoi("ba-me-xac-thuc", (b) => b.ma === "654321") && goi, "một lần bấm ⇒ xác thực mã + ba-me-go-may {ve}");
  await xet(await doi("Đã gỡ máy", 9000), "gỡ xong ⇒ màn «Đã gỡ máy»");
  const cGo = await chu();
  await xet(!cGo.includes("Ba Mẹ muốn làm gì") && !cGo.includes("Gỡ máy này khỏi AiiGrow?"), "không qua bước chọn, không hộp hỏi lại");
  await xet((await doi("Đăng nhập app Ba Mẹ")) && (await doi("Ghép lại cho con")), "hai lối: đăng nhập app Ba Mẹ / ghép lại");
  await xet((await js("localStorage.getItem(\"aiig_may\")")) === null, "token máy đã xoá");
  // mã sai ⇒ không gỡ, ở lại màn mã
  kb["POST ba-me-xac-thuc"] = { status: 401, body: { error: "ma_sai", message: "Mã chưa đúng · còn 4 lần thử", conLan: 4 } };
  await di("/tre/ba-me?viec=go", { con: null });
  await doi("Mã gỡ máy", 9000);
  nhatKy.length = 0;
  await goMa("111111");
  await bam("Gỡ máy");
  await xet(await doi("Mã chưa đúng · còn 4 lần thử", 9000), "mã sai ⇒ báo, ở lại «Mã gỡ máy»");
  await xet(!coGoi("ba-me-go-may") && (await js("localStorage.getItem(\"aiig_may\")")) !== null, "mã sai ⇒ không gỡ, token máy còn");
});

// ---------------------------------------------------------------- #1462 tab «Kế hoạch»: lập, gửi, sửa
const postKh = (d) => nhatKy.filter((x) => x.m === "POST" && x.d === d);
const guiKh = (d) => postKh(d).at(-1)?.body ?? {};
const rongMan = (width) => goi("Emulation.setDeviceMetricsOverride", { width, height: 844, deviceScaleFactor: 2, mobile: true });
const themViecKh = async (goiY, { ten, lan = 1, cach } = {}) => {
  await bamNhan("Thêm việc");
  await doi("Con muốn làm gì?");
  if (goiY) await bamNhan(`Gợi ý: ${goiY}`);
  if (ten) await go("Tên việc", ten);
  for (let i = 1; i < lan; i++) await bamNhan("Thêm một lần");
  if (cach) await bamNhan(cach);
  await bam("Thêm vào kế hoạch");
  await sleep(300);
};

await kichBan("#1462 Thanh tab 5 mục ở mọi màn có thanh tab; 320 / 360 px không cắt chữ, còn số đỏ ở Tin nhắn", async () => {
  for (const rong of [320, 360]) {
    await rongMan(rong);
    for (const [duong, cho] of [["nha", "Còn 45 sao = 45 phút chơi"], ["nhiem-vu", "Chưa làm"], ["ke-hoach", "Lập kế hoạch mới"], ["vi-qua", "Đã trao"], ["tin", "Tin nhắn"]]) {
      await di(`/tre/${duong}`);
      await doi(cho);
      await sleep(400);
      const t = await js(`(() => { const h = [...document.querySelectorAll('[role=tablist]')].pop(); if (!h) return null; return [...h.querySelectorAll('[role=tab]')].map((e) => {
        const c = [...e.querySelectorAll('div')].filter((x) => !x.children.length && x.textContent.trim().length > 2).pop(); return { nhan: e.getAttribute('aria-label'), chon: e.getAttribute('aria-selected') === 'true', cat: !c || c.scrollWidth > c.clientWidth + 1 }; }); })()`);
      await xet(t?.map((x) => x.nhan.split(",")[0]).join("|") === "Hôm nay|Nhiệm vụ|Kế hoạch|Sao & quà|Tin nhắn" && t.every((x) => !x.cat) && t.filter((x) => x.chon).length === 1 && t[4].nhan === "Tin nhắn, 1 tin mới",
        `${duong} @${rong}: đủ 5 mục, chữ không cắt, số ở Tin nhắn: ${JSON.stringify(t)}`);
    }
  }
  await rongMan(390);
});

await kichBan("#1462 Lập kế hoạch 1 tuần: thêm / sửa / bỏ việc, số việc trên nút đổi theo, gửi hai lần liền ⇒ một kế hoạch", async () => {
  kb["GET ke-hoach"] = dsKh();
  await di("/tre/nha");
  await doi("Còn 45 sao = 45 phút chơi");
  await bam("Kế hoạch");
  await xet(await doi("Con chưa có kế hoạch nào"), "tab Kế hoạch trống có lời mời lập");
  await bam("1 tuần");
  await xet(await doi("Con chọn tuần nào?") && await doi("Hạn: hết Chủ Nhật 3/1") && await doi("Tuần sau nữa"), "1 tuần ⇒ ba tuần để chọn + hạn");
  await xet((await nutMo("Gửi Ba Mẹ duyệt")) === true, "chưa có việc ⇒ nút gửi mờ");
  await xet((await chu()).includes("Ba Mẹ sẽ chọn số sao cho từng việc."), "có câu Ba Mẹ chọn sao");
  await bamNhan("Thêm việc");
  await doi("Con muốn làm gì?");
  await xet(await doi("từ thứ Hai 28/12 tới hết Chủ Nhật 3/1.") && !/buổi sáng|buổi tối|mấy giờ|thứ mấy|bao nhiêu sao/i.test(await chu()), "không hỏi sáng, tối, giờ, thứ mấy, sao");
  await xet((await nutMo("Thêm vào kế hoạch")) === true && (await nutMo("Bớt một lần")) === true, "chưa có tên ⇒ chưa thêm được; số lần không xuống dưới 1");
  await bamNhan("Gợi ý: Tập đàn");
  await xet(await js(`document.querySelectorAll('[role=radio][aria-checked=true][aria-label="Thu tiếng"]').length === 1 && [...document.querySelectorAll('[role=radio][aria-checked=true]')].filter((e) => ["Chụp hình", "Thu tiếng", "Viết vài câu"].includes(e.getAttribute("aria-label"))).length === 1`), "bấm gợi ý ⇒ điền tên, chọn đúng một cách khoe");
  await bamNhan("Thêm một lần");
  await bam("Thêm vào kế hoạch");
  await xet(await doi("Gửi Ba Mẹ duyệt · 1 việc") && await doi("2 lần · thu tiếng"), "thêm việc ⇒ nút ghi 1 việc");
  await themViecKh(null, { ten: "Dọn góc học tập" });
  await themViecKh("Vẽ tranh", { cach: "Viết vài câu" });
  await xet(await doi("Gửi Ba Mẹ duyệt · 3 việc"), "ba việc");
  await bamNhan("Sửa Dọn góc học tập");
  await doi("Sửa việc");
  await bamNhan("Thêm một lần");
  await bam("Lưu việc này");
  await xet(await doi("2 lần · chụp hình") && await doi("Gửi Ba Mẹ duyệt · 3 việc"), "sửa việc ⇒ dòng đổi, số việc giữ nguyên");
  await bamNhan("Bỏ Vẽ một bức tranh");
  await xet(await doi("Gửi Ba Mẹ duyệt · 2 việc"), "bỏ việc ⇒ 2 việc");
  await bamNhan("Tuần sau nữa, 4/1 – 10/1");
  await xet(await doi("Hạn: hết Chủ Nhật 10/1"), "đổi tuần ⇒ hạn đổi");
  const r = await js(`(() => { const e = [...document.querySelectorAll("[role=button]")].filter((x) => x.getAttribute("aria-label") === "Gửi Ba Mẹ duyệt · 2 việc").pop(); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x + b.width / 2, y: b.y + b.height / 2 }; })()`);
  if (r) await Promise.all(["mousePressed", "mouseReleased", "mousePressed", "mouseReleased"].map((type) => goi("Input.dispatchMouseEvent", { type, x: r.x, y: r.y, button: "left", clickCount: 1 })));
  await xet(await doi("Ba Mẹ đang xem kế hoạch của con!", 9000) && await doi("Sửa kế hoạch"), "gửi xong ⇒ «Đã gửi Ba Mẹ», còn nút Sửa kế hoạch");
  await sleep(600);
  const b = guiKh("ke-hoach");
  await xet(postKh("ke-hoach").length === 1, `bấm hai lần ⇒ một lời gửi (thấy ${postKh("ke-hoach").length})`);
  await xet(b.gui === true && !!b.khoa && b.loai === "tuan" && b.ngay === "2027-01-04" && JSON.stringify(b.viec) === JSON.stringify([{ ten: "Tập đàn 15 phút", soLan: 2, cach: "ghi_am" }, { ten: "Dọn góc học tập", soLan: 2, cach: "anh" }]), `đúng nội dung: ${JSON.stringify(b)}`);
  await bam("Về Kế hoạch");
  await xet(await doi("Lập kế hoạch mới") && !(await chu()).includes("Con đang lập dở"), "về tab, bản nháp đã gửi không còn");
});

await kichBan("#1462 Kế hoạch 1 ngày (Ngày khác trên lịch, ngày đã qua không chọn được) và 1 tháng", async () => {
  await di("/tre/ke-hoach/lap?loai=ngay");
  await xet(await doi("Con chọn ngày nào?") && await doi("Hạn: hết ngày 27/12"), "mặc định ngày mai");
  await bamNhan("Ngày khác, Xem lịch");
  await xet(await doi("Tháng 12 năm 2026") && (await nutMo("thứ Sáu 25/12")) === true && (await nutMo("thứ Bảy 26/12")) === false && (await nutMo("Tháng trước")) === true, "ngày đã qua và tháng đã qua bị khoá");
  await bamNhan("thứ Sáu 25/12");
  await xet((await nutMo("Chọn Chủ Nhật 27/12")) === false, "bấm ngày đã qua không đổi lựa chọn");
  await bamNhan("Tháng sau");
  await doi("Tháng 1 năm 2027");
  await bamNhan("thứ Bảy 2/1");
  await bam("Chọn thứ Bảy 2/1");
  await xet(await doi("Hạn: hết ngày 2/1") && await doi("thứ Bảy 2/1"), "chọn trên lịch ⇒ hạn theo ngày đó");
  await themViecKh("Tưới cây");
  await bam("Gửi Ba Mẹ duyệt · 1 việc");
  await doi("Ba Mẹ đang xem kế hoạch của con!", 9000);
  await xet(guiKh("ke-hoach").loai === "ngay" && guiKh("ke-hoach").ngay === "2027-01-02", "gửi kế hoạch 1 ngày đã chọn trên lịch");
  await di("/tre/ke-hoach/lap?loai=ngay");
  await doi("Con chọn ngày nào?");
  await themViecKh("Tưới cây");
  await bam("1 tháng");
  await xet(await doi("Con chọn tháng nào?") && await doi("Hạn: hết ngày 31/1") && await doi("Gửi Ba Mẹ duyệt · 1 việc"), "đổi sang 1 tháng ⇒ chỗ chọn + hạn đổi, việc còn nguyên");
  await bamNhan("Tháng này, đến 31/12");
  await themViecKh("Đọc sách");
  await bam("Gửi Ba Mẹ duyệt · 2 việc");
  await doi("Ba Mẹ đang xem kế hoạch của con!", 9000);
  await xet(guiKh("ke-hoach").loai === "thang" && guiKh("ke-hoach").ngay === "2026-12-01" && guiKh("ke-hoach").viec[1]?.cach === "van_ban", "gửi kế hoạch 1 tháng");
});

await kichBan("#1462 Mất mạng khi gửi ⇒ báo chưa gửi được, việc còn nguyên; thoát ra vẫn giữ nháp; gửi lại cùng khoá, 409 da_gui ⇒ giữ id từng việc", async () => {
  await di("/tre/ke-hoach");
  await doi("Lập kế hoạch mới");
  await bam("1 tuần");
  await doi("Con chọn tuần nào?");
  await themViecKh("Tưới cây", { lan: 3 });
  await themViecKh("Tập đàn", { lan: 3 });
  kb["POST ke-hoach"] = "mat_mang";
  await bam("Gửi Ba Mẹ duyệt · 2 việc");
  await xet(await doi("Chưa gửi được vì mất mạng.") && await doi("Gửi Ba Mẹ duyệt · 2 việc") && await doi("Tập đàn 15 phút"), "báo chưa gửi được, hai việc còn nguyên");
  const khoa = guiKh("ke-hoach").khoa;
  await bamNhan("Quay lại");
  await xet(await doi("Con đang lập dở") && await doi("Kế hoạch 1 tuần · 2 việc · chưa gửi Ba Mẹ"), "thoát ra ⇒ còn bản nháp");
  await goi("Page.reload");
  await sleep(1500);
  await doi("Con đang lập dở");
  await bam("Lập tiếp");
  await xet(await doi("Gửi Ba Mẹ duyệt · 2 việc"), "mở lại trang vẫn lập tiếp được");
  // lần gửi trước thật ra đã tới máy chủ; con sửa số lần rồi gửi tiếp
  await bamNhan("Sửa Tưới cây");
  await doi("Sửa việc");
  await bamNhan("Bớt một lần");
  await bam("Lưu việc này");
  await doi("2 lần · chụp hình");
  kb["POST ke-hoach"] = { status: 409, body: { error: "da_gui", message: "Kế hoạch này đã gửi rồi", id: "kh1", ban: 1, trangThai: "cho_duyet" } };
  kb["GET ke-hoach/kh1"] = { keHoach: keHoach({ viec: VIEC_KH.slice(0, 2) }) };
  await bam("Gửi Ba Mẹ duyệt · 2 việc");
  await xet(await doi("Đã gửi Ba Mẹ", 9000), "gửi tiếp được, không báo lỗi cho con");
  const b = guiKh("ke-hoach/kh1/gui");
  await xet(guiKh("ke-hoach").khoa === khoa && b.ban === 1 && JSON.stringify(b.viec) === JSON.stringify([{ id: "v1", ten: "Tưới cây", soLan: 2, cach: "anh" }, { id: "v2", ten: "Tập đàn 15 phút", soLan: 3, cach: "ghi_am" }]), `cùng khoá, giữ id từng việc: ${JSON.stringify(b)}`);
});

await kichBan("#1462 Sửa kế hoạch chờ duyệt: nhãn Đã đổi / Mới thêm, bỏ rồi lấy lại, gửi lại", async () => {
  await di("/tre/ke-hoach/kh1");
  await doi("Ba Mẹ đang xem kế hoạch của con!");
  await bam("Sửa kế hoạch");
  await xet(await doi("Con chưa đổi gì so với bản đã gửi.") && (await nutMo("Gửi lại cho Ba Mẹ · 3 việc")) === true, "chưa đổi gì ⇒ chưa gửi lại được");
  await bamNhan("Sửa Tưới cây");
  await doi("Sửa việc");
  await bamNhan("Bớt một lần");
  await bam("Lưu việc này");
  await xet(await doi("Đã đổi") && await doi("2 lần, trước là 3 lần"), "đổi số lần ⇒ «Đã đổi», nói trước là mấy lần");
  await themViecKh(null, { ten: "Đi bơi" });
  await xet(await doi("Mới thêm") && await doi("Gửi lại cho Ba Mẹ · 4 việc"), "thêm việc ⇒ «Mới thêm»");
  await bamNhan("Bỏ Vẽ một bức tranh");
  await xet(await doi("Con đã bỏ") && await doi("Gửi lại cho Ba Mẹ · 3 việc"), "bỏ việc ⇒ còn dòng để lấy lại");
  await bamNhan("Lấy lại Vẽ một bức tranh");
  await xet(await doi("Gửi lại cho Ba Mẹ · 4 việc") && !(await chu()).includes("Con đã bỏ"), "lấy lại được");
  await bamNhan("Bỏ Vẽ một bức tranh");
  await doi("Gửi lại cho Ba Mẹ · 3 việc");
  kb["GET ke-hoach/kh1"] = { keHoach: keHoach({ ban: 2, viec: [{ ...VIEC_KH[0], soLan: 2, nhan: "doi" }, VIEC_KH[1], viecKh("v5", "Đi bơi", 1, "anh", { nhan: "moi" })] }) };
  await bam("Gửi lại cho Ba Mẹ · 3 việc");
  await xet(await doi("Đã gửi lại", 9000) && await doi("Ba Mẹ sẽ xem bản con vừa sửa!") && await doi("Đã đổi") && await doi("Mới thêm"), "màn Đã gửi lại có đủ nhãn");
  const b = guiKh("ke-hoach/kh1/gui");
  await xet(b.ban === 1 && JSON.stringify(b.viec) === JSON.stringify([{ id: "v1", ten: "Tưới cây", soLan: 2, cach: "anh" }, { id: "v2", ten: "Tập đàn 15 phút", soLan: 3, cach: "ghi_am" }, { ten: "Đi bơi", soLan: 1, cach: "anh" }]), `gửi đủ danh sách, việc cũ giữ id: ${JSON.stringify(b)}`);
});

await kichBan("#1462 Đang sửa mà Ba Mẹ vừa duyệt ⇒ báo và mở bản đã duyệt, không gửi đè; Ba Mẹ bỏ 1 việc ⇒ gạch + «Ba Mẹ bỏ», không còn nút sửa", async () => {
  await di("/tre/ke-hoach/lap?id=kh1");
  await doi("Gửi lại cho Ba Mẹ · 3 việc");
  await bamNhan("Bỏ Tập đàn 15 phút");
  await doi("Gửi lại cho Ba Mẹ · 2 việc");
  kb["POST ke-hoach/kh1/gui"] = { status: 409, body: { error: "da_duyet", message: "Ba Mẹ đã duyệt kế hoạch này rồi", ban: 1 } };
  kb["GET ke-hoach/kh1"] = { keHoach: KH_DUYET };
  await bam("Gửi lại cho Ba Mẹ · 2 việc");
  await xet(await doi("Ba Mẹ vừa duyệt kế hoạch này rồi", 9000) && await doi("Ba Mẹ duyệt rồi!"), "báo cho con và mở bản đã duyệt");
  await xet(postKh("ke-hoach/kh1/gui").length === 1, "không gửi đè lần nữa");
  const c = await chu();
  await xet(c.includes("Ba Mẹ để hôm khác: Vẽ một bức tranh.") && c.includes("Ba Mẹ bỏ") && c.includes("3 lần · chụp hình · mỗi lần +5 sao") && c.includes("Làm đủ 6 lần được 30 sao") && c.includes("Từ thứ Hai 28/12, con mới khoe Ba Mẹ được."), "việc bị bỏ, sao từng việc, tổng sao, ngày bắt đầu");
  await xet(await js(`[...document.querySelectorAll("div")].some((e) => !e.children.length && e.textContent === "Vẽ một bức tranh" && getComputedStyle(e).textDecorationLine === "line-through")`), "việc bị bỏ có gạch ngang");
  await xet((await nutMo("Sửa kế hoạch")) === null, "đã duyệt ⇒ không còn nút sửa");
});

/** Lập 1 tuần với một việc «Tưới cây» từ tab Kế hoạch, dừng trước khi gửi. */
const lapMotViec = async () => {
  await di("/tre/ke-hoach");
  await doi("Lập kế hoạch mới");
  await bam("1 tuần");
  await doi("Con chọn tuần nào?");
  await themViecKh("Tưới cây");
  await doi("Gửi Ba Mẹ duyệt · 1 việc");
};
await kichBan("#1462 Lần gửi trước mất phản hồi, Ba Mẹ đã duyệt: việc con đang lập vẫn còn, gửi thành kế hoạch mới", async () => {
  await lapMotViec();
  kb["POST ke-hoach"] = { status: 409, body: { error: "da_gui", message: "Kế hoạch này đã gửi rồi", id: "kh1", ban: 1, trangThai: "da_duyet" } };
  kb["GET ke-hoach/kh1"] = { keHoach: KH_DUYET };
  await bam("Gửi Ba Mẹ duyệt · 1 việc");
  await xet(await doi("Các việc con vừa ghi vẫn còn trong bản nháp", 9000), "nói rõ phần đang lập còn trong bản nháp");
  const cu = guiKh("ke-hoach").khoa;
  await bam("Về Kế hoạch");
  await xet(await doi("Kế hoạch 1 tuần · 1 việc · chưa gửi Ba Mẹ"), "tab còn bản nháp");
  await bam("Lập tiếp");
  await doi("Gửi Ba Mẹ duyệt · 1 việc");
  kb["POST ke-hoach"] = coBan["POST ke-hoach"];
  await bam("Gửi Ba Mẹ duyệt · 1 việc");
  await sleep(800);
  await xet(postKh("ke-hoach").length === 2 && !!guiKh("ke-hoach").khoa && guiKh("ke-hoach").khoa !== cu && !postKh("ke-hoach/kh1/gui").length, "gửi lại với khoá mới, không đụng kế hoạch đã duyệt");
});

await kichBan("#1462 Màn lập mở qua 0 giờ: ngày đã qua ⇒ lấy lại mốc ngày, việc còn nguyên, gửi được", async () => {
  await di("/tre/ke-hoach/lap?loai=ngay");
  await doi("Con chọn ngày nào?");
  await bamNhan("Hôm nay, 26/12");
  await themViecKh("Tưới cây");
  kb["POST ke-hoach"] = { status: 400, body: { error: "khoang_da_qua", message: "Khoảng này đã qua rồi, con chọn ngày khác nhé" } };
  kb["GET ke-hoach"] = { moc: { ...MOC_KH, homNay: "2026-12-27", ngayMai: "2026-12-28" }, ds: [] };
  await bam("Gửi Ba Mẹ duyệt · 1 việc");
  await xet(await doi("Đã sang ngày mới", 9000) && await doi("Hạn: hết ngày 28/12") && await doi("Gửi Ba Mẹ duyệt · 1 việc"), "báo đã sang ngày mới, chọn lại ngày, việc còn nguyên");
  kb["POST ke-hoach"] = coBan["POST ke-hoach"];
  await bamNhan("Hôm nay, 27/12");
  await bam("Gửi Ba Mẹ duyệt · 1 việc");
  await sleep(800);
  await xet(guiKh("ke-hoach").ngay === "2026-12-27", "gửi với ngày mới");
});

await kichBan("#1462 Thoát ra lúc đang gửi ⇒ gửi xong tab bỏ thẻ «đang lập dở», không kéo con sang màn khác", async () => {
  await lapMotViec();
  kb["POST ke-hoach"] = { status: 200, body: { keHoach: keHoach() }, tre: 3500 };
  await bam("Gửi Ba Mẹ duyệt · 1 việc");
  await bamNhan("Quay lại");
  await xet(await doi("Con đang lập dở", 2500), "đang gửi: tab còn thẻ nháp");
  await sleep(3500);
  await xet(!(await chu()).includes("Con đang lập dở") && (await js("location.pathname")) === "/tre/ke-hoach", "gửi xong: hết thẻ nháp, vẫn ở tab Kế hoạch");
});

await kichBan("#1462 Hai bé một máy: nháp của bé này không hiện ở bé kia", async () => {
  await lapMotViec();
  await bamNhan("Quay lại");
  await xet(await doi("Con đang lập dở"), "bé thứ nhất có nháp");
  kb["GET toi"] = toi({ id: "c2", ten: BILL });
  await goi("Page.reload");
  await sleep(1500);
  await doi("Lập kế hoạch mới");
  await sleep(500);
  await xet(!(await chu()).includes("Con đang lập dở"), "bé thứ hai không thấy nháp đó");
  kb["GET toi"] = toi();
  await goi("Page.reload");
  await sleep(1500);
  await xet(await doi("Con đang lập dở"), "bé thứ nhất quay lại vẫn còn");
});

await kichBan("#1462 Ba Mẹ nhờ sửa lúc con đang mở màn sửa ⇒ giữ phần con sửa, cho xem lời Ba Mẹ, con tự bấm gửi lại", async () => {
  await di("/tre/ke-hoach/lap?id=kh1");
  await doi("Gửi lại cho Ba Mẹ · 3 việc");
  await bamNhan("Bỏ Tập đàn 15 phút");
  await doi("Gửi lại cho Ba Mẹ · 2 việc");
  kb["POST ke-hoach/kh1/gui"] = { status: 409, body: { error: "duoc_nho_sua", message: "Ba Mẹ vừa nhờ con sửa", ban: 1, trangThai: "can_sua" } };
  kb["GET ke-hoach/kh1"] = { keHoach: KH_NHO_SUA };
  kb["GET ke-hoach"] = dsKh(KH_NHO_SUA);
  await bam("Gửi lại cho Ba Mẹ · 2 việc");
  await xet(await doi("Phần con đang sửa vẫn còn", 9000) && await doi("Tuần tới nhà mình về bà 2 ngày."), "hiện lời Ba Mẹ, nói phần sửa vẫn còn");
  await xet(postKh("ke-hoach/kh1/gui").length === 1 && guiKh("ke-hoach/kh1/gui").trangThai === "cho_duyet", "gửi kèm trạng thái con đang thấy, không tự gửi lại");
  kb["POST ke-hoach/kh1/gui"] = coBan["POST ke-hoach/kh1/gui"];
  await bam("Sửa kế hoạch");
  await xet(await doi("Gửi lại cho Ba Mẹ · 2 việc") && await doi("Con đã bỏ"), "phần con sửa còn nguyên");
  await bam("Gửi lại cho Ba Mẹ · 2 việc");
  await sleep(800);
  await xet(postKh("ke-hoach/kh1/gui").length === 2 && guiKh("ke-hoach/kh1/gui").trangThai === "can_sua", "con bấm gửi lại thì mới gửi");
});

await kichBan("#1462 Ba Mẹ nhờ sửa ⇒ lời Ba Mẹ ngay dưới việc cần sửa, bấm sửa được", async () => {
  kb["GET ke-hoach/kh1"] = { keHoach: KH_NHO_SUA };
  kb["GET ke-hoach"] = dsKh(KH_NHO_SUA);
  await di("/tre/ke-hoach");
  await xet(await doi("Cần sửa 1 việc"), "tab ghi cần sửa mấy việc");
  await bamNhan("Tuần tới · 28/12 – 3/1. 3 việc · Ba Mẹ nhờ sửa");
  await xet(await doi("Ba Mẹ muốn con sửa 1 việc."), "mở kế hoạch được nhờ sửa");
  const viTri = await js(`(() => { const y = (t) => [...document.querySelectorAll("div")].filter((e) => !e.children.length && e.textContent.startsWith(t) && e.getBoundingClientRect().height > 0).pop()?.getBoundingClientRect().top ?? -1;
    return [y("Tưới cây"), y("Tuần tới nhà mình"), y("Tập đàn 15 phút")]; })()`);
  await xet(viTri[0] > 0 && viTri[0] < viTri[1] && viTri[1] < viTri[2], `lời nhắn nằm giữa việc cần sửa và việc kế tiếp: ${viTri}`);
  await bam("Sửa kế hoạch");
  await xet(await doi("Con chưa đổi gì so với bản đã gửi.") && await doi("Tuần tới nhà mình về bà 2 ngày."), "màn sửa vẫn thấy lời Ba Mẹ");
});

await kichBan("#1462 Tên việc rất dài ở 320 / 360 px: không tràn ngang, còn đủ nút Sửa / Bỏ trong màn", async () => {
  kb["GET ke-hoach"] = dsKh(KH_DAI);
  for (const rong of [320, 360]) {
    await rongMan(rong);
    await di("/tre/ke-hoach/lap?id=kh1");
    await doi("Con chưa đổi gì so với bản đã gửi.");
    await sleep(400);
    const o = await js(`({ ngang: document.documentElement.scrollWidth <= innerWidth + 1, nut: [...document.querySelectorAll("[role=button]")].filter((e) => /^(Sửa|Bỏ) /.test(e.getAttribute("aria-label") ?? "")).map((e) => e.getBoundingClientRect()).filter((b) => b.width > 0 && b.left >= 0 && b.right <= innerWidth).length })`);
    await xet(o?.ngang && o.nut === 6, `@${rong}: ${JSON.stringify(o)}`);
  }
  await rongMan(390);
});

// ---------------------------------------------------------------- #1465 làm kế hoạch, xem kết quả, «Kế hoạch đã lập»
const trangKh = () => js("location.pathname");
const lucNutCo = (nhan) => nutMo(nhan).then((x) => x === false);
/** Bấm nút có nhãn bắt đầu bằng `dau` (nhãn kèm đồng hồ đang chạy nên không so cả câu). */
const bamDau = async (dau) => {
  const r = await goiHam(function (d) { const b = [...document.querySelectorAll("[role=button]")].filter((e) => e.getAttribute("aria-label")?.startsWith(d)).pop()?.getBoundingClientRect();
    return b ? { x: b.x + b.width / 2, y: b.y + b.height / 2 } : null; }, dau);
  return r ? bamToaDo(r) : false;
};
/** Chạy `fn` với mã chèn vào mọi trang mở sau đó (đồng hồ giả, micro giả), xong thì gỡ. */
const voiMa = async (ma, fn) => {
  const { identifier } = await goi("Page.addScriptToEvaluateOnNewDocument", { source: ma });
  try { await fn(); } finally { await goi("Page.removeScriptToEvaluateOnNewDocument", { identifier }); }
};
/** Đồng hồ của trang bắt đầu từ `iso` mỗi lần mở trang, không theo giờ máy chạy pha. */
const dongHo = (iso) => `(() => { const G = Date, lech = G.parse(${JSON.stringify(iso)}) - G.now();
  globalThis.Date = class extends G { constructor(...a) { if (a.length) super(...a); else super(G.now() + lech); } static now() { return G.now() + lech; } }; })()`;
const MICRO_GIA = `(() => {
  Object.defineProperty(navigator.mediaDevices, "getUserMedia", { configurable: true, value: async () => new MediaStream() });
  globalThis.MediaRecorder = class { constructor() { this.state = "inactive"; this.mimeType = "audio/webm"; } start() { this.state = "recording"; }
    stop() { this.state = "inactive"; this.ondataavailable?.({ data: new Blob(["tieng dan"], { type: "audio/webm" }) }); this.onstop?.(); } };
})()`;
/** «Kế hoạch đã lập» nằm cuối tab, danh sách dài thì khuất dưới thanh tab ⇒ cuộn tới rồi bấm như con. */
const moDaLap = async () => {
  const nhan = "Kế hoạch đã lập. Chọn lại để làm tiếp, hoặc xóa đi";
  await goiHam(function (n) { [...document.querySelectorAll("[role=button]")].filter((e) => e.getAttribute("aria-label") === n).pop()?.scrollIntoView({ block: "center" }); }, nhan);
  await sleep(300);
  return bamNhan(nhan);
};
/** Mở kế hoạch từ tab để có đường lùi như con dùng thật. */
const moKh2 = async (kh) => {
  kb["GET ke-hoach"] = dsKh(kh);
  kb["GET ke-hoach/kh2"] = { keHoach: kh };
  await di("/tre/ke-hoach");
  await doi("Đang làm");
  await bamNhan(`Tuần này · 21/12 – 27/12. Xong ${kh.daLam}/${kh.tongLan} lần`);
  await doi("Làm hôm nào cũng được");
};

await kichBan("#1465 Kế hoạch tuần tới: chưa tới thứ Hai không có nút khoe; đang mở màn mà qua 0 giờ thứ Hai ⇒ tự có nút", async () => {
  const viec = KH_DUYET.viec;
  kb["GET ke-hoach/kh1"] = { keHoach: KH_DUYET };
  await voiMa(dongHo("2026-12-27T16:59:40.000Z"), async () => {
    await di("/tre/ke-hoach/kh1");
    await xet(await doi("Còn 2 ngày nữa bắt đầu") && await doi("Từ thứ Hai 28/12, con mới khoe Ba Mẹ được.") && await doi("Kế hoạch duyệt rồi nên không sửa nữa."), "nói còn mấy ngày, từ ngày nào khoe được");
    await xet((await chu()).includes("Chưa tới ngày") && (await nutMo("Khoe Ba Mẹ: Tưới cây")) === null, "từng việc ghi Chưa tới ngày, không có nút Khoe Ba Mẹ");
    kb["GET ke-hoach/kh1"] = { keHoach: { ...KH_DUYET, trangThai: "dang_lam", batDauSau: 0, conNgay: 7, viec: viec.map((v) => (v.baMeBo ? v : { ...v, tinhTrang: "con_lan", guiDuoc: true })) } };
    await xet(await doi("Còn 7 ngày", 30000) && await lucNutCo("Khoe Ba Mẹ: Tưới cây"), "qua 0 giờ: tự đổi sang đang làm, có nút Khoe Ba Mẹ");
  });
});

await kichBan("#1465 Đang làm: tab có thanh tiến độ; màn kế hoạch có Khoe Ba Mẹ / Chờ Ba Mẹ xem / Xong; qua 0 giờ ngày cuối ⇒ tự sang kết quả", async () => {
  await voiMa(dongHo("2026-12-27T16:59:30.000Z"), async () => {
    const lam = { ...KH_LAM, viec: KH_LAM.viec.map((v) => ({ ...v, luotCho: [] })) };   // không có bài chờ ⇒ màn không hỏi lại 15 giây một lần, chỉ còn mốc 0 giờ
    await moKh2(lam);
    const c = await chu();
    await xet(c.includes("Còn 2 ngày") && c.includes("Xong 5/7 lần · được 25/40 sao") && c.includes("Đã làm 2/3 lần · mỗi lần +5 sao") && c.includes("3/3 lần · được 15 sao")
      && c.includes("Làm hôm nào cũng được, miễn xong trước hết Chủ Nhật 27/12."), "còn mấy ngày, xong mấy lần, mấy sao");
    await xet(await lucNutCo("Khoe Ba Mẹ: Tập đàn 15 phút") && (await nutMo("Khoe Ba Mẹ: Dọn góc học tập")) === null && (await nutMo("Khoe Ba Mẹ: Tưới cây")) === null && c.includes("Chờ Ba Mẹ xem") && c.includes("Xong"), "chỉ việc còn lần có nút");
    kb["GET ke-hoach/kh2"] = { keHoach: { ...KH_HET, id: "kh2", ...kyKh("tuan", "2026-12-21", "2026-12-27") } };
    await xet(await doi("Kế hoạch hết hạn rồi nên không gửi thêm được.", 40000) && (await nutMo("Khoe Ba Mẹ: Tập đàn 15 phút")) === null, "hết ngày cuối: tự hiện kết quả, không còn nút gửi");
  });
});

await kichBan("#1465 Khoe bằng hình: đúng màn chụp, gửi xong về kế hoạch; việc 3 lần đếm 1/3, 2/3, 3/3", async () => {
  kb["POST nhiem-vu/ta1/bat-dau"] = { luot: "la1" };
  kb["POST luot/la1/nop"] = { trang_thai: "cho_duyet", nghi_trung: false };
  await moKh2(kh3Cach());
  await bamNhan("Khoe Ba Mẹ: Tưới cây");
  await xet(await doi("Con gửi hình bằng cách nào?"), "mở màn chụp hình");
  kb["GET ke-hoach/kh2"] = { keHoach: kh3Cach({ a1: { luotCho: ["la1"] } }) };
  await chupVaGui();
  await xet(await doi("Gửi rồi! Ba Mẹ sẽ xem bài của con.", 9000) && (await trangKh()) === "/tre/ke-hoach/kh2", "gửi xong về kế hoạch, không về Nhiệm vụ");
  await xet(baiGui("luot/la1/nop").cach === "anh", "gửi đúng cách đã chọn khi lập");
  await xet(await doi("Chờ Ba Mẹ xem 1 bài") && await lucNutCo("Khoe Ba Mẹ: Tưới cây"), "bài trước còn chờ, máy chủ cho gửi ⇒ vẫn khoe lần kế được");
  for (const [n, chuDem] of [[1, "Đã làm 1/3 lần"], [2, "Đã làm 2/3 lần"], [3, "3/3 lần · được 15 sao"]]) {
    kb["GET ke-hoach/kh2"] = { keHoach: kh3Cach({ a1: { daLam: n, saoDuoc: n * 5, ...(n === 3 ? { tinhTrang: "xong", guiDuoc: false } : {}) } }, { daLam: n, saoDuoc: n * 5 }) };
    await di("/tre/ke-hoach/kh2");
    await xet(await doi(chuDem) && await doi(`Xong ${n}/5 lần · được ${n * 5}/25 sao`), `Ba Mẹ duyệt ${n} lần ⇒ «${chuDem}»`);
  }
  await xet((await nutMo("Khoe Ba Mẹ: Tưới cây")) === null, "đủ 3 lần ⇒ không còn nút");
});

await kichBan("#1465 Khoe bằng thu tiếng và viết vài câu: đúng màn, không cho viết thay thu tiếng, gửi xong về kế hoạch", async () => {
  kb["POST nhiem-vu/ta2/bat-dau"] = { luot: "la2" };
  kb["POST nhiem-vu/ta3/bat-dau"] = { luot: "la3" };
  kb["POST luot/la2/nop"] = kb["POST luot/la3/nop"] = { trang_thai: "cho_duyet" };
  await voiMa(MICRO_GIA, async () => {
    await moKh2(kh3Cach());
    await bamNhan("Khoe Ba Mẹ: Tập đàn 15 phút");
    await xet(await doi("Bắt đầu ghi âm"), "việc thu tiếng ⇒ màn ghi âm");
    await bam("Bắt đầu ghi âm");
    await doi("Dừng · 00:0");
    await sleep(1200);
    await bamDau("Dừng · ");
    await doi("Gửi Ba Mẹ bản ghi");
    kb["GET ke-hoach/kh2"] = { keHoach: kh3Cach({ a2: { tinhTrang: "cho_duyet", guiDuoc: false, luotCho: ["la2"] } }) };
    await bamDau("Gửi Ba Mẹ bản ghi");
    await xet(await doi("Con đã gửi bài thu tiếng", 9000) && (await trangKh()) === "/tre/ke-hoach/kh2", "gửi tiếng xong về kế hoạch, việc ghi Chờ Ba Mẹ xem");
    const b = baiGui("luot/la2/nop");
    await xet(b.cach === "ghi_am" && b.ghiAm?.mime === "audio/webm" && b.ghiAm.base64.length > 0, "gửi bản ghi thật");
  });
  await bamNhan("Khoe Ba Mẹ: Đọc xong 1 cuốn sách");
  await xet(await doi("Kể lại 2 câu về việc con đã làm"), "việc viết ⇒ màn viết");
  await go("Con đã làm gì?", "Con đọc xong rồi. Truyện hay lắm.");
  kb["GET ke-hoach/kh2"] = { keHoach: kh3Cach({ a3: { tinhTrang: "cho_duyet", guiDuoc: false, luotCho: ["la3"] } }) };
  await bam("Gửi Ba Mẹ");
  await xet(await doi("Con đã gửi bài viết", 9000) && (await trangKh()) === "/tre/ke-hoach/kh2" && baiGui("luot/la3/nop").cach === "van_ban", "gửi chữ xong về kế hoạch");
  // máy không thu tiếng được (app chưa có micro) ⇒ nói rõ, không cho viết thay rồi bị máy chủ từ chối
  await voiMa("delete globalThis.MediaRecorder;", async () => {
    kb["GET ke-hoach/kh2"] = { keHoach: kh3Cach() };
    await di("/tre/chup/la2?kh=kh2&viec=a2");
    await xet(await doi("Máy này chưa thu tiếng được") && await doi("Con khoe từ máy có thu tiếng nhé.") && (await nutMo("Gửi Ba Mẹ")) === null && (await nutMo("Nhắn Ba Mẹ")) === null, "máy không thu tiếng được ⇒ báo rõ");
  });
});

await kichBan("#1465 Máy không thu tiếng được: lập việc không có «Thu tiếng», gợi ý «Tập đàn» ra «Chụp hình»; chọn lại cũng đổi", async () => {
  await voiMa("delete globalThis.MediaRecorder;", async () => {
    await di("/tre/ke-hoach/lap?loai=tuan");
    await doi("Con chọn tuần nào?");
    await bamNhan("Thêm việc");
    await xet(await doi("Con khoe với Ba Mẹ bằng cách nào?") && !(await chu()).includes("Thu tiếng"), "không có «Thu tiếng»");
    await bamNhan("Gợi ý: Tập đàn");
    await xet(await js(`!!document.querySelector('[role=radio][aria-checked=true][aria-label="Chụp hình"]')`), "«Tập đàn» chọn sẵn «Chụp hình»");
    await bam("Thêm vào kế hoạch");
    await xet(await doi("1 lần · chụp hình"), "việc thêm vào là chụp hình");
    kb["GET ke-hoach"] = DS_DA_LAP;
    await di("/tre/ke-hoach/lap?tu=kh5");
    await xet(await doi("Gửi Ba Mẹ duyệt · 3 việc") && !(await chu()).includes("thu tiếng"), "chọn lại kế hoạch cũ ⇒ việc thu tiếng thành chụp hình");
  });
});

await kichBan("#1465 Ba Mẹ nhờ làm lại ⇒ thấy lời nhắn, gửi lại đúng bài đó, về kế hoạch", async () => {
  const lamLai = { luot: "la9", loiNhan: "Con chụp cả chậu cây nhé", lyDo: null };
  kb["POST luot/la9/nop"] = { trang_thai: "cho_duyet" };
  await moKh2(kh3Cach({ a1: { tinhTrang: "lam_lai", daLam: 1, saoDuoc: 5, lamLai } }));
  await xet(await doi("Con chụp cả chậu cây nhé") && await doi("Ba Mẹ nhờ làm lại"), "lời Ba Mẹ ngay dưới việc");
  await bamNhan("Khoe Ba Mẹ: Tưới cây");
  await xet(await doi("Con gửi hình bằng cách nào?") && await doi("Ba Mẹ: «Con chụp cả chậu cây nhé»"), "màn gửi vẫn thấy lời nhắn");
  await xet(!coGoi("nhiem-vu/ta1/bat-dau"), "không mở lượt mới");
  kb["GET ke-hoach/kh2"] = { keHoach: kh3Cach({ a1: { daLam: 1, saoDuoc: 5, luotCho: ["la9"] } }) };
  await chupVaGui();
  await xet(await doi("Gửi rồi!", 9000) && (await trangKh()) === "/tre/ke-hoach/kh2" && coGoi("luot/la9/nop"), "gửi lại đúng lượt, về kế hoạch");
});

await kichBan("#1465 Hết hạn lúc đang mở màn gửi ⇒ báo hết hạn, về kế hoạch, không hiện mã lỗi", async () => {
  kb["POST nhiem-vu/ta1/bat-dau"] = { luot: "la1" };
  await moKh2(kh3Cach());
  await bamNhan("Khoe Ba Mẹ: Tưới cây");
  await doi("Con gửi hình bằng cách nào?");
  kb["POST luot/la1/nop"] = { status: 409, body: { error: "qua_han", message: "Kế hoạch đã hết hạn nên không gửi thêm được nữa" } };
  kb["GET ke-hoach/kh2"] = { keHoach: { ...KH_HET, id: "kh2", ...kyKh("tuan", "2026-12-21", "2026-12-27") } };
  await chupVaGui();
  await xet(await doi("Kế hoạch đã hết hạn nên không gửi thêm được nữa.", 9000) && await doi("Lỡ 1 lần") && !(await chu()).includes("qua_han") && (await trangKh()) === "/tre/ke-hoach/kh2", "nói hết hạn, hiện kết quả");
});

await kichBan("#1465 Mất phản hồi lúc nộp: gửi lại đúng lượt, máy chủ nói đã nộp ⇒ coi như xong", async () => {
  kb["POST nhiem-vu/ta1/bat-dau"] = { luot: "la1" };
  kb["POST luot/la1/nop"] = "mat_mang";
  await moKh2(kh3Cach());
  await bamNhan("Khoe Ba Mẹ: Tưới cây");
  await doi("Con gửi hình bằng cách nào?");
  await chupVaGui();
  await xet(await doi("Chờ có mạng", 9000) && await doi("có mạng thì tự gửi nhé") && (await trangKh()) === "/tre/ke-hoach/kh2", "mất mạng ⇒ về kế hoạch, việc ghi Chờ có mạng");
  kb["POST luot/la1/nop"] = { status: 409, body: { error: "da_nop", message: "Bài này đã nộp rồi" } };
  kb["GET ke-hoach/kh2"] = { keHoach: kh3Cach({ a1: { luotCho: ["la1"] } }) };
  await xet(await doi("Chờ Ba Mẹ xem 1 bài", 15000) && !(await chu()).includes("không gửi được"), "đã vào từ lần trước ⇒ không báo lỗi");
  await xet(postKh("nhiem-vu/ta1/bat-dau").length === 1, "không mở lượt mới");
});

await kichBan("#1465 da_nop của lượt đã đóng ⇒ không báo «Gửi rồi», về kế hoạch và nói bài không gửi được", async () => {
  kb["POST nhiem-vu/ta1/bat-dau"] = { luot: "la1" };
  kb["POST luot/la1/nop"] = { status: 409, body: { error: "da_nop", message: "Con đã nộp rồi, đợi Ba Mẹ nhé", trangThai: "tu_choi" } };
  await moKh2(kh3Cach());
  await bamNhan("Khoe Ba Mẹ: Tưới cây");
  await doi("Con gửi hình bằng cách nào?");
  await chupVaGui();
  await xet(await doi("Bài này không gửi được nữa.", 9000) && !(await chu()).includes("Gửi rồi!") && !(await chu()).includes("Con đã nộp rồi") && (await trangKh()) === "/tre/ke-hoach/kh2", "báo đúng, về kế hoạch");
});

await kichBan("#1465 Bài chờ mạng bị máy chủ từ chối ⇒ con thấy lý do, bấm «Con biết rồi» mới mất", async () => {
  kb["POST nhiem-vu/ta1/bat-dau"] = { luot: "la1" };
  await moKh2(kh3Cach());
  await bamNhan("Khoe Ba Mẹ: Tưới cây");
  await doi("Con gửi hình bằng cách nào?");
  matMang = true;
  await chupVaGui();
  await doi("Chờ có mạng", 9000);
  kb["POST luot/la1/nop"] = { status: 409, body: { error: "qua_han", message: "Kế hoạch đã hết hạn nên không gửi thêm được nữa" } };
  matMang = false;
  await xet(await doi("Bài «Tưới cây» không gửi được", 15000) && await doi("Kế hoạch đã hết hạn nên không gửi thêm được nữa."), "nói rõ bài nào, vì sao");
  await goi("Page.reload");
  await sleep(1500);
  await xet(await doi("Bài «Tưới cây» không gửi được"), "mở lại app vẫn còn lời báo");
  await bam("Con biết rồi");
  await sleep(800);
  await xet(!(await chu()).includes("không gửi được"), "đọc rồi thì bỏ");
});

await kichBan("#1465 Hết hạn: kết quả từng việc; chọn lại, sửa rồi gửi ⇒ kế hoạch mới", async () => {
  kb["GET ke-hoach"] = DS_DA_LAP;
  await di("/tre/ke-hoach");
  await doi("Kế hoạch đã lập");
  await moDaLap();
  await xet(await doi("Chọn lại thì con đổi ngày, sửa việc rồi gửi Ba Mẹ duyệt.") && await doi("Tuần trước · 14/12 – 20/12") && await doi("1 tuần · 3 việc · được 35 sao") && await doi("Chủ Nhật 13/12"), "danh sách kế hoạch đã lập");
  await xet((await nutMo("Xóa Tuần này · 21/12 – 27/12")) === null && await lucNutCo("Chọn lại Tuần này · 21/12 – 27/12"), "kế hoạch đang làm không có nút Xóa");
  await bamNhan("Xem Tuần trước · 14/12 – 20/12. 1 tuần · 3 việc · được 35 sao");
  await xet(await doi("Con làm xong 6/7 lần. Giỏi lắm!") && await doi("Con được 35 sao") && await doi("Lỡ 1 lần") && await doi("Hết hạn 20/12") && (await nutMo("Khoe Ba Mẹ: Tập đàn 15 phút")) === null, "xem kết quả, không còn nút gửi");
  await bam("Chọn lại kế hoạch này");
  await xet(await doi("Gửi Ba Mẹ duyệt · 3 việc") && await doi("Con chọn tuần nào?"), "màn lập có sẵn 3 việc cũ");
  await bamNhan("Tuần sau nữa, 4/1 – 10/1");
  await bamNhan("Bỏ Dọn góc học tập");
  await doi("Gửi Ba Mẹ duyệt · 2 việc");
  await bam("Gửi Ba Mẹ duyệt · 2 việc");
  await xet(await doi("Ba Mẹ đang xem kế hoạch của con!", 9000), "gửi duyệt lại");
  const b = guiKh("ke-hoach");
  await xet(b.chonLaiTu === "kh5" && b.ngay === "2027-01-04" && !!b.khoa && JSON.stringify(b.viec) === JSON.stringify([{ ten: "Tập đàn 15 phút", soLan: 3, cach: "ghi_am" }, { ten: "Tưới cây", soLan: 3, cach: "anh" }]), `kế hoạch mới, việc không mang id cũ: ${JSON.stringify(b)}`);
});

await kichBan("#1465 Đang lập dở kế hoạch khác mà bấm Chọn lại ⇒ hỏi trước, không mất bản đang lập", async () => {
  await lapMotViec();
  await bamNhan("Quay lại");
  await doi("Con đang lập dở");
  kb["GET ke-hoach"] = DS_DA_LAP;
  await moDaLap();
  await doi("Tuần trước · 14/12 – 20/12");
  await bamNhan("Chọn lại Tuần trước · 14/12 – 20/12");
  await xet(await doi("Con đang lập dở một kế hoạch khác"), "hỏi trước khi thay");
  await bam("Lập tiếp bản đang dở");
  await xet(await doi("Gửi Ba Mẹ duyệt · 1 việc"), "bản đang lập còn nguyên");
});

await kichBan("#1465 Xóa: Giữ lại ⇒ còn nguyên; xóa thật ⇒ mất khỏi danh sách; máy khác đã xóa (404) cũng coi như xong", async () => {
  kb["GET ke-hoach"] = DS_DA_LAP;
  await di("/tre/ke-hoach/da-lap");
  await doi("Tuần trước · 14/12 – 20/12");
  await bamNhan("Xóa Tuần trước · 14/12 – 20/12");
  await xet(await doi("Con xóa kế hoạch này nhé?") && await doi("Xóa rồi thì không chọn lại được. 35 sao con đã được vẫn còn."), "hỏi lại, nói sao vẫn còn");
  await bam("Giữ lại");
  await sleep(700);
  await xet(!(await chu()).includes("Con xóa kế hoạch này nhé?") && (await chu()).includes("Tuần trước · 14/12 – 20/12") && !postKh("ke-hoach/kh5/xoa").length, "Giữ lại ⇒ không xóa gì");
  for (const [id, ten, tra] of [["kh5", "Tuần trước · 14/12 – 20/12", { ok: true }], ["kh6", "Chủ Nhật 13/12", { status: 404, body: { error: "khong_thay", message: "Không thấy kế hoạch này" } }]]) {
    kb[`POST ke-hoach/${id}/xoa`] = tra;
    await bamNhan(`Xóa ${ten}`);
    await doi("Con xóa kế hoạch này nhé?");
    kb["GET ke-hoach"] = dsKh(...kb["GET ke-hoach"].ds.filter((x) => x.id !== id));
    await bamNhan("Xóa kế hoạch");
    await sleep(1800);
    await xet(postKh(`ke-hoach/${id}/xoa`).length === 1 && !(await chu()).includes(ten) && (await chu()).includes("Tháng 11 · 1/11 – 30/11"), `xóa «${ten}» ⇒ mất khỏi danh sách, kế hoạch khác còn`);
  }
});

await kichBan("#1465 Chưa từng lập ⇒ màn trống có lời mời lập", async () => {
  kb["GET ke-hoach"] = dsKh();
  await di("/tre/ke-hoach/da-lap");
  await xet(await doi("Con chưa lập kế hoạch nào"), "màn trống");
  await bam("Lập kế hoạch");
  await xet(await doi("Con chọn tuần nào?"), "bấm mở màn lập");
});

ws.close();
chrome.kill();
may.close();
await sleep(500);
try { rmSync(hoSo, { recursive: true, force: true }); } catch { /* Chrome còn giữ tệp */ }
console.log(`\n${kq.filter((x) => x[0]).length}/${kq.length} đạt`);
process.exit(sai ? 1 : 0);
