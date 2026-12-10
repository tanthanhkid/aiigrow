// Push thật cho app Ba Mẹ (#876): sau khi đăng nhập, xin quyền + lấy token gốc APNs / FCM + gửi máy chủ (POST thong-bao/push-token); bấm push ⇒ mở màn trong `data.den`.
// Chỉ native. Thiếu quyền / google-services.json ⇒ không lấy được token ⇒ bỏ qua im lặng (banner + dòng thông báo trong app vẫn chạy, không cần push).
import { Platform } from "react-native";
import { bm } from "./api";
import { may } from "./api-tre";
import { denThongBao } from "./chon-be";

let tokenDaDangKy: string | null = null;
let daMoPush: string | null = null;                           // getLastNotificationResponseAsync trả mãi một lần bấm ⇒ mỗi lần bấm chỉ mở một lần

/** Đường mở khi bấm push: chỉ nhận đường nội bộ của app (tin quà ⇒ phần «Quà» — chon-be › denThongBao). */
export const denTuPush = (data: unknown): string | null => {
  const den = (data as { den?: unknown } | null)?.den;
  return typeof den === "string" && /^\/[A-Za-z0-9/_-]*$/.test(den) ? denThongBao(den) : null;
};

export async function dangKyPush(): Promise<void> {
  if (Platform.OS === "web") return;
  if (may.co()) return;                                        // #1076: máy của con (có token máy) ⇒ phiên Ba Mẹ chỉ tạm, push Ba Mẹ không về máy bé
  try {
    const N = await import("expo-notifications");
    if (Platform.OS === "android") await N.setNotificationChannelAsync("gia_dinh", { name: "Thành viên gia đình", importance: N.AndroidImportance.HIGH });
    let { status } = await N.getPermissionsAsync();
    if (status !== "granted") status = (await N.requestPermissionsAsync()).status;
    if (status !== "granted") return;
    // token GỐC của máy (không qua Expo): iOS = APNs device token, Android = FCM token; máy chủ gửi thẳng APNs / FCM (server/lib/push.ts)
    const { data } = await N.getDevicePushTokenAsync();
    if (typeof data !== "string") return;                      // đăng ký lại mỗi lần (máy chủ upsert) — đổi tài khoản không qua đăng xuất vẫn chuyển chủ token
    // bản TestFlight / App Store dùng APNs production; bản dev chạy máy thật dùng sandbox
    await bm.goi("thong-bao/push-token", { token: data, loai: Platform.OS === "ios" ? "apns" : "fcm", moiTruong: __DEV__ ? "sandbox" : "production" });
    tokenDaDangKy = data;
  } catch { /* không có push cũng không sao */ }
}

/** Đăng xuất: token push máy này cần huỷ với máy chủ (null = không có / chỉ xoá trên máy). Người gọi gửi `thong-bao/push-token/huy` TRƯỚC khi xoá phiên.
 * timTrenMay (#1076, bỏ phiên tạm trên máy của con): chưa biết token đã đăng ký trong lần mở app này (bản cũ từng đăng ký) ⇒ đọc token gốc của máy
 * khi đã có quyền (không hỏi quyền). */
export async function tokenPushCanHuy(chiXoaMay = false, timTrenMay = false): Promise<string | null> {
  let t = tokenDaDangKy;
  tokenDaDangKy = null;                                       // phiên mất / tài khoản bị xoá: chỉ quên token trên máy, tài khoản kế đăng ký lại
  if (chiXoaMay) return null;
  if (!t && timTrenMay && Platform.OS !== "web") {
    try {
      const N = await import("expo-notifications");
      if ((await N.getPermissionsAsync()).status === "granted") { const { data } = await N.getDevicePushTokenAsync(); if (typeof data === "string") t = data; }
    } catch { /* không đọc được token ⇒ máy chủ tự xoá token chết */ }
  }
  return t;
}

/** Bấm push (kể cả mở app nguội từ push) ⇒ `mo(đường)`. Trả hàm gỡ. */
export async function nghePushBam(mo: (den: string) => void): Promise<() => void> {
  if (Platform.OS === "web") return () => {};
  try {
    const N = await import("expo-notifications");
    N.setNotificationHandler({ handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }) });
    const dau = await N.getLastNotificationResponseAsync();
    const mot = (r: { notification: { request: { identifier: string; content: { data?: unknown } } } } | null) => {
      const d = r ? denTuPush(r.notification.request.content.data) : null;
      if (!r || !d || daMoPush === r.notification.request.identifier) return;
      daMoPush = r.notification.request.identifier;
      mo(d);
    };
    try { mot(dau); } catch { /* mở màn lỗi lúc app nguội: vẫn phải nghe các lần bấm sau */ }
    const ng = N.addNotificationResponseReceivedListener(mot);
    return () => ng.remove();
  } catch { return () => {}; }
}
