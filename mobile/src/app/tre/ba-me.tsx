// «Ba Mẹ nhập mã» + «Ba Mẹ đang dùng» (con-dt-khac 11–12, PIN 06/11 — L13/L19): Ba Mẹ mở app AiiGrow → «Mã mở máy» 6 số (đổi mỗi 5 phút,
// mang sẵn 15 / 30 / 60 phút) → gõ trên máy con ⇒ `POST /api/device/ba-me-mo {ma}` → máy mở hết cho Ba Mẹ, KHÔNG trừ giờ của con, tới `den`.
// «Khoá lại» (`khoa-lai`) hoặc hết giờ ⇒ máy về màn chọn tên. Mỗi mã một lượt (409 `ma_da_dung`); sai 5 lần ⇒ chờ 10 phút.
// #1079: hai thao tác rõ, không tự gửi khi gõ đủ 6 số — «Đăng xuất máy» (mã đúng ⇒ `ba-me-mo` rồi `dang-xuat` ngay: hết «Ba Mẹ dùng», xoá phiên
// Con trên máy, về chọn tên; mở lại app vẫn khoá) và «Mở tạm cho Ba Mẹ» (như cũ). Vào từ «Đăng xuất» (`?muc=dang-xuat`) ⇒ nút chính là Đăng xuất.
// Mã sai / huỷ (nút lùi) ⇒ không đổi gì. Mã đã dùng mà chưa đăng xuất được (mất mạng) ⇒ bấm lại «Đăng xuất máy» chỉ gửi lại dang-xuat.
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { LoiApi } from "@/lib/api";
import { may } from "@/lib/api-tre";
import { useTre } from "@/lib/ui-tre";
import { BONG_D, D } from "@/lib/diu";
import { Icon3D } from "@/lib/ui";
import { BanPhim, ChuD, LoiD, ManD, NutD, O6, PillD, TheD, TieuD, VongD, mmss, useDemNguoc } from "@/lib/ui-diu";

const APP_MO: [Parameters<typeof Icon3D>[0]["ten"], string][] = [
  ["dt", "Điện thoại"], ["tin", "Tin nhắn"], ["camera", "Máy ảnh"], ["web", "Trình duyệt"], ["lich", "Lịch"], ["game", "Trò chơi"], ["sach", "Sách"], ["banhrang", "Cài đặt"],
];

export default function BaMe() {
  const p = useLocalSearchParams<{ den?: string; muc?: string }>();
  const raTruoc = p.muc === "dang-xuat";
  const { ra } = useTre();
  const [choRa, setChoRa] = useState(false);       // mã đã dùng cho «Đăng xuất máy» nhưng dang-xuat chưa tới máy chủ
  const [den, setDen] = useState<number | null>(() => (p.den && Date.parse(p.den) > Date.now() ? Date.parse(p.den) : null));
  const [ma, setMa] = useState("");
  const [loi, setLoi] = useState<string | null>(null);
  const [dang, setDang] = useState(false);
  const [choDen, setChoDen] = useState<number | null>(null);
  const con = useDemNguoc(den);
  const cho = useDemNguoc(choDen);
  const khoaLai = async () => {
    setDang(true);
    try { await may.goi("khoa-lai", {}); }
    catch (e) { setDang(false); setLoi(e instanceof LoiApi ? `Chưa khoá được: ${e.message}` : "Chưa khoá được — thử lại nhé."); return; }   // máy chủ còn giữ «Ba Mẹ dùng» ⇒ đừng giả vờ đã khoá
    setDang(false);
    router.replace("/tre/chon-ten");
  };
  useEffect(() => { if (den && con === 0) router.replace("/tre/chon-ten"); }, [den, con]);

  const dangGui = useRef(false);
  /** «Đăng xuất máy» sau khi mã đúng: máy chủ bỏ «Ba Mẹ dùng» + phiên Con; lỗi ⇒ giữ màn, báo, cho bấm lại (không cần mã mới). */
  const dangXuat = async () => {
    try { await may.goi("dang-xuat", {}); }
    catch (e) { setChoRa(true); setLoi(e instanceof LoiApi ? `Chưa đăng xuất được: ${e.message}` : "Chưa đăng xuất được — kiểm tra mạng rồi bấm lại «Đăng xuất máy»."); return; }
    setChoRa(false);
    await ra({ daRoiMay: true });
  };
  const xacNhan = async (kieu: "mo" | "ra") => {
    if (dangGui.current) return;
    dangGui.current = true;
    setDang(true); setLoi(null);
    try {
      if (kieu === "ra" && choRa) { await dangXuat(); return; }
      const r = await may.goi<{ baMeDung?: { den: string }; phut?: number }>("ba-me-mo", { ma });
      setMa("");
      if (kieu === "ra") { await dangXuat(); return; }
      const d = r.baMeDung?.den ? Date.parse(r.baMeDung.den) : NaN;
      setDen(Number.isFinite(d) ? d : Date.now() + (r.phut ?? 15) * 60_000);
    } catch (e) {
      setMa("");
      if (e instanceof LoiApi && e.ma === "ma_tam_khoa") setChoDen(Date.now() + Number(e.them?.choGiay ?? 600) * 1000);
      setLoi(e instanceof LoiApi ? e.message : kieu === "ra" ? "Chưa đăng xuất được — thử lại nhé." : "Chưa mở được — thử lại nhé.");
    } finally { dangGui.current = false; setDang(false); }
  };

  if (den) {
    return (
      <ManD day={<><LoiD loi={loi} /><NutD chu="Khoá lại" ic="khoa" bam={khoaLai} dangChay={dang} /><ChuD co={13.5} mau={D.chu2} giua>Xong việc thì bấm «Khoá lại»</ChuD></>}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <VongD ti={1} so={mmss(con)} co={84} day={8} />
          <View style={{ flex: 1 }}>
            <TieuD chu="Ba Mẹ đang dùng" nho />
            <PillD chu="Không trừ giờ của con" loai="xanh" />
          </View>
        </View>
        <TheD style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14 }}>
          {APP_MO.map(([ic, t]) => (
            <View key={t} style={{ width: "25%", alignItems: "center", gap: 4 }}>
              <View style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: D.ic, alignItems: "center", justifyContent: "center", boxShadow: BONG_D.lom }}><Icon3D ten={ic} co={34} /></View>
              <ChuD kieu="rat" co={12} mau={D.chu2} dong={1}>{t}</ChuD>
            </View>
          ))}
        </TheD>
        <ChuD kieu="rat" co={15} mau={D.xanhD} giua>Máy mở hết cho Ba Mẹ</ChuD>
      </ManD>
    );
  }
  const thieuMa = ma.length < 6 || cho > 0;
  const nutRa = <NutD key="ra" chu="Đăng xuất máy" ic="thoat" loai={raTruoc ? "chinh" : "phu"} bam={() => xacNhan("ra")} dangChay={dang} tat={!choRa && thieuMa} />;
  const nutMo = <NutD key="mo" chu="Mở tạm cho Ba Mẹ" ic="khoa" loai={raTruoc ? "phu" : "chinh"} bam={() => xacNhan("mo")} dangChay={dang} tat={thieuMa || choRa} />;
  return (
    <ManD lui="/tre/chon-ten" tieu="Ba Mẹ nhập mã" day={<>{raTruoc ? [nutRa, nutMo] : [nutMo, nutRa]}</>}>
      <ChuD co={15} mau={D.chu2}>{raTruoc ? "Nhập mã rồi bấm «Đăng xuất máy»" : "Dùng khi cần mở máy gấp"}</ChuD>
      <TheD mong>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          <Icon3D ten="dt" co={28} />
          <ChuD kieu="rat" co={14.5} style={{ flex: 1 }}>{"Mở app AiiGrow của Ba Mẹ → Máy của con → «Mã mở máy»"}</ChuD>
        </View>
      </TheD>
      <View style={{ gap: 8 }}>
        <O6 gia={ma} loi={!!loi && !ma} />
        <ChuD kieu="rat" co={13.5} mau={D.chu2} giua>{cho > 0 ? `Sai nhiều lần — chờ ${mmss(cho)} rồi thử lại` : "Mã 6 số · đổi mỗi 5 phút"}</ChuD>
      </View>
      <LoiD loi={loi} />
      <BanPhim go={(k) => { if (ma.length < 6) setMa(ma + k); }}
        xoa={() => setMa((m) => m.slice(0, -1))} tat={dang || cho > 0} nho />
      <ChuD co={13} mau={D.chu2} giua>{"Đăng xuất máy: kết thúc phiên đang dùng, máy khoá lại.\nMở tạm: máy mở cho Ba Mẹ, không trừ giờ của con."}</ChuD>
    </ManD>
  );
}
