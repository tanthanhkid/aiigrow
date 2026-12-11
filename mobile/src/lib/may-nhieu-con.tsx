// #267 «một máy nhiều Con» (docs/API.md mục #267): máy nối 1 Con = máy riêng, ≥ 2 Con = máy chung (Windows / Mac / Android: bé chọn tên + PIN),
// iPhone / iPad chỉ một Con. Luật (sao, danh sách) đi theo Con, máy áp luật của bé đang dùng.
// Một chỗ cho kiểu dữ liệu (GET may/:id/con, trường mới của tuan-thu), cách suy danh sách Con của máy với máy chủ cũ (con / dungChung),
// và các mảnh giao diện dùng chung của các màn máy (thiết kế chốt 15/11: bm2-may-ds, bm2-may-m1, them-okpa735o, them-1016dwpz, them-tmezw761).
import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { bm, type PhienDang, type TuanThuMay } from "@/lib/api";
import { BONG, KHOI, MEN } from "@/lib/clay";
import { mauHoSo } from "@/lib/lan-dau";
import { Avt, BangTruot, BaoLoi, ChonMot, Chu, DauSach, F, gioPhut, Icon, Icon3D, M, Nut, useLam, type TenIcon } from "@/lib/ui";
import { datKhoaMay } from "@/lib/khoa-may";
import { HangViec, laIphone, tenGoi } from "@/lib/hang-ngay";

export type ConNganMay = { id: string; ten: string; avatar: string };
/** Một Con trong `GET may/:id/con › ds` (mọi Con trong nhà, kèm đã gán vào máy chưa). */
export type ConCuaMay = ConNganMay & {
  coPin: boolean; gan: boolean; dangDung: boolean; /** sao tiêu được (≥ 0, #745) */ sao: number; /** #903: phút chơi được hôm nay (sao kẹp giới hạn ngày; máy chủ cũ không gửi ⇒ = sao) */ phutChoi?: number; /** nợ Ba Mẹ (máy chủ cũ không gửi ⇒ suy từ sao âm) */ no?: number;
  /** #810: phút đã chơi trừ sao trên máy này hôm nay (cùng số Hôm nay) */ phutHomNay: number; /** #810: mọi phút đo được trên máy (cả không trừ sao) */ phutDungHomNay?: number; lanCuoi: string | null;
  khoaCon: { khoa: boolean; den: string | null }; mayKhac: { id: string; ten: string; nen: string; rieng: boolean }[]; ganDuoc: boolean; lyDo?: string;
};
/** `GET may/:id/con` — «Máy này ai dùng?» + «Máy cả nhà · chi tiết». */
export type ConMay = {
  may: { id: string; ten: string; nen: string; motCon: boolean; soCon: number; mayChung: boolean; mayRieng: boolean };
  dangDung: (ConNganMay & { tu: string | null; /** #1005: «HH:MM» giờ nhà (máy chủ cũ không gửi ⇒ giờ máy Ba Mẹ) */ tuGio?: string | null; phutHomNay: number }) | null; baMeDungDen: string | null;
  khoaMay: { khoa: boolean; den: string | null }; ds: ConCuaMay[];
  /** #1005: N phút tự đăng xuất (đã áp mặc định 10; 0 = tắt) — máy chủ cũ không gửi ⇒ ẩn dòng cài đặt */ tuDangXuatPhut?: number;
};

/** #1005 «<bé> đang dùng từ HH:MM»: giờ bé vào máy theo múi giờ nhà (`tuGio` máy chủ tính); máy chủ cũ chỉ có `tu` ⇒ giờ máy Ba Mẹ. */
export const gioVao = (d?: { tu?: string | null; tuGio?: string | null } | null) => d?.tuGio ?? (d?.tu ? gioPhut(d.tu) : null);
/** «<bé> đang dùng» + « từ HH:MM» khi biết giờ vào. */
export const cauDangDung = (ten: string, d?: { tu?: string | null; tuGio?: string | null } | null) => { const g = gioVao(d); return `${ten} đang dùng${g ? ` từ ${g}` : ""}`; };

const CHON_TU_DANG_XUAT = [0, 5, 10, 15, 30, 60] as const;
const chuTuDangXuat = (phut: number) => (phut ? `${phut} phút` : "Tắt");

/** #1005 dòng cài đặt máy chung «Tự đăng xuất khi không dùng · 10 phút» ⇒ bảng chọn Tắt / 5 / 10 / 15 / 30 / 60 (POST may/:id/tu-dang-xuat).
 *  `xem` (Người trông giúp) ⇒ chỉ hiện, không đổi. `xong(chu)` = báo + tải lại. */
export function HangTuDangXuat({ may, phut, xem, dau, xong }: { may: string; phut: number; xem?: boolean; dau?: boolean; xong: (chu: string) => void }) {
  const [mo, setMo] = useState(false);
  const { lam, loi, dangChay } = useLam();
  const doi = (n: number) => { if (dangChay) return; if (n === phut) { setMo(false); return; } lam(async () => {
    await bm.goi(`may/${may}/tu-dang-xuat`, { phut: n }); setMo(false);
    xong(n ? `Máy tự đăng xuất sau ${n} phút không dùng` : "Đã tắt tự đăng xuất");
  }); };
  return <>
    <HangViec dau={dau} ic="dongho" mau="lam" tieu={`Tự đăng xuất khi không dùng · ${chuTuDangXuat(phut)}`} nhanDoc={`Tự đăng xuất khi không dùng, ${chuTuDangXuat(phut)}`}
      phai={xem ? undefined : <Chu kieu="rat" co={14} mau={M.chinhInk}>Đổi ›</Chu>} bam={xem ? undefined : () => setMo(true)} />
    <BangTruot mo={mo} dong={() => setMo(false)} hinh="dongho" tieu="Tự đăng xuất khi không dùng">
      <Chu kieu="dam" mau={M.chu2} style={{ textAlign: "center", marginTop: -4, lineHeight: 20 }}>
        Máy về màn chọn tên khi không ai chạm chuột, phím hay màn hình; khoá máy cũng đăng xuất
      </Chu>
      <ChonMot ds={CHON_TU_DANG_XUAT.map((n) => ({ gia: n, chu: chuTuDangXuat(n) }))} gia={phut} doi={doi} />
      <BaoLoi loi={loi} />
      <Nut chu="Để sau" loai="vien" rong bam={() => setMo(false)} />
    </BangTruot>
  </>;
}

/** iPhone / iPad: hệ điều hành không đổi người dùng ⇒ chỉ một Con (máy chủ trả `motCon`; máy chủ cũ ⇒ theo nền). */
export const laMotCon = (m: { nen: string; motCon?: boolean }) => m.motCon ?? (m.nen === "ios" || m.nen === "ipados");

/** Con dùng máy — `conDs` (máy chủ #267); máy chủ cũ: máy riêng ⇒ Con của máy, máy dùng chung ⇒ mọi Con trong nhà. */
export function conCuaMay(m: Pick<TuanThuMay, "con" | "dungChung" | "conDs">, caNha: ConNganMay[] = []): ConNganMay[] {
  if (m.conDs) return m.conDs;
  if (m.con) { const c = caNha.find((x) => x.id === m.con); return c ? [c] : []; }
  return m.dungChung ? caNha : [];
}
/** Máy có Con này dùng không (lọc «Máy của <Con>», «Cần để ý» trang chủ). */
export const mayCuaCon = (m: Pick<TuanThuMay, "con" | "dungChung" | "conDs">, con: string) =>
  m.conDs ? m.conDs.some((c) => c.id === con) : m.con === con || m.dungChung;
/** Máy chung = nối ≥ 2 Con. */
export const laMayChung = (m: Pick<TuanThuMay, "con" | "dungChung" | "conDs" | "soCon">) => (m.soCon ?? m.conDs?.length ?? (m.con ? 1 : m.dungChung ? 2 : 0)) >= 2;

/** Tên máy bỏ hậu tố « · <hệ điều hành>» agent cũ gắn («Laptop của Bảo Anh · Windows 11» ⇒ «Laptop của Bảo Anh»). */
export const nganTen = (t: string) => t.replace(/ · .*$/, "");
/** Tên gốc để so khớp (bỏ cả « của <bé>»): «Laptop của Bảo Anh · Windows 11» ⇒ «Laptop». */
export const tenGocMay = (t: string) => nganTen(t).replace(/ của .*$/, "");
/** Phiên chơi đang chạy trên một máy (GET phien-dang — khớp theo tên máy) của bé đang dùng máy; chưa biết bé đang dùng ⇒ `con` (bé riêng của máy) hoặc bất kỳ. */
export function appTrenMay(phien: PhienDang[], may: { ten: string; dangDung?: { id: string } | null }, con?: string | null) {
  const ai = may.dangDung?.id ?? con ?? null;
  const goc = tenGocMay(may.ten);
  return phien.find((p) => p.may && tenGocMay(p.may) === goc && (!ai || p.con === ai)) ?? null;
}

/** #1138: máy iOS là iPad? Nền «ipados» hoặc tên máy có «iPad» (app Con ghép từ iPad gửi tên «iPad», từ iPhone gửi «iPhone»). */
export const laIpad = (nen: string, ten?: string | null) => nen === "ipados" || (nen === "ios" && /ipad/i.test(ten ?? ""));
/** Hình máy: máy tính bàn cho máy chung Windows / Mac (thiết kế «Máy cả nhà»), còn lại theo nền; iOS: tên có «iPhone» ⇒ điện thoại (#1138),
 *  iOS khác (iPad, máy ghép trước #1138 tên «AiiGrow Con») giữ máy tính bảng như cũ. */
export const hinhMay = (nen: string, chung = false, ten?: string | null): TenIcon =>
  laIphone(nen, ten) || nen === "android" ? "dt" : nen === "ios" || nen === "ipados" ? "tablet" : chung ? "may_tinh" : "laptop";
export const TEN_NEN: Record<string, string> = { windows: "Windows", mac: "Mac", ios: "iPhone / iPad", ipados: "iPad", android: "Android" };
/** Nhãn hệ điều hành của một máy: iOS tách iPhone / iPad theo tên máy (#1138); chưa rõ thì «iPhone / iPad». */
export const tenNen = (nen: string, ten?: string | null) =>
  laIpad(nen, ten) ? "iPad" : laIphone(nen, ten) ? "iPhone" : TEN_NEN[nen] ?? nen;

/** «25 sao» / «−20 sao» (dấu trừ thật U+2212). */
export const soSao = (n: number) => { const x = Math.round(n) || 0; return `${x < 0 ? "−" : ""}${Math.abs(x)} sao`; };   // làm tròn trước dấu: −0,4 không ra «−0 sao»

/** Viên sao nhỏ (thiết kế .diem): vàng «⭐ 25 sao»; âm ⇒ viên cảnh báo «⭐ −20 sao» (nền canhSoft #F0DCC8, chữ canh #983e04). */
export function SaoNho({ n, co = 12 }: { n: number; co?: number }) {
  const no = n < 0;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 3, paddingLeft: 4, paddingRight: 7, paddingVertical: 1, borderRadius: 10, backgroundColor: no ? M.canhSoft : M.diemSoft, alignSelf: "flex-start" }}>
      <Icon3D ten="sao" co={co + 2} />
      <Chu kieu="rat" co={co} mau={no ? M.canh : M.diemInk} so>{soSao(n)}</Chu>
    </View>
  );
}

/** Avatar tròn của một Con (màu hồ sơ). */
export const AvtCon = ({ c, co = 36, toi }: { c: Pick<ConNganMay, "ten" | "avatar">; co?: number; toi?: boolean }) => <Avt ten={c.ten} mau={mauHoSo(c.avatar)[0]} co={co} con={c} toi={toi} />;
/** Hai–ba avatar chồng nhau (thiết kế .cap). */
export function CapAvt({ ds, co = 22 }: { ds: ConNganMay[]; co?: number }) {
  return (
    <View style={{ flexDirection: "row" }}>
      {ds.slice(0, 3).map((c, k) => <View key={c.id} style={{ marginLeft: k ? -co * 0.28 : 0 }}><AvtCon c={c} co={co} /></View>)}
    </View>
  );
}

/** Hàng đầu màn: nút lùi + tiêu đề 22/800 + dòng phụ 13/700 (thiết kế .top .tde) — hoặc dòng phụ nhỏ cùng hàng (`canh`, thiết kế bm2-may-ds «3 máy · 2 bé»). */
export function DauHaiDong({ tieu, phu, phuLoi, canh, phai, lui }: { tieu: string; phu?: string; /** #1264 (Bàn .phu-de b): phần đỏ đậm sau phụ đề — «1 cần sửa» */ phuLoi?: string; canh?: boolean; phai?: ReactNode; lui: () => void }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 2, paddingHorizontal: 8, paddingRight: 16, minHeight: 56 }}>
      <Pressable onPress={lui} accessibilityRole="button" accessibilityLabel="Quay lại" hitSlop={6} style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
        <Icon ten="trai" mau={M.chinhInk} co={24} />
      </Pressable>
      <View style={{ flex: 1, minWidth: 0, flexDirection: canh ? "row" : "column", alignItems: canh ? "baseline" : "flex-start", gap: canh ? 6 : 0 }}>
        <Text accessibilityRole="header" numberOfLines={1} style={{ flexShrink: 1, fontFamily: F.den, fontSize: 22, lineHeight: 26, letterSpacing: -0.4, color: M.chu }}>{tieu}</Text>
        {phu ? <Chu kieu="rat" co={canh ? 14 : 13} mau={M.chu3} dong={1}>{phu}{phuLoi ? <>{" · "}<Chu kieu="rat" co={canh ? 14 : 13} mau={M.loi}>{phuLoi}</Chu></> : null}</Chu> : null}
      </View>
      {phai}
    </View>
  );
}

/** Hộp chữ (thiết kế .hop): ngọc / xám / đào. */
export function HopChu({ loai = "xam", children }: { loai?: "ngoc" | "xam" | "dao"; children: ReactNode }) {
  const [nen, chu] = loai === "ngoc" ? [M.chinhSoft, M.chinhInk] : loai === "dao" ? [M.canhSoft, M.canh] : [M.xamSoft, M.chu2];
  return <View style={{ paddingVertical: 12, paddingHorizontal: 14, borderRadius: 24, backgroundColor: nen }}><Chu kieu="dam" co={13} mau={chu} style={{ lineHeight: 18 }}>{children}</Chu></View>;
}

/** Tiêu đề mục 15/800 + chữ phụ bên phải (thiết kế .muc span «2/2 bé»). */
export function MucPhai({ chu, phai, bam }: { chu: string; phai?: string; bam?: () => void }) {
  const noi = (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 6, marginTop: 8, marginHorizontal: 6, minHeight: bam ? 44 : undefined }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 7, flexShrink: 1 }}><DauSach mau={M.dauSach} /><Chu kieu="tieu" co={17} mau={M.chu} style={{ flexShrink: 1 }}>{chu}</Chu></View>
      {phai ? <Chu kieu="dam7" co={12.5} mau={M.chu3}>{phai}</Chu> : null}
    </View>
  );
  return bam ? <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={chu}>{noi}</Pressable> : noi;
}

/** Thẻ danh sách clay (thiết kế .ls): các hàng cách nhau đường kẻ #F2EBE3. */
export const TheDs = ({ children }: { children: ReactNode }) => (
  <View style={[{ paddingVertical: 4, paddingHorizontal: 12, borderRadius: 28, backgroundColor: M.the }, KHOI.the]}>{children}</View>
);
export const keDau = (k: number) => (k ? { borderTopWidth: 1.5, borderTopColor: M.vien } : null);

/** Ô đánh dấu ngọc 28 (thiết kế .ck): chọn / trống / khoá (icon ổ khoá). */
export function ODanhDau({ chon, khoa }: { chon: boolean; khoa?: boolean }) {
  return (
    <View style={{ width: 28, height: 28, borderRadius: 9, alignItems: "center", justifyContent: "center",
      ...(chon && !khoa ? { backgroundColor: M.chinh, backgroundImage: MEN.toi, boxShadow: BONG.ngoc } : { backgroundColor: M.xamSoft, boxShadow: BONG.lom }) }}>
      {khoa ? <Icon3D ten="khoa" co={18} /> : chon ? <Icon ten="tick" mau="#FFFBF5" co={16} /> : null}
    </View>
  );
}

/** Nhãn viên «Sẽ khoá» (than chì) / «Vẫn dùng» (ngọc nhạt) của bảng khoá máy. */
export const NhanKhoa = ({ seKhoa }: { seKhoa: boolean }) => (
  <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 11, backgroundColor: seKhoa ? M.nut : M.chinhSoft }}>
    <Chu kieu="rat" co={12.5} mau={seKhoa ? "#FFFBF5" : M.chinhInk}>{seKhoa ? "Sẽ khoá" : "Vẫn dùng"}</Chu>
  </View>
);

/** Bảng trượt «Khoá <máy>?» (thiết kế them-tmezw761): khoá THEO MÁY (POST may/:id/khoa) — mọi bé dùng máy này «Sẽ khoá»,
 *  máy khác trong nhà «Vẫn dùng». `con` = các bé được gán (tungCon / conDs), `khac` = máy khác (tuan-thu). */
export function BangKhoaTheoMay({ mo, dong, may, con, dangDung, app, khac, xong }: {
  mo: boolean; dong: () => void; may: { id: string; ten: string; nen: string }; con: ConNganMay[]; dangDung?: string | null; app?: string | null;
  khac: { id: string; ten: string; nen: string; rieng: boolean }[];
  xong: (chu: string, hoan: () => Promise<unknown>) => void;
}) {
  const { lam, loi, dangChay } = useLam();
  const chung = con.length >= 2;
  const ngan = may.ten;
  return (
    <BangTruot mo={mo} dong={dong} hinh={hinhMay(may.nen, chung, may.ten)} hinhPhu="khoa" tieu={`Khoá ${ngan}?`}>
      <Chu kieu="dam" mau={M.chu2} style={{ textAlign: "center", marginTop: -4 }}>
        {`${chung ? "Khoá cho mọi bé dùng máy này" : "Khoá máy này"}${app ? ` · ${app} sẽ đóng` : ""}`}
      </Chu>
      {con.length ? <>
        <Chu kieu="rat" co={14} mau={M.chu2} style={{ marginHorizontal: 6 }}>{`Trên ${ngan}`}</Chu>
        <TheDs>
          {/* bé đang dùng lên đầu (thiết kế them-tmezw761) */}
          {[...con].sort((a, b) => Number(b.id === dangDung) - Number(a.id === dangDung)).map((c, k) => (
            <View key={c.id} style={[{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60 }, keDau(k)]}>
              <AvtCon c={c} co={36} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Chu kieu="rat" dong={1}>{tenGoi(c.ten)}</Chu>
                {c.id === dangDung
                  ? <Chu kieu="dam" co={12.5} mau={M.chu3} dong={1}><Chu kieu="rat" co={12.5} mau={M.chinh}>● Đang dùng</Chu>{app ? ` · ${app}` : ""}</Chu>
                  : <Chu kieu="dam" co={12.5} mau={M.chu3} dong={1}>Không vào được máy này</Chu>}
              </View>
              <NhanKhoa seKhoa />
            </View>
          ))}
        </TheDs>
      </> : null}
      {khac.length ? <>
        <Chu kieu="rat" co={14} mau={M.chu2} style={{ marginHorizontal: 6 }}>Máy khác · không đổi gì</Chu>
        <TheDs>
          {khac.map((x, k) => (
            <View key={x.id} style={[{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60 }, keDau(k)]}>
              <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: M.xamSoft, boxShadow: BONG.lom, alignItems: "center", justifyContent: "center" }}>
                <Icon3D ten={hinhMay(x.nen, !x.rieng, x.ten)} co={24} />
              </View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Chu kieu="rat" dong={1}>{x.ten}</Chu>
                <Chu kieu="dam" co={12.5} mau={M.chu3}>{x.rieng ? "Máy riêng" : "Máy chung"}</Chu>
              </View>
              <NhanKhoa seKhoa={false} />
            </View>
          ))}
        </TheDs>
      </> : null}
      <BaoLoi loi={loi} />
      <Nut chu={`Khoá ${ngan} ngay`} ic="khoa" ic3d rong dangChay={dangChay} bam={() => lam(async () => {
        const kq = await datKhoaMay(may.id, true); dong();
        xong(kq?.choMang ? `Đã gửi — ${ngan} sẽ nhận khi có mạng` : `Đã khoá ${ngan}`, () => datKhoaMay(may.id, false));
      })} />
      <Nut chu="Để sau" loai="vien" rong bam={dong} />
    </BangTruot>
  );
}

/** Đặt danh sách Con dùng máy (POST may/:id/con {ds}) — lỗi 400 can_mot_con / 409 ios_mot_con có `message` để hiện. */
export const datConMay = (may: string, ds: string[]) => bm.goi<ConMay & { ok: boolean; them: string[]; bo: string[] }>(`may/${may}/con`, { ds });
/** Gán thêm / bỏ gán một Con (POST may/:id/con/:con/gan|bo). */
export const ganBoCon = (may: string, con: string, gan: boolean) => bm.goi<ConMay>(`may/${may}/con/${con}/${gan ? "gan" : "bo"}`, {});
