// #1076: khung app khi Ba Mẹ dùng tạm trên máy của con — dải trên cùng «Ba Mẹ đang dùng tạm máy của con» + nút «Về chế độ Con» (thoát ngay, về /tre).
// Cây giữ nguyên dạng dù có dải hay không (không dựng lại Stack, không mất đường đang mở); dải chiếm phần tai thỏ ⇒ màn bên dưới nhận inset trên = 0.
import type { ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { SafeAreaInsetsContext, useSafeAreaInsets } from "react-native-safe-area-context";
import { usePhien } from "./phien";
import { F, M } from "./mau";

export function KhungPhienTam({ children }: { children: ReactNode }) {
  const { tam, veCon } = usePhien();
  const ins = useSafeAreaInsets();
  return (
    <View style={{ flex: 1 }}>
      {tam ? (
        <View accessibilityRole="alert" style={{ paddingTop: ins.top + 6, paddingBottom: 8, paddingHorizontal: 16, backgroundColor: M.nut, flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Text style={{ flex: 1, fontFamily: F.dam, fontSize: 13.5, lineHeight: 18, color: "#fff" }}>{"Ba Mẹ đang dùng tạm máy của con · tự thoát sau 15 phút"}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="Về chế độ Con" onPress={() => void veCon()} hitSlop={6}
            style={{ minHeight: 36, borderRadius: 18, backgroundColor: "#fff", paddingHorizontal: 14, justifyContent: "center" }}>
            <Text style={{ fontFamily: F.dam, fontSize: 13.5, color: M.chu }}>Về chế độ Con</Text>
          </Pressable>
        </View>
      ) : null}
      <SafeAreaInsetsContext.Provider value={tam ? { ...ins, top: 0 } : ins}>{children}</SafeAreaInsetsContext.Provider>
    </View>
  );
}
