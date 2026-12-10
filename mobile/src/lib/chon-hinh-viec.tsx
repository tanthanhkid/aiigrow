// Màn «Chọn hình cho việc» (#1166, Bàn bm-thiet-lap-con › them-468cr8si): ‹ + tiêu đề, ô tìm «Tìm: đàn, bóng, chổi…», chip lọc
// Tất cả · Học · Năng khiếu · Vận động · Giúp Ba Mẹ · Khác, lưới 5 cột theo nhóm (nhãn nhóm + số), đáy: ô hình đang chọn + «Dùng hình này».
// Mở từ ô «Xem tất cả» của form «Ba Mẹ tự thêm» (lib/tu-them-viec) và Sửa việc. Là Modal toàn màn (form có thể nằm trong bảng trượt).
// Ô hình: icon 3D nếu có (icon-3d.ts), không thì icon đặc Phosphor — như Bàn.
import { useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, TextInput, View, useWindowDimensions } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BONG } from "./clay";
import { Chu, F, Icon, Icon3D, M, Nut } from "./ui";
import { hinhTrongKho, locKhoHinh, NHOM_HINH_VIEC, type NhomHinh } from "./kho-hinh";

const LE = 18;
const KHE = 10;
const COT = 5;

export function ChonHinhViec({ mo, hinh, dong, chon }: { mo: boolean; /** mã đang chọn ở form */ hinh: string | null; dong: () => void; /** «Dùng hình này» */ chon: (ma: string) => void }) {
  return (
    <Modal visible={mo} animationType="slide" onRequestClose={dong}>
      {mo ? <Than hinhDau={hinh} dong={dong} chon={chon} /> : null}
    </Modal>
  );
}

function Than({ hinhDau, dong, chon }: { hinhDau: string | null; dong: () => void; chon: (ma: string) => void }) {
  const [tim, setTim] = useState("");
  const [nhom, setNhom] = useState<NhomHinh | null>(null);
  const [dang, setDang] = useState<string | null>(hinhTrongKho(hinhDau)?.ma ?? null);
  const rong = Math.min(useWindowDimensions().width, 520);
  const o = Math.floor((rong - LE * 2 - KHE * (COT - 1)) / COT);
  const ds = locKhoHinh(tim, nhom);
  const dangChon = hinhTrongKho(dang);
  const loc: { gia: NhomHinh | null; chu: string }[] = [{ gia: null, chu: "Tất cả" }, ...NHOM_HINH_VIEC.map((x) => ({ gia: x.gia, chu: x.chu }))];
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: M.nen }}>
      {/* bàn phím iOS không che đáy «Dùng hình này» khi đang tìm (như Man › ui.tsx) */}
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <View style={{ flex: 1, width: "100%", maxWidth: 520, alignSelf: "center" }}>
        <View style={{ paddingHorizontal: LE, paddingTop: 6, gap: 12 }}>
          <Pressable onPress={dong} accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={8} style={{ width: 44, height: 44, justifyContent: "center" }}>
            <Icon ten="trai" co={24} mau={M.chu} />
          </Pressable>
          <Chu kieu="rat" co={26} style={{ letterSpacing: -0.5 }}>Chọn hình cho việc</Chu>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, borderRadius: 25, paddingHorizontal: 18, backgroundColor: M.xamSoft, boxShadow: BONG.lom }}>
            <Icon ten="tim_kiem" co={20} mau={M.chu} />
            <TextInput value={tim} onChangeText={setTim} placeholder="Tìm: đàn, bóng, chổi…" placeholderTextColor={M.chu3} accessibilityLabel="Tìm hình" maxLength={40}
              style={{ flex: 1, minHeight: 48, fontFamily: F.dam7, fontSize: 16, color: M.chu }} />
          </View>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: 8, paddingHorizontal: LE, paddingVertical: 12 }}
          accessibilityRole="tablist">
          {loc.map((x) => {
            const on = x.gia === nhom;
            return (
              <Pressable key={x.chu} onPress={() => setNhom(x.gia)} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} accessibilityLabel={x.chu}
                style={[{ minHeight: 40, paddingHorizontal: 16, borderRadius: 20, justifyContent: "center" },
                  on ? { backgroundColor: M.chu, borderWidth: 2, borderColor: M.diem } : { backgroundColor: M.xamSoft, boxShadow: BONG.lom }]}>
                <Chu kieu="rat" co={14.5} mau={on ? "#FFFBF5" : M.chu}>{x.chu}</Chu>
              </Pressable>
            );
          })}
        </ScrollView>
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingHorizontal: LE, paddingBottom: 24, gap: 8 }} keyboardShouldPersistTaps="handled">
          {ds.length ? NHOM_HINH_VIEC.map((n) => {
            const cua = ds.filter((x) => x.nhom === n.gia);
            if (!cua.length) return null;
            return (
              <View key={n.gia} style={{ gap: 8 }}>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 6, marginTop: 4 }}>
                  <Chu kieu="rat" co={17}>{n.chu}</Chu>
                  <Chu kieu="dam" co={13} mau={M.chu3}>{String(cua.length)}</Chu>
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: KHE }} accessibilityRole="radiogroup" accessibilityLabel={n.chu}>
                  {cua.map((x) => {
                    const on = x.ma === dang;
                    return (
                      <Pressable key={x.ma} onPress={() => setDang(x.ma)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={x.nhan}
                        style={{ width: o, alignItems: "center", gap: 5 }}>
                        <View style={[{ width: o, height: o, borderRadius: 17, alignItems: "center", justifyContent: "center" },
                          on ? { backgroundColor: M.chonSoft, borderWidth: 2, borderColor: M.chinh } : { backgroundColor: M.xamSoft, boxShadow: BONG.lom }]}>
                          <Icon3D ten={x.ic} co={Math.round(o * 0.46)} mau={M.chu} />
                        </View>
                        <Chu kieu="dam" co={11.5} mau={M.chu2} dong={2} style={{ textAlign: "center" }}>{x.nhan}</Chu>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            );
          }) : (
            <Chu kieu="dam" co={14.5} mau={M.chu2} style={{ textAlign: "center", marginTop: 24 }}>{`Chưa có hình cho «${tim.trim()}». Thử chữ khác, vd: đàn, bóng, chổi.`}</Chu>
          )}
        </ScrollView>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: LE, paddingTop: 10, paddingBottom: 12 }}>
          <View accessibilityLabel={dangChon ? `Đang chọn: ${dangChon.nhan}` : "Chưa chọn hình"}
            style={{ width: 58, height: 58, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: M.chonSoft, borderWidth: 2, borderColor: M.chinh }}>
            {dangChon ? <Icon3D ten={dangChon.ic} co={28} mau={M.chu} /> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Nut chu="Dùng hình này" rong tat={!dangChon} bam={() => { if (dangChon) chon(dangChon.ma); }} />
          </View>
        </View>
      </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
