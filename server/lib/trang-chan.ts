// #741: trang chặn tiếng Việt cho máy Con Windows (/trang-chan?trang=<tên miền>). Trình duyệt (Edge / Chrome / Cốc Cốc) chặn trang theo chính sách URLBlocklist
// và chỉ hiện trang lỗi tiếng Anh, không tuỳ biến được ⇒ khay AiiGrow chuyển tab bị chặn sang trang này (máy chủ AiiGrow luôn được cho phép trên máy Con).
// Trang không cần đăng nhập, không đọc dữ liệu gia đình: chỉ hiện lại tên miền khay gửi (đã lọc) và chỉ bé tới hộp «Xin Ba Mẹ mở» trên màn hình.

const TEN_MIEN = /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/;

/** Tên miền trong ?trang= (chữ thường, bỏ «*.» / «www.» đầu); sai dạng ⇒ null (trang hiện lời chung, không in chuỗi lạ). Cùng luật WebPolicy.Sach của agent. */
export function tenTrangChan(v: string | string[] | undefined): string | null {
  let t = (Array.isArray(v) ? v[0] : v ?? "").trim().toLowerCase();
  while (t.startsWith("*.") || t.startsWith(".")) t = t.replace(/^\*?\./, "");
  if (t.startsWith("www.")) t = t.slice(4);
  return t.length > 3 && t.length <= 100 && t.includes(".") && !t.includes("..") && TEN_MIEN.test(t) ? t : null;
}

/** Tiêu đề tab: CÓ dấu cách ⇒ agent không coi trang này là trang lỗi chặn (TrangChanWeb.TimMien chỉ nhận tiêu đề dạng địa chỉ) — không chuyển tab lặp. */
export const tieuDeTrangChan = (trang: string | null) => (trang ? `AiiGrow · Trang ${trang} chưa được mở` : "AiiGrow · Trang này chưa được mở");
