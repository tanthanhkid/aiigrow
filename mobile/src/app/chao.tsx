// bm1-welcome v18 «Welcome video — logo giọt vàng, bỏ «được mời»» (#1117, chốt 09/12): nền kem #ECE4D9; đầu màn logo giọt vàng trong ô navy + «AiiGrow»;
// thẻ navy bo 30 — nửa trên ảnh động intro (NenChao), nửa dưới tiêu đề «Mỗi việc nhỏ. Một bước lớn.», câu phụ, nút vàng kim «Tạo tài khoản →» (⇒ Tạo tài khoản Ba Mẹ);
// ngay dưới thẻ «Đã có tài khoản? Đăng nhập». #1125 (Bàn sửa 10/12 `.app{justify-content:center}`): cả khối (logo, thẻ, Đăng nhập) canh giữa theo chiều dọc —
// hết khoảng trống lớn dưới «Đăng nhập»; ảnh trong thẻ rộng đúng bằng thẻ (lib/anh-chao). Mở app lần đầu: Splash đứng trước (splash.tsx, index.tsx). Không còn lối «Tôi được mời vào nhà» (màn moi/index.tsx vẫn mở bằng link mời /moi?ma=).
// Bản web: đây cũng là trang chủ aiigrow.aiilab.vn (/ — index.tsx). App gốc chạy trên máy của Con vào /tre qua index.tsx (máy đã ghép), máy chưa ghép bấm «Máy của con?».
import { router, useFocusEffect } from "expo-router";
import { useCallback } from "react";
import { Image, Platform, Pressable, ScrollView, StatusBar, Text, View } from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import { NenChao } from "@/lib/anh-chao";
import { KEM_NEN, LE_CHAO, NAVY_THE, RONG_COT_CHAO } from "@/lib/chao-hang";
import { F, useHoanTac } from "@/lib/ui";

const KEM = "#FFFBF5";
const NAVY_CHU = "#0A1629";
const VANG = "#F4C76A";
// vàng đồng: Bàn #8a6a2b chỉ đạt 3,99:1 trên nền kem ⇒ sẫm hơn một chút cho đạt 4,5:1 (cổng tương phản)
const DONG = "#7d5f25";
const KIM = "linear-gradient(135deg, #FBE7B0 0%, #F4C76A 38%, #C9973B 72%, #F2D48C 100%)";
const GIOT = require("../../assets/logo/giot-vang.webp");
const web = Platform.OS === "web";

export default function Chao() {
  const { noi } = useHoanTac();
  const le = useSafeAreaInsets();
  // nền kem ⇒ chữ thanh trạng thái tối (màn trước có thể để sáng)
  useFocusEffect(useCallback(() => { StatusBar.setBarStyle("dark-content"); }, []));
  return (
    <View style={{ flex: 1, backgroundColor: KEM_NEN }}>
      <SafeAreaView style={{ flex: 1 }} edges={["top", "bottom", "left", "right"]}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: "center", paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
          <View style={{ paddingHorizontal: LE_CHAO, width: "100%", maxWidth: RONG_COT_CHAO, alignSelf: "center", ...(web ? { paddingTop: 12 } : null) }}>
            <View style={{ height: 52, flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: NAVY_THE, alignItems: "center", justifyContent: "center",
                boxShadow: "4px 4px 8px rgba(120,98,70,0.28), -4px -4px 8px #FFFBF5" } as never}>
                <Image source={GIOT} style={{ width: 19, height: 22 }} resizeMode="contain" accessibilityIgnoresInvertColors />
              </View>
              <Text style={{ fontFamily: F.rat, fontSize: 20, letterSpacing: -0.4, color: NAVY_CHU }}>AiiGrow</Text>
              {!web ? (
                // App gốc cũng là app của Con trên điện thoại / máy tính bảng chưa ghép ⇒ lối nhỏ góc trên phải, chữ navy gạch chân vàng đồng cho đọc được trên nền kem
                <Pressable onPress={() => router.push("/tre")} accessibilityRole="link" accessibilityLabel="Đây là máy của con? Mở màn của con" hitSlop={6}
                  style={{ marginLeft: "auto", minHeight: 44, paddingHorizontal: 4, justifyContent: "center" }}>
                  <Text style={{ fontFamily: F.dam7, fontSize: 13, color: NAVY_CHU, textDecorationLine: "underline", textDecorationColor: DONG }}>Máy của con?</Text>
                </Pressable>
              ) : null}
            </View>
            <View style={{ marginTop: 22, borderRadius: 30, backgroundColor: NAVY_THE, overflow: "hidden", boxShadow: "8px 8px 16px rgba(120,98,70,0.28), -8px -8px 16px #FFFBF5" } as never}>
              <NenChao />
              <View style={{ paddingHorizontal: 22, paddingBottom: 26, alignItems: "center" }}>
                <Text accessibilityRole="header" style={{ fontFamily: F.rat, fontSize: 34, lineHeight: 41, letterSpacing: -0.8, color: KEM, textAlign: "center" }}>{"Mỗi việc nhỏ.\nMột bước lớn."}</Text>
                <Text style={{ marginTop: 12, fontFamily: F.thuong, fontSize: 14, lineHeight: 21, color: "rgba(255,251,245,0.72)", textAlign: "center" }}>
                  {"Cùng con tạo thói quen tốt,\nđể thời gian bên nhau ý nghĩa hơn."}
                </Text>
                <Pressable onPress={() => router.push("/tao-tai-khoan")} accessibilityRole="button" accessibilityLabel="Tạo tài khoản"
                  style={{ marginTop: 22, minWidth: 200, height: 54, paddingHorizontal: 30, borderRadius: 28, overflow: "hidden", backgroundColor: VANG, backgroundImage: KIM,
                    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 14,
                    boxShadow: "0px 8px 22px rgba(244,199,106,0.3), inset 0px -2px 0px rgba(138,106,43,0.35)" } as never}>
                  <Text numberOfLines={1} style={{ fontFamily: F.dam7, fontSize: 17, color: NAVY_CHU }}>Tạo tài khoản</Text>
                  <Text style={{ fontFamily: F.dam7, fontSize: 20, lineHeight: 22, color: NAVY_CHU }}>→</Text>
                </Pressable>
              </View>
            </View>
            <Pressable onPress={() => router.push("/dang-nhap")} accessibilityRole="link" accessibilityLabel="Đã có tài khoản? Đăng nhập"
              style={{ marginTop: 30, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }}>
              <Text style={{ fontFamily: F.dam, fontSize: 16, color: "#3a332c" }}>Đã có tài khoản?</Text>
              <Text style={{ fontFamily: F.rat, fontSize: 17, color: DONG, textDecorationLine: "underline", textDecorationColor: DONG }}>Đăng nhập</Text>
            </Pressable>
            {web ? (
              <Text style={{ marginTop: 14, fontFamily: F.thuong, fontSize: 14, lineHeight: 21, color: "#4a4238", textAlign: "center" }}>
                AiiGrow giúp Ba Mẹ đặt giờ dùng máy và xem con dùng điện thoại, máy tính ra sao, để con tập thói quen số lành mạnh.
              </Text>
            ) : null}
          </View>
        </ScrollView>
      </SafeAreaView>
      {noi ? <View pointerEvents="box-none" style={{ position: "absolute", left: 16, right: 16, top: le.top + 64 }}>{noi}</View> : null}
    </View>
  );
}
