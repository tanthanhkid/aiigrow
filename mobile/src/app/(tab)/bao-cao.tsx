// Tab «Báo cáo» (thiết kế chốt 15/11 — bm-bao-cao-ngay/01 them-gftgyspn «Tab Báo cáo», 02 them-w04gcohs «Báo cáo · Bảo Minh»; #264 bỏ quỹ giờ chơi):
// «7 ngày qua», chip đổi con (N9), «Phút chơi của <Con> · 28/10 – 3/11» — «6 giờ 25 = 385 sao đã tiêu» (1 sao = 1 phút «Trừ sao»), so 7 ngày trước
// (hoặc «Chơi toàn bằng sao tự kiếm»), biểu đồ 7 cột, chú giải «Chơi bằng sao tự kiếm / Chơi bằng sao vay» + «Nay: 42 phút = 42 sao», «Dùng nhiều nhất»
// (app · máy · Chơi/Không tính — «Xem hết ›» → Hôm nay con dùng gì), «Sao kiếm, sao vay» (sao kiếm + việc + sao đã trả nợ → Ví sao; sao vay · Ba Mẹ cho vay
// mấy trong mấy lần xin · đang nợ → Con đang xin), gợi ý của Grow (→ Ví sao), «Nhật ký cả nhà ›».
// Số liệu: GET con/:id/bao-cao[?lui=&may=] (#1064; trước: ?bay=1 — tuanNay: saoKiem, saoVay, lanVay, saoTieuChoi, saoTraNo, xinVay {so, cho}), con/:id/vi-sao (nợ, phút còn).
// Cột hai màu: giaiTriTheoNgay[].vay = phút trong ngày trả bằng sao vay (máy chủ lib/bao-cao.ts › vayTheoNgay, API đọc, không migration). «Xuất CSV» giữ.
// #1064: «7 ngày qua» (viên không bấm được) ⇒ chọn tuần «‹ Tuần này ›» (T2 → CN, lùi từng tuần: GET bao-cao?lui=N) + lọc theo máy khi bé có ≥ 2 máy
// (?may=<id>, chỉ phút chơi / app của máy; sao là sổ của bé). Giờ chơi chỉ CHỈNH ở Hồ sơ bé › Giờ chơi mỗi ngày — ở đây chỉ hiện số + lối «Chỉnh giờ chơi ›».
import { type ReactNode, useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, useWindowDimensions, View } from "react-native";
import { bm, LoiApi, type GiaDinh } from "@/lib/api";
import { HangViec, tenGoi, TieuMuc } from "@/lib/hang-ngay";
import { saoTu, soVN, type BoSo, type SaoCon } from "@/lib/so-sao";
import { OLomIcon } from "@/lib/ui-viec";
import { DauTroi, VienBeDangXem } from "@/lib/ui-chung";
import { useBeDangChon } from "@/lib/be-dang-chon";
import { BaoLoi, CanhGiua, ChoTai, ChonMot, Chu, Icon3D, M, Man, NhanMen, Rob, The, useLam, useTai } from "@/lib/ui";
import { ChuGiaiVuong, CotGioChoi } from "@/lib/bieu-do";
import { KHOI } from "@/lib/clay";
import { luuTepChu } from "@/lib/luu-tep";
import { soHomNay, type SoHomNayMayChu } from "@/lib/so-hom-nay";
import { chuPhut } from "@/lib/chu-phut";

type Tuan = { giaiTriTheoNgay: { ngay: string; phut: number; vay?: number }[]; tongGiaiTri: number; phutHoc: number; duyet: { duoc: number; tu_choi: number }; ngoaiLe: number;
  top: { muc: string; phut: number }[]; dungNhieu?: { muc: string; ten?: string; loai: string; phut: number; may?: string | null; lech: number | null }[];
  /** 14/11: số lần con xin thêm giờ / được cho; sao kiếm trong 7 ngày (máy chủ cũ không gửi) */ xinThemGio?: { so: number; cho: number }; saoKiem?: number;
  /** 15/11 sổ sao: lời xin vay / Ba Mẹ cho · sao vay · số lần vay · sao tiêu (chơi / quà) · sao kiếm đã trả nợ */
  xinVay?: { so: number; cho: number }; saoVay?: number; lanVay?: number; saoTieu?: number; saoTieuChoi?: number; saoTieuQua?: number; saoTraNo?: number };
/** #1064: homNay (ngày theo giờ gia đình), may = máy của bé để lọc, mayChon = máy đang lọc (máy chủ cũ không gửi) */
type BaoCao = { ten: string; tuanNay: Tuan; tuanTruoc: Tuan; chuGiai: string[]; homNay?: string; may?: { id: string; ten: string }[]; mayChon?: string | null };
const THU = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const THU_DAI = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
/** Số lớn đầu thẻ: 385 → «6 giờ 25», 45 → «45 phút»; câu chữ dùng chuPhut. */
const gio = (p: number) => (p >= 60 ? `${Math.floor(p / 60)} giờ${p % 60 ? ` ${String(p % 60).padStart(2, "0")}` : ""}` : `${p} phút`);
const gioNgan = (p: number) => (p >= 60 ? `${Math.floor(p / 60)}g ${String(p % 60).padStart(2, "0")}` : `${p}′`);
const ngayNgan = (ngay: string) => `${Number(ngay.slice(8, 10))}/${Number(ngay.slice(5, 7))}`;
/** Thứ của «YYYY-MM-DD» (lịch thuần, không lệch theo múi giờ máy xem). */
const thuCua = (ngay: string) => new Date(Date.UTC(Number(ngay.slice(0, 4)), Number(ngay.slice(5, 7)) - 1, Number(ngay.slice(8, 10)))).getUTCDay();
/** #1064: tên tuần đang xem — 0 «Tuần này», 1 «Tuần trước», N «N tuần trước». */
const tenTuan = (lui: number) => (lui <= 0 ? "Tuần này" : lui === 1 ? "Tuần trước" : `${lui} tuần trước`);
const LUI_TOI_DA = 52;   // khớp máy chủ lib/bao-cao.ts › luiTuan

export default function TabBaoCao() {
  const g = useTai(() => bm.goi<GiaDinh>("gia-dinh"), "tab:bao-cao");
  const { con: conVao } = useLocalSearchParams<{ con?: string }>();
  // #1054: bé đang chọn dùng chung ba tab, nhớ qua tải lại; mở từ màn của một Con (?con=) thì Con đó thắng lựa chọn cũ (review PR #183)
  const [con] = useBeDangChon(g.d?.con, conVao);
  // #1064: tuần đang xem (0 = tuần này) + máy đang lọc ("" = mọi máy) — máy gắn với bé đã chọn nó: đổi bé (ở đây hay tab khác) ⇒ về mọi máy
  const [lui, datLui] = useState(0);
  const [mayChon, datMayChon] = useState<{ con: string | null; id: string }>({ con: null, id: "" });
  if (mayChon.con && mayChon.con !== con) datMayChon({ con: null, id: "" });   // đổi bé ⇒ quên máy (quay lại bé cũ không tự lọc lại)
  const may = mayChon.con === con ? mayChon.id : "";
  const datMay = (id: string) => datMayChon({ con, id });
  // #1278: chip số liệu trong dải trời «6 giờ 25 · 385 sao» (tuần + máy đang xem) — BaoCaoCon tải xong thì báo lên
  const [tomTat, datTomTat] = useState<string | null>(null);
  // #1304: máy hẹp (< 360, vd 320) ⇒ viên tuần gọn lại (mũi 26, chữ không giữ bề ngang tối thiểu) để tên bé cạnh đó không cắt còn 1–2 chữ
  const hep = useWindowDimensions().width < 360;
  const nutTuan = (huong: -1 | 1) => {
    const tat = huong === 1 ? lui <= 0 : lui >= LUI_TOI_DA;
    return (
      <Pressable onPress={() => !tat && datLui(lui + (huong === 1 ? -1 : 1))} disabled={tat} accessibilityRole="button" accessibilityState={{ disabled: tat }}
        accessibilityLabel={huong === 1 ? "Tuần sau" : "Tuần trước đó"} hitSlop={4}
        style={{ width: hep ? 26 : 32, height: 34, alignItems: "center", justifyContent: "center", opacity: tat ? 0.3 : 1 }}>
        <Chu kieu="rat" co={18} mau={M.chinhInk}>{huong === 1 ? "›" : "‹"}</Chu>
      </Pressable>
    );
  };
  // #1064: viên chọn tuần «‹ Tuần này ›» (lùi / tới từng tuần) — #1304 (Bàn them-gftgyspn .hang/.tuan): nằm TRONG dải trời, cùng hàng với viên bé, sát phải;
  // viên kem cao 34 bo 17 như viên bé. Hàng kéo lên 2 (marginTop -2) để dải không cao hơn 124 (tiêu đề 44 + khe 10 + hàng 34 + đệm 38 = 126)
  const hangTuan = (vien: ReactNode) => (
    <View style={{ flexDirection: "row", alignItems: "center", gap: hep ? 6 : 8, height: 34, marginTop: -2 }}>
      {vien}
      <View style={{ flexShrink: 0, marginLeft: "auto", height: 34, flexDirection: "row", alignItems: "center", paddingHorizontal: 2, borderRadius: 17,
        backgroundColor: "#FFFBF5", boxShadow: "0px 3px 8px -2px rgba(120,98,70,0.35), inset 0px 1px 0px #FFFFFF" }}>
        {nutTuan(-1)}
        <Chu kieu="rat" co={13} mau={M.chinhInk} dong={1} style={{ minWidth: hep ? 0 : 64, textAlign: "center" }}>{tenTuan(lui)}</Chu>
        {nutTuan(1)}
      </View>
    </View>
  );
  if (!g.d) return <View style={{ flex: 1 }}><Man troi><DauTroi tieu="Báo cáo">{hangTuan(null)}</DauTroi><ChoTai loi={g.loi} matMang={g.matMang} tai={g.tai} /></Man></View>;
  if (!g.d.con.length) return <View style={{ flex: 1 }}><Man troi><DauTroi tieu="Báo cáo" /><CanhGiua lv="canh-trong" tieu="Chưa có con nào" loi="Thêm hồ sơ con để có báo cáo." /></Man></View>;
  const beXem = g.d.con.length > 1 ? g.d.con.find((x) => x.id === con) : undefined;
  return (
    <View style={{ flex: 1 }}>
      <Man troi tai={g.tai}>
        {/* #1278 (Bàn Tab Báo cáo .troi): dải trời — «Báo cáo» 30 + chip «6 giờ 25 · 385 sao»; #1273: viên «bé đang xem» trong dải, không hàng chọn bé; #1304: chọn tuần cùng hàng viên bé */}
        <DauTroi tieu="Báo cáo" chip={tomTat}>{hangTuan(beXem ? <VienBeDangXem gon be={{ ...beXem, ten: tenGoi(beXem.ten) }} /> : null)}</DauTroi>
        {con ? <BaoCaoCon key={`${con}:${lui}:${may}`} id={con} lui={lui} may={may} doiMay={datMay} baoTomTat={datTomTat} /> : null}
      </Man>
    </View>
  );
}

function BaoCaoCon({ id, lui, may, doiMay, baoTomTat }: { id: string; lui: number; may: string; doiMay: (may: string) => void;
  /** #1278: chip dải trời «6 giờ 25 · 385 sao» (null khi chưa tải / bé chưa có máy) */ baoTomTat: (chu: string | null) => void }) {
  // #1064: tuần + máy đang xem — dùng cho GET bao-cao và tệp CSV (tệp khớp màn)
  const thamSo = [lui ? `lui=${lui}` : "", may ? `may=${encodeURIComponent(may)}` : ""].filter(Boolean).join("&");
  const { d, loi, matMang, tai } = useTai(async () => {
    const [bc, vs, gc] = await Promise.all([bm.goi<BaoCao>(`con/${id}/bao-cao${thamSo ? `?${thamSo}` : ""}`).catch((e) => {
      // máy đang lọc đã gỡ / ghép lại ⇒ về «Mọi máy» (không kẹt ở màn lỗi không có chip để bỏ lọc)
      if (may && e instanceof LoiApi && e.ma === "khong_thay_may") setTimeout(() => doiMay(""), 0);
      throw e;
    }), bm.goi<Partial<SaoCon>>(`con/${id}/vi-sao?gioiHan=1`).catch(() => null),
      bm.goi<{ so?: BoSo; soHomNay?: SoHomNayMayChu }>(`con/${id}/gio-choi`).catch(() => null)]);
    // #903: bộ số máy chủ (gio-choi › so): đã chơi, giới hạn hôm nay (đã cộng sao cho vay, thứ theo giờ gia đình), phút còn; `goc` = giới hạn Ba Mẹ đặt (vạch biểu đồ)
    const b = gc?.so ? saoTu(gc) : null, so = soHomNay(gc?.soHomNay);
    return { bc, sao: vs ? saoTu(vs) : null, tran: b ? b.so.gioiHanNgay : so.tran, conNgay: b ? b.so.conNgay : so.con, goc: so.goc,
      daChoi: b ? b.daChoi : gc?.soHomNay ? so.daChoi : null };
  });
  const xuat = useLam();
  // #1278: cùng số với thẻ đầu (giờ chơi tuần đang xem · sao đã tiêu cho chơi; lọc theo máy ⇒ phút trên máy đó); bé chưa ghép máy, chưa có phút ⇒ không chip
  const tuan = d?.bc.tuanNay;
  const tomTat = !tuan || (Array.isArray(d?.bc.may) && d.bc.may.length === 0 && !tuan.tongGiaiTri) ? null
    : `${gio(tuan.tongGiaiTri)} · ${soVN(may ? tuan.tongGiaiTri : tuan.saoTieuChoi ?? tuan.tongGiaiTri)} sao`;
  useEffect(() => { baoTomTat(tomTat); }, [tomTat, baoTomTat]);
  useEffect(() => () => baoTomTat(null), [baoTomTat]);
  if (!d) return <ChoTai loi={loi} matMang={matMang} tai={tai} />;
  const { bc } = d;
  const nay = bc.tuanNay;
  const ngay = nay.giaiTriTheoNgay;
  // #1064: tuần lịch T2 → CN ⇒ hôm nay có thể nằm giữa tuần (ngày sau hôm nay = 0); máy chủ cũ (7 ngày qua) ⇒ ngày cuối
  const homNay = bc.homNay ?? ngay[ngay.length - 1]?.ngay;
  const coHomNay = ngay.some((x) => x.ngay === homNay);
  // tuần này còn dở ⇒ so CÙNG KỲ tuần trước (cùng số ngày từ thứ Hai), không so cả tuần
  const soNgay = coHomNay ? ngay.findIndex((x) => x.ngay === homNay) + 1 : ngay.length;
  const cungKy = coHomNay && soNgay < ngay.length && bc.tuanTruoc.giaiTriTheoNgay.length === ngay.length;
  const tongToi = (ds: { phut: number }[]) => ds.slice(0, soNgay).reduce((a, x) => a + x.phut, 0);
  const truocTong = cungKy ? tongToi(bc.tuanTruoc.giaiTriTheoNgay) : bc.tuanTruoc.tongGiaiTri;
  const lech = (cungKy ? tongToi(ngay) : nay.tongGiaiTri) - truocTong;
  const soVoi = cungKy ? "cùng kỳ tuần trước" : lui ? "tuần trước đó" : "tuần trước";
  const khoang = lui ? (ngay.length ? `tuần ${ngayNgan(ngay[0].ngay)} – ${ngayNgan(ngay[ngay.length - 1].ngay)}` : "tuần đó") : "tuần này";
  // tên máy gọn: bỏ « của <tên bé>» ở cuối; gọn rồi trùng máy khác ⇒ giữ tên đủ
  const gon = (t: string) => { const duoi = [` của ${bc.ten}`, ` của ${tenGoi(bc.ten)}`].find((x) => t.endsWith(x)); return duoi ? t.slice(0, -duoi.length) : t; };
  const mayDs = (bc.may ?? []).map((x, i, ds) => {
    const trung = (t: string) => ds.some((y) => y.id !== x.id && (gon(y.ten) === t || y.ten === t));
    // gọn trùng ⇒ tên đủ; tên đủ cũng trùng ⇒ thêm số thứ tự
    return { ...x, gon: !trung(gon(x.ten)) ? gon(x.ten) : ds.some((y) => y.id !== x.id && y.ten === x.ten) ? `${x.ten} (${i + 1})` : x.ten };
  });
  const tenMay = may ? mayDs.find((x) => x.id === may)?.gon : undefined;
  // máy đang lọc không còn trong danh sách / bé chỉ còn một máy (chip ẩn) ⇒ bỏ lọc
  if (may && (mayDs.length < 2 || !tenMay)) setTimeout(() => doiMay(""), 0);
  const max = Math.max((may ? null : d.goc) ?? 60, ...ngay.map((x) => x.phut));   // một máy: không vẽ giới hạn của cả bé ⇒ không lấy nó làm thang
  const nhieuNhat = [...ngay].sort((a, b) => b.phut - a.phut)[0];
  // lọc theo máy ⇒ sao tiêu cho chơi = phút trên máy đó (sổ sao của bé không chia theo máy)
  const saoTieu = may ? nay.tongGiaiTri : nay.saoTieuChoi ?? nay.tongGiaiTri;
  const saoVay = nay.saoVay ?? 0;
  const saoKiem = nay.saoKiem ?? 0, traNo = nay.saoTraNo ?? 0;
  const xin = nay.xinVay ?? nay.xinThemGio ?? { so: nay.ngoaiLe, cho: nay.ngoaiLe };
  const no = d.sao?.no ?? 0;
  const phutNay = d.daChoi ?? ngay.find((x) => x.ngay === homNay)?.phut ?? 0;   // #700: «Nay» = phút đã trừ sao (máy chủ), cùng số Trang chủ / «Đã dùng»
  const dung = nay.dungNhieu?.length ? nay.dungNhieu.slice(0, 3) : nay.top.slice(0, 3).map((x) => ({ ...x, ten: undefined, loai: "giai_tri", may: null, lech: null }));
  const xemDung = () => router.push(`/da-dung/${id}` as never);
  const ten = tenGoi(bc.ten);
  // #1230: bé chưa ghép máy nào (máy chủ trả danh sách máy rỗng) và chưa có phút nào ⇒ không ghi «0 sao đã tiêu» như bé có máy
  const chuaCoMay = Array.isArray(bc.may) && bc.may.length === 0 && !nay.tongGiaiTri;
  return (
    <>
      {mayDs.length > 1 ? (
        // #1064: bé có ≥ 2 máy ⇒ lọc theo máy (chỉ phút chơi + app trên máy đó)
        <ChonMot ds={[{ gia: "", chu: "Mọi máy" }, ...mayDs.map((x) => ({ gia: x.id, chu: x.gon }))]} gia={may} doi={doiMay} />
      ) : null}
      {/* #970: «Chỉnh giờ chơi ›» (trước: «Giờ chơi mỗi ngày ›») ngay DƯỚI thẻ, ngoài vùng bấm mở «đã dùng gì» (trước lồng trong ⇒ trên web bấm link lại rơi vào trang đã dùng)
          và luôn hiện (chưa đặt giới hạn cũng đi tới đúng màn đặt giờ: Cả nhà › <bé> › Giờ chơi) */}
      <Pressable onPress={xemDung} accessibilityRole="button" accessibilityHint="Mở «Hôm nay con dùng gì»">
        <The dem style={{ gap: 2, padding: 18 }}>
          <Chu kieu="dam7" co={14} mau={M.chu3}>{`Giờ chơi của ${ten}${tenMay ? ` trên ${tenMay}` : ""}${ngay.length ? ` · ${ngayNgan(ngay[0].ngay)} – ${ngayNgan(ngay[ngay.length - 1].ngay)}` : ""}`}</Chu>
          <View style={{ flexDirection: "row", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <Chu kieu="rat" co={38} so style={{ letterSpacing: -1 }}>{gio(nay.tongGiaiTri)}</Chu>
            {chuaCoMay ? null : <Chu kieu="dam7" co={15} mau={M.chu3}>{`= ${soVN(saoTieu)} sao đã tiêu`}</Chu>}
          </View>
          {/* #727: mỗi số nói rõ tính gì — «Dùng nhiều nhất» và «Cả tuần» ở Màn hình tính phạm vi khác */}
          <Chu kieu="dam" co={12.5} mau={M.chu3}>{chuaCoMay ? `${ten} chưa có máy — ghép máy để Grow đếm giờ chơi`
            : `Chỉ tính phút giải trí đã trừ sao${tenMay ? ` trên ${tenMay}` : ""} trong ${khoang}`}</Chu>
          {(() => {
            const cau = nay.tongGiaiTri && !saoVay && !may ? "Chơi toàn bằng sao tự kiếm"
              : truocTong ? (lech === 0 ? `Bằng ${soVoi}` : `${lech > 0 ? "Nhiều" : "Ít"} hơn ${soVoi} ${chuPhut(Math.abs(lech))}`) : null;
            const xau = lech > 0 && saoVay > 0 && !may;   // một máy: sao vay là của cả bé, không tô cảnh báo
            return cau ? (
              <View style={{ alignSelf: "flex-start", marginTop: 6, paddingHorizontal: 11, paddingVertical: 5, borderRadius: 13, backgroundColor: xau ? M.chonSoft : M.chinhSoft }}>
                <Chu kieu="rat" co={13} mau={xau ? M.canh : M.chinhInk}>{cau}</Chu>
              </View>
            ) : null;
          })()}
          <CotGioChoi max={max} quyVach={may ? null : d.goc} nhanDoc="Phút chơi theo ngày (1 phút = 1 sao)"
            ds={ngay.map((x) => {
              const laNay = x.ngay === homNay, nhan = laNay ? "Nay" : THU[thuCua(x.ngay)];
              return { khoa: x.ngay, nhan, nay: laNay, phut: x.phut, quy: null, vay: x.vay ?? 0, doc: `${nhan}: ${chuPhut(x.phut)} = ${x.phut} sao${x.vay ? `, trong đó ${x.vay} sao vay` : ""}` };
            })} />
          {/* lọc theo máy ⇒ bỏ phần «sao vay» (không chia theo máy) và dòng «Nay» (số của bé trên mọi máy); tuần cũ ⇒ không có «Nay» */}
          <ChuGiaiVuong ds={[...(may ? [{ chu: "Phút chơi trên máy này", mau: M.chinh }] : [{ chu: "Chơi bằng sao tự kiếm", mau: M.chinh }, { chu: "Chơi bằng sao vay", mau: M.badge }]),
            ...(d.goc && !may ? [{ chu: `Giới hạn ngày ${chuPhut(d.goc)}`, dut: true }] : []),
            ...(may || !coHomNay ? [] : [{ chu: d.tran ? `Nay: ${chuPhut(phutNay)} / ${chuPhut(d.tran)} = ${soVN(phutNay)} sao · còn ${chuPhut(d.conNgay ?? 0)}` : `Nay: ${chuPhut(phutNay)} = ${soVN(phutNay)} sao` }])]} />
        </The>
      </Pressable>
      <Pressable onPress={() => router.push(`/ho-so/${id}/gio-choi` as never)} accessibilityRole="button" accessibilityHint={`Mở Giờ chơi mỗi ngày trong hồ sơ ${ten}`}
        style={{ minHeight: 44, justifyContent: "center", alignSelf: "flex-start", marginTop: -6, marginHorizontal: 6 }}>
        <Chu kieu="rat" co={14} mau={M.lienKet}>Chỉnh giờ chơi ›</Chu>
      </Pressable>

      {dung.length ? (
        <>
          <TieuMuc chu="Dùng nhiều nhất" phai={{ chu: "Xem hết ›", bam: xemDung }} />
          <Chu kieu="dam" co={12.5} mau={M.chu3} style={{ marginHorizontal: 4, marginTop: -6 }}>{`Phút từng app${tenMay ? ` trên ${tenMay}` : ""} trong ${khoang}, gồm cả app học không trừ sao`}</Chu>
          <The dem style={{ paddingVertical: 4, paddingHorizontal: 12 }}>
            {dung.map((x, k) => {
              const hoc = x.loai === "hoc";
              return (
                <HangViec key={x.muc} dau={k === 0} trai={<OLomIcon ic={hoc ? (/điển|sách/i.test(x.ten ?? x.muc) ? "sach" : "may_tinh") : "game"} />} tieu={x.ten ?? x.muc}
                  phu={x.may ? x.may.replace(/ của .*$/, "").replace(/ · .*$/, "") : hoc ? "Không trừ sao" : "Trừ sao · 1 phút = 1 sao"}
                  phai={<View style={{ paddingHorizontal: 9, paddingVertical: 4, borderRadius: 11, backgroundColor: hoc ? M.xamSoft : M.chinhSoft }}>
                    <Chu kieu="rat" co={12.5} so mau={hoc ? M.chu2 : M.chinhInk}>{`${hoc ? "" : "Chơi "}${gioNgan(x.phut)}`}</Chu>
                  </View>}
                  bam={xemDung} />
              );
            })}
          </The>
        </>
      ) : null}

      <TieuMuc chu="Sao kiếm, sao vay" />
      {may ? <Chu kieu="dam" co={12.5} mau={M.chu3} style={{ marginHorizontal: 4, marginTop: -6 }}>Sao tính chung mọi máy của bé</Chu> : null}
      {/* thiết kế .hai: ô vàng «120 sao» kiếm (→ Ví sao) · ô «45 sao vay» Ba Mẹ cho vay mấy trong mấy lần xin (→ Con đang xin) */}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <NhanMen onPress={() => router.push(`/vi/${id}` as never)} accessibilityRole="button" muc="khoi" sang
          style={{ flex: 1, minHeight: 124, padding: 16, borderRadius: 26, backgroundColor: M.the, ...KHOI.the }}>
          <Icon3D ten="sao" co={32} />
          <Chu kieu="rat" co={26} so style={{ marginTop: 6, letterSpacing: -0.5 }}>{`${soVN(saoKiem)} sao`}</Chu>
          <Chu kieu="dam7" co={12.5} mau={M.diemInk} style={{ lineHeight: 17 }}>
            {`Kiếm từ ${nay.duyet.duoc} việc · ${traNo ? `${soVN(traNo)} sao đã trả nợ` : `đã tiêu ${soVN(nay.saoTieu ?? saoTieu)}`} ›`}
          </Chu>
        </NhanMen>
        <NhanMen onPress={() => router.push(`/yeu-cau?con=${id}` as never)} accessibilityRole="button" muc="khoi" sang
          style={{ flex: 1, minHeight: 124, padding: 16, borderRadius: 26, backgroundColor: saoVay ? M.canhSoft : M.the, ...KHOI.the }}>
          <Icon3D ten="sao" co={32} />
          <Chu kieu="rat" co={26} so mau={saoVay ? M.canh : M.chu} style={{ marginTop: 6, letterSpacing: -0.5 }}>{`${soVN(saoVay)} sao vay`}</Chu>
          <Chu kieu="dam7" co={12.5} mau={saoVay ? M.canh : M.chu3} style={{ lineHeight: 17 }}>
            {`${xin.so ? `Ba Mẹ cho vay ${xin.cho} trong ${xin.so} lần xin` : `Không xin vay ${lui ? "tuần đó" : "tuần này"}`} · ${no ? `đang nợ ${soVN(no)}` : "không nợ"} ›`}
          </Chu>
        </NhanMen>
      </View>

      {saoVay > 0 || (!nay.duyet.duoc && nay.tongGiaiTri) ? (
        // thiết kế .rob: thẻ ngọc nhạt, Grow 58 trái, câu 14/700 + liên kết đậm
        <NhanMen onPress={() => router.push((saoVay > 0 ? `/vi/${id}` : `/giao-nv?con=${id}`) as never)} accessibilityRole="button" muc="khoi" sang
          style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 28, backgroundColor: M.chinhSoft, ...KHOI.the }}>
          <Rob ten="chi" co={58} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Chu kieu="dam7" co={14} mau={M.chinhInk} style={{ lineHeight: 20 }}>
              {saoVay > 0 && nhieuNhat ? `${nhieuNhat.ngay === homNay ? "Hôm nay" : THU_DAI[thuCua(nhieuNhat.ngay)]} ${ten} chơi ${chuPhut(nhieuNhat.phut)}${tenMay ? ` trên ${tenMay}` : ""}. ${lui ? "Tuần đó" : "Tuần này"} chơi bằng ${soVN(saoVay)} sao vay.`
                : `Ngày của ${ten} còn trống.`}
            </Chu>
            <View style={{ minHeight: 32, justifyContent: "center" }}>
              <Chu kieu="rat" co={14} mau={M.chinhInk}>{saoVay > 0 ? "Xem luật sao của con ›" : "Thêm vào ngày của con ›"}</Chu>
            </View>
          </View>
        </NhanMen>
      ) : null}

      <NhanMen onPress={() => router.push("/nhat-ky" as never)} accessibilityRole="button" muc="khoi" sang
        style={{ flexDirection: "row", alignItems: "center", gap: 12, marginTop: 4, minHeight: 68, paddingLeft: 12, paddingRight: 16, borderRadius: 28, backgroundColor: M.the, ...KHOI.the }}>
        <OLomIcon ic="lich" />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Chu kieu="rat" co={15}>Nhật ký cả nhà</Chu>
          <Chu kieu="dam" co={12.5} mau={M.chu3}>Ai cho vay sao, ai duyệt, ai đổi cài đặt</Chu>
        </View>
        <Chu kieu="rat" co={18} mau={M.chinhInk}>›</Chu>
      </NhanMen>

      {/* #1064: chỉ khi bé thật sự mới (tuần này lẫn tuần trước trống, xem mọi máy) — không hiện cho tuần cũ / một máy / sáng thứ Hai */}
      {!lui && !may && !nay.tongGiaiTri && !nay.duyet.duoc && !bc.tuanTruoc.tongGiaiTri && !bc.tuanTruoc.duyet.duoc ? <CanhGiua lv="canh-trong" tieu="Chưa đủ dữ liệu" loi="Báo cáo đầy đủ có sau vài ngày con dùng máy." /> : null}
      <BaoLoi loi={xuat.loi} />
      <Pressable onPress={() => xuat.lam(async () => { const r = await bm.goi<{ tenTep: string; noiDung: string }>(`con/${id}/bao-cao/csv${thamSo ? `?${thamSo}` : ""}`); await luuTepChu(r.tenTep, r.noiDung); })}
        accessibilityRole="button" disabled={xuat.dangChay} style={{ minHeight: 44, justifyContent: "center", alignSelf: "center" }}>
        <Chu kieu="rat" co={14} mau={M.chinhInk}>{xuat.dangChay ? "Đang xuất…" : "Xuất báo cáo tuần (CSV cho Excel)"}</Chu>
      </Pressable>
    </>
  );
}
