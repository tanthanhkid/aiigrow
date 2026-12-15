import { useState } from "react";
import { router } from "expo-router";
import { bm, chuanHoaTen, LoiApi, type GiaDinh } from "@/lib/api";
import { ChonMauCon, namCua, ONamSinh, TheHoSoCon, ThePinCon, useAnhForm } from "@/lib/form-ho-so";
import { CHUA_LUU_ANH, dongBoAnhCon } from "@/lib/anh-con";
import { OLom } from "@/lib/lan-dau";
import { type AppGoiY } from "@/lib/ghep-may";
import { appsRobChonSan, thanThietLap } from "@/lib/thiet-lap";
import { boTheoTuoi, kiemPin } from "@/lib/s3";
import { GIOI_HAN_MD, thanGioiHan } from "@/lib/gioi-han";
import { Pressable, View } from "react-native";
import { BaoLoi, baoKhiVe, Chu, M, Man, Nut, useLam, useTai } from "@/lib/ui";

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
  const loiPin = kiemPin(pin, null, namSinh);
  const [conId, setConId] = useState<string | null>(null);   // đã tạo (lời đáp lỗi sau đó) ⇒ bấm lại chỉ sửa Con này, không tạo Con thứ hai
  // #1324: tên trùng bé đã có ⇒ báo «Đã có bé tên này — mở hồ sơ bé?» ngay dưới ô tên, nút Lưu tắt (không đi tiếp như đã thêm bé mới)
  const g = useTai(() => bm.goi<GiaDinh>("gia-dinh").catch(() => null));
  const khoaTen = (t: string) => chuanHoaTen(t).toLowerCase();
  const [trungMayChu, setTrungMayChu] = useState<string | null>(null);   // máy chủ báo ten_trung (danh sách bé chưa tải / vừa có bé mới) ⇒ tên đã gõ
  const beTrung = tenGon ? g.d?.con.find((c) => c.id !== conId && khoaTen(c.ten) === khoaTen(tenGon)) : undefined;
  const trung = !!beTrung || (!!trungMayChu && khoaTen(trungMayChu) === khoaTen(tenGon));
  const tao = () => lam(async () => {
    // POST con tạo Con + PIN trong MỘT lời (PIN sai ⇒ không tạo gì). Đã tạo (lỗi ở bước sau) ⇒ bấm lại không tạo Con thứ hai.
    const id = conId ?? (await bm.goi<{ id: string }>("con", { ten: tenGon, namSinh, avatar: `mau-${mau}`, pin, saoKhoiDau: 0, ...thanGioiHan(GIOI_HAN_MD) }).catch((e) => {
      if (e instanceof LoiApi && e.ma === "ten_trung") { setTrungMayChu(tenGon); void g.tai(); return null; }
      throw e;
    }))?.id;
    if (!id) return;
    setConId(id);
    // ảnh lỗi KHÔNG chặn: hồ sơ đã tạo, báo «Chưa lưu được ảnh» ở màn kế rồi đi tiếp (Ba Mẹ thêm ảnh ở Sửa hồ sơ)
    const anhKq = await dongBoAnhCon(id, af.anh);
    if (!anhKq.ok) baoKhiVe(CHUA_LUU_ANH);
    // «Grow cài sẵn nhiệm vụ theo tuổi» + app Grow gợi ý hợp tuổi (máy ghép xong không phải xin duyệt từng app); Ba Mẹ đổi ở 6 bước / App & web.
    const layApps = () => bm.goi<{ ds: AppGoiY[] }>(`app-goi-y?con=${encodeURIComponent(id)}`).then((r) => appsRobChonSan(r.ds));
    // Lỗi lấy app gợi ý KHÔNG nuốt: Con đã tạo (conId) nên báo lỗi, Ba Mẹ bấm lại chỉ làm tiếp bước này — không để Con nằm không có app nào mà im lặng.
    const apps = await layApps().catch(() => new Promise((r) => setTimeout(r, 600)).then(layApps));
    await Promise.allSettled([
      bm.goi("thiet-lap", thanThietLap({ conId: id, ...(apps ? { apps } : {}) })),
      bm.goi("nhiem-vu/bo", { bo: boTheoTuoi(chipTuNam(namSinh)), con: id }),
    ]);
    // #420: nhà đã có con khác ⇒ «Giống <con trước>» / «Thiết lập riêng» (màn giong tự đi thẳng «bước tiếp» khi nhà chưa có con nào khác)
    router.replace({ pathname: "/thiet-lap/giong", params: { con: id, nguon: "them" } });
  });
  // #1001: nói hết các ô còn thiếu (không chỉ ô đầu), và cả khi nút mờ vì PIN sai
  const dsThieu = [!tenGon && "tên gọi", !namSinh && "năm sinh", pin.length < 4 && "PIN 4 số"].filter(Boolean) as string[];
  // #1324: tên trùng nói trước (ô khác có điền đủ cũng không lưu được)
  const thieu = trung ? "Đổi tên khác để thêm bé mới" : dsThieu.length ? `Cần ${dsThieu.join(", ")} để lưu` : loiPin ? "Sửa PIN để lưu" : null;
  const chuaGo = !ten && !nam && !pin;   // form vừa mở: nhắc màu trung tính, chưa phải lỗi
  return (
    <Man lui={{ chu: "", ve: "/cai-dat" }} tieu="Thêm con"
      day={<><BaoLoi loi={loi} />
        {/* #1001: nút Lưu mờ vì còn thiếu ô bắt buộc ⇒ nói rõ thiếu gì (như nút Trừ sao #996), không để Ba Mẹ đoán */}
        {thieu ? <Chu kieu="dam" co={13.5} mau={chuaGo ? M.chu2 : M.canh} style={{ textAlign: "center" }}>{thieu}</Chu> : null}
        <Nut chu={`Lưu hồ sơ ${tenGon || "con"}`} rong dangChay={dangChay} tat={!!thieu} bam={tao} /></>}>
      <TheHoSoCon ten={ten} nam={nam} mau={mau} anh={af.uri} f={af} />
      <OLom nhan="Tên gọi ở nhà" value={ten} onChangeText={setTen} placeholder="Khang" maxLength={30} autoComplete="off" />
      {trung ? (
        <View accessibilityRole="alert" style={{ gap: 2, marginTop: -4 }}>
          <Chu kieu="rat" co={13.5} mau={M.canh}>Đã có bé tên này — mở hồ sơ bé?</Chu>
          {beTrung ? (
            <Pressable onPress={() => router.push(`/ho-so/${beTrung.id}` as never)} accessibilityRole="link" hitSlop={8} style={{ minHeight: 32, justifyContent: "center", alignSelf: "flex-start" }}>
              <Chu kieu="rat" co={14} mau={M.lienKet}>{`Mở hồ sơ ${chuanHoaTen(beTrung.ten)} ›`}</Chu>
            </Pressable>
          ) : null}
        </View>
      ) : null}
      <ONamSinh nam={nam} doi={setNam} />
      {namSinh ? null : <Chu kieu="rat" co={13} mau={M.chu2}>Chọn năm sinh để AiiGrow gợi ý việc hợp tuổi và nhắc Ba Mẹ khi con xin trang từ 13 tuổi.</Chu>}
      <ChonMauCon mau={mau} doi={setMau} />
      <ThePinCon pin={pin} doi={setPin} loi={loiPin} batBuoc cau={<><Chu kieu="rat" co={13} mau={M_CHU_NGOC}>{`${goi || "Con"} dùng PIN này để vào máy.`}</Chu> Không dùng ngày sinh.</>} />
    </Man>
  );
}

/** Chữ đậm ngọc trong câu PIN (thiết kế: «Khang dùng PIN này để vào máy.» màu #0A1629). */
const M_CHU_NGOC = M.chinhInk;
