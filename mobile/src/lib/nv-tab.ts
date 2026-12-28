// Dữ liệu tab «Việc & quà» (trước 17/11: «Nhiệm vụ») (thiết kế chốt 05/11 bm-hang-ngay/36): MỘT hàm tải cho màn (tab)/diem-qua và nạp trước ở app/(tab)/_layout.tsx.
// Không gọi GET quy (quỹ phiếu AiiCafe — 410 từ 05/11). Sao + «đổi được P phút» lấy từ gia-dinh › con[] (soDu, phutDoiDuoc).
import { router } from "expo-router";
import { bm, LoiApi, type GiaDinh } from "./api";
import { quyenToi, type ChoDuyetMoi, type NhiemVuMoi, type Quyen } from "./hang-ngay";
import type { KeHoach } from "./ke-hoach";

export const KHOA_NV_TAB = "tab:nhiem-vu";

export type NvTab = { g: GiaDinh; nv: NhiemVuMoi[]; cd: ChoDuyetMoi; quyen: Quyen;
  /** #1463: kế hoạch con gửi (mọi bé). Máy chủ cũ chưa có đường này ⇒ []; lỗi khác ⇒ null, tab báo riêng, không làm hỏng cả tab */ kh: KeHoach[] | null };
const napKeHoach = () => bm.goi<{ ds: KeHoach[] }>("ke-hoach").then((r) => r.ds, (e: unknown) => (e instanceof LoiApi && e.status === 404 ? [] : null));
export const napNvTab = async (): Promise<NvTab> => {
  const [g, nv, cd, quyen, kh] = await Promise.all([bm.goi<GiaDinh>("gia-dinh"), bm.goi<{ ds: NhiemVuMoi[] }>("nhiem-vu"), bm.goi<ChoDuyetMoi>("cho-duyet"), quyenToi(), napKeHoach()]);
  return { g, nv: nv.ds, cd, quyen, kh };
};

/** Việc của một Con: đang bật và giao riêng cho Con đó hoặc cả nhà. */
export const viecCuaCon = (ds: NhiemVuMoi[], con: string) => ds.filter((x) => x.bat && (x.giao_cho === con || x.giao_cho === null));

/** #1048: mở danh sách việc của một Con (tab «Việc & quà» › «Việc mỗi ngày»). `moi` = id việc vừa thêm ⇒ tab đưa các việc đó lên đầu, ghi «Vừa thêm»
 *  và cuộn tới. Gọi từ màn ngăn xếp gốc (Giao việc / Thêm việc riêng) ⇒ `dismissTo` lùi về nhóm tab đã có, hoặc thay màn hiện tại khi nhóm tab chưa
 *  có trong ngăn xếp (web tải lại trang / mở thẳng đường dẫn) — ‹ không quay lại form vừa điền; `navigate` ở đó đẩy THÊM một bản nhóm tab.
 *  `tuTab`: gọi từ trong tab (Hôm nay) ⇒ không có gì để đóng, `navigate` đổi tab. */
export const xemViecCuaCon = (con: string, moi: string[] = [], tuTab = false) => {
  // #1134: phan: undefined ⇒ luôn về phần «Việc» (tab có thể đang giữ ?phan=qua từ lần trước)
  const toi = { pathname: "/diem-qua", params: moi.length ? { con, moi: moi.join(","), phan: undefined } : { con, phan: undefined } } as never;
  if (tuTab) router.navigate(toi); else router.dismissTo(toi);
};
