// «Thêm quà cho <Con>» (bàn 17/11 them-dlul0jlr@v8; thiết kế 14/11 bm-sao-qua/04, L14 · N12): lọc Tất cả · Ba Mẹ mua · Quà nhà; hai nhóm «Quà Ba Mẹ mua · trả tiền»
// (voucher AiiGrow có giá tiền) và «Quà nhà · không tốn tiền»; mỗi mẫu có giá sao gợi ý, quà đã có đánh «Đã có», bấm + để chọn;
// #1163: quà nhà không số lượng («con đổi bao nhiêu lần cũng được»); «Tự đặt quà nhà» ⇒ form chuẩn /vi/qua-sua (bàn f0fnp733); lùi / thêm xong ⇒ tab Quà của bé.
// #1328 (Nghi 15/12, Bàn biến thể bt-n1512vq-2 «Thêm quà như D» — cùng kiểu Giao việc them-1jii7k19@v16): tiêu đề «Thêm quà» + dòng bé (tên · sao) →
// nút rộng «✏️ Tự đặt quà nhà» → MỘT thẻ «🎁 Quà nhà · không tốn tiền», mỗi dòng như dòng việc (icon · tên + dòng phụ · ⭐ sao · ＋ / «✓ Đã có», chọn ⇒ ✓ tròn đậm);
// đáy «Chọn quà để thêm» mờ / «Thêm N quà cho <bé>».
// «Tự đặt quà nhà» (đầu trang — #1001) ⇒ tab «Ba Mẹ tự điền» của «Quà của <Con>»; «Thêm N quà» ⇒ POST qua/thu-vien {mau, soLuong, con} (#502: «Ba Mẹ mua» có +/− «Đang có: N»). GET qua/thu-vien?con= (docs/API.md «S3»).
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { bm, type GiaDinh } from "@/lib/api";
import { DongQua } from "@/lib/dong-qua";
import { Anh3D } from "@/lib/lan-dau";
import { cauThemQua, doiChonMau, icQua, type MauQua, type NhomThuVien } from "@/lib/s3";
import { BaoLoi, baoKhiVe, ChoTai, ChonMot, Chu, M, Man, Nut, The, tien, useLam, useTai, type TenIcon } from "@/lib/ui";
import type { Ten3D } from "@/lib/icon-3d";
import { DauThe, NutTuDat } from "@/lib/chon-viec";
import { DongChon, TheDs } from "@/lib/lan-dau-ds";
import { tenGoi } from "@/lib/hang-ngay";
import { DongBeDangXem } from "@/lib/ui-chung";
import { MUA_QUA_BAT } from "@/lib/mua-qua";
import { veTabQua } from "@/lib/ve-tab-qua";

const IC_NHOM: Record<string, Ten3D> = { ba_me_mua: "the_qua", qua_nha: "qua" };
const NGAN: Record<string, string> = { ba_me_mua: "Ba Mẹ mua", qua_nha: "Quà nhà" };
/** Câu phụ dưới tên nhóm (chữ của bàn dlul0jlr). */
const MO_TA: Record<string, string> = { ba_me_mua: "Ba Mẹ mua trước, con đủ sao thì nhận", qua_nha: "Ba Mẹ tự trao · con đổi bao nhiêu lần cũng được" };

// Quà đã chạm ＋ giữ theo bé khi rời màn (#1433: chạm dòng bé ⇒ mở Hôm nay, màn này đóng) — không mất im lặng, cùng cách Giao việc (#756)
const chonGiu = new Map<string, string[]>();

export default function ThuVienQua() {
  const { con } = useLocalSearchParams<{ con?: string }>();
  const { d, loi, matMang, tai } = useTai(async () => {
    const [tv, g] = await Promise.all([bm.goi<{ nhom: NhomThuVien[] }>(con ? `qua/thu-vien?con=${encodeURIComponent(con)}` : "qua/thu-vien"), bm.goi<GiaDinh>("gia-dinh")]);
    // #1047: tắt mua quà ⇒ bỏ nhóm «Ba Mẹ mua» (máy chủ cũng đã bỏ — lọc thêm cho chắc)
    const be = con ? g.con.find((c) => c.id === con) ?? null : null;
    return { nhom: tv.nhom.filter((g) => MUA_QUA_BAT || g.ma !== "ba_me_mua"), ten: be?.ten ?? null, be, nhieuCon: g.con.length > 1 };
  });
  const [loc, setLoc] = useState<string | null>(null);
  const [chon, setChon0] = useState<string[]>(() => chonGiu.get(con ?? "") ?? []);
  const setChon = (f: (x: string[]) => string[]) => setChon0((x) => { const n = f(x); chonGiu.set(con ?? "", n); return n; });
  // #502: «Ba Mẹ mua» có số lượng — +/− «Đang có: N» như bước quà Lần đầu; quà nhà không đếm (bấm + để thêm)
  const [sl, setSl] = useState<Record<string, number>>({});
  const { lam, loi: loiLam, dangChay } = useLam();
  const tieu = "Thêm quà";
  const lui = { chu: "", bam: () => veTabQua(con) };
  if (!d) return <Man lui={lui} tieu={tieu}><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const goc = (m: MauQua) => m.dangCo ?? (m.daCo ? 1 : 0);   // quà cũ không đếm (dangCo null) = đang có 1, không phải «Hết»
  const soMua = (m: MauQua) => sl[m.ma] ?? goc(m);
  const doiMua = d.nhom.filter((g) => g.ma === "ba_me_mua").flatMap((g) => g.ds).filter((m) => soMua(m) !== goc(m) && (soMua(m) > 0 || m.daCo));
  const daCo = new Set(d.nhom.flatMap((g) => g.ds).filter((m) => m.daCo).map((m) => m.ma));
  const chonThat = chon.filter((ma) => !daCo.has(ma));   // lựa chọn giữ lại mà quà đã được thêm ở chỗ khác ⇒ bỏ
  const soDoi = chonThat.length + doiMua.length;
  const them = () => lam(async () => {
    const soLuong = Object.fromEntries(doiMua.map((m) => [m.ma, soMua(m)]));
    const r = await bm.goi<{ taoMoi: number }>("qua/thu-vien", { mau: [...chonThat, ...doiMua.map((m) => m.ma)], ...(doiMua.length ? { soLuong } : {}), ...(con ? { con } : {}) });
    chonGiu.delete(con ?? "");
    baoKhiVe(r.taoMoi ? `Đã thêm ${r.taoMoi} quà${d.ten ? ` cho ${d.ten}` : ""}` : "Đã cập nhật số lượng quà");
    veTabQua(con);
  });
  const nhom = d.nhom.filter((g) => !loc || g.ma === loc);
  return (
    <Man lui={lui} tieu={tieu}
      day={<><BaoLoi loi={loiLam} /><Nut chu={cauThemQua(soDoi, d.ten)} rong dangChay={dangChay} tat={!soDoi} bam={them} /></>}>
      {/* #1328: dòng bé (tên · sao) dưới tiêu đề, như Giao việc */}
      {d.be ? <DongBeDangXem be={{ ...d.be, ten: tenGoi(d.be.ten) }} doi={d.nhieuCon} /> : null}
      {/* #1001: «Tự đặt quà nhà» đứng ĐẦU trang (trước ở cuối, phải kéo xuống tận đáy mới thấy) */}
      <NutTuDat chu="Tự đặt quà nhà" bam={() => router.push({ pathname: "/vi/qua-sua", params: con ? { con } : {} })} />
      {/* #492 Bàn: ba tab chia đều «Tất cả / Ba Mẹ mua / Quà nhà» */}
      {d.nhom.length > 1 ? <ChonMot ds={[{ gia: "", chu: "Tất cả" }, ...d.nhom.map((g) => ({ gia: g.ma as string, chu: NGAN[g.ma] ?? g.ten }))]} gia={loc ?? ""} doi={(v) => setLoc(v || null)} /> : null}
      {nhom.map((g) => g.ma !== "ba_me_mua" ? (
        // #1328: quà nhà = MỘT thẻ cùng kiểu thẻ việc gợi ý (dòng đầu 🎁 + câu phụ, mỗi dòng DongChon)
        <TheDs key={g.ma}>
          <DauThe e="🎁" tieu={g.phu ? `${g.ten} · ${g.phu}` : g.ten} phu={MO_TA[g.ma]} />
          {g.ds.map((m) => (
            <DongChon key={m.ma} e="🎁" ic={icQua(m) as TenIcon} ten={m.ten} phu={[m.menhGia ? tien(m.menhGia) : null, m.moTa].filter(Boolean).join(" · ") || undefined} sao={m.sao}
              daCo={m.daCo} chon={!m.daCo && chon.includes(m.ma)} bam={() => setChon((c) => doiChonMau(c, m))} />
          ))}
        </TheDs>
      ) : (
        <View key={g.ma} style={{ gap: 8 }}>
          <The sat>
            {/* thiết kế dlul0jlr@v8: đầu nhóm là dòng đầu của thẻ — ô icon 40 · «Quà Ba Mẹ mua · trả tiền» + câu phụ */}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, paddingHorizontal: 14 }}>
              {IC_NHOM[g.ma] ? <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: M.xamSoft, alignItems: "center", justifyContent: "center" }}><Anh3D ten={IC_NHOM[g.ma]} co={24} /></View> : null}
              <View style={{ flex: 1, minWidth: 0 }}>
                <Chu kieu="rat" co={15}>{g.phu ? `${g.ten} · ${g.phu}` : g.ten}</Chu>
                {MO_TA[g.ma] ? <Chu co={12.5} mau={M.chu3}>{MO_TA[g.ma]}</Chu> : null}
              </View>
            </View>
            {g.ds.map((m) => (
              <View key={m.ma} style={{ paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: M.vien }}>
                <DongQua i={0} ten={m.ten} phu={[m.menhGia ? tien(m.menhGia) : null, `${m.sao} sao`, m.moTa].filter(Boolean).join(" · ")} n={soMua(m)}
                  dat={(n) => setSl((x) => ({ ...x, [m.ma]: Math.max(0, Math.min(99, n)) }))} het={m.daCo && soMua(m) === 0} muaThem={() => setSl((x) => ({ ...x, [m.ma]: goc(m) + 1 }))} />
              </View>
            ))}
          </The>
        </View>
      ))}
    </Man>
  );
}
