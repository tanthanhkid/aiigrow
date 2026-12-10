// Splash «them-9x9mlv6a» (bàn bm-lan-dau, Nghi thêm 10/12 — #1125): đầu hành trình đăng ký, trước Welcome. Nền kem; giữa màn thẻ navy 264×330 bo 40
// (ảnh động intro Grow tưới cây, giọt vàng mọc lên; mép dưới mờ vào navy), dưới thẻ logo giọt vàng trong ô navy + «AiiGrow» 30; đáy 3 chấm (chấm đầu vàng).
// Chạm bất kỳ đâu ⇒ Welcome. App gốc mở lần đầu (index.tsx, chưa phiên, chưa ghép máy) hiện màn này trước rồi tự sang Welcome sau ~2,6 s (ảnh intro chạy xong 2 s).
// Đường /splash (không tự sang) để soát giao diện; chạm ⇒ /chao.
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef } from "react";
import { Image, Pressable, StatusBar, Text, View } from "react-native";
import { AnhSplash } from "@/lib/anh-chao";
import { KEM_NEN, NAVY_THE, SPLASH } from "@/lib/chao-hang";
import { BONG } from "@/lib/clay";
import { F } from "@/lib/ui";

const GIOT = require("../../assets/logo/giot-vang.webp");
const NAVY_CHU = "#0A1629";
/** Thời gian tự sang Welcome khi mở app (ảnh intro chạy 2 s rồi dừng). */
const SPLASH_TU_SANG_MS = 2600;

export default function Splash({ xong, tuSang }: { /** chạm / hết giờ ⇒ gọi thay vì đi /chao */ xong?: () => void; /** tự sang sau SPLASH_TU_SANG_MS */ tuSang?: boolean }) {
  useFocusEffect(useCallback(() => { StatusBar.setBarStyle("dark-content"); }, []));
  const xongRef = useRef(xong);
  useEffect(() => { xongRef.current = xong; }, [xong]);
  // một lần: chạm rồi hết giờ (hoặc ngược lại) không đi hai lần
  const daDi = useRef(false);
  const di = useCallback(() => {
    if (daDi.current) return;
    daDi.current = true;
    if (xongRef.current) xongRef.current(); else router.replace("/chao");
  }, []);
  useEffect(() => {
    if (!tuSang) return;
    const t = setTimeout(di, SPLASH_TU_SANG_MS);
    return () => clearTimeout(t);
  }, [tuSang, di]);
  return (
    <Pressable onPress={di} accessibilityRole="button" accessibilityLabel="AiiGrow — chạm để bắt đầu"
      style={{ flex: 1, backgroundColor: KEM_NEN, alignItems: "center", justifyContent: "center", paddingHorizontal: 20 }}>
      <View style={{ width: SPLASH.rong, height: SPLASH.cao, borderRadius: SPLASH.bo, backgroundColor: NAVY_THE, overflow: "hidden", boxShadow: BONG.the } as never}>
        <AnhSplash />
        <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 70, backgroundImage: `linear-gradient(180deg, rgba(11,26,54,0), ${NAVY_THE})` } as never} />
      </View>
      <View style={{ marginTop: 34, flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ width: 48, height: 48, borderRadius: 14, backgroundColor: NAVY_THE, alignItems: "center", justifyContent: "center",
          boxShadow: "4px 4px 8px rgba(120,98,70,0.28), -4px -4px 8px #FFFBF5" } as never}>
          <Image source={GIOT} style={{ width: 25, height: 29 }} resizeMode="contain" accessibilityIgnoresInvertColors />
        </View>
        <Text accessibilityRole="header" style={{ fontFamily: F.rat, fontSize: 30, letterSpacing: -0.6, color: NAVY_CHU }}>AiiGrow</Text>
      </View>
      <View accessibilityLabel="Đang mở" style={{ position: "absolute", bottom: 64, flexDirection: "row", gap: 8 }}>
        {[0, 1, 2].map((i) => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === 0 ? "#C9973B" : "#C9B9A4" }} />)}
      </View>
    </Pressable>
  );
}
