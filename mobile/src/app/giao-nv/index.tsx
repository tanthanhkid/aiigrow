// «Giao việc» (bàn 17/11 them-1jii7k19@v10 — cùng khung «Một ngày của <Con>» bm1-ob-mau): Grow nói «Một ngày của <Con> · Chạm ＋ để thêm vào ngày của con», thanh mục
// #1221: MỘT kho việc với Lần đầu (server/lib/kho-viec.ts, #1165) — Học 20 · Vận động 18 · Giúp Ba Mẹ 20 theo chủ đề + «Xem thêm 100 việc» (10 chủ đề) · Khác 15 + (#1151: việc Ba Mẹ tự thêm không chọn mục / chọn «Khác», bàn bản 10/12 — chọn = chép việc sang Con này), mỗi việc: icon lõm · tên (nhãn «12+» việc nặng) · sao · ＋ (chạm = chọn, tick ngọc); «Chọn tất cả»
// từng nhóm; việc con đã có hiện viên xám «✓ Đã có» (#1061), không chọn lại được. Đáy: «Thêm vào ngày của <Con>» = POST nhiem-vu/danh-muc {con, viec} · «+ Ba Mẹ tự thêm việc» → bảng trượt them-6pjz1stu (lib/tu-them-viec).
// #1273: bé = ?con= (mở từ màn của một bé) hoặc bé đang chọn ở Hôm nay (lib/be-dang-chon, dùng chung toàn app); nhà nhiều bé chỉ có dòng «bé đang xem», không dải chọn bé. Danh mục ở server/lib/danh-muc-viec.ts (docs/API.md «Danh mục việc»).
import { useMemo, useState } from "react";
import { useBeDangChon } from "@/lib/be-dang-chon";
import { DongBeDangXem } from "@/lib/ui-chung";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { bm, type GiaDinh } from "@/lib/api";
import { BaoLoi, baoKhiVe, ChoTai, Chu, M, Man, Nut, The, useLam, useTai } from "@/lib/ui";
import { DaiCon, OLomIcon } from "@/lib/ui-viec";
import { HangViec, hinhNv, tenGoi, type NhiemVuMoi } from "@/lib/hang-ngay";
import { viecCuaCon, xemViecCuaCon } from "@/lib/nv-tab";
import { LienKet } from "@/lib/lan-dau";
import { BongGrow, DauNhom, DongChon, TabMuc, TheDs, XemThem, type MauMuc } from "@/lib/lan-dau-ds";

type ViecDm = { ma: string; ten: string; /** emoji kho (#1221; máy chủ cũ không có ⇒ tra GET nhiem-vu/kho theo tên) */ e?: string; sao: number; tu12: boolean; bangChung: string; hinh: string; daCo: boolean };
type ChuDe = { ma: string; ten: string; viec: ViecDm[] };
type MucDm = { ma: "hoc" | "van_dong" | "giup_ba_me" | "khac"; ten: string; soViec: number; chuDe: ChuDe[]; /** Giúp Ba Mẹ: kho 100 việc «Xem thêm» (#1221) */ xemThem?: { soViec: number; chuDe: ChuDe[] } };
type Kho = { chuDe: { ten: string; e: string }[]; ds: { ten: string; e: string }[] };

/** Emoji + màu mỗi mục (thiết kế: 📚 Học ngọc · 🏃 Vận động lam · 🏠 Giúp Ba Mẹ cam — như bm1-ob-mau; #1151 🧩 Khác ngọc). */
const MUC_TAB: Record<MucDm["ma"], { e: string; mau: MauMuc }> = { hoc: { e: "📚", mau: "ngoc" }, van_dong: { e: "🏃", mau: "lam" }, giup_ba_me: { e: "🏠", mau: "cam" },
  khac: { e: "🧩", mau: "ngoc" } };

export default function GiaoViec() {
  // ?ve=1: mở từ danh sách bước (Bước tiếp của bé mới) ⇒ thêm xong quay lại đó, không sang Việc & quà (#1048)
  const { con: conSan, ve } = useLocalSearchParams<{ con?: string; ve?: string }>();
  const g = useTai(() => bm.goi<GiaDinh>("gia-dinh"));
  // #1273: bé dùng chung toàn app (Hôm nay chọn) — ?con= hợp lệ thắng và thành bé đang chọn (như các tab); #1001: ?con= mới (web dùng lại màn) luôn thắng
  const [hien, doiBe] = useBeDangChon(g.d?.con, conSan);
  // #1001: ?con= không khớp bé nào (hồ sơ đã xoá / đường dẫn cũ) ⇒ KHÔNG lặng lẽ giao cho bé khác — bắt Ba Mẹ chọn bé trước (chọn xong = bé đang chọn chung)
  const [chonLai, setChonLai] = useState<{ san?: string; id: string } | null>(null);
  if (!g.d) return <Man lui={{ chu: "" }} tieu={TIEU}><ChoTai loi={g.loi} matMang={g.matMang} tai={g.tai} /></Man>;
  const sanLa = !!conSan && !g.d.con.some((x) => x.id === conSan);
  const daChonLai = chonLai && chonLai.san === conSan ? chonLai.id : null;
  const c = sanLa && g.d.con.length > 1   // nhà một bé: không có ai để nhầm
    ? g.d.con.find((x) => x.id === daChonLai)
    : g.d.con.find((x) => x.id === hien) ?? g.d.con[0];
  if (!c && g.d.con.length) {
    return (
      <Man lui={{ chu: "" }} tieu={TIEU}>
        <Chu kieu="rat" co={16}>Chọn bé để giao việc</Chu>
        <DaiCon ds={g.d.con} chon={null} doi={(x) => { setChonLai({ san: conSan, id: x.id }); doiBe(x.id); }} />
      </Man>
    );
  }
  if (!c) return <Man lui={{ chu: "" }} tieu={TIEU}><The><Chu mau={M.chu2}>Chưa có hồ sơ con. Thêm con ở «Cả nhà» để giao việc.</Chu></The></Man>;
  // một khối theo Con (key) ⇒ đổi con là tải lại đúng danh mục (đánh dấu «Đã có» theo con) và xoá lựa chọn cũ
  return <GiaoCho key={c.id} c={c} nhieuCon={g.d.con.length > 1} veLai={ve === "1"} />;
}

const TIEU = "Giao việc";
// Việc gợi ý đã chạm ＋ giữ theo Con khi mở «+ Ba Mẹ tự thêm việc» rồi quay lại (màn có thể dựng lại ⇒ không để state mất im lặng — #756)
const chonGiu = new Map<string, string[]>();

function GiaoCho({ c, nhieuCon, veLai }: { c: GiaDinh["con"][number]; nhieuCon: boolean; veLai: boolean }) {
  // danh mục (mã + «Đã có» theo Con) và kho việc (emoji từng việc / chủ đề — cùng tên, server/lib/kho-viec.ts) tải song song
  const dm = useTai(async () => {
    // #1048: kèm danh sách việc hiện có ⇒ dòng «<Con> đang có N việc · Xem ›» (lỗi ⇒ bỏ dòng, không chặn màn)
    const [d, kho, nv] = await Promise.all([bm.goi<{ muc: MucDm[] }>(`nhiem-vu/danh-muc?con=${encodeURIComponent(c.id)}&khac=1`),
      bm.goi<Kho>("nhiem-vu/kho").catch(() => null), bm.goi<{ ds: NhiemVuMoi[] }>("nhiem-vu").catch(() => null)]);
    return { muc: d.muc, eViec: new Map(kho?.ds.map((v) => [v.ten, v.e]) ?? []), eChuDe: new Map(kho?.chuDe.map((x) => [x.ten, x.e]) ?? []),
      soViec: nv ? viecCuaCon(nv.ds, c.id).length : null };
  });
  const [muc, setMuc] = useState<MucDm["ma"]>("hoc");
  const [moThem, setMoThem] = useState(false);   // «Xem thêm 100 việc» (Giúp Ba Mẹ)
  const [chon, setChon0] = useState<string[]>(() => chonGiu.get(c.id) ?? []);
  const setChon = (f: string[] | ((x: string[]) => string[])) => setChon0((x) => { const n = typeof f === "function" ? f(x) : f; chonGiu.set(c.id, n); return n; });
  const { lam, loi: loiLam, dangChay } = useLam();
  const tieu = TIEU;
  const m = useMemo(() => dm.d?.muc.find((x) => x.ma === muc) ?? dm.d?.muc[0], [dm.d, muc]);
  if (!dm.d || !m) return <Man lui={{ chu: "" }} tieu={tieu}><ChoTai loi={dm.loi} matMang={dm.matMang} tai={dm.tai} /></Man>;
  const { eViec, eChuDe, soViec } = dm.d;
  // #1061: việc đã thành «Đã có» (máy khác vừa thêm) không còn tick ⇒ cũng không đếm / không gửi, dù còn trong lựa chọn giữ (chonGiu)
  const moiNhom = dm.d.muc.flatMap((x) => [...x.chuDe, ...(x.xemThem?.chuDe ?? [])]);
  const daCo = new Set(moiNhom.flatMap((cd) => cd.viec.filter((v) => v.daCo).map((v) => v.ma)));
  // #1151: mã mục Khác (nv:<id>) đổi khi việc gốc bị tắt ⇒ chỉ đếm / gửi mã còn trên màn
  const conTren = new Set(moiNhom.flatMap((cd) => cd.viec.map((v) => v.ma)));
  const chonThat = chon.filter((x) => conTren.has(x) && !daCo.has(x));

  const doi = (ma: string) => setChon((x) => (x.includes(ma) ? x.filter((y) => y !== ma) : [...x, ma]));
  const conLai = (cd: ChuDe) => cd.viec.filter((v) => !v.daCo).map((v) => v.ma);
  const nhomChon = (cd: ChuDe) => {
    const ds = conLai(cd);
    if (!ds.length) return {};
    const du = ds.every((x) => chon.includes(x));
    return { het: du, bam: () => setChon((x) => (du ? x.filter((y) => !ds.includes(y)) : [...new Set([...x, ...ds])])) };
  };
  const them = () => lam(async () => {
    const r = await bm.goi<{ taoMoi: number; ids?: string[] }>("nhiem-vu/danh-muc", { con: c.id, viec: chonThat });
    chonGiu.delete(c.id);
    baoKhiVe(r.taoMoi ? `Đã thêm ${r.taoMoi} việc vào ngày của ${c.ten}` : `${c.ten} đã có sẵn các việc này`);
    if (veLai) router.back(); else xemViecCuaCon(c.id, r.ids ?? []);   // #1048: về thẳng danh sách việc của bé, việc vừa thêm ở đầu (trừ khi mở từ danh sách bước)
  });
  const t = MUC_TAB[m.ma] ?? MUC_TAB.khac;
  const ds = (cd: ChuDe) => (
    <TheDs>
      {cd.viec.map((v, i) => (
        // việc con đã có (#1061): viên xám «✓ Đã có» + dòng phụ, không bấm chọn được — việc vừa chọn giữ tick đen
        // mục Khác: việc Ba Mẹ tự thêm ⇒ icon theo tasks.hinh (như danh sách việc), không có trong kho emoji
        <DongChon key={v.ma} dau={!i} e={v.e ?? eViec.get(v.ten) ?? t.e} ic={v.ma.startsWith("nv:") ? hinhNv({ hinh: v.hinh })[0] : undefined} mau={t.mau} ten={v.ten} sao={v.sao} lon={v.tu12} phu={v.daCo ? `${c.ten} đang làm việc này` : undefined}
          daCo={v.daCo} chon={!v.daCo && chon.includes(v.ma)} bam={() => { if (!v.daCo) doi(v.ma); }} />
      ))}
    </TheDs>
  );
  const nhomCd = (cd: ChuDe) => (
    <View key={cd.ma} style={{ gap: 6 }}>
      <DauNhom con chu={`${eChuDe.get(cd.ten) ?? t.e} ${cd.ten}`} mau={t.mau} {...nhomChon(cd)} />
      {ds(cd)}
    </View>
  );
  return (
    <Man lui={{ chu: "" }} tieu={tieu} tai={dm.tai}
      day={<>
        <BaoLoi loi={loiLam} />
        {/* #1036: nút mờ khi chưa chọn việc ⇒ nói cách chọn ngay sát nút */}
        {chonThat.length ? null : <Chu kieu="dam" co={13.5} mau={M.chu2} style={{ textAlign: "center" }}>Chạm ＋ để chọn việc</Chu>}
        <Nut chu={chonThat.length ? `Thêm ${chonThat.length} việc vào ngày của ${c.ten}` : `Thêm vào ngày của ${c.ten}`} ic="sao" ic3d rong dangChay={dangChay} tat={!chonThat.length} bam={them} />
        <LienKet chu="+ Ba Mẹ tự thêm việc" bam={() => router.push(`/giao-nv/tu-dat?con=${c.id}${m.ma === "khac" ? "" : `&muc=${m.ma}`}&sau=2${veLai ? "&ve=1" : ""}` as never)} />
      </>}>
      {/* #1273: nhà nhiều bé ⇒ dòng «bé đang xem» (đổi bé ở Hôm nay), không dải chọn bé */}
      {nhieuCon ? <DongBeDangXem be={{ ...c, ten: tenGoi(c.ten) }} /> : null}
      {/* #1048: màn Giao việc có lối xem việc bé đang có (trước chỉ có ở tab Việc & quà) */}
      {/* mở từ danh sách bước (?ve=1) ⇒ không có dòng này: «Xem ›» sẽ đóng danh sách bước */}
      {soViec && !veLai ? (
        <The>
          <HangViec dau trai={<OLomIcon ic="lich" />} tieu={`${c.ten} đang có ${soViec} việc`} phu="Việc mỗi ngày · ở Việc & quà"
            phai={<Chu kieu="rat" co={14} mau={M.lienKet}>Xem ›</Chu>} nhanDoc={`Xem ${soViec} việc của ${c.ten}`} bam={() => xemViecCuaCon(c.id)} />
        </The>
      ) : null}
      {/* thiết kế them-1jii7k19@v10 (cùng khung bm1-ob-mau): bong bóng Grow · tab emoji · nhóm «📚 Học 7 Chọn tất cả» · dòng emoji ＋ */}
      <BongGrow tieu={`Một ngày của ${c.ten}`} phu="Chạm ＋ để thêm vào ngày của con" />
      <TabMuc cuon ds={dm.d.muc.map((x) => ({ ma: x.ma, chu: `${MUC_TAB[x.ma]?.e ?? "🧩"} ${x.ten}` }))} dang={m.ma} doi={setMuc} />
      {m.ma === "khac" && !m.soViec ? (
        // #1151: chưa có việc tự thêm nào ngoài 3 mục ⇒ nói mục này chứa gì, lối thêm ở đáy («+ Ba Mẹ tự thêm việc»)
        <The>
          <Chu kieu="rat" co={14.5}>Chưa có việc nào ở mục Khác</Chu>
          <Chu kieu="dam" co={13} mau={M.chu2}>Việc Ba Mẹ tự thêm mà không chọn mục, hoặc chọn «Khác», sẽ nằm ở đây để giao cho các con.</Chu>
        </The>
      ) : m.chuDe.length === 1 ? (
        <>
          <DauNhom chu={`${t.e} ${m.ten}`} dem={String(m.soViec)} mau={t.mau} {...nhomChon(m.chuDe[0])} />
          {ds(m.chuDe[0])}
        </>
      ) : (
        <>
          <DauNhom chu={`${t.e} ${m.ten}`} dem={`${m.soViec} · ${m.chuDe.length} chủ đề`} mau={t.mau} />
          {m.chuDe.map(nhomCd)}
          {/* #1221: như Lần đầu — kho 100 việc / 10 chủ đề sau dòng «Xem thêm» */}
          {m.xemThem ? <>
            <XemThem so={m.xemThem.soViec} soChuDe={m.xemThem.chuDe.length} daChon={m.xemThem.chuDe.flatMap((cd) => cd.viec).filter((v) => chonThat.includes(v.ma)).length}
              mo={moThem} doi={() => setMoThem((x) => !x)} />
            {moThem ? m.xemThem.chuDe.map(nhomCd) : null}
          </> : null}
        </>
      )}
    </Man>
  );
}
