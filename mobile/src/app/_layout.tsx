import { useEffect } from "react";
import { Platform, View } from "react-native";
import { Stack } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ChoKhoi, ManLoi } from "@/lib/man-loi";
import { M } from "@/lib/mau";
import { PhienProvider } from "@/lib/phien";
import { BannerLoiMoi } from "@/lib/banner-loi-moi";
import { KhungPhienTam } from "@/lib/phien-tam-ui";
import { useNapPhongChu } from "@/lib/phong-chu";
import { khoiDongGiamSat } from "@/lib/giam-sat";

// Trước mọi thứ khác: lỗi lúc dựng màn đầu tiên cũng phải tới Sentry (không có DSN ⇒ không làm gì).
khoiDongGiamSat();

// Bản web: popup đăng nhập Google / Facebook quay về /oauthredirect (lib/dang-nhap-mxh.tsx) ⇒ báo kết quả cho cửa sổ app rồi tự đóng.
WebBrowser.maybeCompleteAuthSession();

// #1529: màn nào lỗi thì chỉ màn đó hiện câu báo (thanh tab, nút lùi còn nguyên); lỗi ở chính khung điều hướng ⇒ ErrorBoundary gốc.
export { ManLoi as ErrorBoundary };
export const unstable_settings = { screenErrorBoundary: ManLoi };

export default function Goc() {
  // Bản web không dùng service worker: máy nào còn service worker cũ của tên miền (cache bản cũ ⇒ màn trắng sau deploy) thì gỡ + xoá cache.
  useEffect(() => {
    if (Platform.OS !== "web") return;
    globalThis.navigator?.serviceWorker?.getRegistrations?.().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});
    globalThis.caches?.keys?.().then((ks) => ks.forEach((k) => globalThis.caches.delete(k))).catch(() => {});
  }, []);
  // Be Vietnam Pro + Fraunces: native nhúng sẵn lúc build (app.json › expo-font) nên không chờ tải; web nạp @font-face, không chờ (phong-chu.web.ts).
  useNapPhongChu();
  const app = (
    <SafeAreaProvider>
      <PhienProvider>
        {/* #1076: Ba Mẹ dùng tạm máy của con ⇒ dải «Về chế độ Con» trên cùng */}
        <KhungPhienTam>
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: M.nen } }} />
        </KhungPhienTam>
        <BannerLoiMoi />
        <ChoKhoi />
      </PhienProvider>
    </SafeAreaProvider>
  );
  // Bản web mở trên máy tính: giữ khung tối đa ~430px căn giữa để nhìn như điện thoại (#509); app native không đổi.
  if (Platform.OS !== "web") return app;
  return (
    <View style={{ flex: 1, alignItems: "center", backgroundColor: "#DDD2C2" }}>
      <View style={{ flex: 1, width: "100%", maxWidth: 430, overflow: "hidden", backgroundColor: M.nen, boxShadow: "0px 0px 24px rgba(40,30,15,0.18)" }}>{app}</View>
    </View>
  );
}
