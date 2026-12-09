// Khung ảnh động của màn Chào (bm1-welcome v18, #1117): nửa trên thẻ navy, cao 296, ảnh intro (Grow tưới cây, cuối hiện giọt vàng) cắt khung,
// mép dưới mờ dần vào nền navy của thẻ. Ảnh là webp động tự lặp (chạy 2 s, dừng 3 s — nhịp nằm trong chính tệp); expo-image phát webp động,
// nếu không phát được thì vẫn hiện khung đầu. Ảnh rộng bằng thẻ + 2 lề (đo bề rộng thẻ khi dựng), lệch lên như Bàn.
import { useState } from "react";
import { Image } from "expo-image";
import { View } from "react-native";
import { CAO_KHUNG, DAI_MO, kichThuocAnh } from "./chao-hang";

export const ANH_CHAO = require("../../assets/chao/welcome-v14.webp");

export function NenChao() {
  const [rong, setRong] = useState(335);
  return (
    <View onLayout={(e) => setRong(e.nativeEvent.layout.width)} style={{ height: CAO_KHUNG, overflow: "hidden" }}>
      <Image source={ANH_CHAO} style={{ position: "absolute", ...kichThuocAnh(rong) }} contentFit="cover" contentPosition="top"
        accessibilityLabel="Grow tưới cây, giọt vàng AiiGrow mọc lên" />
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 90, backgroundImage: DAI_MO } as never} />
    </View>
  );
}
