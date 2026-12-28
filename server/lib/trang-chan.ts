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

/** #1479: dấu không hiện (U+200B / U+200C) gắn cuối tiêu đề, mỗi giây một khác ⇒ khay nhận ra con vừa TẢI LẠI trang này và hiện lại hộp ngay
 *  (tiêu đề giống hệt thì không phân biệt được với đang ở yên). Agent bỏ dấu này trước khi đọc tên miền (XetTrang.MienTrangAiiGrow). */
export const dauLanTai = (ms: number) =>
  (Math.floor(ms / 1000) % 4096).toString(2).padStart(12, "0").replace(/0/g, "\u200b").replace(/1/g, "\u200c");

/** #1478: lời trên trang theo `ly` khay gửi (het_sao | gioi_han); không có / lạ ⇒ «chưa có trong danh sách». */
export function loiTrangChan(ly: string | string[] | undefined): { dau: string | null; dong: [string, string] } {
  const l = Array.isArray(ly) ? ly[0] : ly;
  if (l === "het_sao") return { dau: "Hết sao rồi", dong: ["Trang này tính bằng sao mà con dùng hết sao rồi.",
    "Con làm nhiệm vụ để có thêm sao, hoặc bấm «Xin Ba Mẹ cho vay sao» trong hộp AiiGrow trên màn hình. Có sao rồi, con mở lại trang là được."] };
  if (l === "gioi_han") return { dau: "Nghỉ một chút nhé", dong: ["Con đã chơi đủ giờ Ba Mẹ đặt.",
    "Hộp AiiGrow trên màn hình ghi khi nào con chơi tiếp được. Các trang không tính phút con vẫn dùng bình thường."] };
  return { dau: null, dong: ["Trang này chưa có trong danh sách Ba Mẹ cho con dùng trên máy này.",
    "Con muốn dùng thì bấm «Xin Ba Mẹ mở» trong hộp AiiGrow trên màn hình. Ba Mẹ đồng ý xong, con mở lại trang là được."] };
}
