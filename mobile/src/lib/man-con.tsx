// Mảnh màn dùng chung của phía Con bản «Dịu» (nhiều màn con-dt-* lặp lại): Grow chào 3 quy tắc, chip «Bảo Anh ▾», thẻ sao = phút có vòng (15/11),
// thẻ sao vàng / âm (đang nợ), dòng chân màn khoá «AiiGrow · Bảo Anh · Ba Mẹ quản lý».
import { router } from "expo-router";
import { Platform, View } from "react-native";
import { IconNet, Rob, SaoV, type TenIcon } from "./ui";
import { ChipTen, ChuD, IcO, NutD, SaoD, TheD, TieuD, VongD } from "./ui-diu";
import { BONG_D, D } from "./diu";
import { coNutDoiNguoi, coTheDoiBe } from "./doi-be";
import { may } from "./api-tre";
import { useTre } from "./ui-tre";
import { hoaDau, soSao, soVN, tiVong, type SaoCon } from "./con-diu";
import { chuPhut } from "@/lib/chu-phut";

/** Grow chào (cdt-chao): «Chào con! Mình là Grow» + 3 dòng quy tắc bằng icon (15/11: 1 sao = 1 phút chơi). */
export function RobChao({ ten }: { ten?: string }) {
  const dong: [TenIcon, string, string][] = [
    ["sao", "Làm nhiệm vụ", "Được sao"], ["dongho", "1 sao = 1 phút chơi", "Có sao là chơi, để dành đổi quà"], ["tin", "Muốn thêm?", "Xin Ba Mẹ"],
  ];
  return (
    <View style={{ alignItems: "center", gap: 10 }}>
      <Rob ten="xong" co={170} />
      <TieuD chu={ten ? `Chào ${ten}! Mình là Grow` : "Chào con! Mình là Grow"} giua />
      <ChuD co={15} mau={D.chu2} giua>Mình giữ sao và phút chơi cùng con.</ChuD>
      <TheD style={{ alignSelf: "stretch", gap: 12 }}>
        {dong.map(([ic, a, b]) => (
          <View key={a} style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <IcO ic={ic} co={44} />
            <View style={{ flex: 1 }}>
              <ChuD kieu="rat" co={16}>{a}</ChuD>
              <ChuD co={14} mau={D.chu2}>{b}</ChuD>
            </View>
          </View>
        ))}
      </TheD>
    </View>
  );
}

/** Chip «Bảo Anh ▾» của bé đang đăng nhập: «Đổi bé» / «Đăng xuất» đều đưa máy về màn chọn tên (máy khoá); iPhone / iPad chỉ «Đăng xuất» (#1173). */
export function ChipBe() {
  const { ten, iAvt, ra } = useTre();
  if (!ten) return null;
  // #824: chỉ máy dùng chung đã ghép (có token thiết bị) mới có màn chọn tên để về; khung Kid do agent mở thì không hiện nút vô tác dụng
  // #1173: iPhone / iPad chỉ một bé ⇒ không truyền `doiBe`, tấm chỉ còn «Đăng xuất»
  if (!coTheDoiBe(may.co(), Platform.OS === "web")) return <ChipTen ten={ten} i={iAvt} />;
  return <ChipTen ten={ten} i={iAvt} doiBe={coNutDoiNguoi(Platform.OS) ? () => ra() : undefined} dangXuat={() => ra()} />;
}

/** Đầu màn Hôm nay: «Chào Bảo Anh!» + «Thứ Năm · 19:30» + chip tên. */
export function ChaoDau({ ten, phu }: { ten: string; phu: string }) {
  return (
    <View style={{ gap: 6 }}>
      <TieuD chu={`Chào ${ten}!`} />
      <ChuD kieu="rat" co={14} mau={D.chu2}>{phu}</ChuD>
      <ChipBe />
    </View>
  );
}

/** Màu đang nợ — theo Ba Mẹ «Ánh kim» (#386 bỏ nền đào; ví Ba Mẹ: thẻ kem ánh vàng #F1E2BF chữ đất nung #983e04 5,4:1; viên nhỏ #492: chữ #A2412C
 *  trên chip kem lõm, không sao). #1078: máy Con cũng vậy — thẻ nợ dùng `TheD vang`, chỉ chữ đổi màu. */
export const NO = { chu: "#983e04", vienChu: "#A2412C" };

/** Viên sao nhỏ: dương ⇒ vàng «⭐ 30 sao», âm ⇒ chip kem lõm chữ đỏ gạch «−20 sao» (như Ba Mẹ #492, không sao). */
export function VienSao({ sao, chu }: { sao: number; chu?: string }) {
  if (sao >= 0) return <SaoD chu={chu ?? soSao(sao)} />;
  return (
    <View accessibilityLabel={chu ?? soSao(sao)} style={{ flexDirection: "row", alignItems: "center", height: 32, paddingHorizontal: 12, borderRadius: 16,
      backgroundColor: D.nen, boxShadow: BONG_D.lom }}>
      <ChuD kieu="den" co={14} mau={NO.vienChu} so>{chu ?? soSao(sao)}</ChuD>
    </View>
  );
}

/** Thẻ sao = phút (cdt-nha-chinh 15/11): vòng «18 sao» + «Còn 18 sao = 18 phút chơi» + «Hôm nay chơi 42 phút» + nút «Xin Ba Mẹ cho vay sao»
 *  + nút phụ `nut2` ngay dưới («Xin thêm app / web», #422 con-dt-xin 08-them-us1kc173). */
export function ThePhut({ s, bam, nut, nut2 }: { s: SaoCon; bam?: () => void; nut?: { chu: string; bam: () => void }; nut2?: { chu: string; bam: () => void } }) {
  return (
    <TheD bam={bam} nhanDoc={`${hoaDau(s.so.cau.con)}. Hôm nay chơi ${chuPhut(s.daChoi)}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <VongD ti={tiVong(s)} so={soVN(s.sao)} don="sao" co={104} day={11} />
        <View style={{ flex: 1, gap: 4 }}>
          <ChuD kieu="den" co={20}>{s.hetSao ? "Hết sao rồi" : hoaDau(s.so.cau.con)}</ChuD>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <IconNet ten="dongho" co={18} mau={D.chu2} />
            <ChuD kieu="rat" co={13.5} mau={D.chu2}>{`Hôm nay chơi ${chuPhut(s.daChoi)}`}</ChuD>
          </View>
        </View>
      </View>
      {nut ? <NutD chu={nut.chu} ic="tin" bam={nut.bam} nho /> : null}
      {nut2 ? <NutD chu={nut2.chu} ic="cong" loai="phu" bam={nut2.bam} nho /> : null}
    </TheD>
  );
}

/** Thẻ sao (cdt-nha-chinh / Ví quà): «Sao của con · (đồng hồ cát) chờ duyệt +10» + «18 sao» to; hết sao mà còn nợ ⇒ màu cảnh báo + «Đang nợ Ba Mẹ 20 sao». Thẻ màu DUY NHẤT của màn. */
export function TheSao({ sao, no = 0, het = sao <= 0, choThem, nut, nhan = "Sao của con" }: { sao: number; no?: number; het?: boolean; choThem?: number; nut?: { chu: string; bam: () => void; ic?: TenIcon; du?: boolean }; nhan?: string }) {
  const am = no > 0 && het;
  const mau = am ? NO.chu : D.saoInk;
  return (
    <TheD vang nhanDoc={`${nhan}: ${soSao(sao)}${no > 0 ? `. Đang nợ Ba Mẹ ${no} sao` : ""}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <SaoV co={56} />
        <View style={{ flex: 1 }}>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 4 }}>
            <ChuD kieu="rat" co={13.5} mau={mau}>{`${nhan}${choThem ? " ·" : ""}`}</ChuD>
            {choThem ? <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}><IconNet ten="dong_ho_cat" co={14} mau={mau} /><ChuD kieu="rat" co={13.5} mau={mau}>{`chờ duyệt +${choThem}`}</ChuD></View> : null}
          </View>
          <ChuD kieu="den" co={36} mau={mau} so>{soSao(sao)}</ChuD>
        </View>
      </View>
      {no > 0 ? <ChuD kieu="rat" co={13.5} mau={NO.chu}>{`Đang nợ Ba Mẹ ${soVN(no)} sao · sao nhiệm vụ trả nợ trước`}</ChuD> : null}
      {nut ? <NutD chu={nut.chu} ic={nut.ic ?? "dongho"} bam={nut.bam} nho du={nut.du} /> : null}
    </TheD>
  );
}

/** Chân màn khoá / chặn: «AiiGrow · Bảo Anh · Ba Mẹ quản lý». */
export const ChanMan = ({ chu }: { chu: string }) => <ChuD kieu="rat" co={12.5} mau={D.chu3} giua>{chu}</ChuD>;

/** Đi tới đâu khi chạm thẻ sao = phút: hết sao ⇒ «Hết sao rồi», còn ⇒ «Đang chơi». */
export const diGio = (hetSao: boolean) => router.push(hetSao ? "/tre/het-phien" : "/tre/gio");
