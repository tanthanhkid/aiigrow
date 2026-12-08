// them-9ozp26pq «Thêm con» từ tab Cả nhà (thiết kế chốt 14/11 bm-ca-nha/02): cùng form hồ sơ với bước Lần đầu (lib/form-ho-so.tsx) — thẻ hồ sơ
// «K · Khang · 🐓 9 tuổi» + Grow, «Tên gọi ở nhà», «Năm sinh» (bảng bánh xe, «2017 · tuổi Dậu»), «Màu của con», thẻ «Mã PIN vào máy · 4 số»,
// «Lưu hồ sơ <tên>» ⇒ POST con {ten, namSinh, avatar, pin} ⇒ (#420, nhà đã có con khác) «Giống <con trước>?» (thiet-lap/giong) ⇒ «Đã tạo hồ sơ · bước tiếp» (bm-ca-nha/03, ho-so/[id]/tiep).
// #306 (PIN bắt buộc khi thêm con) + bàn them-9ozp26pq@v5: phải gõ đủ PIN 4 số mới lưu được.
// #751: năm sinh bắt buộc (máy chủ cần tuổi bé để cảnh báo trang 13+).
// Grow cài sẵn giờ chơi + bộ việc theo tuổi (tuổi tính từ năm sinh; chưa chọn năm ⇒ bộ Tự lập).
// #965: Ba Mẹ chọn «Sao ban đầu» (0…200, bước 10, mặc định 0 — trước đây máy chủ tự tặng 30) và «Mỗi ngày chơi bao lâu?» (gợi ý sẵn 60 / 90 phút,
// chơi liền 30 phút rồi nghỉ — lib/gioi-han-ui › ChonGioiHan; không còn «Không giới hạn» khi Ba Mẹ chưa chọn) — gửi trong CÙNG lời POST con.
import { useRef, useState } from "react";
import { View } from "react-native";
import { router } from "expo-router";
import { bm } from "@/lib/api";
import { type AppGoiY } from "@/lib/ghep-may";
import { appsRobChonSan, thanThietLap } from "@/lib/thiet-lap";
import { ChonMauCon, namCua, ONamSinh, TheHoSoCon, ThePinCon, useAnhForm } from "@/lib/form-ho-so";
import { CHUA_LUU_ANH, dongBoAnhCon } from "@/lib/anh-con";
import { OLom } from "@/lib/lan-dau";
import { boTheoTuoi, kiemPin } from "@/lib/s3";
import { GIOI_HAN_MD, thanGioiHan, type GioiHan } from "@/lib/gioi-han";
import { ChonGioiHan, NutTron } from "@/lib/gioi-han-ui";
import { doiSaoKhoiDau, SAO_KHOI_DAU_TOI_DA } from "@/lib/so-sao";
import { KHOI } from "@/lib/clay";
import { BaoLoi, baoKhiVe, Chu, IconNet, M, Man, Nut, useLam } from "@/lib/ui";

/** Tuổi ⇒ chỉ số chip tuổi của bộ việc (4–5 · 6–7 · 8–9 · 10–12 · 13+); chưa có năm sinh ⇒ null. */
const chipTuNam = (nam: number | null) => {
  if (!nam) return null;
  const t = new Date().getFullYear() - nam;
  return t <= 5 ? 0 : t <= 7 ? 1 : t <= 9 ? 2 : t <= 12 ? 3 : 4;
};

export default function ThemCon() {
  const [ten, setTen] = useState("");
  const [nam, setNam] = useState("");
  const [mau, setMau] = useState(0);
  const [pin, setPin] = useState("");
  const af = useAnhForm();
  const { lam, loi, dangChay } = useLam();
  const tenGon = ten.trim();
  // #996: ô là «Tên gọi ở nhà» ⇒ câu nhắc dùng nguyên tên Ba Mẹ gõ («Test 05-12» không thành «05-12»)
  const goi = tenGon;
  const namSinh = namCua(nam);
  const tuoi = chipTuNam(namSinh);
  const loiPin = kiemPin(pin, null, namSinh);
  const [sao, setSao] = useState(0);
  const saoMoi = useRef(0);          // bấm −/+ liên tiếp rất nhanh không mất bước
  const doiSao = (h: 1 | -1) => { const n = doiSaoKhoiDau(saoMoi.current, h); saoMoi.current = n; setSao(n); };
  const [gh, setGh] = useState<GioiHan>(GIOI_HAN_MD);
  const [ghLoi, setGhLoi] = useState<string | null>(null);
  const [conId, setConId] = useState<string | null>(null);   // đã tạo (lời đáp lỗi sau đó) ⇒ bấm lại chỉ sửa Con này, không tạo Con thứ hai
  const tao = () => lam(async () => {
    // POST con tạo Con + PIN trong MỘT lời (PIN sai ⇒ không tạo gì). Đã tạo (lỗi ở bước sau) ⇒ bấm lại không tạo Con thứ hai.
    const id = conId ?? (await bm.goi<{ id: string }>("con", { ten: tenGon, namSinh, avatar: `mau-${mau}`, pin, saoKhoiDau: sao, ...thanGioiHan(gh) })).id;
    setConId(id);
    // ảnh lỗi KHÔNG chặn: hồ sơ đã tạo, báo «Chưa lưu được ảnh» ở màn kế rồi đi tiếp (Ba Mẹ thêm ảnh ở Sửa hồ sơ)
    const anhKq = await dongBoAnhCon(id, af.anh);
    if (!anhKq.ok) baoKhiVe(CHUA_LUU_ANH);
    // «Grow cài sẵn giờ chơi, nhiệm vụ theo tuổi»: mặc định như bước Lần đầu + bộ việc hợp chip tuổi; lỗi không chặn (Ba Mẹ chỉnh ở Hồ sơ)
    // Thiết kế không có bước Chọn app ⇒ áp sẵn app Grow gợi ý hợp tuổi (như Lần đầu) để máy ghép xong không phải xin duyệt từng app; Ba Mẹ sửa ở App & web.
    const layApps = () => bm.goi<{ ds: AppGoiY[] }>(`app-goi-y?con=${encodeURIComponent(id)}`).then((r) => appsRobChonSan(r.ds));
    // Lỗi lấy app gợi ý KHÔNG nuốt: Con đã tạo (conId) nên báo lỗi, Ba Mẹ bấm lại chỉ làm tiếp bước này — không để Con nằm không có app nào mà im lặng.
    const apps = await layApps().catch(() => new Promise((r) => setTimeout(r, 600)).then(layApps));
    await Promise.allSettled([
      bm.goi("thiet-lap", thanThietLap({ conId: id, ...(apps ? { apps } : {}) })),
      bm.goi("nhiem-vu/bo", { bo: boTheoTuoi(tuoi), con: id }),
    ]);
    // #420: nhà đã có con khác ⇒ «Giống <con trước>» / «Thiết lập riêng» (màn giong tự đi thẳng «bước tiếp» khi nhà chưa có con nào khác)
    router.replace({ pathname: "/thiet-lap/giong", params: { con: id, nguon: "them" } });
  });
  // #1001: nói hết các ô còn thiếu (không chỉ ô đầu), và cả khi nút mờ vì PIN / giờ chơi sai
  const dsThieu = [!tenGon && "tên gọi", !namSinh && "năm sinh", pin.length < 4 && "PIN 4 số"].filter(Boolean) as string[];
  const thieu = dsThieu.length ? `Cần ${dsThieu.join(", ")} để lưu` : loiPin ? "Sửa PIN để lưu" : ghLoi ? `Sửa giờ chơi để lưu · ${ghLoi}` : null;
  const chuaGo = !ten && !nam && !pin;   // form vừa mở: nhắc màu trung tính, chưa phải lỗi
  return (
    <Man lui={{ chu: "", ve: "/cai-dat" }} tieu="Thêm con"
      day={<><BaoLoi loi={loi} />
        {/* #1001: nút Lưu mờ vì còn thiếu ô bắt buộc ⇒ nói rõ thiếu gì (như nút Trừ sao #996), không để Ba Mẹ đoán */}
        {thieu ? <Chu kieu="dam" co={13.5} mau={chuaGo ? M.chu2 : M.canh} style={{ textAlign: "center" }}>{thieu}</Chu> : null}
        <Nut chu={`Lưu hồ sơ ${tenGon || "con"}`} rong dangChay={dangChay} tat={!!thieu} bam={tao} /></>}>
      <TheHoSoCon ten={ten} nam={nam} mau={mau} anh={af.uri} f={af} />
      <OLom nhan="Tên gọi ở nhà" value={ten} onChangeText={setTen} placeholder="Khang" maxLength={30} autoComplete="off" />
      <ONamSinh nam={nam} doi={setNam} />
      {namSinh ? null : <Chu kieu="rat" co={13} mau={M.chu2}>Chọn năm sinh để AiiGrow gợi ý việc hợp tuổi và nhắc Ba Mẹ khi con xin trang từ 13 tuổi.</Chu>}
      <ChonMauCon mau={mau} doi={setMau} />
      <ThePinCon pin={pin} doi={setPin} loi={loiPin} batBuoc cau={<><Chu kieu="rat" co={13} mau={M_CHU_NGOC}>{`${goi || "Con"} dùng PIN này để vào máy.`}</Chu> Không dùng ngày sinh.</>} />
      <View style={{ borderRadius: 28, backgroundColor: M.the, paddingHorizontal: 16, paddingVertical: 14, gap: 8, ...KHOI.the }}>
        <Chu kieu="rat" co={15}>Sao ban đầu</Chu>
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
          <NutTron dau="−" nhan="Bớt 10 sao" bam={() => doiSao(-1)} tat={sao <= 0} />
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }} accessibilityLabel={`${sao} sao ban đầu`}>
            <IconNet ten="sao" co={24} mau={M.diem} /><Chu kieu="rat" co={30} so>{String(sao)}</Chu>
          </View>
          <NutTron dau="+" nhan="Thêm 10 sao" bam={() => doiSao(1)} tat={sao >= SAO_KHOI_DAU_TOI_DA} />
        </View>
        <Chu co={12.5} mau={M.chu2}>{sao ? `${goi || "Con"} có sẵn ${sao} sao · 1 sao = chơi 1 phút` : `${goi || "Con"} bắt đầu từ 0 sao, làm nhiệm vụ để có sao · 1 sao = chơi 1 phút`}</Chu>
      </View>
      <ChonGioiHan gt={gh} doi={(g, l) => { setGh(g); setGhLoi(l); }} />
    </Man>
  );
}

/** Chữ đậm ngọc trong câu PIN (thiết kế: «Khang dùng PIN này để vào máy.» màu #0A1629). */
const M_CHU_NGOC = M.chinhInk;
