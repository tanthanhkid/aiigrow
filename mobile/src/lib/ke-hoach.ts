// #1463 «Kế hoạch của con» phía Ba Mẹ — luật thuần (không React / Expo) cho màn /ke-hoach/[id], bốn đường vào và thẻ ở Việc & quà. Test: ke-hoach.test.ts.
// Hợp đồng máy chủ: docs/API-KE-HOACH.md. Trạng thái, số ngày còn lại do máy chủ tính theo múi giờ gia đình; ở đây KHÔNG đọc đồng hồ máy.
import { denThongBao } from "./chon-be.ts";
import { soVN } from "./con-diu.ts";

type Cach = "anh" | "ghi_am" | "van_ban";
type NoiDung = { ten: string; soLan: number; cach: Cach };
type Khoang = { loai: "ngay" | "tuan" | "thang"; tuNgay: string; denNgay: string };
type Doi = { them: ({ id: string } & NoiDung)[]; doi: { id: string; truoc: NoiDung; sau: NoiDung }[]; bo: ({ id: string } & NoiDung)[]; khoang: { truoc: Khoang; sau: Khoang } | null };
export type ViecKh = NoiDung & {
  id: string; sao: number | null; baMeBo: boolean; canSua: boolean; nhan: "moi" | "doi" | null;
  /** #1464 sẽ trả (chưa có ⇒ coi như 0): số lần đã được duyệt · sao đã được · id các bài đang chờ Ba Mẹ duyệt, cũ trước */
  daLam?: number; saoDuoc?: number; luotCho?: string[];
};
export type KeHoach = Khoang & {
  id: string; con: string; tenCon: string; trangThai: "cho_duyet" | "can_sua" | "da_duyet" | "dang_lam" | "het_han"; daDuyet: boolean; ban: number;
  batDauSau: number; conNgay: number; loiNhan: string | null; nguoiXuLy: string | null; xuLyLuc: string | null; guiLuc: string | null;
  viec: ViecKh[]; saoToiDa: number | null; doi: Doi | null; lichSu?: { ban: number; luc: string | null; doi: Doi | null }[];
};

// ---------------------------------------------------------------- đường vào

/** Mục / tin có `keHoach` ⇒ mở thẳng kế hoạch đó; không thì theo `den` như cũ (`den` của máy chủ vẫn trỏ Chờ duyệt cho app đã phát). */
export const denMuc = (x: { den: string; con?: string | null; keHoach?: string | null }) =>
  x.keHoach && /^[A-Za-z0-9_-]+$/.test(x.keHoach) ? `/ke-hoach/${x.keHoach}` : denThongBao(x.den, x.con);

/** Đường mở khi bấm tin đẩy: chỉ nhận đường nội bộ của app (tin quà ⇒ phần «Quà»; tin kế hoạch ⇒ đúng kế hoạch). */
export const denTuPush = (data: unknown): string | null => {
  const { den, keHoach } = (data ?? {}) as { den?: unknown; keHoach?: unknown };
  return typeof den === "string" && /^\/[A-Za-z0-9/_-]*$/.test(den) ? denMuc({ den, keHoach: typeof keHoach === "string" ? keHoach : null }) : null;
};

// ---------------------------------------------------------------- chọn sao, bỏ / lấy lại việc

const SAO_NHIEU_NHAT = 1000;
/** Sao Ba Mẹ đã chạm vào (theo id việc). Việc chưa chạm ⇒ mức gợi ý: làm một lần 10 sao, làm nhiều lần 5 sao mỗi lần. */
export type SaoChon = Readonly<Record<string, number>>;
export const saoCua = (v: ViecKh, chon: SaoChon) => chon[v.id] ?? v.sao ?? (v.soLan > 1 ? 5 : 10);
export const doiSao = (v: ViecKh, chon: SaoChon, them: number): SaoChon => ({ ...chon, [v.id]: Math.min(SAO_NHIEU_NHAT, Math.max(1, saoCua(v, chon) + them)) });

const conGiu = (viec: ViecKh[], bo: readonly string[]) => viec.filter((x) => !bo.includes(x.id));
/** Tổng tối đa = số lần × sao mỗi lần của các việc còn giữ. */
export function tongToiDa(viec: ViecKh[], chon: SaoChon, bo: readonly string[]) {
  const giu = conGiu(viec, bo);
  return { soViec: giu.length, soLan: giu.reduce((n, x) => n + x.soLan, 0), sao: giu.reduce((n, x) => n + x.soLan * saoCua(x, chon), 0) };
}
/** Còn một việc thì không bỏ tiếp được. */
export const duocBo = (viec: ViecKh[], bo: readonly string[]) => conGiu(viec, bo).length > 1;
export const boViec = (viec: ViecKh[], bo: readonly string[], id: string): readonly string[] =>
  bo.includes(id) || !viec.some((x) => x.id === id) || !duocBo(viec, bo) ? bo : [...bo, id];
export const layLai = (bo: readonly string[], id: string): readonly string[] => bo.filter((x) => x !== id);
export const cauNutDuyet = (t: { soViec: number; sao: number }) => `Duyệt ${t.soViec} việc · tối đa ${soVN(t.sao)} sao`;
export const thanDuyet = (k: Pick<KeHoach, "ban" | "viec">, chon: SaoChon, bo: readonly string[]) => ({
  ban: k.ban, viec: conGiu(k.viec, bo).map((x) => ({ id: x.id, sao: saoCua(x, chon) })), bo: k.viec.filter((x) => bo.includes(x.id)).map((x) => x.id),
});

/** «Gửi cho con» chỉ sáng khi đã chọn việc VÀ có lời nhắn (chỉ dấu cách = chưa ghi). */
export const duocGuiSua = (chon: readonly string[], loiNhan: string) => chon.length > 0 && loiNhan.trim().length > 0;

// ---------------------------------------------------------------- bản đang xem và bản mới

/**
 * Bản đang hiện trên màn (`xem`) gặp bản vừa tải (`moi`):
 * «hoi» = con gửi bản mới trong lúc Ba Mẹ còn đang chọn ⇒ phải báo, không tự đổi dưới tay · «giu» = lời tải cũ về muộn · «thay» = hiện bản vừa tải.
 */
export function buocManXem(xem: Pick<KeHoach, "ban" | "trangThai">, moi: Pick<KeHoach, "ban" | "trangThai">): "giu" | "thay" | "hoi" {
  if (moi.ban < xem.ban) return "giu";
  const choXem = xem.trangThai === "cho_duyet", choMoi = moi.trangThai === "cho_duyet";
  if (moi.ban === xem.ban && !choXem && choMoi) return "giu";
  return choXem && choMoi && moi.ban > xem.ban ? "hoi" : "thay";
}

// ---------------------------------------------------------------- chữ

const THU = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const tachNgay = (s: string) => s.split("-").map(Number);
const ngayGon = (s: string) => { const [, m, d] = tachNgay(s); return `${d}/${m}`; };
/** «Chủ Nhật 3/1» từ chuỗi YYYY-MM-DD (không qua múi giờ máy). */
export const thuNgay = (s: string) => { const [y, m, d] = tachNgay(s); return `${THU[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]} ${ngayGon(s)}`; };
export const khoangGon = (k: Pick<Khoang, "tuNgay" | "denNgay">) => (k.tuNgay === k.denNgay ? ngayGon(k.tuNgay) : `${ngayGon(k.tuNgay)} – ${ngayGon(k.denNgay)}`);
export const tenLoai = (k: Pick<Khoang, "loai">) => ({ ngay: "Kế hoạch 1 ngày", tuan: "Kế hoạch 1 tuần", thang: "Kế hoạch 1 tháng" })[k.loai];
/** «Tuần này» / «Tuần tới» / «Hôm nay» / «Tháng 2/2027»… theo số ngày máy chủ tính. */
export function tenGan(k: Pick<KeHoach, "loai" | "tuNgay" | "batDauSau" | "conNgay">): string {
  const [y, m] = tachNgay(k.tuNgay), dang = k.batDauSau <= 0 && k.conNgay > 0;
  if (k.loai === "ngay") return dang ? "Hôm nay" : k.batDauSau === 1 ? "Ngày mai" : thuNgay(k.tuNgay);
  if (k.loai === "tuan") return dang ? "Tuần này" : k.batDauSau > 0 && k.batDauSau <= 7 ? "Tuần tới" : `Tuần từ ${ngayGon(k.tuNgay)}`;
  return dang ? "Tháng này" : `Tháng ${m}/${y}`;
}
export const cachKhoe = (c: string) => (c === "ghi_am" ? "thu tiếng" : c === "van_ban" ? "viết vài câu" : "chụp hình");
export const phuViec = (x: ViecKh) => `${x.nhan === "moi" ? "Mới thêm · " : x.nhan === "doi" ? "Đã đổi · " : ""}${x.soLan} lần · ${cachKhoe(x.cach)}`;

/** Từng dòng «con đã đổi gì» của một lần sửa. */
function dongDoi(d: Doi): string[] {
  return [
    ...(d.khoang ? [`Thời gian: ${khoangGon(d.khoang.truoc)} → ${khoangGon(d.khoang.sau)}`] : []),
    ...d.doi.flatMap(({ truoc: t, sau: s }) => [
      ...(t.ten !== s.ten ? [`Đổi tên: ${t.ten} → ${s.ten}`] : []),
      ...(t.soLan !== s.soLan ? [`${s.ten}: ${t.soLan} lần → ${s.soLan} lần`] : []),
      ...(t.cach !== s.cach ? [`${s.ten}: ${cachKhoe(t.cach)} → ${cachKhoe(s.cach)}`] : []),
    ]),
    ...(d.them.length ? [`Mới thêm: ${d.them.map((x) => x.ten).join(", ")}`] : []),
    ...(d.bo.length ? [`Con đã bỏ: ${d.bo.map((x) => x.ten).join(", ")}`] : []),
  ];
}
/** Các lần con sửa, mới nhất trước (tối đa 3): Ba Mẹ mở lại sau nhiều lần sửa vẫn thấy đủ. Chỉ khi đang chờ duyệt. */
export function cacLanSua(k: Pick<KeHoach, "trangThai" | "ban" | "doi" | "guiLuc" | "lichSu">): { ban: number; luc: string | null; dong: string[] }[] {
  if (k.trangThai !== "cho_duyet" || k.ban < 2) return [];
  const ds = k.lichSu?.some((x) => x.doi) ? [...k.lichSu].sort((a, b) => b.ban - a.ban) : [{ ban: k.ban, luc: k.guiLuc, doi: k.doi }];
  return ds.flatMap((x) => { const dong = x.doi ? dongDoi(x.doi) : []; return dong.length ? [{ ban: x.ban, luc: x.luc, dong }] : []; }).slice(0, 3);
}

// ---------------------------------------------------------------- theo dõi

const soAnToan = (n: unknown) => (typeof n === "number" && Number.isFinite(n) && n > 0 ? Math.floor(n) : 0);
export function tienDoViec(v: ViecKh) {
  const xong = Math.min(v.soLan, soAnToan(v.daLam));
  return { xong, con: v.soLan - xong, sao: v.saoDuoc === undefined ? xong * (v.sao ?? 0) : soAnToan(v.saoDuoc), cho: v.luotCho?.[0] ?? null };
}
/** Tiến độ cả kế hoạch (bỏ các việc Ba Mẹ đã bỏ). Máy chủ chưa trả số lần đã làm ⇒ 0. */
export function tienDo(k: Pick<KeHoach, "viec" | "saoToiDa">) {
  const giu = k.viec.filter((x) => !x.baMeBo), td = giu.map(tienDoViec);
  return {
    xong: td.reduce((n, x) => n + x.xong, 0), tong: giu.reduce((n, x) => n + x.soLan, 0),
    sao: td.reduce((n, x) => n + x.sao, 0), toiDa: k.saoToiDa ?? giu.reduce((n, x) => n + x.soLan * (x.sao ?? 0), 0),
  };
}

const THU_TU: Record<KeHoach["trangThai"], number> = { cho_duyet: 0, can_sua: 1, dang_lam: 2, da_duyet: 3, het_han: 4 };
/** Kế hoạch của một bé ở Việc & quà: chờ duyệt → chờ con sửa → đang làm → sắp tới; đã qua thì để riêng (gập). */
export function cuaBe(ds: readonly KeHoach[], con: string) {
  const cua = ds.filter((x) => x.con === con);
  const hien = cua.filter((x) => x.trangThai !== "het_han").sort((a, b) => THU_TU[a.trangThai] - THU_TU[b.trangThai] || a.tuNgay.localeCompare(b.tuNgay));
  return { hien, qua: cua.filter((x) => x.trangThai === "het_han").sort((a, b) => b.denNgay.localeCompare(a.denNgay)), cho: cua.filter((x) => x.trangThai === "cho_duyet").length };
}
/** Một dòng kế hoạch trong danh sách. `chiXem`: vai «Chỉ trông con» không duyệt được. */
export function dongKeHoach(k: KeHoach, chiXem = false): { tieu: string; phu: string; nut: string } {
  const soViec = `${k.viec.filter((x) => !x.baMeBo).length} việc`, kg = khoangGon(k), t = tienDo(k);
  switch (k.trangThai) {
    case "cho_duyet": return { tieu: tenLoai(k), phu: `${k.ban > 1 ? "Con đã sửa · " : ""}${kg} · ${soViec}`, nut: chiXem ? "Xem ›" : "Duyệt ›" };
    case "can_sua": return { tieu: tenLoai(k), phu: `Chờ con sửa · ${kg}`, nut: "Xem ›" };
    case "dang_lam": return { tieu: tenGan(k), phu: `Đang làm · còn ${k.conNgay} ngày`, nut: `Xong ${t.xong}/${t.tong} ›` };
    case "da_duyet": return { tieu: tenGan(k), phu: `Đã duyệt · ${kg} · ${soViec}`, nut: "Xem ›" };
    default: return { tieu: tenLoai(k), phu: k.daDuyet ? `Đã đóng · ${kg}` : `Quá hạn, chưa duyệt · ${kg}`, nut: k.daDuyet ? `Xong ${t.xong}/${t.tong} ›` : "Xem ›" };
  }
}
