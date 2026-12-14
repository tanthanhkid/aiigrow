// Phần form hồ sơ con dùng chung cho «Lần đầu · bước 1» (bm-thiet-lap-con/01 bm1-ob-ten-con, them-hjjdppuw) và «Thêm con» từ Cả nhà
// (bm-ca-nha/02 them-9ozp26pq): thẻ hồ sơ (chữ cái + màu + «🐓 9 tuổi» theo con giáp — N11, Grow bên phải), «Tên gọi ở nhà», ô «Năm sinh» mở bảng
// bánh xe năm, «Màu của con», thẻ «Mã PIN vào máy · 4 số». Logic lưu nằm ở từng màn.
import { cauLoiAnh } from "./cau-loi-ma";
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { BO_CLAY, BONG, KHOI, MEN } from "./clay";
import { Anh3D, BanhXe, MAU_HO_SO } from "./lan-dau";
import { OPin } from "./ui-s3";
import { chonAnhCon, napThuVienAnh, uriAnh, type AnhChon } from "./anh-con";
import { Avt, BangTruot, Chu, Icon, Icon3D, IconNet, LopMen, M, Nut, Rob, type TenIcon } from "./ui";

/** Con giáp theo năm sinh (âm lịch xấp xỉ theo năm dương — đủ cho thẻ hồ sơ): 2020 ⇒ Tý 🐭, 2017 ⇒ Dậu 🐓. */
const GIAP = [["Tý", "🐭"], ["Sửu", "🐃"], ["Dần", "🐯"], ["Mão", "🐱"], ["Thìn", "🐲"], ["Tỵ", "🐍"], ["Ngọ", "🐴"], ["Mùi", "🐐"], ["Thân", "🐵"], ["Dậu", "🐓"], ["Tuất", "🐶"], ["Hợi", "🐷"]] as const;
export const conGiap = (nam: number) => GIAP[(((nam - 2020) % 12) + 12) % 12];
/** Năm chọn được: bé 3–18 tuổi — cùng luật máy chủ (server/lib/gia-dinh.ts › namSinhHopLe, #1298), không cho chọn năm máy chủ từ chối. */
const namDs = () => { const y = new Date().getFullYear(); return Array.from({ length: 16 }, (_, k) => String(y - 18 + k)); };
/** «2017» ⇒ 2017; chuỗi khác ⇒ null. */
export const namCua = (nam: string) => (/^\d{4}$/.test(nam) ? Number(nam) : null);

/** Pha màu hồ sơ với trắng theo tỉ lệ t (0 = giữ nguyên, 1 = trắng): «#6fa8e8», 0.7 ⇒ «#d3e5f8». */
export const phaTrang = (hex: string, t: number) => "#" + [1, 3, 5].map((k) => {
  const c = parseInt(hex.slice(k, k + 2), 16);
  return Math.round(c + (255 - c) * t).toString(16).padStart(2, "0");
}).join("");
/** Dải loang thẻ hồ sơ theo màu con (bàn bm1-ob-ten-con v31 `.the`: 135deg #D3E5F9 → #A4C9F2 48% → #6fa8e8 với màu xanh dương). */
export const loangHoSo = (dam: string) => [phaTrang(dam, 0.7), phaTrang(dam, 0.37), dam] as const;

/** Thẻ hồ sơ đầu màn: avatar chữ cái viền trắng, tên 22/800, chip «🐓 9 tuổi»; Grow 150 bên phải. */
export function TheHoSoCon({ ten, nam, mau, anh, f, coAnh, boDaLuu, con }: { ten: string; nam: string; mau: number; /** ảnh đại diện (data URI) — có ⇒ thay chữ cái */ anh?: string | null;
  /** form ảnh: bấm nút máy ảnh nhỏ trên ảnh đại diện ⇒ hiện lựa chọn «Chụp ảnh / Chọn từ thư viện / Bỏ ảnh» (bàn bm1-ob-ten-con v26: không còn 2 nút to) */ f?: ReturnType<typeof useAnhForm>;
  /** Con đã có ảnh lưu trên máy chủ (hiện «Bỏ ảnh») */ coAnh?: boolean; boDaLuu?: () => void;
  /** Con đã lưu (Sửa hồ sơ — them-vnl5rmnz): hiện ảnh đại diện đã lưu (#302) */ con?: { id?: string | null; avatar?: string | null } | null }) {
  // #1126: thẻ + avatar đổi theo màu đang chọn (bàn v31) — nền thẻ là dải loang của màu, không còn kem phẳng
  const [dam] = MAU_HO_SO[mau] ?? MAU_HO_SO[0];
  const namSo = namCua(nam);
  const tuoiSo = namSo ? new Date().getFullYear() - namSo : null;
  const tuoi = tuoiSo && tuoiSo >= 1 && tuoiSo <= 25 ? `${tuoiSo} tuổi` : null;
  const tenGon = ten.trim();
  const [mo, setMo] = useState(false);
  const chup = f ? () => setMo((x) => !x) : undefined;
  const chon = (viec: () => void) => () => { setMo(false); viec(); };
  const coBo = !!(f?.anh || coAnh);
  return (
    <View style={{ minHeight: 170, borderRadius: 30, backgroundColor: dam, padding: 18, flexDirection: "row", alignItems: "center", zIndex: mo ? 10 : 0, ...KHOI.the }}>
      <LinearGradient pointerEvents="none" colors={[...loangHoSo(dam)]} locations={[0, 0.48, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, borderRadius: 30 }} />
      {/* cột trái ≤ 44%: tên dài xuống dòng trước khi chạm Grow bên phải (cổng DE-ANH) */}
      <View style={{ gap: 10, alignItems: "flex-start", maxWidth: "44%" }}>
        <Pressable onPress={chup} disabled={!chup} accessibilityRole={chup ? "button" : undefined} accessibilityLabel={chup ? "Đổi ảnh đại diện" : undefined} accessibilityState={chup ? { expanded: mo } : undefined}
          style={{ width: 84, height: 84, borderRadius: 42, borderWidth: 3, borderColor: phaTrang(dam, 0.85), boxShadow: `0px 0px 0px 2px ${M.chu}, 5px 6px 12px rgba(120,98,70,0.28)` }}>
          <Avt ten={tenGon || "?"} mau={dam} co={78} anh={anh} con={con} />
          {chup ? (
            // bàn bm1-ob-ten-con v20: huy hiệu tròn trắng có máy ảnh ở góc dưới phải ảnh đại diện
            <View pointerEvents="none" style={{ position: "absolute", right: -8, bottom: -6, width: 34, height: 34, borderRadius: 17, backgroundColor: M.the, alignItems: "center", justifyContent: "center", boxShadow: BONG.nho }}>
              <IconNet ten="camera" co={18} mau={M.chinh} />
            </View>
          ) : null}
        </Pressable>
        {mo && f ? (
          <View style={{ position: "absolute", left: 0, top: 96, minWidth: 190, borderRadius: 20, backgroundColor: M.the, paddingVertical: 6, boxShadow: BONG.the, zIndex: 20 }} accessibilityRole="menu">
            {([["camera", "Chụp ảnh", f.chup], ["tia", "Chọn từ thư viện", f.chon], ...(coBo ? [["x", "Bỏ ảnh, dùng chữ cái", () => { f.bo(); boDaLuu?.(); }]] : [])] as [TenIcon, string, () => void][]).map(([ic, chu, bam]) => (
              <Pressable key={chu} onPress={chon(bam)} accessibilityRole="menuitem" style={{ minHeight: 44, flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 14 }}>
                <IconNet ten={ic} co={20} mau={M.chinh} /><Chu kieu="rat" co={14}>{chu}</Chu>
              </Pressable>
            ))}
          </View>
        ) : null}
        {/* nền thẻ nay loang màu ⇒ lỗi ảnh nằm trong viên đỏ nhạt cho đủ tương phản (#1126) */}
        {f?.loi ? <View style={{ backgroundColor: M.loiSoft, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 }}><Chu kieu="dam" co={12.5} mau={M.loi}>{f.loi}</Chu></View> : null}
        <Chu kieu="tieu" co={24} mau={M.chu}>{tenGon || "Con nhà mình"}</Chu>
        {tuoi && namSo ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: M.the, borderRadius: 99, paddingHorizontal: 10, paddingVertical: 3, boxShadow: BONG.nho }}
            accessibilityLabel={`${tuoi}, tuổi ${conGiap(namSo)[0]}, theo năm sinh ${namSo}`}>
            <Chu co={13}>{conGiap(namSo)[1]}</Chu><Chu kieu="rat" co={12.5}>{tuoi}</Chu>
          </View>
        ) : null}
      </View>
      <View pointerEvents="none" style={{ position: "absolute", right: 6, bottom: 0, top: 6, width: "48%", alignItems: "flex-end", justifyContent: "flex-end" }}><Rob ten="chi" co={150} /></View>
    </View>
  );
}

/** Ô «Năm sinh» (lõm, «2017 ›» — #302 bỏ «· tuổi Dậu») + bảng bánh xe năm «Chọn 2017». */
export function ONamSinh({ nam, doi }: { nam: string; doi: (nam: string) => void }) {
  const [chon, setChon] = useState<string | null>(null);
  return (
    <View style={{ gap: 6 }}>
      <Chu kieu="rat" co={14} style={{ paddingHorizontal: 4 }}>Năm sinh</Chu>
      <Pressable onPress={() => setChon(nam || String(new Date().getFullYear() - 9))} accessibilityRole="button" accessibilityLabel={`Chọn năm sinh của con${nam ? `, đang là ${nam}` : ""}`}
        style={{ minHeight: 54, borderRadius: 27, backgroundColor: M.ranh, boxShadow: BONG.lom, flexDirection: "row", alignItems: "center", paddingHorizontal: 18 }}>
        <Chu kieu={nam ? "rat" : "dam"} co={nam ? 18 : 16} mau={nam ? M.chu : M.chu3} so style={{ flex: 1 }}>
          {nam || "Chọn năm sinh"}
        </Chu>
        {/* #492 bàn: «2017 ▾» — mũi tên xuống */}
        <View style={{ transform: [{ rotate: "90deg" }] }}><Icon ten="phai" mau={M.chinhInk} co={18} /></View>
      </Pressable>
      <BangTruot mo={chon !== null} dong={() => setChon(null)} tieu="Năm sinh">
        <View style={{ alignItems: "center" }}>
          <View pointerEvents="none" style={{ position: "absolute", left: 0, right: 0, top: 80, height: 40, borderRadius: 14, backgroundColor: M.chinhSoft }} />
          {chon !== null ? <BanhXe ds={namDs()} gia={chon} doi={setChon} nhan="Năm sinh" /> : null}
        </View>
        <Nut chu={`Chọn ${chon ?? ""}`} rong bam={() => { if (chon) doi(chon); setChon(null); }} />
      </BangTruot>
    </View>
  );
}

/** «Màu của con»: 5 chấm tròn 44, chấm đang chọn có vòng ngọc ngoài (thiết kế .mau i.chon). */
export function ChonMauCon({ mau, doi }: { mau: number; doi: (i: number) => void }) {
  return (
    <View style={{ gap: 8 }}>
      <Chu kieu="rat" co={14} style={{ paddingHorizontal: 4 }}>Màu của con</Chu>
      <View style={{ flexDirection: "row", gap: 12, paddingHorizontal: 4 }} accessibilityRole="radiogroup">
        {MAU_HO_SO.map(([m], i) => (
          <Pressable key={m} onPress={() => doi(i)} accessibilityRole="radio" accessibilityState={{ checked: i === mau }} aria-checked={i === mau} accessibilityLabel={`Màu ${i + 1}`}
            style={{ width: 50, height: 50, borderRadius: 25, alignItems: "center", justifyContent: "center", ...(i === mau ? { borderWidth: 3, borderColor: M.dauSach } : {}) }}>
            <View style={{ width: 38, height: 38, borderRadius: 19, backgroundColor: m, boxShadow: BONG.nho }} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

/** Thẻ «Mã PIN vào máy · 4 số»: ô icon lõm khoá, 4 ô PIN lõm, câu dưới; lỗi / nhắc gõ đủ. */
export function ThePinCon({ pin, doi, cau, loi, batBuoc }: { pin: string; doi: (p: string) => void; cau: React.ReactNode; loi: string | null; /** #306: PIN bắt buộc (Lần đầu) — không gợi ý «xoá hết để đặt sau» */ batBuoc?: boolean }) {
  return (
    <View style={{ gap: 10, padding: 14, borderRadius: BO_CLAY.the, backgroundColor: M.the, ...KHOI.the }} accessibilityLabel="Mã PIN vào máy">
      <LopMen men={MEN.the} bo={BO_CLAY.the} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: M.xamSoft, boxShadow: BONG.lom, alignItems: "center", justifyContent: "center" }}><Anh3D ten="khoa" co={24} /></View>
        <Chu kieu="rat" co={15} style={{ flex: 1 }}>Mã PIN vào máy</Chu><Chu kieu="dam" co={12.5} mau={M.chu2}>4 số</Chu>
      </View>
      <OPin gia={pin} doi={doi} nhan="Đặt PIN 4 số" />
      <Chu co={13} mau={M.chu2}>{cau}</Chu>
      {loi && pin.length === 4 ? <Chu kieu="dam" co={13} mau={M.loi}>{loi}</Chu> : pin.length > 0 && pin.length < 4 ? <Chu kieu="dam" co={13} mau={M.chu3}>{batBuoc ? "Gõ đủ 4 số" : "Gõ đủ 4 số, hoặc xoá hết để đặt sau"}</Chu> : null}
    </View>
  );
}

/** Ảnh đại diện đang chọn (chưa lưu — màn gọi `luuAnhCon(id, anh)` sau khi tạo / lưu Con) + hai nút «Chụp ảnh» / «Chọn ảnh» / «Bỏ ảnh». */
export function useAnhForm() {
  const [anh, setAnh] = useState<AnhChon | null>(null);
  const [loi, setLoi] = useState<string | null>(null);
  useEffect(() => { napThuVienAnh().catch(() => {}); }, []);   // nạp sẵn thư viện ảnh (#564) để lúc bấm mở hộp chọn ngay
  const lay = async (nguon: "chup" | "thu-vien") => {
    setLoi(null);
    try { const a = await chonAnhCon(nguon); if (a) setAnh(a); } catch (e) { setLoi(cauLoiAnh(e)); }
  };
  return { anh, uri: anh ? uriAnh(anh) : null, loi, chup: () => lay("chup"), chon: () => lay("thu-vien"), bo: () => setAnh(null) };
}
