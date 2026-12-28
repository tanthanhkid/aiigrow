// #1462: phần giao diện dùng chung của các màn «Kế hoạch» phía Con + hai bước nằm trong màn lập (Thêm việc, Chọn ngày). Luật và câu chữ ở ke-hoach-con.ts.
import { useEffect, useState, type ReactNode } from "react";
import { AppState, Pressable, TextInput, useWindowDimensions, View } from "react-native";
import { kid } from "./api-tre";
import { BONG_D, D, FD } from "./diu";
import { CACH_KHOE, cachTrenMay, cauLamLuc, chonDuoc, GOI_Y_KH, khoangCua, NGAY_LICH, oLich, SO_LAN_TOI_DA, TEN_LOAI, TEN_TOI_DA, tenThang, thangKe, thuNgay,
  type CachKh, type KeHoach, type MocKh, type Nhap, type ViecNhap } from "./ke-hoach-con";
import { coGhiAm } from "./ghi-am";
import { IconNet, Rob, type LinhVat, type TenIcon } from "./ui";
import { ChuD, ManD, NutD, PillD, TheD, ThanhD } from "./ui-diu";

export type DsKeHoach = { moc: MocKh; ds: KeHoach[] };
export const taiDsKeHoach = () => kid.goi<DsKeHoach>("ke-hoach").then(({ moc, ds }): DsKeHoach => ({ moc, ds: ds.map((x) => ({ ...x, homNay: moc.homNay })) }));
/** Một kế hoạch. Đã hết hạn thì máy chủ không cho biết «hôm nay» ⇒ hỏi thêm danh sách để gọi đúng «Tuần trước»; hỏi không được thì tên chỉ còn khoảng ngày. */
export const taiKeHoach = async (id: string): Promise<KeHoach> => {
  const { keHoach } = await kid.goi<{ keHoach: KeHoach }>(`ke-hoach/${id}`);
  return keHoach.trangThai === "het_han" ? { ...keHoach, homNay: await taiDsKeHoach().then((r) => r.moc.homNay, () => null) } : keHoach;
};

/** App về tiền cảnh ⇒ tải lại: có thể đã sang ngày khác, hoặc Ba Mẹ vừa trả lời. */
export function useVeLai(tai: () => unknown) {
  useEffect(() => {
    const s = AppState.addEventListener("change", (st) => { if (st === "active") void tai(); });
    return () => s.remove();
  }, [tai]);
}

/** Tiêu đề nhỏ trong màn; `phai` xuống dòng khi không đủ chỗ. */
export const MucKh = ({ chu, phai }: { chu: string; phai?: ReactNode }) => (
  <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", columnGap: 10, rowGap: 4 }}>
    <ChuD kieu="rat" co={15} mau={D.chu2} style={{ flexShrink: 1 }}>{chu}</ChuD>
    {phai}
  </View>
);

/** Các dòng trong một thẻ, có vạch ngăn. */
export const TheDong = ({ children }: { children: ReactNode[] }) => (
  <TheD>
    {children.map((c, i) => <View key={i} style={{ gap: 10 }}>{i ? <View style={{ height: 1, backgroundColor: D.vien }} /> : null}{c}</View>)}
  </TheD>
);

/** Một việc / một kế hoạch: tên hiện đủ (dài thì xuống dòng), dòng phụ, phần phải (chữ hệ thống lớn, hết chỗ thì xuống dưới), phần dưới (lời Ba Mẹ). `gach`: Ba Mẹ bỏ / con vừa bỏ. */
export const DongKh = ({ ten, phu, nhan, phai, duoi, gach, bam, ti }: {
  ten: string; phu: string; /** thanh tiến độ 0–1 giữa tên và dòng phụ */ ti?: number; nhan?: string | null; phai?: ReactNode; duoi?: ReactNode; gach?: boolean; bam?: () => void;
}) => {
  const than = (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}>
      <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 120, minWidth: 0, gap: 2 }}>
        <ChuD kieu="rat" co={16} mau={gach ? D.chu3 : D.chu} style={gach ? { textDecorationLine: "line-through" } : undefined}>{ten}</ChuD>
        {ti === undefined ? null : <View style={{ marginVertical: 4 }}><ThanhD ti={ti} /></View>}
        <ChuD co={13.5} mau={gach ? D.chu3 : D.chu2}>{phu}</ChuD>
        {nhan ? <View style={{ marginTop: 4 }}><PillD chu={nhan} loai="loi" /></View> : null}
      </View>
      {phai ? <View style={{ flexDirection: "row", alignItems: "center", gap: 8, maxWidth: "100%" }}>{phai}</View> : null}
    </View>
  );
  if (bam) return <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={`${ten}. ${phu}`} style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>{than}</Pressable>;
  return <>{than}{duoi}</>;
};

/** Lời Ba Mẹ nhờ sửa, đặt ngay dưới việc cần sửa. */
export const LoiNhoSua = ({ chu, ai }: { chu: string; ai: string }) => (
  <View style={{ padding: 12, borderRadius: 16, backgroundColor: D.dem, gap: 2 }}>
    <ChuD kieu="rat" co={14.5} mau={D.demChu}>{chu}</ChuD>
    <ChuD co={13} mau={D.demChu2}>{ai}</ChuD>
  </View>
);

/** Câu báo một lần ở đầu màn (Ba Mẹ vừa duyệt, đã sang ngày mới…). */
export const BaoKhD = ({ chu }: { chu: string }) => <View accessibilityRole="alert"><TheD vang><ChuD kieu="rat" co={14.5} mau={D.saoInk}>{chu}</ChuD></TheD></View>;

/** Grow + câu nói ở đầu màn. */
export const GrowNoi = ({ lv, chu, phu }: { lv: LinhVat; chu: string; phu?: string | null }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
    <Rob ten={lv} co={76} />
    <TheD mong style={{ flex: 1, minWidth: 0, gap: 2 }}>
      <ChuD kieu="rat" co={16}>{chu}</ChuD>
      {phu ? <ChuD co={13.5} mau={D.chu2}>{phu}</ChuD> : null}
    </TheD>
  </View>
);

/** Nút nhỏ kem nổi trong một dòng việc («Sửa», «Lấy lại»). `gian`: chia đều bề ngang trong một hàng; `do`: chữ đỏ (xoá). */
export const NutNho = ({ chu, nhanDoc, bam, gian, do: chuDo, tat }: { chu: string; nhanDoc: string; bam: () => void; gian?: boolean; do?: boolean; tat?: boolean }) => (
  <Pressable onPress={bam} disabled={tat} accessibilityRole="button" accessibilityLabel={nhanDoc} accessibilityState={{ disabled: !!tat }}
    style={({ pressed }) => ({ minHeight: 44, minWidth: 52, paddingHorizontal: 12, borderRadius: 16, alignItems: "center", justifyContent: "center", ...(gian ? { flexGrow: 1, flexBasis: 0 } : {}), flexShrink: 0,
      backgroundColor: tat ? D.tat : D.the, boxShadow: pressed || tat ? BONG_D.lom : BONG_D.phim })}>
    <ChuD kieu="rat" co={14} dong={1} mau={tat ? D.chu3 : chuDo ? D.loi : D.chu}>{chu}</ChuD>
  </Pressable>
);

/** Nút tròn chỉ có icon. `phang`: không nổi (nút bỏ việc). */
export const NutTron = ({ ic, nhan, bam, tat, phang }: { ic: TenIcon; nhan: string; bam: () => void; tat?: boolean; phang?: boolean }) => (
  <Pressable onPress={bam} disabled={tat} accessibilityRole="button" accessibilityLabel={nhan} accessibilityState={{ disabled: !!tat }}
    style={{ width: phang ? 36 : 44, height: 44, borderRadius: 22, flexShrink: 0, alignItems: "center", justifyContent: "center", backgroundColor: tat ? D.tat : D.the, boxShadow: phang || tat ? undefined : BONG_D.phim }}>
    <IconNet ten={ic} co={phang ? 16 : 18} mau={tat ? D.chu3 : phang ? D.chu2 : D.chu} />
  </Pressable>
);

/** Ô chọn nhanh hai dòng (Tuần tới / 28/12 – 3/1): đang chọn = navy chữ vàng. */
export const ONhanh = ({ chu, phu, chon, bam }: { chu: string; phu: string; chon: boolean; bam: () => void }) => (
  <Pressable onPress={bam} accessibilityRole="radio" accessibilityState={{ checked: chon }} aria-checked={chon} accessibilityLabel={`${chu}, ${phu}`}
    style={{ flex: 1, minWidth: 0, minHeight: 56, paddingHorizontal: 4, paddingVertical: 8, borderRadius: 18, alignItems: "center", justifyContent: "center", gap: 2,
      backgroundColor: chon ? D.dem : D.the, boxShadow: chon ? undefined : BONG_D.phim }}>
    <ChuD kieu="rat" co={13.5} mau={chon ? D.sao : D.chu} giua>{chu}</ChuD>
    <ChuD co={12} mau={chon ? D.demChu2 : D.chu2} giua>{phu}</ChuD>
  </Pressable>
);

/** Viên chọn: đang chọn = lõm viền navy. `vai` radio (chọn một) hoặc button (gợi ý). */
const Vien = ({ chu, chon, bam, vai }: { chu: string; chon: boolean; bam: () => void; vai: "radio" | "button" }) => (
  <Pressable onPress={bam} accessibilityRole={vai} accessibilityState={vai === "radio" ? { checked: chon } : { selected: chon }} {...(vai === "radio" ? { "aria-checked": chon } : {})}
    accessibilityLabel={vai === "radio" ? chu : `Gợi ý: ${chu}`}
    style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 16, borderWidth: 1.5, borderColor: chon ? D.dem : "transparent", alignItems: "center", justifyContent: "center",
      backgroundColor: chon ? D.lom : D.the, boxShadow: chon ? BONG_D.lom : BONG_D.phim }}>
    <ChuD kieu="rat" co={14}>{chu}</ChuD>
  </Pressable>
);

/** Bước «Thêm việc» / «Sửa việc». Không hỏi sáng, tối, giờ hay thứ mấy. */
export function BuocViec({ nhap, viec, xong, lui }: { nhap: Nhap; viec?: ViecNhap; xong: (v: { ten: string; soLan: number; cach: CachKh }) => void; lui: () => void }) {
  const [ten, setTen] = useState(viec?.ten ?? "");
  const [soLan, setSoLan] = useState(viec?.soLan ?? 1);
  const [cach, setCach] = useState<CachKh>(viec?.cach ?? "anh");
  const coGhi = coGhiAm() || viec?.cach === "ghi_am";            // #1465: máy không thu tiếng được thì không cho chọn; việc vốn thu tiếng (lập từ máy khác) thì giữ
  const hep = useWindowDimensions().width < 380;
  const gon = ten.replace(/\s+/g, " ").trim().normalize("NFC");
  return (
    <ManD lui={lui} tieu={viec ? "Sửa việc" : "Thêm việc"} banPhim phai={<PillD chu={hep ? TEN_LOAI[nhap.loai] : `Kế hoạch ${TEN_LOAI[nhap.loai]}`} />}
      day={<NutD chu={viec ? "Lưu việc này" : "Thêm vào kế hoạch"} ic={viec ? undefined : "cong"} du tat={!gon} bam={() => xong({ ten: gon, soLan, cach })} />}>
      <MucKh chu="Con muốn làm gì?" />
      <TheD mong lom>
        <TextInput value={ten} onChangeText={setTen} maxLength={TEN_TOI_DA} multiline accessibilityLabel="Tên việc" placeholder="Con gõ tên việc…" placeholderTextColor={D.chu3}
          style={{ minHeight: 28, fontFamily: FD.dam, fontSize: 16, color: D.chu, textAlignVertical: "top", padding: 0 }} />
      </TheD>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {GOI_Y_KH[nhap.loai].map((g) => <Vien key={g.ten} vai="button" chu={g.chu} chon={ten === g.ten} bam={() => { setTen(g.ten); setCach(cachTrenMay(g.cach, coGhi)); }} />)}
      </View>
      <TheD>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
          <ChuD kieu="rat" co={16} style={{ flexShrink: 1 }}>Làm mấy lần?</ChuD>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <NutTron ic="tru" nhan="Bớt một lần" tat={soLan <= 1} bam={() => setSoLan((n) => Math.max(1, n - 1))} />
            <View accessibilityLabel={`${soLan} lần`} style={{ minWidth: 40, alignItems: "center" }}>
              <ChuD kieu="den" co={18} so>{String(soLan)}</ChuD>
              <ChuD co={12} mau={D.chu2}>lần</ChuD>
            </View>
            <NutTron ic="cong" nhan="Thêm một lần" tat={soLan >= SO_LAN_TOI_DA} bam={() => setSoLan((n) => Math.min(SO_LAN_TOI_DA, n + 1))} />
          </View>
        </View>
      </TheD>
      <ChuD co={14} mau={D.chu2}>{cauLamLuc(khoangCua(nhap.loai, nhap.ngay))}</ChuD>
      <MucKh chu="Con khoe với Ba Mẹ bằng cách nào?" />
      <View accessibilityRole="radiogroup" accessibilityLabel="Con khoe với Ba Mẹ bằng cách nào?" style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }}>
        {CACH_KHOE.filter((c) => coGhi || c.gia !== "ghi_am").map((c) => <Vien key={c.gia} vai="radio" chu={c.chu} chon={cach === c.gia} bam={() => setCach(c.gia)} />)}
      </View>
    </ManD>
  );
}

/** Bước «Chọn ngày» trên lịch: ngày đã qua mờ, không bấm được. */
export function BuocLich({ ngay, homNay, xong, lui }: { ngay: string; homNay: string; xong: (ngay: string) => void; lui: () => void }) {
  const [thang, setThang] = useState(ngay);
  const [chon, setChon] = useState(ngay);
  const truoc = thangKe(thang, -1, homNay), sau = thangKe(thang, 1, homNay);
  const o = { width: "14.28%", alignItems: "center", justifyContent: "center" } as const;
  return (
    <ManD lui={lui} tieu="Chọn ngày" day={<NutD chu={`Chọn ${thuNgay(chon)}`} du bam={() => xong(chon)} />}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 10 }}>
        <NutTron ic="trai" nhan="Tháng trước" tat={!truoc} bam={() => { if (truoc) setThang(truoc); }} />
        <ChuD kieu="rat" co={16} giua style={{ flex: 1 }}>{tenThang(thang)}</ChuD>
        <NutTron ic="phai" nhan="Tháng sau" tat={!sau} bam={() => { if (sau) setThang(sau); }} />
      </View>
      <TheD>
        <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 4 }}>
          {NGAY_LICH.map((t) => <View key={t} style={[o, { height: 28 }]}><ChuD kieu="rat" co={12} mau={D.chu2}>{t}</ChuD></View>)}
          {oLich(thang).map((d, i) => {
            if (!d) return <View key={`trong-${i}`} style={o} />;
            const duoc = chonDuoc(d, homNay), c = d === chon;
            return (
              <Pressable key={d} onPress={() => setChon(d)} disabled={!duoc} accessibilityRole="button" accessibilityLabel={thuNgay(d)} accessibilityState={{ disabled: !duoc, selected: c }} style={[o, { height: 44 }]}>
                <View style={{ width: 36, height: 36, maxWidth: "100%", borderRadius: 18, alignItems: "center", justifyContent: "center", backgroundColor: c ? D.dem : undefined }}>
                  <ChuD kieu={duoc ? "rat" : "dam"} co={15} mau={c ? D.sao : duoc ? D.chu : D.chu3} so style={duoc ? undefined : { textDecorationLine: "line-through" }}>{String(Number(d.slice(8)))}</ChuD>
                </View>
              </Pressable>
            );
          })}
        </View>
      </TheD>
      <ChuD co={14} mau={D.chu2}>Hạn của kế hoạch là hết ngày con chọn.</ChuD>
    </ManD>
  );
}
