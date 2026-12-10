// «Thêm việc riêng» (#1150 — form chuẩn lib/form-viec-chuan, bàn 10/12 them-6pjz1stu / them-bwlkjyw5): Tên việc + gợi ý (#1167: theo mục đang chọn, từ kho
// «Một ngày của con» GET nhiem-vu/kho; chọn gợi ý ⇒ điền tên, sao, hình như kho — lib/goi-y-viec) · Hình · Mục (không bắt buộc,
// có «Khác» — tasks.bo = «khac:<tên>»; không chọn ⇒ bo null, nhóm «khac» = «Việc khác») · Sao thưởng (chip + «＋» 1–1000) · Con nộp bằng (tick nhiều — #1152); thêm Lặp lại, Áp cho (nhà > 1 con).
// «Lưu» = POST nhiem-vu {…, bo, nhom, giao_cho: id[]}. Dùng ở app/thiet-lap/mau.tsx (Lần đầu, bảng trượt) và app/giao-nv/tu-dat.tsx.
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { View } from "react-native";
import { bm, LoiApi, type GiaDinh } from "./api";
import { useSaoTu } from "./sao-tu-nhap";
import { BaoLoi, Chips, Chu, Icon3D, M, Nut, useLam } from "./ui";
import { tenHopLe } from "./form-viec";
import { ChonO } from "./ui-viec";
import { MucTieu } from "./ui-bm3";
import { MUC_SAO_VIEC } from "./chon-sao";
import { boCuaMuc, doiTickNop, FormViecChuan, gonTenMuc, HINH_VIEC, SAO_VIEC_TOI_DA, type MucViec } from "./form-viec-chuan";
import { goiYTheoMuc, mucForm, type ViecGoiY } from "./goi-y-viec.ts";

const LAP: { gia: string; chu: string }[] = [{ gia: "hang_ngay", chu: "Mỗi ngày" }, { gia: "ngay_thuong", chu: "Thứ 2 – Thứ 6" }, { gia: "cuoi_tuan", chu: "Cuối tuần" }];

const Nhan = ({ chu }: { chu: string }) => <MucTieu chu={chu} />;

/** Kho việc nhớ trong phiên (mở form nhiều lần không tải lại); tải lỗi ⇒ không có gợi ý, form vẫn dùng được. */
let khoNho: ViecGoiY[] | null = null;
function useKhoViec() {
  const [kho, setKho] = useState<ViecGoiY[] | null>(khoNho);
  useEffect(() => {
    if (khoNho) return;
    let con = true;
    bm.goi<{ ds: ViecGoiY[] }>("nhiem-vu/kho").then((r) => { khoNho = r.ds ?? []; if (con) setKho(khoNho); }, () => {});
    return () => { con = false; };
  }, []);
  return kho ?? [];
}

export function FormTuThem({ dsCon, con, xong, nhanNut = "Lưu việc", veDay }: { dsCon: GiaDinh["con"]; con?: string;
  /** đã tạo việc: tên việc + tên các con được giao + id việc mới (cùng thứ tự `giao`) + id các con */ xong: (ten: string, tenCon: string, ids: string[], giao: string[]) => void; nhanNut?: string;
  /** #996: màn riêng (giao-nv/tu-dat) ⇒ khối lỗi + nút đưa ra `day` của Man (dính đáy như các màn khác); không có ⇒ nút nằm cuối form (bảng trượt) */
  veDay?: (day: ReactNode, than: ReactNode) => ReactElement }) {
  const [ten, setTen] = useState("");
  const [hinh, setHinh] = useState(HINH_VIEC[0]);
  const [muc, setMuc] = useState<MucViec | null>(null);    // #1150: mục không bắt buộc, mặc định không chọn (kể cả mở từ một mục của «Giao việc»)
  const [sao, setSao] = useState(10);
  const st = useSaoTu(SAO_VIEC_TOI_DA);                  // «＋» tự nhập số sao (rỗng = dùng chip)
  const [tenMuc, setTenMuc] = useState("");
  const [nop, setNop] = useState<string[]>(["anh"]);         // #1152: các cách con được nộp (ít nhất một)
  const [lap, setLap] = useState("hang_ngay");
  const [apCho, setApCho] = useState<string[] | null>(null);
  const { lam, loi: loiLam, dangChay } = useLam();
  const [trung, setTrung] = useState<string | null>(null);   // máy chủ báo đã có việc cùng tên ⇒ hỏi «Vẫn thêm»
  const [daLuu, setDaLuu] = useState(false);                 // lưu xong thì khoá nút (không bấm đúp ra nhiều việc giống nhau — #756)
  const dangGui = useRef(false);
  const goiY = goiYTheoMuc(useKhoViec(), muc);
  const chonGoiY = (ma: string) => {
    const v = goiY.find((x) => x.ma === ma);
    if (!v) return;
    setTen(v.ten); setTrung(null); setHinh(v.hinh); setSao(v.sao);
    if ([...MUC_SAO_VIEC].includes(v.sao)) st.xoa(); else st.nhap(String(v.sao));   // sao ngoài chip 5/10/20/30 (vd 15) ⇒ thành chip tự nhập đang chọn
    st.setMo(false);
    if (!muc) setMuc(mucForm(v.muc));
  };
  const giao = apCho ?? [dsCon.find((c) => c.id === con)?.id ?? dsCon[0]?.id].filter(Boolean) as string[];
  const ngan = ten.trim().length > 0 && !tenHopLe(ten);
  const mucKhac = muc === "khac";
  const tenMucGon = gonTenMuc(tenMuc);
  const saoDung = st.dung(sao);
  const duDieuKien = tenHopLe(ten) && giao.length > 0 && !st.loi && (!mucKhac || tenMucGon.length > 0);
  const them = (chapNhanTrung = false) => {
    if (dangGui.current || daLuu) return;
    dangGui.current = true;
    return lam(async () => {
      let ids: string[] = [];
      try {
        ids = (await bm.goi<{ ids?: string[] }>("nhiem-vu", { ten: ten.trim(), hinh, diem: saoDung, ...boCuaMuc(muc, tenMuc), bang_chung: nop[0], bang_chung_ds: nop, lap_lai: lap, toi_da_ngay: 1, tu_duyet: false, giao_cho: giao,
          ...(chapNhanTrung ? { chap_nhan_trung: true } : {}) })).ids ?? [];
      } catch (e) {
        if (e instanceof LoiApi && e.ma === "trung_ten") { setTrung(e.message); return; }
        throw e;
      }
      setTrung(null);
      setDaLuu(true);
      xong(ten.trim(), dsCon.filter((c) => giao.includes(c.id)).map((c) => c.ten).join(", "), ids, giao);
    }).finally(() => { dangGui.current = false; });
  };
  const day = (
    <>
      <BaoLoi loi={loiLam} />
      {trung ? <Chu kieu="dam" co={13.5} mau={M.loi} style={{ marginHorizontal: 4 }}>{trung}. Muốn thêm một việc nữa thì bấm «Vẫn thêm», hoặc đổi tên.</Chu> : null}
      <Nut chu={trung ? "Vẫn thêm việc này" : daLuu ? "Đã thêm" : nhanNut} rong dangChay={dangChay} tat={!duDieuKien || daLuu} bam={() => them(!!trung)} />
    </>
  );
  const than = (
    <View style={{ gap: 10 }}>
      <FormViecChuan ten={ten} doiTen={(t) => { setTen(t); setTrung(null); }} goiY={goiY.map((x) => ({ gia: x.ma, chu: x.ten }))} chonGoiY={chonGoiY} loiTen={ngan ? "Tên cần ít nhất 3 ký tự để con hiểu việc cần làm" : null}
        hinh={hinh} doiHinh={setHinh} muc={muc} doiMuc={setMuc} tenMuc={tenMuc} doiTenMuc={setTenMuc}
        sao={sao} doiSao={setSao} dsSao={[...MUC_SAO_VIEC]} st={st} nop={nop} doiNop={(x) => setNop((ds) => doiTickNop(ds, x))} />

      <Nhan chu="Lặp lại" />
      <ChonO ds={LAP} chon={lap} doi={setLap} />

      {dsCon.length > 1 ? (
        <>
          <Nhan chu="Áp cho" />
          <Chips ds={dsCon.map((c) => ({ gia: c.id, chu: c.ten }))} chon={giao}
            doi={(id) => setApCho(giao.includes(id) ? giao.filter((x) => x !== id) : [...giao, id])} />
        </>
      ) : null}

      <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 4 }}>
        <Icon3D ten="chuong" co={22} />
        <Chu kieu="dam" co={13} mau={M.chu2} style={{ flex: 1 }}>Con nộp xong, Ba Mẹ nhận thông báo. Ba Mẹ duyệt thì con mới nhận sao.</Chu>
      </View>
      {veDay ? null : day}
    </View>
  );
  return veDay ? veDay(day, than) : than;
}
