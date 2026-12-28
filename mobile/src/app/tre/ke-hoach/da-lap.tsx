// «Kế hoạch đã lập» của Con (#1465): kế hoạch đang làm và đã hết hạn. Chọn lại = mở màn lập với các việc cũ; xoá chỉ cho kế hoạch đã hết hạn, luôn hỏi lại.
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { D } from "@/lib/diu";
import { tieuKeHoach, type KeHoach } from "@/lib/ke-hoach-con";
import { useKeHoachCu, useQuaMoc } from "@/lib/ke-hoach-lam";
import { NutNho, taiDsKeHoach, useVeLai } from "@/lib/ke-hoach-ui";
import { dsDaLap, phuDaLap } from "@/lib/lam-ke-hoach";
import { CamXuc, ChoD, ChuD, ManD, MatMangD, NutD, PillD, TheD } from "@/lib/ui-diu";
import { useTaiTre, useTre } from "@/lib/ui-tre";

const lui = () => { if (router.canGoBack()) router.back(); else router.replace("/tre/ke-hoach" as never); };

export default function KeHoachDaLap() {
  const { id: con } = useTre();
  const { d, loi, matMang, tai, cu } = useTaiTre(`ke-hoach-${con}`, taiDsKeHoach);
  useVeLai(tai);
  useQuaMoc(d?.ds ?? null, tai);
  const { chonLai, hoiXoa, tam } = useKeHoachCu(con, () => { void tai(); });
  if (!d) return <ManD lui={lui} tieu="Kế hoạch đã lập"><ChoD loi={loi} matMang={matMang} tai={tai} /></ManD>;
  const ds = dsDaLap(d.ds);
  const the = (kh: KeHoach) => {
    const tieu = tieuKeHoach(kh), phu = phuDaLap(kh), dangLam = kh.trangThai === "dang_lam";
    return (
      <TheD key={kh.id}>
        <Pressable onPress={() => router.push(`/tre/ke-hoach/${kh.id}` as never)} accessibilityRole="button" accessibilityLabel={`Xem ${tieu}. ${phu}`}
          style={({ pressed }) => ({ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, minHeight: 44, opacity: pressed ? 0.8 : 1 })}>
          <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 160, minWidth: 0, gap: 2 }}>
            <ChuD kieu="rat" co={16}>{tieu}</ChuD>
            <ChuD co={13.5} mau={D.chu2}>{phu}</ChuD>
          </View>
          {dangLam ? <PillD chu="Đang làm" loai="xanh" /> : null}
        </Pressable>
        <View style={{ flexDirection: "row", gap: 10 }}>
          <NutNho gian chu="Chọn lại" nhanDoc={`Chọn lại ${tieu}`} bam={() => chonLai(kh)} />
          {dangLam ? null : <NutNho gian do chu="Xóa" nhanDoc={`Xóa ${tieu}`} bam={() => hoiXoa(kh)} />}
        </View>
      </TheD>
    );
  };
  return (
    <ManD lui={lui} tieu="Kế hoạch đã lập" day={ds.length ? undefined : <NutD chu="Lập kế hoạch" bam={() => router.push("/tre/ke-hoach/lap" as never)} />}>
      {matMang || cu ? <MatMangD chu="Mất mạng rồi. Có mạng thì con thấy phần mới nhất." /> : null}
      {ds.length ? <><ChuD co={14.5} mau={D.chu2}>Chọn lại thì con đổi ngày, sửa việc rồi gửi Ba Mẹ duyệt.</ChuD>{ds.map(the)}</> : (
        <View style={{ paddingTop: 16 }}>
          {d.ds.length ? <CamXuc lv="so-tay" co={130} tieu="Chưa có kế hoạch nào ở đây" phu="Kế hoạch con đang làm hoặc đã làm xong sẽ nằm ở đây để con chọn lại." />
            : <CamXuc lv="so-tay" co={130} tieu="Con chưa lập kế hoạch nào" phu="Con ghi vài việc muốn làm rồi gửi Ba Mẹ duyệt nhé." />}
        </View>
      )}
      {tam}
    </ManD>
  );
}
