// #1054 / #1134: bé đang chọn — MỘT giá trị dùng chung cho Hôm nay · Việc & quà · App & web · Báo cáo · Chờ duyệt, nhớ qua tải lại trang và
// mở lại app (web: localStorage; app: kho bền do be-dang-chon.ts cắm vào — SecureStore). Thuần (không React / Expo) để test; hook ở be-dang-chon.ts.
// «Cả nhà» (chế độ xem tổng ở Chờ duyệt) cũng dùng chung nhưng KHÔNG xoá bé đang chọn: tab không có chế độ tổng vẫn hiện bé trước đó.
// Máy mới (chưa chọn gì) ⇒ «Cả nhà» bật: Chờ duyệt mở ra như chuông (mọi việc của cả nhà); chọn một bé ở bất kỳ tab nào thì tắt.
const KHOA = "aiigrow.be-dang-chon";
const KHOA_CA_NHA = "aiigrow.be-dang-chon.ca-nha";

/** Kho bền bất đồng bộ (app). Web không cần: đọc / ghi localStorage ngay. */
export type KhoBen = { doc: (khoa: string) => Promise<string | null>; ghi: (khoa: string, v: string) => Promise<unknown> };

type TrangThai = { be: string | null; caNha: boolean };
let dang: TrangThai | undefined;   // undefined = chưa đọc kho
let kho: KhoBen | null = null;
let daChamTay = false;   // đã đổi trong phiên (chip / ?con=) trước khi kho bền đọc xong ⇒ giá trị trong kho không đè lại
const ngheDs = new Set<() => void>();
const bao = () => ngheDs.forEach((f) => f());

const docWeb = (k: string) => { try { return globalThis.localStorage?.getItem(k) ?? null; } catch { return null; } };
const ghiWeb = (k: string, v: string) => { try { globalThis.localStorage?.setItem(k, v); } catch { /* đầy bộ nhớ / bị chặn: giữ trong RAM */ } };

const doc = (): TrangThai => {
  if (dang === undefined) dang = { be: docWeb(KHOA), caNha: docWeb(KHOA_CA_NHA) !== "0" };
  return dang;
};
const ghi = (moi: TrangThai) => {
  const cu = doc();
  if (cu.be === moi.be && cu.caNha === moi.caNha) return;
  dang = moi;
  daChamTay = true;
  if (moi.be) ghiWeb(KHOA, moi.be);
  ghiWeb(KHOA_CA_NHA, moi.caNha ? "1" : "0");
  if (kho) {
    if (moi.be) void kho.ghi(KHOA, moi.be).catch(() => {});
    void kho.ghi(KHOA_CA_NHA, moi.caNha ? "1" : "0").catch(() => {});
  }
  bao();
};

/** App: cắm kho bền rồi đọc giá trị đã lưu (mở lại app vẫn nhớ bé). Lựa chọn đã đổi trong phiên trước khi đọc xong thì thắng. */
export async function camKhoBen(k: KhoBen): Promise<void> {
  kho = k;
  const [be, ca] = await Promise.all([k.doc(KHOA).catch(() => null), k.doc(KHOA_CA_NHA).catch(() => null)]);
  if (daChamTay || (!be && ca === null)) return;
  const cu = doc();
  const moi = { be: be ?? cu.be, caNha: ca === null ? cu.caNha : ca !== "0" };
  if (cu.be === moi.be && cu.caNha === moi.caNha) return;
  dang = moi;
  bao();
}

export const docBeDangChon = (): string | null => doc().be;
export const docCaNha = (): boolean => doc().caNha;
/** Chọn một bé (chip, ?con=, thông báo) ⇒ bé chung cho mọi tab, thoát chế độ «Cả nhà». */
export function datBeDangChon(id: string) { ghi({ be: id, caNha: false }); }
/** Bật / tắt «Cả nhà» — giữ nguyên bé đang chọn. */
export function datCaNha(bat: boolean) { ghi({ be: doc().be, caNha: bat }); }
export const ngheBeDangChon = (f: () => void) => { ngheDs.add(f); return () => { ngheDs.delete(f); }; };

/** Bé hiện ra: ?con= chưa áp (mở từ màn của một bé) > bé đã lưu > bé đầu. Bé không còn trong nhà (đã xoá) ⇒ bỏ qua. */
export function chonBe(ds: readonly { id: string }[] | undefined, vao: string | undefined, luu: string | null): string | null {
  if (!ds?.length) return null;
  const co = (id?: string | null) => !!id && ds.some((c) => c.id === id);
  return co(vao) ? vao! : co(luu) ? luu! : ds[0].id;
}

/** #1134: tin quà của máy chủ (đổi quà, đã trao, huỷ quà) mở «/diem-qua» ⇒ mở thẳng phần «Quà» (phần mặc định là «Việc») của ĐÚNG bé trong tin (`con`). */
export const denThongBao = (den: string, con?: string | null) =>
  (den === "/diem-qua" ? `/diem-qua?${con ? `con=${encodeURIComponent(con)}&` : ""}phan=qua` : den);

/** Chỉ cho test: về trạng thái máy mới. */
export function _datLai() { dang = undefined; kho = null; daChamTay = false; }
