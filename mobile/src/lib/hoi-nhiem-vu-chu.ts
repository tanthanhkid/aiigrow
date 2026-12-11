// #1136: phần thuần (không React Native) của màn «Con nghĩ còn nhiệm vụ nào con chưa làm không?» — test node được (hoi-nhiem-vu-chu.test.ts).

/** Ít hơn 5 chữ coi như chưa trả lời ⇒ hỏi lại. Một «chữ» = dãy liền chữ cái / dấu thanh / số — y như máy chủ (server/lib/hoi-nhiem-vu.ts › demChu):
 *  NFC / NFD như nhau, khoảng trắng và dấu câu không tính. */
const SO_CHU_TOI_THIEU = 5;
export const demChu = (s: string) => (s.normalize("NFC").match(/[\p{L}\p{M}\p{N}]+/gu) ?? []).length;
export const duChu = (s: string) => demChu(s) >= SO_CHU_TOI_THIEU;
/** App ở nền / máy khoá ít nhất ngần này rồi mở lại = «mở máy» lần mới (iOS không bắt được mở khoá màn hình — tính theo app về tiền cảnh). */
export const NEN_TOI_THIEU_MS = 30 * 60_000;
/** Từ nền lên tiền cảnh có tính là «mở máy» không. `xuongNen` null = chưa từng xuống nền. */
export const laMoMayLai = (xuongNen: number | null, bay: number) => xuongNen !== null && bay - xuongNen >= NEN_TOI_THIEU_MS;
/** Hàng chờ gửi bù: lỗi mạng (0), 401/409 (phiên / bé chưa sẵn), 5xx ⇒ giữ lại; 4xx khác (dữ liệu sai) ⇒ bỏ. */
export const giuLaiKhiLoi = (status: number) => !(status >= 400 && status < 500 && status !== 401 && status !== 409);
