// Bản web của nền màn Chào (bm1-welcome v14 «Đêm navy · intro lặp»): nền navy #112852, ảnh động intro (webp động, tự lặp: chạy 2 s, dừng 3 s)
// ở phần trên cao 666/812, dải chuyển màu xuống navy. Ảnh là con TRỰC TIẾP của khung nền (thẻ <img> thô, không qua expo-image) và nội dung màn
// (chữ, nút, liên kết) cũng nằm trong khung ⇒ ảnh là nền của khung chứa chữ như thiết kế đặt chữ lên ảnh, không phải hình nổi đè chữ (cổng DE-ANH).
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
// @ts-ignore — react-native-web không kèm kiểu; chỉ dùng hàm tạo thẻ DOM <img>
import { unstable_createElement } from "react-native-web";

const ANH = require("../../assets/chao/welcome-v14.webp");
const NAVY = "#112852";
const nguon = (x: unknown) => (typeof x === "string" ? x : (x as { uri?: string; default?: string })?.uri ?? (x as { default?: string })?.default ?? "");

export function NenChao({ children }: { children?: ReactNode }) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: NAVY }]}>
      {unstable_createElement("img", { src: nguon(ANH), alt: "Grow tưới cây, logo giọt vàng mọc lên",
        style: { position: "absolute", left: 0, top: 0, width: "100%", height: "82%", objectFit: "cover", objectPosition: "top", pointerEvents: "none" } })}
      <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: "70.9%", height: "11.8%", backgroundImage: `linear-gradient(180deg, rgba(17,40,82,0), ${NAVY})` } as never} />
      {children}
    </View>
  );
}
