// Một kế hoạch của Con sau khi gửi (#1462, Bàn them-84e626sr · them-l1ge9muz · them-7rlc8rjb · them-5uod1xhl · them-ha5vkkye): chờ duyệt, Ba Mẹ đã duyệt
// (có thể bỏ bớt việc), Ba Mẹ nhờ sửa. `?bao=`: vì sao máy đưa con về đây thay vì gửi (Ba Mẹ vừa duyệt, máy khác vừa sửa…).
import { useCallback, useEffect } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { D } from "@/lib/diu";
import { CAU_BAO, cauHan, CHU_NHAN, phuViec, thuNgay, tieuKeHoach, type BaoKh, type KeHoach, type ViecKh } from "@/lib/ke-hoach-con";
import { DongKh, GrowNoi, LoiNhoSua, MucKh, taiKeHoach, TheDong } from "@/lib/ke-hoach-ui";
import type { LinhVat } from "@/lib/ui";
import { ChoD, ChuD, ManD, MatMangD, NutD, PillD, SaoD, TheD, type LoaiPill } from "@/lib/ui-diu";
import { gioCua, useTaiTre } from "@/lib/ui-tre";

const HOI_LAI_MS = 15_000;
const veTab = () => router.dismissTo("/tre/ke-hoach" as never);

type Dau = { tieu: string; lv: LinhVat; noi: string; phu?: string | null; nhan: string; loaiNhan: LoaiPill };
function dauMan(kh: KeHoach): Dau {
  const bo = kh.viec.filter((v) => v.baMeBo), sua = kh.viec.filter((v) => v.canSua).length;
  if (kh.trangThai === "can_sua") return { tieu: "Ba Mẹ nhờ sửa", lv: "chi", noi: `Ba Mẹ muốn con sửa ${sua} việc.`, nhan: `Cần sửa ${sua} việc`, loaiNhan: "loi" };
  if (kh.trangThai === "het_han") return { tieu: "Hết hạn", lv: "nghi", noi: "Kế hoạch này đã qua ngày cuối.", nhan: "Hết hạn", loaiNhan: "xam" };
  if (kh.daDuyet) return { tieu: "Ba Mẹ duyệt rồi!", lv: "xong", noi: "Mình làm theo kế hoạch nhé!", phu: bo.length ? `Ba Mẹ để hôm khác: ${bo.map((v) => v.ten).join(", ")}.` : null,
    nhan: `Đã duyệt ${kh.viec.length - bo.length} việc`, loaiNhan: "xanh" };
  return kh.ban > 1 ? { tieu: "Đã gửi lại", lv: "cho", noi: "Ba Mẹ sẽ xem bản con vừa sửa!", nhan: "Chờ duyệt", loaiNhan: "cho" }
    : { tieu: "Đã gửi Ba Mẹ", lv: "cho", noi: "Ba Mẹ đang xem kế hoạch của con!", nhan: "Chờ duyệt", loaiNhan: "cho" };
}

function dongViec(kh: KeHoach, v: ViecKh) {
  if (v.baMeBo) return <DongKh key={v.id} gach ten={v.ten} phu="Để hôm khác" phai={<PillD chu="Ba Mẹ bỏ" />} />;
  if (kh.daDuyet && v.sao) return <DongKh key={v.id} ten={v.ten} phu={v.soLan > 1 ? `${v.soLan} lần · mỗi lần ${v.sao} sao` : `1 lần · ${v.sao} sao`} phai={<SaoD chu={`+${v.sao * v.soLan}`} />} />;
  return <DongKh key={v.id} ten={v.ten} phu={phuViec(v)} nhan={v.nhan ? CHU_NHAN[v.nhan] : null}
    duoi={v.canSua && kh.loiNhan ? <LoiNhoSua chu={kh.loiNhan} ai={[kh.nguoiXuLy ?? "Ba Mẹ", gioCua(kh.xuLyLuc)].filter(Boolean).join(" · ")} /> : null} />;
}

export default function MotKeHoach() {
  const { id, bao } = useLocalSearchParams<{ id: string; bao?: string }>();
  const { d: kh, loi, matMang, tai, cu } = useTaiTre(`kh-${id}`, () => taiKeHoach(id));
  const cho = kh?.trangThai === "cho_duyet";
  useFocusEffect(useCallback(() => {                             // đang chờ thì hỏi lại đều đều ⇒ Ba Mẹ trả lời là con thấy
    if (!cho) return;
    const t = setInterval(tai, HOI_LAI_MS);
    return () => clearInterval(t);
  }, [cho, tai]));
  const laNhap = kh?.trangThai === "nhap";
  useEffect(() => { if (laNhap) router.replace(`/tre/ke-hoach/lap?id=${id}` as never); }, [laNhap, id]);
  if (!kh || laNhap) return <ManD lui={veTab} tieu="Kế hoạch"><ChoD loi={loi} matMang={matMang} tai={tai} /></ManD>;

  const m = dauMan(kh), cauBao = bao && Object.hasOwn(CAU_BAO, bao) ? CAU_BAO[bao as BaoKh] : null;
  const soLan = kh.viec.reduce((t, v) => t + (v.baMeBo ? 0 : v.soLan), 0);
  const sua = () => router.push(`/tre/ke-hoach/lap?id=${kh.id}` as never);
  const cauDuoi = kh.trangThai === "can_sua" ? "Sửa xong, con gửi lại để Ba Mẹ duyệt." : cho ? "Ba Mẹ chưa duyệt thì con vẫn sửa được."
    : kh.trangThai === "da_duyet" ? `${thuNgay(kh.tuNgay).replace(/^t/, "T")} mình mới bắt đầu nhé.` : null;
  return (
    <ManD lui={veTab} tieu={m.tieu} day={<>
      {cauDuoi ? <ChuD co={14} mau={D.chu2} giua>{cauDuoi}</ChuD> : null}
      {kh.trangThai === "can_sua" ? <NutD chu="Sửa kế hoạch" bam={sua} /> : <NutD chu="Về Kế hoạch" bam={veTab} />}
      {cho ? <NutD chu="Sửa kế hoạch" loai="phu" bam={sua} /> : null}
    </>}>
      {matMang || cu ? <MatMangD chu="Mất mạng rồi. Có mạng thì con thấy trả lời của Ba Mẹ." /> : null}
      {cauBao ? <View accessibilityRole="alert"><TheD vang><ChuD kieu="rat" co={14.5} mau={D.saoInk}>{cauBao}</ChuD></TheD></View> : null}
      <GrowNoi lv={m.lv} chu={m.noi} phu={m.phu} />
      <MucKh chu={tieuKeHoach(kh)} phai={<PillD chu={m.nhan} loai={m.loaiNhan} />} />
      <TheDong>{kh.viec.map((v) => dongViec(kh, v))}</TheDong>
      {kh.daDuyet && kh.trangThai !== "het_han" && kh.saoToiDa ? (
        <TheD>
          <ChuD kieu="rat" co={16}>{`Làm đủ ${soLan} lần được ${kh.saoToiDa} sao`}</ChuD>
          <ChuD co={14} mau={D.chu2}>{cauHan(kh)}</ChuD>
        </TheD>
      ) : null}
      {cho && kh.ban > 1 ? <ChuD co={14} mau={D.chu2}>{`Con sửa lúc ${gioCua(kh.guiLuc)}. Ba Mẹ sẽ duyệt bản mới này.`}</ChuD> : null}
    </ManD>
  );
}
