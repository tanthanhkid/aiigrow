// Nút chuông Thông báo (FR-08.01) — tròn 44 (#1318: trong dải trời ghi «N chưa đọc» dưới chuông), số = số thông báo CHƯA ĐỌC của Ba Mẹ này (`soChuaDoc`, #1281; máy chủ trước đó: `soChuong` = số mục «Cần Ba Mẹ để ý»). Tải lại mỗi lần màn chứa nó được mở lại.
import { memo, useCallback, useState } from "react";
import { Text, View } from "react-native";
import Animated from "react-native-reanimated";
import { KHOI, MEN } from "./clay";
import { useBat, useKhiTang, useRung } from "./chuyen-dong";
import { router, useFocusEffect } from "expo-router";
import { bm } from "./api";
import { soTrenChuong } from "./s3";
import { F, IconNet, M, NhanMen } from "./ui";

/** memo: màn chứa nó vẽ lại (toast, vòng tải) không kéo chuông vẽ lại theo. */
export const ChuongTb = memo(function ChuongTb({ troi }: { /** #1278: nằm trong dải trời (Bàn .hang-tren .chuong) — nền kem trong mờ, bóng vàng ấm, không quầng sáng kem */ troi?: boolean }) {
  const [nap, setSo] = useState<number | null>(null);
  const so = nap ?? 0;
  const { st, rung } = useRung();
  const { st: stSo, bat } = useBat();
  useKhiTang(nap, useCallback(() => { rung(); bat(); }, [rung, bat]));   // có việc mới ⇒ chuông rung (lần tải đầu không rung)
  useFocusEffect(useCallback(() => {
    bm.goi<{ chuaDoc: number; soChuong?: number; soChuaDoc?: number }>("thong-bao").then((r) => setSo(soTrenChuong(r))).catch(() => {});
  }, []));
  const nut = (
    <NhanMen onPress={() => router.push("/thong-bao")} accessibilityRole="button" accessibilityLabel={so ? `Thông báo, ${so} chưa đọc` : "Thông báo"} muc="chip" sang men={MEN.sang}
      style={[{ width: troi ? 44 : 46, height: troi ? 44 : 46, borderRadius: 23, backgroundColor: troi ? "#FDF4E3" : M.the, alignItems: "center", justifyContent: "center" },
        troi ? { boxShadow: "0px 4px 12px rgba(150,104,40,0.25), inset 0px 1px 0px rgba(255,255,255,0.9)" } : KHOI.nho]}>
      <Animated.View style={st}><IconNet ten="chuong" co={24} /></Animated.View>
      {so ? (
        <Animated.View style={[{ position: "absolute", top: -4, right: -4, backgroundColor: M.badge, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5,
          alignItems: "center", justifyContent: "center", boxShadow: `0px 0px 0px 2px ${troi ? "#FBE9C8" : M.nen}` }, stSo]}>
          <Text style={{ fontFamily: F.rat, fontSize: 11, color: M.chu }}>{so > 99 ? "99+" : so}</Text>
        </Animated.View>
      ) : null}
    </NhanMen>
  );
  // #1318: nhãn «N chưa đọc» nằm NGOÀI nút (cùng khung bọc, luôn bọc để nút không dựng lại khi số đổi) — trong nút thì nhãn rộng 90 ló khỏi nút 44 (cổng giao diện NUT-TRAN)
  return (
    <View>
      {nut}
      {/* #1434: maxWidth — react-native-web thêm maxWidth 100% (= khung bọc 44) cho chữ một dòng, ép width 90 xuống 44 ⇒ «74 chư…» */}
      {/* Bàn bm2-trang-chu .chuong .cd: số chuông ghi rõ «N chưa đọc» ngay dưới (10/700 nâu nhạt) — khác số «Cần Ba Mẹ để ý» của bé */}
      {so > 0 && troi ? (
        <Text numberOfLines={1} importantForAccessibility="no" aria-hidden
          style={{ position: "absolute", top: "100%", marginTop: 3, width: 90, maxWidth: 90, left: (44 - 90) / 2, textAlign: "center", fontFamily: F.rat, fontSize: 10, lineHeight: 11, color: M.chu3 }}>
          {`${so > 99 ? "99+" : so} chưa đọc`}
        </Text>
      ) : null}
    </View>
  );
});
