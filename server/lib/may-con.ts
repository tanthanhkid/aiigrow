// Đồng bộ thiết bị Con (agent) ↔ máy chủ: agent gửi trạng thái + phút dùng theo mục, nhận Policy để thực thi (FR-02, FR-01.05, BRD 6.7).
// Giờ thật luôn là giờ MÁY CHỦ (`serverTime`); agent gửi `clientTime` để máy chủ đo lệch — lệch quá `lech_gio_phut` ⇒ Policy khoá phần
// giải trí (`gioMaySai`) và báo Ba Mẹ một lần mỗi ngày. Nhãn ngày phút dùng tin theo giờ máy chủ (cách AiiControl #38: «hôm nay theo đồng hồ
// máy» quy về hôm nay thật; ngày tương lai ⇒ hôm nay; cũ hơn 35 ngày bỏ).
import { chuaCoMatKhau } from "./dang-nhap-mxh.ts";
import { one, q } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { dangKhoa, khoaDen, khoaGoc, khoaMayHieuLuc, lichCua, moTamDen, NGU_TAT, nhipToiKhoaLai, thamSo } from "./cau-hinh.ts";
import { congNgay, gioDiaPhuong } from "./gio.ts";
import { allowlistHieuLuc, dsLuat, khoaSo, laAppAiiGrow, laTrangHocTuDong, LOAI_TRU, phanLoai, phanLoaiTu } from "./luat-app.ts";
import { giaPhut, phienDang } from "./phien.ts";
import { soDu } from "./vi.ts";
import { canhBao, ghiSuKien } from "./nhat-ky.ts";
import { quyenCuaMay, type May } from "./gia-dinh.ts";
import { kemMocBaoVe } from "./bao-ve-may.ts";
import { capNhatCanhBaoQuanTri, docQuanTriTrong } from "./quan-tri-trong.ts";
// M4 agent Windows (phiên web cho khung Kid, sự kiện, bù phút offline, gỡ có mật khẩu Ba Mẹ)
import { newId, tx, type Q } from "./db.ts";
import { capNhatCanhBaoBoGo, docBoGo } from "./bo-go.ts";
import { chuanDinhDanh, dungMatKhau, sha, taoToken, TIEN_TO_FB } from "./auth.ts";
import { quyenTuVai } from "./quyen.ts";
import { chuanMuc } from "./luat-app.ts";
import { ghiDiem, khoaCon } from "./vi.ts";
import { dauNgayUtc } from "./gio.ts";
import { cheDoChanCua, cheDoCua, type CheDo, type CheDoChan } from "./chan-co-ban.ts";
import { gioiHanMay, quyHomNay, saoKepGioiHan } from "./quy-gio.ts";
import { kepCuoiLuc, phutTheoDanhSach, tinhPhutChoi, truPhutChoi, type TrangThaiSao } from "./so-sao.ts";
import { tepChoMay } from "./tep-may.ts";
import { boCaiChoMay } from "./bo-cai.ts";
import { trangCaiChoMay, type TrangCaiMay } from "./dong-y-mot-lan.ts";

/** (cũ, #265 đã bỏ) ngoại lệ đang mở — Policy luôn gửi mảng rỗng cho agent cũ. */
type NgoaiLeMo = { id: string; den: string; muc: string | null; nhom: string };

type DongBoVao = {
  status?: Record<string, unknown>;
  clientTime?: string | number;
  /** `con` (15/11, agent mới, máy chung): bé của dòng này — phút là TỔNG CỦA BÉ đó (không phải tổng máy); gửi cả lúc «Đổi người» để chốt phút bé trước. */
  usage?: { muc: string; phut: number; day?: string; /** giờ bắt đầu dùng app trong ngày (ISO, tuỳ chọn) */ dauLuc?: string; /** #433 A3: mốc CUỐI khung giờ chơi của phần phút tăng (ISO, tuỳ chọn) — báo trễ không bị coi là trùng */ cuoiLuc?: string; con?: string }[];
  /** 15/11: phút «Tính phút» dùng lúc máy đang mở bằng mã offline / mã mở máy kể từ lần đồng bộ trước ⇒ không trừ sao (agent mới gửi). */
  phutBoiMa?: number;
  /** 15/11 (agent Windows ≥ 0.2.19, máy chung): phút mở bằng mã THEO BÉ — có thì thay `phutBoiMa` (không trừ sao đúng bé dù đã «Đổi người»). */
  boiMaCon?: { con?: string; phut?: number }[];
  conDangDung?: string | null;               // máy dùng chung: Con đang dùng (chọn tên — không còn PIN)
};

const NGAY = /^\d{4}-\d{2}-\d{2}$/;
/** #433 A11: lượt đồng bộ trong chừng này phút đầu ngày mới vẫn trừ sao phút HÔM QUA vừa báo thêm (phút cuối ngày chưa kịp gửi trước 0h). */
const TRE_SAU_NUA_DEM_PHUT = 30;

function ngayGhi(day: string | undefined, nay: string, tz: string, gioMay: Date | null): string | null {
  if (!day || !NGAY.test(day)) return nay;
  if (gioMay && day === gioDiaPhuong(gioMay, tz).ngay) return nay;
  if (day > nay) return nay;
  if (day < congNgay(nay, -35)) return null;
  return day;
}

/** Đồng bộ một lần. → Policy cho agent. */
export async function dongBo(may: May, b: DongBoVao, now = new Date()) {
  const con = may.child_id ?? (b.conDangDung && (await one(`select 1 from children where id = $1 and family_id = $2`, [b.conDangDung, may.family_id])) ? b.conDangDung : null);
  const f = (await one<{ tz: string; cau_hinh: Record<string, unknown> }>(`select tz, cau_hinh from families where id = $1`, [may.family_id]))!;
  const c = con ? await one<{ ten: string; cau_hinh: Record<string, unknown>; lich: Record<string, unknown>; nhom: string }>(
    `select ten, cau_hinh, lich, nhom from children where id = $1`, [con]) : undefined;
  const ts = thamSo(f.cau_hinh, c?.cau_hinh);
  const gm = b.clientTime !== undefined && Number.isFinite(new Date(b.clientTime as string).getTime()) ? new Date(b.clientTime as string) : null;
  const lechGiay = gm ? Math.round((gm.getTime() - now.getTime()) / 1000) : null;
  const gioMaySai = lechGiay !== null && Math.abs(lechGiay) > ts.lech_gio_phut * 60;
  const nay = gioDiaPhuong(now, f.tz).ngay;
  // 15/11 (#264): phút app «Tính phút» (giai_tri) HÔM NAY máy vừa báo thêm so với lần trước ⇒ trừ sao 1:1 cho đúng bé (so-sao.ts › truPhutChoi).
  // Ngày cũ (máy gửi bù) chỉ ghi báo cáo, không trừ sao. Máy chung: dòng có `con` (agent mới, cả lúc «Đổi người» chốt phút bé trước) ⇒ ghi
  // thẳng cho bé đó (TỔNG của bé); dòng không `con` (agent cũ) ⇒ bé đang dùng, phần = tổng máy − các bé khác, và phút trừ kẹp ≤ thời gian
  // bé này đã đăng nhập máy (không đổ phút bé trước sang bé sau). `phutBoiMa` = phút dùng lúc máy mở bằng mã ⇒ không trừ.
  const usage = (b.usage ?? []).slice(0, 300);
  const noi = usage.some((u) => u?.con) ? new Set([...(may.child_id ? [may.child_id] : []),
    ...(await q<{ child_id: string }>(`select child_id from device_children where device_id = $1`, [may.id])).map((x) => x.child_id)]) : new Set<string>();
  const ngays = [...new Set(usage.map((u) => ngayGhi(u?.day, nay, f.tz, gm)).filter((x): x is string => !!x))];
  const cuDs = ngays.length ? await q<{ child_id: string; ngay: string; muc: string; phut: number }>(
    `select child_id, ngay, muc, phut from usage where device_id = $1 and ngay = any($2::text[])`, [may.id, ngays]) : [];
  const cuMap = new Map<string, number>();
  const khoa = (c: string, n: string, mu: string) => `${c}|${n}|${mu}`;
  for (const r of cuDs) cuMap.set(khoa(r.child_id, r.ngay, r.muc), Number(r.phut));
  // #433 A11: phút của HÔM QUA báo trễ ngay sau 0h (lượt đồng bộ đầu ngày mới chốt phút cuối ngày cũ) vẫn trừ sao, ghi vào cuối hôm qua.
  // Ngoài cửa sổ này dòng ngày cũ = máy gửi bù sau mất mạng ⇒ chỉ ghi báo cáo như trước (phút chơi offline đã đi đường phien/bu).
  const homQua = congNgay(nay, -1);
  const dauNay = dauNgayUtc(nay, f.tz);
  const nhanTre = now.getTime() - dauNay.getTime() <= TRE_SAU_NUA_DEM_PHUT * 60_000;
  // #433 A4: phút trừ theo TỪNG app (theoMuc) — một lượt nhiều app không còn gán hết cho app tăng nhiều nhất («đã dùng gì», sổ sao)
  const truTheoBe = new Map<string, { be: string; ngay: string; phut: number; muc: string | null; max: number; cu: boolean; theoMuc: Map<string, number>; den: Date | null | undefined }>();
  // luật đọc MỘT lần (dsLuat — taoPolicy dùng lại từ bộ nhớ đệm yêu cầu) rồi phân loại từng app trong bộ nhớ; usage ghi MỘT câu unnest sau vòng lặp
  const luatCa = usage.length ? await dsLuat(may.family_id) : [];
  const ghiUsage = new Map<string, { be: string; ngay: string; muc: string; loai: string; phut: number; dauLuc: Date | null }>();
  for (const u of usage) {
    const ngay = ngayGhi(u?.day, nay, f.tz, gm);
    if (!ngay || !u?.muc || !Number.isFinite(u.phut)) continue;
    // #418 / #780: app của CHÍNH AiiGrow (khay aiigrow.tray.exe, khay cũ «aiigrow.tray.exe.cu-…», app Con, vn.aiilab.aiigrow…) — bỏ hẳn:
    // không ghi usage, không «đã dùng», không «app mới», không trừ sao (máy cài bản cũ còn dòng khay trong phut-da-dem.json vẫn gửi lên).
    if (laAppAiiGrow(u.muc)) continue;
    const be = u.con && noi.has(String(u.con)) ? String(u.con) : con;
    if (!be) continue;
    // Mac báo bundle id giữ chữ hoa (com.roblox.RobloxPlayer) mà luật luôn chữ thường (luat-app.ts › chuanMuc) ⇒ hạ chữ thường để «Chưa xếp» khớp luật
    const muc = (may.platform === "mac" ? String(u.muc).toLowerCase() : String(u.muc)).slice(0, 200);
    const pl = { loai: phanLoaiTu(luatCa, be, muc) };
    const tong = Math.max(0, Math.min(1440, Math.round(u.phut)));
    // agent cũ gửi TỔNG phút của MÁY theo app (không phân bé) ⇒ phần của bé = tổng − phần các bé khác đã ghi trên máy (L13/S4)
    let khac = 0;
    if (!u.con) for (const r of cuDs) if (r.ngay === ngay && r.muc === muc && r.child_id !== be) khac += Number(r.phut);
    const phan = Math.max(0, tong - khac);
    const cu = cuMap.get(khoa(be, ngay, muc)) ?? 0;
    // dau_luc (giờ con bắt đầu dùng app trong ngày — «đã dùng gì»): agent gửi `dauLuc` thì lấy; không thì giờ đồng bộ đầu tiên của HÔM NAY
    // (dòng ngày cũ gửi bù khi máy offline ⇒ null, không đoán). Gửi lại nhiều lần ⇒ giữ giờ SỚM nhất.
    const dl = u?.dauLuc ? new Date(String(u.dauLuc)) : null;
    const dauLuc = dl && Number.isFinite(dl.getTime()) && dl.getTime() <= now.getTime() + 300_000 ? dl : ngay === nay ? now : null;
    if (pl.loai === "giai_tri" && (ngay === nay || (ngay === homQua && nhanTre)) && phan > cu) {
      const kx = `${be}|${ngay}`;
      const x = truTheoBe.get(kx) ?? { be, ngay, phut: 0, muc: null, max: 0, cu: false, theoMuc: new Map<string, number>(), den: null };
      const them = phan - cu;
      // #433 A3: mốc cuối khung = muộn nhất trong các dòng; chỉ cần MỘT dòng thiếu mốc (agent cũ) ⇒ cả lượt của bé theo hành vi cũ
      const den = kepCuoiLuc(u.cuoiLuc, now);
      x.den = x.den === undefined || !den ? undefined : x.den === null || den > x.den ? den : x.den;
      x.phut += them;
      x.theoMuc.set(muc, (x.theoMuc.get(muc) ?? 0) + them);
      if (them > x.max) { x.max = them; x.muc = muc; }
      if (!u.con) x.cu = true;
      truTheoBe.set(kx, x);
    }
    // cùng (bé, ngày, mục) hai dòng trong một lượt ⇒ gộp như hai lần upsert nối tiếp (phút lớn hơn, giờ sớm hơn, loại của dòng sau)
    const gk = khoa(be, ngay, muc), g0 = ghiUsage.get(gk);
    ghiUsage.set(gk, { be, ngay, muc, loai: pl.loai, phut: Math.max(g0?.phut ?? 0, phan),
      dauLuc: g0?.dauLuc && dauLuc ? (g0.dauLuc < dauLuc ? g0.dauLuc : dauLuc) : g0?.dauLuc ?? dauLuc });
    cuMap.set(khoa(be, ngay, muc), Math.max(cu, phan));
  }
  if (ghiUsage.size) {
    const ds = [...ghiUsage.values()];
    await q(`insert into usage(device_id, child_id, ngay, muc, loai, phut, dau_luc)
             select $1, x.child_id, x.ngay, x.muc, x.loai, x.phut, x.dau_luc::timestamptz
             from unnest($2::text[], $3::text[], $4::text[], $5::text[], $6::int[], $7::text[]) as x(child_id, ngay, muc, loai, phut, dau_luc)
             on conflict (device_id, child_id, ngay, muc) do update set phut = greatest(usage.phut, excluded.phut), loai = excluded.loai,
               dau_luc = least(coalesce(usage.dau_luc, excluded.dau_luc), coalesce(excluded.dau_luc, usage.dau_luc))`,
      [may.id, ds.map((x) => x.be), ds.map((x) => x.ngay), ds.map((x) => x.muc), ds.map((x) => x.loai), ds.map((x) => x.phut), ds.map((x) => x.dauLuc ? x.dauLuc.toISOString() : null)]);
  }
  let boiMa = Math.max(0, Number(b.phutBoiMa) || 0);
  const boiMaBe = new Map<string, number>();
  if (Array.isArray(b.boiMaCon)) for (const x of b.boiMaCon.slice(0, 50)) {
    const be = x?.con ? String(x.con) : con;
    const n = Math.max(0, Math.min(1440, Number(x?.phut) || 0));
    if (be && n > 0) boiMaBe.set(be, (boiMaBe.get(be) ?? 0) + n);
  }
  // phút mở bằng mã trừ vào ngày hôm nay trước, còn dư mới trừ vào phần hôm qua báo trễ
  for (const x of [...truTheoBe.values()].sort((a, b2) => (a.ngay === nay ? 0 : 1) - (b2.ngay === nay ? 0 : 1))) {
    const be = x.be;
    let phut = x.phut;
    const boi = Array.isArray(b.boiMaCon) ? (boiMaBe.get(be) ?? 0) : be === con ? boiMa : 0;
    const dungBoi = Math.min(phut, boi);
    phut -= dungBoi;
    if (Array.isArray(b.boiMaCon)) boiMaBe.set(be, boi - dungBoi);
    else if (be === con) boiMa = boi - dungBoi;
    // máy chung + dòng agent cũ: không quá thời gian bé này đã đăng nhập máy
    if (x.cu && !may.child_id && may.dang_nhap_luc && may.con_dang_dung === be)
      phut = Math.min(phut, Math.max(0, (now.getTime() - new Date(may.dang_nhap_luc).getTime()) / 60000));
    if (phut <= 0) continue;
    // lỗi trừ sao không làm hỏng cả lượt đồng bộ (agent vẫn cần Policy) — phút đã ghi usage, lần sau không tính lại
    const luc = x.ngay === nay ? now : new Date(dauNay.getTime() - 1);   // phần hôm qua: ghi ở giây cuối hôm qua (sổ + «đã dùng gì» đúng ngày)
    try { await truPhutChoi(be, phut, luc, { may: may.id, kenh: `db:${may.id}`, muc: x.muc, tz: f.tz, theoMuc: x.theoMuc, den: x.ngay === nay && x.den && x.den >= dauNay ? x.den : undefined }); } catch (e) { console.error("dong-bo: trừ sao phút chơi lỗi", e); }
  }
  // #861: lưu danh sách đã chuẩn hoá (agent gửi bao nhiêu cũng chỉ giữ ≤ 20 tên); không có trường ⇒ giữ giá trị cũ
  // (Windows; giá trị không phải mảng ⇒ coi như không gửi). quanTriTrongTu = lúc máy bắt đầu báo trống («Cần Ba Mẹ để ý» xếp theo mốc này).
  const { quanTriTrong: qttVao, boGo: boGoVao, ...stVao } = b.status ?? {};
  const qtt = may.platform === "windows" ? docQuanTriTrong(qttVao) : null;
  const qttCu = docQuanTriTrong(may.status?.quanTriTrong) ?? [];
  // #1413: agent gửi đủ quyền mà không có hai cờ này = bản cũ ⇒ không giữ cờ của bản mới trước đó (nhịp rút gọn không có `quyen` thì giữ)
  const boCo = stVao.quyen ? { choCon: undefined, khayChuaRo: undefined } : {};
  const status: Record<string, unknown> = { ...(may.status ?? {}), ...boCo, ...stVao, lechGiay: gioMaySai ? lechGiay : null };
  // #1406: bộ gõ tiếng Việt trong tài khoản con; không gửi / giá trị lạ ⇒ giữ giá trị cũ
  const boGo = may.platform === "windows" ? docBoGo(boGoVao) : null;
  if (boGo) status.boGo = boGo;
  // mốc giữ nguyên khi danh sách chỉ bớt đi; có tài khoản MỚI ⇒ mốc mới
  if (qtt) Object.assign(status, { quanTriTrong: qtt,
    quanTriTrongTu: !qtt.length ? null : qtt.every((x) => qttCu.includes(x)) ? may.status?.quanTriTrongTu ?? now.toISOString() : now.toISOString() });
  // #1413: mốc bắt đầu thiếu từng quyền bảo vệ + mốc chờ con đăng nhập lần đầu
  const luu = kemMocBaoVe(may.status, status, (st) => quyenCuaMay({ status: st }), may.last_seen, now);
  await q(`update devices set last_seen = $2, status = $3::text::jsonb where id = $1`, [may.id, now, JSON.stringify(luu)]);
  if (gioMaySai) {
    const moi = await canhBao(may.family_id, "lech_gio", "chu_y", `Có dấu hiệu đổi giờ hệ thống trên ${may.name}${c ? ` của ${c.ten}` : ""}`,
      { con, may: may.id, khoa: `lech_gio:${nay}:${may.id}`, chiTiet: { lechGiay } });
    if (moi) await ghiSuKien(may.family_id, "lech_gio", { lech_giay: lechGiay }, { con, may: may.id });
  }
  // #861: tài khoản quản trị chưa có mật khẩu (agent Windows báo) ⇒ cảnh báo Ba Mẹ / tự hết khi báo rỗng. Lỗi không làm hỏng lượt đồng bộ.
  // danh sách không đổi ⇒ không ghi gì (đường nóng: agent đồng bộ mỗi phút, thường gửi [])
  if (qtt && JSON.stringify(qtt) !== JSON.stringify(qttCu)) try { await capNhatCanhBaoQuanTri(may, qtt); } catch (e) { console.error("dong-bo: cảnh báo quản trị trống lỗi", e); }
  // "loi" gọi cả khi không đổi: cảnh báo có khoá nên không lặp, mà lượt trước ghi lỗi / máy chủ bản cũ đã lưu "loi" thì vẫn có cảnh báo
  if (boGo && (boGo === "loi" || boGo !== docBoGo(may.status?.boGo))) try { await capNhatCanhBaoBoGo(may, boGo); } catch (e) { console.error("dong-bo: cảnh báo bộ gõ lỗi", e); }
  return taoPolicy(may, con, { gioMaySai }, now);
}

export type Policy = {
  serverTime: string; nextCheckSec: number; gioMaySai: boolean; con: { id: string; ten: string; nhom: string } | null;
  canChonCon: boolean; allowlistHeThong: string[];
  /** danh sách trắng của Con: giai_tri = nhóm «Tính phút», hoc = «Không tính phút» (không còn «chan» — #262) */
  /** `kieu`: chỉ có ở luật «chan» trang .edu (#1394) — tên miền như «app.school.edu» giống dạng bundle nhưng là web. */
  luat: { muc: string; loai: "hoc" | "giai_tri" | "chan"; nhom: string | null; giaPhanNghin: number | null; kieu?: "web" }[];
  lich: ReturnType<typeof lichCua>; khoaNgay: boolean; soDu: number;
  /** đang mở tạm (yeu-cau.ts › dongY): khoá trở lại lúc này (ISO); hạn khoá hiện tại — agent đồng bộ đúng các mốc đó */ khoaLaiLuc?: string | null; khoaHetLuc?: string | null;
  /** `may`: máy mở phiên (iPhone/iPad chỉ gỡ khiên cho phiên mở trên chính nó — agent-ios KeHoach). */
  phien: { id: string; muc: string; conPhut: number; may?: string | null } | null;
  // M4 agent Windows — chỉ thêm: múi giờ gia đình (agent tự xét khung giờ / giờ ngủ khi mất mạng), ngưỡng lệch giờ, phiên tối đa.
  tz: string; lechGioPhut: number; phienToiDa: number;
  /** Web: true = «chỉ cho phép» (chặn mọi trang trừ trang trong danh sách) — «Theo danh sách»; false = «mở» — «Mở hết» (#262). */
  webChiChoPhep?: boolean;
  /** #262: chế độ của Con — theo_danh_sach (mặc định) | mo_het. Máy dùng chung chưa chọn Con ⇒ theo_danh_sach. */
  cheDo?: CheDo;
  /** (cũ) cùng chế độ, giá trị trước 15/11 — chi_app_duoc_phep (= theo_danh_sach) | mo_het. Agent cũ đọc trường này. */
  cheDoChan?: CheDoChan;
  /** Luôn [] — lưới web cấm cứng đã bỏ (#258/#262), giữ trường cho agent cũ. */
  webLuonChan?: string[];
  /** #1018: tệp HTML trên máy Ba Mẹ đã cho mở (lib/tep-may.ts) — đi ra `windows.web.tep`. Máy chung chưa chọn Con ⇒ []. */
  tepChoPhep?: { url: string; sha256: string }[];
  /** #1482: tệp .exe Ba Mẹ đã đồng ý, theo băm (lib/bo-cai.ts) — đi ra `windows.boCai`. */
  boCai?: { ten: string; sha256: string }[];
  /** #1506: trang Ba Mẹ đã cho cài app (lib/dong-y-mot-lan.ts) — đi ra `windows.trangCai` + `windows.web.tai`. */
  trangCai?: TrangCaiMay[];
  /** Thiết kế 05/11 (lib/quy-gio.ts): QUỸ phút chơi hôm nay — mọi app Giải trí dùng chung. null = máy dùng chung chưa chọn Con.
   *  conPhut = phút còn chơi được · daDung = phút Giải trí đã dùng (mọi máy) · dangHoc = giờ học (chỉ app Học) · phutToiNgu / phutToiHoc = phút tới mốc. */
  quy?: { ngayPhut: number; themPhut: number; daDung: number; conPhut: number; dangNgu: boolean; dangHoc: boolean; phutToiNgu: number;
    phutToiHoc: number | null; tyLe: { sao: 10; phut: number } } | null;
  /** (cũ) Ngoại lệ — #265 bỏ hẳn: luôn [] (agent cũ đọc mảng rỗng = không có ngoại lệ). */
  ngoaiLe?: NgoaiLeMo[];
  /** 15/11 (#263/#264, lib/so-sao.ts): sổ sao của Con — `sao` số dư Con thấy (âm khi nợ) · `no` nợ Ba Mẹ · `phutCon` sao tiêu được = phút
   *  «Tính phút» còn chơi (1 sao = 1 phút) · `hetSao` ⇒ khoá nhóm «Tính phút», hiện lối «Xin Ba Mẹ cho vay sao». null = máy dùng chung chưa chọn Con. */
  sao?: (TrangThaiSao & { cau: { soDu: string; phut: string; no: string | null }; saoTieuDuoc?: number; phutChoiHomNay?: number;
    /** #810: từng mục đã trừ sao hôm nay (sổ, mọi máy) — tổng = phutChoiHomNay */ appHomNay?: { muc: string; ten: string; sao: number }[] }) | null;
  /** #302 (lib/gioi-han-choi.ts): giới hạn ngày + mỗi lượt. `lyDoKhoa` het_gio_ngay | dang_nghi ⇒ khoá nhóm «Tính phút» (màn khoá dùng `cau`:
   *  «Nghỉ một chút · chơi tiếp lúc HH:MM» / «Hôm nay đã chơi đủ N phút — mai chơi tiếp nhé»); `nghiDen` ISO — agent tự mở lại đúng giờ.
   *  Agent cũ không đọc khối này vẫn khoá đúng: `sao.phutCon` / `sao.hetSao` / `quy.conPhut` đã kẹp theo giới hạn. null = máy chung chưa chọn Con. */
  gioiHan?: { apDung: boolean; ngayPhut: number | null; daChoi: number; conNgay: number | null; luotPhut: number | null; luotDaChoi: number;
    conLuot: number | null; dangNghi: boolean; nghiDen: string | null; nghiDenGio: string | null; hetNgay: boolean;
    lyDoKhoa: "het_gio_ngay" | "dang_nghi" | null; phutToiDa: number | null; cau: string | null } | null;
};

export async function taoPolicy(may: May, con: string | null, o: { gioMaySai: boolean }, now = new Date()): Promise<Policy> {
  const f = (await one<{ cau_hinh: Record<string, unknown>; tz: string }>(`select cau_hinh, tz from families where id = $1`, [may.family_id]))!;
  // #1018: children.co_tep (Con có tệp HTML trên máy đã cho) — câu đọc theo id vẫn trúng bộ đệm `select * from children` (db.ts); chỉ Con có tệp
  // mới đọc thêm tep_cho_phep ⇒ dong-bo / nhip của Con không có tệp không thêm vòng SQL (#557 dem-cau-sql)
  const c = con ? await one<{ id: string; ten: string; nhom: string; cau_hinh: Record<string, unknown>; lich: Record<string, unknown>; che_do_chan: string | null;
    co_tep: boolean | null; co_trang_cai: boolean | null }>(`select id, ten, nhom, cau_hinh, lich, che_do_chan, co_tep, co_trang_cai from children where id = $1`, [con]) : undefined;
  const ts = thamSo(f.cau_hinh, c?.cau_hinh);
  const cheDo = cheDoCua(c?.che_do_chan), cheDoChan = cheDoChanCua(cheDo);
  // danh sách trắng của Con (#262): chỉ «Tính phút» (giai_tri) / «Không tính phút» (hoc); không còn lưới web cấm cứng
  const luat = c ? (await dsLuat(may.family_id)).filter((l) => (!l.child_id || l.child_id === c.id)) : [];
  // luật riêng của Con đè luật gia đình cùng mục — «loai_tru» (Ba Mẹ bỏ mục cả nhà khỏi danh sách của Con này) đè rồi bỏ ra
  const theoMuc = new Map<string, (typeof luat)[number]>();
  for (const l of luat.sort((a, b) => (a.child_id ? 1 : 0) - (b.child_id ? 1 : 0))) theoMuc.set(l.muc, l);
  const boTrangHoc = [...theoMuc.values()].filter((l) => l.loai === LOAI_TRU && laTrangHocTuDong(l.muc)).map((l) => l.muc);
  for (const [k, l] of theoMuc) if (l.loai !== "hoc" && l.loai !== "giai_tri") theoMuc.delete(k);
  // #1394: trang .edu Ba Mẹ đã bỏ khỏi danh sách (loai_tru) mà mục «edu» / «edu.vn» (cha của nó) vẫn mở ⇒ máy Con so đuôi tên miền sẽ mở nó ⇒ gửi
  // «chan» cho đúng trang đó (cụ thể hơn mục cha). Chỉ ở «Theo danh sách» — «Mở hết» (apMoHet) chỉ giữ «hoc».
  const chanTrongMucHoc = boTrangHoc.filter((m) => khoaSo(m).slice(1).some((k) => theoMuc.has(k)));
  const ph = c ? await phienDang(c.id) : undefined;
  const qy = c ? await quyHomNay(c.id, now) : null;
  // khoá riêng máy (lib/khoa-may.ts) — Ba Mẹ đang dùng máy bằng mã (pin-be.ts › baMeMoMay) thì máy mở cho Ba Mẹ như mọi khoá khác
  const mayKhoa = khoaMayHieuLuc(may, now), conKhoa = dangKhoa(c?.cau_hinh, now);
  // cả hai cùng khoá ⇒ hạn = hạn MUỘN hơn (một bên không hạn ⇒ không hạn); chỉ máy khoá ⇒ hạn của máy, không «mở tạm» của Con
  const denMay = mayKhoa ? khoaDen(may.khoa_may, now) : null, denCon = khoaDen(c?.cau_hinh, now);
  // Con khoá GỐC (kể cả đang mở tạm — khoá Con trở lại lúc mở tạm hết) cũng tính: agent offline không được mở máy ở hạn máy khi khoá Con còn
  const conGoc = khoaGoc(c?.cau_hinh, now);
  const khoaHetLuc = !mayKhoa ? denCon : !conGoc ? denMay : denMay && denCon ? (Date.parse(denMay) > Date.parse(denCon) ? denMay : denCon) : null;
  return apMoHet({
    serverTime: now.toISOString(), nextCheckSec: nhipToiKhoaLai(ph ? 30 : 120, [moTamDen(c?.cau_hinh, now), khoaDen(c?.cau_hinh, now), khoaDen(may.khoa_may, now), qy?.gioiHan.nghiDen], now), gioMaySai: o.gioMaySai,
    con: c ? { id: c.id, ten: c.ten, nhom: c.nhom } : null, canChonCon: !c && may.dung_chung,
    allowlistHeThong: allowlistHieuLuc(),
    luat: [...[...theoMuc.values()].map((l) => ({ muc: l.muc, loai: l.loai as "hoc" | "giai_tri", nhom: l.loai === "giai_tri" ? l.nhom : null,
      giaPhanNghin: l.loai === "giai_tri" ? giaPhut(ts, l.nhom) : null })), ...chanTrongMucHoc.map((muc) => ({ muc, loai: "chan" as const, nhom: null, giaPhanNghin: null, kieu: "web" as const }))],
    // 14/11 «Khoá riêng máy này»: khoá của MÁY gộp vào cùng trường khoaNgay (agent mọi OS đã đọc) — khoá của Con thắng (giữ mở tạm / hạn của Con)
    lich: lichCua(c?.lich as never), khoaNgay: conKhoa || mayKhoa,
    khoaLaiLuc: mayKhoa ? null : moTamDen(c?.cau_hinh, now), khoaHetLuc,
    soDu: qy ? qy.soSao.phutCon : 0,          // = sao tiêu được (≥ 0, #745) — trùng `soDu(con)` khi sổ không lệch, lấy từ quyHomNay khỏi thêm một câu `points`
    phien: ph ? { id: ph.id, muc: ph.muc, conPhut: Math.max(0, Math.ceil(ph.toi_da_phut - ph.phut_dung)), may: ph.device_id } : null,
    tz: f.tz, lechGioPhut: ts.lech_gio_phut, phienToiDa: ts.phien_toi_da,
    // #262: web theo chế độ — «Theo danh sách» chỉ mở trang trong danh sách; «Mở hết» mở mọi trang
    webChiChoPhep: cheDo === "theo_danh_sach",
    cheDo, cheDoChan, webLuonChan: [],
    tepChoPhep: c?.co_tep ? await tepChoMay(c.id) : [],
    boCai: boCaiChoMay([...theoMuc.values()]),
    trangCai: c?.co_trang_cai ? await trangCaiChoMay(c.id, now) : [],
    // 15/11: quỹ ngày bỏ — conPhut = sao tiêu được; ngayPhut 0 + themPhut (= conPhut + daDung) để agent cũ tính «còn» đúng bằng số sao
    quy: qy && { ngayPhut: qy.quyNgayPhut, themPhut: qy.themPhut, daDung: qy.daDung, conPhut: qy.conPhut, dangNgu: qy.dangNgu, dangHoc: qy.dangHoc,
      phutToiNgu: qy.phutToiNgu, phutToiHoc: qy.phutToiHoc, tyLe: qy.tyLe },
    ngoaiLe: [],
    // #810: + appHomNay — từng mục đã trừ sao hôm nay theo sổ (khay Windows hiện đúng danh sách web Ba Mẹ thấy). Chưa trừ gì ⇒ [] (khỏi đọc sổ thêm)
    sao: qy ? { ...saoKepGioiHan(qy), appHomNay: c && qy.phutTruHomNay > 0
      ? await (await import("./phut-dung.ts")).appTheoSo(c.id, qy.ngay, dauNgayUtc(qy.ngay, f.tz), luat.filter((l) => l.ten)) : [] } : null,
    gioiHan: qy ? gioiHanMay(qy.gioiHan) : null,
  });
}

/** «Mở hết» (#258/#262): máy Con dùng như bình thường — mọi máy (Windows, Mac, Android, iOS) nhận chính sách không giới hạn: không quỹ, không
 *  giờ ngủ / giờ học (đã bỏ hẳn); mục «Tính phút» bỏ khỏi luật ⇒ thành «chưa xếp» = mở (chuaXep cho_phep), không trừ sao (so-sao.ts › laMoHetCon).
 *  Danh sách vẫn nằm trong CSDL («tạm nghỉ») ⇒ về «Theo danh sách» là dùng tiếp. CHỈ còn «Khoá ngay» / khoá máy. Thời gian dùng vẫn ghi để báo cáo. */
function apMoHet(p: Policy): Policy {
  if (!laMoHet(p)) return p;
  return { ...p, luat: p.luat.filter((l) => l.loai === "hoc"), lich: { ...p.lich, ngu: NGU_TAT, hoc: null }, quy: null, webLuonChan: [] };
}

/** Con đang ở «Mở hết» (máy dùng chung chưa chọn Con ⇒ không). */
export const laMoHet = (p: Pick<Policy, "cheDoChan" | "con">) => p.cheDoChan === "mo_het" && !!p.con;

/** Ba Mẹ «Khoá ngay» / «Mở lại» (FR-02.04) — có hiệu lực ở lần đồng bộ / nhịp kế tiếp của mọi thiết bị của Con. */
/** `hoanTac`: Hoàn tác «Mở lại máy» ⇒ bật lại cờ khoá, giữ nguyên hạn khoá + mốc mở tạm ĐANG LƯU trên máy chủ (Mở lại chỉ bỏ cờ, không xoá chúng;
 *  không có cờ thì khoaGoc false nên chúng vô hiệu). Không dựa dữ liệu màn của Ba Mẹ — người khác có thể vừa đổi. Hạn đã qua ⇒ khoá lại cũng tự hết. */
export async function khoaNgay(fam: string, con: string, khoa: boolean, nguoi: string, hanVao: Date | "sang" | null = null, now = new Date(), hoanTac = false) {
  // Hoàn tác không cần giờ: máy chủ dùng hạn đang lưu
  const den = khoa && !hoanTac && hanVao !== null
    ? hanKhoa(hanVao === "sang" ? (await one<{ tz: string }>(`select tz from families where id = $1`, [fam]))?.tz ?? "Asia/Ho_Chi_Minh" : "", hanVao, now) : null;
  // khoá mới thay hạn và xoá phần «mở tạm» của lần duyệt thêm giờ trước (yeu-cau.ts › dongY)
  const r = await q(`update children set cau_hinh = case when not $3 then cau_hinh - 'khoa_ngay'
                       when $5 then cau_hinh || '{"khoa_ngay": true}'::jsonb
                       else (cau_hinh - 'khoa_den' - 'khoa_mo_tam_den') || jsonb_strip_nulls(jsonb_build_object('khoa_ngay', true, 'khoa_den', $4::text)) end
                     where id = $1 and family_id = $2 returning id, cau_hinh as c`, [con, fam, khoa, den?.toISOString() ?? null, khoa && hoanTac]);
  if (!r.length) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
  // Hoàn tác: ghi đúng khoá đã khôi phục; hạn đã qua thì không có gì để khoá lại ⇒ không ghi «Khoá máy» giả
  const c = (r[0] as { c: Record<string, unknown> }).c;
  if (khoa && hoanTac && !khoaGoc(c, now)) return;
  const hd = khoa && hoanTac ? khoaDen(c, now) : den?.toISOString() ?? null;
  await ghiSuKien(fam, khoa ? "khoa_ngay" : "mo_lai", { ...(hd ? { den: hd } : {}), ...(khoa && hoanTac ? { hoanTac: true } : {}) }, { con, nguoi });
}

/** Hạn «Khoá ngay» (Con — khoaNgay, hoặc riêng máy — khoa-may.ts): "sang" = 6:30 sáng mai giờ gia đình `tz` · Date phải hợp lệ và sau bây giờ · null = không hạn. */
export function hanKhoa(tz: string, hanVao: Date | "sang" | null, now = new Date()): Date | null {
  if (hanVao === "sang") return sangMaiCua(tz || "Asia/Ho_Chi_Minh", now);
  if (!(hanVao instanceof Date)) return null;
  if (Number.isNaN(hanVao.getTime())) throw new LoiNghiepVu("sai_gio", "Giờ mở lại không hợp lệ", 400);
  if (!(hanVao.getTime() > now.getTime())) throw new LoiNghiepVu("sai_gio", "Giờ mở lại phải ở sau bây giờ", 400);
  return hanVao;
}

/** «Sáng mai» = 6:30 (thiết kế 14/11 bm-hang-ngay «Khoá máy <Con>?» — trước 14/11 là 7:00). Phút trong ngày theo giờ gia đình. */
export const SANG_MAI_PHUT = 6 * 60 + 30;

/** «Tới sáng mai»: 6:30 kế tiếp theo múi giờ GIA ĐÌNH (không theo giờ máy Ba Mẹ — Ba Mẹ đi nước ngoài vẫn đúng giờ của Con). */
export function sangMaiCua(tz: string, now = new Date()) {
  const g = gioDiaPhuong(now, tz);
  const ngay = g.phut < SANG_MAI_PHUT ? g.ngay : congNgay(g.ngay, 1);
  const t = new Date(dauNgayUtc(ngay, tz).getTime() + SANG_MAI_PHUT * 60_000);
  return new Date(t.getTime() + (SANG_MAI_PHUT - gioDiaPhuong(t, tz).phut) * 60_000);   // ngày đổi giờ mùa hè: nửa đêm + 6h30 lệch 1 giờ ⇒ chỉnh về đúng 6:30
}


// ================================================================ M4 — agent Windows (chỉ thêm; hợp đồng cũ giữ nguyên)

// ---------------------------------------------------------------- phiên web cho khung Kid (WebView2 trên máy Con)
/** Agent xin phiên Con (12 giờ) để mở màn Con web trong khung Kid — khay KHÔNG cầm token máy. */
export async function taoPhienWeb(may: May, con: string) {
  const tok = taoToken();
  await q(`insert into kid_sessions(id, child_id, device_id, expires_at) values ($1,$2,$3, now() + interval '12 hours')`, [sha(tok), con, may.id]);
  return { phienCon: tok, het: new Date(Date.now() + 12 * 3600_000).toISOString() };
}

// ---------------------------------------------------------------- sự kiện từ agent (gửi ngay hoặc gửi bù khi có mạng lại)
// Mỗi sự kiện có `ma` do agent sinh ⇒ gửi lại (hàng đợi offline) không ghi trùng. Không sự kiện nào đổi điểm / quyền.
/** Lệnh PowerShell gỡ TAY chỉ các luật AppLocker của AiiGrow (Name «AiiGrow: …») — GIỐNG HỆT
 *  agent-win SystemCleanup.LenhGoTayAppLocker (AnToan.cs). Không cần tệp nào của AiiGrow còn trên máy. */
export const LENH_GO_TAY_APPLOCKER =
  "$p=[xml](Get-AppLockerPolicy -Local -Xml -ErrorAction Stop); " +
  "@($p.AppLockerPolicy.RuleCollection.ChildNodes | ?{ $_.Name -like 'AiiGrow: *' }) | %{ [void]$_.ParentNode.RemoveChild($_) }; " +
  "$f=\"$env:TEMP\\aiigrow-applocker.xml\"; $p.Save($f); Set-AppLockerPolicy -XmlPolicy $f -ErrorAction Stop";

/** `lapPhut`: cùng máy (+ cùng bé) đã có sự kiện loại này trong N phút ⇒ chỉ ghi nhật ký, không báo lại (Con mở / đóng hộp nhiều lần). */
const SU_KIEN_MAY: Record<string, { muc: "thong_tin" | "chu_y" | "nghiem_trong" | null; cau: (ten: string) => string; lapPhut?: number }> = {
  lech_gio: { muc: "chu_y", cau: (t) => `Có dấu hiệu đổi giờ hệ thống trên ${t}` },
  thu_go: { muc: "nghiem_trong", cau: (t) => `Có người thử gỡ AiiGrow trên ${t}` },
  // 14/11 (con-ngay-thuong 24, con-cai-mac 60 — FR-01.05): Con bấm «Thoát AiiGrow…» ⇒ máy hỏi mã 6 số của Ba Mẹ; Ba Mẹ được báo ngay.
  //   Mở «Thoát AiiGrow…» nhiều lần liền ⇒ chỉ báo một lần mỗi 10 phút / máy / bé (máy cũng tự chặn lặp; đây là chốt cuối).
  con_muon_thoat: { muc: "chu_y", cau: (t) => `Con muốn tắt / gỡ AiiGrow trên ${t} — cần mã của Ba Mẹ`, lapPhut: 10 },
  dung_dich_vu: { muc: "nghiem_trong", cau: (t) => `Dịch vụ AiiGrow trên ${t} bị dừng` },
  khay_tat: { muc: null, cau: (t) => `Biểu tượng AiiGrow trên ${t} bị tắt` },
  safe_mode: { muc: "chu_y", cau: (t) => `${t} vừa khởi động ở Chế độ an toàn` },
  tai_khoan_moi: { muc: "chu_y", cau: (t) => `Có tài khoản Windows mới trên ${t}` },
  vpn: { muc: "chu_y", cau: (t) => `Phát hiện VPN / proxy lạ trên ${t}` },
  chan_app: { muc: null, cau: (t) => `Một ứng dụng bị chặn trên ${t}` },
  chan_cai_dat: { muc: null, cau: (t) => `Đã chặn một tệp cài đặt lạ trên ${t}` },
  offline: { muc: null, cau: (t) => `${t} chạy không có mạng` },
  // Mã mở offline (agent-win MoTamOffline): Con gõ mã Ba Mẹ đọc lúc máy mất mạng — gửi bù khi có mạng lại.
  mo_ma_offline: { muc: "thong_tin", cau: (t) => `${t} đã được mở bằng mã offline của Ba Mẹ` },
  // #1094/#1095: máy tính mất mạng, Ba Mẹ nhập mã ⇒ agent đăng xuất phiên Con tại máy (không mở tạm) — gửi bù khi có mạng lại.
  dang_xuat_ma_offline: { muc: "thong_tin", cau: (t) => `Ba Mẹ đã đăng xuất phiên Con trên ${t} bằng mã Ba Mẹ (lúc máy mất mạng)` },
  sai_ma_offline: { muc: "chu_y", cau: (t) => `Có người gõ sai mã mở offline nhiều lần trên ${t}` },
  // 28/10: agent 0.2.11+ tự chữa máy bản cũ để lại AppLocker Exe bật mà thiếu luật Appx (Start/Search của Windows bị chặn) — chỉ ghi nhật ký.
  da_sua_appx: { muc: null, cau: (t) => `AiiGrow đã tự sửa lỗi Start menu trên ${t}` },
  // 21/11: máy cài lại bản cũ — chính sách AppLocker rỗng mà tệp đệm System32\AppLocker còn khiến Start bị khoá; agent xoá đệm. Chỉ ghi nhật ký.
  da_don_dem_applocker: { muc: null, cau: (t) => `AiiGrow đã dọn tệp đệm AppLocker cũ trên ${t} (chữa nút Start bị khoá)` },
  // Có mạng lại ⇒ agent kết thúc lượt mở offline (mã chỉ dành cho lúc mất mạng); chỉ ghi nhật ký, không báo.
  het_ma_offline: { muc: null, cau: (t) => `${t} có mạng lại — kết thúc lượt mở bằng mã offline` },
  // 11/11: Con «Mở hết» ⇒ agent gỡ dòng chặn 0.0.0.0 / :: trong tệp hosts do phần mềm khác đặt (YouTube, TikTok… báo «Không thể truy cập»).
  // chiTiet: { soDong, tenMien: [...≤20], saoLuu } — Ba Mẹ cần biết vì có thể là chặn cố ý của IT / nhà trường.
  go_chan_hosts: { muc: "thong_tin", cau: (t) => `Đã gỡ chặn web ngoài AiiGrow (tệp hosts) trên ${t} vì Con đang ở «Mở hết»` },
  // #683 (+#727 C: cả agent-android, chiTiet.nenTang="android"): tự cập nhật lỗi (bộ cài lỗi / khôi phục bản cũ / không giao được bộ cài) — mỗi bản một lần; agent tự thử lại (1 giờ → 4 giờ → 24 giờ).
  // chiTiet: { ban, dangChay, lan, lyDo }
  cap_nhat_loi: { muc: "chu_y", cau: (t) => `AiiGrow trên ${t} chưa tự cập nhật được lên bản mới — máy vẫn chạy bản cũ, AiiGrow sẽ tự thử lại` },
  // App Ba Mẹ đã cho mà máy không xác nhận được chữ ký nên còn đóng — agent báo một lần mỗi app; con vẫn xin riêng được theo tệp. chiTiet: { app }
  app_chua_mo: { muc: "chu_y", cau: (t) => cauAppChuaMo(t, [""]) },
  // GỠ TỪ XA gặp trục trặc (agent báo trước khi máy rời gia đình) — Ba Mẹ cần thấy để biết chưa gỡ xong sạch:
  go_loi_applocker: {
    muc: "chu_y",
    cau: (t) =>
      `Chưa gỡ được luật chặn (AppLocker) khi gỡ AiiGrow trên ${t} — AiiGrow đang thử lại. ` +
      `Gỡ tay: trên máy Con mở PowerShell bằng quyền quản trị (Run as administrator) và chạy: ${LENH_GO_TAY_APPLOCKER}`,
  },
  quyen_admin_loi: { muc: "chu_y", cau: (t) => `Chưa trả lại được quyền quản trị cho tài khoản của Con khi gỡ AiiGrow trên ${t}` },
};

const cauAppChuaMo = (ten: string, app: string[]) => {
  const ro = app.filter(Boolean), con = app.length - Math.min(ro.length, 3);
  const ds = !ro.length ? (con > 1 ? `${con} app` : "Một app") : `App ${ro.slice(0, 3).join(", ")}${con ? ` và ${con} app khác` : ""}`;
  return `${ds} Ba Mẹ đã cho chưa mở được trên ${ten}: máy không xác nhận được chữ ký của app. Con mở app rồi bấm xin, Ba Mẹ xem và chỉ đồng ý khi đúng app mình đã cho. `
    + `Không chắc thì cài lại app từ trang của hãng`;
};
/** Nhiều app cùng lỗi trên một máy ⇒ một cảnh báo: còn cảnh báo chưa đọc trong 24 giờ thì ghi thêm tên app vào đó. */
async function baoAppChuaMo(may: May, con: string | null, ma: string, chiTiet: Record<string, unknown>) {
  const ten = typeof chiTiet.app === "string" && /^[^\p{Cc}<>"|/\\]{1,80}$/u.test(chiTiet.app) ? chiTiet.app : "";
  await tx(async (t) => {
    await t(`select 1 from devices where id = $1 for update`, [may.id]);
    const cu = (await t<{ id: string; chi_tiet: { ds?: string[] } }>(`select id, chi_tiet from alerts where family_id = $1 and device_id = $2 and child_id is not distinct from $3
      and loai = 'may_app_chua_mo' and not da_doc and created_at > now() - interval '24 hours' order by created_at desc limit 1`, [may.family_id, may.id, con]))[0];
    const truoc = cu?.chi_tiet.ds ?? [], ds = ten && truoc.includes(ten) ? truoc : [...truoc, ten].slice(0, 50);
    if (cu) await t(`update alerts set noi_dung = $2, chi_tiet = chi_tiet || $3::text::jsonb where id = $1`, [cu.id, cauAppChuaMo(may.name, ds), JSON.stringify({ ds })]);
    else await canhBao(may.family_id, "may_app_chua_mo", "chu_y", cauAppChuaMo(may.name, ds), { con, may: may.id, khoa: `may_app_chua_mo:${may.id}:${ma}`, chiTiet: { ...chiTiet, ds } }, t);
  });
}

type SuKienVao = { ma?: unknown; loai?: unknown; luc?: unknown; chiTiet?: unknown };

/** → số sự kiện ghi mới (bỏ qua loại lạ và `ma` đã nhận). */
export async function nhanSuKien(may: May, con: string | null, ds: SuKienVao[]) {
  let moi = 0;
  for (const e of (Array.isArray(ds) ? ds : []).slice(0, 100)) {
    const ma = String(e?.ma ?? "").slice(0, 64), loai = String(e?.loai ?? "");
    const dn = SU_KIEN_MAY[loai];
    if (!ma || !dn) continue;
    if (await one(`select 1 from events where device_id = $1 and chi_tiet->>'ma' = $2`, [may.id, ma])) continue;
    const luc = Number.isFinite(new Date(e.luc as string).getTime()) ? new Date(e.luc as string).toISOString() : null;
    let chiTiet: Record<string, unknown> = {};
    if (e.chiTiet && typeof e.chiTiet === "object" && JSON.stringify(e.chiTiet).length <= 2000) chiTiet = e.chiTiet as Record<string, unknown>;
    const lap = !!dn.lapPhut && !!(await one(`select 1 from events where device_id = $1 and loai = $2 and child_id is not distinct from $3
      and created_at > now() - make_interval(mins => $4::int)`, [may.id, `may_${loai}`, con, dn.lapPhut]));
    await ghiSuKien(may.family_id, `may_${loai}`, { ...chiTiet, ma, luc, ...(lap ? { lap: true } : {}) }, { con, may: may.id });
    if (loai === "app_chua_mo") await baoAppChuaMo(may, con, ma, { ...chiTiet, luc });
    else if (dn.muc && !lap) await canhBao(may.family_id, `may_${loai}`, dn.muc, dn.cau(may.name), { con, may: may.id, khoa: `may_${loai}:${may.id}:${ma}`, chiTiet: { ...chiTiet, luc } });
    moi++;
  }
  return moi;
}

// ---------------------------------------------------------------- bù phút chơi khi mất mạng (BRD 6.7)
// Offline, agent chỉ cho chơi tới `windows.playOfflineMinutes` (số điểm/phút đã đồng bộ — agent-windows.ts) rồi tự đóng; có mạng lại thì gửi
// `phien/bu` TRƯỚC dong-bo (nhip_cuoi còn là nhịp online cuối ⇒ đo được thời gian thật đã trôi). Máy dùng chung: Con lấy từ phiên (api-may). Máy chủ vẫn là sổ sách:
// phút bù không vượt thời gian thật đã trôi (đồng hồ máy chủ từ nhịp cuối), không vượt phút tối đa của phiên; trừ điểm không âm; `ma` một lần.
/** `boiMa` (15/11, agent mới): phần bù này dùng lúc máy mở bằng mã offline ⇒ ghi phút, không trừ sao. */
type BuVao = { ma?: unknown; id?: unknown; muc?: unknown; phut?: unknown; batDau?: unknown; ketThuc?: unknown; boiMa?: unknown };

const thuongCon = async (t: Q, con: string, ngay: string, tz: string) => {
  const cho = (await t<{ p: number }>(`select coalesce(sum(phut), 0)::int as p from grants where child_id = $1 and ngay = $2 and cua_so_den is null
    and coalesce(nguon, '') <> 'ngoai_le'`, [con, ngay]))[0].p;
  const da = (await t<{ p: number }>(`select coalesce(sum(phut_thuong), 0)::real as p from play_sessions where child_id = $1 and bat_dau >= $2`,
    [con, dauNgayUtc(ngay, tz)]))[0].p;
  return Math.max(0, cho - da);
};

type KetBu = { ma: string; phien?: string; phut: number; diemTru: number; ketThuc?: boolean; lyDo?: string; lapLai?: boolean; soDu: number };

export async function buPhien(may: May, con: string, b: BuVao, now = new Date()): Promise<KetBu> {
  const ma = String(b.ma ?? "").slice(0, 64);
  if (!ma) throw new LoiNghiepVu("thieu_ma", "Thiếu mã gửi bù");
  const phutVao = Math.max(0, Math.min(240, Number(b.phut) || 0));
  return tx(async (t) => {
    const fam = await khoaCon(t, con);
    const da = (await t<{ chi_tiet: Record<string, unknown> }>(
      `select chi_tiet from events where device_id = $1 and loai = 'bu_phien' and chi_tiet->>'ma' = $2`, [may.id, ma]))[0];
    if (da) return { ...(da.chi_tiet as Omit<KetBu, "soDu">), lapLai: true, soDu: await soDu(con, t) };
    const r = (await t<{ tz: string; fcfg: Record<string, unknown>; ccfg: Record<string, unknown> }>(
      `select f.tz, f.cau_hinh as fcfg, c.cau_hinh as ccfg from children c join families f on f.id = c.family_id where c.id = $1`, [con]))[0];
    const ts = thamSo(r.fcfg, r.ccfg);
    type P = { id: string; muc: string; trang_thai: string; gia_phan_nghin: number; toi_da_phut: number; nhip_cuoi: Date; phut_dung: number;
      phan_nghin_tru: number; diem_tru: number; phut_thuong: number };
    let p = b.id ? (await t<P>(`select * from play_sessions where id = $1 and child_id = $2 for update`, [String(b.id), con]))[0] : undefined;
    let them: number;
    if (p) {
      const troi = Math.max(0, (now.getTime() - new Date(p.nhip_cuoi).getTime()) / 60000);
      them = Math.min(phutVao, troi, Math.max(0, p.toi_da_phut - p.phut_dung));
    } else {
      // phiên mở khi offline (máy chủ chưa biết): tạo bản ghi rồi tính tiền như thường
      const muc = chuanMuc(b.muc);
      const pl = await phanLoai(fam, con, muc, t);
      if (!muc || pl.loai !== "giai_tri") {
        const kq = { ma, phut: 0, diemTru: 0, lyDo: "khong_phai_giai_tri" };
        await ghiSuKien(fam, "bu_phien", kq, { con, may: may.id }, t);
        return { ...kq, soDu: await soDu(con, t) };
      }
      const bdVao = new Date(b.batDau as string).getTime();
      them = Math.min(phutVao, ts.phien_toi_da);
      const bd = new Date(Number.isFinite(bdVao) ? Math.min(bdVao, now.getTime()) : now.getTime() - them * 60000);
      const gia = giaPhut(ts, pl.nhom);
      const id = newId();
      await t(`insert into play_sessions(id, child_id, device_id, muc, nhom, gia_phan_nghin, toi_da_phut, bat_dau, nhip_cuoi, trang_thai)
               values ($1,$2,$3,$4,$5,$6,$7,$8,$8,'ket_thuc')`, [id, con, may.id, muc, pl.nhom ?? "khac", gia, Math.max(1, Math.ceil(them)), bd]);
      p = { id, muc, trang_thai: "ket_thuc", gia_phan_nghin: gia, toi_da_phut: Math.max(1, Math.ceil(them)), nhip_cuoi: bd, phut_dung: 0,
        phan_nghin_tru: 0, diem_tru: 0, phut_thuong: 0 };
    }
    them = Math.round(them * 10) / 10;
    const ngay = gioDiaPhuong(now, r.tz).ngay;
    const dungThuong = Math.min(them, await thuongCon(t, con, ngay, r.tz));      // phút Ba Mẹ cho thêm dùng trước, không trừ điểm
    const phanNghin = p.phan_nghin_tru + Math.round((them - dungThuong) * p.gia_phan_nghin);
    const ket = b.ketThuc === true || p.trang_thai === "ket_thuc" || p.phut_dung + them >= p.toi_da_phut;
    const can = (ket ? Math.ceil(phanNghin / 1000) : Math.floor(phanNghin / 1000)) - p.diem_tru;
    const tru = Math.max(0, Math.min(can, await soDu(con, t)));
    if (tru > 0) await ghiDiem(t, con, -tru, "phien", `Chơi ${p.muc} (khi mất mạng)`, { ref: p.id });
    // 15/11: phút chơi khi mất mạng cũng trừ sao 1:1 (cùng đồng hồ với dong-bo — phần đã tính qua usage không trừ lại)
    const phutTinh = them > 0 && b.boiMa !== true ? await phutTheoDanhSach(t, con, them, now) : 0;      // #433 A10: theo từng đoạn chế độ
    const truSao = phutTinh > 0 ? (await tinhPhutChoi(t, con, phutTinh, now, { muc: p.muc, tz: r.tz, may: may.id, kenh: `ph:${p.id}` })).tru : 0;
    await t(`update play_sessions set phut_dung = phut_dung + $2, phan_nghin_tru = $3, diem_tru = diem_tru + $4, phut_thuong = phut_thuong + $5,
             nhip_cuoi = $6::timestamptz,
             -- có phút chơi bù ⇒ phiên đang chơi (hết tạm dừng); không có ⇒ giữ mốc tạm dừng cũ (không kéo dài «tạm» thêm 3 phút)
             tam_tu = case when $2::real > 0 then null else tam_tu end,
             trang_thai = case when $7::boolean then 'ket_thuc' when $2::real > 0 then 'chay' else trang_thai end,
             ly_do_ket = case when $7::boolean then coalesce(ly_do_ket, 'offline') else ly_do_ket end,
             ket_thuc = case when $7::boolean then coalesce(ket_thuc, $6::timestamptz) else ket_thuc end where id = $1`,
      [p.id, them, phanNghin, tru, dungThuong, now, ket]);
    const kq = { ma, phien: p.id, phut: them, diemTru: tru + truSao, ketThuc: ket };
    await ghiSuKien(fam, "bu_phien", kq, { con, may: may.id }, t);
    return { ...kq, soDu: await soDu(con, t) };
  });
}

/** #565 — cron hằng ngày: bộ đếm sai mật khẩu gỡ «go:<máy>» không khoá / hết khoá và lần thử cuối quá 1 ngày, hoặc của máy không còn (gỡ / thu hồi không qua đường
 *  gỡ có mật khẩu nên không xoá bộ đếm). → số dòng. */
export async function donBoDemGo(now = new Date()) {
  return (await q(`delete from pin_sai p where p.khoa like 'go:%' and ((coalesce(p.khoa_den, '-infinity') < $1 and coalesce(p.cap_nhat, '-infinity') < $1)
      or not exists (select 1 from devices d where d.id = substr(p.khoa, 4))) returning 1`, [new Date(now.getTime() - 86_400_000)])).length;
}

// ---------------------------------------------------------------- gỡ agent: cần mật khẩu tài khoản AiiGrow của Ba Mẹ (cùng gia đình)
// Bộ gỡ còn đòi quyền quản trị Windows (UAC — mật khẩu Ba Mẹ). Sai 5 lần ⇒ khoá 15 phút. Mọi lần thử sai ghi nhật ký + cảnh báo.
export async function goCoMatKhau(may: May, dinhDanh: unknown, matKhau: unknown) {
  const khoa = `go:${may.id}`;
  const s = await one<{ so_lan: number; khoa_den: Date | null }>(`select so_lan, khoa_den from pin_sai where khoa = $1`, [khoa]);
  if (s?.khoa_den && new Date(s.khoa_den) > new Date()) throw new LoiNghiepVu("tam_khoa", "Nhập sai nhiều lần — đợi 15 phút", 429);
  // Ba Mẹ tạo tài khoản bằng Facebook mang định danh fb:<id> ⇒ gõ email Facebook của mình (không có email thì gõ «facebook») cũng được —
  // chỉ chọn người TRONG gia đình của máy này, mật khẩu vẫn phải đúng (email Facebook không giữ chỗ tài khoản nào: dang-nhap-mxh.ts).
  // Nhiều người khớp (vd hai tài khoản Facebook cùng email chưa xác minh) ⇒ thử mật khẩu với từng Ba Mẹ có mật khẩu.
  const go = String(dinhDanh ?? "").trim().toLowerCase(), d = chuanDinhDanh(go) ?? "";
  const ds = await q<{ id: string; pass_hash: string | null; vai: string }>(
    `select id, pass_hash, vai from parents p where family_id = $1 and vai <> 'roi' and (dinh_danh = $2 or (dinh_danh like $3 and exists (
       select 1 from ba_me_mxh m where m.parent_id = p.id and m.nguon = 'facebook' and (m.email = $2 or ($4 and m.email is null)))))
     order by (dinh_danh = $2) desc, created_at limit 10`, [may.family_id, d, `${TIEN_TO_FB}%`, go === "facebook"]);
  const baMe = ds.filter((x) => quyenTuVai(x.vai) === "ba_me");
  // Ba Mẹ vào bằng Google / Facebook chưa đặt mật khẩu ⇒ chỉ đường đặt mật khẩu, không tính là thử gỡ sai (dang-nhap-mxh.ts)
  if (baMe.length && baMe.every((x) => !x.pass_hash)) chuaCoMatKhau(baMe[0]);
  // Người trông giúp (L6) không gỡ máy được — chỉ Ba Mẹ
  let bm: { id: string } | undefined, thu = 0;
  for (const x of baMe) if (x.pass_hash) { thu++; if (await dungMatKhau(String(matKhau ?? ""), x.pass_hash)) { bm = x; break; } }
  const dung = !!bm;
  if (!dung) {
    // mỗi mật khẩu đã thử là một lượt (gõ «facebook» khớp nhiều người không nhân số lần dò lên)
    const n = Math.max(thu, 1);
    await q(`insert into pin_sai(khoa, so_lan, cap_nhat) values ($1, $2, now()) on conflict (khoa) do update set so_lan = pin_sai.so_lan + $2,
             khoa_den = case when pin_sai.so_lan + $2 >= 5 then now() + interval '15 minutes' else null end, cap_nhat = now()`, [khoa, n]);
    await ghiSuKien(may.family_id, "may_thu_go", { ketQua: "sai_mat_khau" }, { con: may.child_id, may: may.id });
    await canhBao(may.family_id, "may_thu_go", "nghiem_trong", `Có người thử gỡ AiiGrow trên ${may.name} (sai mật khẩu Ba Mẹ)`,
      { con: may.child_id, may: may.id, khoa: `may_thu_go:${may.id}:${new Date().toISOString().slice(0, 13)}` });
    throw new LoiNghiepVu("sai_mat_khau", "Tài khoản hoặc mật khẩu Ba Mẹ chưa đúng", 401);
  }
  await q(`delete from pin_sai where khoa = $1`, [khoa]);
  await q(`delete from devices where id = $1`, [may.id]);
  await ghiSuKien(may.family_id, "go_may", { ten: may.name, cach: "go_tren_may" }, { con: may.child_id, may: may.id, nguoi: bm!.id });
  await canhBao(may.family_id, "go_may", "thong_tin", `Đã gỡ AiiGrow khỏi ${may.name}`, { con: may.child_id, may: may.id, khoa: `go_tren_may:${may.id}` });
  return { ok: true };
}
