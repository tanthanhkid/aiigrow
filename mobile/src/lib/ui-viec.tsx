// Mảnh giao diện dùng chung cho các màn Nhiệm vụ · Quà · Cả nhà theo thiết kế 14/11 (bm-viec-duyet, bm-sao-qua, bm-ca-nha):
// dải avatar các con (tròn, tên dưới, số việc chờ góc trên), thanh mục dạng viên (Học · Vận động · Giúp Ba Mẹ / Voucher · Ba Mẹ tự điền),
// nút ＋ tròn lõm (chạm = chọn, hiện tick ngọc), ô chọn số sao, ô icon lõm. Token Clay (mau.ts, clay.ts) — không chép CSS thô của HTML.
import type { ReactNode } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { BONG, KHOI } from "./clay";
import { Avt, Chu, Icon, Icon3D, IconNet, M, type TenIcon } from "./ui";
import { mauCon } from "./hang-ngay";
import Svg, { Circle } from "react-native-svg";

/** «Bảo Anh · Bảo Minh · Bảo Ngọc · Khang» → «B / M / N / K»: chữ cái tên gọi (chữ cuối). */
const chuCai = (ten: string) => (ten.trim().split(/\s+/).pop() ?? "?").charAt(0).toUpperCase();

/**
 * Dải các con (thiết kế .cac-con): avatar tròn 56, tên dưới, con đang chọn có vòng ngọc, số việc chờ (cam) góc trên.
 * Nhà 1 con thì gọi chỗ khác không vẽ dải này (N9: chỉ hiện chọn con khi > 1 con).
 */
export function DaiCon<T extends { id: string; ten: string; avatar?: string | null }>({ ds, chon, doi, so, phu, ic, them, nhanSo = "việc chờ duyệt", duoi, bamDuoi, nhanDuoi, tienDo }: {
  /** #1278 (Bàn Trang chủ, dải trời): vòng tiến độ việc hôm nay quanh avatar, theo id con — 0..1; không có id ⇒ không vẽ vòng */ tienDo?: Record<string, number>;
  ds: T[]; chon?: string | null; doi?: (c: T) => void; /** số việc chờ theo id con */ so?: Record<string, number>;
  /** dòng nhỏ dưới tên theo id con (Trang chủ: «còn 18′») */ phu?: Record<string, string>; /** ô «＋ Thêm con» cuối dải */ them?: () => void;
  /** icon trạng thái nhỏ góc dưới phải avatar (Trang chủ 14/11 .av i: chơi / học / khoá / chưa dùng) */ ic?: Record<string, TenIcon | null>;
  /** chữ đọc màn hình cho số góc trên (Trang chủ: «việc chờ Ba Mẹ») */ nhanSo?: string;
  /** khối dưới tên theo id con (15/11: viên sao «⭐ −20 sao» — lib/so-sao › VienSao) */ duoi?: Record<string, ReactNode>;
  /** #947: bấm khối dưới tên (viên sao) ⇒ việc riêng (mở Ví sao) — khối thành nút riêng, không chọn con */ bamDuoi?: (c: T) => void;
  /** chữ đọc màn hình cho nút khối dưới tên (mặc định «Ví sao của <tên>») */ nhanDuoi?: (c: T) => string;
}) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6, paddingVertical: 6, paddingRight: 8 }} accessibilityRole="tablist">
      {ds.map((x, k) => {
        const on = x.id === chon;
        const n = so?.[x.id] ?? 0;
        const khoiDuoi = duoi?.[x.id] ? (bamDuoi
          // #1062: khối bấm được trông như nút — viền + nền thẻ + bóng Clay nhỏ + mũi «›», không chỉ là viên sao trơn dưới tên
          ? <Pressable onPress={() => bamDuoi(x)} accessibilityRole="button" accessibilityLabel={nhanDuoi ? nhanDuoi(x) : `Ví sao của ${x.ten}`} hitSlop={6}
              style={({ pressed }) => [{ marginTop: -3, minHeight: 32, flexDirection: "row", alignItems: "center", gap: 2, paddingLeft: 3, paddingRight: 6, borderRadius: 16,
                backgroundColor: M.the, borderWidth: 1, borderColor: M.vien, ...KHOI.nho }, pressed && { opacity: 0.7 }]}>
              {duoi[x.id]}<Chu kieu="rat" co={14} mau={M.chu2}>›</Chu></Pressable>
          : <View style={{ marginTop: -3 }}>{duoi[x.id]}</View>) : null;
        // #1263: maxWidth ⇒ tên dài cắt «…» (dong={1}); aria-selected vì react-native-web 0.21 không đổi accessibilityState ra aria-selected (pha #1134 chọn theo [aria-selected])
        const nut = (
          <Pressable key={x.id} onPress={doi ? () => doi(x) : undefined} disabled={!doi} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on}
            accessibilityLabel={[x.ten, n ? `${n} ${nhanSo}` : "", phu?.[x.id] ?? ""].filter(Boolean).join(", ")} style={{ minWidth: 72, maxWidth: 96, alignItems: "center", gap: 5 }}>
            <View style={[{ borderRadius: 34, padding: 3 }, { borderWidth: 3, borderColor: "transparent" }]}>
              {tienDo && tienDo[x.id] !== undefined ? <VongViec tiLe={tienDo[x.id]} /> : null}
              <Avt ten={x.ten} mau={mauCon(x.avatar, k)} co={50} con={x} chon={on} />
              {n ? (
                <View style={{ position: "absolute", right: -4, top: -4, minWidth: 22, height: 22, paddingHorizontal: 5, borderRadius: 11, backgroundColor: M.badge,   // bàn Navy: huy hiệu vàng M.badge #F4C76A, chữ navy (11,4:1)
                  alignItems: "center", justifyContent: "center", borderWidth: 2, borderColor: M.nen }}>
                  <Chu kieu="rat" co={12} mau={M.chu} so>{n}</Chu>
                </View>
              ) : null}
              {ic?.[x.id] ? (
                <View style={{ position: "absolute", right: -2, bottom: -2, width: 22, height: 22, borderRadius: 11, backgroundColor: M.the, alignItems: "center", justifyContent: "center",
                  boxShadow: "0px 2px 4px rgba(0,0,0,0.18)" }}>
                  <IconNet ten={ic[x.id]!} co={14} />
                </View>
              ) : null}
            </View>
            <Chu kieu={on ? "den" : "rat"} co={13} mau={on ? M.chinhInk : M.chu2} dong={1}>{x.ten}</Chu>
            {phu?.[x.id] ? <Chu kieu="dam" co={12} mau={M.chu3} dong={1} style={{ marginTop: -5 }}>{phu[x.id]}</Chu> : null}
            {bamDuoi ? null : khoiDuoi}
          </Pressable>
        );
        // bamDuoi: viên sao nằm NGOÀI nút chọn con (hai nút cạnh nhau, không lồng nhau) ⇒ chạm sao mở Ví sao, chạm ảnh / tên chọn con
        return bamDuoi ? <View key={x.id} style={{ minWidth: 72, alignItems: "center", gap: 2 }}>{nut}{khoiDuoi}</View> : nut;
      })}
      {them ? (
        <Pressable onPress={them} accessibilityRole="button" accessibilityLabel="Thêm con" style={{ width: 72, alignItems: "center", gap: 5 }}>
          <View style={{ margin: 6, width: 50, height: 50, borderRadius: 25, backgroundColor: M.the, alignItems: "center", justifyContent: "center", ...KHOI.nho }}>
            <Icon ten="cong" mau={M.chinhInk} co={22} />
          </View>
          <Chu kieu="rat" co={13} mau={M.chu2} dong={1}>Thêm con</Chu>
        </Pressable>
      ) : null}
    </ScrollView>
  );
}

/** #1278: vòng tiến độ việc hôm nay quanh avatar 50 của DaiCon (Bàn .khung: rãnh nâu nhạt + cung vàng #D9A441, nét 3, bắt đầu từ đỉnh) —
 *  nằm ngoài vòng vàng «đang chọn» của Avt (bán kính 30) nên không chồng lên nhau.
 *  Svg là con TRỰC TIẾP của khung avatar (không bọc View): cổng DE-ANH nhận ra vòng là nền của khung chứa chữ cái / huy hiệu số, như OSo ở Hôm nay. */
function VongViec({ tiLe }: { tiLe: number }) {
  const CO = 68, R = 32.5, chuVi = 2 * Math.PI * R, t = Math.max(0, Math.min(1, tiLe));
  return (
    <Svg width={CO} height={CO} pointerEvents="none" style={{ position: "absolute", left: -6, top: -6, transform: [{ rotate: "-90deg" }] }}>
      <Circle cx={CO / 2} cy={CO / 2} r={R} fill="none" stroke="rgba(120,98,70,0.18)" strokeWidth={3} />
      {t > 0 ? <Circle cx={CO / 2} cy={CO / 2} r={R} fill="none" stroke="#D9A441" strokeWidth={3} strokeLinecap="round" strokeDasharray={`${chuVi * t} ${chuVi}`} /> : null}
    </Svg>
  );
}

/** Hàng chữ cái các con (thiết kế: «B M N K» chồng nhẹ) — dùng ở Thành viên, Mời người nhà, Tài khoản. */
export function ChuCaiCon({ ds, co = 30 }: { ds: { ten: string; avatar?: string | null }[]; co?: number }) {
  return (
    <View style={{ flexDirection: "row" }} accessibilityLabel={ds.map((c) => c.ten).join(", ")}>
      {ds.map((c, k) => (
        <View key={`${c.ten}-${k}`} style={{ marginLeft: k ? -6 : 0, borderRadius: co, borderWidth: 2, borderColor: "#FFFBF5" }}>
          <Avt ten={chuCai(c.ten)} mau={mauCon(c.avatar, k)} co={co} con={c} />
        </View>
      ))}
    </View>
  );
}

/** Ô icon 3D lõm (thiết kế .e / .ic): nền xám lõm, hoặc `nen` riêng (teal nhạt cho Học / AiiRob, cam nhạt cho Giúp Ba Mẹ). */
export function OLomIcon({ ic, co = 40, nen = M.xamSoft }: { ic: TenIcon; co?: number; nen?: string }) {
  return (
    <View style={{ width: co, height: co, borderRadius: Math.round(co * 0.35), backgroundColor: nen, boxShadow: BONG.lom, alignItems: "center", justifyContent: "center" }}>
      <IconNet ten={ic} co={Math.round(co * 0.55)} />
    </View>
  );
}

/** Hàng ô chọn lõm (thiết kế «Con nhận ⭐5 ⭐10 …», «Con đổi bằng …»): ô đang chọn = viên đen đặc chữ sáng (#1061, cùng kiểu ChonSao / Chips). */
export function ChonO<T extends string | number>({ ds, chon, doi, sao }: { ds: { gia: T; chu: string; ic?: TenIcon; nhan?: string }[]; chon: T | null; doi: (v: T) => void; sao?: boolean }) {
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityRole="radiogroup">
      {ds.map((x) => {
        const on = x.gia === chon;
        return (
          <Pressable key={String(x.gia)} onPress={() => doi(x.gia)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={x.nhan ?? (sao ? `${x.chu} sao` : x.chu)}
            style={[{ flexGrow: 1, minWidth: 64, minHeight: 44, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4, paddingHorizontal: 10 },
              // #1061: «được chọn» một kiểu cho mọi nhóm lựa chọn của form việc — viên đen đặc chữ sáng như ChonSao (số sao) / Chips (giờ nhắc, Áp cho)
              on ? { backgroundColor: M.chinh, boxShadow: BONG.ngoc } : { backgroundColor: M.xamSoft, boxShadow: BONG.lom }]}>
            {sao ? <Icon3D ten="sao" co={18} /> : x.ic ? <Icon3D ten={x.ic} co={18} /> : null}
            <Chu kieu="rat" co={14.5} mau={on ? "#FFFBF5" : M.chu}>{x.chu}</Chu>
          </Pressable>
        );
      })}
    </View>
  );
}
