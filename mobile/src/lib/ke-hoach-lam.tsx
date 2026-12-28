// #1465: phần giao diện + thao tác dùng chung khi Con làm kế hoạch và ở «Kế hoạch đã lập»: tải lại lúc qua 0 giờ, bài còn trên máy, mở màn gửi bài,
// chọn lại, xoá. Luật và câu chữ ở lam-ke-hoach.ts.
import { useCallback, useEffect, useRef, useState } from "react";
import { router, useFocusEffect } from "expo-router";
import { View } from "react-native";
import { baiKeHoach, daDocLoiBai, guiHangCho, kid } from "./api-tre";
import { BONG_D, D } from "./diu";
import { TRE_DONG_TAM_MS } from "./doi-be";
import type { ViecCho } from "./hang-cho-nop";
import { docNhapKho, ghiNhapKho, NHAP_MOI } from "./ke-hoach-kho";
import { maLoi, tieuKeHoach, type KeHoach, type ViecKh } from "./ke-hoach-con";
import { NutNho } from "./ke-hoach-ui";
import { cauTuChoiBai, cauXoa, choTaiLai, duongGui, theDau } from "./lam-ke-hoach";
import { cauLoi, laMatMang, useLam } from "./ui";
import { ChuD, LoiD, NutD, TamTruot, ThanhD, TheD } from "./ui-diu";
import { nhoTre } from "./ui-tre";

/** Đang mở màn mà tới 0 giờ ngày đầu / hết ngày cuối ⇒ tải lại, trạng thái tự đổi theo máy chủ. `ds` phải giữ nguyên đối tượng giữa các lần vẽ. */
export function useQuaMoc(ds: KeHoach[] | null, tai: () => Promise<unknown>) {
  useFocusEffect(useCallback(() => {
    if (!ds) return;
    let hen: ReturnType<typeof setTimeout> | undefined, song = true;
    const dat = () => {
      const ms = choTaiLai(ds, Date.now());
      if (ms !== null) hen = setTimeout(() => { void tai().finally(() => { if (song) dat(); }); }, ms);
    };
    dat();
    return () => { song = false; clearTimeout(hen); };
  }, [ds, tai]));
}

const THU_LAI_MS = 5000;
/** Bài của kế hoạch `kh` (null = mọi kế hoạch) còn trên máy: `cho` đang chờ mạng (tự gửi lại đều đều), `loi` bị máy chủ từ chối, chờ con đọc.
 *  Có bài vừa rời hàng chờ ⇒ `tai` để màn thấy trạng thái mới. */
export function useBaiTrenMay(kh: string | null, tai: () => Promise<unknown>) {
  const [ds, setDs] = useState<ViecCho[]>([]);
  const soCu = useRef(0);
  const xem = useCallback(async () => {
    const doc = async () => {
      const moi = (await baiKeHoach()).filter((x) => !kh || x.keHoach?.id === kh);
      setDs((cu) => (cu.length === moi.length && cu.every((x, i) => x === moi[i]) ? cu : moi));
      return moi.filter((x) => !x.loi).length;
    };
    const truoc = Math.max(soCu.current, await doc());
    await guiHangCho().catch(() => {});
    soCu.current = await doc();
    if (soCu.current < truoc) await tai();
  }, [kh, tai]);
  useFocusEffect(useCallback(() => { void xem(); }, [xem]));
  const cho = ds.filter((x) => !x.loi), coCho = cho.length > 0;
  useFocusEffect(useCallback(() => {
    if (!coCho) return;
    const t = setInterval(() => { void xem(); }, THU_LAI_MS);
    return () => clearInterval(t);
  }, [coCho, xem]));
  return { cho, loi: ds.filter((x) => x.loi), daDoc: (id: string) => { void daDocLoiBai(id).then(xem); } };
}

/** Bài gửi lúc mất mạng mà sau đó máy chủ không nhận: nói vì sao, giữ tới khi con bấm «Con biết rồi». */
export const BaiBiTuChoi = ({ ds, daDoc }: { ds: ViecCho[]; daDoc: (id: string) => void }) => ds.map((x) => (
  <View key={x.id} accessibilityRole="alert">
    <TheD vang>
      <ChuD kieu="rat" co={15} mau={D.saoInk}>{`Bài «${x.keHoach?.ten || "của con"}» không gửi được`}</ChuD>
      <ChuD co={14} mau={D.saoInk}>{cauTuChoiBai(x.loi ?? { ma: "", cau: "" })}</ChuD>
      <NutNho chu="Con biết rồi" nhanDoc={`Con biết rồi: ${x.keHoach?.ten ?? ""}`} bam={() => daDoc(x.id)} />
    </TheD>
  </View>
));

/** Bấm «Khoe Ba Mẹ» ở một việc của kế hoạch: bài Ba Mẹ nhờ làm lại thì dùng đúng lượt đó, không thì xin máy chủ mở lượt; rồi mở màn gửi theo cách con đã chọn.
 *  Máy chủ từ chối (vừa hết hạn, máy khác vừa gửi đủ) ⇒ câu của máy chủ + tải lại. */
export function useKhoeViec(tai: () => Promise<unknown>) {
  const { dangChay, loi, lam } = useLam();
  const [viec, setViec] = useState<string | null>(null);
  const khoa = useRef(false);                                   // bấm hai lần liền không mở hai màn
  useFocusEffect(useCallback(() => { khoa.current = false; }, []));
  const khoe = (kh: KeHoach, v: ViecKh) => {
    if (khoa.current) return;
    khoa.current = true;
    setViec(v.id);
    void lam(async () => {
      const luot = v.lamLai?.luot ?? (await kid.goi<{ luot: string }>(`nhiem-vu/${v.taskId}/bat-dau`, {})).luot;
      nhoTre(`kh-${kh.id}`, kh);                                // mất mạng ngay sau khi bấm, màn gửi vẫn biết việc gì, khoe cách nào
      router.push(duongGui(kh.id, v.id, luot) as never);
    }).then((ok) => { if (!ok) { khoa.current = false; void tai(); } });
  };
  return { khoe, loi, dangMo: dangChay ? viec : null };
}

/** Thẻ navy đầu màn: câu to, thanh tiến độ, câu nhỏ. */
export function TheDauKh({ kh }: { kh: KeHoach }) {
  const { to, nho, ti } = theDau(kh);
  return (
    <View style={{ padding: 16, borderRadius: 24, gap: ti === null ? 2 : 8, backgroundColor: D.dem, boxShadow: BONG_D.dem }}>
      <ChuD kieu="den" co={19} mau={kh.trangThai === "het_han" ? D.demChu : D.sao}>{to}</ChuD>
      {ti === null ? null : <ThanhD ti={ti} mau={D.sao} />}
      <ChuD co={14} mau={D.demChu2}>{nho}</ChuD>
    </View>
  );
}

type Hoi = { viec: "xoa" | "de_nhap"; kh: KeHoach };
/** «Chọn lại» và «Xóa» một kế hoạch cũ. Đặt `tam` vào màn. `sauXoa`: đã xoá xong (hoặc máy khác đã xoá trước). */
export function useKeHoachCu(con: string, sauXoa: (id: string) => void) {
  const [mo, setMo] = useState(false);
  const [hoi, setHoi] = useState<Hoi | null>(null);             // giữ lại lúc tấm đang trượt xuống để chữ không mất giữa chừng
  const [dangXoa, setDangXoa] = useState(false);
  const [loi, setLoi] = useState<string | null>(null);
  const hen = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (hen.current) clearTimeout(hen.current); }, []);
  /** iOS bỏ lệnh chuyển màn khi tấm trượt đang đóng (#824) ⇒ chờ tấm xuống hết. */
  const sauKhiDong = (fn: () => void) => { setMo(false); if (hen.current) clearTimeout(hen.current); hen.current = setTimeout(fn, TRE_DONG_TAM_MS); };
  const hienHoi = (h: Hoi) => { setLoi(null); setHoi(h); setMo(true); };
  const moLap = (kh: KeHoach) => router.push(`/tre/ke-hoach/lap?tu=${encodeURIComponent(kh.id)}` as never);
  /** Máy chỉ giữ một bản đang lập: đang có bản khác thì hỏi trước, không lặng lẽ đè. */
  const chonLai = (kh: KeHoach) => {
    void docNhapKho(con, NHAP_MOI).then((cu) => { if (cu?.viec.length && cu.chonLaiTu !== kh.id) hienHoi({ viec: "de_nhap", kh }); else moLap(kh); });
  };
  const xoa = async (kh: KeHoach) => {
    setDangXoa(true);
    setLoi(null);
    try {
      await kid.goi(`ke-hoach/${kh.id}/xoa`, {}).catch((e: unknown) => { if (maLoi(e) !== "khong_thay") throw e; });
      await ghiNhapKho(con, kh.id, null);
      sauKhiDong(() => sauXoa(kh.id));
    } catch (e) {
      setLoi(laMatMang(e) ? "Chưa xóa được vì mất mạng. Có mạng con bấm lại nhé." : cauLoi(e));
    } finally { setDangXoa(false); }
  };
  const dong = () => { if (!dangXoa) setMo(false); };
  const tam = (
    <TamTruot mo={mo} dong={dong} nhan={hoi?.viec === "xoa" ? "Xóa kế hoạch" : "Chọn lại kế hoạch"}>
      {hoi?.viec === "xoa" ? (
        <>
          <ChuD kieu="den" co={20}>Con xóa kế hoạch này nhé?</ChuD>
          <ChuD kieu="rat" co={15.5}>{tieuKeHoach(hoi.kh)}</ChuD>
          <ChuD co={14.5} mau={D.chu2}>{cauXoa(hoi.kh)}</ChuD>
          <LoiD loi={loi} />
          <NutD chu="Giữ lại" bam={dong} tat={dangXoa} />
          <NutNho chu="Xóa kế hoạch" nhanDoc="Xóa kế hoạch" do tat={dangXoa} bam={() => { void xoa(hoi.kh); }} />
        </>
      ) : hoi ? (
        <>
          <ChuD kieu="den" co={20}>Con đang lập dở một kế hoạch khác</ChuD>
          <ChuD co={14.5} mau={D.chu2}>{`Chọn lại ${tieuKeHoach(hoi.kh)} rồi sửa hoặc gửi thì bản đang lập dở sẽ mất.`}</ChuD>
          <NutD chu="Lập tiếp bản đang dở" bam={() => sauKhiDong(() => router.push("/tre/ke-hoach/lap" as never))} />
          <NutD chu="Chọn lại kế hoạch này" loai="phu" bam={() => sauKhiDong(() => moLap(hoi.kh))} />
          <NutD chu="Thôi" loai="chu" bam={dong} />
        </>
      ) : null}
    </TamTruot>
  );
  return { chonLai, hoiXoa: (kh: KeHoach) => hienHoi({ viec: "xoa", kh }), tam };
}
