// «Điều khoản & Quyền riêng tư» them-yf8dduiy (bàn bm-lan-dau, Nghi thêm 10/12 — #1125): mở từ hai cụm «Điều khoản» / «Quyền riêng tư» ở dòng
// «Tiếp tục là đồng ý …» (Tạo tài khoản Ba Mẹ — lib/lan-dau.tsx › DieuKhoan), `?tab=rieng-tu` mở sẵn tab thứ hai. Đầu màn: lùi + tiêu đề 19; rãnh tab lõm 2 mục;
// danh sách cuộn 5 mục tóm tắt (icon 3D 34, tiêu đề 15 đậm, câu 13); đáy dính: ghi chú «Câu chữ pháp lý chờ AiiLab duyệt» + nút vàng kim «Đã hiểu» ⇒ quay lại màn trước.
// Bàn chỉ vẽ tab Điều khoản; tab Quyền riêng tư cùng khung, 5 mục tóm tắt. Chữ pháp lý đầy đủ chờ AiiLab — đây là bản tóm tắt.
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { Anh3D, INK2 } from "@/lib/lan-dau";
import type { Ten3D } from "@/lib/icon-3d";
import { BONG } from "@/lib/clay";
import { F, Icon, M, Man, Nut } from "@/lib/ui";

type Tab = "dieu-khoan" | "rieng-tu";
type Muc = { ic: Ten3D; tieu: string; chu: string };

const DIEU_KHOAN: Muc[] = [
  { ic: "nguoi", tieu: "Ai dùng tài khoản", chu: "Ba Mẹ tạo tài khoản và quản lý cho con. Con dùng app trên máy của con, không cần tài khoản riêng." },
  { ic: "dongho", tieu: "AiiGrow làm gì", chu: "Giúp Ba Mẹ đặt giờ dùng máy, giao việc, con làm xong nhận sao đổi phút chơi hoặc quà." },
  { ic: "khien", tieu: "Ba Mẹ đồng ý", chu: "Chỉ cài AiiGrow lên máy của con trong nhà mình, và cho con biết máy có AiiGrow." },
  { ic: "khoa", tieu: "Dữ liệu của con", chu: "Giờ dùng máy, app và web con mở, ảnh nộp việc — chỉ Ba Mẹ trong nhà xem được." },
  { ic: "thoat", tieu: "Ngừng dùng", chu: "Ba Mẹ xoá tài khoản bất cứ lúc nào trong Cả nhà › Tài khoản." },
];

const RIENG_TU: Muc[] = [
  { ic: "mat", tieu: "AiiGrow ghi lại gì", chu: "Số điện thoại hoặc tài khoản Google / Facebook của Ba Mẹ; tên gọi, năm sinh của con; giờ dùng máy, app và web con mở; ảnh con nộp việc." },
  { ic: "banhrang", tieu: "Dùng để làm gì", chu: "Chỉ để chạy các tính năng: đặt giờ, chặn app và web, báo cáo cho Ba Mẹ, duyệt việc và đổi sao." },
  { ic: "nguoi", tieu: "Ai xem được", chu: "Ba Mẹ và người lớn được mời vào nhà. Con chỉ thấy phần của mình trên máy của con." },
  { ic: "khoa", tieu: "Giữ an toàn", chu: "Dữ liệu giữa app và máy chủ AiiGrow luôn đi qua kết nối mã hoá." },
  { ic: "thoat", tieu: "Xoá dữ liệu", chu: "Xoá tài khoản trong Cả nhà › Tài khoản. Cần hỗ trợ thêm, Ba Mẹ nhắn AiiGrow." },
];

const TABS: { ma: Tab; chu: string }[] = [{ ma: "dieu-khoan", chu: "Điều khoản" }, { ma: "rieng-tu", chu: "Quyền riêng tư" }];

const lui = () => (router.canGoBack() ? router.back() : router.replace("/tao-tai-khoan"));

export default function DieuKhoanMan() {
  const { tab } = useLocalSearchParams<{ tab?: string }>();
  const [dang, setDang] = useState<Tab>(tab === "rieng-tu" ? "rieng-tu" : "dieu-khoan");
  const ds = dang === "dieu-khoan" ? DIEU_KHOAN : RIENG_TU;
  return (
    <Man dau={(
      <View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 8, paddingRight: 16, minHeight: 48 }}>
          <Pressable onPress={lui} accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={6} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
            <Icon ten="trai" mau={M.chinhInk} co={24} />
          </Pressable>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8}
            style={{ flex: 1, minWidth: 0, fontFamily: F.tieu, fontSize: 19, letterSpacing: -0.3, color: M.chu }}>Điều khoản & Quyền riêng tư</Text>
        </View>
        <View accessibilityRole="tablist" style={{ marginTop: 8, marginHorizontal: 16, marginBottom: 12, height: 50, borderRadius: 25, padding: 5, flexDirection: "row",
          backgroundColor: M.xamSoft, boxShadow: BONG.lom } as never}>
          {TABS.map((x) => {
            const on = x.ma === dang;
            return (
              <Pressable key={x.ma} onPress={() => setDang(x.ma)} accessibilityRole="tab" accessibilityState={{ selected: on }} accessibilityLabel={x.chu}
                style={[{ flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", borderRadius: 20 }, on && { backgroundColor: M.nen, boxShadow: BONG.nho }]}>
                <Text numberOfLines={1} style={{ fontFamily: on ? F.rat : F.dam7, fontSize: 14.5, color: on ? M.chu : INK2 }}>{x.chu}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    )} dayStyle={{ paddingTop: 10, paddingBottom: 18, gap: 6, boxShadow: "0px -10px 16px -10px rgba(120,98,70,0.28)" } as never}
      day={<>
        <Text style={{ textAlign: "center", fontFamily: F.dam, fontSize: 12, color: M.chu3 }}>Câu chữ pháp lý chờ AiiLab duyệt</Text>
        <Nut chu="Đã hiểu" rong lon bam={lui} />
      </>}>
      <Text style={{ marginHorizontal: 4, fontFamily: F.dam, fontSize: 12.5, color: M.chu3 }}>Tóm tắt dễ đọc · bản đầy đủ do AiiLab công bố</Text>
      {ds.map((m) => (
        <View key={m.tieu} style={{ borderRadius: 24, backgroundColor: M.nen, boxShadow: BONG.nho, paddingVertical: 14, paddingHorizontal: 16, flexDirection: "row", gap: 12 }}>
          <View style={{ marginTop: 2 }}><Anh3D ten={m.ic} co={34} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text style={{ fontFamily: F.rat, fontSize: 15, lineHeight: 20, color: M.chu }}>{m.tieu}</Text>
            <Text style={{ marginTop: 3, fontFamily: F.thuong, fontSize: 13, lineHeight: 19, color: "#3a332c" }}>{m.chu}</Text>
          </View>
        </View>
      ))}
    </Man>
  );
}
