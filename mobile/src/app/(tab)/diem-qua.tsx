// #1328 (Nghi 15/12, Bàn biến thể «Việc trống như D» của them-e44cwmvu): bé chưa có việc ⇒ giữ đầu màn (tiêu đề, dòng bé, «Việc | Quà»), thay chữ to + 2 thẻ
// lối đi bằng dòng nhỏ «Ngày của <bé> còn trống · chọn vài việc để bắt đầu» → «✏️ Tự đặt việc» → tab mục → thẻ việc gợi ý có ＋ chọn ngay tại đây (lib/chon-viec,
// như Giao việc); nút «Chọn việc để thêm» / «Thêm N việc cho <bé>» dính đáy ngay trên thanh tab; thêm xong ⇒ tải lại, hiện danh sách việc như thường.
// #1303 (Nghi 14/12, them-e91jg28j@v23): «＋ Thêm việc» / «＋ Thêm quà» lên ngay dưới thanh «Việc | Quà» (NutThemTren), bỏ dòng thêm cuối danh sách.
// #1134 (Nghi 10/12, them-e91jg28j@v19): chip chọn bé chuẩn (bé dùng chung mọi tab) + thanh «Việc | Quà» (?phan=qua); «＋ Thêm việc» cuối «Việc mỗi ngày»,
// «＋ Thêm quà» cuối danh sách quà — bỏ hai nút «+ Việc / + Quà» đầu trang. Phần Việc: chờ duyệt + việc mỗi ngày; phần Quà: quà chờ trao + quà của bé + đã phát.
// Trước đó — tab «Việc & quà» (bàn 17/11 them-e91jg28j@v13, trống them-e44cwmvu@v8): «+ Việc» (→ Giao việc) · «+ Quà» (→ Thêm quà) cạnh tiêu đề, dải các con
// (nhà > 1 con, số việc chờ góc trên) → ví sao (đổi được bao nhiêu phút) → việc chờ Ba Mẹ duyệt (mỗi việc mở THẲNG màn bằng chứng) → quà con đã đổi
// chờ trao (bảng trượt «Đã trao … chưa?», them-5otw85h4 — sao trừ lúc con đổi, từ chối thì hoàn — #757; lib/trao-qua) → «Việc mỗi ngày · N việc».
// Người trông giúp (dữ liệu cũ): duyệt + trao quà được; giao / sửa việc ẩn.
// 15/11 (#263/#266, them-e91jg28j): viên sao dưới từng con (âm = viên cảnh báo); đang nợ ⇒ thẻ cảnh báo «<Con> đang nợ Ba Mẹ 20 sao · −20 sao ·
// Duyệt 2 việc chờ là hết nợ ›», việc chờ duyệt ghi «trả nợ 10 sao». 1 sao = 1 phút chơi (bỏ «đổi ra phút»).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Pressable, View } from "react-native";
import { KHOI } from "@/lib/clay";
import {
  BaoLoi, ChoTai, Chu, gioPhut, Icon, IconNet, M, Man, Nut, The, useHoanTac, useLam, useTai, type TenIcon,
} from "@/lib/ui";
import { cachBao, cauLapLai, HangViec, hinhNv, SaoVien, tenGoi, TieuMuc, type LuotChoMoi, type PhieuCho } from "@/lib/hang-ngay";
import { KHOA_NV_TAB, napNvTab, viecCuaCon } from "@/lib/nv-tab";
import { cauThemViec, guiViecDanhMuc, KhoViec, NutTuDat, useKhoViecTrong } from "@/lib/chon-viec";
import { cuaBe, dongKeHoach, type KeHoach } from "@/lib/ke-hoach";
import { DauTroi, NutThemTren, ThanhPhan, VienBeDangXem } from "@/lib/ui-chung";
import { useBeDangChon } from "@/lib/be-dang-chon";
import { BangTraoQua } from "@/lib/trao-qua";
import { MucPhatQua, type ViTriDaPhat } from "@/lib/phat-qua";
import { icQua, tenVoucher } from "@/lib/s3";
import { kieuSao, saoTu, soVN, traNoLanLuot, VienSao } from "@/lib/so-sao";

type Phan = "viec" | "qua";

/** «hôm nay 18:40» / «hôm qua» / «3/11». */
const khiNao = (iso: string) => {
  const t = new Date(iso), h = new Date();
  if (t.toDateString() === h.toDateString()) return `hôm nay ${gioPhut(t)}`;
  h.setDate(h.getDate() - 1);
  return t.toDateString() === h.toDateString() ? "hôm qua" : `${t.getDate()}/${t.getMonth() + 1}`;
};
/** «2 ảnh · 18:40» / «Ghi âm · 17:15» (14/11); đang nợ (15/11) ⇒ «2 ảnh · trả nợ 10 sao». */
const phuLuot = (x: LuotChoMoi, traNo = 0) => {
  const bc = x.so_ghi_am ? "Ghi âm" : x.so_anh ? `${x.so_anh} ảnh` : x.bang_chung === "xong" ? "Bấm «Xong»" : x.ghi_chu ? "Con viết" : "";
  return [bc, traNo > 0 ? `trả nợ ${soVN(traNo)} sao` : gioPhut(x.nop_luc)].filter(Boolean).join(" · ");
};

/** #1463: «Kế hoạch của <Con>» — kế hoạch con tự lập: chờ duyệt đứng đầu (số chờ cạnh tiêu đề), rồi chờ con sửa, đang làm, sắp tới; đã qua thì gập. Không có gì ⇒ không vẽ mục. */
function MucKeHoach({ ds, con, ten, chiXem }: { ds: KeHoach[] | null; con: string; ten: string; chiXem: boolean }) {
  const [moQua, setMoQua] = useState(false);
  const { hien, qua, cho } = useMemo(() => cuaBe(ds ?? [], con), [ds, con]);
  if (!ds) return <The><Chu kieu="dam" co={14} mau={M.chu2}>Chưa tải được kế hoạch của con. Kéo xuống để tải lại.</Chu></The>;
  if (!hien.length && !qua.length) return null;
  return (
    <>
      <TieuMuc chu={`Kế hoạch của ${ten}`} so={cho} />
      <The>
        {[...hien, ...(moQua ? qua : [])].map((k, i) => {
          const r = dongKeHoach(k, chiXem);
          return <HangViec key={k.id} dau={i === 0} ic="lich" mau="cam" tieu={r.tieu} phu={r.phu} phai={<Chu kieu="rat" co={14} mau={M.lienKet} so>{r.nut}</Chu>}
            bam={() => router.push(`/ke-hoach/${k.id}` as never)} nhanDoc={`${r.tieu}, ${r.phu}, ${r.nut.replace(" ›", "")}`} />;
        })}
        {qua.length ? (
          <Pressable onPress={() => setMoQua(!moQua)} accessibilityRole="button" accessibilityState={{ expanded: moQua }}
            style={{ minHeight: 44, justifyContent: "center", borderTopWidth: hien.length || moQua ? 1 : 0, borderTopColor: M.vien }}>
            <Chu kieu="rat" co={14} mau={M.chinhInk}>{moQua ? "Ẩn kế hoạch đã qua" : `Kế hoạch đã qua · ${qua.length}`}</Chu>
          </Pressable>
        ) : null}
      </The>
    </>
  );
}

export default function TabNhiemVu() {
  const { d, loi, matMang, tai } = useTai(napNvTab, KHOA_NV_TAB);
  // #970: tab Việc & quà là chỗ chính của quà — Ví sao / Cài đặt / Hồ sơ dẫn về đây kèm ?con= ⇒ bé đó thắng lựa chọn chip cũ (như tab Báo cáo)
  // #1048: ?moi=<id,…> = việc vừa thêm (Giao việc / Thêm việc riêng › xemViecCuaCon) ⇒ đứng đầu «Việc mỗi ngày», ghi «Vừa thêm», cuộn tới
  // #1134: ?phan=qua = đang mở phần «Quà» (Ví sao / Cả nhà dẫn thẳng tới quà); không có = phần «Việc»
  const { con: conVao, moi: moiThat, phan: phanVao } = useLocalSearchParams<{ con?: string; moi?: string; phan?: string }>();
  const phan: Phan = phanVao === "qua" ? "qua" : "viec";
  const doiPhan = (v: Phan) => { if (v !== phan) router.setParams({ phan: v === "qua" ? "qua" : undefined }); };
  // «Vừa thêm» chỉ cho lượt xem ngay sau khi thêm: nhận ?moi= vào state rồi xoá khỏi đường dẫn (tải lại trang / mở lại từ lịch sử không hiện lại),
  // rời tab thì thôi; đổi bé vẫn giữ (một việc áp cho nhiều bé ⇒ mỗi bé thấy việc của mình đứng đầu)
  const [moiVao, setMoiVao] = useState<string | undefined>(undefined);
  const [moiDaNhan, setMoiDaNhan] = useState<string | undefined>(undefined);   // ?moi= còn sót trên route (setParams trượt) không dựng lại «Vừa thêm»
  if (moiThat && moiThat !== moiDaNhan) { setMoiDaNhan(moiThat); setMoiVao(moiThat); }
  useEffect(() => { if (moiThat) router.setParams({ moi: undefined }); }, [moiThat]);
  useFocusEffect(useCallback(() => () => setMoiVao(undefined), []));
  const moi = useMemo(() => new Set((moiVao ?? "").split(",").filter(Boolean)), [moiVao]);
  const [cuonToi, setCuonToi] = useState<{ y: number } | null>(null);
  const daCuon = useRef<string | undefined>(undefined);
  // #1054: bé đang chọn dùng chung ba tab, nhớ qua tải lại (?con= vừa đổi thắng lựa chọn cũ)
  const [chon] = useBeDangChon(d?.g.con, conVao);
  const [trao, setTrao] = useState<PhieuCho | null>(null);
  // #1061: «Đã phát gần đây» (Huỷ trong 24 giờ) ở cuối trang ⇒ lối tắt ngay đầu trang cuộn tới đó
  const [daPhat, setDaPhat] = useState<ViTriDaPhat | null>(null);
  const { bao, noi } = useHoanTac();
  // #947: kéo để tải lại ⇒ phần Quà (tự tải riêng) tải lại theo
  const [lanTai, setLanTai] = useState(0);
  const taiMan = async () => { setLanTai((x) => x + 1); await tai(); };
  const c = d ? d.g.con.find((x) => x.id === chon) ?? d.g.con[0] : undefined;
  const cua = useMemo(() => {
    if (!d || !c) return null;
    const ds = viecCuaCon(d.nv, c.id);
    const viec = moi.size ? [...ds.filter((x) => moi.has(x.id)), ...ds.filter((x) => !moi.has(x.id))] : ds;
    return {
      viec,
      cho: d.cd.nhiemVu.filter((x) => x.child_id === c.id),
      phieu: (d.cd.phieu ?? []).filter((x) => x.child_id === c.id),
    };
  }, [d, c, moi]);
  // #1328: bé chưa có việc (và không có gì chờ) ⇒ chọn việc gợi ý ngay trong tab — danh mục chỉ tải khi Ba Mẹ đang ở trường hợp đó
  const conTrong = d && c && cua && d.quyen === "ba_me" && !cua.viec.length && !cua.cho.length && !cua.phieu.length ? c.id : undefined;
  const kho = useKhoViecTrong(conTrong);
  const { lam, loi: loiLam, dangChay } = useLam();
  if (!d) return <Man troi><DauTroi tieu="Việc & quà" /><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  if (!c || !cua) {
    return (
      <Man troi>
        <DauTroi tieu="Việc & quà" />
        <The><Chu mau={M.chu2}>Chưa có hồ sơ con nào. Thêm con ở «Cả nhà» để giao việc.</Chu></The>
      </Man>
    );
  }
  const baMe = d.quyen === "ba_me";
  const ss = saoTu(c), k = kieuSao(ss);
  // sao việc chờ trả nợ lần lượt (theo thứ tự hiện)
  const traNo = traNoLanLuot(ss.no, cua.cho.map((x) => x.sao ?? x.diem)).map((x) => x.tra);
  const tongCho = cua.cho.reduce((n, x) => n + (x.sao ?? x.diem), 0);
  // them-e44cwmvu: Con chưa có việc nào (và không có gì chờ) ⇒ chip + «Việc | Quà» + «Ngày của <Con> còn trống», không dòng sao / Ví sao.
  // Đang nợ (#263) thì vẫn hiện dòng sao (cảnh báo nợ) — không giấu nợ chỉ để giống hình.
  const trong = !cua.viec.length && !cua.cho.length && !cua.phieu.length;
  const anVi = trong && ss.no <= 0;
  const ten = tenGoi(c.ten);
  const themTrong = () => lam(async () => {
    const r = await guiViecDanhMuc(c.id, kho.chonThat);
    kho.xoaChon();
    bao(r.taoMoi ? `Đã thêm ${r.taoMoi} việc vào ngày của ${c.ten}` : `${c.ten} đã có sẵn các việc này`);
    if (r.ids?.length) router.setParams({ moi: r.ids.join(",") });   // việc vừa thêm đứng đầu «Việc mỗi ngày», ghi «Vừa thêm» (#1048)
    await tai();
  });
  const dayTrong = phan === "viec" && conTrong === c.id && kho.dm;
  // #1278 (Bàn Tab Nhiệm vụ .so): «3/5 việc · 2 chờ duyệt» — xong hôm nay / việc mỗi ngày của bé (ít nhất xong + chờ duyệt), cùng cách đếm thẻ đầu Hôm nay
  const xongViec = c.nhiemVuXong ?? 0;
  const tongViec = Math.max(xongViec + cua.cho.length, cua.viec.filter((x) => !x.lap_lai || x.lap_lai === "hang_ngay").length);
  return (
    <Man troi tai={taiMan} vongTai noi={noi} cuonToi={cuonToi}
      day={dayTrong ? <><BaoLoi loi={loiLam} /><Nut chu={cauThemViec(kho.chonThat.length, c.ten)} rong dangChay={dangChay} tat={!kho.chonThat.length} bam={themTrong} /></> : undefined}>
      {/* #1273: bé theo bé đang chọn ở Hôm nay (lib/be-dang-chon) — chỉ viên «bé đang xem», không hàng chọn bé; + thanh «Việc | Quà»; nút Thêm ngay dưới thanh (#1303) */}
      {/* #1278: dải trời buổi sáng — tiêu đề 30 + chip số việc; viên «bé đang xem» trong dải (nhà nhiều bé) */}
      <DauTroi tieu="Việc & quà" chipDam={tongViec ? `${xongViec}/${tongViec} việc` : null} damTruoc chip={cua.cho.length ? `${cua.cho.length} chờ duyệt` : null}>
        {d.g.con.length > 1 ? <VienBeDangXem be={{ ...c, ten }} tienDo={tongViec ? xongViec / tongViec : 0} /> : null}
      </DauTroi>
      {/* số chờ trên từng phần (bài nộp | quà chờ trao) — cùng số với chấm tab Việc & quà, biết ngay phần nào có việc */}
      <ThanhPhan ds={[{ gia: "viec", chu: "Việc", ic: "tick", so: cua.cho.length }, { gia: "qua", chu: "Quà", ic: "qua", so: cua.phieu.length }]} gia={phan} doi={doiPhan} />
      {/* Bàn .no: chip sao của bé (nợ ⇒ «−20 sao» đỏ) + «Ví sao ›» — đường vào Ví sao (#947); ngày trống không nợ thì ẩn (them-e44cwmvu) */}
      {anVi ? null : (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginHorizontal: 4 }}>
          <VienSao s={ss} />
          {/* #1062: lối vào Ví sao là viên nút nổi (nền + viền + bóng), không chữ liên kết nhỏ */}
          <Pressable onPress={() => router.push(`/vi/${c.id}` as never)} accessibilityRole="button" accessibilityLabel={`Mở Ví sao của ${ten}`} hitSlop={4}
            style={({ pressed }) => [{ minHeight: 40, flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 10, paddingRight: 12, borderRadius: 20,
              backgroundColor: M.the, borderWidth: 1, borderColor: M.vien, ...KHOI.nho }, pressed && { opacity: 0.7 }]}>
            <IconNet ten="sao" co={16} />
            <Chu kieu="rat" co={14} mau={M.chinhInk}>Ví sao ›</Chu>
          </Pressable>
        </View>
      )}
      {/* #1303 (Bàn them-e91jg28j@v23 .nut.phu): «＋ Thêm việc» / «＋ Thêm quà» ngay dưới thanh «Việc | Quà» — không phải lướt hết danh sách; bỏ dòng thêm cuối danh sách.
          Phần Việc khi bé chưa có việc nào: khối chọn việc ngay tại chỗ (có «Tự đặt việc») ⇒ không vẽ thêm nút */}
      {baMe && phan === "viec" && cua.viec.length ? <NutThemTren chu="Thêm việc" phu="chọn sẵn hoặc tự đặt" bam={() => router.push(`/giao-nv?con=${c.id}` as never)} /> : null}
      {baMe && phan === "qua" ? <NutThemTren chu="Thêm quà" phu="chọn sẵn hoặc tự đặt" bam={() => router.push({ pathname: "/vi/qua-thu-vien", params: { con: c.id } })} /> : null}
      {phan === "viec" ? <>
      {k === "am" && cua.cho.length ? (
        <Chu kieu="dam" co={13.5} mau={M.chu2} style={{ marginHorizontal: 4 }}>
          {tongCho >= ss.no ? `Duyệt xong ${cua.cho.length} việc là ${ten} hết nợ` : `Duyệt ${cua.cho.length} việc chờ để ${ten} trả nợ`}</Chu>
      ) : null}

      <MucKeHoach key={c.id} ds={d.kh} con={c.id} ten={ten} chiXem={!baMe} />

      {cua.cho.length ? (
        <>
          <TieuMuc chu="Chờ Ba Mẹ duyệt" so={cua.cho.length} />
          <The>
            {cua.cho.map((x, i) => {
              const [ic, mau] = hinhNv(x);
              return <HangViec key={x.id} dau={i === 0} ic={ic} mau={mau} tieu={x.ten} phu={phuLuot(x, traNo[i])}
                phai={<SaoVien n={x.sao ?? x.diem} nho />} bam={() => router.push(`/duyet/${x.id}` as never)} nhanDoc={`Xem bằng chứng ${x.ten}`} />;
            })}
            <View style={{ marginTop: 10 }}>
              <Nut chu={`Xem và duyệt ${cua.cho.length} việc`} ic="sao" ic3d rong bam={() => router.push(`/duyet?con=${c.id}` as never)} />
            </View>
          </The>
        </>
      ) : null}

      {cua.viec.length ? (
        // #1048: vừa thêm việc ⇒ cuộn tới khối này một lần cho mỗi lượt thêm (y tính trong nội dung cuộn — View là con trực tiếp của Man)
        <View style={{ gap: 12 }} onLayout={moiVao && cua.viec.some((x) => moi.has(x.id)) ? (e) => {
          if (daCuon.current === `${moiVao}|${c.id}`) return;
          daCuon.current = `${moiVao}|${c.id}`;
          setCuonToi({ y: e.nativeEvent.layout.y });
        } : undefined}>
          <TieuMuc chu={`Việc mỗi ngày · ${cua.viec.length} việc`} />
          <The>
            {cua.viec.map((x, i) => {
              const [ic, mau] = hinhNv(x);
              const tu = x.bang_chung === "tu_dong";
              const phu = tu ? "Tự chấm · không cần duyệt" : `${cauLapLai(x.lap_lai)} · ${(x.bang_chung_ds?.length ? x.bang_chung_ds : [x.bang_chung]).map(cachBao).join(" hoặc ")}${x.tu_duyet ? " · tự cộng sao" : ""}`;
              // #1061: chữ «Sửa ›» cạnh số sao ⇒ nhìn là biết dòng bấm được (mở Sửa việc — có «Xoá việc này»)
              return <HangViec key={x.id} dau={i === 0} ic={ic} mau={mau} tieu={x.ten} phu={moi.has(x.id) ? `Vừa thêm · ${phu}` : phu}
                phai={baMe ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><SaoVien n={x.diem} nho /><Chu kieu="rat" co={14} mau={M.lienKet}>Sửa ›</Chu></View>
                  : <SaoVien n={x.diem} nho />}
                nhanDoc={baMe ? `Sửa việc ${x.ten}, ${moi.has(x.id) ? "vừa thêm, " : ""}${phu}, ${x.diem} sao` : undefined} bam={baMe ? () => router.push(`/giao-nv/sua?id=${x.id}` as never) : undefined} />;
            })}
          </The>
        </View>
      ) : (
        <ViecTrong con={c.id} ten={ten} tenDu={c.ten} baMe={baMe} kho={kho} />
      )}

      </> : <>
      {/* #1134: phần «Quà» — lối tắt «Đã phát gần đây» (#1061), quà chờ trao, quà của bé («＋ Thêm quà» ở đầu phần, #1303) */}
      {daPhat ? (
        <Pressable onPress={() => (daPhat.cuonWeb ? daPhat.cuonWeb() : setCuonToi({ y: daPhat.y }))} accessibilityRole="button" accessibilityLabel={`Xem quà đã phát gần đây của ${ten}`}
          style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: M.the,
            alignSelf: "flex-start" }, KHOI.nho, pressed && { opacity: 0.7 }]}>
          <IconNet ten="qua" co={18} />
          <Chu kieu="rat" co={14} mau={M.chinhInk}>{`Đã phát gần đây · ${daPhat.so}${daPhat.huyDuoc ? ` · ${daPhat.huyDuoc} còn huỷ được` : ""}`}</Chu>
          <Icon ten="phai" mau={M.chu3} co={16} />
        </Pressable>
      ) : null}

      {cua.phieu.length ? (
        <>
          <TieuMuc ic="qua" chu="Quà chờ trao" so={cua.phieu.length} phai={{ chu: "Danh sách quà ›", bam: () => router.push({ pathname: "/vi/qua", params: { con: c.id } } as never) }} />
          {/* thiết kế .qua: mỗi quà một thẻ vàng — ô icon 48 nền #fff8e4 · tên 15.5/800 · «Đổi 50 sao · hôm qua» · nút đen «Trao quà» */}
          {cua.phieu.map((p) => (
            <View key={p.id} style={[{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 10, paddingLeft: 12, paddingRight: 16, borderRadius: 28,
              backgroundColor: M.the }, KHOI.the]}>
              <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: M.chonSoft, alignItems: "center", justifyContent: "center" }}><IconNet ten={icQua({ hinh: p.hinh ?? null, loai: p.loai, ten: p.ten }) as TenIcon} co={24} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Chu kieu="rat" co={15.5} dong={1}>{tenVoucher(p.ten)}</Chu>
                <Chu kieu="dam" co={13} mau={M.diemInk}>{`Đổi ${soVN(p.diem)} sao · ${khiNao(p.created_at)}`}</Chu>
              </View>
              <View><Nut chu="Trao quà" nho bam={() => setTrao(p)} nhanDoc={`Trao ${tenVoucher(p.ten)} cho ${p.ten_con}`} /></View>
            </View>
          ))}
        </>
      ) : null}

      {/* #947: phần «Quà» của bé đang chọn — mỗi món nút «Phát quà» (giá sao, «Ba Mẹ cho vay N» khi thiếu, voucher «Con tự đổi») + «Đã phát gần đây» (huỷ trong 24 giờ);
          «Ví sao ›» là đường vào Ví sao rõ ràng (trước chỉ có dòng chữ nhỏ «≈ N phút chơi» ở Hôm nay) — #1062: vẽ thành viên nút nổi, không chữ liên kết nhỏ */}
      <MucPhatQua key={c.id} con={c.id} ten={ten} sao={ss.sao} baMe={baMe} phieu={cua.phieu} tieu={`Quà của ${ten}`} xong={tai} bao={bao} lanTai={lanTai} viTriDaPhat={setDaPhat}
        themTren={baMe}
        /* dòng sao + «Ví sao ›» đầu tab ẩn khi ngày trống không nợ ⇒ giữ lối vào Ví sao ở tiêu đề phần Quà */
        phaiTieu={anVi ? { chu: "Ví sao ›", nut: { ic: "sao", nhan: `Mở Ví sao của ${ten}` }, bam: () => router.push(`/vi/${c.id}` as never) } : undefined} />
      </>}

      <BangTraoQua p={trao} dong={() => setTrao(null)} xong={(chu) => { bao(chu); tai(); }} />
    </Man>
  );
}

/** Con chưa có việc nào (#1328, Bàn «Việc trống như D»): dòng nhỏ «Ngày của <bé> còn trống · chọn vài việc để bắt đầu» → «✏️ Tự đặt việc» → tab mục + thẻ
 *  việc gợi ý (chọn ＋ ngay tại đây, nút thêm dính đáy). Người trông giúp: chỉ dòng nhắc nhờ Ba Mẹ giao việc. */
function ViecTrong({ con, ten, tenDu, baMe, kho }: { con: string; ten: string; tenDu: string; baMe: boolean; kho: ReturnType<typeof useKhoViecTrong> }) {
  return (
    <View style={{ gap: 12 }}>
      <Chu kieu="dam" co={13.5} mau={M.chu2} style={{ marginHorizontal: 4 }}>{`Ngày của ${ten} còn trống${baMe ? " · chọn vài việc để bắt đầu" : ""}`}</Chu>
      {baMe ? <>
        <NutTuDat chu="Tự đặt việc" bam={() => router.push(`/giao-nv/tu-dat?con=${con}${kho.muc === "khac" ? "" : `&muc=${kho.muc}`}` as never)} />
        {kho.dm ? <KhoViec dm={kho.dm} ten={tenDu} muc={kho.muc} doiMuc={kho.setMuc} chon={kho.chon} doi={kho.doi} moThem={kho.moThem} doiMoThem={kho.doiMoThem} />
          : <ChoTai loi={kho.loi ?? null} tai={kho.tai} />}
      </> : <Chu co={13} mau={M.chu3} style={{ marginHorizontal: 4 }}>Nhờ Ba Mẹ giao việc cho con.</Chu>}
    </View>
  );
}
