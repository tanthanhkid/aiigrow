// Xử lý chuỗi O(n) thay các regex có thể backtrack siêu tuyến tính trên đầu vào từ ngoài (SonarCloud S8786, #1386).
// Mỗi hàm giữ NGUYÊN kết quả của regex cũ (ghi ở chú thích) — test: chuoi-tuyen-tinh-1386.test.ts.

/** Có ký tự xuống dòng mà `.` trong regex JS (không cờ s) không khớp. */
export const coXuongDong = (s: string) => /[\n\r\u2028\u2029]/.test(s);

/** Bỏ mọi ký tự `ch` (một code unit) ở cuối — như `s.replace(/ch+$/, "")`. */
export function boDuoi(s: string, ch: string): string {
  let i = s.length;
  while (i > 0 && s[i - 1] === ch) i--;
  return s.slice(0, i);
}

/** Bỏ gạch chéo cuối — như `s.replace(/\/+$/, "")`. */
export const boGachCuoi = (s: string) => boDuoi(s, "/");

/** Dạng «phần@miền.đuôi» — như `/^[^@X]+@[^@X]+\.[^@X]+$/` với X = lớp ký tự `cam` (regex một lớp ký tự, không cờ g):
 *  đúng một @, trước @ không rỗng, không ký tự nào thuộc `cam`, miền có dấu chấm không đứng đầu / cuối. */
export function dangEmail(s: string, cam: RegExp): boolean {
  const a = s.indexOf("@");
  if (a < 1 || a !== s.lastIndexOf("@") || cam.test(s)) return false;
  const mien = s.slice(a + 1), c = mien.indexOf(".", 1);
  return c !== -1 && c < mien.length - 1;
}

/** Chữ trong «…» — như `/«(.*)»/.exec(s)?.[1]`: dòng đầu tiên có « đứng trước », lấy từ « đầu tới » cuối của dòng đó. */
export function giuaNgoacKep(s: string): string | undefined {
  for (const dong of s.split(/[\n\r\u2028\u2029]/)) {
    const i = dong.indexOf("«"), j = dong.lastIndexOf("»");
    if (i !== -1 && j > i) return dong.slice(i + 1, j);
  }
  return undefined;
}
