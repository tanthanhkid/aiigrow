// Bản web của nền màn Chào (bm1-welcome v14 «Đêm navy · intro lặp»): nền navy #112852, ảnh động intro (webp động, tự lặp: chạy 2 s, dừng 3 s)
// ở phần trên cao 666/812, dải chuyển màu xuống navy. Ảnh là con TRỰC TIẾP của khung nền (thẻ <img> thô, không qua expo-image) và nội dung màn
// (chữ, nút, liên kết) cũng nằm trong khung ⇒ ảnh là nền của khung chứa chữ như thiết kế đặt chữ lên ảnh, không phải hình nổi đè chữ (cổng DE-ANH).
import type { ReactNode } from "react";
import { StyleSheet, View } from "react-native";
import { CAO_ANH, NAVY_CHAO, RONG_COT_CHAO } from "./chao-hang";
// @ts-ignore — react-native-web không kèm kiểu; chỉ dùng hàm tạo thẻ DOM <img>
import { unstable_createElement } from "react-native-web";

// Câu giới thiệu + nút nằm ở đáy cột: không cho khung ảnh kéo xuống dưới vùng chữ (cổng DE-ANH: chữ không đè lên ảnh)
const CAO_ANH_WEB = `min(${CAO_ANH}, calc(100% - 330px))`;
const ANH = require("../../assets/chao/welcome-v14.webp");
const nguon = (x: unknown) => (typeof x === "string" ? x : (x as { uri?: string; default?: string })?.uri ?? (x as { default?: string })?.default ?? "");

export function NenChao({ children, tieuDe }: { children?: ReactNode; tieuDe?: ReactNode }) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: NAVY_CHAO }]}>
      <View style={{ flex: 1, width: "100%", maxWidth: RONG_COT_CHAO, alignSelf: "center" }}>
        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: 0, height: CAO_ANH_WEB } as never}>
          {unstable_createElement("img", { src: nguon(ANH), alt: "Grow tưới cây, logo giọt vàng mọc lên",
            style: { position: "absolute", left: 0, top: 0, width: "100%", height: "100%", objectFit: "cover", objectPosition: "top", pointerEvents: "none" } })}
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: "86.5%", height: "14.4%", backgroundImage: `linear-gradient(180deg, rgba(17,40,82,0), ${NAVY_CHAO})` } as never} />
          {tieuDe}
        </View>
        {children}
      </View>
    </View>
  );
}
