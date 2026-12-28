// #1462 «Kế hoạch» phía Con: kiểu dữ liệu, khoảng ngày + câu chữ, bản nháp, nhãn «Đã đổi» / «Mới thêm», gửi và gửi lại. Thuần (không React / Expo) để test.
// Hợp đồng máy chủ: docs/API-KE-HOACH.md. «Hôm nay» luôn lấy từ máy chủ (`moc.homNay`, theo múi giờ gia đình), không dùng giờ máy của con.

export type LoaiKh = "ngay" | "tuan" | "thang";
export type CachKh = "anh" | "ghi_am" | "van_ban";
type Khoang = { loai: LoaiKh; tuNgay: string; denNgay: string };
export type MocKh = { homNay: string; ngayMai: string; tuanNay: Khoang; tuanToi: Khoang; thangNay: Khoang; thangToi: Khoang };
type NoiDung = { ten: string; soLan: number; cach: CachKh };
type ViecCu = NoiDung & { id: string };
export type ViecKh = ViecCu & { sao: number | null; baMeBo: boolean; canSua: boolean; nhan: "moi" | "doi" | null } & LamViec;
/** #1464 phần theo dõi lúc làm. `guiDuoc` là nơi DUY NHẤT quyết định có nút «Khoe Ba Mẹ»: việc nhiều lần có thể vừa có bài chờ vừa khoe tiếp được. */
type LamViec = { taskId: string | null; tinhTrang: "chua_toi_ngay" | "con_lan" | "lam_lai" | "cho_duyet" | "xong" | "het_han" | null; guiDuoc: boolean; daLam: number; saoDuoc: number;
  /** id các bài đang chờ Ba Mẹ */ luotCho: string[]; lamLai: { luot: string; loiNhan: string | null; lyDo: string | null } | null; tuChoi: { lyDo: string | null; luc: string } | null;
  /** số lần bị lỡ khi hết hạn */ soLanLo: number };
export type KeHoach = Khoang & {
  id: string; trangThai: "nhap" | "cho_duyet" | "can_sua" | "da_duyet" | "dang_lam" | "het_han"; daDuyet: boolean; ban: number; suaDuoc: boolean;
  /** 0 giờ ngày đầu, theo giờ nhà (ISO UTC). */ batDauLuc: string; /** 0 giờ sau ngày cuối, theo giờ nhà (ISO UTC). */ han: string;
  /** #1465: «hôm nay» của gia đình, app chép từ `moc.homNay` (máy chủ không gửi kèm từng kế hoạch) — kế hoạch đã hết hạn mới gọi được «Tuần trước». */ homNay?: string | null;
  /** tổng của các việc được giữ */ tongLan: number; daLam: number; saoDuoc: number;
  batDauSau: number; conNgay: number; loiNhan: string | null; nguoiXuLy: string | null; xuLyLuc: string | null; guiLuc: string | null;
  viec: ViecKh[]; saoToiDa: number | null;
};

/** Giới hạn của máy chủ (server/lib/ke-hoach.ts). */
export const TEN_TOI_DA = 90, SO_LAN_TOI_DA = 100, VIEC_TOI_DA = 30;
const XA_TOI_DA_NGAY = 366;

export const TEN_LOAI: Record<LoaiKh, string> = { ngay: "1 ngày", tuan: "1 tuần", thang: "1 tháng" };
export const CACH_KHOE: { gia: CachKh; chu: string; phu: string }[] = [
  { gia: "anh", chu: "Chụp hình", phu: "chụp hình" }, { gia: "ghi_am", chu: "Thu tiếng", phu: "thu tiếng" }, { gia: "van_ban", chu: "Viết vài câu", phu: "viết vài câu" },
];
/** Cách khoe dùng được trên máy này: máy không thu tiếng được thì «Thu tiếng» đổi thành «Chụp hình» (máy chủ đòi bản ghi thật, không gửi thay được). */
export const cachTrenMay = (cach: CachKh, coGhi: boolean): CachKh => (cach === "ghi_am" && !coGhi ? "anh" : cach);
export const laLoai = (v: unknown): v is LoaiKh => v === "ngay" || v === "tuan" || v === "thang";

/** Gợi ý việc: bấm là điền tên + cách khoe hay dùng cho việc đó (con đổi được). */
const VIEC_NGAN: { chu: string; ten: string; cach: CachKh }[] = [
  { chu: "Gấp quần áo", ten: "Gấp quần áo", cach: "anh" }, { chu: "Tưới cây", ten: "Tưới cây", cach: "anh" },
  { chu: "Tập đàn", ten: "Tập đàn 15 phút", cach: "ghi_am" }, { chu: "Vẽ tranh", ten: "Vẽ một bức tranh", cach: "anh" },
];
export const GOI_Y_KH: Record<LoaiKh, typeof VIEC_NGAN> = {
  ngay: VIEC_NGAN, tuan: VIEC_NGAN,
  thang: [{ chu: "Đọc sách", ten: "Đọc xong 1 cuốn sách", cach: "van_ban" }, { chu: "Đi bơi", ten: "Đi bơi", cach: "anh" },
    { chu: "Dọn tủ", ten: "Dọn tủ đồ chơi", cach: "anh" }, { chu: "Tập đàn", ten: "Tập một bản đàn mới", cach: "ghi_am" }],
};

// ---------------------------------------------------------------- ngày (chuỗi YYYY-MM-DD, tính bằng UTC nên không lệ thuộc múi giờ máy)

const so = (d: string) => d.split("-").map(Number) as [number, number, number];
export const congNgay = (d: string, n: number) => { const [y, m, ng] = so(d); return new Date(Date.UTC(y, m - 1, ng + n)).toISOString().slice(0, 10); };
/** 0 = thứ Hai … 6 = Chủ Nhật. */
const thu = (d: string) => (new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7;
const THU = ["thứ Hai", "thứ Ba", "thứ Tư", "thứ Năm", "thứ Sáu", "thứ Bảy", "Chủ Nhật"];
const hoaDau = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const ngayThang = (d: string) => { const [, m, ng] = so(d); return `${ng}/${m}`; };
/** «thứ Bảy 2/1» */
export const thuNgay = (d: string) => `${THU[thu(d)]} ${ngayThang(d)}`;

/** Khoảng chứa `ngay` (cùng luật máy chủ): đúng ngày đó · thứ Hai → Chủ Nhật · ngày đầu → ngày cuối tháng. */
export function khoangCua(loai: LoaiKh, ngay: string): Khoang {
  if (loai === "tuan") { const tu = congNgay(ngay, -thu(ngay)); return { loai, tuNgay: tu, denNgay: congNgay(tu, 6) }; }
  if (loai === "thang") { const [y, m] = so(ngay); return { loai, tuNgay: `${ngay.slice(0, 8)}01`, denNgay: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) }; }
  return { loai, tuNgay: ngay, denNgay: ngay };
}

export const cauHan = (k: Khoang) => `Hạn: hết ${k.loai === "tuan" ? thuNgay(k.denNgay) : `ngày ${ngayThang(k.denNgay)}`}`;
/** «Làm hôm nào cũng được, từ thứ Hai 28/12 tới hết Chủ Nhật 3/1.» */
export const cauLamLuc = (k: Khoang) => (k.loai === "ngay" ? `Làm trong ngày ${thuNgay(k.tuNgay)}.`
  : k.loai === "tuan" ? `Làm hôm nào cũng được, từ ${thuNgay(k.tuNgay)} tới hết ${thuNgay(k.denNgay)}.`
    : `Làm hôm nào cũng được, từ ngày ${ngayThang(k.tuNgay)} tới hết ngày ${ngayThang(k.denNgay)}.`);

/** Các nút chọn nhanh. `phu` của «Ngày khác» do màn tự ghi (chưa chọn: «Xem lịch»). */
export function chonNhanh(loai: LoaiKh, moc: MocKh): { chu: string; phu: string; ngay: string }[] {
  if (loai === "ngay") return [{ chu: "Hôm nay", phu: ngayThang(moc.homNay), ngay: moc.homNay }, { chu: "Ngày mai", phu: ngayThang(moc.ngayMai), ngay: moc.ngayMai }];
  const dai = (k: Khoang) => `${ngayThang(k.tuNgay)} – ${ngayThang(k.denNgay)}`;
  if (loai === "tuan") {
    const sauNua = khoangCua("tuan", congNgay(moc.tuanToi.denNgay, 1));
    return [{ chu: "Tuần này", k: moc.tuanNay }, { chu: "Tuần tới", k: moc.tuanToi }, { chu: "Tuần sau nữa", k: sauNua }].map(({ chu, k }) => ({ chu, phu: dai(k), ngay: k.tuNgay }));
  }
  return [{ chu: "Tháng này", phu: `đến ${ngayThang(moc.thangNay.denNgay)}`, ngay: moc.thangNay.tuNgay }, { chu: "Tháng sau", phu: dai(moc.thangToi), ngay: moc.thangToi.tuNgay }];
}
/** Mở màn lập: chọn sẵn khoảng kế tiếp (ngày mai / tuần tới / tháng sau) — kế hoạch còn chờ Ba Mẹ duyệt. */
const ngayMacDinh = (loai: LoaiKh, moc: MocKh) => (loai === "ngay" ? moc.ngayMai : loai === "tuan" ? moc.tuanToi.tuNgay : moc.thangToi.tuNgay);
export const cungKhoang = (loai: LoaiKh, a: string, b: string) => khoangCua(loai, a).tuNgay === khoangCua(loai, b).tuNgay;

type ChoTieu = Khoang & Pick<KeHoach, "batDauSau" | "conNgay" | "homNay">;
/** «Hôm nay» của gia đình: có sẵn (`homNay`), không thì suy từ `batDauSau` / `conNgay` máy chủ trả; đã hết hạn mà không có sẵn thì không biết ⇒ null. */
const homNayCua = (kh: ChoTieu) => kh.homNay ?? (kh.batDauSau > 0 ? congNgay(kh.tuNgay, -kh.batDauSau) : kh.conNgay > 0 ? congNgay(kh.denNgay, 1 - kh.conNgay) : null);

/** Mốc ISO theo giờ nhà (không theo múi giờ máy con): «19:30», không phải hôm nay thì «19:30 ngày 25/12». Độ lệch giờ nhà suy từ `han` (0 giờ sau ngày cuối). */
export function lucNha(iso: string | null, kh: ChoTieu & Pick<KeHoach, "han">): string {
  const lech = Date.parse(`${congNgay(kh.denNgay, 1)}T00:00:00Z`) - Date.parse(kh.han), moc = iso ? Date.parse(iso) + lech : NaN;
  if (!Number.isFinite(moc)) return "";
  const t = new Date(moc).toISOString(), ngay = t.slice(0, 10);
  return ngay === homNayCua(kh) ? t.slice(11, 16) : `${t.slice(11, 16)} ngày ${ngayThang(ngay)}`;
}

/** «Tuần tới · 28/12 – 3/1», «Tuần trước · 14/12 – 20/12», «Ngày mai · Chủ Nhật 27/12», «Tháng 3/2027». */
export function tieuKeHoach(kh: ChoTieu): string {
  const homNay = homNayCua(kh);
  const dai = `${ngayThang(kh.tuNgay)} – ${ngayThang(kh.denNgay)}`;
  if (kh.loai === "ngay") {
    const ten = homNay === kh.tuNgay ? "Hôm nay" : kh.batDauSau === 1 ? "Ngày mai" : null;
    return ten ? `${ten} · ${thuNgay(kh.tuNgay)}` : hoaDau(thuNgay(kh.tuNgay));
  }
  if (kh.loai === "tuan") {
    const t0 = homNay && khoangCua("tuan", homNay).tuNgay;
    const i = t0 ? [0, 7, 14, -7].findIndex((n) => congNgay(t0, n) === kh.tuNgay) : -1;
    return i < 0 ? `Tuần ${dai}` : `${["Tuần này", "Tuần tới", "Tuần sau nữa", "Tuần trước"][i]} · ${dai}`;
  }
  const t = homNay && khoangCua("thang", homNay);
  if (t && t.tuNgay === kh.tuNgay) return `Tháng này · ${dai}`;
  if (t && congNgay(t.denNgay, 1) === kh.tuNgay) return `Tháng sau · ${dai}`;
  const [y, m] = so(kh.tuNgay);
  return homNay && kh.denNgay < homNay && y === so(homNay)[0] ? `Tháng ${m} · ${dai}` : `Tháng ${m}/${y}`;
}
/** Tên và khoảng ngày tách riêng cho đầu màn: «Tuần này» + «21/12 – 27/12»; tên đã có ngày thì `dai` null. */
export const tachTieu = (kh: ChoTieu): { ten: string; dai: string | null } => { const [ten, dai] = tieuKeHoach(kh).split(" · "); return { ten, dai: dai ?? null }; };

// ---------------------------------------------------------------- lịch «Ngày khác»

export const NGAY_LICH = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
/** Các ô của tháng chứa `ngay`: ô trống đầu tháng là null, cột đầu là thứ Hai. */
export function oLich(ngay: string): (string | null)[] {
  const k = khoangCua("thang", ngay), dau: null[] = Array.from({ length: thu(k.tuNgay) }, () => null);
  return [...dau, ...Array.from({ length: so(k.denNgay)[2] }, (_, i) => congNgay(k.tuNgay, i))];
}
/** Ngày đã qua và ngày quá xa (máy chủ từ chối) không chọn được. */
export const chonDuoc = (ngay: string, homNay: string) => ngay >= homNay && ngay <= congNgay(homNay, XA_TOI_DA_NGAY);
export const tenThang = (ngay: string) => { const [y, m] = so(ngay); return `Tháng ${m} năm ${y}`; };
/** Ngày đầu tháng trước / sau; null khi cả tháng đó không còn ngày nào chọn được. */
export function thangKe(ngay: string, buoc: 1 | -1, homNay: string): string | null {
  const k = khoangCua("thang", ngay), den = khoangCua("thang", buoc === 1 ? congNgay(k.denNgay, 1) : congNgay(k.tuNgay, -1));
  return den.denNgay < homNay || den.tuNgay > congNgay(homNay, XA_TOI_DA_NGAY) ? null : den.tuNgay;
}

// ---------------------------------------------------------------- bản nháp

/** Một việc đang lập. `k`: khoá trên màn; `id`: có khi máy chủ đã biết việc này; `bo`: vừa bỏ, còn lấy lại được (chỉ khi sửa kế hoạch đã gửi). */
export type ViecNhap = NoiDung & { k: string; id?: string; bo?: boolean };
/** Bản con đang lập hoặc đang sửa. `khoa`: sinh một lần, máy chủ dùng để không tạo hai kế hoạch; `id` + `ban`: đang sửa kế hoạch có sẵn;
 *  `trangThai`: trạng thái con đang thấy lúc gửi (Ba Mẹ vừa nhờ sửa mà con chưa thấy thì máy chủ không nhận đè); `daGui`: nội dung các lần đã bấm gửi — mất phản hồi rồi sửa tiếp thì đối chiếu để giữ đúng id từng việc. */
export type Nhap = { khoa: string; loai: LoaiKh; ngay: string; viec: ViecNhap[]; id?: string; ban?: number; trangThai?: KeHoach["trangThai"]; daGui?: ViecNhap[][];
  /** #1465: lập từ kế hoạch cũ có id này («Chọn lại») */ chonLaiTu?: string };

/** Tên chỗ lưu nháp: tách theo bé (máy có thể dùng chung) và theo kế hoạch. */
export const tenKho = (con: string, khoa: string) => `${con}_${khoa}`.replace(/[^\w-]/g, "-");

export const nhapMoi = (khoa: string, loai: LoaiKh, moc: MocKh): Nhap => ({ khoa, loai, ngay: ngayMacDinh(loai, moc), viec: [] });
export const nhapTu = (kh: KeHoach): Nhap => ({ khoa: kh.id, id: kh.id, ban: kh.ban, loai: kh.loai, ngay: kh.tuNgay,
  viec: kh.viec.map((x) => ({ k: x.id, id: x.id, ten: x.ten, soLan: x.soLan, cach: x.cach })) });
/** «Chọn lại» kế hoạch cũ: việc Ba Mẹ giữ, bỏ id và sao; ngày cũ đã qua nên về khoảng mặc định, con chọn lại. `coGhi`: máy này thu tiếng được. */
export const nhapChonLai = (kh: KeHoach, khoa: string, moc: MocKh, coGhi: boolean): Nhap => ({ ...nhapMoi(khoa, kh.loai, moc), chonLaiTu: kh.id,
  viec: kh.viec.filter((x) => !x.baMeBo).map(({ ten, soLan, cach }, i) => ({ k: `m${i + 1}`, ten, soLan, cach: cachTrenMay(cach, coGhi) })) });
/** Đổi 1 ngày / 1 tuần / 1 tháng: giữ nguyên các việc, chọn lại khoảng mặc định của loại mới. */
export const doiLoai = (n: Nhap, loai: LoaiKh, moc: MocKh): Nhap => (loai === n.loai ? n : { ...n, loai, ngay: ngayMacDinh(loai, moc) });
/** Nháp để qua ngày: khoảng cũ đã qua ⇒ về khoảng mặc định, các việc giữ nguyên. */
export const chuanKhoang = (n: Nhap, moc: MocKh): Nhap => (khoangCua(n.loai, n.ngay).denNgay < moc.homNay ? { ...n, ngay: ngayMacDinh(n.loai, moc) } : n);

/** Đọc bản nháp đã lưu trên máy; hỏng / sai dạng ⇒ null. */
export function docNhap(chu: string | null): Nhap | null {
  if (!chu) return null;
  try {
    const n = JSON.parse(chu) as Nhap;
    const viecDung = (v: ViecNhap) => typeof v?.k === "string" && typeof v.ten === "string" && Number.isInteger(v.soLan) && CACH_KHOE.some((c) => c.gia === v.cach);
    return n && typeof n.khoa === "string" && laLoai(n.loai) && /^\d{4}-\d{2}-\d{2}$/.test(n.ngay) && Array.isArray(n.viec) && n.viec.every(viecDung) ? n : null;
  } catch { return null; }
}

export const viecGiu = (viec: ViecNhap[]) => viec.filter((v) => !v.bo);
export const themViec = (n: Nhap, v: NoiDung): Nhap => {
  const lon = Math.max(0, ...[...n.viec, ...(n.daGui ?? []).flat()].map((x) => Number(/^m(\d+)$/.exec(x.k)?.[1] ?? 0)));   // không dùng lại khoá của việc đã bỏ
  return { ...n, viec: [...n.viec, { ...v, k: `m${lon + 1}` }] };
};
export const suaViec = (n: Nhap, k: string, v: NoiDung): Nhap => ({ ...n, viec: n.viec.map((x) => (x.k === k ? { ...x, ...v } : x)) });
/** Bỏ việc: kế hoạch đã gửi (`ban` > 0) thì chỉ đánh dấu để lấy lại được; đang lập thì xoá hẳn. */
export const boViec = (n: Nhap, k: string): Nhap => ({ ...n, viec: n.ban ? n.viec.map((x) => (x.k === k ? { ...x, bo: true } : x)) : n.viec.filter((x) => x.k !== k) });
export const layLai = (n: Nhap, k: string): Nhap => ({ ...n, viec: n.viec.map(({ bo, ...x }) => (x.k === k || !bo ? x : { ...x, bo })) });

const cungViec = (a: NoiDung, b: NoiDung) => a.ten === b.ten && a.soLan === b.soLan && a.cach === b.cach;
const cungDs = (a: NoiDung[], b: NoiDung[]) => a.length === b.length && a.every((x, i) => cungViec(x, b[i]));

/** Nhãn của một việc so với bản đã gửi `cu`. */
export function nhanViec(v: ViecNhap, cu: ViecCu[]): "moi" | "doi" | null {
  const t = cu.find((x) => x.id === v.id);
  return !t ? "moi" : cungViec(t, v) ? null : "doi";
}
export const CHU_NHAN = { moi: "Mới thêm", doi: "Đã đổi" } as const;
export const coDoi = (viec: ViecNhap[], cu: ViecCu[]) => viec.some((v) => (v.bo ? cu.some((x) => x.id === v.id) : nhanViec(v, cu) !== null));

/** «3 lần · chụp hình»; chỉ đổi số lần ⇒ «2 lần, trước là 3 lần». */
export function phuViec(v: NoiDung, truoc?: NoiDung): string {
  if (truoc && truoc.soLan !== v.soLan && truoc.ten === v.ten && truoc.cach === v.cach) return `${v.soLan} lần, trước là ${truoc.soLan} lần`;
  return `${v.soLan} lần · ${CACH_KHOE.find((c) => c.gia === v.cach)?.phu ?? ""}`;
}

// ---------------------------------------------------------------- gửi

type Goi = <T>(duong: string, body?: unknown) => Promise<T>;
export type BaoKh = "da_duyet" | "da_duyet_giu" | "can_sua" | "ban_moi" | "ban_moi_giu" | "het_han" | "het_han_giu";
/** `xong`: Ba Mẹ có đúng bản của con. `mo`: không gửi, mở kế hoạch `keHoach` và nói vì sao; `giu`: phần con đang sửa, giữ lại để
 *  sửa tiếp trên kế hoạch đó; `lapLai`: phần con đang lập thành bản nháp của một kế hoạch mới (kế hoạch cũ đã duyệt / hết hạn). */
export type KetQuaGui = { loai: "xong"; keHoach: KeHoach } | { loai: "mo"; keHoach: KeHoach; bao: BaoKh; giu?: Nhap; lapLai?: boolean };

/** Ghi lại nội dung sắp gửi (giữ 5 lần gần nhất). Lưu xuống máy TRƯỚC khi gọi `guiKeHoach`. */
export function ghiLanGui(n: Nhap): Nhap {
  const lan = viecGiu(n.viec), cu = n.daGui ?? [];
  return cu.length && cungDs(cu[cu.length - 1], lan) ? n : { ...n, daGui: [...cu, lan].slice(-5) };
}

/** Gắn id của máy chủ vào việc trên màn, kẻo gửi lại thành «Mới thêm» hết. `lan` = lần gửi đã tới máy chủ (cùng thứ tự với `mayChu`);
 *  không có thì khớp theo nội dung rồi theo tên. */
function ganId(viec: ViecNhap[], mayChu: ViecCu[], lan?: ViecNhap[]): ViecNhap[] {
  const theoLan = new Map((lan ?? []).map((x, i) => [x.k, mayChu[i].id])), coId = new Set(mayChu.map((x) => x.id));
  const ra = viec.map((v) => ({ ...v, id: theoLan.get(v.k) ?? (v.id && coId.has(v.id) ? v.id : undefined) }));
  if (lan) return ra;
  const daGan = new Set(ra.map((v) => v.id)), con = mayChu.filter((x) => !daGan.has(x.id));
  for (const khop of [cungViec, (a: NoiDung, b: NoiDung) => a.ten === b.ten]) for (const v of ra) {
    const i = v.id ? -1 : con.findIndex((x) => khop(x, v));
    if (i >= 0) v.id = con.splice(i, 1)[0].id;
  }
  return ra;
}

const lanDaToi = (n: Nhap, kh: KeHoach) => (n.daGui ?? []).find((x) => cungDs(x, kh.viec));
const noiVao = (n: Nhap, kh: KeHoach): Nhap => ({ ...n, id: kh.id, ban: kh.ban, trangThai: kh.trangThai, viec: ganId(n.viec, kh.viec, lanDaToi(n, kh)) });

/** Mở lại bản sửa dở của kế hoạch `kh`. Khác số bản: do chính máy này gửi (mất phản hồi) ⇒ nối phần sửa vào bản mới; máy khác sửa ⇒ bỏ (`mat`), màn phải báo con. */
export function moLaiNhap(cu: Nhap | null, kh: KeHoach): { nhap: Nhap; mat: boolean } {
  if (!cu || cu.id !== kh.id) return { nhap: nhapTu(kh), mat: false };
  if (cu.ban === kh.ban) return { nhap: cu, mat: false };
  return lanDaToi(cu, kh) ? { nhap: noiVao(cu, kh), mat: false } : { nhap: nhapTu(kh), mat: true };
}
/** Phần đang lập thành bản nháp của kế hoạch mới: khoá mới, quên kế hoạch cũ. */
export const thanhNhapMoi = (n: Nhap, khoa: string): Nhap => ({ khoa, loai: n.loai, ngay: n.ngay, viec: viecGiu(n.viec).map(({ k, ten, soLan, cach }) => ({ k, ten, soLan, cach })) });

const loiCua = (e: unknown) => (e && typeof e === "object" ? (e as { ma?: string; them?: Record<string, unknown> }) : {});
export const maLoi = (e: unknown) => loiCua(e).ma;
const CAN_XEM_LAI = ["da_gui", "da_duyet", "da_sua_ban_moi", "het_han", "chua_doi", "duoc_nho_sua"];

/** Gửi bản con đang lập / đang sửa. Máy chủ báo kế hoạch đã khác (409) ⇒ lấy lại kế hoạch rồi mới quyết: Ba Mẹ đã duyệt thì mở bản đã duyệt, không gửi đè;
 *  lần gửi trước đã tới mà mất phản hồi thì gửi tiếp phần con vừa sửa, giữ id từng việc. Lỗi khác (mất mạng, dữ liệu sai) ném ra cho màn. */
export async function guiKeHoach(goi: Goi, n: Nhap, conThu = 2, lapMoi = !n.id): Promise<KetQuaGui> {
  const viec = viecGiu(n.viec).map(({ id, ten, soLan, cach }) => ({ ...(id ? { id } : {}), ten, soLan, cach }));
  const than = { loai: n.loai, ngay: n.ngay, viec };
  try {
    const r = n.id ? await goi<{ keHoach: KeHoach }>(`ke-hoach/${n.id}/gui`, { ban: n.ban ?? 0, ...(n.trangThai ? { trangThai: n.trangThai } : {}), ...than })
      : await goi<{ keHoach: KeHoach }>("ke-hoach", { khoa: n.khoa, ...than, gui: true, ...(n.chonLaiTu ? { chonLaiTu: n.chonLaiTu } : {}) });
    return { loai: "xong", keHoach: r.keHoach };
  } catch (e) {
    // «Chọn lại» kế hoạch còn đang làm (máy chủ chỉ nhận kế hoạch hết hạn) hoặc vừa bị xoá ở máy khác ⇒ các việc đã nằm trong bản nháp, gửi như lập mới
    if (!n.id && n.chonLaiTu && ["chua_het_han", "khong_thay"].includes(maLoi(e) ?? "")) return guiKeHoach(goi, { ...n, chonLaiTu: undefined }, conThu, lapMoi);
    const { ma, them } = loiCua(e), id = n.id ?? (typeof them?.id === "string" ? them.id : null);
    if (!id || !ma || !CAN_XEM_LAI.includes(ma)) throw e;
    const kh = (await goi<{ keHoach: KeHoach }>(`ke-hoach/${id}`)).keHoach;
    // con đang lập mới mà kế hoạch của lần gửi trước (mất phản hồi) đã xong chuyện ⇒ không bỏ việc con vừa ghi
    if (kh.daDuyet) return { loai: "mo", keHoach: kh, ...(lapMoi ? { bao: "da_duyet_giu", lapLai: true } as const : { bao: "da_duyet" } as const) };
    if (kh.trangThai === "het_han") return { loai: "mo", keHoach: kh, ...(lapMoi ? { bao: "het_han_giu", lapLai: true } as const : { bao: "het_han" } as const) };
    if (ma === "chua_doi") return { loai: "xong", keHoach: kh };
    const tiep = noiVao(n, kh);
    // không phải bản con đang sửa, cũng không phải bản máy này từng gửi ⇒ máy khác vừa sửa, không đè
    if (!lanDaToi(n, kh) && n.ban !== kh.ban) return { loai: "mo", keHoach: kh, ...(lapMoi ? { bao: "ban_moi_giu", giu: tiep } as const : { bao: "ban_moi" } as const) };
    if (kh.trangThai === "can_sua") return { loai: "mo", keHoach: kh, bao: "can_sua", giu: tiep };   // con phải thấy lời Ba Mẹ rồi tự bấm gửi lại
    if (conThu <= 0) throw e;
    return guiKeHoach(goi, tiep, conThu - 1, lapMoi);
  }
}

export const CAU_BAO: Record<BaoKh, string> = {
  da_duyet: "Ba Mẹ vừa duyệt kế hoạch này rồi nên con không sửa được nữa. Đây là bản đã duyệt.",
  can_sua: "Ba Mẹ vừa nhờ con sửa. Phần con đang sửa vẫn còn, con bấm Sửa kế hoạch để làm tiếp nhé.",
  da_duyet_giu: "Kế hoạch con gửi lần trước đã được Ba Mẹ duyệt. Các việc con vừa ghi vẫn còn trong bản nháp ở tab Kế hoạch, con gửi thành kế hoạch mới được nhé.",
  het_han_giu: "Kế hoạch con gửi lần trước đã hết hạn. Các việc con vừa ghi vẫn còn trong bản nháp ở tab Kế hoạch, con gửi thành kế hoạch mới được nhé.",
  ban_moi: "Kế hoạch vừa được sửa ở máy khác nên phần con sửa dở không còn. Đây là bản mới nhất, con sửa trên bản này nhé.",
  ban_moi_giu: "Kế hoạch này vừa được sửa ở máy khác. Phần con đang sửa vẫn còn, con bấm Sửa kế hoạch để xem lại rồi gửi nhé.",
  het_han: "Kế hoạch này đã hết hạn nên không gửi được nữa.",
};
export const CAU_MAT_MANG = "Chưa gửi được vì mất mạng. Các việc con nhập vẫn còn nguyên, có mạng thì bấm gửi lại nhé.";
