// Thành phần DÙNG CHUNG theo «Quy tắc chung» của issue #492 (Bàn 20/11) — chỉ viết ở đây, các màn khác import:
//  · HangChonBe  — hàng chọn bé: ảnh tròn chữ cái + chip sao dưới tên (bé nợ ⇒ «−20 sao» chữ đỏ #A2412C trên chip lõm kem); tuỳ chọn «Tất cả».
//  · DongBeDangXem — #1273 dòng «bé đang xem» dưới tiêu đề Việc & quà · App & web · Báo cáo · Giao việc (chỉ hiện, không chọn bé — đổi bé ở Hôm nay).
//  · ChipChonBe  — #1134 hàng chip chọn bé chuẩn dưới tiêu đề tab (cao 40, chấm màu hồ sơ, đang chọn navy chữ kem; tuỳ chọn «Cả nhà» đầu hàng).
//  · ThanhPhan   — #1134 thanh hai phần lõm «Việc | Quà» (phần đang mở navy chữ vàng).
//  · HangThemCuoi — #1134 dòng «＋ Thêm việc · chọn sẵn hoặc tự đặt» ở cuối danh sách (ô vàng 40 + chữ).
//  · ChipNo — chip sao khi nợ (= so-sao › VienSao).
//  · HoiLai      — hộp hỏi lại (xoá / gỡ / rời): nút phụ luôn «Giữ lại», nút đỏ nêu rõ đối tượng.
//  · ChipMuc     — hàng chip chọn mức (sao, giờ khoá) luôn có «Tự chọn…» (nhập số).
import { useState, type ReactNode } from "react";
import { Pressable, ScrollView, View, useWindowDimensions } from "react-native";
import { BONG, KHOI } from "./clay";
import { chuVien, saoTu, VienSao } from "./so-sao";
import { DaiCon } from "./ui-viec";
import { mauCon } from "./hang-ngay";
import { docSoNguyen, loiSoTrongKhoang, soCoDauGo } from "./so-nguyen";
import { Avt, BangTruot, BaoLoi, Chu, Icon, Icon3D, IconNet, M, Nut, ONhap, Rob, type LinhVat, type TenIcon } from "./ui";

/** Chip sao dưới tên bé: «⭐ 35 sao» vàng; nợ ⇒ «−20 sao» chữ đỏ #A2412C trên chip lõm kem (vẽ ở so-sao › VienSao). `n` = số sao (âm = nợ) hoặc `s` = trạng thái đầy đủ. */
export function ChipNo(p: Parameters<typeof VienSao>[0]) { return <VienSao {...p} />; }

type Be = { id: string; ten: string; avatar?: string | null; sao?: number; soDu?: number | null; no?: number; phutCon?: number; yeuCauCho?: number };

/**
 * Hàng chọn bé (Bàn: ảnh tròn chữ cái A/M/N/K + chip sao dưới tên). Thay mọi kiểu pill «Tất cả / Bảo Anh / …».
 * `chon` = id bé đang chọn (null/"" khi chọn «Tất cả»); `tatCa` = hiện ô «Tất cả» đầu hàng (bấm ⇒ doi(null)).
 */
export function HangChonBe<T extends Be>({ ds, chon, doi, tatCa, them, so, ic, nhanSo, tenNgan, bamSao }: {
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
          bamDuoi={bamSao ? (x) => { const c = ds.find((d) => d.id === x.id); if (c) bamSao(c); } : undefined} />
      </View>
    </View>
  );
}

/**
 * #1273 (Nghi 11/12, Bàn «Tab Báo cáo», «Ứng dụng trên máy»): hàng chọn bé chỉ còn ở Hôm nay và Cả nhà. Các tab theo bé đang chọn (lib/be-dang-chon)
 * thay hàng chọn bằng MỘT dòng nhỏ dưới tiêu đề: vòng tròn 28 (navy chữ vàng / ảnh bé) + tên + «· N sao» + chữ nhỏ «Đổi bé ở Hôm nay». Không bấm chọn bé.
 * Nhà một bé ⇒ không có gì để đổi: màn gọi không vẽ dòng này.
 */
export function DongBeDangXem({ be }: { be: Be }) {
  const sao = chuVien(saoTu(be));
  // màn 320 (CI 11/12, CAT-NGAN «· 1…»): ba chữ cùng co ⇒ số sao và «Đổi bé…» bị cắt còn 1–2 ký tự. Số sao và «Đổi bé ở Hôm nay» giữ nguyên
  // (máy hẹp: «Đổi bé ở Hôm nay» xuống hai dòng sát phải), chỉ tên bé co lại.
  const hep = useWindowDimensions().width < 360;
  return (
    <View accessible accessibilityLabel={`Đang xem ${be.ten}, ${sao}. Đổi bé ở Hôm nay`} testID="dong-be-dang-xem"
      style={{ flexDirection: "row", alignItems: "center", gap: 8, marginHorizontal: 4, marginTop: -4 }}>
      <Avt ten={be.ten} con={be} co={28} />
      <Chu kieu="rat" co={14.5} mau={M.chinhInk} dong={1} style={{ flexShrink: 1 }}>{be.ten}</Chu>
      <Chu kieu="dam" co={13.5} mau={M.chu2} dong={1} style={{ flexShrink: 0 }}>· {sao}</Chu>
      <Chu kieu="dam" co={12} mau={M.chu3} dong={hep ? 2 : 1}
        style={{ marginLeft: "auto", paddingLeft: 6, flexShrink: 0, ...(hep ? { maxWidth: 70, textAlign: "right" } : null) }}>Đổi bé ở Hôm nay</Chu>
    </View>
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

/** #1134: dòng thêm ở cuối danh sách (Bàn .themd: cao 58, ô vàng 40 bo 14 «＋», chữ 15.5/800, phụ 13/600 bên phải). Đặt trong thẻ sau các HangViec. */
export function HangThemCuoi({ chu, phu, bam, dau }: { chu: string; phu?: string; bam: () => void; /** dòng đầu thẻ (không vạch trên) */ dau?: boolean }) {
  return (
    <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={chu}
      style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58, paddingHorizontal: 4 },
        dau ? null : { borderTopWidth: 1.5, borderTopColor: "rgba(120,98,70,0.18)" }, pressed && { opacity: 0.7 }]}>
      <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: M.badge, alignItems: "center", justifyContent: "center", ...KHOI.nho }}>
        <Icon ten="cong" co={22} mau={M.chinhInk} />
      </View>
      {/* #1260: chữ phụ không đủ chỗ (320px) thì xuống dòng dưới tên — trước đây tên co còn «Thê…» */}
      <View style={{ flex: 1, minWidth: 0, flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 10 }}>
        <Chu kieu="rat" co={15.5} mau={M.chinhInk} style={{ flexGrow: 1, maxWidth: "100%" }} dong={1}>{chu}</Chu>
        {phu ? <Chu kieu="dam" co={13} mau={M.chu2} style={{ maxWidth: "100%" }} dong={1}>{phu}</Chu> : null}
      </View>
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
