// Ô số nguyên (sao, phút). #743: gõ «2.5» trước đây mất dấu chấm NGAY từng phím («2» → «2.» → «2» → «25») nên thành 25 lặng lẽ.
// Giờ ô GIỮ dấu . , Ba Mẹ gõ (thấy đúng chữ mình gõ), còn docSoNguyen báo «Chỉ nhập số nguyên» và chặn nút Lưu / Chọn — không đổi giá trị ngầm.
// «1.000» (dấu chấm, đúng 3 số sau — hàng nghìn kiểu Việt) vẫn hiểu là 1000; dấu phẩy là dấu thập phân ⇒ «2,500» báo lỗi.

/** Chữ còn lại trong ô: chữ số và dấu . , (ký tự khác bỏ). Ô có thể bị gõ số âm (sao, phút) ⇒ dùng soCoDauGo, không dùng hàm này (#1056). */
export const soNguyenGo = (t: string): string => t.replace(/[^\d.,]/g, "");
/** #964: như soNguyenGo nhưng GIỮ dấu «-» đầu ô (Ba Mẹ gõ «-5» thấy đúng «-5» và được báo lỗi, không tự thành 5). */
// #1056: dấu trừ kiểu chữ («−» U+2212, «–» «—», «－» toàn khổ — bàn phím iOS / dán) cũng là dấu trừ, không bị bỏ thành số dương.
export const soCoDauGo = (t: string): string => t.replace(/[\u2010-\u2015\u2212\uFE63\uFF0D]/g, "-").replace(/[^\d.,-]/g, "").replace(/(?!^)-/g, "");

export const LOI_SO_NGUYEN = "Chỉ nhập số nguyên";
const NGHIN = /^\d{1,3}(\.\d{3})+$/;

/** Chuỗi ô ⇒ số nguyên; null khi trống; NaN khi có phần lẻ («2.5», «45,5», «3.») — bên gọi báo LOI_SO_NGUYEN. */
export function docSoNguyen(t: string): number | null {
  const s = t.trim();
  if (!s) return null;
  if (NGHIN.test(s)) return Number(s.replace(/\./g, ""));
  if (!/^\d+$/.test(s)) return Number.NaN;
  return Number(s);
}

/** Câu lỗi khi ô có phần lẻ, không thì null. */
export const loiSoNguyen = (t: string): string | null => (Number.isNaN(docSoNguyen(t)) ? LOI_SO_NGUYEN : null);

/** #964: ô số có chặn trên (Tặng sao «Tự nhập…»): số âm / 0 / quá trần ⇒ báo lỗi TẠI Ô, không tự đổi số (trước đây «-5» thành 5, «101» thành 100 lặng lẽ). */
export function loiSoTrongKhoang(t: string, toiDa: number, donVi = "sao"): string | null {
  const s = t.trim();
  if (!s) return null;
  if (s.startsWith("-")) return `Số ${donVi} phải lớn hơn 0`;
  const n = docSoNguyen(s);
  if (n === null) return null;
  if (Number.isNaN(n)) return LOI_SO_NGUYEN;
  if (n < 1) return `Số ${donVi} phải lớn hơn 0`;
  if (n > toiDa) return `Tối đa ${String(toiDa).replace(/\B(?=(\d{3})+(?!\d))/g, ".")} ${donVi}`;
  return null;
}
