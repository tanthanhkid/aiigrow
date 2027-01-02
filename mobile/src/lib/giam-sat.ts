// Gửi lỗi của app Ba Mẹ / màn Con (iOS, Android, web) lên Sentry — org aiigrow, project aiigrow-ba-me.
// Không có EXPO_PUBLIC_SENTRY_DSN (máy dev, CI, bản thử) ⇒ không khởi động, không gửi gì. DSN đặt ở mobile/.env.local của máy dựng.
// Chỉ gửi lỗi: không đo hiệu năng, không quay / chụp màn hình, không ghi thao tác bấm, không đếm phiên. Lọc riêng tư: lib/giam-sat-loc.ts.
import * as Sentry from "@sentry/react-native";
import { locSuKien } from "./giam-sat-loc";

const DSN = process.env.EXPO_PUBLIC_SENTRY_DSN?.trim();

export function khoiDongGiamSat() {
  if (!DSN || __DEV__) return;
  Sentry.init({
    dsn: DSN,
    sendDefaultPii: false,
    attachScreenshot: false,
    attachViewHierarchy: false,
    enableAutoSessionTracking: false,
    enableCaptureFailedRequests: false,
    // lỗi văng phía native không đi qua beforeSend của JS ⇒ tắt breadcrumb từ gốc
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    beforeSend: (e) => locSuKien(e),
  });
}
