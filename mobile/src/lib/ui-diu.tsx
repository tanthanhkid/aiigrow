// Bộ thành phần phía Con trên điện thoại (bố cục bản «Dịu» L16, 06/11 `docs/thiet-ke-chot/con-dt-*`, kit-diu.css; chất liệu phong cách E «Ánh kim»
// 18/11 #396 #397 — kem neumorphism, thẻ nổi bóng đôi, ô lõm, nút vàng kim chữ navy, tiêu đề Be Vietnam Pro ExtraBold). Token ở diu.ts — không dùng token Clay của Ba Mẹ. Mỗi thành phần chép đúng một lớp của kit: .tl/.phu (chữ), .b (nút 52), .the (thẻ),
// .ic3 (ô icon tròn 46, icon nét navy — #442/#1078), .vong (vòng giờ), .phim/.cham4 (bàn phím PIN), .pill/.hh2 (nhãn), thanh tab 5 mục, tấm trượt «Đổi bé / Đăng xuất».
import React, { useEffect, useState, type ReactNode } from "react";
import { ActivityIndicator, Modal, Platform, Pressable, ScrollView, Text, useWindowDimensions, View, type StyleProp, type TextStyle, type ViewStyle } from "react-native";
import { router } from "expo-router";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, { Circle } from "react-native-svg";
import { Icon, IconNet, Rob, SaoV, type LinhVat, type TenIcon } from "./ui";
import { BONG_D, D, FD, KT, MEN_D } from "./diu";
import { useTre } from "./ui-tre";
import { chuAvt } from "./con-diu";
import { TRE_DONG_TAM_MS } from "./doi-be";

// ---------------------------------------------------------------- chữ

type KieuD = "dam" | "rat" | "den";
/** Chữ: `dam` Be Vietnam Pro 400 (thân), `rat` Be Vietnam Pro 700 (dòng tiêu, nút), `den` Be Vietnam Pro ExtraBold (tiêu đề màn, số to — #417). */
export function ChuD({ children, kieu = "dam", co = 15, mau = D.chu, dong, giua, style, so }: {
  children: ReactNode; kieu?: KieuD; co?: number; mau?: string; dong?: number; giua?: boolean; style?: StyleProp<TextStyle>; so?: boolean;
}) {
  return (
    <Text numberOfLines={dong} style={[{ fontFamily: FD[kieu], fontSize: co, lineHeight: Math.round(co * (co >= 24 ? 1.2 : 1.35)), color: mau },
      giua && { textAlign: "center" }, so && { fontVariant: ["tabular-nums"] }, style]}>{children}</Text>
  );
}
/** Tiêu đề màn (.tl 26, `nho` 22 — Be Vietnam Pro ExtraBold). */
export const TieuD = ({ chu, nho, giua, mau }: { chu: string; nho?: boolean; giua?: boolean; mau?: string }) => (
  <ChuD kieu="den" co={nho ? 22 : 26} giua={giua} mau={mau} style={{ letterSpacing: -0.3 }}>{chu}</ChuD>
);
/** Dòng phụ (.phu 15, chu2). */
export const PhuD = ({ chu, giua, mau = D.chu2, co = 15 }: { chu: string; giua?: boolean; mau?: string; co?: number }) => <ChuD co={co} mau={mau} giua={giua}>{chu}</ChuD>;

// ---------------------------------------------------------------- nút

/** `do`: việc không làm lại được (Gỡ máy, #1183) — nền đỏ chữ trắng. */
export type LoaiNutD = "chinh" | "phu" | "chu" | "vang" | "do";
/** Nút (.b): `chinh` vàng kim chữ navy cao 52, nổi bóng đôi · `phu` kem lõm · `chu` liên kết chữ (≥ 44) · `vang` (sao) = vàng kim. Tắt = nền đặc kem sẫm chữ nâu.
 *  `du` (#1429): chữ hiện đủ, không «…» — màn < 360 thì lề, khoảng icon (nút `nho`: cả cỡ chữ) gọn lại; vẫn thiếu chỗ (cỡ chữ hệ thống lớn) thì xuống dòng, nút cao theo chữ. */
export function NutD({ chu, bam, loai = "chinh", ic, dangChay, tat, nho, du, nhanDoc, style }: {
  chu: string; bam?: () => void; loai?: LoaiNutD; ic?: TenIcon; dangChay?: boolean; tat?: boolean; nho?: boolean; du?: boolean; nhanDoc?: string; style?: StyleProp<ViewStyle>;
}) {
  const hep = useWindowDimensions().width < 360;
  const gon = !!du && hep;
  const cao = nho ? KT.nutNho : KT.nut;
  const khoa = tat || dangChay || !bam;
  if (loai === "chu") {
    return (
      <Pressable onPress={bam} disabled={khoa} accessibilityRole="button" accessibilityLabel={nhanDoc ?? chu} hitSlop={6}
        style={[{ minHeight: 44, alignItems: "center", justifyContent: "center", paddingHorizontal: 8 }, style]}>
        <ChuD kieu="rat" co={15} mau={tat ? D.chu3 : D.chu2} giua>{chu}</ChuD>
      </Pressable>
    );
  }
  const kim = (loai === "chinh" || loai === "vang") && !tat;
  const doNut = loai === "do" && !tat;
  const nen = tat ? D.tat : kim ? D.sao : doNut ? D.loi : D.lom;
  const mauChu = tat ? D.chu3 : doNut ? D.sang : D.chu;
  return (
    <Pressable onPress={bam} disabled={khoa} accessibilityRole="button" accessibilityLabel={nhanDoc ?? chu} accessibilityState={{ disabled: !!tat, busy: !!dangChay }}
      style={({ pressed }) => [{ ...(du ? { minHeight: cao, paddingVertical: 6 } : { height: cao }), borderRadius: cao / 2, backgroundColor: nen, flexDirection: "row",
        alignItems: "center", justifyContent: "center", gap: gon ? 6 : 10, paddingHorizontal: gon ? 8 : 16, alignSelf: "stretch",
        backgroundImage: kim ? MEN_D.kim : undefined, boxShadow: (kim || doNut) && !pressed ? BONG_D.nut : BONG_D.lom,
        opacity: pressed ? 0.92 : 1, transform: [{ scale: pressed && !khoa ? 0.98 : 1 }] }, style]}>
      {dangChay ? <ActivityIndicator color={mauChu} /> : ic ? <IconNet ten={ic} co={22} mau={mauChu} /> : null}
      <ChuD kieu="rat" co={nho ? (gon ? 14 : 15.5) : 17} mau={mauChu} dong={du ? undefined : 1} giua={du} style={du ? { flexShrink: 1 } : undefined}>{chu}</ChuD>
    </Pressable>
  );
}

/** Nút tròn lùi (.lui 46). */
export function NutLui({ ve, bam }: { ve?: string; bam?: () => void }) {
  const lui = bam ?? (() => (ve ? router.replace(ve as never) : router.canGoBack() ? router.back() : router.replace("/tre/nha")));
  return (
    <Pressable onPress={lui} accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={6}
      style={{ width: 46, height: 46, borderRadius: 23, backgroundColor: D.the, alignItems: "center", justifyContent: "center", boxShadow: BONG_D.phim }}>
      <Icon ten="trai" co={20} mau={D.chu} />
    </Pressable>
  );
}

// ---------------------------------------------------------------- thẻ, ô icon, nhãn

/** Thẻ (.the): kem cùng màu nền, bo 24, nổi bằng bóng đôi. `vang` = thẻ kem ánh vàng viền vàng mảnh (sao) · `xanh` = thẻ nhấn kem sẫm lõm · `lom` = ô nhập lõm. */
export function TheD({ children, vang, xanh, lom, mong, bam, style, nhanDoc }: {
  children: ReactNode; vang?: boolean; xanh?: boolean; lom?: boolean; mong?: boolean; bam?: () => void; style?: StyleProp<ViewStyle>; nhanDoc?: string;
}) {
  // bỏ viền 1px của bản Dịu (trừ thẻ vàng) ⇒ lề trong +1 để chữ giữ đúng chỗ cũ (cổng LE-THE ≥ 12)
  const bu = vang ? 0 : 1;
  const st: StyleProp<ViewStyle> = [{ padding: (mong ? 12 : 16) + bu, paddingHorizontal: (mong ? 14 : 16) + bu, borderRadius: KT.bo, borderWidth: vang ? 1 : 0, gap: 10,
    backgroundColor: vang ? D.vang : xanh ? D.xanhN : lom ? D.lom : D.the, borderColor: vang ? D.vangVien : "transparent",
    boxShadow: xanh || lom ? BONG_D.lom : BONG_D.the }, style];
  if (!bam) return <View style={st} accessibilityLabel={nhanDoc}>{children}</View>;
  return (
    <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={nhanDoc} style={({ pressed }) => [st, pressed && { opacity: 0.9 }]}>{children}</Pressable>
  );
}

/** Ô icon (.ic3 «Ánh kim» #442): tròn kem phẳng, icon nét navy ≈ ½ cạnh ô (46 → 23); ô to (.vua/.to ≥ 72) nổi bóng đôi.
 *  `nen` khác kem (vd navy giờ ngủ) ⇒ không bóng, icon kem sáng. */
export const IcO = ({ ic, co = 46, nen = D.ic }: { ic: TenIcon; co?: number; nen?: string }) => {
  const kem = nen === D.ic || nen === D.the || nen === D.nen;
  return (
    <View style={{ width: co, height: co, borderRadius: co / 2, backgroundColor: kem ? D.the : nen, alignItems: "center", justifyContent: "center",
      boxShadow: kem && co >= 72 ? BONG_D.phim : undefined }}>
      <IconNet ten={ic} co={Math.round(co * 0.5)} mau={kem ? D.chu : D.demChu} />
    </View>
  );
};

/** Dòng thẻ: ô icon + tiêu đề 17/800 + dòng phụ 14 + phần phải. `du`: phần chứa tên nhiệm vụ ⇒ hiện đủ, thẻ cao theo chữ (#1420). */
export function DongD({ ic, tieu, phu, phai, bam, nhan, mo, du }: {
  ic?: TenIcon; tieu: string; phu?: string; phai?: ReactNode; bam?: () => void; nhan?: ReactNode; mo?: boolean; du?: "tieu" | "phu";
}) {
  return (
    <TheD bam={bam} mong nhanDoc={phu ? `${tieu}. ${phu}` : tieu}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, opacity: mo ? 0.6 : 1 }}>
        {ic ? <IcO ic={ic} co={46} /> : null}
        <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
          <ChuD kieu="rat" co={17} dong={du === "tieu" ? undefined : 1}>{tieu}</ChuD>
          {phu ? <ChuD co={14} mau={D.chu2} dong={du === "phu" ? undefined : 2}>{phu}</ChuD> : null}
          {nhan ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 }}>{nhan}</View> : null}
        </View>
        {phai}
        {bam && !phai ? <Icon ten="phai" co={18} mau={D.chu3} /> : null}
      </View>
    </TheD>
  );
}

export type LoaiPill = "xam" | "xanh" | "cho" | "vang" | "loi";
/** Nhãn nhỏ (.pill / .hh2): `cho` = ⏳ chờ (kem sẫm chữ nâu), `xanh` = xong (kem sẫm chữ navy), `vang` = sao (kem ánh vàng). */
export function PillD({ chu, loai = "xam", ic }: { chu: string; loai?: LoaiPill; ic?: TenIcon }) {
  const [nen, mau] = loai === "cho" ? [D.xamNhat, D.cho] : loai === "xanh" ? [D.xanhN, D.xanhD] : loai === "vang" ? [D.vang, D.saoInk]
    : loai === "loi" ? [D.loiN, D.loi] : [D.xamNhat, D.chu2];
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 28, paddingHorizontal: 10, borderRadius: 14, backgroundColor: nen, alignSelf: "flex-start" }}>
      {ic ? <IconNet ten={ic} co={15} mau={mau} /> : null}
      <ChuD kieu="den" co={13} mau={mau} dong={1}>{chu}</ChuD>
    </View>
  );
}

/** Viên sao «★ +10» / «★ 50»: vàng kim chữ navy (vàng chỉ cho sao); `mo` = kem lõm. */
export const SaoD = ({ chu, mo }: { chu: string; mo?: boolean }) => (
  <View accessibilityLabel={`${chu} sao`} style={{ flexDirection: "row", alignItems: "center", gap: 4, height: 32, paddingLeft: 6, paddingRight: 10, borderRadius: 16,
    backgroundColor: mo ? D.xamNhat : D.sao, backgroundImage: mo ? undefined : MEN_D.kim, boxShadow: mo ? BONG_D.lom : BONG_D.nut }}>
    <SaoV co={18} />
    <ChuD kieu="den" co={14} mau={mo ? D.chu2 : D.saoInk} so>{chu}</ChuD>
  </View>
);

/** Chip tròn nhẹ (.pill 32): «Giờ học 17:00–18:00», «Ngủ 21:30». */
export const ChipD = ({ chu, ic, bam }: { chu: string; ic?: TenIcon; bam?: () => void }) => {
  const nd = (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 34, paddingHorizontal: 14, borderRadius: 17, backgroundColor: D.xamNhat, boxShadow: BONG_D.lom }}>
      {ic ? <IconNet ten={ic} co={18} mau={D.chu2} /> : null}
      <ChuD kieu="rat" co={13.5} mau={D.chu2} dong={1}>{chu}</ChuD>
    </View>
  );
  return bam ? <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={chu} style={{ minHeight: 44, justifyContent: "center" }}>{nd}</Pressable> : nd;
};

// ---------------------------------------------------------------- avatar, chip tên «Bảo Anh ▾»

/** Avatar chữ cái đầu (.av) «Ánh kim» — như `Avt` Ba Mẹ (#400) / Mac / Android: MỌI bé nền navy, chữ cái Be Vietnam Pro ExtraBold vàng (11,4:1), vòng vàng mảnh #D9AE57
 *  (`chon` = vòng dày hơn), nổi bóng đôi. `i` giữ trong chữ ký cho chỗ gọi cũ (không còn đổi màu theo bé). */
export const AvtD = ({ ten, co = 96, chu, chon }: { ten: string; i?: number; co?: number; chu?: string; chon?: boolean }) => (
  <View style={{ width: co, height: co, borderRadius: co / 2, backgroundColor: D.dem, alignItems: "center", justifyContent: "center",
    borderWidth: chon ? (co >= 60 ? 4 : 2.5) : (co >= 60 ? 2 : 1.5), borderColor: D.vangVien, boxShadow: co >= 60 ? BONG_D.dem : BONG_D.phim }}>
    <Text style={{ fontFamily: FD.den, fontSize: co * 0.46, color: D.sao, lineHeight: co * 0.6 }}>{chu ?? chuAvt(ten)}</Text>
  </View>
);

/** Chip «Bảo Anh ▾» dưới lời chào: chạm mở tấm «Đổi người / Đăng xuất» (PIN 06/11 — them-j424uyis; #267 «Đổi người»).
 *  Không có `doiBe` (iPhone / iPad một bé, #1173) ⇒ tấm chỉ «Đăng xuất». */
export function ChipTen({ ten, i = 0, doiBe, dangXuat }: { ten: string; i?: number; doiBe?: () => void | Promise<void>; dangXuat?: () => void | Promise<void> }) {
  const [mo, setMo] = useState(false);
  // #824: đóng tấm trượt xong mới chuyển màn (chuyển ngay khi Modal đang đóng ⇒ iOS bỏ lệnh điều hướng, bấm như không có gì)
  const hen = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (hen.current) clearTimeout(hen.current); }, []);
  const sauKhiDong = (fn: () => void | Promise<void>) => { setMo(false); if (hen.current) clearTimeout(hen.current); hen.current = setTimeout(() => { hen.current = null; void fn(); }, TRE_DONG_TAM_MS); };
  // không có đường về màn chọn tên (khung Kid do agent mở) ⇒ chỉ hiện tên, không có nút vô tác dụng
  if (!dangXuat) {
    return (
      <View accessibilityLabel={ten} style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingLeft: 4, paddingRight: 12, borderRadius: 20,
        backgroundColor: D.the, boxShadow: BONG_D.phim }}>
        <AvtD ten={ten} i={i} co={32} chon />
        <ChuD kieu="rat" co={15}>{ten}</ChuD>
      </View>
    );
  }
  return (
    <>
      <Pressable onPress={() => setMo(true)} accessibilityRole="button" accessibilityLabel={doiBe ? `${ten} — đổi người hoặc đăng xuất` : `${ten} — đăng xuất`}
        style={{ alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 8, height: 40, paddingLeft: 4, paddingRight: 12, borderRadius: 20,
          backgroundColor: D.the, boxShadow: BONG_D.phim }}>
        <AvtD ten={ten} i={i} co={32} chon />
        <ChuD kieu="rat" co={15}>{ten}</ChuD>
        <IconNet ten="xuong" co={16} mau={D.chu2} />
      </Pressable>
      <TamTruot mo={mo} dong={() => setMo(false)} nhan={doiBe ? "Đổi người hoặc đăng xuất" : "Đăng xuất"}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <AvtD ten={ten} i={i} co={52} chon />
          <View style={{ flex: 1 }}>
            <ChuD kieu="den" co={18}>{ten}</ChuD>
            <ChuD co={14} mau={D.chu2}>Đang dùng máy này</ChuD>
          </View>
        </View>
        {doiBe ? <NutD chu="Đổi người" loai="phu" ic="nguoi" bam={() => sauKhiDong(doiBe)} /> : null}
        <NutD chu="Đăng xuất" ic="thoat" bam={() => sauKhiDong(dangXuat)} />
        <ChuD co={13.5} mau={D.chu2} giua>{doiBe ? `Đổi người hay đăng xuất đều dừng tính phút của ${ten}.\nVào lại bằng tên + PIN.` : `Đăng xuất sẽ dừng tính phút của ${ten}.\nVào lại bằng tên + PIN.`}</ChuD>
        <NutD chu="Ở lại" loai="chu" bam={() => setMo(false)} />
      </TamTruot>
    </>
  );
}

/** Tấm trượt từ đáy (nền mờ navy, tấm kem bo 28 trên, tay nắm lõm). */
export function TamTruot({ mo, dong, nhan, children }: { mo: boolean; dong: () => void; nhan: string; children: ReactNode }) {
  const ins = useSafeAreaInsets();
  return (
    <Modal visible={mo} transparent animationType="slide" onRequestClose={dong} accessibilityViewIsModal>
      <Pressable onPress={dong} accessibilityLabel="Đóng" style={{ flex: 1, backgroundColor: "rgba(10,22,41,0.38)" }} />
      <View accessibilityLabel={nhan} style={{ ...(Platform.OS === "web" ? { width: "100%", maxWidth: 430, alignSelf: "center" } : null), backgroundColor: D.the, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingHorizontal: KT.le, paddingTop: 10,
        paddingBottom: Math.max(ins.bottom, 16), gap: 12, boxShadow: BONG_D.noi }}>
        <View style={{ alignSelf: "center", width: 40, height: 5, borderRadius: 3, backgroundColor: D.vien2, marginBottom: 4, boxShadow: BONG_D.lom }} />
        {children}
      </View>
    </Modal>
  );
}

// ---------------------------------------------------------------- vòng giờ, thanh tiến độ

/** Vòng giờ (.vong): rãnh kem sẫm + cung đồng kim, số Be Vietnam Pro ExtraBold to ở giữa («18» / «phút»). `toi` = nền navy. */
export function VongD({ ti, so, don, co = 112, day = 12, toi }: { ti: number; so: string; don?: string; co?: number; day?: number; toi?: boolean }) {
  const r = co / 2 - day / 2, c = co / 2, cv = 2 * Math.PI * r, t = Math.min(1, Math.max(0, ti || 0));
  return (
    <View style={{ width: co, height: co, alignItems: "center", justifyContent: "center" }} accessibilityRole="progressbar"
      accessibilityLabel={`${so} ${don ?? ""}`.trim()} accessibilityValue={{ min: 0, max: 100, now: Math.round(t * 100) }}>
      <Svg width={co} height={co} style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={c} cy={c} r={r} stroke={toi ? D.demThe : D.ranh} strokeWidth={day} fill="none" />
        {t > 0 ? <Circle cx={c} cy={c} r={r} stroke={toi ? D.sao : D.kimDam} strokeWidth={day} fill="none" strokeDasharray={`${cv * t} ${cv}`} strokeLinecap="round" /> : null}
      </Svg>
      <Text style={{ fontFamily: FD.den, fontSize: co * 0.34, lineHeight: co * 0.38, color: toi ? D.demChu : D.chu, fontVariant: ["tabular-nums"] }}>{so}</Text>
      {don ? <ChuD kieu="rat" co={Math.max(12, co * 0.12)} mau={toi ? D.demChu2 : D.chu2}>{don}</ChuD> : null}
    </View>
  );
}

/** Thanh tiến độ đồng kim (rãnh kem lõm). */
export const ThanhD = ({ ti, mau = D.kimDam }: { ti: number; mau?: string }) => (
  <View style={{ height: 8, borderRadius: 4, backgroundColor: D.ranh, overflow: "hidden", boxShadow: "inset 1px 1px 2px rgba(120,98,70,0.28)" }} accessibilityRole="progressbar"
    accessibilityValue={{ min: 0, max: 100, now: Math.round(Math.min(1, Math.max(0, ti)) * 100) }}>
    <View style={{ width: `${Math.round(Math.min(1, Math.max(0, ti)) * 100)}%`, height: 8, borderRadius: 4, backgroundColor: mau }} />
  </View>
);

// ---------------------------------------------------------------- PIN, mã 6 số, bàn phím số

/** Bốn chấm PIN (.cham4): chấm đã gõ tô navy; `loi` = đỏ gạch. */
export const Cham4 = ({ n, tong = 4, loi }: { n: number; tong?: number; loi?: boolean }) => (
  <View style={{ flexDirection: "row", gap: 20, justifyContent: "center" }} accessibilityLabel={`Đã nhập ${n} trên ${tong} số`}>
    {Array.from({ length: tong }, (_, k) => (
      <View key={k} style={{ width: 20, height: 20, borderRadius: 10, borderWidth: 2.5, borderColor: loi ? D.loi : k < n ? D.xanh : D.vien2,
        backgroundColor: k < n ? (loi ? D.loi : D.xanh) : "transparent" }} />
    ))}
  </View>
);

/** Ô mã 6 số (nhập mã ghép / mã Ba Mẹ): số gõ hiện rõ (mã đọc từ máy Ba Mẹ, không bí mật). */
export const O6 = ({ gia, loi, so = 6 }: { gia: string; loi?: boolean; so?: number }) => (
  <View style={{ flexDirection: "row", gap: 8, justifyContent: "center" }} accessibilityLabel={`Mã đã gõ: ${gia.split("").join(" ") || "trống"}`}>
    {Array.from({ length: so }, (_, k) => (
      <View key={k} style={{ width: 46, height: 58, borderRadius: 14, backgroundColor: loi ? D.loiN : D.lom, borderWidth: k === Math.min(gia.length, so - 1) && !loi ? 2 : loi ? 1.5 : 0,
        borderColor: loi ? D.loi : k === Math.min(gia.length, so - 1) ? D.xanh : "transparent", alignItems: "center", justifyContent: "center", boxShadow: BONG_D.lom }}>
        <Text style={{ fontFamily: FD.den, fontSize: 28, color: loi ? D.loi : D.chu }}>{gia[k] ?? ""}</Text>
      </View>
    ))}
  </View>
);

/** Bàn phím số to (.phim 3×4, phím tròn 74): `go(so)` mỗi số, `xoa()` lùi một số. `nho` = phím 64 cho màn thấp. */
export function BanPhim({ go, xoa, tat, nho }: { go: (k: string) => void; xoa: () => void; tat?: boolean; nho?: boolean }) {
  const co = nho ? 64 : 74;
  const phim = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "x"];
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", width: co * 3 + 28 * 2, columnGap: 28, rowGap: nho ? 10 : 12, alignSelf: "center", opacity: tat ? 0.45 : 1 }}>
      {phim.map((k, i) => !k ? <View key={i} style={{ width: co, height: co }} /> : (
        <Pressable key={i} disabled={tat} onPress={() => (k === "x" ? xoa() : go(k))} accessibilityRole="keyboardkey" accessibilityLabel={k === "x" ? "Xoá một số" : k}
          style={({ pressed }) => [{ width: co, height: co, borderRadius: co / 2, alignItems: "center", justifyContent: "center" },
            k !== "x" && { backgroundColor: pressed ? D.xanhN : D.the, boxShadow: pressed ? BONG_D.lom : BONG_D.phim }]}>
          {k === "x" ? <IconNet ten="xoa_lui" co={30} mau={D.chu2} />
            : <Text style={{ fontFamily: FD.rat, fontSize: nho ? 26 : 30, color: D.chu }}>{k}</Text>}
        </Pressable>
      ))}
    </View>
  );
}

/** Bước đánh số (1 · 2 · 3) của màn hướng dẫn: số Be Vietnam Pro ExtraBold trong viên kem lõm + tiêu + phụ. */
export const BuocD = ({ n, tieu, phu, cuoi }: { n: number; tieu: string; phu?: string; cuoi?: boolean }) => (
  <View style={{ flexDirection: "row", gap: 12, alignItems: "flex-start", paddingBottom: cuoi ? 0 : 4 }}>
    <View style={{ width: 30, height: 30, borderRadius: 15, backgroundColor: D.xanhN, alignItems: "center", justifyContent: "center", boxShadow: BONG_D.lom }}>
      <ChuD kieu="den" co={15} mau={D.xanhD}>{String(n)}</ChuD>
    </View>
    <View style={{ flex: 1, gap: 1, paddingTop: 3 }}>
      <ChuD kieu="rat" co={16}>{tieu}</ChuD>
      {phu ? <ChuD co={14} mau={D.chu2}>{phu}</ChuD> : null}
    </View>
  </View>
);

/** Chọn MỘT trong vài chip lớn (10 sao · 20 sao · 30 sao / 15 · 30 · 60 phút): chọn = vàng kim nổi, chưa chọn = kem lõm (như agent Android E).
 *  `kieu="dem"` (#1402, màn cấp quyền khi ghép iPhone): chọn = nền navy `D.dem` chữ vàng `D.sao` — màn đã có nút chính vàng thì ô chọn không vàng nữa. */
export function ChonD<T extends string | number>({ ds, gia, doi, nhan, kieu = "kim" }: { ds: { gia: T; chu: string; tat?: boolean }[]; gia: T | null; doi: (v: T) => void; nhan: string; kieu?: "kim" | "dem" }) {
  return (
    <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }} accessibilityRole="radiogroup" accessibilityLabel={nhan}>
      {ds.map((x) => {
        const c = x.gia === gia;
        const dem = kieu === "dem" && c && !x.tat;
        return (
          <Pressable key={String(x.gia)} onPress={() => doi(x.gia)} disabled={x.tat} accessibilityRole="radio" accessibilityState={{ checked: c, disabled: !!x.tat }} aria-checked={c}
            style={{ flexGrow: 1, flexBasis: 0, minWidth: 84, height: 52, borderRadius: 18, alignItems: "center", justifyContent: "center",
              backgroundColor: x.tat ? D.tat : dem ? D.dem : c ? D.sao : D.lom, backgroundImage: dem ? undefined : c && !x.tat ? MEN_D.kim : undefined,
              boxShadow: dem ? undefined : c && !x.tat ? BONG_D.nut : BONG_D.lom }}>
            <ChuD kieu="den" co={16} mau={x.tat ? D.chu3 : dem ? D.sao : D.chu}>{x.chu}</ChuD>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------- khung màn + thanh tab

export type TabD = "nha" | "nhiem-vu" | "ke-hoach" | "vi-qua" | "tin";
const MUC_TAB: { ma: TabD; ic: TenIcon; chu: string }[] = [
  { ma: "nha", ic: "nha", chu: "Hôm nay" }, { ma: "nhiem-vu", ic: "sao", chu: "Nhiệm vụ" }, { ma: "ke-hoach", ic: "lich", chu: "Kế hoạch" },
  { ma: "vi-qua", ic: "qua", chu: "Sao & quà" }, { ma: "tin", ic: "tin", chu: "Tin nhắn" },
];

/** Thanh tab 5 mục (Hôm nay · Nhiệm vụ · Kế hoạch · Sao & quà · Tin nhắn): thanh kem nổi bóng đôi, mục đang chọn viên kem sẫm lõm chữ navy đậm (như tab Ba Mẹ E).
 *  #1462: máy hẹp thì lề thanh + cỡ chữ gọn lại; chữ hệ thống phóng to thì nhãn chỉ lớn thêm 10 % rồi tự co cho vừa ô — không cắt «…». */
export function ThanhTabD({ dang, soTin: so }: { dang: TabD; soTin?: number }) {
  const ins = useSafeAreaInsets();
  const { soTin: soCtx } = useTre();
  const soTin = so ?? soCtx;
  const hep = useWindowDimensions().width < 380;
  return (
    <View style={{ paddingHorizontal: hep ? 8 : 12, paddingTop: 6, paddingBottom: Math.max(ins.bottom - 4, 10), backgroundColor: D.nen }}>
      <View accessibilityRole="tablist" style={{ flexDirection: "row", backgroundColor: D.the, borderRadius: 26, padding: hep ? 4 : 6, gap: 2, boxShadow: BONG_D.noi }}>
        {MUC_TAB.map((m) => {
          const d = m.ma === dang;
          return (
            <Pressable key={m.ma} onPress={() => (d ? null : router.replace(`/tre/${m.ma}` as never))} accessibilityRole="tab" accessibilityState={{ selected: d }} aria-selected={d}
              accessibilityLabel={m.ma === "tin" && soTin ? `${m.chu}, ${soTin} tin mới` : m.chu}
              style={{ flex: 1, minWidth: 0, minHeight: 56, borderRadius: 20, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: d ? D.xanhN : "transparent", boxShadow: d ? BONG_D.lom : undefined }}>
              <View><IconNet ten={m.ic} co={26} mau={d ? D.chu : D.chu3} />
                {m.ma === "tin" && soTin ? (
                  <View style={{ position: "absolute", right: -10, top: -6, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: D.sao, alignItems: "center",
                    justifyContent: "center", paddingHorizontal: 4, borderWidth: 2, borderColor: D.the }}>
                    <Text style={{ fontFamily: FD.rat, fontSize: 10, color: D.chu }}>{soTin}</Text>
                  </View>
                ) : null}
              </View>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} maxFontSizeMultiplier={1.1}
                style={{ fontFamily: FD.rat, fontSize: hep ? 11 : 12, lineHeight: 16, color: d ? D.chu : D.chu2 }}>{m.chu}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** Khung màn Con: nền kem «Ánh kim», đầu màn (nút lùi + tiêu đề + phần phải), thân cuộn (lề 16, khoảng 12), vùng nút dưới, thanh tab.
 *  `toi` = giờ ngủ / khoá (nền navy). `giua` = thân căn giữa dọc (màn cảm xúc: chào, chờ, lỗi). */
export function ManD({ children, lui, tieu, tieuNho, phai, tab, soTin, day, toi, giua, cuon = true, banPhim }: {
  children?: ReactNode; lui?: string | true | (() => void); tieu?: string; tieuNho?: boolean; phai?: ReactNode; tab?: TabD; soTin?: number; day?: ReactNode;
  toi?: boolean; giua?: boolean; cuon?: boolean; /** iOS: có ô gõ chữ ⇒ thân tự chừa chỗ cho bàn phím, ô đang gõ không bị che */ banPhim?: boolean;
}) {
  const nen = toi ? D.dem : D.nen;
  const coDau = !!(lui || tieu || phai);
  const dau = coDau ? (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 52 }}>
      {lui ? <NutLui ve={typeof lui === "string" ? lui : undefined} bam={typeof lui === "function" ? lui : undefined} /> : null}
      {tieu ? <View style={{ flex: 1, minWidth: 0 }}><TieuD chu={tieu} nho={tieuNho || !!lui} mau={toi ? D.demChu : undefined} /></View> : <View style={{ flex: 1 }} />}
      {phai}
    </View>
  ) : null;
  const than = (
    <View style={[{ gap: KT.khoang, paddingHorizontal: KT.le, paddingTop: 2, paddingBottom: 14 }, giua && { flexGrow: 1, justifyContent: "center" }]}>{children}</View>
  );
  return (
    <SafeAreaView edges={tab ? ["top"] : ["top", "bottom"]} style={{ flex: 1, backgroundColor: nen }}>
      {dau ? <View style={{ paddingHorizontal: KT.le, paddingTop: 4 }}>{dau}</View> : null}
      {cuon ? <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets={banPhim}>{than}</ScrollView>
        : <View style={{ flex: 1 }}>{than}</View>}
      {day ? <View style={{ paddingHorizontal: KT.le, paddingTop: 8, paddingBottom: tab ? 4 : 12, gap: 8, backgroundColor: nen }}>{day}</View> : null}
      {tab ? <ThanhTabD dang={tab} soTin={soTin} /> : null}
    </SafeAreaView>
  );
}

/** Màn cảm xúc căn giữa: Grow (chỉ ở màn chào / chờ / lỗi / xong) + tiêu đề + câu phụ + phần thêm. */
export function CamXuc({ lv, ic, tieu, phu, children, co = 150, toi }: { lv?: LinhVat; ic?: TenIcon; tieu: string; phu?: string; children?: ReactNode; co?: number; toi?: boolean }) {
  return (
    <View style={{ alignItems: "center", gap: 8 }}>
      {lv ? <Rob ten={lv} co={co} /> : ic ? <IcO ic={ic} co={84} nen={toi ? D.demThe : D.ic} /> : null}
      <TieuD chu={tieu} giua mau={toi ? D.demChu : undefined} />
      {phu ? <PhuD chu={phu} giua mau={toi ? D.demChu2 : D.chu2} /> : null}
      {children}
    </View>
  );
}

/** Băng mất mạng (kem lõm + wifi): «Mất mạng rồi. Ảnh vẫn còn nhé!». */
export const MatMangD = ({ chu }: { chu: string }) => (
  <View accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 18, backgroundColor: D.xamNhat, boxShadow: BONG_D.lom }}>
    <IconNet ten="wifi" co={24} mau={D.chu2} />
    <ChuD kieu="rat" co={14} mau={D.chu2} style={{ flex: 1 }}>{chu}</ChuD>
  </View>
);

/** Lỗi ngắn dưới nút (nền hồng nhạt, chữ đỏ gạch 5,9:1). */
export const LoiD = ({ loi }: { loi?: string | null }) => (loi ? (
  <View accessibilityRole="alert" style={{ padding: 12, borderRadius: 16, backgroundColor: D.loiN }}>
    <ChuD kieu="rat" co={14} mau={D.loi} giua>{loi}</ChuD>
  </View>
) : null);

/** Đang tải / lỗi tải (thay ChoTai của Ba Mẹ). */
export function ChoD({ loi, matMang, tai }: { loi?: string | null; matMang?: boolean; tai: () => void }) {
  if (!loi && !matMang) return <View style={{ paddingVertical: 80, alignItems: "center" }}><ActivityIndicator color={D.xanh} size="large" /></View>;
  return (
    <View style={{ paddingVertical: 40, gap: 16 }}>
      <CamXuc lv="trong-loi" co={130} tieu={matMang ? "Mất mạng rồi" : "Chưa tải được"} phu={matMang ? "Không sao, máy vẫn chạy nha! Bật Wi‑Fi rồi thử lại." : loi ?? ""} />
      <NutD chu="Thử lại" bam={tai} />
    </View>
  );
}

/** Đếm ngược giây (chờ 15 giây sau 5 lần sai PIN, mã còn N phút…). → số giây còn lại, 0 khi hết. */
export function useDemNguoc(denMs: number | null) {
  const [bay, setBay] = useState(() => Date.now());
  useEffect(() => {
    if (!denMs) return;
    // dừng hẳn khi đã qua mốc (không vẽ lại 4 lần/giây mãi)
    const t = setInterval(() => { const b = Date.now(); setBay(b); if (b >= denMs) clearInterval(t); }, 250);
    return () => clearInterval(t);
  }, [denMs]);
  return denMs ? Math.max(0, Math.ceil((denMs - bay) / 1000)) : 0;
}

/** «0:15» / «12:04». */
export const mmss = (giay: number) => `${Math.floor(giay / 60)}:${String(Math.floor(giay % 60)).padStart(2, "0")}`;
