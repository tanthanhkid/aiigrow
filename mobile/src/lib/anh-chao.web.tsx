// Bản web của khung ảnh động màn Chào (bm1-welcome v18, #1117; cân lại #1125): nửa trên thẻ navy, cao theo bề rộng (296 ở thẻ 335), ảnh intro webp động
// (tự lặp: chạy 2 s, dừng 3 s) rộng đúng bằng thẻ, cắt khung, mép dưới mờ dần vào nền navy của thẻ. Ảnh là thẻ <img> thô (không qua expo-image)
// để trình duyệt tự phát webp động. AnhSplash: cùng ảnh, phóng to trong thẻ Splash 264×330 (them-9x9mlv6a).
import { View } from "react-native";
import { ANH_TI_LE, ANH_TOP, DAI_MO, KHUNG_TI_LE, SPLASH } from "./chao-hang";
// @ts-ignore — react-native-web không kèm kiểu; chỉ dùng hàm tạo thẻ DOM <img>
import { unstable_createElement } from "react-native-web";

const ANH = require("../../assets/chao/welcome-v14.webp");
const NHAN = "Grow tưới cây, giọt vàng AiiGrow mọc lên";
const nguon = (x: unknown) => (typeof x === "string" ? x : (x as { uri?: string; default?: string })?.uri ?? (x as { default?: string })?.default ?? "");

export function NenChao() {
  return (
    <View style={{ aspectRatio: KHUNG_TI_LE, overflow: "hidden" }}>
      {unstable_createElement("img", { src: nguon(ANH), alt: NHAN,
        style: { position: "absolute", left: 0, top: ANH_TOP, width: "100%", aspectRatio: String(ANH_TI_LE), objectFit: "cover", objectPosition: "top", pointerEvents: "none" } })}
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: "30%", backgroundImage: DAI_MO } as never} />
    </View>
  );
}

export function AnhSplash() {
  return unstable_createElement("img", { src: nguon(ANH), alt: NHAN,
    style: { position: "absolute", left: SPLASH.anhTrai, top: SPLASH.anhLen, width: SPLASH.anhRong, height: SPLASH.anhCao, maxWidth: "none", objectFit: "cover", pointerEvents: "none" } });
}
