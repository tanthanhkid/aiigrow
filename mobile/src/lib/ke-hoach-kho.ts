// #1462: bản kế hoạch con đang lập dở, lưu trên máy (thoát giữa chừng, tắt app vẫn còn), tách theo từng bé vì máy có thể dùng chung.
// App: một tệp JSON trong Documents/ke-hoach-nhap (SecureStore không chứa nổi 30 việc); web: localStorage.
import { Directory, File, Paths } from "expo-file-system";
import { Platform } from "react-native";
import { docNhap, tenKho, type Nhap } from "./ke-hoach-con";

/** `moi` = kế hoạch chưa gửi lần nào; còn lại là id của kế hoạch đang sửa. */
export const NHAP_MOI = "moi";
const nghe = new Set<(con: string, khoa: string, conLai: boolean) => void>();
/** Nghe bản nháp vừa ghi / xoá (`conLai` = còn nháp): con thoát ra lúc đang gửi, gửi xong tab phải bỏ thẻ «đang lập dở». Trả hàm gỡ. */
export const ngheKho = (f: (con: string, khoa: string, conLai: boolean) => void) => { nghe.add(f); return () => { nghe.delete(f); }; };
const tep = (con: string, khoa: string) => new File(new Directory(Paths.document, "ke-hoach-nhap"), `${tenKho(con, khoa)}.json`);
const khoaWeb = (con: string, khoa: string) => `aiig_ke_hoach_${tenKho(con, khoa)}`;

export async function docNhapKho(con: string, khoa: string): Promise<Nhap | null> {
  try {
    if (Platform.OS === "web") return docNhap(globalThis.localStorage?.getItem(khoaWeb(con, khoa)) ?? null);
    const t = tep(con, khoa);
    return t.exists ? docNhap(await t.text()) : null;
  } catch { return null; }
}

/** Ghi (hoặc `null` = xoá). Máy hết chỗ ⇒ bỏ qua: màn đang mở vẫn giữ đủ việc, chỉ mất khi tắt app. */
export async function ghiNhapKho(con: string, khoa: string, n: Nhap | null): Promise<void> {
  try {
    if (Platform.OS === "web") {
      if (n) globalThis.localStorage?.setItem(khoaWeb(con, khoa), JSON.stringify(n)); else globalThis.localStorage?.removeItem(khoaWeb(con, khoa));
      return;
    }
    const t = tep(con, khoa);
    if (!n) { if (t.exists) t.delete(); return; }
    const tm = new Directory(Paths.document, "ke-hoach-nhap");
    if (!tm.exists) tm.create({ intermediates: true, idempotent: true });
    await t.write(JSON.stringify(n));
  } catch { /* xem trên */ } finally { nghe.forEach((f) => f(con, khoa, !!n)); }
}
