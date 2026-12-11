// bm2-may-ds / bm1-may-ds «Máy trong nhà» (thiết kế chốt 15/11, #267 một máy nhiều Con): tiêu đề «Máy trong nhà · N máy · M bé», dải lọc
// «Tất cả / <từng bé>» (?con = bé chọn sẵn); máy chia nhóm «Cần sửa N» (chưa bảo vệ — lên đầu) · «Đang bảo vệ N» · «Đang tắt N»; mỗi máy một thẻ —
// hình máy, tên, hàng «ai dùng» (máy riêng: avatar + tên + «Máy riêng»; máy chung: avatar chồng + «2 bé · đang dùng: <bé>»), ô trạng thái
// (xanh: «● <bé> · <app> · đang mở» + «còn N sao = N phút chơi»; đào: «! <lỗi>» + «Sửa <máy> trong N bước ›»). Đáy: «+ Ghép thêm máy»,
// «Khoá tất cả máy ngay» (them-sll7clha — lib/hang-ngay › BangKhoaMay), ghi chú luật đi theo bé. Dữ liệu: GET tuan-thu (conDs, dangDung) +
// GET gia-dinh (sao từng bé = soDu) + GET phien-dang (app đang mở).
import { docBoSo } from "@/lib/quy-doi-sao";
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, View } from "react-native";
import { bm, type GiaDinh, type PhienDang, type TuanThuMay } from "@/lib/api";
import { BONG, KHOI, MEN } from "@/lib/clay";
import { BangKhoaMay, tenGoi, type ConCt } from "@/lib/hang-ngay";
import { LienKet } from "@/lib/lan-dau";
import { HangChonBe } from "@/lib/ui-chung";
import { GiaiThichMay } from "@/lib/ui-bm3";
import { cauGo, maMay, type HienThiMay } from "@/lib/trang-thai-may";
import { appTrenMay, AvtCon, CapAvt, cauDangDung, conCuaMay, gioVao, nganTen as ngan, DauHaiDong, hinhMay, laMayChung, laMotCon, mayCuaCon, type ConNganMay } from "@/lib/may-nhieu-con";
import { ChoTai, Chu, gioPhut, Icon3D, LopMen, M, Man, Nut, truoc, useHoanTac, useTai } from "@/lib/ui";

const dangMo = (m: TuanThuMay) => { const den = m.moKhanCapDen ?? m.moDen ?? null; return !!den && Date.parse(den) > Date.now(); };
const trungTinh = (m: TuanThuMay) => (m.trangThai === "tat_may" || m.trangThai === "chua_co_nhip") && !m.dangGo && !dangMo(m);
/** #657: nhóm theo MỘT trạng thái hiển thị (lib/trang-thai-may.ts) — máy mất mạng không còn lọt «Cần sửa» / «Đang bảo vệ». */
const ma = (m: TuanThuMay): HienThiMay => maMay(m);
function cauTrangThai(m: TuanThuMay) {
  if (m.dangGo) return cauGo(m) ?? "Đang gỡ AiiGrow khỏi máy này";
  if (m.moKhanCapDen && Date.parse(m.moKhanCapDen) > Date.now()) return `Đang mở khẩn cấp tới ${gioPhut(m.moKhanCapDen)}`;
  if (m.moDen && Date.parse(m.moDen) > Date.now()) return `Đang mở tới ${gioPhut(m.moDen)}`;
  if (ma(m) === "mat_mang") return m.lanCuoi ? `Mất mạng · báo về lần cuối ${truoc(m.lanCuoi)}` : "Chưa nhận được tin từ máy";
  if (ma(m) === "tat") return m.lanCuoi ? `Đang tắt · báo về lần cuối ${truoc(m.lanCuoi)}` : "Chưa nhận được tin từ máy";
  if (m.trangThai === "lech_chuan") return m.vanDe[0]?.cauBaMe ?? "Máy đang lệch chuẩn";
  if (m.baoVe === "mot_phan" || (m.baoVe === "chua" && m.baoVeThieu?.length)) return m.baoVeThieu?.[0]?.ten ?? m.baoVeCau ?? "Còn thiếu quyền bảo vệ";
  if (m.khoaGiaiTri) return "Giải trí đang khoá";
  return `Đồng bộ ${truoc(m.lanCuoi) || "vừa xong"}`;
}

/** Việc cần sửa của máy «Cần sửa»: lệch chuẩn ⇒ vấn đề tuân thủ, thiếu quyền ⇒ quyền thiếu đầu tiên. */
function cauSua(m: TuanThuMay) {
  // #1072: iPhone «Chưa bảo vệ» có mục thiếu (Thời gian sử dụng chưa được cho phép) — nói đúng việc đó, không «lệch chuẩn»
  if (m.baoVe === "mot_phan" || (m.baoVe === "chua" && m.baoVeThieu?.length)) return m.baoVeThieu?.[0]?.ten ?? m.baoVeCau ?? "Còn thiếu quyền bảo vệ";
  return m.vanDe[0]?.cauBaMe ?? "Máy đang lệch chuẩn";
}

export default function MayTrongNha() {
  const { con: conVao } = useLocalSearchParams<{ con?: string }>();
  const [loc, setLoc] = useState<string | null>(conVao ? String(conVao) : null);
  const [khoa, setKhoa] = useState(false);
  const { bao, noi } = useHoanTac();
  const { d, loi, matMang, tai } = useTai(async () => {
    const [tt, g, ph] = await Promise.all([bm.goi<{ ds: TuanThuMay[] }>("tuan-thu"), bm.goi<GiaDinh>("gia-dinh"), bm.goi<{ ds: PhienDang[] }>("phien-dang").catch(() => null)]);
    // khoá theo bé đang có của từng bé — «Khoá tất cả máy» Hoàn tác trả lại đúng khoá cũ (lỗi ⇒ coi như chưa khoá)
    const khoa = await Promise.all(g.con.map((c) => bm.goi<ConCt>(`con/${c.id}`).then((x) => ({ khoa: !!x.khoaNgay, den: x.khoaDen ?? null }), () => null)));
    return { may: tt.ds, con: g.con.map((c, i) => ({ ...c, khoa: khoa[i] })), phien: ph?.ds ?? [] };
  });
  const lui = () => (router.canGoBack() ? router.back() : router.replace("/hom-nay"));
  if (!d) return <Man dau={<DauHaiDong tieu="Máy trong nhà" lui={lui} />}><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const caNha: ConNganMay[] = d.con.map((c) => ({ id: c.id, ten: c.ten, avatar: c.avatar }));
  const c = loc ? d.con.find((x) => x.id === loc) ?? null : null;
  const ds = c ? d.may.filter((m) => mayCuaCon(m, c.id)) : d.may;
  const sao = (id: string) => { const x = d.con.find((c) => c.id === id); return x ? docBoSo(x).sao : null; };   // #903: sao khả dụng của bộ số (gia-dinh › con[] › so)
  // app đang mở trên từng máy (phiên chơi đang chạy — khớp theo tên máy, và theo bé đang dùng khi biết)
  const appMo = (m: TuanThuMay) => appTrenMay(d.phien, m, conCuaMay(m, caNha).length === 1 ? conCuaMay(m, caNha)[0].id : null);
  const canSua = ds.filter((m) => ma(m) === "can_sua");
  const baoVe = ds.filter((m) => ma(m) === "bao_ve");
  const matMangDs = ds.filter((m) => ma(m) === "mat_mang");
  const tat = ds.filter((m) => ma(m) === "tat" || ma(m) === "dang_go");
  // bảng «Khoá máy <bé>?» / «Khoá tất cả máy?»: máy chung = khoá theo bé (bé khác vẫn vào)
  const mayKhoa = ds.map((m) => ({ id: m.id, ten: ngan(m.ten), nen: m.nen, truc: !trungTinh(m), khoaMay: m.khoaMay, dungChung: laMayChung(m),
    conKhac: conCuaMay(m, caNha).filter((x) => x.id !== c?.id).map((x) => tenGoi(x.ten)) }));
  const dang = Object.fromEntries(ds.map((m) => { const p = appMo(m); return [m.id, p ? { chu: `● ${p.tenApp} · đang mở`, mo: true } : null]; }).filter((x) => x[1])) as Record<string, { chu: string; mo: boolean }>;
  const nhom = (chu: string, x: TuanThuMay[]) => x.length ? (
    <View key={chu} style={{ gap: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 6, marginHorizontal: 6 }}>
        <Chu kieu="rat" co={15} mau={M.chu2}>{chu}</Chu>
        <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, backgroundColor: M.xamSoft }}><Chu kieu="rat" co={12} mau={M.chu2} so>{String(x.length)}</Chu></View>
      </View>
      {x.map((m) => <TheMay key={m.id} m={m} con={conCuaMay(m, caNha)} app={appMo(m)?.tenApp ?? null} sao={sao} />)}
    </View>
  ) : null;
  return (
    <Man noi={noi} tai={tai} dau={<>
      <DauHaiDong tieu="Máy trong nhà" phu={`${ds.length} máy · ${c ? tenGoi(c.ten) : `${d.con.length} bé`}`} canh lui={lui} />
      {d.con.length > 1 ? <HangChonBe ds={d.con} chon={loc} doi={(x) => setLoc(x?.id ?? null)} tatCa tenNgan /> : null}
    </>}
      day={<>
        <Nut chu="+ Ghép thêm máy" rong bam={() => router.push({ pathname: "/may/them", params: c ? { con: c.id } : {} })} />
        {ds.length ? <Nut chu="Khoá tất cả máy ngay" ic="khoa" ic3d loai="vien" rong bam={() => setKhoa(true)} /> : null}
      </>}>
      {ds.length ? null : <Chu kieu="dam" co={14} mau={M.chu2} style={{ marginHorizontal: 6 }}>Chưa có máy nào — ghép bằng mã 6 số, chưa tới 2 phút.</Chu>}
      {nhom("Cần sửa", canSua)}
      {nhom("Đang bảo vệ", baoVe)}
      {nhom("Mất mạng", matMangDs)}
      {nhom("Đang tắt", tat)}
      {/* #1129 (bàn bm2-may-ds, Nghi 10/12): khối giải thích Máy riêng / Máy dùng chung — cùng khối với Cả nhà */}
      <GiaiThichMay />
      {ds.length ? null : <LienKet chu="Máy của con cài AiiGrow ở đâu?" bam={() => router.push("/ho-tro")} />}
      <BangKhoaMay mo={khoa} dong={() => setKhoa(false)} con={c?.id ?? null} ten={c ? tenGoi(c.ten) : ""} caNha={c ? undefined : d.con.map((x) => ({ id: x.id, ten: x.ten, khoa: x.khoa }))} may={mayKhoa} dang={dang}
        xong={(chu, hoan) => { bao(chu, () => { hoan().then(tai, tai); }); tai(); }} />
    </Man>
  );
}

function TheMay({ m, con, app, sao }: { m: TuanThuMay; con: ConNganMay[]; app: string | null; sao: (id: string) => number | null }) {
  const ok = ma(m) === "bao_ve", loi = ma(m) === "can_sua", tt = !ok && !loi;
  const ten = ngan(m.ten), tenNgan = ten.replace(/ của .*$/, "");
  const chung = con.length >= 2;
  const ai = m.dangDung ? con.find((x) => x.id === m.dangDung!.id) ?? m.dangDung : con.length === 1 ? con[0] : null;
  const s = ai ? sao(ai.id) : null;
  const [nenTt, chuTt] = loi ? [M.chonSoft, M.canh] : ok ? [M.chinhSoft, M.chinhInk] : [M.xamSoft, M.chu2];
  const buoc = m.baoVeThieu?.length ?? 0;
  return (
    <Pressable onPress={() => router.push(`/may/${m.id}`)} accessibilityRole="button" accessibilityLabel={`${ten}, ${ok ? "đang bảo vệ" : ma(m) === "mat_mang" ? "mất mạng" : tt ? "đang tắt" : "chưa bảo vệ"}`}>
      <View style={{ flexDirection: "row", gap: 12, padding: 12, borderRadius: 28, backgroundColor: M.the, ...KHOI.the }}>
        <LopMen men={MEN.the} bo={28} />
        <View style={{ width: 76, height: 88, borderRadius: 22, backgroundColor: loi ? M.chonSoft : M.xamSoft, alignItems: "center", justifyContent: "center", boxShadow: BONG.lom }}>
          <Icon3D ten={hinhMay(m.nen, chung, m.ten)} co={56} />
          {ok ? <View style={{ position: "absolute", right: -4, bottom: -4 }}><Icon3D ten="khien" co={30} /></View> : null}
        </View>
        <View style={{ flex: 1, minWidth: 0, paddingTop: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Chu kieu="rat" co={17} dong={1} style={{ flex: 1 }}>{ten}</Chu>
            <Chu kieu="rat" co={20} mau={loi ? M.canh : M.chinhInk}>›</Chu>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6, marginTop: 5, paddingRight: 4 }}>
            {chung ? <>
              <CapAvt ds={con} co={22} />
              <Chu kieu="dam7" co={12.5} mau={M.chu3} dong={1} style={{ flexShrink: 1 }}>
                {/* #1005: «<bé> đang dùng từ HH:MM» (giờ nhà) — cô thấy ngay máy nào chưa đăng xuất */}
                {`${con.length} bé · ${m.dangDung ? (gioVao(m.dangDung) ? cauDangDung(tenGoi(m.dangDung.ten), m.dangDung) : `đang dùng: ${tenGoi(m.dangDung.ten)}`) : "chưa ai dùng"}`}
              </Chu>
            </> : con.length === 1 ? <>
              <AvtCon c={con[0]} co={22} />
              <Chu kieu="dam7" co={12.5} mau={M.chu3} dong={1} style={{ flexShrink: 1, minWidth: 0 }}>{tenGoi(con[0].ten)}</Chu>
              {/* #1041: nhãn «Máy riêng» (Windows / Mac / Android) dẫn thẳng tới «Máy này ai dùng?» để thêm bé thành máy dùng chung */}
              {laMotCon(m) ? <View style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 9, backgroundColor: M.xamSoft }}><Chu kieu="rat" co={11.5} mau={M.chu2}>Máy riêng</Chu></View>
                : <Pressable onPress={() => router.push({ pathname: "/may/[id]/ai-dung", params: { id: m.id } })} accessibilityRole="button" accessibilityLabel={`Máy riêng — đổi bé dùng ${ten}`} hitSlop={{ top: 14, bottom: 14, left: 8, right: 8 }}
                  style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 9, backgroundColor: M.xamSoft }}><Chu kieu="rat" co={11.5} mau={M.chinhInk}>Máy riêng ›</Chu></Pressable>}
            </> : <Chu kieu="rat" co={12.5} mau={M.canh}>Chưa bé nào dùng · chọn bé ›</Chu>}
          </View>
          <View style={{ marginTop: 8, paddingVertical: 7, paddingHorizontal: 10, borderRadius: 14, backgroundColor: nenTt, gap: 1 }}>
            {loi ? <>
              <Chu kieu="rat" co={12.5} mau={chuTt} dong={2}>{`! Chưa bảo vệ · ${cauSua(m)}`}</Chu>
              <Chu kieu="rat" co={12.5} mau={chuTt} dong={1}>{laMotCon(m) || buoc ? `Sửa ${tenNgan}${buoc ? ` trong ${buoc} bước` : ""} ›` : "Xem máy ›"}</Chu>
            </> : <>
              {ok && (app || ai) ? (
                // #1229 tên bé đủ chữ có thể dài ⇒ chấm · tên · phần sau là 3 khối trong một hàng, tên co lại «…» (không lồng span vượt khung thẻ)
                <View style={{ flexDirection: "row", alignItems: "center", minWidth: 0 }}>
                  <Chu kieu="rat" co={12.5} mau={M.chinh} style={{ flexShrink: 0 }}>● </Chu>
                  {ai ? <Chu kieu="rat" co={12.5} mau={chuTt} dong={1} style={{ flexShrink: 1, minWidth: 0 }}>{tenGoi(ai.ten)}</Chu> : null}
                  <Chu kieu="dam7" co={12.5} mau={chuTt} dong={1} style={{ flexShrink: ai ? 0 : 1, minWidth: 0, maxWidth: ai ? "60%" : undefined }}>{/* khối riêng ⇒ dấu cách đầu bị nowrap nuốt: dùng NBSP */ app ? `${ai ? "\u00A0· " : ""}${app}${gioVao(m.dangDung) ? ` từ ${gioVao(m.dangDung)}` : " · đang mở"}` : "\u00A0· đang dùng"}</Chu>
                </View>
              ) : <Chu kieu="dam7" co={12.5} mau={chuTt} dong={2}>{cauTrangThai(m)}</Chu>}
              {ai && s != null ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
                  <Icon3D ten="sao" co={15} />
                  {<Chu kieu="dam7" co={12.5} mau={chuTt} dong={1} style={{ flexShrink: 1 }}>còn <Chu kieu="rat" co={12.5} mau={M.diemInk}>{`${s} sao`}</Chu></Chu>}{/* nợ hiện ở trang máy / ví (số âm đã bỏ từ #745) */}
                </View>
              ) : null}
            </>}
          </View>
        </View>
      </View>
    </Pressable>
  );
}
