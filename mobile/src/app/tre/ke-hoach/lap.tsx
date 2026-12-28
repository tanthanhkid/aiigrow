// Lập kế hoạch / sửa kế hoạch của Con (#1462, Bàn them-fefrfz25 · them-3oqhoi39 · them-248r12xs · them-zn3h0voq).
//   ?loai=ngay|tuan|thang : lập mới (đang có bản nháp thì lập tiếp bản đó, giữ các việc) · ?id=<kế hoạch> : sửa bản chờ duyệt / Ba Mẹ nhờ sửa.
// «Thêm việc» và «Chọn ngày» là hai bước trong màn này. Mỗi lần đổi là ghi bản nháp xuống máy ⇒ thoát giữa chừng không mất.
import { useEffect, useRef, useState } from "react";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { BackHandler, Pressable, View } from "react-native";
import { kid } from "@/lib/api-tre";
import { D, KT } from "@/lib/diu";
import { docNhapKho, ghiNhapKho, NHAP_MOI } from "@/lib/ke-hoach-kho";
import { boViec, CAU_MAT_MANG, cauHan, CHU_NHAN, chonNhanh, chuanKhoang, coDoi, cungKhoang, doiLoai, ghiLanGui, guiKeHoach, khoangCua, laLoai, layLai, nhanViec, nhapMoi, nhapTu,
  phuViec, suaViec, TEN_LOAI, themViec, thuNgay, tieuKeHoach, VIEC_TOI_DA, viecGiu, type KeHoach, type LoaiKh, type Nhap, type ViecKh } from "@/lib/ke-hoach-con";
import { BuocLich, BuocViec, DongKh, LoiNhoSua, MucKh, NutNho, NutTron, ONhanh, taiDsKeHoach, taiKeHoach, TheDong } from "@/lib/ke-hoach-ui";
import { taoKhoaGui } from "@/lib/khoe-ba-me";
import { cauLoi, IconNet, laMatMang } from "@/lib/ui";
import { ChoD, ChonD, ChuD, LoiD, ManD, NutD } from "@/lib/ui-diu";
import { gioCua, nhoTre, useTaiTre, useTre } from "@/lib/ui-tre";

const CAU_HOI: Record<LoaiKh, string> = { ngay: "Con chọn ngày nào?", tuan: "Con chọn tuần nào?", thang: "Con chọn tháng nào?" };
const DS_LOAI = (["ngay", "tuan", "thang"] as const).map((gia) => ({ gia, chu: TEN_LOAI[gia] }));
const maMoi = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
const moKeHoach = (kh: KeHoach, bao?: string) => { nhoTre(`kh-${kh.id}`, kh); router.replace(`/tre/ke-hoach/${kh.id}${bao ? `?bao=${bao}` : ""}` as never); };

/** Lùi về đúng màn đã mở (tab hoặc kế hoạch đang xem); mở thẳng bằng đường dẫn thì về tab. */
const thoat = () => { if (router.canGoBack()) router.back(); else router.replace("/tre/ke-hoach" as never); };

/** Kế hoạch đang sửa: có sẵn trong danh sách thì khỏi gọi thêm. */
const taiMan = async (id?: string) => {
  const { moc, ds } = await taiDsKeHoach();
  return { moc, kh: id ? ds.find((x) => x.id === id) ?? await taiKeHoach(id) : null };
};

export default function LapKeHoach() {
  const { loai: loaiMo, id } = useLocalSearchParams<{ loai?: string; id?: string }>();
  const { id: con } = useTre();
  const { d, loi: loiTai, matMang, tai } = useTaiTre(`lap-ke-hoach-${con}-${id ?? ""}`, () => taiMan(id));
  const [nhap, setNhap] = useState<Nhap | null>(null);
  const [buoc, setBuoc] = useState<{ ma: "viec"; k?: string } | { ma: "lich" } | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  const [dangGui, setDangGui] = useState(false);
  const [khoaGui] = useState(() => taoKhoaGui());               // bấm Gửi hai lần liền ⇒ một kế hoạch
  const khoaKho = id ?? NHAP_MOI;

  // nạp một lần: bản nháp trên máy, không có thì bản trống / bản đang có ở máy chủ. Tải lại sau đó không đè phần con đang ghi.
  const daNap = useRef(false);
  useEffect(() => {
    if (!d || !con || daNap.current) return;
    daNap.current = true;
    const { moc, kh } = d;
    if (kh && !kh.suaDuoc) { moKeHoach(kh, kh.daDuyet ? "da_duyet" : "het_han"); return; }
    void docNhapKho(con, khoaKho).then((cu) => {
      // bản sửa dở của một bản đã cũ (Ba Mẹ hoặc máy khác đã xử lý) ⇒ bỏ, lấy bản mới nhất
      const n = kh ? (cu && cu.id === kh.id && cu.ban === kh.ban ? cu : nhapTu(kh)) : cu ?? nhapMoi(maMoi(), laLoai(loaiMo) ? loaiMo : "tuan", moc);
      const moi = kh?.ban ? n : chuanKhoang(!kh && laLoai(loaiMo) ? doiLoai(n, loaiMo, moc) : n, moc);
      setNhap(moi);
    });
  }, [d, con, khoaKho, loaiMo]);

  const conMo = useRef(true);                                   // con thoát ra lúc đang gửi ⇒ gửi xong không giật con về đây
  useEffect(() => { conMo.current = true; return () => { conMo.current = false; }; }, []);

  // Android: nút Back trong bước con thì về lại màn lập
  useEffect(() => {
    if (!buoc) return;
    const h = BackHandler.addEventListener("hardwareBackPress", () => { setBuoc(null); return true; });
    return () => h.remove();
  }, [buoc]);

  if (!d || !nhap) return <ManD lui={thoat} tieu={id ? "Sửa kế hoạch" : "Lập kế hoạch"}><ChoD loi={loiTai} matMang={matMang && !d} tai={tai} /></ManD>;
  const { moc, kh } = d;
  const daGuiRoi = !!kh?.ban;                                    // sửa bản đã gửi: khoảng ngày giữ nguyên, việc có nhãn, bỏ rồi lấy lại được
  const doi = (n: Nhap) => { setNhap(n); setLoi(null); void ghiNhapKho(con, khoaKho, n); };
  const cu: ViecKh[] = kh?.ban ? kh.viec : [];

  if (buoc?.ma === "viec") {
    const viec = nhap.viec.find((v) => v.k === buoc.k);
    return (
      <>
        <Stack.Screen options={{ gestureEnabled: false }} />
        <BuocViec nhap={nhap} viec={viec} lui={() => setBuoc(null)} xong={(v) => { doi(viec ? suaViec(nhap, viec.k, v) : themViec(nhap, v)); setBuoc(null); }} />
      </>
    );
  }
  if (buoc?.ma === "lich") {
    return (
      <>
        <Stack.Screen options={{ gestureEnabled: false }} />
        <BuocLich ngay={nhap.ngay} homNay={moc.homNay} lui={() => setBuoc(null)} xong={(ngay) => { doi({ ...nhap, ngay }); setBuoc(null); }} />
      </>
    );
  }

  const gui = () => khoaGui(async () => {
    const n = ghiLanGui(nhap);
    setNhap(n); setLoi(null); setDangGui(true);
    try {
      await ghiNhapKho(con, khoaKho, n);                         // lưu trước khi gọi: mất phản hồi rồi tắt app vẫn gửi lại đúng kế hoạch này
      const r = await guiKeHoach((duong, body) => kid.goi(duong, body), n);
      await ghiNhapKho(con, khoaKho, null);
      if (r.loai === "mo" && r.giu) await ghiNhapKho(con, r.keHoach.id, r.giu);
      if (conMo.current) moKeHoach(r.keHoach, r.loai === "mo" ? r.bao : undefined);
      return true;
    } catch (e) {
      setLoi(laMatMang(e) ? CAU_MAT_MANG : cauLoi(e));
      setDangGui(false);
      return false;
    }
  });

  const giu = viecGiu(nhap.viec), daBo = nhap.viec.filter((v) => v.bo), khoang = khoangCua(nhap.loai, nhap.ngay);
  const nhanh = chonNhanh(nhap.loai, moc), coNhanh = nhanh.some((x) => cungKhoang(nhap.loai, x.ngay, nhap.ngay));
  const chuaDoi = daGuiRoi && !coDoi(nhap.viec, cu);
  const chuNut = daGuiRoi ? "Gửi lại cho Ba Mẹ" : "Gửi Ba Mẹ duyệt";
  const cauTren = !giu.length ? "Con thêm ít nhất một việc rồi gửi nhé." : !daGuiRoi ? null : chuaDoi ? "Con chưa đổi gì so với bản đã gửi." : "Ba Mẹ sẽ thấy con đã sửa những gì.";
  const dongViec = [
    ...giu.map((v) => {
      const nhan = daGuiRoi ? nhanViec(v, cu) : null, truoc = cu.find((x) => x.id === v.id);
      return (
        <DongKh key={v.k} ten={v.ten} phu={phuViec(v, truoc)} nhan={nhan ? CHU_NHAN[nhan] : null}
          phai={<>
            <NutNho chu="Sửa" nhanDoc={`Sửa ${v.ten}`} bam={() => setBuoc({ ma: "viec", k: v.k })} />
            <NutTron phang ic="x" nhan={`Bỏ ${v.ten}`} bam={() => doi(boViec(nhap, v.k))} />
          </>}
          duoi={truoc?.canSua && kh?.loiNhan ? <LoiNhoSua chu={kh.loiNhan} ai={[kh.nguoiXuLy ?? "Ba Mẹ", gioCua(kh.xuLyLuc)].filter(Boolean).join(" · ")} /> : null} />
      );
    }),
    ...daBo.map((v) => <DongKh key={v.k} gach ten={v.ten} phu="Con đã bỏ" phai={<NutNho chu="Lấy lại" nhanDoc={`Lấy lại ${v.ten}`} bam={() => doi(layLai(nhap, v.k))} />} />),
  ];
  return (
    <ManD lui={thoat} tieu={daGuiRoi ? "Sửa kế hoạch" : "Lập kế hoạch"} day={<>
      <LoiD loi={loi} />
      {cauTren ? <ChuD co={14} mau={D.chu2} giua>{cauTren}</ChuD> : null}
      <NutD chu={giu.length ? `${chuNut} · ${giu.length} việc` : chuNut} ic="gui" du dangChay={dangGui} tat={!giu.length || chuaDoi} bam={() => { void gui(); }} />
      {daGuiRoi ? null : <ChuD co={14} mau={D.chu2} giua>Ba Mẹ sẽ chọn số sao cho từng việc.</ChuD>}
    </>}>
      <Stack.Screen options={{ gestureEnabled: true }} />
      <View pointerEvents={dangGui ? "none" : "auto"} style={{ gap: KT.khoang }}>{/* đang gửi thì không sửa: phần sửa thêm sẽ không nằm trong bản vừa gửi */}
      {kh?.ban ? <MucKh chu={tieuKeHoach(kh)} phai={<ChuD kieu="rat" co={13.5} mau={D.chu2}>{cauHan(khoang)}</ChuD>} /> : (
        <>
          <ChonD kieu="dem" nhan="Lập kế hoạch cho bao lâu" ds={DS_LOAI} gia={nhap.loai} doi={(l) => doi(doiLoai(nhap, l, moc))} />
          <MucKh chu={CAU_HOI[nhap.loai]} phai={<ChuD kieu="rat" co={13.5} mau={D.chu2}>{cauHan(khoang)}</ChuD>} />
          <View accessibilityRole="radiogroup" accessibilityLabel={CAU_HOI[nhap.loai]} style={{ flexDirection: "row", gap: 8 }}>
            {nhanh.map((x) => <ONhanh key={x.chu} chu={x.chu} phu={x.phu} chon={cungKhoang(nhap.loai, x.ngay, nhap.ngay)} bam={() => doi({ ...nhap, ngay: x.ngay })} />)}
            {nhap.loai === "ngay" ? <ONhanh chu="Ngày khác" phu={coNhanh ? "Xem lịch" : thuNgay(nhap.ngay)} chon={!coNhanh} bam={() => setBuoc({ ma: "lich" })} /> : null}
          </View>
        </>
      )}
      {dongViec.length ? <TheDong>{dongViec}</TheDong> : null}
      {giu.length >= VIEC_TOI_DA ? <ChuD co={14} mau={D.chu2} giua>{`Một kế hoạch nhiều nhất ${VIEC_TOI_DA} việc.`}</ChuD> : (
        <Pressable onPress={() => setBuoc({ ma: "viec" })} accessibilityRole="button" accessibilityLabel="Thêm việc"
          style={({ pressed }) => ({ minHeight: 50, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", borderColor: D.kimDam, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8, opacity: pressed ? 0.8 : 1 })}>
          <IconNet ten="cong" co={18} mau={D.chu2} />
          <ChuD kieu="rat" co={16} mau={D.chu2}>Thêm việc</ChuD>
        </Pressable>
      )}
      </View>
    </ManD>
  );
}
