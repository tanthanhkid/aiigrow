// Khung ảnh động của màn Chào (bm1-welcome v18, #1117; cân lại #1125): nửa trên thẻ navy, cao theo bề rộng (296 ở thẻ 335), ảnh intro (Grow tưới cây, cuối hiện giọt vàng)
// cắt khung, mép dưới mờ dần vào nền navy của thẻ. Ảnh là webp động tự lặp (chạy 2 s, dừng 3 s — nhịp nằm trong chính tệp); expo-image phát webp động,
// nếu không phát được thì vẫn hiện khung đầu. #1125: ảnh rộng đúng bằng thẻ (không tràn hai bên ⇒ tay Grow không bị cắt), lệch lên như Bàn.
// AnhSplash: cùng ảnh, phóng to trong thẻ Splash 264×330 (them-9x9mlv6a).
import { Image } from "expo-image";
import { View } from "react-native";
import { ANH_TI_LE, ANH_TOP, DAI_MO, KHUNG_TI_LE, SPLASH } from "./chao-hang";

export const ANH_CHAO = require("../../assets/chao/welcome-v14.webp");
const NHAN = "Grow tưới cây, giọt vàng AiiGrow mọc lên";

export function NenChao() {
  return (
    <View style={{ aspectRatio: KHUNG_TI_LE, overflow: "hidden" }}>
      <Image source={ANH_CHAO} style={{ position: "absolute", left: 0, right: 0, top: ANH_TOP, aspectRatio: ANH_TI_LE }} contentFit="cover" contentPosition="top"
        accessibilityLabel={NHAN} />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "30%", backgroundImage: DAI_MO } as never} />
    </View>
  );
}

export function AnhSplash() {
  return (
    <Image source={ANH_CHAO} style={{ position: "absolute", left: SPLASH.anhTrai, top: SPLASH.anhLen, width: SPLASH.anhRong, height: SPLASH.anhCao }} contentFit="cover"
      accessibilityLabel={NHAN} />
  );
}
