// Tab «Kế hoạch» của Con (#1462, Bàn them-rf8ynaee): thẻ lập kế hoạch mới (1 ngày / 1 tuần / 1 tháng), bản đang lập dở, Đang làm, Sắp tới.
// #1465: thẻ Đang làm có thanh tiến độ, cuối màn có «Kế hoạch đã lập» (da-lap.tsx), báo bài gửi lúc mất mạng mà bị từ chối.
import { useCallback, useEffect, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { Pressable, View } from "react-native";
import { BONG_D, D, MEN_D } from "@/lib/diu";
import { docNhapKho, ghiNhapKho, ngheKho, NHAP_MOI } from "@/lib/ke-hoach-kho";
import { lucNha, TEN_LOAI, tieuKeHoach, type KeHoach, type LoaiKh, type Nhap } from "@/lib/ke-hoach-con";
import { BaiBiTuChoi, useBaiTrenMay, useQuaMoc } from "@/lib/ke-hoach-lam";
import { DongKh, MucKh, taiDsKeHoach, TheDong, useVeLai } from "@/lib/ke-hoach-ui";
import { IconNet } from "@/lib/ui";
import { CamXuc, ChoD, ChuD, ManD, MatMangD, NutD, PillD, TamTruot, TheD, type LoaiPill } from "@/lib/ui-diu";
import { useTaiTre, useTre } from "@/lib/ui-tre";

const canSua = (kh: KeHoach) => kh.viec.filter((v) => v.canSua).length;
function nhanKh(kh: KeHoach): { chu: string; loai: LoaiPill } {
  if (kh.trangThai === "nhap") return { chu: "Bản nháp", loai: "xam" };
  if (kh.trangThai === "cho_duyet") return { chu: "Chờ duyệt", loai: "cho" };
  if (kh.trangThai === "can_sua") return { chu: `Cần sửa ${canSua(kh)} việc`, loai: "loi" };
  if (kh.trangThai === "dang_lam") return { chu: `Còn ${kh.conNgay} ngày`, loai: "xanh" };
  return { chu: kh.batDauSau === 1 ? "Mai bắt đầu" : `Còn ${kh.batDauSau} ngày nữa`, loai: "xanh" };
}
function phuKh(kh: KeHoach): string {
  const n = `${kh.viec.filter((v) => !v.baMeBo).length} việc`;
  return kh.trangThai === "cho_duyet" ? `${n} · gửi lúc ${lucNha(kh.guiLuc, kh)}` : kh.trangThai === "can_sua" ? `${n} · Ba Mẹ nhờ sửa` : kh.trangThai === "nhap" ? `${n} · chưa gửi Ba Mẹ`
    : kh.trangThai === "dang_lam" ? `Xong ${kh.daLam}/${kh.tongLan} lần` : `${n} · Ba Mẹ duyệt rồi`;
}
const mo = (kh: KeHoach) => router.push((kh.trangThai === "nhap" ? `/tre/ke-hoach/lap?id=${kh.id}` : `/tre/ke-hoach/${kh.id}`) as never);
const dsDong = (ds: KeHoach[]) => ds.map((kh) => { const n = nhanKh(kh); return <DongKh key={kh.id} ten={tieuKeHoach(kh)} phu={phuKh(kh)} ti={kh.trangThai === "dang_lam" && kh.tongLan ? kh.daLam / kh.tongLan : undefined} phai={<PillD chu={n.chu} loai={n.loai} />} bam={() => mo(kh)} />; });

export default function KeHoachCuaCon() {
  const { id: con } = useTre();
  const { d, loi, matMang, tai, cu } = useTaiTre(`ke-hoach-${con}`, taiDsKeHoach);
  const [nhap, setNhap] = useState<Nhap | null>(null);
  const [hoiBo, setHoiBo] = useState(false);
  useVeLai(tai);
  useQuaMoc(d?.ds ?? null, tai);
  const bai = useBaiTrenMay(null, tai);
  const docNhap = useCallback(() => {
    let song = true;
    if (con) void docNhapKho(con, NHAP_MOI).then((n) => { if (song) setNhap(n?.viec.length ? n : null); });
    return () => { song = false; };
  }, [con]);
  useFocusEffect(docNhap);
  useEffect(() => ngheKho((c, khoa, conLai) => {                 // con thoát ra lúc đang gửi: gửi xong thì bỏ thẻ «đang lập dở», hiện kế hoạch vừa gửi
    if (c !== con) return;
    if (khoa === NHAP_MOI) docNhap();
    if (!conLai) void tai();
  }), [con, docNhap, tai]);
  if (!d) return <ManD tab="ke-hoach" tieu="Kế hoạch"><ChoD loi={loi} matMang={matMang} tai={tai} /></ManD>;

  const dangLam = d.ds.filter((x) => x.trangThai === "dang_lam");
  const sapToi = d.ds.filter((x) => ["nhap", "cho_duyet", "can_sua", "da_duyet"].includes(x.trangThai)).sort((a, b) => a.tuNgay.localeCompare(b.tuNgay));
  const lap = (loai?: LoaiKh) => router.push(`/tre/ke-hoach/lap${loai ? `?loai=${loai}` : ""}` as never);
  return (
    <ManD tab="ke-hoach" tieu="Kế hoạch">
      {matMang || cu ? <MatMangD chu="Mất mạng rồi. Con vẫn lập được, có mạng thì gửi nhé." /> : null}
      <BaiBiTuChoi ds={bai.loi} daDoc={bai.daDoc} />
      <View style={{ padding: 16, borderRadius: 24, gap: 12, backgroundColor: D.dem, boxShadow: BONG_D.dem }}>
        <View style={{ gap: 2 }}>
          <ChuD kieu="rat" co={17} mau={D.demChu}>Lập kế hoạch mới</ChuD>
          <ChuD co={14} mau={D.demChu2}>Con muốn lập cho bao lâu?</ChuD>
        </View>
        <View style={{ flexDirection: "row", gap: 8 }}>
          {(["ngay", "tuan", "thang"] as const).map((l) => (
            <Pressable key={l} onPress={() => lap(l)} accessibilityRole="button" accessibilityLabel={`Lập kế hoạch ${TEN_LOAI[l]}`}
              style={({ pressed }) => ({ flex: 1, minWidth: 0, minHeight: 48, paddingHorizontal: 4, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: D.sao, backgroundImage: MEN_D.kim, opacity: pressed ? 0.9 : 1 })}>
              <ChuD kieu="den" co={15} mau={D.saoInk} giua>{TEN_LOAI[l]}</ChuD>
            </Pressable>
          ))}
        </View>
      </View>
      {nhap ? (
        <TheD>
          <ChuD kieu="rat" co={16}>Con đang lập dở</ChuD>
          <ChuD co={14} mau={D.chu2}>{`Kế hoạch ${TEN_LOAI[nhap.loai]} · ${nhap.viec.length} việc · chưa gửi Ba Mẹ`}</ChuD>
          <NutD chu="Lập tiếp" nho bam={() => lap()} />
          <NutD chu="Bỏ bản nháp" loai="chu" bam={() => setHoiBo(true)} />
        </TheD>
      ) : null}
      {dangLam.length ? <><MucKh chu="Đang làm" /><TheDong>{dsDong(dangLam)}</TheDong></> : null}
      {sapToi.length ? <><MucKh chu="Sắp tới" /><TheDong>{dsDong(sapToi)}</TheDong></> : null}
      {!dangLam.length && !sapToi.length && !nhap ? (
        <View style={{ paddingTop: 16 }}>
          <CamXuc lv="so-tay" co={120} tieu={d.ds.length ? "Con chưa có kế hoạch mới" : "Con chưa có kế hoạch nào"} phu="Con chọn 1 ngày, 1 tuần hoặc 1 tháng ở trên, ghi việc muốn làm rồi gửi Ba Mẹ duyệt nhé." />
        </View>
      ) : null}
      <Pressable onPress={() => router.push("/tre/ke-hoach/da-lap" as never)} accessibilityRole="button" accessibilityLabel="Kế hoạch đã lập. Chọn lại để làm tiếp, hoặc xóa đi" style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
        <TheD>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <ChuD kieu="rat" co={16}>Kế hoạch đã lập</ChuD>
              <ChuD co={13.5} mau={D.chu2}>Chọn lại để làm tiếp, hoặc xóa đi</ChuD>
            </View>
            <IconNet ten="phai" co={18} mau={D.chu2} />
          </View>
        </TheD>
      </Pressable>
      <TamTruot mo={hoiBo} dong={() => setHoiBo(false)} nhan="Bỏ bản nháp">
        <ChuD kieu="den" co={20} giua>Bỏ kế hoạch đang lập dở?</ChuD>
        <ChuD co={14.5} mau={D.chu2} giua>Các việc con đã ghi trong bản nháp sẽ mất.</ChuD>
        <NutD chu="Giữ lại" bam={() => setHoiBo(false)} />
        <NutD chu="Bỏ" loai="chu" nhanDoc="Bỏ hẳn bản nháp" bam={() => { setHoiBo(false); setNhap(null); void ghiNhapKho(con, NHAP_MOI, null); }} />
      </TamTruot>
    </ManD>
  );
}
