// bm1-welcome v14 «Đêm navy · intro lặp»: nền navy #112852, ảnh động intro phủ phần trên, chữ «AiiGrow» + «Ươm mầm thói quen số», một nút vàng kim
// «Bắt đầu cho con nhà mình» (⇒ Tạo tài khoản Ba Mẹ), hai liên kết «Tôi đã có tài khoản» · «Tôi được mời vào nhà» (nhánh người được mời, không tạo Con).
// Bản web: đây cũng là trang chủ aiigrow.aiilab.vn (/ — index.tsx). App gốc chạy trên máy của Con vào /tre qua index.tsx (máy đã ghép).
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Platform, Pressable, StatusBar, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { NenChao } from "@/lib/anh-chao";
import { NAVY_CHAO, TOP_TIEU_DE } from "@/lib/chao-hang";
import { F, useHoanTac } from "@/lib/ui";

const KEM = "#FFFBF5";
const NAVY_CHU = "#0A1629";
const VANG = "#F4C76A";
const KIM = "linear-gradient(135deg, #FBE7B0 0%, #F4C76A 38%, #C9973B 72%, #F2D48C 100%)";
// chữ «Grow»: vàng kim đặc #F4C76A (cổng tương phản đo pixel không đọc được chữ tô gradient bằng background-clip)

export default function Chao() {
  const { noi } = useHoanTac();
  // Chao vẫn mount dưới stack: chỉ đặt chữ thanh trạng thái sáng khi màn đang focus, trả tối khi rời (các màn sau nền kem)
  useFocusEffect(useCallback(() => { StatusBar.setBarStyle("light-content"); return () => StatusBar.setBarStyle("dark-content"); }, []));
  return (
    <View style={{ flex: 1, backgroundColor: NAVY_CHAO, overflow: "hidden" }}>
      <NenChao tieuDe={
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: TOP_TIEU_DE, alignItems: "center", zIndex: 2 }}>
              <Text accessibilityRole="header" style={{ fontFamily: F.rat, fontSize: 52, lineHeight: 58, letterSpacing: -1.5, color: KEM }}>
                Aii<Text style={{ color: VANG }}>Grow</Text>
              </Text>
              <Text style={{ marginTop: 6, fontFamily: F.dam, fontSize: 16, color: "rgba(255,251,245,0.72)" }}>Ươm mầm thói quen số</Text>
            </View>
      }>
        <SafeAreaView style={{ flex: 1, justifyContent: "flex-end" }} edges={["top", "bottom", "left", "right"]}>
          <View style={{ paddingHorizontal: 16, paddingBottom: 24, gap: 6, ...(Platform.OS === "web" ? { width: "100%", maxWidth: 480, alignSelf: "center" as const } : null) }}>
            {Platform.OS === "web" ? (
              <Text style={{ fontFamily: F.dam, fontSize: 16, lineHeight: 23, color: KEM, textAlign: "center", marginBottom: 12 }}>
                AiiGrow giúp Ba Mẹ đặt giờ dùng máy và xem con dùng điện thoại, máy tính ra sao, để con tập thói quen số lành mạnh.
              </Text>
            ) : null}
            <Pressable onPress={() => router.push("/tao-tai-khoan")} accessibilityRole="button"
              style={{ minHeight: 56, borderRadius: 28, overflow: "hidden", backgroundColor: VANG, backgroundImage: KIM, alignItems: "center", justifyContent: "center", paddingHorizontal: 16,
                boxShadow: "0px 8px 24px rgba(244,199,106,0.28), inset 0px -2px 0px rgba(138,106,43,0.35)" } as never}>
              <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 0, height: "26%", backgroundColor: "rgba(255,255,255,0.3)" }} />
              <Text numberOfLines={1} style={{ fontFamily: F.rat, fontSize: 17, color: NAVY_CHU }}>Bắt đầu cho con nhà mình</Text>
            </Pressable>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
              <LkChao chu="Tôi đã có tài khoản" bam={() => router.push("/dang-nhap")} canh="flex-end" />
              <View style={{ width: 18, alignItems: "center" }}><View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: "rgba(244,199,106,0.6)" }} /></View>
              <LkChao chu="Tôi được mời vào nhà" bam={() => router.push("/moi")} canh="flex-start" />
            </View>
          </View>
        </SafeAreaView>
        {Platform.OS !== "web" ? (
          // App gốc cũng là app của Con trên điện thoại / máy tính bảng chưa ghép. Thiết kế không vẽ lối này ⇒ đặt chữ nhỏ ở GÓC TRÊN PHẢI, chữ kem cho đọc được trên nền navy
          <SafeAreaView pointerEvents="box-none" style={{ position: "absolute", top: 24, right: 8 }} edges={["top"]}>
            <Pressable onPress={() => router.push("/tre")} accessibilityRole="link" accessibilityLabel="Đây là máy của con? Mở màn của con" hitSlop={6}
              style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: "center" }}>
              <Text style={{ fontFamily: F.rat, fontSize: 13, color: KEM, textDecorationLine: "underline", textDecorationColor: "rgba(244,199,106,0.7)" }}>Máy của con?</Text>
            </Pressable>
          </SafeAreaView>
        ) : null}
      </NenChao>
      {noi ? <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, bottom: 140 }}>{noi}</View> : null}
    </View>
  );
}

const LkChao = ({ chu, bam, canh }: { chu: string; bam: () => void; canh: "flex-end" | "flex-start" | "center" }) => (
  <Pressable onPress={bam} accessibilityRole="link" style={{ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: canh }}>
    <Text numberOfLines={1} style={{ fontFamily: F.dam7, fontSize: 14, color: KEM, textDecorationLine: "underline", textDecorationColor: "rgba(244,199,106,0.7)" }}>{chu}</Text>
  </Pressable>
);
