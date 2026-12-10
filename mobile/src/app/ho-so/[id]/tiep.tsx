// «Đã tạo hồ sơ <Con> · bước tiếp» (bàn bm-ca-nha them-fi17hb99@v12 — #1129, Nghi 10/12): sau «Thêm con» › «Thiết lập riêng» — Grow «Chào Khang! Còn 6 bước nữa nhé»,
// avatar con, «Đã tạo hồ sơ <Con>» · «PIN vào máy đã đặt», 6 bước ĐÚNG thứ tự như lúc đăng ký (Ghép máy · Việc · Quà · Sao + giờ chơi · App · Web).
// «Bắt đầu: Ghép máy cho <Con>» (hay chạm một bước) ⇒ đi tiếp chuỗi màn Lần đầu (thiet-lap/*, trạng thái lib/thiet-lap) cho đúng bé này, tới «Xong rồi» ⇒ về Cả nhà.
// «Để sau» ⇒ về Cả nhà; bé chưa đi bước nào thì áp sẵn bộ việc theo tuổi + app Grow gợi ý (như trước đây form Thêm con làm) — đã vào chuỗi thì không áp lại.
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, View } from "react-native";
import { bm, type ConChiTiet } from "@/lib/api";
import { tenGoi } from "@/lib/hang-ngay";
import { type AppGoiY } from "@/lib/ghep-may";
import { boTheoTuoi } from "@/lib/s3";
import { appsRobChonSan, datTl, layTl, thanThietLap, xoaTl } from "@/lib/thiet-lap";
import { OLomIcon } from "@/lib/ui-viec";
import { MUA_QUA_BAT } from "@/lib/mua-qua";
import { BONG, KHOI } from "@/lib/clay";
import { BaoLoi, ChoTai, Chu, Icon, M, Man, Nut, Rob, useHoanTac, useLam, useTai, type TenIcon } from "@/lib/ui";

export default function BuocTiep() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { d, loi, matMang, tai } = useTai(() => bm.goi<ConChiTiet & { coPin?: boolean }>(`con/${id}`));
  const { noi } = useHoanTac();                      // nhận câu «báo khi quay về» (vd. «Chưa lưu được ảnh, thử lại sau»)
  const [rong, setRong] = useState(358);             // bề ngang khối đầu màn: Grow co lại ở màn hẹp để không đè bong bóng / ảnh chữ con
  const de = useLam();
  if (!d) return <Man><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const ten = tenGoi(d.ten);
  const buoc: [TenIcon, string, string, string][] = [
    ["laptop", `Ghép máy cho ${ten}`, "Máy riêng hoặc máy dùng chung", `/thiet-lap/ghep?con=${id}&nguon=lan-dau&sau=mau`],
    ["lich", `Việc mỗi ngày của ${ten}`, "Học · Vận động · Giúp Ba Mẹ", "/thiet-lap/mau"],
    ["qua", `Quà của ${ten}`, MUA_QUA_BAT ? "Voucher hoặc Ba Mẹ tự điền" : "Ba Mẹ tự điền", "/thiet-lap/qua"],
    ["sao", "Sao và giờ chơi", "1 sao = 1 phút · sao khởi đầu", "/thiet-lap/gio"],
    ["khien", `App cho ${ten}`, "Mở hết hoặc Theo danh sách", "/thiet-lap/app"],
    ["web", `Web cho ${ten}`, "Chọn web con được vào", "/thiet-lap/web"],
  ];
  // vào chuỗi Lần đầu cho bé này: bắt đầu sạch (không mang lựa chọn của bé khác), sao khởi đầu 0 như form Thêm con; «Xong rồi» đưa về Cả nhà
  const vao = (den: string) => {
    if (layTl().conId !== id) { xoaTl(); datTl({ conId: id, tenCon: d.ten, namSinh: d.namSinh, daLuu: [], saoKhoiDau: 0, veCaNha: true }); }
    router.push(den as never);
  };
  const deSau = () => de.lam(async () => {
    if (layTl().conId !== id) {
      // chưa đi bước nào ⇒ áp sẵn như form Thêm con cũ (lỗi không chặn — Ba Mẹ chỉnh ở Hồ sơ / App & web)
      const tuoi = d.namSinh ? new Date().getFullYear() - d.namSinh : null;
      const chip = tuoi === null ? null : tuoi <= 5 ? 0 : tuoi <= 7 ? 1 : tuoi <= 9 ? 2 : tuoi <= 12 ? 3 : 4;
      const apps = await bm.goi<{ ds: AppGoiY[] }>(`app-goi-y?con=${encodeURIComponent(id)}`).then((r) => appsRobChonSan(r.ds), () => undefined);
      await Promise.allSettled([
        bm.goi("thiet-lap", thanThietLap({ conId: id, ...(apps ? { apps } : {}) })),
        bm.goi("nhiem-vu/bo", { bo: boTheoTuoi(chip), con: id }),
      ]);
    }
    router.replace("/cai-dat");
  });
  return (
    <Man noi={noi} day={<View style={{ gap: 2 }}>
      <BaoLoi loi={de.loi} />
      <Nut chu={`Bắt đầu: Ghép máy cho ${ten}`} rong bam={() => vao(buoc[0][3])} />
      <Pressable onPress={deSau} disabled={de.dangChay} accessibilityRole="button" style={{ minHeight: 46, alignItems: "center", justifyContent: "center" }}>
        <Chu kieu="rat" co={15} mau={M.chu2}>Để sau</Chu>
      </Pressable>
    </View>}>
      {/* bàn them-fi17hb99@v8: bong bóng trái (3 dòng) · Grow giữa-phải · ảnh chữ con góc phải — Grow đứng sau mép bong bóng, chữ không đè ảnh */}
      <View style={{ height: 170 }} onLayout={(e) => setRong(e.nativeEvent.layout.width)}>
        <View style={{ position: "absolute", left: 130, bottom: 0 }}><Rob ten="xong" co={Math.max(90, Math.min(150, rong - 130 - 64))} /></View>
        <View style={{ position: "absolute", left: 0, top: 40, maxWidth: 134, paddingVertical: 10, paddingHorizontal: 14, borderTopLeftRadius: 20, borderTopRightRadius: 20,
          borderBottomRightRadius: 20, borderBottomLeftRadius: 6, backgroundColor: M.the, ...KHOI.the }}>
          <Chu kieu="rat" co={14} style={{ lineHeight: 19 }}>{`Chào ${ten}! Còn ${buoc.length} bước nữa nhé`}</Chu>
        </View>
        <View style={{ position: "absolute", right: 0, top: 56, width: 60, height: 60, borderRadius: 30, backgroundColor: "#0A1629", alignItems: "center", justifyContent: "center",
          boxShadow: `${BONG.nho}, inset 0px 0px 0px 2px rgba(217,174,87,0.85)` }}>
          <Chu kieu="tieu" co={26} mau={M.diem}>{ten.split(/\s+/).pop()?.charAt(0).toUpperCase() ?? "?"}</Chu>
        </View>
      </View>
      <View style={{ alignItems: "center", gap: 2 }}>
        <Chu kieu="rat" co={24} style={{ letterSpacing: -0.4, textAlign: "center" }}>{`Đã tạo hồ sơ ${ten}`}</Chu>
        <Chu kieu="dam" co={14} mau={M.chu2}>{d.coPin ? "PIN vào máy đã đặt" : "Chưa đặt PIN vào máy"}</Chu>
      </View>
      <View style={[{ paddingVertical: 4, paddingHorizontal: 12, borderRadius: 28, backgroundColor: M.the }, KHOI.the]}>
        {buoc.map(([ic, tieu, phu, den], k) => (
          <Pressable key={den} onPress={() => vao(den)} accessibilityRole="button" accessibilityLabel={`Bước ${k + 1}: ${tieu}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, borderTopWidth: k ? 1.5 : 0, borderTopColor: M.vien }}>
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: M.chinh, alignItems: "center", justifyContent: "center" }}>
              <Chu kieu="rat" co={12.5} mau={M.diem}>{String(k + 1)}</Chu>
            </View>
            <OLomIcon ic={ic} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Chu kieu="rat" co={15} dong={1}>{tieu}</Chu>
              <Chu kieu="dam" co={12.5} mau={M.chu3} dong={1}>{phu}</Chu>
            </View>
            <Icon ten="phai" co={18} mau={M.chinhInk} />
          </Pressable>
        ))}
      </View>
    </Man>
  );
}
