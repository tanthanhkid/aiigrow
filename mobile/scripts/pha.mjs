// «Cố tình phá» + cổng giao diện cho app AiiGrow (chép khung từ AiiControl mobile/scripts/pha.mjs): chạy bản WEB EXPORT trong một Chrome
// headless RIÊNG (hồ sơ tạm — không đụng trình duyệt của ai), chặn MỌI lời gọi /api bằng CDP Fetch và trả dữ liệu giả. Không gọi máy chủ thật.
// Điều hướng bằng CDP Page.navigate tới máy chủ tĩnh cục bộ (không dùng --screenshot: chính sách Chrome máy công ty đè trang chủ).
//
//   (đổi cổng khi chạy song song: PHA_CONG=8192 PHA_CDP=9500, và EXPO_PUBLIC_API cùng cổng)
//   EXPO_PUBLIC_API=http://localhost:8191 npx expo export --platform web --output-dir <thư mục>
//   node scripts/pha.mjs <thư mục>                 # kịch bản luồng chính
//   node scripts/pha.mjs <thư mục> --giao-dien     # cổng chuẩn giao diện (scripts/giao-dien.mjs) trên mọi màn Ba Mẹ — dữ liệu thường + lượt chữ dài
// GD_CHUP=<thư mục> [GD_CHUP_TAT_CA=1]: chụp màn (có lỗi / mọi màn). Mã thoát 1 nếu có SAI / còn lỗi giao diện.
import http from "node:http";
import { readFileSync, existsSync, statSync, mkdtempSync, rmSync } from "node:fs";
import { join, extname } from "node:path";
import { tmpdir } from "node:os";
import { spawn } from "node:child_process";
import { AsyncLocalStorage } from "node:async_hooks";
import { deflateSync, crc32 } from "node:zlib";

const DIR = process.argv[2] ?? "dist";
const CHROME = process.argv.slice(3).find((x) => !x.startsWith("--")) ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";
const CONG = Number(process.env.PHA_CONG ?? 8191), CDP = Number(process.env.PHA_CDP ?? 9499), GOC = `http://localhost:${CONG}`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// macOS: gập máy / màn hình tắt không được làm treo lượt chạy ⇒ caffeinate bám theo tiến trình này (tự thoát khi pha.mjs thoát)
if (process.platform === "darwin" && !process.env.PHA_KHONG_CAFFEINATE) { try { spawn("caffeinate", ["-i", "-w", String(process.pid)], { stdio: "ignore", detached: true }).unref(); } catch { /* không có caffeinate */ } }
/** PHA_SHARD=i/n (i từ 1): chia đều danh sách theo thứ tự xoay vòng, chạy phần i. Không đặt ⇒ giữ nguyên. */
const shard = (ds) => {
  const m = /^(\d+)\/(\d+)$/.exec(process.env.PHA_SHARD ?? "");
  if (!process.env.PHA_SHARD) return ds;
  if (!m || +m[1] < 1 || +m[1] > +m[2]) { console.log(`PHA_SHARD «${process.env.PHA_SHARD}» sai — dạng i/n, 1 ≤ i ≤ n`); process.exit(2); }
  return ds.filter((_, k) => k % +m[2] === +m[1] - 1);
};
/** Cuối lượt: có TREO thì in danh sách và thoát mã ≠ 0 (không bao giờ im lặng). */
const thoat = (loi) => { if (dsTreo.length) { console.log(`\nTREO ${dsTreo.length}: ${dsTreo.join(" | ")}`); process.exit(3); } process.exit(loi ? 1 : 0); };

// ---------------------------------------------------------------- web tĩnh (SPA: đường lạ → index.html)
const LOAI = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json",
  ".ttf": "font/ttf", ".woff2": "font/woff2", ".webp": "image/webp", ".svg": "image/svg+xml" };
/** #1529 giả hỏng khối JS: `{ mau, kieu, con }` — tệp khớp `mau` bị hỏng `con` lượt tới. kieu: «rong» 200 mà thân rỗng · «html» máy chủ đã bỏ bản cũ, trả index.html · «cham» về trễ. */
let khoiHong = null;
const may = http.createServer(async (req, res) => {
  const p = decodeURIComponent((req.url ?? "/").split("?")[0]);
  const hong = khoiHong && p.startsWith("/_expo/") && khoiHong.mau.test(p) && khoiHong.con > 0 ? khoiHong : null;
  if (hong) {
    hong.con--; hong.so = (hong.so ?? 0) + 1;
    if (hong.kieu === "rong") { res.writeHead(200, { "content-type": "text/javascript", "cache-control": "no-store" }); res.end(""); return; }
    if (hong.kieu === "html") { res.writeHead(200, { "content-type": "text/html", "x-content-type-options": "nosniff", "cache-control": "no-store" }); res.end(readFileSync(join(DIR, "index.html"))); return; }
    await sleep(2500);   // «cham»: chờ rồi trả tệp thật ở dưới
  }
  let f = join(DIR, p);
  if (!existsSync(f) || statSync(f).isDirectory()) f = join(DIR, "index.html");
  res.writeHead(200, { "content-type": LOAI[extname(f)] ?? "application/octet-stream" });
  res.end(readFileSync(f));
}).listen(CONG);

// ---------------------------------------------------------------- dữ liệu giả (tên dài để lộ lỗi tràn / rớt dòng)
const bay = Date.now(), luc = (phut) => new Date(bay - phut * 60000).toISOString();
/** Ảnh bằng chứng giả cỡ thật (640×480, giống ảnh chụp bồn rửa: tường gạch, bồn sáng, nhiễu máy ảnh) — để cổng giao diện đo bố cục
 * với ảnh thật thay cho ảnh 1px. Tự sinh PNG bằng zlib, không cần tệp ảnh. */
const anhGia = (w = 640, h = 480) => {
  const raw = Buffer.alloc((w * 3 + 1) * h); let n = 12345; const rnd = () => ((n = (n * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0;
    for (let x = 0; x < w; x++) {
      const gach = y < h * 0.45 && ((y % 40) < 2 || ((x + (Math.floor(y / 40) % 2) * 30) % 60) < 2);
      const dx = (x - w / 2) / (w * 0.42), dy = (y - h * 0.68) / (h * 0.26), bon = dx * dx + dy * dy < 1;
      let c = y < h * 0.45 ? (gach ? [170, 176, 178] : [214, 222, 224]) : [150, 132, 112];
      if (bon) { const k = 1 - 0.25 * (dx * dx + dy * dy); c = [236 * k + 10, 240 * k + 8, 242 * k + 6]; }
      const nhieu = (rnd() - 0.5) * 18, o = y * (w * 3 + 1) + 1 + x * 3;
      for (let i = 0; i < 3; i++) raw[o + i] = Math.max(0, Math.min(255, Math.round(c[i] + nhieu)));
    }
  }
  const khoi = (loai, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const t = Buffer.from(loai); const c = Buffer.alloc(4); c.writeUInt32BE(crc32(Buffer.concat([t, d])) >>> 0); return Buffer.concat([l, t, d, c]); };
  const ih = Buffer.alloc(13); ih.writeUInt32BE(w, 0); ih.writeUInt32BE(h, 4); ih[8] = 8; ih[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), khoi("IHDR", ih), khoi("IDAT", deflateSync(raw)), khoi("IEND", Buffer.alloc(0))]).toString("base64");
};
const PNG = anhGia();
const THAM = { tran_ngay: 90, tran_tuan: 420, phien_toi_da: 30, nghi_giua: 60, gia_khac: 1000 };
const LICH = { ngayThuong: [{ tu: "17:00", den: "20:00" }], cuoiTuan: [{ tu: "09:00", den: "21:00" }], ngu: { tu: "21:30", den: "06:30" } };
const capDo = { cap: 4, diemCapSau: 1000, conThieu: 155 };
const conNgan = (id, ten, o = {}) => ({ id, ten, avatar: "rob", nhom: "nhi", soDu: 145, diemChoDuyet: 30, tongKiem: 845, capDo, phutChoi: 45, tranNgay: 90,
  nhiemVuCho: 3, yeuCauCho: 1, nhiemVuXong: 3, phutDoiDuoc: 145, homNayConDa: ["Đọc xong 1 cuốn sách", "Rửa chén 2 lần", "Học AiiRob đạt 92%"], ...o });
const mayCon = (id, ten, o = {}) => ({ id, ten, nen: "windows", dungChung: false, baoVe: "day_du", lanCuoi: luc(1), truc: true, lechGiay: null, ...o });
const conCt = (id, ten) => ({ id, ten, namSinh: 2017, avatar: "rob", nhom: "nhi", khoaNgay: false, lich: LICH, thamSo: THAM, soDu: 145, diemChoDuyet: 30, tongKiem: 845, capDo,
  may: [mayCon("m1", `Laptop của ${ten} · Windows 11`), mayCon("m2", `iPad của ${ten}`, { nen: "ios", baoVe: "mot_phan", truc: false, lanCuoi: luc(1560) })] });
// #1229: app hiện ĐỦ tên bé (không rút 2 chữ cuối) ⇒ tên bé giả là tên gọi «Bảo Anh»; tên 3 chữ có ca riêng (bm-ob-ghep · tên 3 chữ)
const KEN = "Bảo Anh", BILL = "Bill";
const luot = (id, ten, o = {}) => ({ id, child_id: "c1", ten_con: KEN, ten, nhom: "viec_nha", diem: 10, nop_luc: luc(12), ghi_chu: null, nghi_trung: false, so_anh: 1, ...o });
const yc = (id, loai, o = {}) => ({ id, child_id: "c2", ten_con: BILL, loai, phut: 15, gia_tri: null, ly_do: "Con đang xây dở nhà", created_at: luc(3), het_han: luc(-1400), trang_thai: "cho", ...o });
const coBan = {
  "GET toi": { baMe: { id: "p1", ten: "Mẹ Lan", dinhDanh: "0912345678", vai: "chu" } },
  "GET con/c1/web": { soNgay: 7, homNay: { giay: 2700, soLan: 14, soTrang: 6 }, tongGiay: 31_000, tatCa: 18, cheDoWeb: "mo", heThong: [],
    theoNgay: ["2026-10-17", "2026-10-18", "2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23"].map((ngay, i) => ({ ngay, giay: [3600, 5400, 2400, 6000, 4200, 6700, 2700][i], soLan: 10, soTrang: 5 })),
    top: [{ tenMien: "facebook.com", giay: 7800, soLan: 34, lanCuoi: luc(40), trangThai: "giai_tri", nguon: "" }, { tenMien: "khanacademy.org", giay: 3900, soLan: 12, lanCuoi: luc(200), trangThai: "cho_phep", nguon: "gia_dinh" },
      { tenMien: "youtube.com", giay: 3000, soLan: 20, lanCuoi: luc(90), trangThai: "chan", nguon: "con" }, { tenMien: "gamevui.vn", giay: 1200, soLan: 5, lanCuoi: luc(600), trangThai: "chua_xep", nguon: "" }],
    luat: [{ tenMien: "youtube.com", trangThai: "chan", nguon: "con" }, { tenMien: "youtube.com", trangThai: "chan", nguon: "gia_dinh" }, { tenMien: "tiktok.com", trangThai: "chan", nguon: "gia_dinh" }, { tenMien: "khanacademy.org", trangThai: "cho_phep", nguon: "gia_dinh" }],
    mayLoc: [{ id: "m1", ten: "Laptop của Bảo Anh", cheDo: "chan", lanCuoi: luc(1) }] },
  "POST con/c1/web/trang": { ok: true }, "POST con/c1/web/trang/x": { ok: true },
  "GET tuan-thu": { ds: [
    { id: "m1", ten: "Laptop của Bảo Anh · Windows 11", nen: "windows", con: "c1", dungChung: false, lanCuoi: luc(1), phienBan: "0.2.5", adminTinCay: [], baoVe: "day_du", baoVeCau: "Bảo vệ đầy đủ.", baoVeThieu: [], trangThai: "tuan_thu", diem: 96, vanDe: [], khoaGiaiTri: false, moKhanCapDen: null, lenhCho: [], cheDo: "chan", cheDoMay: "chan", cheDoBaMeChon: "chan", daDongBo: true, dangGo: null, coTheXoaHan: false },
    { id: "m2", ten: "iPad của Bảo Anh", nen: "ios", con: "c1", dungChung: false, lanCuoi: luc(1560), phienBan: null, adminTinCay: [], baoVe: "mot_phan", baoVeCau: "1 việc cần sửa (xem bên dưới).", baoVeThieu: [{ ma: "haQuyenAdmin", ten: "Tài khoản của Con vẫn là quản trị", cach: "Tắt quyền quản trị cho tài khoản của Con." }], trangThai: "lech_chuan", diem: 70, vanDe: [], khoaGiaiTri: false, moKhanCapDen: null, lenhCho: [], cheDo: null, cheDoMay: null, cheDoBaMeChon: null, daDongBo: true, dangGo: null, coTheXoaHan: false },
    { id: "m3", ten: "Laptop của Bill", nen: "windows", con: "c2", dungChung: false, lanCuoi: luc(3), phienBan: "0.2.5", adminTinCay: [], baoVe: "mot_phan", baoVeCau: "1 việc cần sửa (xem bên dưới).", baoVeThieu: [{ ma: "chanThat", ten: "Chế độ Chặn thật", cach: "Máy đang ở chế độ Giám sát (chỉ ghi lại, chưa chặn)." }], trangThai: "tuan_thu", diem: 100, vanDe: [], khoaGiaiTri: false, moKhanCapDen: null, lenhCho: [], cheDo: "giam-sat", cheDoMay: "giam-sat", cheDoBaMeChon: "giam-sat", daDongBo: true, dangGo: null, coTheXoaHan: false }] },
  "GET gia-dinh": { ten: "Nhà Mẹ Lan", quyVoucher: 150000, choDuyet: 4, canhBao: 1, con: [conNgan("c1", KEN), conNgan("c2", BILL, { nhom: "teen", nhiemVuCho: 0 })] },
  "GET canh-bao": { ds: [{ id: "a1", child_id: "c2", loai: "lech_gio", muc: "chu_y", noi_dung: "Có dấu hiệu đổi giờ hệ thống trên Laptop-BILL của Bill", chi_tiet: { lechGiay: -3660 }, da_doc: false, created_at: luc(20) },
    { id: "a2", child_id: "c2", loai: "ngoai_le_manh", muc: "chu_y", noi_dung: "Tuần này Bill đã được 6 ngoại lệ. Gợi ý: giao thêm nhiệm vụ để con tự kiếm sao đổi giờ chơi.", chi_tiet: {}, da_doc: false, created_at: luc(60) }] },
  "GET cho-duyet": { nhiemVu: [luot("l1", "Rửa chén sau bữa tối"), luot("l2", "Đọc sách “Dế Mèn phiêu lưu ký” 50 trang", { nhom: "doc_sach", so_anh: 2, nop_luc: luc(35) }),
    luot("l3", "Tập thể dục 30 phút", { nhom: "van_dong", nghi_trung: true, nop_luc: luc(60) })], yeuCau: [yc("y2", "them_gio")],
    tuDong: [{ id: "l9", ten_con: KEN, ten: "Học 1 bài với AiiRob", ghi_chu: "Phân số bài 4 · 92%", diem: 20, nguon: "aiirob" }] },
  "GET con/c1": conCt("c1", KEN), "GET con/c2": conCt("c2", BILL),
  "GET con/c1/vi": { soDu: 155, diemChoDuyet: 30, tongKiem: 845, capDo, lichSu: [
    { delta: 10, loai: "nhiem_vu", ly_do: "Nhiệm vụ Rửa chén sau bữa tối", nguoi: "p1", ten_nguoi: "Mẹ Lan", created_at: luc(1) }, { delta: 20, loai: "nhiem_vu", ly_do: "Nhiệm vụ Học 1 bài với AiiRob", nguoi: null, created_at: luc(80) },
    { delta: -25, loai: "doi_gio", ly_do: "Đổi 25 sao lấy 25 phút chơi", nguoi: null, created_at: luc(150) }, { delta: 15, loai: "tay", ly_do: "Thưởng sinh nhật bạn", nguoi: "p2", ten_nguoi: "Ba Huy", created_at: luc(900) }] },
  "GET con/c1/thanh-tich": { chuoiNgay: 6 },
  "GET con/c1/bao-cao": { ten: KEN, chuGiai: [`Tuần này ${KEN} đọc sách nhiều hơn tuần trước 2 lần`, "Giờ chơi giảm 20 phút so với tuần trước"],
    tuanNay: { giaiTriTheoNgay: ["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25"].map((ngay, i) => ({ ngay, phut: [25, 30, 45, 20, 35, 50, 45][i], vay: [0, 0, 0, 0, 10, 20, 0][i] })),
      tongGiaiTri: 250, phutHoc: 380, diemKiemTheoNhom: [{ nhom: "doc_sach", diem: 40, n: 4 }], duyet: { duoc: 12, tu_choi: 1 }, ngoaiLe: 2,
      top: [{ muc: "roblox.exe", phut: 185 }, { muc: "youtube.com", phut: 65 }],
      hocTheoNgay: ["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25"].map((ngay, i) => ({ ngay, phut: [40, 55, 30, 50, 45, 35, 25][i] })),
      dungNhieu: [{ muc: "roblox.exe", loai: "giai_tri", phut: 185, lech: -12 }, { muc: "aiirob", loai: "hoc", phut: 160, lech: 30 }] },
    tuanTruoc: { giaiTriTheoNgay: [], tongGiaiTri: 270, phutHoc: 300, diemKiemTheoNhom: [], duyet: { duoc: 9, tu_choi: 2 }, ngoaiLe: 4, top: [{ muc: "roblox.exe", phut: 210 }] } },
  "GET luot/l1": { id: "l1", child_id: "c1", ten_con: KEN, ten: "Rửa chén sau bữa tối", nhom: "viec_nha", diem_md: 10, trang_thai: "cho_duyet", nop_luc: luc(12),
    ghi_chu: null, nghi_trung: false, lamPhut: 14, lanHomNay: 2, toi_da_ngay: 3 },
  "GET luot/l1/anh": { anh: [{ id: "e1", mime: "image/png", base64: PNG, chupLuc: luc(13) }] },
  "POST luot/l1/duyet": { con: "c1", diem: 10, soDu: 155 }, "POST luot/l1/hoan-tac": { ok: true }, "POST luot/l1/tu-choi": { ok: true },
  "GET yeu-cau/y1": { ...yc("y1", "mo_web", { child_id: "c1", ten_con: KEN, phut: null, gia_tri: "scratch.mit.edu", ly_do: "Để làm bài tập" }), soDu: 155, giaPhut: 1,
    xemTruoc: { mucCanhBao: "khong", soTuan: 1, cau: null }, ngoaiLeTheoNguoi: [] },
  "GET yeu-cau/y2": { ...yc("y2", "them_gio"), soDu: 32, giaPhut: 1, xemTruoc: { mucCanhBao: "mem", soTuan: 4, cau: "Tuần này Ba Mẹ đã cho ngoại lệ 4 lần — Bill có thể mất động lực tích điểm." },
    ngoaiLeTheoNguoi: [{ ten: "Mẹ Lan", n: 2 }, { ten: "Ba Huy", n: 1 }] },
  "POST yeu-cau/y2/dong-y": { ngoaiLe: true }, "POST yeu-cau/y1/dong-y": { ngoaiLe: false },
  // kho việc «Một ngày của <Con>» (Bàn 10/12 — #1165) — vài việc mỗi mục (cả kho «Xem thêm» Giúp Ba Mẹ), tên dài để lộ lỗi xuống dòng
  "GET nhiem-vu/kho": { chuDe: [{ ten: "Bếp núc", e: "🍳" }, { ten: "Chăm Ba Mẹ", e: "💛" }], ds: [
    { ma: "hoc_1", muc: "hoc", chuDe: null, e: "📖", ten: "Đọc sách 20 phút", sao: 10, hinh: "sach", lon: false, xemThem: false },
    { ma: "hoc_10", muc: "hoc", chuDe: null, e: "🎹", ten: "Tập đàn piano 20 phút", sao: 15, hinh: "dan_piano", lon: false, xemThem: false },
    { ma: "hoc_5", muc: "hoc", chuDe: null, e: "🤖", ten: "Học 1 bài với AiiRob", sao: 20, hinh: "robot", lon: false, xemThem: false },
    { ma: "van_dong_1", muc: "van_dong", chuDe: null, e: "🪢", ten: "Nhảy dây 100 cái", sao: 10, hinh: "nhay_day", lon: false, xemThem: false },
    { ma: "giup_1", muc: "giup", chuDe: "Giặt giũ", e: "👕", ten: "Phơi quần áo", sao: 15, hinh: "phoi_do", lon: false, xemThem: false },
    { ma: "giup_5", muc: "giup", chuDe: "Bếp núc", e: "🍳", ten: "Bày bát đũa lên bàn", sao: 5, hinh: "rua_chen", lon: false, xemThem: false },
    { ma: "khac_1", muc: "khac", chuDe: null, e: "🪥", ten: "Đánh răng sáng tối", sao: 5, hinh: "danh_rang", lon: false, xemThem: false },
    { ma: "khac_11", muc: "khac", chuDe: null, e: "📞", ten: "Gọi điện hỏi thăm Ông Bà", sao: 10, hinh: "goi_ong_ba", lon: false, xemThem: false },
    { ma: "giup_1_3", muc: "giup", chuDe: "Bếp núc", e: "🍳", ten: "Nấu cơm bằng nồi cơm điện (đong gạo, vo gạo, bấm nút)", sao: 15, hinh: "nau_com", lon: false, xemThem: true },
    { ma: "giup_9_6", muc: "giup", chuDe: "Chăm Ba Mẹ", e: "💛", ten: "Trông nom, chơi đùa hoặc dạy em nhỏ học bài khi ba mẹ bận việc", sao: 15, hinh: "cham_ba_me", lon: true, xemThem: true }] },
  "GET nhiem-vu": { ds: [["Đọc sách 50 trang", "doc_sach", 10, "anh", 1], ["Rửa chén sau bữa ăn", "viec_nha", 10, "anh", 3], ["Lau sàn nhà", "viec_nha", 10, "anh", 1],
    ["Học 1 bài với AiiRob", "hoc_tap", 20, "tu_dong", null], ["Tập thể dục 30 phút", "van_dong", 10, "anh", 1]].map(([ten, nhom, diem, bang_chung, toi_da_ngay], i) =>
    ({ id: `t${i}`, ten, mo_ta: "", nhom, diem, bang_chung, kieu: "thuong", toi_da_ngay, toi_da_tuan: null, phut_toi_thieu: 0, tu_duyet: bang_chung === "tu_dong", giao_cho: null, han: null, bat: true })) },
  "GET qua": { ds: [{ id: "q1", ten: "Phiếu quà AiiCafe 50.000đ", loai: "voucher", diem: 500, menh_gia: 50000, ton_kho: null, toi_da_thang: null, chi_cuoi_tuan: false, bat: true },
    { id: "q2", ten: "Đi xem phim cuối tuần", loai: "dac_quyen", diem: 300, menh_gia: null, ton_kho: null, toi_da_thang: null, chi_cuoi_tuan: true, bat: true },
    { id: "q3", ten: "Chọn thực đơn bữa tối", loai: "dac_quyen", diem: 50, menh_gia: null, ton_kho: null, toi_da_thang: 2, chi_cuoi_tuan: false, bat: true }] },
  "GET quy": { soDu: 30000, giaoDich: [{ so_tien: 200000, loai: "nap", ghi_chu: "Tiền mặt", created_at: luc(4000) }, { so_tien: -50000, loai: "phat_hanh", ghi_chu: "Phiếu quà 50k", created_at: luc(300) }] },
  "GET luat": { ds: [{ child_id: "", muc: "roblox.exe", ten: "Roblox", loai: "giai_tri", nhom: "game" }, { child_id: "", muc: "khanacademy.org", ten: "Khan", loai: "hoc", nhom: "khac" }],
    heThong: ["winword.exe"], chuaXep: [{ muc: "tiktok.com", ten: "tiktok.com", phut: 12 }, { muc: "capcut.exe", ten: "Capcut", phut: 4 }, { muc: "minecraft.launcher.exe", ten: "Minecraft launcher", phut: 30 }],
    daThay: [{ muc: "msedge.exe", ten: "Microsoft Edge", phut: 95, loai: "chua_xep" }, { muc: "roblox.exe", ten: "Roblox", phut: 210, loai: "giai_tri" }, { muc: "capcut.exe", ten: "Capcut", phut: 4, loai: "chua_xep" }] },
  "POST luat": { muc: "x" }, "POST may/m1/che-do": { ok: true }, "POST nhiem-vu": { id: "t-moi" }, "POST phien/p1/dung": { ok: true },
  "GET phien-dang": { ds: [{ id: "p1", con: "c1", tenCon: KEN, may: "Laptop của Bảo Anh · Windows 11", muc: "roblox.exe", tenApp: "Roblox", tam: false, conPhut: 18 }] },
  "GET thanh-vien": { ds: [{ id: "p1", ten: "Mẹ Lan", vai: "chu" }, { id: "p2", ten: "Ba Huy", vai: "duyet" }, { id: "p3", ten: "Bà nội", vai: "xem" }] },
  "GET ho-tro": { tin: [{ id: "h1", tu: "aiilab", noi_dung: "Chào chị Lan, AiiLab đây. Chị cần giúp gì về AiiGrow ạ?", created_at: luc(10) },
    { id: "h2", tu: "ba_me", noi_dung: "Máy của bé đổi sao lấy giờ rồi mà chưa thấy cộng phút.", created_at: luc(8) },
    { id: "h3", tu: "aiilab", noi_dung: "AiiLab thấy lần đổi 10 sao rồi ạ, đã cộng 10 phút vào quỹ hôm nay của bé.", created_at: luc(5) }] },
  "POST otp": { guiDen: "0912345678", ma: "482017" }, "POST dang-ky": { token: "tok-moi", moi: true }, "POST dang-nhap": { token: "tok-thu" },
  "POST ma-ghep": { ma: "482917" }, "POST con": { id: "c1" }, "POST nhiem-vu/mau": { taoMoi: 8 }, "POST qua/mau": { taoMoi: 6 },
  "POST con/c1/lich": { lich: LICH }, "POST con/c1/cau-hinh": { ok: true }, "POST con/c1/khoa": { ok: true }, "POST dang-xuat": { ok: true },
};
// Thành viên gia đình (FR-01.04) + thông báo trong app (FR-08.01)
const tbDong = (id, nhom, tieu, phu, phut, o = {}) => ({ id, nhom, muc: "thong_tin", tieu, phu, luc: luc(phut), con: "c1", den: "/cho-duyet", so: 1, moi: false, day: true, imLang: false, ...o });
Object.assign(coBan, {
  "GET thanh-vien": { ds: [{ id: "p1", ten: "Mẹ Lan", vai: "chu", dinh_danh: "0912345678", laToi: true }, { id: "p2", ten: "Ba Huy", vai: "duyet", dinh_danh: "0987654321", laToi: false },
    { id: "p3", ten: "Bà nội Nguyễn Thị Ngọc Hạnh", vai: "xem", dinh_danh: "0901234567", laToi: false }],
    loiMoi: [{ id: "lm1", vai: "xem", tenGoi: "Ông ngoại", het: luc(-4000) }], toi: { id: "p1", vai: "chu" }, hanGio: 72 },
  "POST thanh-vien/moi": { id: "lm2", ma: "ABCD-2345", lienKet: `${GOC}/moi?ma=ABCD2345`, vai: "xem", tenGoi: "Bà ngoại", het: luc(-4320) },
  "POST thanh-vien/p2/vai": { vai: "xem" }, "POST thanh-vien/p3/moi-ra": { ok: true }, "POST thanh-vien/moi/lm1/huy": { ok: true },
  "GET moi/ABCD2345": { tenGiaDinh: "Nhà Mẹ Lan", nguoiMoi: "Mẹ Lan", vai: "duyet", tenVai: "Phê duyệt", tenGoi: "Ba Huy", het: luc(-4000) },
  "POST moi/dang-ky": { token: "tok-ba" }, "POST moi/nhan": { vai: "duyet" },
  // #877: nhà hiện tại của người nhận lời mời — mặc định có 1 bé + 1 máy, là người lớn duy nhất
  "GET moi/nha-cu": { soBe: 1, soMay: 1, soNguoiLon: 1, laNguoiLonDuyNhat: true, laChu: true, tenBe: ["Ken"], tenNha: "Nhà Mẹ Hoa" },
  // #928: không nhận (từ chối) · rút lại trong 7 ngày (mặc định không có gì để rút)
  "POST moi/tu-choi": { ok: true }, "GET moi/rut-lai": { rutLai: null }, "POST moi/rut-lai": { ok: true, kieu: "mang_theo" },
  "GET thong-bao": { chuaDoc: 3, caiDat: { yenLang: { bat: true, tu: "22:00", den: "06:30" }, tat: [] }, ds: [
    tbDong("e1", "nhiem_vu", `${KEN} vừa nộp 3 nhiệm vụ`, "Rửa chén · Đọc sách “Dế Mèn phiêu lưu ký” 50 trang · Tập thể dục 30 phút", 4, { so: 3, moi: true }),
    tbDong("e2", "yeu_cau", "Bill xin thêm 15 phút", "Đồng ý hoặc từ chối trong Chờ duyệt", 9, { con: "c2", moi: true }),
    tbDong("a1", "canh_bao", "Có dấu hiệu đổi giờ hệ thống trên Laptop-BILL của Bill", "Cảnh báo · Bill", 20, { muc: "nghiem_trong", den: "/canh-bao/a1", moi: true }),
    tbDong("e3", "ba_me_khac", `Ba Huy đã duyệt «Rửa chén sau bữa tối» của ${KEN}`, "+10 sao", 95, { den: "/vi/c1" }),
    tbDong("e4", "qua", "Bill đổi «Đi xem phim cuối tuần»", "300 sao · chờ Ba Mẹ trao quà", 1500, { con: "c2", den: "/diem-qua", imLang: true, day: false }),
    tbDong("e5", "gia_dinh", "Bà nội Nguyễn Thị Ngọc Hạnh đã vào gia đình", "Quyền Chỉ trông con", 3000, { con: null, den: "/thanh-vien" })] },
  "POST thong-bao/doc": { ok: true },
  "GET thong-bao/cai-dat": { yenLang: { bat: false, tu: "22:00", den: "06:30" }, tat: ["thanh_tich"] },
  "POST thong-bao/cai-dat": (b) => ({ yenLang: { bat: false, tu: "22:00", den: "06:30" }, tat: b?.tat ?? ["thanh_tich"] }),   // #1037: trả lại đúng điều đã gửi; #1283: yenLang là hằng số cho app cũ
  // FR-03.06 giữ (đóng băng) chuỗi ngày · FR-06.02 xuất CSV
  "GET con/c1/thanh-tich": { chuoiNgay: 6, dongBang: { ngay: "2026-10-21", duocDung: true, daDung: [] } },
  "GET phieu": { ds: [{ id: "ph1", ten: "Voucher AiiCafe 50.000đ", loai: "voucher", diem: 500, ten_con: KEN, created_at: luc(90) }] },
  "GET con/c1/man-hinh": (() => {
    const N = ["2026-10-19", "2026-10-20", "2026-10-21", "2026-10-22", "2026-10-23", "2026-10-24", "2026-10-25"];
    const ds = [
      { id: "robloxplayerbeta.exe", ten: "Roblox", kieu: "app", muc: "game", soLan: 0, theoNgay: [40, 35, 50, 20, 45, 0, 0] },
      { id: "youtube.com", ten: "youtube.com", kieu: "web", muc: "video", soLan: 42, theoNgay: [25, 30, 15, 20, 35, 0, 0] },
      { id: "aiirob.aiilab.vn", ten: "aiirob.aiilab.vn", kieu: "web", muc: "hoc", soLan: 18, theoNgay: [30, 25, 40, 30, 20, 0, 0] },
      { id: "khanacademy.org", ten: "khanacademy.org", kieu: "web", muc: "hoc", soLan: 9, theoNgay: [10, 0, 15, 20, 0, 0, 0] },
      { id: "tiktok.com", ten: "tiktok.com", kieu: "web", muc: "video_ngan", soLan: 23, theoNgay: [10, 15, 5, 10, 20, 0, 0] },
      { id: "com.zing.zalo", ten: "Zalo", kieu: "app", muc: "mxh", soLan: 0, theoNgay: [5, 10, 5, 10, 5, 0, 0] },
      { id: "chrome.exe", ten: "Chrome", kieu: "app", muc: "tien_ich", soLan: 0, theoNgay: [5, 5, 10, 5, 5, 0, 0] },
      { id: "paint3d.exe", ten: "Paint3d", kieu: "app", muc: "chua_xep", soLan: 0, theoNgay: [0, 10, 0, 5, 0, 0, 0] },
    ].map((x) => ({ ...x, theoNgay: x.theoNgay.map((p) => p * 60) })).map((x) => ({ ...x, giay: x.theoNgay.reduce((a, b) => a + b, 0) }));
    const theoNgay = N.map((ngay, i) => { const tm = {}; for (const x of ds) if (x.theoNgay[i]) tm[x.muc] = (tm[x.muc] ?? 0) + x.theoNgay[i];
      return { ngay, giay: Object.values(tm).reduce((a, b) => a + b, 0), theoMuc: tm }; });
    const tong = theoNgay.reduce((a, d) => a + d.giay, 0);
    const theoMuc = [...new Set(ds.map((x) => x.muc))].map((muc) => ({ muc, giay: ds.filter((x) => x.muc === muc).reduce((a, x) => a + x.giay, 0), soMuc: ds.filter((x) => x.muc === muc).length }))
      .sort((a, b) => b.giay - a.giay);
    return { ten: KEN, lui: 0, dau: N[0], cuoi: N[6], homNay: N[4], tongGiay: tong, tbNgayGiay: Math.round(tong / 5), tuanTruocGiay: 820 * 60, tatCa: ds.length, theoNgay, theoMuc, ds };
  })(),
  "GET con/c1/bao-cao/csv": { tenTep: "aiigrow-bao-cao-Ken-2026-10-19.csv", noiDung: "\uFEFFBáo cáo tuần AiiGrow,Ken\r\n" },
});

// M6 liên kết AiiRob: mã «<family_id>.<child_id>» (id thật dài 20 ký tự ⇒ đo tràn dòng ở 320px)
const MA_AIIROB = "3f9a1c0e7b2d4a6f8e1c.c1d2e3f4a5b6c7d8e9f0";
coBan["GET con/c1/lien-ket-aiirob"] = { ma: MA_AIIROB };
for (const x of coBan["GET tuan-thu"].ds) coBan[`GET may/${x.id}/tuan-thu`] = { ...x, suKien: [] };
coBan["GET may/m1/ma-offline"] = { ma: "482917", conGiay: 0, hieuLucPhut: 5, phutMo: 30 };
// đổi tên Con + đổi tên máy (màn máy cần chi tiết tuân thủ đủ trường)
coBan["POST con/c1/sua"] = { ok: true };
coBan["POST may/m1/doi-ten"] = { ok: true, ten: "Máy học bài" };
coBan["GET may/m1/tuan-thu"] = { ...coBan["GET tuan-thu"].ds[0], daDongBo: true, dangGo: null, coTheXoaHan: false, cheDoBaMeChon: "chan", moDen: null, suKien: [] };
// Ứng dụng trên máy (danh sách app ĐÃ CÀI THẬT do agent gửi — server/lib/app-may.ts): icon PNG nhỏ, tên dài, không icon, đủ các trạng thái
// icon THẬT của vài app phổ biến (PNG 96 px trích từ .icns bằng sips — scripts/icon-that.json); app không có icon ⇒ chữ cái đầu
const ICON = JSON.parse(readFileSync(new URL("./icon-that.json", import.meta.url), "utf8"));
const appMay = (khoa, ten, trangThai, o = {}) => ({ khoa, muc: khoa.replace(/^exe:.*\\/, "").replace(/^appx:/, "").replace(/_.*$/, ""), ten, nguon: "start", nhaPhatHanh: null,
  teamId: null, duongDan: null, phienBan: null, icon: null, trangThai, nhom: trangThai === "giai_tri" ? "game" : null, theoCaNha: false, ...o });
coBan["GET may/m1/ung-dung"] = { may: { id: "m1", ten: "Laptop của Bảo Anh · Windows 11", nen: "windows", dungChung: false, con: "c1" },
  capNhatLuc: luc(12), yeuCauLuc: null, ds: [
    appMay("exe:c:\\program files\\microsoft office\\root\\office16\\winword.exe", "Microsoft Word — Soạn thảo văn bản cho bài tập ở trường", "hoc", { nguon: "registry", nhaPhatHanh: "Microsoft Corporation", phienBan: "16.0.18129", icon: ICON.word }),
    appMay("appx:bytedance.capcut_6yccndn6064se", "CapCut", "giai_tri", { nguon: "store", nhaPhatHanh: "Bytedance Pte. Ltd.", icon: ICON.capcut }),
    appMay("exe:c:\\program files\\google\\chrome\\application\\chrome.exe", "Google Chrome", "he_thong", { nhaPhatHanh: "Google LLC", icon: ICON.chrome }),
    appMay("exe:c:\\program files\\blender foundation\\blender 4.2\\blender.exe", "Blender", "chua_xep", { nguon: "registry", nhaPhatHanh: "Blender Foundation", icon: ICON.blender }),
    appMay("exe:c:\\users\\baoanh\\appdata\\roaming\\zoom\\bin\\zoom.exe", "Zoom Workplace", "hoc", { nhaPhatHanh: "Zoom Communications, Inc.", icon: ICON.zoom }),
    appMay("exe:c:\\users\\baoanh\\appdata\\local\\roblox\\versions\\v1\\robloxplayerbeta.exe", "Roblox Player", "chua_xep", { nhaPhatHanh: "Roblox Corporation", phienBan: "0.650.0.6500718",
      duongDan: "C:\\Users\\baoanh\\AppData\\Local\\Roblox\\Versions\\version-2b8f4c1e9a7d4e21\\RobloxPlayerBeta.exe" }),
    appMay("exe:c:\\users\\baoanh\\appdata\\local\\viber\\viber.exe", "Viber", "chan", { nhaPhatHanh: "Viber Media S.à r.l.", icon: ICON.viber }),
    appMay("exe:c:\\program files\\microsoft office\\root\\office16\\excel.exe", "Microsoft Excel", "hoc", { nguon: "registry", nhaPhatHanh: "Microsoft Corporation", theoCaNha: true, icon: ICON.excel }),
  ] };
coBan["POST may/m1/ung-dung/dat"] = (b) => ({ muc: kb["GET may/m1/ung-dung"].ds.find((x) => x.khoa === b?.khoa)?.muc ?? "x", con: "c1", truoc: null });
// #1526: Blender + Roblox Player là app mới của dòng «cài 2 app mới»; `xong` = khoá đã xếp (hết là app mới)
const dsAppMoiThu = (xong = []) => ({ ...coBan["GET may/m1/ung-dung"], ds: coBan["GET may/m1/ung-dung"].ds.map((a) => (a.trangThai === "chua_xep" && !xong.includes(a.khoa) ? { ...a, moi: true } : a)) });
coBan["POST may/m1/ung-dung/lam-moi"] = { yeuCauLuc: new Date().toISOString() };
coBan["POST luat/xoa"] = { muc: "x" };
// Xoá tài khoản (Apple 5.1.1(v)): chủ là người lớn cuối ⇒ xoá cả gia đình
// (giả như máy chủ: hỏi trước {kiemTra} hoặc xoá thật đều bị chặn 409 khi còn Ba/Mẹ khác / còn máy)
coBan["POST xoa-tai-khoan"] = (b) => {
  const tv = kb["GET thanh-vien"].ds, may = kb["GET tuan-thu"].ds;
  if (tv.length > 1) return { status: 409, body: { error: "con_thanh_vien", message: `Gia đình còn ${tv.slice(1).map((x) => x.ten).join(", ")}. Hãy mời họ ra khỏi gia đình (Gia đình › Thành viên) rồi mới xoá tài khoản Chủ gia đình.` } };
  if (may.length) return { status: 409, body: { error: "con_may", message: `Gia đình còn ${may.length} máy đã ghép: ${may.map((m) => m.ten).join(", ")}. Gỡ từng máy trước (mở máy › Gỡ máy) để AiiGrow rời máy của Con — xoá tài khoản rồi thì không gửi lệnh gỡ được nữa.` } };
  return b?.kiemTra ? { duoc: true } : { xoa: "gia_dinh" };
};
// ---------------------------------------------------------------- thiết kế chốt 05/11 (docs/KE-HOACH-KHOP-THIET-KE-0511.md, docs/API.md cuối tệp)
// sao thay điểm (L1), quỹ giờ chơi + giờ ngủ (L2), ngoại lệ (L3), chặn 2 chế độ (L4), bỏ PIN (L5), 2 quyền + mời bằng SĐT (L6),
// nhiệm vụ theo bộ + bằng chứng ghi âm / làm lại (L9), quà trao tay — bỏ phiếu AiiCafe / quỹ (L10).
/** Đối tượng `quy` (server/lib/quy-gio.ts › quyHomNay): còn `con` phút trong `tong`. */
const quyGia = (con = 18, tong = 60, o = {}) => ({ ngay: "2026-11-05", cuoiTuan: false, quyNgayPhut: 60, themPhut: tong - 60, doiSaoPhut: 0, daDung: tong - con, conPhut: con,
  tongPhut: tong, dangNgu: false, dangHoc: false, khoa: false, gioNgu: { tu: "21:30", den: "06:30" }, gioHoc: null, phutToiNgu: 300, phutToiHoc: null,
  tyLe: { sao: 10, phut: 10 }, doiSao: { bat: true, toiDaNgay: 30, conDoiDuoc: 30 }, choXinThem: true, ...o });
const gioChoi = (o = {}) => ({ gioiHanNgayThuong: 60, gioiHanCuoiTuan: 90, phutMoiLuot: 30, phut10Sao: 10, doiSaoBat: true, doiSaoToiDaNgay: 30, choXinThemGio: true, ngoaiLeToiDaPhut: 60,
  gioNgu: { tu: "21:30", den: "06:30" }, gioHoc: { tu: "19:00", den: "20:30", thu: [1, 2, 3, 4, 5] }, homNay: quyGia(),
  /** #705: số «hôm nay» máy chủ tính (quy-gio › soHomNay) — Báo cáo «Nay: 45/60 phút · còn 15 phút» */ soHomNay: { daChoi: 45, gioiHanNgay: 60, conNgay: 15, gioiHanGoc: 60 }, ...o });
const viecBo = (ten, sao, bangChung, lapLai, hinh, nhan, moTa = "") => ({ ten, moTa, sao, bangChung, tuCham: bangChung === "tu_dong", lapLai, hinh, nhan, toiDaNgay: 1 });
const BO_NV = [
  { ma: "tu_lap", ten: "Tự lập", tuoi: "9–10 tuổi", soViec: 5, saoToiDaNgay: 60, viec: [viecBo("Dọn phòng", 10, "anh", "hang_ngay", "choi", "Mỗi ngày · nộp ảnh", "Cất đồ về đúng chỗ, chụp ảnh phòng gọn."),
    viecBo("Tự đánh răng", 10, "xong", "hang_ngay", "ban_chai", "Sáng và tối"), viecBo("Đọc sách 20 phút", 10, "ghi_am", "hang_ngay", "sach", "Mỗi ngày · nộp ghi âm"),
    viecBo("Tự xếp cặp", 10, "anh", "ngay_thuong", "cap", "Thứ 2 – Thứ 6"), viecBo("Học 1 bài với AiiRob", 20, "tu_dong", "hang_ngay", "rob", "Tự chấm")] },
  { ma: "viec_nha", ten: "Phụ việc nhà", tuoi: "8–12 tuổi", soViec: 3, saoToiDaNgay: 20, viec: [viecBo("Tưới cây", 5, "anh", "hang_ngay", "cay", null),
    viecBo("Rửa bát", 10, "anh", "hang_ngay", "bat", null, "Rửa sạch bát sau bữa ăn."), viecBo("Đổ rác", 5, "xong", "hang_ngay", "rac", null)] },
];
const nvMoi = (id, ten, nhom, diem, bang_chung, o = {}) => ({ id, ten, mo_ta: "", nhom, diem, bang_chung, kieu: "thuong", toi_da_ngay: 1, toi_da_tuan: null, phut_toi_thieu: 0,
  tu_duyet: bang_chung === "tu_dong", giao_cho: null, han: null, bat: true, hinh: null, lap_lai: "hang_ngay", gio_nhac: null, bo: "tu_lap", ...o });
for (const [id, ten] of [["c1", KEN], ["c2", BILL]]) {
  const g = coBan["GET gia-dinh"].con.find((x) => x.id === id);
  Object.assign(g, { sao: g.soDu, saoChoDuyet: g.diemChoDuyet, conPhut: 18, tranNgay: 60, phutChoi: 42 });
  coBan[`GET con/${id}`] = { ...coBan[`GET con/${id}`], cheDoChan: "chi_app_duoc_phep", coPin: false, sao: 145, saoChoDuyet: 30, hoiNhiemVu: false };   // #1136
  coBan[`GET con/${id}/quy`] = { quy: quyGia(), sao: 145, ngoaiLe: [] };
  coBan[`GET con/${id}/gio-choi`] = gioChoi();
  coBan[`POST con/${id}/gio-choi`] = (b) => ({ ...gioChoi(), ...(b ?? {}) });
  coBan[`POST con/${id}/them-gio`] = (b) => ({ id: "g-moi", phut: b?.phut ?? 15, quy: quyGia(18 + (b?.phut ?? 15), 60 + (b?.phut ?? 15)) });
  coBan[`POST con/${id}/che-do-chan`] = (b) => ({ cheDoChan: b?.cheDo, ten });
  coBan[`POST con/${id}/app-cho-phep`] = (b) => ({ daDat: (b?.apps ?? []).map((a) => ({ ten: a.ten ?? a.ma, muc: [a.ma ?? a.ten] })), choKhop: [] });
  coBan[`GET app-goi-y`] = { ds: [["roblox", "Roblox", true, false], ["minecraft", "Minecraft", true, true], ["youtube", "YouTube", true, true], ["zoom", "Zoom", false, true],
    ["word", "Word", false, true], ["scratch", "Scratch", false, true], ["tiktok", "TikTok", true, false], ["capcut", "CapCut", true, false]].map(([ma, ten, tinhGio, chon]) => ({ ma, ten, tinhGio, chon })) };
  coBan[`GET con/${id}/man-hinh`] = coBan["GET con/c1/man-hinh"] ?? null;
  coBan[`GET con/${id}/thiet-lap`] = { conId: id, ten, cheDoChan: "chi_app_duoc_phep", gioChoi: { ngayThuong: 60, cuoiTuan: 90 }, ngu: { tu: "21:30", den: "06:30" }, soApp: 6, app: { daDat: [], choKhop: [] } };
}
coBan["GET con/c2/man-hinh"] = { ...coBan["GET con/c1/man-hinh"], ten: BILL };
coBan["GET con/c2/vi"] = { ...coBan["GET con/c1/vi"], sao: 155 };
// #420 «Giống <con trước>» (thiet-lap/giong): nguồn chép của Bill (con thứ 2) = Bảo Anh; NGUON_3 = nhà ≥3 con (them-5t1kazz5)
const nguonChep = (id, ten, o = {}) => ({ id, ten, avatar: "mau-0", cheDo: "theo_danh_sach", soApp: 6, soWeb: 4, tinhPhut: ["YouTube", "Roblox"], soViec: 5,
  nhomViec: ["hoc_tap", "van_dong", "viec_nha"], saoKhoiDau: 30, ...o });
coBan["GET con/c2/chep-tu"] = { thu: 2, ds: [nguonChep("c1", KEN)] };
coBan["POST con/c2/chep-tu"] = (b) => ({ conId: "c2", ten: BILL, tu: b?.tu, cheDo: "theo_danh_sach", soApp: 6, soWeb: 4, soViec: 5, soViecChep: 5, daTangSao: 30 });
const NGUON_3 = { "GET con/c2/chep-tu": { thu: 4, ds: [nguonChep("c1", KEN), nguonChep("c3", "Bảo Minh", { cheDo: "mo_het", soViec: 4 }),
  nguonChep("c4", "Bảo Ngọc", { soApp: 8, soViec: 6 })] } };
Object.assign(coBan["GET con/c1/vi"], { sao: 155, saoChoDuyet: 30 });
Object.assign(coBan, {
  "GET toi": { baMe: { id: "p1", ten: "Mẹ Lan", dinhDanh: "0912345678", quyen: "ba_me", laChuNha: true, vai: "chu",
    xacNhan: { matKhau: true, google: false, facebook: false, ma: "sdt", den: "0912 *** 678" } } },
  "GET gia-dinh": { ...coBan["GET gia-dinh"], quyVoucher: 0 },
  "GET nhiem-vu/bo": { ds: BO_NV },
  "POST nhiem-vu/bo": (b) => ({ taoMoi: b?.chon?.length ?? 5, ids: ["t-a", "t-b"] }),
  "GET nhiem-vu": { ds: [nvMoi("t0", "Dọn phòng", "viec_nha", 10, "anh", { hinh: "choi" }), nvMoi("t1", "Rửa chén sau bữa tối", "viec_nha", 10, "anh", { hinh: "bat", bo: "viec_nha" }),
    nvMoi("t2", "Đọc sách “Dế Mèn phiêu lưu ký” 50 trang", "doc_sach", 10, "ghi_am", { hinh: "sach" }), nvMoi("t3", "Tập thể dục 30 phút", "van_dong", 10, "anh", { bo: null }),
    nvMoi("t4", "Học 1 bài với AiiRob", "hoc_tap", 20, "tu_dong", { hinh: "rob", toi_da_ngay: null })] },
  "POST nhiem-vu": (b) => ({ id: "t-moi", ids: Array.isArray(b?.giao_cho) ? b.giao_cho.map((_, i) => `t-moi${i}`) : ["t-moi"] }),
  "GET cho-duyet": { ...coBan["GET cho-duyet"], nhiemVu: coBan["GET cho-duyet"].nhiemVu.map((x) => ({ ...x, sao: x.diem, bang_chung: x.nhom === "doc_sach" ? "ghi_am" : "anh",
    hinh: null, so_ghi_am: x.nhom === "doc_sach" ? 1 : 0, so_anh: x.nhom === "doc_sach" ? 0 : x.so_anh })), phieu: [] },
  "GET luot/l1/bang-chung": { ds: [{ id: "e1", mime: "image/png", loai: "anh", base64: PNG, chupLuc: luc(13) }] },
  "POST luot/l1/lam-lai": { trangThai: "lam_lai" }, "POST luot/l3/lam-lai": { trangThai: "lam_lai" },
  "POST duyet-hang-loat": (b) => ({ daDuyet: b?.ids?.length ?? 0, sao: 10 * (b?.ids?.length ?? 0), boQua: [] }),
  "POST them-gio/g-moi/hoan-tac": { ok: true },
  // L10 + L14 (thiết kế chốt 06/11): quà = bảng giá sao, khoá camelCase như máy chủ; «Thêm 30 phút» KHÔNG nằm trong danh sách quà (nút đổi sao ra phút riêng của con)
  "GET qua": { ds: [
    { id: "q1", ten: "Kem", loai: "dac_quyen", sao: 100, diem: 100, moTa: null, hinh: null, menhGia: null, tonKho: null, toiDaThang: null, chiCuoiTuan: false, canXacNhan: true, apCho: null, mau: null, dangGiu: 0, laVoucher: false, bat: true },
    { id: "q2", ten: "Đi xem phim cuối tuần", loai: "dac_quyen", sao: 300, diem: 300, moTa: null, hinh: null, menhGia: null, tonKho: null, toiDaThang: null, chiCuoiTuan: true, canXacNhan: true, apCho: null, mau: null, dangGiu: 0, laVoucher: false, bat: true },
    { id: "q3", ten: "Chọn thực đơn bữa tối", loai: "dac_quyen", sao: 50, diem: 50, moTa: null, hinh: null, menhGia: null, tonKho: null, toiDaThang: 2, chiCuoiTuan: false, canXacNhan: true, apCho: null, mau: null, dangGiu: 0, laVoucher: false, bat: true }] },
  // S3: «Cần Ba Mẹ để ý» + máy mất mạng — mặc định không có mục nào
  "GET can-de-y": { ds: [], soChuong: 0 },
  "GET ke-hoach": { ds: [] },   // #1463: kế hoạch con tự lập — mặc định chưa có
  "GET quy": { status: 410, body: { error: "da_bo", message: "Quỹ phiếu quà AiiCafe đã ngừng" } },
  "GET phieu": { ds: [{ id: "ph1", child_id: "c2", ten: "Đi xem phim cuối tuần", loai: "dac_quyen", diem: 300, ten_con: BILL, created_at: luc(90) }] },
  "POST phieu/ph1/trao": { ok: true, trangThai: "da_trao" },
  // L6: 2 quyền (Ba Mẹ / Người trông giúp), mời bằng SĐT / email
  "GET thanh-vien": { ds: [{ id: "p1", ten: "Mẹ Lan", quyen: "ba_me", tenQuyen: "Ba Mẹ", laChuNha: true, vai: "chu", dinh_danh: "0912345678", laToi: true },
    { id: "p2", ten: "Ba Huy", quyen: "ba_me", tenQuyen: "Ba Mẹ", laChuNha: false, vai: "duyet", dinh_danh: "0987654321", laToi: false },
    { id: "p3", ten: "Bà nội Nguyễn Thị Ngọc Hạnh", quyen: "trong_giup", tenQuyen: "Chỉ trông con", laChuNha: false, vai: "xem", dinh_danh: "0901234567", laToi: false }],
    loiMoi: [{ id: "lm1", quyen: "trong_giup", vai: "xem", tenGoi: "Ông ngoại", dinhDanh: "0933222111", het: luc(-4000), guiLuc: luc(320) }],
    toi: { id: "p1", quyen: "ba_me", vai: "chu", laChuNha: true }, hanGio: 72 },
  "POST thanh-vien/moi": (b) => ({ id: "lm2", ma: "ABCD2345EFGH6789", lienKet: `${GOC}/moi?ma=ABCD2345EFGH6789`, quyen: b?.quyen ?? "ba_me", vai: b?.quyen === "trong_giup" ? "xem" : "duyet",
    tenGoi: b?.tenGoi ?? null, dinhDanh: b?.dinhDanh ?? null, het: luc(-4320),
    chiaSe: { tieuDe: "Mời vào nhà trên AiiGrow", noiDung: "Mẹ Lan mời bạn cùng trông con trên AiiGrow", lienKet: `${GOC}/moi?ma=ABCD2345EFGH6789` } }),
  "POST thanh-vien/moi/lm1/gui-lai": { id: "lm1", lienKet: `${GOC}/moi?ma=MOIMOI2345EFGH67`, het: luc(-4320), chiaSe: { tieuDe: "Mời vào nhà trên AiiGrow", noiDung: "Mẹ Lan mời bạn", lienKet: `${GOC}/moi?ma=MOIMOI2345EFGH67` } },
  "POST thanh-vien/p2/quyen": (b) => ({ quyen: b?.quyen, vai: b?.quyen === "trong_giup" ? "xem" : "duyet" }),
  "POST thanh-vien/p3/quyen": (b) => ({ quyen: b?.quyen, vai: b?.quyen === "trong_giup" ? "xem" : "duyet" }),
  "POST thanh-vien/roi-nha": { ok: true },
  "GET moi/ABCD2345": { tenGiaDinh: "Nhà Mẹ Lan", nguoiMoi: "Mẹ Lan", quyen: "ba_me", tenQuyen: "Ba Mẹ", tenGoi: "Ba Huy", tenCon: [KEN, BILL], het: luc(-4000), vai: "duyet", tenVai: "Ba Mẹ" },
  "GET moi/cho-toi": { ds: [] },
  // L4: chặn 2 chế độ + web luôn chặn
  "GET luon-chan": { nhom: [{ ma: "nguoi_lon", ten: "Web người lớn", soTrang: 1200 }, { ma: "co_bac", ten: "Cờ bạc, cá cược", soTrang: 340 }, { ma: "bao_luc", ten: "Bạo lực", soTrang: 85 }],
    cheDo: [{ ma: "chi_app_duoc_phep", ten: "Chỉ app được phép" }, { ma: "mo_het", ten: "Mở hết" }] },
  // L8: ghép máy 10 phút + link bộ cài
  "POST ghep-may": { ma: "482017", maHien: "482 017", het: luc(-10), hanPhut: 10, conGiay: 600, lienKet: `${GOC}/tai?g=goi123&ma=482017`, qr: `${GOC}/tai?g=goi123&ma=482017`,
    tokenGoi: "goi123", hetGoi: luc(-2880), con: "c1", giongMay: null, chiaSe: { tieuDe: "Cài AiiGrow cho máy của con", noiDung: "Mở link này trên máy của con", lienKet: `${GOC}/tai?g=goi123&ma=482017` } },
  "GET ghep-may/482017": { daGhep: false, hetHan: false, conGiay: 540, con: "c1", may: null },
  "POST thiet-lap": (b) => ({ conId: "c1", ten: b?.con?.ten ?? KEN, cheDoChan: b?.cheDoChan ?? "chi_app_duoc_phep", gioChoi: b?.gioChoi ?? { ngayThuong: 60, cuoiTuan: 90 },
    ngu: b?.ngu ?? { tu: "21:30", den: "06:30" }, soApp: (b?.apps ?? []).length, app: { daDat: [], choKhop: [] } }),
});
// ---- khối A (fork A): dữ liệu giả cho kịch bản luồng nhóm A (05/11)
Object.assign(coBan, {
  "POST con/c1/loi-khen": { ok: true }, "POST con/c2/loi-khen": { ok: true },
  "POST yeu-cau/y2/dong-y": { ngoaiLe: false, grantId: "g2" },
  // ngoại lệ (giờ ngủ / Ba Mẹ khoá): xin mở MỘT app có hạn phút
  "GET yeu-cau/y3": { ...yc("y3", "ngoai_le", { phut: 30, gia_tri: "YouTube", pham_vi: "app", ly_do: "Con xem video bài tập" }), trang_thai: "cho", sao: 32, soDu: 32, phutDoiDuoc: 32 },
  "POST yeu-cau/y3/dong-y": { ngoaiLe: true },
  "POST con/c1/diem": (b) => ({ soDu: 155 + (b?.delta ?? 0) }),
  "POST thanh-vien/p2/moi-ra": { ok: true }, "POST luot/l3/tu-choi": { ok: true },
  "GET luot/l3": { id: "l3", child_id: "c1", ten_con: KEN, ten: "Tập thể dục 30 phút", nhom: "van_dong", diem_md: 10, trang_thai: "cho_duyet", nop_luc: luc(60),
    ghi_chu: null, nghi_trung: true, lamPhut: 30, lanHomNay: 1, toi_da_ngay: 1 },
  "GET luot/l3/bang-chung": { ds: [{ id: "e3", mime: "image/png", loai: "anh", base64: PNG, chupLuc: luc(61) }] },
});
coBan["GET yeu-cau/y2"] = { ...coBan["GET yeu-cau/y2"], sao: 32, phutDoiDuoc: 30 };
coBan["GET yeu-cau/y2"].xemTruoc.cau = "Tuần này Ba Mẹ đã cho ngoại lệ 4 lần — Bill có thể mất động lực kiếm sao.";
// ---- nhóm B (luồng Hôm nay / App & web / máy / hồ sơ) — dữ liệu giả thêm theo thiết kế 05/11
coBan["GET con/c1/web"] = { ...coBan["GET con/c1/web"], luat: [...coBan["GET con/c1/web"].luat, { tenMien: "facebook.com", trangThai: "cho_phep", nguon: "con" }] };
coBan["POST luat"] = (b) => ({ muc: b?.muc ?? "x", truoc: null });
coBan["POST con/c2/khoa"] = { ok: true };
// Bill xin thêm 15 phút (y2, đã có) + xin mở YouTube 30 phút (ngoại lệ một app — phải «Xem rồi cho», không cho mù)
coBan["GET cho-duyet"] = { ...coBan["GET cho-duyet"], yeuCau: [...coBan["GET cho-duyet"].yeuCau,
  { ...yc("y3", "ngoai_le", { phut: 30, gia_tri: "YouTube", ly_do: "Con xem video bài hát", created_at: luc(6) }), pham_vi: "app" }] };
coBan["GET yeu-cau/y3"] = { ...yc("y3", "ngoai_le", { phut: 30, gia_tri: "YouTube", ly_do: "Con xem video bài hát" }), pham_vi: "app", soDu: 32, giaPhut: 1,
  xemTruoc: { mucCanhBao: "khong", soTuan: 1, cau: null }, ngoaiLeTheoNguoi: [], sao: 32, phutDoiDuoc: 30 };
coBan["POST yeu-cau/y2/dong-y"] = { ngoaiLe: false, grantId: "g2" };
coBan["POST yeu-cau/y2/tu-choi"] = { ok: true };
coBan["POST them-gio/g2/hoan-tac"] = { ok: true };
const TV_MOT_MINH = { ...coBan["GET thanh-vien"], ds: [coBan["GET thanh-vien"].ds[0]], loiMoi: [] };
// #325 bm-ca-nha / bm-cai-dat: dữ liệu như bàn (4 bé, Mẹ Lan + Bà Hoa, lời mời Ba Tuấn đang chờ, Laptop + iPad cần sửa, 7 món quà) — ảnh so cùng ca với bàn
const BAN_CA_NHA = {
  "GET gia-dinh": { ...coBan["GET gia-dinh"], con: [conNgan("c1", KEN, { avatar: "mau-0" }), conNgan("c2", "Bảo Minh", { avatar: "mau-1" }), conNgan("c3", "Bảo Ngọc", { avatar: "mau-2" }),
    conNgan("c4", "Khang", { avatar: "mau-3" })] },
  "GET thanh-vien": { ds: [{ ...coBan["GET thanh-vien"].ds[0], vaoLuc: "2026-10-01T09:00:00Z" },
    { id: "p3", ten: "Bà Hoa", quyen: "ba_me", tenQuyen: "Ba Mẹ", laChuNha: false, vai: "duyet", dinh_danh: "0903222111", laToi: false, vaoLuc: "2026-10-20T09:00:00Z" }],
    loiMoi: [{ id: "lm1", quyen: "ba_me", vai: "duyet", tenGoi: "Ba Tuấn", dinhDanh: "0909876543", het: luc(-4000), guiLuc: luc(320) }],
    toi: { id: "p1", quyen: "ba_me", vai: "chu", laChuNha: true }, hanGio: 72 },
  "GET tuan-thu": { ds: coBan["GET tuan-thu"].ds.slice(0, 2) },
  "GET thong-bao/cai-dat": { yenLang: { bat: true, tu: "22:00", den: "06:00" }, tat: [] },
  "GET qua": { ds: Array.from({ length: 7 }, (_, k) => ({ ...coBan["GET qua"].ds[k % 3], id: `q${k + 1}` })) },
  "GET nhat-ky": { soNgay: 7, choVay: { so: 4, sao: 60, theoNguoi: [{ ten: "Bà Hoa", so: 3, sao: 45 }, { ten: "Mẹ Lan", so: 1, sao: 15 }] } },
};
// Mẹ Lan không phải người tạo nhà (bàn them-ncmuuqav có «Rời nhà»)
const BAN_CA_NHA_KHACH = { ...BAN_CA_NHA, "GET toi": { baMe: { ...coBan["GET toi"].baMe, laChuNha: false, vai: "duyet" } },
  "GET thanh-vien": { ...BAN_CA_NHA["GET thanh-vien"], ds: BAN_CA_NHA["GET thanh-vien"].ds.map((x) => ({ ...x, laChuNha: x.id === "p3" })), toi: { id: "p1", quyen: "ba_me", vai: "duyet", laChuNha: false } },
  // không phải người tạo nhà ⇒ máy chủ cho xoá riêng tài khoản (không chặn vì còn người lớn / máy)
  "POST xoa-tai-khoan": (b) => (b?.kiemTra ? { duoc: true } : { xoa: "tai_khoan" }) };
const BAN_HO_TRO = { tin: [{ id: "h2", tu: "ba_me", noi_dung: "iPad của Bảo Anh báo «cần sửa», làm sao vậy?", created_at: luc(2) },
  { id: "h3", tu: "aiilab", noi_dung: "iPad chưa đặt mật mã Thời gian sử dụng nên con tự tắt được. Mẹ làm 3 bước ở màn «Sửa iPad» là xong ạ.", created_at: luc(2) }] };
// ---------------------------------------------------------------- thiết kế chốt 14/11: danh mục việc (server/lib/danh-muc-viec.ts), thư viện quà, app máy thứ hai
const viecDm = (ma, ten, sao, bangChung, hinh, daCo = false) => ({ ma, ten, sao, tu12: false, bangChung, hinh, daCo });
coBan["GET nhiem-vu/danh-muc"] = { muc: [
  { ma: "hoc", ten: "Học", soViec: 3, chuDe: [{ ma: "doc", ten: "Đọc và học bài", viec: [viecDm("hoc_1", "Đọc sách 20 phút", 10, "ghi_am", "sach"),
    viecDm("hoc_5", "Học 1 bài với AiiRob", 20, "tu_dong", "rob"), viecDm("hoc_2", "Làm xong bài tập về nhà trước giờ chơi", 10, "anh", "sach", true)] }] },
  { ma: "van_dong", ten: "Vận động", soViec: 2, chuDe: [{ ma: "the_duc", ten: "Thể dục", viec: [viecDm("vd_1", "Nhảy dây 100 cái", 10, "xong", "chay"), viecDm("vd_2", "Tập thể dục 30 phút", 10, "anh", "chay")] }] },
  { ma: "giup_ba_me", ten: "Giúp Ba Mẹ", soViec: 3, chuDe: [{ ma: "bep", ten: "Bếp núc", viec: [viecDm("giup_1_3", "Nấu cơm bằng nồi cơm điện (đong gạo, vo gạo, bấm nút)", 15, "anh", "bat"),
    viecDm("giup_1_4", "Rửa bát", 10, "anh", "bat")] }, { ma: "nha", ten: "Nhà cửa", viec: [viecDm("giup_2_1", "Dọn phòng", 10, "anh", "choi")] }],
    // #1221: kho «Xem thêm» (như Lần đầu) — Giao việc mở bằng dòng «Xem thêm N việc»
    xemThem: { soViec: 2, chuDe: [{ ma: "giup_ba_me_them:Lặt vặt", ten: "Lặt vặt", viec: [viecDm("giup_10_3", "Xếp ngay ngắn kệ giày dép, đánh xi hoặc lau bụi giày dép", 10, "anh", "lau_ban"),
      viecDm("giup_10_6", "Kiểm tra và tắt toàn bộ quạt, bóng đèn khi ra khỏi phòng", 5, "xong", "lau_ban")] }] } },
  // #1151: mục thứ tư «Khác» (?khac=1) = việc Ba Mẹ tự thêm ngoài 3 mục, mã nv:<id việc>
  { ma: "khac", ten: "Khác", soViec: 2, chuDe: [{ ma: "khac", ten: "Khác", viec: [viecDm("nv:t-k1", "Tưới cây ngoài ban công", 12, "anh", "cay"),
    viecDm("nv:t-k2", "Tập đàn 15 phút", 15, "ghi_am", "sach", true)] }] }] };
coBan["POST nhiem-vu/danh-muc"] = (b) => ({ taoMoi: b?.viec?.length ?? 0, ids: (b?.viec ?? []).map((_, i) => `t-dm${i}`), boQua: 0 });
const mauQua = (ma, ten, sao, loai, menhGia = null, o = {}) => ({ ma, ten, moTa: null, hinh: null, sao, loai, menhGia, chiCuoiTuan: false, tonKho: null, canXacNhan: true, daCo: false, ...o });
coBan["GET qua/thu-vien"] = { nhom: [
  { ma: "ba_me_mua", ten: "Quà Ba Mẹ mua", phu: "trả tiền", ds: [mauQua("aiicafe_20k", "AiiCafe 20k", 200, "voucher", 20000), mauQua("aiicafe_50k", "AiiCafe 50k", 500, "voucher", 50000),
    mauQua("sach_aiilab", "Sách AiiLab con chọn", 150, "voucher", 60000), mauQua("lego", "Bộ Lego", 800, "qua_vat_ly")] },
  { ma: "qua_nha", ten: "Quà nhà", phu: "không tốn tiền", ds: [mauQua("chon_mon", "Chọn món bữa tối", 50, "dac_quyen", null, { daCo: true }), mauQua("an_kem", "Đi ăn kem", 100, "dac_quyen"),
    mauQua("xem_phim", "Đi xem phim cuối tuần", 300, "dac_quyen", null, { chiCuoiTuan: true })] }] };
coBan["POST qua/thu-vien"] = (b) => ({ taoMoi: b?.mau?.length ?? 0, ids: [] });
// #1157: gợi ý quà nhà + trần sao — một nguồn máy chủ (server/lib/goi-y-qua.ts › goiYRa)
coBan["GET qua/goi-y"] = { tranSao: 9999, saoGoiY: [50, 100, 200, 300], ds: [
  { ma: "bua_toi", ten: "Chọn món bữa tối", sao: 50, loai: "dac_quyen", moTa: "Con chọn, Ba Mẹ nấu", hinh: "bua_toi", chiCuoiTuan: false },
  { ma: "an_kem", ten: "Đi ăn kem", sao: 100, loai: "dac_quyen", moTa: "Ba Mẹ trao", hinh: "kem", chiCuoiTuan: false },
  { ma: "do_choi_nho", ten: "Đồ chơi nhỏ", sao: 200, loai: "qua", moTa: "Ba Mẹ chọn mua", hinh: "do_choi", chiCuoiTuan: false },
  { ma: "xem_phim", ten: "Đi xem phim", sao: 300, loai: "dac_quyen", moTa: "Chỉ cuối tuần", hinh: "phim", chiCuoiTuan: true }] };
coBan["POST con/c1/tang-sao"] = (b) => ({ soSao: b?.soSao ?? 10, lyDo: b?.lyDo ?? "", traNo: 0, conTangDuoc: 100 - (b?.soSao ?? 10), ...saoGia(30 + (b?.soSao ?? 10), 0) });
coBan["POST qua/q4/mua-them"] = () => ({ id: "q4", tonKho: 1 });
coBan["GET may/m2/ung-dung"] = { ...coBan["GET may/m1/ung-dung"], capNhatLuc: null, ds: [] };

// ---------------------------------------------------------------- PR #253 nối app: khoá riêng máy, xoá hồ sơ Con, «Trao luôn», hộp thư hỗ trợ (lib/noi-1411)
for (const k of ["GET con/c1", "GET con/c2"]) for (const m of coBan[k].may) m.khoaMay = { khoa: false, den: null };
const khoaMayGia = (b) => ({ khoa: b?.khoa === true, den: b?.khoa && b?.den ? (b.den === "sang" ? luc(-600) : b.den) : null });
coBan["POST may/m1/khoa"] = khoaMayGia; coBan["POST may/m2/khoa"] = khoaMayGia;
/** GET con/c1 với Laptop (m1) đang khoá riêng tới 1 giờ nữa. */
const CON_KHOA_M1 = { "GET con/c1": { ...conCt("c1", KEN), may: conCt("c1", KEN).may.map((m) => ({ ...m, khoaMay: m.id === "m1" ? { khoa: true, den: luc(-60) } : { khoa: false, den: null } })) } };
coBan["POST con/c1/xoa"] = (b) => b?.xacNhan === true
  ? { ok: true, ten: KEN, mayChuyenDungChung: [{ id: "m1", ten: `Laptop của ${KEN} · Windows 11` }, { id: "m2", ten: `iPad của ${KEN}` }] }
  : { status: 400, body: { error: "can_xac_nhan", message: "Xác nhận xoá hồ sơ (gửi xacNhan: true)" } };
coBan["POST may/m1/gan-con"] = { ok: true }; coBan["POST may/m2/gan-con"] = { ok: true };
const XOA_CON_MAY = { "POST con/c1/xoa": { status: 409, body: { error: "con_may", message: "Nhà còn 2 máy đã ghép: Laptop, iPad. Bảo Anh là bé cuối — gỡ máy trước" } } };
const XOA_CON_MANG = { "POST con/c1/xoa": { status: 409, body: { error: "con_thiet_bi_mang", message: "Bảo Anh còn 1 thiết bị lọc mạng: TV phòng khách." } } };
// ---- #267 một máy nhiều Con (docs/API.md mục #267): «Máy cả nhà» (m4, Windows, dùng chung Bảo Anh + Bill, Bill đang dùng Roblox), iPad (m2) chỉ một bé.
// Để riêng (MAY_CHUNG) — dữ liệu chung giữ 3 máy (kịch bản xoá tài khoản đếm «3 máy»).
const cn = (id) => (id === "c1" ? { id: "c1", ten: KEN, avatar: "mau-0" } : { id: "c2", ten: BILL, avatar: "mau-1" });
const M4 = { ...coBan["GET tuan-thu"].ds[0], id: "m4", ten: "Máy cả nhà", con: null, dungChung: true, lanCuoi: luc(1), conDs: [cn("c1"), cn("c2")], dangDung: { ...cn("c2"), tu: luc(40), tuGio: "14:05" },
  soCon: 2, motCon: false, khoaMay: { khoa: false, den: null }, baMeDungDen: null };
const conMayGia = (c, o = {}) => ({ ...cn(c), coPin: true, gan: true, dangDung: false, sao: 30, phutHomNay: 0, lanCuoi: null, khoaCon: { khoa: false, den: null }, mayKhac: [], ganDuoc: true, ...o });
const M4_CON = { may: { id: "m4", ten: "Máy cả nhà", nen: "windows", motCon: false, soCon: 2, mayChung: true, mayRieng: false }, dangDung: { ...cn("c2"), tu: luc(40), tuGio: "14:05", phutHomNay: 39 },
  baMeDungDen: null, khoaMay: { khoa: false, den: null }, tuDangXuatPhut: 10, ds: [
    conMayGia("c1", { sao: 0, no: 20, lanCuoi: luc(120), mayKhac: [{ id: "m1", ten: "Laptop của Bảo Anh · Windows 11", nen: "windows", rieng: true }, { id: "m2", ten: "iPad của Bảo Anh", nen: "ios", rieng: true }] }),
    conMayGia("c2", { dangDung: true, sao: 25, phutHomNay: 39, lanCuoi: luc(40), mayKhac: [{ id: "m3", ten: "Laptop của Bill", nen: "windows", rieng: true }] })] };
const datConM4 = (ds) => ({ ...M4_CON, may: { ...M4_CON.may, soCon: ds.length, mayChung: ds.length >= 2, mayRieng: ds.length === 1 }, ds: M4_CON.ds.map((c) => ({ ...c, gan: ds.includes(c.id) })) });
const MAY_CHUNG = {
  "GET tuan-thu": { ds: [...coBan["GET tuan-thu"].ds.map((m) => ({ ...m, conDs: [cn(m.con)], dangDung: m.id === "m1" ? cn("c1") : null, soCon: 1, motCon: m.nen === "ios",
    khoaMay: { khoa: false, den: null } })), M4] },
  "GET may/m4/tuan-thu": { ...M4, daDongBo: true, dangGo: null, coTheXoaHan: false, moDen: null, suKien: [], tungCon: M4_CON.ds },
  "GET may/m4/con": M4_CON,
  "GET may/m2/con": { may: { id: "m2", ten: "iPad của Bảo Anh", nen: "ios", motCon: true, soCon: 1, mayChung: false, mayRieng: true }, dangDung: null, baMeDungDen: null,
    khoaMay: { khoa: false, den: null }, ds: [conMayGia("c1", { sao: 0, no: 20 }), conMayGia("c2", { gan: false, sao: 25, ganDuoc: false,
      lyDo: "iPhone, iPad chỉ dùng cho một bé: hệ điều hành của Apple không cho đổi người dùng trên máy. Muốn bé khác dùng, gỡ máy rồi ghép lại cho bé đó." })] },
  "POST may/m4/tu-dang-xuat": (b) => ({ ok: true, tuDangXuatPhut: b?.phut }),
  "POST may/m4/con": (b) => (!b?.ds?.length ? { status: 400, body: { error: "can_mot_con", message: "Máy cần ít nhất một bé. Muốn bỏ hẳn: gỡ máy." } } : { ok: true, them: [], bo: [], ...datConM4(b.ds) }),
  "POST may/m4/con/c1/bo": datConM4(["c2"]), "POST may/m4/con/c1/gan": datConM4(["c1", "c2"]), "POST may/m4/con/c2/bo": datConM4(["c1"]),
  "POST may/m4/khoa": (b) => ({ khoa: b?.khoa === true, den: null }),
  "GET phien-dang": { ds: [...coBan["GET phien-dang"].ds, { id: "p4", con: "c2", tenCon: BILL, may: "Máy cả nhà", muc: "roblox.exe", tenApp: "Roblox", tam: false, conPhut: 25 }] },
  "GET gia-dinh": { ...coBan["GET gia-dinh"], con: coBan["GET gia-dinh"].con.map((c) => ({ ...c, soDu: c.id === "c1" ? -20 : 25, sao: c.id === "c1" ? 0 : 25 })) },
};
// kho quà có Lego (quà Ba Mẹ mua — trao luôn được) + voucher AiiCafe 20k (409 voucher_can_thanh_toan) đã áp cho c1
const QUA_KHO = {
  "GET qua": { ds: [...coBan["GET qua"].ds, { id: "q4", mau: "lego", ten: "Bộ Lego", loai: "qua", diem: 800, menh_gia: null, ton_kho: 1, toi_da_thang: null, chi_cuoi_tuan: false, bat: true, ap_cho: null },
    { id: "q5", mau: "aiicafe_20k", ten: "AiiCafe 20k", loai: "voucher", diem: 200, menh_gia: 20000, ton_kho: null, toi_da_thang: null, chi_cuoi_tuan: false, bat: true, ap_cho: ["c1"] }] },
  "GET qua/thu-vien": { nhom: coBan["GET qua/thu-vien"].nhom.map((n) => ({ ...n, ds: n.ds.map((x) => (["lego", "aiicafe_20k"].includes(x.ma) ? { ...x, daCo: true } : x)) })) },
  "POST qua/q4/trao-luon": { ok: true, phieu: "r-tl", trangThai: "da_trao", saoTru: 0 },
  "POST qua/q5/trao-luon": { status: 409, body: { error: "voucher_can_thanh_toan", message: "Voucher AiiCafe chưa trao luôn được" } },
};
const htDong = (family_id, ten, nguoi_gui, noi_dung, cho_phut, o = {}) => ({ family_id, ten, tu: "ba_me", noi_dung, created_at: luc(cho_phut ?? 300), chua_tra_loi: cho_phut !== null,
  nguoi_gui, cho_tu: cho_phut === null ? null : luc(cho_phut), cho_phut, gap: cho_phut !== null && cho_phut >= 30, nguoi_tra_loi: null, cua_toi: false, ...o });
coBan["GET admin/ho-tro"] = { soCho: 4, soGap: 2, ds: [htDong("f1", "Nhà Bảo Anh", "Bà Hoa", "Máy Laptop không hiện bảo vệ", 42),
  htDong("f2", "Nhà Gia Huy", "Ba Tuấn", "Không nhận được lời mời vào nhà", 35), htDong("f3", "Nhà Mẹ Lan", "Mẹ Lan", "iPad báo «cần sửa», làm sao ạ?", 12),
  htDong("f4", "Nhà Bé Na", "Cô Ngọc", "Đổi sao ra phút ở đâu ạ?", 5)] };
coBan["GET admin/ho-tro?loc=cua_toi"] = { soCho: 4, soGap: 2, ds: [htDong("f5", "Nhà Bé Bi", "Ba Minh", "AiiGrow đã cộng giúp 10 phút rồi ạ", null, { tu: "aiilab", cua_toi: true, nguoi_tra_loi: "admin-app:p1" })] };
coBan["GET admin/ho-tro/f1"] = { ten: "Nhà Bảo Anh", tin: [{ id: "h1", tu: "ba_me", noi_dung: "Máy Laptop không hiện bảo vệ", created_at: luc(42), ten_nguoi: "Bà Hoa" }] };

// ---------------------------------------------------------------- «App & web» 15/11 (#262 / #258 — docs/API.md «App & web 15/11»): danh sách trắng 2 nhóm,
// lời xin 3 cách trả lời (Trừ sao / Không trừ sao / Bỏ qua + Hoàn tác 60 giây), «Lời xin đã bỏ qua» + «Thêm luôn»
const hangDs = (ten, kieu, nhom, muc, phutHomNay = 0, o = {}) => ({ ten, kieu, nhom, muc, phutHomNay, theoCaNha: false, ...o });
const XIN_YT = { id: "y5", loai: "cai_app", kieu: "app", muc: "YouTube", ten: "YouTube", lyDo: "Con xem video hướng dẫn vẽ ạ", luc: luc(20), may: "Laptop của Bảo Anh" };
const dsCon = (id, ten, o = {}) => ({
  con: { id, ten }, cheDo: "theo_danh_sach", cheDoChan: "chi_app_duoc_phep", tenCheDo: "Theo danh sách", tamNghi: false,
  app: { tinhPhut: [hangDs("Roblox", "app", "tinh_phut", ["roblox.exe", "robloxplayerbeta.exe", "com.roblox.client"], 39), hangDs("Netflix", "app", "tinh_phut", ["netflix.exe"], 20)],
    khongTinhPhut: [hangDs("Học với AiiRob", "app", "khong_tinh_phut", ["aiirob.exe"], 40), hangDs("Khan Academy", "app", "khong_tinh_phut", ["org.khanacademy.android"], 25, { theoCaNha: true })] },
  web: { tinhPhut: [hangDs("youtube.com", "web", "tinh_phut", ["youtube.com"], 18)],
    khongTinhPhut: [hangDs("khanacademy.org", "web", "khong_tinh_phut", ["khanacademy.org"], 25), hangDs("scratch.mit.edu", "web", "khong_tinh_phut", ["scratch.mit.edu"], 15)] },
  soMuc: { app: 4, web: 3, tinhPhut: 3 }, dangXin: id === "c1" ? [XIN_YT] : [], boQua: { so: 2 }, nhom: [{ ma: "tinh_phut", ten: "Trừ sao" }, { ma: "khong_tinh_phut", ten: "Không trừ sao" }], ...o });
for (const [id, ten] of [["c1", KEN], ["c2", BILL]]) {
  coBan[`GET con/${id}/danh-sach`] = dsCon(id, ten);
  coBan[`POST con/${id}/che-do`] = (b) => ({ cheDo: b?.cheDo, cheDoChan: b?.cheDo === "mo_het" ? "mo_het" : "chi_app_duoc_phep", ten: b?.cheDo === "mo_het" ? "Mở hết" : "Theo danh sách" });
  coBan[`POST con/${id}/danh-sach`] = (b) => ({ daDat: (b?.ds ?? [b]).map((x) => ({ ten: x.ten ?? x.ma ?? x.muc, muc: [x.muc ?? x.ma ?? x.ten], nhom: x.nhom })), choKhop: [] });
  coBan[`POST con/${id}/danh-sach/doi`] = (b) => ({ muc: [].concat(b?.muc ?? []), nhom: b?.nhom });
  coBan[`POST con/${id}/danh-sach/bo`] = (b) => ({ bo: [].concat(b?.muc ?? []).length });
}
// lời xin YouTube chỉ thêm vào cho-duyet ở kịch bản / màn App & web (không đổi «mục gấp nhất» của Trang chủ trong kịch bản khác)
const CHO_DUYET_Y5 = () => ({ ...coBan["GET cho-duyet"], yeuCau: [...coBan["GET cho-duyet"].yeuCau,
  { ...yc("y5", "cai_app", { child_id: "c1", ten_con: KEN, phut: null, gia_tri: "YouTube", ly_do: "Con xem video hướng dẫn vẽ ạ", created_at: luc(20) }), device_id: "m1" }] });
// #1506: lời xin trang tải từ máy Windows — chọn thêm «Cho cài app từ trang này»
const CHO_DUYET_CAI = () => ({ ...coBan["GET cho-duyet"], yeuCau: [...coBan["GET cho-duyet"].yeuCau,
  { ...yc("y10", "mo_web", { child_id: "c1", ten_con: KEN, phut: null, gia_tri: "minecraft.net", ly_do: "Con tải Minecraft ạ", created_at: luc(10) }), device_id: "m1", cai_app_duoc: true }] });
coBan["POST yeu-cau/y10/dong-y"] = (b) => ({ ngoaiLe: false, nhom: b?.nhom, muc: "minecraft.net", ...(b?.choCaiApp ? { trangCai: "y10" } : {}) });
// #1018: lời xin mở tệp HTML trên máy (mo_tep)
const TEP_URL = "file:///C:/Users/Bao%20Anh/Downloads/gemini-code-1.html";
const CHO_DUYET_TEP = () => ({ ...coBan["GET cho-duyet"], yeuCau: [...coBan["GET cho-duyet"].yeuCau,
  { ...yc("y9", "mo_tep", { child_id: "c1", ten_con: KEN, phut: null, gia_tri: TEP_URL, ten_app: "gemini-code-1.html", sha256: "a".repeat(64), ly_do: "Bài toán cô giao ạ", created_at: luc(10) }), device_id: "m1" }] });
coBan["POST yeu-cau/y9/dong-y"] = () => ({ ngoaiLe: false, tep: { url: TEP_URL, ten: "gemini-code-1.html" }, muc: TEP_URL });
coBan["POST yeu-cau/y9/bo-qua"] = () => ({ ok: true, trangThai: "bo_qua", hoanTacDen: luc(-1) });
coBan["POST con/c1/tep/go"] = () => ({ go: 1 });
coBan["GET yeu-cau/y5"] = { ...yc("y5", "cai_app", { child_id: "c1", ten_con: KEN, phut: null, gia_tri: "YouTube", ly_do: "Con xem video hướng dẫn vẽ ạ" }), soDu: 155 };
coBan["POST yeu-cau/y5/dong-y"] = (b) => ({ ngoaiLe: false, nhom: b?.nhom, muc: "youtube.exe" });
coBan["POST yeu-cau/y5/bo-qua"] = () => ({ ok: true, trangThai: "bo_qua", hoanTacDen: new Date(Date.now() + 60_000).toISOString() });
coBan["POST yeu-cau/y5/hoan-tac"] = { ok: true };
coBan["GET yeu-cau/bo-qua"] = { ds: [
  { id: "y7", con: "c1", tenCon: KEN, loai: "cai_app", kieu: "app", muc: "Minecraft", ten: "Minecraft", lyDo: null, luc: new Date(new Date(bay).setHours(20, 5, 0, 0) - 86400000).toISOString(), nguoiBoQua: "Mẹ Lan", may: "Laptop" },
  { id: "y8", con: "c1", tenCon: KEN, loai: "mo_web", kieu: "web", muc: "tiktok.com", ten: "tiktok.com", lyDo: null, luc: luc(60 * 72), nguoiBoQua: "Mẹ Lan", may: "Laptop", caiAppDuoc: true }] };
coBan["GET yeu-cau/bo-qua?con=c1"] = coBan["GET yeu-cau/bo-qua"];
coBan["POST yeu-cau/y7/them-luon"] = (b) => ({ ok: true, nhom: b?.nhom, muc: "minecraft.exe" });
coBan["POST yeu-cau/y8/them-luon"] = (b) => ({ ok: true, nhom: b?.nhom, muc: "tiktok.com" });
coBan["POST may/m1/ung-dung/dat"] = (b) => ({ muc: kb["GET may/m1/ung-dung"].ds.find((x) => x.khoa === b?.khoa)?.muc ?? "x", con: "c1", truoc: null });
// ---------------------------------------------------------------- Sổ sao 15/11 (#263–#266, máy chủ PR #269 — docs/API.md «Sổ sao 15/11»): vay sao, số dư âm, 1 sao = 1 phút
/** Trạng thái sao (so-sao.ts › tinhTrangThai): `tong` = sao tiêu được, `no` = nợ. */
const saoGia = (tong, no, o = {}) => ({ sao: Math.max(0, tong - no), no, phutCon: Math.max(0, tong), saoVayChuaTieu: Math.min(Math.max(0, tong), no), hetSao: tong <= 0, canhBaoNo: no > 200, tongVay: no, daTraNo: 0, ...o });
const SAO_C1 = saoGia(0, 20), SAO_C2 = saoGia(35, 0);
/** Nhà có sổ sao: Bảo Anh (c1) tiêu hết, đang nợ 20 (−20 sao) · Bill (c2) 35 sao, không nợ. Kịch bản sổ sao trộn vào `kb` (dữ liệu chung giữ nguyên cho kịch bản cũ). */
const SO_SAO = {
  "GET gia-dinh": { ...coBan["GET gia-dinh"], con: coBan["GET gia-dinh"].con.map((x) => (x.id === "c1" ? { ...x, ...SAO_C1, soDu: 0 } : { ...x, ...SAO_C2, soDu: 35 })) },
  "GET con/c1/quy": { quy: quyGia(0, 0, { tongPhut: 0, daDung: 42 }), sao: 0, soSao: SAO_C1, ngoaiLe: [] },
  "GET con/c2/quy": { quy: quyGia(35, 35), sao: 35, soSao: SAO_C2, ngoaiLe: [] },
  "GET con/c1/vi": { ...coBan["GET con/c1/vi"], ...SAO_C1, soDu: 0 },
  "GET con/c1/bao-cao": { ...coBan["GET con/c1/bao-cao"], tuanNay: { ...coBan["GET con/c1/bao-cao"].tuanNay, saoKiem: 120, saoVay: 45, lanVay: 2, saoTieu: 435, saoTieuChoi: 385,
    saoTieuQua: 50, saoTraNo: 25, xinVay: { so: 3, cho: 2 } } },
  "GET nhat-ky": { soNgay: 7, choVay: { so: 4, sao: 75, theoNguoi: [{ ten: "Bà Hoa", so: 3, sao: 60 }, { ten: "Mẹ Lan", so: 1, sao: 15 }] },
    ds: [{ luc: luc(30), ngay: "2026-11-15", con: "c1", tenCon: KEN, nguoi: "p3", tenNguoi: "Bà Hoa", tieu: "Bà Hoa cho vay 30 sao", phu: "Laptop", nhan: "Cho vay", kieu: "ngoai", delta: null }] },
};
const xemTruocGia = (st, ten) => ({ ten, soSao: 15, mucVay: [10, 15, 30], macDinh: 15, ...st, noSau: st.no + 15, cau: `= 15 phút chơi hoặc đổi quà · ${ten} sẽ nợ ${st.no + 15} sao`,
  nhacNo: st.no > 200 ? `${ten} đã nợ quá 200 sao (đang nợ ${st.no.toLocaleString("en-US").replace(/,/g, ".")})` : null, seCanhBao: st.no + 15 > 200 });
coBan["GET con/c1/cho-vay/xem-truoc"] = xemTruocGia(SAO_C1, KEN);
coBan["GET con/c2/cho-vay/xem-truoc"] = xemTruocGia(SAO_C2, BILL);
coBan["POST con/c1/cho-vay"] = (b) => ({ id: "v1", soSao: b?.soSao ?? 15, ...saoGia(b?.soSao ?? 15, 20 + (b?.soSao ?? 15)), canhBaoNo: null });
coBan["POST con/c2/cho-vay"] = (b) => ({ id: "v2", soSao: b?.soSao ?? 15, ...saoGia(35 + (b?.soSao ?? 15), b?.soSao ?? 15), canhBaoNo: null });
coBan["POST vay/v1/hoan-tac"] = { ok: true, soSaoHoan: 30, tron: true, ...SAO_C1 };
coBan["POST vay/v4/hoan-tac"] = { ok: true, soSaoHoan: 20, tron: true, ...SAO_C1 };
coBan["GET con/c1/vi-sao"] = { ten: KEN, ...SAO_C1, tongVay: 45, daTraNo: 25, saoGiu: 0, tyLe: { sao: 1, phut: 1 }, phutChoiHomNay: 42,
  cau: { soDu: "−20 sao", phut: "Hết sao — xin Ba Mẹ cho vay sao nhé", no: "Đang nợ Ba Mẹ 20 sao · sao nhiệm vụ trả nợ trước" },
  bayNgay: { saoKiem: 120, saoVay: 45, lanVay: 2, saoTraNo: 25, saoTieu: 140, saoTieuChoi: 90, saoTieuQua: 50, phutChoi: 90 },
  lichSu: [
    // thứ tự như máy chủ (created_at, seq giảm dần): dòng trả nợ ghi ngay sau khoản kiếm ⇒ đứng trước nó; kieu như so-sao.ts › kieuSao
    { id: "p2", delta: -10, loai: "tra_no", kieu: "tra_no", lyDo: "Trả nợ 10 sao · Nhiệm vụ Tự xếp cặp", nguoi: "p1", tenNguoi: "Mẹ Lan", luc: luc(30) },
    { id: "p1", delta: 10, loai: "nhiem_vu", kieu: "nhiem_vu", lyDo: "Nhiệm vụ Tự xếp cặp", nguoi: "p1", tenNguoi: "Mẹ Lan", luc: luc(30) },
    { id: "p3", delta: -20, loai: "choi", kieu: "choi", lyDo: "Chơi YouTube 20 phút", nguoi: null, tenNguoi: null, luc: luc(60) },
    { id: "p4", delta: 15, loai: "vay", kieu: "vay", lyDo: "Ba Mẹ cho vay 15 sao · chơi", nguoi: "p1", tenNguoi: "Mẹ Lan", luc: luc(90) },
    { id: "p5", delta: -50, loai: "doi_qua", kieu: "doi_qua", lyDo: "Đổi «Chọn món bữa tối»", nguoi: null, tenNguoi: null, luc: luc(1500) }] };
coBan["GET con/c2/vi-sao"] = { ...coBan["GET con/c1/vi-sao"], ten: BILL, ...SAO_C2, tongVay: 0, daTraNo: 0, cau: { soDu: "35 sao", phut: "còn 35 sao = 35 phút chơi", no: null },
  bayNgay: { saoKiem: 250, saoVay: 0, lanVay: 0, saoTraNo: 0, saoTieu: 230, saoTieuChoi: 230, saoTieuQua: 0, phutChoi: 230 }, lichSu: [] };
/** Lời xin vay của Bảo Anh (c1, hết sao, đang nợ 20) — loai mới vay_sao, phut = số sao xin. */
const YC_VAY = { ...yc("y4", "vay_sao", { child_id: "c1", ten_con: KEN, phut: 20, ly_do: "Con làm xong bài rồi ạ", created_at: luc(4) }), muc_dich: "choi" };
coBan["GET yeu-cau/y4"] = { ...YC_VAY, trang_thai: "cho", soDu: 0, laVay: true, soSao: 20, mucDich: "choi", qua: null, ...SAO_C1, xemTruoc: { ...xemTruocGia(SAO_C1, KEN), nhacNo: null } };
coBan["POST yeu-cau/y4/dong-y"] = (b) => ({ ngoaiLe: false, grantId: "v4", vay: { id: "v4", soSao: b?.soSao ?? 20, ...saoGia(b?.soSao ?? 20, 20 + (b?.soSao ?? 20)), canhBaoNo: null } });
coBan["POST yeu-cau/y4/tu-choi"] = { ok: true };
/** Kịch bản lời xin vay: chỉ lời xin y4 đang chờ. */
const CO_XIN_VAY = { ...SO_SAO, "GET cho-duyet": { ...coBan["GET cho-duyet"], yeuCau: [YC_VAY] } };
/** Nợ > 200: bảng cho vay có dải nhắc, cảnh báo no_qua_1000 ở Thông báo + màn «Cảnh báo nợ sao». */
const SAO_NO_LON = saoGia(0, 220);
const CANH_NO = { id: "a9", child_id: "c1", loai: "no_qua_1000", muc: "chu_y", noi_dung: `${KEN} đã nợ quá 200 sao (đang nợ 220)`, chi_tiet: { no: 220, no_truoc: 190, vuot_moc: true },
  da_doc: false, created_at: luc(5) };
/** #417: Bảo Anh hết sao, không nợ ⇒ thẻ hero Hôm nay có dòng «Hết sao · con xin Ba Mẹ cho vay khi cần ›» (không được chạy dưới logo). */
const SAO_HET = saoGia(0, 0);
const HET_SAO = { ...SO_SAO,
  "GET gia-dinh": { ...coBan["GET gia-dinh"], con: coBan["GET gia-dinh"].con.map((x) => (x.id === "c1" ? { ...x, ...SAO_HET, soDu: 0 } : { ...x, ...SAO_C2, soDu: 35 })) },
  "GET con/c1/quy": { quy: quyGia(0, 0, { tongPhut: 0, daDung: 42 }), sao: 0, soSao: SAO_HET, ngoaiLe: [] },
  "GET con/c1/vi": { ...coBan["GET con/c1/vi"], ...SAO_HET, soDu: 0 },
};
/** #421: ví −20 (SO_SAO) + cảnh báo a9 ⇒ «Cho vay thêm» mở bảng cho vay (Hôm nay không còn nút «Cho vay sao»). */
const CO_CANH_NO = { ...SO_SAO, "GET canh-bao": { ds: [CANH_NO, ...coBan["GET canh-bao"].ds] }, "POST canh-bao/a9/doc": { ok: true } };
const NO_LON = { ...SO_SAO,
  "GET con/c1/cho-vay/xem-truoc": xemTruocGia(SAO_NO_LON, KEN),
  "GET con/c1/vi-sao": { ...coBan["GET con/c1/vi-sao"], ...SAO_NO_LON, bayNgay: { ...coBan["GET con/c1/vi-sao"].bayNgay, saoVay: 180, saoTraNo: 40 } },
  "GET canh-bao": { ds: [CANH_NO, ...coBan["GET canh-bao"].ds] }, "POST canh-bao/a9/doc": { ok: true },
  "GET thong-bao": { ...coBan["GET thong-bao"], ds: [tbDong("a:a9", "canh_bao_no", CANH_NO.noi_dung, `Cảnh báo · ${KEN}`, 5, { muc: "chu_y", moi: true, den: "/canh-bao/a9" }),
    ...coBan["GET thong-bao"].ds] },
};
/** Máy của Bảo Anh đang khoá (Ba Mẹ khoá tới 20:10) — lời xin chơi hiện «Xin mở khoá máy». */
const MAY_KHOA = { ...CO_XIN_VAY, "GET con/c1": { ...coBan["GET con/c1"], khoaNgay: true, khoaDen: luc(-30) }, "POST con/c1/khoa": { ok: true } };

// ---------------------------------------------------------------- #325 khớp bàn «Hằng ngày» (bm-hang-ngay): Trang chủ «<Con> đã dùng gì hôm nay», máy con mất mạng,
// cảnh báo Grow bị tắt / mất liên lạc > 1 ngày / con xin mở trang (canh-bao/[id] — them-c4ldnqj8, them-y5iwt1fv, them-lsf4eews)
const dungGia = (ten, kieu, phut, tinhGio, phutTruoc, may, o = {}) => ({ luc: luc(phutTruoc), ten, muc: ten.toLowerCase(), kieu, may, nen: "windows", mayId: may ? "m1" : null,
  phut, tinhGio, dangMo: false, matMang: false, ...o });
/** GET con/c1/hom-nay (server/lib/hom-nay-dung.ts) — 4 mục như bàn bm2-trang-chu@v35 */
const HN_C1 = { "GET con/c1/hom-nay": { ten: KEN, ngay: "2026-11-17", choi: { daDung: 42, tongPhut: 42, conPhut: 0, daChoi: 42, gioiHanNgay: null, conNgay: null }, hoc: { phut: 50, khung: null }, khongTinhPhut: { phut: 50 },
  dung: [dungGia("Roblox", "app", 39, true, 38, "Laptop của Bảo Anh"), dungGia("Máy ảnh", "app", 3, false, 60, "iPad của Bảo Anh", { mayId: "m2", nen: "ios" }),
    dungGia("Từ điển", "app", 10, false, 112, "Laptop của Bảo Anh"), dungGia("Học với AiiRob", "app", 40, false, 155, "Laptop của Bảo Anh")], biChan: [] } };
/** Laptop của Bảo Anh mất mạng (gia-dinh › con[].matMang) */
const MAT_MANG_C1 = { ...SO_SAO, ...HN_C1, "GET gia-dinh": { ...SO_SAO["GET gia-dinh"], con: SO_SAO["GET gia-dinh"].con.map((x) => (x.id === "c1"
  ? { ...x, matMang: [{ mayId: "m1", ten: "Laptop của Bảo Anh", tu: luc(10) }] } : x)) } };
coBan["GET con/c1/hom-nay"] = HN_C1["GET con/c1/hom-nay"];
coBan["GET con/c2/hom-nay"] = { ...HN_C1["GET con/c1/hom-nay"], ten: BILL, dung: [] };
const cbMay = (id, loai, noi_dung, chi_tiet, phut) => ({ id, child_id: "c1", loai, muc: "chu_y", noi_dung, chi_tiet, da_doc: false, created_at: luc(phut) });
const CANH_MAY = { "GET canh-bao": { ds: [
  cbMay("a5", "may_dung_dich_vu", "Có người tắt Grow trên Laptop của Bảo Anh", { mayId: "m1", matNhipPhut: 1 }, 30),
  cbMay("a6", "may_ngoai_vong", "iPad của Bảo Anh mất liên lạc hơn 1 ngày", { mayId: "m2", matNhipPhut: 1500 }, 60 * 26),
  cbMay("a7", "web_ngoai_danh_sach", "Bảo Anh vào tiktok.com", { mayId: "m1", web: "tiktok.com" }, 45),
  ...coBan["GET canh-bao"].ds] } };

let kb = { ...coBan };          // "METHOD đường" → dữ liệu | { status, body } | "mat_mang"
let matMang = false;
const nhatKy = [];

// #1463 «Kế hoạch của con» (docs/API-KE-HOACH.md). Ngày, số ngày còn lại là số máy chủ trả ⇒ cố định, không theo đồng hồ.
const viecKh = (id, ten, soLan, o = {}) => ({ id, ten, soLan, cach: "anh", sao: null, baMeBo: false, canSua: false, nhan: null, ...o });
const VIEC_KH = [viecKh("v1", "Rửa chén", 3), viecKh("v2", "Đọc truyện", 2, { cach: "ghi_am" }), viecKh("v3", "Vẽ một bức tranh", 1), viecKh("v4", "Tưới cây", 2)];
const keHoach = (o = {}) => ({ id: "kh1", con: "c1", tenCon: KEN, loai: "tuan", tuNgay: "2026-12-28", denNgay: "2027-01-03", tenKhoang: "tuần 28/12–03/01", han: "2027-01-03T17:00:00.000Z",
  trangThai: "cho_duyet", daDuyet: false, ban: 1, suaDuoc: true, batDauSau: 2, conNgay: 9, loiNhan: null, nguoiXuLy: null, xuLyLuc: null, guiLuc: "2026-12-26T03:00:00.000Z", taoLuc: "2026-12-26T03:00:00.000Z",
  viec: VIEC_KH, saoToiDa: null, doi: null, ...o });
/** Bản 2 con gửi lại: Tưới cây 2 → 1 lần, thêm Đi bơi, bỏ Vẽ một bức tranh. */
const KH_BAN_2 = keHoach({ ban: 2, guiLuc: "2026-12-26T12:50:00.000Z",
  viec: [VIEC_KH[0], VIEC_KH[1], viecKh("v4", "Tưới cây", 1, { nhan: "doi" }), viecKh("v5", "Đi bơi", 1, { nhan: "moi" })],
  doi: { them: [{ id: "v5", ten: "Đi bơi", soLan: 1, cach: "anh" }], bo: [{ id: "v3", ten: "Vẽ một bức tranh", soLan: 1, cach: "anh" }], khoang: null,
    doi: [{ id: "v4", truoc: { ten: "Tưới cây", soLan: 2, cach: "anh" }, sau: { ten: "Tưới cây", soLan: 1, cach: "anh" } }] } });
/** Máy chủ giả duyệt theo thân gửi lên (sao từng việc, việc bị bỏ). */
const duyetKh = (k, b, o = {}) => { const viec = k.viec.map((v) => ({ ...v, nhan: null, sao: b.viec.find((x) => x.id === v.id)?.sao ?? null, baMeBo: b.bo?.includes(v.id) ?? false }));
  return { ...k, viec, trangThai: "da_duyet", daDuyet: true, suaDuoc: false, doi: null, nguoiXuLy: "Mẹ Lan", xuLyLuc: "2026-12-26T13:00:00.000Z", saoToiDa: viec.reduce((n, v) => n + (v.baMeBo ? 0 : v.soLan * v.sao), 0), ...o }; };
const KH_DANG_LAM = duyetKh(keHoach({ batDauSau: 0, conNgay: 2 }), { viec: [{ id: "v1", sao: 5 }, { id: "v2", sao: 5 }, { id: "v4", sao: 5 }], bo: ["v3"] }, { trangThai: "dang_lam" });
/** Như trên khi máy chủ đã có làm bài (#1464): Rửa chén 2/3 lần và một hình đang chờ, Tưới cây đủ 2 lần. */
const KH_CO_BAI = { ...KH_DANG_LAM, viec: KH_DANG_LAM.viec.map((v) => (v.id === "v1" ? { ...v, daLam: 2, saoDuoc: 10, luotCho: ["l1"] } : v.id === "v4" ? { ...v, daLam: 2, saoDuoc: 10, luotCho: [] } : v)) };
const mucKh = (k, ten = KEN) => ({ id: `ke_hoach:${k.id}`, loai: "ke_hoach", tieu: `${ten} ${k.ban > 1 ? "đã sửa" : "gửi"} kế hoạch ${k.tenKhoang}`, phu: `10:00 · ${k.viec.length} việc`, luc: "2026-10-23T02:00:00.000Z",
  con: k.con, so: 1, nut: "Duyệt", den: `/cho-duyet?con=${k.con}`, keHoach: k.id });
/** Bộ số «cần Ba Mẹ» khi chỉ có các kế hoạch `ds` đang chờ. */
const cdyKh = (ds) => ({ ds, so: { tong: ds.length, viecQua: 0, xin: 0, nopBai: 0, qua: 0, deY: ds.length, keHoach: ds.length }, soChuong: ds.length, soTab: ds.length, soCaNha: 0, soChuaDoc: ds.length,
  soTheoCon: Object.fromEntries(["c1", "c2"].map((c) => [c, ds.filter((x) => x.con === c).length])) });

// ---------------------------------------------------------------- Chrome + CDP
let hoSo = mkdtempSync(join(tmpdir(), "aiig-pha-"));
const hoCu = [];   // hồ sơ của các Chrome đã bị giết (watchdog) — dọn cuối lượt
let chrome, trang, ws, so = 0, cho = {};
const luuMetric = {};   // lệnh Emulation.* đã đặt ⇒ phát lại khi khởi động lại Chrome (watchdog)
// giết CẢ nhóm tiến trình của Chrome (renderer treo vòng lặp vô hạn sống sót khi chỉ giết tiến trình chính ⇒ ăn CPU + giữ cổng CDP)
const giet = () => { const c = chrome; chrome = null; try { if (!c) return; if (process.platform === "win32") c.kill(); else process.kill(-c.pid, "SIGKILL"); } catch { /* đã chết */ } };
process.on("exit", () => giet());
for (const sg of ["SIGTERM", "SIGINT", "SIGHUP"]) process.on(sg, () => process.exit(130));
const goiTho = (method, params = {}) => new Promise((r) => { cho[++so] = r; ws.send(JSON.stringify({ id: so, method, params })); });
const khoiDongChrome = async () => {
  chrome = spawn(CHROME, ["--headless=new", "--use-mock-keychain", "--password-store=basic", `--remote-debugging-port=${CDP}`, `--user-data-dir=${hoSo}`, "--no-first-run",
    "--no-default-browser-check", "--window-size=420,900", "--lang=vi-VN",
    // macOS: Chrome headless có lúc coi cửa sổ là bị che (document.visibilityState «hidden») ⇒ requestAnimationFrame dừng ⇒ hiệu ứng vào của toast
    // (Reanimated) và bảng trượt (Modal slide) không chạy: toast «Đã …» không hiện, nút trong bảng trượt «bị che» (lỗi cổng 14/11). Tắt hãm nền.
    "--disable-backgrounding-occluded-windows", "--disable-renderer-backgrounding", "--disable-background-timer-throttling", "about:blank"], { stdio: "ignore", detached: process.platform !== "win32" });
  trang = undefined;
  for (let i = 0; i < 60 && !trang; i++) {
    try { trang = (await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json()).find((x) => x.type === "page"); } catch { /* chờ Chrome */ }
    if (!trang) await sleep(500);
  }
  if (!trang) throw new Error("Chrome headless không mở được");
  ws = new WebSocket(trang.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  so = 0; cho = {};
  ws.onmessage = async (e) => {
    const m = JSON.parse(e.data);
    if (m.id && cho[m.id]) { cho[m.id](m.result ?? m.error); delete cho[m.id]; return; }
    if (m.method !== "Fetch.requestPaused") return;
    const { requestId, request } = m.params;
    const url = new URL(request.url), d = url.pathname.replace(/^\/api\/(m|kid)\//, ""), qs = url.search;
    // khoá có chuỗi hỏi («GET admin/ho-tro?loc=cua_toi») thắng khoá chỉ đường dẫn; nhật ký giữ chuỗi hỏi ở `q`
    const khoa = kb[`${request.method} ${d}${qs}`] !== undefined ? `${request.method} ${d}${qs}` : `${request.method} ${d}`;
    let body = null; try { body = request.postData ? JSON.parse(request.postData) : null; } catch { /* không JSON */ }
    nhatKy.push({ m: request.method, d, q: qs, body });
    if (request.method === "OPTIONS") return goiTho("Fetch.fulfillRequest", { requestId, responseCode: 204, responseHeaders: [] });
    const tl0 = matMang ? "mat_mang" : kb[khoa], tl = typeof tl0 === "function" ? tl0(body) : tl0;      // hàm: trả theo body
    if (tl === "mat_mang") return goiTho("Fetch.failRequest", { requestId, errorReason: "InternetDisconnected" });
    const { status, data } = tl === undefined ? { status: 404, data: { error: "khong_co_duong", message: `pha.mjs chưa giả ${khoa}` } }
      : tl && typeof tl === "object" && "status" in tl ? { status: tl.status, data: tl.body } : { status: 200, data: tl };
    // server luôn trả `sao` cho dòng quà (GET qua); bản giả cũ chỉ có `diem` ⇒ tab «Tất cả» (#502) cần số
    if (khoa === "GET qua" && data?.ds) data.ds = data.ds.map((q) => ({ sao: q.diem, ...q }));
    if (tl === undefined) console.log("   (chưa giả)", khoa);
    void goiTho("Fetch.fulfillRequest", { requestId, responseCode: status, responseHeaders: [{ name: "content-type", value: "application/json" }],
      body: Buffer.from(JSON.stringify(data)).toString("base64") });
  };
  await goiTho("Page.enable");
  await goiTho("Emulation.setFocusEmulationEnabled", { enabled: true });   // trang luôn «đang được xem» (cùng lý do cờ --disable-backgrounding-occluded-windows)
  await goiTho("Page.setWebLifecycleState", { state: "active" });
  await goiTho("Fetch.enable", { patterns: [{ urlPattern: `${GOC}/api/*`, requestStage: "Request" }] });
  for (const [method, params] of Object.entries(luuMetric)) await goiTho(method, params);
};
// Watchdog (PHA_HAN_GIAY, mặc định 90): `canh(ten, fn)` chạy một màn / kịch bản có hạn. Quá hạn ⇒ ghi «TREO <tên>», bỏ việc dở (mọi lời gọi CDP
// của việc dở sau đó ném lỗi — AsyncLocalStorage theo «đời»), thử về about:blank, trang không đáp thì khởi động lại Chrome rồi chạy tiếp.
const HAN_MS = Number(process.env.PHA_HAN_GIAY ?? 90) * 1000;
const alsDoi = new AsyncLocalStorage();
let doiHT = 0;
const dsTreo = [];
// Ghi màn + chụp ảnh lúc SAI (xet) chạy NỀN vì kịch bản không await xet ⇒ trước đây chụp ảnh chen giữa lệnh kế tiếp của kịch bản
// (Page.navigate, bấm chuột): ảnh là màn MUỘN hơn, và CI 11/12 shard 5 từ lần SAI đầu (ngay trước di()) mọi cú bấm sau đều trượt.
// Đang ghi/chụp ⇒ mọi lời gọi CDP khác chờ xong (tối đa 8s), ảnh đúng màn lúc SAI.
let chupDo = null;
const goi = (method, params = {}) => {
  if (chupDo) return chupDo.then(() => goi(method, params));
  const s = alsDoi.getStore();
  if (s && s.doi !== doiHT) return Promise.reject(new Error("việc dở đã bị watchdog bỏ"));
  if (method.startsWith("Emulation.set")) luuMetric[method] = params;
  return goiTho(method, params);
};
const TREO = Symbol("TREO");
const canh = async (ten, fn) => {
  let dong;
  const hen = new Promise((r) => { dong = setTimeout(() => r(TREO), HAN_MS); });
  const viec = alsDoi.run({ doi: doiHT }, async () => {
    // PHA_TEST_TREO=<regex>: tên khớp ⇒ làm treo THẬT renderer (vòng lặp vô hạn) để thử watchdog
    if (process.env.PHA_TEST_TREO && new RegExp(process.env.PHA_TEST_TREO).test(ten)) { await js("(() => { for (;;) {} })()"); }
    return fn();
  });
  viec.catch(() => {});
  const kq = await Promise.race([viec, hen]).finally(() => clearTimeout(dong));
  if (kq !== TREO) return kq;
  doiHT++;
  dsTreo.push(ten);
  console.log(`TREO ${ten} (quá ${HAN_MS / 1000}s) — bỏ, chạy tiếp`);
  // còn sống = về được about:blank VÀ renderer đáp lệnh (vòng lặp vô hạn trong trang chặn Runtime.evaluate ⇒ phải khởi động lại Chrome)
  const song = await Promise.race([(async () => { await goiTho("Page.navigate", { url: "about:blank" }); const r = await goiTho("Runtime.evaluate", { expression: "1+1", returnByValue: true }); return r?.result?.value === 2; })().catch(() => false),
    sleep(8000).then(() => false)]);
  if (!song) {
    console.log("   Chrome không đáp ⇒ khởi động lại");
    try { ws.close(); } catch { /* đã đóng */ }
    giet();
    // hồ sơ MỚI (Chrome vừa bị SIGKILL còn để SingletonLock) + chờ cổng CDP nhả trước khi mở lại
    hoCu.push(hoSo); hoSo = mkdtempSync(join(tmpdir(), "aiig-pha-"));
    for (let i = 0; i < 20; i++) { try { await fetch(`http://127.0.0.1:${CDP}/json/version`, { signal: AbortSignal.timeout(500) }); await sleep(250); } catch { break; } }
    await khoiDongChrome();
  }
  return TREO;
};
await khoiDongChrome();
await goi("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await goi("Emulation.setLocaleOverride", { locale: "vi-VN" });
const js = async (expr) => (await goi("Runtime.evaluate", { expression: expr, returnByValue: true, awaitPromise: true })).result?.value;
// Chữ trên màn, gộp mọi khoảng trắng (xuống dòng, nbsp) thành một dấu cách: tiêu đề thiết kế 14/11 hay ngắt <br> giữa câu
// («Đã cho Bill<br>thêm 15 phút chơi») ⇒ so chữ theo câu, không phụ thuộc chỗ xuống dòng.
const chu = () => js(`document.body.innerText.replace(/\\s+/g, " ")`);
// Chữ trên màn TRỪ hàng chọn bé (role=tablist): #1263 hàng chọn bé có lại viên sao dưới tên ⇒ kiểm «số sao không lặp ở chỗ khác» bằng chữ ngoài hàng.
// Gộp khoảng trắng HAI phía trước khi cắt: innerText của phần tử con có thể lệch số dòng trắng so với body ⇒ cắt chuỗi thô dễ trượt, SAI giả.
const chuNgoaiHang = () => js(`(() => { const g = (v) => v.replace(/\\s+/g, " "); let t = g(document.body.innerText); for (const e of document.querySelectorAll('[role="tablist"]')) { const x = g(e.innerText).trim(); if (x) t = t.split(x).join(" "); } return t; })()`);
const di = async (duong, token = "tok-thu") => {
  await goi("Page.navigate", { url: `${GOC}/chao` });
  await sleep(300);
  await js(token ? `localStorage.setItem("aiig_bm", ${JSON.stringify(token)})` : `localStorage.clear()`);
  // #1054/#1134: bé đang chọn + «Cả nhà» nhớ qua tải lại ⇒ mỗi lượt vào bắt đầu như máy mới (bé đầu, Chờ duyệt xem Cả nhà)
  await js(`localStorage.removeItem("aiigrow.be-dang-chon"); localStorage.removeItem("aiigrow.be-dang-chon.ca-nha")`);
  await goi("Page.navigate", { url: `${GOC}${duong}` });
};
const doi = async (txt, ms = 8000) => { for (let t = 0; t < ms; t += 250) { if ((await chu())?.includes(txt)) return true; await sleep(250); } return false; };
/** Tìm phần tử (biểu thức JS trả về element) rồi CHỜ nó đứng yên: cuộn vào giữa, đo hai lần cách 120ms trùng nhau và điểm giữa
 * đúng là nó (elementFromPoint) — hết hiệu ứng vào (FadeInDown/LinearTransition) và không bị lớp khác che. Máy tải nặng thì hiệu ứng
 * chạy chậm: đo một lần rồi bấm sẽ trúng chỗ khác (lỗi 24/10: bấm «Duyệt» lại trúng thân dòng ⇒ mở màn Chờ duyệt). */
const viTriYen = async (timEl, ms = 8000) => {
  // cuộn vào GIỮA mỗi lượt đo (đứng yên thì không cuộn nữa): mép dưới có thể bị nút cố định «day» che dù vẫn trong khung nhìn
  const do1 = `(() => { const e = (${timEl})(); if (!e) return null; e.scrollIntoView({ block: "center" }); const b = e.getBoundingClientRect();
    const x = b.x + b.width / 2, y = b.y + b.height / 2, t = document.elementFromPoint(x, y);
    return { x, y, w: b.width, h: b.height, trung: !!t && (e === t || e.contains(t)) }; })()`;
  let truoc = null;
  for (const het = Date.now() + ms; Date.now() < het;) {   // hạn theo đồng hồ thật: máy tải nặng thì mỗi lượt đo cũng chậm
    const r = await js(do1);
    if (r && r.trung && truoc && Math.abs(r.x - truoc.x) < 0.5 && Math.abs(r.y - truoc.y) < 0.5 && r.w === truoc.w && r.h === truoc.h) return r;
    truoc = r;
    await sleep(120);
  }
  if (truoc && !truoc.trung) console.log(`   (bấm khi điểm giữa bị che sau ${ms / 1000}s) ${timEl.slice(0, 120)}`);
  return truoc;   // hết giờ mà chưa «yên + trúng» (vd chữ bị cắt một phần mép) ⇒ bấm như cũ tại lần đo cuối, kịch bản tự báo SAI nếu trượt
};
const nhanChuot = async (r) => {
  for (const type of ["mouseMoved", "mousePressed", "mouseReleased"]) { await goi("Input.dispatchMouseEvent", { type, x: r.x, y: r.y, button: "left", clickCount: 1 }); await sleep(80); }
  await sleep(400);
};
/** Bấm vào chữ `txt` bằng chuột thật (CDP Input) — Pressable của react-native-web nghe pointer, không nghe .click(). */
/** Bấm phần tử có chữ BẮT ĐẦU bằng `tien` (nút đỏ «Xoá tài khoản <tên>»). */
const bamBatDau = async (tien) => {
  const r = await viTriYen(`() => [...document.querySelectorAll("div,span")].filter((e) => e.innerText?.trim().startsWith(${JSON.stringify(tien)}) && e.innerText.trim().length > ${tien.length}).pop()`);
  if (!r) return false;
  await nhanChuot(r);
  return true;
};
const bam = async (txt) => {
  const r = await viTriYen(`() => [...document.querySelectorAll("div,span")].filter((e) => e.innerText?.trim() === ${JSON.stringify(txt)}).pop()`);
  if (!r) return false;
  await nhanChuot(r);
  return true;
};
/** Gõ vào ô có aria-label `nhan` (setter gốc + sự kiện input — React nhận như người gõ). */
const go = (nhan, gt, roi = false) => js(`(() => { const i = [...document.querySelectorAll("input,textarea")].find((e) => e.getAttribute("aria-label") === ${JSON.stringify(nhan)});
  if (!i) return false; ${roi ? "i.focus();" : ""} const s = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), "value").set; s.call(i, ${JSON.stringify(gt)});
  i.dispatchEvent(new Event("input", { bubbles: true })); ${roi ? "i.blur();" : ""} return true; })()`);   // roi = gõ xong rời ô (ô số tách «0912 345 678» như người dùng bấm ra ngoài)
/** Mở Đăng ký và điền đủ số + mật khẩu (dùng chung: ca «đã điền» của cổng giao diện và dangKyToiOtp). */
const dienDangKy = async () => {
  await di("/dang-ky", null); await doi("Tạo tài khoản Ba Mẹ");
  await go("Số điện thoại", "0912345678", true); await go("Mật khẩu", "aiigrow26", true); await go("Nhập lại mật khẩu", "aiigrow26", true);
};
const dangKyToiOtp = async () => { await dienDangKy(); await sleep(200); await bam("Nhận mã xác thực"); };

// ---------------------------------------------------------------- cổng chuẩn giao diện
if (process.argv.includes("--giao-dien")) {
  const { chayCong } = await import("./giao-dien.mjs");
  const canhMan = (ten, fn) => canh(ten, fn);
  const M = (ten, duong, cho, tc = {}) => ({ ten, duong, cho, ...tc });
  // trình hướng dẫn Lần đầu giữ Con vừa tạo + lựa chọn trong sessionStorage (lib/thiet-lap.ts) ⇒ đặt sẵn như đã qua bước tên con / giờ chơi
  const TL = { conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }], cheDoChan: "chi_app_duoc_phep", quy: 60,
    ngu: { tu: "21:30", den: "06:30" }, apps: [{ ma: "minecraft", ten: "Minecraft" }, { ma: "zoom", ten: "Zoom" }, { ten: "Vẽ tranh Paint", tinhGio: false }] };
  const diTl = (duong, them = {}) => async () => { await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify({ ...TL, ...them }))})`);
    await goi("Page.navigate", { url: `${GOC}${duong}` }); };
  // Xoá tài khoản ở màn «Tài khoản của bạn» (thiết kế 14/11 bm-ca-nha/08 → 11), không còn ở tab Cả nhà
  const moXoaTk = async () => { await di("/tai-khoan"); await doi("Xoá hẳn, không lấy lại được"); await sleep(300); await bam("Xoá tài khoản"); };
  // nút «Xoá hồ sơ <tên>» (lượt chữ dài đổi tên con ⇒ không bấm theo KEN): lá chữ cuối bắt đầu «Xoá hồ sơ », không phải tiêu đề «…?»
  const bamXoaHs = async () => nhanChuot(await viTriYen(`() => [...document.querySelectorAll("div,span")].filter((e) => !e.children.length
    && e.innerText?.trim().startsWith("Xoá hồ sơ ") && !e.innerText.trim().endsWith("?") && e.getBoundingClientRect().width > 0).pop()`));
  // webp động intro (Chào, Splash) ⇒ đo tương phản phụ thuộc khung hình: thay ảnh bằng KHUNG ĐẦU tĩnh (createImageBitmap giải mã khung đầu của tệp)
  const anhChaoTinh = () => js(`(async () => { try { const im = [...document.images].find((i) => i.src.includes("welcome-v14")); if (!im) return;
    const bm = await createImageBitmap(await (await fetch(im.src)).blob()); const c = document.createElement("canvas"); c.width = bm.width; c.height = bm.height;
    c.getContext("2d").drawImage(bm, 0, 0); im.src = c.toDataURL("image/png"); await im.decode().catch(() => {}); } catch {} })()`);
  const dsMan = [
    // Lần đầu (bm-lan-dau, bm-ghep-may — L7, L8)
    // v18 #1117: nền kem, thẻ navy có ảnh động webp (thẻ <img>) ⇒ chờ tiêu đề trong thẻ
    M("bm-chao", "/chao", "Mỗi việc nhỏ. Một bước lớn.", { token: null, truoc: async () => { await di("/chao", null); await doi("Mỗi việc nhỏ. Một bước lớn."); await anhChaoTinh(); } }),
    // #1125: Splash them-9x9mlv6a (đường /splash không tự sang Chào) · Điều khoản & Quyền riêng tư them-yf8dduiy (2 tab)
    M("bm-splash (them-9x9mlv6a)", "/splash", "AiiGrow", { token: null, truoc: async () => { await di("/splash", null); await doi("AiiGrow"); await sleep(300); await anhChaoTinh(); } }),
    M("bm-dieu-khoan (them-yf8dduiy)", "/dieu-khoan", "Ai dùng tài khoản", { token: null }),
    M("bm-dieu-khoan (tab Quyền riêng tư)", "/dieu-khoan?tab=rieng-tu", "AiiGrow ghi lại gì", { token: null }),
    M("bm-dang-ky", "/dang-ky", "Tạo tài khoản Ba Mẹ", { token: null }),
    M("bm-dang-ky (đã điền · bm1-dang-ky)", "/dang-ky", "Đã khớp", { token: null, truoc: dienDangKy }),
    M("bm-dang-ky (số đã có tài khoản · them-ahk69dtl)", "/dang-ky", "Số này đã có tài khoản", { token: null,
      kb: { "POST otp": { status: 409, body: { error: "da_co_tai_khoan", message: "Số này đã có tài khoản" } } }, truoc: dangKyToiOtp }),
    M("bm-otp", "/otp", "Nhập mã xác thực", { truoc: dangKyToiOtp }),
    // đúng ca bàn bm1-otp v7: đã gõ «4820», ô thứ 5 đang chọn
    M("bm-otp (đang gõ · bm1-otp)", "/otp", "Nhập mã xác thực", { truoc: async () => { await dangKyToiOtp(); await doi("Nhập mã xác thực"); await go("Mã xác thực 6 số", "4820"); } }),
    M("dang-nhap", "/dang-nhap", "Chào Ba Mẹ!", { token: null, kb: { "GET cau-hinh-dang-nhap": { google: true, facebook: true } } }),
    M("bm-quen-mat-khau", "/quen-mat-khau", "Quên mật khẩu", { token: null }),
    // đúng ca bàn: them-2g3zpiie v4 đã gửi mã + gõ «482»; them-6aomy24b v8 hai ô mật khẩu đã khớp
    M("bm-quen-mat-khau (đã gửi mã · them-2g3zpiie)", "/quen-mat-khau", "Đã gửi mã", { token: null, truoc: async () => { await di("/quen-mat-khau", null); await doi("Quên mật khẩu");
      await go("Số điện thoại đã đăng ký", "0912345678", true); await sleep(200); await bam("Gửi mã"); await doi("Đã gửi mã"); await go("Mã xác thực 6 số", "482"); } }),
    M("bm-dat-mat-khau (đã khớp · them-6aomy24b)", "/quen-mat-khau", "Đã khớp", { token: null, truoc: async () => { await di("/quen-mat-khau", null); await doi("Quên mật khẩu");
      await go("Số điện thoại đã đăng ký", "0912345678", true); await sleep(200); await bam("Gửi mã"); await doi("Đã gửi mã"); await go("Mã xác thực 6 số", "482017"); await sleep(200);
      await bam("Xác nhận mã"); await doi("Đặt mật khẩu mới"); await go("Mật khẩu mới", "matkhau456"); await go("Nhập lại mật khẩu mới", "matkhau456"); } }),
    M("dang-nhap (đã điền · bm1-dang-nhap)", "/dang-nhap", "Đăng nhập vào nhà mình", { token: null, kb: { "GET cau-hinh-dang-nhap": { google: true, facebook: true } }, truoc: async () => { await di("/dang-nhap", null); await doi("Chào Ba Mẹ!");
      await go("Số điện thoại", "0912345678", true); await go("Mật khẩu", "aiigrow26", true); } }),
    // máy chủ báo bật Google / Facebook (nút chỉ hiện khi bản dựng có EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID / EXPO_PUBLIC_FACEBOOK_APP_ID — bm1-chao)
    M("bm-tao-tai-khoan", "/tao-tai-khoan", "Tạo tài khoản", { token: null, kb: { "GET cau-hinh-dang-nhap": { google: true, facebook: true } } }),
    M("bm-ob-con", "/thiet-lap/ten-con", "Tên gọi ở nhà"),
    // đúng ca bàn bm1-ob-ten-con v20: đã gõ tên «Bảo Anh», PIN gõ 2 số
    M("bm-ob-con (đã điền · bm1-ob-ten-con)", "/thiet-lap/ten-con", "Lưu & ghép máy cho Bảo Anh", { truoc: async () => { await diTl("/thiet-lap/ten-con")(); await doi("Tên gọi ở nhà");
      await go("Tên gọi ở nhà", "Bảo Anh"); await go("Đặt PIN 4 số", "25"); } }),
    M("bm-ob-con (bảng năm sinh · them-hjjdppuw)", "/thiet-lap/ten-con", "Chọn 20", { truoc: async () => { await diTl("/thiet-lap/ten-con")(); await doi("Tên gọi ở nhà");
      await nhanChuot(await viTriYen(`() => document.querySelector('[aria-label^="Chọn năm sinh của con"]')`)); } }),
    // #1047: tắt mua quà ⇒ bước Quà không tab, chỉ Quà nhà; /thiet-lap/qua-mua mở thẳng ⇒ về bước Quà
    M("bm-ob-qua (them-s416tfdj · #1047 chỉ quà nhà · #1161 form chuẩn)", "/thiet-lap/qua", "Thêm quà này", { truoc: diTl("/thiet-lap/qua") }),
    M("bm-ob-qua-mua (#1047 tắt ⇒ về bước Quà)", "/thiet-lap/qua-mua?ma=cafe50", "Thêm quà này", { truoc: diTl("/thiet-lap/qua-mua?ma=cafe50") }),
    M("bm-ob-gio", "/thiet-lap/gio", "Quà khởi đầu cho con", { truoc: diTl("/thiet-lap/gio") }),
    // #1155: «Gợi ý cho <con>» theo 4 nhóm thay «Chưa xếp · N app»; khối máy chỉ còn dòng «App trên <máy> · Đã ghép»
    M("bm-ob-app (máy đã ghép · gợi ý 4 nhóm · #1155)", "/thiet-lap/app", "Liên lạc học tập", { truoc: diTl("/thiet-lap/app") }),
    M("bm-ob-app (chưa ghép máy · #508)", "/thiet-lap/app", "Ghép máy để thấy app trên máy Bảo Anh", { kb: { "GET con/c1": { ...conCt("c1", KEN), may: [] } }, truoc: diTl("/thiet-lap/app") }),
    M("bm-ob-app (mở hết)", "/thiet-lap/app", "Xong rồi", { truoc: async () => { await diTl("/thiet-lap/app")(); await doi("Theo danh sách"); await nhanChuot(await viTriYen(`() => document.querySelector('[role="radio"][aria-label^="Mở hết"]')`)); } }),
    M("bm-ob-them-app (gợi ý 4 nhóm · #1155)", "/thiet-lap/them-app", "Liên lạc học tập", { truoc: diTl("/thiet-lap/them-app") }),
    M("bm-ob-them-app (chọn gợi ý · mặc định theo nhóm · #1155)", "/thiet-lap/them-app", "Photomath có trừ sao không?", { truoc: async () => { await diTl("/thiet-lap/them-app")();
      await doi("Liên lạc học tập"); // bamChon định nghĩa sau khối cổng ⇒ bấm bằng viTriYen + nhanChuot
      await nhanChuot(await viTriYen(`() => [...document.querySelectorAll('[aria-label="Chọn Photomath"]')].filter((e) => e.getBoundingClientRect().width > 0).pop()`)); } }),
    // them-at57ypdc v5: gõ «Duolingo» ⇒ chạm dòng ⇒ hỏi nhóm ngay dưới dòng, nút đáy «Thêm Duolingo · Không trừ sao»
    M("bm-ob-them-app (đã chọn · them-at57ypdc)", "/thiet-lap/them-app", "Duolingo có trừ sao không?", { truoc: async () => { await diTl("/thiet-lap/them-app")();
      await doi("Thêm app cho"); await go("Tên app", "Duolingo"); await doi("Kết quả cho"); await bam("Duolingo"); } }),
    M("bm-ob-web", "/thiet-lap/web", "vioedu.vn", { truoc: diTl("/thiet-lap/web") }),
    M("bm-ob-them-web", "/thiet-lap/them-web", "Thêm web cho", { truoc: diTl("/thiet-lap/them-web") }),
    M("bm-ob-them-web (đã chọn · them-ubomxl31)", "/thiet-lap/them-web", "có trừ sao không?", { truoc: async () => { await diTl("/thiet-lap/them-web")();
      await doi("Thêm web cho"); await go("Tên hoặc link trang web", "khanacademy.org"); await doi("Kết quả cho");
      await nhanChuot(await viTriYen(`() => [...document.querySelectorAll("div,span")].filter((e) => !e.children.length && e.innerText?.replace(/\u200b/g, "").trim() === "khanacademy.org")[0]`)); } }),
    // #490: «Đổi app» (them-qjgsxgos) / «Đổi web» (them-4glrqqlq) — cùng khối chi tiết với Hằng ngày + thanh bước 5
    M("bm-ob-doi-app (them-qjgsxgos)", "/thiet-lap/doi-app?ten=Minecraft", "Minecraft có trừ sao không?", { truoc: diTl("/thiet-lap/doi-app?ten=Minecraft") }),
    M("bm-ob-doi-web (them-4glrqqlq)", "/thiet-lap/doi-web?muc=vioedu.vn", "vioedu.vn có trừ sao không?", { truoc: async () => { await di("/chao");
      await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify({ ...TL, webs: [{ muc: "vioedu.vn", tinhGio: true }] }))})`);
      await goi("Page.navigate", { url: `${GOC}/thiet-lap/doi-web?muc=vioedu.vn` }); } }),
    M("bm-ob-ghep (máy tính · #792)", "/thiet-lap/ghep", "nhập mã này", { truoc: diTl("/thiet-lap/ghep") }),
    M("bm-ob-ghep (có tên bé · bm1-ob-ghep)", "/thiet-lap/ghep?con=c1", "Ghép trước để thấy app trên máy", { truoc: diTl("/thiet-lap/ghep?con=c1&moi=1") }),
    // #1229: tên 3 chữ hiện ĐỦ («RT Bé Một», không còn «Bé Một»)
    M("bm-ob-ghep (tên 3 chữ · #1229)", "/thiet-lap/ghep?con=c1", "Ghép máy cho RT Bé Một", { kb: { "GET gia-dinh": { ...coBan["GET gia-dinh"], con: [conNgan("c1", "RT Bé Một"), conNgan("c2", BILL, { nhom: "teen", nhiemVuCho: 0 })] } },
      truoc: diTl("/thiet-lap/ghep?con=c1&moi=1") }),
    M("bm-ob-cho", "/thiet-lap/cho?ma=482017&con=c1", "482"),
    // them-q44uxha5 / them-ytmgijqo: mã quá 10 phút ⇒ «Mã đã hết hạn»; chờ quá 5 phút (mã còn hạn) ⇒ «Chưa thấy máy của con»
    M("bm-ob-ghep (mã hết hạn · them-q44uxha5)", "/thiet-lap/ghep", "Mã đã hết hạn", { kb: { "POST ghep-may": { ...coBan["POST ghep-may"], het: luc(1), conGiay: 0 },
      "GET ghep-may/482017": { daGhep: false, hetHan: true, conGiay: 0, con: "c1", may: null } }, truoc: diTl("/thiet-lap/ghep?con=c1&moi=1") }),
    M("bm-ob-ghep (chưa thấy máy · them-ytmgijqo)", "/thiet-lap/ghep", "Chưa thấy máy của con", { kb: { "POST ghep-may": { ...coBan["POST ghep-may"], het: luc(-4), conGiay: 240 },
      "GET ghep-may/482017": { daGhep: false, hetHan: false, conGiay: 240, con: "c1", may: null } }, truoc: diTl("/thiet-lap/ghep?con=c1&moi=1") }),
    M("bm-ob-xong (chưa ghép · them-w8q8hcfk)", "/thiet-lap/xong", "Chưa có máy nào", { kb: { "GET con/c1": { ...conCt("c1", KEN), may: [] } }, truoc: diTl("/thiet-lap/xong") }),
    M("bm-ob-da-ghep", "/thiet-lap/da-ghep?con=c1&may=m1", "Luật bật khi Ba Mẹ xong 4 bước nữa"),
    M("bm-ob-da-ghep (chép luật · sau=xong)", "/thiet-lap/da-ghep?con=c1&may=m1&sau=xong", "Lưu tên & xong"),
    M("bm-ob-mau", "/thiet-lap/mau", "Một ngày của", { truoc: diTl("/thiet-lap/mau") }),
    // #1232: nút đếm cả việc Ba Mẹ tự thêm (0 việc kho + 1 việc riêng ⇒ «Xong 1 việc»)
    M("bm-ob-mau (đếm việc tự thêm · #1232)", "/thiet-lap/mau", "Xong 1 việc, sang phần quà", { truoc: diTl("/thiet-lap/mau", { viec: [], viecRieng: ["RT Việc thử"] }) }),
    // #1165 Bàn 10/12: tab Giúp Ba Mẹ = việc chia chủ đề + dòng «Xem thêm» mở kho 100 việc theo 10 chủ đề; tab Khác = việc có sẵn + việc riêng
    M("bm-ob-mau (Giúp Ba Mẹ · them-4prj56nf)", "/thiet-lap/mau", "Xem thêm 2 việc", { truoc: async () => { await diTl("/thiet-lap/mau")(); await doi("Giúp Ba Mẹ"); await bam("Giúp Ba Mẹ"); } }),
    M("bm-ob-mau (Giúp Ba Mẹ · Xem thêm 10 chủ đề)", "/thiet-lap/mau", "Trông nom, chơi đùa", { truoc: async () => { await diTl("/thiet-lap/mau")(); await doi("Giúp Ba Mẹ"); await bam("Giúp Ba Mẹ");
      await doi("Xem thêm 2 việc"); await bam("Xem thêm 2 việc"); } }),
    M("bm-ob-mau (Khác · them-zrcbr12r)", "/thiet-lap/mau", "Gọi điện hỏi thăm Ông Bà", { truoc: async () => { await diTl("/thiet-lap/mau")(); await doi("Khác"); await bam("Khác"); } }),
    M("bm-ob-mau (bảng Thêm việc riêng · them-bwlkjyw5)", "/thiet-lap/mau", "Mục (không bắt buộc)", { truoc: async () => { await diTl("/thiet-lap/mau")(); await doi("+ Ba Mẹ tự thêm"); await bam("+ Ba Mẹ tự thêm"); } }),
    M("bm-ob-xong", "/thiet-lap/xong", "Xong rồi!", { truoc: diTl("/thiet-lap/xong") }),
    // #420 con thứ 2+: «Giống <con trước>» (them-s84hkh82) · nhà ≥3 con chọn bé để chép (them-5t1kazz5)
    M("bm-ob-giong (con thứ 2 · them-s84hkh82)", "/thiet-lap/giong?con=c2&tu=c1&nguon=lan-dau", "Xong đi thẳng tới Ghép máy"),
    M("cn giong (nhà ≥3 con · them-5t1kazz5)", "/thiet-lap/giong?con=c2&nguon=them", "dùng luật giống ai?", { kb: NGUON_3 }),
    M("bm-may-them", "/may/them?con=c1", "Máy mới"),
    // Hằng ngày (bm-hang-ngay — L2, L3, L12)
    M("bm-trang", "/hom-nay", "Khoá mọi máy"),
    M("bm-trang (trống)", "/hom-nay", "Chưa có con nào", { kb: { "GET gia-dinh": { ten: "Nhà", quyVoucher: 0, choDuyet: 0, canhBao: 0, con: [] } } }),
    M("bm-trang (mất mạng)", "/hom-nay", "Đang chờ mạng", { matMang: true }),
    M("bm-trang (bảng khoá máy)", "/hom-nay", "Thôi, để con chơi tiếp", { truoc: async () => { await di("/hom-nay"); await doi("Khoá mọi máy"); await bam("Khoá mọi máy"); } }),
    // #421: Hôm nay bỏ nút «Cho vay sao» thường trực — bảng cho vay mở từ «Cho vay thêm» ở màn Cảnh báo nợ sao
    M("bm-trang (bảng cho vay sao)", "/canh-bao/a9", "Sao nhiệm vụ của con sẽ trả nợ trước", { kb: CO_CANH_NO, truoc: async () => { await di("/canh-bao/a9"); await doi("Cho vay thêm"); await bam("Cho vay thêm"); } }),
    M("bm-trang (bảng cho vay · nợ > 200)", "/canh-bao/a9", "Chỉ nhắc thôi", { kb: NO_LON, truoc: async () => { await di("/canh-bao/a9"); await doi("Cho vay thêm"); await bam("Cho vay thêm"); } }),
    M("bm-trang (ví âm)", "/hom-nay", "Đang nợ Ba Mẹ 20 sao", { kb: SO_SAO }),
    M("bm-trang (hết sao · #417)", "/hom-nay", "Hết sao", { kb: HET_SAO }),
    M("bm-canh-bao-no", "/canh-bao/a9", "Không chặn việc cho vay", { kb: NO_LON }),
    M("bm-vi (âm)", "/vi/c1", "Đang nợ Ba Mẹ 20 sao", { kb: SO_SAO }),
    M("bm-xin-vay", "/yeu-cau?con=c1", "Xin Ba Mẹ cho vay 20 sao", { kb: CO_XIN_VAY }),
    M("bm-xin-vay (chi tiết)", "/yeu-cau/y4", "Con xin vay sao", { kb: CO_XIN_VAY }),
    M("bm-trang (máy khoá · xin mở khoá)", "/hom-nay", "Xin mở khoá máy", { kb: MAY_KHOA }),
    // #1230: bé chưa ghép máy ⇒ nút «Ghép máy» thay «Khoá mọi máy» (chưa phiên chơi nào ⇒ tiêu đề «Chưa có máy» khi phút đã chơi = 0)
    M("bm-trang (chưa có máy · #1230)", "/hom-nay", "Ghép máy", { kb: { "GET con/c1": { ...conCt("c1", KEN), may: [] }, "GET phien-dang": { ds: [] } } }),
    M("bm-trang (đang khoá)", "/hom-nay", "Mở khoá ngay", { kb: { "GET con/c1": { ...conCt("c1", KEN), cheDoChan: "chi_app_duoc_phep", khoaNgay: true, khoaDen: new Date(Date.now() + 3600_000).toISOString() } } }),
    // #325 khớp bàn bm-hang-ngay (bm2-trang-chu@v35, them-1mnk3mjz@v11, them-cjrbm5gj@v1, them-rz77kk45@v4, them-c4ldnqj8@v4, them-y5iwt1fv@v8, them-lsf4eews@v8)
    M("bm-trang (đã dùng gì hôm nay)", "/hom-nay", "đã dùng gì hôm nay", { kb: { ...SO_SAO, ...HN_C1, "GET cho-duyet": CHO_DUYET_Y5() } }),
    M("bm-trang (máy con mất mạng)", "/hom-nay", "Lấy mã mở máy", { kb: MAT_MANG_C1 }),
    M("bm-trang (nhắc về lại nhà cũ · #966)", "/hom-nay", "Còn 5 ngày để về lại «Nhà Mẹ Hoa»", { kb: { "GET moi/rut-lai": { rutLai: { kieu: "mang_theo", tenNhaCu: "Nhà Mẹ Hoa", soBe: 1, soMay: 1, hetLuc: luc(-6000), conNgay: 5 } } } }),
    M("bm-trang (bảng khoá máy · bé thứ 2)", "/hom-nay", "Thôi, để con chơi tiếp", { truoc: async () => { await di("/hom-nay"); await doi("Khoá mọi máy");
      // bé thứ 2 trong dải avatar (lượt chữ dài đổi tên ⇒ chọn theo vị trí)
      await nhanChuot(await viTriYen(`() => document.querySelectorAll('[role="tab"]')[1]`));
      await doi("Khoá mọi máy"); await sleep(600); await bam("Khoá mọi máy"); } }),
    M("bm-ma-offline", "/may/m1/ma-offline", "kết thúc phiên của con", { kb: MAT_MANG_C1 }),
    M("bm-canh-bao (Grow bị tắt)", "/canh-bao/a5", "Ba Mẹ tắt đấy, bỏ qua", { kb: CANH_MAY }),
    M("bm-canh-bao (mất liên lạc > 1 ngày)", "/canh-bao/a6", "Thường do", { kb: CANH_MAY }),
    M("bm-canh-bao (con xin mở trang)", "/canh-bao/a7", "Ba Mẹ nên biết", { kb: CANH_MAY }),
    // #325 khớp bàn bm-con-xin (them-a4nqjrmp@v13, them-1ypcydle@v5, them-3wp5ty1o@v4): Bảo Anh xin thêm YouTube + xin vay 20 sao, «Đã trả lời hôm nay» game.vn
    M("bm-con-xin (đang xin phép)", "/yeu-cau?con=c1", "Trừ sao", { kb: { ...SO_SAO, "GET cho-duyet": { ...CHO_DUYET_Y5(), yeuCau: [...CHO_DUYET_Y5().yeuCau.filter((y) => y.id === "y5"), YC_VAY] },
      "GET con/c1/hom-nay": { ...HN_C1["GET con/c1/hom-nay"], biChan: [{ luc: luc(140), ten: "game.vn", may: "Laptop của Bảo Anh", ly: "chua_cho", yeuCau: null, phut: null }] } } }),
    M("bm-yeu-cau-xong (vay · đang nợ)", `/yeu-cau/xong?kieu=vay&ten=${encodeURIComponent(KEN)}&con=c1&phut=20&grant=v4&no=40&sao=-40&phutCon=0&noTruoc=20&may=Laptop`, "Nợ cũ 20"),
    M("bm-may (theo Con)", "/may?con=c1", "Ghép thêm máy"),
    M("bm-may-chi-tiet (bảo vệ chưa đủ)", "/may/m2", "Tài khoản của Con vẫn là quản trị"),
    // #1138: máy ghép từ iPhone ⇒ nhãn «iPhone» (không «iPhone / iPad»), icon điện thoại
    M("bm-may-chi-tiet (iPhone · #1138)", "/may/m2", "iPhone · ", { kb: (() => {   // máy m2 đã bảo vệ (thẻ hero có nhãn nền máy), tên ghép từ iPhone
      const m2 = { ...coBan["GET may/m1/tuan-thu"], id: "m2", ten: "iPhone của Bảo Anh", nen: "ios", phienBan: null };
      return { "GET tuan-thu": { ds: coBan["GET tuan-thu"].ds.map((x) => (x.id === "m2" ? { ...m2, suKien: undefined } : x)) }, "GET may/m2/tuan-thu": m2 };
    })() }),
    // #1360: iPhone xin quyền kiểu cá nhân (Apple ID người lớn) ⇒ «Con tự gỡ được khoá» + nút xem cách chuyển; màn sửa hiện cách chuyển
    ...(() => {
      const TU_GO = { ma: "appleIdTreEm", ten: "Con tự gỡ được khoá", cach: "Máy của con đang dùng Apple ID người lớn nên con tự gỡ được khoá: xoá AiiGrow hoặc tắt quyền chỉ bằng Face ID / mật mã máy. Cách chuyển sang Apple ID trẻ em: (1) Trên iPhone của Ba Mẹ: Cài đặt › Gia đình › Thêm thành viên › Tạo tài khoản trẻ em." };
      const m2 = { ...coBan["GET may/m2/tuan-thu"], ten: "iPhone của Bảo Anh", baoVe: "mot_phan", baoVeCau: "Con tự gỡ được khoá — máy của con chưa dùng Apple ID trẻ em trong Chia sẻ trong gia đình.", baoVeThieu: [TU_GO], trangThai: "tuan_thu" };
      const kb = { "GET tuan-thu": { ds: coBan["GET tuan-thu"].ds.map((x) => (x.id === "m2" ? { ...m2, suKien: undefined } : x)) }, "GET may/m2/tuan-thu": m2 };
      return [M("bm-may-chi-tiet (iPhone con tự gỡ được · #1360)", "/may/m2", "Xem cách chuyển sang Apple ID trẻ em", { kb }),
        M("bm-may-sua (iPhone · Apple ID trẻ em · #1360)", "/may/m2/sua", "Tạo tài khoản trẻ em", { kb }),
        // #1360 mở lại: màn sửa nói rõ máy Apple ID người lớn thì con tự gỡ được khoá + từng bước chuyển (không còn «Ba Mẹ xác nhận bằng Apple ID của Ba Mẹ»)
        M("bm-may-sua (iPhone · Apple ID người lớn · #1360)", "/may/m2/sua", "Apple ID người lớn nên con tự gỡ được khoá", { kb }),
        M("bm-may-sua (iPhone · bước chuyển Apple ID · #1360)", "/may/m2/sua", "Đăng nhập Apple ID trẻ em trên máy của con", { kb }),
        // máy chủ trả kèm «chonApp» ⇒ tiêu đề chung «Cầm … lên, làm theo 4 bước» (3 bước chuyển + chọn app), không gom vào «Chuyển sang Apple ID trẻ em»
        M("bm-may-sua (iPhone · Apple ID người lớn + chọn app · #1360)", "/may/m2/sua", "lên, làm theo 4 bước", { kb: { ...kb, "GET may/m2/tuan-thu": { ...m2, baoVeThieu: [TU_GO,
          { ma: "chonApp", ten: "Ba Mẹ chưa chọn app trên máy của con", cach: "iPhone/iPad chỉ cho chọn app ngay trên máy của con: mở AiiGrow trên máy đó › chọn app «Tính phút» và «Không tính phút»." }] } } })];
    })(),
    M("bm-an-toan-may", "/may/m1", "Đổi tên máy"),
    M("bm-an-toan-may (#861 quản trị trống mật khẩu)", "/may/m1", "Sign-in options", { kb: { "GET may/m1/tuan-thu": { ...coBan["GET may/m1/tuan-thu"], quanTriTrong: ["Administrator", "Bố Minh"] } } }),
    // #858: lệnh gỡ chờ máy đang tắt ⇒ «Chờ máy bật để gỡ (gửi lúc hh:mm)» + Huỷ gỡ + Xoá hẳn; máy đã cài lại thành dòng mới ⇒ chỉ đường sang dòng mới
    M("bm-may-dang-go (chờ máy bật · #858)", "/may/m1", "Huỷ gỡ", { kb: { "GET may/m1/tuan-thu": { ...coBan["GET may/m1/tuan-thu"], dangGo: { lenhId: "l1", tu: luc(90) }, lienLacCuoi: luc(60 * 24 * 9), choMayBat: true, coTheXoaHan: false } } }),
    M("bm-may-dang-go (đã cài lại · #858)", "/may/m1", "đã được cài lại thành", { kb: { "GET may/m1/tuan-thu": { ...coBan["GET may/m1/tuan-thu"], dangGo: { lenhId: "l1", tu: luc(90) }, lienLacCuoi: luc(60 * 24 * 2), coTheXoaHan: true, banMoi: { id: "m3", ten: "Laptop của Bill" } } } }),
    M("bm-may (chờ máy bật để gỡ · #858)", "/may", "Chờ máy bật để gỡ", { kb: { "GET tuan-thu": { ...coBan["GET tuan-thu"], ds: [{ ...coBan["GET tuan-thu"].ds[0], dangGo: { lenhId: "l1", tu: luc(90) }, lienLacCuoi: luc(60 * 24 * 9), choMayBat: true, coTheXoaHan: false }, ...coBan["GET tuan-thu"].ds.slice(1)] } } }),
    // PR #253 nối app (lib/noi-1411): khoá riêng máy (bm-may-con/03), xoá hồ sơ Con (bm-gio-ho-so/07), «Trao luôn» (bm-sao-qua/03), hộp thư (bm-cai-dat/13)
    M("bm-may (khoá riêng · bảng 03)", "/may/m1", "Máy khác · không đổi gì", { truoc: async () => { await di("/may/m1"); await doi("Khoá máy này"); await bam("Khoá máy này"); } }),
    M("bm-may (đang khoá riêng)", "/may/m1", "Mở khoá Laptop", { kb: CON_KHOA_M1 }),
    // #267 một máy nhiều Con (thiết kế chốt 15/11: bm2-may-ds, bm2-may-m1, them-okpa735o, them-1016dwpz, them-tmezw761, them-sll7clha, bm1-may-chon-loai)
    M("bm-may (máy chung)", "/may", "Đang dùng: ", { kb: MAY_CHUNG }),   // lượt chữ dài đổi tên bé ⇒ chờ theo đầu chữ, không theo «Bill»
    M("bm-may-m1 (máy chung)", "/may/m4", "Máy này ai dùng?", { kb: MAY_CHUNG }),
    M("bm-may (khoá theo máy · tmezw761)", "/may/m4", "Máy khác · không đổi gì", { kb: MAY_CHUNG, truoc: async () => { await di("/may/m4"); await doi("Khoá máy này"); await bam("Khoá máy này"); } }),
    // #1284: màn máy không còn «Khoá mọi máy của <bé>» (khoá theo bé ở Hôm nay — ca «bm-trang (bảng khoá máy)»)
    M("bm-may-con (Máy này ai dùng?)", "/may/m4/ai-dung", "2 bé = máy dùng chung", { kb: MAY_CHUNG }),
    M("bm-may-con (iPad một bé)", "/may/m2/ai-dung", "Không thêm được", { kb: MAY_CHUNG }),
    M("bm-may-chi-tiet (Máy cả nhà)", "/may/m4/chi-tiet", "Sao của từng bé", { kb: MAY_CHUNG }),
    M("bm-may-them (2 bé · chon-loai)", "/may/them?con=c1", "Máy dùng chung · 2 bé", { truoc: async () => { await di("/may/them?con=c1"); await doi("Thêm con");
      await nhanChuot(await viTriYen(`() => document.querySelectorAll('[role="checkbox"]')[1]`)); } }),
    // #325 bm-may-con: đổi tên (them-tw6apkag máy bảo vệ · them-4e4o5c72 máy chưa bảo vệ), gỡ (them-v4ovqk42), sửa (them-slv33bgc), đổi người (them-jjrfg2hs)
    M("bm-may-doi-ten (Máy cả nhà · tw6apkag)", "/may/m4/doi-ten", "Ba Mẹ sẽ thấy máy thế này", { kb: MAY_CHUNG }),
    M("bm-may-doi-ten (iPad · 4e4o5c72)", "/may/m2/doi-ten", "Lưu tên máy", { kb: MAY_CHUNG }),
    M("bm-may-go (Máy cả nhà · v4ovqk42)", "/may/m4", "Mật khẩu đăng nhập AiiGrow của tài khoản 0912 *** 678", { kb: MAY_CHUNG, truoc: async () => { await di("/may/m4"); await doi("Gỡ máy"); await bam("Gỡ máy"); await doi("Gỡ từ xa"); await bam("Gỡ từ xa"); } }),
    // #967: một nút «Gỡ máy» ⇒ hỏi cách gỡ (từ xa / tại máy), mỗi cách một câu giải thích
    M("bm-may-chon-go (#967)", "/may/m1", "dùng được cả khi máy mất mạng", { truoc: async () => { await di("/may/m1"); await doi("Gỡ máy"); await bam("Gỡ máy"); } }),
    M("bm-may-go (iPad · 18q14mik)", "/may/m2", "Mật khẩu đăng nhập AiiGrow của tài khoản", { kb: MAY_CHUNG, truoc: async () => { await di("/may/m2"); await doi("Gỡ máy"); await bam("Gỡ máy"); await doi("Gỡ từ xa"); await bam("Gỡ từ xa"); } }),
    // #896: xác nhận gỡ máy theo cách tài khoản đăng nhập — quên mật khẩu ⇒ nhận mã ngay trong bảng; tài khoản Google ⇒ xác nhận bằng Google
    M("bm-may-go (quên mật khẩu · nhận mã · #896)", "/may/m2", "Đã gửi mã 6 số tới 0912 *** 678", { kb: { ...MAY_CHUNG, "POST xac-nhan/gui-ma": { guiDen: "0912 *** 678", kenh: "sdt" } },
      truoc: async () => { await di("/may/m2"); await doi("Gỡ máy"); await bam("Gỡ máy"); await doi("Gỡ từ xa"); await bam("Gỡ từ xa"); await doi("Quên mật khẩu? Nhận mã qua số điện thoại"); await bam("Quên mật khẩu? Nhận mã qua số điện thoại"); } }),
    M("bm-may-go (tài khoản Google · #896)", "/may/m2", "đăng nhập bằng Google. Đăng nhập lại Google để xác nhận là Ba Mẹ", { kb: { ...MAY_CHUNG,
      "GET toi": { baMe: { ...coBan["GET toi"].baMe, dinhDanh: "lan@gmail.com", coMatKhau: false, xacNhan: { matKhau: false, google: true, facebook: false, ma: null, den: "l***@gmail.com" } } } },
      truoc: async () => { await di("/may/m2"); await doi("Gỡ máy"); await bam("Gỡ máy"); await doi("Gỡ từ xa"); await bam("Gỡ từ xa"); } }),
    M("bm-may-sua (iPad · slv33bgc)", "/may/m2/sua", "Đã làm xong, kiểm tra lại", { kb: MAY_CHUNG }),
    M("bm-may-doi-nguoi (jjrfg2hs)", "/may/m4/chi-tiet", "Phút của bé trước dừng ngay", { kb: MAY_CHUNG, truoc: async () => { await di("/may/m4/chi-tiet"); await doi("Đổi người"); await bam("Đổi người"); } }),
    M("bm-may-ghep (máy chung 2 bé)", "/thiet-lap/ghep?con=c1&conDs=c1,c2&nguon=them", "Ghép máy chung · 2 bé"),
    M("bm-may-moi (máy chung đã ghép)", "/thiet-lap/da-ghep?con=c1&may=m4&nguon=them", "Luật đi theo bé đang dùng", { kb: MAY_CHUNG }),
    M("bm-trang (bảng khoá máy · bỏ chọn iPad)", "/hom-nay", "Khoá máy tới", { truoc: async () => { await di("/hom-nay"); await doi("Khoá mọi máy"); await bam("Khoá mọi máy");
      await doi("Khoá bao lâu?"); // bamChon định nghĩa sau khối cổng ⇒ bấm trực tiếp bằng viTriYen + nhanChuot
      await nhanChuot(await viTriYen(`() => document.querySelector('[role="checkbox"][aria-label^="Khoá iPad"]')`)); } }), // lượt chữ dài: «Khoá iPad Air 11 inch…»
    M("bm-ho-so-xoa", "/ho-so/c1/xoa", "Xoá rồi không lấy lại được."),
    // #965: «Xoá hồ sơ X» mở bảng hỏi lại «Xoá hẳn hồ sơ X?» (mất gì) — «Xoá hẳn» mới gửi xoá
    M("bm-ho-so-xoa (bảng hỏi lại · #965)", "/ho-so/c1/xoa", "Xoá hẳn hồ sơ", { truoc: async () => { await di("/ho-so/c1/xoa"); await doi("Giữ lại"); await bamXoaHs(); } }),
    M("bm-ho-so-xoa (bé cuối còn máy)", "/ho-so/c1/xoa", "Xem các máy", { kb: XOA_CON_MAY, truoc: async () => { await di("/ho-so/c1/xoa"); await doi("Giữ lại"); await bamXoaHs(); await doi("Xoá hẳn hồ sơ"); await bam("Xoá hẳn"); } }),
    M("bm-ho-so-xoa (đã xoá · máy dùng chung)", "/ho-so/c1/xoa", "thành máy dùng chung — gắn", { truoc: async () => { await di("/ho-so/c1/xoa"); await doi("Giữ lại"); await bamXoaHs(); await doi("Xoá hẳn hồ sơ"); await bam("Xoá hẳn"); } }),
    M("bm-qua-mua (#1047 tắt ⇒ Quà của <Con>)", "/vi/qua-mua?ma=aiicafe_20k&con=c1", "Quà Ba Mẹ đã điền", { kb: QUA_KHO }),
    M("admin-ho-tro", "/admin-ho-tro", "Đang chờ"),
    M("admin-ho-tro (của tôi)", "/admin-ho-tro", "AiiGrow đã cộng giúp", { truoc: async () => { await di("/admin-ho-tro"); await doi("Của tôi"); await bam("Của tôi"); } }),
    M("bm-ho-so-con", "/ho-so/c1", "Cài đặt của"),
    M("bm-ho-so-gio-choi", "/ho-so/c1/gio-choi", "Chơi liền bao lâu thì nghỉ?"),
    M("bm-ho-so-sua", "/ho-so/sua?id=c1", "Lưu"),
    M("bm-ho-so-pin (z2fyhohj)", "/ho-so/c1/pin", "Lưu PIN mới", { kb: { "GET con/c1/pin": { coPin: true, pin: "2581", pinDatLuc: luc(60 * 24 * 11), ten: "Bảo Anh" } } }),
    M("bm-ho-so-con (liên kết AiiRob)", "/ho-so/c1", "Liên kết AiiRob"),
    // #1136: công tắc «Hỏi con về nhiệm vụ khi mở máy» trong «Cài đặt của X» (mặc định tắt)
    M("bm-ho-so-con (hỏi nhiệm vụ khi mở máy · #1136)", "/ho-so/c1", "Hỏi con về nhiệm vụ khi mở máy"),
    M("bm-man-hinh", "/man-hinh/c1", "Theo app"),
    M("bm-man-hinh (cả tuần)", "/man-hinh/c1", "Tổng thời gian mở app và trang web cả tuần", { truoc: async () => { await di("/man-hinh/c1"); await doi("Cả tuần"); await bam("Cả tuần"); } }),
    M("bm-man-hinh (trống)", "/man-hinh/c1", "Hôm nay con chưa dùng app nào", { kb: { "GET con/c1/man-hinh": { ten: KEN, lui: 0, dau: "2026-10-19", cuoi: "2026-10-25", homNay: "2026-10-23", tongGiay: 0, tbNgayGiay: 0, tuanTruocGiay: 0, tatCa: 0, theoNgay: [], theoMuc: [], ds: [] } } }),
    M("bm-yeu-cau (danh sách)", "/yeu-cau?con=c2", "Cho vay 15 sao"),
    M("bm-yeu-cau-web", "/yeu-cau/y5", "đang xin phép", { kb: { "GET cho-duyet": CHO_DUYET_Y5() } }),
    M("bm-xin-vay (máy cũ them_gio)", "/yeu-cau/y2", "Con xin vay sao"),
    M("bm-yeu-cau-xong", "/yeu-cau/xong?kieu=vay&ten=Bill&con=c2&phut=15&grant=g-moi", "vay 15 sao"),
    M("bm-canh-bao", "/canh-bao", "Grow gợi ý"),
    M("bm-canh-bao-may", "/canh-bao/a1", "Đã nói chuyện · mở khoá trò chơi"),
    M("bm-tin-khen", "/loi-khen/c1", "Khen"),
    // Duyệt (bm-duyet — L9)
    M("bm-cho-duyet", "/cho-duyet", "Duyệt cả 2 · +20 sao"),   // #1162: l3 nghi trùng không vào «Duyệt cả»
    M("bm-cho-duyet (nghi trùng · #1162)", "/cho-duyet", "Giống ảnh đã nộp trước — xem trước khi duyệt"),
    M("bm-cho-duyet (trống)", "/cho-duyet", "Chờ duyệt", { kb: { "GET cho-duyet": { nhiemVu: [], yeuCau: [], phieu: [] }, "GET luat": { ...coBan["GET luat"], chuaXep: [] }, "GET tuan-thu": { ds: [] } } }),
    M("bm-duyet-loat", "/duyet?con=c1", "Duyệt cả 2 ·"),
    M("bm-duyet-loat (nghi trùng · #1162)", "/duyet?con=c1", "Cần xem kỹ · 1"),
    M("bm-duyet-nv", "/duyet/l1", "Khen con một câu"),
    M("bm-lam-lai", "/duyet/lam-lai?id=l1", "làm lại"),
    M("bm-duyet-xong", "/duyet-xong?luot=l1&con=c1&ten=Ken&diem=10&nv=R%E1%BB%ADa%20ch%C3%A9n&khen=Gi%E1%BB%8Fi%20l%E1%BA%AFm!", "Hoàn tác"),
    // Nhiệm vụ, sao, quà (L9, L10)
    M("bm-nhiem-vu", "/diem-qua", "Việc mỗi ngày"),
    M("bm-giao-nv", "/giao-nv", "làm xong được sao"),
    M("bm-giao-nv (mục Giúp Ba Mẹ)", "/giao-nv?con=c2", "Nấu cơm bằng nồi cơm điện", { truoc: async () => { await di("/giao-nv?con=c2"); await doi("🏠 Giúp Ba Mẹ"); await bam("🏠 Giúp Ba Mẹ"); } }),
    M("bm-giao-nv-tu-dat", "/giao-nv/tu-dat?con=c1", "Thêm việc"),
    M("bm-giao-nv-sua", "/giao-nv/sua?id=t0", "Dọn phòng"),
    // #325 bm-viec-duyet (bàn 17/11): đúng CA của từng màn bàn
    M("bm-nhiem-vu (nợ · quà chờ trao · e91jg28j)", "/diem-qua?phan=qua", "Quà chờ trao", { kb: { ...SO_SAO, "GET cho-duyet": { ...coBan["GET cho-duyet"],
      phieu: [{ id: "ph2", child_id: "c1", ten: "Chọn món bữa tối", loai: "dac_quyen", diem: 50, ten_con: KEN, created_at: luc(60 * 26) }] } } }),
    M("bm-nhiem-vu (trống · đang nợ vẫn hiện ví)", "/diem-qua", "Ví sao ›", { kb: { ...SO_SAO, "GET nhiem-vu": { ds: [] }, "GET cho-duyet": { ...coBan["GET cho-duyet"], nhiemVu: [] } } }),
    M("bm-nhiem-vu (trống · e44cwmvu)", "/diem-qua", "còn trống", { kb: { "GET nhiem-vu": { ds: [] }, "GET cho-duyet": { ...coBan["GET cho-duyet"], nhiemVu: [] } } }),
    // #495: «Ba Mẹ tự thêm» không còn là bảng trượt của /giao-nv (bỏ ?tuThem) — thành màn /giao-nv/tu-dat, nút «Thêm việc»
    M("bm-giao-nv (bảng tự thêm · 6pjz1stu)", "/giao-nv/tu-dat?con=c1", "Thêm việc"),
    M("bm-giao-nv-sua (bảng xoá · 4axhvgpl)", "/giao-nv/sua?id=t0", "Giữ lại", { truoc: async () => { await di("/giao-nv/sua?id=t0"); await doi("Xoá việc này"); await bam("Xoá việc này"); } }),
    M("bm-duyet-nv (2 ảnh · qwuifjry)", "/duyet/l1", "Vuốt xem 2 ảnh", { kb: { "GET luot/l1/bang-chung": { ds: [{ id: "e0", mime: "image/png", loai: "anh", base64: PNG, chupLuc: luc(48) },
      { id: "e1", mime: "image/png", loai: "anh", base64: PNG, chupLuc: luc(13) }] } } }),
    M("bm-duyet-nv (ghi âm · d40e3495)", "/duyet/l2", "Nghe nhanh x2", { kb: { "GET luot/l2": { id: "l2", child_id: "c1", ten_con: KEN, ten: "Đọc sách 20 phút", diem_md: 10, trang_thai: "cho_duyet",
      nop_luc: luc(35), ghi_chu: "Hôm nay con đọc hết chương 3 rồi ạ!", nghi_trung: false }, "GET luot/l2/bang-chung": { ds: [{ id: "e2", mime: "audio/mp4", loai: "ghi_am", base64: "AAAA", chupLuc: luc(35) }] } } }),
    // #1164: việc đã duyệt ⇒ «Xoá ảnh» (hỏi lại) · ảnh đã xoá (Ba Mẹ xoá / máy chủ tự xoá sau 60 ngày) ⇒ thẻ «Ảnh đã xoá»
    M("bm-duyet-nv (đã duyệt · hỏi xoá ảnh #1164)", "/duyet/l1", "Giữ lại", { kb: { "GET luot/l1": { ...coBan["GET luot/l1"], trang_thai: "duoc_duyet" } },
      truoc: async () => { await di("/duyet/l1"); await doi("Xoá ảnh"); await bam("Xoá ảnh"); } }),
    M("bm-duyet-nv (ảnh đã xoá #1164)", "/duyet/l1", "Ảnh đã xoá", { kb: { "GET luot/l1": { ...coBan["GET luot/l1"], trang_thai: "duoc_duyet", anh_xoa_luc: luc(1) },
      "GET luot/l1/bang-chung": { ds: [] } } }),
    M("bm-lam-lai (bảng trên bằng chứng · nxclxlit)", "/duyet/l1", "Nói nhẹ nhàng để con vui vẻ làm lại", { truoc: async () => { await di("/duyet/l1"); await doi("Nhờ con làm lại"); await bam("Nhờ con làm lại"); } }),
    M("bm-lam-lai (bảng ghi âm · l0saosnz)", "/duyet/l2", "Thôi, quay lại nghe ghi âm", { kb: { "GET luot/l2": { id: "l2", child_id: "c1", ten_con: KEN, ten: "Đọc sách 20 phút", diem_md: 10,
      trang_thai: "cho_duyet", nop_luc: luc(35), ghi_chu: null, nghi_trung: false }, "GET luot/l2/bang-chung": { ds: [{ id: "e2", mime: "audio/mp4", loai: "ghi_am", base64: "AAAA", chupLuc: luc(35) }] } },
      truoc: async () => { await di("/duyet/l2"); await doi("Nhờ con làm lại"); await bam("Nhờ con làm lại"); } }),
    M("bm-lam-lai (đã nhắn · 4u3doee9)", `/duyet/lam-lai?id=l2&gui=${encodeURIComponent("Con đọc to hơn một chút nhé!")}&luc=${encodeURIComponent(luc(1))}`, "Lời nhắn đã tới máy con", { kb: {
      "GET luot/l2": { id: "l2", child_id: "c1", ten_con: KEN, ten: "Đọc sách 20 phút", diem_md: 10, trang_thai: "cho_duyet", nop_luc: luc(35), ghi_chu: null, nghi_trung: false },
      "GET luot/l2/bang-chung": { ds: [{ id: "e2", mime: "audio/mp4", loai: "ghi_am", base64: "AAAA", chupLuc: luc(35) }] } } }),
    M("bm-duyet-xong (trả nợ · 493dqo4i)", `/duyet-xong?luot=l1&con=c1&ten=${encodeURIComponent(KEN)}&diem=10&nv=${encodeURIComponent("Dọn phòng")}&khen=${encodeURIComponent("Giỏi lắm con!")}&saoTruoc=-15&noTruoc=15`, "đã trả nợ trước", { kb: { "GET con/c1/vi": { ...coBan["GET con/c1/vi"], sao: -5, no: 5, soDu: 0 },
      "GET cho-duyet": { ...coBan["GET cho-duyet"], nhiemVu: coBan["GET cho-duyet"].nhiemVu.filter((x) => x.nhom === "doc_sach") } } }),
    M("bm-duyet-xong (cả loạt hết nợ · zj9gmh7t)", `/duyet-xong?loat=1&con=c1&ten=${encodeURIComponent(KEN)}&sao=20&khen=${encodeURIComponent("Giỏi lắm con!")}&saoTruoc=-15&noTruoc=15&ds=${encodeURIComponent(JSON.stringify([{ t: "Dọn phòng", s: 10 }, { t: "Đọc sách 20 phút", s: 10 }]))}`, "và đã hết nợ!", { kb: { "GET con/c1/vi": { ...coBan["GET con/c1/vi"], sao: 5, no: 0, soDu: 5 } } }),
    M("bm-duyet-loat (trống · oypre8gc)", "/duyet?con=c1", "Duyệt hết rồi!", { kb: { "GET cho-duyet": { ...coBan["GET cho-duyet"], nhiemVu: [] }, "GET con/c1": { ...coBan["GET con/c1"] } } }),
    M("bm-vi", "/vi/c1", "Tuần này: vay"),
    M("bm-vi (điều chỉnh)", "/vi/c1", "Điều chỉnh sao của", { truoc: async () => { await di("/vi/c1"); await doi("± Điều chỉnh"); await bam("± Điều chỉnh"); } }),
    M("bm-qua", "/vi/qua", "Quà Ba Mẹ đã điền"),
    M("bm-qua (chưa có quà)", "/vi/qua", "quà", { kb: { "GET qua": { ds: [] } } }),
    M("bm-qua-sua", "/vi/qua-sua?id=q2", "Đi xem phim cuối tuần"),
    M("bm-quy", "/quy", "Quà Ba Mẹ đã điền"),
    // #325 bm-sao-qua (bàn 17/11): đúng CA của từng màn bàn
    M("bm-qua (xin vay đổi quà · 473f52w6)", "/vi/qua?con=c1", "Quà Ba Mẹ đã điền", { kb: { ...SO_SAO, "GET cho-duyet": { ...coBan["GET cho-duyet"], yeuCau: [{ ...YC_VAY, phut: 50, muc_dich: "qua", gia_tri: "q1" }] } } }),
    M("bm-qua (Ba Mẹ tự điền · f0fnp733)", "/vi/qua?con=c1&tab=nha", "Quà Ba Mẹ đã điền"),
    M("bm-qua (Lego cũ ở Quà nhà · #1047)", "/vi/qua?con=c1", "Bộ Lego", { kb: QUA_KHO }),
    M("bm-qua-thu-vien (dlul0jlr)", "/vi/qua-thu-vien?con=c1", "Tự đặt quà nhà"),
    M("bm-qua-sua (bảng xoá · t49meex8)", "/vi/qua-sua?id=q2", "Giữ lại", { truoc: async () => { await di("/vi/qua-sua?id=q2"); await doi("Xoá quà này"); await bam("Xoá quà này"); } }),
    M("bm-trao-qua (5otw85h4)", "/diem-qua?phan=qua", "Từ chối & hoàn sao", { kb: { ...SO_SAO, "GET cho-duyet": { ...coBan["GET cho-duyet"],
      phieu: [{ id: "ph2", child_id: "c1", ten: "Chọn món bữa tối", loai: "dac_quyen", diem: 50, ten_con: KEN, created_at: luc(30) }] } },
      truoc: async () => { await di("/diem-qua?phan=qua"); await doi("Trao quà"); await bam("Trao quà"); } }),
    M("bm-bao-cao", "/bao-cao", "Phút từng app trong tuần này"),   // #727: chú thích dưới «Dùng nhiều nhất» (#1064: «7 ngày qua» ⇒ tuần đang chọn)
    // #325 bm-bao-cao-ngay (bàn 17/11): đúng CA của từng màn bàn
    M("bm-bao-cao (con thứ hai · w04gcohs)", "/bao-cao?con=c2", "Dùng nhiều nhất", { kb: { "GET con/c2/bao-cao": { ...coBan["GET con/c1/bao-cao"], ten: BILL,
      tuanNay: { ...coBan["GET con/c1/bao-cao"].tuanNay, saoKiem: 250, saoVay: 0, lanVay: 0, saoTieu: 230, saoTieuChoi: 230, saoTraNo: 0, xinVay: { so: 0, cho: 0 } } } } }),
    M("bm-da-dung (c95l1cwc)", "/da-dung/c1", "Con xin hôm nay", { kb: { "GET con/c1/hom-nay": { ten: KEN, ngay: "2026-11-03", choi: { daDung: 42, tongPhut: 60, conPhut: 18, daChoi: 42, gioiHanNgay: 60, conNgay: 18 },
      hoc: { phut: 50, khung: null }, khongTinhPhut: { phut: 50 },
      dung: [{ luc: luc(25), ten: "Roblox", muc: "roblox", kieu: "app", may: "Laptop của Bảo Anh", nen: "windows", mayId: "m1", phut: 39, tinhGio: true, dangMo: true, matMang: false },
        { luc: luc(47), ten: "Máy ảnh", muc: "camera", kieu: "app", may: "iPad của Bảo Anh", nen: "ios", mayId: "m2", phut: 3, tinhGio: true, dangMo: false, matMang: false },
        { luc: luc(99), ten: "Từ điển", muc: "tu-dien", kieu: "app", may: "Laptop của Bảo Anh", nen: "windows", mayId: "m1", phut: 10, tinhGio: false, dangMo: false, matMang: false },
        { luc: luc(142), ten: "Học với AiiRob", muc: "aiirob", kieu: "app", may: "Laptop của Bảo Anh", nen: "windows", mayId: "m1", phut: 40, tinhGio: false, dangMo: false, matMang: false }],
      biChan: [{ luc: luc(7), ten: "YouTube", may: null, ly: "dang_xin", yeuCau: "y5", phut: 30 }, { luc: luc(107), ten: "game.vn", may: "Laptop", ly: "chua_cho", yeuCau: null, phut: null }] } } }),
    // #623: app chưa xếp nhóm (vd UWP applicationframehost) — ví không trừ ⇒ «Chưa xếp 6′», không «−N sao»
    M("bm-da-dung (chưa xếp · #623)", "/da-dung/c1", "Chưa xếp 6′", { kb: { "GET con/c1/hom-nay": { ten: KEN, ngay: "2026-11-03", choi: { daDung: 0, tongPhut: 60, conPhut: 10, daChoi: 0, gioiHanNgay: 60, conNgay: 60 },
      hoc: { phut: 0, khung: null }, khongTinhPhut: { phut: 0 },
      dung: [{ luc: luc(25), ten: "Chưa rõ tên", muc: "applicationframehost.exe", kieu: "app", may: "Laptop của Bảo Anh", nen: "windows", mayId: "m1", phut: 6, tinhGio: false, chuaXep: true, dangMo: false, matMang: false }],
      biChan: [] } } }),
    // #705: chơi đủ 60 rồi Ba Mẹ cho vay 20 sao ⇒ giới hạn hôm nay 80 (máy chủ đã cộng), còn 20 — đúng số máy Con, không «Còn 0»
    M("bm-da-dung (cho vay · #705)", "/da-dung/c1", "Còn 20 phút hôm nay", { kb: { "GET con/c1/hom-nay": { ten: KEN, ngay: "2026-11-18",
      choi: { daDung: 60, tongPhut: 80, conPhut: 20, daChoi: 60, gioiHanNgay: 80, conNgay: 20 }, hoc: { phut: 0, khung: null }, khongTinhPhut: { phut: 0 },
      dung: [{ luc: luc(70), ten: "Roblox", muc: "roblox", kieu: "app", may: "Laptop của Bảo Anh", nen: "windows", mayId: "m1", phut: 60, tinhGio: true, dangMo: true, matMang: false }],
      biChan: [] } } }),
    M("bm-nhat-ky (r3dsl3py)", "/nhat-ky", "7 ngày qua", { kb: SO_SAO }),
    // App & web (bm-ung-dung — thiết kế chốt 15/11, #262 / #258)
    M("bm-app-web", "/chan", "Danh sách của"),
    M("bm-app-web (mở hết)", "/chan", "nên chưa cần danh sách", { kb: { "GET con/c1/danh-sach": dsCon("c1", KEN, { cheDo: "mo_het", cheDoChan: "mo_het", tenCheDo: "Mở hết", tamNghi: true }) } }),
    M("bm-ung-dung", "/ung-dung?con=c1", "Thêm app cho"),
    // đúng ca bàn them-g7g1cel5: không có lời xin app đang chờ, không có lời xin app đã bỏ qua
    M("bm-ung-dung (như bàn)", "/ung-dung?con=c1", "Thêm app cho", { kb: { "GET con/c1/danh-sach": dsCon("c1", KEN, { dangXin: [] }),
      "GET yeu-cau/bo-qua?con=c1": { ds: coBan["GET yeu-cau/bo-qua"].ds.filter((x) => x.kieu === "web") } } }),
    M("bm-ung-dung-app", "/ung-dung/app?con=c1&ten=Roblox", "Roblox có trừ sao không?"),
    M("bm-ung-dung-them (gợi ý 4 nhóm · #1155)", "/ung-dung/them?con=c1", "Liên lạc học tập"),
    M("bm-ung-dung-them (chưa ghép máy · #508)", "/ung-dung/them?con=c1", "Ghép máy để thấy app của", { kb: { "GET con/c1": { ...conCt("c1", KEN), may: [] } } }),
    // đúng ca bàn them-vw103x88: đã gõ «Minecraft», chạm ＋ dòng Minecraft ⇒ hiện «Minecraft có trừ sao không?»
    M("bm-ung-dung-them (đã chọn)", "/ung-dung/them?con=c1", "Minecraft có trừ sao không?", { truoc: async () => { await di("/ung-dung/them?con=c1"); await doi("Thêm app cho");
      await go("Tìm app", "Minecraft"); await doi("Kết quả cho"); await nhanChuot(await viTriYen(`() => document.querySelector('[role="checkbox"]')`)); } }),
    M("bm-web", "/web/c1", "Thêm trang web cho"),
    // #1394: trang .edu / .edu.vn và app học máy chủ tự xếp «Không trừ sao» ⇒ nhãn nhỏ «Tự động · …» ở hàng
    M("bm-web (trang học tự động · #1394)", "/web/c1", "Tự động · trang học", { kb: { "GET con/c1/danh-sach": dsCon("c1", KEN, { web: { tinhPhut: [hangDs("youtube.com", "web", "tinh_phut", ["youtube.com"], 18)],
      khongTinhPhut: [hangDs("edu.vn", "web", "khong_tinh_phut", ["edu.vn"], 12, { theoCaNha: true, tuDong: "trang_hoc" }), hangDs("khanacademy.org", "web", "khong_tinh_phut", ["khanacademy.org"], 25)] } }) } }),
    M("bm-ung-dung (app học tự động · #1394)", "/ung-dung?con=c1", "Tự động · app học", { kb: { "GET con/c1/danh-sach": dsCon("c1", KEN, { app: { tinhPhut: [hangDs("Roblox", "app", "tinh_phut", ["roblox.exe"], 39)],
      khongTinhPhut: [hangDs("Khan Academy", "app", "khong_tinh_phut", ["org.khanacademy.android"], 25, { theoCaNha: true, tuDong: "app_hoc" })] } }) } }),
    // đúng ca bàn bm2-web: con đang xin mở một trang web (tiktok.com)
    M("bm-web (con xin web)", "/web/c1", "chưa có trong danh sách được mở", { kb: { "GET con/c1/danh-sach": dsCon("c1", KEN, { dangXin: [{ ...XIN_YT, id: "y6", loai: "mo_web", kieu: "web", muc: "tiktok.com", ten: "tiktok.com" }] }) } }),
    M("bm-web (luôn mở theo hệ thống · #752)", "/web/c1", "Luôn mở theo hệ thống", { kb: { "GET con/c1/web": { ...coBan["GET con/c1/web"], heThong: ["classroom.google.com", "teams.microsoft.com", "zoom.us"] } } }),
    M("bm-web-trang", "/web/trang?con=c1&ten=youtube.com", "youtube.com có trừ sao không?"),
    M("bm-web-them", "/web/them?con=c1", "Thêm web cho"),
    // đúng ca bàn them-yzl99l3y: đã gõ «tiktok.com», chạm ＋ dòng tiktok.com
    M("bm-web-them (đã chọn)", "/web/them?con=c1", "tiktok.com có trừ sao không?", { truoc: async () => { await di("/web/them?con=c1"); await doi("Thêm web cho");
      await go("Địa chỉ trang web", "tiktok.com"); await doi("Kết quả cho"); await nhanChuot(await viTriYen(`() => document.querySelector('[role="checkbox"]')`)); } }),
    M("bm-bo-qua", "/bo-qua?con=c1", "Lời xin đã bỏ qua"),
    M("bm-yeu-cau-web-moi", "/yeu-cau-web/y5", "đang xin phép", { kb: { "GET cho-duyet": CHO_DUYET_Y5() } }),
    // #1018: lời xin TỆP HTML trên máy — tên tệp, đường dẫn đầy đủ (giải mã), «Cho mở tệp này» / «Không cho»
    M("bm-yeu-cau-trang-tai", "/yeu-cau-web/y10", "Cho cài app từ trang này", { kb: { "GET cho-duyet": CHO_DUYET_CAI() } }),
    M("bm-yeu-cau-tep", "/yeu-cau-web/y9", "Cho mở tệp này", { kb: { "GET cho-duyet": CHO_DUYET_TEP() } }),
    M("bm-yeu-cau-tep (đường dẫn)", "/yeu-cau-web/y9", "C:/Users/Bao Anh/Downloads/gemini-code-1.html", { kb: { "GET cho-duyet": CHO_DUYET_TEP() } }),
    M("bm-cho-duyet (xin mở tệp)", "/cho-duyet", "Xin mở tệp gemini-code-1.html", { kb: { "GET cho-duyet": CHO_DUYET_TEP() } }),
    M("bm-yeu-cau-xong (tệp)", `/yeu-cau/xong?kieu=tep&ten=${encodeURIComponent(KEN)}&con=c1&muc=gemini-code-1.html&ma=y9&may=Laptop`, "Đã cho mở tệp"),
    M("bm-web (tệp trên máy)", "/web/c1", "Tệp trên máy", { kb: { "GET con/c1/danh-sach": dsCon("c1", KEN, { dangXin: [{ ...XIN_YT, id: "y9", loai: "mo_tep", kieu: "tep", muc: TEP_URL, ten: "gemini-code-1.html" }],
      tep: [{ url: "file:///C:/Users/Bao%20Anh/Downloads/phan-so.html", ten: "phan-so.html", duong: "C:/Users/Bao Anh/Downloads/phan-so.html", sha256: "a".repeat(64), luc: luc(60) }] }) } }),
    M("bm-yeu-cau-web-bo-qua", `/yeu-cau-web/bo-qua?id=y5&ten=YouTube&con=${encodeURIComponent(KEN)}&may=Laptop&den=${encodeURIComponent(new Date(Date.now() + 3_600_000).toISOString())}`, "Đã bỏ qua YouTube"),
    M("bm-yeu-cau-xong (đã thêm)", `/yeu-cau/xong?kieu=mo&ten=${encodeURIComponent(KEN)}&con=c1&muc=YouTube&phut=1&may=Laptop`, "Đổi sang Không trừ sao"),
    M("bm-ung-dung-may", "/ung-dung/m1", "Mọi app trên máy"),
    M("bm-ung-dung-may (app mới · #1526)", "/ung-dung/m1?loc=moi", "2 app mới trên", { kb: { "GET may/m1/ung-dung": dsAppMoiThu() } }),
    M("bm-ung-dung-may (hết app mới · #1526)", "/ung-dung/m1?loc=moi", "Không còn app mới nào chờ xếp"),
    M("bm-ung-dung-may (chưa có danh sách)", "/ung-dung/m1", "Máy chưa gửi danh sách ứng dụng", { kb: { "GET may/m1/ung-dung": { ...coBan["GET may/m1/ung-dung"], capNhatLuc: null, ds: [] } } }),
    // Cả nhà, cài đặt (bm-cai-dat — L6)
    // #325 bm-ca-nha (14 màn) + bm-cai-dat (13 màn): dữ liệu như bàn (BAN_CA_NHA), đúng trạng thái màn bàn
    M("cn h60stad7", "/cai-dat", "Người lớn trông con", { kb: BAN_CA_NHA }),
    // #1324: màn bàn là lúc ĐANG gõ «Khang» (chưa có bé Khang — BAN_CA_NHA có c4 Khang cho màn sau) ⇒ bỏ c4, không hiện «Đã có bé tên này»
    M("cn 9ozp26pq", "/ho-so/them", "Tên gọi ở nhà", { kb: { ...BAN_CA_NHA, "GET gia-dinh": { ...BAN_CA_NHA["GET gia-dinh"], con: BAN_CA_NHA["GET gia-dinh"].con.filter((x) => x.id !== "c4") } }, truoc: async () => { await di("/ho-so/them"); await doi("Tên gọi ở nhà"); await go("Tên gọi ở nhà", "Khang");
      await nhanChuot(await viTriYen(`() => document.querySelector('[role="radio"][aria-label="Màu 4"]')`)); await go("Đặt PIN 4 số", "38"); await sleep(300); } }),
    M("cn fi17hb99", "/ho-so/c4/tiep", "Còn 6 bước nữa nhé", { kb: { ...BAN_CA_NHA, "GET con/c4": { ...conCt("c4", "Khang"), avatar: "mau-3", coPin: true } } }),
    M("cn 5hzkl6p5", "/moi-nguoi-nha", "làm được gì?", { kb: BAN_CA_NHA, truoc: async () => { await di("/moi-nguoi-nha"); await doi("làm được gì?");
      await go("Số điện thoại người được mời", "0909876543"); await sleep(300); } }),
    M("cn hfd2drjy", "/moi-nguoi-nha", "Đã mời 0909 876 543!", { kb: BAN_CA_NHA, truoc: async () => { await di("/moi-nguoi-nha"); await doi("làm được gì?");
      await go("Số điện thoại người được mời", "0909876543"); await sleep(200); await bam("Gửi lời mời cho 0909 876 543"); } }),
    M("cn 7vmoufz3", "/thanh-vien?id=p3", "Bà Hoa trong nhà", { kb: BAN_CA_NHA }),
    M("cn xnbiksmr", "/thanh-vien?id=p3", "Giữ lại", { kb: BAN_CA_NHA, truoc: async () => { await di("/thanh-vien?id=p3"); await doi("Bà Hoa trong nhà"); await sleep(300); await bam("Mời Bà Hoa rời nhà"); } }),
    M("cn ncmuuqav", "/tai-khoan", "Không trông 4 con nữa", { kb: BAN_CA_NHA_KHACH }),
    M("cn o4k6oei0", "/doi-mat-khau", "Lưu mật khẩu mới", { truoc: async () => { await di("/doi-mat-khau"); await doi("Lưu mật khẩu mới"); await go("Mật khẩu đang dùng", "matkhau1"); await sleep(200); } }),
    M("cn liz6hzww", "/tai-khoan", "Muốn vào lại thì nhờ người trong nhà mời", { kb: BAN_CA_NHA_KHACH, truoc: async () => { await di("/tai-khoan"); await doi("Không trông 4 con nữa"); await sleep(300); await bam("Rời nhà"); } }),
    M("cn 4vj35r7c", "/tai-khoan", "Giữ lại", { kb: BAN_CA_NHA_KHACH, truoc: async () => { await di("/tai-khoan"); await doi("Xoá hẳn, không lấy lại được"); await sleep(300); await bam("Xoá tài khoản"); } }),
    M("cn 2ru3t5iw", "/thong-bao/cai-dat", "Con đổi sao lấy quà", { kb: BAN_CA_NHA }),   // #1283: bỏ mục «Giờ yên lặng»
    M("cn zxu4yvp3", "/hoi-aiigrow", "Ba Mẹ hay hỏi", { kb: BAN_CA_NHA }),
    M("cn dmdjjhh1", "/ho-tro", "làm sao vậy?", { kb: { ...BAN_CA_NHA, "GET ho-tro": BAN_HO_TRO } }),
    M("cd 0uobhmvh", "/moi-nguoi-nha", "làm được gì?", { kb: BAN_CA_NHA, truoc: async () => { await di("/moi-nguoi-nha"); await doi("làm được gì?");
      await go("Số điện thoại người được mời", "0909876543"); await sleep(300); } }),
    // #1409: bỏ màn B3 «Mời <tên> · chưa có AiiGrow» (them-mflye65x) — gửi link chỉ còn ở «Đã mời»
    M("cd admin-ho-tro", "/admin-ho-tro", "Đang chờ"),
    M("bm-cai-dat", "/cai-dat", "Người lớn trông con"),
    M("bm-cai-dat (ghép thêm máy · #791)", "/cai-dat", "Lấy mã 6 số hoặc link cho máy mới"),
    M("bm-cai-dat (ghép thêm máy khi chưa có máy · #1139)", "/cai-dat", "Lấy mã 6 số hoặc link cho máy mới", { kb: { "GET tuan-thu": { ds: [] } } }),
    M("bm-cai-dat (xoá tài khoản)", "/tai-khoan", "Xoá hẳn, không lấy lại được", { kb: { "GET thanh-vien": TV_MOT_MINH, "GET tuan-thu": { ds: [] } }, truoc: moXoaTk }),
    M("bm-cai-dat (xoá: còn máy)", "/tai-khoan", "Xem các máy", { kb: { "GET thanh-vien": TV_MOT_MINH }, truoc: moXoaTk }),
    M("bm-cai-dat (xoá: còn thành viên)", "/tai-khoan", "Xem người lớn trong nhà", { truoc: moXoaTk }),
    M("bm-ho-tro", "/ho-tro", "đã cộng 10 phút"),
    M("thanh-vien", "/thanh-vien", "Ông ngoại"),
    M("thanh-vien (trông giúp)", "/thanh-vien?id=p2", "Ba Huy trong nhà", { kb: { "GET toi": { baMe: { ...coBan["GET toi"].baMe, id: "p3", quyen: "trong_giup", laChuNha: false, vai: "xem" } },
      "GET thanh-vien": { ...coBan["GET thanh-vien"], ds: coBan["GET thanh-vien"].ds.map((x) => ({ ...x, laToi: x.id === "p3" })), toi: { id: "p3", quyen: "trong_giup", vai: "xem", laChuNha: false } } } }),
    M("thanh-vien (mời người nhà)", "/moi-nguoi-nha", "làm được gì?"),
    M("thanh-vien (đã mời)", "/moi-nguoi-nha", "Đã mời 0909 876 543!", { truoc: async () => { await di("/moi-nguoi-nha"); await doi("làm được gì?"); await go("Số điện thoại người được mời", "0909876543");
      await sleep(200); await bam("Gửi lời mời cho 0909 876 543"); } }),
    M("thanh-vien (người lớn)", "/thanh-vien", "Mời Ba Huy rời nhà", { truoc: async () => { await di("/thanh-vien"); await doi("Ba Huy"); await bam("Ba Huy"); } }),
    M("moi (chưa có link)", "/moi", "Được người nhà mời?", { token: null }),
    M("moi (tạo tài khoản)", "/moi?ma=ABCD2345", "Vào nhà cùng Mẹ Lan", { token: null }),
    M("moi (đã đăng nhập)", "/moi?ma=ABCD2345", "Không nhận, ở lại nhà của tôi"),
    M("moi-vao (bỏ nhà cũ còn máy · #877)", "/moi/vao?ma=ABCD2345", "Còn máy đã ghép", { truoc: async () => { await di("/moi/vao?ma=ABCD2345"); await doi("Bỏ nhà cũ"); await bam("Bỏ nhà cũ"); } }),
    // #928: chọn «Mang các bé theo» ⇒ «Vào nhà cùng …» ⇒ bảng cảnh báo nguyên văn; «Bỏ nhà cũ» (không máy) ⇒ bảng xác nhận xoá
    M("moi-vao (cảnh báo mang các bé theo · #928)", "/moi/vao?ma=ABCD2345", "sẽ thấy và quản lý được 1 bé", { truoc: async () => { await di("/moi/vao?ma=ABCD2345");
      await doi("Mang các bé theo"); await bam("Mang các bé theo"); await sleep(200); await bam("Vào nhà cùng Mẹ Lan"); } }),
    M("moi-vao (xác nhận bỏ nhà cũ · #928)", "/moi/vao?ma=ABCD2345", "sẽ bị xoá", { kb: { "GET moi/nha-cu": { soBe: 1, soMay: 0, soNguoiLon: 1, laNguoiLonDuyNhat: true, laChu: true, tenBe: ["Ken"], tenNha: "Nhà Mẹ Hoa" } },
      truoc: async () => { await di("/moi/vao?ma=ABCD2345"); await doi("Bỏ nhà cũ"); await bam("Bỏ nhà cũ"); await sleep(200); await bam("Vào nhà cùng Mẹ Lan"); } }),
    M("bm-cai-dat (về lại nhà cũ · #928)", "/cai-dat", "Đổi ý? Về lại nhà cũ", { kb: { "GET moi/rut-lai": { rutLai: { kieu: "mang_theo", tenNhaCu: "Nhà Mẹ Hoa", soBe: 1, soMay: 1, hetLuc: luc(-6000), conNgay: 5 } } } }),
    M("moi-vao (nhà cũ còn người lớn · #877)", "/moi/vao?ma=ABCD2345", "Bạn chỉ rời nhà cũ", { kb: { "GET moi/nha-cu": { soBe: 2, soMay: 1, soNguoiLon: 2, laNguoiLonDuyNhat: false, laChu: true, tenBe: ["Ken", "Bill"], tenNha: "Nhà Mẹ Hoa" } } }),
    M("moi (mã hết hạn)", "/moi?ma=ABCD2345", "Lời mời đã hết hạn", { token: null, kb: { "GET moi/ABCD2345": { status: 410, body: { error: "ma_moi_het_han", message: "Mã mời đã quá 72 giờ — xin người mời mã mới" } } } }),
    M("moi (link không đúng · #876)", "/moi?ma=ABCD2345", "Link mời không đúng", { token: null, kb: { "GET moi/ABCD2345": { status: 404, body: { error: "ma_moi_sai", message: "Link mời không đúng" } } } }),
    M("moi (đã huỷ · #876)", "/moi?ma=ABCD2345", "Lời mời đã bị huỷ", { token: null, kb: { "GET moi/ABCD2345": { status: 410, body: { error: "ma_moi_da_huy", message: "Lời mời này đã bị huỷ" } } } }),
    M("moi (đã dùng · #876)", "/moi?ma=ABCD2345", "Đăng nhập để vào nhà", { token: null, kb: { "GET moi/ABCD2345": { status: 409, body: { error: "ma_moi_da_dung", message: "Lời mời này đã được nhận" } } } }),
    M("moi-vao (link hết hạn · #876)", "/moi/vao?ma=ABCD2345", "Nhờ người mời bấm «Gửi lại»", { kb: { "GET moi/ABCD2345": { status: 410, body: { error: "ma_moi_het_han", message: "Lời mời đã quá 72 giờ" } } } }),
    M("moi-vao", "/moi/vao?ma=ABCD2345", "Mẹ Lan"),
    // #876: banner nổi «<Người mời> mời bạn vào nhà …» trên màn chính khi có lời mời chờ gửi tới SĐT / email của mình
    M("hom-nay (banner lời mời · #876)", "/hom-nay", "mời bạn vào nhà Nhà Mẹ Lan trên AiiGrow", { kb: { "GET moi/cho-toi": { ds: [{ id: "m1", tenGiaDinh: "Nhà Mẹ Lan", nguoiMoi: "Mẹ Lan", quyen: "ba_me", tenQuyen: "Ba Mẹ", tenGoi: "", tenCon: ["An"], het: "2026-12-01T00:00:00.000Z", moiLuc: "2026-11-28T00:00:00.000Z" }] } } }),
    // bm-duoc-moi đúng ca bàn: them-ux0c23p4 (có Google / Facebook), them-0zrwe8yz đã điền, them-pacl0mle đã gõ 4 số
    // bm1-moi v14: người được mời CHƯA có nhà riêng, quyền Trông giúp (ô thứ 3 «Khoá máy khi cần»)
    M("moi-vao (chưa có nhà · bm1-moi)", "/moi/vao?ma=ABCD2345", "Không phải tôi", { kb: { "GET gia-dinh": { ten: "Nhà", quyVoucher: 0, choDuyet: 0, canhBao: 0, con: [] },
      "GET moi/nha-cu": { soBe: 0, soMay: 0, soNguoiLon: 1, laNguoiLonDuyNhat: true, laChu: true, tenBe: [], tenNha: "Nhà Mẹ Hoa" },
      "GET moi/ABCD2345": { ...coBan["GET moi/ABCD2345"], quyen: "trong_giup", tenQuyen: "Chỉ trông con" } } }),
    M("moi (được mời · them-ux0c23p4)", "/moi?ma=ABCD2345", "Vào nhà cùng Mẹ Lan", { token: null, kb: { "GET cau-hinh-dang-nhap": { google: true, facebook: true },
      "GET moi/ABCD2345": { ...coBan["GET moi/ABCD2345"], tenCon: ["An", "Minh", "Nam", "Khoa"] } } }),
    M("moi-dang-ky (đã điền · them-0zrwe8yz)", "/dang-ky?moi=ABCD2345&tenNha=M%E1%BA%B9%20Lan", "Đã khớp", { token: null, truoc: async () => {
      await di("/dang-ky?moi=ABCD2345&tenNha=M%E1%BA%B9%20Lan", null); await doi("Vào nhà cùng Mẹ Lan");
      await go("Số điện thoại", "0987654321"); await go("Mật khẩu", "matkhau123"); await go("Nhập lại mật khẩu", "matkhau123"); } }),
    M("moi-otp (đang gõ · them-pacl0mle)", "/otp", "Xác thực, vào nhà Mẹ Lan", { token: null, kb: { "POST otp": { guiDen: "0987654321", ma: "482017" } }, truoc: async () => {
      await di("/dang-ky?moi=ABCD2345&tenNha=M%E1%BA%B9%20Lan", null); await doi("Vào nhà cùng Mẹ Lan");
      await go("Số điện thoại", "0987654321"); await go("Mật khẩu", "matkhau123"); await go("Nhập lại mật khẩu", "matkhau123"); await sleep(200);
      await bam("Nhận mã xác thực"); await doi("Nhập mã xác thực"); await go("Mã xác thực 6 số", "4820"); } }),
    M("thong-bao", "/thong-bao", "vừa nộp 3 nhiệm vụ"),
    // #1463: kế hoạch của con
    M("ke-hoach (chờ duyệt · #1463)", "/ke-hoach/kh1", "Duyệt 4 việc · tối đa 45 sao", { kb: { "GET ke-hoach/kh1": { keHoach: keHoach() } } }),
    M("ke-hoach (con đã sửa · #1463)", "/ke-hoach/kh1", "Mới thêm: Đi bơi", { kb: { "GET ke-hoach/kh1": { keHoach: KH_BAN_2 } } }),
    M("ke-hoach (bỏ một việc · #1463)", "/ke-hoach/kh1", "Duyệt 3 việc · tối đa 35 sao", { kb: { "GET ke-hoach/kh1": { keHoach: keHoach() } }, truoc: async () => {
      await di("/ke-hoach/kh1"); await doi("Nhờ con sửa"); await nhanChuot(await viTriYen(`() => document.querySelector('[aria-label="Bỏ việc Vẽ một bức tranh"]')`)); } }),
    M("ke-hoach (nhờ con sửa · #1463)", "/ke-hoach/kh1", "Việc nào cần sửa?", { kb: { "GET ke-hoach/kh1": { keHoach: keHoach() } }, truoc: async () => {
      await di("/ke-hoach/kh1"); await doi("Nhờ con sửa"); await sleep(300); await bam("Nhờ con sửa"); } }),
    M("ke-hoach (chờ con sửa · #1463)", "/ke-hoach/kh1", "Việc cần sửa", { kb: { "GET ke-hoach/kh1": { keHoach: keHoach({ trangThai: "can_sua", loiNhan: "Tưới cây một lần là đủ con nhé", nguoiXuLy: "Mẹ Lan",
      viec: VIEC_KH.map((v) => ({ ...v, canSua: v.id === "v4" })) }) } } }),
    M("ke-hoach (đã duyệt · #1463)", "/ke-hoach/kh1", "Con làm đủ 7 lần thì được 35 sao.", { kb: { "GET ke-hoach/kh1": { keHoach: { ...KH_DANG_LAM, trangThai: "da_duyet", batDauSau: 2, conNgay: 9 } } } }),
    M("ke-hoach (theo dõi · #1463)", "/ke-hoach/kh1", "xong 4/7 lần", { kb: { "GET ke-hoach/kh1": { keHoach: KH_CO_BAI } } }),
    M("ke-hoach (mất mạng · #1463)", "/ke-hoach/kh1", "Đang chờ mạng", { matMang: true }),
    M("tab-nhiem-vu (kế hoạch của con · #1463)", "/diem-qua?con=c1", "Tuần này", { kb: { "GET ke-hoach": { ds: [keHoach(), { ...KH_CO_BAI, id: "kh2" }] } } }),
    M("bm-trang (kế hoạch chờ duyệt · #1463)", "/hom-nay", "Xem và duyệt", { kb: { "GET can-de-y": cdyKh([mucKh(keHoach())]) } }),
    M("thong-bao (kế hoạch chờ duyệt · #1463)", "/thong-bao", "gửi kế hoạch tuần 28/12–03/01", { kb: { "GET thong-bao": { ...coBan["GET thong-bao"], canDeY: [mucKh(keHoach())], soChuong: 1 } } }),
    M("thong-bao (trống)", "/thong-bao", "Chưa có gì mới", { kb: { "GET thong-bao": { ds: [], chuaDoc: 0, caiDat: { yenLang: { bat: false, tu: "22:00", den: "06:30" }, tat: [] } } } }),
    M("thong-bao (mất mạng)", "/thong-bao", "Đang chờ mạng", { matMang: true }),
    M("thong-bao/cai-dat", "/thong-bao/cai-dat", "Con đổi sao lấy quà"),   // #1283: bỏ mục «Giờ yên lặng» và bảng chọn giờ
  ];
  // PHA_MAN=<biểu thức chính quy>: chỉ chạy các màn khớp tên (soát nhanh khi sửa)
  if (process.env.PHA_MAN) dsMan.splice(0, dsMan.length, ...dsMan.filter((m) => new RegExp(process.env.PHA_MAN).test(m.ten)));
  // PHA_DUONG=<biểu thức>: lọc theo đường dẫn màn (pha-theo-diff.mjs suy từ file route đổi); khi có cả PHA_MAN thì PHA_DUONG thu hẹp thêm
  if (process.env.PHA_DUONG) dsMan.splice(0, dsMan.length, ...dsMan.filter((m) => new RegExp(process.env.PHA_DUONG).test(m.duong)));
  dsMan.splice(0, dsMan.length, ...shard(dsMan));
  console.log(`(${dsMan.length} màn${process.env.PHA_SHARD ? ` · shard ${process.env.PHA_SHARD}` : ""}${process.env.PHA_MAN || process.env.PHA_DUONG ? " · có lọc" : ""})`);
  // Lượt CHỮ DÀI (Thanh 25/10 «chữ dài bị hỏng nút»): cùng các màn, dữ liệu giả đổi sang tên con 30 ký tự, tên máy 40 ký tự,
  // tên miền 60 ký tự — luật NUT-TRAN (giao-dien.mjs) bắt chữ ló khỏi nút / cắt nửa dòng / nút tràn thẻ. PHA_CHU_DAI=0: bỏ lượt này.
  const dung = (x, n) => { if ([...x].length !== n) throw new Error(`chữ dài «${x}» phải đúng ${n} ký tự`); return x; };
  const TEN_DAI = dung("Nguyễn Hoàng Bảo Ngọc Minh Thư", 30), TEN_DAI2 = dung("Trần Lê Minh Khang Gia Bảo Huy", 30);
  // tên miền 60 ký tự, nhiều nhãn (bẻ dòng được ở dấu chấm / gạch nối)
  const mien = (goc) => { const duoi = ".thu-vien-hoc-tap.truc-tuyen-cho-tre-em.edu.vn", dau = goc.replace(/\./g, "-");
    return dung((dau + "-hoc-tap-online-mien-phi").slice(0, 60 - duoi.length).replace(/-$/, "x") + duoi, 60); };
  const MAY_DAI = { "Laptop của Bảo Anh · Windows 11": dung("Laptop của bé Bảo Anh · Win 11 Home 24H2", 40),
    "Laptop của Bảo Anh": dung("Laptop học tập phòng ngủ của Bảo Anh Pro", 40),
    "iPad của Bảo Anh": dung("iPad Air 11 inch M2 màu xanh của Bảo Anh", 40),
    "Laptop của Bill": dung("Laptop chơi game phòng khách của Bill 07", 40), "Laptop-BILL": dung("LAPTOP-PHONG-KHACH-CUA-BILL-2026-MAY-SO2", 40) };
  const MIEN = ["facebook.com", "khanacademy.org", "youtube.com", "gamevui.vn", "tiktok.com", "roblox.com", "minecraft.net"];
  // tên máy → dấu giữ chỗ trước (tên máy dài có chữ «Bill», không để bước đổi tên con chèn vào), rồi tên miền, tên con, cuối cùng trả tên máy
  const doiChu = (t) => { const ds = Object.entries(MAY_DAI); ds.forEach(([a], i) => { t = t.split(a).join(`\u0000${i}\u0000`); });
    for (const d of MIEN) t = t.split(d).join(mien(d));
    t = t.split(KEN).join(TEN_DAI).split(BILL).join(TEN_DAI2);
    return t.replace(/\u0000(\d+)\u0000/g, (_, i) => ds[+i][1]); };
  const daiHoa = (v) => typeof v === "string" ? doiChu(v) : typeof v === "function" ? (...a) => daiHoa(v(...a)) : Array.isArray(v) ? v.map(daiHoa)
    : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, daiHoa(x)])) : v;
  let chuDai = false;
  const vao = async (m) => {
    kb = { ...coBan, ...(m.kb ?? {}) };
    if (chuDai) kb = daiHoa(kb);
    matMang = !!m.matMang;
    if (m.truoc) await m.truoc(); else await di(m.duong, m.token === undefined ? "tok-thu" : m.token);
    const ok = await doi(m.cho, process.env.PHA_CHI_IN ? 3000 : 8000);
    matMang = false;
    // PHA_CHI_IN=1: chỉ in chữ trên màn (soát dữ liệu giả / chữ chờ khi sửa), không đo
    if (process.env.PHA_CHI_IN) { console.log(`    [${ok ? "thấy" : "CHƯA THẤY"} «${m.cho}»] ${m.duong}: ${(await chu())?.replace(/\s+/g, " ").slice(0, 1500)}`); return false; }
    if (ok) return true;
    console.log(`    KHÔNG TẢI: chưa thấy «${m.cho}» ở ${m.duong}: ${(await chu())?.replace(/\s+/g, " ").slice(0, process.env.PHA_IN ? 4000 : 160)}`);
    return false;
  };
  // PHA_CHI_DAI=1: chỉ chạy lượt chữ dài (soát nhanh khi sửa)
  // PHA_RONG=390: chỉ đo một khổ (soát nhanh khi sửa); cổng thật đo đủ 320 / 390 / 390 giãn
  const cheDo = process.env.PHA_RONG ? [[Number(process.env.PHA_RONG), !!process.env.PHA_GIAN]] : undefined;
  let tong = process.env.PHA_CHI_DAI === "1" ? 0 : await chayCong({ goi, js, sleep, dsMan, vao, canh: canhMan, ...(cheDo ? { cheDo } : {}) });
  if (process.env.PHA_CHU_DAI !== "0" || process.env.PHA_CHI_DAI === "1") {
    chuDai = true;
    console.log(`\n# LƯỢT CHỮ DÀI — tên con «${TEN_DAI}» (${[...TEN_DAI].length}), máy «${MAY_DAI["Laptop của Bảo Anh · Windows 11"]}» (40), miền «${mien("youtube.com")}» (${mien("youtube.com").length})`);
    // chỉ đo ở 320px (khổ hẹp nhất — chữ dài vỡ ở đây trước) để cổng không chậm gấp đôi
    tong += await chayCong({ goi, js, sleep, dsMan, vao, canh: canhMan, hau: "-dai", cheDo: [[320, false]] });
  }
  ws.close(); giet(); may.close();
  await sleep(500);
  for (const h of [hoSo, ...hoCu]) { try { rmSync(h, { recursive: true, force: true }); } catch { /* Chrome còn giữ tệp */ } }
  thoat(tong);
}

// ---------------------------------------------------------------- kịch bản luồng chính
let sai = 0;
const kq = [];
const xetCho = async (dk, ten) => { { const st = alsDoi.getStore(); if (st && st.doi !== doiHT) return; }   // việc dở đã bị watchdog bỏ: không ghi kết quả nữa
  kq.push([dk, ten]); console.log(`${dk ? "đạt" : "SAI"} ${ten}`); if (!dk) { sai++; const n = kq.length;
  const viec = (async () => {   // goiTho: không chờ chupDo của chính mình
    const man = (await goiTho("Runtime.evaluate", { expression: `document.body.innerText`, returnByValue: true }))?.result?.value ?? "";
    console.log("    màn: " + man.replace(/\s+/g, " ").slice(0, 400));
    if (process.env.PHA_CHUP) { const a = await goiTho("Page.captureScreenshot", { format: "png" }); if (a?.data) (await import("node:fs")).writeFileSync(`${process.env.PHA_CHUP}/sai-${n}.png`, Buffer.from(a.data, "base64")); }
  })().catch(() => {});
  const p = Promise.race([viec, sleep(8000)]).then(() => { if (chupDo === p) chupDo = null; });
  chupDo = p; await p; } };
// Kịch bản gọi xet() kiểu bắn-và-quên có chủ đích (lúc SAI, ghi màn/chụp ảnh chạy nền; goi() chờ chupDo). xetCho không bao giờ reject.
const xet = (dk, ten) => { void xetCho(dk, ten); };
// PHA_KB=<biểu thức chính quy>: chỉ chạy các kịch bản luồng khớp tên (soát nhanh khi sửa)
const LOC_KB = process.env.PHA_KB ? new RegExp(process.env.PHA_KB) : null;   // biểu thức sai ⇒ dừng ngay từ đầu, rõ lý do
// PHA_SHARD=i/n: kịch bản thứ k (sau lọc PHA_KB) chạy ở phần k % n + 1
const SHARD_KB = (() => { const m = /^(\d+)\/(\d+)$/.exec(process.env.PHA_SHARD ?? ""); shard([]); return m ? { i: +m[1], n: +m[2] } : null; })();
let dem = 0;
const kichBan = async (ten, fn) => { if (LOC_KB && !LOC_KB.test(ten)) return; if (SHARD_KB && (dem++ % SHARD_KB.n) !== SHARD_KB.i - 1) return; console.log(`\n# ${ten}`); kb = { ...coBan }; matMang = false; nhatKy.length = 0;
  try { if ((await canh(ten, fn)) === TREO) sai++; } catch (e) { await xetCho(false, `${ten}: lỗi ${e}`); } };

/** Bấm phần tử theo bộ chọn CSS (công tắc không có chữ). */
const bamChon = async (chon) => {
  // phần tử THẤY ĐƯỢC cuối cùng (màn cũ còn trong ngăn xếp điều hướng có thể giữ bản ẩn 0×0)
  const r = await viTriYen(`() => [...document.querySelectorAll(${JSON.stringify(chon)})].filter((e) => e.getBoundingClientRect().width > 0).pop()`);
  if (!r) return false;
  await nhanChuot(r);
  return true;
};
/** Chờ một lời gọi API khớp `dk` xuất hiện trong nhật ký (thay cho sleep cố định — máy tải nặng thì lời gọi đến muộn). */
const choGoi = async (dk, ms = 6000) => { for (let t = 0; t < ms; t += 100) { if (nhatKy.some((x) => dk(x))) return true; await sleep(100); } return false; };
const coChon = async (chon, ms = 6000) => { for (let t = 0; t < ms; t += 250) { if (await js(`!!document.querySelector(${JSON.stringify(chon)})`)) return true; await sleep(250); } return false; };

// ---- khối A (fork A): kịch bản luồng nhóm A theo thiết kế chốt 05/11 (cần bamChon / choGoi / coChon định nghĩa TRƯỚC khối này)
const HOM_NAY_TAI = "Khoá mọi máy";     // thẻ đầu Trang chủ «Hôm nay» (#421: số sao + một nút «Khoá máy» rộng hết thẻ)

await kichBan("Đăng ký bằng số điện thoại → mã 6 số → vào bước 1 thiết lập (tên con)", async () => {
  await dangKyToiOtp();
  xet(await doi("Nhập mã xác thực"), "sang màn nhập mã");
  xet(nhatKy.some((x) => x.d === "otp" && x.body?.dinhDanh === "0912345678" && x.body?.mucDich === "dang_ky"), "gửi đúng số điện thoại");
  xet(await doi("Bản thử: mã là 482017"), "chế độ thử hiện mã");
  await go("Mã xác thực 6 số", "482017");
  await bam("Xác thực số điện thoại");
  xet(await doi("Tên gọi ở nhà"), "đăng ký xong vào bước tên con");
  xet(nhatKy.some((x) => x.d === "dang-ky" && x.body?.ma === "482017" && x.body?.dinhDanh === "0912345678" && x.body?.matKhau === "aiigrow26"), "gửi mã + số + mật khẩu");
});

// #1125: Splash ⇒ chạm sang Welcome; Tạo tài khoản ⇒ hai liên kết Điều khoản / Quyền riêng tư ⇒ «Đã hiểu» quay lại đúng Tạo tài khoản
await kichBan("Splash (them-9x9mlv6a): chạm ⇒ Welcome", async () => {
  await di("/splash", null);
  xet(await doi("AiiGrow"), "thấy Splash");
  await sleep(300);
  await bam("AiiGrow");
  xet(await doi("Mỗi việc nhỏ. Một bước lớn."), "chạm Splash ⇒ sang Welcome");
});

await kichBan("Tạo tài khoản ⇒ Điều khoản / Quyền riêng tư (them-yf8dduiy) ⇒ «Đã hiểu» quay lại", async () => {
  await di("/tao-tai-khoan", null);
  xet(await doi("Tiếp tục là đồng ý"), "Tạo tài khoản có dòng điều khoản");
  await bam("Điều khoản");
  xet(await doi("Ai dùng tài khoản"), "bấm «Điều khoản» ⇒ mở tab Điều khoản");
  await bam("Quyền riêng tư");
  xet(await doi("AiiGrow ghi lại gì"), "đổi sang tab Quyền riêng tư");
  await bam("Đã hiểu");
  await sleep(400);
  xet(await doi("Tạo tài khoản Ba Mẹ") && !(await chu()).includes("Câu chữ pháp lý chờ AiiLab duyệt"), "«Đã hiểu» ⇒ quay lại Tạo tài khoản");
  await bam("Quyền riêng tư");
  xet(await doi("AiiGrow ghi lại gì"), "bấm «Quyền riêng tư» ⇒ mở sẵn tab Quyền riêng tư");
  await bam("Đã hiểu");
  await sleep(400);
  xet(await doi("Chọn một cách, mất chưa tới 1 phút.") && !(await chu()).includes("Câu chữ pháp lý chờ AiiLab duyệt"), "«Đã hiểu» lần hai ⇒ quay lại Tạo tài khoản");
});

await kichBan("Duyệt nhiệm vụ: bằng chứng ⇒ «Duyệt · nhận 10 sao» kèm lời khen ⇒ màn +10 sao ⇒ Hoàn tác trừ lại", async () => {
  // ví đọc trước + sau khi duyệt: 145 → 155 (mock tĩnh trả cùng một số ⇒ «155 → 155»)
  kb["GET con/c1/vi"] = () => ({ ...coBan["GET con/c1/vi"], ...(nhatKy.some((x) => x.d === "luot/l1/duyet") ? { sao: 155, soDu: 155 } : { sao: 145, soDu: 145 }), no: 0 });
  await di("/duyet/l1");
  xet(await doi(`Duyệt · ${KEN} nhận 10 sao`), "nút duyệt nói rõ số sao");
  xet(await doi("Ảnh «Ảnh 1»"), "hiện nhãn ảnh bằng chứng");
  // ảnh decode bất đồng bộ — chờ có hạn tới khi naturalWidth đủ lớn (máy CI tải nặng thì đến muộn), không sleep cố định
  const anhCoThat = `[...document.images].some((i) => i.src.startsWith("data:image/png") && i.naturalWidth >= 640)`;
  let anhOk = false;
  for (let t = 0; t < 8000 && !anhOk; t += 250) { anhOk = await js(anhCoThat); if (!anhOk) await sleep(250); }
  xet(anhOk, "hiện ảnh bằng chứng cỡ thật");
  await bam("Ba Mẹ tự hào về con");
  await bam(`Duyệt · ${KEN} nhận 10 sao`);
  xet(await doi(`+10 sao cho ${KEN}!`), "màn đã duyệt");
  // ví trước → sau: hai viên «145» → «155 sao» (mũi tên là icon, không phải chữ) — đo nhanh, không ăn hết 8 giây của toast Hoàn tác
  xet(/145\s+155 sao/.test(await chu() ?? ""), "ví trước → sau đúng số sao");
  xet(nhatKy.some((x) => x.d === "luot/l1/duyet" && x.body?.diem === 10 && x.body?.loiKhen === "Ba Mẹ tự hào về con"), "gửi kèm lời khen đã chọn");
  xet(await doi("Hoàn tác"), "có nút Hoàn tác");
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "luot/l1/hoan-tac"), "Hoàn tác gọi máy chủ trừ lại sao");
  xet(await doi(`Duyệt · ${KEN} nhận 10 sao`), "Hoàn tác ⇒ về lại màn bằng chứng");
});

await kichBan("Nhờ làm lại: chọn vì sao + lời nhắn ⇒ Con chưa nhận sao, ví giữ nguyên", async () => {
  await di("/duyet/l1");
  await doi("Nhờ con làm lại");
  await bam("Nhờ con làm lại");
  xet(await doi(`Nhờ ${KEN} làm lại`), "mở bảng Nhờ làm lại trên màn bằng chứng (them-nxclxlit)");
  xet(await doi("Con chưa nhận sao. Nộp ảnh mới"), "nói rõ chưa cộng sao");
  await bam("Ảnh mờ, chụp lại");
  await bam(`Gửi lời nhắn cho ${KEN}`);
  xet(await choGoi((x) => x.d === "luot/l1/lam-lai" && x.body?.lyDo === "Ảnh mờ, chụp lại" && x.body?.loiNhan === "Con làm lại rồi chụp ảnh mới cho Ba Mẹ nhé!"), "gửi lam-lai kèm vì sao + lời nhắn");
  xet(!nhatKy.some((x) => x.d === "luot/l1/tu-choi" || x.d === "luot/l1/duyet"), "không từ chối, không duyệt");
  xet(await doi(`Đã nhắn ${KEN} làm lại`), "màn kết quả");
  xet(await doi("vẫn 155 sao"), "ví giữ nguyên số sao");
});

await kichBan("Không đúng việc ⇒ đóng hẳn (tu-choi, không bổ sung)", async () => {
  await di("/duyet/lam-lai?id=l3");
  await doi("Không đúng việc · không tính lần này");
  await bam("Không đúng việc · không tính lần này");
  xet(await choGoi((x) => x.d === "luot/l3/tu-choi" && x.body?.boSung === false), "gửi tu-choi boSung=false");
});

await kichBan("Lời xin thêm giờ của máy cũ (them_gio) = xin vay 15 sao: chọn số sao + lời nhắn ⇒ dong-y {soSao} ⇒ kết quả có Hoàn tác", async () => {
  await di("/yeu-cau/y2");
  xet(await doi("Bill xin Ba Mẹ cho vay 15 sao"), "tiêu đề lời xin vay");
  xet(await doi("sẽ nợ 15 sao"), "nói rõ vay xong sẽ nợ bao nhiêu");
  xet(await doi("Cho Bill vay 15 sao"), "mặc định đúng số sao con xin");
  await bam("30 sao");
  await bam("Nhớ làm nhiệm vụ trả nợ nhé");
  await bam("Cho Bill vay 30 sao");
  xet(await choGoi((x) => x.d === "yeu-cau/y2/dong-y" && x.body?.soSao === 30), "gửi dong-y soSao 30");
  xet(await choGoi((x) => x.d === "con/c2/loi-khen" && x.body?.noiDung === "Nhớ làm nhiệm vụ trả nợ nhé"), "gửi lời nhắn cho con");
  xet(await doi("Đã cho Bill vay 30 sao"), "màn kết quả");
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "vay/g2/hoan-tac"), "Hoàn tác gọi vay/:id/hoan-tac");
});

await kichBan("Lời xin ngoại lệ của máy cũ (ngoai_le 30 phút) = xin vay 30 sao, không còn chữ «ngoại lệ»", async () => {
  await di("/yeu-cau/y3");
  xet(await doi("Bill xin Ba Mẹ cho vay 30 sao"), "tiêu đề xin vay 30 sao");
  xet(!(await chu()).includes("ngoại lệ"), "không còn chữ «ngoại lệ»");
  await bam("15 sao");
  await bam("Cho Bill vay 15 sao");
  xet(await choGoi((x) => x.d === "yeu-cau/y3/dong-y" && x.body?.soSao === 15), "gửi dong-y soSao 15");
});

await kichBan("Mất mạng lúc mở Hôm nay ⇒ Rob chờ + nói rõ, có mạng lại tự tải", async () => {
  matMang = true;
  await di("/hom-nay");
  xet(await doi("Đang chờ mạng"), "màn chờ mạng, không màn trắng");
  matMang = false;
  xet(await doi(HOM_NAY_TAI, 9000), "có mạng lại tự tải (≤ 5 giây)");
});

await kichBan("Hết phiên (401) ⇒ về màn Chào", async () => {
  kb["GET gia-dinh"] = { status: 401, body: { error: "chua_dang_nhap", message: "Phiên đăng nhập đã hết" } };
  await di("/hom-nay");
  xet(await doi("Mỗi việc nhỏ. Một bước lớn."), "về màn Chào");
});

await kichBan("Tài khoản của bạn ⇒ Xoá tài khoản (thiết kế 14/11 bm-ca-nha/08, 11): máy chủ chặn khi còn người lớn / còn máy; người cuối ⇒ nói rõ hậu quả + mật khẩu ⇒ xoá ⇒ về màn Chào", async () => {
  await di("/cai-dat");
  xet(await doi("Người tạo nhà · tài khoản của bạn"), "tab Cả nhà có dòng «tài khoản của bạn» (#1066: «Người tạo nhà», không «Chủ nhà»)");
  xet(await doi("Tên, mật khẩu, đăng xuất, xoá tài khoản"), "#1066: «Cài đặt chung» có hàng «Tài khoản» rõ ràng");
  await bam("Tên, mật khẩu, đăng xuất, xoá tài khoản");
  xet(await doi("Xoá hẳn, không lấy lại được"), "hàng «Tài khoản» mở màn Tài khoản của bạn, dòng Xoá tài khoản nói rõ không lấy lại được");
  xet(await doi("Trên trình duyệt này") && !((await chu()) ?? "").includes("Trên điện thoại này"), "#1066: web ⇒ «Đăng xuất · Trên trình duyệt này»");
  await bam("Xoá tài khoản");
  xet(await choGoi((x) => x.d === "xoa-tai-khoan" && x.body?.kiemTra === true), "hỏi máy chủ trước (kiemTra)");
  xet(await doi("Chưa xoá được tài khoản người tạo nhà"), "còn người lớn khác ⇒ bảng hướng dẫn mời ra trước");
  xet(await doi("Gia đình còn Ba Huy"), "nêu tên người còn trong nhà");
  xet(await doi("Xem người lớn trong nhà"), "có nút về danh sách người lớn");
  xet(!nhatKy.some((x) => x.d === "xoa-tai-khoan" && x.body?.matKhau), "không gọi xoá");

  kb["GET thanh-vien"] = TV_MOT_MINH;
  await di("/tai-khoan");
  await doi("Xoá hẳn, không lấy lại được");
  await bam("Xoá tài khoản");
  xet(await doi("Gia đình còn 3 máy đã ghép"), "còn máy ⇒ bảo gỡ máy trước, nêu số máy");
  xet(await doi("Xem các máy"), "có nút sang danh sách máy");
  xet(!nhatKy.some((x) => x.d === "xoa-tai-khoan" && x.body?.matKhau), "không gọi xoá khi còn máy");

  kb["GET tuan-thu"] = { ds: [] };
  await di("/tai-khoan");
  await doi("Xoá hẳn, không lấy lại được");
  await bam("Xoá tài khoản");
  xet(await doi("Xoá tài khoản và cả gia đình?"), "bảng xác nhận cho người tạo nhà cuối cùng");
  xet(await doi("không lấy lại được"), "nói rõ không lấy lại được");
  xet(await doi("ảnh bằng chứng, sao, quà và luật"), "nói rõ dữ liệu bị xoá (chữ «sao»)");
  xet(!(await chu()).includes("phiếu quà"), "không nhắc quỹ / phiếu quà AiiCafe khi nhà không có");
  kb["POST xoa-tai-khoan"] = (b) => (b?.kiemTra ? { duoc: true } : { status: 401, body: { error: "sai_mat_khau", message: "Mật khẩu chưa đúng" } });
  await go("Nhập lại mật khẩu để xác nhận", "sai-roi");
  await sleep(200);
  await bamBatDau("Xoá tài khoản ");
  xet(await doi("Mật khẩu chưa đúng"), "sai mật khẩu ⇒ báo ngay trong bảng");
  xet((await js(`localStorage.getItem("aiig_bm")`)) === "tok-thu", "sai mật khẩu ⇒ vẫn đăng nhập");
  kb["POST xoa-tai-khoan"] = coBan["POST xoa-tai-khoan"];
  nhatKy.length = 0;
  await go("Nhập lại mật khẩu để xác nhận", "matkhau123");
  await sleep(200);
  await bamBatDau("Xoá tài khoản ");
  xet(await doi("Mỗi việc nhỏ. Một bước lớn."), "xoá xong ⇒ về màn Chào");
  xet(await doi("Đã xoá tài khoản và toàn bộ dữ liệu gia đình"), "báo đã xoá");
  xet(nhatKy.some((x) => x.d === "xoa-tai-khoan" && x.m === "POST" && x.body?.matKhau === "matkhau123"), "gửi đúng mật khẩu");
  xet(!nhatKy.some((x) => x.d === "dang-xuat"), "không gọi đăng xuất (phiên đã mất trên máy chủ)");
  xet((await js(`localStorage.getItem("aiig_bm")`)) === null, "xoá token trên máy");
});

await kichBan("Mời người nhà bằng số điện thoại (thiết kế 14/11 bm-ca-nha/04: không chọn quyền — «làm được như bạn») ⇒ «Đã mời» + gửi link", async () => {
  await di("/cai-dat");
  xet(await doi("Ông ngoại"), "thấy người lớn + lời mời đang chờ");
  xet(await doi("Đang chờ nhận lời mời"), "lời mời chờ ghi «Đang chờ nhận lời mời»");
  {
    const t = (await chu()) ?? "", dau = t.indexOf("Người lớn trông con"), moiNn = t.indexOf("Mời người nhà", dau), cho = t.indexOf("Đang chờ nhận lời mời", dau);
    xet(dau >= 0 && moiNn > dau && moiNn < cho && !t.slice(dau, moiNn).includes("Ông ngoại"), "#969: «Mời người nhà» đứng đầu khối người lớn (trước người lớn + lời mời chờ)");
  }
  await bam("Mời người nhà");
  xet(await doi("làm được gì?"), "mở màn Mời người nhà: chọn vai («… làm được gì?»)");
  xet(await doi("Như Ba Mẹ") && await doi("Chỉ trông con"), "hai thẻ vai «Như Ba Mẹ» · «Chỉ trông con»");
  await bam("Gửi lời mời");
  await sleep(600);   // lời gọi (nếu nút còn bấm được) tới nhật ký sau vài chục ms — chờ rồi mới kết luận «không gọi»
  xet(!nhatKy.some((x) => x.d === "thanh-vien/moi"), "chưa có SĐT ⇒ nút tắt, không gọi máy chủ");
  xet(!(await chu()).includes("Gọi là gì trong nhà") && !(await js(`!!document.querySelector('[aria-label="Gọi là gì trong nhà"]')`)), "#1408: người mời không còn ô đặt tên");
  xet(!(await chu()).includes("Xem cách gửi link"), "#1409: không còn «… chưa có app? Xem cách gửi link»");
  await go("Số điện thoại người được mời", "0909 876 543");
  await sleep(200);
  await bam("Gửi lời mời cho 0909 876 543");
  xet(await doi("Đã mời 0909 876 543!"), "màn Đã mời ghi SĐT (#1408)");
  xet(nhatKy.some((x) => x.d === "thanh-vien/moi" && x.body?.dinhDanh === "0909876543" && x.body?.quyen === "ba_me" && x.body?.tenGoi === undefined),
    "gửi SĐT đã chuẩn hoá + quyền Ba Mẹ, không tên gọi (#1408)");
  xet(await doi("không cần nhập mã gì cả"), "không còn mã mời");
  xet(await doi("Đang chờ 0909 876 543 bấm vào"), "viên «Đang chờ … bấm vào» (bàn them-hfd2drjy) ghi SĐT");
  xet(await doi("Huỷ lời mời") && await doi("Về Cả nhà"), "có «Huỷ lời mời» + «Về Cả nhà»");
  xet(await doi("Gửi link cho 0909 876 543 qua Zalo") && !(await chu()).includes("Sao chép link"), "«Đã mời» có «Gửi link … qua Zalo», không còn «Sao chép link» (#1409)");
  // #1409 web không có bảng chia sẻ ⇒ «Gửi link…» tự chép link + báo (thay bộ nhớ tạm bằng bản ghi để kiểm, không cần quyền clipboard)
  await js(`(() => { try { Object.defineProperty(navigator, "share", { value: undefined, configurable: true }); } catch {} window.__chep = null;
    Object.defineProperty(navigator, "clipboard", { value: { writeText: async (t) => { window.__chep = t; } }, configurable: true }); return true; })()`);
  await bam("Gửi link cho 0909 876 543 qua Zalo");
  xet(await doi("Đã sao chép link, dán vào Zalo / tin nhắn nhé"), "web: báo đã chép link (#1409)");
  xet(String(await js("window.__chep")).includes("Mẹ Lan mời bạn cùng trông con"), "web: nội dung chép là câu mời kèm link");
});

await kichBan("Mời người nhà: SĐT sai có dòng giải thích (#876)", async () => {
  await di("/moi-nguoi-nha");
  await doi("làm được gì?");
  await go("Số điện thoại người được mời", "0909 87");
  xet(await doi("bắt đầu bằng 0 (đang có 6 số)"), "số thiếu ⇒ dòng nói rõ còn thiếu bao nhiêu");
  await go("Số điện thoại người được mời", "9909876543");
  xet(await doi("Số điện thoại phải bắt đầu bằng 0"), "đủ 10 số nhưng không bắt đầu bằng 0 ⇒ nói rõ lý do");
});

await kichBan("Lời mời chờ ⇒ «Gửi lại» tạo link mới ⇒ màn «Đã mời» (bàn them-h60stad7 → them-hfd2drjy)", async () => {
  await di("/cai-dat");
  await doi("Ông ngoại");
  await bamChon('[aria-label="Gửi lại lời mời cho Ông ngoại"]');
  xet(await choGoi((x) => x.d === "thanh-vien/moi/lm1/gui-lai" && x.m === "POST"), "gọi gui-lai");
  xet(await doi("Đã mời Ông ngoại!"), "sang màn «Đã mời Ông ngoại!»");
  xet(await doi("Gửi link cho Ông ngoại qua Zalo") && !(await chu()).includes("Sao chép link"), "màn «Gửi lại» có gửi link Zalo, không còn «Sao chép link» (#1409)");
  await bam("Huỷ lời mời");
  xet(await choGoi((x) => x.d === "thanh-vien/moi/lm1/huy" && x.m === "POST"), "«Huỷ lời mời» gọi huy");
});

await kichBan("Cả nhà: dòng «Đang chờ» có «Huỷ lời mời» ngay trên dòng ⇒ hộp hỏi lại ⇒ huỷ thật (#876)", async () => {
  await di("/cai-dat");
  await doi("Ông ngoại");
  xet(await coChon('[aria-label="Huỷ lời mời Ông ngoại"]'), "dòng chờ có nút «Huỷ lời mời»");
  await bamChon('[aria-label="Huỷ lời mời Ông ngoại"]');
  xet(await doi("Huỷ lời mời Ông ngoại?") && await doi("Giữ lời mời"), "hộp hỏi lại «Huỷ lời mời Ông ngoại?» có «Giữ lời mời»");
  xet(!nhatKy.some((x) => x.d === "thanh-vien/moi/lm1/huy"), "chưa huỷ khi mới mở hộp hỏi");
  await bam("Giữ lời mời");
  await sleep(400);
  xet(!nhatKy.some((x) => x.d === "thanh-vien/moi/lm1/huy"), "«Giữ lời mời» không gọi huy");
  await bamChon('[aria-label="Huỷ lời mời Ông ngoại"]');
  await doi("Huỷ lời mời Ông ngoại?");
  await bam("Huỷ lời mời");
  xet(await choGoi((x) => x.d === "thanh-vien/moi/lm1/huy" && x.m === "POST"), "xác nhận ⇒ POST thanh-vien/moi/lm1/huy");
});

await kichBan("Ba Mẹ đổi vai Ba Huy sang «Chỉ trông con» (hộp hỏi lại có «Giữ lại»)", async () => {
  await di("/cai-dat");
  await doi("Ba Huy"); await bam("Ba Huy");
  xet(await doi("Ba Huy trong nhà"), "mở màn người lớn");
  xet(await doi("Ba Huy làm được gì?"), "hai thẻ vai");
  xet(await doi("Mời Ba Huy rời nhà"), "có Mời rời nhà");
  await bam("Chỉ trông con");
  xet(await doi("Cho Ba Huy chỉ trông con?"), "hộp hỏi lại đổi vai");
  xet(await doi("Giữ lại"), "nút phụ «Giữ lại»");
  await bam("Cho Ba Huy chỉ trông con");
  xet(await choGoi((x) => x.d === "thanh-vien/p2/quyen" && x.body?.quyen === "trong_giup"), "gửi đổi vai");
});

await kichBan("Mời người nhà với vai «Chỉ trông con» ⇒ gửi quyen trong_giup", async () => {
  await di("/moi-nguoi-nha");
  await doi("làm được gì?");
  await bam("Chỉ trông con");
  await go("Số điện thoại người được mời", "0909 876 543");
  await sleep(200);
  await bam("Gửi lời mời cho 0909 876 543");
  xet(await choGoi((x) => x.d === "thanh-vien/moi" && x.body?.quyen === "trong_giup"), "gửi quyền trong_giup");
});

await kichBan("Người được mời mở link ⇒ thấy nhà mời ⇒ số điện thoại ⇒ mã 6 số ⇒ vào Hôm nay", async () => {
  await di("/moi?ma=ABCD2345", null);
  xet(await doi("Mẹ Lan mời bạn vào nhà"), "xem trước lời mời từ link");
  xet(await doi("Vào nhà cùng Mẹ Lan"), "nói rõ ai mời");
  await bam("Số điện thoại");
  xet(await doi("Nhập lại mật khẩu"), "sang màn tạo tài khoản");
  xet(await doi("Mọi người trong nhà gọi bạn là gì?"), "#1408: đăng ký bằng link có ô tự đặt tên (điền sẵn tên trên lời mời)");
  await go("Số điện thoại", "0987654321"); await go("Mật khẩu", "matkhau123"); await go("Nhập lại mật khẩu", "matkhau123");
  await sleep(200);
  await bam("Nhận mã xác thực");
  xet(await doi("Nhập mã xác thực"), "sang bước mã 6 số");
  xet(await doi("Bản thử: mã là 482017"), "chế độ thử hiện mã");
  await go("Mã xác thực 6 số", "482017");
  await bam("Xác thực, vào nhà Mẹ Lan");
  xet(await doi(HOM_NAY_TAI), "vào trang Hôm nay");
  xet(nhatKy.some((x) => x.d === "moi/dang-ky" && x.body?.ma === "ABCD2345" && x.body?.otp === "482017" && x.body?.ten === "Ba Huy" && x.body?.dinhDanh === "0912345678"),
    "gửi link mời + OTP + tên gọi điền sẵn");
});

await kichBan("#928 Nhận lời mời khi đã có nhà: xem trước số bé / máy, mặc định «Không nhận» ⇒ từ chối, nhà giữ nguyên", async () => {
  await di("/moi/vao?ma=ABCD2345");
  xet(await doi("Nhà của bạn đang có 1 bé, 1 máy"), "xem trước số bé, số máy");
  // mặc định «Không nhận»: chữ có ở ô chọn VÀ trên nút chính (nút chỉ ghi vậy khi đang chọn «Không nhận»)
  xet(await doi("Không nhận, ở lại nhà của tôi") && await js(`document.body.innerText.split("Không nhận, ở lại nhà của tôi").length - 1 >= 2`), "mặc định «Không nhận»");
  await bam("Không nhận, ở lại nhà của tôi");
  xet(await choGoi((x) => x.d === "moi/tu-choi" && x.body?.ma === "ABCD2345"), "POST moi/tu-choi");
  xet(!nhatKy.some((x) => x.d === "moi/nhan"), "không nhận lời mời");
});

await kichBan("#928 «Mang các bé theo»: bảng cảnh báo trước khi nhận, «Quay lại» không gửi; xác nhận ⇒ moi/nhan huong mang_theo", async () => {
  await di("/moi/vao?ma=ABCD2345");
  await doi("Mang các bé theo");
  await bam("Mang các bé theo");
  await sleep(200);
  await bam("Vào nhà cùng Mẹ Lan");
  xet(await doi("Người trong nhà Mẹ Lan sẽ thấy và quản lý được 1 bé"), "cảnh báo nguyên văn");
  xet(await doi("Chỉ hợp khi hai người là bố mẹ của cùng các bé"), "ghi chú bố mẹ của cùng các bé");
  await bam("Quay lại");
  await sleep(300);
  xet(!nhatKy.some((x) => x.d === "moi/nhan"), "«Quay lại» không gửi");
  await bam("Vào nhà cùng Mẹ Lan");
  await doi("Đổi ý thì rút lại được trong 7 ngày");
  await bam("Mang các bé theo");
  xet(await choGoi((x) => x.d === "moi/nhan" && x.body?.huong === "mang_theo"), "POST moi/nhan huong mang_theo");
});

await kichBan("#1408 Người được mời tự đặt tên khi vào nhà: điền sẵn tên tài khoản, sửa ⇒ moi/nhan {ten}; tài khoản chưa có tên ⇒ tên trên lời mời; xoá trống vẫn vào", async () => {
  const NHAN = "Mọi người trong nhà gọi bạn là gì?";
  const giaTri = () => js(`(document.querySelector('[aria-label="${NHAN}"]') || {}).value ?? null`);
  kb["GET moi/nha-cu"] = { soBe: 0, soMay: 0, soNguoiLon: 1, laNguoiLonDuyNhat: true, laChu: true, tenBe: [], tenNha: "Nhà Mẹ Hoa" };
  await di("/moi/vao?ma=ABCD2345");
  xet(await doi(NHAN), "có ô tên «Mọi người trong nhà gọi bạn là gì?»");
  xet(await giaTri() === "Mẹ Lan", "điền sẵn tên tài khoản");
  await go(NHAN, "Cô Lan");
  await sleep(200);
  await bam("Vào nhà cùng Mẹ Lan");
  xet(await choGoi((x) => x.d === "moi/nhan" && x.body?.ma === "ABCD2345" && x.body?.ten === "Cô Lan"), "POST moi/nhan gửi ten «Cô Lan»");
  // tài khoản đăng ký bằng SĐT chưa có tên (tên đặt sẵn «Ba Mẹ») ⇒ điền tên gọi của lời mời (app bản cũ); xoá trống vẫn vào được
  kb["GET toi"] = { baMe: { ...coBan["GET toi"].baMe, ten: "Ba Mẹ" } };
  nhatKy.length = 0;
  await di("/moi/vao?ma=ABCD2345");
  await doi(NHAN);
  xet(await giaTri() === "Ba Huy", "tài khoản chưa có tên ⇒ điền tên gọi trên lời mời");
  await go(NHAN, "");
  await sleep(200);
  await bam("Vào nhà cùng Mẹ Lan");
  xet(await choGoi((x) => x.d === "moi/nhan" && x.body?.ten === ""), "ô trống ⇒ vẫn gửi (máy chủ lấy tên tài khoản / SĐT)");
});

await kichBan("#928 Cả nhà: «Về lại nhà cũ» trong 7 ngày ⇒ hỏi lại ⇒ POST moi/rut-lai", async () => {
  kb["GET moi/rut-lai"] = { rutLai: { kieu: "mang_theo", tenNhaCu: "Nhà Mẹ Hoa", soBe: 1, soMay: 1, hetLuc: luc(-6000), conNgay: 5 } };
  await di("/cai-dat");
  xet(await doi("Còn 5 ngày để về lại như trước"), "thẻ rút lại có số ngày");
  await bam("Về lại nhà cũ");
  xet(await doi("Về lại «Nhà Mẹ Hoa»?"), "hỏi lại");
  xet(!nhatKy.some((x) => x.d === "moi/rut-lai" && x.m === "POST"), "chưa gửi khi mới mở hộp");
  await bam("Về lại nhà cũ");
  xet(await choGoi((x) => x.d === "moi/rut-lai" && x.m === "POST"), "POST moi/rut-lai");
});

await kichBan("#966 Hôm nay: nút «Chặn: … · Mở App & web» ⇒ App & web; nhắc «Về lại nhà cũ» trong 7 ngày ⇒ Cả nhà", async () => {
  await di("/hom-nay");
  xet(await doi("Mở App"), "#1063: nút dẫn về nơi chỉnh chính «Mở App & web»");
  xet((await chu()).includes("Chặn: Theo danh sách"), "nút ghi chế độ hiện tại");
  xet(!(await chu()).includes("để về lại"), "không có hạn rút lại ⇒ không nhắc");
  await bamChon('[aria-label="Chặn: Theo danh sách. Mở App & web để chỉnh"]');
  xet(await coChon('[role="radio"][aria-label="Theo danh sách"]'), "mở App & web có chọn Mở hết / Theo danh sách");
  kb["GET moi/rut-lai"] = { rutLai: { kieu: "mang_theo", tenNhaCu: "Nhà Mẹ Hoa", soBe: 1, soMay: 1, hetLuc: luc(-6000), conNgay: 5 } };
  await di("/hom-nay");
  xet(await doi("Còn 5 ngày để về lại «Nhà Mẹ Hoa»"), "Hôm nay nhắc còn hạn rút lại");
  await bamChon('[aria-label="Còn 5 ngày để về lại «Nhà Mẹ Hoa». Về lại nhà cũ"]');
  xet(await doi("Đổi ý? Về lại nhà cũ"), "dẫn tới thẻ «Về lại nhà cũ» ở Cả nhà");
});

await kichBan("Thông báo #1281: chuông đếm chưa đọc ⇒ mở màn không tự đọc hết ⇒ «Đánh dấu đã đọc hết» ⇒ bấm một dòng là đọc dòng đó rồi tới Chờ duyệt", async () => {
  await di("/hom-nay");
  xet(await coChon('[aria-label="Thông báo, 3 chưa đọc"]'), "chuông báo 3 chưa đọc");
  xet(await doi("3 chưa đọc"), "#1318: dưới chuông ghi «3 chưa đọc» (Bàn bm2-trang-chu .chuong .cd)");
  // #1434: chữ không bị cắt «74 chư…» (innerText vẫn đủ chữ khi bị cắt ⇒ đo khung) và không ló khỏi mép phải màn
  const duChu = (can) => js(`(() => { const e = [...document.querySelectorAll('[aria-hidden="true"]')].find((x) => x.innerText?.trim() === ${JSON.stringify(can)} && x.getBoundingClientRect().width > 0); if (!e) return false;
    const r = document.createRange(); r.selectNodeContents(e); return e.scrollWidth <= e.clientWidth + 1 && r.getBoundingClientRect().right <= innerWidth; })()`);
  xet(await duChu("3 chưa đọc"), "#1434: «3 chưa đọc» hiện đủ chữ");
  for (const [so, can] of [[74, "74 chưa đọc"], [120, "99+ chưa đọc"]]) {
    kb["GET thong-bao"] = { ...coBan["GET thong-bao"], soChuaDoc: so };
    await di("/hom-nay");
    xet(await doi(can) && await duChu(can), `#1434: «${can}» hiện đủ chữ`);
  }
  kb["GET thong-bao"] = coBan["GET thong-bao"];
  await di("/hom-nay");
  await coChon('[aria-label="Thông báo, 3 chưa đọc"]');
  await bamChon('[aria-label="Thông báo, 3 chưa đọc"]');
  xet(await doi(`${KEN} vừa nộp 3 nhiệm vụ`), "gộp 3 nhiệm vụ nộp liền nhau");
  xet(await doi("3 chưa đọc"), "«• 3 chưa đọc» (Bàn .tomtat)");
  xet(await doi("Thông báo của cả nhà: mọi bé, mọi máy"), "#1318: chú thích phạm vi «Thông báo của cả nhà: mọi bé, mọi máy» (Bàn .chuthich)");
  xet(!(await chu()).includes("trong giờ yên lặng"), "#1283: không còn nhãn «trong giờ yên lặng»");
  xet(await coChon(`[aria-label^="Chưa đọc: ${KEN} vừa nộp 3 nhiệm vụ"]`) && await coChon('[aria-label^="Đã đọc: Ba Huy đã duyệt"]'), "dòng chưa đọc / đã đọc phân biệt (nhãn đọc màn hình)");
  await sleep(600);
  xet(!nhatKy.some((x) => x.d === "thong-bao/doc"), "mở màn KHÔNG tự đánh dấu đã đọc");
  await bamChon('[aria-label="Đánh dấu tất cả thông báo là đã đọc"]');
  xet(await choGoi((x) => x.d === "thong-bao/doc" && x.body?.het === true), "«Đánh dấu đã đọc hết» ⇒ POST thong-bao/doc {het: true}");
  xet(await coChon(`[aria-label^="Đã đọc: ${KEN} vừa nộp 3 nhiệm vụ"]`) && !(await chu()).includes("chưa đọc"), "đọc hết ⇒ mọi dòng thành đã đọc, mất «N chưa đọc»");
  // mở lại (máy chủ chưa lưu trong bản giả) ⇒ bấm một dòng chưa đọc ⇒ chỉ dòng đó đã đọc, rồi tới đúng chỗ xử lý
  nhatKy.length = 0;
  await di("/thong-bao");
  xet(await doi("3 chưa đọc"), "tải lại ⇒ theo máy chủ");
  await bam(`${KEN} vừa nộp 3 nhiệm vụ`);
  xet(await choGoi((x) => x.d === "thong-bao/doc" && x.body?.id === "e1"), "bấm dòng ⇒ POST thong-bao/doc {id} đúng dòng đó");
  xet(!nhatKy.some((x) => x.d === "thong-bao/doc" && x.body?.het), "bấm một dòng không đọc hết");
  xet(await doi("việc cần Ba Mẹ"), "bấm dòng ⇒ tới Chờ duyệt");
});

await kichBan("Thông báo #1281: chấm tab Hôm nay và chuông = số chưa đọc máy chủ đếm (soChuaDoc), không phải số việc cần trả lời", async () => {
  kb["GET can-de-y"] = { ds: [], so: { tong: 5, viecQua: 2, xin: 1, nopBai: 1, qua: 1, deY: 2 }, soChuong: 5, soTab: 5, soTheoCon: {}, soCaNha: 0, soChuaDoc: 2 };
  kb["GET thong-bao"] = { ...coBan["GET thong-bao"], soChuong: 5, soChuaDoc: 2 };
  await di("/hom-nay");
  xet(await coChon('[aria-label="Thông báo, 2 chưa đọc"]'), "chuông = 2 chưa đọc (không phải 5 việc)");
  xet(await coChon('[role="tab"][aria-label="Hôm nay, 2 thông báo chưa đọc"]'), "chấm tab Hôm nay = 2 chưa đọc");
  xet(await choGoi((x) => x.d === "can-de-y" && x.q === "?tb=1"), "thanh tab hỏi can-de-y?tb=1");
});

await kichBan("Ví sao: số sao = phút chơi, quà đủ / thiếu sao, Ba Mẹ trừ sao kèm lý do", async () => {
  // kịch bản ví cũ: con KHÔNG nợ, 155 sao (mặc định coBan là Bảo Anh đang nợ 20 — kịch bản sổ sao)
  // #1062: thêm một dòng Ba Mẹ phát quà (máy chủ ghi «Đổi <tên>», có người ghi) bên cạnh dòng bé tự đổi (p5, không người ghi)
  kb["GET con/c1/vi-sao"] = { ...coBan["GET con/c1/vi-sao"], ...saoGia(155, 0), tongVay: 0, daTraNo: 0, cau: { soDu: "155 sao", phut: "còn 155 sao = 155 phút chơi", no: null },
    lichSu: [...coBan["GET con/c1/vi-sao"].lichSu, { id: "p6", delta: -100, loai: "doi_qua", kieu: "qua", lyDo: "Đổi Đi ăn kem", nguoi: "p1", tenNguoi: "Ba Huy", luc: luc(2000) }] };
  await di("/vi/c1");
  xet(await doi("155 sao"), "ví hiện số sao");
  xet(await doi("Đổi sao lấy quà «Chọn món bữa tối»") && await doi("Ba Mẹ phát quà «Đi ăn kem»"), "#1062: lịch sử ví dùng cùng chữ với nút — bé «Đổi sao lấy quà», Ba Mẹ «Phát quà»");
  xet(await doi("= 155 phút chơi"), "đổi ra phút theo tỷ lệ 10 sao = 10 phút");
  // #970: quà chỉ còn một chỗ chính (tab Việc & quà) — Ví sao không còn mục phát quà, chỉ một hàng dẫn về đó
  xet(await doi(`Quà của ${KEN}`) && !(await chu()).includes("Phát quà cho con"), "Ví sao: hàng «Quà của <bé>» thay mục «Phát quà cho con» (#970)");
  xet(!/điểm|voucher|AiiCafe/i.test(await chu()), "không còn chữ điểm / phiếu AiiCafe");
  await bam("± Điều chỉnh");
  xet(await doi(`Điều chỉnh sao của ${KEN}`), "mở bảng điều chỉnh");
  await bam("Trừ sao");
  await go("Số sao", "15"); await go("Lý do", "Nói dối");
  await bam("Trừ 15 sao");
  xet(await choGoi((x) => x.d === "con/c1/diem" && x.body?.delta === -15 && x.body?.lyDo === "Nói dối"), "gửi trừ 15 sao kèm lý do");
  xet(await doi(`Đã trừ 15 sao cho ${KEN}`), "báo đã trừ");
  await bamChon(`[aria-label="Quà của ${KEN} ở Việc & quà"]`);
  xet(await doi("Quà của Bảo Anh") && await coChon('[role="tab"][aria-label="Quà"][aria-selected="true"]') && await coChon('[aria-label="Thêm quà"]'),
    "#970/#1134: «Quà của <bé> · Việc & quà ›» ở Ví sao ⇒ tab Việc & quà đúng bé, mở sẵn phần «Quà» (＋ Thêm quà dưới thanh Việc | Quà)");
});

await kichBan("#947 Việc & quà: phần «Quà của <bé>» có «Phát quà» (Ba Mẹ cho vay N, Con tự đổi), «Đã phát gần đây» huỷ được, «Ví sao ›» đầu tab mở Ví sao", async () => {
  const BA = "Bảo Anh";
  kb["GET con/c1/da-phat"] = { ds: [
    { id: "ph1", ten: "Chọn thực đơn bữa tối", loai: "dac_quyen", diem: 50, ung: 5, hinh: null, luc: luc(30), trangThai: "da_trao", huyDuoc: true },
    { id: "ph0", ten: "Đi xem phim cuối tuần", loai: "dac_quyen", diem: 300, ung: 0, hinh: null, luc: luc(3000), trangThai: "huy", huyDuoc: false }] };
  for (const k of ["q2", "q3"]) kb[`POST qua/${k}/phat`] = { ok: true, phieu: "ph-moi", trangThai: "da_trao", saoTru: 300, ung: 155 };
  kb["POST phieu/ph1/huy"] = { ok: true, hoan: 50, goVay: 5 };
  // bộ quà gốc của pha đã bỏ voucher (L10) ⇒ thêm một voucher AiiCafe để soát nhãn «Con tự đổi»
  kb["GET qua"] = { ds: [...kb["GET qua"].ds.filter((x) => x.loai !== "voucher"),
    { id: "qv", ten: "AiiCafe 20k", loai: "voucher", diem: 200, menh_gia: 20000, ton_kho: null, toi_da_thang: null, chi_cuoi_tuan: false, bat: true }] };
  await di("/diem-qua?phan=qua");
  xet(await doi(`Quà của ${BA}`), "tab Việc & quà › Quà có phần «Quà của <bé>»");
  xet(await doi("300 sao · Ba Mẹ cho vay 155"), "quà thiếu sao ghi «300 sao · Ba Mẹ cho vay 155» (#1062: không còn chữ «ứng»)");
  xet(await doi("Thiếu thì Ba Mẹ cho vay trước") && !/· ứng|Ba Mẹ ứng|ứng trước/.test(await chu()), "#1062: giải thích «Thiếu thì Ba Mẹ cho vay trước», không còn chữ «ứng»");
  xet(await doi("Con tự đổi"), "voucher AiiCafe ghi «Con tự đổi»");
  xet(await doi("Đã phát gần đây"), "có mục «Đã phát gần đây»");
  xet(await doi("Đã huỷ · hoàn 300 sao"), "lần đã huỷ ghi «Đã huỷ · hoàn 300 sao»");
  await bamChon(`[aria-label="Phát Đi xem phim cuối tuần cho ${BA}"]`);
  xet(await doi(`Phát Đi xem phim cuối tuần cho ${BA}?`) && await doi("Phát quà · cho vay 155"), "bấm «Phát quà» ⇒ bảng xác nhận «Phát quà · cho vay 155»");
  await bam("Phát quà · cho vay 155");
  xet(await choGoi((x) => x.d === "qua/q2/phat" && x.m === "POST" && x.body?.con === "c1"), "xác nhận ⇒ POST qua/q2/phat {con: c1}");
  xet(await doi(`Đã phát Đi xem phim cuối tuần cho ${BA} · Ba Mẹ cho vay 155 sao`), "báo đã phát kèm phần Ba Mẹ cho vay");
  await bamChon('[aria-label="Huỷ lần phát Chọn thực đơn bữa tối"]');
  xet(await doi("Huỷ lần phát Chọn thực đơn bữa tối?") && await doi("nhận lại 45 sao (50 − 5 Ba Mẹ đã cho vay)"), "hỏi lại trước khi huỷ: số sao về ví khớp lịch sử (#1036)");
  await bam("Huỷ quà Chọn thực đơn bữa tối");
  xet(await choGoi((x) => x.d === "phieu/ph1/huy" && x.m === "POST"), "huỷ ⇒ POST phieu/ph1/huy");
  xet(await doi("Đã huỷ Chọn thực đơn bữa tối · hoàn 45 sao"), "báo huỷ ghi số sao thật về ví (50 − 5 ứng đã gỡ)");
  // #1062: lối vào Ví sao là viên nút nổi (nền + viền), không chữ liên kết nhỏ
  const nutVi = await js(`(() => { const e = document.querySelector('[aria-label="Mở Ví sao của ${BA}"]'); if (!e) return null; const c = getComputedStyle(e), r = e.getBoundingClientRect();
    return { vien: parseFloat(c.borderTopWidth), bong: c.boxShadow !== "none", cao: r.height }; })()`);
  xet(nutVi && nutVi.vien >= 1 && nutVi.bong && nutVi.cao >= 40, `«Ví sao ›» đầu tab trông như nút: viền + bóng, cao ≥ 40 (${JSON.stringify(nutVi)})`);
  await bamChon(`[aria-label="Mở Ví sao của ${BA}"]`);
  xet(await doi(`Ví sao của ${KEN}`) && await doi("Việc & quà ›"), "«Ví sao ›» đầu tab ⇒ màn Ví sao (quà dẫn về Việc & quà — #970)");
});

await kichBan("#1061 Việc & quà: «Sửa» ở dòng quà, «Sửa ›» ở dòng việc, lối tắt «Đã phát gần đây»; Sửa việc: «Xoá việc này» ở thanh đầu, công tắc ghi Bật/Tắt; Giao việc: việc đã có = «Đã có» xám", async () => {
  kb["GET con/c1/da-phat"] = { ds: [
    { id: "ph1", ten: "Chọn thực đơn bữa tối", loai: "dac_quyen", diem: 50, ung: 0, hinh: null, luc: luc(30), trangThai: "da_trao", huyDuoc: true },
    { id: "ph0", ten: "Kem", loai: "dac_quyen", diem: 100, ung: 0, hinh: null, luc: luc(3000), trangThai: "huy", huyDuoc: false }] };
  kb["GET qua"] = { ds: [...kb["GET qua"].ds.filter((x) => x.loai !== "voucher"),
    { id: "qv", ten: "AiiCafe 20k", loai: "voucher", diem: 200, menh_gia: 20000, ton_kho: null, toi_da_thang: null, chi_cuoi_tuan: false, bat: true }] };
  await di("/diem-qua?phan=qua");
  xet(await doi("Đã phát gần đây · 2 · 1 còn huỷ được"), "đầu phần Quà có lối tắt «Đã phát gần đây · 2 · 1 còn huỷ được»");
  const yTruoc = await js("(() => { const e = [...document.querySelectorAll('div,span')].filter((x) => x.innerText?.trim() === 'Bấm nhầm thì huỷ trong 24 giờ: sao về lại cho con, phần Ba Mẹ cho vay cũng gỡ.').pop(); return e ? e.getBoundingClientRect().y : null; })()");
  await bamChon(`[aria-label="Xem quà đã phát gần đây của Bảo Anh"]`);
  // cuộn mượt (scrollIntoView smooth) ⇒ chờ tới khi vị trí ĐỨNG YÊN rồi mới đo (đo giữa chừng là đo sai).
  // Khối ở cuối trang ⇒ vùng cuộn chạm đáy trước khi đầu khối lên tới đỉnh: đạt khi đầu khối lên gần đỉnh (< 320)
  // HOẶC vùng cuộn đã ở đáy và cả khối (tiêu đề → dòng «Bấm nhầm…») nằm trọn trong vùng cuộn thấy được.
  const doKhoi = () => js(`(() => {
    const la = (c) => [...document.querySelectorAll('div,span')].filter((x) => x.innerText?.trim() === c).pop();
    const k = la('Đã phát gần đây'), t = la('Bấm nhầm thì huỷ trong 24 giờ: sao về lại cho con, phần Ba Mẹ cho vay cũng gỡ.');
    if (!k || !t) return null;
    let sc = k.parentElement; while (sc && !(sc.scrollHeight > sc.clientHeight + 5 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    if (!sc) sc = document.scrollingElement;   // không thấy vùng cuộn riêng ⇒ trang cuộn trên document
    const r = sc === document.scrollingElement ? { top: 0, bottom: innerHeight } : sc.getBoundingClientRect();
    return { yK: Math.round(k.getBoundingClientRect().top), yT: Math.round(t.getBoundingClientRect().top), dayT: Math.round(t.getBoundingClientRect().bottom),
      tren: Math.round(r.top), duoi: Math.round(r.bottom), day: sc.scrollTop >= sc.scrollHeight - sc.clientHeight - 2 };
  })()`);
  let v = null, vTruoc = null, yen = 0;
  for (let t = 0; t < 5000 && yen < 2; t += 250) {
    await sleep(250);
    v = await doKhoi();
    yen = v && vTruoc && v.yT === vTruoc.yT && typeof yTruoc === "number" && v.yT < yTruoc - 20 ? yen + 1 : 0;
    vTruoc = v;
  }
  const toi = !!v && yen >= 2 && v.yK >= v.tren - 2 && (v.yK < 320 || (v.day && v.dayT <= v.duoi + 2));
  xet(toi, `bấm lối tắt ⇒ cuộn tới khối «Đã phát gần đây» (${v ? `đầu khối y=${v.yK}, đáy khối ${v.dayT}, vùng cuộn ${v.tren}–${v.duoi}${v.day ? ", đã chạm đáy" : ""}` : "không thấy khối"})`);
  await bamChon('[role="tab"][aria-label="Việc"]');
  xet(await doi("Sửa ›"), "dòng việc có chữ «Sửa ›»");
  await bamChon('[aria-label^="Sửa việc Dọn phòng,"]');
  xet(await doi("Lưu việc «Dọn phòng»"), "bấm dòng việc ⇒ màn Sửa việc");
  xet(await coChon('[aria-label="Xoá việc này"]'), "«Xoá việc này» ở thanh đầu Sửa việc");
  const chuCongTac = () => js(`(() => { const c = document.querySelector('[aria-label="Ba Mẹ xem rồi mới cộng sao"][role="switch"]'); return c ? c.previousElementSibling?.innerText?.trim() : null; })()`);
  const truoc = await chuCongTac();
  await bamChon('[aria-label="Ba Mẹ xem rồi mới cộng sao"][role="switch"]');
  await sleep(300);
  const sau = await chuCongTac();
  xet(["Bật", "Tắt"].includes(truoc) && ["Bật", "Tắt"].includes(sau) && truoc !== sau, `công tắc «Ba Mẹ xem rồi mới cộng sao» ghi chữ Bật/Tắt và đổi khi bấm (${truoc} → ${sau})`);
  await di("/diem-qua?phan=qua");
  await doi("Quà của Bảo Anh");
  await bamChon('[aria-label="Sửa Đi xem phim cuối tuần"]');
  xet(await doi("Lưu quà Đi xem phim cuối tuần") && await doi("Xoá quà này"), "nút «Sửa» ở dòng quà ⇒ màn Sửa quà (có «Xoá quà này»)");
  await di("/diem-qua?phan=qua");
  await doi("Quà của Bảo Anh");
  xet(await doi("Con tự đổi") && !(await js(`!!document.querySelector('[aria-label^="Sửa "][aria-label*="AiiCafe"]')`)), "voucher không có nút «Sửa» (Ba Mẹ mua bằng tiền)");
  await di("/giao-nv?con=c2");
  await doi("Đọc sách 20 phút");
  xet(await doi("Đã có") && await js(`document.querySelector('[aria-label="Làm xong bài tập về nhà trước giờ chơi, 10 sao, đã có"]')?.getAttribute("aria-disabled") === "true"`),
    "Giao việc: việc con đã có ghi «Đã có», không chọn lại được");
});

// ---------------------------------------------------------------- nhóm B: Hôm nay · App & web · máy · hồ sơ (thiết kế chốt 05/11)
/** Chữ cũ không được sót trên màn Ba Mẹ (L1 sao thay điểm, L4 bỏ Giám sát / Chặn thật, L5 bỏ PIN, L10 bỏ phiếu AiiCafe). */
// «điểm»: \b của regex không cờ u chỉ hiểu chữ ASCII (đ không phải «chữ») ⇒ /\bđiểm\b/ không bao giờ khớp — dùng ranh giới Unicode
// L5 «bỏ PIN» bị N7 (thiết kế 14/11 — user riêng từng bé, đăng nhập chọn tên + PIN) đảo lại ⇒ «PIN» không còn là chữ cũ.
const CHU_CU = [/(^|[^\p{L}])điểm(?![\p{L}])/iu, /Chặn thật/, /Giám sát/, /[Vv]oucher/, /phiếu quà/i, /AiiCafe/];
const chuCu = async () => { const t = (await chu()) ?? ""; return CHU_CU.filter((r) => r.test(t)).map(String); };
const nhanNut = (l) => `[aria-label="${l}"]`;
/** Bấm phần tử THẤY ĐƯỢC cuối cùng khớp bộ chọn CSS `chon` có chữ BẮT ĐẦU bằng `txt` (vd ô «Chặn · Con không mở được» trong nhóm radio). */
const bamTrong = async (chon, txt) => {
  const r = await viTriYen(`() => [...document.querySelectorAll(${JSON.stringify(chon)})].filter((e) => e.innerText?.trim().startsWith(${JSON.stringify(txt)}) && e.getBoundingClientRect().width > 0).pop()`);
  if (r) await nhanChuot(r);
  return !!r;
};
/** Bấm dòng chữ (phần tử lá) thấy được đầu tiên BẮT ĐẦU bằng `txt` (nút có giờ đổi theo lúc chạy, vd «Khoá 2 máy tới 20:10»). */
const bamDauCo = async (txt) => {
  const r = await viTriYen(`() => [...document.querySelectorAll("div,span")].filter((e) => !e.children.length && e.innerText?.trim().startsWith(${JSON.stringify(txt)}) && e.getBoundingClientRect().width > 0)[0]`);
  if (r) await nhanChuot(r);
  return !!r;
};
/** Như bam() nhưng bấm phần tử THẤY ĐƯỢC ĐẦU TIÊN có đúng chữ (vd «Không cho» của thẻ lời xin đầu, không phải thẻ app mới bên dưới). */
const bamDau = async (txt) => {
  const r = await viTriYen(`() => [...document.querySelectorAll("div,span")].filter((e) => e.innerText?.trim() === ${JSON.stringify(txt)} && e.getBoundingClientRect().width > 0)[0]`);
  if (r) await nhanChuot(r);
  return !!r;
};

await kichBan("Hôm nay ⇒ «Khoá máy con» mở bảng «Khoá máy <Con>?» liệt kê máy + «Khoá bao lâu?» ⇒ khoá ⇒ báo + Hoàn tác mở lại (thiết kế 14/11 bm-hang-ngay/05)", async () => {
  await di("/hom-nay");
  await doi("Khoá mọi máy"); await bam("Khoá mọi máy");
  xet(await doi(`Khoá máy ${KEN}?`), "mở bảng «Khoá máy <Con>?»");
  xet(await doi("Máy riêng · chưa mở"), "bảng liệt kê máy + trạng thái (máy tắt: «Máy riêng · chưa mở» — bàn them-cjrbm5gj)");
  xet(await doi("Khoá bao lâu?"), "chọn khoá bao lâu");
  await bamChon('[role="radio"][aria-label^="1 giờ"]');
  nhatKy.length = 0;
  xet(await bamDauCo(`Khoá ${KEN} tới `), "nút «Khoá <Con> tới HH:MM» (đủ máy ⇒ khoá theo bé)");
  xet(await choGoi((x) => x.d === "con/c1/khoa" && x.m === "POST" && x.body?.khoa === true && !!x.body?.den), "gửi khoá máy của Con kèm hạn");
  xet(await doi(`Đã khoá ${KEN} trên mọi máy`), "báo đã khoá");
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "con/c1/khoa" && x.body?.khoa === false), "Hoàn tác ⇒ mở lại máy");
});

await kichBan("Hôm nay (#701): «Cần Ba Mẹ để ý» cùng điều kiện chuông — máy đang tắt (dù thiếu quyền) và cảnh báo chỉ để biết không vào", async () => {
  kb = { ...coBan,
    "GET tuan-thu": { ds: coBan["GET tuan-thu"].ds.map((m) => (m.id === "m2" ? { ...m, trangThai: "tat_may", hienThi: "tat", canSua: false } : m)) },
    "GET canh-bao": { ds: [{ id: "a7", child_id: "c1", loai: "lech_gio", muc: "chu_y", noi_dung: "Có dấu hiệu đổi giờ hệ thống trên iPad của Bảo Anh", chi_tiet: {}, da_doc: false,
      created_at: luc(60 * 24 * 3), canSua: false, chiBiet: true }, ...coBan["GET canh-bao"].ds] } };
  await di("/hom-nay");
  xet(await doi("Cần Ba Mẹ để ý"), "mục «Cần Ba Mẹ để ý»");
  const t = await chu();
  xet(!t.includes("iPad của Bảo Anh chưa được bảo vệ"), "máy đang tắt không thành «chưa được bảo vệ» (màn Máy xếp «Đang tắt»)");
  xet(!t.includes("đổi giờ hệ thống trên iPad"), "cảnh báo chỉ để biết không vào «Cần Ba Mẹ để ý»");
});

await kichBan("Hôm nay (Trang chủ gọn 14/11 — N8; #1280): «Cần Ba Mẹ để ý» tối đa 3 mục + «Xem tất cả N thông báo ›»; «<Con> vừa làm xong» mở thẳng bằng chứng; lời xin «Cho 15 phút» một chạm ⇒ kết quả + Hoàn tác; «Không cho»", async () => {
  await di("/hom-nay");
  xet(await doi("Cần Ba Mẹ để ý"), "mục «Cần Ba Mẹ để ý»");
  xet((await chu()).includes("iPad của Bảo Anh chưa được bảo vệ"), "nêu đúng máy chưa được bảo vệ");
  await doi("Xem tất cả");
  xet(/Xem tất cả \d+ thông báo ›/.test((await chu()) ?? ""), "#1280: cuối mục có «Xem tất cả N thông báo ›» sang Thông báo");
  xet(await doi(`${KEN} vừa làm xong`), "mục «<Con> vừa làm xong»");
  xet(await doi("Xem và duyệt 3 việc"), "nút «Xem và duyệt N việc»");
  await bam("Rửa chén sau bữa tối");
  xet(await doi(`Duyệt · ${KEN} nhận 10 sao`), "việc vừa làm xong mở THẲNG màn bằng chứng (nút duyệt nói rõ số sao)");
  // Bill: lời xin vay (máy cũ them_gio 15 phút = vay 15 sao) là mục gấp nhất
  await di("/hom-nay");
  await doi("Khoá mọi máy");
  await bam(BILL);
  xet(await doi("Xin Ba Mẹ cho vay 15 sao"), "chọn Bill ⇒ lời xin vay có tiêu đề rõ số sao");
  xet(await doi("«Con đang xây dở nhà»"), "hiện lời nhắn của con");
  nhatKy.length = 0;
  await bam("Cho vay 15 sao");
  xet(await choGoi((x) => x.d === "yeu-cau/y2/dong-y" && x.body?.soSao === 15), "Cho vay ⇒ đồng ý đúng số sao con xin");
  xet(await doi(`Đã cho ${BILL} vay 15 sao`), "màn kết quả «Đã cho <Con> vay N sao»");
  xet(await doi("Sao nhiệm vụ sẽ trả nợ trước"), "màn kết quả nói rõ trả nợ trước");
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "vay/g2/hoan-tac"), "Hoàn tác ⇒ gọi vay/:grant/hoan-tac");
  await di("/hom-nay");
  await doi("Khoá mọi máy");
  await bam(BILL);
  await doi("Xin Ba Mẹ cho vay 15 sao");
  nhatKy.length = 0;
  await bamDau("Không cho");
  xet(await choGoi((x) => /^yeu-cau\/y[23]\/tu-choi$/.test(x.d) && x.body?.lyDo === "Ba Mẹ chưa cho lúc này"), "Không cho ⇒ từ chối kèm câu nhẹ nhàng");
  xet(await doi("Đã không cho lần này"), "màn kết quả «Đã không cho lần này»");
  // lời xin ngoại lệ cũ (YouTube 30 phút) = xin vay 30 sao — không còn «ngoại lệ»
  kb["GET cho-duyet"] = { ...coBan["GET cho-duyet"], yeuCau: coBan["GET cho-duyet"].yeuCau.filter((y) => y.id === "y3") };
  kb["GET canh-bao"] = { ds: [] };   // #727: Trang chủ hiện ĐỦ mục «Cần Ba Mẹ để ý» — cảnh báo mẫu của Bill (có chữ «ngoại lệ») không thuộc ca này
  await di("/hom-nay");
  await doi("Khoá mọi máy");
  await bam(BILL);
  xet(await doi("Xin Ba Mẹ cho vay 30 sao"), "lời xin ngoại lệ cũ hiện thành xin vay 30 sao");
  xet(!(await chu()).includes("ngoại lệ"), "không còn chữ «ngoại lệ»");
});

await kichBan("Hôm nay #727: số ở tiêu đề «Cần Ba Mẹ để ý» do máy chủ đếm = đúng số thẻ hiện ra", async () => {
  const dong = (id, loai, tieu, nut, den) => ({ id, loai, tieu, phu: "09:00", luc: "2026-10-23T02:00:00.000Z", con: "c1", so: 1, nut, den });
  kb["GET can-de-y"] = { ds: [dong("a:a1", "canh_bao", "Cảnh báo thử một", "Xem", "/canh-bao/a1"), dong("chua_bao_ve:m9", "chua_bao_ve", "Máy thử hai chưa được bảo vệ", "Sửa", "/may/m9")],
    soChuong: 2, soTab: 2, soTheoCon: { c1: 2 }, soCaNha: 0 };
  kb["GET cho-duyet"] = { ...coBan["GET cho-duyet"], yeuCau: [] };
  await di("/hom-nay");
  xet(await doi("Cảnh báo thử một"), "thẻ thứ nhất");
  xet(await doi("Máy thử hai chưa được bảo vệ"), "thẻ thứ hai");
  const t = await chu();
  xet(t.includes(`Cần Ba Mẹ để ý · của ${KEN} 2`) && !/Cần Ba Mẹ để ý · của [^0-9]* 2\d/.test(t), "tiêu đề «Cần Ba Mẹ để ý · của <bé> 2» = 2 thẻ (#1318: ghi rõ số của bé)");
  xet(t.includes("Gồm cả việc chung cả nhà"), "#1318: dòng «Gồm cả việc chung cả nhà» dưới tiêu đề");
  xet(t.includes("Xem tất cả 2 thông báo ›"), "#1280: «Xem tất cả 2 thông báo ›» = tổng máy chủ đếm");
});

await kichBan("Hôm nay #1280: «Cần Ba Mẹ để ý» chỉ 3 thông báo mới nhất + «Xem tất cả 5 thông báo ›» → màn Thông báo", async () => {
  // 5 dòng máy chủ — «Mục thử 1» mới nhất … «Mục thử 5» cũ nhất; máy chủ xếp theo loại nên dòng mới nhất không đứng đầu danh sách gửi về
  const dong = (k, loai, phut) => ({ id: `a:t${k}`, loai, tieu: `Mục thử ${k} cần xem`, phu: "09:00", luc: luc(phut), con: "c1", so: 1, nut: "Xem", den: `/canh-bao/t${k}` });
  const ds = [dong(5, "canh_bao", 50), dong(2, "canh_bao", 20), dong(4, "chua_bao_ve", 40), dong(1, "chua_bao_ve", 10), dong(3, "chua_bao_ve", 30)];
  kb["GET can-de-y"] = { ds, soChuong: 5, soTab: 5, soTheoCon: { c1: 5 }, soCaNha: 0 };
  kb["GET cho-duyet"] = { ...coBan["GET cho-duyet"], yeuCau: [] };
  kb["GET thong-bao"] = { ...coBan["GET thong-bao"], canDeY: ds, soChuong: 5 };
  await di("/hom-nay");
  xet(await doi("Xem tất cả 5 thông báo ›"), "cuối mục «Xem tất cả 5 thông báo ›» (N = tổng)");
  const t = (await chu()) ?? "";
  xet(t.includes(`Cần Ba Mẹ để ý · của ${KEN} 5`) && !/Cần Ba Mẹ để ý · của [^0-9]* 5\d/.test(t), "tiêu đề vẫn đếm đủ 5");
  xet([1, 2, 3].every((k) => t.includes(`Mục thử ${k} cần xem`)), "hiện 3 thông báo mới nhất");
  xet(![4, 5].some((k) => t.includes(`Mục thử ${k} cần xem`)), "2 thông báo cũ hơn không vẽ trên Trang chủ");
  xet(t.indexOf("Mục thử 1 cần xem") < t.indexOf("Mục thử 2 cần xem") && t.indexOf("Mục thử 2 cần xem") < t.indexOf("Mục thử 3 cần xem"), "mới nhất đứng trước");
  await bam("Xem tất cả 5 thông báo ›");
  xet(await doi("Cần trả lời"), "bấm «Xem tất cả» ⇒ màn Thông báo");
});

await kichBan("#1432 Hôm nay: số trên hình từng bé = mọi việc của riêng bé đang chờ Ba Mẹ (cả bài nộp), không tính mục chung cả nhà; duyệt xong số giảm khi quay lại", async () => {
  const dong = (id, loai, con, o = {}) => ({ id, loai, tieu: `Mục ${id}`, phu: "09:00", luc: "2026-10-23T02:00:00.000Z", con, so: 1, nut: "Xem", den: "/cho-duyet", ...o });
  const cdy = (ds) => ({ ds, soChuong: ds.length, soTab: ds.length, soTheoCon: {}, soCaNha: 0 });
  // chờ nhãn đọc màn hình của bé (tab đầu tiên khớp tên) đúng bằng `can`
  const nhanBe = async (ten, can) => { let v = null; for (let t = 0; t < 8000; t += 250) { v = await js(`document.querySelector('[role="tab"][aria-label^=${JSON.stringify(ten)}]')?.getAttribute("aria-label")`); if (v === can) return true; await sleep(250); }
    console.log(`    nhãn đang là «${v}»`); return false; };
  const caNha = dong("chung", "canh_bao", null), nop = dong("nop_bai:n1", "nop_bai", "c2"), xin = [dong("con_xin:x1", "con_xin", "c2"), dong("con_xin:x2", "con_xin", "c2")];
  kb["GET can-de-y"] = cdy([caNha, ...xin, nop]);
  await di("/hom-nay");
  await doi(HOM_NAY_TAI);
  xet(await nhanBe(BILL, `${BILL}, 3 việc chờ Ba Mẹ`), "Bill có 1 bài nộp + 2 lời xin ⇒ số 3");
  xet(await nhanBe(KEN, KEN), "chỉ có mục chung cả nhà ⇒ hình Bảo Anh không có số");
  kb["GET can-de-y"] = cdy([caNha, nop]);
  await bamChon('[role="tab"][aria-label^="Việc & quà"]');
  await doi("Việc mỗi ngày");
  await bamChon('[role="tab"][aria-label^="Hôm nay"]');
  xet(await nhanBe(BILL, `${BILL}, 1 việc chờ Ba Mẹ`), "trả lời xong hai lời xin, quay lại Hôm nay ⇒ còn 1 (bài nộp), không cần tải lại trang");
  kb["GET can-de-y"] = cdy([dong("mat_mang:m4", "mat_mang", null, { may: "m4", cacCon: ["c2"] })]);
  await di("/hom-nay");
  xet(await nhanBe(BILL, `${BILL}, 1 việc chờ Ba Mẹ`) && await nhanBe(KEN, KEN), "máy dùng chung mất mạng ⇒ chỉ bé nối với máy đó có số");
  kb["GET can-de-y"] = { status: 500, body: { error: "loi", message: "Lỗi máy chủ" } };
  await di("/hom-nay");
  xet(await nhanBe(BILL, `${BILL}, 1 việc chờ Ba Mẹ`) && await nhanBe(KEN, `${KEN}, 1 việc chờ Ba Mẹ`), "can-de-y lỗi ⇒ vẫn hiện số lời xin (gia-dinh › yeuCauCho)");
});

await kichBan("#1035: một bộ số «việc cần Ba Mẹ» — chấm Hôm nay = chuông «Cần trả lời» = Chờ duyệt «Cả nhà»; chấm Việc & quà = bài nộp + quà", async () => {
  const dong = (id, loai, tieu, nut, den, con = "c1") => ({ id, loai, tieu, phu: "09:00", luc: "2026-10-23T02:00:00.000Z", con, so: 1, nut, den });
  const cd = coBan["GET cho-duyet"];
  const ds = [dong("a:a1", "canh_bao", "Cảnh báo thử một", "Xem", "/canh-bao/a1"), dong("chua_bao_ve:m9", "chua_bao_ve", "Máy thử hai chưa được bảo vệ", "Sửa", "/may/m9", "c2"),
    dong(`con_xin:${cd.yeuCau[0].id}`, "con_xin", "Xin vay 15 sao", "Trả lời", "/cho-duyet", cd.yeuCau[0].child_id),
    dong(`nop_bai:${cd.nhiemVu[0].id}`, "nop_bai", "Ken nộp «Rửa chén sau bữa tối»", "Duyệt", "/cho-duyet"), dong("qua:ph2", "qua", "Ken đổi «Chọn món bữa tối»", "Trao quà", "/cho-duyet")];
  kb["GET can-de-y"] = { ds, so: { tong: 5, viecQua: 2, xin: 1, nopBai: 1, qua: 1, deY: 2 }, soChuong: 5, soTab: 5, soTheoCon: { c1: 2, c2: 1 }, soCaNha: 0 };
  kb["GET cho-duyet"] = { ...cd, nhiemVu: cd.nhiemVu.slice(0, 1), yeuCau: cd.yeuCau.slice(0, 1),
    phieu: [{ id: "ph2", child_id: "c1", ten: "Chọn món bữa tối", loai: "dac_quyen", diem: 50, ten_con: KEN, created_at: luc(30) }] };
  kb["GET thong-bao"] = { ...coBan["GET thong-bao"], canDeY: ds, soChuong: 5 };
  await di("/hom-nay");
  await doi("Khoá mọi máy");
  const nhan = async (t) => { for (let i = 0; i < 20; i++) { const v = await js(`document.querySelector('[role="tab"][aria-label^="${t}"]')?.getAttribute("aria-label")`); if (v && /\d/.test(v)) return v; await sleep(250); } return null; };
  // #1281: chấm tab Hôm nay = số chưa đọc (soChuaDoc); bản giả này không có soChuaDoc ⇒ như máy chủ trước #1281: so.tong
  xet((await nhan("Hôm nay")) === "Hôm nay, 5 thông báo chưa đọc", "chấm tab Hôm nay = 5 (= chuông)");
  xet((await nhan("Việc & quà")) === "Việc & quà, 2 việc chờ duyệt", "chấm Việc & quà = bài nộp + quà = 2");
  await di("/cho-duyet");
  xet(await doi("5 việc cần Ba Mẹ"), "Chờ duyệt «5 việc cần Ba Mẹ»");
  xet(/Cả nhà 5(?!\d)/.test(await chu()), "chip «Cả nhà 5»");
  xet(await doi("Cảnh báo thử một") && await doi("Cần để ý · 2"), "«Cần để ý» = dòng máy chủ (cảnh báo + máy chưa bảo vệ)");
  await di("/thong-bao");
  xet(await doi("Cần trả lời"), "Thông báo đã tải");
  xet(/Cần trả lời · cả nhà 5(?!\d)/.test(await chu()), "«Cần trả lời · cả nhà 5» (#1318: số của cả nhà)");
  // #1066: tab «Cần trả lời» chia nhóm theo loại — không lẫn việc, app, quà
  await bam("Cần trả lời");
  xet(await doi("Việc con nộp"), "#1066: «Cần trả lời» có nhóm «Việc con nộp»");
  {
    const t = (await chu()) ?? "", vt = (x) => t.indexOf(x);
    xet(["Việc con nộp", "Con xin vay sao", "Quà", "Máy & cảnh báo"].every((x) => vt(x) >= 0) && vt("Việc con nộp") < vt("Ken nộp «Rửa chén") && vt("Con xin vay sao") < vt("Xin vay 15 sao")
      && vt("Quà") < vt("Ken đổi «Chọn món") && vt("Máy & cảnh báo") < vt("Cảnh báo thử một") && vt("Máy & cảnh báo") < vt("Máy thử hai") && !t.includes("Trước đó"),
      "#1066: mỗi dòng nằm dưới đúng nhóm (việc · xin vay sao · quà · máy & cảnh báo), không chia «Hôm nay / Trước đó»");
  }
  // lời xin không phải app / web / vay ⇒ «Con xin khác»; xin mở web ⇒ «App & web con xin»
  const ds2 = [...ds, dong("con_xin:x9", "con_xin", "Xin phép đi chơi", "Trả lời", "/cho-duyet"), dong("con_xin:x8", "con_xin", "Xin mở youtube.com", "Trả lời", "/cho-duyet")];
  kb["GET thong-bao"] = { ...coBan["GET thong-bao"], canDeY: ds2, soChuong: 7 };
  await di("/thong-bao");
  await doi("Cần trả lời");
  await bam("Cần trả lời");
  xet(await doi("Con xin khác"), "#1066: có nhóm «Con xin khác»");
  {
    const t = (await chu()) ?? "", vt = (x) => t.indexOf(x);
    xet(vt("App & web con xin") >= 0 && vt("App & web con xin") < vt("Xin mở youtube.com") && vt("Xin mở youtube.com") < vt("Con xin vay sao")
      && vt("Con xin khác") < vt("Xin phép đi chơi") && vt("Con xin khác") > vt("Xin vay 15 sao"), "#1066: xin mở web ⇒ «App & web con xin», xin phép ⇒ «Con xin khác»");
  }
});

await kichBan("Đổi tab qua lại ×3 rồi về Hôm nay ⇒ vẫn bấm được + cuộn được (TestFlight build 10: Trang chủ đứng)", async () => {
  await di("/hom-nay");
  xet(await doi("Khoá mọi máy"), "Hôm nay đã tải");
  // màn đang mở = chữ đặc trưng của tab nằm trong khung nhìn (màn tab khác vẫn gắn nhưng trượt ra ngoài / ẩn)
  // (lỗi gốc chỉ có ở bản native — react-native-screens + native driver; web không tái hiện được, kịch bản này giữ hành vi đổi tab ở web.)
  const tab = (t) => `[role="tab"][aria-label^="${t}"]`;
  const DAU = { "Hôm nay": "Khoá mọi máy", "Việc & quà": "Việc mỗi ngày", "Báo cáo": "Sao kiếm, sao vay", "Cả nhà": "Người lớn trông con" };
  const dangMo = async (t) => { for (const het = Date.now() + 5000; Date.now() < het;) {
    if (await js(`[...document.querySelectorAll("div,span")].some((e) => e.innerText?.trim().startsWith(${JSON.stringify(DAU[t])}) && e.children.length <= 1 && (() => { const b = e.getBoundingClientRect();
      return b.width > 0 && b.left >= 0 && b.right <= innerWidth + 1 && b.top < innerHeight && b.bottom > 0 && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2) !== null && e.contains(document.elementFromPoint(b.x + b.width / 2, Math.min(b.y + b.height / 2, innerHeight - 1))); })())`)) return true;
    await goi("Input.dispatchMouseEvent", { type: "mouseWheel", x: 195, y: 420, deltaX: 0, deltaY: 400 }); await sleep(150); } return false; };
  let du = true; const saiTab = [];
  for (let r = 0; r < 3; r++) for (const t of ["Việc & quà", "Báo cáo", "Cả nhà", "Hôm nay"]) { await bamChon(tab(t)); const ok = await dangMo(t); if (!ok) saiTab.push(`${r}:${t}`); du = ok && du; await sleep(300); }
  xet(du, `mỗi lần bấm tab đều mở đúng tab (12 lần)${saiTab.length ? ` — sai ${saiTab.join(" ")}` : ""}`);
  await js(`document.querySelectorAll("div").forEach((e) => { if (e.scrollTop) e.scrollTop = 0; })`); await sleep(200);
  // bấm: điểm giữa chip «Bill» phải là chính nó (không bị màn tab khác trong suốt đè lên) và bấm thì đổi Con
  const chip = `() => [...document.querySelectorAll('[role="tab"]')].find((e) => e.innerText?.split("\\n").map((x) => x.trim()).includes(${JSON.stringify(BILL)}) && e.getBoundingClientRect().width > 0)`;     // #1263: hàng chọn bé hình tròn dưới tiêu đề
  const r = await viTriYen(chip);
  xet(!!r?.trung, "chip Con không bị lớp nào che (elementFromPoint trúng chip)");
  if (r) await nhanChuot(r);
  xet(await doi("Xin Ba Mẹ cho vay 15 sao"), "bấm chip Bill ⇒ hiện lời xin của Bill");
  // cuộn: về lại Bảo Anh (nhiều mục — Trang chủ của Bill vừa một màn, không có gì để cuộn) rồi lăn chuột giữa màn ⇒ khung cuộn của Hôm nay phải đổi vị trí
  const chipKen = await viTriYen(chip.replace(JSON.stringify(BILL), JSON.stringify("Bảo Anh")));   // #1134: chip ghi tên gọi (2 chữ cuối)
  if (chipKen) await nhanChuot(chipKen);
  await doi("Xin Ba Mẹ cho vay 20 sao");
  const khung = `(() => [...document.querySelectorAll("div")].filter((e) => e.scrollHeight > e.clientHeight + 40 && /(auto|scroll)/.test(getComputedStyle(e).overflowY)
    && e.innerText.includes("Khoá mọi máy") && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().left > -5 && e.getBoundingClientRect().left < 5).pop())()`;
  await js(`${khung}?.scrollTo(0, 0)`); await sleep(200);
  const dau = await js(`${khung}?.scrollTop ?? -1`);
  await goi("Input.dispatchMouseEvent", { type: "mouseWheel", x: 195, y: 420, deltaX: 0, deltaY: 500 });
  await sleep(600);
  const sau = await js(`${khung}?.scrollTop ?? -1`);
  xet(dau === 0 && sau > 0, `lăn chuột ⇒ Hôm nay cuộn (scrollTop ${dau} → ${sau})`);
});

// #1528: mở một tab từ màn NGOÀI nhóm tab là đẩy thêm một bản nhóm tab; lùi về bản đầu thì tab đang mở vẫn phải nằm trong khung nhìn (trước đây bản sau kéo
// Hôm nay của bản đầu ra ngoài mép trái, chỉ còn thanh tab).
for (const giam of [false, true]) await kichBan(`#1528 Mở tab từ màn khác rồi lùi về ⇒ Hôm nay còn nội dung${giam ? " (Giảm chuyển động)" : ""}`, async () => {
  // thấy được = điểm giữa chữ nằm trong khung nhìn, trúng đúng nó, và không lớp cha nào trong suốt
  const thay = async (dau, ms = 6000) => { for (let t = 0; t < ms; t += 200) { if (await js(`[...document.querySelectorAll("div,span")].some((e) => { if (e.children.length || !e.innerText?.trim().startsWith(${JSON.stringify(dau)})) return false;
    const b = e.getBoundingClientRect(), x = b.x + b.width / 2, y = b.y + b.height / 2; if (!b.width || x < 0 || x > innerWidth || y < 0 || y > innerHeight || !e.contains(document.elementFromPoint(x, y))) return false;
    for (let c = e; c; c = c.parentElement) if (Number(getComputedStyle(c).opacity) < 0.95) return false; return true; })`)) return true; await sleep(200); } return false; };
  const lui = async () => { await js("history.back()"); await sleep(700); };
  const HN = HOM_NAY_TAI;
  kb["GET thong-bao"] = { ...coBan["GET thong-bao"], ds: [tbDong("z1", "canh_bao", "Mở lịch sử dùng máy", "Thử đường", 1, { den: "/man-hinh/c1" }), tbDong("z2", "canh_bao", "Mở danh sách cảnh báo", "Thử đường", 2, { den: "/canh-bao" }),
    ...coBan["GET thong-bao"].ds] };
  kb["GET canh-bao"] = { ds: [] }; kb["GET con/c1/da-phat"] = { ds: [] };
  const moChuong = async () => { await bamChon('[aria-label^="Thông báo"]'); await doi("Thông báo của cả nhà"); };
  // [tên đường, các bước đi, đường + chữ của tab mở ra, số lần lùi]
  const DUONG = [
    ["Ví sao › Quà của con", async () => { await bamDauCo("Tự khoá lúc"); await doi("Ví sao của"); await bamChon('[aria-label^="Quà của"]'); }, "/diem-qua", "Đổi bé ở Hôm nay", 2],
    ["Thông báo › Chờ duyệt", async () => { await moChuong(); await bam(`${KEN} vừa nộp 3 nhiệm vụ`); }, "/cho-duyet", "Cả nhà", 2],
    ["Đã dùng gì › Không trừ sao", async () => { await bam("Xem hết ›"); await doi("Không trừ giờ chơi"); await bam("Không trừ giờ chơi"); }, "/chan", "App & web", 2],
    ["Lịch sử dùng máy › Báo cáo tuần", async () => { await moChuong(); await bam("Mở lịch sử dùng máy"); await doi("Cả tuần"); await bam("Cả tuần"); await doi("Báo cáo tuần"); await bam("Báo cáo tuần"); }, "/bao-cao", "Báo cáo", 3],
    ["Cảnh báo trống › Xem báo cáo tuần", async () => { await moChuong(); await bam("Mở danh sách cảnh báo"); await doi("Xem báo cáo tuần"); await bam("Xem báo cáo tuần"); }, "/bao-cao", "Báo cáo", 3],
  ];
  if (giam) await goi("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  try {
    for (const [ten, mo, toi, chuTab, lan] of giam ? DUONG.slice(0, 1) : DUONG) {
      await di("/hom-nay");
      if (!(await thay(HN))) { xet(false, `${ten}: Hôm nay chưa tải`); continue; }
      await mo();
      xet(await thay(chuTab) && (await js("location.pathname")) === toi, `${ten} ⇒ tới ${toi}`);
      for (let i = 0; i < lan; i++) await lui();
      xet((await js("location.pathname")) === "/hom-nay" && await thay(HN), `${ten} ⇒ lùi ${lan} lần ⇒ Hôm nay còn nội dung`);
    }
  } finally { if (giam) await goi("Emulation.setEmulatedMedia", { features: [] }); }
});

await kichBan("Báo cáo tuần ⇒ Xuất CSV", async () => {
  await di("/bao-cao");
  xet(await doi("Xuất báo cáo tuần (CSV cho Excel)"), "có nút Xuất báo cáo tuần (CSV)");
  await bam("Xuất báo cáo tuần (CSV cho Excel)");
  xet(await choGoi((x) => x.d === "con/c1/bao-cao/csv"), "tải CSV từ máy chủ");
});

await kichBan("#1529 Khối JS của màn về hỏng ⇒ tự nạp lại; hỏng mãi ⇒ câu báo + «Thử lại», không trắng trang, không tự tải lại vòng vòng", async () => {
  const VI = "Ví sao của", LOI = "Chưa tải được màn này";
  const moVi = async (hong) => { khoiHong = null; await goi("Network.clearBrowserCache"); await di("/hom-nay"); await doi(HOM_NAY_TAI); khoiHong = { mau: /\/\[con\]-/, ...hong }; await bamDauCo("Tự khoá lúc"); };
  try {
    await moVi({ kieu: "rong", con: 1 });
    xet(await doi(VI) && khoiHong.so === 1, "tệp về rỗng một lần ⇒ tự nạp lại, Ví sao mở được");
    await moVi({ kieu: "cham", con: 1 });
    await sleep(900);
    const luc1 = await chu();
    xet(!!luc1?.includes("Đang tải…") && !luc1.includes(LOI), `mạng chậm: đang chờ khối thì hiện «Đang tải…» («${luc1?.slice(0, 40)}»)`);
    xet(await doi(VI) && !(await chu()).includes("Đang tải…"), "mạng chậm: khối về ⇒ Ví sao mở, hết «Đang tải…»");
    for (const kieu of ["rong", "html"]) {
      await moVi({ kieu, con: 99 });
      xet(await doi(LOI) && (await chu()).includes("Thử lại"), `${kieu === "rong" ? "tệp luôn rỗng" : "máy chủ đã bỏ bản cũ (trả index.html)"} ⇒ câu báo + «Thử lại»`);
      const so = khoiHong.so; await sleep(2500);
      xet(khoiHong.so === so && so === 3 && (await chu()).includes(LOI), `dừng sau 3 lượt nạp, không tự tải lại (${so} → ${khoiHong.so})`);
      khoiHong = null; await bam("Thử lại");
      xet(await doi(VI), "tải được rồi ⇒ bấm «Thử lại» mở đúng màn đang xem");
    }
    // lỗi trong màn (không phải thiếu mã): dựng lại màn là đủ, không tải lại trang
    const vi = kb["GET con/c1/vi-sao"];
    await di("/hom-nay"); await doi(HOM_NAY_TAI); kb["GET con/c1/vi-sao"] = { ...vi, lichSu: 5, so: 5, phieu: null }; await js("window.__cu = 1"); await bamDauCo("Tự khoá lúc");
    xet(await doi("Màn này đang bị lỗi"), "màn lỗi lúc dựng ⇒ câu báo, không trắng trang");
    kb["GET con/c1/vi-sao"] = vi; await bam("Thử lại");
    xet(await doi(VI) && (await js("window.__cu")) === 1, "dữ liệu đúng lại ⇒ «Thử lại» dựng lại màn, không tải lại trang");
  } finally { khoiHong = null; }
});

await kichBan("#1283 Cài đặt thông báo: không còn «Giờ yên lặng»; bật / tắt nhóm ⇒ lưu không gửi yenLang, báo đã tắt", async () => {
  await di("/thong-bao/cai-dat");
  await doi("Con đổi sao lấy quà");
  const c = await chu();
  xet(!c.includes("Giờ yên lặng") && !c.includes("Không rung") && !c.includes("Cảnh báo vẫn báo ngay") && !c.includes("Kết thúc"), "không còn mục Giờ yên lặng (công tắc, Bắt đầu / Kết thúc)");
  xet(!(await coChon('[role="switch"][aria-label="Giờ yên lặng"]', 500)), "không còn công tắc Giờ yên lặng");
  nhatKy.length = 0;
  await bamChon('[role="switch"][aria-label="Con đổi sao lấy quà"]');
  xet(await choGoi((x) => x.d === "thong-bao/cai-dat" && x.m === "POST" && x.body?.tat?.includes("qua") && x.body?.tat?.includes("thanh_tich") && !("yenLang" in (x.body ?? {}))), "tắt nhóm qua, giữ nhóm đã tắt, không gửi yenLang");
  xet(await doi("Tắt: Con đổi sao lấy quà"), "báo đã tắt");
});

await kichBan("#1038 Trợ năng: hàng trong Cả nhà có tên đọc; công tắc thông báo role=switch + aria-checked đổi theo trạng thái", async () => {
  await di("/cai-dat");
  await doi("Người lớn trông con");
  xet(await coChon('[role="button"][aria-label*="Người tạo nhà · tài khoản của bạn"]'), "hàng người lớn đọc tên + vai");
  xet(await coChon('[role="button"][aria-label^="Tài khoản, Tên, mật khẩu"]'), "#1066: hàng «Tài khoản» đọc tiêu đề + phụ đề");
  xet(await coChon('[role="button"][aria-label^="Thông báo, "]'), "hàng «Thông báo» đọc tiêu đề + phụ đề");
  xet(await coChon('[role="button"][aria-label="Hỏi AiiGrow, Nhắn tin, câu hỏi hay gặp"]'), "hàng «Hỏi AiiGrow» đọc đúng chữ hiện");
  xet(await coChon('[role="button"][aria-label="Mời người nhà"]') && await coChon('[role="button"][aria-label="Đăng xuất"]'), "nút «Mời người nhà», «Đăng xuất» có tên đọc");
  await di("/thong-bao/cai-dat");
  await doi("Con xin vay sao");
  xet(await coChon('[role="switch"][aria-label="Con xin vay sao"][aria-checked="true"]'), "công tắc nhóm đang nhận: aria-checked=true");
  await bamChon('[role="switch"][aria-label="Con xin vay sao"]');
  await sleep(500);
  xet(await coChon('[role="switch"][aria-label="Con xin vay sao"][aria-checked="false"]'), "tắt xong: aria-checked=false");   // #1283: trước kiểm trên công tắc Giờ yên lặng (đã bỏ)
});

await kichBan("#970 Cài đặt thông báo: công tắc riêng «Con xin vay sao» / «Con xin thêm app / web»", async () => {
  kb["GET thong-bao/cai-dat"] = { yenLang: { bat: false, tu: "22:00", den: "06:30" }, tat: ["thanh_tich"] };
  await di("/thong-bao/cai-dat");
  xet(await doi("Con xin thêm app / web") && await doi("Con xin vay sao"), "hai công tắc riêng");
  await bamChon('[role="switch"][aria-label="Con xin thêm app / web"]');
  xet(await choGoi((x) => x.d === "thong-bao/cai-dat" && x.m === "POST" && x.body?.tat?.includes("xin_app") && !x.body?.tat?.includes("yeu_cau")), "tắt riêng nhóm xin_app");
});

await kichBan("#1037 Cài đặt thông báo: công tắc «Con xin mở tệp trên máy», «Máy mất mạng»", async () => {
  await di("/thong-bao/cai-dat");
  xet(await doi("Con xin mở tệp trên máy") && await doi("Máy mất mạng"), "hai công tắc mới");
  await bamChon('[role="switch"][aria-label="Con xin mở tệp trên máy"]');
  xet(await choGoi((x) => x.d === "thong-bao/cai-dat" && x.m === "POST" && x.body?.tat?.includes("mo_tep") && x.body?.tat?.includes("thanh_tich")), "tắt nhóm mo_tep, giữ nhóm đã tắt");
  nhatKy.length = 0;
  await bamChon('[role="switch"][aria-label="Máy mất mạng"]');
  xet(await choGoi((x) => x.d === "thong-bao/cai-dat" && x.m === "POST" && x.body?.tat?.includes("mat_mang")), "tắt nhóm mat_mang");
});

await kichBan("#970 Báo cáo: «Chỉnh giờ chơi ›» mở màn đặt giờ chơi của bé (#1064 chỉ chỉnh ở Hồ sơ bé); trang đã dùng có nút «Đặt giờ chơi»", async () => {
  await di("/bao-cao");
  await doi("Chỉnh giờ chơi ›");
  xet(!(await chu()).includes("Giờ chơi mỗi ngày ›"), "Báo cáo không còn chữ «Giờ chơi mỗi ngày ›» như một cài đặt");
  await bam("Chỉnh giờ chơi ›");
  xet(await choGoi((x) => x.d === "con/c1/gio-choi" && x.m === "GET") && await doi("Mỗi ngày chơi bao lâu?") && !(await chu()).includes("đã dùng gì"), "link mở màn Giờ chơi của bé, không rơi vào trang đã dùng");
  await di("/da-dung/c1");
  await doi("Đặt giờ chơi");
  await bam("Đặt giờ chơi");
  xet(await doi("Mỗi ngày chơi bao lâu?"), "nút «Đặt giờ chơi» ⇒ màn đặt giờ của bé");
});

await kichBan("#1064 Báo cáo: chọn tuần «‹ Tuần này ›» lùi từng tuần (?lui=N), lọc theo máy khi bé có ≥ 2 máy (?may=)", async () => {
  const BC = coBan["GET con/c1/bao-cao"];
  // hôm nay thứ Tư 21/10: tuần này 25 + 30 + 45 = 100 phút, cùng kỳ tuần trước 3 × 40 = 120 ⇒ «Ít hơn cùng kỳ tuần trước 20 phút»
  kb["GET con/c1/bao-cao"] = { ...BC, homNay: "2026-10-21", may: [{ id: "m1", ten: "Laptop của Bảo Anh" }, { id: "m2", ten: "Máy bàn" }], mayChon: null,
    tuanNay: { ...BC.tuanNay, saoVay: 30 },
    tuanTruoc: { ...BC.tuanTruoc, giaiTriTheoNgay: ["2026-10-12", "2026-10-13", "2026-10-14", "2026-10-15", "2026-10-16", "2026-10-17", "2026-10-18"].map((ngay) => ({ ngay, phut: 40 })) } };
  await di("/bao-cao");
  const vien = () => js(`[...document.querySelectorAll('[aria-label="Tuần trước đó"]')].filter((e) => e.getBoundingClientRect().width > 0).pop()?.nextElementSibling?.innerText?.trim()`);
  await doi("Sao kiếm, sao vay");
  xet(await vien() === "Tuần này", "viên chọn tuần mở ở «Tuần này»");
  xet(!(await chu()).includes("7 ngày qua"), "không còn viên «7 ngày qua» trông như nút");
  xet(await js(`!![...document.querySelectorAll('[aria-label="Tuần sau"]')].find((e) => e.getAttribute("aria-disabled") === "true")`), "«Tuần sau» tắt khi đang ở tuần này");
  xet(await doi("Ít hơn cùng kỳ tuần trước 20 phút"), "tuần dở so cùng kỳ tuần trước (cùng số ngày từ thứ Hai)");
  await bamChon('[aria-label="Tuần trước đó"]');
  xet(await choGoi((x) => x.d === "con/c1/bao-cao" && x.q === "?lui=1"), "lùi một tuần ⇒ GET bao-cao?lui=1");
  for (let t = 0; t < 30 && await vien() !== "Tuần trước"; t++) await sleep(200);
  xet(await vien() === "Tuần trước", "viên đổi thành «Tuần trước»");
  await bamChon('[aria-label="Tuần trước đó"]');
  xet(await choGoi((x) => x.d === "con/c1/bao-cao" && x.q === "?lui=2") && await doi("2 tuần trước"), "lùi tiếp ⇒ ?lui=2, «2 tuần trước»");
  xet(await doi("trong tuần 19/10 – 25/10"), "tuần cũ ghi rõ khoảng ngày");
  await bamChon('[aria-label="Tuần sau"]');
  xet(await choGoi((x) => x.d === "con/c1/bao-cao" && x.q === "?lui=1" && nhatKy.filter((y) => y.q === "?lui=1").length >= 2), "tới một tuần ⇒ ?lui=1");
  // lọc máy
  xet(await doi("Mọi máy"), "bé có 2 máy ⇒ chip «Mọi máy» + từng máy");
  await bam("Laptop");
  xet(await choGoi((x) => x.d === "con/c1/bao-cao" && x.q === "?lui=1&may=m1"), "chọn máy ⇒ ?lui=1&may=m1");
  xet(await doi("Giờ chơi của Bảo Anh trên Laptop"), "tiêu đề thẻ nêu máy (bỏ «của <bé>»)");
  await bam("Xuất báo cáo tuần (CSV cho Excel)");
  xet(await choGoi((x) => x.d === "con/c1/bao-cao/csv" && x.q === "?lui=1&may=m1"), "CSV theo tuần + máy đang xem");
  xet(await doi("Sao tính chung mọi máy của bé"), "nói rõ sao không chia theo máy");
  // một máy ⇒ không có chip máy
  kb["GET con/c1/bao-cao"] = { ...BC, may: [{ id: "m1", ten: "Laptop" }] };
  await di("/bao-cao?con=c1");
  await doi("Sao kiếm, sao vay");
  xet(!(await chu()).includes("Mọi máy"), "bé một máy ⇒ không có lọc máy");
});

await kichBan("Hồ sơ Con: mục «Liên kết AiiRob» hiện mã <family_id>.<child_id> + nút Sao chép mã; lỗi tải mã không làm hỏng màn", async () => {
  await goi("Browser.grantPermissions", { origin: GOC, permissions: ["clipboardReadWrite", "clipboardSanitizedWrite"] });
  await di("/ho-so/c1");
  xet(await doi("Liên kết AiiRob"), "có mục Liên kết AiiRob");
  xet(await doi("AiiRob là app học cùng robot Rob của AiiLab, có tiếng Anh và nhiều khoá khác (không bắt buộc)") && await doi(`bấm «Sao chép mã», dán vào AiiRob. Bài đạt sẽ tự cộng sao cho ${KEN}.`), "#1066, #1436: giải thích AiiRob là gì + cách dùng mã");
  xet(!((await chu()) ?? "").includes(MA_AIIROB), "chuỗi mã dài không hiện làm nội dung chính");
  xet(nhatKy.some((x) => x.m === "GET" && x.d === "con/c1/lien-ket-aiirob"), "gọi GET con/c1/lien-ket-aiirob");
  await bam("Sao chép mã");
  xet((await js("navigator.clipboard.readText().catch(() => null)")) === MA_AIIROB, "Sao chép ⇒ mã vào bộ nhớ tạm");
  xet(await doi("Đã sao chép mã"), "báo đã sao chép");
  kb["GET con/c1/lien-ket-aiirob"] = { status: 500, body: { error: "loi", message: "Lỗi máy chủ" } };
  await di("/ho-so/c1");
  xet(await doi("Sao & phút chơi"), "lỗi tải mã: màn hồ sơ vẫn hiện");
  await sleep(800);
  xet(!(await chu())?.includes("Liên kết AiiRob"), "lỗi tải mã: ẩn mục liên kết");
});

await kichBan("Hôm nay: thẻ số sao (145 sao, không nợ) + một nút «Khoá máy» (#421 — không còn «Cho vay sao»); đang chơi; app mới chờ xếp; không chữ cũ", async () => {
  await di("/hom-nay");
  // #1134 (Nghi 10/12, bm2-trang-chu): thẻ đầu còn giờ tự khoá theo số sao, không in lại số sao. #1263 (11/12): hàng chọn bé hình tròn có lại
  // viên sao dưới tên ⇒ «145 sao» chỉ được nằm trong hàng chọn bé (role=tablist)
  xet(await doi("Tự khoá lúc"), "thẻ đầu: «Tự khoá lúc …» (chưa nợ, đang chơi)");
  xet(!(await chuNgoaiHang()).includes("145 sao") && (await js(`[...document.querySelectorAll('[role="tablist"]')].some((e) => e.innerText.includes("145 sao"))`)),
    "#1134/#1263: viên sao chỉ ở hàng chọn bé, thẻ đầu không in lại số sao");
  xet(/\d+\/\d+ việc\s*Đã làm/.test(await chu()) && (await chu()).includes("Đã chơi"), "#509: hai ô số «Đã chơi» + «x/y việc · Đã làm» (Bàn bm2-trang-chu v44)");
  xet((await chu()).includes("đã dùng gì hôm nay"), "mục «<Con> đã dùng gì hôm nay» (bàn bm2-trang-chu@v35 — thay chip «Roblox · Laptop»)");
  { const cu = await chuCu(); xet(!cu.length, `không còn chữ cũ (${cu.join(", ")})`); }
  xet(await doi("Khoá mọi máy"), "thẻ hero có nút «Khoá máy»");
  xet(!(await chu()).includes("Cho vay sao"), "#421: thẻ hero không còn nút «Cho vay sao»");
  // app mới chưa xếp: chỉ hiện khi là mục gấp nhất (N8 — «Cần Ba Mẹ để ý» chỉ 1 mục)
  kb["GET tuan-thu"] = { ds: coBan["GET tuan-thu"].ds.map((m) => ({ ...m, baoVe: "day_du", baoVeThieu: [] })) };
  kb["GET canh-bao"] = { ds: [] };
  await di("/hom-nay");
  xet(await doi("3 app mới chờ Ba Mẹ xếp"), "không còn việc gấp hơn ⇒ app mới chưa xếp hiện ở Hôm nay");
  await bam("3 app mới chờ Ba Mẹ xếp");
  xet(await doi("đang ở chế độ"), "app mới ⇒ mở tab Chặn để xếp (Trang chủ 14/11 không chặn một chạm nữa — N8)");
});

await kichBan("#1151 Giao việc chia 4 mục Học / Vận động / Giúp Ba Mẹ / Khác: mục Khác hiện việc Ba Mẹ tự thêm, chọn ＋ gửi đúng mã; Khác trống nói rõ", async () => {
  nhatKy.length = 0;
  await di("/giao-nv?con=c2");
  xet(await choGoi((x) => x.d === "nhiem-vu/danh-muc" && x.m === "GET" && x.q === "?con=c2&khac=1"), "Giao việc xin cả mục «Khác» (?khac=1)");
  for (const tab of ["📚 Học", "🏃 Vận động", "🏠 Giúp Ba Mẹ", "🧩 Khác"]) xet(await doi(tab), `có tab «${tab}»`);
  await bam("🧩 Khác");
  xet(await doi("Tưới cây ngoài ban công"), "mục Khác: việc Ba Mẹ tự thêm");
  xet(await doi(`${BILL} đang làm việc này`), "mục Khác: việc con đã có ⇒ «Đã có»");
  await bamChon(nhanNut("Tưới cây ngoài ban công, 12 sao"));
  nhatKy.length = 0;
  await bam(`Thêm 1 việc cho ${BILL}`);
  xet(await choGoi((x) => x.d === "nhiem-vu/danh-muc" && x.m === "POST" && x.body?.con === "c2" && x.body?.viec?.[0] === "nv:t-k1" && x.body.viec.length === 1),
    "chọn việc mục Khác ⇒ gửi mã nv:<id> cho đúng Con");
  // Khác trống ⇒ dòng giải thích, không danh sách rỗng
  kb["GET nhiem-vu/danh-muc"] = { muc: [...coBan["GET nhiem-vu/danh-muc"].muc.slice(0, 3), { ma: "khac", ten: "Khác", soViec: 0, chuDe: [{ ma: "khac", ten: "Khác", viec: [] }] }] };
  await di("/giao-nv?con=c1");
  await doi("🧩 Khác");
  await bam("🧩 Khác");
  xet(await doi("Chưa có việc nào ở mục Khác"), "mục Khác trống: nói mục này chứa gì");
});

await kichBan("#1221 Giao việc dùng kho việc như Lần đầu: Giúp Ba Mẹ có dòng «Xem thêm N việc», mở ra chọn được việc kho, gửi đúng mã", async () => {
  await di("/giao-nv?con=c2");
  await doi("🏠 Giúp Ba Mẹ");
  await bam("🏠 Giúp Ba Mẹ");
  xet(await doi("Xem thêm 2 việc") && await doi("1 chủ đề"), "Giúp Ba Mẹ: dòng «Xem thêm 2 việc · 1 chủ đề»");
  xet(!(await chu()).includes("Xếp ngay ngắn kệ giày dép"), "kho Xem thêm thu gọn sẵn");
  await bamChon('[aria-label^="Xem thêm 2 việc"]');
  xet(await doi("Xếp ngay ngắn kệ giày dép, đánh xi hoặc lau bụi giày dép"), "bấm «Xem thêm» ⇒ hiện việc kho theo chủ đề");
  await bamChon(nhanNut("Kiểm tra và tắt toàn bộ quạt, bóng đèn khi ra khỏi phòng, 5 sao"));
  xet(await doi("Đã chọn 1"), "chọn việc trong kho Xem thêm ⇒ dòng nói «Đã chọn 1»");
  nhatKy.length = 0;
  await bam(`Thêm 1 việc cho ${BILL}`);
  xet(await choGoi((x) => x.d === "nhiem-vu/danh-muc" && x.m === "POST" && x.body?.viec?.[0] === "giup_10_6" && x.body.viec.length === 1), "gửi đúng mã kho giup_10_6");
});

// #1328 (Nghi 15/12, Bàn them-1jii7k19@v16 + «Thêm quà như D» + «Việc trống như D»): ba màn cùng một kiểu chọn
await kichBan("#1328 Giao việc / Thêm quà / Việc trống giống Bàn: dòng bé → «Tự đặt …» → tab mục → MỘT thẻ gợi ý; đáy «Chọn … để thêm» / «Thêm N … cho <bé>»", async () => {
  // 1. Giao việc: bỏ Grow / «Chạm ＋» / link đáy; dòng bé → «Tự đặt việc» → tab mục → thẻ «Học · việc gợi ý»
  await di("/giao-nv?con=c2");
  xet(await doi(`${BILL} làm xong được sao`) && await doi("Học · việc gợi ý"), "Giao việc: MỘT thẻ «Học · việc gợi ý / <bé> làm xong được sao»");
  let c = await chu();
  xet(!c.includes("Một ngày của") && !c.includes("Chạm ＋") && !c.includes("+ Ba Mẹ tự thêm việc") && !c.includes("Đọc và học bài"), "bỏ Grow, «Chạm ＋ để chọn việc», link «+ Ba Mẹ tự thêm việc», đầu nhóm chủ đề");
  const thuTu = await js(`(() => { const e = [...document.querySelectorAll("div,span")].filter((x) => x.innerText?.trim() === "Tự đặt việc" && x.getBoundingClientRect().width > 0).pop();
    const be = [...document.querySelectorAll('[aria-label^="Đang xem "]')].filter((x) => x.getBoundingClientRect().width > 0).pop(); const tab = [...document.querySelectorAll('[role="tab"][aria-label="📚 Học"]')].filter((x) => x.getBoundingClientRect().width > 0).pop();
    if (!e || !be || !tab) return "thiếu " + [!!be, !!e, !!tab].join("/"); const y = (x) => Math.round(x.getBoundingClientRect().top);
    return y(be) < y(e) && y(e) < y(tab) ? "ok" : [y(be), y(e), y(tab)].join("/"); })()`);
  xet(thuTu === "ok", `thứ tự: dòng bé → «Tự đặt việc» → tab mục (${thuTu})`);
  xet(await doi("Chọn việc để thêm"), "chưa chọn ⇒ nút mờ «Chọn việc để thêm»");
  await bam("Tự đặt việc");
  xet(await doi("Tên việc"), "«Tự đặt việc» ⇒ form tự đặt việc");
  // 2. Thêm quà: tiêu đề «Thêm quà» + dòng bé, «Tự đặt quà nhà», MỘT thẻ quà nhà, dòng như dòng việc
  await di("/vi/qua-thu-vien?con=c1");
  xet(await doi("Quà nhà · không tốn tiền") && await doi("Chọn quà để thêm") && await doi("Tự đặt quà nhà"), "Thêm quà: «Tự đặt quà nhà» + thẻ «Quà nhà · không tốn tiền» + nút mờ «Chọn quà để thêm»");
  xet(await coChon(`[aria-label^="Đang xem ${KEN},"]`), "Thêm quà: dòng bé (tên · sao) dưới tiêu đề");
  xet(await js(`document.querySelector('[aria-label="Chọn món bữa tối, 50 sao, đã có"]')?.getAttribute("aria-disabled") === "true"`), "quà đã có ⇒ «✓ Đã có», không chọn được");
  await bamChon('[aria-label="Đi ăn kem, 100 sao"]');
  xet(await doi(`Thêm 1 quà cho ${KEN}`), "chọn 1 quà ⇒ nút «Thêm 1 quà cho <bé>»");
  nhatKy.length = 0;
  await bam(`Thêm 1 quà cho ${KEN}`);
  xet(await choGoi((x) => x.d === "qua/thu-vien" && x.m === "POST" && x.body?.mau?.length === 1 && x.body.mau[0] === "an_kem"), "gửi đúng quà đã chọn");
  // 3. Việc & quà khi bé chưa có việc: dòng nhỏ → «Tự đặt việc» → tab mục → thẻ việc gợi ý, chọn ngay tại tab
  kb["GET nhiem-vu"] = { ds: [] };
  kb["GET cho-duyet"] = { ...coBan["GET cho-duyet"], nhiemVu: [] };
  await di("/diem-qua");
  xet(await doi("còn trống · chọn vài việc để bắt đầu") && await doi("Học · việc gợi ý"), "Việc trống: dòng nhỏ + thẻ việc gợi ý ngay trong tab");
  c = await chu();
  xet(!c.includes("Chọn từ danh sách") && !c.includes("Tự đặt một việc") && c.includes("Tự đặt việc") && c.includes("Chọn việc để thêm"), "bỏ 2 thẻ lối đi; có «Tự đặt việc» + nút mờ «Chọn việc để thêm»");
  await bamChon(nhanNut("Đọc sách 20 phút, 10 sao"));
  xet(await doi("Thêm 1 việc cho "), "chọn 1 việc ⇒ «Thêm 1 việc cho <bé>»");
  kb["GET nhiem-vu"] = { ds: [nvMoi("t-dm0", "Đọc sách 20 phút", "hoc_tap", 10, "ghi_am")] };
  nhatKy.length = 0;
  await bamBatDau("Thêm 1 việc cho");
  xet(await choGoi((x) => x.d === "nhiem-vu/danh-muc" && x.m === "POST" && x.body?.viec?.length === 1 && x.body.viec[0] === "hoc_1"), "gửi đúng việc đã chọn");
  xet(await doi("Việc mỗi ngày") && await doi("Vừa thêm ·") && !(await chu()).includes("còn trống"), "thêm xong ⇒ hiện danh sách việc như thường, việc vừa thêm ghi «Vừa thêm»");
});

await kichBan("Giao việc từ danh mục (thiết kế 14/11, #1328): đúng Con đang chọn ⇒ chọn việc ⇒ «Thêm N việc cho <Con>»; Ba Mẹ tự thêm: tên ngắn bị chặn", async () => {
  await di("/giao-nv?con=c2");
  xet(await doi("Đọc sách 20 phút"), "mở danh mục việc (mục Học)");
  xet(await doi(`${BILL} làm xong được sao`), "giao cho đúng Con đang xem (Bill)");
  xet(await doi("Chọn việc để thêm"), "#1328: chưa chọn việc ⇒ nút mờ «Chọn việc để thêm»");
  await bamChon(nhanNut("Đọc sách 20 phút, 10 sao"));
  await bamChon(nhanNut("Học 1 bài với AiiRob, 20 sao"));
  xet(await doi(`Thêm 2 việc cho ${BILL}`), "chọn 2 việc ⇒ nút đếm đúng");
  nhatKy.length = 0;
  await bam(`Thêm 2 việc cho ${BILL}`);
  xet(await choGoi((x) => x.d === "nhiem-vu/danh-muc" && x.m === "POST" && x.body?.con === "c2" && x.body?.viec?.length === 2), "gửi danh mục + Con + đúng các việc đã chọn");
  await di("/giao-nv/tu-dat?con=c2");
  await doi("Tên việc");
  await go("Tên việc", "1");
  xet(await doi("ít nhất 3 ký tự"), "tên 1 ký tự: báo lỗi rõ");
  await go("Tên việc", "Dọn bàn học");
  await sleep(300);
  nhatKy.length = 0;
  await bam("Thêm việc");
  xet(await choGoi((x) => x.d === "nhiem-vu" && x.m === "POST" && x.body?.ten === "Dọn bàn học" && Array.isArray(x.body?.giao_cho) && x.body.giao_cho[0] === "c2" && x.body?.diem === 10),
    "gửi việc riêng cho đúng Con, có số sao");
});

await kichBan("#1161 Lần đầu · Chọn quà: quà nhà không còn «Đang có», «＋» / «✓ Đã thêm»; form Tạo quà nhà chuẩn (Tên · Hình · Giá sao chip + «＋» · «Con đổi bao nhiêu lần cũng được»), gợi ý từ máy chủ, trần 9.999", async () => {
  const quaCu = kb["GET qua"];
  kb["GET qua"] = { ds: [...(quaCu?.ds ?? []), { id: "q-bt", ten: "Chọn món bữa tối", loai: "dac_quyen", diem: 50, sao: 50, mau: "bua_toi", menh_gia: null, ton_kho: null, toi_da_thang: null, chi_cuoi_tuan: false, bat: true }] };
  try {
  await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify({ conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }] }))})`);
  await goi("Page.navigate", { url: `${GOC}/thiet-lap/qua` });
  await doi("Thêm quà này");
  const c = await chu();
  xet(!c.includes("Đang có"), "quà nhà không còn «Đang có: N»");
  xet(c.includes("Con đổi bao nhiêu lần cũng được") && !c.includes("Tự chọn…"), "form chuẩn: dòng «Con đổi bao nhiêu lần cũng được», không còn chip «Tự chọn…»");
  xet(await coChon('[aria-label="Chọn món bữa tối đã thêm"]') && await coChon('[aria-label="Thêm Đi ăn kem"]'), "quà đã có ⇒ «✓ Đã thêm»; quà chưa có ⇒ «＋»");
  xet(c.includes("Gợi ý, chạm để điền") && c.includes("Đi xem phim") && !(await coChon('[aria-label="Điền Chọn món bữa tối"]', 600)), "gợi ý lấy từ máy chủ (GET qua/goi-y), quà đã có thì ẩn");
  // chạm «＋» quà nhà ⇒ «✓ Đã thêm», nút cuối đếm 1 quà
  await bamChon('[aria-label="Thêm Đi ăn kem"]');
  xet(await coChon('[aria-label="Bỏ chọn Đi ăn kem"]') && await doi("Xong, thêm 1 quà"), "chạm «＋» ⇒ «✓ Đã thêm», «Xong, thêm 1 quà»");
  // gợi ý ⇒ điền tên + giá + hình; «Thêm quà này» gửi đúng sao, hình, loại
  nhatKy.length = 0;
  await bamChon('[aria-label="Điền Đồ chơi nhỏ"]');
  await sleep(300);
  xet(await js(`[...document.querySelectorAll("input")].find((e) => e.getAttribute("aria-label") === "Tên quà")?.value`) === "Đồ chơi nhỏ", "chạm gợi ý ⇒ điền tên quà");
  xet(await coChon('[role="radio"][aria-label="200 sao"][aria-checked="true"]'), "chạm gợi ý ⇒ chọn đúng giá sao máy chủ");
  await bam("Thêm quà này");
  xet(await choGoi((x) => x.d === "qua" && x.m === "POST" && x.body?.ten === "Đồ chơi nhỏ" && x.body?.sao === 200 && x.body?.loai === "qua" && x.body?.hinh === "do_choi" && x.body?.apCho?.[0] === "c1" && !("soLuong" in x.body) && !("tonKho" in x.body)),
    "gửi quà nhà: tên, 200 sao, hình, loại theo gợi ý, áp cho con — không số lượng");
  // «＋» nhập số sao 1500 (trên 999 cũ) + tối đa 4 lần/tháng
  nhatKy.length = 0;
  await go("Tên quà", "Đi bơi cuối tuần");
  await bamChon('[aria-label="Tự nhập số sao"]');
  await sleep(300);
  await go("Số sao", "1500");
  await sleep(200);
  xet(!(await chu()).includes("Tối đa"), "1500 sao hợp lệ (trần máy chủ 9.999, không còn chặn 999)");
  await bamChon('[aria-label="Giới hạn số lần mỗi tháng"]');
  await sleep(200);
  await go("Số lần mỗi tháng", "4");
  await bam("Thêm quà này");
  xet(await choGoi((x) => x.d === "qua" && x.m === "POST" && x.body?.ten === "Đi bơi cuối tuần" && x.body?.sao === 1500 && x.body?.toiDaThang === 4), "gửi 1500 sao + tối đa 4 lần/tháng");
  } finally { kb["GET qua"] = quaCu; }
});

await kichBan("#1152 «Con nộp bằng» tick nhiều cách (ít nhất một), không có «Video» (#1159) — Thêm việc gửi bang_chung_ds, Sửa việc đổi danh sách", async () => {
  const NOP4 = ["Ảnh", "Ghi âm", "Chữ", "Bấm «Xong»"];          // chỉ ô «Con nộp bằng» (chip «Áp cho» cũng là checkbox)
  const nopChon = () => js(`[...document.querySelectorAll('[role="checkbox"]')].filter((e) => e.getBoundingClientRect().width > 0 && ${JSON.stringify(NOP4)}.includes(e.getAttribute("aria-label")) && e.getAttribute("aria-checked") === "true").map((e) => e.getAttribute("aria-label")).join(",")`);
  await di("/giao-nv/tu-dat?con=c2");
  await doi("Con nộp bằng");
  xet(await nopChon() === "Ảnh", "mặc định tick «Ảnh»");
  xet(!(await coChon('[aria-label="Video"]', 300)), "không có ô «Video»");
  await bamChon('[aria-label="Ghi âm"][role="checkbox"]');
  xet(await nopChon() === "Ảnh,Ghi âm", "tick thêm «Ghi âm» ⇒ hai ô cùng tick");
  await bamChon('[aria-label="Ảnh"][role="checkbox"]');
  await bamChon('[aria-label="Ghi âm"][role="checkbox"]');
  xet(await nopChon() === "Ghi âm", "bỏ tick tới ô cuối ⇒ vẫn giữ ít nhất một cách");
  await bamChon('[aria-label="Ảnh"][role="checkbox"]');
  await go("Tên việc", "Tập đàn 15 phút");
  await sleep(300);
  nhatKy.length = 0;
  await bam("Thêm việc");
  xet(await choGoi((x) => x.d === "nhiem-vu" && x.m === "POST" && x.body?.ten === "Tập đàn 15 phút" && x.body?.bang_chung === "anh"
    && JSON.stringify(x.body?.bang_chung_ds) === JSON.stringify(["anh", "ghi_am"])), "gửi bang_chung_ds [anh, ghi_am] + bang_chung = cách đầu");
  await di("/giao-nv/sua?id=t0");
  await doi("Lưu việc «Dọn phòng»");
  xet(await nopChon() === "Ảnh", "Sửa việc: điền sẵn cách nộp của việc");
  await bamChon('[aria-label="Chữ"][role="checkbox"]');
  nhatKy.length = 0;
  await bam("Lưu việc «Dọn phòng»");
  xet(await choGoi((x) => x.d === "nhiem-vu/t0/luu" && x.m === "POST" && JSON.stringify(x.body?.sua?.bang_chung_ds) === JSON.stringify(["anh", "van_ban"]) && x.body?.sua?.bang_chung === "anh"),
    "Sửa việc: gửi danh sách cách nộp mới");
});

await kichBan("#1150 Form việc chuẩn (Thêm việc · Sửa việc): Mục không bắt buộc, chip «Khác» hiện ô tên mục; Sao «＋» nhập 1–1000, số sai báo tại ô và không lưu", async () => {
  const MUC4 = ["Học", "Vận động", "Giúp Ba Mẹ", "Khác"];
  const mucChon = () => js(`[...document.querySelectorAll('[role="radio"]')].filter((e) => e.getBoundingClientRect().width > 0 && ${JSON.stringify(MUC4)}.includes(e.getAttribute("aria-label")) && e.getAttribute("aria-checked") === "true").map((e) => e.getAttribute("aria-label")).join(",")`);
  // 1. Thêm việc: chưa chọn mục; «Khác» ⇒ ô «Tên mục»; bỏ chọn ⇒ gửi bo null, nhóm «khac»
  await di("/giao-nv/tu-dat?con=c2");
  await doi("Mục (không bắt buộc)");
  xet(await mucChon() === "", "Thêm việc: mặc định chưa chọn mục");
  xet(!(await chu()).includes("Tự chọn…"), "không còn chip «Tự chọn…»");
  await bamChon('[aria-label="Khác"][role="radio"]');
  xet(await coChon('input[aria-label="Tên mục"]'), "chọn «Khác» ⇒ hiện ô «Tên mục»");
  await bamChon('[aria-label="Khác"][role="radio"]');
  await sleep(200);
  xet(await mucChon() === "" && !(await coChon('input[aria-label="Tên mục"]', 800)), "bấm lại «Khác» ⇒ bỏ chọn, ẩn ô tên mục");
  await go("Tên việc", "Tập đàn piano");
  // 2. «＋» số sao: 0 / -3 / 1001 báo tại ô, nút mờ; 25 ⇒ chip ★25 đang chọn, gửi diem 25
  await bamChon('[aria-label="Tự nhập số sao"]');
  await doi("Số sao");
  for (const [v, loi] of [["0", "Số sao phải lớn hơn 0"], ["-3", "Số sao phải lớn hơn 0"], ["1001", "Tối đa 1.000 sao"]]) {
    await go("Số sao", v);
    xet(await doi(loi), `«${v}» ⇒ «${loi}» tại ô`);
    nhatKy.length = 0;
    await bam("Thêm việc");
    await sleep(300);
    xet(!nhatKy.some((x) => x.d === "nhiem-vu" && x.m === "POST"), `«${v}» ⇒ không lưu`);
  }
  await go("Số sao", "25");
  xet(await coChon('[aria-label="25 sao"][aria-checked="true"]'), "25 ⇒ thành chip «25 sao» đang chọn");
  nhatKy.length = 0;
  await bam("Thêm việc");
  xet(await choGoi((x) => x.d === "nhiem-vu" && x.m === "POST" && x.body?.diem === 25 && x.body?.bo === null && x.body?.nhom === "khac"), "gửi 25 sao, không mục ⇒ bo null, nhóm «khac» (Việc khác)");
  // 3. Sửa việc: cùng form, điền sẵn mục (Giúp Ba Mẹ), «＋» cùng cách; đổi sang «Khác» + tên ⇒ gửi bo khac:<tên>
  await di("/giao-nv/sua?id=t0");
  await doi("Lưu việc «Dọn phòng»");
  xet(await doi("Mục (không bắt buộc)") && await mucChon() === "Giúp Ba Mẹ", "Sửa việc: form chuẩn, điền sẵn mục «Giúp Ba Mẹ»");
  await bamChon('[aria-label="Tự nhập số sao"]');
  await doi("Số sao");
  await go("Số sao", "1001");
  xet(await doi("Tối đa 1.000 sao") && await doi("Sửa số sao để lưu"), "Sửa việc: 1001 ⇒ báo tại ô, nút Lưu nói lý do");
  await go("Số sao", "25");
  await bamChon('[aria-label="Khác"][role="radio"]');
  await go("Tên mục", "Âm nhạc");
  await sleep(200);
  nhatKy.length = 0;
  await bam("Lưu việc «Dọn phòng»");
  xet(await choGoi((x) => x.d === "nhiem-vu/t0/luu" && x.m === "POST" && x.body?.sua?.diem === 25 && x.body?.sua?.bo === "khac:Âm nhạc" && x.body?.sua?.nhom === "khac"),
    "Sửa việc: gửi 25 sao + mục «Khác: Âm nhạc»");
});

await kichBan("#1166 Chọn hình cho việc: «Xem tất cả» mở kho 55 hình (tìm + chip lọc) ⇒ «Dùng hình này» về form ⇒ lưu gửi đúng mã hình", async () => {
  await di("/giao-nv/tu-dat?con=c2");
  await doi("Tên việc");
  xet(await coChon('[aria-label="Xem tất cả hình"]'), "form có ô «Xem tất cả» cạnh hàng hình");
  await bamChon('[aria-label="Xem tất cả hình"]');
  xet(await doi("Chọn hình cho việc"), "mở màn «Chọn hình cho việc»");
  const c = await chu();
  xet(["Học", "Năng khiếu", "Vận động", "Giúp Ba Mẹ", "Khác"].every((x) => c.includes(x)) && c.includes("Tất cả"), "chip lọc Tất cả + 5 nhóm");
  xet(["Đàn piano", "Đàn guitar", "Vẽ tranh", "Tưới cây", "Cho thú cưng ăn", "Nấu cơm", "Máy giặt", "Sách", "Bóng đá"].every((x) => c.includes(x)), "có hình tập đàn, vẽ, tưới cây, thú cưng, nấu ăn, giặt đồ, đọc sách, thể thao");
  xet(await js(`document.querySelectorAll('[role="radio"]').length`) >= 55, "đủ 55 ô hình");
  await go("Tìm hình", "đàn");
  await sleep(300);
  const t = await chu();
  xet(t.includes("Đàn piano") && t.includes("Đàn guitar") && !t.includes("Bóng đá") && !t.includes("Đánh răng"), "tìm «đàn» ⇒ chỉ đàn piano / guitar");
  await go("Tìm hình", "");
  await bamChon('[role="tab"][aria-label="Giúp Ba Mẹ"]');
  await sleep(300);
  xet(await coChon('[role="radio"][aria-label="Tưới cây"]') && !(await js(`!!document.querySelector('[role="radio"][aria-label="Đàn piano"]')`)), "chip «Giúp Ba Mẹ» ⇒ chỉ nhóm Giúp Ba Mẹ");
  await bamChon('[role="radio"][aria-label="Tưới cây"]');
  xet(await coChon('[aria-label="Đang chọn: Tưới cây"]'), "đáy: ô hình đang chọn");
  await bam("Dùng hình này");
  xet(await coChon('[role="radio"][aria-checked="true"][aria-label="Hình Tưới cây"]'), "về form, hình «Tưới cây» đang chọn");
  await go("Tên việc", "Tưới cây ban công");
  await sleep(300);
  nhatKy.length = 0;
  await bam("Thêm việc");
  xet(await choGoi((x) => x.d === "nhiem-vu" && x.m === "POST" && x.body?.hinh === "tuoi_cay"), "lưu việc gửi hinh = tuoi_cay");
});

await kichBan("#1167 Ba Mẹ tự thêm: gợi ý tên việc theo mục đang chọn (kho «Một ngày của con»); chọn gợi ý ⇒ điền tên, sao, hình đúng kho", async () => {
  const oTen = () => js(`[...document.querySelectorAll("input")].find((e) => e.getAttribute("aria-label") === "Tên việc")?.value`);
  await di("/giao-nv/tu-dat?con=c2");
  await doi("Mục (không bắt buộc)");
  xet(await doi("Nhảy dây 100 cái") && await doi("Phơi quần áo") && await doi("Đọc sách 20 phút"), "chưa chọn mục ⇒ gợi ý xen Học · Vận động · Giúp Ba Mẹ lấy từ kho");
  const c0 = await chu();
  xet(!c0.includes("Tưới cây") && !c0.includes("Tự tắm") && !c0.includes("Đánh răng sáng tối"), "bỏ 5 chip cố định cũ; chưa chọn mục thì không gợi ý việc mục Khác");
  await bamChon('[aria-label="Vận động"][role="radio"]');
  await sleep(300);
  const c1 = await chu();
  xet(c1.includes("Nhảy dây 100 cái") && !c1.includes("Đọc sách 20 phút") && !c1.includes("Phơi quần áo"), "chọn «Vận động» ⇒ chỉ gợi ý việc Vận động");
  await bamChon('[aria-label="Khác"][role="radio"]');
  xet(await doi("Gọi điện hỏi thăm Ông Bà"), "chọn «Khác» ⇒ gợi ý việc mục Khác");
  await bamChon('[aria-label="Học"][role="radio"]');
  await doi("Tập đàn piano 20 phút");
  xet(!(await chu()).includes("Nhảy dây 100 cái"), "đổi sang «Học» ⇒ gợi ý đổi theo");
  await bam("Tập đàn piano 20 phút");
  await sleep(300);
  xet(await oTen() === "Tập đàn piano 20 phút", "chọn gợi ý ⇒ điền đúng tên việc");
  xet(await coChon('[aria-label="15 sao"][aria-checked="true"]'), "… đúng 15 sao như kho (số ngoài 5/10/20/30 thành chip đang chọn)");
  xet(await coChon('[aria-label="Hình Đàn piano"][aria-checked="true"]'), "… đúng hình của việc trong kho");
  nhatKy.length = 0;
  await bam("Thêm việc");
  xet(await choGoi((x) => x.d === "nhiem-vu" && x.m === "POST" && x.body?.ten === "Tập đàn piano 20 phút" && x.body?.diem === 15 && x.body?.hinh === "dan_piano" && x.body?.bo === "hoc"),
    "gửi đúng tên, sao, hình, mục Học");
});

// ---------------------------------------------------------------- «App & web» 15/11 (#262 / #258): Mở hết / Theo danh sách, danh sách trắng 2 nhóm, lời xin 3 cách
/** Chữ của luồng Chặn cũ không được sót trên màn App & web của Ba Mẹ. */
const CHU_CHAN = [/Chặn/, /chặn/, /Luôn chặn/, /người lớn/, /Giờ ngủ/, /Giờ học/, /Tính giờ/, /đèn/];
const chuChan = async () => { const t = (await chu()) ?? ""; return CHU_CHAN.filter((r) => r.test(t)).map(String); };

await kichBan("App & web: Hồ sơ ⇒ tab «App & web» ⇒ «Theo danh sách» + Con đang xin + danh sách 2 nhóm ⇒ đổi «Mở hết» (con/:id/che-do) ⇒ Hoàn tác", async () => {
  await di("/app-web?con=c1");   // #492 Bàn: hồ sơ con không còn dòng «App & web»; vào từ tab Màn hình / lời xin
  xet(await doi(`Máy của ${KEN} đang ở chế độ`), "mở tab App & web của đúng Con");
  xet(await coChon('[role="radio"][aria-checked="true"][aria-label="Theo danh sách"]'), "chế độ «Theo danh sách» đang chọn");
  const c = await chu();
  xet(c.includes("Chỉ mở app, web Ba Mẹ đã thêm") && c.includes("App, web mới: con xin Ba Mẹ"), "thẻ chế độ nói đúng 2 ý");
  xet(c.includes("Con đang xin") && c.includes("Xin thêm YouTube") && c.includes("Không trừ sao") && c.includes("Bỏ qua"), "«Con đang xin» YouTube: thẻ xin có Trừ sao | Không trừ sao | Bỏ qua ngay trên tab");
  xet(c.includes(`Danh sách của ${KEN}`) && c.includes("Trừ sao") && c.includes("Không trừ sao"), "«Danh sách của <Con>» + chú thích 2 nhóm");
  xet(c.includes("Đã bỏ qua 2 lời xin"), "hàng «Đã bỏ qua 2 lời xin · Xem ›»");
  { const cu = await chuChan(); xet(!cu.length, `không còn chữ luồng Chặn (${cu.join(", ")})`); }
  nhatKy.length = 0;
  kb["GET con/c1/danh-sach"] = dsCon("c1", KEN, { cheDo: "mo_het", cheDoChan: "mo_het", tenCheDo: "Mở hết", tamNghi: true });
  await bamChon('[role="radio"][aria-label="Mở hết"]');
  xet(await choGoi((x) => x.d === "con/c1/che-do" && x.m === "POST" && x.body?.cheDo === "mo_het"), "đổi chế độ gửi POST con/:id/che-do {mo_het}");
  xet(await doi(`${KEN}: Mở hết`), "báo đã đổi + Hoàn tác");
  xet(await doi("nên chưa cần danh sách"), "Mở hết ⇒ đầu danh sách «Đang Mở hết nên chưa cần danh sách…» (#1317)");
  { const c2 = await chu(); xet(!c2.includes("vẫn giữ nguyên") && c2.includes("＋ Thêm app / trang web"), "Mở hết: không còn «vẫn giữ nguyên», vẫn có nút «＋ Thêm app / trang web»"); }
  xet((await chu()).includes("Con mở mọi app, mọi trang web"), "thẻ Mở hết: «Con mở mọi app, mọi trang web · Không trừ sao»");
  nhatKy.length = 0;
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "con/c1/che-do" && x.body?.cheDo === "theo_danh_sach"), "Hoàn tác ⇒ về «Theo danh sách»");
  // #1317: đang Mở hết bấm «＋ Thêm app / trang web» ⇒ chuyển sang «Theo danh sách»
  await doi("＋ Thêm app / trang web");
  nhatKy.length = 0;
  await bam("＋ Thêm app / trang web");
  xet(await choGoi((x) => x.d === "con/c1/che-do" && x.m === "POST" && x.body?.cheDo === "theo_danh_sach"), "«＋ Thêm app / trang web» ở Mở hết ⇒ POST che-do {theo_danh_sach}");
});

await kichBan("App của <Con>: 2 nhóm + phút / sao hôm nay ⇒ Roblox ⇒ «Không trừ sao» ⇒ danh-sach/doi đủ định danh; «Bỏ Roblox khỏi danh sách» ⇒ danh-sach/bo", async () => {
  await di("/chan?con=c1");
  await doi(`Danh sách của ${KEN}`);
  await bamChon('[aria-label^="App:"]');
  xet(await doi(`App của ${KEN}`), "«Sửa ›» App ⇒ danh sách App của Con");
  const c = await chu();
  xet(c.includes("Hôm nay 39 phút") && c.includes("Hôm nay 40 phút") && !c.includes("−39 sao") && c.indexOf("Trừ sao 1 phút = 1 sao") < c.indexOf("Không trừ sao vào thoải mái"), "cả hai nhóm chỉ ghi «Hôm nay N phút»; Trừ sao đứng trước");
  xet(c.includes(`${KEN} chỉ mở được 4 app này`) && /app này, cùng các trang web/.test(c), "câu «<Con> chỉ mở được 4 app này, cùng các trang web…» (không bỏ sót web)");
  await bam("Roblox");
  xet(await doi("Roblox có trừ sao không?"), "mở màn một app");
  xet(await coChon('[role="radio"][aria-checked="true"][aria-label^="Trừ sao"]'), "nhóm hiện tại «Trừ sao» đang chọn");
  await bamChon('[role="radio"][aria-label^="Không trừ sao"]');
  nhatKy.length = 0;
  await bam("Lưu: Roblox không trừ sao");
  xet(await choGoi((x) => x.d === "con/c1/danh-sach/doi" && x.body?.nhom === "khong_tinh_phut" && x.body?.muc?.length === 3), "gửi danh-sach/doi với đủ 3 định danh của Roblox");
  xet(await doi(`Thêm app cho ${KEN}`), "Lưu ⇒ về danh sách App");
  await di("/ung-dung/app?con=c1&ten=Netflix");
  await doi("Bỏ Netflix khỏi danh sách");
  nhatKy.length = 0;
  await bam("Bỏ Netflix khỏi danh sách");
  xet(await choGoi((x) => x.d === "con/c1/danh-sach/bo" && x.body?.muc?.[0] === "netflix.exe"), "Bỏ khỏi danh sách ⇒ danh-sach/bo");
  { const cu = await chuChan(); xet(!cu.length, `không còn chữ luồng Chặn (${cu.join(", ")})`); }
});

await kichBan("Thêm app / Thêm web: tìm ⇒ chạm ＋ ⇒ «<mục> có trừ sao không?» ⇒ «Thêm Minecraft · Không trừ sao» / «Thêm tiktok.com · Trừ sao» ⇒ POST danh-sach {ds}", async () => {
  await di("/ung-dung/them?con=c1");
  xet(await doi(`Thêm app cho ${KEN}`), "mở Thêm app");
  await go("Tìm app", "mine");
  xet(await doi("Minecraft"), "gõ tên ⇒ hiện kết quả khớp");
  await bam("Minecraft");
  xet(await doi("Minecraft có trừ sao không?"), "chạm app ⇒ hỏi nhóm ngay dưới");
  await bamTrong('[role="radio"]', "Không trừ sao");
  nhatKy.length = 0;
  await bam("Thêm Minecraft · Không trừ sao");
  xet(await choGoi((x) => x.d === "con/c1/danh-sach" && x.m === "POST" && x.body?.ds?.length === 1 && x.body.ds[0].ma === "minecraft" && x.body.ds[0].nhom === "khong_tinh_phut"),
    "POST danh-sach {ds: [{ma: minecraft, nhom: khong_tinh_phut}]}");
  await di("/web/them?con=c1");
  xet(await doi(`Thêm web cho ${KEN}`), "mở Thêm web");
  // #1329: gõ tên chưa có dấu chấm ⇒ gợi ý luôn tên miền đúng (có ＋), không còn chỉ «Gõ đủ địa chỉ trang»
  await go("Địa chỉ trang web", "tiktok");
  xet(await doi("Kết quả cho") && await js(`[...document.querySelectorAll('[role="checkbox"]')].some((e) => (e.getAttribute("aria-label") ?? "").startsWith("tiktok.com"))`),
    "gõ «tiktok» ⇒ có dòng tiktok.com để bấm ＋");
  xet(!(await chu()).includes("Gõ đủ địa chỉ trang"), "gõ «tiktok» ⇒ không còn nhắc gõ đủ địa chỉ");
  await go("Địa chỉ trang web", "vuihocxyz");
  xet(await doi("vuihocxyz.com") && await doi("vuihocxyz.vn"), "trang không quen ⇒ gợi ý <chữ>.com / <chữ>.vn");
  await go("Địa chỉ trang web", "tiktok.com");
  xet(await doi("Kết quả cho") && await doi("Gợi ý theo nhóm"), "gõ tên miền ⇒ chính tên miền đó + «Gợi ý theo nhóm» phía dưới (#1156: bỏ bảng 10 trang giải trí viết cứng)");
  await bamDau("tiktok.com");
  xet(await doi("tiktok.com có trừ sao không?"), "chạm ＋ ⇒ hỏi nhóm");
  nhatKy.length = 0;
  await bam("Thêm tiktok.com");
  xet(await doi("Chọn «Trừ sao» hoặc «Không trừ sao» cho tiktok.com."), "chưa chọn nhóm mà lưu ⇒ hiện nhắc, không POST");
  xet(!nhatKy.some((x) => x.d === "con/c1/danh-sach" && x.m === "POST"), "chưa chọn nhóm ⇒ chưa gọi POST");
  await bamTrong('[role="radio"]', "Trừ sao");
  await bam("Thêm tiktok.com · Trừ sao");
  xet(await choGoi((x) => x.d === "con/c1/danh-sach" && x.body?.ds?.[0]?.muc === "tiktok.com" && x.body.ds[0].kieu === "web" && x.body.ds[0].nhom === "tinh_phut"),
    "POST danh-sach {ds: [{muc: tiktok.com, kieu: web, nhom: tinh_phut}]}");
});

await kichBan("#1156 Thêm trang web (tab App & web): mở ra thấy «Gợi ý cho <con>» 5 nhóm ghi mặc định, bỏ trang đã có, ＋ chọn sẵn mặc định ⇒ POST đúng nhom", async () => {
  await di("/web/them?con=c1");
  xet(await doi(`Gợi ý cho ${KEN}`), "mở ra thấy ngay «Gợi ý cho <con>», không trống trơn");
  const c = await chu();
  xet(["Học tập", "Tra cứu", "Liên lạc học tập", "Sáng tạo", "Giải trí"].every((n) => c.includes(n)), "đủ 5 nhóm");
  xet(c.includes("Không trừ sao") && c.includes("Trừ sao"), "mỗi nhóm ghi rõ mặc định");
  xet(!c.includes("khanacademy.org") && !c.includes("scratch.mit.edu") && c.includes("olm.vn"), "trang đã có trong danh sách không còn trong gợi ý");
  await bamChon('[aria-label="olm.vn, Bài tập theo sách giáo khoa"]');
  xet(await doi("olm.vn có trừ sao không?"), "＋ ⇒ hỏi nhóm ngay tại dòng");
  nhatKy.length = 0;
  await bam("Thêm olm.vn · Không trừ sao");
  xet(await choGoi((x) => x.d === "con/c1/danh-sach" && x.m === "POST" && x.body?.ds?.[0]?.muc === "olm.vn" && x.body.ds[0].kieu === "web" && x.body.ds[0].nhom === "khong_tinh_phut"),
    "Học tập chọn sẵn Không trừ sao ⇒ POST {muc: olm.vn, nhom: khong_tinh_phut}");
  await di("/web/them?con=c1");
  await doi(`Gợi ý cho ${KEN}`);
  await bamChon('[aria-label="youtubekids.com, Video dành cho trẻ em"]');
  xet(await doi("Thêm youtubekids.com · Trừ sao"), "Giải trí chọn sẵn Trừ sao");
});

await kichBan("Lời xin app: thẻ xin ngay trên tab App & web ⇒ 3 cách ⇒ «Trừ sao» (dong-y {nhom}) ⇒ «Đã thêm YouTube · Trừ sao» ⇒ «Đổi sang Không trừ sao» ⇒ Hoàn tác (bỏ khỏi danh sách)", async () => {
  kb["GET cho-duyet"] = CHO_DUYET_Y5();
  await di("/chan?con=c1");
  xet(await doi("YouTube chưa có trong danh sách"), "thẻ xin YouTube ngay trên tab (không còn «Trả lời ›»)");
  const c = await chu();
  xet(c.includes("«Con xem video hướng dẫn vẽ ạ»") && c.includes("Không trừ sao") && c.includes("Bỏ qua"), "lời nhắn của con + Trừ sao | Không trừ sao | Bỏ qua");
  nhatKy.length = 0;
  await bamDau("Trừ sao");
  xet(await choGoi((x) => x.d === "yeu-cau/y5/dong-y" && x.body?.nhom === "tinh_phut"), "Trừ sao ⇒ dong-y {nhom: tinh_phut}");
  xet(await doi("Đã thêm YouTube · Trừ sao"), "màn «Đã thêm YouTube · Trừ sao»");
  xet(await doi("Trừ sao · 1 phút = 1 sao"), "viên «Trừ sao · 1 phút = 1 sao»");
  nhatKy.length = 0;
  kb["GET con/c1/danh-sach"] = dsCon("c1", KEN, { app: { ...dsCon("c1", KEN).app, tinhPhut: [...dsCon("c1", KEN).app.tinhPhut, hangDs("YouTube", "app", "tinh_phut", ["youtube.exe"])] } });
  await bam("Đổi sang Không trừ sao");
  xet(await choGoi((x) => x.d === "con/c1/danh-sach/doi" && x.body?.nhom === "khong_tinh_phut" && x.body?.muc?.[0] === "youtube.exe"), "Đổi ⇒ danh-sach/doi {khong_tinh_phut}");
  xet(await doi("Đã thêm YouTube · Không trừ sao"), "tiêu đề đổi sang Không trừ sao");
  nhatKy.length = 0;
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "con/c1/danh-sach/bo" && x.body?.muc?.[0] === "youtube.exe"), "Hoàn tác ⇒ bỏ YouTube khỏi danh sách");
});

await kichBan("Lời xin app: «Bỏ qua» ⇒ bo-qua ⇒ «Đã bỏ qua YouTube · Không ghi gì vào danh sách» ⇒ «Hoàn tác, xem lại lời xin» ⇒ hoan-tac ⇒ về lời xin", async () => {
  kb["GET cho-duyet"] = CHO_DUYET_Y5();
  await di("/yeu-cau-web/y5");
  await doi("YouTube chưa có trong danh sách");
  nhatKy.length = 0;
  await bamDau("Bỏ qua");
  xet(await choGoi((x) => x.d === "yeu-cau/y5/bo-qua" && x.m === "POST"), "Bỏ qua ⇒ POST yeu-cau/:id/bo-qua (không tu-choi)");
  xet(!nhatKy.some((x) => /tu-choi$/.test(x.d)), "không gọi tu-choi kiểu cũ");
  xet(await doi("Đã bỏ qua YouTube"), "màn «Đã bỏ qua YouTube»");
  xet((await chu()).includes("Không ghi gì vào danh sách") && (await chu()).includes(`Sẽ báo ${KEN} sau 60 giây`), "trong 60 giây: «Sẽ báo <con> sau 60 giây» + «Không ghi gì vào danh sách»");
  xet(/còn \d+ giây để hoàn tác/.test(await chu()), "đếm ngược theo đồng hồ máy");
  xet(!nhatKy.some((x) => x.d === "yeu-cau/y5/bo-qua" && x.q), "không mang hạn của máy chủ sang màn");
  nhatKy.length = 0;
  await bam("Hoàn tác, xem lại lời xin");
  xet(await choGoi((x) => x.d === "yeu-cau/y5/hoan-tac" && x.m === "POST"), "Hoàn tác ⇒ POST yeu-cau/:id/hoan-tac");
  xet(await doi("YouTube chưa có trong danh sách"), "về lại lời xin để trả lời lại");
});

await kichBan("Lời xin trang tải (#1506): mặc định chỉ xem trang · tick «Cho cài app từ trang này» ⇒ dong-y kèm choCaiApp", async () => {
  kb["GET cho-duyet"] = CHO_DUYET_CAI();
  await di("/yeu-cau-web/y10");
  xet(await doi("Cho cài app từ trang này"), "trang xin từ máy Windows có lựa chọn cho cài app");
  nhatKy.length = 0;
  await bam("Có, trừ sao khi dùng");
  xet(await choGoi((x) => x.d === "yeu-cau/y10/dong-y" && x.body?.nhom === "tinh_phut" && x.body?.choCaiApp === undefined), "không tick ⇒ chỉ cho xem trang");
  await di("/yeu-cau-web/y10");
  await doi("Cho cài app từ trang này");
  await bam("Cho cài app từ trang này");
  nhatKy.length = 0;
  await bam("Có, trừ sao khi dùng");
  xet(await choGoi((x) => x.d === "yeu-cau/y10/dong-y" && x.body?.choCaiApp === true), "tick ⇒ dong-y {choCaiApp: true}");
});

await kichBan("Lời xin tệp trên máy (#1018): «Cho mở tệp này» ⇒ dong-y ⇒ «Đã cho mở tệp» ⇒ Hoàn tác = gỡ tệp · «Không cho» ⇒ bo-qua", async () => {
  kb["GET cho-duyet"] = CHO_DUYET_TEP();
  await di("/yeu-cau-web/y9");
  xet(await doi("xin mở tệp trên máy"), "«<Con> xin mở tệp trên máy»");
  xet((await chu()).includes("C:/Users/Bao Anh/Downloads/gemini-code-1.html"), "đường dẫn đầy đủ đã giải mã phần trăm");
  xet((await chu()).includes("Chỉ mở đúng tệp này"), "câu giải thích chỉ mở đúng tệp");
  nhatKy.length = 0;
  await bam("Cho mở tệp này");
  xet(await choGoi((x) => x.d === "yeu-cau/y9/dong-y" && x.m === "POST"), "Cho mở tệp này ⇒ POST yeu-cau/:id/dong-y");
  xet(await doi("Đã cho mở tệp"), "màn «Đã cho mở tệp»");
  nhatKy.length = 0;
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "con/c1/tep/go" && x.body?.yeuCau === "y9"), "Hoàn tác ⇒ gỡ tệp lời xin vừa cho");
  await di("/yeu-cau-web/y9");
  await doi("Cho mở tệp này");
  nhatKy.length = 0;
  await bam("Không cho");
  xet(await choGoi((x) => x.d === "yeu-cau/y9/bo-qua" && x.m === "POST"), "Không cho ⇒ POST yeu-cau/:id/bo-qua (Hoàn tác 60 giây)");
});

// #1028: Ba Mẹ bấm thông báo ⇒ /yeu-cau/:id. Tệp tên có dấu cách («… - Copy.html», URL %20) ⇒ chuyển sang màn tệp, đủ «Cho mở tệp này» | «Không cho».
// Loại lời xin bản app chưa biết (app cũ hơn máy chủ) ⇒ không chỉ một nút «Không cho»: báo cập nhật app, trả lời trên web.
await kichBan("Lời xin tệp mở từ thông báo (#1028): tên «… - Copy.html» ⇒ «Cho mở tệp này» · loại app chưa biết ⇒ báo cập nhật + Không cho", async () => {
  const url = "file:///C:/Users/maydell/Downloads/gemini-code-1796439851251%20-%20Copy.html", ten = "gemini-code-1796439851251 - Copy.html";
  const yTep = { ...yc("y10", "mo_tep", { child_id: "c1", ten_con: KEN, phut: null, gia_tri: url, ten_app: ten, sha256: "b".repeat(64), ly_do: "", created_at: luc(2) }), device_id: "m1" };
  kb["GET cho-duyet"] = { ...coBan["GET cho-duyet"], yeuCau: [...coBan["GET cho-duyet"].yeuCau, yTep] };
  kb["GET yeu-cau/y10"] = { ...yTep, soDu: 155 };
  kb["POST yeu-cau/y10/dong-y"] = () => ({ ngoaiLe: false, tep: { url, ten }, muc: url });
  await di("/yeu-cau/y10");
  xet(await doi("Cho mở tệp này"), "thông báo ⇒ màn tệp có «Cho mở tệp này»");
  const c = await chu();
  xet(c.includes(ten) && c.includes("C:/Users/maydell/Downloads/gemini-code-1796439851251 - Copy.html"), "tên tệp + đường dẫn đã giải mã %20");
  xet(c.includes("Không cho"), "đủ hai nút: «Cho mở tệp này» | «Không cho»");
  nhatKy.length = 0;
  await bam("Cho mở tệp này");
  xet(await choGoi((x) => x.d === "yeu-cau/y10/dong-y" && x.m === "POST"), "Cho mở tệp này ⇒ POST yeu-cau/:id/dong-y");
  kb["GET yeu-cau/y11"] = { ...yc("y11", "xin_loai_moi", { child_id: "c1", ten_con: KEN, phut: null, gia_tri: "Một lời xin mới", ly_do: "" }), soDu: 155 };
  kb["POST yeu-cau/y11/tu-choi"] = () => ({ ok: true });
  await di("/yeu-cau/y11");
  xet(await doi("Bản app này chưa trả lời được lời xin này"), "loại chưa biết ⇒ báo cập nhật app, không chỉ một nút đỏ");
  nhatKy.length = 0;
  await bam("Không cho");
  xet(await choGoi((x) => x.d === "yeu-cau/y11/tu-choi" && x.m === "POST"), "Không cho ⇒ POST yeu-cau/:id/tu-choi");
});

await kichBan("Lời xin đã bỏ qua: tab ⇒ «Đã bỏ qua 2 lời xin · Xem ›» ⇒ danh sách ⇒ «Thêm luôn» Minecraft ⇒ chọn Không trừ sao ⇒ them-luon {nhom}", async () => {
  await di("/chan?con=c1");
  await doi("Đã bỏ qua 2 lời xin");
  await bamChon('[aria-label^="Đã bỏ qua 2 lời xin"]');
  xet(await doi("Bỏ qua là chưa thêm, không ghi gì."), "mở «Lời xin đã bỏ qua»");
  xet(await choGoi((x) => x.d === "yeu-cau/bo-qua" && x.q === "?con=c1"), "tải GET yeu-cau/bo-qua?con=c1");
  const c = await chu();
  xet(c.includes("Minecraft") && c.includes("tiktok.com") && c.includes(`${KEN} · hôm qua`), "mỗi lời xin một dòng + «<Con> · hôm qua 20:05»");
  await bamChon('[aria-label="Thêm luôn Minecraft"]');
  xet(await doi("Minecraft có trừ sao không?"), "«Thêm luôn» ⇒ bảng chọn nhóm");
  await bamTrong('[role="radio"]', "Không trừ sao");
  nhatKy.length = 0;
  await bam("Thêm Minecraft · Không trừ sao");
  xet(await choGoi((x) => x.d === "yeu-cau/y7/them-luon" && x.body?.nhom === "khong_tinh_phut"), "POST yeu-cau/:id/them-luon {nhom: khong_tinh_phut}");
  xet(await doi(`Đã thêm Minecraft cho ${KEN} · Không trừ sao`), "báo đã thêm");
  // #1506: lời xin trang từ máy có agent đủ mới ⇒ chọn thêm «Cho cài app từ trang này»; lời xin app thì không
  await bamChon('[aria-label="Thêm luôn tiktok.com"]');
  xet(await doi("Cho cài app từ trang này"), "lời xin trang đã bỏ qua cũng có lựa chọn cho cài app");
  await bam("Cho cài app từ trang này");
  nhatKy.length = 0;
  await bam("Thêm tiktok.com · Trừ sao");
  xet(await choGoi((x) => x.d === "yeu-cau/y8/them-luon" && x.body?.choCaiApp === true), "tick ⇒ them-luon {choCaiApp: true}");
  { const cu = await chuChan(); xet(!cu.length, `không còn «Luôn chặn» (${cu.join(", ")})`); }
});

await kichBan("Review #279: App của con có «Đã bỏ qua 1 lời xin» (chỉ app) ⇒ /bo-qua?kieu=app; thẻ «app mới» không con ⇒ luật cả nhà; người trông giúp không thấy «Đổi sang…»; Chờ duyệt «Bỏ qua» ⇒ toast + Hoàn tác tại chỗ", async () => {
  await di("/ung-dung?con=c1");
  xet(await doi("Đã bỏ qua 1 lời xin"), "danh sách App đếm đúng lời xin APP đã bỏ qua (1, không phải tổng 2)");
  await bamChon('[aria-label^="Đã bỏ qua 1 lời xin"]');
  xet(await doi("Bỏ qua là chưa thêm, không ghi gì."), "mở «Lời xin đã bỏ qua»");
  await sleep(400);
  xet((await chu()).includes("Minecraft") && !(await chu()).includes("tiktok.com"), "?kieu=app ⇒ chỉ lời xin app");
  await di("/app-web?xep=capcut.exe&ten=CapCut");
  xet(await doi("App của cả nhà"), "thẻ «app mới» không kèm con ⇒ màn «App của cả nhà»");
  await bamChon('[role="radio"][aria-label^="Trừ sao"]');
  nhatKy.length = 0;
  await bam("Lưu: CapCut trừ sao");
  xet(await choGoi((x) => x.d === "luat" && x.m === "POST" && x.body?.muc === "capcut.exe" && x.body?.loai === "tinh_phut" && !x.body?.con), "POST luat cả nhà (không con) loai tinh_phut");
  kb["GET toi"] = { baMe: { ...coBan["GET toi"].baMe, quyen: "trong_giup", vai: "xem", laChuNha: false } };
  await di(`/yeu-cau/xong?kieu=mo&ten=${encodeURIComponent(KEN)}&con=c1&muc=YouTube&ma=youtube.exe&phut=1`);
  xet(await doi("Đã thêm YouTube · Trừ sao"), "màn kết quả");
  await sleep(1200);
  xet(!(await chu()).includes("Đổi sang Không trừ sao") && !(await chu()).includes("Hoàn tác"), "người trông giúp: không có «Đổi sang…» / «Hoàn tác»");
  kb["GET toi"] = coBan["GET toi"];
  kb["GET cho-duyet"] = CHO_DUYET_Y5();
  await di("/cho-duyet");
  xet(await doi("Xin thêm YouTube") || await doi("Dùng app YouTube"), "Chờ duyệt có lời xin YouTube");
  nhatKy.length = 0;
  await bamDau("Bỏ qua");
  xet(await choGoi((x) => x.d === "yeu-cau/y5/bo-qua"), "Bỏ qua ⇒ bo-qua");
  xet(await doi("Đã bỏ qua YouTube"), "toast «Đã bỏ qua YouTube · … xin lại được» tại Chờ duyệt (không đẩy màn)");
  xet((await chu()).includes("Chờ duyệt"), "vẫn ở Chờ duyệt");
  nhatKy.length = 0;
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "yeu-cau/y5/hoan-tac"), "Hoàn tác trên toast ⇒ hoan-tac");
});

await kichBan("Lời xin app ở «<Con> đang xin phép» (them-a4nqjrmp): 3 nút Trừ sao / Không trừ sao / Bỏ qua; «Không trừ sao» ⇒ dong-y {nhom}", async () => {
  kb["GET cho-duyet"] = CHO_DUYET_Y5();
  await di("/yeu-cau?con=c1");
  xet(await doi("YouTube chưa có trong danh sách"), "thẻ «YouTube chưa có trong danh sách»");
  xet((await chu()).includes("Theo danh sách"), "cuối màn: chế độ «Theo danh sách»");
  nhatKy.length = 0;
  await bamDau("Không trừ sao");
  xet(await choGoi((x) => x.d === "yeu-cau/y5/dong-y" && x.body?.nhom === "khong_tinh_phut"), "Không trừ sao ⇒ dong-y {nhom: khong_tinh_phut}");
  xet(await doi("Đã thêm YouTube · Không trừ sao"), "màn kết quả");
});

await kichBan("Lần đầu: «<Con> dùng app thế nào?» chọn «Mở hết» ⇒ ẩn danh sách ⇒ «Xong rồi» ⇒ POST thiet-lap {cheDo: mo_het}; Theo danh sách ⇒ app có viên nhóm, gửi nhom", async () => {
  const TL = { conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }], cheDoChan: "chi_app_duoc_phep", quy: 60,
    ngu: { tu: "21:30", den: "06:30" }, apps: [{ ten: "Google Classroom", tinhGio: false }, { ten: "Roblox", tinhGio: true }] };
  kb["GET con/c1"] = { ...conCt("c1", "Bảo Anh"), may: [] };      // chưa ghép máy ⇒ gợi ý chung
  await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify(TL))})`);
  await goi("Page.navigate", { url: `${GOC}/thiet-lap/che-do` });
  xet(await doi("Bảo Anh dùng app thế nào?"), "đường cũ che-do ⇒ màn gộp «<Con> dùng app thế nào?»");
  const c = await chu();
  xet(c.includes("App và web trên máy Bảo Anh sẽ ở chế độ") && c.includes("Gợi ý cho Bảo Anh"), "thẻ navy «App và web trên máy <con> sẽ ở chế độ» + nhóm «Gợi ý cho <con>»");
  xet(c.indexOf("Trừ sao 1 phút = 1 sao") >= 0 && c.indexOf("Trừ sao 1 phút = 1 sao") < c.indexOf("Không trừ sao vào thoải mái"), "hai nhóm: Trừ sao ĐỨNG TRƯỚC Không trừ sao");
  xet(!c.includes("＋ Thêm") && !/Hôm nay \d+ phút/.test(c) && !c.includes("Đã thêm 2 app"), "không chip trong dòng, không số liệu dùng, không dòng đếm cũ");
  await bamChon('[role="radio"][aria-label^="Mở hết"]');
  xet(await doi("Xong rồi"), "Mở hết ⇒ nút «Xong rồi» (không còn bước Web, Ghép máy đã làm trước)");
  xet(!(await chu()).includes("Google Classroom"), "Mở hết ⇒ ẩn danh mục app");
  nhatKy.length = 0;
  await bam("Xong rồi");
  xet(await choGoi((x) => x.d === "thiet-lap" && x.m === "POST" && x.body?.cheDo === "mo_het" && !("cheDoChan" in (x.body ?? {}))), "POST thiet-lap {cheDo: mo_het}");
  xet(nhatKy.find((x) => x.d === "thiet-lap")?.body?.apps?.some((a) => a.ten === "Roblox" && a.nhom === "tinh_phut"), "app gửi kèm nhom (Roblox ⇒ tinh_phut)");
});

await kichBan("Lần đầu · bước 5 trọn luồng (#490): Theo danh sách ⇒ chạm app đã thêm ⇒ «Đổi app» ⇒ Không trừ sao ⇒ Lưu ⇒ Web ⇒ «Đổi ›» về màn app ⇒ Thêm web ⇒ Tiếp ⇒ POST thiet-lap đúng nhom; Bỏ app", async () => {
  const TL = { conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }], cheDoChan: "chi_app_duoc_phep", quy: 60,
    ngu: { tu: "21:30", den: "06:30" }, apps: [{ ten: "Google Classroom", tinhGio: false }, { ten: "Roblox", tinhGio: true }] };
  const tlNay = async () => JSON.parse((await js(`sessionStorage.getItem("aiigrow.thiet-lap")`)) ?? "{}");
  kb["GET con/c1"] = { ...conCt("c1", "Bảo Anh"), may: [] };      // chưa ghép máy ⇒ gợi ý chung
  await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify(TL))})`);
  await goi("Page.navigate", { url: `${GOC}/thiet-lap/app` });
  xet(await doi("Bảo Anh dùng app thế nào?"), "mở bước 5 · app");
  // #1155: ＋ ở «Gợi ý cho» thêm NGAY theo chế độ mặc định của nhóm (Học tập ⇒ Không trừ sao); đổi bằng cách chạm app đã thêm
  await bamChon('[aria-label="Thêm VioEdu"]');
  await sleep(300);
  xet((await tlNay()).apps?.some((a) => a.ten === "VioEdu" && a.tinhGio === false) && (await chu()).includes("Bảo Anh dùng app thế nào?"), "＋ ở gợi ý ⇒ VioEdu vào thiết lập ngay, mặc định Không trừ sao (một chạm, không sang màn khác)");
  // chạm app đã thêm ⇒ Đổi app (chỉ một cách đổi — không chip trong dòng)
  await bam("Roblox");
  xet(await doi("Roblox có trừ sao không?"), "chạm app đã thêm ⇒ «Đổi app»");
  xet(await coChon('[role="radio"][aria-checked="true"][aria-label^="Trừ sao"]'), "nhóm hiện tại Trừ sao đang chọn");
  await bamChon('[role="radio"][aria-label^="Không trừ sao"]');
  await bam("Lưu: Roblox không trừ sao");
  xet(await doi("Bảo Anh dùng app thế nào?"), "Lưu ⇒ về màn app");
  xet((await tlNay()).apps?.some((a) => a.ten === "Roblox" && a.tinhGio === false), "Roblox đổi sang Không trừ sao");
  // Đổi app ⇒ Bỏ
  await bam("VioEdu");
  await doi("VioEdu có trừ sao không?");
  await bam("Bỏ VioEdu khỏi danh sách");
  xet(await doi("Bảo Anh dùng app thế nào?") && !(await tlNay()).apps?.some((a) => a.ten === "VioEdu"), "Bỏ ⇒ về màn app, VioEdu không còn");
  await bam("Tiếp: chọn web cho con");
  xet(await doi("Bảo Anh vào web thế nào?") && (await chu()).includes("Chế độ: Theo danh sách"), "sang Web: dòng «Chế độ: Theo danh sách · Đổi ›», không công tắc");
  await bam("Đổi ›");
  xet(await doi("Bảo Anh dùng app thế nào?"), "«Đổi ›» ⇒ về màn app");
  await bam("Tiếp: chọn web cho con");
  await doi("Bảo Anh vào web thế nào?");
  const c0 = await chu();
  xet(["Học tập", "Tra cứu", "Liên lạc học tập", "Sáng tạo", "Giải trí"].every((n) => c0.includes(n)), "#1156: «Gợi ý cho <con>» chia 5 nhóm, không theo tuổi");
  // thêm web từ gợi ý: ＋ ⇒ chọn nhóm ngay tại dòng ⇒ Đổi web
  await bamChon('[aria-label="Thêm vioedu.vn"]');
  xet(await doi("vioedu.vn có trừ sao không?") && (await chu()).includes("Bảo Anh vào web thế nào?"), "＋ ở gợi ý web ⇒ hỏi nhóm ngay tại chỗ");
  await bamTrong('[role="radio"]', "Không trừ sao");
  await doi("Bảo Anh vào web thế nào?");
  xet((await tlNay()).webs?.some((w) => w.muc === "vioedu.vn" && w.tinhGio === false), "chọn nhóm ⇒ vioedu.vn vào thiết lập ngay");
  await bam("vioedu.vn");
  xet(await doi("vioedu.vn có trừ sao không?"), "chạm web đã thêm ⇒ «Đổi web»");
  await bamChon('[role="radio"][aria-label^="Trừ sao"]');
  await bam("Lưu: vioedu.vn trừ sao");
  xet(await doi("Bảo Anh vào web thế nào?"), "Lưu ⇒ về màn web");
  nhatKy.length = 0;
  await bam("Xong, bật luật cho máy Bảo Anh");
  xet(await choGoi((x) => x.d === "thiet-lap" && x.m === "POST"), "Xong rồi ⇒ POST thiet-lap một lần");
  const b = nhatKy.find((x) => x.d === "thiet-lap")?.body;  // web gửi ở khoá `web`
  xet(b?.apps?.some((a) => a.ten === "Roblox" && a.nhom === "khong_tinh_phut") && !b.apps.some((a) => a.ten === "VioEdu"), "apps gửi đúng nhom (Roblox khong_tinh_phut, VioEdu đã bỏ)");
  xet(b?.web?.some((w) => w.muc === "vioedu.vn" && w.nhom === "tinh_phut"), "web gửi đúng nhom (vioedu.vn đổi sang tinh_phut)");
});

await kichBan("#508 Lần đầu thứ tự mới: Ghép máy ngay sau «Con» ⇒ «Để sau, ghép máy sau» ⇒ «Một ngày của» · đã ghép ⇒ «Lưu tên & tiếp: việc của <bé>» ⇒ «Một ngày của»; chép luật (sau=xong) vẫn về «Xong rồi»", async () => {
  const TL = { conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }] };
  const vao = async (duong) => { await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify(TL))})`); await goi("Page.navigate", { url: `${GOC}${duong}` }); };
  await vao("/thiet-lap/ghep?con=c1&nguon=lan-dau&sau=mau&moi=1");
  xet(await doi("Ghép trước để thấy app trên máy Bảo Anh"), "Ghép máy (bước 2): dòng «Ghép trước để thấy app trên máy <bé>»");
  xet(await js(`!!document.querySelector('[role="progressbar"][aria-label^="Bước 2 trên 6"]')`), "thanh bước: bước 2 trên 6 (Ghép máy)");
  await bam("Để sau · đi tiếp, ghép máy sau");
  xet(await doi("Một ngày của"), "«Để sau, ghép máy sau» ⇒ bước Việc (không còn «Xong rồi»)");
  // #536: «Quay lại» ở bước Việc về Ghép máy (không rời Lần đầu sang Trang chủ)
  await js(`document.querySelector('[aria-label="Quay lại"]')?.click()`);
  xet(await doi("Ghép trước để thấy app trên máy Bảo Anh"), "#536: bước Việc bấm «Quay lại» ⇒ về Ghép máy, không rời Lần đầu");
  await vao("/thiet-lap/da-ghep?con=c1&may=m1&nguon=lan-dau&sau=mau");
  xet(await doi("Đã nhận danh sách app từ máy — 7 app"), "đã ghép: «Đã nhận danh sách app từ máy — N app»");
  xet((await chu()).includes("Luật bật khi Ba Mẹ xong 4 bước nữa"), "đã ghép: «Luật bật khi Ba Mẹ xong 4 bước nữa»");
  await bam("Lưu tên & tiếp: việc của Bảo Anh");
  xet(await doi("Một ngày của"), "«Lưu tên & tiếp: việc của <bé>» ⇒ bước Việc");
  await vao("/thiet-lap/ghep?con=c1&nguon=lan-dau&sau=xong&moi=1");
  await doi("Ghép máy cho con");
  await bam("Để sau · đi tiếp, ghép máy sau");
  xet(await doi("Xong rồi!"), "chép luật (sau=xong): «Để sau» vẫn về trang Xong rồi");
});

await kichBan("#1155 Lần đầu · bước App: máy đã ghép ⇒ dòng «App trên <máy>» + «Gợi ý cho <con>» 4 nhóm (mặc định theo nhóm), chọn chế độ là thêm, app đã thêm biến khỏi gợi ý; chưa ghép ⇒ «Ghép máy» ⇒ Ghép (sau=app) ⇒ «Để sau» quay lại bước App", async () => {
  const TL = { conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }], cheDoChan: "chi_app_duoc_phep", apps: [] };
  const tlNay = async () => JSON.parse((await js(`sessionStorage.getItem("aiigrow.thiet-lap")`)) ?? "{}");
  await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify(TL))})`);
  await goi("Page.navigate", { url: `${GOC}/thiet-lap/app` });
  xet(await doi("Liên lạc học tập"), "máy đã ghép ⇒ vẫn có gợi ý theo nhóm");
  const c = await chu();
  xet(c.includes("App trên Laptop") && c.includes("Gợi ý cho Bảo Anh") && !c.includes("Chưa xếp ·"), "dòng «App trên <máy>» + «Gợi ý cho <con>», không còn «Chưa xếp · N app»");
  const iNhom = ["Học tập", "Liên lạc học tập", "Sáng tạo", "Giải trí"].map((x) => c.search(new RegExp(`${x} ?mặc định`)));   // chu() gộp mọi khoảng trắng thành một dấu cách
  xet(iNhom.every((x, i) => x >= 0 && (i === 0 || x > iNhom[i - 1])), `đủ 4 nhóm đúng thứ tự (${iNhom.join(", ")})`);
  xet((c.match(/mặc định Không trừ sao/g) ?? []).length === 3 && (c.match(/mặc định Trừ sao/g) ?? []).length === 1, "Học tập / Liên lạc / Sáng tạo mặc định Không trừ sao, Giải trí mặc định Trừ sao");
  await bamChon('[aria-label="Thêm Roblox"]');
  await sleep(300);
  const t = await tlNay();
  xet(t.apps?.length === 1 && t.apps[0].ten === "Roblox" && t.apps[0].tinhGio === true, "＋ Roblox (Giải trí) ⇒ vào thiết lập ngay, mặc định Trừ sao");
  xet(!(await js(`!!document.querySelector('[aria-label="Thêm Roblox"]')`)), "app đã thêm không còn trong gợi ý");
  kb["GET con/c1"] = { ...conCt("c1", "Bảo Anh"), may: [] };
  await goi("Page.navigate", { url: `${GOC}/thiet-lap/app` });
  xet(await doi("Ghép máy để thấy app trên máy Bảo Anh"), "chưa ghép ⇒ «Ghép máy để thấy app trên máy <bé>»");
  xet((await chu()).includes("Gợi ý cho Bảo Anh"), "chưa ghép ⇒ vẫn có gợi ý chung");
  await bam("Ghép máy");
  xet(await doi("Ghép máy cho con"), "«Ghép máy» ⇒ màn Ghép");
  await bam("Để sau · đi tiếp, ghép máy sau");
  xet(await doi("dùng app thế nào?"), "«Để sau» (sau=app) ⇒ quay lại bước App");
});

await kichBan("#1155 Hằng ngày · Thêm app: ô tìm trống, «Gợi ý cho <con>» 4 nhóm như Lần đầu, bỏ app đã có — chạm ＋ OLM ⇒ chọn sẵn Không trừ sao ⇒ «Thêm OLM · Không trừ sao» ⇒ POST con/c1/danh-sach {nhom, ten}; gõ tên ngoài danh sách vẫn thêm được", async () => {
  await di("/ung-dung/them?con=c1");
  xet(await doi("Liên lạc học tập"), "mở Thêm app ⇒ gợi ý 4 nhóm (giống Lần đầu)");
  const c = await chu();
  xet(c.includes(`Gợi ý cho ${KEN}`) && !c.includes("Chưa xếp ·"), "«Gợi ý cho <con>», không còn «Chưa xếp · N app»");
  xet(!(await js(`!!document.querySelector('[aria-label="Chọn Học với AiiRob"]')`)) && !(await js(`!!document.querySelector('[aria-label="Chọn Roblox"]')`)), "app đã có (Học với AiiRob, Roblox) không nằm trong gợi ý");
  xet(await js(`(() => { const i = document.querySelector('input'); return !!i && i.value === ""; })()`), "ô tìm trống khi mở");
  await bamChon('[aria-label="Chọn OLM"]');
  xet(await doi("OLM có trừ sao không?"), "chạm ＋ ⇒ hỏi nhóm ngay dưới dòng");
  xet(await coChon('[role="radio"][aria-checked="true"][aria-label^="Không trừ sao"]'), "Học tập ⇒ chọn sẵn Không trừ sao");
  nhatKy.length = 0;
  await bam("Thêm OLM · Không trừ sao");
  xet(await choGoi((x) => x.d === "con/c1/danh-sach" && x.m === "POST" && x.body?.ds?.length === 1 && x.body.ds[0].nhom === "khong_tinh_phut" && x.body.ds[0].ten === "OLM"), "POST danh-sach {nhom: khong_tinh_phut, ten: OLM}");
  await di("/ung-dung/them?con=c1");
  await doi("Liên lạc học tập");
  await go("Tìm app", "App Lop Em");
  xet(await doi("Đúng tên Ba Mẹ gõ"), "gõ tên ngoài danh sách ⇒ dòng «Đúng tên Ba Mẹ gõ»");
});

await kichBan("#420 Con thứ 2+: «Giống <con trước>» ⇒ POST con/:id/chep-tu {tu} ⇒ Ghép máy; nhà ≥3 con chọn bé khác; «Thiết lập riêng» ⇒ luồng cũ", async () => {
  await di("/thiet-lap/giong?con=c2&tu=c1&nguon=lan-dau");
  xet(await doi("dùng luật giống"), "màn «Bill dùng luật giống Bảo Anh?»");
  const c = await chu();
  xet(c.includes("Con thứ 2") && /sẽ chép từ/i.test(c) && c.includes("6 app · 4 trang web") && c.includes("YouTube, Roblox trừ sao") && c.includes("5 việc · Học · Vận động · Giúp Ba Mẹ"), "thẻ «Sẽ chép từ …» đủ 4 dòng");
  nhatKy.length = 0;
  await bam("Giống Bảo Anh");
  xet(await choGoi((x) => x.d === "con/c2/chep-tu" && x.m === "POST" && x.body?.tu === "c1" && x.body?.giuSaoGio === undefined), "POST con/c2/chep-tu {tu: c1} (Lần đầu: chép cả sao + giờ)");
  xet(await doi("Ghép máy cho con"), "chép xong ⇒ thẳng Ghép máy");
  kb = { ...coBan, ...NGUON_3 };
  await di("/thiet-lap/giong?con=c2&nguon=them");
  xet(await doi("dùng luật giống ai?"), "nhà ≥3 con ⇒ «… dùng luật giống ai?»");
  await bamDau("Bảo Ngọc");
  xet(await doi("Giống Bảo Ngọc"), "chọn Bảo Ngọc ⇒ nút «Giống Bảo Ngọc»");
  nhatKy.length = 0;
  await bam("Giống Bảo Ngọc");
  xet(await choGoi((x) => x.d === "con/c2/chep-tu" && x.body?.tu === "c4" && x.body?.giuSaoGio === undefined), "POST chep-tu {tu: c4} (#1129: Thêm con «Giống …» chép hết, cả giờ chơi)");
  xet(await doi("Ghép máy cho con"), "Thêm con: chép xong ⇒ Ghép máy");
  await di("/thiet-lap/giong?con=c2&nguon=them");
  await doi("dùng luật giống ai?");
  nhatKy.length = 0;
  await bam("Thiết lập riêng");
  xet(await doi("Đã tạo hồ sơ"), "«Thiết lập riêng» (Thêm con) ⇒ «Đã tạo hồ sơ · bước tiếp»");
  xet(await doi("Bắt đầu: Ghép máy cho"), "#1129: nút bắt đầu từ Ghép máy");
  xet(!nhatKy.some((x) => x.d === "con/c2/chep-tu" && x.m === "POST"), "Thiết lập riêng không chép gì");
});

await kichBan("Phần mềm đã cài trên máy: Roblox Player ⇒ «Trừ sao» ⇒ ung-dung/dat {tinh_phut} ⇒ Hoàn tác; «Bỏ … khỏi danh sách» ⇒ bo; không còn «Chặn»; Làm mới", async () => {
  await di("/may/m1");
  await doi("Phần mềm đã cài trên Laptop");
  await bam("Phần mềm đã cài trên Laptop");
  xet(await doi("Phần mềm đã cài trên Laptop của Bảo Anh"), "mở danh sách mọi app trên máy");
  xet(await js(`[...document.querySelectorAll("img")].filter((i) => i.src.startsWith("data:image/png") && i.naturalWidth >= 96).length >= 5`), "icon thật ≥ 96 px hiện trong danh sách");
  await go("Tìm theo tên app hoặc nhà phát hành", "rob");
  await sleep(300);
  await bam("Roblox Player");
  xet(await doi("1 phút chơi = 1 sao"), "bảng chọn 2 nhóm (Trừ sao / Không trừ sao)");
  await bamTrong('[role="radio"]', "Trừ sao");
  nhatKy.length = 0;
  await bamDauCo("Thêm Roblox Player · ");
  xet(await doi("Đã thêm Roblox Player · Trừ sao"), "báo đã thêm + Hoàn tác");
  xet(nhatKy.some((x) => x.d === "may/m1/ung-dung/dat" && x.body?.trangThai === "tinh_phut" && x.body?.khoa?.endsWith("robloxplayerbeta.exe")), "gửi khoa THẬT của máy, trạng thái tinh_phut");
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "luat/xoa" && x.body?.muc === "robloxplayerbeta.exe" && x.body?.neuLoai === "giai_tri"), "Hoàn tác bỏ luật vừa đặt");
  { const cu = await chuChan(); xet(!cu.length, `không còn chữ luồng Chặn (${cu.join(", ")})`); }
  nhatKy.length = 0;
  await bam("Làm mới");
  xet(await choGoi((x) => x.d === "may/m1/ung-dung/lam-moi" && x.m === "POST"), "Làm mới gửi yêu cầu cho máy");
});
await kichBan("#1526 «Chọn» ở dòng «cài 2 app mới» (Thông báo, Hôm nay) mở đúng 2 app đó; xếp cả loạt rồi đổi một app ⇒ dat-nhieu; xếp hết ⇒ màn trống", async () => {
  const xong = [];
  const dongMoi = { id: "app_moi:m1", loai: "app_moi", tieu: `${KEN} cài 2 app mới`, phu: "Blender, Roblox Player · chờ Ba Mẹ chọn", luc: luc(5), con: "c1", may: "m1", so: 2, nut: "Chọn", den: "/ung-dung/m1?loc=moi" };
  kb["GET may/m1/ung-dung"] = () => dsAppMoiThu(xong);
  kb["POST may/m1/ung-dung/dat-nhieu"] = (b) => { xong.push(...b.ds.map((x) => x.khoa)); return { xong: b.ds.map((x) => ({ ...x, muc: x.khoa.split("\\").pop(), con: "c1", truoc: null })), loi: [] }; };
  kb["GET can-de-y"] = { ds: [dongMoi], soChuong: 1, soTab: 1, soTheoCon: { c1: 1 }, soCaNha: 0 };
  kb["GET cho-duyet"] = { ...coBan["GET cho-duyet"], yeuCau: [] };
  kb["GET thong-bao"] = { ...coBan["GET thong-bao"], canDeY: [dongMoi] };
  await di("/hom-nay?con=c1");
  await doi("cài 2 app mới");
  await bam(dongMoi.tieu);
  xet(await doi("2 app mới trên Laptop"), "từ Hôm nay: mở đúng danh sách app mới");
  await di("/thong-bao");
  await doi("cài 2 app mới");
  await bam(dongMoi.tieu);
  xet(await doi("2 app mới trên Laptop"), "từ Thông báo: cùng danh sách");
  { const t = await chu(); xet(t.includes("Blender") && t.includes("Roblox Player") && !t.includes("CapCut") && !t.includes("VioEdu"), "chỉ 2 app mới, không lẫn app cũ / gợi ý"); }
  const oChon = (i) => js(`(() => { const e = [...document.querySelectorAll('[role="radio"]')].filter((x) => x.getBoundingClientRect().width > 0)[${i}]; if (!e) return false; e.click(); return true; })()`);
  await oChon(0);                         // «Chọn cho cả 2 app» › Trừ sao
  xet(await doi("Lưu 2 app"), "chọn một lượt cho cả 2 app");
  await oChon(3);                         // app đầu (Blender) › Không trừ sao
  await sleep(200);
  nhatKy.length = 0;
  await bam("Lưu 2 app");
  xet(await choGoi((x) => x.d === "may/m1/ung-dung/dat-nhieu" && x.body?.ds?.length === 2 && x.body.ds.find((y) => y.khoa.endsWith("blender.exe"))?.trangThai === "khong_tinh_phut"
    && x.body.ds.find((y) => y.khoa.endsWith("robloxplayerbeta.exe"))?.trangThai === "tinh_phut"), "gửi một lượt, mỗi app đúng nhóm đã chọn");
  xet(await doi("Không còn app mới nào chờ xếp"), "xếp hết ⇒ danh sách trống, có lối xem mọi app");
  await di("/ung-dung/m1");
  xet(await doi("Mọi app trên máy") && (await chu()).includes("CapCut"), "không có ?loc=moi ⇒ vẫn là mọi app trên máy");
});
await kichBan("Thiết bị và Hồ sơ Con báo CÙNG một mức bảo vệ", async () => {
  await di("/may?con=c1");
  xet(await doi("Chưa bảo vệ"), "danh sách máy: iPad «Chưa bảo vệ»");
  xet(/Đang bảo vệ|Đang dùng: /.test(await chu()), "danh sách máy: Laptop đang bảo vệ («Đang bảo vệ · Chưa ai dùng» / «Đang dùng: <bé>»)");
  await di("/ho-so/c1");
  xet(await doi("iPad cần sửa"), "Hồ sơ Con cũng báo đúng máy cần sửa (iPad)");
  xet(!(await chu()).includes("đang được bảo vệ"), "không khen «đang được bảo vệ» khi còn máy cần sửa");
});

await kichBan("Sửa hồ sơ Con: điền sẵn tên cũ, gửi tên đã chuẩn hoá, báo kết quả; trùng tên ⇒ báo lỗi, màn giữ nguyên", async () => {
  await di("/ho-so/c1");
  xet(await doi("Tên, năm sinh, ảnh"), "hồ sơ có «Sửa hồ sơ · Tên, năm sinh, ảnh»");
  // #1306: dòng «PIN vào máy» luôn ở ngoài, nhóm «Về <Con>» (kể cả khi bé chỉ có máy riêng)
  xet(await doi("PIN vào máy"), "#1306: hồ sơ có dòng «PIN vào máy» ở ngoài");
  xet(/Đặt lại|Đặt PIN/.test(await chu()), "#1306: dòng PIN có «Đặt lại» / «Đặt PIN»");
  await bam("Sửa hồ sơ");
  xet(await doi("Lưu hồ sơ"), "mở màn Sửa hồ sơ");
  xet(!(await chu()).includes("PIN vào máy"), "#1306: màn Sửa hồ sơ không còn dòng PIN (không để 2 chỗ)");
  xet(await js(`[...document.querySelectorAll("input")].some((e) => e.getAttribute("aria-label") === "Tên gọi ở nhà" && e.value === ${JSON.stringify(KEN)})`), "ô tên điền sẵn tên hiện tại");
  await go("Tên gọi ở nhà", "  Kenny   Vũ ");
  await sleep(200);
  nhatKy.length = 0;
  await bam("Lưu hồ sơ Kenny Vũ");
  xet(await choGoi((x) => x.d === "con/c1/sua" && x.m === "POST" && x.body?.ten === "Kenny Vũ"), "gửi tên đã trim + gộp khoảng trắng");
  xet(await doi("Đã lưu hồ sơ Kenny Vũ"), "báo đã lưu");
  kb["POST con/c1/sua"] = { status: 400, body: { error: "ten_trung", message: "Nhà đã có Con tên «Bill» — chọn tên khác nhé" } };
  await di("/ho-so/sua?id=c1");
  await doi("Tên gọi ở nhà");
  await go("Tên gọi ở nhà", "Bill");
  await sleep(200);
  await bam("Lưu hồ sơ Bill");
  xet(await doi("Nhà đã có Con tên"), "tên trùng ⇒ hiện lỗi từ máy chủ");
  xet(await js(`document.body.innerText.includes("Lưu hồ sơ Bill")`), "lỗi ⇒ vẫn ở màn sửa");
});

await kichBan("#1324 Thêm con trùng tên bé đã có ⇒ «Đã có bé tên này — mở hồ sơ bé?», nút Lưu tắt, không gửi; máy chủ báo ten_trung ⇒ cũng báo, không đi tiếp", async () => {
  await di("/ho-so/them");
  await doi("Tên gọi ở nhà");
  await go("Tên gọi ở nhà", "  bill ");
  await go("Đặt PIN 4 số", "3846");
  await sleep(300);
  xet(await doi("Đã có bé tên này — mở hồ sơ bé?"), "tên trùng «Bill» (khác hoa thường, khoảng trắng) ⇒ báo ngay dưới ô tên");
  xet(await doi("Đổi tên khác để thêm bé mới"), "nút Lưu tắt, nói vì sao");
  nhatKy.length = 0;
  await bam("Lưu hồ sơ bill");
  await sleep(300);
  xet(!nhatKy.some((x) => x.d === "con" && x.m === "POST"), "tên trùng ⇒ không gửi POST con");
  await bam("Mở hồ sơ Bill ›");
  xet(await doi("Sửa hồ sơ"), "«Mở hồ sơ Bill ›» ⇒ hồ sơ bé đã có");
  // danh sách bé chưa có bé trùng (vd Ba Mẹ khác vừa thêm) ⇒ máy chủ báo ten_trung ⇒ màn báo, không sang bước thiết lập
  kb["POST con"] = { status: 400, body: { error: "ten_trung", message: "Nhà đã có Con tên «Na» — chọn tên khác nhé" } };
  await di("/ho-so/them");
  await doi("Tên gọi ở nhà");
  await go("Tên gọi ở nhà", "Na");
  await nhanChuot(await viTriYen(`() => document.querySelector('[aria-label^="Chọn năm sinh của con"]')`));
  await doi("Chọn 20");
  await bamDauCo("Chọn 20");
  await go("Đặt PIN 4 số", "3846");
  await sleep(300);
  await bam("Lưu hồ sơ Na");
  xet(await doi("Đã có bé tên này — mở hồ sơ bé?"), "máy chủ ten_trung ⇒ báo «Đã có bé tên này»");
  xet(await js(`document.body.innerText.includes("Lưu hồ sơ Na") && !location.pathname.includes("thiet-lap")`), "vẫn ở màn Thêm con");
  delete kb["POST con"];
});

await kichBan("#1036 Nút Lưu mờ nói thiếu gì: Sửa hồ sơ xoá tên ⇒ «Cần tên gọi để lưu» (nút không giữ tên cũ); Sửa việc xoá tên ⇒ «Cần tên việc để lưu»", async () => {
  await di("/ho-so/sua?id=c1");
  await doi("Tên gọi ở nhà");
  await go("Tên gọi ở nhà", "");
  xet(await doi("Cần tên gọi để lưu"), "xoá tên ⇒ dòng «Cần tên gọi để lưu»");
  xet(await js(`!document.body.innerText.includes("Lưu hồ sơ ${KEN}")`), "nút không còn hiện tên cũ");
  await di("/giao-nv/sua?id=t0");
  await doi("Lưu việc «Dọn phòng»");
  await go("Tên việc", "");
  xet(await doi("Cần tên việc để lưu"), "Sửa việc xoá tên ⇒ «Cần tên việc để lưu»");
  xet(await js(`!document.body.innerText.includes("Lưu việc «Dọn phòng»")`), "nút Lưu việc không giữ tên cũ");
  await go("Tên việc", "Dọ");
  xet(await doi("Tên việc cần ít nhất 3 ký tự để lưu"), "tên quá ngắn ⇒ nói cần ít nhất 3 ký tự");
});

await kichBan("#1298 Sửa hồ sơ: Ba Mẹ tự chọn lại năm sinh rồi Lưu (gửi namSinh), không còn nút nhắn AiiGrow đổi giúp", async () => {
  await di("/ho-so/sua?id=c1");
  await doi("Tên gọi ở nhà");
  const c0 = await chu();
  xet(!c0.includes("Đổi năm sinh") && !c0.includes("AiiGrow đổi giúp"), "không còn nút «Đổi năm sinh» / câu nhờ AiiGrow");
  // `!!` nằm TRONG biểu thức: trả thẳng phần tử DOM qua returnByValue thì CDP báo lỗi (vòng tham chiếu React) ⇒ js() luôn ra undefined
  xet(await js(`!!document.querySelector('[aria-label="Chọn năm sinh của con, đang là 2017"]')`), "ô năm sinh bấm được, đang là 2017");
  await nhanChuot(await viTriYen(`() => document.querySelector('[aria-label^="Chọn năm sinh của con"]')`));
  await doi("Chọn 2017");
  xet(await js(`!document.querySelector('[aria-label="Năm sinh ' + (new Date().getFullYear() - 2) + '"]')`), "bánh xe không có năm bé 2 tuổi (máy chủ chỉ nhận 3–18 tuổi)");
  await nhanChuot(await viTriYen(`() => document.querySelector('[aria-label="Năm sinh 2016"]')`));
  xet(await doi("Chọn 2016"), "chạm 2016 trên bánh xe ⇒ nút «Chọn 2016»");
  await bamDauCo("Chọn 2016");
  xet(await js(`!!document.querySelector('[aria-label="Chọn năm sinh của con, đang là 2016"]')`), "ô năm sinh đổi thành 2016");
  await sleep(200);
  nhatKy.length = 0;
  await bam(`Lưu hồ sơ ${KEN}`);
  xet(await choGoi((x) => x.d === "con/c1/sua" && x.m === "POST" && x.body?.namSinh === 2016 && x.body?.ten === KEN), "chỉ đổi năm sinh ⇒ vẫn lưu, gửi namSinh 2016");
  // năm sai (máy chủ chặn) ⇒ báo lỗi, ở lại màn sửa
  kb["POST con/c1/sua"] = { status: 400, body: { error: "nam_sinh_sai", message: "Năm sinh chưa đúng" } };
  await di("/ho-so/sua?id=c1");
  await doi("Tên gọi ở nhà");
  await nhanChuot(await viTriYen(`() => document.querySelector('[aria-label^="Chọn năm sinh của con"]')`));
  await doi("Chọn 2017");
  await nhanChuot(await viTriYen(`() => document.querySelector('[aria-label="Năm sinh 2018"]')`));
  await doi("Chọn 2018");
  await bamDauCo("Chọn 2018");
  await sleep(200);
  await bam(`Lưu hồ sơ ${KEN}`);
  xet(await doi("Năm sinh chưa đúng"), "máy chủ từ chối ⇒ hiện lỗi");
  xet(await js(`location.pathname === "/ho-so/sua"`), "lỗi ⇒ vẫn ở màn sửa");
});

await kichBan("#1052 Nút mờ nói lý do: Giờ chơi (khoảng + lỗi tại ô + sát nút), mời bằng email, Sửa hồ sơ không đổi ⇒ báo + về hồ sơ, Thêm web, Cộng sao 0", async () => {
  // 1. Giờ chơi: ghi khoảng cho phép; 0 / 999 / trống ⇒ dòng đỏ dưới ô + «Sửa để lưu · Thứ 2 – Thứ 6: …» sát nút
  await di("/ho-so/c1/gio-choi");
  xet(await doi("Mỗi ô từ 10 đến 720 phút"), "ghi khoảng cho phép ngay từ đầu");
  for (const v of ["0", "999", ""]) {
    await go("Số phút ngày thường", v);
    xet(await doi("Sửa để lưu · Thứ 2 – Thứ 6: từ 10 đến 720 phút") && await doi("Từ 10 đến 720 phút"), `ngày thường «${v}» ⇒ nói ô nào sai + khoảng`);
  }
  await di("/ho-so/c1/gio-choi");
  await doi("Lưu giờ chơi");
  nhatKy.length = 0;
  await bam("Lưu giờ chơi");
  xet(await doi(`Giờ chơi của ${KEN} giữ nguyên, chưa đổi gì`), "chưa đổi gì ⇒ bấm Lưu vẫn báo (không mờ im lặng)");
  xet(!nhatKy.some((x) => x.d === "con/c1/gio-choi" && x.m === "POST"), "chưa đổi gì ⇒ không gửi máy chủ");
  // 2. Mời bằng email: đang gõ sai dạng ⇒ dòng nhắc như bên SĐT
  await di("/moi-nguoi-nha");
  await doi("làm được gì?");
  xet(await doi("Nhập số điện thoại để gửi lời mời"), "ô trống ⇒ nói cần SĐT");
  await bam("Email");
  await js(`document.querySelector('[aria-label="Email người được mời"]')?.focus()`);   // đang gõ (chưa rời ô) — trước #1052 lúc này không có dòng nào
  await sleep(150);
  await go("Email người được mời", "ba.tuan@");
  xet(await doi("Email cần có @ và tên miền, ví dụ ten@email.com"), "email sai dạng ⇒ có dòng báo ngay khi gõ");
  // 3. Sửa hồ sơ mở thẳng (không có màn trước): không đổi gì ⇒ báo + về hồ sơ bé; đổi tên ⇒ về hồ sơ, không kẹt ở màn sửa
  await di("/ho-so/sua?id=c1");
  await doi(`Lưu hồ sơ ${KEN}`);
  nhatKy.length = 0;
  await bam(`Lưu hồ sơ ${KEN}`);
  xet(await doi(`Hồ sơ ${KEN} giữ nguyên, chưa đổi gì`), "không đổi gì ⇒ toast «giữ nguyên»");
  let duong = "";
  for (let t = 0; t < 6000 && duong !== "/ho-so/c1"; t += 250) { duong = String(await js("location.pathname")); if (duong !== "/ho-so/c1") await sleep(250); }
  xet(duong === "/ho-so/c1", "không đổi gì ⇒ thoát về hồ sơ bé");
  xet(!nhatKy.some((x) => x.d === "con/c1/sua"), "không đổi gì ⇒ không gửi máy chủ");
  await di("/ho-so/sua?id=c1");
  await doi("Tên gọi ở nhà");
  await go("Tên gọi ở nhà", "Kenny Mới");
  await sleep(200);
  await bam("Lưu hồ sơ Kenny Mới");
  xet(await choGoi((x) => x.d === "con/c1/sua" && x.body?.ten === "Kenny Mới"), "đổi tên ⇒ gửi máy chủ");
  duong = "";
  for (let t = 0; t < 6000 && duong !== "/ho-so/c1"; t += 250) { duong = String(await js("location.pathname")); if (duong !== "/ho-so/c1") await sleep(250); }
  xet(duong === "/ho-so/c1", "lưu xong (mở thẳng màn sửa) ⇒ về hồ sơ bé, không kẹt ở màn có tiêu đề tên cũ");
  // 4. Thêm web chỉ có ô gõ ⇒ không nói «danh sách trên»
  await di("/web/them?con=c1");
  xet(await doi("Chạm ＋ ở trang gợi ý, hoặc gõ địa chỉ trang web vào ô trên"), "Thêm web chưa gõ ⇒ nói chạm ＋ ở gợi ý hoặc gõ địa chỉ");
  xet(!(await chu()).includes("danh sách trên"), "Thêm web không còn «danh sách trên»");
  await go("Địa chỉ trang web", "tiktok.com");
  xet(await doi("Chạm ＋ ở trang muốn thêm trong kết quả"), "có kết quả ⇒ nói chạm ＋");
  // 5. Ví sao › Điều chỉnh: số 0 / âm ⇒ nói cần từ 1 đến 9.999
  await di("/vi/c1");
  await doi("± Điều chỉnh"); await bam("± Điều chỉnh");
  await doi(`Điều chỉnh sao của ${KEN}`);
  await go("Lý do", "Thưởng");
  for (const v of ["0", "-3"]) {
    await go("Số sao", v);
    xet(await doi("Số sao phải lớn hơn 0") && await doi("Sửa số sao để cộng"), `số sao «${v}» ⇒ nói vì sao nút Cộng mờ`);
    // #1103: nút không nhắc lại số sai («Cộng -3 sao»); số âm ⇒ ô chỉ đường sang «Trừ sao»
    xet(!(await chu()).includes(`Cộng ${v} sao`), `số sao «${v}» ⇒ nút không ghi «Cộng ${v} sao»`);
    if (v.startsWith("-")) xet(await doi("muốn trừ thì chọn «Trừ sao»"), "số âm ⇒ ô chỉ sang «Trừ sao»");
  }
  // #1103: «-3» rồi chọn «Trừ sao» ⇒ ô còn «3», nút «Trừ 3 sao»
  await bam("Trừ sao");
  xet(await doi("Trừ 3 sao") && await js(`[...document.querySelectorAll("input")].find((e) => e.getAttribute("aria-label") === "Số sao")?.value`) === "3", "«-3» + chọn Trừ sao ⇒ bỏ dấu trừ, nút «Trừ 3 sao»");
  await bam("Cộng sao");
  await go("Số sao", "");
  xet(await doi("Số sao cần từ 1 đến 9.999 để cộng"), "ô số sao trống ⇒ nói cần số từ 1 đến 9.999");
});

await kichBan("#1056 Ô nhập số: số sao quà «-5» báo lỗi (không thành 5), giờ chơi mỗi ngày một khoảng 10–720 phút, «-60» / 999 báo rõ", async () => {
  // 1. Quà Ba Mẹ tự điền › Tự chọn… › «-5»: ô giữ «-5», dòng đỏ dưới ô, «Thêm quà» mờ, không gửi máy chủ
  await di("/vi/qua?con=c1&tab=nha");
  await doi("Quà Ba Mẹ đã điền");
  await go("Quà con muốn", "Quà thử số âm");
  await sleep(200);
  xet(!(await chu()).includes("Tự chọn…"), "#1132: quà nhà không còn chip «Tự chọn…» — giá dùng «＋» như Thiết lập con");
  await bamChon('[aria-label="Tự nhập số sao"]');
  await sleep(300);
  await go("Số sao", "-5");
  xet(await doi("Số sao phải lớn hơn 0"), "«-5» ⇒ báo lỗi ngay dưới ô");
  xet(await js(`[...document.querySelectorAll("input")].find((e) => e.getAttribute("aria-label") === "Số sao")?.value`) === "-5", "ô giữ đúng «-5», không tự thành 5");
  nhatKy.length = 0;
  await bam("Thêm quà");
  await sleep(500);
  xet(!nhatKy.some((x) => x.d === "qua" && x.m === "POST"), "«-5» ⇒ nút Thêm quà mờ, không gửi máy chủ");
  await go("Số sao", "0");
  xet(await doi("Số sao phải lớn hơn 0"), "«0» ⇒ báo lỗi");
  await go("Số sao", "25");
  await sleep(300);
  xet(!(await chu()).includes("Số sao phải lớn hơn 0"), "số hợp lệ ⇒ hết lỗi");
  // 1b. Lần đầu › Tạo quà nhà (form chuẩn #1161) › «＋» số sao: «-5» / quá trần báo lỗi tại ô; «Thêm quà này» không gửi số chip cũ
  await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify({ conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }] }))})`);
  await goi("Page.navigate", { url: `${GOC}/thiet-lap/qua` });
  await doi("Thêm quà này");
  await go("Tên quà", "Quà thử số âm");
  await sleep(200);
  await bamChon('[aria-label="Tự nhập số sao"]');
  await sleep(300);
  await go("Số sao", "-5");
  xet(await doi("Số sao phải lớn hơn 0"), "Lần đầu: «-5» ⇒ báo lỗi tại ô");
  nhatKy.length = 0;
  await bam("Thêm quà này");
  await sleep(500);
  xet(!nhatKy.some((x) => x.d === "qua" && x.m === "POST"), "Lần đầu: «-5» ⇒ «Thêm quà này» mờ, không gửi quà với số chip cũ");
  await go("Số sao", "10000");
  xet(await doi("Tối đa 9.999 sao"), "Lần đầu: 10000 ⇒ «Tối đa 9.999 sao» (trần máy chủ), không kẹp lặng lẽ");
  // 2. Giờ chơi mỗi ngày: khoảng ghi trên màn; 241 hợp lệ; «-60» / 999 báo khoảng sát nút
  await di("/ho-so/c1/gio-choi");
  xet(await doi("Mỗi ô từ 10 đến 720 phút"), "ghi khoảng «từ 10 đến 720 phút» trên màn");
  for (const v of ["-60", "999"]) {
    await go("Số phút ngày thường", v);
    xet(await doi("Sửa để lưu · Thứ 2 – Thứ 6: từ 10 đến 720 phút"), `«${v}» ⇒ nói khoảng sát nút Lưu`);
  }
  await go("Số phút ngày thường", "241");
  await sleep(300);
  xet(!(await chu()).includes("Sửa để lưu"), "241 nằm trong khoảng ⇒ lưu được, không báo lỗi");
});

await kichBan("Lần đầu · Hồ sơ con (#306): PIN 4 số bắt buộc ở cả 3 nút; «+ Thêm con khác» trên, nút nổi dưới (Lưu & ghép máy cho <Con> / Xong, giao việc cho <Con đầu> trước)", async () => {
  const viTri = (a, b) => js(`(() => { const t = document.body.innerText; return [t.indexOf(${JSON.stringify(a)}), t.indexOf(${JSON.stringify(b)})]; })()`);
  await di("/thiet-lap/ten-con");
  await doi("Tên gọi ở nhà");
  await go("Tên gọi ở nhà", "Bảo Anh");
  await sleep(300);
  const [a, b] = await viTri("+ Thêm con khác", "Lưu & ghép máy cho Bảo Anh");
  xet(a > 0 && b > a, "«+ Thêm con khác» nằm trên «Lưu & ghép máy cho Bảo Anh»");
  nhatKy.length = 0;
  await bam("Lưu & ghép máy cho Bảo Anh");
  await bam("+ Thêm con khác");
  await sleep(600);
  xet(!nhatKy.some((x) => x.d === "thiet-lap") && (await chu()).includes("Đặt mã PIN 4 số cho con trước"), "chưa có PIN: «Lưu & ghép máy» tắt, «+ Thêm con khác» báo cần PIN, không gửi gì");
  await go("Đặt PIN 4 số", "48");
  await bam("Lưu & ghép máy cho Bảo Anh");
  await sleep(400);
  xet(!nhatKy.some((x) => x.d === "thiet-lap"), "PIN mới 2 số vẫn không lưu");
  await go("Đặt PIN 4 số", "4821");
  await sleep(300);
  nhatKy.length = 0;
  await bam("Lưu & ghép máy cho Bảo Anh");
  xet(await choGoi((x) => x.d === "thiet-lap" && x.m === "POST"), "đủ PIN 4 số ⇒ lưu hồ sơ");
  xet(await choGoi((x) => /^con\/[^/]+\/pin$/.test(x.d) && x.m === "POST" && x.body?.pin === "4821"), "đặt PIN cho con vừa lưu");
  // đã có con khác ⇒ «Xong, giao việc cho <Con đầu> trước» thay «Lưu & ghép máy»
  await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify({ daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }] }))})`);
  await goi("Page.navigate", { url: `${GOC}/thiet-lap/ten-con` });
  await doi("Tên gọi ở nhà");
  await go("Tên gọi ở nhà", "Bảo Minh");
  await sleep(300);
  const c = await chu();
  const [a2, b2] = await viTri("+ Thêm con khác", "Xong, giao việc cho Bảo Anh trước");
  xet(a2 > 0 && b2 > a2 && !c.includes("Lưu & ghép máy"), "con thứ hai: «+ Thêm con khác» trên, «Xong, giao việc cho Bảo Anh trước» dưới, không còn «Lưu & ghép máy»");
  nhatKy.length = 0;
  await bam("Xong, giao việc cho Bảo Anh trước");
  await sleep(500);
  xet(!nhatKy.some((x) => x.d === "thiet-lap"), "chưa PIN: «Xong, giao việc…» không lưu con đang điền");
  await go("Đặt PIN 4 số", "7391");
  await sleep(300);
  await bam("Xong, giao việc cho Bảo Anh trước");
  xet(await choGoi((x) => x.d === "thiet-lap" && x.m === "POST" && x.body?.con?.ten === "Bảo Minh"), "có PIN ⇒ lưu Bảo Minh rồi sang Giao việc");
});

await kichBan("#508 Lần đầu: quay lại «Con nhà mình» sửa hồ sơ rồi lưu ⇒ việc, giờ, app, web đã chọn ở các bước sau còn nguyên", async () => {
  const TL = { conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }], cheDoChan: "chi_app_duoc_phep", saoKhoiDau: 50,
    apps: [{ ten: "Google Classroom", tinhGio: false }], webs: [{ muc: "vioedu.vn", tinhGio: false }], viec: ["hoc-doc-sach-20"], viecRieng: ["Tưới cây"] };
  const tlNay = async () => JSON.parse((await js(`sessionStorage.getItem("aiigrow.thiet-lap")`)) ?? "{}");
  kb["POST con/c1/pin"] = { ok: true };
  await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify(TL))})`);
  await goi("Page.navigate", { url: `${GOC}/thiet-lap/ten-con` });
  await doi("Tên gọi ở nhà");
  await go("Tên gọi ở nhà", "Bảo Anh Nhí");
  await go("Đặt PIN 4 số", "4821");
  await sleep(300);
  nhatKy.length = 0;
  await bam("Lưu & ghép máy cho Bảo Anh Nhí");
  xet(await choGoi((x) => x.d === "thiet-lap" && x.m === "POST"), "lưu hồ sơ sửa");
  await sleep(500);
  const t = await tlNay();
  xet(t.tenCon === "Bảo Anh Nhí" && t.apps?.[0]?.ten === "Google Classroom" && t.webs?.[0]?.muc === "vioedu.vn" && t.saoKhoiDau === 50 && t.cheDoChan === "chi_app_duoc_phep",
    "lưu lại hồ sơ cùng con ⇒ app, web, sao, chế độ còn nguyên");
  xet(t.viec?.[0] === "hoc-doc-sach-20" && t.viecRieng?.[0] === "Tưới cây", "việc đã chọn + việc riêng còn nguyên");
});

await kichBan("#1409 Mời người nhà bằng email: một đường — không còn «Xem cách gửi link»; «Gửi lời mời» mới tạo lời mời ⇒ «Đã mời» ghi email", async () => {
  await di("/moi-nguoi-nha");
  await doi("làm được gì?");
  await bam("Email");
  await go("Email người được mời", "abc@example.com");
  await sleep(300);
  xet(!(await chu()).includes("chưa có app"), "không còn dòng «… chưa có app? Xem cách gửi link»");
  await sleep(300);
  xet(!nhatKy.some((x) => x.d === "thanh-vien/moi"), "gõ email chưa tạo lời mời");
  await bam("Gửi lời mời cho abc@example.com");
  xet(await choGoi((x) => x.d === "thanh-vien/moi" && x.m === "POST" && x.body?.dinhDanh === "abc@example.com"), "bấm «Gửi lời mời» ⇒ tạo lời mời");
  xet(await doi("Đã mời abc@example.com!"), "«Đã mời» ghi email (#1408)");
  xet(!(await chu()).includes("Sao chép link"), "«Đã mời» không còn «Sao chép link»");
});

await kichBan("Lần đầu · Màu của con (#483): avatar và thẻ hồ sơ (#1126) đổi theo màu chọn (bảng cam · xanh dương · hồng · xanh lá · tím), chữ navy", async () => {
  const chup = async (ten) => { if (process.env.PHA_ANH) { const a = await goi("Page.captureScreenshot", { format: "png" }); if (a?.data) (await import("node:fs")).writeFileSync(`${process.env.PHA_ANH}/${ten}.png`, Buffer.from(a.data, "base64")); } };
  const avt = () => js(`(() => { const e = [...document.querySelectorAll("div")].find((x) => { const c = getComputedStyle(x); return c.width === "78px" && c.height === "78px" && /^[A-ZĐ?]$/.test(x.innerText.trim()); }); if (!e) return null; return [getComputedStyle(e).backgroundColor, getComputedStyle(e.querySelector("div,span")||e).color]; })()`);
  await di("/thiet-lap/ten-con");
  await doi("Tên gọi ở nhà");
  await go("Tên gọi ở nhà", "Bảo Anh");
  await sleep(300);
  const MAU = [[245, 169, 87], [111, 168, 232], [233, 139, 171], [92, 185, 143], [165, 139, 224]];
  for (let i = 0; i < 5; i++) {
    await js(`(() => { const e = document.querySelector('[aria-label="Màu ${i + 1}"]'); if (e) e.click(); })()`);
    await sleep(250);
    const r = await avt();
    xet(!!r && r[0] === `rgb(${MAU[i].join(", ")})`, `bấm Màu ${i + 1} ⇒ avatar đổi sang màu đã chọn (${r?.[0]})`);
    // #1126: thẻ hồ sơ trên cùng loang theo màu đã chọn (dải kết thúc ở đúng màu)
    xet(await js(`[...document.querySelectorAll("div")].some((x) => { const g = getComputedStyle(x).backgroundImage; return g.includes("linear-gradient") && g.includes("rgb(${MAU[i].join(", ")})"); })`), `bấm Màu ${i + 1} ⇒ thẻ hồ sơ loang theo màu đã chọn`);
    await chup(`mau-${i + 1}`);
  }
});

await kichBan("Lần đầu · hai con liền nhau (#483): «+ Thêm con khác» lưu con đang nhập, form trống, màu nhảy sang màu kế, nút chính «Xong, giao việc cho <con đầu> trước»", async () => {
  const chup = async (ten) => { if (process.env.PHA_ANH) { const a = await goi("Page.captureScreenshot", { format: "png" }); if (a?.data) (await import("node:fs")).writeFileSync(`${process.env.PHA_ANH}/${ten}.png`, Buffer.from(a.data, "base64")); } };
  kb["POST con/c1/pin"] = { ok: true };
  await di("/thiet-lap/ten-con");
  await doi("Tên gọi ở nhà");
  await go("Tên gọi ở nhà", "Bảo Anh");
  await go("Đặt PIN 4 số", "4821");
  await sleep(300);
  await chup("2con-1-man-con");
  nhatKy.length = 0;
  await bam("+ Thêm con khác");
  xet(await choGoi((x) => x.d === "thiet-lap" && x.m === "POST" && x.body?.con?.ten === "Bảo Anh"), "bấm «+ Thêm con khác» ⇒ lưu Bảo Anh");
  await sleep(600);
  const c = await chu();
  xet(c.includes("Xong, giao việc cho Bảo Anh trước") && !c.includes("Lưu & ghép máy"), "con thứ hai: nút chính «Xong, giao việc cho Bảo Anh trước»");
  xet(await js(`(() => { const e = [...document.querySelectorAll("div")].find((x) => { const c = getComputedStyle(x); return c.width === "78px" && c.height === "78px" && /^[A-ZĐ?]$/.test(x.innerText.trim()); }); return !!e && getComputedStyle(e).backgroundColor === "rgb(111, 168, 232)"; })()`), "màu tự nhảy sang màu kế tiếp (Màu 2, xanh dương, avatar đổi theo)");
  await chup("2con-2-con-thu-hai");
  await go("Tên gọi ở nhà", "Bảo Minh");
  await go("Đặt PIN 4 số", "7391");
  await sleep(300);
  await chup("2con-3-da-dien-con-thu-hai");
  await di("/thiet-lap/giong?con=c2&tu=c1&nguon=lan-dau");
  await doi("dùng luật giống");
  await sleep(300);
  await chup("2con-4-giong");
});

await kichBan("Lần đầu · mở lại hồ sơ Con ĐÃ có PIN (#306): không bắt gõ lại PIN, ô trống không POST PIN; gõ dở thì báo đủ 4 số", async () => {
  kb["GET con/c1"] = { ...(kb["GET con/c1"] ?? {}), coPin: true };
  await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify({ conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }] }))})`);
  await goi("Page.navigate", { url: `${GOC}/thiet-lap/ten-con` });
  xet(await doi("Con đã có PIN"), "Con đã có PIN ⇒ ghi chú «để trống nếu giữ nguyên»");
  nhatKy.length = 0;
  await bam("Lưu & ghép máy cho Bảo Anh");
  xet(await choGoi((x) => x.d === "thiet-lap" && x.m === "POST"), "PIN trống vẫn lưu được");
  await sleep(400);
  xet(!nhatKy.some((x) => /^con\/[^/]+\/pin$/.test(x.d)), "không POST PIN khi ô trống (không đè PIN cũ)");
});

await kichBan("Lần đầu · Giờ chơi (#306): quà khởi đầu −/+ bước 10 (0…200), ô số phút gõ trực tiếp, −/+ 15 phút, «Không cần nghỉ» ⇒ phutMoiLuot 0, gửi đúng", async () => {
  kb["GET con/c1"] = { ...conCt("c1", "Bảo Anh"), may: [] };      // chưa ghép máy ⇒ bước App hiện gợi ý chung
  const TL = { conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }] };
  await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify(TL))})`);
  await goi("Page.navigate", { url: `${GOC}/thiet-lap/gio` });
  xet(await doi("Bảo Anh chơi máy thế nào?"), "tiêu đề «<Tên> chơi máy thế nào?»");
  const c = await chu();
  xet(c.includes("Quà khởi đầu cho con") && c.includes("1 sao = chơi 1 phút") && c.includes("= 1 tiếng rưỡi") && c.includes("= nửa tiếng") && c.includes("Chơi 30 phút") && c.includes("Nghỉ 30 phút"), "đủ thẻ quà + quy ra tiếng + hình Chơi / Nghỉ 30 phút");
  xet(!/tối đa|lượt|Hết giờ/.test(c), "không còn chữ «tối đa», «lượt»");
  const bamNhan = (nhan) => js(`(() => { const e = [...document.querySelectorAll('[aria-label]')].find((x) => x.getAttribute("aria-label") === ${JSON.stringify(nhan)}); if (!e) return false; e.click(); return true; })()`);
  const so = () => js(`(() => { const e = [...document.querySelectorAll("[aria-label]")].find((x) => /^\\d+ sao$/.test(x.getAttribute("aria-label"))); return e ? e.getAttribute("aria-label") : null; })()`);
  for (let i = 0; i < 3; i++) await bamNhan("Thêm 10 sao");
  xet(await so() === "60 sao", "bấm + ba lần: 30 → 60 sao");
  for (let i = 0; i < 25; i++) await bamNhan("Thêm 10 sao");
  xet(await so() === "200 sao", "trần 200 sao");
  await go("Số phút ngày thường", "100");
  await bamNhan("Thêm 15 phút · Thứ 2 – Thứ 6");
  await go("Số phút cuối tuần", "5");
  await sleep(300);
  xet((await chu()).includes("Từ 10 đến 720 phút"), "ngày 5 phút ⇒ báo «Từ 10 đến 720 phút», nút Tiếp tắt");
  await go("Số phút cuối tuần", "150");
  await bamNhan("Bớt 15 phút · Chơi liền");
  await sleep(300);
  xet((await chu()).includes("= 2 tiếng rưỡi") && (await chu()).includes("Chơi 15 phút"), "150 phút = 2 tiếng rưỡi; hình đổi theo ô «Chơi liền» (15 phút)");
  await js(`(() => { const e = document.querySelector('[role=checkbox][aria-label="Không cần nghỉ"]'); e.click(); })()`);
  await sleep(200);
  nhatKy.length = 0;
  await bam("Tiếp: chọn app cho con");
  xet(await doi("Google Classroom"), "sang bước chọn app");
  const t = await js(`sessionStorage.getItem("aiigrow.thiet-lap")`);
  const j = JSON.parse(t ?? "{}");
  xet(j.saoKhoiDau === 200 && j.gioiHan?.ngayThuong === 115 && j.gioiHan?.cuoiTuan === 150 && j.gioiHan?.moiLuot === 0, "nhớ 200 sao · ngày 115 · cuối tuần 150 · Không cần nghỉ = 0");
});

await kichBan("Đổi tên máy (them-tw6apkag): mở màn đổi tên từ màn máy, gửi POST may/m1/doi-ten tên đã chuẩn hoá, quay về màn máy", async () => {
  await di("/may/m1");
  xet(await doi("Đổi tên máy"), "màn máy có «Đổi tên máy»");
  {
    // #1063: trang máy chia nhóm; «Gỡ máy» cuối trang, xa «Đổi tên máy»; chế độ chỉ hiện + dẫn về tab App & web
    // #1284: cuối trang đúng một hàng «Khoá máy này» | «Gỡ máy» — không còn «Vùng nguy hiểm», «Khoá riêng <máy>», «Khoá mọi máy của <bé>»
    const c = (await chu()) ?? "";
    const iKhoa = c.indexOf("Khoá / Mở"), iCai = c.indexOf("Cài đặt máy"), iDoi = c.indexOf("Đổi tên máy"), iNut = c.indexOf("Khoá máy này"), iGo = c.lastIndexOf("Gỡ máy");
    xet(iKhoa >= 0 && iCai > iKhoa && iDoi > iCai && iNut > iDoi && iGo > iNut, "#1063/#1284 nhóm Khoá / Mở → Cài đặt máy (Đổi tên máy) → hàng cuối «Khoá máy này» | «Gỡ máy»");
    xet(!c.includes("Vùng nguy hiểm") && !c.includes("Khoá riêng Laptop") && !c.includes("Khoá mọi máy của"), "#1284 bỏ «Vùng nguy hiểm», «Khoá riêng <máy>», «Khoá mọi máy của <bé>»");
    const [yKhoa, yGo] = await js(`(() => { const t = (x) => [...document.querySelectorAll("div,span")].filter((e) => e.innerText?.trim() === x).pop()?.getBoundingClientRect(); const a = t("Khoá máy này"), b = t("Gỡ máy"); return [a ? Math.round(a.top + a.height / 2) : -1, b ? Math.round(b.top + b.height / 2) : -2]; })()`);
    xet(Math.abs(yKhoa - yGo) <= 4, "#1284 «Khoá máy này» và «Gỡ máy» cùng một hàng");
    // #1305 (them-1016dwpz): hàng «Khoá máy này» | «Gỡ máy» là thanh cố định ở đáy màn — thấy ngay, không nằm trong phần cuộn
    const [dayKhoa, cuonChua] = await js(`(() => { const e = [...document.querySelectorAll("div,span")].filter((x) => x.innerText?.trim() === "Khoá máy này").pop(); if (!e) return [-1, true];
      const r = e.getBoundingClientRect(); let p = e.parentElement, cuon = false; while (p) { const o = getComputedStyle(p).overflowY; if ((o === "auto" || o === "scroll") && p.scrollHeight > p.clientHeight + 1) { cuon = true; break; } p = p.parentElement; }
      return [Math.round(r.bottom), cuon]; })()`);
    xet(dayKhoa > 0 && dayKhoa <= (await js("innerHeight")) && !cuonChua, "#1305 «Khoá máy này» | «Gỡ máy» nằm ở thanh đáy cố định, thấy ngay khi mở màn");
    xet(c.includes("chỉnh ở tab App & web") && c.includes("App & web ›"), "#1063 chế độ chặn ở trang máy chỉ hiện + dẫn về tab App & web");
  }
  await bam("Đổi tên máy");
  xet(await doi("Ba Mẹ sẽ thấy máy thế này"), "mở màn Đổi tên máy");
  nhatKy.length = 0;
  await go("Tên máy", "  Máy   học bài ");
  await bam("Lưu tên máy");
  xet(await choGoi((x) => x.d === "may/m1/doi-ten" && x.m === "POST" && x.body?.ten === "Máy học bài"), "gửi tên máy đã chuẩn hoá");
  xet(await doi("Đã đổi tên máy thành Máy học bài"), "lưu xong quay về màn máy, báo đã đổi tên");
});

// ---------------------------------------------------------------- #267 một máy nhiều Con (docs/API.md mục #267)
await kichBan("#1264 Thiết bị (bm2-may-ds): tiêu đề «Thiết bị», cảnh báo máy chưa bảo vệ + «Sửa ngay», máy lỗi lên đầu, thẻ «Bé dùng: …» + chấm trạng thái; không hàng chọn bé, không khối giải thích", async () => {
  kb = { ...kb, ...MAY_CHUNG };
  await di("/may");
  xet(await doi("Danh sách máy"), "mục «Danh sách máy»");
  const c = await chu();
  xet(c.includes("Thiết bị") && !c.includes("Máy trong nhà"), "tiêu đề «Thiết bị» (không còn «Máy trong nhà»)");
  xet(/4 máy · \d cần sửa/.test(c), "phụ đề «4 máy · N cần sửa»");
  xet(c.includes("chưa được bảo vệ") && await coChon('[aria-label^="Sửa ngay"]'), "thẻ cảnh báo đầu màn + nút «Sửa ngay»");
  xet(c.includes("Bé dùng: Bảo Anh, Bill") && c.includes("Đang dùng: Bill"), "máy chung: «Bé dùng: Bảo Anh, Bill» + «Đang dùng: Bill»");
  xet(c.includes("Bé dùng: Bảo Anh") && c.includes("Chưa bảo vệ"), "máy riêng: «Bé dùng: <bé>», máy lỗi «Chưa bảo vệ»");
  // Laptop của Bill (thiếu Chặn thật, vừa báo về) = cần sửa ⇒ đứng trước máy đang bảo vệ (Máy cả nhà, Laptop của Bảo Anh)
  const thuTu = await js(`(() => { const t = document.body.innerText; const l = t.lastIndexOf("Danh sách máy"); const s = t.slice(l); return [s.indexOf("Laptop của Bill"), s.indexOf("Máy cả nhà"), s.indexOf("Laptop của Bảo Anh")]; })()`);
  xet(Array.isArray(thuTu) && thuTu[0] >= 0 && thuTu[0] < thuTu[1] && thuTu[0] < thuTu[2], `máy cần sửa xếp đầu danh sách (${thuTu})`);
  xet(!(await js(`!!document.querySelector('[role="tablist"], [role="tab"][aria-label="Bill"]')`)), "không còn hàng chọn bé");
  xet(!c.includes("Từ 2 bé · bé chọn tên rồi nhập PIN") && !c.includes("Giờ chơi, sao, app đi theo từng bé"), "không khối Máy riêng / Máy dùng chung");
  xet(c.includes("Ghép thêm máy"), "đáy: «＋ Ghép thêm máy»");
  await bamChon('[aria-label^="Sửa ngay"]');
  await sleep(500);
  xet(/\/may\/m[23]$/.test(String(await js("location.pathname"))), "«Sửa ngay» mở máy cần sửa");
});

await kichBan("#1297 Hồ sơ Con › «Máy của <bé>» (/may?con=): chỉ máy bé đó dùng (máy riêng + máy chung có bé), không lẫn máy bé khác", async () => {
  kb = { ...kb, ...MAY_CHUNG };
  await di("/may?con=c2");
  xet(await doi("Danh sách máy"), "mục «Danh sách máy»");
  const c = await chu();
  xet(c.includes(`Máy của ${BILL}`) && /2 máy/.test(c), `tiêu đề «Máy của ${BILL}» + «2 máy»`);
  xet(c.includes("Laptop của Bill") && c.includes("Máy cả nhà"), "có máy riêng của Bill + máy chung có Bill");
  xet(!c.includes("Laptop của Bảo Anh") && !c.includes("iPad của Bảo Anh"), "không hiện máy riêng của bé khác");
  await di("/may?con=c1");
  xet(await doi("Danh sách máy"), "mục «Danh sách máy» (Bảo Anh)");
  const c1 = await chu();
  xet(c1.includes(`Máy của ${KEN}`) && /3 máy/.test(c1) && !c1.includes("Laptop của Bill"), `«Máy của ${KEN}» · 3 máy, không có Laptop của Bill`);
});

await kichBan("#267 Máy cả nhà: công tắc bỏ gán Bảo Anh ⇒ may/m4/con/c1/bo ⇒ Hoàn tác gán lại", async () => {
  kb = { ...kb, ...MAY_CHUNG };
  await di("/may/m4");
  xet(await doi("Bill đang dùng"), "thẻ sân: bé đang dùng");
  xet(await doi("Máy chung · 2 bé"), "chip «Máy chung · 2 bé»");
  xet(await doi("= 25 phút chơi"), "ô sao «= 25 phút chơi»");
  xet(await doi("Máy này ai dùng?"), "mục «Máy này ai dùng?»");
  nhatKy.length = 0;
  xet(await bamChon('[role="switch"][aria-label="Bảo Anh được dùng Máy cả nhà"]'), "bấm công tắc Bảo Anh");
  xet(await choGoi((x) => x.d === "may/m4/con/c1/bo" && x.m === "POST"), "gửi bỏ gán Bảo Anh");
  xet(await doi("Bảo Anh không còn dùng Máy cả nhà"), "báo đã bỏ + Hoàn tác");
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "may/m4/con/c1/gan"), "Hoàn tác ⇒ gán lại");
});

await kichBan("#1005 Máy chung: «Bill đang dùng từ 14:05» + «Tự đăng xuất khi không dùng · 10 phút» ⇒ chọn 15 ⇒ POST may/m4/tu-dang-xuat; máy riêng không có", async () => {
  kb = { ...kb, ...MAY_CHUNG };
  await di("/may/m4");
  xet(await doi("Bill đang dùng từ 14:05"), "thẻ sân: bé đang dùng từ giờ vào");
  xet(await doi("Tự đăng xuất khi không dùng · 10 phút"), "trang máy: dòng cài đặt tự đăng xuất (mặc định 10)");
  await di("/may/m4/chi-tiet");
  xet(await doi("Bill đang dùng từ 14:05"), "chi tiết: bé đang dùng từ giờ vào");
  xet(await doi("Tự đăng xuất khi không dùng · 10 phút"), "chi tiết: dòng cài đặt tự đăng xuất");
  await bam("Tự đăng xuất khi không dùng · 10 phút");
  xet(await doi("khoá máy cũng đăng xuất"), "bảng chọn có chữ phụ giải thích");
  nhatKy.length = 0;
  xet(await bam("15 phút"), "chọn 15 phút");
  xet(await choGoi((x) => x.d === "may/m4/tu-dang-xuat" && x.m === "POST" && x.body?.phut === 15), "gửi phut 15");
  xet(await doi("Máy tự đăng xuất sau 15 phút không dùng"), "báo đã đổi");
  await di("/may/m1");
  await doi("Cài đặt");
  xet(!((await chu()) ?? "").includes("Tự đăng xuất khi không dùng"), "máy riêng: không có dòng tự đăng xuất");
});

await kichBan("#1041 Nhãn «Máy riêng ›» ⇒ «Máy này ai dùng?»; bỏ bé đang dùng ⇒ hỏi lại; bỏ bé cuối ⇒ «Máy cần ít nhất 1 bé»; máy 1 bé ⇒ dòng «Tự đăng xuất» mờ", async () => {
  kb = { ...kb, ...MAY_CHUNG };
  await di("/may");
  await doi("Danh sách máy");
  xet(!(await js(`!!document.querySelector('[aria-label^="Máy riêng — đổi bé dùng"]')`)), "#1264: thẻ máy ở Thiết bị không còn nhãn «Máy riêng ›» (đổi bé dùng ở trang máy)");
  await di("/may/m4");
  await doi("Máy này ai dùng?");
  // bấm đúp công tắc Bảo Anh: chỉ MỘT lời gọi (công tắc khoá tới khi máy chủ trả lời)
  const ct = await viTriYen(`() => [...document.querySelectorAll('[role="switch"][aria-label="Bảo Anh được dùng Máy cả nhà"]')].filter((e) => e.getBoundingClientRect().width > 0).pop()`);
  nhatKy.length = 0;
  xet(!!ct, "thấy công tắc Bảo Anh");
  if (ct) { await Promise.all([nhanChuot(ct), nhanChuot(ct)]); }
  await choGoi((x) => x.d === "may/m4/con/c1/bo");
  await sleep(1200);
  xet(nhatKy.filter((x) => x.d.startsWith("may/m4/con/c1/")).length === 1, "bấm đúp: chỉ gửi một lần");
  await di("/may/m4");
  await doi("Máy này ai dùng?");
  nhatKy.length = 0;
  xet(await bamChon('[role="switch"][aria-label="Bill được dùng Máy cả nhà"]'), "bấm công tắc Bill (đang dùng máy)");
  xet(await doi("Bill đang dùng máy này — bỏ ra sẽ đăng xuất bé ngay."), "hỏi lại trước khi bỏ bé đang dùng");
  xet(!nhatKy.some((x) => x.d === "may/m4/con/c2/bo"), "chưa gửi gì khi còn hỏi");
  await bam("Bỏ Bill ra");
  xet(await choGoi((x) => x.d === "may/m4/con/c2/bo" && x.m === "POST"), "đồng ý ⇒ gửi bỏ gán Bill");
  xet(await doi("Bill không còn dùng Máy cả nhà"), "báo đã bỏ + Hoàn tác");
  kb = { ...kb, "GET may/m4/con": datConM4(["c2"]) };
  await di("/may/m4");
  await doi("Máy này ai dùng?");
  xet(await doi("Chỉ dùng cho máy dùng chung (từ 2 bé)"), "máy 1 bé: dòng «Tự đăng xuất» nói vì sao không có");
  nhatKy.length = 0;
  await bamChon('[role="switch"][aria-label="Bill được dùng Máy cả nhà"]');
  xet(await doi("Máy cần ít nhất 1 bé."), "bỏ bé cuối ⇒ nói lý do");
  xet(!nhatKy.some((x) => x.d === "may/m4/con/c2/bo"), "bỏ bé cuối: không gửi");
});

await kichBan("#267 Máy này ai dùng?: bỏ Bảo Anh ⇒ «Lưu · máy riêng của Bill» ⇒ POST may/m4/con {ds:[c2]}; iPad: bé khác «Không thêm được»", async () => {
  kb = { ...kb, ...MAY_CHUNG };
  await di("/may/m4/ai-dung");
  xet(await doi("2 bé = máy dùng chung."), "hộp ngọc «2 bé = máy dùng chung»");
  xet(await doi("0 sao"), "sao kẹp 0");
  xet(!((await chu()) ?? "").includes("−20 sao"), "không còn số âm −20 sao");
  await bamChon('[role="checkbox"][aria-label="Bảo Anh"]');
  xet(await doi("Lưu · máy riêng của Bill"), "nút đổi thành «Lưu · máy riêng của Bill»");
  nhatKy.length = 0;
  await bam("Lưu · máy riêng của Bill");
  xet(await choGoi((x) => x.d === "may/m4/con" && x.m === "POST" && JSON.stringify(x.body?.ds) === JSON.stringify(["c2"])), "gửi ds = [c2]");
  await di("/may/m2/ai-dung");
  xet(await doi("Không thêm được"), "iPad: Bill «Không thêm được»");
  xet(await doi("iPhone, iPad chỉ một bé:"), "iPad: giải thích chỉ một bé");
});

await kichBan("#792 Mã ghép: máy tính không nhắc «quét» / «vuốt ngang»; điện thoại «quét QR» · #1128 hai thẻ đã có app / chưa có app", async () => {
  const TL = { conId: "c1", tenCon: "Bảo Anh", namSinh: 2017, mau: 0, daLuu: [{ id: "c1", ten: "Bảo Anh", mau: 0, namSinh: 2017 }] };
  const vao = async () => { await di("/chao"); await js(`sessionStorage.setItem("aiigrow.thiet-lap", ${JSON.stringify(JSON.stringify(TL))})`); await goi("Page.navigate", { url: `${GOC}/thiet-lap/ghep` }); };
  await vao();
  xet(await doi("Mở app AiiGrow trên máy con, nhập mã này"), "máy tính: «nhập mã này»");
  const t = await chu();
  xet(!/quét|vuốt ngang/i.test(t) && !(await js(`!!document.querySelector('[aria-label^="Mã QR ghép máy"]')`)), "máy tính: không chữ «quét» / «vuốt ngang», không QR");
  xet(t.includes("Máy con chưa có app") && t.includes("Windows · Mac") && !!(await js(`!!document.querySelector('[aria-label="Sao chép link tải"]')`)), "máy tính: vẫn có thẻ «Máy con chưa có app» + «Sao chép» (#1128)");
  try {
    await goi("Emulation.setUserAgentOverride", { userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148" });
    await vao();
    xet(await doi("Máy con đã có app AiiGrow") && (await chu()).includes("quét QR"), "điện thoại: thẻ Cách 1 «quét QR hoặc nhập mã»");
    const t2 = await chu();
    xet(t2.includes("Máy con chưa có app") && t2.includes("File APK") && t2.includes("App Store") && t2.includes("Gửi link:"), "điện thoại: thẻ Cách 2 tải đúng hệ + «Gửi link:» (#1128)");
    // #1360: chạm «iPhone · iPad» ⇒ bảng tải nhắc dùng Apple ID trẻ em để con không tự gỡ được
    await nhanChuot(await viTriYen(`() => document.querySelector('[aria-label="Tải cho iPhone · iPad · App Store"]')`));
    xet(await doi("Để con không tự gỡ được: cho máy con dùng Apple ID trẻ em trong Chia sẻ trong gia đình."), "bảng tải iPhone: nhắc Apple ID trẻ em (#1360)");
  } finally { await goi("Emulation.setUserAgentOverride", { userAgent: "" }); }
});

await kichBan("#267 Ghép thêm máy chọn 2 bé ⇒ «Ghép máy chung · 2 bé» ⇒ POST ghep-may {conDs}", async () => {
  await di("/may/them?con=c1");
  xet(await doi("Máy mới cho bé nào?"), "màn chọn bé");
  await bamChon('[role="checkbox"][aria-label="Bill"]');
  xet(await doi("Máy dùng chung · 2 bé"), "chọn 2 bé ⇒ «Máy dùng chung · 2 bé»");
  nhatKy.length = 0;
  await bam("Lấy mã ghép máy chung cho 2 bé");
  xet(await choGoi((x) => x.d === "ghep-may" && x.m === "POST" && x.body?.conDs?.length === 2), "gửi ghep-may kèm conDs 2 bé");
  xet(await doi("Ghép máy chung · 2 bé"), "tiêu đề «Ghép máy chung · 2 bé»");
  xet(await doi("chọn 1 bé khi ghép"), "máy tính: nhắc iPhone/iPad chọn 1 bé khi ghép (không «quét»)");
});

await kichBan("#267 Khoá theo máy (Máy cả nhà: mọi bé «Sẽ khoá», máy khác «Vẫn dùng») · «chi tiết» không còn khoá theo bé (#1284)", async () => {
  kb = { ...kb, ...MAY_CHUNG };
  await di("/may/m4");
  await doi("Khoá máy này"); await bam("Khoá máy này");
  xet(await doi("Máy khác · không đổi gì"), "bảng khoá theo máy");
  xet(await doi("Sẽ khoá"), "bé trên máy «Sẽ khoá»");
  nhatKy.length = 0;
  await bam("Khoá Máy cả nhà ngay");
  xet(await choGoi((x) => x.d === "may/m4/khoa" && x.m === "POST" && x.body?.khoa === true), "gửi khoá theo máy");
  xet(!nhatKy.some((x) => /^con\/.*\/khoa$/.test(x.d)), "không khoá theo bé");
  await di("/may/m4/chi-tiet");
  xet(await doi("Sao của từng bé"), "màn «Máy cả nhà · chi tiết»");
  xet(await doi("Đang nợ Ba Mẹ 20 sao"), "bé nợ hiện «Đang nợ Ba Mẹ 20 sao»");
  {
    const c = (await chu()) ?? "";
    xet(!c.includes("Khoá mọi máy của") && !c.includes("Theo bé"), "#1284 chi tiết không còn thẻ khoá theo bé");
    xet(c.includes("Khoá máy này"), "chi tiết còn khoá theo máy «Khoá máy này»");
  }
});

// ---------------------------------------------------------------- PR #253 nối app (docs/API.md «Khớp thiết kế 14/11 — phần máy chủ còn lệch»)
await kichBan("Khoá máy <Con>? bỏ chọn iPad ⇒ khoá RIÊNG Laptop (may/m1/khoa, không khoá theo Con) ⇒ Hoàn tác mở đúng máy đó", async () => {
  await di("/hom-nay");
  await doi("Khoá mọi máy"); await bam("Khoá mọi máy");
  xet(await doi("Khoá bao lâu?"), "mở bảng «Khoá máy <Con>?»");
  xet(await bamChon('[role="checkbox"][aria-label="Khoá iPad"]'), "bỏ chọn iPad");
  await bamChon('[role="radio"][aria-label^="1 giờ"]');
  nhatKy.length = 0;
  xet(await bamDauCo("Khoá máy tới "), "nút đổi thành «Khoá máy tới HH:MM» (1 máy)");
  xet(await choGoi((x) => x.d === "may/m1/khoa" && x.m === "POST" && x.body?.khoa === true && !!x.body?.den), "gửi khoá riêng Laptop kèm hạn");
  xet(!nhatKy.some((x) => x.d === "con/c1/khoa" || x.d === "may/m2/khoa"), "không khoá theo Con, không khoá iPad");
  xet(await doi("Đã khoá Laptop của"), "báo đã khoá Laptop");
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "may/m1/khoa" && x.body?.khoa === false), "Hoàn tác ⇒ mở khoá Laptop");
});

await kichBan("Màn máy: «Khoá máy này» ⇒ bảng them-tmezw761 (máy khác «Vẫn dùng») ⇒ may/m1/khoa; máy đang khoá riêng ⇒ «Mở khoá Laptop», không còn «Khoá máy này»", async () => {
  await di("/may/m1");
  await doi("Khoá máy này"); await bam("Khoá máy này");
  xet(await doi("Máy khác · không đổi gì"), "bảng khoá theo máy: máy khác «Vẫn dùng»");
  nhatKy.length = 0;
  await bam("Khoá Laptop ngay");
  xet(await choGoi((x) => x.d === "may/m1/khoa" && x.m === "POST" && x.body?.khoa === true && !x.body?.den), "gửi khoá riêng Laptop (tới khi Ba Mẹ mở)");
  xet(!nhatKy.some((x) => x.d === "con/c1/khoa"), "không khoá theo Con");
  kb = { ...kb, ...CON_KHOA_M1 };
  await di("/may/m1");
  xet(await doi("Mở khoá Laptop"), "máy đang khoá riêng ⇒ hiện «Đang khoá tới …» + «Mở khoá Laptop»");
  xet(!((await chu()) ?? "").includes("Khoá máy này"), "#1284 máy đang khoá ⇒ hàng cuối không còn «Khoá máy này»");
  nhatKy.length = 0;
  await bam("Mở khoá Laptop");
  xet(await choGoi((x) => x.d === "may/m1/khoa" && x.body?.khoa === false), "mở khoá riêng Laptop");
  xet(await doi("Đã mở khoá Laptop"), "báo đã mở khoá");
});

await kichBan("#1105 Máy Windows mất mạng hơn 1 ngày ⇒ gợi ý khởi động lại máy, vẫn không báo về thì mở AiiGrow-Setup ghép lại", async () => {
  const tt = coBan["GET may/m1/tuan-thu"];
  kb = { ...kb, "GET may/m1/tuan-thu": { ...tt, hienThi: "mat_mang", matMang: true, trangThai: "ngoai_vong", lanCuoi: luc(60 * 26) } };
  await di("/may/m1");
  xet(await doi("Ba Mẹ thử khởi động lại máy"), "im hơn 1 ngày ⇒ gợi ý khởi động lại");
  xet(await doi("mở AiiGrow-Setup trên máy để ghép lại"), "vẫn không báo về ⇒ ghép lại bằng AiiGrow-Setup");
});

await kichBan("#967 Máy mất mạng: «Mở khoá Laptop» ⇒ «Đã gửi — Laptop sẽ nhận khi có mạng» (không báo «Đã mở khoá») + thẻ chờ tới khi máy báo về", async () => {
  const tt = coBan["GET may/m1/tuan-thu"];
  kb = { ...kb, ...CON_KHOA_M1, "POST may/m1/khoa": (b) => ({ ...khoaMayGia(b), choMang: true }),
    "GET may/m1/tuan-thu": { ...tt, hienThi: "mat_mang", matMang: true, trangThai: "ngoai_vong", lanCuoi: luc(40), khoaMay: { khoa: true, den: luc(-60) } } };
  await di("/may/m1");
  await doi("Mở khoá Laptop");
  kb = { ...kb, "GET may/m1/tuan-thu": { ...kb["GET may/m1/tuan-thu"], khoaMay: { khoa: false, den: null },
    suKien: [{ loai: "mo_khoa_may", chi_tiet: { ten: "Laptop" }, nguoi: "bm1", created_at: luc(0) }] } };
  nhatKy.length = 0;
  await bam("Mở khoá Laptop");
  xet(await choGoi((x) => x.d === "may/m1/khoa" && x.body?.khoa === false), "gửi lệnh mở khoá");
  xet(await doi("Đã gửi — Laptop sẽ nhận khi có mạng"), "máy mất mạng ⇒ báo «Đã gửi», không «Đã mở khoá»");
  xet(await doi("chưa báo về từ lúc đó"), "thẻ «Đã gửi — máy sẽ nhận khi có mạng» ở trang máy tới khi máy báo về");
});

await kichBan("#1435 Nhật ký máy: máy im lâu ghi giờ / ngày, không ghi «7217 phút»", async () => {
  const tt = coBan["GET may/m1/tuan-thu"];
  kb = { ...kb, "GET may/m1/tuan-thu": { ...tt, suKien: [45, 180, 7217].map((p, i) => ({ loai: "may_ngoai_vong", chi_tiet: { matNhipPhut: p }, nguoi: null, created_at: luc(i * 10) })) } };
  await di("/may/m1");
  xet(await doi("5 ngày không có tín hiệu"), "7217 phút ⇒ «5 ngày không có tín hiệu»");
  const c = (await chu()) ?? "";
  xet(c.includes("45 phút không có tín hiệu") && c.includes("3 giờ không có tín hiệu") && !c.includes("7217"), "45 phút giữ phút, 180 phút ⇒ 3 giờ");
});

await kichBan("#1305 Nhật ký máy: chỉ 5 dòng mới nhất + «Xem hết nhật ký ›», chạm thì hiện cả danh sách", async () => {
  const tt = coBan["GET may/m1/tuan-thu"];
  kb = { ...kb, "GET may/m1/tuan-thu": { ...tt, suKien: Array.from({ length: 8 }, (_, i) => ({ loai: "mo_khan_cap", chi_tiet: { phut: 30, lyDo: `Lượt NK${i + 1}` }, nguoi: "bm1", created_at: luc(i * 10) })) } };
  await di("/may/m1");
  xet(await doi("Lượt NK1"), "nhật ký hiện dòng mới nhất");
  const c = (await chu()) ?? "";
  xet(c.includes("Lượt NK5") && !c.includes("Lượt NK6") && !c.includes("Lượt NK8"), "#1305 chỉ 5 dòng mới nhất");
  xet(c.includes("Xem hết nhật ký ›"), "#1305 có «Xem hết nhật ký ›»");
  await bam("Xem hết nhật ký ›");
  xet(await doi("Lượt NK8"), "#1305 chạm «Xem hết nhật ký ›» ⇒ hiện cả 8 dòng");
  xet(!((await chu()) ?? "").includes("Xem hết nhật ký ›"), "#1305 đã hiện hết thì không còn «Xem hết nhật ký ›»");
});

await kichBan("#967 Tab App & web: «+ Thêm app» ngay trên tab (không qua «Sửa ›»); nút đáy chưa chọn nói rõ phải chạm chọn app", async () => {
  await di("/chan?con=c1");
  await doi("+ Thêm app");
  await bam("+ Thêm app");
  xet(await doi("Thêm app cho"), "mở thẳng màn Thêm app của bé");
  xet(await doi("Chạm ＋ ở app muốn thêm, hoặc gõ tên app để tìm"), "#1052/#1155: chưa chọn ⇒ dòng sát nút nói đúng cách thêm (chạm ＋ ở gợi ý)");
  xet(!(await chu()).includes("danh sách trên"), "#1052: không còn «Chạm chọn app ở danh sách trên»");
});

await kichBan("#772 Khoá THEO BÉ hiện ở trang máy: «<bé> đang bị khoá · mọi máy» + «Mở khoá <bé>» ⇒ con/c1/khoa {khoa:false}", async () => {
  kb = { ...kb, "GET may/m1/tuan-thu": { ...coBan["GET may/m1/tuan-thu"], khoaBe: [{ id: "c1", ten: KEN, den: luc(-60) }] } };
  await di("/may/m1");
  xet(await doi("đang bị khoá · mọi máy"), "trang máy hiện khoá theo bé");
  nhatKy.length = 0;
  await bamDauCo("Mở khoá ");
  xet(await choGoi((x) => x.d === "con/c1/khoa" && x.m === "POST" && x.body?.khoa === false), "mở khoá theo bé");
});

await kichBan("#1413 Máy vừa cài, con chưa đăng nhập: danh sách máy + trang máy hiện «Đã cài, chờ con đăng nhập»; Hôm nay không báo «chưa được bảo vệ»", async () => {
  const cho = { baoVe: "chua", baoVeThieu: [], baoVeCau: "Đã cài xong, chờ con đăng nhập tài khoản Windows của con lần đầu.", hienThi: "bao_ve", canSua: false, choCon: true };
  kb = { ...coBan, "GET tuan-thu": { ds: coBan["GET tuan-thu"].ds.map((m) => (m.id === "m1" ? { ...m, ...cho } : m)) },
    "GET may/m1/tuan-thu": { ...coBan["GET may/m1/tuan-thu"], ...cho } };
  await di("/may");
  xet(await doi("Đã cài, chờ con đăng nhập"), "danh sách máy nêu đang chờ con đăng nhập");
  await di("/may/m1");
  xet(await doi("Đã cài, chờ con đăng nhập"), "trang máy nêu đang chờ con đăng nhập");
  xet(!(await chu()).includes("✓ Đang bảo vệ"), "trang máy chưa nói «Đang bảo vệ»");
  await di("/hom-nay");
  await doi("Cần Ba Mẹ để ý");
  xet(!(await chu()).includes("Laptop của Bảo Anh · Windows 11 chưa được bảo vệ"), "Hôm nay không báo máy đang chờ con là «chưa được bảo vệ»");
});

await kichBan("#861 Tài khoản quản trị chưa có mật khẩu: trang máy + «Cần Ba Mẹ để ý» hiện cảnh báo; máy báo đã ổn ⇒ hết", async () => {
  const CAU = "Laptop của Bảo Anh: tài khoản quản trị chưa có mật khẩu — bé có thể tự vào và gỡ AiiGrow (Administrator)";
  kb = { ...kb, "GET may/m1/tuan-thu": { ...coBan["GET may/m1/tuan-thu"], quanTriTrong: ["Administrator"] },
    "GET can-de-y": { ds: [{ id: "quan_tri_trong:m1", loai: "canh_bao", tieu: `Cảnh báo: ${CAU}`, phu: "Đặt mật khẩu trên máy Con", luc: luc(5), con: "c1", may: "m1", so: 1, nut: "Xem", den: "/may/m1" }],
      soChuong: 1, soTab: 1, soTheoCon: { c1: 1 }, soCaNha: 0 },
    "GET cho-duyet": { ...coBan["GET cho-duyet"], yeuCau: [] } };
  await di("/may/m1");
  xet(await doi(CAU), "trang máy hiện cảnh báo kèm tên tài khoản");
  xet(await doi("Settings › Accounts › Sign-in options"), "trang máy hướng dẫn đặt mật khẩu");
  await di("/hom-nay");
  xet(await doi(CAU), "«Cần Ba Mẹ để ý» hiện cảnh báo");
  // agent báo [] ⇒ máy chủ bỏ dòng ở «Cần Ba Mẹ để ý» + quanTriTrong rỗng
  kb = { ...kb, "GET may/m1/tuan-thu": { ...coBan["GET may/m1/tuan-thu"], quanTriTrong: [] }, "GET can-de-y": { ds: [], soChuong: 0, soTab: 0, soTheoCon: {}, soCaNha: 0 } };
  await di("/may/m1");
  await doi("Đổi tên máy");
  xet(!(await chu()).includes("tài khoản quản trị chưa có mật khẩu"), "trang máy hết cảnh báo");
  await di("/hom-nay");
  await doi("Khoá mọi máy");
  xet(!(await chu()).includes("tài khoản quản trị chưa có mật khẩu"), "«Cần Ba Mẹ để ý» hết cảnh báo");
});

await kichBan("Thêm con (#1129): chỉ hỏi hồ sơ — bé mới 0 sao, giờ chơi 60 / 90 / 30; áp sẵn bộ việc theo tuổi + app gợi ý", async () => {
  await di("/ho-so/them");
  await doi("Tên gọi ở nhà");
  const c0 = await chu();
  xet(!c0.includes("Sao ban đầu") && !c0.includes("Mỗi ngày chơi bao lâu?") && !c0.includes("Chơi liền"), "form không còn ô sao / giờ chơi");
  await go("Tên gọi ở nhà", "Test 05-12");
  xet(await doi("Test 05-12 dùng PIN này để vào máy."), "#996: câu nhắc PIN dùng nguyên tên Ba Mẹ gõ, không rút còn «05-12»");
  await go("Tên gọi ở nhà", "Khang");
  await nhanChuot(await viTriYen(`() => document.querySelector('[aria-label^="Chọn năm sinh của con"]')`));
  await doi("Chọn 20");
  await bamDauCo("Chọn 20");
  await go("Đặt PIN 4 số", "4821");
  await sleep(300);
  nhatKy.length = 0;
  await bam("Lưu hồ sơ Khang");
  xet(await choGoi((x) => x.d === "con" && x.m === "POST" && x.body?.saoKhoiDau === 0 && x.body?.gioiHanNgayThuong === 60 && x.body?.gioiHanCuoiTuan === 90 && x.body?.phutMoiLuot === 30),
    "POST con gửi saoKhoiDau 0 + giờ chơi 60 / 90 / 30");
  xet(await choGoi((x) => x.d === "nhiem-vu/bo" && x.m === "POST") && await choGoi((x) => x.d === "thiet-lap" && x.m === "POST"), "tạo xong áp sẵn bộ việc theo tuổi + app gợi ý (bỏ dở vẫn có việc, có app)");
});

await kichBan("#1129 «Đã tạo hồ sơ · bước tiếp»: 6 bước như đăng ký, Bắt đầu ⇒ Ghép máy; «Để sau» về Cả nhà", async () => {
  kb = { ...kb, ...BAN_CA_NHA, "GET con/c4": { ...conCt("c4", "Khang"), avatar: "mau-3", coPin: true } };
  await di("/ho-so/c4/tiep");
  await doi("Còn 6 bước nữa nhé");
  const c = await chu();
  xet(["Ghép máy cho Khang", "Việc mỗi ngày của Khang", "Quà của Khang", "Sao và giờ chơi", "App cho Khang", "Web cho Khang"].every((x) => c.includes(x))
    && c.indexOf("Ghép máy cho Khang") < c.indexOf("Việc mỗi ngày của Khang") && c.indexOf("App cho Khang") < c.indexOf("Web cho Khang"), "đủ 6 bước, đúng thứ tự đăng ký");
  nhatKy.length = 0;
  await bam("Để sau");
  xet(await doi("Người lớn trông con"), "«Để sau» ⇒ về Cả nhà");
  await di("/ho-so/c4/tiep");
  await doi("Còn 6 bước nữa nhé");
  await bam("Bắt đầu: Ghép máy cho Khang");
  xet(await doi("Máy này cho Khang"), "Bắt đầu ⇒ màn Ghép máy lấy mã cho bé");
  xet((await js("location.pathname")) === "/thiet-lap/ghep", "đường /thiet-lap/ghep");
});

await kichBan("#1129 Cả nhà: không còn «Quà con đổi bằng sao»; #1264: mục «Thiết bị» không còn khối Máy riêng / Máy dùng chung (cả Cả nhà lẫn màn Thiết bị)", async () => {
  kb = { ...kb, ...BAN_CA_NHA };
  await di("/cai-dat");
  await doi("Người lớn trông con");
  const c = await chu();
  xet(!c.includes("Quà con đổi bằng sao"), "Cả nhà không còn hàng «Quà con đổi bằng sao»");
  xet(!c.includes("Từ 2 bé · bé chọn tên rồi nhập PIN") && !c.includes("Khoá máy là khoá cả máy."), "#1264 Cả nhà › Thiết bị không còn khối Máy riêng / Máy dùng chung (Bàn màn Gia đình)");
  xet(c.includes("Thiết bị") && !c.includes("Máy của con"), "#1264 Cả nhà: mục «Thiết bị» (không còn «Máy của con»)");
  await di("/may");
  await doi("Danh sách máy");
  const c2 = await chu();
  xet(!c2.includes("Từ 2 bé · bé chọn tên rồi nhập PIN"), "#1264 Thiết bị không còn khối giải thích");
});

await kichBan("Xoá hồ sơ Con ⇒ con/c1/xoa {xacNhan:true} ⇒ máy thành dùng chung ⇒ «Máy của Bill» gắn lại (gan-con)", async () => {
  await di("/ho-so/c1/xoa");
  xet(await doi("Xoá rồi không lấy lại được."), "màn xác nhận «Xoá hồ sơ <Con>?»");
  nhatKy.length = 0;
  await bam(`Xoá hồ sơ ${KEN}`);
  // #965: bấm một lần chưa xoá — bảng hỏi lại nói rõ mất sao, lịch sử, máy đã ghép
  xet(await doi(`Xoá hẳn hồ sơ ${KEN}?`), "bảng hỏi lại «Xoá hẳn hồ sơ <Con>?»");
  const cBang = await chu();
  xet(cBang.includes("sao của") && cBang.includes("Lịch sử nhiệm vụ, báo cáo") && cBang.includes("máy đã ghép thôi được Grow trông"), "bảng nói rõ mất sao, lịch sử, máy đã ghép");
  await sleep(300);
  xet(!nhatKy.some((x) => x.d === "con/c1/xoa"), "chưa gửi xoá khi mới bấm một lần");
  await bam("Giữ lại");
  await sleep(400);
  xet(!nhatKy.some((x) => x.d === "con/c1/xoa") && !(await chu()).includes("Xoá hẳn hồ sơ"), "«Giữ lại» đóng bảng, không xoá");
  await bam(`Xoá hồ sơ ${KEN}`);
  await doi("Xoá hẳn hồ sơ");
  await bam("Xoá hẳn");
  xet(await choGoi((x) => x.d === "con/c1/xoa" && x.m === "POST" && x.body?.xacNhan === true), "gửi xoá kèm xacNhan");
  xet(await doi(`Đã xoá hồ sơ ${KEN}`), "màn kết quả đã xoá");
  xet(await doi("thành máy dùng chung"), "nói rõ máy thành máy dùng chung");
  await bamDau(`Máy của ${BILL}`);
  xet(await choGoi((x) => x.d === "may/m1/gan-con" && x.body?.con === "c2"), "gắn Laptop cho Bill");
  xet(await doi(`Giờ là máy của ${BILL}`), "thẻ máy đổi thành «Giờ là máy của Bill»");
});

await kichBan("Xoá hồ sơ Con: 409 con_may / con_thiet_bi_mang ⇒ câu dễ hiểu + lối đi tiếp, vẫn ở màn xác nhận", async () => {
  kb = { ...kb, ...XOA_CON_MAY };
  await di("/ho-so/c1/xoa");
  await doi("Giữ lại"); await bam(`Xoá hồ sơ ${KEN}`); await doi("Xoá hẳn hồ sơ"); await bam("Xoá hẳn");
  xet(await doi("là bé cuối cùng trong nhà"), "con_may ⇒ câu bé cuối cùng");
  xet(await doi("Xem các máy"), "có lối «Xem các máy»");
  kb = { ...kb, ...XOA_CON_MANG };
  await di("/ho-so/c1/xoa");
  await doi("Giữ lại"); await bam(`Xoá hồ sơ ${KEN}`); await doi("Xoá hẳn hồ sơ"); await bam("Xoá hẳn");
  xet(await doi("thiết bị lọc mạng riêng"), "con_thiet_bi_mang ⇒ câu thiết bị lọc mạng");
  xet(await doi("Nhắn AiiGrow"), "có lối «Nhắn AiiGrow»");
});

await kichBan("#1047 tắt mua quà: /vi/qua-mua mở thẳng ⇒ về «Quà của <Con>» tab Ba Mẹ tự điền, không còn nút mua / trao luôn voucher", async () => {
  kb = { ...kb, ...QUA_KHO };
  await di("/vi/qua-mua?ma=aiicafe_20k&con=c1");
  xet(await doi("Quà Ba Mẹ đã điền"), "về tab Ba Mẹ tự điền");
  const c = await chu();
  xet(!c.includes("Trao luôn cho") && !c.includes("Cách dùng") && !/AiiCafe/.test(c), "không còn màn chi tiết mua / voucher AiiCafe");
  xet(c.includes("Bộ Lego"), "Lego cũ trong kho ở Quà nhà");
});

await kichBan("Hộp thư hỗ trợ (admin): ?loc=cho ⇒ «4 chờ», «Gấp 2» + «Chờ 42′», người gửi; tab «Của tôi» ⇒ ?loc=cua_toi", async () => {
  await di("/admin-ho-tro");
  xet(await doi("Chờ 42′"), "dòng «Chờ 42′» từ cho_phut");
  xet(await choGoi((x) => x.d === "admin/ho-tro" && x.q === "?loc=cho"), "tải ?loc=cho");
  const c = await chu();
  xet(c.includes("4 chờ") && c.includes("Gấp") && c.includes("Đang chờ") && c.includes("Bà Hoa"), "huy hiệu soCho, mục Gấp / Đang chờ, tên người gửi");
  nhatKy.length = 0;
  await bam("Của tôi");
  xet(await choGoi((x) => x.d === "admin/ho-tro" && x.q === "?loc=cua_toi"), "tab «Của tôi» ⇒ ?loc=cua_toi");
  xet(await doi("AiiGrow đã cộng giúp"), "hiện thư mình đã trả lời");
});

// ---------------------------------------------------------------- Sổ sao 15/11 (#263–#266): ví âm, cho vay + Hoàn tác, lời xin vay, nợ > 200, máy khoá
/** Chữ đã bỏ khỏi app Ba Mẹ từ 15/11 (bỏ quỹ ngày, ngoại lệ, «Giờ dùng máy»). */
const CHU_BO_SAO = [/giờ chơi hôm nay/i, /(^|[^\p{L}])quỹ(?![\p{L}])(?! phiếu)/iu, /ngoại lệ/i, /ngoài quy tắc/i, /cho thêm giờ/i];
const chuBoSao = async () => { const t = (await chu()) ?? ""; return CHU_BO_SAO.filter((r) => r.test(t)).map(String); };

await kichBan("Sổ sao · Trang chủ ví âm: viên «0 sao» + dòng nợ, viên sao từng con, không còn quỹ / thêm giờ", async () => {
  kb = { ...kb, ...SO_SAO };
  await di("/hom-nay");
  xet(await doi("0 sao"), "kẹp 0 sao");
  xet(!((await chu()) ?? "").includes("−20 sao"), "không còn số âm −20 sao");
  xet(await doi("Đang nợ Ba Mẹ 20 sao · sao nhiệm vụ trả nợ trước"), "dòng nợ dưới số");
  xet(!(await chuNgoaiHang()).includes("35 sao"), "#1134/#1263: viên sao của Bill chỉ ở hàng chọn bé, ngoài hàng không in «35 sao»");
  xet(!(await chu()).includes("Cho vay sao"), "#421: không còn nút «Cho vay sao» ở thẻ hero (cho vay qua lời xin của con)");
  const bo = await chuBoSao();
  xet(!bo.length, `không còn chữ đã bỏ ${bo.join(" ")}`);
  await bam("Đang nợ Ba Mẹ 20 sao · sao nhiệm vụ trả nợ trước\u00A0›");   // Chu giữ «\u00A0›» dính chữ cuối (không rơi một mình xuống dòng)
  xet(await doi(`Ví sao của ${KEN}`), "dòng nợ ⇒ Ví sao");
});

await kichBan("Sổ sao · Cho vay (từ «Cho vay thêm» ở Cảnh báo nợ): bảng 10/15/30 (mặc định 15) ⇒ chọn 30 ⇒ con/c1/cho-vay ⇒ «Đã cho … vay 30 sao» ⇒ Hoàn tác", async () => {
  kb = { ...kb, ...CO_CANH_NO };
  await di("/canh-bao/a9");
  await doi("Cho vay thêm"); await bam("Cho vay thêm");
  xet(await doi(`Cho ${KEN} vay sao`), "mở bảng «Cho <Con> vay sao»");
  xet(await doi(`Cho ${KEN} vay 15 sao`), "mặc định 15 sao");
  xet(await doi("sẽ nợ 35 sao"), "«vay xong sẽ nợ 35 sao»");
  xet(!(await chu()).includes("Chỉ nhắc thôi"), "nợ nhỏ ⇒ không có dải nhắc");   // #421: mở từ Cảnh báo nợ ⇒ nền sau bảng có chữ «đã nợ quá», đo bằng dòng riêng của dải nhắc
  await bam("30");
  xet(await doi(`Cho ${KEN} vay 30 sao`), "chọn 30 ⇒ nút đổi theo");
  await bam(`Cho ${KEN} vay 30 sao`);
  xet(await choGoi((x) => x.d === "con/c1/cho-vay" && x.m === "POST" && x.body?.soSao === 30), "gửi cho-vay soSao 30");
  xet(await doi(`Đã cho ${KEN} vay 30 sao`), "màn kết quả them-3wp5ty1o");
  xet(await doi("Nợ cũ 20 + vay 30 sao"), "dòng «Nợ cũ 20 + vay 30 sao»");
  xet(await doi("50 sao"), "viên nợ sau vay «50 sao» (không dấu trừ)");
  xet(!((await chu()) ?? "").includes("−50 sao"), "không còn số âm −50 sao");
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "vay/v1/hoan-tac" && x.m === "POST"), "Hoàn tác ⇒ vay/v1/hoan-tac");
});

await kichBan("#502 Tặng sao: Ví sao ⇒ «Tặng sao» ⇒ tab Tặng (5/10/20), lý do bắt buộc ⇒ con/c1/tang-sao {soSao, lyDo}", async () => {
  await di("/vi/c1");
  await doi("Tặng sao"); await bam("Tặng sao");
  xet(await doi(`Tặng sao cho ${KEN}`), "mở bảng Tặng sao cho <Con>");
  xet(await doi("Trả nợ trước 10 sao"), "con đang nợ 20, tặng 10 ⇒ «Trả nợ trước 10 sao» (không tạo nợ)");
  xet(await doi(`Tặng ${KEN} 10 sao`), "mặc định 10 sao");
  await bam("20");
  xet(await doi(`Tặng ${KEN} 20 sao`), "chọn 20 ⇒ nút đổi theo");
  await go("Thưởng vì… (bắt buộc)", "Thưởng điểm 10");
  await sleep(300);
  await bam(`Tặng ${KEN} 20 sao`);
  xet(await choGoi((x) => x.d === "con/c1/tang-sao" && x.m === "POST" && x.body?.soSao === 20 && x.body?.lyDo === "Thưởng điểm 10"), "gửi tang-sao {soSao 20, lyDo}");
  xet(await doi(`Đã tặng ${KEN} 20 sao`), "báo «Đã tặng …»");
});

await kichBan("#502 Tặng sao: chưa ghi lý do thì chưa tặng được; tab Cho vay vẫn còn", async () => {
  await di("/vi/c1");
  await doi("Tặng sao"); await bam("Tặng sao");
  await doi(`Tặng sao cho ${KEN}`);
  await bam(`Tặng ${KEN} 10 sao`);
  await sleep(600);
  xet(!nhatKy.some((x) => x.d === "con/c1/tang-sao"), "không lý do ⇒ không gửi");
  await bam("Cho vay");
  xet(await doi(`Cho ${KEN} vay sao`), "sang tab Cho vay");
});

await kichBan("#1163 Tab Quà Ba Mẹ: quà nhà không số lượng («con đổi bao nhiêu lần cũng được»), quà Ba Mẹ cất mờ kèm lý do, chọn bé đầu Danh sách quà, Tự đặt quà nhà form chuẩn", async () => {
  kb["GET qua"] = { ds: [...kb["GET qua"].ds.filter((x) => x.loai !== "voucher"),
    { id: "qcat", ten: "Chơi game cùng Ba", loai: "dac_quyen", diem: 150, menh_gia: null, ton_kho: null, toi_da_thang: null, chi_cuoi_tuan: false, bat: false, lyDo: "ba_me_cat", lyDoChu: "Ba Mẹ cất" }] };
  await di("/diem-qua?phan=qua");
  xet(await doi("Quà của Bảo Anh") && await doi("Quà nhà con đổi bao nhiêu lần cũng được"), "phần Quà nói rõ quà nhà đổi bao nhiêu lần cũng được");
  xet(await doi("Ba Mẹ cất") && !(await js(`!!document.querySelector('[aria-label="Phát Chơi game cùng Ba cho Bảo Anh"]')`)), "quà Ba Mẹ cất: mờ, nhãn «Ba Mẹ cất», không có «Phát quà»");
  xet(await coChon('[aria-label="Sửa Chơi game cùng Ba"]'), "quà cất vẫn có nút «Sửa» để bật lại");
  await di("/vi/qua?con=c1");
  xet(await doi("Quà Ba Mẹ đã điền") && await doi("Con đổi bao nhiêu lần cũng được") && await doi("Ba Mẹ cất"), "Danh sách quà: câu «Con đổi bao nhiêu lần cũng được» + quà cất có lý do");
  xet(await coChon('[role="tablist"][aria-label="Chọn bé"]'), "Danh sách quà có chip chọn bé ở đầu màn (nhà nhiều bé)");
  await di("/vi/qua-sua?id=qcat&con=c1");
  xet(await doi("Con thấy quà này") && await doi("Ba Mẹ đang cất · con không thấy"), "Sửa quà đang cất: có công tắc «Con thấy quà này» để bật lại");
  await di("/vi/qua-sua?con=c1");
  xet(await doi("Tự đặt quà nhà") && await doi("Con đổi bao nhiêu lần cũng được.") && !(await chu()).includes("Có hạn số quà"), "Tự đặt quà nhà: không số lượng, dòng «Con đổi bao nhiêu lần cũng được.»");
  xet(await doi("Đồ chơi nhỏ"), "Tự đặt quà nhà: chip gợi ý từ GET qua/goi-y dưới ô tên");
  xet(!(await chu()).includes("Tự chọn…") && await coChon('[aria-label="Tự nhập số sao"]'), "#1132: Giá = chip + nút «＋» (form chung Thiết lập con), không còn chip «Tự chọn…»");
  await bamChon('[aria-label="Tự nhập số sao"]');
  await sleep(300);
  await go("Số sao", "5000");
  await sleep(300);
  xet(!(await chu()).includes("Tối đa"), "giá 5.000 sao hợp lệ (trần 9.999 chung máy chủ, trước app chặn 1.000)");
  await go("Số sao", "10000");
  xet(await doi("Tối đa 9.999 sao"), "giá 10.000 ⇒ báo «Tối đa 9.999 sao»");
});

await kichBan("#964 Kiểm ô nhập: web IP không gợi ý, quà trùng tên, PIN dễ đoán, tặng sao âm / quá trần, lỗi trừ sao tự mất", async () => {
  // web: 192.168.1.1 (modem) không thành gợi ý, nói rõ vì sao
  await di("/web/them?con=c1");
  await doi(`Thêm web cho ${KEN}`);
  await go("Địa chỉ trang web", "192.168.1.1");
  xet(await doi("Đây là địa chỉ trong mạng nhà"), "gõ IP ⇒ báo địa chỉ mạng nhà, không phải trang web");
  xet(!(await js(`[...document.querySelectorAll('[role="checkbox"]')].some((e) => (e.getAttribute("aria-label") ?? "").includes("192.168"))`)), "IP không thành dòng gợi ý để thêm");
  // quà: trùng tên quà đã có (khác hoa thường, dấu cách) ⇒ lỗi tại ô, nút Lưu tắt
  await di("/vi/qua-sua");
  await doi("Tự đặt quà nhà");
  await go("Tên quà", "  KEM ");
  xet(await doi("Đã có quà «Kem» — đặt tên khác nhé"), "«  KEM » trùng «Kem» ⇒ báo tại ô");
  nhatKy.length = 0;
  await bam("Lưu quà KEM");
  await sleep(500);
  xet(!nhatKy.some((x) => x.d === "qua" && x.m === "POST"), "trùng tên ⇒ không gửi máy chủ");
  // #996: «Quà nhà» › Thêm quà: lỗi máy chủ (trùng tên) mất ngay khi sửa ô tên, không đợi bấm Thêm lại
  const quaCu = kb["POST qua"];
  kb["POST qua"] = { status: 409, body: { error: "qua_trung", message: "Đã có quà «Bơi» — đặt tên khác nhé" } };
  await di("/vi/qua?con=c1&tab=nha");
  await doi("Quà Ba Mẹ đã điền");
  await go("Quà con muốn", "Bơi");
  await sleep(300);
  await bam("Thêm quà");
  xet(await doi("Đã có quà «Bơi»"), "#996: máy chủ báo trùng tên quà");
  await go("Quà con muốn", "Bơi lội");
  await sleep(400);
  xet(!(await chu()).includes("Đã có quà «Bơi»"), "#996: sửa tên ⇒ dòng lỗi mất ngay");
  if (quaCu === undefined) delete kb["POST qua"]; else kb["POST qua"] = quaCu;
  // PIN dễ đoán ⇒ từ chối kèm lý do
  kb["GET con/c1/pin"] = { coPin: true, pin: "2581", pinDatLuc: luc(60 * 24 * 11), ten: KEN };
  await di("/ho-so/c1/pin");
  await doi("Lưu PIN mới");
  await go("Mã PIN vào máy", "1234");
  xet(await doi("PIN này dễ đoán (như 1234, 0000) — chọn 4 số khác."), "PIN 1234 ⇒ báo dễ đoán");
  await go("Mã PIN vào máy", "0000");
  xet(await doi("PIN này dễ đoán"), "PIN 0000 ⇒ báo dễ đoán");
  // Tặng sao «Tự nhập…»: -5 / 101 báo lỗi tại ô, không tự đổi
  await di("/vi/c1");
  await doi("Tặng sao"); await bam("Tặng sao");
  await doi(`Tặng sao cho ${KEN}`);
  await bam("Tự nhập…");
  await doi("Chọn");
  await go("Số sao", "-5");
  xet(await doi("Số sao phải lớn hơn 0"), "«-5» ⇒ báo số phải lớn hơn 0 (không thành 5)");
  await go("Số sao", "101");
  // dòng dưới bảng luôn có «Tối đa 100 sao mỗi ngày» ⇒ đếm: lỗi tại ô là lần xuất hiện thứ hai
  let haiLan = false;
  for (let t = 0; t < 6000 && !haiLan; t += 250) { haiLan = ((await chu()).match(/Tối đa 100 sao/g) ?? []).length >= 2; if (!haiLan) await sleep(250); }
  xet(haiLan, "«101» ⇒ báo tối đa 100 sao tại ô (không thành 100)");
  xet(await doi(`Tặng ${KEN} 10 sao`), "số đang chọn giữ nguyên 10, không bị kẹp");
  // Trừ sao: lỗi máy chủ «trừ tối đa 48 sao» mất ngay khi sửa số
  kb["POST con/c1/diem"] = { status: 409, body: { error: "khong_du_diem", message: `${KEN} chỉ còn 48 sao — trừ tối đa 48 sao` } };
  await di("/vi/c1");
  await doi("± Điều chỉnh"); await bam("± Điều chỉnh");
  await doi(`Điều chỉnh sao của ${KEN}`);
  await bam("Trừ sao");
  await go("Số sao", "60");
  xet(await doi("Nhập lý do để trừ sao"), "#996: chưa có Lý do ⇒ nói rõ vì sao nút Trừ mờ");
  await go("Lý do", "Nói dối");
  await sleep(300);
  xet(!(await chu()).includes("Nhập lý do để trừ sao"), "#996: có Lý do ⇒ dòng nhắc mất");
  await bam("Trừ 60 sao");
  xet(await doi("trừ tối đa 48 sao"), "trừ quá số sao ⇒ máy chủ báo trừ tối đa 48");
  await go("Số sao", "40");
  await sleep(400);
  xet(!(await chu()).includes("trừ tối đa 48 sao"), "sửa về số hợp lệ ⇒ dòng lỗi mất ngay");
});

await kichBan("#1001 Web Ba Mẹ: «＋ Thêm việc» mở Giao việc đúng bé đang chọn (#1273: đổi bé ở Hôm nay); Thêm con nói rõ vì sao chưa Lưu được; «Tự đặt quà nhà» ở đầu Thêm quà", async () => {
  // 1. Hôm nay chọn Bill rồi mở Giao việc cho Bill; #1273: đổi bé ở Hôm nay rồi sang tab Việc & quà ⇒ «+ Việc» mở Giao việc cho ĐÚNG bé đó
  // #1273: chọn bé chỉ ở Hôm nay — bấm tab Hôm nay, chọn bé, bấm tab Việc & quà
  const chonOHomNay = async (ten) => {
    await bamChon('[role="tab"][aria-label^="Hôm nay"]');
    await doi(HOM_NAY_TAI);
    await bamChon(`[role="tab"][aria-label^="${ten}"]`);
    await sleep(400);
    await bamChon('[role="tab"][aria-label^="Việc & quà"]');
    await doi("Việc mỗi ngày");
  };
  const choDanhMuc = (con) => choGoi((x) => x.d === "nhiem-vu/danh-muc" && x.m === "GET" && x.q === `?con=${con}&khac=1`);
  await di("/hom-nay");
  await doi(HOM_NAY_TAI);
  await bamChon(`[role="tab"][aria-label^="${BILL}"]`);
  await doi("Giao việc");
  nhatKy.length = 0;
  await bam("Giao việc");
  xet(await choDanhMuc("c2"), "Hôm nay (Bill) › Giao việc ⇒ Giao việc cho Bill");
  await js("history.back()");
  await doi(HOM_NAY_TAI);
  await bam("Việc & quà");
  await doi("Việc mỗi ngày");
  // chip thấy được = điểm giữa trúng chính nó (màn Hôm nay còn gắn phía dưới không tính)
  xet(!(await js(`[...document.querySelectorAll('[role="tab"][aria-label^="${BILL}"]')].some((e) => { const b = e.getBoundingClientRect(); const t = b.width > 0 && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!t && (t === e || e.contains(t)); })`)) && await doi("Đổi bé ở Hôm nay"),
    "#1273 Việc & quà: không còn hàng chọn bé, có dòng «Đổi bé ở Hôm nay»");
  for (const [con, ten] of [["c1", KEN], ["c2", BILL], ["c1", KEN]]) {
    await chonOHomNay(con === "c1" ? "Bảo Anh" : BILL);
    nhatKy.length = 0;
    await bamChon('[aria-label="Thêm việc"]');
    xet(await choDanhMuc(con) && !nhatKy.some((x) => x.d === "nhiem-vu/danh-muc" && x.m === "GET" && x.q !== `?con=${con}&khac=1`), `Hôm nay chọn ${ten} › Việc & quà › «＋ Thêm việc» ⇒ Giao việc cho ${ten}`);
    xet(await doi(`${ten} làm xong được sao`), `màn Giao việc ghi «${ten} làm xong được sao»`);
    await bamChon('[aria-label="Quay lại"]');
    await doi("Việc mỗi ngày");
  }
  // vào Việc & quà kèm ?con= (Việc & quà › «Ví sao ›» › Ví sao › «Việc & quà ›» — mở phần Quà), đổi sang bé khác (ở Hôm nay) ⇒ «＋ Thêm việc» vẫn theo bé đang chọn
  await di("/hom-nay");
  await doi(HOM_NAY_TAI);
  await bamChon(`[role="tab"][aria-label^="${BILL}"]`);
  await sleep(400);
  await bamChon('[role="tab"][aria-label^="Việc & quà"]');
  await doi("Việc mỗi ngày");
  await bamChon(`[aria-label="Mở Ví sao của ${BILL}"]`);
  await doi(`Ví sao của ${BILL}`);
  await bam("Việc & quà ›");
  await bamChon('[role="tab"][aria-label="Việc"]');
  await doi("Việc mỗi ngày");
  for (const [con, ten] of [["c1", KEN], ["c2", BILL]]) {
    await chonOHomNay(con === "c1" ? "Bảo Anh" : BILL);
    nhatKy.length = 0;
    await bamChon('[aria-label="Thêm việc"]');
    xet(await choDanhMuc(con) && await doi(`${ten} làm xong được sao`), `Ví sao › Việc & quà, Hôm nay chọn ${ten} › «＋ Thêm việc» ⇒ Giao việc cho ${ten}`);
    await bamChon('[aria-label="Quay lại"]');
    await doi("Việc mỗi ngày");
  }
  // ?con= không khớp bé nào ⇒ không lặng lẽ giao cho bé đầu danh sách: hiện dải các con để chọn
  await di("/giao-nv?con=khong-co");
  await doi("Chọn bé để giao việc");
  xet(!(await chu()).includes("làm xong được sao") && await coChon(`[role="tab"][aria-label^="${BILL}"]`), "?con= lạ ⇒ chưa giao cho ai, hiện dải các con để Ba Mẹ chọn");
  await bamChon(`[role="tab"][aria-label^="${BILL}"]`);
  xet(await doi(`${BILL} làm xong được sao`), "chọn Bill ở dải ⇒ Giao việc cho Bill");
  // 2. Thêm con: nút Lưu mờ ⇒ có dòng nói thiếu gì
  await di("/ho-so/them");
  await doi("Tên gọi ở nhà");
  xet(await doi("Cần tên gọi, năm sinh, PIN 4 số để lưu"), "#1001: form trống ⇒ nói đủ các ô còn thiếu");
  await go("Tên gọi ở nhà", "Khang");
  xet(await doi("Cần năm sinh, PIN 4 số để lưu"), "#1001: chưa chọn năm sinh ⇒ nhắc năm sinh + PIN");
  await nhanChuot(await viTriYen(`() => document.querySelector('[aria-label^="Chọn năm sinh của con"]')`));
  await doi("Chọn 20");
  await bamDauCo("Chọn 20");
  xet(await doi("Cần PIN 4 số để lưu"), "#1001: đã có năm sinh, chưa PIN ⇒ «Cần PIN 4 số để lưu»");
  await go("Đặt PIN 4 số", "1234");
  xet(await doi("Sửa PIN để lưu"), "#1001: PIN dễ đoán ⇒ nút mờ kèm «Sửa PIN để lưu»");
  await go("Đặt PIN 4 số", "4821");
  await sleep(400);
  const c2 = await chu();
  xet(!c2.includes("để lưu"), "#1001: đủ ô bắt buộc ⇒ dòng nhắc mất");
  // 3. Thêm quà: «Tự đặt quà nhà» nằm ngay đầu trang (trong khung nhìn khi vừa mở, không phải kéo xuống)
  await di("/vi/qua-thu-vien?con=c1");
  await doi("Tự đặt quà nhà");
  await sleep(400);
  const tren = await js(`(() => { const e = [...document.querySelectorAll("div,span")].filter((x) => x.innerText?.trim() === "Tự đặt quà nhà" && x.getBoundingClientRect().width > 0).pop();
    if (!e) return "không thấy"; const r = e.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight * 0.5 ? "ok" : \`top \${Math.round(r.top)} / \${innerHeight}\`; })()`);
  xet(tren === "ok", `«Tự đặt quà nhà» ở nửa trên màn Thêm quà (${tren})`);
  await bam("Tự đặt quà nhà");
  xet(await doi("Con đổi bao nhiêu lần cũng được.") && await doi("Lưu quà"), "«Tự đặt quà nhà» ⇒ form chuẩn Tự đặt quà nhà (#1163, bàn f0fnp733)");
});

await kichBan("#996 Web Ba Mẹ: Thêm app báo rõ + app vừa thêm biến khỏi danh sách; nút Thêm việc dính đáy; /dang-nhap khi đã đăng nhập về Hôm nay", async () => {
  // Thêm app cho bé (#1155: chọn ở «Gợi ý cho <con>»): nút đáy ⇒ báo «Đã thêm <app> cho <bé>» và về danh sách App (kể cả khi máy chủ chưa ghi luật — app chờ khớp tên)
  kb["POST con/c1/danh-sach"] = { daDat: [], choKhop: [] };
  await di("/ung-dung/them?con=c1");
  await doi("Liên lạc học tập");
  await bamChon('[aria-label="Chọn Zoom"]');
  await doi("Zoom có trừ sao không?");
  await bam("Thêm Zoom · Không trừ sao");
  xet(await doi(`Đã thêm Zoom cho ${KEN}`), "thêm xong ⇒ thông báo «Đã thêm <app> cho <bé>»");
  // Thêm việc riêng: nút «Thêm việc» nằm trong khung nhìn ngay khi mở (dính đáy), không phải cuộn xuống cuối trang
  await di("/giao-nv/tu-dat?con=c1");
  await doi("Tên việc");
  await sleep(400);
  const dinh = await js(`(() => { const b = [...document.querySelectorAll('[role="button"]')].filter((e) => e.getBoundingClientRect().width > 0 && e.innerText.trim() === "Thêm việc").pop();
    if (!b) return "không thấy"; const r = b.getBoundingClientRect(); return r.bottom <= innerHeight + 1 && r.top > innerHeight - 200 ? "ok" : \`top \${Math.round(r.top)} / \${innerHeight}\`; })()`);
  xet(dinh === "ok", `nút «Thêm việc» dính đáy màn (${dinh})`);
  // /dang-nhap khi đang có phiên Ba Mẹ ⇒ tự về Hôm nay
  await di("/dang-nhap");
  let duong = "";
  for (let t = 0; t < 8000 && duong !== "/hom-nay"; t += 250) { duong = await js("location.pathname"); if (duong !== "/hom-nay") await sleep(250); }
  xet(duong === "/hom-nay", `đã đăng nhập mở /dang-nhap ⇒ về /hom-nay (${duong})`);
});

await kichBan("#1076 Máy Con: Ba Mẹ đăng nhập trên máy đã ghép chỉ là phiên tạm — có «Về chế độ Con»; mở lại app ⇒ về /tre, bỏ phiên Ba Mẹ (đăng xuất trên máy chủ)", async () => {
  kb["POST /api/device/ho-so"] = { con: [{ id: "c1", ten: KEN, avatar: "cam", coPin: true }], tenMay: "iPad của Bảo Anh" };
  const duong = async (cho) => { let d = ""; for (let t = 0; t < 8000; t += 250) { d = String(await js("location.pathname")); if (cho(d)) break; await sleep(250); } return d; };
  // máy đã ghép (token máy) ⇒ Ba Mẹ đăng nhập app Ba Mẹ từ màn chọn tên
  const dangNhap = async () => {
    await goi("Page.navigate", { url: `${GOC}/chao` });
    await sleep(300);
    await js(`(() => { localStorage.clear(); localStorage.setItem("aiig_may", "tok-may"); })()`);
    await goi("Page.navigate", { url: `${GOC}/dang-nhap` });
    await doi("Chào Ba Mẹ!");
    await go("Số điện thoại", "0912345678", true); await go("Mật khẩu", "aiigrow26", true);
    await sleep(200);
    await bam("Đăng nhập vào nhà mình");
  };
  try {
  await dangNhap();
  xet((await duong((d) => d === "/hom-nay")) === "/hom-nay", "đăng nhập xong ⇒ vào app Ba Mẹ (phiên tạm)");
  xet(await doi("Ba Mẹ đang dùng tạm máy của con"), "dải báo phiên tạm trên máy của con");
  xet(await doi("Về chế độ Con"), "có nút «Về chế độ Con»");
  // tắt / mở lại app (web: tải lại trang, kể cả đang ở màn Ba Mẹ /hom-nay) ⇒ phiên Ba Mẹ bị bỏ, về màn Con
  nhatKy.length = 0;
  await goi("Page.navigate", { url: `${GOC}/hom-nay` });
  const d1 = await duong((d) => d.startsWith("/tre"));
  xet(d1.startsWith("/tre"), `mở lại app ⇒ về /tre (${d1})`);
  xet(await doi("Ai đang dùng máy?"), "màn chọn tên của Con");
  xet(await choGoi((x) => x.d === "dang-xuat" && x.m === "POST"), "đăng xuất phiên Ba Mẹ trên máy chủ");
  xet((await js(`localStorage.getItem("aiig_bm")`)) === null, "không còn token Ba Mẹ trên máy");
  xet(!(await chu()).includes("Về chế độ Con"), "không còn dải phiên tạm");
  // đang trong phiên tạm bấm «Về chế độ Con» ⇒ thoát ngay
  await dangNhap();
  await doi("Về chế độ Con");
  nhatKy.length = 0;
  await bam("Về chế độ Con");
  const d2 = await duong((d) => d.startsWith("/tre"));
  xet(d2.startsWith("/tre"), `«Về chế độ Con» ⇒ về /tre (${d2})`);
  xet(await choGoi((x) => x.d === "dang-xuat" && x.m === "POST"), "«Về chế độ Con» đăng xuất trên máy chủ");
  xet((await js(`localStorage.getItem("aiig_bm")`)) === null, "«Về chế độ Con» xoá token Ba Mẹ");
  } finally { await js(`localStorage.removeItem("aiig_may")`).catch(() => {}); }   // token máy không lọt sang kịch bản sau
  // máy không có token máy (máy của Ba Mẹ): đăng nhập như cũ, không có dải
  await di("/hom-nay");
  xet((await duong((d) => d === "/hom-nay")) === "/hom-nay", "máy của Ba Mẹ ⇒ phiên giữ qua tải lại");
  await sleep(800);
  xet(!(await chu()).includes("Về chế độ Con"), "máy của Ba Mẹ ⇒ không có dải phiên tạm");
});

await kichBan("#1054 Web Ba Mẹ: bấm thông báo mở đúng lời xin ở Chờ duyệt (cuộn tới, làm nổi; không còn thì nói rõ); tải lại trang nhớ bé đang chọn ở Việc & quà / App & web / Báo cáo", async () => {
  const NOI = '[aria-label="Mục vừa mở từ thông báo"]';
  const duong = async (cho) => { let d = ""; for (let t = 0; t < 8000; t += 250) { d = String(await js("location.pathname + location.search")); if (cho(d)) break; await sleep(250); } return d; };
  const chuNoi = () => js(`[...document.querySelectorAll('${NOI}')].filter((e) => e.getBoundingClientRect().width > 0).map((e) => e.innerText.replace(/\\s+/g, " ")).join("|")`);
  const trongKhung = () => js(`(() => { const e = [...document.querySelectorAll('${NOI}')].filter((x) => x.getBoundingClientRect().width > 0).pop(); if (!e) return false;
    const b = e.getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight; })()`);
  // nhiều lời xin để lời xin YouTube (y5) nằm dưới màn 390: chen 6 lời xin web của Bill lên trước
  const cd = CHO_DUYET_Y5();
  const them = Array.from({ length: 6 }, (_, i) => ({ ...yc(`yw${i}`, "mo_web", { child_id: "c2", ten_con: BILL, phut: null, gia_tri: `trang-thu-${i}.vn`, ly_do: "", created_at: luc(60 + i) }), device_id: "m3" }));
  kb["GET cho-duyet"] = { ...cd, yeuCau: [...them, ...cd.yeuCau] };
  kb["GET thong-bao"] = { ...coBan["GET thong-bao"], ds: [tbDong("e:x5", "xin_app", `${KEN} xin mở YouTube`, "Chưa có trong danh sách · Trừ sao, Không trừ sao hoặc Bỏ qua", 20, { moi: true, den: "/cho-duyet?xin=y5" }),
    ...coBan["GET thong-bao"].ds] };
  // 1. Thông báo › «Ken xin mở YouTube» ⇒ Chờ duyệt kèm ?xin=y5, mục YouTube được làm nổi và cuộn vào khung nhìn
  await di("/thong-bao");
  xet(await doi(`${KEN} xin mở YouTube`), "Thông báo có dòng lời xin YouTube");
  await bam(`${KEN} xin mở YouTube`);
  const d1 = await duong((d) => d.startsWith("/cho-duyet"));
  xet(d1.startsWith("/cho-duyet"), `bấm thông báo ⇒ Chờ duyệt (${d1}; ?xin= được nhận rồi xoá khỏi đường dẫn)`);
  let noi = "";
  for (let t = 0; t < 8000 && !noi; t += 250) { noi = String(await chuNoi() ?? ""); if (!noi) await sleep(250); }
  xet(noi.includes("YouTube") && !noi.includes("trang-thu-"), `làm nổi đúng lời xin YouTube (${noi.slice(0, 80)})`);
  await sleep(900);
  xet(await trongKhung(), "mục được làm nổi đã cuộn vào khung nhìn");
  xet(!(await chu()).includes("không còn chờ Ba Mẹ"), "lời xin còn chờ ⇒ không báo «không còn»");
  // 1b. quay lại Thông báo, bấm lại đúng thông báo đó ⇒ lại làm nổi (mỗi lần bấm là một lượt mới)
  await js("history.back()");
  xet(await doi(`${KEN} xin mở YouTube`), "quay lại Thông báo");
  await bam(`${KEN} xin mở YouTube`);
  await duong((d) => d.startsWith("/cho-duyet"));
  noi = "";
  for (let t = 0; t < 8000 && !noi; t += 250) { noi = String(await chuNoi() ?? ""); if (!noi) await sleep(250); }
  xet(noi.includes("YouTube"), "bấm lại cùng thông báo ⇒ vẫn làm nổi đúng lời xin");
  // 2. lời xin đã được trả lời (không còn trong Chờ duyệt) ⇒ nói rõ, không làm nổi mục khác
  await di("/cho-duyet?xin=y-da-xong");
  xet(await doi("Lời xin này đã được trả lời hoặc đã hết hạn — không còn chờ Ba Mẹ."), "lời xin không còn ⇒ «Lời xin này đã được trả lời hoặc đã hết hạn…»");
  xet(!(await chuNoi()), "không làm nổi lặng lẽ mục khác");
  // 2b. lời xin gộp (#962): id lần xin cũ vẫn tìm ra dòng
  kb["GET cho-duyet"] = { ...cd, yeuCau: [...them, ...cd.yeuCau.map((y) => (y.id === "y5" ? { ...y, so_lan: 2, gop_ids: ["y4", "y5"] } : y))] };
  await di("/cho-duyet?xin=y4");
  noi = "";
  for (let t = 0; t < 8000 && !noi; t += 250) { noi = String(await chuNoi() ?? ""); if (!noi) await sleep(250); }
  xet(noi.includes("YouTube"), `id lần xin cũ (đã gộp) vẫn làm nổi dòng YouTube (${noi.slice(0, 60)})`);
  // 3. #1273: chọn Bill ở Hôm nay › Báo cáo ⇒ Bill; tải lại ⇒ vẫn Bill; sang Việc & quà / App & web (không ?con=) ⇒ cũng Bill
  kb["GET cho-duyet"] = coBan["GET cho-duyet"];
  kb["GET con/c2/bao-cao"] = { ...coBan["GET con/c1/bao-cao"], ten: BILL };
  const BC_KEN = "Giờ chơi của Bảo Anh", BC_BILL = `Giờ chơi của ${BILL}`;
  const chiCo = async (co, khong) => (await doi(co)) && !(await chu()).includes(khong);
  await di("/bao-cao");
  xet(await chiCo(BC_KEN, BC_BILL), "Báo cáo mở lần đầu ⇒ bé đầu");
  await bamChon('[role="tab"][aria-label^="Hôm nay"]');
  await doi(HOM_NAY_TAI);
  await bamChon(`[role="tab"][aria-label^="${BILL}"]`);
  await sleep(400);
  await bamChon('[role="tab"][aria-label^="Báo cáo"]');
  xet(await chiCo(BC_BILL, BC_KEN), "Hôm nay chọn Bill ⇒ Báo cáo Bill");
  await js("location.reload()");
  await sleep(1500);
  xet(await chiCo(BC_BILL, BC_KEN), "tải lại Báo cáo ⇒ vẫn Bill");
  await goi("Page.navigate", { url: `${GOC}/diem-qua?phan=qua` });
  xet(await chiCo(`Quà của ${BILL}`, "Quà của Bảo Anh"), "Việc & quà (mở lại tab) ⇒ Bill");
  await goi("Page.navigate", { url: `${GOC}/chan` });
  xet(await chiCo(`Danh sách của ${BILL}`, "Danh sách của Nguyễn"), "App & web (mở lại tab) ⇒ Bill");
  // 4. Việc & quà mở từ màn của Ken (?con=c1) ⇒ Ken thắng; Hôm nay chọn Bill › Việc & quà › tải lại ⇒ Bill (đường dẫn theo bé đang hiện)
  await goi("Page.navigate", { url: `${GOC}/diem-qua?con=c1&phan=qua` });
  xet(await chiCo("Quà của Bảo Anh", `Quà của ${BILL}`), "?con=c1 ⇒ Ken");
  await bamChon('[role="tab"][aria-label^="Hôm nay"]');
  await doi(HOM_NAY_TAI);
  await bamChon(`[role="tab"][aria-label^="${BILL}"]`);
  await sleep(400);
  await bamChon('[role="tab"][aria-label^="Việc & quà"]');
  xet(await chiCo(`Quà của ${BILL}`, "Quà của Bảo Anh"), "Hôm nay chọn Bill ⇒ Việc & quà Bill");
  await sleep(500);
  await js("location.reload()");
  await sleep(1500);
  xet(await chiCo(`Quà của ${BILL}`, "Quà của Bảo Anh"), `tải lại Việc & quà (${await js("location.search")}) ⇒ vẫn Bill`);
  // 5. bé đã lưu không còn trong nhà (đã xoá) ⇒ về bé đầu
  await js(`localStorage.setItem("aiigrow.be-dang-chon", "c-da-xoa")`);
  await goi("Page.navigate", { url: `${GOC}/bao-cao` });
  xet(await chiCo(BC_KEN, BC_BILL), "bé đã lưu bị xoá ⇒ bé đầu");
  await js(`localStorage.removeItem("aiigrow.be-dang-chon")`);
});

await kichBan("#1134 Web Ba Mẹ: một bé chung cho Hôm nay · Việc & quà · App & web · Báo cáo · Chờ duyệt (nhớ qua tải lại); «Cả nhà» không làm mất bé; Việc & quà chia «Việc | Quà», nút Thêm ngay dưới thanh (#1303)", async () => {
  kb["GET con/c2/bao-cao"] = { ...coBan["GET con/c1/bao-cao"], ten: BILL };
  const BC_KEN = "Giờ chơi của Bảo Anh", BC_BILL = `Giờ chơi của ${BILL}`;
  const chiCo = async (co, khong) => (await doi(co)) && !(await chu()).includes(khong);
  const dangChon = (ten) => coChon(`[role="tab"][aria-label^="${ten}"][aria-selected="true"]`);
  const toi = async (duong) => { await goi("Page.navigate", { url: `${GOC}${duong}` }); await sleep(600); };
  // #1263: hàng chọn bé là vòng tròn (cao > 60, không còn chip viên thuốc cao 40) có sao dưới tên — giống Nhật ký, Giao việc
  const tronCoSao = (ten) => js(`(() => { const e = document.querySelector('[role="tab"][aria-label^=${JSON.stringify(ten)}][aria-selected="true"]');
    return !!e && e.getBoundingClientRect().height > 60 && / sao/.test(e.innerText ?? ""); })()`);
  // #1263 (Nghi 11/12): bé đang chọn = nền navy #0A1629 (rgb 10,22,41) + chữ vàng #F4C76A (rgb 244,199,106), không giữ màu hồ sơ
  const navyVang = (ten) => js(`(() => { const e = document.querySelector('[role="tab"][aria-label^=${JSON.stringify(ten)}][aria-selected="true"]'); if (!e) return false;
    const o = [...e.querySelectorAll("div")].find((d) => getComputedStyle(d).backgroundColor === "rgb(10, 22, 41)" && d.getBoundingClientRect().height >= 40);
    return !!o && [...o.querySelectorAll("*")].some((x) => getComputedStyle(x).color === "rgb(244, 199, 106)"); })()`);
  // #1273 (Nghi 11/12): Việc & quà · App & web · Báo cáo · Giao việc không còn hàng chọn bé — một dòng «bé đang xem» (vòng navy chữ vàng + tên + «· N sao» + «Đổi bé ở Hôm nay»)
  // #1278: ở 3 tab chính là viên trong dải trời (avatar 24 trong vòng tiến độ 30); Giao việc giữ dòng cũ (avatar 28)
  // #1304: Báo cáo dùng viên gọn (cùng hàng chọn tuần, Bàn them-gftgyspn) — không chữ «Đổi bé ở Hôm nay ›», nhãn đọc vẫn có ⇒ gon = true bỏ đòi chữ đó
  const dongXem = (ten, gon = false) => js(`(() => { const e = [...document.querySelectorAll('[aria-label^=${JSON.stringify(`Đang xem ${ten},`)}]')].filter((x) => x.getBoundingClientRect().width > 0).pop(); if (!e) return false;
    const t = e.innerText ?? ""; const tron = [...e.querySelectorAll("div")].find((d) => getComputedStyle(d).backgroundColor === "rgb(10, 22, 41)" && [24, 28].includes(Math.round(d.getBoundingClientRect().height)));
    const coHang = [...document.querySelectorAll('[role="tab"][aria-label^=${JSON.stringify(ten)}]')].some((x) => { const b = x.getBoundingClientRect(); const t = b.width > 0 && document.elementFromPoint(b.x + b.width / 2, b.y + b.height / 2); return !!t && (t === x || x.contains(t)); });
    return !coHang && !!tron && (${gon} || t.includes("Đổi bé ở Hôm nay")) && / sao/.test(t); })()`);
  // 1. Hôm nay: hàng chọn bé hình tròn có sao (#1263), viên sao không mở Ví sao (không có nút «Ví sao của <bé>»); chọn Bill ⇒ mọi tab là Bill
  await di("/hom-nay");
  await doi(HOM_NAY_TAI);
  xet(await dangChon("Bảo Anh") && !(await js(`!!document.querySelector('[aria-label^="Ví sao của"]')`)), "Hôm nay: hàng chọn bé (bé đầu đang chọn), không có nút «Ví sao của»");
  xet(await tronCoSao("Bảo Anh"), "#1263 Hôm nay: bé đang chọn là vòng tròn có sao dưới tên");
  xet(await navyVang("Bảo Anh"), "#1263 Hôm nay: bé đang chọn nền navy chữ vàng");
  await bamChon(`[role="tab"][aria-label^="${BILL}"]`);
  xet(await dangChon(BILL), "Hôm nay chọn Bill");
  await toi("/diem-qua?phan=qua");
  xet(await chiCo(`Quà của ${BILL}`, "Quà của Bảo Anh"), "Việc & quà ⇒ Bill");
  xet(await dongXem(BILL), "#1273 Việc & quà: dòng «bé đang xem» Bill, không hàng chọn bé");
  await toi("/chan");
  xet(await chiCo(`Danh sách của ${BILL}`, "Danh sách của Nguyễn"), "App & web ⇒ Bill");
  xet(await dongXem(BILL), "#1273 App & web: dòng «bé đang xem» Bill, không hàng chọn bé");
  await toi("/bao-cao");
  xet(await chiCo(BC_BILL, BC_KEN), "Báo cáo ⇒ Bill");
  xet(await dongXem(BILL, true), "#1273 Báo cáo: dòng «bé đang xem» Bill, không hàng chọn bé");
  await toi("/giao-nv");
  xet(await doi(`${BILL} làm xong được sao`) && await dongXem(BILL), "#1273 Giao việc (không ?con=) ⇒ bé đang chọn Bill, dòng «bé đang xem», không dải chọn bé");
  // 2. đổi ở Hôm nay ⇒ Báo cáo theo; tải lại trang vẫn nhớ
  await toi("/hom-nay");
  await doi(HOM_NAY_TAI);
  await bamChon('[role="tab"][aria-label^="Bảo Anh"]');
  xet(await dangChon("Bảo Anh"), "Hôm nay chọn Bảo Anh");
  await toi("/bao-cao");
  xet(await chiCo(BC_KEN, BC_BILL) && await dongXem("Bảo Anh", true), "Báo cáo (tải lại) ⇒ Bảo Anh");
  // 3. Chờ duyệt cùng hàng chip; «Cả nhà» ở Chờ duyệt không làm mất bé ở tab khác, quay lại Chờ duyệt vẫn Cả nhà
  await toi("/cho-duyet");
  xet(await dangChon("Bảo Anh") && await coChon('[role="tab"][aria-label^="Xem cả nhà"]'), "Chờ duyệt: chip Cả nhà + từng bé, đang là bé chung (Bảo Anh)");
  await bamChon('[role="tab"][aria-label^="Xem cả nhà"]');
  xet(await dangChon("Xem cả nhà"), "Chờ duyệt chọn Cả nhà");
  await toi("/bao-cao");
  xet(await chiCo(BC_KEN, BC_BILL), "sau «Cả nhà» ⇒ Báo cáo vẫn Bảo Anh");
  await toi("/cho-duyet");
  xet(await dangChon("Xem cả nhà"), "quay lại Chờ duyệt ⇒ vẫn Cả nhà");
  // 4. mở từ màn của một bé (?con=) ⇒ bé đó thắng rồi thành bé chung
  await toi("/diem-qua?con=c2&phan=qua");
  xet(await chiCo(`Quà của ${BILL}`, "Quà của Bảo Anh"), "?con=c2 ⇒ Bill");
  await toi("/hom-nay");
  xet(await doi(HOM_NAY_TAI) && await dangChon(BILL), "sau ?con=c2 ⇒ Hôm nay cũng Bill");
  // 5. Việc & quà: hai phần «Việc | Quà», bỏ nút «+ Việc / + Quà» đầu trang; #1303: «＋ Thêm việc» / «＋ Thêm quà» ngay dưới thanh «Việc | Quà»
  await toi("/diem-qua");
  xet(await doi("Việc mỗi ngày") && await coChon('[role="tab"][aria-label="Việc"][aria-selected="true"]') && await coChon('[aria-label="Thêm việc"]')
    && !(await chu()).includes("+ Việc") && !(await chu()).includes(`Quà của ${BILL}`), "phần Việc: việc mỗi ngày + «＋ Thêm việc», không còn «+ Việc», không lẫn quà");
  // #1303: nút Thêm ngay dưới thanh «Việc | Quà», trên việc đầu tiên — không còn dòng thêm cuối danh sách (chỉ một nút)
  const tren = await js(`(() => { const ds = document.querySelectorAll('[aria-label="Thêm việc"]'); const t = ds[0]; const tab = document.querySelector('[role="tab"][aria-label="Việc"]');
    const v = document.querySelector('[aria-label^="Sửa việc "]');
    return ds.length === 1 && !!tab && !!v && t.getBoundingClientRect().top >= tab.getBoundingClientRect().bottom - 1 && t.getBoundingClientRect().bottom <= v.getBoundingClientRect().top + 1; })()`);
  xet(tren, "#1303: «＋ Thêm việc» ngay dưới thanh «Việc | Quà», trên việc đầu tiên, chỉ một nút");
  await bamChon('[role="tab"][aria-label="Quà"]');
  xet(await doi(`Quà của ${BILL}`) && await coChon('[aria-label="Thêm quà"]') && !(await chu()).includes("Việc mỗi ngày"), "phần Quà: quà của bé + «＋ Thêm quà», không lẫn việc");
  const trenQua = await js(`(() => { const ds = document.querySelectorAll('[aria-label="Thêm quà"]'); const t = ds[0]; const tab = document.querySelector('[role="tab"][aria-label="Quà"]');
    const q = [...document.querySelectorAll('*')].find((e) => e.childElementCount === 0 && e.textContent?.trim() === ${JSON.stringify(`Quà của ${BILL}`)});
    return ds.length === 1 && !!tab && !!q && t.getBoundingClientRect().top >= tab.getBoundingClientRect().bottom - 1 && t.getBoundingClientRect().bottom <= q.getBoundingClientRect().top + 1; })()`);
  xet(trenQua, "#1303: «＋ Thêm quà» ngay dưới thanh «Việc | Quà», trên «Quà của <bé>», chỉ một nút");
});

await kichBan("#1433 Chạm «Đổi bé ở Hôm nay»: App & web, Việc & quà, Giao việc ⇒ mở Hôm nay, giữ bé đang chọn; đổi bé rồi quay lại ⇒ bé mới; viên gọn Báo cáo không bấm được", async () => {
  const dangChon = (ten) => coChon(`[role="tab"][aria-label^="${ten}"][aria-selected="true"]`);
  const toi = async (duong) => { await goi("Page.navigate", { url: `${GOC}${duong}` }); await sleep(600); };
  const oHomNay = async () => { for (let t = 0; t < 6000; t += 250) { if ((await js("location.pathname")) === "/hom-nay") return true; await sleep(250); } return false; };
  const vien = (ten) => `[role="button"][aria-label^="Đang xem ${ten},"]`;
  await di("/hom-nay");
  await doi(HOM_NAY_TAI);
  await bamChon(`[role="tab"][aria-label^="${BILL}"]`);
  xet(await dangChon(BILL), "Hôm nay chọn Bill");
  await toi("/chan");
  xet(await doi(`Danh sách của ${BILL}`) && await bamChon(vien(BILL)) && await oHomNay() && await dangChon(BILL), "App & web: chạm viên ⇒ Hôm nay, vẫn Bill");
  await toi("/giao-nv");
  xet(await doi(`${BILL} làm xong được sao`) && await bamChon(vien(BILL)) && await oHomNay() && await dangChon(BILL), "Giao việc: chạm dòng bé ⇒ Hôm nay, vẫn Bill");
  await toi("/diem-qua?phan=qua");
  xet(await doi(`Quà của ${BILL}`) && await bamChon(vien(BILL)) && await oHomNay() && await dangChon(BILL), "Việc & quà: chạm viên ⇒ Hôm nay, vẫn Bill");
  await bamChon(`[role="tab"][aria-label^="${KEN}"]`);
  await sleep(400);
  await bamChon('[role="tab"][aria-label^="Việc & quà"]');
  xet(await doi(`Quà của ${KEN}`), "đổi sang Bảo Anh ở Hôm nay, quay lại Việc & quà ⇒ Bảo Anh");
  await bamChon('[aria-label="Thêm quà"]');
  xet(await doi("Chọn quà để thêm") && await bamChon('[aria-label="Đi ăn kem, 100 sao"]') && await doi(`Thêm 1 quà cho ${KEN}`), "Thêm quà: chọn 1 quà");
  xet(await bamChon(vien(KEN)) && await oHomNay() && await dangChon(KEN), "Thêm quà: chạm dòng bé ⇒ Hôm nay");
  await bamChon('[role="tab"][aria-label^="Việc & quà"]');
  await bamChon('[role="tab"][aria-label="Quà"]');
  await bamChon('[aria-label="Thêm quà"]');
  xet(await doi(`Thêm 1 quà cho ${KEN}`), "mở lại Thêm quà ⇒ quà đã chọn còn nguyên");
  await toi("/bao-cao");
  xet(await coChon(`[aria-label^="Đang xem ${KEN},"]`) && !(await js(`!!document.querySelector(${JSON.stringify(vien(KEN))})`)), "Báo cáo: viên gọn chỉ hiện, không phải nút");
});

await kichBan("#1278 Đầu trang 5 tab chính: dải «trời buổi sáng» sát mép trên, bo 2 góc dưới, tiêu đề 30px + chip số liệu; viên bé đang xem (3 tab) nằm trong dải; #1302 hàng chọn bé Hôm nay ngay dưới dải, dải Hôm nay cao bằng các tab", async () => {
  // dải trời = khối tổ tiên gần nhất của tiêu đề tab (role heading, đang thấy trong khung) có nền linear-gradient
  const dai = (tieu) => js(`(() => { const h = [...document.querySelectorAll('[role="heading"]')].filter((e) => { const b = e.getBoundingClientRect(); return e.innerText?.trim() === ${JSON.stringify(tieu)} && b.width > 0 && b.left >= 0 && b.right <= innerWidth + 1; }).pop();
    if (!h) return { loi: "không thấy tiêu đề" };
    const co = Math.round(parseFloat(getComputedStyle(h).fontSize));
    let e = h; while (e && !/linear-gradient/.test(getComputedStyle(e).backgroundImage)) e = e.parentElement;
    if (!e) return { loi: "tiêu đề không nằm trong dải trời", co };
    // vỏ dải (bóng) ⇒ thân cuộn của màn (đệm 16 hai bên, dải kéo ra sát mép): dải phải rộng bằng thân cuộn và nằm sát mép trên của nó
    const b = e.getBoundingClientRect(), cs = getComputedStyle(e), than = e.parentElement?.parentElement?.getBoundingClientRect();
    return { co, tren: than ? Math.round(b.top - than.top) : 99, lech: than ? Math.round(Math.abs(b.width - than.width)) : 99, boTren: parseFloat(cs.borderTopLeftRadius), boDuoi: parseFloat(cs.borderBottomLeftRadius), chu: e.innerText.replace(/\\s+/g, " "),
      hang: !!e.querySelector('[role="tab"][aria-selected="true"]'), vien: !!e.querySelector('[aria-label^="Đang xem "]'), cao: Math.round(b.height),
      // #1302: hàng chọn bé (tablist có tab đang chọn) nằm ngay dưới dải — đỉnh hàng cách đáy dải 0..32
      hangDuoi: [...document.querySelectorAll('[role="tablist"]')].some((t) => { const k = t.getBoundingClientRect(); return !!t.querySelector('[role="tab"][aria-selected="true"]') && k.width > 0 && k.top >= b.bottom - 1 && k.top - b.bottom <= 32; }),
      // #1304: viên chọn tuần (mũi «Tuần trước đó») nằm trong dải, cùng hàng với viên bé (lệch đỉnh ≤ 2)
      tuan: !!e.querySelector('[aria-label="Tuần trước đó"]'), cungHang: (() => { const v = e.querySelector('[aria-label^="Đang xem "]'), m = e.querySelector('[aria-label="Tuần trước đó"]');
        return !!v && !!m && Math.abs(v.getBoundingClientRect().top + v.getBoundingClientRect().height / 2 - m.getBoundingClientRect().top - m.getBoundingClientRect().height / 2) <= 2; })() }; })()`);
  const xetDai = (r, tieu) => xet(!r.loi && r.co === 30 && Math.abs(r.tren) <= 1 && r.lech <= 1 && r.boTren === 0 && r.boDuoi >= 24,
    `${tieu}: dải trời sát mép trên, phủ hết bề ngang, bo 2 góc dưới, tiêu đề 30px${r.loi ? ` — ${r.loi}` : ` (cỡ ${r.co}, trên ${r.tren}, bo ${r.boTren}/${r.boDuoi})`}`);
  await di("/hom-nay");
  await doi(HOM_NAY_TAI);
  let r = await dai("Hôm nay");
  xetDai(r, "Hôm nay");
  // «· x/y việc» chỉ có khi nhà có việc mỗi ngày đang bật (dữ liệu mẫu có) — thiếu thì chỉ ngày
  const coViec = (kb["GET nhiem-vu"]?.ds ?? []).some((x) => x.bat);
  xet(/(Thứ (Hai|Ba|Tư|Năm|Sáu|Bảy)|Chủ nhật) \d+\/\d+/.test(r.chu ?? "") && (!coViec || /\d+\/\d+ việc/.test(r.chu ?? "")), `Hôm nay: chip «<thứ> d/m · x/y việc» trong dải (${r.chu})`);
  // #1302 (Bàn bm2-trang-chu .troi): dải chỉ tiêu đề + chip + chuông; hàng chọn bé ngay dưới dải ⇒ dải không cao hơn các tab khác (≤ 125 như Báo cáo #1304)
  xet(!r.hang && !r.vien && r.hangDuoi && r.cao <= 125, `#1302 Hôm nay: hàng chọn bé ngay dưới dải trời, không trong dải; dải cao ${r.cao} (≤ 125)`);
  await di("/diem-qua");
  await doi("Việc mỗi ngày");
  r = await dai("Việc & quà");
  xetDai(r, "Việc & quà");
  xet(r.vien && !r.hang && (r.chu ?? "").includes("Đổi bé ở Hôm nay"), "Việc & quà: viên «bé đang xem» + «Đổi bé ở Hôm nay» trong dải, không hàng chọn bé");
  await di("/chan");
  await doi("Danh sách của");
  r = await dai("App & web");
  xetDai(r, "App & web");
  xet(r.vien && !r.hang, "App & web: viên «bé đang xem» trong dải");
  await di("/bao-cao");
  await doi("Sao kiếm, sao vay");
  const CHIP_BC = /\d+ (giờ|phút).* · [\d.]+ sao/;     // chip đến sau khi phần báo cáo của bé tải xong
  for (let t = 0; t < 20 && !CHIP_BC.test((r = await dai("Báo cáo")).chu ?? ""); t++) await sleep(200);
  xetDai(r, "Báo cáo");
  xet(r.vien && CHIP_BC.test(r.chu ?? ""), `Báo cáo: chip «giờ chơi · sao» + viên bé trong dải (${r.chu})`);
  xet(r.tuan && r.cungHang && r.cao <= 125, `#1304 Báo cáo: «‹ Tuần này ›» trong dải trời, cùng hàng viên bé, dải không cao thêm (cao ${r.cao})`);
  await di("/cai-dat");
  await doi("Người lớn trông con");
  r = await dai("Cả nhà");
  xetDai(r, "Cả nhà");
  xet(/\d+ con/.test(r.chu ?? "") && (r.chu ?? "").includes("Các con, người lớn và thiết bị") && !r.vien && !r.hang, `Cả nhà: chip «N con · N máy» + dòng phụ, không viên bé (${r.chu})`);
});

await kichBan("#1048 Web Ba Mẹ: thêm việc xong về thẳng Việc & quà của bé (việc vừa thêm ở đầu, báo ngay); Hôm nay «Đã làm · Xem ›»", async () => {
  const dsCu = kb["GET nhiem-vu"].ds;
  const duong = async (cho) => { let d = ""; for (let t = 0; t < 8000; t += 250) { d = String(await js("location.pathname + location.search")); if (cho(d)) break; await sleep(250); } return d; };
  // 1. Thêm việc riêng cho Bill ⇒ tab Việc & quà của Bill, «Dọn bàn học» đứng đầu «Việc mỗi ngày» kèm «Vừa thêm», toast hiện NGAY (không phải bấm ‹)
  await di("/giao-nv?con=c2");
  await doi(`${BILL} làm xong được sao`);
  xet(!(await chu()).includes(`${BILL} đang có ${dsCu.length} việc`), "#1328: Giao việc không còn thẻ «<Con> đang có N việc · Xem ›»");
  await bam("Tự đặt việc");
  await doi("Tên việc");
  await go("Tên việc", "Dọn bàn học");
  await sleep(300);
  kb["GET nhiem-vu"] = { ds: [...dsCu, nvMoi("t-moi0", "Dọn bàn học", "viec_nha", 10, "anh", { giao_cho: "c2" })] };
  await bam("Thêm việc");
  const d1 = await duong((d) => d.startsWith("/diem-qua"));
  xet(d1.startsWith("/diem-qua") && d1.includes("con=c2"), `thêm xong ⇒ về Việc & quà của Bill kèm việc mới (${d1})`);
  xet(await doi(`Đã thêm «Dọn bàn học» cho ${BILL}`), "thông báo «Đã thêm … cho <Con>» hiện ngay tại Việc & quà");
  xet(await doi("Vừa thêm ·"), "việc vừa thêm ghi «Vừa thêm»");
  const dau = await js(`(() => { const t = document.body.innerText; const i = t.indexOf("Việc mỗi ngày"); return i < 0 ? "" : t.slice(i, i + 80).replace(/\\s+/g, " "); })()`);
  xet(/Việc mỗi ngày · \d+ việc Dọn bàn học/.test(dau), `«Dọn bàn học» đứng đầu «Việc mỗi ngày» (${dau})`);
  xet(!(await chu()).includes("Mục (không bắt buộc)"), "form Thêm việc riêng đã đóng");
  // 1b. đi từ tab (Việc & quà › + Việc › Giao việc › tự thêm) ⇒ thêm xong lùi về ĐÚNG tab đã có: ‹ của trình duyệt không mở lại form vừa điền
  kb["GET nhiem-vu"] = { ds: dsCu };
  await di("/diem-qua?con=c2");
  await doi("Việc mỗi ngày");
  await bamChon('[aria-label="Thêm việc"]');
  await doi(`${BILL} làm xong được sao`);
  await bam("Tự đặt việc");
  await doi("Tên việc");
  await go("Tên việc", "Dọn bàn học");
  await sleep(300);
  kb["GET nhiem-vu"] = { ds: [...dsCu, nvMoi("t-moi0", "Dọn bàn học", "viec_nha", 10, "anh", { giao_cho: "c2" })] };
  await bam("Thêm việc");
  await duong((d) => d.startsWith("/diem-qua"));
  xet(await doi("Vừa thêm ·"), "từ tab: thêm xong ⇒ Việc & quà, «Vừa thêm»");
  await js("history.back()");
  await sleep(1200);
  const d1b = String(await js("location.pathname"));
  xet(!d1b.startsWith("/giao-nv") && !(await chu()).includes("Mục (không bắt buộc)"), `‹ sau khi thêm không quay lại form / Giao việc (${d1b})`);
  // «Vừa thêm» chỉ cho lượt ngay sau khi thêm: rời tab rồi quay lại thì thôi
  await di("/diem-qua?con=c2");
  await doi("Việc mỗi ngày");
  await bamChon('[aria-label="Thêm việc"]');
  await doi(`${BILL} làm xong được sao`);
  await bam("Tự đặt việc");
  await doi("Tên việc");
  await go("Tên việc", "Dọn bàn học");
  await sleep(300);
  kb["POST nhiem-vu"] = () => ({ id: "t-moi9", ids: ["t-moi9"] });
  kb["GET nhiem-vu"] = { ds: [...dsCu, nvMoi("t-moi9", "Dọn bàn học", "viec_nha", 10, "anh", { giao_cho: "c2" })] };
  await bam("Thêm việc");
  xet(await doi("Vừa thêm ·"), "thêm lần nữa (id mới) ⇒ lại «Vừa thêm»");
  // ?moi= đã rời đường dẫn ⇒ tải lại trang không hiện lại «Vừa thêm»
  const d4 = await duong((d) => d.startsWith("/diem-qua") && !d.includes("moi="));
  xet(d4.startsWith("/diem-qua") && !d4.includes("moi="), `?moi= được xoá khỏi đường dẫn sau khi nhận (${d4})`);
  await bam("Hôm nay");
  await doi(HOM_NAY_TAI);
  await bam("Việc & quà");
  await doi("Việc mỗi ngày");
  await sleep(600);
  xet(!(await chu()).includes("Vừa thêm ·"), "rời tab rồi quay lại ⇒ hết «Vừa thêm»");
  // 2. Giao từ danh mục ⇒ cũng về Việc & quà của bé
  kb["GET nhiem-vu"] = { ds: dsCu };
  await di("/giao-nv?con=c2");
  await doi("Đọc sách 20 phút");
  await bamChon(nhanNut("Đọc sách 20 phút, 10 sao"));
  kb["GET nhiem-vu"] = { ds: [...dsCu, nvMoi("t-dm0", "Đọc sách 20 phút", "hoc_tap", 10, "anh", { giao_cho: "c2" })] };
  await bam(`Thêm 1 việc cho ${BILL}`);
  const d2 = await duong((d) => d.startsWith("/diem-qua"));
  xet(d2.includes("con=c2") && await doi(`Đã thêm 1 việc vào ngày của ${BILL}`) && await doi("Vừa thêm ·"), `danh mục: thêm xong ⇒ Việc & quà của Bill + báo ngay (${d2})`);
  // 3. Hôm nay: ô việc nói «Xem ›», nút sáng là «Giao việc» (không còn «Thêm nhiệm vụ»)
  await di("/hom-nay");
  await doi(HOM_NAY_TAI);
  const c = await chu();
  xet(/Đã làm · Xem\s*›/.test(c) && c.includes("Giao việc") && !c.includes("Thêm nhiệm vụ"), "Hôm nay: «x/y việc · Đã làm · Xem ›» + nút «Giao việc»");
  const mui = await js(`(() => { const e = [...document.querySelectorAll("div")].filter((x) => x.innerText?.trim() === "›" && x.getBoundingClientRect().width > 0).pop();
    if (!e) return "không thấy"; const b = e.getBoundingClientRect(); return b.right <= innerWidth && b.width > 0 ? "ok" : String(b.right); })()`);
  xet(mui === "ok", `«›» của ô việc luôn hiện, không bị cắt (${mui})`);
});

await kichBan("#1047 tắt mua quà: Thêm quà không còn nhóm / tab «Ba Mẹ mua»; Quà của con không tab, không voucher, không quỹ phiếu", async () => {
  kb = { ...kb, ...QUA_KHO, "GET gia-dinh": { ...coBan["GET gia-dinh"], quyVoucher: 50000 } };
  await di("/vi/qua-thu-vien?con=c1");
  xet(await doi("Chọn món bữa tối"), "còn quà nhà");
  let c = await chu();
  xet(!c.includes("Ba Mẹ mua") && !c.includes("AiiCafe") && !c.includes("Workshop AiiLab") && !c.includes("Sách AiiLab"), "không còn nhóm Ba Mẹ mua (voucher / sách / workshop)");
  await di("/vi/qua?con=c1");
  xet(await doi("Quà Ba Mẹ đã điền"), "chỉ phần Ba Mẹ tự điền");
  c = await chu();
  xet(!c.includes("Ba Mẹ mua") && !c.includes("Tất cả") && !c.includes("Quỹ phiếu quà") && !c.includes("AiiCafe"), "không tab, không voucher, không dòng quỹ phiếu");
});

await kichBan("Sổ sao · Cho vay khi đang nợ > 200: dải nhắc, vẫn cho vay được", async () => {
  kb = { ...kb, ...NO_LON };
  await di("/canh-bao/a9");
  await doi("Cho vay thêm"); await bam("Cho vay thêm");
  xet(await doi("đã nợ quá 200 sao (đang nợ 220)"), "dải nhắc nợ > 200 (them-y1r1eidm)");
  xet(await doi("Chỉ nhắc thôi · Ba Mẹ vẫn cho vay được"), "nói rõ không chặn");
  xet(await doi("sẽ nợ 235 sao"), "số nợ sau vay (220 + 15)");
  await bam(`Cho ${KEN} vay 15 sao`);
  xet(await choGoi((x) => x.d === "con/c1/cho-vay" && x.body?.soSao === 15), "vẫn gửi cho-vay");
});

await kichBan("Sổ sao · Lời xin vay: «Xin Ba Mẹ cho vay 20 sao» ⇒ Cho vay 20 sao ⇒ dong-y {soSao: 20} ⇒ kết quả + Hoàn tác", async () => {
  kb = { ...kb, ...CO_XIN_VAY };
  await di("/yeu-cau?con=c1");
  xet(await doi("Xin Ba Mẹ cho vay 20 sao"), "tiêu đề lời xin vay (them-a4nqjrmp)");
  xet(await doi("hết sao"), "dòng phụ «hết sao» (bàn them-a4nqjrmp — máy · hết sao)");
  xet(await doi("Đang nợ Ba Mẹ 20 sao"), "viên sao + đang nợ của con");
  await bam("Cho vay 20 sao");
  xet(await choGoi((x) => x.d === "yeu-cau/y4/dong-y" && x.body?.soSao === 20), "gửi dong-y soSao 20");
  xet(await doi(`Đã cho ${KEN} vay 20 sao`), "màn kết quả");
  await bam("Hoàn tác");
  xet(await choGoi((x) => x.d === "vay/v4/hoan-tac"), "Hoàn tác ⇒ vay/v4/hoan-tac");
  await di("/yeu-cau/y4");
  xet(await doi("Con xin vay sao"), "màn chi tiết lời xin vay");
  xet(await doi("sẽ nợ 40 sao"), "chi tiết: «vay xong … sẽ nợ 40 sao»");
  const bo = await chuBoSao();
  xet(!bo.length, `chi tiết không còn chữ đã bỏ ${bo.join(" ")}`);
});

await kichBan("Sổ sao · Ví sao âm: thẻ «0 sao», vay / trả / chơi, «1 sao = 1 phút», cộng tay khi nợ nói rõ phần trả nợ (#1055)", async () => {
  kb = { ...kb, ...SO_SAO };
  await di("/vi/c1");
  xet(await doi("0 sao"), "số dư kẹp 0");
  xet(!/Điều chỉnh\s*−/.test((await chu()) ?? ""), "thẻ số dư không còn số âm (dòng lịch sử «−20 sao» của lượt chơi là số trừ, giữ)");
  xet(await doi("Đang nợ Ba Mẹ 20 sao"), "dòng đang nợ");
  xet(await doi("vay 45"), "«Tuần này: vay 45 · đã trả 25 sao»");
  xet(await doi("1 sao = 1 phút"), "tỷ lệ 1 sao = 1 phút");
  xet(await doi("Ba Mẹ cho vay 15 sao"), "dòng lịch sử cho vay");
  xet(await doi("10 sao dùng để trả nợ, còn nợ 20"), "#1055: dòng lịch sử sao kiếm trả nợ nói rõ phần trả + nợ còn lại");
  xet(await doi("Chơi YouTube 20 phút"), "dòng lịch sử chơi");
  // #1055: đang nợ 20, Ba Mẹ cộng tay 10 ⇒ máy chủ trả traNo / no ⇒ toast nói rõ (số dư vẫn 0 không còn giống lỗi)
  kb["POST con/c1/diem"] = { soDu: 0, sao: 0, traNo: 10, no: 10 };
  await doi("± Điều chỉnh"); await bam("± Điều chỉnh");
  await doi(`Điều chỉnh sao của ${KEN}`);
  await go("Số sao", "10"); await go("Lý do", "Thưởng ngoan");
  await bam("Cộng 10 sao");
  xet(await choGoi((x) => x.d === "con/c1/diem" && x.body?.delta === 10 && x.body?.lyDo === "Thưởng ngoan"), "#1055: gửi cộng 10 sao kèm lý do");
  xet(await doi(`Đã cộng 10 sao cho ${KEN} · 10 sao dùng để trả nợ, còn nợ 10`), "#1055: toast cộng khi nợ nói rõ 10 sao trả nợ, còn nợ 10");
  const bo = await chuBoSao();
  xet(!bo.length, `ví không còn chữ đã bỏ ${bo.join(" ")}`);
});

await kichBan("Sổ sao · Cảnh báo nợ > 200: Thông báo «Nợ quá 200 sao» ⇒ màn «Cảnh báo nợ sao» ⇒ Cho vay thêm / Đã biết", async () => {
  kb = { ...kb, ...NO_LON };
  await di("/thong-bao");
  xet(await doi("Nợ quá 200 sao"), "dòng «Nợ quá 200 sao» (them-0xf9hrgn)");
  xet(await doi("đang nợ 220"), "dòng phụ «<Con> · đang nợ 220»");
  await di("/canh-bao/a9");
  xet(await doi("Cảnh báo nợ sao"), "màn them-5twxl6hf");
  xet(await doi("vượt mốc sau lần cho vay 30 sao"), "nói rõ vượt mốc sau khoản vay");
  xet(await doi("Không chặn việc cho vay"), "Ba Mẹ nên biết: không chặn việc cho vay");
  xet(await doi("7 ngày qua: vay 180, trả 40 sao"), "7 ngày qua vay / trả");
  await bam("Cho vay thêm");
  xet(await doi("đã nợ quá 200 sao (đang nợ 220)"), "Cho vay thêm ⇒ bảng có dải nhắc");
  await bam("Thôi");
  await sleep(400);
  await bam("Đã biết");
  xet(await choGoi((x) => x.d === "canh-bao/a9/doc"), "Đã biết ⇒ đánh dấu đã đọc");
});

await kichBan("Sổ sao · Báo cáo + Nhật ký: «Sao kiếm, sao vay», «cho vay 4 lần · 75 sao»", async () => {
  kb = { ...kb, ...SO_SAO };
  await di("/bao-cao");
  xet(await doi("Sao kiếm, sao vay"), "khối «Sao kiếm, sao vay» (them-gftgyspn)");
  xet(await doi("45 sao vay"), "ô sao vay");
  let bo = await chuBoSao();
  xet(!bo.length, `báo cáo không còn chữ đã bỏ ${bo.join(" ")}`);
  await di("/nhat-ky");
  xet(await doi("cho vay 4 lần · 75 sao"), "dải «7 ngày qua cho vay 4 lần · 75 sao» (them-r3dsl3py)");
  bo = await chuBoSao();
  xet(!bo.length, `nhật ký không còn chữ đã bỏ ${bo.join(" ")}`);
});

await kichBan("Sổ sao · Máy đang khoá: lời xin chơi = «Xin mở khoá máy · chơi vẫn trừ sao» ⇒ Mở khoá (không cho vay)", async () => {
  kb = { ...kb, ...MAY_KHOA };
  await di("/hom-nay");
  xet(await doi("Xin mở khoá máy"), "thẻ «Xin mở khoá máy» (them-0kwhgpq6)");
  xet(await doi("chơi vẫn trừ sao"), "nói rõ chơi vẫn trừ sao");
  xet(await doi("còn 0 sao = 0 phút"), "dòng «Đang khoá · còn N sao = N phút»");
  await bam("Mở khoá");
  xet(await choGoi((x) => x.d === "con/c1/khoa" && x.body?.khoa === false), "Mở khoá ⇒ con/c1/khoa {khoa: false}");
  xet(await choGoi((x) => x.d === "yeu-cau/y4/tu-choi"), "đóng lời xin (không cho vay)");
  xet(!nhatKy.some((x) => x.d === "yeu-cau/y4/dong-y"), "không gọi dong-y (không tạo nợ)");
});

// #903 — MỘT bộ số: mọi màn Ba Mẹ đọc khoá `so` của máy chủ (server/lib/bo-so.ts). Trường cũ đứng cạnh cố ý để SAI / đã kẹp (38, 1, 99) —
// màn nào còn tự đọc trường cũ sẽ lộ «38 sao» / «99». Ca Nghi báo 01/12: 49 sao, giới hạn ngày 45, đã chơi 7 ⇒ hôm nay chơi được 38 phút.
const SO_903 = { sao: 49, no: 0, saoVayChuaTieu: 0, daChoi: 7, saoTru: 7, phutChoiDuoc: 38, saoBiGiu: 11, lyDo: "gioi_han_ngay", gioiHanNgay: 45, conNgay: 38, hetSao: false, choiDuoc: true,
  cau: { sao: "49 sao", phut: "hôm nay chơi được 38 phút (theo giới hạn giờ chơi)", con: "còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)", daChoi: "Hôm nay đã chơi 7 phút · \u22127 sao", no: null } };
const CU_903 = { sao: 1, soDu: 1, no: 0, phutCon: 38, saoTieuDuoc: 38, hetSao: false, phutChoiHomNay: 99 };
const MOT_BO_SO_903 = {
  "GET gia-dinh": { ...coBan["GET gia-dinh"], con: coBan["GET gia-dinh"].con.map((x) => (x.id === "c1" ? { ...x, ...CU_903, phutChoi: 99, so: SO_903 } : x)) },
  "GET con/c1/quy": { quy: quyGia(38, 137, { daDung: 99, phutTruHomNay: 99 }), ...CU_903, soSao: { ...CU_903, so: SO_903 }, so: SO_903, ngoaiLe: [] },
  "GET con/c1/hom-nay": { ...HN_C1["GET con/c1/hom-nay"], so: SO_903, choi: { daDung: 99, tongPhut: 137, conPhut: 38, daChoi: 99, gioiHanNgay: 99, conNgay: 99, so: SO_903 } },
  "GET con/c1/vi": { ...coBan["GET con/c1/vi"], ...CU_903, so: SO_903 },
  "GET con/c1/vi-sao": { ...coBan["GET con/c1/vi-sao"], ...CU_903, tongVay: 0, daTraNo: 0, so: SO_903 },
  "GET con/c1/gio-choi": { ...coBan["GET con/c1/gio-choi"], soHomNay: { daChoi: 99, gioiHanNgay: 99, conNgay: 99, gioiHanGoc: 45 }, so: SO_903 },
  ...Object.fromEntries(Object.entries(MAY_CHUNG).filter(([k]) => k !== "GET gia-dinh")),
  "GET may/m4/con": { ...M4_CON, ds: M4_CON.ds.map((x) => (x.id === "c2" ? { ...x, sao: 1, phutChoi: 99, so: SO_903 } : x)) },   // Bill đang dùng Máy cả nhà
};
await kichBan("#903 Một bộ số: Hôm nay, Ví, Đã dùng, Màn hình, Báo cáo, trang máy cùng «49 sao» + «hôm nay chơi được 38 phút» + «đã chơi 7 phút»", async () => {
  kb = { ...kb, ...MOT_BO_SO_903 };
  const kiem = async (man, duong, co) => {
    await di(duong);
    for (const c of co) xet(await doi(c), `${man}: «${c}»`);
    const c = await chu();
    xet(!/(^|[^0-9.])38 sao/.test(c) && !c.includes("99 phút") && !c.includes("99 sao"), `${man}: không in số từ trường cũ («38 sao», «99»)`);
  };
  // #1134: Hôm nay bỏ dải avatar (viên «49 sao») ⇒ số sao ở Hôm nay chỉ còn trong dòng «Đang khoá · còn N sao» (cuối kịch bản)
  await kiem("Hôm nay (đang chơi)", "/hom-nay", ["Đang chơi Roblox", "Tự khoá lúc", "7 phút"]);
  kb["GET phien-dang"] = { ds: [] };
  await kiem("Hôm nay", "/hom-nay", ["Đã dùng 7 phút", "hôm nay chơi được 38 phút (theo giới hạn giờ chơi)", "7 phút"]);
  await kiem("Ví sao", "/vi/c1", ["49", "hôm nay chơi được 38 phút (theo giới hạn giờ chơi)"]);
  await kiem("Đã dùng", "/da-dung/c1", ["/ 45 phút", "Còn 38 phút hôm nay"]);
  await kiem("Màn hình", "/man-hinh/c1", ["7 phút", "= 7 sao", "Còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)"]);
  await kiem("Báo cáo", "/bao-cao", ["Nay: 7 phút / 45 phút = 7 sao · còn 38 phút"]);
  await kiem("Trang máy", "/may/m4", ["Bill còn 49 sao", "hôm nay chơi được 38 phút (theo giới hạn giờ chơi)"]);
  // Ba Mẹ khoá máy: dòng «Đang khoá» vẫn đúng 49 sao (trước đây «Đang khoá · còn 38 sao = 38 phút»)
  kb["GET con/c1"] = { ...kb["GET con/c1"], khoaNgay: true };
  await kiem("Hôm nay (đang khoá)", "/hom-nay", ["Đang khoá · còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)"]);
});

// ---- #1463: Ba Mẹ xem và duyệt kế hoạch của con
const nhanTab = async (tab, can) => { let v; for (let t = 0; t < 8000; t += 250) { v = await js(`document.querySelector('[role="tab"][aria-label^="${tab}"]')?.getAttribute("aria-label")`); if (v === can) return true; await sleep(250); }
  console.log(`    nhãn đang là «${v}»`); return false; };
const nutTat = (nhan) => js(`(() => { const e = [...document.querySelectorAll('[aria-label=${JSON.stringify(nhan)}]')].filter((x) => x.getBoundingClientRect().width > 0).pop(); return e ? e.getAttribute("aria-disabled") === "true" : null; })()`);
const guiKh = (duong) => nhatKy.filter((x) => x.m === "POST" && x.d === `ke-hoach/kh1/${duong}`);

await kichBan("#1463 Kế hoạch: mở từ thẻ Hôm nay ⇒ duyệt 4 việc ⇒ về lại thì thẻ mất, số trên tab giảm ngay", async () => {
  let k = keHoach();
  kb["GET ke-hoach/kh1"] = () => ({ keHoach: k });
  kb["GET ke-hoach"] = () => ({ ds: [k] });
  kb["GET can-de-y"] = () => cdyKh(k.trangThai === "cho_duyet" ? [mucKh(k)] : []);
  kb["POST ke-hoach/kh1/duyet"] = (b) => { k = duyetKh(k, b); return { keHoach: k }; };
  await di("/hom-nay");
  xet(await doi(`${KEN} gửi kế hoạch tuần 28/12–03/01`), "Hôm nay có thẻ kế hoạch con gửi");
  xet(await nhanTab("Hôm nay", "Hôm nay, 1 thông báo chưa đọc"), "chấm Hôm nay đếm kế hoạch chờ duyệt");
  await bam("Xem và duyệt");
  xet(await doi("Duyệt 4 việc · tối đa 45 sao"), "mở đúng kế hoạch, nút ghi số việc và tổng sao tối đa");
  xet((await chu()).includes("Hạn: hết Chủ Nhật 3/1") && (await chu()).includes(`Kế hoạch của ${KEN}`), "thấy hạn và tên bé");
  await bamChon('[aria-label="Thêm sao cho Rửa chén"]');
  xet(await doi("Duyệt 4 việc · tối đa 48 sao"), "thêm 1 sao cho việc 3 lần ⇒ tổng tăng 3");
  await bam("Duyệt 4 việc · tối đa 48 sao");
  xet(await doi("Đã duyệt kế hoạch") && await doi("Con làm đủ 8 lần thì được 48 sao."), "duyệt xong hiện đúng tổng");
  const b = guiKh("duyet")[0]?.body;
  xet(b?.ban === 1 && b.viec.length === 4 && b.viec[0].sao === 6 && b.bo.length === 0, "gửi đúng bản, đủ 4 việc kèm sao");
  xet(!(await chu()).includes("Nhờ con sửa") && !(await coChon('[aria-label="Thêm sao cho Rửa chén"]', 500)), "duyệt rồi không còn nút sửa");
  await bamChon('[aria-label="Quay lại"]');
  await doi(HOM_NAY_TAI);
  xet(await nhanTab("Hôm nay", "Hôm nay"), "lùi về Hôm nay ⇒ số trên tab hết ngay");
  await sleep(300);
  xet(!(await chu()).includes("gửi kế hoạch tuần"), "thẻ kế hoạch ở Hôm nay đã mất");
});

await kichBan("#1463 Kế hoạch: bỏ một việc, lấy lại, không bỏ được việc cuối; duyệt 3 bỏ 1", async () => {
  let k = keHoach();
  kb["GET ke-hoach/kh1"] = () => ({ keHoach: k });
  kb["GET ke-hoach"] = () => ({ ds: [k] });
  kb["POST ke-hoach/kh1/duyet"] = (b) => { k = duyetKh(k, b); return { keHoach: k }; };
  await di("/ke-hoach/kh1");
  await doi("Duyệt 4 việc · tối đa 45 sao");
  await bamChon('[aria-label="Bỏ việc Vẽ một bức tranh"]');
  xet(await doi("Duyệt 3 việc · tối đa 35 sao") && (await chu()).includes("Đã bỏ"), "bỏ việc ⇒ trừ khỏi tổng");
  await bamChon('[aria-label="Lấy lại việc Vẽ một bức tranh"]');
  xet(await doi("Duyệt 4 việc · tối đa 45 sao"), "lấy lại ⇒ tổng như cũ");
  for (const t of ["Vẽ một bức tranh", "Đọc truyện", "Tưới cây"]) await bamChon(`[aria-label="Bỏ việc ${t}"]`);
  xet(await doi("Duyệt 1 việc · tối đa 15 sao"), "còn một việc");
  xet(!(await coChon('[aria-label="Bỏ việc Rửa chén"]', 500)) && (await chu()).includes("cần ít nhất một việc"), "việc cuối không có nút bỏ, có câu nói rõ");
  for (const t of ["Đọc truyện", "Tưới cây"]) await bamChon(`[aria-label="Lấy lại việc ${t}"]`);
  xet(await doi("Duyệt 3 việc · tối đa 35 sao"), "lấy lại hai việc");
  await bam("Duyệt 3 việc · tối đa 35 sao");
  xet(await doi("Đã duyệt kế hoạch") && await doi("Ba Mẹ đã bỏ: Vẽ một bức tranh"), "duyệt 3 bỏ 1");
  const b = guiKh("duyet")[0]?.body;
  xet(b?.viec.length === 3 && b.bo.join() === "v3", "gửi 3 việc kèm sao, việc thứ tư ở `bo`");
  await bam("Về Việc & quà");
  xet(await doi("Việc mỗi ngày") && await doi(`Kế hoạch của ${KEN}`), "«Về Việc & quà» ⇒ tab Việc & quà của bé, có mục kế hoạch");
});

await kichBan("#1463 Kế hoạch: nhờ con sửa — thiếu việc hoặc thiếu lời nhắn thì nút mờ, chỉ dấu cách cũng mờ", async () => {
  let k = keHoach();
  kb["GET ke-hoach/kh1"] = () => ({ keHoach: k });
  kb["POST ke-hoach/kh1/nho-sua"] = (b) => { k = { ...k, trangThai: "can_sua", loiNhan: b.loiNhan, nguoiXuLy: "Mẹ Lan", viec: k.viec.map((v) => ({ ...v, canSua: b.viec.includes(v.id) })) }; return { keHoach: k }; };
  await di("/ke-hoach/kh1");
  await doi("Duyệt 4 việc · tối đa 45 sao");
  await bam("Nhờ con sửa");
  xet(await doi("Việc nào cần sửa?") && await nutTat("Gửi cho con") === true, "mới mở: nút mờ");
  await go("Ba Mẹ muốn con sửa gì?", "Tưới cây một lần là đủ con nhé"); await sleep(200);
  xet(await nutTat("Gửi cho con") === true, "có lời nhắn, chưa chọn việc: nút mờ");
  await go("Ba Mẹ muốn con sửa gì?", "   ");
  await bamChon('[role="checkbox"][aria-label^="Tưới cây"]');
  xet(await doi("Đã chọn") && await nutTat("Gửi cho con") === true, "đã chọn việc, lời nhắn chỉ có dấu cách: nút mờ");
  await go("Ba Mẹ muốn con sửa gì?", " Tưới cây một lần là đủ con nhé "); await sleep(200);
  xet(await nutTat("Gửi cho con") === false, "đủ cả hai: nút sáng");
  await bam("Gửi cho con");
  xet(await doi(`Đang chờ ${KEN} sửa`) && await doi("Tưới cây một lần là đủ con nhé"), "gửi xong: chờ con sửa, hiện lời nhắn");
  const b = guiKh("nho-sua")[0]?.body;
  xet(b?.ban === 1 && b.viec.join() === "v4" && b.loiNhan === "Tưới cây một lần là đủ con nhé", "gửi đúng việc, lời nhắn đã bỏ dấu cách thừa");
});

await kichBan("#1463 Kế hoạch: con vừa gửi bản mới ⇒ không duyệt nhầm bản cũ, xem bản mới rồi mới duyệt", async () => {
  let k = keHoach();
  kb["GET ke-hoach/kh1"] = () => ({ keHoach: k });
  kb["POST ke-hoach/kh1/duyet"] = (b) => { if (b.ban !== k.ban) return { status: 409, body: { error: "da_sua_ban_moi", message: "Con vừa sửa kế hoạch, Ba Mẹ xem bản mới nhé", ban: k.ban } };
    k = duyetKh(k, b); return { keHoach: k }; };
  await di("/ke-hoach/kh1");
  await doi("Duyệt 4 việc · tối đa 45 sao");
  await bamChon('[aria-label="Thêm sao cho Rửa chén"]');
  await doi("Duyệt 4 việc · tối đa 48 sao");
  k = KH_BAN_2;
  await bam("Duyệt 4 việc · tối đa 48 sao");
  xet(await doi("Con vừa sửa kế hoạch") && !(await chu()).includes("Đã duyệt kế hoạch"), "máy chủ báo có bản mới ⇒ hiện tấm, không hiện «Đã duyệt»");
  await sleep(400);
  await bam("Xem bản mới");
  xet(await doi("Con đã sửa") && await doi("Tưới cây: 2 lần → 1 lần"), "bản mới có nhãn «Con đã sửa» và số lần đã đổi");
  const t = await chu();
  xet(t.includes("Mới thêm: Đi bơi") && t.includes("Con đã bỏ: Vẽ một bức tranh"), "nói rõ việc thêm, việc bỏ");
  xet(await doi("Duyệt 4 việc · tối đa 48 sao"), "giữ 6 sao đã chọn cho Rửa chén: 18 + 10 + 10 + 10");
  await sleep(400);
  await bam("Duyệt 4 việc · tối đa 48 sao");
  xet(await doi("Đã duyệt kế hoạch"), "duyệt bản mới được");
  xet(guiKh("duyet").map((x) => x.body.ban).join() === "1,2", "lần đầu gửi bản 1, lần sau gửi bản 2");
});

await kichBan("#1463 Kế hoạch: người lớn kia đã duyệt trước ⇒ báo ai đã duyệt, không gửi đè", async () => {
  let k = keHoach();
  kb["GET ke-hoach/kh1"] = () => ({ keHoach: k });
  kb["POST ke-hoach/kh1/duyet"] = { status: 409, body: { error: "da_xu_ly", message: "Ba Huy đã duyệt kế hoạch này rồi", trangThai: "da_duyet", ban: 1, nguoiXuLy: "Ba Huy", laToi: false } };
  await di("/ke-hoach/kh1");
  await doi("Duyệt 4 việc · tối đa 45 sao");
  k = { ...KH_DANG_LAM, nguoiXuLy: "Ba Huy" };
  await bam("Duyệt 4 việc · tối đa 45 sao");
  xet(await doi("Ba Huy đã duyệt kế hoạch này rồi"), "nói rõ ai đã duyệt");
  xet(await doi("xong 0/7 lần") && !(await chu()).includes("Nhờ con sửa"), "chuyển sang màn theo dõi với sao người kia đã chọn");
});

await kichBan("#1463 Kế hoạch: mất mạng lúc duyệt ⇒ báo lỗi, không hiện «Đã duyệt» giả; có mạng bấm lại được", async () => {
  let k = keHoach();
  kb["GET ke-hoach/kh1"] = () => ({ keHoach: k });
  kb["POST ke-hoach/kh1/duyet"] = "mat_mang";
  await di("/ke-hoach/kh1");
  await doi("Duyệt 4 việc · tối đa 45 sao");
  await bamChon('[aria-label="Bỏ việc Vẽ một bức tranh"]');
  await doi("Duyệt 3 việc · tối đa 35 sao");
  await bam("Duyệt 3 việc · tối đa 35 sao");
  xet(await doi("chưa gửi được, chưa có gì thay đổi"), "báo mất mạng");
  xet(!(await chu()).includes("Đã duyệt") && (await chu()).includes("Duyệt 3 việc · tối đa 35 sao"), "vẫn ở màn duyệt, giữ lựa chọn");
  kb["POST ke-hoach/kh1/duyet"] = (b) => { k = duyetKh(k, b); return { keHoach: k }; };
  await bam("Duyệt 3 việc · tối đa 35 sao");
  xet(await doi("Đã duyệt kế hoạch"), "có mạng lại ⇒ bấm lần nữa là duyệt");
});

await kichBan("#1463 Kế hoạch: nhà 2 bé — Hôm nay, chuông, Chờ duyệt, Việc & quà đều mở đúng kế hoạch của đúng bé; các số khớp nhau", async () => {
  const a = keHoach(), b = keHoach({ id: "kh2", con: "c2", tenCon: BILL, viec: VIEC_KH.slice(0, 2) }), ds = [mucKh(a), mucKh(b, BILL)];
  kb["GET ke-hoach"] = { ds: [a, b] };
  kb["GET ke-hoach/kh1"] = { keHoach: a };
  kb["GET ke-hoach/kh2"] = { keHoach: b };
  kb["GET can-de-y"] = cdyKh(ds);
  kb["GET cho-duyet"] = { nhiemVu: [], yeuCau: [], phieu: [] };
  kb["GET thong-bao"] = { ...coBan["GET thong-bao"], ds: [], canDeY: ds, soChuong: 2, soChuaDoc: 2 };
  const dungBill = async (noi) => xet(await doi("Duyệt 2 việc · tối đa 25 sao") && await doi(`Kế hoạch của ${BILL}`), `${noi} ⇒ mở kế hoạch của ${BILL}`);
  await di("/hom-nay");
  xet(await nhanTab("Hôm nay", "Hôm nay, 2 thông báo chưa đọc") && await coChon('[aria-label="Thông báo, 2 chưa đọc"]'), "chấm Hôm nay = chuông = 2");
  await bamChon(`[role="tab"][aria-label^="${BILL}"]`);
  await doi(`${BILL} gửi kế hoạch`);
  await bam("Xem và duyệt");
  await dungBill("thẻ Hôm nay");
  await di("/thong-bao");
  xet(await doi(`${BILL} gửi kế hoạch tuần 28/12–03/01`) && /Cần trả lời · cả nhà 2(?!\d)/.test(await chu()), "chuông: đủ 2 dòng");
  await bamChon(`[aria-label*="${BILL} gửi kế hoạch"]`);
  await dungBill("chuông");
  await di("/cho-duyet");
  xet(await doi("2 việc cần Ba Mẹ") && await doi("Kế hoạch con gửi · 2"), "Chờ duyệt có mục kế hoạch, tổng = 2");
  await bamChon(`[aria-label="Xem và duyệt: ${BILL} gửi kế hoạch tuần 28/12–03/01"]`);
  await dungBill("Chờ duyệt");
  await di("/diem-qua?con=c2");
  xet(await doi(`Kế hoạch của ${BILL}`), "Việc & quà có mục kế hoạch của bé đang xem");
  await bamChon('[aria-label^="Kế hoạch 1 tuần"]');
  await dungBill("Việc & quà");
  await di("/ke-hoach/kh2");                       // như mở từ tin đẩy khi app tắt hẳn: vào thẳng, chưa có màn nào phía sau
  await dungBill("vào thẳng");
  await bamChon('[aria-label="Quay lại"]');
  xet(await doi(HOM_NAY_TAI), "lùi khi không có màn phía sau ⇒ về Hôm nay");
});

await kichBan("#1463 Kế hoạch đang làm: xong mấy lần, được mấy sao; bài đang chờ mở đúng bài; máy chủ chưa có số liệu làm bài ⇒ 0", async () => {
  kb["GET ke-hoach"] = { ds: [KH_CO_BAI] };
  kb["GET ke-hoach/kh1"] = { keHoach: KH_CO_BAI };
  await di("/diem-qua?con=c1");
  xet(await doi("Đang làm · còn 2 ngày") && await doi("Xong 4/7 ›"), "Việc & quà: còn mấy ngày, xong mấy lần");
  await bamChon('[aria-label^="Tuần này"]');
  xet(await doi(`${KEN} xong 4/7 lần`) && await doi("Được 20/35 sao · hạn hết Chủ Nhật 3/1"), "màn theo dõi: số lần, số sao, hạn");
  xet((await chu()).includes("Còn 2 lần") && !(await chu()).includes("Nhờ con sửa"), "từng việc còn mấy lần, không có nút sửa");
  await bamChon('[aria-label="Xem hình: Rửa chén"]');
  xet(await choGoi((x) => x.d === "luot/l1"), "«Xem hình» mở đúng bài đang chờ");
  kb["GET ke-hoach/kh1"] = { keHoach: KH_DANG_LAM };
  await di("/ke-hoach/kh1");
  xet(await doi(`${KEN} xong 0/7 lần`) && await doi("Được 0/35 sao"), "chưa có số liệu ⇒ 0, không vỡ màn");
});

await kichBan("#1463 Kế hoạch: «Chỉ trông con» chỉ xem, không có nút duyệt / nhờ sửa", async () => {
  kb["GET toi"] = { baMe: { ...coBan["GET toi"].baMe, id: "p3", quyen: "trong_giup", laChuNha: false, vai: "xem" } };
  kb["GET ke-hoach/kh1"] = { keHoach: keHoach() };
  await di("/ke-hoach/kh1");
  xet(await doi("Nhờ Ba Mẹ duyệt giúp nhé"), "có câu nhờ Ba Mẹ");
  xet(!(await chu()).includes("Nhờ con sửa") && !(await coChon('[aria-label="Thêm sao cho Rửa chén"]', 500)), "không có nút duyệt, nhờ sửa, chọn sao");
  const ds = [mucKh(keHoach())];
  kb["GET can-de-y"] = cdyKh(ds);
  kb["GET thong-bao"] = { ...coBan["GET thong-bao"], ds: [], canDeY: ds, soChuong: 1, soChuaDoc: 1 };
  kb["GET ke-hoach"] = { ds: [keHoach()] };
  await di("/hom-nay");
  xet(await coChon(`[aria-label="Xem: ${KEN} gửi kế hoạch tuần 28/12–03/01"]`) && !(await coChon('[aria-label^="Xem và duyệt: "]', 500)), "thẻ Hôm nay ghi «Xem»");
  await di("/thong-bao");
  xet(await doi(`${KEN} gửi kế hoạch`) && !/Duyệt/.test(await chu()), "chuông không ghi «Duyệt»");
  await di("/diem-qua?con=c1");
  xet(await coChon('[aria-label^="Kế hoạch 1 tuần"][aria-label$="Xem"]'), "Việc & quà ghi «Xem»");
});

await kichBan("#1463 Kế hoạch: đang ở «Chờ con sửa» mà con gửi bản mới ⇒ hiện bản mới, không dính việc đã bỏ hay khung nhờ sửa của bản cũ", async () => {
  let k = keHoach();
  kb["GET ke-hoach/kh1"] = () => ({ keHoach: k });
  kb["POST ke-hoach/kh1/nho-sua"] = { status: 409, body: { error: "da_xu_ly", message: "Ba Huy đã nhờ con sửa kế hoạch này rồi", trangThai: "can_sua", ban: 1, nguoiXuLy: "Ba Huy", laToi: false } };
  await di("/ke-hoach/kh1");
  await doi("Duyệt 4 việc · tối đa 45 sao");
  for (const t of ["Đọc truyện", "Tưới cây"]) await bamChon(`[aria-label="Bỏ việc ${t}"]`);
  await doi("Duyệt 2 việc · tối đa 25 sao");
  await bam("Nhờ con sửa");
  await doi("Việc nào cần sửa?");
  await bamChon('[role="checkbox"][aria-label^="Vẽ một bức tranh"]');
  await go("Ba Mẹ muốn con sửa gì?", "Bớt việc này nhé"); await sleep(200);
  k = keHoach({ trangThai: "can_sua", loiNhan: "Tưới cây một lần thôi", nguoiXuLy: "Ba Huy" });
  await bam("Gửi cho con");
  xet(await doi(`Đang chờ ${KEN} sửa`) && await doi("Ba Huy đã nhờ con sửa kế hoạch này rồi"), "người lớn kia nhờ sửa trước ⇒ nói rõ, chờ con sửa");
  k = KH_BAN_2;
  xet(await doi("Con đã sửa", 26_000), "màn tự tải (20 giây/lần) thấy bản mới");
  const t = await chu();
  xet(t.includes("Duyệt 4 việc · tối đa 45 sao") && !t.includes("Đã bỏ"), "đủ 4 việc của bản mới, không việc nào bị gạch sẵn");
  xet(!t.includes("Việc nào cần sửa?") && !t.includes("Ba Huy đã nhờ con sửa"), "khung nhờ sửa và câu báo của bản cũ không bật lại");
});

await kichBan("#1463 Kế hoạch: đang chọn sao mà màn tự tải thấy bản mới ⇒ báo, không đổi dưới tay; đóng tấm còn dòng «Có bản mới · Xem»", async () => {
  let k = keHoach();
  kb["GET ke-hoach/kh1"] = () => ({ keHoach: k });
  await di("/ke-hoach/kh1");
  await doi("Duyệt 4 việc · tối đa 45 sao");
  await bamChon('[aria-label="Bỏ việc Đọc truyện"]');
  await doi("Duyệt 3 việc · tối đa 35 sao");
  k = KH_BAN_2;
  xet(await doi("Con vừa sửa kế hoạch", 26_000), "tự tải thấy bản mới ⇒ hiện tấm, chưa bấm gì");
  xet((await chu()).includes("Duyệt 3 việc · tối đa 35 sao"), "bản đang xem còn nguyên phía sau");
  await sleep(400);
  await nhanChuot({ x: 195, y: 60 });              // chạm nền phía trên tấm để đóng
  xet(await doi("Có bản mới · Xem"), "đóng tấm ⇒ còn dòng «Có bản mới · Xem»");
  await sleep(500);
  await bam("Duyệt 3 việc · tối đa 35 sao");
  xet(await doi("Con vừa sửa kế hoạch") && guiKh("duyet").length === 0, "bấm duyệt bản cũ ⇒ hiện lại tấm, không gửi");
  await sleep(400);
  await nhanChuot({ x: 195, y: 60 });
  await sleep(500);
  await bam("Có bản mới · Xem");
  xet(await doi("Con đã sửa") && await doi("Duyệt 4 việc · tối đa 45 sao"), "xem bản mới: đủ 4 việc");
});

await kichBan("#1463 Kế hoạch: nhờ sửa trên bản cũ ⇒ 409, xem bản mới, lời nhắn đang gõ còn nguyên, việc phải chọn lại", async () => {
  let k = keHoach();
  kb["GET ke-hoach/kh1"] = () => ({ keHoach: k });
  kb["POST ke-hoach/kh1/nho-sua"] = { status: 409, body: { error: "da_sua_ban_moi", message: "Con vừa sửa kế hoạch, Ba Mẹ xem bản mới nhé", ban: 2 } };
  await di("/ke-hoach/kh1");
  await doi("Duyệt 4 việc · tối đa 45 sao");
  await bam("Nhờ con sửa");
  await doi("Việc nào cần sửa?");
  await bamChon('[role="checkbox"][aria-label^="Vẽ một bức tranh"]');
  await go("Ba Mẹ muốn con sửa gì?", "Bớt việc này nhé"); await sleep(200);
  k = KH_BAN_2;
  await bam("Gửi cho con");
  xet(await doi("Con vừa sửa kế hoạch") && guiKh("nho-sua").length === 1, "máy chủ báo bản mới ⇒ hiện tấm");
  await sleep(400);
  await bam("Xem bản mới");
  xet(await doi("Mới thêm: Đi bơi"), "về khung duyệt, thấy con đã đổi gì");
  await sleep(400);
  await bam("Nhờ con sửa");
  await doi("Việc nào cần sửa?");
  xet(await js(`document.querySelector('[aria-label="Ba Mẹ muốn con sửa gì?"]')?.value`) === "Bớt việc này nhé", "lời nhắn còn nguyên");
  xet(!(await chu()).includes("Đã chọn") && await nutTat("Gửi cho con") === true, "chưa việc nào được chọn, nút mờ");
});

await kichBan("#1463 Kế hoạch: không còn hoặc của nhà khác (404) ⇒ báo rõ, lùi về được", async () => {
  kb["GET ke-hoach/khac"] = { status: 404, body: { error: "khong_thay", message: "Không thấy kế hoạch này" } };
  await di("/ke-hoach/khac");
  xet(await doi("Không thấy kế hoạch này") && !(await chu()).includes("Nhờ con sửa"), "nói rõ, không có nút duyệt");
  await bamChon('[aria-label="Quay lại"]');
  xet(await doi(HOM_NAY_TAI), "lùi về Hôm nay");
});

ws.close();
giet();
may.close();
await sleep(500);
for (const h of [hoSo, ...hoCu]) { try { rmSync(h, { recursive: true, force: true }); } catch { /* Chrome còn giữ tệp */ } }
console.log(`\n${kq.filter((x) => x[0]).length}/${kq.length} đạt`);
thoat(sai);
