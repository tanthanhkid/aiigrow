// «Ba Mẹ nhập mã» + «Ba Mẹ đang dùng» (con-dt-khac 11–12, PIN 06/11 — L13/L19): Ba Mẹ mở app AiiGrow → «Mã mở máy» 6 số (đổi mỗi 5 phút,
// mang sẵn 15 / 30 / 60 phút) → gõ trên máy con ⇒ `POST /api/device/ba-me-mo {ma}` → máy mở hết cho Ba Mẹ, KHÔNG trừ giờ của con, tới `den`.
// «Khoá lại» (`khoa-lai`) hoặc hết giờ ⇒ máy về màn chọn tên. Mỗi mã một lượt (409 `ma_da_dung`); sai 5 lần ⇒ chờ 10 phút.
// #1079: hai thao tác rõ, không tự gửi khi gõ đủ 6 số — «Đăng xuất máy» (`POST /api/device/ba-me-dang-xuat {ma}`: máy chủ kiểm + dùng mã rồi
// đăng xuất trong CÙNG lời gọi — bỏ bé đang dùng, xoá phiên Con, không bật «Ba Mẹ dùng»; về chọn tên, mở lại app vẫn khoá) và «Mở tạm cho Ba Mẹ»
// (như cũ). Vào từ «Đăng xuất» (`?muc=dang-xuat`) ⇒ nút chính là Đăng xuất. Mã sai / huỷ (nút lùi) ⇒ không đổi gì.
// #1091: chỉ còn nút «Đăng xuất» — bỏ «Mở tạm cho Ba Mẹ» (mã không mở tạm theo 15 / 30 / 60 phút nữa). Màn «Ba Mẹ đang dùng» chỉ còn cho
// trạng thái máy chủ còn giữ từ trước (máy cũ mở bằng ba-me-mo), để Ba Mẹ «Khoá lại».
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
  const p = useLocalSearchParams<{ den?: string }>();
  const { ra } = useTre();
  const [den] = useState<number | null>(() => (p.den && Date.parse(p.den) > Date.now() ? Date.parse(p.den) : null));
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
  const dangXuat = async () => {
    if (dangGui.current) return;
    dangGui.current = true;
    setDang(true); setLoi(null);
    try {
      await may.goi("ba-me-dang-xuat", { ma });
      setMa("");
      await ra({ daRoiMay: true });      // máy chủ đã đăng xuất máy ⇒ chỉ xoá phiên Con trên máy + về chọn tên
    } catch (e) {
      setMa("");
      if (e instanceof LoiApi && e.ma === "ma_tam_khoa") setChoDen(Date.now() + Number(e.them?.choGiay ?? 600) * 1000);
      setLoi(e instanceof LoiApi ? e.message : "Chưa đăng xuất được — thử lại nhé.");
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
  return (
    <ManD lui="/tre/chon-ten" tieu="Ba Mẹ nhập mã" day={<NutD chu="Đăng xuất" ic="thoat" bam={dangXuat} dangChay={dang} tat={ma.length < 6 || cho > 0} />}>
      <ChuD co={15} mau={D.chu2}>Nhập mã rồi bấm «Đăng xuất»</ChuD>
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
      <BanPhim go={(k) => setMa((m) => (m.length < 6 ? m + k : m))}
        xoa={() => setMa((m) => m.slice(0, -1))} tat={dang || cho > 0} nho />
      <ChuD co={13} mau={D.chu2} giua>{"Mã đúng: kết thúc phiên đang dùng ngay. Mở lại app thì chọn người dùng để vào."}</ChuD>
    </ManD>
  );
}
