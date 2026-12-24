// Thành phần DÙNG CHUNG theo «Quy tắc chung» của issue #492 (Bàn 20/11) — chỉ viết ở đây, các màn khác import:
//  · HangChonBe  — hàng chọn bé: ảnh tròn chữ cái + chip sao dưới tên (bé nợ ⇒ «−20 sao» chữ đỏ #A2412C trên chip lõm kem); tuỳ chọn «Tất cả».
//  · DauTroi     — #1278 dải «trời buổi sáng» đầu 5 tab chính (gradient kem vàng, mây, mặt trời mờ; bo 2 góc dưới; tiêu đề 30 + chip số liệu).
//  · VienBeDangXem — #1278 viên «bé đang xem» trong dải trời (Việc & quà · App & web · Báo cáo).
//  · DongBeDangXem — #1273 dòng «bé đang xem» dưới tiêu đề Việc & quà · App & web · Báo cáo · Giao việc (không chọn bé tại chỗ — chạm ⇒ mở Hôm nay để đổi, #1433).
//  · ChipChonBe  — #1134 hàng chip chọn bé chuẩn dưới tiêu đề tab (cao 40, chấm màu hồ sơ, đang chọn navy chữ kem; tuỳ chọn «Cả nhà» đầu hàng).
//  · ThanhPhan   — #1134 thanh hai phần lõm «Việc | Quà» (phần đang mở navy chữ vàng).
//  · NutThemTren — #1303 nút «＋ Thêm việc · chọn sẵn hoặc tự đặt» ngay dưới thanh «Việc | Quà» (ô vàng 32 + chữ, rộng hết ngang).
//  · ChipNo — chip sao khi nợ (= so-sao › VienSao).
//  · HoiLai      — hộp hỏi lại (xoá / gỡ / rời): nút phụ luôn «Giữ lại», nút đỏ nêu rõ đối tượng.
//  · ChipMuc     — hàng chip chọn mức (sao, giờ khoá) luôn có «Tự chọn…» (nhập số).
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, Text, useWindowDimensions, View } from "react-native";
import Svg, { Circle } from "react-native-svg";
import { BONG, KHOI } from "./clay";
import { chuVien, saoTu, VienSao } from "./so-sao";
import { DaiCon } from "./ui-viec";
import { mauCon } from "./hang-ngay";
import { veHomNay } from "./ve-hom-nay";
import { docSoNguyen, loiSoTrongKhoang, soCoDauGo } from "./so-nguyen";
import { Avt, BangTruot, BaoLoi, Chu, F, Icon, Icon3D, IconNet, M, Nut, ONhap, Rob, TROI_TREN, type LinhVat, type TenIcon } from "./ui";

/** Chip sao dưới tên bé: «⭐ 35 sao» vàng; nợ ⇒ «−20 sao» chữ đỏ #A2412C trên chip lõm kem (vẽ ở so-sao › VienSao). `n` = số sao (âm = nợ) hoặc `s` = trạng thái đầy đủ. */
export function ChipNo(p: Parameters<typeof VienSao>[0]) { return <VienSao {...p} />; }

type Be = { id: string; ten: string; avatar?: string | null; sao?: number; soDu?: number | null; no?: number; phutCon?: number; yeuCauCho?: number };

/**
 * Hàng chọn bé (Bàn: ảnh tròn chữ cái A/M/N/K + chip sao dưới tên). Thay mọi kiểu pill «Tất cả / Bảo Anh / …».
 * `chon` = id bé đang chọn (null/"" khi chọn «Tất cả»); `tatCa` = hiện ô «Tất cả» đầu hàng (bấm ⇒ doi(null)).
 */
export function HangChonBe<T extends Be>({ ds, chon, doi, tatCa, them, so, ic, nhanSo, tenNgan, bamSao, tienDo }: {
  /** #1278: vòng tiến độ việc hôm nay quanh avatar (0..1 theo id bé) — Hôm nay trong dải trời */ tienDo?: Record<string, number>;
  ds: T[]; chon: string | null | undefined; doi: (c: T | null) => void; tatCa?: boolean; them?: () => void;
  so?: Record<string, number>; ic?: Record<string, TenIcon | null>; nhanSo?: string; /** gọn dấu cách thừa trong tên (#1229: không còn bỏ chữ đầu) */ tenNgan?: boolean;
  /** #947: chạm viên sao dưới tên ⇒ mở Ví sao của bé đó */ bamSao?: (c: T) => void;
}) {
  const rut = (t: string) => (tenNgan ? t.trim().split(/\s+/).join(" ") : t);
  const mucDo = Object.fromEntries(ds.map((x) => [x.id, <ChipNo key={x.id} s={saoTu(x)} />]));
  const dsHien = ds.map((x) => ({ ...x, ten: rut(x.ten) }));
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-start" }} accessibilityRole="tablist">
      {tatCa ? (
        <Pressable onPress={() => doi(null)} accessibilityRole="tab" accessibilityState={{ selected: !chon }} aria-selected={!chon} accessibilityLabel="Tất cả" style={{ width: 72, alignItems: "center", gap: 5, paddingVertical: 6 }}>
          <View style={[{ width: 56, height: 56, borderRadius: 28, alignItems: "center", justifyContent: "center", backgroundColor: M.nut, borderWidth: 3, borderColor: !chon ? M.dauSach : "transparent" }]}>
            <Icon3D ten="nha" co={24} />
          </View>
          <Chu kieu={!chon ? "den" : "rat"} co={13} mau={!chon ? M.chinhInk : M.chu2} dong={1}>Tất cả</Chu>
        </Pressable>
      ) : null}
      <View style={{ flex: 1, minWidth: 0 }}>
        <DaiCon ds={dsHien} chon={chon} doi={(x) => doi(ds.find((d) => d.id === x.id) ?? null)} duoi={mucDo} so={so} ic={ic} nhanSo={nhanSo} them={them}
          bamDuoi={bamSao ? (x) => { const c = ds.find((d) => d.id === x.id); if (c) bamSao(c); } : undefined} tienDo={tienDo} />
      </View>
    </View>
  );
}

/** Nới vùng chạm trên web (react-native-web bỏ qua hitSlop): lớp trong suốt ló trên dưới nút, là con của nút nên chạm vào đó cũng là chạm nút. */
const NoiCham = ({ them }: { them: number }) => <View style={{ position: "absolute", left: 0, right: 0, top: -them, bottom: -them }} />;

/**
 * #1273 (Nghi 11/12, Bàn «Tab Báo cáo», «Ứng dụng trên máy»): hàng chọn bé chỉ còn ở Hôm nay và Cả nhà. Các tab theo bé đang chọn (lib/be-dang-chon)
 * thay hàng chọn bằng MỘT dòng nhỏ dưới tiêu đề: vòng tròn 28 (navy chữ vàng / ảnh bé) + tên + «· N sao» + chữ nhỏ «Đổi bé ở Hôm nay». Không chọn bé tại chỗ;
 * #1433: chạm dòng ⇒ mở tab Hôm nay.
 * Nhà một bé ⇒ không có gì để đổi: màn gọi không vẽ dòng này, hoặc vẽ với `doi={false}`.
 */
/** `doi` (mặc định có): chữ «Đổi bé ở Hôm nay» — nhà một bé không có gì để đổi ⇒ `doi={false}`, không bấm được (Giao việc / Thêm quà, #1328). */
export function DongBeDangXem({ be, doi = true }: { be: Be; doi?: boolean }) {
  const sao = chuVien(saoTu(be));
  // màn 320 (CI 11/12, CAT-NGAN «· 1…»): ba chữ cùng co ⇒ số sao và «Đổi bé…» bị cắt còn 1–2 ký tự. Số sao và «Đổi bé ở Hôm nay» giữ nguyên
  // (máy hẹp: «Đổi bé ở Hôm nay» xuống hai dòng sát phải), chỉ tên bé co lại.
  const hep = useWindowDimensions().width < 360;
  const kieu = { flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 4, marginTop: -4 } as const;
  const noi = (
    <>
      <Avt ten={be.ten} con={be} co={28} />
      <Chu kieu="rat" co={14.5} mau={M.chinhInk} dong={1} style={{ flexShrink: 1 }}>{be.ten}</Chu>
      <Chu kieu="dam" co={13.5} mau={M.chu2} dong={1} style={{ flexShrink: 0 }}>· {sao}</Chu>
      {doi ? <Chu kieu="dam" co={12} mau={M.chu3} dong={hep ? 2 : 1}
        style={{ marginLeft: "auto", paddingLeft: 6, flexShrink: 0, ...(hep ? { maxWidth: 70, textAlign: "right" } : null) }}>Đổi bé ở Hôm nay</Chu> : null}
    </>
  );
  if (!doi) return <View accessible accessibilityLabel={`Đang xem ${be.ten}, ${sao}`} testID="dong-be-dang-xem" style={kieu}>{noi}</View>;
  return (
    <Pressable onPress={() => veHomNay(false)} accessibilityRole="button" accessibilityLabel={`Đang xem ${be.ten}, ${sao}. Đổi bé ở Hôm nay`} testID="dong-be-dang-xem"
      hitSlop={{ top: 8, bottom: 8 }} style={({ pressed }) => [kieu, pressed && { opacity: 0.7 }]}><NoiCham them={8} />{noi}</Pressable>
  );
}

// ---------------------------------------------------------------- #1278 dải trời buổi sáng
// Bàn (Nghi 12/12): Trang chủ bm2-trang-chu .dau-trang/.troi · Ứng dụng trên máy bm2-ung-dung-may · Tab Nhiệm vụ them-e91jg28j · Tab Báo cáo them-gftgyspn ·
// Tab Cả nhà them-99ji705p. Dải phủ sát mép trên (Man troi tô vùng thanh trạng thái cùng màu mép trên), chỉ bo 2 góc dưới 28, nội dung căn giữa dọc:
// gradient #FBE9C8 → #F6D9A6, mặt trời mờ góc phải trên, hai đám mây trắng mờ; hàng đầu = tiêu đề 30/800 (giãn −0,6) + chip số liệu bên phải
// (nền kem sáng, chữ 12/700); dưới là hàng chọn bé (Hôm nay) hoặc viên «bé đang xem» (Việc & quà · App & web · Báo cáo) hoặc dòng phụ (Cả nhà).
const TROI_DUOI = "#F6D9A6";
/** viên «bé đang xem» dưới ngưỡng này (320px): «Đổi bé ở Hôm nay ›» xuống hai dòng sát phải để tên bé còn chỗ, số sao không co (#1289) */
const TROI_HEP = 360;

/** Một đám mây: thân viên thuốc + hai cục tròn nhô lên (Bàn .may::before/::after). */
function May({ phai, tren, rong, mo }: { phai: number; tren: number; rong: number; mo: number }) {
  const cao = Math.round(rong * 0.28);
  return (
    <View pointerEvents="none" style={{ position: "absolute", right: phai, top: tren, width: rong, height: cao, opacity: mo }}>
      <View style={{ position: "absolute", left: rong * 0.16, bottom: cao * 0.4, width: rong * 0.38, height: rong * 0.38, borderRadius: rong, backgroundColor: "#FFFFFF" }} />
      <View style={{ position: "absolute", left: rong * 0.44, bottom: cao * 0.4, width: rong * 0.3, height: rong * 0.3, borderRadius: rong, backgroundColor: "#FFFFFF" }} />
      <View style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: cao, borderRadius: cao, backgroundColor: "#FFFFFF" }} />
    </View>
  );
}

/**
 * #1278: đầu trang 5 tab chính — dải «trời buổi sáng». Đặt làm con ĐẦU TIÊN trong `Man troi` (thân màn đệm 16 hai bên, 4 trên ⇒ dải tự kéo ra sát mép).
 * `chip` = chip số liệu bên phải tiêu đề (vd «Thứ Ba 3/11 · 10/18 việc»); phần chữ đậm truyền qua `chipDam` (đứng sau `chip`; `damTruoc` ⇒ đứng trước, vd «3/5 việc · 2 chờ duyệt»).
 * `phai` = nút nhỏ cuối hàng tiêu đề (chuông ở Hôm nay); `phu` = dòng phụ dưới tiêu đề (Cả nhà); `children` = hàng dưới (chọn bé / viên bé đang xem).
 */
export function DauTroi({ tieu, chip, chipDam, damTruoc, phai, phu, children }: {
  tieu: string; chip?: string | null; chipDam?: string | null; damTruoc?: boolean; phai?: ReactNode; phu?: string; children?: ReactNode;
}) {
  const dam = chipDam ? <Chu kieu="den" co={12} mau={M.chinhInk}>{chipDam}</Chu> : null;
  const noi = chip && chipDam ? " · " : "";
  const coChip = !!(chip || chipDam);
  const vienChip = coChip ? (
    <View testID="chip-troi" style={{ flexShrink: 1, minWidth: 0, maxWidth: "100%", marginLeft: phai ? 0 : "auto", height: 26, flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 11, borderRadius: 13,
      backgroundColor: "#FDF4E3", boxShadow: "inset 0px 1px 0px rgba(255,255,255,0.8), 0px 2px 5px rgba(150,104,40,0.16)" }}>
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: M.chinhInk }} />
      <Chu kieu="rat" co={12} mau={M.chinhInk} dong={1} style={{ flexShrink: 1 }}>
        {damTruoc ? dam : chip}{noi}{damTruoc ? chip : dam}
      </Chu>
    </View>
  ) : null;
  return (
    // vỏ ngoài giữ bóng (iOS: overflow hidden cắt bóng) — lớp trong cắt mặt trời / mây theo góc bo
    <View style={{ marginHorizontal: -16, marginTop: -4, marginBottom: 4, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, backgroundColor: "#F8DFB2",
      boxShadow: "0px 10px 22px -10px rgba(150,104,40,0.45), 0px 2px 6px rgba(120,98,70,0.12)" }}>
      <View style={{ minHeight: 124, paddingHorizontal: 16, paddingTop: 18, paddingBottom: 20, justifyContent: "center", gap: 10, overflow: "hidden",
        borderBottomLeftRadius: 28, borderBottomRightRadius: 28, backgroundColor: "#F8DFB2", backgroundImage: `linear-gradient(180deg, ${TROI_TREN} 0%, #F9E2B8 55%, ${TROI_DUOI} 100%)` } as never}>
        <View pointerEvents="none" style={{ position: "absolute", right: -34, top: -40, width: 120, height: 120, borderRadius: 60, opacity: 0.6,
          backgroundImage: "radial-gradient(circle at 50% 50%, rgba(255,214,120,0.95) 0%, rgba(248,190,92,0.75) 22%, rgba(246,200,120,0.35) 45%, rgba(246,217,166,0) 70%)" } as never} />
        <May phai={86} tren={14} rong={44} mo={0.5} />
        <May phai={26} tren={30} rong={32} mo={0.4} />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
          {/* tiêu đề + chip xuống dòng theo bề ngang thật (flexWrap): không đủ chỗ cạnh tiêu đề (+ chuông ở Hôm nay) ⇒ chip xuống hàng dưới, không cắt «…» */}
          <View style={{ flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 4 }}>
            <Text accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 0, maxWidth: "100%", fontFamily: F.den, fontSize: 30, lineHeight: 36, letterSpacing: -0.6, color: M.chinhInk }}>{tieu}</Text>
            {vienChip}
          </View>
          {phai}
        </View>
        {phu ? <Chu kieu="dam" co={13} mau={M.chu2} dong={1} style={{ marginTop: -6 }}>{phu}</Chu> : null}
        {children}
      </View>
    </View>
  );
}

/** Vòng tiến độ quanh viên tròn (Bàn .vong: rãnh nâu nhạt + cung vàng). `tiLe` 0..1; không có ⇒ chỉ rãnh. */
function VongNho({ co, tiLe, children }: { co: number; tiLe?: number; children: ReactNode }) {
  const r = co / 2 - 1.5, chuVi = 2 * Math.PI * r, t = Math.max(0, Math.min(1, tiLe ?? 0));
  return (
    <View style={{ width: co, height: co, alignItems: "center", justifyContent: "center" }}>
      <Svg width={co} height={co} style={{ position: "absolute", left: 0, top: 0, transform: [{ rotate: "-90deg" }] }}>
        <Circle cx={co / 2} cy={co / 2} r={r} fill="none" stroke="rgba(120,98,70,0.18)" strokeWidth={3} />
        {t > 0 ? <Circle cx={co / 2} cy={co / 2} r={r} fill="none" stroke="#D9A441" strokeWidth={3} strokeLinecap="round" strokeDasharray={`${chuVi * t} ${chuVi}`} /> : null}
      </Svg>
      {children}
    </View>
  );
}

/**
 * #1278 (Bàn Ứng dụng trên máy .bexem, Tab Báo cáo .be, Tab Nhiệm vụ .be): viên «bé đang xem» trong dải trời — viên kem cao 34: vòng tiến độ + avatar navy chữ vàng,
 * tên, «· N sao» (nợ ⇒ đỏ #A2412C), «Đổi bé ở Hôm nay ›» bên phải. Không chọn bé tại chỗ (#1273): chạm viên ⇒ mở tab Hôm nay (#1433). Nhà một bé: màn không vẽ viên này.
 * `tienDo` = việc hôm nay đã xong / tổng (0..1), không có ⇒ vòng chỉ có rãnh.
 */
export function VienBeDangXem({ be, tienDo, gon }: { be: Be; tienDo?: number; /** #1304 (Bàn them-gftgyspn .be): viên gọn cùng hàng chọn tuần — không giãn hết hàng, bỏ chữ «Đổi bé ở Hôm nay ›» (nhãn đọc vẫn giữ), không bấm được */ gon?: boolean }) {
  const s = saoTu(be), sao = chuVien(s);
  // #1289 (CI 11/12, CAT-NGAN ở 320px): số sao và «Đổi bé ở Hôm nay ›» không co; máy hẹp ⇒ «Đổi bé…» hai dòng sát phải, chỉ tên bé co lại
  // #1304: viên gọn ở 320px nằm cạnh viên chọn tuần ⇒ khe/đệm nhỏ hơn chút để tên bé còn ≥ 5–6 chữ trước «…» (luật CAT-NGAN cần ≥ 4)
  const hep = useWindowDimensions().width < TROI_HEP;
  const nhan = `Đang xem ${be.ten}, ${sao}. Đổi bé ở Hôm nay`;
  const kieu = { ...(gon ? { flexShrink: 1, minWidth: 0 } : { alignSelf: "stretch" as const }), height: 34, flexDirection: "row" as const, alignItems: "center" as const, gap: gon && hep ? 5 : 7, paddingLeft: 3, paddingRight: gon && hep ? 9 : 12, borderRadius: 17,
        backgroundColor: "#FFFBF5", boxShadow: "0px 3px 8px -2px rgba(120,98,70,0.35), inset 0px 1px 0px #FFFFFF" };
  const noi = (
    <>
      <VongNho co={30} tiLe={tienDo}><Avt ten={be.ten} con={be} co={24} /></VongNho>
      <Chu kieu="rat" co={13.5} mau={M.chinhInk} dong={1} style={{ flexShrink: 1 }}>{be.ten}</Chu>
      <Chu kieu="rat" co={12.5} mau={s.no > 0 ? "#A2412C" : M.chu2} dong={1} style={{ flexShrink: 0 }}>· {sao}</Chu>
      {gon ? null : <Chu kieu="dam" co={11} mau={M.chu3} dong={hep ? 2 : 1}
        style={{ marginLeft: "auto", paddingLeft: 6, flexShrink: 0, ...(hep ? { maxWidth: 64, lineHeight: 13, textAlign: "right" as const } : null) }}>Đổi bé ở Hôm nay ›</Chu>}
    </>
  );
  if (gon) return <View accessible accessibilityLabel={nhan} testID="dong-be-dang-xem" style={kieu}>{noi}</View>;
  // viên cao 34 ⇒ nới 5 trên dưới cho vùng chạm 44
  return (
    <Pressable onPress={() => veHomNay(true)} accessibilityRole="button" accessibilityLabel={nhan} testID="dong-be-dang-xem"
      hitSlop={{ top: 5, bottom: 5 }} style={({ pressed }) => [kieu, pressed && { opacity: 0.7 }]}><NoiCham them={5} />{noi}</Pressable>
  );
}

/** Một chip của ChipChonBe (Bàn .chonbe span: cao 40, đệm 0 16 0 14, bo 20, chấm 10, chữ 14.5/800; đang chọn nền navy chữ kem, không bóng). */
function ChipBe({ chu, cham, on, so, bam, nhan }: { chu: string; cham?: string; on: boolean; so?: number; bam: () => void; nhan: string }) {
  return (
    <Pressable onPress={bam} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={nhan} hitSlop={{ top: 2, bottom: 2 }}
      style={({ pressed }) => [{ height: 40, paddingLeft: 14, paddingRight: 16, borderRadius: 20, flexDirection: "row", alignItems: "center", gap: 8,
        backgroundColor: on ? M.chinhInk : M.nen }, on ? null : KHOI.nho, pressed && { opacity: 0.8 }]}>
      {cham ? <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: cham }} /> : <IconNet ten="nha" co={16} mau={on ? "#FFFBF5" : M.chinhInk} />}
      <Chu kieu="rat" co={14.5} mau={on ? "#FFFBF5" : M.chinhInk} dong={1}>{chu}</Chu>
      {so ? (
        <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: on ? M.badge : M.chinhInk, alignItems: "center", justifyContent: "center" }}>
          <Chu kieu="rat" co={12} mau={on ? M.chinhInk : M.badge} so>{so}</Chu>
        </View>
      ) : null}
    </Pressable>
  );
}

/**
 * #1134: hàng chip chọn bé ngay dưới tiêu đề — Chờ duyệt, Danh sách quà, App/Web của bé (Bàn them-e91jg28j@v19 .chonbe).
 * #1263: Hôm nay dùng HangChonBe (vòng tròn có sao); #1273: Việc & quà · App & web · Báo cáo · Giao việc chỉ có DongBeDangXem.
 * `chon` = id bé đang chọn; `caNha` = có chip «Cả nhà» đầu hàng (Chờ duyệt) — `chon` null/"" = đang xem Cả nhà, bấm ⇒ doi(null).
 * Nhà nhiều bé thì cuộn ngang. Màu chấm = màu hồ sơ của bé (mauCon).
 */
export function ChipChonBe<T extends Be>({ ds, chon, doi, caNha, so, soCaNha, nhanSo = "việc" }: {
  ds: T[]; chon: string | null | undefined; doi: (c: T | null) => void; caNha?: boolean;
  /** số cạnh tên (Chờ duyệt: việc chờ của bé) */ so?: Record<string, number>; soCaNha?: number; /** chữ đọc màn hình sau số («việc», «lời xin») */ nhanSo?: string;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="tablist" accessibilityLabel="Chọn bé"
      style={{ marginHorizontal: -16, flexGrow: 0 }} contentContainerStyle={{ gap: 10, paddingHorizontal: 16, paddingVertical: 6 }}>
      {caNha ? <ChipBe chu="Cả nhà" on={!chon} so={soCaNha} bam={() => doi(null)} nhan={soCaNha ? `Xem cả nhà, ${soCaNha} việc` : "Xem cả nhà"} /> : null}
      {ds.map((x, k) => {
        const n = so?.[x.id] ?? 0;
        return <ChipBe key={x.id} chu={x.ten} cham={mauCon(x.avatar, k)} on={x.id === chon} so={n} bam={() => doi(x)} nhan={n ? `${x.ten}, ${n} ${nhanSo}` : x.ten} />;
      })}
    </ScrollView>
  );
}

/** #1134: thanh hai phần lõm (Bàn .phan: cao 48, đệm 4, bo 24; phần đang mở navy chữ vàng #F4C76A, icon 18). */
export function ThanhPhan<T extends string>({ ds, gia, doi }: { ds: { gia: T; chu: string; ic: TenIcon; /** số việc đang chờ trong phần đó (huy hiệu vàng) */ so?: number }[]; gia: T; doi: (v: T) => void }) {
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 4, height: 48, padding: 4, borderRadius: 24, backgroundColor: M.nen, ...KHOI.lom }}>
      {ds.map((x) => {
        const on = x.gia === gia;
        return (
          <Pressable key={x.gia} onPress={() => doi(x.gia)} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={x.chu} accessibilityHint={x.so ? `${x.so} đang chờ` : undefined}
            style={{ flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 20, backgroundColor: on ? M.chinhInk : "transparent" }}>
            {/* phần chưa mở: chu3 (5,8:1 trên nền kem) — #7c7166 của Bàn chỉ 3,8:1, cổng tương phản chặn */}
            <IconNet ten={x.ic} co={18} mau={on ? M.badge : M.chu3} />
            <Chu kieu="rat" co={15} mau={on ? M.badge : M.chu3}>{x.chu}</Chu>
            {x.so ? (
              <View style={{ minWidth: 20, height: 20, paddingHorizontal: 6, borderRadius: 10, backgroundColor: M.badge, alignItems: "center", justifyContent: "center" }}>
                <Chu kieu="rat" co={12} mau={M.chinhInk} so>{x.so}</Chu>
              </View>
            ) : null}
          </Pressable>
        );
      })}
    </View>
  );
}

/**
 * #1303: nút «＋ Thêm việc / Thêm quà · chọn sẵn hoặc tự đặt» ngay dưới thanh «Việc | Quà» (Bàn them-e91jg28j@v23 `.nut.phu`):
 * rộng hết ngang, cao 48, bo 18, mặt kem nổi; ô vàng kim 32 bo 11 «＋»; chữ 15.5/800, phụ 13/600 (hết chỗ thì «…»). Thay dòng thêm cuối danh sách (#1134).
 */
export function NutThemTren({ chu, phu, bam }: { chu: string; phu?: string; bam: () => void }) {
  return (
    <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={chu}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, marginTop: 4, marginBottom: 2, paddingLeft: 8, paddingRight: 14,
        borderRadius: 18, backgroundColor: M.the, overflow: "hidden", boxShadow: `${BONG.the}, inset 0px 1px 0px rgba(255,255,255,0.6)` }, pressed && { opacity: 0.7 }]}>
      <View style={{ width: 32, height: 32, borderRadius: 11, backgroundColor: M.badge, alignItems: "center", justifyContent: "center", ...KHOI.nho }}>
        <Icon ten="cong" co={20} mau={M.chinhInk} />
      </View>
      <Chu kieu="rat" co={15.5} mau={M.chinhInk} dong={1} style={{ flexShrink: 0 }}>{chu}</Chu>
      {phu ? <Chu kieu="dam" co={13} mau={M.chu2} dong={1} style={{ flex: 1, minWidth: 0 }}>{`· ${phu}`}</Chu> : null}
    </Pressable>
  );
}

/**
 * Hộp hỏi lại (Bàn: Grow, tiêu đề «Xoá quà Đi ăn kem?», câu giải thích, thẻ đối tượng, nút đỏ nêu đối tượng, «Giữ lại»).
 * `nutDo` PHẢI nêu đối tượng («Xoá quà Đi ăn kem», «Gỡ máy iPad», «Rời nhà của 4 con»); nút phụ luôn «Giữ lại».
 */
export function HoiLai({ mo, dong, tieu, phu, the, nutDo, lamDo, dangChay, loi, lv = "chi", children }: {
  mo: boolean; dong: () => void; tieu: string; phu?: string; /** thẻ đối tượng dưới câu giải thích */ the?: ReactNode;
  nutDo: string; lamDo: () => void; dangChay?: boolean; loi?: string | null; lv?: LinhVat; children?: ReactNode;
}) {
  return (
    <BangTruot mo={mo} dong={dong} tieu={tieu} giua dauBang={<View style={{ alignItems: "center" }}><Rob ten={lv} co={110} /></View>}>
      {phu ? <Chu kieu="dam" co={14.5} mau={M.chu2} style={{ textAlign: "center", marginTop: -4 }}>{phu}</Chu> : null}
      {the ? <View style={[{ padding: 12, borderRadius: 22, backgroundColor: M.the }, KHOI.nho]}>{the}</View> : null}
      {children}
      <BaoLoi loi={loi} />
      <Nut chu={nutDo} loai="do" rong dangChay={dangChay} bam={lamDo} />
      <Nut chu="Giữ lại" loai="vien" rong bam={dong} />
    </BangTruot>
  );
}

/**
 * Chip chọn mức (sao 10·15·30, giờ khoá …) + «Tự chọn…»: bấm ⇒ ô nhập số. `gia` = mức đang chọn (null chưa chọn); số ngoài danh sách hiện ở ô «Tự chọn · N».
 * `donVi` hiện dưới số («sao», «phút»); `toiDa` chặn số nhập.
 */
export function ChipMuc({ muc, gia, doi, donVi = "sao", toiDa = 999, nhanTuChon = "Tự chọn…" }: {
  muc: number[]; gia: number | null; doi: (n: number) => void; donVi?: string; toiDa?: number; nhanTuChon?: string;
}) {
  const [nhap, setNhap] = useState(false);
  const [chu, setChu] = useState("");
  const ngoai = gia !== null && !muc.includes(gia);
  // #964: số âm / quá trần ⇒ lỗi tại ô, nút «Chọn» tắt — không kẹp số lặng lẽ
  const loiChu = loiSoTrongKhoang(chu, toiDa, donVi);
  const xong = () => { const n = docSoNguyen(chu) ?? 0; if (loiChu || Number.isNaN(n) || n < 1) return; doi(n); setNhap(false); setChu(""); };
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="radiogroup">
        {muc.map((x) => {
          const on = x === gia;
          return (
            <Pressable key={x} onPress={() => { setNhap(false); doi(x); }} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${x} ${donVi}`}
              style={[{ flex: 1, minHeight: 64, borderRadius: 22, alignItems: "center", justifyContent: "center" }, on ? { backgroundColor: M.chinh, boxShadow: BONG.ngoc } : { backgroundColor: M.xamSoft, boxShadow: BONG.lom }]}>
              <Chu kieu="tieu7" co={24} so mau={on ? M.diem : M.chu} style={{ lineHeight: 26 }}>{String(x)}</Chu>
              <Chu kieu="dam7" co={12} mau={on ? M.chinhSoft : M.chu3}>{donVi}</Chu>
            </Pressable>
          );
        })}
        <Pressable onPress={() => setNhap((v) => !v)} accessibilityRole="radio" accessibilityState={{ checked: ngoai || nhap }} aria-checked={ngoai || nhap} accessibilityLabel={nhanTuChon}
          style={[{ flex: 1.2, minHeight: 64, borderRadius: 22, alignItems: "center", justifyContent: "center", gap: 2, paddingHorizontal: 6 },
            ngoai || nhap ? { backgroundColor: M.chinh, boxShadow: BONG.ngoc } : { backgroundColor: M.xamSoft, boxShadow: BONG.lom }]}>
          {ngoai ? <Chu kieu="tieu7" co={24} so mau={M.diem} style={{ lineHeight: 26 }}>{String(gia)}</Chu> : <Icon ten="but" mau={nhap ? "#FFFBF5" : M.chu} co={16} />}
          <Chu kieu="rat" co={12.5} mau={ngoai || nhap ? "#FFFBF5" : M.chu} dong={1}>{ngoai ? donVi : nhanTuChon}</Chu>
        </Pressable>
      </View>
      {nhap ? (
        <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-end" }}>
          <View style={{ flex: 1 }}>
            <ONhap nhan={`Số ${donVi}`} value={chu} onChangeText={(t) => setChu(soCoDauGo(t).slice(0, 6))} keyboardType="number-pad" placeholder={`Số ${donVi}`} onSubmitEditing={xong} autoFocus loi={loiChu} />
          </View>
          <Nut chu="Chọn" nho bam={xong} tat={!!loiChu || !((docSoNguyen(chu) ?? 0) > 0)} />
        </View>
      ) : null}
    </View>
  );
}
