// #1460: nút «Khoe Ba Mẹ» / «Chờ Ba Mẹ xem» / «Xong» / «Vào học» trên từng việc của Con + thao tác mở màn gửi. Luật trạng thái ở khoe-ba-me.ts.
import { useCallback, useRef, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { ActivityIndicator, Pressable, View, type ViewStyle } from "react-native";
import { kid, type NvTreSao } from "./api-tre";
import { BONG_D, D, MEN_D } from "./diu";
import { duongKhoe, nutKhoe } from "./khoe-ba-me";
import { useLam } from "./ui";
import { ChuD } from "./ui-diu";
import { batDauLuc, nhoTre } from "./ui-tre";

/** Bấm «Khoe Ba Mẹ»: có lượt dở thì dùng lượt đó (mất mạng vẫn mở được), chưa có thì xin máy chủ mở lượt, rồi mở màn gửi (hoặc màn Đang làm).
 *  `thay`: thay màn hiện tại (từ màn Chi tiết) thay vì chồng lên. */
export function useKhoe(o?: { thay?: boolean }) {
  const { dangChay, loi, lam } = useLam();
  const [viec, setViec] = useState<string | null>(null);
  const khoa = useRef(false);                                   // bấm hai lần liền không mở hai màn; quay lại màn này thì bấm tiếp được
  useFocusEffect(useCallback(() => { khoa.current = false; }, []));
  const khoe = (x: NvTreSao) => {
    if (khoa.current) return;
    khoa.current = true;
    setViec(x.id);
    void lam(async () => {
      const luot = x.luot_dang ?? (await kid.goi<{ luot: string }>(`nhiem-vu/${x.id}/bat-dau`, {})).luot;
      batDauLuc(luot);
      nhoTre(`nv-${x.id}`, x);
      const den = duongKhoe(x, luot) as never;
      if (o?.thay) router.replace(den); else router.push(den);
    }).then((ok) => { if (!ok) khoa.current = false; });
  };
  return { khoe, loi, dangMo: dangChay ? viec : null };
}

/** Nút bên phải một việc: có `bam` = vàng, bấm được; không = kem lõm, chỉ báo trạng thái chữ màu `mau`. */
export function NutViecD({ chu, ten, bam, dangChay, mau = D.chu }: { chu: string; ten: string; bam?: () => void; dangChay?: boolean; mau?: string }) {
  const khung: ViewStyle = { minWidth: 118, minHeight: 44, borderRadius: 16, paddingHorizontal: 8, paddingVertical: 6, alignItems: "center", justifyContent: "center", flexShrink: 0 };
  if (!bam) {
    return (
      <View style={[khung, { backgroundColor: D.lom, boxShadow: BONG_D.lom }]}>
        <ChuD kieu="rat" co={13.5} mau={mau} giua>{chu}</ChuD>
      </View>
    );
  }
  return (
    <Pressable onPress={bam} disabled={dangChay} accessibilityRole="button" accessibilityLabel={`${chu}: ${ten}`} accessibilityState={{ busy: !!dangChay }}
      style={({ pressed }) => [khung, { backgroundColor: D.sao, backgroundImage: MEN_D.kim, boxShadow: pressed ? BONG_D.lom : BONG_D.nut, opacity: pressed ? 0.92 : 1 }]}>
      {dangChay ? <ActivityIndicator color={D.chu} /> : <ChuD kieu="rat" co={14} mau={D.saoInk} giua>{chu}</ChuD>}
    </Pressable>
  );
}

/** Nút của một nhiệm vụ mỗi ngày. */
export function NutKhoeD({ x, bam, dangChay }: { x: NvTreSao; bam: () => void; dangChay?: boolean }) {
  const { loai, chu } = nutKhoe(x);
  return <NutViecD chu={chu} ten={x.ten} bam={loai === "cho" || loai === "xong" ? undefined : bam} dangChay={dangChay} mau={loai === "cho" ? D.cho : D.chu} />;
}
