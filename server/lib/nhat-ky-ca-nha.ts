// «Nhật ký cả nhà» (thiết kế chốt 14/11 — bm-bao-cao-ngay/04 them-r3dsl3py, MỚI): ai cho giờ, ai duyệt, ai đổi cài đặt, con xin / nộp / đổi sao —
// đọc từ bảng events (nhat-ky.ts › ghiSuKien), dịch ra câu đời thường. Đầu màn (15/11, #265 bỏ «ngoài quy tắc»): «7 ngày qua cho vay N lần · S sao
// · <người> n · …» (= Ba Mẹ / người trông giúp cho Con vay sao; hoàn tác cho vay trừ lại).
// Sự kiện kỹ thuật (phiên chơi, nhịp máy, lệch giờ…) không hiện — Cảnh báo đã lo.
import { q } from "./db.ts";
import { gioDiaPhuong } from "./gio.ts";
import { TEN_NHOM_BM, tenCheDo } from "./chan-co-ban.ts";
import { soVN } from "./so-sao.ts";
import { laMaGoi, tenAppDep } from "./ten-app.ts";
import { cauTraLoiNv } from "./hoi-nhiem-vu.ts";

type DongNhatKy = { luc: string; ngay: string; con: string | null; tenCon: string | null; nguoi: string | null; tenNguoi: string | null;
  /** người lớn làm (kể cả khi sự kiện không ghi `nguoi`, vd gỡ máy tại máy) ⇒ app vẽ avatar Ba Mẹ, không phải avatar của Con */ baMe: boolean;
  tieu: string; phu: string; nhan: string | null; kieu: "tot" | "xau" | "cho" | "ngoai" | "thuong" };

const XIN: Record<string, string> = { vay_sao: "vay sao", them_gio: "thêm giờ", mo_web: "mở trang web", cai_app: "dùng app", mo_tep: "mở tệp trên máy", ngoai_le: "thêm giờ",
  ngoai_gio: "thêm giờ" };
/** Loại sự kiện có câu trong nhật ký (cauSuKien) — lọc trong SQL TRƯỚC limit để sự kiện kỹ thuật không chiếm chỗ. */
const LOAI_NHAT_KY = ["gui_yeu_cau", "dong_y_yeu_cau", "tu_choi_yeu_cau", "cho_vay", "tang_sao", "hoan_tac_vay", "them_gio", "hoan_tac_them_gio", "doi_sao_lay_gio", "nop_nhiem_vu",
  "duyet_nhiem_vu", "tu_duyet_nhiem_vu", "tu_choi_nhiem_vu", "can_bo_sung", "lam_lai_nhiem_vu", "hoan_tac_duyet", "giao_nhiem_vu", "doi_qua", "xac_nhan_qua",
  "huy_qua", "doi_che_do_chan", "cho_phep_app", "doi_luat_web", "dat_luat_app", "doi_gio_choi", "doi_lich", "khoa_ngay", "mo_lai", "dat_pin", "go_may", "doi_ten_may",
  "khoa_may", "mo_khoa_may", "xoa_con", "bo_qua_yeu_cau", "them_vao_danh_sach", "doi_nhom_danh_sach", "bo_khoi_danh_sach",
  // #961: đổi giờ chơi, cộng/trừ sao tay, sửa/xoá việc, thêm/xoá quà, thêm con
  "dat_gioi_han_choi", "dieu_chinh_diem", "sua_nhiem_vu", "xoa_nhiem_vu", "tao_qua", "them_qua", "xoa_qua", "tao_con",
  // #1136: câu trả lời màn «còn nhiệm vụ nào chưa làm không?» lúc mở máy · Ba Mẹ bật / tắt màn này
  "tra_loi_nhiem_vu", "doi_hoi_nhiem_vu",
  // #1461: con gửi / gửi lại kế hoạch · Ba Mẹ duyệt / nhờ sửa
  "gui_ke_hoach", "gui_lai_ke_hoach", "duyet_ke_hoach", "nho_sua_ke_hoach"];
/** Sự kiện do Con / Grow tự làm — mọi loại khác trong nhật ký là việc của người lớn. */
const LOAI_CON_LAM = new Set(["gui_yeu_cau", "doi_sao_lay_gio", "nop_nhiem_vu", "tu_duyet_nhiem_vu", "doi_qua", "tra_loi_nhiem_vu", "gui_ke_hoach", "gui_lai_ke_hoach"]);
const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const n = (v: unknown) => (typeof v === "number" ? v : Number(v) || 0);
/** #961: giới hạn giờ chơi (0 = không giới hạn) → chữ; «45 → 10 phút» khi biết số cũ. */
const GH_CHU: [string, string][] = [["gh_ngay_thuong", "T2–T6"], ["gh_cuoi_tuan", "T7, CN"], ["gh_moi_luot", "Mỗi lượt"]];
const phutGh = (v: unknown) => (n(v) > 0 ? `${n(v)} phút` : "Không giới hạn");
export function moTaDoiGioChoi(ct: Record<string, unknown>): string {
  const cu = ct.cu && typeof ct.cu === "object" ? (ct.cu as Record<string, unknown>) : null;
  return GH_CHU.filter(([k]) => ct[k] !== undefined).map(([k, chu]) => {
    const moi = phutGh(ct[k]);
    if (!cu || cu[k] === undefined) return `${chu} ${moi}`;
    const truoc = phutGh(cu[k]);
    return n(cu[k]) > 0 && n(ct[k]) > 0 ? `${chu} ${n(cu[k])} → ${moi}` : `${chu} ${truoc} → ${moi}`;
  }).join(" · ");
}

/** #1066: tên app trong nhật ký — tên tệp / mã gói («notepad.exe», «msedge.exe») ⇒ tên đẹp («Notepad», «Microsoft Edge»); tên Ba Mẹ gõ / tên miền giữ nguyên. */
export const tenMucNk = (v: unknown): string => { const t = s(v).trim(); return t && (/\.exe$/i.test(t) || laMaGoi(t)) ? tenAppDep(t) : t; };
const TEN_NEN: Record<string, string> = { windows: "Laptop", mac: "MacBook", ios: "iPad", android: "Điện thoại" };
/** Tên máy hệ điều hành / hãng tự đặt: mẫu biết trước «DESKTOP-M01CK08», «LAPTOP-7Q2», «AIIGROW-CON», «WIN-…» (toàn HOA hoặc toàn thường — «desktop-abc12»
 *  qua .local / DNS), mã máy Samsung «SM-T225». Tên Ba Mẹ đặt («PC-2», «PC-2024», «Laptop-Ken») giữ nguyên. */
const laTenMayKyThuat = (t: string) => (/^(desktop|laptop|aiigrow|win)-[a-z0-9-]+$/i.test(t) && (t === t.toUpperCase() || t === t.toLowerCase()))
  || /^SM-[A-Z]\d{3}[A-Z0-9]*$/.test(t);
/** #1066: tên máy trong nhật ký — tên Ba Mẹ đặt (tên hiện tại của máy, rồi tên lúc ghi); tên kỹ thuật ⇒ «Laptop của Bảo Anh». */
export function tenMayNk(ten: unknown, nen?: string | null, tenCon?: string | null): string {
  const t = s(ten).trim().replace(/\.local$/i, "");
  if (t && !laTenMayKyThuat(t)) return t;
  const loai = (nen && TEN_NEN[nen]) || "máy";
  return tenCon ? `${loai} của ${tenCon}` : nen && TEN_NEN[nen] ? loai : "một máy";
}
const TEN_NHOM_CU = (v: unknown): string | null => (v === "tinh_phut" || v === "khong_tinh_phut" ? TEN_NHOM_BM[v] : null);

/** Một sự kiện → câu hiển thị; null = không hiện trong nhật ký. `ai` = tên người lớn làm (null = con / Grow tự làm). */
export function cauSuKien(loai: string, ct: Record<string, unknown>, ai: string | null, o: { tenMay?: string | null } = {}):
  Pick<DongNhatKy, "tieu" | "nhan" | "kieu"> & { phu?: string } | null {
  const nguoi = ai ?? "Ba Mẹ";
  /** tên máy: tên hiện tại (nhatKyCaNha tra bảng devices) › tên lúc ghi (đã làm đẹp) */
  const may = o.tenMay || tenMayNk(ct.ten);
  switch (loai) {
    case "gui_yeu_cau": {
      if (ct.vay === true) return { tieu: `Xin vay ${n(ct.so_sao)} sao`, nhan: "Con xin", kieu: "cho", phu: ct.muc_dich === "qua" ? "để đổi quà" : "để chơi" };
      const g = tenMucNk(ct.gia_tri);
      const tieu = ct.loai === "them_gio" ? `Xin thêm ${n(ct.phut)} phút` : g ? `Xin ${ct.loai === "cai_app" ? "dùng" : ct.loai === "mo_tep" ? "mở tệp" : "mở"} ${g}` : `Xin ${XIN[s(ct.loai)] ?? "Ba Mẹ"}`;
      return { tieu, nhan: "Con xin", kieu: "cho", phu: ct.loai !== "them_gio" && ct.phut ? `${n(ct.phut)} phút` : undefined };
    }
    // đồng ý lời xin vay ⇒ dòng «cho_vay» đã nói đủ (không hiện hai dòng)
    case "dong_y_yeu_cau": return ct.vay === true ? null
      // #262: lời xin app / web ⇒ «Mẹ Lan thêm YouTube · Tính phút»
      : ct.tep === true ? { tieu: `${nguoi} cho mở tệp ${tenMucNk(ct.gia_tri) || "trên máy"}`, nhan: null, kieu: "thuong" }
      : ct.nhom ? { tieu: `${nguoi} thêm ${tenMucNk(ct.gia_tri) || "một mục"}`, nhan: TEN_NHOM_BM[ct.nhom === "khong_tinh_phut" ? "khong_tinh_phut" : "tinh_phut"], kieu: "thuong" }
      : { tieu: `${nguoi} cho ${XIN[s(ct.loai)] ?? "lời xin"}`, nhan: ct.tru_diem === true ? "Trừ sao" : null, kieu: "thuong" };
    case "bo_qua_yeu_cau": return { tieu: `${nguoi} bỏ qua lời xin ${tenMucNk(ct.gia_tri) || XIN[s(ct.loai)] || ""}`.trim(), nhan: "Bỏ qua", kieu: "thuong" };
    case "them_vao_danh_sach": {
      const ds = Array.isArray(ct.ds) ? (ct.ds as { ten?: unknown; nhom?: unknown }[]) : [];
      const ten = ds.length === 1 ? tenMucNk(ds[0]?.ten) : `${ds.length} mục`;
      const nh = ds.length === 1 && (ds[0]?.nhom === "tinh_phut" || ds[0]?.nhom === "khong_tinh_phut") ? TEN_NHOM_BM[ds[0].nhom] : null;
      return { tieu: `${nguoi} thêm ${ten} vào danh sách`, nhan: nh, kieu: "thuong" };
    }
    case "doi_nhom_danh_sach": {
      const muc = Array.isArray(ct.muc) ? (ct.muc as unknown[]).map(s) : [];
      // #1066: «Mẹ Lan đổi Microsoft Edge từ «Không trừ sao» thành «Trừ sao»» — `nhom_cu` ghi từ #1066; sự kiện cũ ⇒ «chuyển … sang «…»»
      const ten = tenMucNk(s(ct.ten) || s(ct.ten_hien) || muc[0]) || "một mục";
      const moi = ct.nhom === "khong_tinh_phut" ? TEN_NHOM_BM.khong_tinh_phut : TEN_NHOM_BM.tinh_phut, cu = TEN_NHOM_CU(ct.nhom_cu);
      return { tieu: cu && cu !== moi ? `${nguoi} đổi ${ten} từ «${cu}» thành «${moi}»` : `${nguoi} chuyển ${ten} sang «${moi}»`, nhan: null, kieu: "thuong" };
    }
    case "bo_khoi_danh_sach": {
      const muc = Array.isArray(ct.muc) ? (ct.muc as unknown[]).map(s) : [];
      return { tieu: `${nguoi} bỏ ${tenMucNk(s(ct.ten) || muc[0]) || "một mục"} khỏi danh sách`, nhan: null, kieu: "thuong" };
    }
    case "cho_vay": return { tieu: `${nguoi} cho vay ${n(ct.so_sao)} sao`, nhan: "Cho vay", kieu: "ngoai",
      phu: n(ct.no_sau) ? `đang nợ ${soVN(ct.no_sau)} sao` : undefined };
    case "tang_sao": return { tieu: `${nguoi} tặng ${n(ct.so_sao)} sao`, nhan: "Tặng sao", kieu: "thuong", phu: s(ct.ly_do) || undefined };
    case "hoan_tac_vay": return { tieu: `${nguoi} rút lại ${n(ct.so_sao)} sao đã cho vay`, nhan: null, kieu: "thuong" };
    case "tu_choi_yeu_cau": return { tieu: `${nguoi} chưa cho ${XIN[s(ct.loai)] ?? "lời xin"}`, nhan: "Chưa cho", kieu: "xau" };
    case "them_gio": return { tieu: `${nguoi} cho thêm ${n(ct.phut)} phút`, nhan: null, kieu: "thuong" };     // sự kiện cũ (trước 15/11)
    case "hoan_tac_them_gio": return { tieu: `${nguoi} rút lại ${n(ct.phut)} phút đã cho`, nhan: null, kieu: "thuong" };
    case "doi_sao_lay_gio": return { tieu: `Đổi sao lấy ${n(ct.phut)} phút`, nhan: `−${n(ct.sao)}`, kieu: "thuong" };
    case "nop_nhiem_vu": return { tieu: `Nộp «${s(ct.ten)}»`, nhan: "Chờ duyệt", kieu: "cho" };
    case "duyet_nhiem_vu": return { tieu: `${nguoi} duyệt «${s(ct.ten)}»`, nhan: `+${n(ct.diem)}`, kieu: "tot" };
    case "tu_duyet_nhiem_vu": return { tieu: `«${s(ct.ten)}» tự cộng sao`, nhan: `+${n(ct.diem)}`, kieu: "tot" };
    case "tu_choi_nhiem_vu": return { tieu: `${nguoi} chưa nhận «${s(ct.ten)}»`, nhan: null, kieu: "xau" };
    case "can_bo_sung": case "lam_lai_nhiem_vu": return { tieu: `${nguoi} nhờ làm lại «${s(ct.ten)}»`, nhan: null, kieu: "thuong" };
    case "hoan_tac_duyet": return { tieu: `${nguoi} hoàn tác duyệt «${s(ct.ten)}»`, nhan: null, kieu: "thuong" };
    case "giao_nhiem_vu": return { tieu: `${nguoi} giao «${s(ct.ten)}»`, nhan: null, kieu: "thuong" };
    case "gui_ke_hoach": return { tieu: `Gửi kế hoạch ${s(ct.khoang)}`, nhan: "Chờ duyệt", kieu: "cho", phu: `${n(ct.so_viec)} việc` };
    case "gui_lai_ke_hoach": return { tieu: `Sửa kế hoạch ${s(ct.khoang)}`, nhan: "Chờ duyệt", kieu: "cho", phu: `${n(ct.so_viec)} việc` };
    case "duyet_ke_hoach": { const bo = Array.isArray(ct.bo) ? ct.bo.length : 0;
      return { tieu: `${nguoi} duyệt kế hoạch ${s(ct.khoang)}`, nhan: null, kieu: "tot", phu: `${n(ct.so_viec)} việc${bo ? `, bỏ ${bo} việc` : ""}` }; }
    case "nho_sua_ke_hoach": return { tieu: `${nguoi} nhờ sửa kế hoạch ${s(ct.khoang)}`, nhan: null, kieu: "thuong", phu: s(ct.loi_nhan) || undefined };
    case "doi_qua": return { tieu: `Đổi quà «${s(ct.ten)}»`, nhan: `−${n(ct.diem)}`, kieu: "thuong" };
    case "xac_nhan_qua": return { tieu: `${nguoi} trao quà`, nhan: null, kieu: "tot", phu: s(ct.ten) };
    case "huy_qua": if (ct.gop_xoa) return null;   // #961: xoá quà riêng một Con còn phiếu giữ ⇒ một dòng «xoá quà» (đã ghi số sao hoàn)
    { const h = n(ct.hoan) - n(ct.go_vay); return { tieu: `${nguoi} huỷ quà «${s(ct.ten)}»`, nhan: h > 0 ? `+${h}` : null, kieu: "thuong" }; }   // #947: trừ phần ứng đã gỡ
    case "doi_che_do_chan": return { tieu: `${nguoi} bật «${tenCheDo(ct.sang)}»`, nhan: null, kieu: "thuong" };
    case "cho_phep_app": { const a = Array.isArray(ct.app) ? ct.app.length : 0; return { tieu: `${nguoi} cho dùng ${a} app`, nhan: null, kieu: "thuong" }; }
    case "doi_luat_web": return { tieu: `${nguoi} đổi trang ${s(ct.muc)}`, nhan: null, kieu: "thuong" };
    // «Chặn» không còn (#258): luật cũ «chan» = bỏ khỏi danh sách
    case "dat_luat_app": {
      const ten = tenMucNk(ct.muc) || "một app";
      const nhom = ct.loai === "giai_tri" || ct.loai === "tinh_phut" ? TEN_NHOM_BM.tinh_phut : ct.loai === "hoc" || ct.loai === "cho_phep" || ct.loai === "khong_tinh_phut" ? TEN_NHOM_BM.khong_tinh_phut : null;
      // #1066: nói rõ đổi gì — «Mẹ Lan chuyển Microsoft Edge sang «Trừ sao»»
      return { tieu: ct.loai === "chan" ? `${nguoi} bỏ ${ten} khỏi danh sách` : nhom ? `${nguoi} chuyển ${ten} sang «${nhom}»` : `${nguoi} đổi app ${ten}`, nhan: null, kieu: "thuong" };
    }
    case "doi_gio_choi": return { tieu: `${nguoi} đổi giờ chơi`, nhan: null, kieu: "thuong" };
    // #961: «Mẹ Lan đổi giờ chơi · T2–T6 45 → 10 phút»
    // sự kiện trước #961 (không có `cu`) ghi cả lần Lưu không đổi gì ⇒ không hiện
    case "dat_gioi_han_choi": return !ct.cu ? null : { tieu: `${nguoi} đổi giờ chơi`, nhan: null, kieu: "thuong", phu: moTaDoiGioChoi(ct) || undefined };
    case "dieu_chinh_diem": { const d = n(ct.delta); return d < 0
      ? { tieu: `${nguoi} trừ ${soVN(-d)} sao`, nhan: "Trừ sao", kieu: "xau", phu: s(ct.ly_do) || undefined }
      : { tieu: `${nguoi} cộng ${soVN(d)} sao`, nhan: null, kieu: "thuong", phu: s(ct.ly_do) || undefined }; }
    case "sua_nhiem_vu": return ct.khoi_phuc ? { tieu: `${nguoi} khôi phục việc «${s(ct.ten)}»`, nhan: null, kieu: "thuong" } : { tieu: ct.ten_cu ? `${nguoi} đổi tên việc «${s(ct.ten_cu)}» thành «${s(ct.ten)}»` : `${nguoi} sửa việc «${s(ct.ten)}»`, nhan: null, kieu: "thuong",
      phu: ct.diem_cu !== undefined ? `${n(ct.diem_cu)} → ${n(ct.diem)} sao` : undefined };
    case "xoa_nhiem_vu": return { tieu: `${nguoi} xoá việc «${s(ct.ten)}»`, nhan: null, kieu: "thuong" };
    case "tao_qua": return { tieu: `${nguoi} thêm quà «${s(ct.ten)}»`, nhan: null, kieu: "thuong", phu: ct.diem !== undefined ? `${n(ct.diem)} sao` : undefined };
    case "them_qua": { const ten = Array.isArray(ct.ten) ? (ct.ten as unknown[]).map(s).filter(Boolean) : [];
      return { tieu: n(ct.so) === 1 && ten.length === 1 ? `${nguoi} thêm quà «${ten[0]}»` : `${nguoi} thêm ${n(ct.so)} quà`, nhan: null, kieu: "thuong" }; }
    case "xoa_qua": return { tieu: `${nguoi} xoá quà «${s(ct.ten)}»`, nhan: null, kieu: "thuong",
      phu: ct.gop && n(ct.hoanSao) ? `hoàn ${soVN(ct.hoanSao)} sao cho con` : undefined };   // quà nhiều Con: số sao hoàn ở dòng huỷ từng phiếu
    case "tao_con": return { tieu: `${nguoi} thêm hồ sơ ${s(ct.ten) || "một bé"}`, nhan: null, kieu: "thuong",
      phu: n(ct.sao_khoi_dau) ? `tặng ${soVN(ct.sao_khoi_dau)} sao khởi đầu` : undefined };
    case "doi_lich": return null;     // giờ ngủ / giờ học đã bỏ (#258)
    case "khoa_ngay": return ct.hoanTac ? null : { tieu: `${nguoi} khoá máy`, nhan: null, kieu: "thuong" };
    case "mo_lai": return { tieu: `${nguoi} mở lại máy`, nhan: null, kieu: "thuong" };
    case "dat_pin": return { tieu: `${nguoi} đặt PIN mới`, nhan: null, kieu: "thuong" };
    case "go_may": return { tieu: `${nguoi} gỡ ${may}`, nhan: null, kieu: "thuong" };
    // tên cũ là tên kỹ thuật ⇒ «đặt tên máy «Máy học bài»» (không lộ «DESKTOP-…»)
    case "doi_ten_may": { const tu = s(ct.tu).trim(), den = s(ct.den).trim();
      return { tieu: !den || laTenMayKyThuat(den.replace(/\.local$/i, "")) ? `${nguoi} đổi tên máy` : tu && !laTenMayKyThuat(tu.replace(/\.local$/i, "")) ? `${nguoi} đổi tên máy «${tu}» thành «${den}»` : `${nguoi} đặt tên máy «${den}»`, nhan: null, kieu: "thuong" }; }
    // 14/11: khoá riêng một máy (lib/khoa-may.ts) · xoá hồ sơ Con (lib/xoa-con.ts)
    case "khoa_may": return { tieu: `${nguoi} khoá ${may}`, nhan: null, kieu: "thuong" };
    case "mo_khoa_may": return { tieu: `${nguoi} mở khoá ${may}`, nhan: null, kieu: "thuong" };
    // #1136: «Còn nhiệm vụ chưa làm: «Bài tập Toán…»» · Lúc mở máy — tên máy ở dòng phụ
    case "tra_loi_nhiem_vu": { const c = cauTraLoiNv(ct); return { ...c, phu: [c.phu, o.tenMay || (ct.ten ? may : null)].filter(Boolean).join(" · ") || undefined }; }
    case "doi_hoi_nhiem_vu": return { tieu: `${nguoi} ${ct.bat === true ? "bật" : "tắt"} «Hỏi con về nhiệm vụ khi mở máy»`, nhan: null, kieu: "thuong" };
    case "xoa_con": return { tieu: `${nguoi} xoá hồ sơ ${s(ct.ten) || "một bé"}`, nhan: null, kieu: "thuong" };
    default: return null;
  }
}

export async function nhatKyCaNha(fam: string, o: { con?: string | null; ngay?: number } = {}, now = new Date()) {
  const soNgay = Math.max(1, Math.min(30, Math.round(o.ngay ?? 7)));
  const tu = new Date(now.getTime() - soNgay * 86_400_000);
  const [ev, f, dem] = await Promise.all([
    q<{ loai: string; child_id: string | null; chi_tiet: Record<string, unknown>; nguoi: string | null; created_at: Date; ten_con: string | null; ten_nguoi: string | null;
      ten_may: string | null; nen_may: string | null }>(
      `select e.loai, e.child_id, e.chi_tiet, e.nguoi, e.created_at, c.ten as ten_con, p.ten as ten_nguoi, d.name as ten_may, d.platform as nen_may
         from events e left join children c on c.id = e.child_id left join parents p on p.id = e.nguoi
         left join devices d on d.id = e.device_id and d.family_id = e.family_id
        where e.family_id = $1 and e.created_at >= $2 and ($3::text is null or e.child_id = $3) and e.loai = any($4::text[])
        order by e.created_at desc, e.seq desc limit 200`, [fam, tu, o.con ?? null, LOAI_NHAT_KY]),
    q<{ tz: string }>(`select tz from families where id = $1`, [fam]),
    // «cho vay N lần · S sao · theo người» — đếm CẢ cửa sổ (không phụ thuộc limit danh sách); hoàn tác cho vay trừ lại
    q<{ nguoi: string; ten: string | null; so: number; sao: number }>(
      `select e.nguoi, max(p.ten) as ten, sum(case when e.loai = 'cho_vay' then 1 else -1 end)::int as so,
              sum(case when e.loai = 'cho_vay' then 1 else -1 end * coalesce((e.chi_tiet->>'so_sao')::int, 0))::int as sao
         from events e left join parents p on p.id = e.nguoi
        where e.family_id = $1 and e.created_at >= $2 and ($3::text is null or e.child_id = $3) and e.nguoi is not null
          and e.loai in ('cho_vay', 'hoan_tac_vay')
        group by e.nguoi`, [fam, tu, o.con ?? null]),
  ]);
  const tz = f[0]?.tz ?? "Asia/Ho_Chi_Minh";
  const ds: DongNhatKy[] = [];
  for (const e of ev) {
    // #1066: máy còn trong nhà ⇒ tên hiện tại (Ba Mẹ đổi tên sau vẫn đúng); tên kỹ thuật ⇒ «Laptop của <bé>»
    const ct = e.chi_tiet ?? {};
    const c = cauSuKien(e.loai, ct, e.ten_nguoi, { tenMay: e.ten_may ? tenMayNk(e.ten_may, e.nen_may, e.ten_con) : tenMayNk(ct.ten, null, e.ten_con) });
    if (!c) continue;
    const g = gioDiaPhuong(new Date(e.created_at), tz);
    const hhmm = `${String(Math.floor(g.phut / 60)).padStart(2, "0")}:${String(g.phut % 60).padStart(2, "0")}`;
    ds.push({ luc: new Date(e.created_at).toISOString(), ngay: g.ngay, con: e.child_id, tenCon: e.ten_con, nguoi: e.nguoi, tenNguoi: e.ten_nguoi, baMe: !!e.nguoi || !LOAI_CON_LAM.has(e.loai),
      tieu: c.tieu, phu: [hhmm, e.ten_con, c.phu].filter(Boolean).join(" · "), nhan: c.nhan, kieu: c.kieu });
  }
  const nguoiDs = dem.filter((x) => x.so > 0).map((x) => ({ ten: x.ten ?? "Ba Mẹ", so: x.so, sao: Math.max(0, x.sao) })).sort((a, b) => b.so - a.so);
  const choVay = { so: nguoiDs.reduce((a, x) => a + x.so, 0), sao: nguoiDs.reduce((a, x) => a + x.sao, 0), theoNguoi: nguoiDs };
  // `ngoaiQuyTac` (cũ, #265 bỏ khái niệm) = đúng số lần cho vay — app cũ còn đọc tới khi bản mới phát hành
  return { soNgay, ds, choVay, ngoaiQuyTac: { so: choVay.so, theoNguoi: nguoiDs.map((x) => ({ ten: x.ten, so: x.so })) } };
}
