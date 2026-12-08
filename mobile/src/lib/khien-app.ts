// #1071 — nối module native `aiigrow-khien` vào chế độ máy Con: một bộ nhịp dùng chung cho cả app (ghép, TreProvider, màn Ba Mẹ chọn app).
// Bản không bật AIIGROW_KHIEN / Android / web: module trả `coKhien=false` ⇒ mọi lời gọi không làm gì (giữ hành vi cũ).
import { Platform } from "react-native";
import { router } from "expo-router";
import * as Khien from "../../modules/aiigrow-khien";
import { GOC } from "./api";
import { kid, may } from "./api-tre";
import { taoNhipKhien } from "./khien-tre";

export { Khien };
export const coKhien = Khien.coKhien;

export const nhipKhien = taoNhipKhien({
  khien: Khien,
  mayChu: GOC,
  layToken: () => may.lay(),
  coPhienCon: () => kid.co(),
  // máy bị gỡ ⇒ quên cả phiên bé (ghép lại phải chọn tên + PIN) rồi về màn ghép
  // daGo (Ba Mẹ gỡ máy) ⇒ datMay(null) gỡ khiên; 401 ⇒ chỉ xoá token JS (native giữ kế hoạch + app đã chọn tới khi ghép lại)
  veGhep: (daGo) => { void Promise.allSettled([may.dat(null, { chiMay: !daGo }), kid.dat(null)]).then(() => router.replace("/tre/ghep")); },
  // chờ màn sau đăng nhập (vao ⇒ replace /tre/nha) xong rồi mới mở màn xin, không bị thay mất
  moMan: (d) => { setTimeout(() => router.push(d as never), 800); },
  bayGio: () => Date.now(),
  hen: (fn, ms) => { const t = setInterval(fn, ms); return () => clearInterval(t); },
});

// token máy ⇒ Keychain native (ghép, mở app có token cũ); null ⇒ gỡ khiên, dừng lịch
if (coKhien) may.nghe((t) => { void nhipKhien.datMay(t); });

/** Xin quyền thông báo sau khi có quyền Thời gian sử dụng: nút trên màn chặn gửi thông báo cục bộ để mở màn xin. Không hỏi được ⇒ bỏ qua. */
export async function xinQuyenThongBao(): Promise<void> {
  if (!coKhien || Platform.OS !== "ios") return;
  try {
    const N = await import("expo-notifications");
    const { status, canAskAgain } = await N.getPermissionsAsync();
    if (status !== "granted" && canAskAgain) await N.requestPermissionsAsync();
  } catch { /* không có thông báo: Con vẫn mở app bằng tay, lượt đồng bộ sau đọc lời xin */ }
}

/** Chạm thông báo «Xin Ba Mẹ…» do ShieldAction gửi (`data.mo = "xin-them-gio"`), kể cả mở app nguội. Trả hàm gỡ. */
export async function ngheThongBaoManChan(): Promise<() => void> {
  if (!coKhien) return () => {};
  try {
    const N = await import("expo-notifications");
    const xu = (r: { notification: { request: { content: { data?: unknown } } } } | null) => {
      if ((r?.notification.request.content.data as { mo?: unknown } | undefined)?.mo === "xin-them-gio") nhipKhien.xemXin();
    };
    try { xu(await N.getLastNotificationResponseAsync()); } catch { /* bỏ qua */ }
    const ng = N.addNotificationResponseReceivedListener(xu);
    return () => ng.remove();
  } catch { return () => {}; }
}
