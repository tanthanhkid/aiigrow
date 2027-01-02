// Màn lỗi chung của app (#1529): một màn lỗi thì hiện câu báo + «Thử lại» thay vì trắng cả trang. expo-router dùng làm ErrorBoundary ở gốc (app/_layout.tsx).
// Nằm NGOÀI mọi Provider ⇒ không dùng phiên, điều hướng hay lề an toàn ở đây.
import { useEffect, useState, useSyncExternalStore } from "react";
import { ActivityIndicator, Platform, Text, View } from "react-native";
import type { ErrorBoundaryProps } from "expo-router";
import { canhKhoi, laLoiKhoi, type ToanCuc } from "@/lib/khoi-js";
import { F, M } from "@/lib/mau";
import { Nut } from "@/lib/ui";

const WEB = Platform.OS === "web";

let soNap = 0;
const nghe = new Set<() => void>();
const ngheSoNap = (f: () => void) => { nghe.add(f); return () => { nghe.delete(f); }; };

// Cài ngay khi nạp tệp (trước màn đầu tiên): từ đây khối JS nào về rỗng / rớt mạng cũng được nạp lại.
if (WEB) {
  canhKhoi(globalThis as ToanCuc, () => (globalThis.document?.currentScript as HTMLScriptElement | null)?.src,
    (ms) => new Promise((r) => setTimeout(r, ms)), (n) => { soNap = n; nghe.forEach((f) => f()); });
}

/** Mạng chậm: màn mới chưa có mã thì expo-router để trống ⇒ quá 300 ms hiện vòng chờ. App native có sẵn mọi màn ⇒ không bao giờ hiện. */
export function ChoKhoi() {
  const dang = useSyncExternalStore(ngheSoNap, () => soNap > 0, () => false);
  return dang ? <VongCho /> : null;
}
function VongCho() {
  const [lau, setLau] = useState(false);
  useEffect(() => { const t = setTimeout(() => setLau(true), 300); return () => clearTimeout(t); }, []);
  return lau ? (
    <View pointerEvents="none" accessibilityRole="progressbar" accessibilityLabel="Đang tải màn" style={{ position: "absolute", inset: 0, alignItems: "center", justifyContent: "center", gap: 10 }}>
      <ActivityIndicator color={M.chu} />
      <Text style={{ fontFamily: F.dam, fontSize: 14, lineHeight: 20, color: M.chu2 }}>Đang tải…</Text>
    </View>
  ) : null;
}

export function ManLoi({ error, retry }: ErrorBoundaryProps) {
  const khoi = WEB && laLoiKhoi(error);
  // React coi lỗi đã bắt là đã xử lý ⇒ tự báo lên bộ nghe lỗi toàn cục, kẻo phần giám sát không thấy.
  useEffect(() => {
    if (WEB) globalThis.reportError?.(error);
    else (globalThis as { ErrorUtils?: { reportError?: (e: unknown) => void } }).ErrorUtils?.reportError?.(error);
  }, [error]);
  return (
    <View style={{ flex: 1, alignItems: "center", backgroundColor: M.nen }}>
      <View accessibilityRole="alert" style={{ flex: 1, width: "100%", maxWidth: 430, justifyContent: "center", gap: 12, padding: 24 }}>
        <Text accessibilityRole="header" style={{ fontFamily: F.tieu, fontSize: 24, lineHeight: 31, color: M.chu, textAlign: "center" }}>
          {khoi ? "Chưa tải được màn này" : "Màn này đang bị lỗi"}
        </Text>
        <Text style={{ fontFamily: F.thuong, fontSize: 15, lineHeight: 22, color: M.chu2, textAlign: "center", marginBottom: 8 }}>
          {khoi ? "Mạng chập chờn hoặc AiiGrow vừa có bản mới. Bấm Thử lại để tải lại trang." : "Bấm Thử lại để mở lại. Nếu vẫn lỗi, tắt AiiGrow rồi mở lại."}
        </Text>
        {/* Chỉ tải lại khi người dùng bấm ⇒ không bao giờ tự tải lại vòng vòng */}
        <Nut chu="Thử lại" rong bam={() => { if (khoi) globalThis.location.reload(); else void retry(); }} />
      </View>
    </View>
  );
}
