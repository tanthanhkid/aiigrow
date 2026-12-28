// #1460 màn gửi hình «Khoe Ba Mẹ» (Bàn cdt-nv-chi-tiet: chưa có hình · them-bcen5y4s: đã có hình): Con chụp hoặc chọn từ thư viện, trộn hai cách
// được, tối đa 3 hình, kèm vài chữ nếu muốn. Dùng chung: nơi gọi lo lượt làm, gửi bài và màn đến sau khi gửi.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ActivityIndicator, Image, Platform, Pressable, TextInput, useWindowDimensions, View } from "react-native";
import { ANH_TOI_DA_LUOT, boHinh, cauSauKhiLay, cauThieu, conCho, khayRong, NHAC_AN_TOAN, themHinh, type KhayHinh } from "./anh-bang-chung";
import type { AnhNop } from "./api-tre";
import { cauLoiAnh } from "./cau-loi-ma";
import { BONG_D, D, FD } from "./diu";
import { TRE_DONG_TAM_MS } from "./doi-be";
import { layTuMay, layTuTep, type KetQuaLay, type NguonHinh } from "./lay-hinh";
import { docNhapHinh, ghiNhapHinh, hoanGhi, khoNhapHinh, xoaNhapHinh, type NhapHinh } from "./nhap-hinh";
import { IconNet, type TenIcon } from "./ui";
import { ChuD, IcO, LoiD, ManD, NutD, SaoD, TamTruot, TheD } from "./ui-diu";

const CACH: { nguon: NguonHinh; ic: TenIcon; chu: string }[] = [
  { nguon: "chup", ic: "camera", chu: "Chụp hình" }, { nguon: "thu_vien", ic: "hinh_anh", chu: "Chọn từ thư viện" },
];
const web = Platform.OS === "web";

/** Ô chọn cách lấy hình: `to` = hai ô lớn lúc chưa có hình; nhỏ = hai nút dưới hàng hình. Chữ dài hơn ô (cỡ chữ hệ thống lớn) ⇒ xuống dòng, ô cao theo. */
function OCach({ ic, chu, to, tat, bam }: { ic: TenIcon; chu: string; to: boolean; tat: boolean; bam: () => void }) {
  const rong = useWindowDimensions().width;
  const mau = tat ? D.chu3 : D.chu;
  return (
    <Pressable onPress={bam} disabled={tat} accessibilityRole="button" accessibilityLabel={chu} accessibilityState={{ disabled: tat }}
      style={({ pressed }) => ({ flexGrow: 1, flexShrink: 1, flexBasis: to ? 0 : "auto", minWidth: 0, minHeight: to ? 112 : 52, borderRadius: to ? 24 : 20, paddingHorizontal: to ? 12 : 8, paddingVertical: 8, gap: to ? 10 : 6,
        flexDirection: to ? "column" : "row", alignItems: "center", justifyContent: "center", backgroundColor: tat ? D.tat : D.the, boxShadow: tat || pressed ? BONG_D.lom : BONG_D.phim })}>
      <IconNet ten={ic} co={to ? 28 : 18} mau={mau} />
      <ChuD kieu="rat" co={rong < (to ? 400 : 390) ? 13 : to ? 15 : 14} mau={mau} giua style={{ flexShrink: 1 }}>{chu}</ChuD>
    </Pressable>
  );
}

/** Bài đang soạn: hình + chữ. Nơi gọi giữ (không nằm trong GuiHinh) để Con đổi sang Viết / Ghi âm rồi quay lại vẫn còn hình đã chọn.
 *  #1467: trong app AiiGrow Con (WebView Android) bài còn được lưu theo lượt, hệ thống tắt màn lúc mở camera thì quay lại vẫn còn; gửi xong gọi `quen`.
 *  Lưu trễ 500 ms cho đỡ nặng lúc gõ chữ; trước khi mở camera / bộ chọn (`luuNgay`), khi trang bị ẩn và khi rời màn thì lưu ngay. */
export function useBaiHinh(luot: string) {
  const [dau] = useState(() => { const kho = khoNhapHinh();
    return { luot, kho, nhap: docNhapHinh(kho, luot, Date.now()), luu: hoanGhi<NhapHinh>((b) => ghiNhapHinh(kho, luot, b, Date.now())) }; });
  const [khay, setKhay] = useState<KhayHinh<AnhNop>>(() => dau.nhap?.khay ?? khayRong<AnhNop>());
  const [chu, setChu] = useState(dau.nhap?.chu ?? "");
  const daGui = useRef(false);
  useEffect(() => { if (dau.kho && !daGui.current) dau.luu.dat({ khay, chu }); }, [dau, khay, chu]);
  useEffect(() => {
    if (!dau.kho) return;
    const an = () => { if (document.visibilityState === "hidden") dau.luu.ngay(); };
    document.addEventListener("visibilitychange", an);
    window.addEventListener("pagehide", dau.luu.ngay);
    return () => { document.removeEventListener("visibilitychange", an); window.removeEventListener("pagehide", dau.luu.ngay); dau.luu.ngay(); };
  }, [dau]);
  const quen = () => { daGui.current = true; dau.luu.bo(); xoaNhapHinh(dau.kho, dau.luot); };
  return { khay, setKhay, chu, setChu, quen, luuNgay: dau.luu.ngay };
}

/** Lời Ba Mẹ khi nhờ làm lại. */
export const LoiBaMeD = ({ loi }: { loi?: string | null }) => (loi ? <TheD mong xanh><ChuD kieu="rat" co={15}>{`Ba Mẹ: «${loi}»`}</ChuD></TheD> : null);

export function GuiHinh({ bai, ten, moTa, ic, sao, can, loiNhan, gui, dangChay, loi, xoaLoi, lui, doi }: {
  bai: ReturnType<typeof useBaiHinh>;
  ten: string | null; moTa?: string | null; ic?: TenIcon; sao?: number;
  /** số hình tối thiểu (việc trước/sau: 2) */ can: number;
  /** lời Ba Mẹ khi nhờ làm lại */ loiNhan?: string | null;
  gui: (hinh: AnhNop[], ghiChu?: string) => void; dangChay: boolean; loi: string | null; xoaLoi: () => void; lui: () => void;
  /** nút đổi cách nộp (việc Ba Mẹ cho nhiều cách) */ doi?: ReactNode;
}) {
  const { khay, setKhay, chu, setChu } = bai;
  const [nhac, setNhac] = useState<{ chu: string; loi: boolean } | null>(null);
  const [dangLay, setDangLay] = useState(false);
  const [hoi, setHoi] = useState(false);
  const dangLayRef = useRef(false);
  const daCo = useRef<string[]>([]);                              // các hình đang có — đọc trong hàm chạy sau khi hình lấy xong
  const oTep = useRef<Partial<Record<NguonHinh, HTMLInputElement>>>({});
  const hen = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => { daCo.current = khay.ds.map((a) => a.base64); }, [khay]);
  useEffect(() => () => { if (hen.current) clearTimeout(hen.current); }, []);

  const lay = async (fn: (daCo: string[]) => Promise<KetQuaLay>) => {
    if (dangLayRef.current) return;                               // đang mở camera / thư viện hay đang nén: không mở thêm lượt nữa
    dangLayRef.current = true;
    setDangLay(true);
    setNhac(null);
    xoaLoi();
    try {
      const kq = await fn(daCo.current);
      setKhay((k) => themHinh(k, kq.hinh));
      setNhac(cauSauKhiLay({ nhan: kq.hinh.length, hong: kq.hong, trung: kq.trung, bo: kq.bo }));
    } catch (e) {
      setNhac({ chu: cauLoiAnh(e), loi: true });
    } finally {
      dangLayRef.current = false;
      setDangLay(false);
    }
  };
  const layRef = useRef(lay);
  useEffect(() => { layRef.current = lay; });

  // web: hai ô chọn tệp ẩn giữ trong trang — ô chụp mở camera sau (capture), ô thư viện chọn được nhiều hình. Huỷ hộp chọn ⇒ không có sự kiện, hình cũ còn nguyên
  useEffect(() => {
    if (!web) return;
    const tao = (nguon: NguonHinh) => {
      const i = document.createElement("input");
      i.type = "file";
      i.accept = "image/*";
      if (nguon === "chup") i.setAttribute("capture", "environment"); else i.multiple = true;
      i.id = nguon === "chup" ? "tre-anh" : "tre-anh-thu-vien";
      i.tabIndex = -1;
      i.setAttribute("aria-hidden", "true");
      i.style.cssText = "position:fixed;left:-9999px;width:1px;height:1px;opacity:0";
      i.onchange = () => {
        const tep = Array.from(i.files ?? []);
        i.value = "";                                             // chọn lại đúng tệp đó vẫn có sự kiện
        if (tep.length) void layRef.current((da) => layTuTep(tep, da, nguon));
      };
      document.body.appendChild(i);
      return i;
    };
    const o = { chup: tao("chup"), thu_vien: tao("thu_vien") };
    oTep.current = o;
    return () => { oTep.current = {}; o.chup.remove(); o.thu_vien.remove(); };
  }, []);

  /** `tuTam`: bấm trong tấm «Thêm hình». Web phải mở hộp chọn tệp ngay trong lúc bấm; app chờ tấm đóng xong mới mở (iOS bỏ lệnh mở khi Modal đang đóng). */
  const mo = (nguon: NguonHinh, tuTam = false) => {
    setHoi(false);
    if (web) { bai.luuNgay(); oTep.current[nguon]?.click(); return; }
    const chay = () => { void layRef.current((da) => layTuMay(nguon, da)); };
    if (!tuTam) { chay(); return; }
    if (hen.current) clearTimeout(hen.current);
    hen.current = setTimeout(chay, TRE_DONG_TAM_MS);
  };
  const bo = (i: number) => { xoaLoi(); setNhac(null); setKhay((k) => boHinh(k, i, can > 1)); };

  const { ds } = khay;
  const thieu = cauThieu(ds.length, can);
  const khoaLay = dangLay || dangChay || !conCho(ds.length);
  const nutCach = (
    <View style={{ flexDirection: "row", gap: 12 }}>
      {CACH.map((c) => <OCach key={c.nguon} ic={c.ic} chu={c.chu} to={!ds.length} tat={khoaLay} bam={() => mo(c.nguon)} />)}
    </View>
  );
  return (
    <ManD lui={lui} tieu="Khoe Ba Mẹ" phai={sao ? <SaoD chu={`+${sao}`} /> : undefined} banPhim day={<>
      <LoiD loi={loi} />
      <ChuD co={14} mau={D.chu2} giua>{thieu ?? (sao ? `Ba Mẹ xem xong là con được +${sao} sao.` : "Ba Mẹ sẽ xem hình con gửi.")}</ChuD>
      <NutD chu="Gửi Ba Mẹ xem" ic="gui" du dangChay={dangChay} tat={!!thieu || dangLay} bam={() => { setNhac(null); gui(ds, chu.trim() || undefined); }} />
      {doi}
    </>}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        {ic ? <IcO ic={ic} co={56} /> : null}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <ChuD kieu="den" co={18}>{ten ?? "Việc con đã làm"}</ChuD>
          <ChuD co={14} mau={D.chu2}>{moTa || "Chụp rõ việc đã làm cho Ba Mẹ xem"}</ChuD>
        </View>
      </View>
      <LoiBaMeD loi={loiNhan} />
      {ds.length ? (
        <>
          <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
            <ChuD kieu="rat" co={15} mau={D.chu2}>Hình của con</ChuD>
            <ChuD kieu="rat" co={14} mau={D.chu2} so>{`${ds.length}/${ANH_TOI_DA_LUOT} hình`}</ChuD>
          </View>
          <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
            {ds.map((a, i) => (
              <View key={i} style={{ flex: 1, maxWidth: 160, aspectRatio: 1, borderRadius: 18, overflow: "hidden", backgroundColor: D.lom }}>
                <Image source={{ uri: `data:${a.mime};base64,${a.base64}` }} resizeMode="cover" accessibilityLabel={`Hình ${i + 1}`} style={{ width: "100%", height: "100%" }} />
                <Pressable onPress={() => bo(i)} disabled={dangLay || dangChay} accessibilityRole="button" accessibilityLabel={`Bỏ hình ${i + 1}`} hitSlop={8}
                  style={{ position: "absolute", top: 6, right: 6, width: 32, height: 32, borderRadius: 16, backgroundColor: D.dem, alignItems: "center", justifyContent: "center" }}>
                  <IconNet ten="x" co={16} mau={D.sao} />
                </Pressable>
              </View>
            ))}
            {conCho(ds.length) ? (
              <Pressable onPress={() => setHoi(true)} disabled={khoaLay} accessibilityRole="button" accessibilityLabel="Thêm hình"
                style={{ flex: 1, maxWidth: 160, aspectRatio: 1, borderRadius: 18, borderWidth: 1.5, borderStyle: "dashed", borderColor: D.kimDam, alignItems: "center", justifyContent: "center", gap: 4 }}>
                <IconNet ten="cong" co={20} mau={D.chu2} />
                <ChuD kieu="rat" co={14} mau={D.chu2}>Thêm</ChuD>
              </Pressable>
            ) : null}
            {ds.length === 1 ? <View style={{ flex: 1, maxWidth: 160 }} /> : null}
          </View>
          {nutCach}
        </>
      ) : (
        <>
          <ChuD kieu="rat" co={15} mau={D.chu2}>Con gửi hình bằng cách nào?</ChuD>
          {nutCach}
        </>
      )}
      {dangLay ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          <ActivityIndicator color={D.xanh} />
          <ChuD co={14} mau={D.chu2}>Đang lấy hình…</ChuD>
        </View>
      ) : null}
      {nhac?.loi ? <LoiD loi={nhac.chu} /> : nhac ? <ChuD kieu="rat" co={14}>{nhac.chu}</ChuD> : null}
      <ChuD co={14} mau={D.chu2}>{NHAC_AN_TOAN}</ChuD>
      <View style={{ gap: 8 }}>
        <ChuD kieu="rat" co={15} mau={D.chu2}>Viết cho Ba Mẹ (nếu cần)</ChuD>
        <TheD mong lom>
          <TextInput value={chu} onChangeText={setChu} editable={!dangChay} multiline maxLength={500} accessibilityLabel="Viết cho Ba Mẹ" placeholder="Con muốn kể gì cho Ba Mẹ?"
            placeholderTextColor={D.chu3} style={{ minHeight: 48, fontFamily: FD.dam, fontSize: 16, color: D.chu, textAlignVertical: "top", padding: 0 }} />
        </TheD>
      </View>
      <TamTruot mo={hoi} dong={() => setHoi(false)} nhan="Thêm hình">
        <ChuD kieu="den" co={18}>Thêm hình</ChuD>
        {CACH.map((c) => <NutD key={c.nguon} chu={c.chu} ic={c.ic} loai="phu" bam={() => mo(c.nguon, true)} />)}
        <NutD chu="Thôi" loai="chu" bam={() => setHoi(false)} />
      </TamTruot>
    </ManD>
  );
}
