// Nền màn Chào (bm1-welcome v14 «Đêm navy · intro lặp»): nền navy #112852 cả màn, ảnh động intro (Grow tưới cây, logo giọt vàng mọc lên)
// ở phần trên cao 666/812, dải chuyển màu xuống navy ở đáy ảnh. Ảnh là webp động tự lặp (chạy 2 s, dừng 3 s — nhịp nằm trong chính tệp), cả web lẫn app:
// expo-image phát webp động; nếu không phát được thì vẫn hiện khung đầu đúng của ảnh. Ảnh gốc lấy từ Bàn (doc_man bm1-welcome v14).
// Nội dung màn (chữ, nút, liên kết) là CON của khung nền — thiết kế đặt chữ lên ảnh, không phải hình nổi đè chữ.
import type { ReactNode } from "react";
import { Image } from "expo-image";
import { StyleSheet, View } from "react-native";
import { CAO_ANH, NAVY_CHAO, RONG_COT_CHAO } from "./chao-hang";

export const ANH_CHAO = require("../../assets/chao/welcome-v14.webp");

export function NenChao({ children, tieuDe }: { children?: ReactNode; tieuDe?: ReactNode }) {
  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: NAVY_CHAO }]}>
      <View style={{ flex: 1, width: "100%", maxWidth: RONG_COT_CHAO, alignSelf: "center" }}>
        <View pointerEvents="box-none" style={{ position: "absolute", left: 0, right: 0, top: 0, height: CAO_ANH }}>
          <Image source={ANH_CHAO} style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} contentFit="cover" contentPosition="top"
            accessibilityLabel="Grow tưới cây, logo giọt vàng mọc lên" />
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: "86.5%", height: "14.4%", backgroundImage: `linear-gradient(180deg, rgba(17,40,82,0), ${NAVY_CHAO})` } as never} />
          {tieuDe}
        </View>
        {children}
      </View>
    </View>
  );
}
