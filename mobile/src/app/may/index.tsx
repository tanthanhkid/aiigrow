// bm2-may-ds «Thiết bị» (#1264, Bàn v25 Nghi 11/12 — trước là «Máy trong nhà», #267 một máy nhiều Con): tiêu đề «Thiết bị» + «N máy · M cần sửa» (đỏ);
// không còn hàng chọn bé, không còn khối giải thích Máy riêng / Máy dùng chung. Có máy chưa bảo vệ ⇒ thẻ cảnh báo đầu màn + «Sửa ngay».
// «Danh sách máy N»: máy cần sửa lên đầu; mỗi máy một thẻ — hình máy (ô tròn lõm), tên, «Bé dùng: …», chấm trạng thái (đỏ «Chưa bảo vệ» ·
// xanh «Đang dùng: <bé>» / «Đang bảo vệ · Chưa ai dùng» · xám câu trạng thái khác), «›» vào chi tiết. Chỉ máy của nhà mình (GET tuan-thu chỉ trả máy
// của nhà). Đáy: «＋ Ghép thêm máy», «Khoá tất cả máy ngay» (them-sll7clha — lib/hang-ngay › BangKhoaMay).
// Dữ liệu: GET tuan-thu + GET gia-dinh (bé) + GET phien-dang (app đang mở — bảng Khoá tất cả máy).
// #1297: mở từ Hồ sơ Con (?con=<bé>) ⇒ «Máy của <bé>» chỉ liệt kê máy bé đó dùng (máy riêng + máy chung có bé), «Khoá tất cả máy» khoá theo bé đó.
// Vào từ Cả nhà › Thiết bị (không ?con) vẫn là danh sách cả nhà, không hàng chọn bé như #1264.
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, View } from "react-native";
import { bm, type GiaDinh, type PhienDang, type TuanThuMay } from "@/lib/api";
import { BONG, KHOI, MEN } from "@/lib/clay";
import { BangKhoaMay, tenGoi, type ConCt } from "@/lib/hang-ngay";
import { LienKet } from "@/lib/lan-dau";
import { cauGo, CHO_CON, maMay, type HienThiMay } from "@/lib/trang-thai-may";
import { appTrenMay, conCuaMay, nganTen as ngan, DauHaiDong, hinhMay, laMayChung, mayCuaCon, type ConNganMay } from "@/lib/may-nhieu-con";
import { ChoTai, Chu, DauSach, gioPhut, Icon3D, LopMen, M, Man, Nut, truoc, useHoanTac, useTai } from "@/lib/ui";

const XANH = "#2f7d4f";   // Bàn .cham (máy ổn)
const dangMo = (m: TuanThuMay) => { const den = m.moKhanCapDen ?? m.moDen ?? null; return !!den && Date.parse(den) > Date.now(); };
const trungTinh = (m: TuanThuMay) => (m.trangThai === "tat_may" || m.trangThai === "chua_co_nhip") && !m.dangGo && !dangMo(m);
/** #657: nhóm theo MỘT trạng thái hiển thị (lib/trang-thai-may.ts) — máy mất mạng không còn lọt «Cần sửa» / «Đang bảo vệ». */
const ma = (m: TuanThuMay): HienThiMay => maMay(m);
/** Thứ tự trong «Danh sách máy»: cần sửa ⇒ đang bảo vệ ⇒ mất mạng ⇒ tắt / đang gỡ. */
const THU_TU: Record<string, number> = { can_sua: 0, bao_ve: 1, mat_mang: 2, tat: 3, dang_go: 3 };
function cauTrangThai(m: TuanThuMay) {
  if (m.dangGo) return cauGo(m) ?? "Đang gỡ AiiGrow khỏi máy này";
  if (m.moKhanCapDen && Date.parse(m.moKhanCapDen) > Date.now()) return `Đang mở khẩn cấp tới ${gioPhut(m.moKhanCapDen)}`;
  if (m.moDen && Date.parse(m.moDen) > Date.now()) return `Đang mở tới ${gioPhut(m.moDen)}`;
  if (ma(m) === "mat_mang") return m.lanCuoi ? `Mất mạng · báo về lần cuối ${truoc(m.lanCuoi)}` : "Chưa nhận được tin từ máy";
  if (ma(m) === "tat") return m.lanCuoi ? `Đang tắt · báo về lần cuối ${truoc(m.lanCuoi)}` : "Chưa nhận được tin từ máy";
  if (m.khoaGiaiTri) return "Đang bảo vệ · Giải trí đang khoá";
  return "Đang bảo vệ";
}

export default function ThietBi() {
  // ?con= (mở từ Hồ sơ Con «Máy của <bé>»): lọc máy bé đó dùng (#1297) + chọn sẵn bé khi «Ghép thêm máy»
  const { con: conVao } = useLocalSearchParams<{ con?: string }>();
  const [khoa, setKhoa] = useState(false);
  const { bao, noi } = useHoanTac();
  const { d, loi, matMang, tai } = useTai(async () => {
    const [tt, g, ph] = await Promise.all([bm.goi<{ ds: TuanThuMay[] }>("tuan-thu"), bm.goi<GiaDinh>("gia-dinh"), bm.goi<{ ds: PhienDang[] }>("phien-dang").catch(() => null)]);
    // khoá theo bé đang có của từng bé — «Khoá tất cả máy» Hoàn tác trả lại đúng khoá cũ (lỗi ⇒ coi như chưa khoá)
    const khoa = await Promise.all(g.con.map((c) => bm.goi<ConCt>(`con/${c.id}`).then((x) => ({ khoa: !!x.khoaNgay, den: x.khoaDen ?? null }), () => null)));
    return { may: tt.ds, con: g.con.map((c, i) => ({ ...c, khoa: khoa[i] })), phien: ph?.ds ?? [] };
  });
  const lui = () => (router.canGoBack() ? router.back() : router.replace("/hom-nay"));
  if (!d) return <Man dau={<DauHaiDong tieu="Thiết bị" lui={lui} />}><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const caNha: ConNganMay[] = d.con.map((c) => ({ id: c.id, ten: c.ten, avatar: c.avatar }));
  const c = conVao ? d.con.find((x) => x.id === String(conVao)) ?? null : null;
  const conGhep = c?.id ?? null;
  const tieu = c ? `Máy của ${tenGoi(c.ten)}` : "Thiết bị";
  const ds = (c ? d.may.filter((m) => mayCuaCon(m, c.id)) : d.may).sort((a, b) => (THU_TU[ma(a)] ?? 4) - (THU_TU[ma(b)] ?? 4));
  const canSua = ds.filter((m) => ma(m) === "can_sua");
  // app đang mở trên từng máy (bảng «Khoá tất cả máy?» nêu app đang mở)
  const appMo = (m: TuanThuMay) => appTrenMay(d.phien, m, conCuaMay(m, caNha).length === 1 ? conCuaMay(m, caNha)[0].id : null);
  // bảng «Khoá tất cả máy?» / «Khoá máy <bé>?»: máy chung = khoá theo bé (bé khác vẫn vào)
  const mayKhoa = ds.map((m) => ({ id: m.id, ten: ngan(m.ten), nen: m.nen, truc: !trungTinh(m), khoaMay: m.khoaMay, dungChung: laMayChung(m),
    conKhac: conCuaMay(m, caNha).filter((x) => x.id !== c?.id).map((x) => tenGoi(x.ten)) }));
  const dang = Object.fromEntries(ds.map((m) => { const p = appMo(m); return [m.id, p ? { chu: `● ${p.tenApp} · đang mở`, mo: true } : null]; }).filter((x) => x[1])) as Record<string, { chu: string; mo: boolean }>;
  const dauSua = canSua[0];
  return (
    <Man noi={noi} tai={tai} dau={<DauHaiDong tieu={tieu} phu={`${ds.length} máy`} phuLoi={canSua.length ? `${canSua.length} cần sửa` : undefined} lui={lui} />}
      day={<>
        <Nut chu="＋ Ghép thêm máy" loai="vien" rong bam={() => router.push({ pathname: "/may/them", params: conGhep ? { con: conGhep } : {} })} />
        {ds.length ? <Nut chu="Khoá tất cả máy ngay" ic="khoa" ic3d rong bam={() => setKhoa(true)} /> : null}
      </>}>
      {dauSua ? (
        // Bàn .bao: máy chưa bảo vệ ⇒ thẻ cảnh báo đầu màn, «Sửa ngay» mở máy đó (bm2-may-m2)
        <View accessibilityRole="alert" style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingLeft: 14, paddingRight: 12, borderRadius: 24, backgroundColor: M.the, ...KHOI.the }}>
          <LopMen men={MEN.the} bo={24} />
          <View style={{ width: 36, height: 36, borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: M.nen, boxShadow: BONG.lom }}>
            <Icon3D ten="canh_bao" mau={M.loi} co={20} />
          </View>
          <Chu kieu="rat" co={14} mau={M.loi} style={{ flex: 1, minWidth: 0, lineHeight: 19 }}>
            {canSua.length > 1 ? `${canSua.length} máy chưa được bảo vệ` : `${ngan(dauSua.ten)} chưa được bảo vệ`}
          </Chu>
          <Nut chu="Sửa ngay" nho bam={() => router.push(`/may/${dauSua.id}`)} nhanDoc={`Sửa ngay ${ngan(dauSua.ten)}`} />
        </View>
      ) : null}
      {ds.length ? (
        <View style={{ gap: 14 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6, marginHorizontal: 6 }}>
            <DauSach mau={M.chu} />
            <Chu kieu="rat" co={15} mau={M.chu}>Danh sách máy</Chu>
            <View style={{ paddingHorizontal: 9, paddingVertical: 2, borderRadius: 10, backgroundColor: M.badge }}><Chu kieu="rat" co={12} mau={M.chu} so>{String(ds.length)}</Chu></View>
          </View>
          {ds.map((m) => <TheMay key={m.id} m={m} con={conCuaMay(m, caNha)} />)}
        </View>
      ) : <Chu kieu="dam" co={14} mau={M.chu2} style={{ marginHorizontal: 6 }}>Chưa có máy nào — ghép bằng mã 6 số, chưa tới 2 phút.</Chu>}
      {ds.length ? null : <LienKet chu="Máy của con cài AiiGrow ở đâu?" bam={() => router.push("/ho-tro")} />}
      <BangKhoaMay mo={khoa} dong={() => setKhoa(false)} con={c?.id ?? null} ten={c ? tenGoi(c.ten) : ""} caNha={c ? undefined : d.con.map((x) => ({ id: x.id, ten: x.ten, khoa: x.khoa }))} may={mayKhoa} dang={dang}
        xong={(chu, hoan) => { bao(chu, () => { hoan().then(tai, tai); }); tai(); }} />
    </Man>
  );
}

/** Bàn .the: ô tròn lõm hình máy · tên · «Bé dùng: …» · chấm trạng thái · «›». */
function TheMay({ m, con }: { m: TuanThuMay; con: ConNganMay[] }) {
  const ok = ma(m) === "bao_ve", loi = ma(m) === "can_sua";
  const ten = ngan(m.ten);
  const ai = m.dangDung ? con.find((x) => x.id === m.dangDung!.id) ?? m.dangDung : null;
  const [cham, chu, mau] = loi ? [M.loi, "Chưa bảo vệ", M.loi]
    // máy đang mở (khẩn cấp / tới giờ) không nói «Đang bảo vệ» — giữ câu «Đang mở … tới HH:MM» như trước #1264
    : ok ? [XANH, dangMo(m) ? cauTrangThai(m) : m.choCon ? CHO_CON : ai ? `Đang dùng: ${tenGoi(ai.ten)}` : m.khoaGiaiTri ? "Đang bảo vệ · Giải trí đang khoá" : "Đang bảo vệ · Chưa ai dùng", M.chu]
    : [M.chu3, cauTrangThai(m), M.chu2];
  return (
    <Pressable onPress={() => router.push(`/may/${m.id}`)} accessibilityRole="button" accessibilityLabel={`${ten}, ${chu}`}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 24, backgroundColor: M.the, ...KHOI.the }}>
        <LopMen men={MEN.the} bo={24} />
        <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: M.nen, alignItems: "center", justifyContent: "center", boxShadow: BONG.lom }}>
          <Icon3D ten={hinhMay(m.nen, con.length >= 2, m.ten)} co={34} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Chu kieu="rat" co={16.5} dong={1}>{ten}</Chu>
          <Chu kieu="dam7" co={12.5} mau={con.length ? M.chu2 : M.canh} dong={1} style={{ marginTop: 2 }}>
            {con.length ? `Bé dùng: ${con.map((x) => tenGoi(x.ten)).join(", ")}` : "Chưa bé nào dùng · chọn bé trong máy"}
          </Chu>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 3, minWidth: 0 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: cham }} />
            <Chu kieu={loi ? "rat" : "dam7"} co={12.5} mau={mau} dong={1} style={{ flexShrink: 1 }}>{chu}</Chu>
          </View>
        </View>
        <Chu kieu="rat" co={20} mau={loi ? M.loi : M.chu2}>›</Chu>
      </View>
    </Pressable>
  );
}
