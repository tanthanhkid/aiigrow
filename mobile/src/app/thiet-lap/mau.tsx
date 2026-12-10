// bm1-ob-mau «Một ngày của X» (bước 2/5 Lần đầu; Bàn bm-thiet-lap-con phiên bản 10/12 — #1165): tab Học 20 (them-85a1sbse) · Vận động 18
// (them-0c0850vj) · Giúp Ba Mẹ 20 chia chủ đề + dòng «Xem thêm 100 việc · 10 chủ đề» mở kho 100 việc cũ theo 10 chủ đề (them-4prj56nf) ·
// Khác 15 + việc riêng Ba Mẹ tự thêm (them-zrcbr12r). Mỗi mục «Chọn tất cả», nút ＋ từng dòng. Không chọn sẵn. Kho việc ở máy chủ (GET nhiem-vu/kho). «Xong, sang phần quà» ⇒
// POST nhiem-vu/kho {con, chon} ⇒ Quà (them-s416tfdj). «+ Ba Mẹ tự thêm» ⇒ bảng them-bwlkjyw5 = form chung lib/tu-them-viec (tạo việc riêng ngay — POST nhiem-vu).
import { useEffect, useMemo, useState } from "react";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { bm, type GiaDinh } from "@/lib/api";
import { DauMan, LienKet } from "@/lib/lan-dau";
import { BongGrow, DauNhom, DongChon, TabMuc, TheDs, type MauMuc } from "@/lib/lan-dau-ds";
import { ThanhBuoc5 } from "@/lib/ui-s3";
import { datTl, layTl, veLuiChuoi } from "@/lib/thiet-lap";
import { BONG } from "@/lib/clay";
import { BangTruot, BaoLoi, ChoTai, Chu, IconNet, M, Man, Nut, useHoanTac, useLam, useTai, type TenIcon } from "@/lib/ui";
import { FormTuThem } from "@/lib/tu-them-viec";

type Muc = "hoc" | "van_dong" | "giup" | "khac";
type ViecKho = { ma: string; muc: Muc; chuDe: string | null; e: string; ten: string; sao: number; hinh: string; lon: boolean; xemThem: boolean };
type Kho = { chuDe: { ten: string; e: string }[]; ds: ViecKho[] };

const TAB: { ma: Muc; chu: string; tieu: string; mau: MauMuc; ic: TenIcon }[] = [
  { ma: "hoc", chu: "Học", tieu: "Học", mau: "ngoc", ic: "sach" },
  { ma: "van_dong", chu: "Vận động", tieu: "Vận động", mau: "lam", ic: "chay" },
  { ma: "giup", chu: "Giúp Ba Mẹ", tieu: "Giúp Ba Mẹ", mau: "cam", ic: "nha" },
  { ma: "khac", chu: "Khác", tieu: "Khác", mau: "ngoc", ic: "sao" },
];

export default function ObMau() {
  const tl = layTl();
  const ten = tl.tenCon ?? "con";
  const { d, loi: loiTai, matMang, tai } = useTai(() => bm.goi<Kho>("nhiem-vu/kho"));
  const [tab, setTab] = useState<Muc>("hoc");
  const [chon, setChon] = useState<Set<string>>(() => new Set(tl.viec ?? []));        // #508: nhớ lựa chọn khi quay lại / tải lại trang
  const [them, setThem] = useState(false);
  const [moThem, setMoThem] = useState(false);                              // «Xem thêm 100 việc · 10 chủ đề» (tab Giúp Ba Mẹ)
  useEffect(() => { datTl({ viec: [...chon] }); }, [chon]);
  const [rieng, setRieng] = useState<string[]>(tl.viecRieng ?? []);         // việc riêng Ba Mẹ vừa tự thêm (tab «Khác»)
  const { lam, loi, dangChay } = useLam();
  const { bao, noi } = useHoanTac();
  useEffect(() => { datTl({ viecRieng: rieng }); }, [rieng]);
  const ds = useMemo(() => d?.ds ?? [], [d]);
  // lựa chọn đã nhớ (#508) mà kho máy chủ không còn mã đó ⇒ bỏ, khỏi bị 400 «viec_sai» không gỡ được
  useEffect(() => { if (d) setChon((c) => { const co = new Set(d.ds.map((v) => v.ma)); return [...c].every((m) => co.has(m)) ? c : new Set([...c].filter((m) => co.has(m))); }); }, [d]);
  const doi = (mas: string[], bat: boolean) => setChon((c) => { const n = new Set(c); for (const m of mas) { if (bat) n.add(m); else n.delete(m); } return n; });
  const nhom = (vs: ViecKho[]) => ({ het: vs.length > 0 && vs.every((v) => chon.has(v.ma)), bam: () => doi(vs.map((v) => v.ma), !vs.every((v) => chon.has(v.ma))) });
  const t = TAB.find((x) => x.ma === tab)!;
  const cuaTab = ds.filter((v) => v.muc === tab && !v.xemThem);
  const khoThem = ds.filter((v) => v.muc === "giup" && v.xemThem);
  const chonThem = khoThem.filter((v) => chon.has(v.ma)).length;          // việc đã chọn trong kho «Xem thêm» (kể cả khi đang thu gọn)
  // chủ đề của 20 việc Giúp Ba Mẹ theo thứ tự máy chủ trả (Giặt giũ → Chăm Ba Mẹ như Bàn)
  const cdChinh = [...new Set(cuaTab.map((v) => v.chuDe ?? ""))];
  const xong = () => lam(async () => {
    if (chon.size) {
      if (!tl.conId) throw new Error("Chưa biết giao việc cho con nào — quay lại bước hồ sơ con.");
      await bm.goi("nhiem-vu/kho", { con: tl.conId, chon: [...chon] });
    }
    router.push("/thiet-lap/qua");
  });
  const dong = (vs: ViecKho[], mau: MauMuc) => (
    <TheDs>{vs.map((v, i) => <DongChon key={v.ma} dau={!i} e={v.e} mau={mau} ten={v.ten} sao={v.sao} lon={v.lon} chon={chon.has(v.ma)} bam={() => doi([v.ma], !chon.has(v.ma))} />)}</TheDs>
  );
  return (
    <Man noi={noi} dau={<DauMan ve={veLuiChuoi()} phai={<ThanhBuoc5 dang={2} />} />}
      day={<><BaoLoi loi={loi} />
        <Nut chu={chon.size ? `Xong ${chon.size} việc, sang phần quà` : "Xong, sang phần quà"} rong dangChay={dangChay} bam={xong} />
        <LienKet chu="+ Ba Mẹ tự thêm" bam={() => setThem(true)} /></>}>
      <BongGrow tieu={`Một ngày của ${ten}`} phu="Chạm ＋ để thêm vào ngày của con" />
      <TabMuc ds={TAB} dang={tab} doi={setTab} />
      {!d ? <ChoTai loi={loiTai} matMang={matMang} tai={tai} /> : tab === "khac" ? (
        <>
          <DauNhom ic="sao" chu="Khác" dem={String(cuaTab.length)} mau="ngoc" {...nhom(cuaTab)} />
          {dong(cuaTab, "ngoc")}
          {rieng.length ? (
            <View style={{ gap: 6 }}>
              <DauNhom con chu="Việc riêng Ba Mẹ thêm" dem={String(rieng.length)} mau="ngoc" />
              <TheDs>{rieng.map((v, i) => <DongChon key={`${v}-${i}`} dau={!i} e="" ic="sao" ten={v} phu="Việc riêng Ba Mẹ thêm" chon bam={() => {}} />)}</TheDs>
            </View>
          ) : null}
          <Nut chu="+ Thêm việc riêng" loai="ma" rong bam={() => setThem(true)} />
        </>
      ) : tab !== "giup" ? (
        <>
          <DauNhom ic={t.ic} chu={t.tieu} dem={String(cuaTab.length)} mau={t.mau} {...nhom(cuaTab)} />
          {dong(cuaTab, t.mau)}
        </>
      ) : (
        <>
          <DauNhom ic={t.ic} chu={t.tieu} dem={String(cuaTab.length)} mau="cam" {...nhom(cuaTab)} />
          {cdChinh.map((cd) => {
            const vs = cuaTab.filter((v) => (v.chuDe ?? "") === cd);
            return (
              <View key={cd} style={{ gap: 6 }}>
                <DauNhom con chu={cd} mau="cam" />
                {dong(vs, "cam")}
              </View>
            );
          })}
          <Pressable onPress={() => setMoThem((x) => !x)} accessibilityRole="button" accessibilityState={{ expanded: moThem }}
            accessibilityLabel={`Xem thêm ${khoThem.length} việc, ${d.chuDe.length} chủ đề${chonThem ? `, đã chọn ${chonThem}` : ""}`}
            style={{ minHeight: 52, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, borderRadius: 22, backgroundColor: M.the, boxShadow: BONG.nho }}>
            <Chu kieu="rat" co={14.5} style={{ flex: 1 }}>{`Xem thêm ${khoThem.length} việc`}</Chu>
            <Chu kieu="dam" co={12} mau={chonThem ? M.chu : M.chu3}>{chonThem ? `Đã chọn ${chonThem}` : `${d.chuDe.length} chủ đề`}</Chu>
            <IconNet ten={moThem ? "xuong" : "phai"} co={18} mau={M.chu} />
          </Pressable>
          {moThem ? d.chuDe.map((cd) => {
            const vs = khoThem.filter((v) => v.chuDe === cd.ten);
            return (
              <View key={cd.ten} style={{ gap: 6 }}>
                <DauNhom con chu={cd.ten} mau="cam" {...nhom(vs)} />
                {dong(vs, "cam")}
              </View>
            );
          }) : null}
        </>
      )}
      {/* them-bwlkjyw5 «Ba Mẹ tự thêm» — cùng form với «Giao việc» (lib/tu-them-viec, them-6pjz1stu) */}
      <BangTruot mo={them} dong={() => setThem(false)} tieu="Thêm việc riêng" nutDong cuon gon>
        <FormTuThem dsCon={tl.conId ? [{ id: tl.conId, ten } as GiaDinh["con"][number]] : []} con={tl.conId} xong={(tenViec) => { setThem(false); setRieng((x) => [...x, tenViec]); setTab("khac"); bao(`Đã thêm «${tenViec}» cho ${ten}`); }} />
      </BangTruot>
    </Man>
  );
}
