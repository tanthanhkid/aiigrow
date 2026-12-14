// Nút chuông Thông báo (FR-08.01) — tròn 44, số = số thông báo CHƯA ĐỌC của Ba Mẹ này (`soChuaDoc`, #1281; máy chủ trước đó: `soChuong` = số mục «Cần Ba Mẹ để ý»). Tải lại mỗi lần màn chứa nó được mở lại.
import { memo, useCallback, useState } from "react";
import { Text } from "react-native";
import Animated from "react-native-reanimated";
import { KHOI, MEN } from "./clay";
import { useBat, useKhiTang, useRung } from "./chuyen-dong";
import { router, useFocusEffect } from "expo-router";
import { bm } from "./api";
import { soTrenChuong } from "./s3";
import { F, IconNet, M, NhanMen } from "./ui";

/** memo: màn chứa nó vẽ lại (toast, vòng tải) không kéo chuông vẽ lại theo. */
export const ChuongTb = memo(function ChuongTb() {
  const [nap, setSo] = useState<number | null>(null);
  const so = nap ?? 0;
  const { st, rung } = useRung();
  const { st: stSo, bat } = useBat();
  useKhiTang(nap, useCallback(() => { rung(); bat(); }, [rung, bat]));   // có việc mới ⇒ chuông rung (lần tải đầu không rung)
  useFocusEffect(useCallback(() => {
    bm.goi<{ chuaDoc: number; soChuong?: number; soChuaDoc?: number }>("thong-bao").then((r) => setSo(soTrenChuong(r))).catch(() => {});
  }, []));
  return (
    <NhanMen onPress={() => router.push("/thong-bao")} accessibilityRole="button" accessibilityLabel={so ? `Thông báo, ${so} mới` : "Thông báo"} muc="chip" sang men={MEN.sang}
      style={[{ width: 46, height: 46, borderRadius: 23, backgroundColor: M.the, alignItems: "center", justifyContent: "center" }, KHOI.nho]}>
      <Animated.View style={st}><IconNet ten="chuong" co={24} /></Animated.View>
      {so ? (
        <Animated.View style={[{ position: "absolute", top: -4, right: -4, backgroundColor: M.badge, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5,
          alignItems: "center", justifyContent: "center", boxShadow: `0px 0px 0px 2px ${M.nen}` }, stSo]}>
          <Text style={{ fontFamily: F.rat, fontSize: 11, color: M.chu }}>{so > 99 ? "99+" : so}</Text>
        </Animated.View>
      ) : null}
    </NhanMen>
  );
});
