// «Chờ duyệt» (thiết kế chốt 05/11; bố cục bm-duyet 02/03/10/11, chữ «sao»): route trong nhóm tab nhưng KHÔNG có nút trên thanh (mở từ Thông báo,
// Hôm nay, màn duyệt). Đầu: «N việc cần Ba Mẹ · cũ nhất từ HH:MM», chip Cả nhà / từng Con kèm số. Các mục theo mức gấp:
//  • Con xin · n — xin vay sao (15/11): «Cho vay N sao» / «Không cho» một chạm (toast Hoàn tác 60 giây); app / web chưa có trong danh sách:
//    «Thêm · Trừ sao» · «Thêm · Không trừ sao» · «Bỏ qua» (lib/hom-nay-xin)
//  • Cần để ý · n — dòng «Cần Ba Mẹ để ý» của máy chủ trừ lời xin / bài nộp / quà (máy mất mạng, quên PIN, cảnh báo, app mới, máy chưa bảo vệ — #1035);
//    máy chủ cũ ⇒ máy chưa bảo vệ đủ (tuan-thu?nhe=1) → /may/<id>
//  • Con đã nộp · n — «Duyệt cả n · +S sao» (duyet-hang-loat) + từng việc → màn bằng chứng /duyet/<id>
//  • Cần xem kỹ · n (#1162) — lượt máy chủ gắn cờ nghi trùng («Giống ảnh đã nộp trước — xem trước khi duyệt»): KHÔNG nằm trong «Duyệt cả»,
//    phải mở xem từng lượt mới duyệt (máy chủ cũng bỏ qua lượt này ở duyet-hang-loat, trả boQua)
//  • Quà chờ trao — «Trao quà» ⇒ bảng them-5otw85h4 (lib/trao-qua: Đã trao trừ sao / Từ chối & hoàn sao / voucher QR + hạn)
//  • Đã xử lý hôm nay — việc tự cộng sao (AiiRob tự chấm / tự cộng sao)
// #1054: mở từ thông báo / «Cần Ba Mẹ để ý» kèm ?xin= / ?nop= / ?qua= ⇒ cuộn tới và làm nổi đúng mục (lib/dich-cho-duyet); mục không còn chờ ⇒
//   dòng «Lời xin này đã được trả lời…» ở đầu, không mở lặng lẽ mục khác. ?con= (thông báo cũ chưa có id / nhiều bài gộp) ⇒ chọn sẵn chip bé đó.
// Trống ⇒ «Duyệt hết rồi!» + «Thêm việc cho <Con>» · «Về Trang chủ» (thiết kế 14/11 bm-viec-duyet/16). Mất mạng ⇒ khung ChoTai (Grow chờ, tự tải lại).
import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { router, useFocusEffect, useLocalSearchParams, useNavigation } from "expo-router";
import { View } from "react-native";
import { bm, type GiaDinh, type TuanThuMay } from "@/lib/api";
import { saoTu, soVN } from "@/lib/so-sao";
import { chiXemKeHoach, hinhNv, hoanTacThemGio, SaoVien, tenGoi, TieuMuc, HangViec, type ChoDuyetMoi, type PhieuCho } from "@/lib/hang-ngay";
import { ChipChonBe } from "@/lib/ui-chung";
import { useCaNha } from "@/lib/be-dang-chon";
import { datBeDangChon, datCaNha as datCaNhaChung, docBeDangChon, docCaNha, ngheBeDangChon } from "@/lib/chon-be";
import { BangTraoQua } from "@/lib/trao-qua";
import { mayCuaCon } from "@/lib/may-nhieu-con";
import { mayCanDeY } from "@/lib/trang-thai-may";
import { tenMayXin, TheXin, type KetQua } from "@/lib/hom-nay-xin";
import { cauLoiHoanTac } from "@/lib/hoan-tac";
import { denMuc } from "@/lib/ke-hoach";
import { laMucDeY, type MucCanDeY, type SoCanBaMe } from "@/lib/s3";
import { CAU_KHONG_CON, dichTuThamSo, timDich, type DichCho } from "@/lib/dich-cho-duyet";
import {
  BaoLoi, BieuTron, CanhGiua, ChoTai, Chu, gioPhut, M, Man, Nut, The, truoc, useHoanTac, useLam, useTai,
} from "@/lib/ui";

const napCho = async () => {
  const [cd, tt, g, cdy] = await Promise.all([bm.goi<ChoDuyetMoi>("cho-duyet"), bm.goi<{ ds: TuanThuMay[] }>("tuan-thu?nhe=1").catch(() => null),
    bm.goi<GiaDinh>("gia-dinh").catch(() => null),   // sổ sao từng con (lời xin vay hiện «−20 sao · Đang nợ Ba Mẹ 20 sao»)
    bm.goi<{ ds: MucCanDeY[]; so?: SoCanBaMe }>("can-de-y").catch(() => null)]);
  // #1035: máy chủ mới (có `so`) ⇒ «Cần để ý» = đúng các dòng máy chủ đếm vào chuông (máy mất mạng, quên PIN, cảnh báo, app mới, máy chưa bảo vệ)
  // ⇒ «N việc cần Ba Mẹ» / «Cả nhà N» = chuông = chấm Hôm nay. Máy chủ cũ ⇒ như trước: máy chưa bảo vệ đủ (tuan-thu).
  return { ...cd, may: tt?.ds ?? [], con: g?.con ?? [], deY: cdy?.so ? cdy.ds.filter(laMucDeY) : null, chiXemKh: await chiXemKeHoach(cdy?.ds) };
};

const khoaCua = (x: DichCho) => `${x.loai}:${x.id}`;

export default function ChoDuyet() {
  const thamSo = useLocalSearchParams<{ xin?: string; nop?: string; qua?: string; con?: string }>();
  const nav = useNavigation();
  // #1054: đích đến từ ?xin= / ?nop= / ?qua=. Nhận xong thì GIỮ trong state và xoá khỏi đường dẫn ⇒ mỗi lần bấm thông báo (kể cả bấm lại cùng
  // thông báo) là một lượt mới (`lan`) được xét lại + cuộn lại; tham số cũ không dính sang lượt sau. Tải lại trang sau đó thì thôi làm nổi.
  // ?con= (thông báo cũ chưa có id / nhiều bài gộp) cũng một lần mỗi lần bấm: chọn sẵn chip bé đó. Rời màn ⇒ hết lượt (không còn làm nổi / dòng
  // «không còn» khi mở lại Chờ duyệt từ chỗ khác).
  const vao = dichTuThamSo(thamSo), conVao = typeof thamSo.con === "string" && thamSo.con ? thamSo.con : null;
  const khoaVao = vao || conVao ? `${vao ? khoaCua(vao) : ""}|${conVao ?? ""}` : null;
  const [thay, setThay] = useState<string | null>(null);
  const [dich, setDich] = useState<(DichCho & { lan: number }) | null>(null);
  // #1134: bé đang chọn + «Cả nhà» dùng chung mọi tab (lib/chon-be). `daCham` = Ba Mẹ đã chạm chip trong lượt mở này: chưa chạm mà bé chung không có
  // việc nào chờ (còn bé khác có) ⇒ tạm xem Cả nhà, KHÔNG ghi đè bé chung; đã chạm bé nào thì hiện đúng bé đó (kể cả «Duyệt hết rồi!»).
  const [caNha, datCaNha] = useCaNha();
  const be = useSyncExternalStore(ngheBeDangChon, docBeDangChon, docBeDangChon);
  const [daCham, setDaCham] = useState(false);
  const [conCho, setConCho] = useState<string | null>(null);   // ?con= đang chờ dữ liệu để kiểm bé còn trong nhà
  if (khoaVao !== thay) {
    setThay(khoaVao);
    if (vao) setDich((x) => ({ ...vao, lan: (x?.lan ?? 0) + 1 }));
    if (conVao) { setDaCham(true); setConCho(conVao); }
  }
  useEffect(() => { if (khoaVao) nav.setParams({ xin: undefined, nop: undefined, qua: undefined, con: undefined } as never); }, [khoaVao, nav]);
  const khoaDich = dich ? `${khoaCua(dich)}#${dich.lan}` : null;
  // xét đích trên dữ liệu VỪA tải (không trên bản nhớ đệm cũ — lời xin mới chưa có ở đó sẽ bị báo nhầm «không còn»), một lần mỗi lượt
  // (trả lời xong mục đó biến mất thì không đổi sang «đã được trả lời»)
  const dichRef = useRef<{ khoa: string; d: DichCho } | null>(null);
  const daApRef = useRef<string | null>(null);   // lượt tin (khoaDich) đã áp bé chung
  const [xet, setXet] = useState<{ khoa: string; muc: { id: string; child_id: string } | null } | null>(null);
  useFocusEffect(useCallback(() => () => { setDich(null); setXet(null); setDaCham(false); daApRef.current = null; }, []));
  const lanNap = useRef(0);
  const { d, loi, matMang, tai } = useTai(async () => {
    const lan = ++lanNap.current;
    const v = await napCho(), dc = dichRef.current;
    if (dc && lan === lanNap.current) {   // chỉ lần tải mới nhất (useTai bỏ kết quả về trễ — không để bản cũ chốt «không còn»)
      const muc = timDich(v, dc.d);
      setXet((x) => (x?.khoa === dc.khoa ? x : { khoa: dc.khoa, muc }));
      // mục của bé khác ⇒ bé đó thành bé chung (đang xem Cả nhà thì giữ); mục cả nhà (không gắn bé) ⇒ xem Cả nhà. MỘT lần mỗi lượt bấm tin:
      // các lần tải lại sau (kéo tải, sau mỗi lần duyệt) không đè bé Ba Mẹ vừa chọn
      if (muc && daApRef.current !== dc.khoa) {
        daApRef.current = dc.khoa;
        if (!docCaNha()) { if (muc.child_id) { if (muc.child_id !== docBeDangChon()) datBeDangChon(muc.child_id); } else datCaNhaChung(true); setDaCham(true); }
      }
    }
    return v;
  }, "tab:cho-duyet:05-11");
  useEffect(() => {
    dichRef.current = dich && khoaDich ? { khoa: khoaDich, d: dich } : null;
    if (khoaDich) tai();   // lượt mới ⇒ tải lại để xét
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [khoaDich]);
  const xetNay = xet && xet.khoa === khoaDich ? xet : null;
  const noiBat = xetNay?.muc?.id ?? null;
  const khongCon = dich && xetNay && !xetNay.muc ? <The><Chu kieu="dam" co={14.5} mau={M.chu2}>{CAU_KHONG_CON[dich.loai]}</Chu></The> : null;
  // cuộn tới mục nổi bật: y = vị trí thẻ (con trực tiếp của nội dung cuộn) + vị trí hàng trong thẻ; mỗi lượt cuộn một lần
  const [cuonToi, setCuonToi] = useState<{ y: number } | null>(null);
  const viTri = useRef<{ khoa: string | null; the: Record<string, number>; hang?: { muc: string; y: number }; daCuon?: boolean }>({ khoa: null, the: {} });
  // lượt mới ⇒ bỏ hàng / cờ đã cuộn, GIỮ vị trí thẻ (thẻ không đổi chỗ thì onLayout không bắn lại)
  const vt = () => { if (viTri.current.khoa !== khoaDich) viTri.current = { khoa: khoaDich, the: viTri.current.the }; return viTri.current; };   // chỉ gọi trong onLayout
  const thuCuon = () => {
    const v = vt(), y = v.hang ? v.the[v.hang.muc] : undefined;
    if (v.daCuon || !v.hang || y === undefined) return;
    v.daCuon = true;
    setCuonToi({ y: y + v.hang.y });
  };
  const khungThe = (muc: string, con: ReactNode) => (
    <View onLayout={(e) => { vt().the[muc] = e.nativeEvent.layout.y; thuCuon(); }}>{con}</View>
  );
  const boNoi = (muc: string, id: string, con: ReactNode) => (id !== noiBat ? con : (
    <View key={id} accessibilityLabel="Mục vừa mở từ thông báo" onLayout={(e) => { vt().hang = { muc, y: e.nativeEvent.layout.y }; thuCuon(); }}
      style={{ marginHorizontal: -10, paddingHorizontal: 10, borderRadius: 18, backgroundColor: M.chonSoft, borderWidth: 2, borderColor: M.diem }}>
      {con}
    </View>
  ));
  const [trao, setTrao] = useState<PhieuCho | null>(null);
  const { lam, loi: loiLam, dangChay } = useLam();
  const { bao, noi } = useHoanTac();
  // ?con= (thông báo cũ / gộp) ⇒ bé đó thành bé chung (mọi tab sau đó hiện bé đó) — chỉ khi bé còn trong nhà (đợi dữ liệu; tin cũ của bé đã xoá không ghi bé lạ)
  const conHopLe = !!conCho && !!d && (d.con.some((x) => x.id === conCho)
    || [...d.yeuCau, ...d.nhiemVu, ...(d.phieu ?? [])].some((x) => x.child_id === conCho));
  useEffect(() => { if (conHopLe && conCho) datBeDangChon(conCho); }, [conHopLe, conCho]);
  // bé đã xoá / không có ⇒ bỏ, giữ bé chung cũ; đã áp xong ⇒ xoá để lần bấm lại cùng tin (cùng ?con=) áp lại được
  if (d && conCho && (!conHopLe || (be === conCho && !caNha))) setConCho(null);
  if (!d) return <Man tieuLon="Chờ duyệt" lui={{ chu: "Hôm nay", ve: "/hom-nay" }}><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;

  // #1103: dòng của máy dùng chung (không gắn Con, có cacCon) thuộc chip của từng Con dùng máy đó
  const conCuaDong = (x: MucCanDeY) => x.con ? [x.con] : x.cacCon ?? [];
  const deYCon = (d.deY ?? []).flatMap((x) => conCuaDong(x).map((c) => ({ child_id: c })));
  // chip: Cả nhà + mọi bé trong nhà (sổ con gia-dinh; lời gọi đó lỗi ⇒ bé có việc, tên lấy từ chính việc)
  const tenCon = new Map<string, string>();
  d.con.forEach((x) => tenCon.set(x.id, x.ten));
  [...d.yeuCau, ...d.nhiemVu, ...(d.phieu ?? [])].forEach((x) => { if (!tenCon.has(x.child_id)) tenCon.set(x.child_id, x.ten_con); });
  deYCon.forEach((x) => { if (!tenCon.has(x.child_id)) tenCon.set(x.child_id, "Bé"); });
  const dem = (id: string) => d.yeuCau.filter((x) => x.child_id === id).length + d.nhiemVu.filter((x) => x.child_id === id).length + (d.phieu ?? []).filter((x) => x.child_id === id).length
    + deYCon.filter((x) => x.child_id === id).length;
  // #1035: «Cả nhà N» = «N việc cần Ba Mẹ» của Cả nhà = chuông (cùng các mục máy chủ đếm); máy chủ cũ ⇒ không tính máy (như trước)
  const tatCa = d.yeuCau.length + d.nhiemVu.length + (d.phieu?.length ?? 0) + (d.deY?.length ?? 0);
  const beHien = be && tenCon.has(be) ? be : [...tenCon.keys()][0] ?? null;
  // Cả nhà khi: chọn «Cả nhà» · chưa có bé · mới mở (chưa chạm chip) mà bé chung không có việc nào trong khi cả nhà còn việc
  const chon = caNha || !beHien || (!daCham && !dem(beHien) && tatCa > 0) ? "ca" : beHien;
  const theo = <T extends { child_id: string | null }>(a: T[]) => (chon === "ca" ? a : a.filter((x) => x.child_id === chon));
  const yc = theo(d.yeuCau), nv = theo(d.nhiemVu), qua = theo(d.phieu ?? []), tuDong = theo(d.tuDong ?? []);
  // «Cần để ý»: dòng máy chủ (mục cả nhà — không gắn Con, không cacCon — chỉ ở «Cả nhà») · máy chủ cũ ⇒ máy chưa bảo vệ đủ
  const canDeY: { id: string; tieu: string; phu: string; den: string; luc?: string; keHoach?: string }[] = d.deY
    ? d.deY.filter((x) => chon === "ca" || conCuaDong(x).includes(chon)).map((x) => ({ id: x.id, tieu: x.tieu, phu: x.phu, den: denMuc(x), luc: x.luc, keHoach: x.keHoach }))
    : d.may.filter((m) => mayCanDeY(m) && (chon === "ca" || mayCuaCon(m, chon))).map((m) => ({ id: m.id, tieu: `${m.ten} chưa được bảo vệ đủ`,
      phu: `${m.baoVeCau ?? "Con có thể tự tắt AiiGrow"}${m.lanCuoi ? ` · báo về ${truoc(m.lanCuoi)}` : ""}`, den: `/may/${m.id}` }));
  const keHoach = canDeY.filter((x) => x.keHoach), deYKhac = canDeY.filter((x) => !x.keHoach);
  const tong = yc.length + nv.length + qua.length + canDeY.length;
  const cuNhat = [...yc.map((x) => x.created_at), ...nv.map((x) => x.nop_luc), ...qua.map((x) => x.created_at),
    ...canDeY.flatMap((x) => (x.luc ? [x.luc] : []))].filter((x) => Number.isFinite(new Date(x).getTime())).map((x) => new Date(x).toISOString()).sort()[0];
  const tenMay = (y: (typeof yc)[number]) => tenMayXin(y, d.may.map((m) => ({ id: m.id, ten: m.ten })));

  // Chờ duyệt: trả lời xong ở lại màn, toast (cho vay có Hoàn tác — vay/:id/hoan-tac, 60 giây)
  const sau = (k: KetQua) => {
    const chu = k.kieu === "vay" ? `Đã cho ${k.ten} vay ${soVN(k.phut ?? 0)} sao${k.canh ? ` · ${k.canh}` : ""}` : k.kieu === "mo_khoa" ? `Đã mở khoá máy cho ${k.ten}`
      : k.kieu === "mo" ? `Đã thêm ${k.muc} cho ${k.ten}${k.phut ? " · Trừ sao" : " · Không trừ sao"}` : k.kieu === "bo_qua" ? `Đã bỏ qua ${k.muc} · ${k.ten} xin lại được`
      : `Đã trả lời ${k.ten}: Ba Mẹ chưa cho lúc này`;
    const loiHoan = (e: unknown) => { bao(cauLoiHoanTac(e, k.ten, "Đã quá 60 giây — không hoàn tác được")); tai(); };
    bao(chu, k.hoan ? () => { k.hoan!().then(tai, loiHoan); } : k.kieu === "vay" && k.grant ? () => { hoanTacThemGio(k.grant!).then(tai, loiHoan); } : undefined);
    tai();
  };
  // #1162: lượt nghi trùng tách riêng, «Duyệt cả» chỉ gồm lượt còn lại (số đếm + tổng sao trên nút theo đó)
  const nvDuyet = nv.filter((x) => !x.nghi_trung), nvTrung = nv.filter((x) => x.nghi_trung);
  const duyetCa = () => lam(async () => {
    const r = await bm.goi<{ daDuyet: number; sao: number; boQua?: string[] }>("duyet-hang-loat", { ids: nvDuyet.map((x) => x.id) });
    bao(`Đã duyệt ${r.daDuyet} việc · +${r.sao} sao${r.boQua?.length ? ` · ${r.boQua.length} việc giống ảnh đã nộp trước — xem trước khi duyệt` : ""}`);
    await tai();
  }, { hangDoi: true });
  const saoCa = nvDuyet.reduce((n, x) => n + (x.sao ?? x.diem), 0);

  // #1134 (them-nl1nwszs@10/12): hàng chip chọn bé chuẩn dưới tiêu đề, cùng vị trí các tab; «Cả nhà N» đầu hàng (= chuông) — chọn ở đây thì tab khác
  // cũng theo. Nhà một bé chỉ hiện khi có mục cả nhà (cảnh báo / máy dùng chung không gắn bé).
  const dsChip = [...tenCon].map(([id, ten]) => ({ id, ten: tenGoi(ten), avatar: d.con.find((x) => x.id === id)?.avatar }));
  const chip = dsChip.length > 1 || (tatCa && tatCa !== (beHien ? dem(beHien) : 0)) ? (
    <ChipChonBe ds={dsChip} chon={chon === "ca" ? null : chon} caNha soCaNha={tatCa} so={Object.fromEntries(dsChip.map((x) => [x.id, dem(x.id)]))}
      doi={(x) => { setDaCham(true); if (x) datBeDangChon(x.id); else datCaNha(true); }} />
  ) : null;

  // Bảng trao quà (Modal) đứng NGOÀI hai nhánh, cùng vị trí ⇒ trao quà cuối là voucher thì danh sách rỗng nhưng bảng QR + mã không bị dựng lại / mất
  const bang = <BangTraoQua p={trao} dong={() => setTrao(null)} xong={(chu) => { bao(chu); tai(); }} />;
  return <>{noiDung()}{bang}</>;
  function noiDung() {
  if (!tong) {
    return (
      <Man tieuLon="Chờ duyệt" lui={{ chu: "Hôm nay", ve: "/hom-nay" }} tai={tai} vongTai noi={noi}>
        {chip}
        {khongCon}
        {/* thiết kế bm-viec-duyet/16: «Duyệt hết rồi!» + câu, nút than chì «＋ Thêm việc cho …», liên kết «Về Trang chủ» */}
        {/* bé đang chọn đã xong mà cả nhà còn việc ⇒ nói rõ chỉ bé này xong + lối «Xem cả nhà» (không báo «không còn việc nào» sai) */}
        <CanhGiua lv="xong" tieu={chon !== "ca" && tatCa ? `Duyệt hết việc của ${tenGoi(tenCon.get(chon) ?? "bé")} rồi!` : "Duyệt hết rồi!"}
          loi={chon !== "ca" && tatCa ? `Cả nhà còn ${tatCa} việc chờ Ba Mẹ.` : "Không còn việc nào chờ Ba Mẹ. Con nộp việc mới, Grow sẽ báo ngay."}>
          {chon !== "ca" && tatCa ? <Nut chu={`Xem cả nhà · ${tatCa} việc`} ic="nha" rong bam={() => { setDaCham(true); datCaNha(true); }} /> : null}
          <Nut chu={chon !== "ca" && tenCon.get(chon) ? `Thêm việc cho ${tenCon.get(chon)}` : "Thêm việc cho con"} ic="cong" rong
            bam={() => router.push((chon !== "ca" ? `/giao-nv?con=${chon}` : "/giao-nv") as never)} />
          <Nut chu="Về Trang chủ" loai="ma" rong bam={() => router.replace("/hom-nay" as never)} />
        </CanhGiua>
        {tuDong.length ? <DaXuLy ds={tuDong} /> : null}
      </Man>
    );
  }
  return (
    <Man tieuLon="Chờ duyệt" lui={{ chu: "Hôm nay", ve: "/hom-nay" }} tai={tai} vongTai noi={noi} cuonToi={cuonToi}>
      <Chu kieu="dam" co={14} mau={M.chu3} style={{ marginHorizontal: 4, marginTop: -6 }}>
        {`${tong} việc cần Ba Mẹ${cuNhat ? ` · cũ nhất từ ${gioPhut(cuNhat)}` : ""}`}
      </Chu>
      {chip}
      {khongCon}
      <BaoLoi loi={loiLam} />

      {yc.length ? (
        <>
          <TieuMuc chu={`Con xin · ${yc.length}`} />
          {khungThe("xin", <The>{yc.map((y, k) => boNoi("xin", y.id, <TheXin key={y.id} y={y} may={tenMay(y)} lam={(fn) => lam(fn)} dang={dangChay} bo={k > 0} sau={sau} truc
            sao={d!.con.some((c) => c.id === y.child_id) ? saoTu(d!.con.find((c) => c.id === y.child_id)) : null}
            phu={chon === "ca" ? y.ten_con : undefined} />))}</The>)}
        </>
      ) : null}

      {/* #1463: kế hoạch con gửi có mục riêng, bấm mở đúng kế hoạch đó; vẫn là một phần của số «cần để ý» máy chủ đếm */}
      {keHoach.length ? (
        <>
          <TieuMuc chu={`Kế hoạch con gửi · ${keHoach.length}`} />
          <The>{keHoach.map((m, k) => (
            <HangViec key={m.id} dau={k === 0} ic="lich" mau="cam" tieu={m.tieu} phu={m.phu} bam={() => router.push(m.den as never)} nhanDoc={`${d?.chiXemKh ? "Xem" : "Xem và duyệt"}: ${m.tieu}`} />
          ))}</The>
        </>
      ) : null}

      {deYKhac.length ? (
        <>
          <TieuMuc chu={`Cần để ý · ${deYKhac.length}`} />
          <The>{deYKhac.map((m, k) => (
            <HangViec key={m.id} dau={k === 0} ic="canh_bao" mau="cam" tieu={m.tieu} phu={m.phu} bam={() => router.push(m.den as never)} />
          ))}</The>
        </>
      ) : null}

      {nvDuyet.length ? (
        <>
          <TieuMuc chu={`Con đã nộp · ${nvDuyet.length}`} />
          {khungThe("nop", <The>
            {nvDuyet.map((x, k) => {
              const [ic, mau] = hinhNv(x);
              const loai = x.so_ghi_am ? "ghi âm" : x.so_anh ? `${x.so_anh} ảnh` : "bấm «Xong»";
              return boNoi("nop", x.id, <HangViec key={x.id} dau={k === 0} ic={ic} mau={mau} tieu={x.ten} phu={`${x.ten_con} · ${loai} · ${gioPhut(x.nop_luc)}`}
                phai={<SaoVien n={x.sao ?? x.diem} dau nho />} bam={() => router.push(`/duyet/${x.id}` as never)} nhanDoc={`Xem bằng chứng ${x.ten}`} />);
            })}
            {nvDuyet.length > 1 ? <View style={{ marginTop: 8 }}><Nut chu={`Duyệt cả ${nvDuyet.length} · +${saoCa} sao`} ic="tick" rong dangChay={dangChay} bam={duyetCa} /></View> : null}
          </The>)}
        </>
      ) : null}

      {nvTrung.length ? (
        <>
          <TieuMuc chu={`Cần xem kỹ · ${nvTrung.length}`} />
          {khungThe("trung", <The>
            {nvTrung.map((x, k) => boNoi("trung", x.id, <HangViec key={x.id} dau={k === 0} ic="canh_bao" mau="cam" tieu={x.ten}
              phu={`${x.ten_con} · ${gioPhut(x.nop_luc)} · Giống ảnh đã nộp trước — xem trước khi duyệt`}
              phai={<SaoVien n={x.sao ?? x.diem} dau nho />} bam={() => router.push(`/duyet/${x.id}` as never)} nhanDoc={`Xem bằng chứng ${x.ten}, giống ảnh đã nộp trước`} />))}
          </The>)}
        </>
      ) : null}

      {qua.length ? (
        <>
          <TieuMuc chu={`Quà chờ trao · ${qua.length}`} />
          {khungThe("qua", <The>{qua.map((x, k) => boNoi("qua", x.id,
            <HangViec key={x.id} dau={k === 0} ic="qua" mau="cam" tieu={x.ten} phu={`${x.ten_con} · đang giữ ${x.diem} sao · ${truoc(x.created_at)}`}
              phai={<Nut chu="Trao quà" nho bam={() => setTrao(x)} nhanDoc={`Trao ${x.ten} cho ${x.ten_con}`} />} />
          ))}</The>)}
        </>
      ) : null}

      {tuDong.length ? <DaXuLy ds={tuDong} /> : null}
    </Man>
  );
  }
}

function DaXuLy({ ds }: { ds: NonNullable<ChoDuyetMoi["tuDong"]> }) {
  return (
    <>
      <TieuMuc chu={`Đã xử lý hôm nay · ${ds.length}`} phai={{ chu: "Xem tất cả", bam: () => router.push("/thong-bao" as never) }} />
      <The>{ds.map((x, k) => (
        <HangViec key={x.id} dau={k === 0} trai={<BieuTron ic={x.nguon === "aiirob" ? "game" : "tick"} mau={x.nguon === "aiirob" ? "tim" : "xanh"} />} tieu={x.ten}
          phu={`${x.ten_con} · ${x.nguon === "aiirob" ? "tự chấm" : "tự cộng sao"} ${gioPhut(x.duyet_luc)}`} phai={<SaoVien n={x.diem} dau nho />} />
      ))}</The>
    </>
  );
}
