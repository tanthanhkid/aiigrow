// «Giao việc» — #1328 (Nghi 15/12, Bàn them-1jii7k19@v16): từ trên xuống «Giao việc» + dòng bé (tên · sao · Đổi bé ở Hôm nay) → nút rộng «✏️ Tự đặt việc»
// (→ /giao-nv/tu-dat, bảng them-6pjz1stu) → tab mục Học / Vận động / Giúp Ba Mẹ / Khác → MỘT thẻ việc gợi ý của mục đang chọn (lib/chon-viec, dùng chung
// phần Việc trống của tab Việc & quà). Đáy một nút: chưa chọn ⇒ «Chọn việc để thêm» mờ; chọn N ⇒ «Thêm N việc cho <bé>» = POST nhiem-vu/danh-muc {con, viec}.
// Bỏ Grow, thẻ «<bé> đang có N việc · Xem ›», dòng «Chạm ＋ để chọn việc», link «+ Ba Mẹ tự thêm việc» ở đáy.
// #1221: MỘT kho việc với Lần đầu (server/lib/kho-viec.ts) — Giúp Ba Mẹ có «Xem thêm 100 việc»; #1151 mục Khác = việc Ba Mẹ tự thêm (chọn = chép sang bé này);
// #1061 việc bé đã có ⇒ «✓ Đã có», không chọn lại được.
// #1273: bé = ?con= (mở từ màn của một bé) hoặc bé đang chọn ở Hôm nay (lib/be-dang-chon, dùng chung toàn app); không dải chọn bé.
import { useState } from "react";
import { useBeDangChon } from "@/lib/be-dang-chon";
import { DongBeDangXem } from "@/lib/ui-chung";
import { router, useLocalSearchParams } from "expo-router";
import { bm, type GiaDinh } from "@/lib/api";
import { BaoLoi, baoKhiVe, ChoTai, Chu, M, Man, Nut, The, useLam, useTai } from "@/lib/ui";
import { DaiCon } from "@/lib/ui-viec";
import { tenGoi } from "@/lib/hang-ngay";
import { xemViecCuaCon } from "@/lib/nv-tab";
import { cauThemViec, chonGuiDuoc, guiViecDanhMuc, KhoViec, NutTuDat, taiDanhMucViec, type MucDm } from "@/lib/chon-viec";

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
// Việc gợi ý đã chạm ＋ giữ theo Con khi mở «Tự đặt việc» rồi quay lại (màn có thể dựng lại ⇒ không để state mất im lặng — #756)
const chonGiu = new Map<string, string[]>();

function GiaoCho({ c, nhieuCon, veLai }: { c: GiaDinh["con"][number]; nhieuCon: boolean; veLai: boolean }) {
  const dm = useTai(() => taiDanhMucViec(c.id));
  const [muc, setMuc] = useState<MucDm["ma"]>("hoc");
  const [moThem, setMoThem] = useState(false);   // «Xem thêm 100 việc» (Giúp Ba Mẹ)
  const [chon, setChon0] = useState<string[]>(() => chonGiu.get(c.id) ?? []);
  const setChon = (f: (x: string[]) => string[]) => setChon0((x) => { const n = f(x); chonGiu.set(c.id, n); return n; });
  const { lam, loi: loiLam, dangChay } = useLam();
  const ten = tenGoi(c.ten);
  if (!dm.d) return <Man lui={{ chu: "" }} tieu={TIEU}><ChoTai loi={dm.loi} matMang={dm.matMang} tai={dm.tai} /></Man>;
  const chonThat = chonGuiDuoc(dm.d.muc, chon);
  const doi = (ma: string) => setChon((x) => (x.includes(ma) ? x.filter((y) => y !== ma) : [...x, ma]));
  const them = () => lam(async () => {
    const r = await guiViecDanhMuc(c.id, chonThat);
    chonGiu.delete(c.id);
    baoKhiVe(r.taoMoi ? `Đã thêm ${r.taoMoi} việc vào ngày của ${c.ten}` : `${c.ten} đã có sẵn các việc này`);
    if (veLai) router.back(); else xemViecCuaCon(c.id, r.ids ?? []);   // #1048: về thẳng danh sách việc của bé, việc vừa thêm ở đầu (trừ khi mở từ danh sách bước)
  });
  return (
    <Man lui={{ chu: "" }} tieu={TIEU} tai={dm.tai}
      day={<>
        <BaoLoi loi={loiLam} />
        <Nut chu={cauThemViec(chonThat.length, c.ten)} rong dangChay={dangChay} tat={!chonThat.length} bam={them} />
      </>}>
      {/* Bàn .be: dòng bé ngay dưới tiêu đề (nhà một bé: không có «Đổi bé ở Hôm nay») */}
      <DongBeDangXem be={{ ...c, ten }} doi={nhieuCon} />
      <NutTuDat chu="Tự đặt việc" bam={() => router.push(`/giao-nv/tu-dat?con=${c.id}${muc === "khac" ? "" : `&muc=${muc}`}&sau=2${veLai ? "&ve=1" : ""}` as never)} />
      <KhoViec dm={dm.d} ten={c.ten} muc={muc} doiMuc={setMuc} chon={chon} doi={doi} moThem={moThem} doiMoThem={() => setMoThem((x) => !x)} />
    </Man>
  );
}
