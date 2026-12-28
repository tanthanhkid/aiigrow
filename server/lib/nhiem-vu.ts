// Nhiệm vụ + bằng chứng + phê duyệt (FR-03.01–03.04, Phụ lục A.1, Phụ lục C). Trạng thái lượt làm (submissions):
//   dang_lam → cho_duyet → duoc_duyet (cộng điểm) | tu_choi (lý do) | can_bo_sung (→ nộp lại → cho_duyet) | het_han
// Chống «cày»: tần suất tối đa theo ngày/tuần (đếm lượt đã nộp, theo ngày của gia đình); thời gian tối thiểu từ lúc «Bắt đầu».
// Chống bằng chứng giả: ảnh chụp trong app (máy chủ chỉ nhận ảnh mới gửi kèm lượt nộp), băm SHA-256 — trùng ảnh Con đã nộp trước ⇒ gắn cờ
// `nghi_trung` cho Ba Mẹ (không tự từ chối: Ba Mẹ là người kiểm chứng cuối, BRD 11.3).
import { createHash } from "node:crypto";
import { newId, one, q, tx, type Q } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { dauNgayUtc, dauTuan, gioDiaPhuong } from "./gio.ts";
import { thamSo } from "./cau-hinh.ts";
import { ghiDiem, khoaCon } from "./vi.ts";
import { canhBao, ghiSuKien } from "./nhat-ky.ts";
import { sauKhiDuyet, sauKhiHoanTac } from "./thanh-tich.ts";
import { hetHanLoiXin } from "./yeu-cau.ts";
import { chanLamLaiQuaHan, duSoLan, luatLamKeHoach } from "./luot-ke-hoach.ts";

export const NHOM_NV = ["doc_sach", "viec_nha", "hoc_tap", "van_dong", "ky_nang", "khac"] as const;
// 05/11 (thiết kế chốt L9): thêm «xong» (Con bấm «Xong», không cần bằng chứng). Nhận thêm bí danh khi tạo/sửa: «viet» = van_ban (viết kể lại),
// «tu_cham» = tu_dong (Học với AiiRob tự chấm) — lưu theo tên cũ để agent / khay cũ và webhook AiiRob không đổi.
export const BANG_CHUNG = ["anh", "video", "ghi_am", "van_ban", "tu_dong", "xong"] as const;
// #1159: «video» chưa nhận được (máy chủ chỉ nhận ảnh / ghi âm) ⇒ coi như «anh»: việc cũ loại video Con nộp bằng ảnh, form không còn chọn video.
const BI_DANH_BC: Record<string, string> = { viet: "van_ban", tu_cham: "tu_dong", video: "anh", ghi: "ghi_am" };
/** #1152: thứ tự chuẩn các cách nộp trong `bang_chung_ds` (so sánh / hiển thị ổn định, không theo thứ tự Ba Mẹ bấm). */
const THU_TU_BC = ["anh", "ghi_am", "van_ban", "xong", "tu_dong"];
/** #1152: chuẩn hoá danh sách cách nộp: bí danh (viet, video…) → tên lưu; bỏ giá trị lạ, trùng; `tu_dong` (AiiRob tự chấm) không đi chung cách khác.
 *  Rỗng ⇒ ["anh"] (như kiemNv cũ: giá trị lạ = ảnh). */
function chuanDsBc(ds: unknown[]): string[] {
  const co = new Set(ds.map((x) => BI_DANH_BC[String(x)] ?? String(x)).filter((x) => (BANG_CHUNG as readonly string[]).includes(x) && x !== "video"));
  if (co.has("tu_dong")) return ["tu_dong"];
  const ra = THU_TU_BC.filter((x) => co.has(x));
  return ra.length ? ra : ["anh"];
}
/** #1152: các cách Con được nộp của một việc — cột mảng `bang_chung_ds` nếu có, không thì việc cũ = mảng một phần tử `[bang_chung]`. */
export function dsBc(nv: { bang_chung: string; bang_chung_ds?: string[] | null }): string[] {
  return chuanDsBc(Array.isArray(nv.bang_chung_ds) && nv.bang_chung_ds.length ? nv.bang_chung_ds : [nv.bang_chung]);
}
export const ANH_TOI_DA = 400 * 1024;          // byte sau khi giải base64 — app nén ảnh ≤ 300 KB trước khi gửi (KE-HOACH 5.2)
const GHI_AM_TOI_DA = 2 * 1024 * 1024;  // ghi âm ≤ 2 MB (≈ 2 phút AAC 64 kbps)
/** lap_lai: mot_lan | hang_ngay | ngay_thuong (T2–T6) | cuoi_tuan | thu:1,3,5 (0 = CN). null = như cũ (mỗi ngày, theo tần suất). */
const LAP_LAI = /^(mot_lan|hang_ngay|ngay_thuong|cuoi_tuan|thu:[0-6](,[0-6]){0,6})$/;
/** Hôm nay (thứ `thu`, 0 = CN) có phải ngày làm việc này không. */
export function lapHomNay(lapLai: string | null | undefined, thu: number): boolean {
  if (!lapLai || lapLai === "hang_ngay" || lapLai === "mot_lan") return true;
  if (lapLai === "ngay_thuong") return thu >= 1 && thu <= 5;
  if (lapLai === "cuoi_tuan") return thu === 0 || thu === 6;
  return lapLai.startsWith("thu:") && lapLai.slice(4).split(",").map(Number).includes(thu);
}

type MauNv = { ten: string; mo_ta: string; nhom: string; diem: number; bang_chung: string; toi_da_ngay?: number; toi_da_tuan?: number;
  phut_toi_thieu?: number; kieu?: string; tu_duyet?: boolean };

/** Thư viện mẫu theo độ tuổi (BRD 4.3 ví dụ mặc định + Phụ lục C). */
export const MAU: Record<"nhi" | "teen", MauNv[]> = {
  nhi: [
    { ten: "Đọc 1 cuốn truyện 30 trang", mo_ta: "Đọc xong, chụp bìa và trang cuối, kể lại 3 câu.", nhom: "doc_sach", diem: 10, bang_chung: "anh", phut_toi_thieu: 20, toi_da_ngay: 1 },
    { ten: "Dọn đồ chơi", mo_ta: "Cất đồ chơi về đúng chỗ, chụp góc chơi gọn gàng.", nhom: "viec_nha", diem: 5, bang_chung: "anh", toi_da_ngay: 1 },
    { ten: "Gấp quần áo", mo_ta: "Gấp quần áo của con cho ngay ngắn.", nhom: "viec_nha", diem: 5, bang_chung: "anh", toi_da_ngay: 1 },
    { ten: "Rửa chén sau bữa ăn", mo_ta: "Rửa sạch chén, chụp bồn rửa sạch.", nhom: "viec_nha", diem: 10, bang_chung: "anh", toi_da_ngay: 3 },
    { ten: "Học 1 bài với AiiRob", mo_ta: "Học xong một bài với AiiRob — đạt là tự cộng điểm.", nhom: "hoc_tap", diem: 20, bang_chung: "tu_dong", tu_duyet: true },
    { ten: "Nhảy dây 10 phút", mo_ta: "Nhảy dây 10 phút, nhờ người lớn chụp giúp một tấm.", nhom: "van_dong", diem: 5, bang_chung: "anh", phut_toi_thieu: 10, toi_da_ngay: 1 },
    { ten: "Tự chuẩn bị cặp sách", mo_ta: "Soạn sách vở cho ngày mai.", nhom: "ky_nang", diem: 5, bang_chung: "anh", toi_da_ngay: 1 },
    { ten: "Đánh răng tối 7 ngày liền", mo_ta: "Thử thách tuần: không quên đánh răng buổi tối.", nhom: "ky_nang", diem: 30, bang_chung: "van_ban", kieu: "thu_thach", toi_da_tuan: 1 },
  ],
  teen: [
    { ten: "Đọc 1 cuốn sách 50 trang", mo_ta: "Chụp bìa + trang cuối và viết 5 câu tóm tắt.", nhom: "doc_sach", diem: 10, bang_chung: "anh", phut_toi_thieu: 20, toi_da_ngay: 1 },
    { ten: "Rửa chén sau bữa ăn", mo_ta: "Rửa sạch chén, chụp bồn rửa sạch.", nhom: "viec_nha", diem: 10, bang_chung: "anh", toi_da_ngay: 3 },
    { ten: "Lau sàn nhà", mo_ta: "Lau sàn khoảng 100 m², chụp trước và sau.", nhom: "viec_nha", diem: 10, bang_chung: "anh", toi_da_ngay: 1 },
    { ten: "Đổ rác", mo_ta: "Đổ rác và thay túi mới.", nhom: "viec_nha", diem: 5, bang_chung: "anh", toi_da_ngay: 1 },
    { ten: "Học 1 bài với AiiRob", mo_ta: "Học xong một bài với AiiRob — đạt là tự cộng điểm.", nhom: "hoc_tap", diem: 20, bang_chung: "tu_dong", tu_duyet: true },
    { ten: "Làm xong bài tập về nhà", mo_ta: "Chụp vở bài tập đã làm.", nhom: "hoc_tap", diem: 10, bang_chung: "anh", toi_da_ngay: 1 },
    { ten: "Chạy bộ hoặc đạp xe 30 phút", mo_ta: "Vận động 30 phút, chụp ảnh hoặc ảnh đồng hồ.", nhom: "van_dong", diem: 10, bang_chung: "anh", phut_toi_thieu: 30, toi_da_ngay: 1 },
    { ten: "Nấu 1 món cho gia đình", mo_ta: "Tự nấu một món đơn giản, chụp món ăn.", nhom: "ky_nang", diem: 20, bang_chung: "anh", toi_da_tuan: 2 },
    { ten: "Một tuần không ngoại lệ", mo_ta: "Thử thách tuần: không xin ngoại lệ nào.", nhom: "ky_nang", diem: 30, bang_chung: "van_ban", kieu: "thu_thach", toi_da_tuan: 1 },
  ],
};

type Nv = { id: string; family_id: string; ten: string; mo_ta: string; nhom: string; diem: number; bang_chung: string; bang_chung_ds?: string[] | null; kieu: string;
  toi_da_ngay: number | null; toi_da_tuan: number | null; phut_toi_thieu: number; tu_duyet: boolean; giao_cho: string | null; han: Date | null; bat: boolean;
  hinh?: string | null; lap_lai?: string | null; gio_nhac?: string | null; bo?: string | null;
  /** #1461: việc của «Kế hoạch của con» (ke-hoach.ts) — không phải nhiệm vụ thường, mọi danh sách ở đây lọc bỏ */ ke_hoach_id?: string | null };

/** #433 B5: việc TỰ DUYỆT do Ba Mẹ tạo (vd «Bấm Xong» tự cộng sao) mà không đặt «tối đa mỗi ngày» ⇒ vẫn chỉ nhận sao tối đa chừng này lượt/ngày —
 *  không thì Con bấm Bắt đầu → Xong liên tục để lấy sao vô hạn. Việc AiiRob tự chấm (`tu_dong`) không áp: một lần mỗi bài (ref) đã chặn. */
export const TU_DUYET_TOI_DA_NGAY = 3;
/** Số lượt tối đa mỗi ngày thực tế của một việc (null = không giới hạn). */
const toiDaNgay = (nv: Pick<Nv, "toi_da_ngay" | "tu_duyet" | "bang_chung">) =>
  nv.toi_da_ngay ?? (nv.tu_duyet && nv.bang_chung !== "tu_dong" ? TU_DUYET_TOI_DA_NGAY : null);

/** Tên nhiệm vụ tối thiểu (sau trim) — QA 24/10: có 4 nhiệm vụ tên chỉ là «1». App Ba Mẹ chép hằng số này ở mobile/src/lib/api.ts › TEN_NV_TOI_THIEU (đổi thì đổi cả hai). */
const TEN_NV_TOI_THIEU = 3;
/** Tên dài nhất — 90 để việc dài nhất của danh mục «Giúp Ba Mẹ» (danh-muc-viec.ts, ~70 ký tự) không bị cắt (cắt thì trùng tên không nhận ra). */
const TEN_NV_TOI_DA = 90;

function kiemNv(b: Record<string, unknown>, kiemDoDai = true) {
  const ten = String(b.ten ?? "").trim().slice(0, TEN_NV_TOI_DA);
  if (!ten) throw new LoiNghiepVu("thieu_ten", "Đặt tên nhiệm vụ");
  if (kiemDoDai && [...ten].length < TEN_NV_TOI_THIEU) throw new LoiNghiepVu("ten_ngan", `Tên nhiệm vụ cần ít nhất ${TEN_NV_TOI_THIEU} ký tự để Con hiểu việc cần làm`);
  const diem = Math.round(Number(b.diem));
  if (!Number.isInteger(diem) || diem < 1 || diem > 1000) throw new LoiNghiepVu("diem_sai", "Điểm thưởng là số nguyên từ 1");
  const nhom = (NHOM_NV as readonly string[]).includes(String(b.nhom)) ? String(b.nhom) : "khac";
  // #1152: nhận `bang_chung_ds` (mảng — app mới) hoặc `bang_chung` (một giá trị — khay / agent / app cũ; mảng cũng nhận). Lưu: bang_chung = cách đầu,
  //   bang_chung_ds = mảng khi có từ hai cách (một cách ⇒ null, dòng giống hệt việc cũ).
  const ds = chuanDsBc(Array.isArray(b.bang_chung_ds) && b.bang_chung_ds.length ? b.bang_chung_ds : Array.isArray(b.bang_chung) ? b.bang_chung : [b.bang_chung]);
  const so = (v: unknown, max: number) => (v === null || v === undefined || v === "" ? null : Math.min(max, Math.max(1, Math.round(Number(v)) || 1)));
  const lapLai = b.lap_lai === null || b.lap_lai === undefined || b.lap_lai === "" ? null : String(b.lap_lai);
  if (lapLai !== null && !LAP_LAI.test(lapLai)) throw new LoiNghiepVu("lap_lai_sai", "Chọn lặp lại: một lần, hằng ngày, ngày thường, cuối tuần hoặc các thứ");
  const gioNhac = b.gio_nhac === null || b.gio_nhac === undefined || b.gio_nhac === "" ? null : String(b.gio_nhac);
  if (gioNhac !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(gioNhac)) throw new LoiNghiepVu("gio_nhac_sai", "Giờ nhắc chưa đúng (HH:MM)");
  return {
    ten, diem, nhom, bang_chung: ds[0], bang_chung_ds: ds.length > 1 ? ds : null, mo_ta: String(b.mo_ta ?? "").trim().slice(0, 300),
    // «Một lần» của lặp lại = kiểu mot_lan (một lượt được duyệt là xong)
    kieu: lapLai === "mot_lan" ? "mot_lan" : ["thuong", "mot_lan", "thu_thach"].includes(String(b.kieu)) ? String(b.kieu) : "thuong",
    hinh: b.hinh === null || b.hinh === undefined ? null : String(b.hinh).trim().slice(0, 40) || null,
    lap_lai: lapLai, gio_nhac: gioNhac, bo: b.bo ? String(b.bo).slice(0, 40) : null,
    toi_da_ngay: so(b.toi_da_ngay, 20), toi_da_tuan: so(b.toi_da_tuan, 50),
    phut_toi_thieu: Math.min(120, Math.max(0, Math.round(Number(b.phut_toi_thieu ?? 0)) || 0)),
    tu_duyet: b.tu_duyet === true,
  };
}

/** `tuMau`: tạo từ mẫu (AiiLab soạn, kể cả mẫu riêng admin) — không chặn tên ngắn, để áp mẫu không gãy giữa chừng. */
export async function taoNv(fam: string, b: Record<string, unknown>, nguoi?: string, t: Q = q, tuMau = false) {
  const v = kiemNv(b, !tuMau);
  const giao = b.giao_cho ? String(b.giao_cho) : null;
  if (giao && !(await t(`select 1 from children where id = $1 and family_id = $2`, [giao, fam])).length)
    throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
  const han = b.han ? new Date(String(b.han)) : null;
  if (han && !Number.isFinite(han.getTime())) throw new LoiNghiepVu("han_sai", "Hạn hoàn thành chưa đúng");
  const id = newId();
  await t(`insert into tasks(id, family_id, ten, mo_ta, nhom, diem, bang_chung, kieu, toi_da_ngay, toi_da_tuan, phut_toi_thieu, tu_duyet, giao_cho, han,
             hinh, lap_lai, gio_nhac, bo, bang_chung_ds)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19)`,
    [id, fam, v.ten, v.mo_ta, v.nhom, v.diem, v.bang_chung, v.kieu, v.toi_da_ngay, v.toi_da_tuan, v.phut_toi_thieu, v.tu_duyet, giao, han,
      v.hinh, v.lap_lai, v.gio_nhac, v.bo, v.bang_chung_ds]);
  if (giao) await ghiSuKien(fam, "giao_nhiem_vu", { ten: v.ten, diem: v.diem }, { con: giao, nguoi }, t);
  return id;
}

const chuanTen = (t: string) => t.normalize("NFC").trim().replace(/\s+/g, " ").toLowerCase();

/** Tên việc (không phân biệt hoa thường/khoảng trắng thừa) đã có ở một trong các Con (hoặc việc giao cả nhà) ⇒ ném `trung_ten` 409 — Ba Mẹ bấm đúp/gõ lại thì không ra việc thứ hai (#756). */
export async function chanTrungTen(fam: string, ten: unknown, cons: (string | null)[], t: Q = q) {
  const tenChuan = chuanTen(String(ten ?? "").slice(0, TEN_NV_TOI_DA));
  if (!tenChuan) return;
  const co = await t<{ ten: string; giao_cho: string | null }>(`select ten, giao_cho from tasks where family_id = $1 and bat and ke_hoach_id is null`, [fam]);
  const trung = co.filter((x) => chuanTen(x.ten) === tenChuan && (x.giao_cho === null || cons.includes(null) || cons.includes(x.giao_cho)));
  if (!trung.length) return;
  const e = new LoiNghiepVu("trung_ten", `Đã có việc «${trung[0].ten.trim()}» — thêm nữa thì con sẽ nhận hai việc giống nhau`, 409);
  e.them = { ten: trung[0].ten };
  throw e;
}

/** Áp mẫu theo tuổi cho gia đình (bỏ qua nhiệm vụ trùng tên đã có). → số nhiệm vụ đã tạo. */
export async function apDungMau(fam: string, nhom: "nhi" | "teen") {
  const co = new Set((await q<{ ten: string }>(`select ten from tasks where family_id = $1 and ke_hoach_id is null`, [fam])).map((x) => x.ten));
  let n = 0;
  const { mauRiengDangBat } = await import("./admin.ts");   // động: admin.ts import nhiem-vu.ts
  const rieng = (await mauRiengDangBat())[nhom] as unknown as MauNv[];
  for (const m of [...MAU[nhom], ...rieng]) if (!co.has(m.ten)) { await taoNv(fam, { ...m }, undefined, q, true); co.add(m.ten); n++; }
  return n;
}

/** `nguoi` (#961): Ba Mẹ sửa ⇒ nhật ký cả nhà «đổi tên việc» / «sửa việc» / «xoá việc» (xoá = tắt việc đang bật). */
export async function suaNv(fam: string, id: string, b: Record<string, unknown>, t: Q = q, nguoi?: string | null) {
  const cu = (await t<Nv>(`select * from tasks where id = $1 and family_id = $2 and ke_hoach_id is null`, [id, fam]))[0];
  if (!cu) throw new LoiNghiepVu("khong_thay", "Không thấy nhiệm vụ", 404);
  // nhiệm vụ cũ tên ngắn (trước luật 3 ký tự) vẫn sửa điểm / tắt được: chỉ kiểm độ dài khi Ba Mẹ đổi tên
  const doiTen = b.ten !== undefined && String(b.ten ?? "").trim().slice(0, TEN_NV_TOI_DA) !== cu.ten;
  // bỏ «Một lần» (lap_lai khác mot_lan) mà không gửi kieu ⇒ không còn là việc một lần
  const boMotLan = b.lap_lai !== undefined && b.lap_lai !== "mot_lan" && b.kieu === undefined && cu.kieu === "mot_lan";
  // #1152: app / khay cũ chỉ gửi `bang_chung` (một cách) ⇒ thay cả danh sách cũ (không để bang_chung_ds của dòng cũ đè lên lựa chọn mới)
  const boDs = b.bang_chung !== undefined && b.bang_chung_ds === undefined ? { bang_chung_ds: null } : {};
  const v = kiemNv({ ...cu, ...b, ...boDs, ...(boMotLan ? { kieu: "thuong" } : {}) }, doiTen);
  const batMoi = b.bat === undefined ? cu.bat : b.bat === true;
  await t(`update tasks set ten=$2, mo_ta=$3, nhom=$4, diem=$5, bang_chung=$6, kieu=$7, toi_da_ngay=$8, toi_da_tuan=$9, phut_toi_thieu=$10,
           tu_duyet=$11, bat=$12, hinh=$13, lap_lai=$14, gio_nhac=$15, bo=$16, bang_chung_ds=$17 where id = $1`,
    [id, v.ten, v.mo_ta, v.nhom, v.diem, v.bang_chung, v.kieu, v.toi_da_ngay, v.toi_da_tuan, v.phut_toi_thieu, v.tu_duyet, batMoi,
      v.hinh, v.lap_lai, v.gio_nhac, v.bo, v.bang_chung_ds]);
  // #961: một dòng nhật ký cho mỗi lần Ba Mẹ sửa / xoá (so giá trị cũ, không ghi khi không đổi gì)
  const o = { con: cu.giao_cho ?? null, nguoi: nguoi ?? null };
  if (cu.bat && !batMoi) { await ghiSuKien(fam, "xoa_nhiem_vu", { ten: cu.ten }, o, t); return; }
  if (!cu.bat && batMoi) await ghiSuKien(fam, "sua_nhiem_vu", { ten: v.ten, khoi_phuc: true }, o, t);
  const k = (x: unknown) => JSON.stringify(x ?? null);
  const COT = ["ten", "mo_ta", "nhom", "diem", "bang_chung", "bang_chung_ds", "kieu", "toi_da_ngay", "toi_da_tuan", "phut_toi_thieu", "tu_duyet", "hinh", "lap_lai", "gio_nhac", "bo"] as const;
  // so với bản cũ ĐÃ chuẩn hoá cùng cách (dòng cũ: bí danh bằng chứng, nhóm lạ…) ⇒ Lưu không đổi gì không ra «sửa việc»
  let cuChuan: unknown = cu;
  try { cuChuan = kiemNv({ ...cu }, false); } catch { /* dòng cũ không qua kiểm ⇒ so bản thô */ }
  const vv = v as unknown as Record<string, unknown>, cc = cuChuan as Record<string, unknown>;
  if (!COT.some((c) => k(vv[c]) !== k(cc[c]))) return;
  await ghiSuKien(fam, "sua_nhiem_vu", { ten: v.ten, ...(v.ten !== cu.ten ? { ten_cu: cu.ten } : {}), ...(v.diem !== cu.diem ? { diem_cu: cu.diem, diem: v.diem } : {}) }, o, t);
}

/** POST nhiem-vu/:id/luu {sua?, apCho?: id Con[]} — «Lưu việc» ở màn Sửa việc (thiết kế 14/11 bm-viec-duyet/06) trong MỘT giao dịch (review PR #243):
 *  sửa các trường đã đổi (như POST nhiem-vu/:id), rồi «Áp cho»: mỗi việc của máy chủ thuộc MỘT Con (hoặc cả nhà) ⇒ Con mới chọn nhận một BẢN SAO
 *  chép đủ mọi cột của việc (giữ `bang_chung` + `bang_chung_ds` (#1152) / `tu_duyet` gốc — việc AiiRob tự chấm vẫn `tu_dong`, không thành «Bấm Xong» tự cộng sao); Con đã có
 *  việc đang bật cùng tên (của riêng Con hoặc cả nhà) thì bỏ qua; con của việc này (hoặc «cả nhà») không còn trong danh sách ⇒ tắt việc này.
 *  → {ok, taoMoi, tat}. `apCho` rỗng ⇒ 400 `chua_chon`; id Con lạ ⇒ 404. */
export async function luuNv(fam: string, id: string, b: { sua?: unknown; apCho?: unknown }, nguoi?: string) {
  return tx(async (t) => {
    const sua = b.sua && typeof b.sua === "object" ? (b.sua as Record<string, unknown>) : {};
    if (Object.keys(sua).length) await suaNv(fam, id, sua, t, nguoi);
    const v = (await t<Nv>(`select * from tasks where id = $1 and family_id = $2 and ke_hoach_id is null`, [id, fam]))[0];
    if (!v) throw new LoiNghiepVu("khong_thay", "Không thấy nhiệm vụ", 404);
    if (b.apCho === undefined || b.apCho === null) return { ok: true, taoMoi: 0, tat: false };
    const ap = [...new Set((Array.isArray(b.apCho) ? b.apCho : [b.apCho]).map(String))];
    if (!ap.length) throw new LoiNghiepVu("chua_chon", "Chọn ít nhất một con");
    if ((await t(`select id from children where family_id = $1 and id = any($2::text[])`, [fam, ap])).length !== ap.length)
      throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
    const giu = !!v.giao_cho && ap.includes(v.giao_cho);
    const co = await t<{ id: string; ten: string; giao_cho: string | null }>(`select id, ten, giao_cho from tasks where family_id = $1 and bat and ke_hoach_id is null and id <> $2`, [fam, id]);
    const moi = ap.filter((c) => c !== (giu ? v.giao_cho : null) && !co.some((x) => x.ten === v.ten && (x.giao_cho === c || x.giao_cho === null)));
    for (const c of moi) {
      const banSao = await taoNv(fam, { ten: v.ten, mo_ta: v.mo_ta, nhom: v.nhom, diem: v.diem, bang_chung: v.bang_chung, bang_chung_ds: v.bang_chung_ds, kieu: v.kieu, toi_da_ngay: v.toi_da_ngay,
        toi_da_tuan: v.toi_da_tuan, phut_toi_thieu: v.phut_toi_thieu, tu_duyet: v.tu_duyet, hinh: v.hinh, lap_lai: v.lap_lai, gio_nhac: v.gio_nhac, bo: v.bo,
        han: v.han, giao_cho: c }, nguoi, t, true);
      // #433 B6: lượt Con này đã làm trên việc gốc (cả nhà) đi theo bản sao của Con — việc «một lần» đã xong vẫn là đã xong,
      // tần suất hôm nay / tuần này vẫn đếm đúng (không thì bản sao mới = làm lại từ đầu, nhận sao thêm)
      await t(`update submissions set task_id = $2 where task_id = $1 and child_id = $3`, [id, banSao, c]);
    }
    if (!giu) {
      // Con được chọn mà đã có việc RIÊNG cùng tên (nên không tạo bản sao) ⇒ lượt của Con trên việc gốc sắp tắt chuyển sang việc riêng đó (B6)
      for (const c of ap) {
        const rieng = co.find((x) => x.ten === v.ten && x.giao_cho === c);
        if (rieng && !moi.includes(c)) await t(`update submissions set task_id = $2 where task_id = $1 and child_id = $3`, [id, rieng.id, c]);
      }
      await t(`update tasks set bat = false where id = $1`, [id]);
    }
    return { ok: true, taoMoi: moi.length, tat: !giu };
  });
}

async function tz(fam: string, t: Q = q) {
  return ((await t<{ tz: string }>(`select tz from families where id = $1`, [fam]))[0]?.tz) ?? "Asia/Ho_Chi_Minh";
}

/** Số lượt đã nộp (đang chờ / được duyệt / cần bổ sung) hôm nay và tuần này của Con cho một nhiệm vụ — theo giờ gia đình. */
async function demLuot(t: Q, con: string, task: string, tzg: string, now = new Date()) {
  const ngay = gioDiaPhuong(now, tzg).ngay;
  const r = (await t<{ ngay: number; tuan: number; tong: number; moi_luc: number }>(
    `select count(*) filter (where nop_luc >= $3)::int as ngay, count(*) filter (where nop_luc >= $4)::int as tuan,
            count(*) filter (where trang_thai = 'duoc_duyet')::int as tong, count(*)::int as moi_luc
     from submissions where child_id = $1 and task_id = $2 and trang_thai in ('cho_duyet', 'duoc_duyet', 'can_bo_sung', 'lam_lai')`,
    [con, task, dauNgayUtc(ngay, tzg), dauNgayUtc(dauTuan(ngay), tzg)]))[0];
  return r;
}

type NvCuaCon = Nv & { trang_thai_con: "san_sang" | "dang_lam" | "can_bo_sung" | "du_hom_nay" | "du_tuan" | "da_xong";
  luot_dang: string | null; hom_nay: number; dang_cho: number;
  /** 05/11: sao = diem · lam_lai = Ba Mẹ «Nhờ làm lại» (trang_thai_con giữ «can_bo_sung» cho khay cũ) · tu_cham = Học với AiiRob tự chấm */
  sao: number; lam_lai: boolean; ly_do: string | null; loi_nhan: string | null; tu_cham: boolean;
  /** #433 B12: lượt hôm nay Ba Mẹ từ chối (lý do + lúc) — null khi không có / Con đã nộp lượt mới */
  tu_choi: { ly_do: string | null; luc: string } | null };

/** Danh sách «Làm gì để có sao» của Con: nhiệm vụ đang bật, mở cho mọi Con hoặc giao riêng cho Con này, hôm nay đúng lịch lặp lại, kèm trạng thái.
 *  `o.kemTuCham`: kèm việc AiiRob tự chấm (màn mới hiện nút «Mở Học với AiiRob»; khay / app cũ không kèm vì không nộp được). */
export async function nvCuaCon(con: string, now = new Date(), o: { kemTuCham?: boolean } = {}): Promise<NvCuaCon[]> {
  const c = await one<{ family_id: string }>(`select family_id from children where id = $1`, [con]);
  if (!c) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
  const tzg = await tz(c.family_id);
  const thu = gioDiaPhuong(now, tzg).thu;
  const ds = (await q<Nv>(`select * from tasks where family_id = $1 and bat and ke_hoach_id is null and (giao_cho is null or giao_cho = $2)
                          and (han is null or han > now()) and ($3 or bang_chung <> 'tu_dong') order by created_at`, [c.family_id, con, o.kemTuCham === true]))
  const ra: NvCuaCon[] = [];
  // #433 B12: lượt gần nhất của mỗi việc — MỘT câu cho cả danh sách (không thêm một vòng DB mỗi việc)
  const cuoiDs = new Map((await q<{ task_id: string; trang_thai: string; ly_do: string | null; duyet_luc: Date | null }>(
    `select distinct on (task_id) task_id, trang_thai, ly_do, duyet_luc from submissions where child_id = $1 and task_id = any($2::text[])
      order by task_id, created_at desc`, [con, ds.map((x) => x.id)])).map((r) => [r.task_id, r]));
  const dauNgay = dauNgayUtc(gioDiaPhuong(now, tzg).ngay, tzg);
  for (const nv of ds) {
    const d = await demLuot(q, con, nv.id, tzg, now);
    // lượt ĐANG LÀM / CẦN BỔ SUNG / LÀM LẠI là việc dở của Con; lượt đã nộp chờ duyệt không chặn làm lượt kế (trong giới hạn tần suất)
    const dang = await one<{ id: string; trang_thai: string; ly_do: string | null; loi_nhan: string | null }>(
      `select id, trang_thai, ly_do, loi_nhan from submissions where child_id = $1 and task_id = $2 and trang_thai in ('dang_lam', 'can_bo_sung', 'lam_lai')
       order by created_at desc limit 1`, [con, nv.id]);
    // ngoài ngày lặp lại ⇒ ẩn, TRỪ khi Con còn lượt dở (đang làm / bổ sung / làm lại) — không để việc kẹt tới ngày lặp kế
    if (!dang && !lapHomNay(nv.lap_lai, thu)) continue;
    const cho = (await one<{ n: number }>(`select count(*)::int as n from submissions where child_id = $1 and task_id = $2 and trang_thai = 'cho_duyet'`, [con, nv.id]))!.n;
    let tt: NvCuaCon["trang_thai_con"] = "san_sang";
    const toiDa = toiDaNgay(nv);
    if (nv.kieu === "mot_lan" && d.tong > 0) tt = "da_xong";
    else if (dang) tt = (dang.trang_thai === "lam_lai" ? "can_bo_sung" : dang.trang_thai) as NvCuaCon["trang_thai_con"];
    // «một lần» đã nộp, đang chờ Ba Mẹ duyệt ⇒ không còn «Nhận việc» (dùng giá trị khay 0.2.0/0.2.1 đã biết)
    else if (nv.kieu === "mot_lan" && d.moi_luc > 0) tt = "du_hom_nay";
    else if (toiDa && d.ngay >= toiDa) tt = "du_hom_nay";
    else if (nv.toi_da_tuan && d.tuan >= nv.toi_da_tuan) tt = "du_tuan";
    // #433 B12: lượt gần nhất hôm nay bị Ba Mẹ TỪ CHỐI (không phải «Nhờ làm lại») ⇒ Con thấy lý do trên việc đó; nộp lượt mới thì thôi hiện
    const cuoi = dang ? null : cuoiDs.get(nv.id);
    const tuChoi = cuoi?.trang_thai === "tu_choi" && cuoi.duyet_luc && new Date(cuoi.duyet_luc) >= dauNgay
      ? { ly_do: cuoi.ly_do, luc: new Date(cuoi.duyet_luc).toISOString() } : null;
    if (tt !== "da_xong") ra.push({ ...nv, trang_thai_con: tt, luot_dang: dang?.id ?? null, hom_nay: d.ngay, dang_cho: cho, sao: nv.diem,
      lam_lai: dang?.trang_thai === "lam_lai", ly_do: dang && dang.trang_thai !== "dang_lam" ? dang.ly_do : null, loi_nhan: dang?.loi_nhan ?? null,
      tu_cham: nv.bang_chung === "tu_dong", tu_choi: tuChoi, toi_da_ngay: toiDa, bang_chung_ds: dsBc(nv) });
  }
  return ra;
}

/** Con bấm «Bắt đầu». Đang có lượt dở cho nhiệm vụ này ⇒ trả lượt đó (bấm lại không tạo lượt mới).
 *  #1464: việc của «Kế hoạch của con» theo luật riêng (luot-ke-hoach.ts: ngày đầu, ngày cuối, tổng số lần), không theo hạn / tần suất của nhiệm vụ thường. */
export async function batDau(con: string, taskId: string, now = new Date()) {
  return tx(async (t) => {
    const fam = await khoaCon(t, con);
    const nv = (await t<Nv>(`select * from tasks where id = $1 and family_id = $2 and bat and (giao_cho is null or giao_cho = $3)`, [taskId, fam, con]))[0];
    if (!nv) throw new LoiNghiepVu("khong_thay", "Không thấy nhiệm vụ", 404);
    if (nv.bang_chung === "tu_dong") throw new LoiNghiepVu("tu_dong", "Nhiệm vụ này tự cộng điểm khi con học xong với AiiRob", 409);
    const kh = nv.ke_hoach_id ? await luatLamKeHoach(t, con, taskId, now) : null;
    if (!kh && nv.han && new Date(nv.han) <= now) throw new LoiNghiepVu("qua_han", "Nhiệm vụ đã hết hạn", 409);
    // kế hoạch: bài Ba Mẹ nhờ làm lại trước, rồi mới tới lượt đang làm dở
    const dang = (await t<{ id: string; trang_thai: string }>(
      `select id, trang_thai from submissions where child_id = $1 and task_id = $2 and trang_thai in ('dang_lam', 'can_bo_sung', 'lam_lai')
       order by ($3::boolean and trang_thai = 'dang_lam'), created_at desc, id limit 1`, [con, taskId, !!kh]))[0];
    if (dang && !(kh?.du && dang.trang_thai === "dang_lam")) return dang.id;
    if (kh?.du) throw duSoLan(kh.soLan);
    if (!kh) {
      const d = await demLuot(t, con, taskId, await tz(fam, t), now);
      if (nv.kieu === "mot_lan" && d.moi_luc > 0) throw new LoiNghiepVu("da_xong", "Con đã làm nhiệm vụ này rồi", 409);
      const toiDa = toiDaNgay(nv);
      if (toiDa && d.ngay >= toiDa) throw new LoiNghiepVu("du_hom_nay", "Hôm nay đã đủ, mai làm tiếp nhé", 409);
      if (nv.toi_da_tuan && d.tuan >= nv.toi_da_tuan) throw new LoiNghiepVu("du_tuan", "Tuần này đã đủ, tuần sau làm tiếp nhé", 409);
    }
    const id = newId();
    await t(`insert into submissions(id, task_id, child_id, trang_thai, bat_dau_luc) values ($1,$2,$3,'dang_lam',$4)`, [id, taskId, con, now]);
    await ghiSuKien(fam, "bat_dau_nhiem_vu", { ten: nv.ten }, { con }, t);          // Ba Mẹ thấy «Con đã nhận việc» (khay học viên / app Con)
    return id;
  });
}

export type AnhNop = { mime?: string; base64?: string; /** #1460: "chup" | "thu_vien" (app Con mới gửi; thiếu / lạ ⇒ lưu null) */ nguon?: unknown };

/** Con nộp bằng chứng (từ «Đang làm», «Cần bổ sung» hoặc «Làm lại»). Tự duyệt nếu nhiệm vụ bật tự duyệt. → {trang_thai, nghi_trung}.
 *  05/11: `ghiAm` = một bản ghi âm (audio/*, ≤ 2 MB) cho việc «ghi_am» (vd Đọc sách); «xong» không cần bằng chứng.
 *  #1152: việc có nhiều cách nộp (`dsBc`) — app Con mới gửi `cach` (anh | ghi_am | van_ban | xong; bí danh viet / ghi / video nhận): cách không nằm
 *  trong danh sách Ba Mẹ tick, hoặc kèm ảnh / ghi âm mà Ba Mẹ không cho cách đó ⇒ 409 `cach_khong_duoc`; rồi chỉ kiểm bằng chứng của cách đã chọn.
 *  Không gửi `cach` (khay / app cũ) ⇒ nhận khi bằng chứng đủ cho MỘT cách bất kỳ trong danh sách (việc một cách: y như trước). */
export async function nop(con: string, subId: string, b: { anh?: AnhNop[]; ghiChu?: unknown; ghiAm?: AnhNop | null; batBuocGhiAm?: boolean; cach?: unknown }, now = new Date()) {
  const anh = (Array.isArray(b.anh) ? b.anh : []).slice(0, 3).map((a) => {
    const mime = /^image\/(jpeg|png|webp)$/.test(String(a?.mime)) ? String(a.mime) : null;
    const buf = Buffer.from(String(a?.base64 ?? ""), "base64");
    if (!mime || !buf.length) throw new LoiNghiepVu("anh_sai", "Ảnh chưa đọc được — chụp lại nhé");
    if (buf.length > ANH_TOI_DA) throw new LoiNghiepVu("anh_qua_lon", "Ảnh lớn quá — chụp lại nhé", 413);
    return { mime, buf, bam: createHash("sha256").update(buf).digest("hex"), nguon: a?.nguon === "chup" || a?.nguon === "thu_vien" ? String(a.nguon) : null };
  });
  if (b.ghiAm) {
    const mime = /^audio\/(mpeg|mp4|aac|x-m4a|m4a|webm|ogg|wav|x-wav)$/.test(String(b.ghiAm.mime)) ? String(b.ghiAm.mime) : null;
    const buf = Buffer.from(String(b.ghiAm.base64 ?? ""), "base64");
    if (!mime || !buf.length) throw new LoiNghiepVu("ghi_am_sai", "Ghi âm chưa nghe được — ghi lại nhé");
    if (buf.length > GHI_AM_TOI_DA) throw new LoiNghiepVu("ghi_am_qua_lon", "Ghi âm dài quá — ghi ngắn hơn nhé", 413);
    anh.push({ mime, buf, bam: createHash("sha256").update(buf).digest("hex"), nguon: null });
  }
  const coGhiAm = anh.some((a) => a.mime.startsWith("audio/")), coAnh = anh.some((a) => a.mime.startsWith("image/"));
  const ghiChu = String(b.ghiChu ?? "").trim().slice(0, 500);
  const kq = await tx(async (t) => {
    const fam = await khoaCon(t, con);
    const s = (await t<{ id: string; task_id: string; trang_thai: string; bat_dau_luc: Date }>(
      `select id, task_id, trang_thai, bat_dau_luc from submissions where id = $1 and child_id = $2 for update`, [subId, con]))[0];
    if (!s) throw new LoiNghiepVu("khong_thay", "Không thấy lượt làm này", 404);
    const nv = (await t<Nv>(`select * from tasks where id = $1`, [s.task_id]))[0];
    const conNop = ["dang_lam", "can_bo_sung", "lam_lai"].includes(s.trang_thai);
    // #1464: việc của kế hoạch — kiểm lại ngày và số lần lúc NỘP, cả bài nhờ làm lại / bổ sung. Lượt cron đã đóng (`het_han`, con mất mạng tới lúc
    // hết hạn mới gửi được) ⇒ cũng báo «hết hạn», không báo «đã nộp rồi»
    if (nv.ke_hoach_id && (conNop || s.trang_thai === "het_han")) {
      const l = await luatLamKeHoach(t, con, s.task_id, now, s.id);
      if (conNop && l.du) throw duSoLan(l.soLan);
    }
    // #1466: kèm trạng thái thật của lượt — mã này gồm cả lượt đã đóng (`het_han`, `tu_choi`), app chỉ coi là «đã gửi» khi cho_duyet / duoc_duyet
    if (!conNop) throw Object.assign(new LoiNghiepVu("da_nop", "Con đã nộp rồi, đợi Ba Mẹ nhé", 409), { them: { trangThai: s.trang_thai } });
    // #433 B8: Ba Mẹ đã tắt việc (hoặc việc hết hạn khi Con mới «Đang làm») ⇒ đóng lượt (không kẹt «đang làm» mãi, Ba Mẹ không nhận lượt của việc đã tắt)
    const dong = !nv.bat ? "viec_da_tat" : s.trang_thai === "dang_lam" && !nv.ke_hoach_id && nv.han && new Date(nv.han) <= now ? "qua_han" : null;
    if (dong) {
      // không đặt duyet_luc: lượt chưa từng chờ Ba Mẹ duyệt ⇒ báo cáo không đếm là «hết hạn chưa duyệt»
      await t(`update submissions set trang_thai = 'het_han' where id = $1`, [s.id]);
      return { dong, fam, tuDuyet: false, trung: false };
    }
    const daPhut = (now.getTime() - new Date(s.bat_dau_luc).getTime()) / 60000;
    if (s.trang_thai === "dang_lam" && daPhut < nv.phut_toi_thieu)
      throw new LoiNghiepVu("chua_du_gio", `Làm thêm ${Math.ceil(nv.phut_toi_thieu - daPhut)} phút nữa rồi nộp nhé`, 409);
    // «Làm lại» (05/11): Ba Mẹ nhờ làm lại ⇒ phải nộp bằng chứng MỚI như lần đầu
    const lanDau = s.trang_thai === "dang_lam" || s.trang_thai === "lam_lai";
    // #1152: kiểm theo cách nộp (một việc có thể nhiều cách). Mỗi cách: [đủ bằng chứng chưa, lỗi khi thiếu]
    const duoc = dsBc(nv);
    const coCach = b.cach !== undefined && b.cach !== null && b.cach !== "";
    const LOI_THIEU: Record<string, [boolean, () => LoiNghiepVu]> = {
      anh: [coAnh || !lanDau, () => new LoiNghiepVu("thieu_anh", "Chụp ảnh bằng chứng rồi nộp nhé")],
      // khay Windows/Mac chưa ghi âm được ⇒ việc CHỈ ghi âm: chỉ app Con mới (gửi batBuocGhiAm) bắt buộc; khay nộp không kèm ghi âm vẫn được, Ba Mẹ duyệt.
      // #1152: việc nhiều cách: khay (không gửi cách) chỉ thấy cách đầu (`bang_chung`) ⇒ cách đầu là ghi âm thì nộp trống vẫn được như việc chỉ ghi âm;
      //   cách đầu là ảnh (Ảnh hoặc Ghi âm) thì khay nộp trống KHÔNG lọt yêu cầu ảnh; app mới chọn «Ghi âm» (gửi cách) phải có bản ghi thật.
      // #1464: việc của kế hoạch chỉ máy / app mới thấy ⇒ luôn phải có bản ghi.
      ghi_am: [coGhiAm || !lanDau || ((duoc.length === 1 || (duoc[0] === "ghi_am" && !coCach)) && !b.batBuocGhiAm && !nv.ke_hoach_id), () => new LoiNghiepVu("thieu_ghi_am", "Ghi âm rồi nộp nhé")],
      van_ban: [ghiChu.length >= 3, () => new LoiNghiepVu("thieu_chu", "Viết vài câu kể lại rồi nộp nhé")],
    };
    const khongDuoc = () => new LoiNghiepVu("cach_khong_duoc", "Ba Mẹ chưa cho nộp bằng cách này — con chọn cách khác nhé", 409);
    if (coCach) {
      const cach = BI_DANH_BC[String(b.cach)] ?? String(b.cach);
      if (!duoc.includes(cach) || (coAnh && !duoc.includes("anh")) || (coGhiAm && !duoc.includes("ghi_am"))) throw khongDuoc();
      const k = LOI_THIEU[cach];
      if (k && !k[0]) throw k[1]();
    } else if (!duoc.some((c) => !LOI_THIEU[c] || LOI_THIEU[c][0])) {
      throw LOI_THIEU[duoc[0]][1]();        // không cách nào đủ ⇒ báo theo cách đầu (việc một cách: đúng lỗi như trước)
    }
    // «Làm lại»: bằng chứng phải MỚI — nộp lại đúng tệp đã nộp cho lượt này ⇒ từ chối
    if (s.trang_thai === "lam_lai") for (const a of anh)
      if ((await t(`select 1 from evidence where submission_id = $1 and bam = $2 limit 1`, [s.id, a.bam])).length)
        throw new LoiNghiepVu("bang_chung_cu", "Đây là bằng chứng con đã nộp rồi — làm lại rồi chụp / ghi âm mới nhé", 409);
    let trung = false;
    // #1158: chup_luc theo thứ tự gửi (clock_timestamp + i ms; now() trong một giao dịch trùng nhau ⇒ ảnh trước/sau ra lẫn thứ tự)
    for (const [i, a] of anh.entries()) {
      if ((await t(`select 1 from evidence where child_id = $1 and bam = $2 and submission_id <> $3 limit 1`, [con, a.bam, s.id])).length) trung = true;
      await t(`insert into evidence(id, submission_id, child_id, mime, du_lieu, bam, chup_luc, nguon) values ($1,$2,$3,$4,$5,$6, clock_timestamp() + $7::int * interval '1 millisecond', $8)`,
        [newId(), s.id, con, a.mime, a.buf, a.bam, i, a.nguon]);
    }
    // #433 B9: giữ số sao của việc LÚC NỘP (diem_nop) — Ba Mẹ sửa điểm việc sau đó không đổi số sao lượt đang chờ
    // #1162: «Làm lại» kèm tệp mới ⇒ cờ nghi trùng tính lại theo lần nộp này (không dính cờ lần trước — «Duyệt cả» bỏ qua lượt
    // nghi trùng); «Cần bổ sung» chỉ thêm tệp ⇒ giữ cờ cũ. #1164: nộp tệp mới vào lượt đã bị dọn ảnh ⇒ lượt lại có ảnh (bỏ anh_xoa_luc)
    await t(`update submissions set trang_thai = 'cho_duyet', nop_luc = $3, ghi_chu = coalesce(nullif($2, ''), ghi_chu),
             nghi_trung = case when $6 then $4 else nghi_trung or $4 end, loi_nhan = null, diem_nop = $5,
             anh_xoa_luc = case when $7 then null else anh_xoa_luc end where id = $1`,
      [s.id, ghiChu, now, trung, nv.diem, s.trang_thai === "lam_lai" && anh.length > 0, anh.length > 0]);
    await ghiSuKien(fam, "nop_nhiem_vu", { luot: s.id, ten: nv.ten, nghi_trung: trung }, { con }, t);   // #1054: `luot` ⇒ thông báo mở đúng bài nộp
    if (trung) await canhBao(fam, "bang_chung_trung", "chu_y", `Ảnh nộp cho «${nv.ten}» giống ảnh con đã nộp trước đây`, { con, chiTiet: { submission: s.id } }, t);
    return { dong: null, fam, tuDuyet: nv.tu_duyet, trung };
  });
  if (kq.dong === "viec_da_tat") throw new LoiNghiepVu("viec_da_tat", "Ba Mẹ đã tắt việc này — con chọn việc khác nhé", 409);
  if (kq.dong === "qua_han") throw new LoiNghiepVu("qua_han", "Nhiệm vụ đã hết hạn", 409);
  if (kq.tuDuyet) {
    await duyet(kq.fam, subId, null, { tuDong: true });
    return { trang_thai: "duoc_duyet", nghi_trung: kq.trung };
  }
  return { trang_thai: "cho_duyet", nghi_trung: kq.trung };
}

/** #433 B3: mọi giao dịch đụng ví Con + lượt làm khoá THEO MỘT THỨ TỰ: dòng Con trước, lượt sau (như nop / batDau) — trước đây duyet /
 *  hoanTacDuyet khoá lượt rồi mới khoá Con ⇒ Con nộp lại đúng lúc Ba Mẹ duyệt thì Postgres huỷ một bên (deadlock). Đọc child_id không khoá rồi khoá Con. */
async function khoaConCuaLuot(t: Q, fam: string, subId: string) {
  const r = (await t<{ child_id: string }>(`select s.child_id from submissions s join tasks t on t.id = s.task_id where s.id = $1 and t.family_id = $2`, [subId, fam]))[0];
  if (r) await khoaCon(t, r.child_id);
  return r?.child_id ?? null;
}

async function lay(t: Q, fam: string, subId: string) {
  // diem = số sao lúc Con nộp (#433 B9); lượt cũ chưa có diem_nop ⇒ số sao hiện tại của việc
  const s = (await t<{ id: string; child_id: string; task_id: string; trang_thai: string; ten: string; diem: number; nghi_trung: boolean; ke_hoach_id: string | null }>(
    `select s.id, s.child_id, s.task_id, s.trang_thai, t.ten, coalesce(s.diem_nop, t.diem) as diem, s.nghi_trung, t.ke_hoach_id from submissions s join tasks t on t.id = s.task_id
     where s.id = $1 and t.family_id = $2 for update of s`, [subId, fam]))[0];
  if (!s) throw new LoiNghiepVu("khong_thay", "Không thấy nhiệm vụ cần duyệt", 404);
  if (s.trang_thai !== "cho_duyet") throw new LoiNghiepVu("da_xu_ly", "Nhiệm vụ này đã được xử lý", 409);
  return s;
}

/** Ba Mẹ duyệt (FR-03.03): cộng điểm ngay (có thể chỉnh ±), kèm lời khen. `nguoi` null = tự duyệt (AiiRob / nhiệm vụ tin cậy). */
export async function duyet(fam: string, subId: string, nguoi: string | null, o: { diem?: number; loiKhen?: string; tuDong?: boolean; boQuaNghiTrung?: boolean } = {}) {
  const r = await tx(async (t) => {
    await khoaConCuaLuot(t, fam, subId);
    const s = await lay(t, fam, subId);
    // #1162: duyệt hàng loạt không duyệt lượt có ảnh nghi trùng — kiểm trong cùng giao dịch (đã khoá lượt), không tin danh sách app gửi
    if (o.boQuaNghiTrung && s.nghi_trung) throw new LoiNghiepVu("nghi_trung", "Giống ảnh đã nộp trước — xem trước khi duyệt", 409);
    const diem = o.diem === undefined ? s.diem : Math.round(Number(o.diem));
    if (!Number.isInteger(diem) || diem < 1 || diem > s.diem * 3 + 50) throw new LoiNghiepVu("diem_sai", "Điểm thưởng chưa hợp lệ");
    // #1464: kế hoạch đã duyệt thì không ai sửa ⇒ mỗi lần làm cộng đúng số sao đã chọn lúc duyệt kế hoạch
    if (s.ke_hoach_id && diem !== s.diem) throw new LoiNghiepVu("sao_theo_ke_hoach", `Việc trong kế hoạch cộng đúng ${s.diem} sao đã chọn lúc duyệt kế hoạch`, 409);
    const loiKhen = String(o.loiKhen ?? "").trim().slice(0, 200) || null;
    await t(`update submissions set trang_thai = 'duoc_duyet', diem = $2, nguoi_duyet = $3, duyet_luc = now(), loi_khen = $4 where id = $1`,
      [s.id, diem, nguoi, loiKhen]);
    const du = await ghiDiem(t, s.child_id, diem, "nhiem_vu", `Nhiệm vụ ${s.ten}`, { ref: s.id, nguoi });
    if (loiKhen) await t(`insert into messages(id, family_id, child_id, parent_id, noi_dung) values ($1,$2,$3,$4,$5)`, [newId(), fam, s.child_id, nguoi, loiKhen]);
    await ghiSuKien(fam, o.tuDong ? "tu_duyet_nhiem_vu" : "duyet_nhiem_vu", { ten: s.ten, diem, sub: s.id }, { con: s.child_id, nguoi }, t);
    return { con: s.child_id, diem, soDu: du, sao: diem, soSao: du };
  });
  await sauKhiDuyet(fam, r.con);
  return r;
}

/** Từ chối (có lý do, không trừ điểm — Con thấy lý do + nút «Chụp lại») hoặc yêu cầu bổ sung. */
export async function tuChoi(fam: string, subId: string, nguoi: string, lyDo: string, boSung = false, now = new Date()) {
  const ly = String(lyDo ?? "").trim().slice(0, 200);
  if (!ly) throw new LoiNghiepVu("thieu_ly_do", "Chọn hoặc ghi lý do để Con biết cần làm gì");
  return tx(async (t) => {
    const s = await lay(t, fam, subId);
    if (boSung && s.ke_hoach_id) await chanLamLaiQuaHan(t, s.ke_hoach_id, now);
    await t(`update submissions set trang_thai = $2, nguoi_duyet = $3, duyet_luc = $5, ly_do = $4 where id = $1`,
      [s.id, boSung ? "can_bo_sung" : "tu_choi", nguoi, ly, now]);
    await ghiSuKien(fam, boSung ? "can_bo_sung" : "tu_choi_nhiem_vu", { ten: s.ten, ly_do: ly }, { con: s.child_id, nguoi }, t);
  });
}

/** Duyệt hàng loạt các lượt đang chờ (bỏ qua lượt đã xử lý). → số đã duyệt. `o.loiKhen` (05/11 «Duyệt cả 2»): cùng một lời khen cho mọi lượt;
 *  `o.tong` nhận tổng sao đã cộng. #1162: lượt có ảnh nghi trùng KHÔNG duyệt (còn chờ, Ba Mẹ mở xem từng lượt) — id của chúng vào `o.boQua`. */
export async function duyetHangLoat(fam: string, ids: string[], nguoi: string, o: { loiKhen?: string; tong?: { sao: number }; boQua?: string[] } = {}) {
  let n = 0;
  for (const id of ids.slice(0, 50)) {
    try { const r = await duyet(fam, id, nguoi, { loiKhen: o.loiKhen, boQuaNghiTrung: true }); n++; if (o.tong) o.tong.sao += r.diem; } catch (e) {
      if (!(e instanceof LoiNghiepVu)) throw e;
      if (e.ma === "nghi_trung") o.boQua?.push(id);
    }
  }
  return n;
}

/** Ba Mẹ «Nhờ làm lại» (05/11, bm-hang-ngay «Nhờ Bảo Anh dọn lại»): con chưa nhận sao, nộp bằng chứng MỚI rồi Ba Mẹ duyệt tiếp.
 *  `lyDo` = chip «Vì sao?» (không bắt buộc) · `loiNhan` = lời nhắn nhẹ nhàng cho Con (không bắt buộc). */
export async function nhoLamLai(fam: string, subId: string, nguoi: string, b: { lyDo?: unknown; loiNhan?: unknown } = {}, now = new Date()) {
  const ly = String(b.lyDo ?? "").trim().slice(0, 200) || null;
  const nhan = String(b.loiNhan ?? "").trim().slice(0, 200) || null;
  return tx(async (t) => {
    const s = await lay(t, fam, subId);
    if (s.ke_hoach_id) await chanLamLaiQuaHan(t, s.ke_hoach_id, now);
    await t(`update submissions set trang_thai = 'lam_lai', nguoi_duyet = $2, duyet_luc = $5, ly_do = $3, loi_nhan = $4 where id = $1`, [s.id, nguoi, ly, nhan, now]);
    await ghiSuKien(fam, "lam_lai_nhiem_vu", { ten: s.ten, ly_do: ly, loi_nhan: nhan }, { con: s.child_id, nguoi }, t);
    return { trangThai: "lam_lai" };
  });
}

/** Hộp thư «Chờ duyệt» (nhiệm vụ) gom theo Con. Chỉ ĐỌC (#561): xử lý quá hạn do cron /api/cron/qua-han (`quetQuaHan`) làm, không còn chạy ở đường đọc. */
export async function choDuyet(fam: string) {
  // 05/11: + bang_chung, hinh, sao (= diem), so_ghi_am (bản ghi âm trong bằng chứng — so_anh vẫn đếm mọi tệp như cũ)
  return q<{ id: string; child_id: string; ten_con: string; ten: string; nhom: string; diem: number; sao: number; bang_chung: string; hinh: string | null;
    nop_luc: Date; ghi_chu: string | null; nghi_trung: boolean; so_anh: number; so_ghi_am: number }>(
    `select s.id, s.child_id, c.ten as ten_con, t.ten, t.nhom, coalesce(s.diem_nop, t.diem) as diem, coalesce(s.diem_nop, t.diem) as sao, t.bang_chung, t.hinh, s.nop_luc, s.ghi_chu, s.nghi_trung,
            (select count(*)::int from evidence e where e.submission_id = s.id and octet_length(e.du_lieu) > 0) as so_anh,
            (select count(*)::int from evidence e where e.submission_id = s.id and e.mime like 'audio/%' and octet_length(e.du_lieu) > 0) as so_ghi_am
     from submissions s join tasks t on t.id = s.task_id join children c on c.id = s.child_id
     where t.family_id = $1 and s.trang_thai = 'cho_duyet' order by s.nop_luc`, [fam]);
}

/** Ảnh bằng chứng — chỉ gia đình của Con xem được (Admin không xem, FR-09.03). Tệp đã xoá (#1164, du_lieu rỗng) không trả. */
export async function anhBangChung(fam: string, subId: string) {
  return q<{ id: string; mime: string; du_lieu: Buffer; chup_luc: Date }>(
    `select e.id, e.mime, e.du_lieu, e.chup_luc from evidence e join children c on c.id = e.child_id
     where e.submission_id = $1 and c.family_id = $2 and octet_length(e.du_lieu) > 0 order by e.chup_luc`, [subId, fam]);
}

/** #1164: số ngày giữ ảnh / ghi âm bằng chứng kể từ lúc duyệt; quá hạn thì cron qua-han xoá (trang chính sách riêng tư ghi cùng số này). */
export const HAN_GIU_ANH_NGAY = 60;

/** #1164: Ba Mẹ «Xoá ảnh» ở màn bằng chứng — chỉ lượt ĐÃ DUYỆT của Con trong nhà. Xoá nội dung mọi tệp (ảnh + ghi âm), giữ mã băm để vẫn
 *  nhận ra ảnh nộp trùng; lượt giữ tên việc, sao, giờ nộp/duyệt và ghi `anh_xoa_luc`. Gọi lặp vô hại. */
export async function xoaAnhLuot(fam: string, subId: string, nguoi: string, now = new Date()) {
  return tx(async (t) => {
    const s = (await t<{ id: string; child_id: string; trang_thai: string; ten: string; anh_xoa_luc: Date | null }>(
      `select s.id, s.child_id, s.trang_thai, t.ten, s.anh_xoa_luc from submissions s join tasks t on t.id = s.task_id
       where s.id = $1 and t.family_id = $2 for update of s`, [subId, fam]))[0];
    if (!s) throw new LoiNghiepVu("khong_thay", "Không thấy nhiệm vụ này", 404);
    if (s.trang_thai !== "duoc_duyet") throw new LoiNghiepVu("chua_duyet", "Chỉ xoá được ảnh của việc đã duyệt", 409);
    if (s.anh_xoa_luc) return { anhXoaLuc: new Date(s.anh_xoa_luc), soTep: 0 };
    const xoa = await t(`update evidence set du_lieu = ''::bytea where submission_id = $1 and octet_length(du_lieu) > 0 returning id`, [s.id]);
    await t(`update submissions set anh_xoa_luc = $2 where id = $1`, [s.id, now]);
    await ghiSuKien(fam, "xoa_anh_bang_chung", { ten: s.ten, sub: s.id, so_tep: xoa.length }, { con: s.child_id, nguoi }, t);
    return { anhXoaLuc: now, soTep: xoa.length };
  });
}

/** #1164: cron qua-han — xoá ảnh / ghi âm của lượt Ba Mẹ đã xử lý (duyệt, từ chối, hết hạn, nhờ làm lại / bổ sung) quá HAN_GIU_ANH_NGAY ngày
 *  kể từ `duyet_luc`. Lượt chờ duyệt / đang làm không đụng tới. Con nộp lại vào lượt làm lại đã bị dọn ⇒ `nop` xoá anh_xoa_luc. Mỗi lượt quét tối đa 500 lượt nộp (lượt sau làm tiếp). → số lượt đã xoá ảnh. */
export async function xoaAnhQuaHan(now = new Date()) {
  const moc = new Date(now.getTime() - HAN_GIU_ANH_NGAY * 86400_000);
  // Câu ngoài lặp lại điều kiện (READ COMMITTED: dòng bị `nop` khoá rồi đổi trạng thái thì được xét lại và loại); xoá tệp chỉ khi lượt vẫn ở trạng thái
  // đã xử lý — cùng giao dịch, `nop` (for update) phải chờ giao dịch này xong mới thêm tệp mới.
  const XONG = `('duoc_duyet', 'tu_choi', 'het_han', 'lam_lai', 'can_bo_sung')`;
  return tx(async (t) => {
    const ds = await t<{ id: string }>(
      `update submissions set anh_xoa_luc = $2 where anh_xoa_luc is null and duyet_luc < $1 and trang_thai in ${XONG} and id in (
         select s.id from submissions s where s.anh_xoa_luc is null and s.duyet_luc < $1 and s.trang_thai in ${XONG}
           and exists (select 1 from evidence e where e.submission_id = s.id and octet_length(e.du_lieu) > 0)
         order by s.duyet_luc limit 500)
       returning id`, [moc, now]);
    if (ds.length) await t(`update evidence e set du_lieu = ''::bytea from submissions s where s.id = e.submission_id and s.id = any($1::text[])
                            and s.anh_xoa_luc = $2 and octet_length(e.du_lieu) > 0`, [ds.map((x) => x.id), now]);
    return ds.length;
  });
}

/** Chờ quá 24 giờ ⇒ nhắc (một lần); quá `nv_het_han_gio` ⇒ hết hạn, hoặc tự duyệt nếu Ba Mẹ bật (BRD 4.3, mục 10).
 *  #1464: bài của «Kế hoạch của con» chỉ nhắc, không tự hết hạn / tự duyệt: gửi trước hạn thì Ba Mẹ duyệt lúc nào cũng cộng sao. */
export async function xuLyQuaHan(fam: string, now = new Date()) {
  const f = await one<{ cau_hinh: Record<string, unknown> }>(`select cau_hinh from families where id = $1`, [fam]);
  const ts = thamSo(f?.cau_hinh);
  const qua = await q<{ id: string; child_id: string; ten: string; ten_con: string; nop_luc: Date; ke_hoach_id: string | null }>(
    `select s.id, s.child_id, t.ten, c.ten as ten_con, s.nop_luc, t.ke_hoach_id from submissions s join tasks t on t.id = s.task_id join children c on c.id = s.child_id
     where t.family_id = $1 and s.trang_thai = 'cho_duyet' and s.nop_luc < $2`, [fam, new Date(now.getTime() - ts.nv_nhac_gio * 3600_000)]);
  for (const s of qua) {
    const gio = (now.getTime() - new Date(s.nop_luc).getTime()) / 3600_000;
    if (gio >= ts.nv_het_han_gio && !s.ke_hoach_id) {
      if (ts.nv_tu_duyet_qua_han) await duyet(fam, s.id, null, { tuDong: true }).catch(() => {});
      else if ((await q(`update submissions set trang_thai = 'het_han', duyet_luc = $2 where id = $1 and trang_thai = 'cho_duyet' returning id`, [s.id, now])).length) {
        // #433 B2: hết hạn ⇒ ghi nhật ký + báo Ba Mẹ (một lần mỗi lượt)
        await ghiSuKien(fam, "het_han_nhiem_vu", { ten: s.ten, gio: ts.nv_het_han_gio }, { con: s.child_id });
        await canhBao(fam, "het_han_nhiem_vu", "thong_tin", `«${s.ten}» của ${s.ten_con} chờ duyệt quá ${ts.nv_het_han_gio} giờ nên đã hết hạn — con chưa nhận sao`,
          { con: s.child_id, khoa: `het_han:${s.id}`, chiTiet: { submission: s.id } });
      }
    } else {
      await canhBao(fam, "nhac_duyet", "thong_tin", `«${s.ten}» đang chờ Ba Mẹ duyệt hơn ${ts.nv_nhac_gio} giờ`, { con: s.child_id, khoa: `nhac:${s.id}` });
    }
  }
}

/** #433 B2: quét MỌI gia đình (cron /api/cron/qua-han, không chờ Ba Mẹ mở «Chờ duyệt»): nhắc lượt chờ quá `nv_nhac_gio`, hết hạn / tự duyệt lượt
 *  quá `nv_het_han_gio`; đóng lượt «đang làm» (bắt đầu quá 24 giờ) của việc Ba Mẹ đã tắt / đã hết hạn (B8).
 *  Lỗi một gia đình không chặn gia đình khác. → {giaDinh, loi, dong}. */
export async function quetQuaHan(now = new Date()) {
  // chỉ lượt «đang làm» bắt đầu quá 24 giờ (Ba Mẹ tắt / bật lại việc trong ngày không mất lượt của Con); lượt Ba Mẹ nhờ làm lại giữ nguyên.
  // Không đặt duyet_luc (chưa từng chờ duyệt ⇒ báo cáo không đếm)
  const dong = await q(
    `update submissions s set trang_thai = 'het_han' from tasks t
      where t.id = s.task_id and s.trang_thai = 'dang_lam' and s.bat_dau_luc < $2 and (not t.bat or t.han <= $1)
      returning s.id`, [now, new Date(now.getTime() - 24 * 3600_000)]);
  const hetXin = await hetHanLoiXin(now);   // #561: lời xin quá hạn — trước đây đánh dấu ngay trong GET gia-dinh
  let loi = 0, anhXoa = 0;
  try { anhXoa = await xoaAnhQuaHan(now); } catch (e) { loi++; console.error("[qua-han] xoá ảnh quá hạn", e); }   // #1164: ảnh bằng chứng quá hạn giữ
  // nv_nhac_gio nhỏ nhất là 1 giờ (cau-hinh.ts) ⇒ chỉ gia đình có lượt chờ quá 1 giờ mới cần xét
  const ds = await q<{ family_id: string }>(
    `select distinct t.family_id from submissions s join tasks t on t.id = s.task_id where s.trang_thai = 'cho_duyet' and s.nop_luc < $1`,
    [new Date(now.getTime() - 3600_000)]);
  for (const f of ds) {
    try { await xuLyQuaHan(f.family_id, now); } catch (e) { loi++; console.error("[qua-han]", f.family_id, e); }
  }
  return { giaDinh: ds.length, loi, dong: dong.length, loiXinHetHan: hetXin, anhXoa };
}

/** AiiRob báo bài đạt (FR-03.04): tạo lượt đã duyệt + cộng điểm, MỘT lần mỗi bài (`ref`), chỉ khi đạt ngưỡng. → null nếu không cộng. */
export async function ketQuaAiiRob(con: string, b: { maBai: string; tenBai: string; diemSo: number }) {
  const c = await one<{ family_id: string; cau_hinh: Record<string, unknown> }>(`select family_id, cau_hinh from children where id = $1`, [con]);
  if (!c) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
  const f = await one<{ cau_hinh: Record<string, unknown> }>(`select cau_hinh from families where id = $1`, [c.family_id]);
  const ts = thamSo(f?.cau_hinh, c.cau_hinh);
  if (!(Number(b.diemSo) >= ts.aiirob_nguong)) return null;
  const ma = String(b.maBai ?? "").trim().slice(0, 80);
  if (!ma) throw new LoiNghiepVu("thieu_ma_bai", "Thiếu mã bài học");
  // #433 B7: chỉ việc AiiRob của Con này (giao riêng hoặc cả nhà) đang bật. Ba Mẹ đã tắt việc đó, hoặc nhà đã có việc AiiRob nhưng giao cho
  // Con khác ⇒ không cộng sao, không tạo lại. Chỉ tạo khi nhà CHƯA từng có việc AiiRob.
  const ds = await q<{ id: string; bat: boolean; giao_cho: string | null }>(
    `select id, bat, giao_cho from tasks where family_id = $1 and bang_chung = 'tu_dong' order by created_at`, [c.family_id]);
  let nv: { id: string } | undefined = ds.find((x) => x.bat && (x.giao_cho === null || x.giao_cho === con));
  if (!nv && ds.length) return null;
  if (!nv) nv = { id: await taoNv(c.family_id, { ten: "Học 1 bài với AiiRob", nhom: "hoc_tap", diem: ts.aiirob_diem, bang_chung: "tu_dong", tu_duyet: true }) };
  const id = newId();
  const moi = await q(`insert into submissions(id, task_id, child_id, trang_thai, nop_luc, ghi_chu, nguon, ref) values ($1,$2,$3,'cho_duyet', now(), $4, 'aiirob', $5)
                       on conflict (child_id, ref) where ref is not null do nothing returning id`,
    [id, nv.id, con, `${String(b.tenBai ?? "").slice(0, 120)} — ${Math.round(b.diemSo)}%`, `aiirob:${ma}`]);
  if (!moi.length) return null;                                     // bài này đã tính điểm rồi
  return duyet(c.family_id, id, null, { tuDong: true, diem: ts.aiirob_diem });
}

/** Chi tiết một lượt nộp cho màn duyệt: tên, Con, thời gian làm, lần thứ mấy hôm nay, cờ ảnh trùng. */
export async function chiTietLuot(fam: string, subId: string) {
  const s = await one<{ id: string; child_id: string; ten_con: string; ten: string; nhom: string; diem_md: number; diem: number | null; trang_thai: string;
    bat_dau_luc: Date; nop_luc: Date | null; ghi_chu: string | null; nghi_trung: boolean; ly_do: string | null; loi_khen: string | null;
    toi_da_ngay: number | null; task_id: string; tz: string; anh_xoa_luc: Date | null }>(
    `select s.id, s.child_id, c.ten as ten_con, t.ten, t.nhom, coalesce(s.diem_nop, t.diem) as diem_md, s.diem, s.trang_thai, s.bat_dau_luc, s.nop_luc, s.ghi_chu,
            s.nghi_trung, s.ly_do, s.loi_khen, t.toi_da_ngay, t.id as task_id, f.tz, s.anh_xoa_luc
     from submissions s join tasks t on t.id = s.task_id join children c on c.id = s.child_id join families f on f.id = t.family_id
     where s.id = $1 and t.family_id = $2`, [subId, fam]);
  if (!s) throw new LoiNghiepVu("khong_thay", "Không thấy nhiệm vụ này", 404);
  const d = await demLuot(q, s.child_id, s.task_id, s.tz);
  const lamPhut = s.nop_luc ? Math.max(0, Math.round((new Date(s.nop_luc).getTime() - new Date(s.bat_dau_luc).getTime()) / 60000)) : null;
  return { ...s, lamPhut, lanHomNay: d.ngay };
}

const HOAN_TAC_GIAY = 30;

/** Hoàn tác một lần duyệt trong 30 giây (Gu Thanh: mỗi thao tác chính rút lại được): trừ lại điểm, lượt về «chờ duyệt», bỏ lời khen. */
export async function hoanTacDuyet(fam: string, subId: string, nguoi: string) {
  const r = await tx(async (t) => {
    await khoaConCuaLuot(t, fam, subId);
    const s = (await t<{ id: string; child_id: string; trang_thai: string; diem: number; duyet_luc: Date; nguoi_duyet: string | null; loi_khen: string | null; ten: string;
      anh_xoa_luc: Date | null }>(
      `select s.id, s.child_id, s.trang_thai, s.diem, s.duyet_luc, s.nguoi_duyet, s.loi_khen, t.ten, s.anh_xoa_luc from submissions s join tasks t on t.id = s.task_id
       where s.id = $1 and t.family_id = $2 for update of s`, [subId, fam]))[0];
    if (!s) throw new LoiNghiepVu("khong_thay", "Không thấy nhiệm vụ này", 404);
    if (s.trang_thai !== "duoc_duyet" || s.nguoi_duyet !== nguoi || Date.now() - new Date(s.duyet_luc).getTime() > HOAN_TAC_GIAY * 1000)
      throw new LoiNghiepVu("het_hoan_tac", "Đã quá thời gian hoàn tác", 409);
    // #1164: ảnh đã xoá ⇒ không đưa lượt về «chờ duyệt» (Ba Mẹ sẽ phải duyệt lại mà không còn bằng chứng)
    if (s.anh_xoa_luc) throw new LoiNghiepVu("anh_da_xoa", "Ảnh bằng chứng đã xoá nên không hoàn tác được", 409);
    await ghiDiem(t, s.child_id, -s.diem, "hoan", `Hoàn tác duyệt ${s.ten}`, { ref: s.id, nguoi });
    await t(`update submissions set trang_thai = 'cho_duyet', diem = null, nguoi_duyet = null, duyet_luc = null, loi_khen = null where id = $1`, [s.id]);
    if (s.loi_khen) await t(`delete from messages where id = (select id from messages where child_id = $1 and noi_dung = $2 order by created_at desc limit 1)`, [s.child_id, s.loi_khen]);
    // #759: thu hồi thông báo của lần duyệt vừa hoàn tác (sự kiện mới nhất của lượt này; sự kiện cũ chưa có `sub` thì khớp theo tên việc)
    const thu = await t<{ id: string }>(`update events set chi_tiet = chi_tiet || '{"thu_hoi": true}'::jsonb where id = (select id from events where child_id = $1
               and loai in ('duyet_nhiem_vu', 'tu_duyet_nhiem_vu') and coalesce(chi_tiet->>'thu_hoi', '') <> 'true'
               and (chi_tiet->>'sub' = $2 or (not chi_tiet ? 'sub' and chi_tiet->>'ten' = $3)) order by created_at desc limit 1) returning id`, [s.child_id, s.id, s.ten]);
    // `thu_hoi_id` = id tin duyệt bị thu hồi ⇒ khay Con đã lỡ hiện popup của tin đó thì đóng popup + báo «Ba Mẹ đã hoàn tác» (tinCho → thuHoi)
    await ghiSuKien(fam, "hoan_tac_duyet", { ten: s.ten, sub: s.id, ...(thu[0] ? { thu_hoi_id: thu[0].id } : {}) }, { con: s.child_id, nguoi }, t);
    return { con: s.child_id, duyetLuc: new Date(s.duyet_luc) };
  });
  await sauKhiHoanTac(fam, r.con, r.duyetLuc);          // #433 B4: thu hồi huy hiệu mà lần duyệt vừa hoàn tác đã trao
}

/** «Tự động duyệt hôm nay» ở hộp Chờ duyệt (bm-cho-duyet): lượt AiiRob / nhiệm vụ tự duyệt đã cộng điểm từ đầu ngày theo giờ gia đình. */
export async function tuDongHomNay(fam: string, now = new Date()) {
  const f = (await one<{ tz: string }>(`select tz from families where id = $1`, [fam]))!;
  const tu = dauNgayUtc(gioDiaPhuong(now, f.tz).ngay, f.tz);
  return q<{ id: string; child_id: string; ten_con: string; ten: string; diem: number; nguon: string; ghi_chu: string | null; duyet_luc: Date }>(
    `select s.id, s.child_id, c.ten as ten_con, t.ten, s.diem, s.nguon, s.ghi_chu, s.duyet_luc
     from submissions s join tasks t on t.id = s.task_id join children c on c.id = s.child_id
     where t.family_id = $1 and s.trang_thai = 'duoc_duyet' and s.duyet_luc >= $2 and (s.nguon = 'aiirob' or t.tu_duyet)
     order by s.duyet_luc desc limit 10`, [fam, tu]);
}
