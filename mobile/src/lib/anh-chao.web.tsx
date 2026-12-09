// Bản web của khung ảnh động màn Chào (bm1-welcome v18, #1117): nửa trên thẻ navy, cao 296, ảnh intro webp động (tự lặp: chạy 2 s, dừng 3 s)
// cắt khung, mép dưới mờ dần vào nền navy của thẻ. Ảnh là thẻ <img> thô (không qua expo-image) để trình duyệt tự phát webp động.
import { useState } from "react";
import { View } from "react-native";
import { CAO_KHUNG, DAI_MO, kichThuocAnh } from "./chao-hang";
// @ts-ignore — react-native-web không kèm kiểu; chỉ dùng hàm tạo thẻ DOM <img>
import { unstable_createElement } from "react-native-web";

const ANH = require("../../assets/chao/welcome-v14.webp");
const nguon = (x: unknown) => (typeof x === "string" ? x : (x as { uri?: string; default?: string })?.uri ?? (x as { default?: string })?.default ?? "");

export function NenChao() {
  const [rong, setRong] = useState(335);
  return (
    <View onLayout={(e) => setRong(e.nativeEvent.layout.width)} style={{ height: CAO_KHUNG, overflow: "hidden" }}>
      {unstable_createElement("img", { src: nguon(ANH), alt: "Grow tưới cây, giọt vàng AiiGrow mọc lên",
        style: { position: "absolute", ...kichThuocAnh(rong), objectFit: "cover", objectPosition: "top", pointerEvents: "none" } })}
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 90, backgroundImage: DAI_MO } as never} />
    </View>
  );
}
