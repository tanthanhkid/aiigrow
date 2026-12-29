// «App & web» 15/11 (#262 / #258, máy chủ PR #270 — docs/API.md › «App & web 15/11»): mỗi Con một chế độ «Mở hết» (không chặn, không trừ sao)
// hoặc «Theo danh sách» (danh sách trắng). Mỗi mục trong danh sách đúng một nhóm: «Trừ sao» (trả bằng sao · 1 sao = 1 phút) / «Không trừ sao»
// (vào thoải mái). Lời xin app / web = xin thêm vào danh sách: Trừ sao / Không trừ sao / Bỏ qua (Hoàn tác 60 giây). Không còn «chặn».
import { bm } from "./api";
import { coXacNhanTuoi } from "./xac-nhan-tuoi";
import type { BoQua, CheDo, DanhSach, DongDs, Kieu, Nhom } from "./app-web-chu";

export * from "./app-web-chu";

export const napDanhSach = (con: string) => bm.goi<DanhSach>(`con/${con}/danh-sach`);

export const doiCheDo = (con: string, cheDo: CheDo) => bm.goi<{ cheDo: CheDo; ten: string }>(`con/${con}/che-do`, { cheDo });
export type MucThem = { nhom: Nhom; ma?: string; ten?: string; muc?: string; kieu?: Kieu };
/** #751: trang 13+ cho bé dưới 13 tuổi ⇒ hỏi lại Ba Mẹ (coXacNhanTuoi). */
export const themVaoDs = (con: string, ds: MucThem[]) =>
  coXacNhanTuoi((them) => bm.goi<{ daDat: { ten: string; muc: string[]; nhom: Nhom }[]; choKhop: string[] }>(`con/${con}/danh-sach`, { ds, ...them }));
/** Đổi nhóm / bỏ một hàng: gửi đủ `muc[]`; hàng chờ khớp theo tên (chưa có `muc`) gửi `ten`. */
export const doiNhom = (con: string, h: Pick<DongDs, "muc" | "ten" | "choKhop">, nhom: Nhom) =>
  bm.goi(`con/${con}/danh-sach/doi`, { muc: h.muc, nhom, ...(h.choKhop ? { ten: h.ten } : {}) });
export const boKhoiDs = (con: string, h: Pick<DongDs, "muc" | "ten" | "choKhop">) =>
  bm.goi<{ bo: number }>(`con/${con}/danh-sach/bo`, { muc: h.muc, ...(h.choKhop ? { ten: h.ten } : {}) });

/** Lời xin app / web ⇒ thêm LÂU DÀI vào danh sách, đúng nhóm. */
export const themTuXin = (id: string, nhom: Nhom, loiNhan?: string, choCaiApp?: boolean) =>
  coXacNhanTuoi((them) => bm.goi<{ nhom: Nhom; muc: string }>(`yeu-cau/${id}/dong-y`, { nhom, ...(loiNhan ? { loiNhan } : {}), ...(choCaiApp ? { choCaiApp: true } : {}), ...them }));
/** «Bỏ qua»: không ghi gì, Con xin lại được; Hoàn tác được tới `hoanTacDen` (60 giây). */
export const boQuaXin = (id: string) => bm.goi<{ ok: boolean; hoanTacDen: string }>(`yeu-cau/${id}/bo-qua`, {});
export const hoanTacXin = (id: string) => bm.goi(`yeu-cau/${id}/hoan-tac`, {});
export const napBoQua = (con?: string) => bm.goi<{ ds: BoQua[] }>(`yeu-cau/bo-qua${con ? `?con=${con}` : ""}`);
/** #1018: gỡ một tệp HTML trên máy đã cho mở — theo URL (danh sách) hoặc theo lời xin vừa cho («Hoàn tác»). */
export const goTep = (con: string, b: { url: string } | { yeuCau: string }) => bm.goi<{ go: number }>(`con/${con}/tep/go`, b);
export const themLuon = (id: string, nhom: Nhom, choCaiApp?: boolean) =>
  coXacNhanTuoi((them) => bm.goi<{ nhom: Nhom; muc: string }>(`yeu-cau/${id}/them-luon`, { nhom, ...(choCaiApp ? { choCaiApp: true } : {}), ...them }));

