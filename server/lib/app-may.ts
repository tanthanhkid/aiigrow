// Danh sách APP ĐÃ CÀI THẬT trên từng máy Con (Thanh 25/10: «danh sách ứng dụng load trực tiếp từ máy thực tế để phụ huynh chọn đúng app
// muốn chặn, không chặn chủ quan từ trên app xuống»). Agent quét máy (Windows: registry Uninstall + Start Menu + gói Store của tài khoản Con ·
// macOS: /Applications + ~/Applications · Android: app có biểu tượng) rồi gửi lên `POST /api/device/ung-dung` — đủ hoặc phần đổi.
// Ba Mẹ mở «Ứng dụng trên máy <tên>» (GET /api/m/may/<id>/ung-dung), thêm app vào danh sách — nhóm «Tính phút» / «Không tính phút» (#262;
// trạng thái cũ Cho phép / Học tập / Giải trí vẫn nhận, «Chặn» = bỏ khỏi danh sách): máy chủ lấy
// `muc` THẬT từ danh sách của máy (tên exe chính / tên gói Store / bundle id / package) — không tin chữ app gửi — rồi ghi luật như luồng xếp loại
// cũ (app_rules). Agent Windows/Mac nhận thêm `windows.blockedApps` (đường dẫn, thư mục cài, SHA-256, Team ID của chính máy đó) để chặn đúng app.
// Hợp đồng: docs/API.md › «Danh sách app thật».
import { createHash } from "node:crypto";
import { one, q, tx, type Q } from "./db.ts";
import type { May } from "./gia-dinh.ts";
import { LoiNghiepVu } from "./loi.ts";
import { allowlistHieuLuc, boMucCaNha, boMucChoCon, boTrangHocAo, chuanMuc, khoaTenApp, laAppAiiGrow, laAppHocTuDong, laCongCuHeThong, laTrinhDuyet, datLuat, dsLuat, khoaSo,
  laTienTrinhNenWindows, luatHienCo, SQL_THE_LOAI, theLoaiApp, xongLoiXinTheoMuc, NHOM_GT, type LoaiMuc } from "./luat-app.ts";
import type { NhomDs } from "./chan-co-ban.ts";
import { kieuMuc } from "./chinh-sach.ts";
import { laAppKemWindows } from "./app-kem-windows.ts";
import { tenAppDep } from "./ten-app.ts";
import { idConMay } from "./may-nhieu-con.ts";
import { congNgay, gioDiaPhuong } from "./gio.ts";

const TOI_DA_APP = 1500;
export const TOI_DA_ICON = 65_536;       // ký tự base64 (~48 KB PNG) — icon THẬT 96 px (nét ở 40–48 pt @2x/@3x) thường 5–25 KB
const NGUON = new Set(["registry", "start", "store", "applications", "user-applications", "launcher"]);
const BAM = /^[0-9a-f]{16,128}$/i;
const HEX64 = /^[0-9a-f]{64}$/i;
const B64 = /^[A-Za-z0-9+/]+=*$/;

type AppVao = {
  khoa?: unknown; muc?: unknown; ten?: unknown; nguon?: unknown; nhaPhatHanh?: unknown; teamId?: unknown;
  duongDan?: unknown; thuMuc?: unknown; phienBan?: unknown; sha256?: unknown; icon?: unknown; iconBam?: unknown;
  /** #1394: thể loại app (Mac: LSApplicationCategoryType) — «education» ⇒ tự xếp «Không tính phút» (tuXepAppHoc). Agent cũ không gửi. */
  theLoai?: unknown;
};
type AppSach = {
  khoa: string; muc: string; ten: string; nguon: string | null; nha_phat_hanh: string | null; team_id: string | null;
  duong_dan: string | null; thu_muc: string | null; phien_ban: string | null; sha256: string | null; icon: string | null; icon_bam: string | null;
  the_loai: string | null;
};
type DongApp = AppSach & { device_id: string; thay_luc: Date };

const chu = (v: unknown, n = 300) => {
  const t = String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim();
  return t ? t.slice(0, n) : null;
};

/** Mục để xếp / chặn: chữ thường (như app_rules.muc), không khoảng trắng, không «/» — Android/Mac/Windows đều thoả. */
function mucApp(v: unknown, giuHoa = false): string | null {
  const g = String(v ?? "").trim().normalize("NFC");
  const t = g.toLowerCase();
  // chữ có dấu / CJK / «'» «&» «[]» «,» «!» hợp lệ trong tên tệp (原神.exe, Tom's Game.exe); vẫn cấm «/», «\\», «:», «..»
  return /^[\p{L}\p{N}][\p{L}\p{M}\p{N} ._()+\-'&[\],!]{0,199}$/u.test(t) && !t.includes("..") ? (giuHoa ? g : t) : null;
}

/** Làm sạch một app agent gửi; sai ⇒ null (bỏ qua, không làm hỏng cả lô). */
/** `giuHoa`: máy Android — package phân biệt hoa thường (com.UCMobile.intl) ⇒ giữ nguyên `muc` và `khoa`; so luật vẫn không phân biệt. */
export function sachApp(a: AppVao, giuHoa = false): AppSach | null {
  if (!a || typeof a !== "object") return null;
  const k = chu(a.khoa, 300);
  const khoa = giuHoa ? k : k?.toLowerCase();
  const muc = mucApp(a.muc, giuHoa);
  const ten = chu(a.ten, 120);
  if (!khoa || !muc || !ten) return null;
  const icon = typeof a.icon === "string" && a.icon.length <= TOI_DA_ICON && B64.test(a.icon) ? a.icon : null;
  // iconBam: SHA-256 của byte PNG — agent chỉ gửi ảnh khi icon mới/đổi; vắng iconBam mà có ảnh ⇒ máy chủ tự băm
  const iconBam = typeof a.iconBam === "string" && HEX64.test(a.iconBam) ? a.iconBam.toLowerCase()
    : icon ? createHash("sha256").update(Buffer.from(icon, "base64")).digest("hex") : null;
  const sha = typeof a.sha256 === "string" && HEX64.test(a.sha256) ? a.sha256.toLowerCase() : null;
  const team = chu(a.teamId, 20);
  return {
    khoa, muc, ten, nguon: NGUON.has(String(a.nguon)) ? String(a.nguon) : null, nha_phat_hanh: chu(a.nhaPhatHanh, 160),
    team_id: team && /^[A-Z0-9]{4,20}$/i.test(team) ? team.toUpperCase() : null,
    duong_dan: chu(a.duongDan, 400), thu_muc: chu(a.thuMuc, 400), phien_ban: chu(a.phienBan, 60), sha256: sha, icon, icon_bam: iconBam,
    the_loai: theLoaiApp(a.theLoai),
  };
}

const COT = ["khoa", "muc", "ten", "nguon", "nha_phat_hanh", "team_id", "duong_dan", "thu_muc", "phien_ban", "sha256", "icon", "icon_bam", "the_loai"] as const;

async function ghiApp(t: Q, mayId: string, ds: AppSach[]) {
  // gộp trùng khoa trong một lô (bản sau thắng) rồi ghi theo khúc 200 dòng (giới hạn tham số của Postgres: 65535)
  const theoKhoa = new Map(ds.map((a) => [a.khoa, a]));
  const tat = [...theoKhoa.values()];
  for (let i = 0; i < tat.length; i += 200) {
    const khuc = tat.slice(i, i + 200);
    const ts: unknown[] = [mayId];
    const vals = khuc.map((a) => `($1, ${COT.map((c) => { ts.push(a[c]); return `$${ts.length}`; }).join(", ")}, now())`);
    await t(`insert into app_may(device_id, ${COT.join(", ")}, thay_luc) values ${vals.join(", ")}
             on conflict (device_id, khoa) do update set ${COT.filter((c) => c !== "khoa" && c !== "icon").map((c) => `${c} = excluded.${c}`).join(", ")},
               icon = case when excluded.icon is not null then excluded.icon when excluded.icon_bam = app_may.icon_bam then app_may.icon else null end,
               thay_luc = now()`, ts);
  }
  return tat.length;
}

type DongCu = { khoa: string; muc: string; ten: string; luc: string };
const laStore = (khoa: string) => khoa.startsWith("appx:");
const IT_NHAT_STORE = 3;      // Windows luôn có nhiều gói Store; dưới mức này mà mất hết thì có thể là gỡ thật

/** #1527: app ĐÃ có trên máy mà chỉ đổi dòng ⇒ ghi lúc thấy lần đầu thật vào `goc_luc` (dsAppMoi đọc), để không thành «con cài app mới». Chỉ hai ca chắc chắn:
 *  • đổi `khoa` — cùng định danh + cùng tên, dòng cũ mất và dòng mới vào trong CÙNG một lần gửi (app tự cập nhật sang thư mục bản mới, AiiGrow bản mới đổi cách ghi đường dẫn);
 *  • máy đọc danh sách gói Store bị lỗi / quá giờ ⇒ gửi lên KHÔNG còn gói Store nào, lần sau có lại: nhớ mốc cũ ở devices.app_vang, trả lại khi gói đó về.
 *  App chưa từng có trên máy ⇒ luôn là mới, kể cả khi vào cùng lượt với nhiều app khác (không nuốt app con cài thật).
 *  KHÔNG sửa `dau_luc`: dong-y-mot-lan.ts dùng nó để quyết có tự mở app của bộ cài hay không. → app_vang mới. */
async function giuMocCu(t: Q, may: Pick<May, "id" | "platform">, truoc: DongCu[], sau: Set<string>, gui: AppSach[], vang: Record<string, string>) {
  const coTruoc = new Set(truoc.map((a) => a.khoa)), mat = truoc.filter((a) => !sau.has(a.khoa));
  const cung = (a: { muc: string; ten: string }) => `${a.muc.toLowerCase()}|${a.ten.trim().toLowerCase()}`;
  const theoApp = new Map<string, string>();
  for (const a of mat) { const co = theoApp.get(cung(a)); if (!co || a.luc < co) theoApp.set(cung(a), a.luc); }
  const giu = new Map<string, string>();
  for (const a of gui) {
    const luc = coTruoc.has(a.khoa) ? undefined : Object.hasOwn(vang, a.khoa) ? vang[a.khoa] : theoApp.get(cung(a));
    if (luc) giu.set(a.khoa, luc);
  }
  if (giu.size) await t(`update app_may a set goc_luc = x.luc::timestamptz from unnest($2::text[], $3::text[]) as x(khoa, luc) where a.device_id = $1 and a.khoa = x.khoa`,
    [may.id, [...giu.keys()], [...giu.values()]]);
  if (may.platform !== "windows" || [...sau].some(laStore)) return null;      // đọc được gói Store ⇒ hết việc nhớ (gói gỡ thật rồi cài lại sau này là mới)
  const store = mat.filter((a) => laStore(a.khoa));
  const nho = { ...vang, ...(store.length >= IT_NHAT_STORE ? Object.fromEntries(store.map((a) => [a.khoa, a.luc])) : {}) };
  return Object.keys(nho).length ? nho : null;
}

/** Agent gửi danh sách app (đủ hoặc phần đổi). Phần đổi chỉ nhận khi `bamTruoc` khớp bam máy chủ đang giữ — lệch ⇒ 409 «can_gui_du». */
export async function nhanDanhSachApp(may: May, b: Record<string, unknown>) {
  const bam = typeof b.bam === "string" && BAM.test(b.bam) ? b.bam.toLowerCase() : null;
  if (!bam) throw new LoiNghiepVu("bam_sai", "Thiếu mã băm danh sách app", 400);
  const du = b.du === true;
  if (du && !Array.isArray(b.ds)) throw new LoiNghiepVu("thieu_ds", "Gửi đủ phải kèm ds", 400);   // không xoá sạch danh sách vì một lần gửi lỗi
  const giuHoa = may.platform === "android";
  const lay = (v: unknown) => (Array.isArray(v) ? v : []).slice(0, TOI_DA_APP).map((x) => sachApp(x as AppVao, giuHoa)).filter((x): x is AppSach => !!x);
  return tx(async (t) => {
    // khoá theo máy: hai lượt gửi chồng nhau (dịch vụ khởi động lại) không đan xen xoá/ghi
    await t(`select pg_advisory_xact_lock(hashtext($1))`, [`app-may:${may.id}`]);
    const cu = (await t<{ app_bam: string | null; app_vang: Record<string, string> | null }>(`select app_bam, app_vang from devices where id = $1`, [may.id]))[0];
    // dau_luc null = có từ trước #508 ⇒ coi như rất cũ
    const dongCu = (await t<Omit<DongCu, "luc"> & { luc: Date }>(`select khoa, muc, ten, coalesce(goc_luc, dau_luc, to_timestamp(0)) as luc from app_may where device_id = $1`, [may.id]))
      .map((a): DongCu => ({ ...a, luc: new Date(a.luc).toISOString() }));
    const sau = new Set(du ? [] : dongCu.map((a) => a.khoa));       // khoa còn trên máy sau lần gửi này
    let gui: AppSach[];
    if (du) {
      const ds = gui = lay(b.ds);
      // giữ dòng còn trên máy (để giữ icon theo iconBam khi lần gửi đủ không kèm ảnh), xoá dòng đã gỡ
      await t(`delete from app_may where device_id = $1 and not (khoa = any($2::text[]))`, [may.id, ds.map((a) => a.khoa)]);
      await ghiApp(t, may.id, ds);
    } else {
      const truoc = typeof b.bamTruoc === "string" ? b.bamTruoc.toLowerCase() : "";
      if (!cu?.app_bam || cu.app_bam !== truoc) throw new LoiNghiepVu("can_gui_du", "Máy chủ cần danh sách đầy đủ", 409);
      const bo = (Array.isArray(b.bo) ? b.bo : []).slice(0, TOI_DA_APP).map((x) => (giuHoa ? chu(x, 300) : chu(x, 300)?.toLowerCase())).filter((x): x is string => !!x);
      if (bo.length) await t(`delete from app_may where device_id = $1 and khoa = any($2::text[])`, [may.id, bo]);
      for (const k of bo) sau.delete(k);
      await ghiApp(t, may.id, gui = lay(b.them));
      // vượt trần sau khi cộng phần đổi ⇒ đòi gửi đủ (danh sách đủ đã cắt ở TOI_DA_APP)
      const n = (await t<{ n: number }>(`select count(*)::int as n from app_may where device_id = $1`, [may.id]))[0].n;
      if (n > TOI_DA_APP) throw new LoiNghiepVu("can_gui_du", "Máy chủ cần danh sách đầy đủ", 409);
    }
    for (const a of gui) sau.add(a.khoa);
    const vang = await giuMocCu(t, may, dongCu, sau, gui, cu?.app_vang ?? {});
    if (vang || cu?.app_vang) await t(`update devices set app_vang = $2::text::jsonb where id = $1`, [may.id, vang && JSON.stringify(vang)]);
    const n = (await t<{ n: number }>(`select count(*)::int as n from app_may where device_id = $1`, [may.id]))[0].n;
    // mốc «danh sách đầu» chỉ đặt khi máy đã gửi ≥ 1 app (danh sách rỗng / lỗi quét không làm mọi app về sau thành «mới cài»)
    await t(`update devices set app_bam = $2, app_luc = now(), app_dau_luc = case when $3::int > 0 then coalesce(app_dau_luc, now()) else app_dau_luc end where id = $1`, [may.id, bam, n]);
    // icon có băm mà máy chủ chưa có ảnh ⇒ agent gửi kèm ảnh ở lượt sau (phần đổi)
    const thieuIcon = (await t<{ khoa: string }>(`select khoa from app_may where device_id = $1 and icon_bam is not null and icon is null limit 500`, [may.id])).map((x) => x.khoa);
    return { ok: true, bam, soApp: n, thieuIcon };
  });
}

/** #1394: app học máy vừa báo (có trong danh sách app học có sẵn — luat-app.ts › laAppHocTuDong — hoặc thể loại Giáo dục, trừ danh sách «không tự mở»)
 *  mà nhà CHƯA có luật nào cho mục đó (cả nhà hay riêng Con nào, kể cả dòng «loai_tru» Ba Mẹ đã bỏ) ⇒ tự xếp «Không tính phút» cả nhà, đánh dấu
 *  tu_dong = app_hoc (Danh sách hiện «Tự động · app học»). Có luật ⇒ không «app mới» chờ Ba Mẹ xếp; lời xin đang chờ cùng app coi như đã mở.
 *  Ba Mẹ đã đặt (Tính phút / Không tính phút / bỏ) ⇒ không đụng. → số app vừa tự xếp. */
export async function tuXepAppHoc(may: Pick<May, "id" | "family_id">) {
  const app = await q<{ muc: string; ten: string; the_loai: string | null; nguon: string | null }>(
    `select a.muc, a.ten, ${SQL_THE_LOAI} as the_loai, a.nguon from app_may a join devices d on d.id = a.device_id where a.device_id = $1`, [may.id]);   // #1396: + thể loại CH Play đã tra
  const allow = allowlistHieuLuc();
  const hoc = new Map<string, string>();
  for (const a of app) {
    const muc = chuanMuc(a.muc);
    // chỉ tin app nằm chỗ Con không tự sửa được (Mac ~/Applications: Con sửa được Info.plist — bundle id lẫn thể loại ⇒ bỏ hẳn)
    if (!muc || hoc.has(muc) || a.nguon === "user-applications" || !laAppHocTuDong({ muc, ten: a.ten, theLoai: a.the_loai })) continue;
    if (laAppAiiGrow(muc) || laTrinhDuyet(muc) || laCongCuHeThong(muc, a.ten) || khoaSo(muc).some((k) => allow.includes(k))) continue;   // hệ thống luôn mở sẵn
    hoc.set(muc, a.ten);
  }
  if (!hoc.size) return 0;
  return tx(async (t) => {
    const co = new Set((await t<{ muc: string }>(`select distinct muc from app_rules where family_id = $1 and muc = any($2::text[])`, [may.family_id, [...hoc.keys()]])).map((x) => x.muc));
    // cùng app khác định danh trên nền khác (com.duolingo / com.duolingo.duolingoapp): Ba Mẹ đã đặt app CÙNG TÊN (luật hay chờ khớp theo tên) ⇒ không tự xếp
    const tenDaDat = new Set([...(await t<{ ten: string }>(`select distinct ten from app_rules where family_id = $1 and ten <> muc and tu_dong is null`, [may.family_id])).map((x) => khoaTenApp(x.ten)),
      ...(await t<{ ten: string }>(`select distinct ten from app_theo_ten where family_id = $1`, [may.family_id])).map((x) => khoaTenApp(x.ten))].filter(Boolean));
    let n = 0;
    for (const [muc, ten] of hoc) {
      if (co.has(muc) || tenDaDat.has(khoaTenApp(ten))) continue;
      const r = await t(`insert into app_rules(family_id, child_id, muc, ten, loai, nhom, het, tu_dong) select $1, '', $2, $3, 'hoc', 'khac', null, 'app_hoc'
        where not exists (select 1 from app_rules where family_id = $1 and muc = $2) on conflict (family_id, child_id, muc) do nothing returning muc`, [may.family_id, muc, ten.slice(0, 80)]);
      if (!r.length) continue;
      n++;
      await xongLoiXinTheoMuc(t, may.family_id, "", { muc, ten }, { trangThai: "dong_y", loai: "hoc" });
    }
    return n;
  });
}

/** Tín hiệu cho agent trong phản hồi dong-bo / nhip: bam máy chủ đang giữ + yêu cầu «Làm mới» của Ba Mẹ (chuỗi mờ, đổi mỗi lần bấm). */
export async function tinHieuDanhSachApp(mayId: string, hang?: object) {
  // `hang` = hàng devices đã nạp từ token (select *) ⇒ khỏi đọc lại một vòng nữa trong dong-bo / nhip
  const r = hang && "app_bam" in hang ? (hang as { app_bam: string | null; app_yeu_cau: Date | null }) : await one<{ app_bam: string | null; app_yeu_cau: Date | null }>(`select app_bam, app_yeu_cau from devices where id = $1`, [mayId]);
  return { bam: r?.app_bam ?? null, yeuCau: r?.app_yeu_cau ? new Date(r.app_yeu_cau).toISOString() : null };
}

type LuatGon = { child_id: string; muc: string; loai: LoaiMuc; nhom: string; ten?: string; het?: Date | null };
type TrangThaiApp = "he_thong" | "cho_phep" | "hoc" | "giai_tri" | "chan" | "chua_xep";
const nhomDsCua = (tt: TrangThaiApp): NhomDs | null => (tt === "giai_tri" ? "tinh_phut" : tt === "hoc" || tt === "cho_phep" ? "khong_tinh_phut" : null);

/** Trạng thái của một app trên máy của Con `con` ('' = máy dùng chung ⇒ chỉ luật cả nhà) — cùng thứ tự với phanLoai:
 *  Allowlist hệ thống → luật riêng của Con → luật cả nhà. */
export function trangThaiApp(mucTho: string, con: string, luat: LuatGon[], allow: string[] = allowlistHieuLuc(), tenHienThi?: string) {
  const khoa = khoaSo(mucTho.toLowerCase());
  if (khoa.some((k) => allow.includes(k))) return { trangThai: "he_thong" as TrangThaiApp, nhom: null, nhomDs: null, theoCaNha: false };
  const r = luat.filter((l) => l.loai !== "chan" && khoa.includes(l.muc) && (l.child_id === "" || (con && l.child_id === con)))
    .sort((a, b) => b.muc.length - a.muc.length || (b.child_id ? 1 : 0) - (a.child_id ? 1 : 0))[0];
  // #525: công cụ hệ thống / trình điều khiển / thành phần Windows chưa có luật của Ba Mẹ ⇒ coi như hệ thống (không hiện ở «Thêm app», không thành app mới)
  if (!r && laCongCuHeThong(mucTho, tenHienThi)) return { trangThai: "he_thong" as TrangThaiApp, nhom: null, nhomDs: null, theoCaNha: false };
  if (!r || r.loai === "loai_tru") return { trangThai: "chua_xep" as TrangThaiApp, nhom: null, nhomDs: null, theoCaNha: false };
  const tt: TrangThaiApp = r.loai === "hoc" ? (r.nhom === "cho_phep" ? "cho_phep" : "hoc") : r.loai;
  // nhomDs (#262): nhóm của danh sách — tinh_phut | khong_tinh_phut; null = ngoài danh sách / hệ thống
  return { trangThai: tt, nhom: r.loai === "giai_tri" ? r.nhom : null, nhomDs: nhomDsCua(tt), theoCaNha: !r.child_id && !!con, tamThoi: !!r.het };
}

type AppMoiMay = { mayId: string; tenMay: string; conId: string | null; tenCon: string | null; luc: string; ds: { khoa: string; ten: string }[] };
/** #508 / #1526 / #1527: app Con CÀI MỚI trên từng máy — MỘT hàm cho mọi chỗ: dòng «cài N app mới» (can-de-y.ts ⇒ chuông, Trang chủ, Chờ duyệt) và danh sách
 *  «App mới» mà dòng đó mở ra (dsAppMay › `moi`) ⇒ số luôn bằng số app liệt kê.
 *  Máy chủ thấy app sau danh sách đầu tiên của máy (cách ≥ 2 phút), trong 14 ngày, chưa được Ba Mẹ xếp; không phải app hệ thống / tiến trình nền / chính AiiGrow /
 *  app đi kèm Windows. App có trong danh sách đầu (lúc ghép máy) KHÔNG tính — Ba Mẹ xếp ở bước App của Lần đầu.
 *  Máy dùng chung: xếp cho một bé của máy (hoặc cả nhà) là đã xếp — bé khác muốn dùng thì xin, không giữ dòng báo mãi. */
export async function dsAppMoi(fam: string, now = new Date()): Promise<AppMoiMay[]> {
  const rows = await q<{ device_id: string; khoa: string; ten: string; muc: string; luc: Date; ten_may: string; nen: string; child_id: string | null; dung_chung: boolean; ten_con: string | null }>(
    `select a.device_id, a.khoa, a.ten, a.muc, coalesce(a.goc_luc, a.dau_luc) as luc, d.name as ten_may, d.platform as nen, d.child_id, d.dung_chung, c.ten as ten_con
       from app_may a join devices d on d.id = a.device_id left join children c on c.id = d.child_id
      where d.family_id = $1 and d.app_dau_luc is not null and coalesce(a.goc_luc, a.dau_luc) > d.app_dau_luc + interval '2 minutes'
        and coalesce(a.goc_luc, a.dau_luc) > $2 order by luc desc, lower(a.ten), a.khoa`, [fam, new Date(now.getTime() - 14 * 86_400_000)]);
  // #727: tiến trình nền không phải app Con cài
  const ung = rows.filter((r) => !laAppAiiGrow(r.muc) && !laTienTrinhNenWindows(r.muc) && !laCongCuHeThong(r.muc, r.ten) && !(r.nen === "windows" && laAppKemWindows(r.muc)));
  if (!ung.length) return [];
  const luat = boTrangHocAo(await dsLuat(fam));   // #1394: mục web ảo «edu» không xếp app
  const allow = allowlistHieuLuc();
  const beChung = new Map<string, string[]>();
  if (ung.some((r) => r.dung_chung)) for (const r of await q<{ device_id: string; child_id: string }>(`select device_id, child_id from device_children where family_id = $1`, [fam]))
    beChung.set(r.device_id, [...(beChung.get(r.device_id) ?? []), r.child_id]);
  const theoMay = new Map<string, AppMoiMay>();
  for (const r of ung) {
    const be = r.dung_chung ? ["", ...(beChung.get(r.device_id) ?? [])] : [r.child_id ?? ""];
    if (be.some((c) => trangThaiApp(r.muc, c, luat, allow, r.ten).trangThai !== "chua_xep")) continue;
    const m = theoMay.get(r.device_id) ?? { mayId: r.device_id, tenMay: r.ten_may, conId: r.child_id, tenCon: r.ten_con, luc: new Date(r.luc).toISOString(), ds: [] };
    m.ds.push({ khoa: r.khoa, ten: tenAppDep(r.muc, r.ten) });
    theoMay.set(r.device_id, m);
  }
  return [...theoMay.values()];
}

async function mayCua(fam: string, mayId: string) {
  const may = await one<May & { app_luc: Date | null; app_yeu_cau: Date | null }>(`select * from devices where id = $1 and family_id = $2`, [mayId, fam]);
  if (!may) throw new LoiNghiepVu("khong_thay", "Không thấy thiết bị", 404);
  return may;
}

/** #338: bé được gán máy (cùng thứ tự gán với `dsCon` — may-nhieu-con.ts › idConMay), kèm tên — màn «Ứng dụng trên máy» của máy chung chọn bé. */
async function beCuaMay(mayId: string) {
  const ids = await idConMay(mayId);
  if (!ids.length) return [];
  const ten = new Map((await q<{ id: string; ten: string; avatar: string | null }>(`select id, ten, avatar from children where id = any($1::text[])`, [ids])).map((c) => [c.id, c]));
  return ids.map((id) => ten.get(id)).filter((c): c is { id: string; ten: string; avatar: string | null } => !!c);
}

/** Bé mà màn «Ứng dụng trên máy» đặt luật cho. Máy riêng ⇒ Con của máy (`chon` bỏ qua). Máy chung (#338): `chon` là bé được gán ⇒ luật riêng bé đó;
 *  KHÔNG chọn ⇒ như cũ (luật cả nhà, `""`) để app Ba Mẹ bản cũ vẫn dùng được màn này; chọn bé không gán máy ⇒ 404. */
async function beDatLuat(may: May, chon: unknown) {
  const ds = await beCuaMay(may.id);
  if (!may.dung_chung) return { con: may.child_id ?? "", ds };
  const c = String(chon ?? "").trim();
  if (!c) return { con: "", ds };
  if (ds.some((x) => x.id === c)) return { con: c, ds };
  throw new LoiNghiepVu("khong_thay", "Bé này không dùng máy này", 404);
}

/** #1065: phút bé `con` dùng từng app (theo `lower(muc)`) trên máy `mayId` trong 30 ngày (theo lịch gia đình, kể cả hôm nay) — «Thêm app» đưa app bé dùng nhiều lên đầu. */
async function phutDung30Ngay(fam: string, mayId: string, con: string, now: Date) {
  const f = await one<{ tz: string }>(`select tz from families where id = $1`, [fam]);
  const tu = congNgay(gioDiaPhuong(now, f?.tz ?? "Asia/Ho_Chi_Minh").ngay, -29);
  return new Map((await q<{ muc: string; phut: number }>(`select lower(muc) as muc, sum(phut)::int as phut from usage where device_id = $1 and child_id = $2 and ngay >= $3
    group by lower(muc)`, [mayId, con, tu])).map((r) => [r.muc, r.phut]));
}

/** Màn «Ứng dụng trên máy <tên>» của Ba Mẹ. #338: máy chung ⇒ trạng thái theo bé `chon` (không chọn ⇒ cả nhà như cũ) + `conDs` để chọn bé.
 *  #1065: `phutCon` (màn «Thêm app» của một bé) ⇒ mỗi app kèm `phutDung` của ĐÚNG bé đó trên máy (không cộng phút anh chị em dùng chung máy);
 *  KHÔNG đổi cách tính trạng thái. Không gửi ⇒ không đọc `usage`, không có `phutDung`. */
export async function dsAppMay(fam: string, mayId: string, chon?: string | null, gon = false, phutCon?: string | null, now = new Date()) {
  const may = await mayCua(fam, mayId);
  const [rows, luat, be, phut, appMoi] = await Promise.all([
    // #560: chọn cột cụ thể; `gon` ⇒ KHÔNG kéo cột icon (base64 5–25 KB/app) — app tải lười từng icon qua GET may/:id/icon/:bam
    q<DongApp>(`select khoa, muc, ten, nguon, nha_phat_hanh, team_id, duong_dan, phien_ban, icon_bam${gon ? "" : ", icon"} from app_may where device_id = $1 order by lower(ten), khoa`, [may.id]),
    dsLuat(fam).then(boTrangHocAo),   // #1394: mục web ảo «edu» không áp cho app (gói «com.x.edu»)
    beDatLuat(may, chon),
    phutCon ? phutDung30Ngay(fam, may.id, phutCon, now) : null,
    dsAppMoi(fam, now),
  ]);
  const moi = new Set(appMoi.find((m) => m.mayId === may.id)?.ds.map((a) => a.khoa));
  const con = be.con;
  const allow = allowlistHieuLuc();
  return {
    may: { id: may.id, ten: may.name, nen: may.platform, dungChung: may.dung_chung, con: con || null },
    conDs: be.ds.map((c) => ({ id: c.id, ten: c.ten, avatar: c.avatar })),
    capNhatLuc: may.app_luc ? new Date(may.app_luc).toISOString() : null,
    yeuCauLuc: may.app_yeu_cau ? new Date(may.app_yeu_cau).toISOString() : null,
    ds: rows.map((a) => ({
      // #1526: `moi` = nằm trong dòng «cài N app mới» · #1527: `tenHien` chỉ khi tên máy báo là tên kỹ thuật (`ten` giữ nguyên — thêm app khớp theo tên đó)
      ...(moi.has(a.khoa) ? { moi: true } : {}), ...(tenAppDep(a.muc, a.ten) !== a.ten && a.nguon === "store" ? { tenHien: tenAppDep(a.muc, a.ten) } : {}),
      khoa: a.khoa, muc: a.muc, ten: a.ten, nguon: a.nguon, nhaPhatHanh: a.nha_phat_hanh, teamId: a.team_id, duongDan: a.duong_dan,
      phienBan: a.phien_ban, iconBam: a.icon_bam, ...(gon ? {} : { icon: a.icon ?? null }), ...trangThaiApp(a.muc, con, luat, allow, a.ten), trinhDuyet: laTrinhDuyet(a.muc),
      ...(phut ? { phutDung: phut.get(a.muc.toLowerCase()) ?? 0 } : {}),
    })),
  };
}

/** #560: icon của MỘT app theo `icon_bam` (PNG). `daCo` (app gửi If-None-Match khớp) ⇒ chỉ kiểm tồn tại, trả "khop" không giải mã blob.
 *  Băm do agent gửi (không tính lại ở máy chủ) — app nào đổi ảnh thì agent phải đổi băm. null = không có. */
export async function iconApp(fam: string, mayId: string, bam: string, daCo = false): Promise<Buffer | "khop" | null> {
  const may = await mayCua(fam, mayId);
  if (!BAM.test(bam)) return null;
  const r = await one<{ icon: string | null }>(`select ${daCo ? "null::text" : "icon"} as icon from app_may where device_id = $1 and icon_bam = $2 and icon is not null limit 1`, [may.id, bam.toLowerCase()]);
  return r ? (daCo ? "khop" : Buffer.from(r.icon!, "base64")) : null;
}

const TRANG_THAI_DAT = ["tinh_phut", "khong_tinh_phut", "cho_phep", "hoc", "giai_tri", "chan", "bo"] as const;

/** Ba Mẹ đặt một app CỦA MÁY NÀY (theo `khoa` trong danh sách máy gửi) vào danh sách. Máy riêng của Con ⇒ luật riêng của Con đó; máy dùng chung ⇒
 *  luật riêng của bé `b.con` (#338); không gửi `con` (app bản cũ) ⇒ luật cả nhà như trước. `trangThai` (hoặc `nhom`): tinh_phut | khong_tinh_phut (#262) · cũ: cho_phep / hoc (= Không tính phút), giai_tri (= Tính phút),
 *  chan / bo (= bỏ khỏi danh sách). Trả luật cũ để app «Hoàn tác». */
export async function datTrangThaiApp(fam: string, mayId: string, b: Record<string, unknown>) {
  const may = await mayCua(fam, mayId);
  const tho = String(b.trangThai ?? b.nhom ?? "");
  if (!(TRANG_THAI_DAT as readonly string[]).includes(tho)) throw new LoiNghiepVu("trang_thai_sai", "Chọn «Trừ sao», «Không trừ sao» hoặc «Bỏ khỏi danh sách»");
  const tt = tho === "chan" ? "bo" : tho === "tinh_phut" ? "giai_tri" : tho === "khong_tinh_phut" ? "hoc" : tho;
  const app = await one<DongApp>(`select * from app_may where device_id = $1 and khoa = $2`, [may.id, may.platform === "android" ? String(b.khoa ?? "") : String(b.khoa ?? "").toLowerCase()]);
  if (!app) throw new LoiNghiepVu("khong_thay_app", "Máy này không còn app đó — bấm Làm mới để lấy danh sách mới", 404);
  const { con } = await beDatLuat(may, b.con);
  return tx(async (t) => {
    const truoc = await luatHienCo(fam, con, app.muc, t, true);
    // «bỏ» ở máy riêng của Con: luật cả nhà cùng mục chỉ bị loại trừ cho Con đó (luat-app.ts › boMucChoCon)
    if (tt === "bo") { if (con) await boMucChoCon(t, fam, con, app.muc); else await boMucCaNha(t, fam, app.muc); }   // #1394: app tự xếp ⇒ giữ dòng loai_tru
    else {
      const nhom = tt === "cho_phep" ? "cho_phep" : tt === "giai_tri" ? ((NHOM_GT as string[]).includes(String(b.nhom)) ? String(b.nhom) : "game") : "khac";
      await datLuat(fam, { con, muc: app.muc, ten: app.ten, loai: tt === "cho_phep" ? "hoc" : tt, nhom }, t);
    }
    return { muc: app.muc, con, truoc: truoc && { con, muc: truoc.muc, ten: truoc.ten, loai: truoc.loai, nhom: truoc.nhom, het: truoc.het } };
  });
}

const TOI_DA_XEP = 300;
/** #1526: xếp nhiều app của một máy một lượt ({con?, ds: [{khoa, trangThai: tinh_phut | khong_tinh_phut}]}) — từng app như datTrangThaiApp.
 *  App vừa bị gỡ khỏi máy / không xếp được ⇒ nằm ở `loi`, không làm hỏng các app còn lại. */
export async function datNhieuApp(fam: string, mayId: string, b: Record<string, unknown>) {
  const ds = (Array.isArray(b.ds) ? b.ds : []) as { khoa?: unknown; trangThai?: unknown }[];
  if (!ds.length || ds.length > TOI_DA_XEP) throw new LoiNghiepVu("ds_sai", `Chọn từ 1 tới ${TOI_DA_XEP} app`, 400);
  if (ds.some((x) => x?.trangThai !== "tinh_phut" && x?.trangThai !== "khong_tinh_phut")) throw new LoiNghiepVu("trang_thai_sai", "Chọn «Trừ sao» hoặc «Không trừ sao»");
  await beDatLuat(await mayCua(fam, mayId), b.con);               // máy / bé sai ⇒ lỗi cả lượt, chưa ghi gì
  const xong: (Awaited<ReturnType<typeof datTrangThaiApp>> & { khoa: string; trangThai: string })[] = [], loi: { khoa: string; message: string }[] = [];
  for (const [khoa, trangThai] of new Map(ds.map((x) => [String(x.khoa ?? ""), String(x.trangThai)]))) {
    try { xong.push({ khoa, trangThai, ...await datTrangThaiApp(fam, mayId, { khoa, trangThai, con: b.con }) }); }
    catch (e) { if (!(e instanceof LoiNghiepVu)) throw e; loi.push({ khoa, message: e.message }); }
  }
  return { xong, loi };
}

/** Ba Mẹ bấm «Làm mới»: lần đồng bộ kế agent thấy `danhSachApp.yeuCau` đổi ⇒ quét + gửi đủ. */
export async function yeuCauLamMoi(fam: string, mayId: string) {
  const may = await mayCua(fam, mayId);
  const r = await one<{ app_yeu_cau: Date }>(`update devices set app_yeu_cau = now() where id = $1 returning app_yeu_cau`, [may.id]);
  return { yeuCauLuc: new Date(r!.app_yeu_cau).toISOString() };
}

/** Mọi `muc` app thật của cả nhà (chữ thường) — để biết «microsoft.minecraftuwp», «ru.keepcoder.telegram»… là APP chứ không phải tên miền. */
/** `nen`: chỉ app của máy cùng nền tảng (package Android không phải app trên Windows). Bỏ trống = mọi máy (để loại app khỏi danh sách web). */
export async function mucAppThat(fam: string, nen?: string): Promise<Set<string>> {
  // một câu cho cả nhà, lọc nền ở bộ nhớ ⇒ mucAppThat(fam) và mucAppThat(fam, nen) trong cùng một lượt chỉ tốn một vòng tới DB
  const r = (await q<{ muc: string; platform: string }>(`select distinct a.muc, d.platform from app_may a join devices d on d.id = a.device_id where d.family_id = $1`, [fam]))
    .filter((x) => !nen || x.platform === nen);
  // mục có dạng TÊN MIỀN thật (đuôi .com / .vn / 2 chữ…) không bao giờ được coi là app: agent bị sửa gửi «youtube.com» không gỡ được luật web của Ba Mẹ
  return new Set(r.map((x) => x.muc.toLowerCase()).filter((m) => m.endsWith(".exe") || !DUOI_MIEN.test(m)));
}
const DUOI_MIEN = /\.([a-z]{2}|com|net|org|edu|gov|info|io|app|dev|me|tv|co|xyz|online|site|game|games|video|live|top|club|shop|store|ai|gg)$/;

/** Package Android đúng hoa thường (luật lưu chữ thường) — chữ thường ⇒ package thật trên máy của cả nhà. */
export async function goiAndroidThat(fam: string): Promise<Map<string, string>> {
  const r = await q<{ muc: string }>(`select distinct a.muc from app_may a join devices d on d.id = a.device_id where d.family_id = $1 and d.platform = 'android' and a.muc <> lower(a.muc)`, [fam]);
  return new Map(r.map((x) => [x.muc.toLowerCase(), x.muc]));
}

type AppChan = { muc: string; duongDan?: string; thuMuc?: string; sha256?: string; nhaPhatHanh?: string; teamId?: string };

/** `windows.blockedApps` cho agent Win/Mac: app Ba Mẹ đặt Chặn (luật hiệu lực của Con dùng máy / cả nhà), kèm định danh thật lấy từ danh sách
 *  app của CHÍNH MÁY NÀY. #262: không còn luật «Chặn» (danh sách trắng — app ngoài danh sách đã không mở ở «Theo danh sách») ⇒ luôn []; giữ
 *  trường cho agent cũ. */
export async function appChanCuaMay(may: Pick<May, "id" | "family_id" | "platform" | "dung_chung" | "child_id">, con: string | null): Promise<AppChan[]> {
  if (may.platform !== "windows" && may.platform !== "mac") return [];
  const ai = may.dung_chung ? con ?? "" : may.child_id ?? con ?? "";
  // chỉ cột cần cho chặn (không kéo icon base64 ở mỗi lượt dong-bo)
  const [luat, rows] = await Promise.all([dsLuat(may.family_id).then(boTrangHocAo),
    q<DongApp>(`select khoa, muc, duong_dan, thu_muc, sha256, nha_phat_hanh, team_id from app_may where device_id = $1`, [may.id])]);
  const allow = allowlistHieuLuc();
  const ra = new Map<string, AppChan>();
  for (const a of rows) {
    if (trangThaiApp(a.muc, ai, luat, allow).trangThai !== "chan") continue;
    ra.set(a.khoa, { muc: a.muc, ...(a.duong_dan ? { duongDan: a.duong_dan } : {}), ...(a.thu_muc ? { thuMuc: a.thu_muc } : {}),
      ...(a.sha256 ? { sha256: a.sha256 } : {}), ...(a.nha_phat_hanh ? { nhaPhatHanh: a.nha_phat_hanh } : {}), ...(a.team_id ? { teamId: a.team_id } : {}) });
  }
  const coMuc = new Set([...ra.values()].map((x) => x.muc));
  const laAppNen = (m: string) => (may.platform === "windows" ? m.endsWith(".exe") : kieuMuc(m) === "app" && !m.endsWith(".exe"));
  for (const l of luat) {
    if (l.loai !== "chan" || coMuc.has(l.muc) || !laAppNen(l.muc)) continue;
    if (trangThaiApp(l.muc, ai, luat, allow).trangThai !== "chan") continue;     // luật riêng của Con mở lại app cả nhà chặn
    coMuc.add(l.muc);
    ra.set(`muc:${l.muc}`, { muc: l.muc });
  }
  return [...ra.values()].slice(0, 500);
}

/** Tên thật của app trên máy cho các mục (luồng «Chưa xếp» / «Đã thấy» cũ hiện tên đúng thay vì tên đoán từ tệp). */
export async function tenAppThat(fam: string, chiMuc?: string[]): Promise<Map<string, string>> {
  // chiMuc: chỉ đọc tên các mục này (thẻ «Đang chơi» gọi mỗi lần tải Trang chủ — khỏi quét cả danh sách app của nhà)
  const loc = chiMuc ? " and lower(a.muc) = any($2::text[])" : "";
  const r = await q<{ muc: string; ten: string }>(
    `select distinct on (lower(a.muc)) lower(a.muc) as muc, a.ten from app_may a join devices d on d.id = a.device_id where d.family_id = $1${loc} order by lower(a.muc), a.thay_luc desc`,
    chiMuc ? [fam, chiMuc.map((m) => m.trim().toLowerCase())] : [fam]);
  return new Map(r.map((x) => [x.muc, x.ten]));
}

