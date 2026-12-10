// «Ví sao của <Con>» (bàn 17/11 them-1akngbxb@v6 — #263/#264/#266; máy chủ GET con/:id/vi-sao, docs/API.md «Sổ sao 15/11»):
// thẻ lớn theo cách hiện sao chốt (lib/so-sao): chưa nợ ⇒ thẻ vàng «⭐ 30 sao = 30 phút chơi»; đang nợ ⇒ thẻ cảnh báo «−20 sao · Đang nợ Ba Mẹ 20 sao ·
// Sao nhiệm vụ trả nợ trước · Tuần này: vay 45 · đã trả 25 sao» (còn sao vay chưa tiêu ⇒ «còn N sao = N phút chơi»). Dải «1 sao = 1 phút chơi app
// «Trừ sao». Hết sao thì con xin Ba Mẹ cho vay.» Quà: #970 chỉ một hàng dẫn về tab Việc & quà (chỗ chính phát quà / trao quà). «Sao vào, sao ra, vay và trả»: cho vay «vay 15»,
// chơi «Chơi YouTube 20 phút −20 sao», sao kiếm đã trả nợ gộp một dòng «Tự xếp cặp · 10 sao dùng để trả nợ, còn nợ 10 +10 sao» (#1055). Giữ «± Điều chỉnh» tay (chỉ Ba Mẹ).
// Máy chủ cũ (chưa có vi-sao) ⇒ dự phòng con/:id/vi.
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, View } from "react-native";
import { bm, type Diem } from "@/lib/api";
import { KHOI } from "@/lib/clay";
import { BangTruot, BaoLoi, ChoTai, ChonMot, Chu, Icon3D, M, Man, Nhan, Nut, ONhap, Rob, The, useHoanTac, useLam, useTai } from "@/lib/ui";
import { OLomIcon } from "@/lib/ui-viec";
import { HangViec, quyenToi, TieuMuc, type ChoDuyetMoi } from "@/lib/hang-ngay";
import { docSoNguyen, loiSoTrongKhoang, soCoDauGo } from "@/lib/so-nguyen";
import { BangChoVay, cauNo, kieuSao, MAU_NO, saoTu, soChinh, soVN, thamSoXongVay, type SaoCon } from "@/lib/so-sao";
import { cauDieuChinh, cauTraNo, ghepTraNo } from "@/lib/tra-no";
import type { TenIcon } from "@/lib/ui";
import { tenVoucher } from "@/lib/s3";

type Vi = { soDu: number; sao?: number; lichSu: Diem[] };
/** GET con/:id/vi-sao */
type DongVi = { id: string; delta: number; loai: string; kieu: "vay" | "hoan_vay" | "tra_no" | "choi" | "doi_qua" | "kiem" | "tru"; lyDo: string; nguoi: string | null;
  tenNguoi: string | null; luc: string };
type ViSaoT = SaoCon & { ten: string; bayNgay?: { saoKiem: number; saoVay: number; lanVay: number; saoTraNo: number; saoTieu: number }; lichSu: DongVi[] };
/** Một dòng lịch sử đã gộp để vẽ. */
type Hang = { key: string; ic: TenIcon; tieu: string; phu: string; nhan: string; loai: "diem" | "xam" | "canh" };
const boNv = (t: string) => t.replace(/^Nhiệm vụ\s+/, "");
/** Dòng ví → hàng: khoản cộng đã trả nợ (cùng giao dịch) gộp một dòng — #1055 nói rõ phần trả nợ theo nợ / sao ngay sau lần cộng:
 *  «Thưởng ngoan» · «10 sao dùng để trả nợ, còn nợ 10 · Hôm nay · 09:12» «+10 sao» (cộng vượt nợ ⇒ «Trả hết nợ 20 sao, còn 5 sao»);
 *  vay «vay 15»; chơi «−20 sao». `noNay` / `saoNay` = nợ / sao hiện tại (thẻ trên cùng). */
function hangVi(ds: DongVi[], noNay: number, saoNay: number): Hang[] {
  const { cong, traDaGhep } = ghepTraNo(ds, noNay, saoNay);
  const out: Hang[] = [];
  for (const x of ds) {
    const khi = `${ngay(x.luc)} · ${gioNgayTrong(x.luc)}`;   // #658: ngày chỉ hiện một lần
    if (x.kieu === "tra_no") {
      if (traDaGhep.has(x.id)) continue;
      // trả nợ không có dòng kiếm đi kèm (hoàn tác duyệt ⇒ +N) — giữ dòng riêng
      out.push({ key: x.id, ic: "sao", tieu: x.lyDo, phu: khi, nhan: `${x.delta > 0 ? "nợ +" : "trả "}${Math.abs(x.delta)}`, loai: "canh" });
      continue;
    }
    const tra = cong.get(x.id);
    if (tra) {
      out.push({ key: x.id, ic: x.nguoi ? "mu" : "may_tinh", tieu: boNv(x.lyDo), phu: `${tra.cau} · ${khi}${x.tenNguoi ? ` · ${x.tenNguoi}${x.loai === "nhiem_vu" ? " duyệt" : ""}` : ""}`,
        nhan: `+${soVN(x.delta)} sao`, loai: "diem" });
      continue;
    }
    if (x.kieu === "vay") { out.push({ key: x.id, ic: "sao", tieu: `Ba Mẹ cho vay ${soVN(x.delta)} sao`, phu: `${khi}${x.tenNguoi ? ` · ${x.tenNguoi}` : ""}`, nhan: `vay ${soVN(x.delta)}`, loai: "canh" }); continue; }
    if (x.kieu === "hoan_vay") { out.push({ key: x.id, ic: "sao", tieu: "Hoàn tác cho vay", phu: `${khi}${x.tenNguoi ? ` · ${x.tenNguoi}` : ""}`, nhan: `${soVN(x.delta)} sao`, loai: "xam" }); continue; }
    const qua = x.delta < 0 && (x.loai === "doi_qua" || x.loai === "voucher");
    out.push({ key: x.id, ic: x.delta > 0 ? (x.nguoi ? "mu" : "may_tinh") : qua || x.kieu === "doi_qua" ? "coc" : x.kieu === "choi" ? "game" : "dongho",
      tieu: qua ? tieuQua(x) : x.lyDo, phu: `${khi}${x.tenNguoi ? ` · ${x.tenNguoi}` : ""}`, nhan: `${x.delta > 0 ? "+" : ""}${soVN(x.delta)} sao`, loai: x.delta > 0 ? "diem" : "xam" });
  }
  return out;
}
/** #1062: dòng trừ sao vì quà dùng cùng chữ với nút — Ba Mẹ bấm «Phát quà» (dòng có người ghi) ⇒ «Ba Mẹ phát quà «Kem»»;
 *  bé tự đổi ở máy của bé ⇒ «Đổi sao lấy quà «Kem»». Máy chủ ghi ly_do «Đổi <tên>» cho cả hai ⇒ lấy tên từ đó. */
function tieuQua(x: Pick<DongVi, "lyDo" | "nguoi">) {
  if (!/^Đổi\s+/.test(x.lyDo)) return x.lyDo;   // dòng cũ không theo mẫu «Đổi <tên>» ⇒ giữ nguyên
  // tên như danh sách quà (tenVoucher: «AiiCafe 20k» ⇒ «Voucher AiiCafe 20k»); ly_do bị cắt 120 ký tự có thể mất «»» ⇒ gỡ từng dấu
  const ten = tenVoucher(x.lyDo.replace(/^Đổi\s+/, "").replace(/^«/, "").replace(/»$/, "").trim()) || "quà";
  return x.nguoi ? `Ba Mẹ phát quà «${ten}»` : `Đổi sao lấy quà «${ten}»`;
}
/** Ví cũ (con/:id/vi) → dòng dạng vi-sao. */
const tuViCu = (l: Diem[]): DongVi[] => l.map((x, i) => ({ id: `cu${i}`, delta: x.delta, loai: x.loai, lyDo: x.ly_do, nguoi: x.nguoi, tenNguoi: x.ten_nguoi ?? null, luc: x.created_at,
  kieu: x.loai === "vay" ? (x.delta > 0 ? "vay" : "hoan_vay") : x.loai === "tra_no" ? "tra_no" : x.loai === "doi_qua" || x.loai === "voucher" ? "doi_qua"
    : x.loai === "choi" || x.loai === "phien" || x.loai === "doi_gio" ? "choi" : x.delta > 0 ? "kiem" : "tru" }));
/** «13:43» (gioPhut thêm «21/11» cho ngày khác — ví đã ghi ngày ở trước). */
const gioNgayTrong = (iso: string) => { const t = new Date(iso); return `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`; };
/** «Hôm nay» / «Hôm qua» / «3/11». */
const ngay = (iso: string) => {
  const t = new Date(iso), h = new Date();
  if (t.toDateString() === h.toDateString()) return "Hôm nay";
  h.setDate(h.getDate() - 1);
  return t.toDateString() === h.toDateString() ? "Hôm qua" : `${t.getDate()}/${t.getMonth() + 1}`;
};

export default function ViSao() {
  const { con } = useLocalSearchParams<{ con: string }>();
  const { d, loi, matMang, tai } = useTai(async () => {
    const [vs, c, cd, quyen] = await Promise.all([
      bm.goi<ViSaoT>(`con/${con}/vi-sao`).catch(() => null), bm.goi<{ ten: string }>(`con/${con}`),
      bm.goi<ChoDuyetMoi>("cho-duyet").catch(() => null), quyenToi(),
    ]);
    // máy chủ cũ: không có vi-sao ⇒ ví cũ
    const cu = vs ? null : await bm.goi<Vi & Partial<SaoCon>>(`con/${con}/vi`);
    return { bay: Date.now(), s: saoTu(vs ?? cu), bayNgay: vs?.bayNgay ?? null, lich: vs ? vs.lichSu : tuViCu(cu!.lichSu), ten: c.ten,
      phieu: (cd?.phieu ?? []).filter((p) => p.child_id === con), baMe: quyen === "ba_me" };
  });
  const [mo, setMo] = useState(false);
  const [vayTang, setVayTang] = useState<"vay" | "tang" | null>(null);   // #502: bảng «Cho vay · Tặng» (them-cblmebw3)
  const [dau, setDau] = useState<1 | -1>(1);
  const [so, setSo] = useState("10");
  const [lyDo, setLyDo] = useState("");
  const { lam, loi: loiLam, dangChay, setLoi } = useLam();
  const { bao, noi } = useHoanTac();
  if (!d) return <Man lui={{ chu: "Việc & quà" }} tieu="Ví sao"><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const s = d.s, sao = s.sao, k = kieuSao(s), no = cauNo(s);
  const kiem = d.bayNgay?.saoKiem ?? d.lich.filter((x) => x.kieu === "kiem" && x.loai !== "tay" && x.loai !== "tang" && d.bay - new Date(x.luc).getTime() < 7 * 86_400_000).reduce((a, x) => a + x.delta, 0);
  const mauThe = k === "thuong" ? M.diemInk : MAU_NO.chu;
  const hang = hangVi(d.lich, s.no, sao).slice(0, 40);
  const soDc = docSoNguyen(so) ?? 0, soHop = soDc >= 1 && soDc <= 9999, viec = dau > 0 ? "cộng" : "trừ";
  // ô số sai (0, âm, lẻ, quá trần) đã có dòng đỏ tại ô ⇒ dòng này chỉ nói phần còn thiếu (ô trống / lý do), không nhắc hai lần
  // #1103: gõ số âm khi đang «Cộng sao» ⇒ chỉ đường sang «Trừ sao» ngay tại ô (máy chủ chỉ nhận số dương, chiều do nút Cộng/Trừ)
  const loiSo0 = loiSoTrongKhoang(so, 9999);
  const loiSoO = loiSo0 && dau > 0 && so.trim().startsWith("-") ? `${loiSo0} · muốn trừ thì chọn «Trừ sao»` : loiSo0;
  const soTrong = !soHop && !loiSo0;
  const thieuDc = soTrong && !lyDo.trim() ? `Nhập số sao (từ 1 đến 9.999) và lý do để ${viec} sao`
    : soTrong ? `Số sao cần từ 1 đến 9.999 để ${viec}` : !lyDo.trim() ? `Nhập lý do để ${viec} sao` : !soHop ? `Sửa số sao để ${viec}` : null;
  const luu = () => lam(async () => {
    const n = docSoNguyen(so) ?? 0;
    // #1055: máy chủ trả phần trả nợ (traNo) + nợ còn lại (no) ⇒ toast nói rõ, không để Ba Mẹ tưởng cộng mà số dư đứng yên là lỗi
    const kq = await bm.goi<{ soDu: number; sao?: number; traNo?: number; no?: number }>(`con/${con}/diem`, { delta: dau * n, lyDo });
    setMo(false);
    bao(cauDieuChinh(dau, n, d.ten, kq));
    setLyDo("");
    await tai();
  });
  return (
    <Man lui={{ chu: "Việc & quà" }} tieu={`Ví sao của ${d.ten}`} noi={noi} tai={tai}
      phai={d.baMe ? <Pressable onPress={() => setMo(true)} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}><Nhan chu="± Điều chỉnh" /></Pressable> : undefined}>
      {/* thiết kế .vi: thẻ cao ~164 — «⭐ 30 sao» 50/800 trái; nợ ⇒ nền cảnh báo canhSoft #F0DCC8 chữ canh #983e04; Grow «xong» tràn góc phải dưới */}
      <View style={[{ minHeight: 164, padding: 20, borderRadius: 28, overflow: "hidden" },
        k === "thuong" ? { backgroundColor: M.the } : { backgroundColor: M.chonSoft }, KHOI.the]}
        accessible accessibilityLabel={`${soChinh(s)}${no ? `. ${no}` : ""}`}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 100 }}>
          <Icon3D ten="sao" co={48} />
          {k === "vay" ? <Chu kieu="rat" co={24} mau={mauThe} so style={{ flexShrink: 1 }}>{soChinh(s)}</Chu> : <>
            <Chu kieu="tieu7" co={50} mau={k === "am" ? mauThe : M.chu} so style={{ lineHeight: 56, letterSpacing: -1 }}>{soVN(k === "am" ? 0 : sao)}</Chu>
            <Chu kieu="rat" co={22} mau={k === "am" ? mauThe : M.chu} style={{ marginTop: 10 }}>sao</Chu>
          </>}
        </View>
        {k === "thuong" ? <>
          <Chu kieu="rat" co={16} mau={mauThe} style={{ marginTop: 6 }}>{s.so.cau.phut}</Chu>
          <Chu kieu="dam" co={13} mau={mauThe} style={{ marginTop: 4 }}>{`Tuần này kiếm ${kiem} sao`}</Chu>
        </> : <View style={{ paddingRight: 96 }}>
          <Chu kieu="rat" co={16} mau={mauThe} style={{ marginTop: 6 }}>{`Đang nợ Ba Mẹ ${soVN(s.no)} sao`}</Chu>
          <Chu kieu="dam" co={13} mau={mauThe} style={{ marginTop: 4 }}>Sao nhiệm vụ trả nợ trước</Chu>
          {d.bayNgay ? <Chu kieu="dam" co={13} mau={mauThe}>{`Tuần này: vay ${soVN(d.bayNgay.saoVay)} · đã trả ${soVN(d.bayNgay.saoTraNo)} sao`}</Chu> : null}
        </View>}
        <View pointerEvents="none" style={{ position: "absolute", right: -8, bottom: -22 }}><Rob ten="so-tay" co={118} /></View>
      </View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 24, backgroundColor: M.chinhSoft }}>
        <Icon3D ten="sao" co={32} />
        <Chu kieu="dam7" co={14} mau={M.chinhInk} style={{ flex: 1, lineHeight: 20 }}>1 sao = 1 phút chơi app «Trừ sao». Hết sao thì con xin Ba Mẹ cho vay.</Chu>
      </View>

      {/* #502: Cho vay (cả «Chỉ trông con») · Tặng sao (chỉ «Như Ba Mẹ») */}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <View style={{ flex: 1 }}><Nut chu="Cho vay sao" loai="vien" rong bam={() => setVayTang("vay")} /></View>
        {d.baMe ? <View style={{ flex: 1 }}><Nut chu="Tặng sao" rong bam={() => setVayTang("tang")} /></View> : null}
      </View>

      {/* #970: quà chỉ còn MỘT chỗ chính — tab Việc & quà (phát quà, quà chờ trao, đã phát gần đây); Ví sao chỉ dẫn về đó */}
      <TieuMuc chu="Quà" />
      <The>
        <HangViec dau trai={<OLomIcon ic="qua" />} tieu={`Quà của ${d.ten}`} phu={d.phieu.length ? `${d.phieu.length} quà chờ trao · phát quà ở Việc & quà` : "Phát quà, quà chờ trao ở Việc & quà"}
          phai={<Chu kieu="rat" co={14} mau={M.lienKet}>Việc & quà ›</Chu>} nhanDoc={`Quà của ${d.ten} ở Việc & quà`}
          bam={() => router.navigate({ pathname: "/diem-qua", params: { con, phan: "qua" } } as never)} />
      </The>

      <TieuMuc chu="Sao vào, sao ra, vay và trả" />
      <The>
        {hang.length ? hang.map((x, i) => (
          <HangViec key={x.key} dau={i === 0} trai={<OLomIcon ic={x.ic} />} tieu={x.tieu} phu={x.phu} phai={<Nhan loai={x.loai} chu={x.nhan} />} />
        )) : <Chu co={14} mau={M.chu2}>{`Ví của ${d.ten} còn trống — sao đầu tiên đến khi con làm xong việc đầu tiên.`}</Chu>}
      </The>

      <BangChoVay mo={vayTang !== null} dong={() => setVayTang(null)} con={con} ten={d.ten} choTang={d.baMe} tabDau={vayTang ?? "vay"}
        xong={(k) => { tai(); router.push({ pathname: "/yeu-cau/xong", params: thamSoXongVay({ ...k, ten: d.ten, con }) } as never); }}
        tangXong={(k) => { const tra = k.no === undefined ? (k.traNo > 0 ? `${soVN(k.traNo)} sao trả nợ trước` : null) : cauTraNo(k);   // #1055: cùng câu với «± Điều chỉnh»
          bao(`Đã tặng ${d.ten} ${soVN(k.soSao)} sao${tra ? ` · ${tra}` : ""}`); tai(); }} />
      {/* #964: dòng lỗi máy chủ («chỉ còn N sao — trừ tối đa N sao») mất ngay khi Ba Mẹ sửa số / đổi Cộng-Trừ / đóng bảng */}
      <BangTruot mo={mo} dong={() => { setLoi(null); setMo(false); }} tieu={`Điều chỉnh sao của ${d.ten}`}>
        {/* #1103: gõ «-5» rồi theo lời chỉ chọn «Trừ sao» ⇒ bỏ dấu trừ, còn «5» */}
        <ChonMot ds={[{ gia: 1 as const, chu: "Cộng sao" }, { gia: -1 as const, chu: "Trừ sao" }]} gia={dau} doi={(v) => { setLoi(null); setDau(v); if (v < 0 && so.trim().startsWith("-")) setSo(so.trim().slice(1)); }} />
        <View style={{ flexDirection: "row", gap: 10 }}>
          <View style={{ width: 120 }}><ONhap nhan="Số sao" value={so} onChangeText={(t) => { setLoi(null); setSo(soCoDauGo(t).slice(0, 6)); }} keyboardType="number-pad" loi={loiSoO} /></View>
          <View style={{ flex: 1 }}><ONhap nhan="Lý do" value={lyDo} onChangeText={setLyDo} placeholder={dau > 0 ? "Thưởng sinh nhật" : "Nói dối"} maxLength={120} /></View>
        </View>
        {/* #996 / #1052: nút mờ vì thiếu Lý do hoặc số sao chưa hợp lệ (trống, 0, âm, lẻ, quá 9.999) ⇒ nói rõ, không để Ba Mẹ đoán */}
        {thieuDc ? <Chu kieu="dam" co={13.5} mau={M.canh}>{thieuDc}</Chu> : null}
        <Chu co={13} mau={M.chu3}>Mọi điều chỉnh tay được ghi lại trong ví và báo cáo.</Chu>
        <BaoLoi loi={loiLam} />
        {/* #1103: số chưa hợp lệ (trống, 0, âm, lẻ, quá trần) ⇒ nút không nhắc lại số sai («Cộng -5 sao») — chỉ «Cộng sao» / «Trừ sao», lỗi đã ở ô */}
        <Nut chu={soHop ? `${dau > 0 ? "Cộng" : "Trừ"} ${soVN(soDc)} sao` : dau > 0 ? "Cộng sao" : "Trừ sao"} rong dangChay={dangChay} tat={!!thieuDc} bam={luu} />
      </BangTruot>
    </Man>
  );
}
