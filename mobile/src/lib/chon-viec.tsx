// #1328 (Nghi 15/12, Bàn them-1jii7k19@v16 «Giao việc» + biến thể «Việc trống như D»): khối chọn việc gợi ý dùng chung màn Giao việc (/giao-nv)
// và phần Việc của tab «Việc & quà» khi bé chưa có việc nào — tab mục Học / Vận động / Giúp Ba Mẹ / Khác → MỘT thẻ «📚 Học · việc gợi ý / <bé> làm xong
// được sao», mỗi dòng icon · tên · ⭐ sao · ＋ (chọn ⇒ ✓ tròn đậm; việc bé đã có ⇒ «✓ Đã có» xám + «<bé> đang làm việc này», không chọn được).
// Nút rộng «✏️ Tự đặt việc / quà nhà» (Bàn .tu: viên lõm cao 52) và câu nút đáy «Chọn việc để thêm» / «Thêm N việc cho <bé>».
// Danh mục ở server/lib/danh-muc-viec.ts (docs/API.md «Danh mục việc»), emoji từng việc ở GET nhiem-vu/kho (server/lib/kho-viec.ts, #1221).
import { useCallback, useState } from "react";
import { useFocusEffect } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { bm } from "./api";
import { BONG } from "./clay";
import { hinhNv } from "./hang-ngay";
import { DongChon, TabMuc, TheDs, XemThem, type MauMuc } from "./lan-dau-ds";
import { cauLoi, Chu, M } from "./ui";

export type ViecDm = { ma: string; ten: string; /** emoji kho (#1221; máy chủ cũ không có ⇒ tra GET nhiem-vu/kho theo tên) */ e?: string; sao: number; tu12: boolean; bangChung: string; hinh: string; daCo: boolean };
export type ChuDe = { ma: string; ten: string; viec: ViecDm[] };
export type MucDm = { ma: "hoc" | "van_dong" | "giup_ba_me" | "khac"; ten: string; soViec: number; chuDe: ChuDe[]; /** Giúp Ba Mẹ: kho 100 việc «Xem thêm» (#1221) */ xemThem?: { soViec: number; chuDe: ChuDe[] } };
type Kho = { chuDe: { ten: string; e: string }[]; ds: { ten: string; e: string }[] };
export type DanhMucViec = { muc: MucDm[]; eViec: Map<string, string> };

/** Emoji + màu mỗi mục (📚 Học ngọc · 🏃 Vận động lam · 🏠 Giúp Ba Mẹ cam · 🧩 Khác ngọc — như bm1-ob-mau). */
export const MUC_TAB: Record<MucDm["ma"], { e: string; mau: MauMuc }> = { hoc: { e: "📚", mau: "ngoc" }, van_dong: { e: "🏃", mau: "lam" }, giup_ba_me: { e: "🏠", mau: "cam" },
  khac: { e: "🧩", mau: "ngoc" } };

/** Danh mục (mã + «Đã có» theo bé, kèm mục Khác) và kho emoji tải song song; kho lỗi ⇒ dùng emoji mục. */
export const taiDanhMucViec = async (con: string): Promise<DanhMucViec> => {
  const [d, kho] = await Promise.all([bm.goi<{ muc: MucDm[] }>(`nhiem-vu/danh-muc?con=${encodeURIComponent(con)}&khac=1`), bm.goi<Kho>("nhiem-vu/kho").catch(() => null)]);
  return { muc: d.muc, eViec: new Map(kho?.ds.map((v) => [v.ten, v.e]) ?? []) };
};

/** Việc chọn còn gửi được: còn trên màn (#1151 mã mục Khác đổi khi việc gốc bị tắt) và chưa thành «Đã có» (#1061 máy khác vừa thêm). */
export const chonGuiDuoc = (muc: MucDm[], chon: string[]) => {
  const moi = muc.flatMap((x) => [...x.chuDe, ...(x.xemThem?.chuDe ?? [])]).flatMap((cd) => cd.viec);
  const tren = new Set(moi.map((v) => v.ma)), daCo = new Set(moi.filter((v) => v.daCo).map((v) => v.ma));
  return chon.filter((x) => tren.has(x) && !daCo.has(x));
};

/** Câu nút đáy (Bàn: «Thêm 2 việc cho Bé Hai»; chưa chọn ⇒ nút mờ «Chọn việc để thêm»). */
export const cauThemViec = (n: number, ten: string) => (n ? `Thêm ${n} việc cho ${ten}` : "Chọn việc để thêm");

/** POST nhiem-vu/danh-muc {con, viec} — trả số việc tạo mới + id (để tab đưa việc vừa thêm lên đầu). */
export const guiViecDanhMuc = (con: string, viec: string[]) => bm.goi<{ taoMoi: number; ids?: string[] }>("nhiem-vu/danh-muc", { con, viec });

/** Tab «Việc & quà» khi bé chưa có việc (#1328): danh mục + lựa chọn theo bé `con` (undefined ⇒ không tải). Tải lại mỗi lần tab được mở lại;
 *  đổi bé (ở Hôm nay) ⇒ tải danh mục bé mới, xoá lựa chọn cũ. Kết quả tải cho bé cũ về muộn không hiện cho bé mới. */
export function useKhoViecTrong(con: string | undefined) {
  const [kq, setKq] = useState<{ con: string; dm?: DanhMucViec; loi?: string } | null>(null);
  const [chon, setChon] = useState<string[]>([]);
  const [muc, setMuc] = useState<MucDm["ma"]>("hoc");
  const [moThem, setMoThem] = useState(false);
  const [conCu, setConCu] = useState(con);
  if (con !== conCu) { setConCu(con); setChon([]); setMuc("hoc"); setMoThem(false); }
  const tai = useCallback(async () => {
    if (!con) return;
    try { setKq({ con, dm: await taiDanhMucViec(con) }); } catch (e) { setKq({ con, loi: cauLoi(e) }); }
  }, [con]);
  useFocusEffect(useCallback(() => { tai(); }, [tai]));
  const cua = kq && kq.con === con ? kq : null;   // kết quả của đúng bé đang xem (bé cũ về muộn ⇒ bỏ)
  const dm = cua?.dm;
  return {
    dm, loi: cua?.loi, tai, chon, muc, setMuc, moThem, doiMoThem: () => setMoThem((x) => !x),
    doi: (ma: string) => setChon((x) => (x.includes(ma) ? x.filter((y) => y !== ma) : [...x, ma])), xoaChon: () => setChon([]),
    /** việc chọn còn gửi được (đếm trên nút đáy) */ chonThat: dm ? chonGuiDuoc(dm.muc, chon) : [],
  };
}

/** Nút rộng «✏️ Tự đặt việc» / «✏️ Tự đặt quà nhà» (Bàn .tu: viên lõm cao 52, bo 26, chữ 15/800 giữa). Chữ nằm riêng một nút chữ ⇒ đọc / tìm đúng tên. */
export function NutTuDat({ chu, bam }: { chu: string; bam: () => void }) {
  return (
    <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={chu}
      style={({ pressed }) => [{ minHeight: 52, borderRadius: 26, backgroundColor: M.the, boxShadow: BONG.lom, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8,
        paddingHorizontal: 16 }, pressed && { opacity: 0.7 }]}>
      <Text style={{ fontSize: 18, lineHeight: 24 }} accessibilityElementsHidden importantForAccessibility="no">✏️</Text>
      <Chu kieu="rat" co={15} mau={M.chinhInk} dong={1}>{chu}</Chu>
    </Pressable>
  );
}

/** Dòng đầu thẻ danh sách (Bàn .hd): ô emoji lõm 40 · tên đậm + câu phụ; dòng đầu tiên phía dưới có vạch trên. */
export function DauThe({ e, tieu, phu }: { e: string; tieu: string; phu?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 56, paddingVertical: 6 }}>
      <View style={{ width: 40, height: 40, borderRadius: 14, boxShadow: BONG.lom, alignItems: "center", justifyContent: "center" }}>
        <Text style={{ fontSize: 20, lineHeight: 26 }} accessibilityElementsHidden importantForAccessibility="no">{e}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Chu kieu="rat" co={15} dong={2}>{tieu}</Chu>
        {phu ? <Chu kieu="dam" co={12} mau={M.chu2} dong={2}>{phu}</Chu> : null}
      </View>
    </View>
  );
}

/** Tab mục + MỘT thẻ việc gợi ý của mục đang chọn (các chủ đề gộp liền một danh sách); Giúp Ba Mẹ còn dòng «Xem thêm N việc» mở kho 100 việc (#1221). */
export function KhoViec({ dm, ten, muc, doiMuc, chon, doi, moThem, doiMoThem }: {
  dm: DanhMucViec; /** tên gọi bé — «<bé> làm xong được sao», «<bé> đang làm việc này» */ ten: string; muc: MucDm["ma"]; doiMuc: (m: MucDm["ma"]) => void;
  chon: string[]; doi: (ma: string) => void; moThem: boolean; doiMoThem: () => void;
}) {
  const m = dm.muc.find((x) => x.ma === muc) ?? dm.muc[0];
  if (!m) return null;
  const t = MUC_TAB[m.ma] ?? MUC_TAB.khac;
  const dong = (v: ViecDm) => (
    // việc bé đã có (#1061): viên xám «✓ Đã có» + dòng phụ, không chọn được; mục Khác: việc Ba Mẹ tự thêm ⇒ icon theo tasks.hinh (như danh sách việc)
    <DongChon key={v.ma} e={v.e ?? dm.eViec.get(v.ten) ?? t.e} ic={v.ma.startsWith("nv:") ? hinhNv({ hinh: v.hinh })[0] : undefined} mau={t.mau} ten={v.ten} sao={v.sao} lon={v.tu12}
      phu={v.daCo ? `${ten} đang làm việc này` : undefined} daCo={v.daCo} chon={!v.daCo && chon.includes(v.ma)} bam={() => { if (!v.daCo) doi(v.ma); }} />
  );
  const viec = m.chuDe.flatMap((cd) => cd.viec);
  const them = m.xemThem;
  return (
    <>
      <TabMuc cuon ds={dm.muc.map((x) => ({ ma: x.ma, chu: `${MUC_TAB[x.ma]?.e ?? "🧩"} ${x.ten}` }))} dang={m.ma} doi={doiMuc} />
      {m.ma === "khac" && !viec.length ? (
        // #1151: chưa có việc tự thêm nào ngoài 3 mục ⇒ nói mục này chứa gì (lối thêm: «Tự đặt việc» ở trên)
        <TheDs>
          <View style={{ paddingVertical: 12, paddingHorizontal: 2, gap: 2 }}>
            <Chu kieu="rat" co={14.5}>Chưa có việc nào ở mục Khác</Chu>
            <Chu kieu="dam" co={13} mau={M.chu2}>Việc Ba Mẹ tự thêm mà không chọn mục, hoặc chọn «Khác», sẽ nằm ở đây để giao cho các con.</Chu>
          </View>
        </TheDs>
      ) : (
        <TheDs>
          <DauThe e={t.e} tieu={`${m.ten} · việc gợi ý`} phu={`${ten} làm xong được sao`} />
          {viec.map(dong)}
          {them && moThem ? them.chuDe.flatMap((cd) => cd.viec).map(dong) : null}
        </TheDs>
      )}
      {them ? <XemThem so={them.soViec} soChuDe={them.chuDe.length} daChon={them.chuDe.flatMap((cd) => cd.viec).filter((v) => !v.daCo && chon.includes(v.ma)).length}
        mo={moThem} doi={doiMoThem} /> : null}
    </>
  );
}
