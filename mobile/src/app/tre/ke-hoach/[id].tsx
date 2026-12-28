// Một kế hoạch của Con sau khi gửi (#1462, Bàn them-84e626sr · them-l1ge9muz · them-7rlc8rjb · them-5uod1xhl · them-ha5vkkye): chờ duyệt, Ba Mẹ đã duyệt
// (có thể bỏ bớt việc), Ba Mẹ nhờ sửa. #1465: chưa tới ngày, đang làm (nút «Khoe Ba Mẹ» từng việc), hết hạn (kết quả, chọn lại, xoá).
// Trạng thái và quyền gửi đọc từ máy chủ (lam-ke-hoach.ts). `?bao=`: vì sao máy đưa con về đây thay vì gửi (Ba Mẹ vừa duyệt, máy khác vừa sửa…).
import { useCallback, useEffect, useMemo } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { D } from "@/lib/diu";
import { CAU_BAO, cauHan, CHU_NHAN, lucNha, phuViec, tachTieu, tieuKeHoach, type BaoKh, type KeHoach, type ViecKh } from "@/lib/ke-hoach-con";
import { BaoKhD, DongKh, GrowNoi, LoiNhoSua, MucKh, taiKeHoach, TheDong, useVeLai } from "@/lib/ke-hoach-ui";
import { BaiBiTuChoi, TheDauKh, useBaiTrenMay, useKeHoachCu, useKhoeViec, useQuaMoc } from "@/lib/ke-hoach-lam";
import { NutViecD } from "@/lib/khoe-ui";
import { cauBaoBai, cauKetQua, cauLamToi, hangViec, nhanHetHan } from "@/lib/lam-ke-hoach";
import type { LinhVat } from "@/lib/ui";
import { ChoD, ChuD, LoiD, ManD, MatMangD, NutD, PillD, TheD, type LoaiPill } from "@/lib/ui-diu";
import { useTaiTre, useTre } from "@/lib/ui-tre";

const HOI_LAI_MS = 15_000;
const veTab = () => router.dismissTo("/tre/ke-hoach" as never);
/** Kế hoạch đang làm / đã hết hạn mở được từ tab lẫn «Kế hoạch đã lập» ⇒ lùi đúng màn đã mở. */
const lui = () => { if (router.canGoBack()) router.back(); else veTab(); };

type Dau = { tieu: string; lv: LinhVat; noi: string; nhan: string; loaiNhan: LoaiPill };
function dauMan(kh: KeHoach): Dau {
  const sua = kh.viec.filter((v) => v.canSua).length;
  if (kh.trangThai === "can_sua") return { tieu: "Ba Mẹ nhờ sửa", lv: "chi", noi: `Ba Mẹ muốn con sửa ${sua} việc.`, nhan: `Cần sửa ${sua} việc`, loaiNhan: "loi" };
  return kh.ban > 1 ? { tieu: "Đã gửi lại", lv: "cho", noi: "Ba Mẹ sẽ xem bản con vừa sửa!", nhan: "Chờ duyệt", loaiNhan: "cho" }
    : { tieu: "Đã gửi Ba Mẹ", lv: "cho", noi: "Ba Mẹ đang xem kế hoạch của con!", nhan: "Chờ duyệt", loaiNhan: "cho" };
}

function dongViec(kh: KeHoach, v: ViecKh) {
  return <DongKh key={v.id} ten={v.ten} phu={phuViec(v)} nhan={v.nhan ? CHU_NHAN[v.nhan] : null}
    duoi={v.canSua && kh.loiNhan ? <LoiNhoSua chu={kh.loiNhan} ai={[kh.nguoiXuLy ?? "Ba Mẹ", lucNha(kh.xuLyLuc, kh)].filter(Boolean).join(" · ")} /> : null} />;
}

export default function MotKeHoach() {
  const { id: con } = useTre();
  const { id, bao, viec: viecBao } = useLocalSearchParams<{ id: string; bao?: string; viec?: string }>();
  const { d: kh, loi, matMang, tai, cu } = useTaiTre(`kh-${id}`, () => taiKeHoach(id));
  useVeLai(tai);
  useQuaMoc(useMemo(() => (kh ? [kh] : null), [kh]), tai);
  const bai = useBaiTrenMay(id, tai);
  const { khoe, loi: loiKhoe, dangMo } = useKhoeViec(tai);
  const keCu = useKeHoachCu(con, lui);
  const cho = kh?.trangThai === "cho_duyet", choTraLoi = cho || !!kh?.viec.some((v) => v.luotCho.length);
  useFocusEffect(useCallback(() => {                             // đang chờ thì hỏi lại đều đều ⇒ Ba Mẹ trả lời là con thấy
    if (!choTraLoi) return;
    const t = setInterval(tai, HOI_LAI_MS);
    return () => clearInterval(t);
  }, [choTraLoi, tai]));
  const laNhap = kh?.trangThai === "nhap";
  useEffect(() => { if (laNhap) router.replace(`/tre/ke-hoach/lap?id=${id}` as never); }, [laNhap, id]);
  if (!kh || laNhap) return <ManD lui={veTab} tieu="Kế hoạch"><ChoD loi={loi} matMang={matMang} tai={tai} /></ManD>;

  const cauBao = bao && Object.hasOwn(CAU_BAO, bao) ? CAU_BAO[bao as BaoKh] : cauBaoBai(bao, kh, bai.cho.length, viecBao);
  const mang = matMang || cu ? <MatMangD chu={kh.daDuyet ? "Mất mạng rồi. Có mạng thì con thấy phần mới nhất." : "Mất mạng rồi. Có mạng thì con thấy trả lời của Ba Mẹ."} /> : null;

  if (kh.daDuyet || kh.trangThai === "het_han") {
    const { ten, dai } = tachTieu(kh), het = kh.trangThai === "het_han", chuaToi = kh.trangThai === "da_duyet", bo = kh.viec.filter((v) => v.baMeBo);
    return (
      <ManD lui={chuaToi ? veTab : lui} tieu={ten} phai={het ? <PillD chu={nhanHetHan(kh)} loai="loi" /> : dai ? <PillD chu={dai} /> : undefined}
        day={het ? <><NutD chu="Chọn lại kế hoạch này" bam={() => keCu.chonLai(kh)} /><NutD chu="Xóa" loai="phu" nhanDoc="Xóa kế hoạch này" bam={() => keCu.hoiXoa(kh)} /></>
          : chuaToi ? <><ChuD co={14} mau={D.chu2} giua>Kế hoạch duyệt rồi nên không sửa nữa.</ChuD><NutD chu="Về Kế hoạch" bam={veTab} /></> : undefined}>
        {mang}
        <BaiBiTuChoi ds={bai.loi} daDoc={bai.daDoc} />
        {cauBao ? <BaoKhD chu={cauBao} /> : null}
        {het ? <GrowNoi lv={kh.daLam ? "xong" : "nghi"} chu={cauKetQua(kh)} /> : null}
        {chuaToi ? <GrowNoi lv="xong" chu="Ba Mẹ duyệt rồi!" phu={bo.length ? `Ba Mẹ để hôm khác: ${bo.map((v) => v.ten).join(", ")}.` : null} /> : null}
        {kh.daDuyet ? <TheDauKh kh={kh} /> : null}
        <LoiD loi={loiKhoe} />
        <TheDong>{kh.viec.map((v) => {
          if (v.baMeBo) return <DongKh key={v.id} gach ten={v.ten} phu="Để hôm khác" phai={<PillD chu="Ba Mẹ bỏ" />} />;
          if (!kh.daDuyet) return <DongKh key={v.id} ten={v.ten} phu={phuViec(v)} />;
          const h = hangViec(kh, v, bai.cho.some((x) => x.keHoach?.viec === v.id));
          return <DongKh key={v.id} ten={v.ten} phu={h.phu} duoi={h.loi ? <LoiNhoSua chu={h.loi.chu} ai={h.loi.ai} /> : null}
            phai={<NutViecD chu={h.chu} ten={v.ten} bam={h.loai === "khoe" ? () => khoe(kh, v) : undefined} dangChay={dangMo === v.id} mau={h.loai === "cho" ? D.cho : h.loai === "lo" ? D.loi : h.loai === "mo" ? D.chu2 : D.chu} />} />;
        })}</TheDong>
        {chuaToi && kh.saoToiDa ? (
          <TheD>
            <ChuD kieu="rat" co={16}>{`Làm đủ ${kh.tongLan} lần được ${kh.saoToiDa} sao`}</ChuD>
            <ChuD co={14} mau={D.chu2}>{cauHan(kh)}</ChuD>
          </TheD>
        ) : null}
        {!het && !chuaToi ? <ChuD co={14} mau={D.chu2} giua>{cauLamToi(kh)}</ChuD> : null}
        {keCu.tam}
      </ManD>
    );
  }

  const m = dauMan(kh);
  const sua = () => router.push(`/tre/ke-hoach/lap?id=${kh.id}` as never);
  const cauDuoi = kh.trangThai === "can_sua" ? "Sửa xong, con gửi lại để Ba Mẹ duyệt." : "Ba Mẹ chưa duyệt thì con vẫn sửa được.";
  return (
    <ManD lui={veTab} tieu={m.tieu} day={<>
      <ChuD co={14} mau={D.chu2} giua>{cauDuoi}</ChuD>
      {kh.trangThai === "can_sua" ? <NutD chu="Sửa kế hoạch" bam={sua} /> : <NutD chu="Về Kế hoạch" bam={veTab} />}
      {cho ? <NutD chu="Sửa kế hoạch" loai="phu" bam={sua} /> : null}
    </>}>
      {mang}
      {cauBao ? <BaoKhD chu={cauBao} /> : null}
      <GrowNoi lv={m.lv} chu={m.noi} />
      <MucKh chu={tieuKeHoach(kh)} phai={<PillD chu={m.nhan} loai={m.loaiNhan} />} />
      <TheDong>{kh.viec.map((v) => dongViec(kh, v))}</TheDong>
      {cho && kh.ban > 1 ? <ChuD co={14} mau={D.chu2}>{`Con sửa lúc ${lucNha(kh.guiLuc, kh)}. Ba Mẹ sẽ duyệt bản mới này.`}</ChuD> : null}
    </ManD>
  );
}
