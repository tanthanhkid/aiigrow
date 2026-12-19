// #1005 (thuộc #1004) — máy dùng chung tự đăng xuất bé khi không ai dùng N phút (phòng máy nhiều bé thay nhau).
//   • Chỉ máy CHUNG (nối ≥ 2 bé, không phải iPhone/iPad). Máy riêng, iPhone/iPad: không đổi gì.
//   • N theo máy: devices.tu_dang_xuat_phut (null = mặc định 10, 0 = tắt). Ba Mẹ chọn Tắt · 5 · 10 · 15 · 30 · 60 (POST /api/m/may/:id/tu-dang-xuat).
//   • Policy dong-bo + ho-so gửi `tuDangXuat: {phut, hoiTruocGiay: 60} | null` — agent tự đếm, hỏi «Con còn dùng không?» 60 giây trước hạn,
//     hết hạn ⇒ POST /api/device/dang-xuat {lyDo: khong_dung | khoa_man | ngu}.
//   • Lưới an toàn máy chủ: máy chung im (không liên lạc) quá N + 2 phút mà còn ghi bé đang dùng ⇒ coi như bé đã ra (không hiện «đang dùng»),
//     lần liên lạc kế tiếp của máy đăng xuất bé với lyDo `mat_ket_noi` (pin-be.ts › xetMatKetNoi).
// Tệp này chỉ có hàm thuần + đường Ba Mẹ (không nhập pin-be / may-nhieu-con — tránh vòng nhập).
import { one } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { ghiSuKien } from "./nhat-ky.ts";

export const TU_DANG_XUAT_MAC_DINH = 10;
export const TU_DANG_XUAT_CHON = [0, 5, 10, 15, 30, 60] as const;
export const HOI_TRUOC_GIAY = 60;
/** Phút đệm của lưới an toàn: máy im quá N + 2 phút ⇒ coi như bé đã ra. */
export const DEM_MAT_KET_NOI_PHUT = 2;
/** lyDo agent gửi kèm dang-xuat. Ngoài danh sách ⇒ coi như bé tự bấm «Đổi bé / Đăng xuất». */
export const LY_DO_AGENT = ["khong_dung", "khoa_man", "ngu"] as const;
export type LyDoTuDangXuat = (typeof LY_DO_AGENT)[number] | "mat_ket_noi";

export const laLyDoAgent = (v: unknown): v is (typeof LY_DO_AGENT)[number] => (LY_DO_AGENT as readonly unknown[]).includes(v);

const laMotConNen = (nen: unknown) => nen === "ios" || nen === "ipados";
/** Máy có áp tự đăng xuất không: máy chung (≥ 2 bé) và không phải iPhone/iPad. */
export const apDungTuDangXuat = (soCon: number, nen: unknown) => soCon >= 2 && !laMotConNen(nen);
/** N đã áp mặc định (0 = tắt). */
export const phutTuDangXuat = (cot: number | null | undefined) => (cot == null ? TU_DANG_XUAT_MAC_DINH : Number(cot));

/** Khối Policy `tuDangXuat` — null khi máy riêng / iPhone / Ba Mẹ đặt Tắt. */
export function tuDangXuatPolicy(soCon: number, nen: unknown, cot: number | null | undefined) {
  if (!apDungTuDangXuat(soCon, nen)) return null;
  const phut = phutTuDangXuat(cot);
  return phut > 0 ? { phut, hoiTruocGiay: HOI_TRUOC_GIAY } : null;
}

type MayMkn = { platform: string; con_dang_dung?: string | null; dang_nhap_luc?: Date | string | null; last_seen?: Date | string | null;
  tu_dang_xuat_phut?: number | null; ba_me_den?: Date | string | null };

/** Lưới an toàn: máy chung im quá N + 2 phút (tính từ lần liên lạc cuối, hoặc lúc bé vào nếu muộn hơn) mà còn ghi bé đang dùng. */
export function hetDoMatKetNoi(m: MayMkn, soCon: number, now: Date) {
  if (!m.con_dang_dung || !apDungTuDangXuat(soCon, m.platform)) return false;
  if (m.ba_me_den && new Date(m.ba_me_den).getTime() > now.getTime()) return false;
  const phut = phutTuDangXuat(m.tu_dang_xuat_phut);
  if (phut <= 0) return false;
  const moc = Math.max(m.last_seen ? new Date(m.last_seen).getTime() : 0, m.dang_nhap_luc ? new Date(m.dang_nhap_luc).getTime() : 0);
  if (!moc) return false;
  return now.getTime() - moc > (phut + DEM_MAT_KET_NOI_PHUT) * 60_000;
}

/** POST /api/m/may/:id/tu-dang-xuat {phut} — chỉ máy chung (máy riêng / iPhone ⇒ 400 khong_ap_dung). «Người trông giúp» bị chặn ở api-m (403 chi_xem). */
export async function datTuDangXuat(fam: string, mayId: string, phutVao: unknown, nguoi: string | null = null) {
  const phut = typeof phutVao === "number" ? phutVao : typeof phutVao === "string" && phutVao.trim() !== "" ? Number(phutVao) : Number.NaN;
  if (!(TU_DANG_XUAT_CHON as readonly number[]).includes(phut))
    throw new LoiNghiepVu("phut_sai", "Chọn Tắt, 5, 10, 15, 30 hoặc 60 phút", 400);
  const m = await one<{ id: string; platform: string; tu_dang_xuat_phut: number | null; so: number }>(
    `select d.id, d.platform, d.tu_dang_xuat_phut, (select count(*)::int from device_children x where x.device_id = d.id) as so
       from devices d where d.id = $1 and d.family_id = $2`, [mayId, fam]);
  if (!m) throw new LoiNghiepVu("khong_thay", "Không thấy thiết bị", 404);
  if (!apDungTuDangXuat(m.so, m.platform))
    throw new LoiNghiepVu("khong_ap_dung", "Tự đăng xuất chỉ dùng cho máy chung nhiều bé — máy riêng, iPhone, iPad giữ bé đang dùng", 400);
  await one(`update devices set tu_dang_xuat_phut = $2 where id = $1 returning id`, [m.id, phut]);
  await ghiSuKien(fam, "doi_tu_dang_xuat", { phut, truoc: phutTuDangXuat(m.tu_dang_xuat_phut) }, { may: m.id, nguoi });
  return { ok: true, tuDangXuatPhut: phut };
}
