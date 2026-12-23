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
  nv("t2", "Học 1 bài tiếng Anh cùng chị", "hoc_tap", 20, { dang_cho: 1 }), nv("t3", "Lau sàn nhà", "viec_nha", 10, { toi_da_ngay: 1, hom_nay: 1, trang_thai_con: "du_hom_nay" }),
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
let kb = { ...coBan };          // "METHOD đường" → dữ liệu | { status, body } | "mat_mang"
let matMang = false;
const nhatKy = [];

// ---------------------------------------------------------------- Chrome + CDP
const hoSo = mkdtempSync(join(tmpdir(), "aiig-pha-tre-"));
const ANH_TEP = join(hoSo, "bon-rua.png");
writeFileSync(ANH_TEP, Buffer.from(PNG, "base64"));
const chrome = spawn(CHROME, ["--headless=new", "--use-mock-keychain", "--password-store=basic", `--remote-debugging-port=${CDP}`, `--user-data-dir=${hoSo}`, "--no-first-run",
  "--no-default-browser-check", "--window-size=420,900", "--lang=vi-VN", "about:blank"], { stdio: "ignore" });
let trang;
for (let i = 0; i < 60 && !trang; i++) {
  try { trang = (await (await fetch(`http://127.0.0.1:${CDP}/json/list`)).json()).find((x) => x.type === "page"); } catch { /* chờ Chrome */ }
  if (!trang) await sleep(500);
}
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
  if (tl === "mat_mang") return goi("Fetch.failRequest", { requestId, errorReason: "InternetDisconnected" });
  const { status, data } = tl === undefined ? { status: 404, data: { error: "khong_co_duong", message: `pha-tre.mjs chưa giả ${khoa}` } }
    : tl && typeof tl === "object" && "status" in tl ? { status: tl.status, data: tl.body } : { status: 200, data: tl };
  if (tl === undefined) console.log("   (chưa giả)", khoa);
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
 *  đủ ảnh thì sang «Xem lại ảnh», chỉ «Gửi Ba Mẹ» mới gửi (`chupVaGui`). */
const chupAnh = async () => {
  await goi("Page.setInterceptFileChooserDialog", { enabled: true });
  const mo = new Promise((ok) => { khiChonTep = ok; setTimeout(() => ok(null), 5000); });
  await bamNhan("Chụp ảnh");
  const p = await mo;
  khiChonTep = null;
  if (!p) return false;
  await goi("DOM.setFileInputFiles", { files: [ANH_TEP], backendNodeId: p.backendNodeId });
  return true;
};
const chupVaGui = async () => (await chupAnh()) && (await doi("Ảnh rõ chưa con?")) && (await bam("Gửi Ba Mẹ"));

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
    M("con-nv-chi-tiet", "/tre/nv/t0", "Hôm nay đã làm 2/3 lần"),
    M("con-nv-chi-tiet (AiiRob)", "/tre/nv/t6", "Học với AiiRob"),
    M("con-nv-dang", "/tre/dang/l9?nv=t1", "Đang đọc sách 50 trang"),
    M("con-chup", "/tre/chup/l9?nv=t0", "Chụp rõ việc đã làm nhé!"),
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

await kichBan("Nhận nhiệm vụ → chụp bằng chứng (web: camera trình duyệt) → chờ duyệt, nộp ≤ 3 chạm", async () => {
  await di("/tre/nhiem-vu");
  await doi("Hôm nay làm gì nào?");
  await xet(coGoi("nhiem-vu"), "tải nhiệm vụ (kèm việc AiiRob tự chấm)");
  await bam("Rửa chén sau bữa ăn");
  await xet(await doi("Hôm nay đã làm 2/3 lần"), "chi tiết nhiệm vụ");
  await xet(await doi("+10 sao"), "số sao của việc");
  cham = 0;
  await bam("Bắt đầu rửa chén sau bữa ăn");
  await xet(await doi("Đang rửa chén sau bữa ăn"), "Bắt đầu ⇒ màn đang làm");
  await xet(coGoi("nhiem-vu/t0/bat-dau"), "Bắt đầu ⇒ máy chủ mở lượt");
  await xet(await doi("Làm xong thì chụp ảnh cho Ba Mẹ nhé!"), "đồng hồ nhiệm vụ + lời nhắc nộp");
  const tu = cham;
  await bam("Xong · chụp ảnh nộp");
  await xet(await doi("Ảnh 1/1 · Rửa chén sau bữa ăn"), "camera mở ngay trong app");
  await xet(await doi("Chụp việc đã làm, đừng chụp mặt hay giấy tờ"), "dòng nhắc an toàn trên khung chụp");
  await xet(await chupAnh(), "bấm chụp ⇒ mở camera / chọn ảnh của trình duyệt");
  await xet(await doi("Ảnh rõ chưa con?") && await doi("Chụp lại"), "chụp xong ⇒ «Xem lại ảnh», chưa gửi");
  await xet(!coGoi("luot/l9/nop"), "chưa bấm «Gửi Ba Mẹ» ⇒ chưa gửi gì");
  await bam("Gửi Ba Mẹ");
  await xet(await doi("Ba Mẹ đang xem nha!", 9000) && await doi("Chờ duyệt") && !(await chu())?.includes("⏳"), "gửi xong ⇒ chờ Ba Mẹ duyệt (icon, không emoji ⏳)");
  await xet(coGoi("luot/l9/nop", (b) => b.anh?.[0]?.mime === "image/jpeg" && b.anh[0].base64.length > 10), "ảnh JPEG đã nén gửi kèm lượt");
  await xet(cham <= 4, `nộp từ lúc bắt đầu: ${cham} chạm (≤ 4: + «Gửi Ba Mẹ» ở «Xem lại ảnh», #1158)`);
  await xet(cham - tu <= 3, `sau khi làm xong: ${cham - tu} chạm`);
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
await kichBan("#1429 Nút «Chơi bằng sao», «Chụp lại», «Gửi Ba Mẹ» đủ chữ ở 320; 360 và 390 không đổi", async () => {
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
      await doi("Ảnh 1/1 · Rửa chén sau bữa ăn");
      await sleep(800);
      await xet(await chupAnh() && await doi("Ảnh rõ chưa con?"), `${rong}: chụp ⇒ Xem lại ảnh`);
      const lai = await xetNut("Chụp lại", rong, 52, 17), gui = await xetNut("Gửi Ba Mẹ", rong, 52, 17);
      await xet(!!lai && !!gui && lai.phai <= gui.trai, `${rong}: hai nút không đè nhau`);
    }
  } finally { await khoRong(390); }
});

// #1158: «Chụp lại» bỏ ảnh vừa chụp, không gửi gì; việc trước/sau chụp 2 ảnh (Ảnh 1/2 → Ảnh 2/2 → Xem lại ảnh), ✕ bỏ từng ảnh, gửi đủ các ảnh
await kichBan("Xem lại ảnh: «Chụp lại» không gửi gì, chỉ «Gửi Ba Mẹ» mới gửi", async () => {
  await di("/tre/chup/l9?nv=t0");
  await doi("Ảnh 1/1 · Rửa chén sau bữa ăn");
  await sleep(800);
  await xet(await chupAnh() && await doi("Ảnh rõ chưa con?"), "chụp ⇒ Xem lại ảnh");
  await bam("Chụp lại");
  await xet(await doi("Ảnh 1/1 · Rửa chén sau bữa ăn"), "«Chụp lại» ⇒ về khung chụp, ảnh cũ bị bỏ");
  await xet(!coGoi("luot/l9/nop"), "«Chụp lại» không gửi gì");
  await xet(await chupVaGui(), "chụp lại rồi «Gửi Ba Mẹ»");
  await xet(await doi("Ba Mẹ đang xem nha!", 9000), "gửi xong ⇒ chờ duyệt");
  await xet(nhatKy.filter((x) => x.d === "luot/l9/nop" && !x.matMang).length === 1 && coGoi("luot/l9/nop", (b) => b.anh?.length === 1), "gửi đúng một lần, một ảnh");
});

await kichBan("Việc trước/sau: chụp 2 ảnh, ✕ bỏ ảnh, gửi đủ 2 ảnh", async () => {
  kb["GET nhiem-vu"] = { ds: [...DS_NV, nv("t7", "Lau sàn nhà", "viec_nha", 10, { mo_ta: "Lau sàn, chụp trước và sau" })] };
  kb["POST luot/l7/nop"] = { trang_thai: "cho_duyet", nghi_trung: false };
  await di("/tre/chup/l7?nv=t7");
  await xet(await doi("Ảnh 1/2 · Lau sàn nhà"), "việc trước/sau ⇒ «Ảnh 1/2»");
  await sleep(800);
  await chupAnh();
  await xet(await doi("Ảnh 2/2 · Lau sàn nhà"), "chụp ảnh 1 ⇒ «Ảnh 2/2», chưa sang xem lại");
  await xet(!(await chu()).includes("Ảnh rõ chưa con?"), "mới 1/2 ảnh ⇒ chưa xem lại");
  await chupAnh();
  await xet(await doi("Ảnh rõ chưa con?"), "chụp đủ 2 ⇒ Xem lại ảnh");
  await xet(await bamNhan("Bỏ ảnh 1") && await doi("Ảnh 1/2 · Lau sàn nhà"), "✕ bỏ ảnh 1 (ảnh trước) ⇒ về khung chụp lại đúng «Ảnh 1/2»");
  await chupAnh();
  await xet(await doi("Ảnh rõ chưa con?"), "chụp lại đủ 2 ⇒ Xem lại ảnh");
  await bam("Gửi Ba Mẹ");
  await xet(await doi("Ba Mẹ đang xem nha!", 9000), "gửi xong ⇒ chờ duyệt");
  await xet(coGoi("luot/l7/nop", (b) => b.anh?.length === 2 && b.anh.every((a) => a.mime === "image/jpeg")), "gửi đủ 2 ảnh");
});

await kichBan("Việc «bấm Xong» ⇒ nộp không cần bằng chứng", async () => {
  await di("/tre/nv/t4");
  await doi("Bấm «Xong»");
  await bam("Bắt đầu tự xếp chăn gối");
  await doi("Làm xong bấm «Xong» là được!");
  await bam("Xong · bấm Xong");
  await xet(await doi("Ba Mẹ đang xem nha!", 9000), "chờ Ba Mẹ duyệt");
  await xet(coGoi("luot/l8/nop", (b) => (b.anh == null || (Array.isArray(b.anh) && !b.anh.length)) && !b.ghiAm), "nộp không kèm ảnh / ghi âm");
});

// #1152: Ba Mẹ tick nhiều cách nộp (bang_chung_ds) ⇒ con thấy đủ các cách đã tick, cách chưa tick không hiện; gửi kèm `cach`.
// #1159: việc cũ loại «video» ⇒ màn chụp ảnh.
await kichBan("#1152 Việc nhiều cách nộp: con chọn một trong các cách Ba Mẹ tick; #1159 việc video cũ ⇒ chụp ảnh", async () => {
  kb["GET nhiem-vu"] = { ds: [...DS_NV, nv("t7", "Tưới cây", "viec_nha", 5, { bang_chung_ds: ["anh", "ghi_am"] }), nv("t8", "Nhảy dây 10 phút", "van_dong", 5, { bang_chung: "video" })] };
  await di("/tre/nhiem-vu");
  await xet(await doi("Chụp ảnh hoặc Ghi âm"), "danh sách ghi đủ các cách nộp của việc");
  await di("/tre/nv/t7");
  await xet(await doi("Ba Mẹ muốn xem — con chọn một") && await doi("Bản ghi âm") && await doi("Ảnh việc đã làm"), "chi tiết: mỗi cách một dòng");
  await di("/tre/chup/l9?nv=t7");
  await xet(await doi("Ảnh 1/1 · Tưới cây"), "mở theo cách đầu (ảnh)");
  const nut = () => js(`[...document.querySelectorAll('[role="tab"]')].map((e) => e.getAttribute("aria-label"))`);
  const ds = await nut();
  await xet(ds?.includes("Nộp bằng ảnh") && ds?.includes("Nộp bằng ghi âm") && !ds?.includes("Nộp bằng viết") && !ds?.includes("Nộp bằng xong"), `chỉ hiện cách đã tick: ${JSON.stringify(ds)}`);
  await xet(await chupVaGui(), "chụp ⇒ xem lại ⇒ «Gửi Ba Mẹ»");
  await xet(await doi("Ba Mẹ đang xem nha!", 9000), "nộp ảnh ⇒ chờ duyệt");
  await xet(coGoi("luot/l9/nop", (b) => b.cach === "anh" && b.anh?.length === 1), "gửi kèm cách đã chọn");
  await di("/tre/chup/l9?nv=t7");
  await doi("Ảnh 1/1 · Tưới cây");
  await bamNhan("Nộp bằng ghi âm");
  await xet(await doi("Bắt đầu ghi âm") || await doi("Máy này chưa ghi âm được"), "đổi sang ghi âm");
  await di("/tre/chup/l9?nv=t0");
  await doi("Ảnh 1/1 · Rửa chén sau bữa ăn");
  await xet(!(await nut())?.length, "việc một cách ⇒ không hiện nút chọn cách");
  await di("/tre/chup/l9?nv=t8");
  await xet(await doi("Ảnh 1/1 · Nhảy dây 10 phút"), "#1159: việc cũ loại video ⇒ màn chụp ảnh");
});

await kichBan("Mất mạng lúc nộp ⇒ bài vào hàng chờ trên máy, có mạng lại tự gửi", async () => {
  await di("/tre/chup/l9?nv=t0");
  await doi("Ảnh 1/1 · Rửa chén sau bữa ăn");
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
  await doi("Ảnh 1/1 · Rửa chén sau bữa ăn");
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

ws.close();
chrome.kill();
may.close();
await sleep(500);
try { rmSync(hoSo, { recursive: true, force: true }); } catch { /* Chrome còn giữ tệp */ }
console.log(`\n${kq.filter((x) => x[0]).length}/${kq.length} đạt`);
process.exit(sai ? 1 : 0);
