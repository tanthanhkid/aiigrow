// Phân loại ứng dụng / website (FR-02.01–02.03): Allowlist hệ thống (Admin, Ba Mẹ không bỏ được) → luật riêng của Con → luật gia đình.
// Website so theo tên miền, gồm cả tên miền con (m.youtube.com ⇒ youtube.com).
// #262 (15/11): app_rules chính là DANH SÁCH TRẮNG của Con — loai «giai_tri» = nhóm «Tính phút», «hoc» = «Không tính phút». Không còn luật «chan»
// (dữ liệu cũ đã xoá — schema.ts › SCHEMA_APP_WEB); ghi «chan» từ app cũ = BỎ mục khỏi danh sách. Ngoài danh sách ⇒ «chua_phan_loai»:
// «Theo danh sách» không mở (Con «Xin Ba Mẹ mở»), «Mở hết» mở.
import { q, one, type Q } from "./db.ts";
import { heThong } from "./he-thong.ts";
import { LoiNghiepVu } from "./loi.ts";
import { mucGop } from "./ten-than-thien.ts";

/** «chan» chỉ còn trong kiểu để đọc dữ liệu / lời gọi cũ — không ghi mới.
 *  «loai_tru» (#262): luật RIÊNG một Con đè luật cả nhà cùng mục — «mục này không nằm trong danh sách của Con này» (luật cả nhà vẫn giữ cho máy
 *  dùng chung chưa chọn Con + Con tạo sau). Mọi chỗ đọc coi như «chưa xếp». */
export type LoaiMuc = "hoc" | "giai_tri" | "chan" | "loai_tru";
export const LOAI_TRU = "loai_tru";
export type NhomGiaiTri = "game" | "video_ngan" | "mxh" | "phim_gd" | "khac";
export const NHOM_GT: NhomGiaiTri[] = ["game", "video_ngan", "mxh", "phim_gd", "khac"];

/** Allowlist hệ thống mặc định (Phụ lục B, trích) — định danh thấp: tên tệp chạy Windows/macOS, gói Android, tên miền. */
export const ALLOWLIST_HE_THONG: string[] = [
  // Windows (#780: Notepad / Paint KHÔNG ở đây — Ba Mẹ thấy ở «Thêm app» và tự xếp nhóm; «Theo danh sách» thì Con xin như app khác)
  "explorer.exe", "systemsettings.exe", "calculatorapp.exe", "calc.exe", "photos.exe", "microsoft.photos.exe", "windowscamera.exe",
  "snippingtool.exe", "taskmgr.exe", "winword.exe", "excel.exe", "powerpnt.exe", "onenote.exe", "ms-teams.exe", "teams.exe",
  "aiigrow.kid.exe", "aiigrow.tray.exe",
  // gõ tiếng Việt + hỗ trợ từ xa của AiiLab (Thanh 22/10): không bị đóng khi Chặn thật
  "unikey.exe", "tvnserver.exe", "tailscale-ipn.exe",
  // macOS
  "com.apple.finder", "com.apple.systempreferences", "com.apple.calculator", "com.apple.notes", "com.apple.preview", "com.apple.photos",
  "com.microsoft.word", "com.microsoft.excel", "com.microsoft.powerpoint", "com.apple.iwork.pages", "com.apple.iwork.numbers", "com.apple.iwork.keynote",
  // hỗ trợ từ xa của AiiLab trên Mac (như tailscale-ipn.exe / tvnserver.exe bên Windows); bộ gõ tiếng Việt Mac miễn theo đường dẫn Input Methods trong tác tử
  "io.tailscale.ipn.macsys", "io.tailscale.ipn.macos", "com.teamviewer.teamviewer", "com.teamviewer.teamviewer.agent",
  // Android
  "com.android.settings", "com.google.android.calculator", "com.google.android.deskclock", "com.google.android.apps.docs",
  "com.google.android.apps.docs.editors.docs", "com.google.android.apps.docs.editors.sheets", "com.google.android.apps.docs.editors.slides",
  "com.microsoft.office.word", "com.microsoft.office.excel", "vn.aiilab.aiigrow",
  // #418: app Con Android (khay Mac báo bundle vn.aiilab.aiigrow ở trên; khay cũ Windows «aiigrow.tray.exe.cu-…» xét theo mẫu: laAppAiiGrow)
  "vn.aiilab.aiigrow.con",
  // web học tập + AiiRob
  "aiirob.aiilab.vn", "aiilab.vn", "classroom.google.com", "docs.google.com", "office.com", "teams.microsoft.com", "zoom.us",
];

/** #418: mục là CHÍNH AiiGrow — không phải app Con dùng: không ghi «đã dùng», không thành «app mới chờ Ba Mẹ xếp», không trừ sao.
 *  Windows: khay / app Con, kể cả khay cũ bộ cập nhật đổi tên «AiiGrow.Tray.exe.cu-xxxxxxxx» (agent báo «aiigrow.tray.exe.cu-623a59b6.exe») mà vẫn
 *  chạy tới lần đăng nhập sau. ĐÚNG các tên này — cùng luật agent-win AppAiiGrow (UsageTracker.cs; agent mới còn kiểm tệp nằm trong thư mục cài).
 *  Máy chủ không thấy đường dẫn: game đổi tên «AiiGrow.Tray.exe.cu-…» không bị máy chủ trừ sao — CÙNG lỗ với «AiiGrow.Tray.exe» vốn đã ở
 *  ALLOWLIST_HE_THONG (agent mới vẫn không gộp tệp ngoài thư mục cài khi đếm quỹ phút tại máy); không rộng hơn lỗ cũ. Mac / Android: bundle / gói đúng tên ở ALLOWLIST_HE_THONG (vn.aiilab.aiigrow, vn.aiilab.aiigrow.con). */
const APP_AIIGROW_WIN = /^aiigrow\.(tray|kid)\.exe(\.cu-[0-9a-f]+\.exe)?$/;
export function laAppAiiGrow(mucTho: unknown) {
  const m = String(mucTho ?? "").trim().toLowerCase();
  return APP_AIIGROW_WIN.test(m) || m === "vn.aiilab.aiigrow" || m === "vn.aiilab.aiigrow.con";
}
/** #418: khay CŨ Windows «aiigrow.tray.exe.cu-<hex>.exe» — tên lạ, máy chưa cập nhật còn báo (script dọn don-app-aiigrow dùng). #780: máy chủ không ghi usage
 *  của mọi app AiiGrow nữa (may-con.ts › dongBo); «đã dùng» vốn đã ẩn chúng (phut-dung.ts). */
export const laKhayCuAiiGrow = (mucTho: unknown) => laAppAiiGrow(mucTho) && String(mucTho).toLowerCase().includes(".exe.cu-");

/** #525: công cụ hệ thống / trình điều khiển / thành phần Windows — không phải app con mở để chơi, học: không hiện ở «Thêm app», không thành «app mới»,
 *  không thành lời xin. So theo mục (tên tệp / gói) + tên hiển thị, TỪ trọn vẹn (không so chuỗi con ngẫu nhiên). */
// #780: bảng loại trừ MỘT chỗ cho Ba Mẹ (Thêm app) + lời xin; bản sao phía bé: agent-win CongCuHeThongView (XinThem.cs — giữ hai bảng khớp, test congcu-780 kiểm).
const MUC_CONG_CU = new Set(["mstsc.exe", "iexplore.exe", "taskmgr.exe", "resmon.exe", "perfmon.exe", "eventvwr.exe", "taskschd.msc", "compmgmt.msc", "devmgmt.msc", "diskmgmt.msc", "services.msc",
  "cmd.exe", "powershell.exe", "pwsh.exe", "wt.exe", "conhost.exe", "regedit.exe", "mmc.exe", "msiexec.exe", "charmap.exe", "git-bash.exe", "git-cmd.exe",
  "storedesktopextension.exe", "windowspackagemanagerserver.exe", "gamebar.exe", "gamebarftserver.exe", "rstmwservice.exe", "msconfig.exe", "dxdiag.exe", "control.exe", "winver.exe", "wscript.exe", "cscript.exe"]);
const TEN_CONG_CU = [/^command prompt$/, /^(task manager|remote desktop( connection)?|internet explorer|resource monitor|performance monitor|registry editor)$/, /\bgit (bash|cmd|gui)\b/, /^character map$/, /\bcodec tweak/, /\blav (audio|video|filters)\b/, /\bintel\b.*\b(rapid storage|management engine|graphics command|driver)\b/,
  /\bgame bar\b/, /\bstoredesktopextension\b/, /\bpowershell\b/, /^windows (terminal|powershell|security|defender)/, /\b(registry editor|device manager|task scheduler|event viewer|resource monitor|disk cleanup|system configuration)\b/,
  /\bredistributable\b/, /^(microsoft )?\.net (desktop )?runtime/, /^(intel|realtek|nvidia|amd)\b.*\b(driver|audio|control panel)\b/, /\bwindows (software development kit|sdk)\b/,
  // #1065: chứng chỉ gốc, trợ lý / thành phần Windows, tiện ích driver của hãng máy — Ba Mẹ không cần xếp, không để lẫn vào «Thêm app»
  /\bcertification authority\b/, /\broot certificates?\b/, /^(microsoft )?cortana$/, /\boptane\b/, /^intel\s?graphics\s?(experience|command center)$/, /^intel\b.*\b(graphics|wireless|bluetooth|chipset|serial io|dynamic tuning|thunderbolt|connectivity|arc control|computing improvement)\b/,
  /^(realtek|nvidia|amd|dolby|waves|synaptics|elan|conexant|dts)\b.*\b(audio console|audio driver|control panel|maxxaudio|touchpad|smart ?gesture|telemetry)\b/,
  /\b(webview2|windows app) runtime\b/, /^microsoft (edge update|update health tools|gameinput|visual c\+\+)/,
  /^windows (feature|web) experience pack$/, /^(get help|feedback hub|microsoft tips|cross device experience host|windows backup|start experiences app|quick assist)$/,
  /\b(windows 1[01] update assistant|google update|vulkan run ?time)\b/];
/** #1065: gói Store / tên tệp của thành phần Windows và tiện ích hãng máy (agent báo «Muc» = tên gói chữ thường) — kể cả khi tên hiển thị chưa giải được. */
const MUC_CONG_CU_MAU = [/^microsoft\.(windows\.cortana|549981c3f5f10|vclibs|ui\.xaml|net\.native|windowsappruntime|services\.store\.engagement|desktopappinstaller|gethelp|windowsfeedbackhub|startexperiencesapp|webexperience|windows\.ai\.copilot\.provider|sechealthui|windows\.sechealthui)\b/,
  /^appup\.intel/, /^intelcorp\./, /\bintel(graphicsexperience|optane)/, /^realtek(semiconductor)?corp\./, /^nvidiacorp\./, /^wavesaudio\./, /^synapticsincorporated\./];
export function laCongCuHeThong(mucTho: unknown, ten?: unknown): boolean {
  const m = String(mucTho ?? "").trim().toLowerCase();
  if (m && MUC_CONG_CU.has(m)) return true;
  if (m && MUC_CONG_CU_MAU.some((r) => r.test(m))) return true;
  const t = String(ten ?? "").trim().toLowerCase();
  if (t && TEN_CONG_CU.some((r) => r.test(t))) return true;
  return !!m && MUC_CONG_CU.has(`${m}.exe`);      // định danh chỉ có tên tệp không đuôi («storedesktopextension»)
}

/** #780: trình duyệt — vào được trang nào do luật WEB quyết (không phải luật app), nên «chưa thêm» ở danh sách app không có nghĩa «chưa mở được». */
const TRINH_DUYET_MUC = new Set(["chrome.exe", "msedge.exe", "brave.exe", "firefox.exe", "opera.exe", "vivaldi.exe", "browser.exe", "coccoc.exe",
  "com.google.chrome", "com.microsoft.edgemac", "com.brave.browser", "com.apple.safari", "com.coccoc.coccoc", "org.mozilla.firefox",
  "com.android.chrome", "com.microsoft.emmx", "com.sec.android.app.sbrowser"]);
export const laTrinhDuyet = (mucTho: unknown) => TRINH_DUYET_MUC.has(String(mucTho ?? "").trim().toLowerCase());

/** #525/#702: lời xin Ba Mẹ thấy được — lời xin cài thành phần Windows (agent cũ gửi trước #525) không hiện ở Chờ duyệt và không được đếm.
 *  MỘT điều kiện cho danh sách Chờ duyệt (yeu-cau.ts › dsChoYc) và số «lời xin» trên avatar Con (bao-cao.ts › demYcCho). */
export const loiXinHienDuoc = (r: { loai: string; gia_tri?: string | null; ten_app?: string | null; co_luat?: boolean | null }) =>
  !(r.loai === "cai_app" && (laCongCuHeThong(r.gia_tri, r.ten_app ?? r.gia_tri) || (laTienTrinhNenWindows(r.gia_tri) && !r.co_luat)));
  // #727: + tiến trình nền (hxtsr…) — trừ khi Ba Mẹ ĐÃ đặt luật riêng cho mục đó (`co_luat`: Ba Mẹ chủ động quan tâm ⇒ vẫn hiện)
/** SQL `co_luat` cho một dòng `requests` (alias r): có luật còn hiệu lực của gia đình cho đúng mục của lời xin. */
export const SQL_CO_LUAT_YC = (r: string) => `exists (select 1 from app_rules l join children c on c.id = ${r}.child_id where l.family_id = c.family_id and l.child_id in ('', ${r}.child_id)
  and (l.het is null or l.het > now()) and regexp_replace(l.muc, '\\.exe$', '') = regexp_replace(lower(trim(${r}.gia_tri)), '\\.exe$', ''))`;

/** #1035: lời xin app / web / tệp gửi từ một máy đã gỡ khỏi nhà (dòng devices đã xoá) không còn xử lý được ⇒ không hiện ở Chờ duyệt, không đếm ở chuông /
 *  chấm tab / avatar Con. Lời xin vay sao (không phụ thuộc máy) và lời xin không gắn máy vẫn tính. Đọc thì lọc bằng điều kiện này; ghi thì `huyYcMayDaGo`
 *  đổi hẳn sang «huy» (Con xin lại từ máy mới không bị gộp vào lời xin ẩn). */
const LOAI_YC_THEO_MAY = "('mo_web', 'cai_app', 'mo_tep')";
export const SQL_YC_MAY_CON = (r: string) => `(${r}.loai not in ${LOAI_YC_THEO_MAY} or ${r}.device_id is null or exists (select 1 from devices dv where dv.id = ${r}.device_id))`;
/** Huỷ lời xin đang chờ của máy đã gỡ — một Con (`con`) hoặc một nhà (`fam`) hoặc mọi nhà. → số lời xin đã huỷ. */
export async function huyYcMayDaGo(t: (sql: string, p?: unknown[]) => Promise<unknown[]>, now: Date, o: { con?: string; fam?: string } = {}) {
  return (await t(`update requests r set trang_thai = 'huy', xu_ly_luc = $1 where r.trang_thai = 'cho' and not ${SQL_YC_MAY_CON("r")}
    ${o.con ? "and r.child_id = $2" : o.fam ? "and r.child_id in (select id from children where family_id = $2)" : ""} returning r.id`, o.con ? [now, o.con] : o.fam ? [now, o.fam] : [now])).length;
}
/** #644: tiến trình nền / thành phần của phiên Windows (đồng bộ ProcessGuard.TienTrinhHeThongPhien ở agent-win, trừ explorer / Ảnh) — tiền cảnh thoáng qua, không phải việc Con làm:
 *  không vào «Đã dùng» (máy Con, web Ba Mẹ), kể cả dòng agent cũ đã ghi — trừ khi Ba Mẹ đã đặt luật riêng cho mục đó. KHÔNG gồm explorer.exe (File Explorer là app người dùng mở). */
const TIEN_TRINH_NEN_WIN = new Set(["shellexperiencehost.exe", "lockapp.exe", "startmenuexperiencehost.exe", "searchhost.exe", "searchapp.exe", "textinputhost.exe",
  "runtimebroker.exe", "applicationframehost.exe", "sihost.exe", "ctfmon.exe", "dwm.exe", "taskhostw.exe", "fontdrvhost.exe", "csrss.exe", "winlogon.exe", "wininit.exe",
  "smss.exe", "services.exe", "lsass.exe", "svchost.exe", "dllhost.exe", "conhost.exe", "backgroundtaskhost.exe", "securityhealthsystray.exe", "logonui.exe", "consent.exe", "userinit.exe",
  "werfault.exe", "smartscreen.exe", "shellhost.exe", "useroobebroker.exe", "searchprotocolhost.exe", "searchfilterhost.exe", "audiodg.exe", "wudfhost.exe", "dashost.exe",
  "sppsvc.exe", "hxtsr.exe", "gamebarftserver.exe", "gamebarpresencewriter.exe", "gamingservices.exe", "gamingservicesnet.exe",
  // #727: trình trợ giúp của driver / Office hay gặp ở máy Con (Dolby, Office, Realtek…) — không phải app Con mở
  "dax3api.exe", "filecoauth.exe", "rsappui.exe", "sdxhelper.exe"]);
export function laTienTrinhNenWindows(mucTho: unknown): boolean {
  const m = chuanMuc(mucTho);
  return !!m && TIEN_TRINH_NEN_WIN.has(m.endsWith(".exe") ? m : `${m}.exe`);
}

/** Chuẩn hoá: chữ thường; URL ⇒ tên miền không «www.». */
export function chuanMuc(s: unknown): string {
  let t = String(s ?? "").trim().toLowerCase();
  if (!t) return "";
  if (/^[a-z]+:\/\//.test(t) || (/\.[a-z]{2,}(\/|$)/.test(t) && !t.endsWith(".exe") && !/^[a-z0-9_]+(\.[a-z0-9_]+){2,}$/.test(t) && t.includes("/"))) {
    try { t = new URL(t.includes("://") ? t : `https://${t}`).hostname; } catch { /* giữ nguyên */ }
  }
  return t.replace(/^www\./, "").slice(0, 200);
}

/** Các khoá để so: chính mục + các tên miền cha (a.b.youtube.com ⇒ b.youtube.com ⇒ youtube.com). */
const BUNDLE = /^(com|vn|org|net|io|me|tv|uk|de|jp|us|co|app|dev)\.[a-z0-9_-]+(\.[a-z0-9_-]+)+$/;
/** Dạng tên app (tệp .exe / .app, gói Android / bundle Apple com.x.y) — chinh-sach.ts › kieuMuc dùng chung. */
export const laDangApp = (muc: string) => muc.endsWith(".exe") || muc.endsWith(".app") || BUNDLE.test(muc);

export function khoaSo(muc: string) {
  const ds = [muc];
  if (muc.includes(".") && !muc.endsWith(".exe")) {
    const p = muc.split(".");
    for (let i = 1; i < p.length - 1; i++) ds.push(p.slice(i).join("."));
    // #1394: «edu» là nhãn cuối (scratch.mit.edu) — vòng trên bỏ nhãn cuối nên không ra «edu»; thêm riêng để mục tự động «edu» khớp
    // (không cho dạng app: gói «com.studio.edu» không phải trang .edu)
    if (p.length > 1 && p[p.length - 1] === "edu" && !laDangApp(muc)) ds.push("edu");
  }
  return ds;
}

// ---------------------------------------------------------------- #1394: tự động «Không tính phút» cho trang học + app học
// Ba Mẹ đã tự đặt mục đó (Tính phút / Không tính phút / bỏ khỏi danh sách — cả nhà hay riêng một Con) ⇒ theo Ba Mẹ; chưa đặt ⇒ tự động «Không tính phút».
/** Trang học: mọi tên miền đuôi `.edu` / `.edu.vn` (gồm tên miền con). Chỉ khớp ĐÚNG nhãn cuối — education.com, edu.com.vn, fakeedu.vn không khớp. */
export const TRANG_HOC_TU_DONG = ["edu", "edu.vn"] as const;
export const laTrangHocTuDong = (mucTho: unknown) => {
  const m = chuanMuc(mucTho);
  return !!m && TRANG_HOC_TU_DONG.some((d) => m === d || m.endsWith(`.${d}`));
};
export type TuDong = "trang_hoc" | "app_hoc";
type LuatAo = { child_id: string; muc: string; ten: string; loai: LoaiMuc; nhom: NhomGiaiTri; het: Date | null; tu_dong: TuDong };
/** Mục «edu» / «edu.vn» KHÔNG lưu trong app_rules: dựng trong bộ nhớ như luật CẢ NHÀ «Không tính phút» khi nhà chưa có dòng cả nhà cho đúng mục đó
 *  (Ba Mẹ đổi nhóm ⇒ dòng thật thắng; Ba Mẹ bỏ ⇒ dòng «loai_tru» giữ chỗ, không tự thêm lại). `luat` phải gồm cả dòng loai_tru của cả nhà. */
/** #1394: bỏ các dòng ảo «edu» / «edu.vn» (chỉ cho web) — dùng khi xếp APP (gói Android «com.x.edu» không được khớp mục web). */
export const boTrangHocAo = <T extends { tu_dong?: string | null }>(luat: T[]) => luat.filter((l) => l.tu_dong !== "trang_hoc");
export function themTrangHocTuDong<T extends { child_id: string; muc: string }>(luat: T[], chiMuc?: readonly string[]): (T | LuatAo)[] {
  const ao = TRANG_HOC_TU_DONG.filter((m) => (!chiMuc || chiMuc.includes(m)) && !luat.some((l) => !l.child_id && l.muc === m))
    .map((m): LuatAo => ({ child_id: "", muc: m, ten: m, loai: "hoc", nhom: "khac", het: null, tu_dong: "trang_hoc" }));
  return ao.length ? [...luat, ...ao] : luat;
}

/** App học có sẵn (gieo trong mã, như ALLOWLIST_HE_THONG) — theo ĐỊNH DANH đã biết (gói Android / bundle Apple / gói Store), KHÔNG theo tên hiển thị:
 *  tên do máy báo (lối tắt Start Menu, tên .app) Con tự đặt được ⇒ đặt tên game là «Scratch» sẽ mở game. App mới máy báo lên mà khớp ⇒ tự xếp
 *  «Không tính phút» (app-may.ts › tuXepAppHoc). Thêm định danh mới ở đây (Admin vẫn sửa được nhóm của từng nhà như mọi luật). */
// KHÔNG có tên .exe (Windows): Con đổi tên exe game thành «zoom.exe» được — app Windows Ba Mẹ tự xếp.
const MUC_APP_HOC = new Set(["org.khanacademy.android", "org.khanacademy.khanacademyapp", "org.khankids.android", "edu.mit.scratch.scratch3",
  "org.scratchjr.android", "com.duolingo", "com.duolingo.duolingoapp", "com.google.android.apps.classroom", "com.microsoft.teams", "com.microsoft.teams2",
  "us.zoom.videomeetings", "us.zoom.xos", "com.mojang.minecraftedu", "microsoft.minecrafteducationedition"]);
/** «Không tự mở»: game tự đăng ký thể loại Giáo dục — không tự xếp dù máy báo thể loại education. Minecraft Education (app học thật) không ở đây. */
const KHONG_TU_MO_MUC = new Set(["robloxplayerbeta.exe", "roblox.exe", "robloxplayerlauncher.exe", "com.roblox.robloxplayer", "com.roblox.client", "com.roblox.client.vnggames", "roblox.com"]);
const KHONG_TU_MO_TEN = new Set(["roblox", "robloxplayer"]);
export const khoaTenApp = (s: unknown) => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[^a-z0-9]/g, "");
/** Thể loại máy báo (Mac: LSApplicationCategoryType «public.app-category.education»; Store / CH Play: «Education») ⇒ «education» | null. */
export const theLoaiApp = (v: unknown): string | null => {
  const t = String(v ?? "").trim().toLowerCase().replace(/^public\.app-category\./, "").replace(/[^a-z0-9_-]/g, "").slice(0, 40);
  return t || null;
};
/** App này tự vào «Không tính phút»? (định danh trong danh sách có sẵn, hoặc thể loại Giáo dục máy báo) — trừ danh sách «không tự mở».
 *  `theLoai` chỉ nên đưa vào khi nguồn app Con không tự sửa được (app-may.ts › tuXepAppHoc bỏ ~/Applications của Mac). */
export function laAppHocTuDong(a: { muc: unknown; ten?: unknown; theLoai?: unknown }): boolean {
  const m = String(a.muc ?? "").trim().toLowerCase(), t = khoaTenApp(a.ten);
  if (!m || KHONG_TU_MO_MUC.has(m) || (t && KHONG_TU_MO_TEN.has(t))) return false;
  return MUC_APP_HOC.has(m) || theLoaiApp(a.theLoai) === "education";
}
/** #1396: nguồn cài «CH Play» máy Android báo (app_may.nha_phat_hanh = installingPackageName). */
export const CAI_TU_CH_PLAY = "com.android.vending";
/** SQL thể loại của một dòng `app_may` a + `devices` d: máy báo; không có thì thể loại CH Play đã tra (the-loai-ch-play.ts) — chỉ app cài từ CH Play. */
const LA_CH_PLAY = `d.platform = 'android' and a.nha_phat_hanh = '${CAI_TU_CH_PLAY}'`;
export const SQL_THE_LOAI = `coalesce(a.the_loai, case when ${LA_CH_PLAY} then (select c.the_loai from the_loai_ch_play c where c.goi = a.muc) end)`;
/** #1394: mục máy chủ có thể TỰ mở lại nếu dòng luật biến mất (trang .edu / .edu.vn, app học có sẵn, app máy trong nhà báo thể loại Giáo dục —
 *  cùng điều kiện app-may.ts › tuXepAppHoc) ⇒ Ba Mẹ bỏ thì phải giữ dòng «loai_tru». */
async function tuMoLaiDuoc(t: Q, fam: string, muc: string) {
  if (laTrangHocTuDong(muc) || MUC_APP_HOC.has(muc)) return true;
  // #1396: app CH Play chưa biết thể loại (chưa tra, lỗi, CH Play tạm không có) ⇒ coi như có thể (tra xong mới biết là app học) — giữ «loai_tru» để lượt tra sau không mở lại app Ba Mẹ vừa bỏ
  const r = await t<{ muc: string; ten: string; the_loai: string | null }>(`select a.muc, a.ten, coalesce(${SQL_THE_LOAI},
      case when ${LA_CH_PLAY} and not exists (select 1 from the_loai_ch_play c where c.goi = a.muc and c.kq = 'co') then 'education' end) as the_loai
    from app_may a join devices d on d.id = a.device_id
    where d.family_id = $1 and lower(a.muc) = $2 and coalesce(a.nguon, '') <> 'user-applications' limit 50`, [fam, muc]);
  return r.some((a) => laAppHocTuDong({ muc: a.muc, ten: a.ten, theLoai: a.the_loai }));
}

type KetQuaLuat = { loai: LoaiMuc | "he_thong" | "chua_phan_loai"; nhom: NhomGiaiTri | null; nguon: "he_thong" | "con" | "gia_dinh" | null };

export async function phanLoai(fam: string, con: string, mucTho: unknown, t: Q = q): Promise<KetQuaLuat> {
  const muc = chuanMuc(mucTho);
  const khoa = khoaSo(muc);
  if (laAppAiiGrow(muc) || khoa.some((k) => allowlistHieuLuc().includes(k))) return { loai: "he_thong", nhom: null, nguon: "he_thong" };
  // #1394: + «edu» / «edu.vn» tự động khi nhà chưa có dòng cả nhà cho mục đó (dòng loai_tru cả nhà cũng nằm trong kết quả ⇒ chặn mục tự động)
  const ds = themTrangHocTuDong(await t<{ child_id: string; muc: string; loai: LoaiMuc; nhom: NhomGiaiTri }>(
    `select child_id, muc, loai, nhom from app_rules where family_id = $1 and child_id in ('', $2) and muc = any($3::text[]) and (het is null or het > now())
       and loai <> 'chan'`,
    [fam, con, khoa]), laDangApp(muc) ? [] : khoa);   // dạng app (gói «vn.abc.edu.vn») không nhận mục web ảo
  // khớp cụ thể hơn thắng (mục dài hơn), luật riêng của Con thắng luật gia đình
  ds.sort((a, b) => b.muc.length - a.muc.length || (b.child_id ? 1 : 0) - (a.child_id ? 1 : 0));
  const r = ds[0];
  return r && r.loai !== LOAI_TRU ? { loai: r.loai, nhom: r.loai === "giai_tri" ? r.nhom : null, nguon: r.child_id ? "con" : "gia_dinh" } : { loai: "chua_phan_loai", nhom: null, nguon: null };
}

/** phanLoai trong bộ nhớ trên `luat` đã đọc (dsLuat) — cùng thứ tự: hệ thống → khớp cụ thể hơn → luật riêng Con → cả nhà; loai_tru ⇒ chưa xếp. */
export function phanLoaiTu(luat: { child_id: string; muc: string; loai: string; tu_dong?: string | null }[], con: string, mucTho: unknown, allow = allowlistHieuLuc()): LoaiMuc | "he_thong" | "chua_phan_loai" {
  const khoa = khoaSo(chuanMuc(mucTho));
  if (laAppAiiGrow(khoa[0]) || khoa.some((k) => allow.includes(k))) return "he_thong";
  // dạng app: bỏ cả dòng ảo «edu» / «edu.vn» có sẵn trong `luat` (dsLuat đã thêm) — gói «vn.abc.edu.vn» không khớp mục web
  const ds: { child_id: string; muc: string; loai: string }[] = laDangApp(khoa[0]) ? boTrangHocAo(luat) : themTrangHocTuDong(luat, khoa);
  const r = ds.filter((l) => l.loai !== "chan" && khoa.includes(l.muc) && (l.child_id === "" || l.child_id === con))
    .sort((a, b) => b.muc.length - a.muc.length || (b.child_id ? 1 : 0) - (a.child_id ? 1 : 0))[0];
  return r && r.loai !== LOAI_TRU ? (r.loai as LoaiMuc) : "chua_phan_loai";
}

/** #1506: bỏ app do một bộ cài đã đồng ý cài ra ⇒ bỏ luôn băm bộ cài đó (không thì chạy lại bộ cài là app cùng người ký mở được trong cửa sổ cài). */
async function boBoCaiCuaApp(t: Q, fam: string, con: string, muc: string) {
  const ds = await t<{ sha256: string }>(`select b.sha256 from bo_cai_app b join children c on c.id = b.child_id where c.family_id = $1 and b.child_id = $2 and b.muc = $3`, [fam, con, muc]);
  for (const { sha256 } of ds) {
    const r = await t<{ muc: string; con_lai: number }>(`update app_rules set bo_cai = array_remove(bo_cai, $3) where family_id = $1 and child_id = $2 and $3 = any(bo_cai)
      returning muc, coalesce(cardinality(bo_cai), 0) as con_lai`, [fam, con, sha256]);
    for (const x of r) if (!Number(x.con_lai) && x.muc !== muc) await t(`delete from app_rules where family_id = $1 and child_id = $2 and muc = $3 and loai <> 'loai_tru'`, [fam, con, x.muc]);
  }
}

/** Bỏ `muc` khỏi danh sách của MỘT Con (#262): có luật cả nhà cùng mục ⇒ ghi luật riêng «loai_tru» cho Con đó (luật cả nhà giữ nguyên cho máy
 *  dùng chung + Con khác + Con tạo sau); không có ⇒ xoá luật riêng của Con. → true nếu có thay đổi. */
export async function boMucChoCon(t: Q, fam: string, con: string, mucTho: unknown) {
  const muc = chuanMuc(mucTho);
  if (!muc) return false;
  await khoaLuat(t, fam, con, muc);
  await boBoCaiCuaApp(t, fam, con, muc);
  const caNha = (await t<{ ten: string }>(`select ten from app_rules where family_id = $1 and child_id = '' and muc = $2 and loai in ('hoc', 'giai_tri')
    and (het is null or het > now())`, [fam, muc]))[0]
    // #1394: «edu» / «edu.vn» tự động (không lưu) coi như luật cả nhà khi nhà chưa có dòng cả nhà cho mục đó
    ?? ((TRANG_HOC_TU_DONG as readonly string[]).includes(muc) && !(await t(`select 1 from app_rules where family_id = $1 and child_id = '' and muc = $2
      and (het is null or het > now())`, [fam, muc])).length
      ? { ten: muc } : undefined);
  if (caNha) {
    const r = await t(`insert into app_rules(family_id, child_id, muc, ten, loai, nhom, het) values ($1,$2,$3,$4,'loai_tru','khac',null)
      on conflict (family_id, child_id, muc) do update set loai = 'loai_tru', het = null where app_rules.loai <> 'loai_tru' returning muc`, [fam, con, muc, caNha.ten]);
    if (r.length) await xongLoiXinTheoMuc(t, fam, con, { muc, ten: caNha.ten }, { trangThai: "bo_qua" });   // #962
    return r.length > 0;
  }
  const xoa = await t<{ ten: string }>(`delete from app_rules where family_id = $1 and child_id = $2 and muc = $3 and loai <> 'loai_tru' returning ten`, [fam, con, muc]);
  if (xoa.length) await xongLoiXinTheoMuc(t, fam, con, { muc, ten: xoa[0].ten }, { trangThai: "bo_qua" });   // #962
  // #1394: trang .edu / .edu.vn, app học có sẵn bỏ khỏi danh sách ⇒ giữ dòng «loai_tru» riêng Con — xoá trắng thì mục tự động («edu» / «edu.vn»,
  // tự xếp app lần máy báo sau) lại mở nó
  if (await tuMoLaiDuoc(t, fam, muc)) {
    const r = await t(`insert into app_rules(family_id, child_id, muc, ten, loai, nhom, het) values ($1,$2,$3,$3,'loai_tru','khac',null)
      on conflict (family_id, child_id, muc) do update set loai = 'loai_tru', het = null where app_rules.loai <> 'loai_tru' returning muc`, [fam, con, muc]);
    return xoa.length > 0 || r.length > 0;
  }
  return xoa.length > 0;
}

/** #1394: bỏ một mục khỏi danh sách CẢ NHÀ (mọi đường «bỏ» / «Chặn» kiểu cũ — KHÔNG phải Hoàn tác, Hoàn tác dùng xoaLuat để về đúng trạng thái trước).
 *  Mục máy chủ tự mở lại được (app tự xếp — app_rules.tu_dong, app học có sẵn, trang .edu / .edu.vn) ⇒ giữ dòng cả nhà «loai_tru» (không tự thêm lại);
 *  mục khác ⇒ xoá như cũ. */
export async function boMucCaNha(t: Q, fam: string, mucTho: unknown) {
  const muc = chuanMuc(mucTho);
  if (!muc) throw new LoiNghiepVu("thieu_muc", "Thiếu tên ứng dụng hoặc website");
  await khoaLuat(t, fam, "", muc);
  const cu = (await t<{ tu_dong: string | null; loai: string }>(`select tu_dong, loai from app_rules where family_id = $1 and child_id = '' and muc = $2`, [fam, muc]))[0];
  if (!(cu?.tu_dong || (await tuMoLaiDuoc(t, fam, muc)))) return xoaLuat(fam, { con: "", muc }, t);
  if (cu?.loai === LOAI_TRU) return muc;
  const r = await t<{ ten: string }>(`insert into app_rules(family_id, child_id, muc, ten, loai, nhom, het) values ($1,'',$2,$2,'loai_tru','khac',null)
    on conflict (family_id, child_id, muc) do update set loai = 'loai_tru', het = null, tu_dong = null returning ten`, [fam, muc]);
  if (r.length) await xongLoiXinTheoMuc(t, fam, "", { muc, ten: r[0].ten }, { trangThai: "bo_qua" });
  return muc;
}

/** Ba Mẹ thêm / đổi nhóm một mục của danh sách (FR-02.02). `con` '' = cả gia đình. `het` = hết hạn (phê duyệt Lần này / Hôm nay — cũ).
 *  `loai`: giai_tri (Tính phút) | hoc (Không tính phút) | tinh_phut | khong_tinh_phut · «chan» (app cũ) ⇒ bỏ mục khỏi danh sách (#262). */
export async function datLuat(fam: string, b: { con?: string; muc: unknown; ten?: unknown; loai: unknown; nhom?: unknown; het?: Date | null }, t: Q = q) {
  const muc = chuanMuc(b.muc);
  if (!muc) throw new LoiNghiepVu("thieu_muc", "Thiếu tên ứng dụng hoặc website");
  if (khoaSo(muc).some((k) => allowlistHieuLuc().includes(k))) throw new LoiNghiepVu("he_thong", "Mục này thuộc danh sách hệ thống, luôn được dùng", 409);
  // app cũ «Chặn» = bỏ khỏi danh sách: của một Con ⇒ boMucChoCon (đè cả luật cả nhà cho Con đó); cả nhà ⇒ xoá luật cả nhà
  if (b.loai === "chan" || b.loai === LOAI_TRU) {
    if (b.con) { await boMucChoCon(t, fam, b.con, muc); return muc; }
    return boMucCaNha(t, fam, muc);
  }
  const loai = b.loai === "tinh_phut" ? "giai_tri" : b.loai === "khong_tinh_phut" ? "hoc" : ["hoc", "giai_tri"].includes(String(b.loai)) ? String(b.loai) : null;
  if (!loai) throw new LoiNghiepVu("loai_sai", "Chọn «Trừ sao» hoặc «Không trừ sao»");
  // «Cho phép» (màn Ứng dụng trên máy): luật hoc + nhóm cho_phep — dùng mọi lúc, không trừ điểm; thống kê màn hình tính Tiện ích (man-hinh.ts › xepMuc)
  const nhom = loai === "hoc" && b.nhom === "cho_phep" ? "cho_phep" : (NHOM_GT as string[]).includes(String(b.nhom)) ? String(b.nhom) : "khac";
  const con = b.con ?? "";
  if (con && !(await t(`select 1 from children where id = $1 and family_id = $2`, [con, fam])).length) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
  await khoaLuat(t, fam, con, muc);   // mọi đường ghi (duyệt yêu cầu, web…) cũng xếp hàng sau lượt xếp / hoàn tác đang chạy; khoá lồng nhau không sao
  // #1394: Ba Mẹ tự đặt ⇒ bỏ dấu «tự động» (tu_dong) — từ đây mục theo Ba Mẹ
  await t(`insert into app_rules(family_id, child_id, muc, ten, loai, nhom, het) values ($1,$2,$3,$4,$5,$6,$7)
           on conflict (family_id, child_id, muc) do update set ten = excluded.ten, loai = excluded.loai, nhom = excluded.nhom, het = excluded.het, tu_dong = null,
             bo_cai = case when app_rules.loai in ('hoc', 'giai_tri') and (app_rules.het is null or app_rules.het > now()) then app_rules.bo_cai end`,   // #1482: luật đã bỏ / hết hạn rồi thêm lại ⇒ băm cũ không sống lại
    [fam, con, muc, String(b.ten ?? muc).slice(0, 80), loai, nhom, b.het ?? null]);
  await xongLoiXinTheoMuc(t, fam, con, { muc, ten: b.ten }, { trangThai: "dong_y", loai, het: b.het ?? null });   // #962
  return muc;
}

/** Khoá giao dịch theo (nhà, Con, mục) — `mục` đã chuanMuc: `for update` không khoá được dòng CHƯA tồn tại — hai lượt xếp / hoàn tác một app chưa có luật
 *  sẽ cùng đọc «chưa có» rồi đè nhau. Khoá tư vấn giữ tới hết giao dịch; mọi đường ghi (datLuat, xoaLuat) và đọc-để-hoàn-tác (luatHienCo khoa)
 *  đều lấy nó (như khoá tên Con ở gia-dinh.ts). Gọi ngoài giao dịch thì khoá nhả ngay — vô hại vì khi đó chỉ có một câu ghi. */
const khoaLuat = (t: Q, fam: string, con: string, muc: string) =>
  t(`select pg_advisory_xact_lock(hashtext($1))`, [`luat-app:${fam}:${con}:${muc}`]);

/** #948: khoá danh sách của một Con trong giao dịch — thêm / đổi nhóm / bỏ (che-do-chan.ts) và duyệt lời xin app / web (yeu-cau.ts) chạy lần lượt,
 *  để «chụp trước / sau» của themVaoDanhSach không ghi trùng Nhật ký. Lấy TRƯỚC khoaLuat; lặp lại trong cùng giao dịch không sao. */
export const khoaDanhSachCon = (t: Q, fam: string, con: string) => t(`select pg_advisory_xact_lock(hashtext($1))`, [`danh-sach:${fam}:${con}`]);

/** Luật CÒN HIỆU LỰC của đúng (Con, mục) — để «Hoàn tác» khôi phục như trước. Luật đã hết hạn coi như chưa có (Hoàn tác ⇒ luat/xoa).
 *  `khoa` (chỉ trong giao dịch): giữ khoá (nhà, Con, mục) tới hết giao dịch rồi mới đọc. */
export async function luatHienCo(fam: string, con: string, mucTho: unknown, t: Q = q, khoa = false) {
  const muc = chuanMuc(mucTho);
  if (!muc) return null;
  if (khoa) await khoaLuat(t, fam, con, muc);
  const r = await t<{ muc: string; ten: string; loai: LoaiMuc; nhom: NhomGiaiTri; het: Date | null }>(
    `select muc, ten, loai, nhom, het from app_rules where family_id = $1 and child_id = $2 and muc = $3 and (het is null or het > now())`, [fam, con, muc]);
  return r[0] ?? null;
}

/** Bỏ luật của (Con, mục) — mục quay về «chưa xếp loại». Dùng cho «Hoàn tác» khi trước đó chưa có luật. */
export async function xoaLuat(fam: string, b: { con?: string; muc: unknown }, t: Q = q) {
  const muc = chuanMuc(b.muc);
  if (!muc) throw new LoiNghiepVu("thieu_muc", "Thiếu tên ứng dụng hoặc website");
  await khoaLuat(t, fam, b.con ?? "", muc);
  if (b.con) await boBoCaiCuaApp(t, fam, b.con, muc);
  const xoa = await t<{ ten: string; loai: string }>(`delete from app_rules where family_id = $1 and child_id = $2 and muc = $3 returning ten, loai`, [fam, b.con ?? "", muc]);
  if (xoa.some((x) => x.loai === "hoc" || x.loai === "giai_tri")) await xongLoiXinTheoMuc(t, fam, b.con ?? "", { muc, ten: xoa[0].ten }, { trangThai: "bo_qua" });   // #962
  return muc;
}

/** #962: khoá gộp «cùng một app» của lời xin — Paint / mspaint.exe / MSPaint ⇒ cùng khoá (ten-than-thien › mucGop); trang web theo tên miền. */
export const khoaAppXin = (v: unknown) => mucGop(chuanMuc(v)).replace(/\.exe$/, "");   // không bỏ ký tự: «Notepad++» ≠ notepad.exe

/** #962: khoá gộp lời xin trùng — app / web cùng mục của cùng Con; lời xin khác ⇒ null (không gộp). */
export const khoaGopXin = (r: { child_id?: string | null; loai: string; gia_tri?: string | null }) =>
  (r.loai === "cai_app" || r.loai === "mo_web") && r.gia_tri ? `${r.child_id ?? ""}|${r.loai === "mo_web" ? "web" : "app"}|${khoaAppXin(r.gia_tri)}` : null;
/** #962: Con xin cùng một app / web nhiều lần lúc đang chờ ⇒ MỘT lời xin (mới nhất) kèm `so_lan`. Giữ thứ tự của lần xin mới nhất trong nhóm. */
export function gopLoiXinTrung<T extends { id?: string; child_id?: string | null; loai: string; gia_tri?: string | null; created_at?: Date | string }>(ds: T[]): (T & { so_lan: number; gop_ids: string[] })[] {
  // #1054: `gop_ids` = id MỌI lời xin trong nhóm — thông báo mang id của một lần xin cũ hơn vẫn tìm ra đúng dòng ở Chờ duyệt
  const nhom = new Map<string, T & { so_lan: number; gop_ids: string[] }>();
  const ra: (T & { so_lan: number; gop_ids: string[] })[] = [];
  for (const r of ds) {
    const k = khoaGopXin(r);
    const cu = k ? nhom.get(k) : undefined;
    if (!cu) { const x = { ...r, so_lan: 1, gop_ids: r.id ? [r.id] : [] }; if (k) nhom.set(k, x); ra.push(x); continue; }
    const n = cu.so_lan + 1, ids = r.id ? [...cu.gop_ids, r.id] : cu.gop_ids;
    if (r.created_at !== undefined && cu.created_at !== undefined && new Date(r.created_at) > new Date(cu.created_at)) {
      const x = { ...r, so_lan: n, gop_ids: ids };
      ra[ra.indexOf(cu)] = x; nhom.set(k!, x);
    } else { cu.so_lan = n; cu.gop_ids = ids; }
  }
  return ra;
}

/** #962: Ba Mẹ xử lý một app / trang web qua danh sách (thêm, đổi nhóm, mở tạm, bỏ — không qua màn lời xin) ⇒ các lời xin app / web ĐANG CHỜ
 *  của đúng mục đó (Con `con`; '' = mọi Con trong nhà) coi như đã xử lý: «Cần trả lời» / số trên tab hết đứng, Con thấy kết quả (đã thêm / mở tạm /
 *  chưa thêm). Khớp theo mục (kể cả tên miền con: m.youtube.com ⇐ youtube.com) hoặc theo tên app (`ten`, lời xin theo tên «Paint»).
 *  `kq.trangThai`: dong_y (thêm / mở tạm — `het` có ⇒ mở tạm) | bo_qua (bỏ khỏi danh sách — Con xin lại được) | tu_choi (kiểu cũ «Không cho»,
 *  cùng `lyDo`) — trả lời một lời xin ở Chờ duyệt cũng đóng luôn lời xin trùng app của Con đó. → số lời xin đã đóng. */
export async function xongLoiXinTheoMuc(t: Q, fam: string, con: string, o: { muc?: string | null; ten?: unknown }, kq: { trangThai: "dong_y" | "bo_qua" | "tu_choi"; loai?: string | null;
  het?: Date | null; nguoi?: string | null; lyDo?: string | null; /** id lời xin vừa trả lời trực tiếp — không đụng lại */ boQua?: string }, now = new Date()) {
  const muc = o.muc ? chuanMuc(o.muc) : "";
  const kTen = [muc ? khoaAppXin(muc) : "", o.ten ? khoaAppXin(o.ten) : ""].filter(Boolean);
  if (!muc && !kTen.length) return 0;
  const ds = await t<{ id: string; loai: string; gia_tri: string | null; ten_app: string | null }>(
    `select r.id, r.loai, r.gia_tri, r.ten_app from requests r join children c on c.id = r.child_id
      where c.family_id = $1 and ($2::text = '' or r.child_id = $2) and r.loai in ('cai_app', 'mo_web') and r.trang_thai = 'cho'
        ${kq.boQua ? "and r.id <> $3" : ""} for update of r skip locked`, kq.boQua ? [fam, con, kq.boQua] : [fam, con]);   // cả lời xin quá hạn chưa đánh dấu: đóng luôn, vô hại · skip locked: dòng đang bị khoá = người khác đang trả lời nó (không deadlock)
  const ids = ds.filter((r) => {
    const g = chuanMuc(r.gia_tri);
    if (muc && g && (g === muc || khoaSo(g).includes(muc) || g.replace(/\.exe$/, "") === muc.replace(/\.exe$/, ""))) return true;
    return r.loai === "cai_app" && kTen.length > 0 && [r.gia_tri, r.ten_app].some((x) => x && kTen.includes(khoaAppXin(x)));
  }).map((r) => r.id);
  if (!ids.length) return 0;
  const phamVi = kq.trangThai === "dong_y" ? (kq.het ? "lan_nay" : "vinh_vien") : null;
  await t(`update requests set trang_thai = $2, xu_ly_luc = $3, nguoi_duyet = coalesce($4, nguoi_duyet), pham_vi = coalesce($5, pham_vi), phan_loai = coalesce($6, phan_loai),
            ly_do_tu_choi = coalesce($7, ly_do_tu_choi) where id = any($1::text[]) and trang_thai = 'cho'`,
    [ids, kq.trangThai, now, kq.nguoi ?? null, phamVi, kq.trangThai === "dong_y" ? kq.loai ?? null : null, kq.trangThai === "tu_choi" ? kq.lyDo ?? null : null]);
  return ids.length;
}

/** Luật còn hiệu lực của cả nhà (mọi Con) — kèm «edu» / «edu.vn» tự động (#1394, `tu_dong` = trang_hoc) khi nhà chưa có dòng cả nhà cho mục đó.
 *  `tu_dong`: app_hoc = app máy báo lên được tự xếp (app-may.ts › tuXepAppHoc) · null = Ba Mẹ đặt. */
export const dsLuat = async (fam: string, t: Q = q) =>
  themTrangHocTuDong(await t<{ child_id: string; muc: string; ten: string; loai: LoaiMuc; nhom: NhomGiaiTri; het: Date | null; tu_dong: TuDong | null; bo_cai?: string[] | null }>(
    `select child_id, muc, ten, loai, nhom, het, tu_dong, bo_cai from app_rules where family_id = $1 and (het is null or het > now()) and loai <> 'chan' order by ten`, [fam]));

/** Allowlist hệ thống hiệu lực: danh sách trong mã + mục Admin AiiLab thêm ở /admin. */
export const allowlistHieuLuc = () => (heThong.allowlistThem.length ? [...ALLOWLIST_HE_THONG, ...heThong.allowlistThem] : ALLOWLIST_HE_THONG);

/** Hoàn tác kiểu cũ (`neuLoai`): luật hiện tại còn đúng loại vừa đặt? App cũ đặt «chan» (nay = bỏ khỏi danh sách) ⇒ hiện tại là «không có» hoặc
 *  «loai_tru» cũng là đúng — Hoàn tác được, không 409. */
export function dungLoaiHoanTac(hienTai: string | undefined | null, neuLoai: unknown) {
  if (neuLoai === "chan" || neuLoai === LOAI_TRU) return !hienTai || hienTai === LOAI_TRU || hienTai === "chan";
  return hienTai === neuLoai;
}
