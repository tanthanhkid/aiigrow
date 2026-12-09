// Khung ảnh động của màn Chào (bm1-welcome v18, #1117): nửa trên thẻ navy, cao theo bề rộng (296 ở khổ 375), ảnh intro (Grow tưới cây, cuối hiện giọt vàng) cắt khung,
// mép dưới mờ dần vào nền navy của thẻ. Ảnh là webp động tự lặp (chạy 2 s, dừng 3 s — nhịp nằm trong chính tệp); expo-image phát webp động,
// nếu không phát được thì vẫn hiện khung đầu. Ảnh rộng bằng thẻ + 2 lề tràn hai bên (thẻ cắt), lệch lên như Bàn.
import { Image } from "expo-image";
import { View } from "react-native";
import { ANH_TI_LE, ANH_TOP, DAI_MO, KHUNG_TI_LE, LE_CHAO } from "./chao-hang";

export const ANH_CHAO = require("../../assets/chao/welcome-v14.webp");

export function NenChao() {
  return (
    <View style={{ marginHorizontal: -LE_CHAO, aspectRatio: KHUNG_TI_LE, overflow: "hidden" }}>
      <Image source={ANH_CHAO} style={{ position: "absolute", left: 0, right: 0, top: ANH_TOP, aspectRatio: ANH_TI_LE }} contentFit="cover" contentPosition="top"
        accessibilityLabel="Grow tưới cây, giọt vàng AiiGrow mọc lên" />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "30%", backgroundImage: DAI_MO } as never} />
    </View>
  );
}
