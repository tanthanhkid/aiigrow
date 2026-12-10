// «Đã gỡ máy» (#1183 — Bàn: Con · Điện thoại › Quy tắc & PIN bước 11): Ba Mẹ nhập «Mã gỡ máy» xong (/tre/ba-me?viec=go) ⇒ máy đã rời gia đình,
// token máy + phiên Con đã bỏ (khiên gỡ). Màn chỉ báo kết quả + hai lối: «Đăng nhập app Ba Mẹ» (/dang-nhap) · «Ghép lại cho con» (/tre/ghep).
import { useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { Rob } from "@/lib/ui";
import { BONG_D, D } from "@/lib/diu";
import { gioCua } from "@/lib/ui-tre";
import { ChuD, DongD, IcO, ManD, NutD, PillD, TieuD } from "@/lib/ui-diu";

const THU = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];

export default function DaGo() {
  // mốc gỡ lấy một lần khi vào màn (không gọi đồng hồ mỗi lần vẽ)
  const [luc] = useState(() => new Date());
  const ngay = `${THU[luc.getDay()]} ${String(luc.getDate()).padStart(2, "0")}/${String(luc.getMonth() + 1).padStart(2, "0")}`;
  return (
    <ManD day={<>
      <NutD chu="Đăng nhập app Ba Mẹ" ic="nguoi" bam={() => router.replace("/dang-nhap")} />
      <NutD chu="Ghép lại cho con" loai="phu" ic="qr" bam={() => router.replace("/tre/ghep")} />
    </>}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 14 }}>
        <IcO ic="tick" co={72} />
        <View style={{ flex: 1, gap: 6 }}>
          <TieuD chu="Đã gỡ máy" />
          <View style={{ alignSelf: "flex-start" }}><PillD chu={`${gioCua(luc.toISOString())} · ${ngay}`} ic="dongho" /></View>
        </View>
      </View>
      <ChuD co={15} mau={D.chu2}>Máy này đã rời khỏi gia đình. AiiGrow không còn quản lý giờ chơi trên máy này.</ChuD>
      <View style={{ gap: 10 }}>
        <DongD ic="nha" tieu="Máy đã rời nhà" phu="Không còn trong danh sách máy của Ba Mẹ" />
        <DongD ic="sao" tieu="Sao của con vẫn giữ" phu="Lưu trong nhà, không mất khi gỡ máy" />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Rob ten="rob-goc" co={96} />
        <View style={{ flex: 1, backgroundColor: D.the, borderRadius: 20, padding: 15, boxShadow: BONG_D.the }}>
          <ChuD kieu="den" co={16}>Muốn dùng lại máy này?</ChuD>
          <ChuD co={13.5} mau={D.chu2}>Đăng nhập app Ba Mẹ, hoặc ghép lại cho con bằng mã ghép máy.</ChuD>
        </View>
      </View>
    </ManD>
  );
}
