// «Ba Mẹ nhập mã» (con-dt-khac 11 — L13; #1079, #1091): Ba Mẹ mở app AiiGrow → Cả nhà → «N máy đã ghép» → chọn máy → «Mã mở máy» 6 số (#1139: chữ khớp đường bấm thật) (đổi mỗi 5 phút) → gõ trên máy Con.
// Không tự gửi khi gõ đủ 6 số. Mỗi mã một lượt (409 `ma_da_dung`); sai 5 lần ⇒ chờ 10 phút; mã sai / hết hạn / mất mạng ⇒ không đổi gì.
// #1091 — theo loại máy (ho-so › dienThoai; chưa tải được ⇒ theo nền app):
//  · Máy tính: chỉ nút «Đăng xuất» ⇒ `POST ba-me-dang-xuat {ma}` (máy chủ kiểm + dùng mã + đăng xuất cùng lời gọi) ⇒ về chọn tên, máy vẫn ghép.
//  · Điện thoại: «Xác nhận mã» ⇒ `POST ba-me-xac-thuc {ma}` (chưa đổi gì, trả vé 10 phút) ⇒ hai lựa chọn:
//    1. «Mở máy cho Ba Mẹ» — «Đến khi kết thúc» hoặc «Đặt thời lượng» (số phút) ⇒ `POST ba-me-mo {ve, phut|null}`: tạm dừng phiên Con, phiên Ba Mẹ
//       không trừ giờ Con; «Kết thúc phiên» (`khoa-lai`) hoặc hết giờ ⇒ «Ai đang dùng máy?», máy vẫn ghép.
//    2. «Gỡ máy này» ⇒ hộp «Gỡ máy này khỏi AiiGrow?» · Hủy (giữ nguyên) · Gỡ máy ⇒ `POST ba-me-go-may {ve}` ⇒ máy rời gia đình ⇒ «Đã gỡ máy» (#1140, #1183)
//       (bỏ token máy ⇒ module khiên datMay(null) gỡ khiên + dừng giám sát Screen Time).
// #1183 điện thoại, vào từ «Ai đang dùng máy?» theo đúng việc (`viec`):
//  · `viec=go` «Mã gỡ máy»: nhập mã + bấm «Gỡ máy» (đỏ) ⇒ xác thực rồi gỡ luôn (không qua bước chọn, không hộp hỏi lại) ⇒ màn «Đã gỡ máy» (/tre/da-go).
//  · `viec=mo` «Mở máy cho Ba Mẹ»: mã đúng ⇒ chỉ phần chọn thời lượng, không có nút gỡ.
//  · không `viec` (từ «Hết sao» / «Ba Mẹ đang khoá máy»): hai lựa chọn như cũ, nút gỡ là «Gỡ máy này» (hộp hỏi lại), gỡ xong cũng về «Đã gỡ máy».
// #1096 iPhone (bản có khiên) MẤT MẠNG: máy tự kiểm mã bằng bí mật offline (mọi biến thể, không theo số phút trong mã) ⇒ hai lựa chọn chạy tại máy
// (phiên Ba Mẹ / gỡ khiên + bỏ token); có mạng lại báo máy chủ (khien-app › guiBaoBaMe: ba-me-mo-offline / khoa-lai / ba-me-go-may {offline}).
import { useEffect, useRef, useState } from "react";
import { Platform, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { LoiApi } from "@/lib/api";
import { may, type HoSoMay } from "@/lib/api-tre";
import { useTre } from "@/lib/ui-tre";
import { D, FD } from "@/lib/diu";
import { IconNet, type TenIcon } from "@/lib/ui";
import { BanPhim, ChonD, ChuD, DongD, IcO, LoiD, ManD, NutD, O6, PillD, TamTruot, TheD, TieuD, VongD, mmss, useDemNguoc } from "@/lib/ui-diu";
import { PHUT_BA_ME_TOI_DA, loiMaOffline, phutBaMe } from "@/lib/ma-ba-me";
import { Khien, choBaoTruocKetThuc, coKhien, guiBaoBaMe, ketThucPhienBaMe, nhipKhien, themBaoBaMe } from "@/lib/khien-app";
import { CAU_KHONG_HO_TRO } from "@/lib/khien-tre";
import { TRE_DONG_TAM_MS } from "@/lib/doi-be";
import type { NhanChon } from "../../../modules/aiigrow-khien";

const APP_MO: [TenIcon, string][] = [
  ["dt", "Điện thoại"], ["tin", "Tin nhắn"], ["camera", "Máy ảnh"], ["web", "Trình duyệt"], ["lich", "Lịch"], ["game", "Trò chơi"], ["sach", "Sách"], ["banhrang", "Cài đặt"],
];

/** #1096 «vé» khi máy tự kiểm mã lúc mất mạng (vé thật nằm trong module khiên, 10 phút một lượt). */
const VE_OFF = "offline";

export default function BaMe() {
  const p = useLocalSearchParams<{ den?: string; vo?: string; viec?: string }>();
  const { ra } = useTre();
  const [den, setDen] = useState<number | null>(() => (p.den && Date.parse(p.den) > Date.now() ? Date.parse(p.den) : null));
  const [voHan, setVoHan] = useState(() => p.vo === "1");     // phiên «Đến khi kết thúc» (máy chủ báo) — không hiện đồng hồ đếm
  const [ma, setMa] = useState("");
  const [loi, setLoi] = useState<string | null>(null);
  const [dang, setDang] = useState(false);
  const [choDen, setChoDen] = useState<number | null>(null);
  const [dienThoai, setDienThoai] = useState<boolean | null>(null);
  const [ve, setVe] = useState<string | null>(null);              // điện thoại: mã đã xác thực ⇒ bước chọn
  const [maOff, setMaOff] = useState<{ ma: string; luc: string } | null>(null);   // #1096 mã máy tự kiểm lúc mất mạng (ve = VE_OFF)
  const [cach, setCach] = useState<"het" | "phut">("het");
  const [phut, setPhut] = useState("");
  const [hoiGo, setHoiGo] = useState(false);
  const [veGo, setVeGo] = useState<VeDung | null>(null);          // #1183 «Mã gỡ máy»: mã đã xác thực mà gỡ lỗi ⇒ bấm lại dùng vé này, không bắt nhập mã mới
  const con = useDemNguoc(den);
  const cho = useDemNguoc(choDen);
  useEffect(() => {
    let bo = false;
    may.goi<HoSoMay>("ho-so").then((h) => { if (!bo) setDienThoai(h.dienThoai ?? Platform.OS !== "web"); }, () => { if (!bo) setDienThoai(Platform.OS !== "web"); });
    return () => { bo = true; };
  }, []);
  const ketThuc = async () => {
    setDang(true);
    await choBaoTruocKetThuc();            // #1096 lượt mở offline đang báo phải tới máy chủ trước khoa-lai
    try { await may.goi("khoa-lai", {}); }
    catch (e) {
      // #1096 iPhone mất mạng: kết thúc tại máy (khiên áp lại ngay), có mạng lại báo khoa-lai
      if (coKhien && e instanceof LoiApi && e.ma === "mat_mang") { await ketThucPhienBaMe({ matMang: true }); setDang(false); router.replace("/tre/chon-ten"); return; }
      setDang(false); setLoi(e instanceof LoiApi ? `Chưa kết thúc được: ${e.message}` : "Chưa kết thúc được — thử lại nhé."); return;   // máy chủ còn giữ «Ba Mẹ dùng» ⇒ đừng giả vờ đã khoá
    }
    setDang(false);
    // phiên mở lúc mất mạng mà máy chủ chưa biết ⇒ kết thúc tại máy + lượt mở chờ báo mang mốc kết thúc (không bật lại)
    await ketThucPhienBaMe({ matMang: false });
    void nhipKhien.dongBo("tay");          // #1071: khiên iOS khoá lại ngay, không đợi nhịp 3 phút
    router.replace("/tre/chon-ten");
  };
  useEffect(() => { if (den && con === 0) { void nhipKhien.dongBo("tay"); router.replace("/tre/chon-ten"); } }, [den, con]);   // «Đến khi kết thúc»: trần 24 giờ của máy chủ

  const dangGui = useRef(false);
  const gui = async (lam: () => Promise<void>, loiMacDinh: string, veLai = false) => {
    if (dangGui.current) return;
    dangGui.current = true;
    setDang(true); setLoi(null);
    try { await lam(); }
    catch (e) {
      setMa("");
      if (e instanceof LoiApi && e.ma === "ma_tam_khoa") setChoDen(Date.now() + Number(e.them?.choGiay ?? 600) * 1000);
      if (veLai || (e instanceof LoiApi && e.ma === "ve_sai")) { setVe(null); setHoiGo(false); }
      setLoi(e instanceof LoiApi ? e.message : loiMacDinh);
    } finally { dangGui.current = false; setDang(false); }
  };
  // máy tính: mã đúng ⇒ đăng xuất phiên Con (máy chủ làm trong cùng lời gọi) ⇒ xoá phiên Con trên máy + về chọn tên
  const dangXuat = () => gui(async () => { await may.goi("ba-me-dang-xuat", { ma }); setMa(""); void nhipKhien.dongBo("tay"); await ra({ daRoiMay: true }); }, "Chưa đăng xuất được — thử lại nhé.");
  // mã ⇒ vé: máy chủ (có mạng) hoặc máy tự kiểm lúc mất mạng (#1096, vé VE_OFF + mã để có mạng lại báo máy chủ)
  const layVe = async (): Promise<VeDung> => {
    try {
      const r = await may.goi<{ ve: string }>("ba-me-xac-thuc", { ma });
      void Khien.ghiMaBaMeDaDung(ma);      // mất mạng sau đó không nhận lại mã này tại máy
      return { ve: r.ve, off: null };
    }
    catch (e) { if (!(coKhien && e instanceof LoiApi && e.ma === "mat_mang")) throw e; }
    const luc = new Date().toISOString();
    const l = loiMaOffline(await Khien.kiemMaBaMeOffline(ma));      // #1096 mất mạng: máy tự kiểm mã
    if (l) throw new LoiApi(l.ma, l.cau, 0, l.choGiay ? { choGiay: l.choGiay } : undefined);
    return { ve: VE_OFF, off: { ma, luc } };
  };
  const xacThuc = () => gui(async () => {
    const r = await layVe();
    setMa(""); setMaOff(r.off); setVe(r.ve);
  }, "Chưa kiểm được mã — thử lại nhé.", true);
  const soPhut = phutBaMe(phut);
  const moChoBaMe = () => gui(async () => {
    if (ve === VE_OFF) {
      const p = cach === "het" ? null : soPhut;
      const denIso = await Khien.moChoBaMeOffline(p);
      if (!denIso || !maOff) throw new LoiApi("ve_sai", "Phiên xác thực đã hết — nhập lại mã Ba Mẹ", 401);
      const tk = may.lay();
      if (tk) await themBaoBaMe({ loai: "mo", token: tk, ma: maOff.ma, luc: maOff.luc, moLuc: new Date().toISOString(), phut: p });
      setVe(null); setMaOff(null);
      setVoHan(p === null);
      setDen(Date.parse(denIso));
      return;
    }
    const r = await may.goi<{ baMeDung?: { den: string }; denKhiKetThuc?: boolean }>("ba-me-mo", { ve, phut: cach === "het" ? null : soPhut });
    setVe(null);
    void nhipKhien.dongBo("tay");          // #1071: khiên iOS gỡ ngay cho Ba Mẹ dùng
    const d = r.baMeDung?.den ? Date.parse(r.baMeDung.den) : Number.NaN;
    setVoHan(!!r.denKhiKetThuc);
    setDen(Number.isFinite(d) ? d : Date.now() + (soPhut ?? 60) * 60_000);
  }, "Chưa mở được — thử lại nhé.");
  // máy chủ đã gỡ mà bước sau (bỏ token) lỗi ⇒ bấm lại không gửi lại ba-me-go-may (vé cũ ⇒ 401, token bị bỏ mà khiên còn)
  const daGo = useRef(false);
  const lamGo = async (v: VeDung | null) => {
    if (daGo.current) { /* đã gỡ trên máy chủ, chỉ làm nốt phần trên máy */ }
    else if (!v) throw new LoiApi("ve_sai", "Phiên xác thực đã hết — nhập lại mã Ba Mẹ", 401);
    else if (v.ve === VE_OFF) {
      // #1096 mất mạng: nhớ token để có mạng lại báo máy chủ gỡ ghép; bỏ token ⇒ khiên gỡ ngay (datMay(null))
      const tk = may.lay();
      if (tk && v.off) await themBaoBaMe({ loai: "go", token: tk, ma: v.off.ma, luc: v.off.luc });
    } else {
      // máy chủ đã gỡ mà câu trả lời bị mất (mất mạng) ⇒ lần bấm lại nhận 401 token_sai = máy không còn trong gia đình ⇒ làm nốt trên máy, không kẹt
      try { await may.goi("ba-me-go-may", { ve: v.ve }); }
      catch (e) { if (!(e instanceof LoiApi && e.ma === "token_sai")) throw e; }
    }
    daGo.current = true;
    const coBang = hoiGo;
    setHoiGo(false);                    // đóng bảng xác nhận; giữ màn này (nút còn «đang chạy») tới khi chuyển màn
    await may.dat(null);                // máy đã rời gia đình ⇒ bỏ token máy (khiên gỡ ngay)
    // #1140: chuyển màn ngay khi bảng đang đóng ⇒ iOS bỏ lệnh điều hướng, màn đứng yên tới khi tắt app ⇒ đợi bảng đóng hẳn (như ChipTen #824)
    if (coBang) await new Promise((x) => setTimeout(x, TRE_DONG_TAM_MS));
    await ra({ daRoiMay: true, den: "/tre/da-go" });   // #1183 máy không còn của con ⇒ màn «Đã gỡ máy» (đăng nhập app Ba Mẹ / ghép lại)
    void guiBaoBaMe();
  };
  const goMay = () => gui(() => lamGo(ve ? { ve, off: maOff } : null), "Chưa gỡ được máy — thử lại nhé.");
  // #1183 «Mã gỡ máy»: nhập đúng mã + bấm «Gỡ máy» là gỡ luôn
  const goNgay = () => gui(async () => {
    let v = veGo;
    if (!v && !daGo.current) { v = await layVe(); setMa(""); setVeGo(v); }
    try { await lamGo(v); }
    catch (e) { if (e instanceof LoiApi && e.ma === "ve_sai") setVeGo(null); throw e; }
  }, "Chưa gỡ được máy — thử lại nhé.");

  if (den) {
    return (
      <ManD day={<><LoiD loi={loi} /><NutD chu="Kết thúc phiên" ic="khoa" bam={ketThuc} dangChay={dang} /><ChuD co={13.5} mau={D.chu2} giua>Xong việc thì bấm «Kết thúc phiên»</ChuD></>}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          {voHan ? <IcO ic="mo_khoa" co={72} /> : <VongD ti={1} so={mmss(con)} co={84} day={8} />}
          <View style={{ flex: 1 }}>
            <TieuD chu="Ba Mẹ đang dùng" nho />
            <PillD chu="Không trừ giờ của con" loai="xanh" />
          </View>
        </View>
        <TheD style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 14 }}>
          {APP_MO.map(([ic, t]) => (
            <View key={t} style={{ width: "25%", alignItems: "center", gap: 4 }}>
              <IcO ic={ic} co={46} />
              <ChuD kieu="rat" co={12} mau={D.chu2} dong={1}>{t}</ChuD>
            </View>
          ))}
        </TheD>
        <ChuD kieu="rat" co={15} mau={D.xanhD} giua>{voHan ? "Máy mở cho Ba Mẹ đến khi kết thúc phiên" : "Máy mở hết cho Ba Mẹ"}</ChuD>
        {coKhien ? <ChonAppMay /> : null}
      </ManD>
    );
  }

  const viec = dienThoai !== false && (p.viec === "mo" || p.viec === "go") ? p.viec : null;
  if (ve && viec !== "go") {
    const thieuPhut = cach === "phut" && soPhut === null;
    const chiMo = viec === "mo";
    return (
      <ManD lui="/tre/chon-ten" tieu={chiMo ? "Mở máy cho Ba Mẹ" : "Mã đúng rồi"} day={<>
        <LoiD loi={hoiGo ? null : loi} />
        <NutD chu="Mở máy cho Ba Mẹ" ic="mo_khoa" bam={moChoBaMe} dangChay={dang} tat={thieuPhut} />
        {chiMo ? null : <NutD chu="Gỡ máy này" ic="x" loai="phu" bam={() => { setLoi(null); setHoiGo(true); }} tat={dang} />}
      </>}>
        <ChuD co={15} mau={D.chu2}>{chiMo ? "Mã đúng rồi — chọn thời gian Ba Mẹ dùng máy" : "Ba Mẹ muốn làm gì với máy này?"}</ChuD>
        <TheD>
          <ChuD kieu="rat" co={16}>Mở máy cho Ba Mẹ</ChuD>
          <ChuD co={13.5} mau={D.chu2}>Tạm dừng phiên của con. Thời gian Ba Mẹ dùng không trừ vào giờ của con.</ChuD>
          <ChonD nhan="Ba Mẹ dùng trong bao lâu" gia={cach} doi={setCach} ds={[{ gia: "het", chu: "Đến khi kết thúc" }, { gia: "phut", chu: "Đặt thời lượng" }]} />
          {cach === "phut" ? (
            <TheD mong lom style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <TextInput value={phut} onChangeText={(t) => setPhut(t.replace(/\D/g, "").slice(0, 3))} keyboardType="number-pad" inputMode="numeric" autoFocus
                accessibilityLabel="Số phút Ba Mẹ dùng" placeholder="30" placeholderTextColor={D.chu3}
                style={{ flex: 1, fontFamily: FD.rat, fontSize: 20, color: D.chu, minHeight: 32, padding: 0 }} />
              <ChuD kieu="rat" co={15} mau={D.chu2}>phút</ChuD>
            </TheD>
          ) : null}
          {thieuPhut && phut ? <ChuD co={13} mau={D.chu2}>{`Nhập từ 1 đến ${PHUT_BA_ME_TOI_DA} phút`}</ChuD> : null}
        </TheD>
        <ChuD co={13} mau={D.chu2} giua>{"Kết thúc phiên hoặc hết giờ thì máy về «Ai đang dùng máy?». Máy vẫn được AiiGrow quản lý."}</ChuD>
        {chiMo ? null : <TamTruot mo={hoiGo} dong={() => { setHoiGo(false); setLoi(null); }} nhan="Gỡ máy này khỏi AiiGrow?">
          <TieuD chu="Gỡ máy này khỏi AiiGrow?" nho />
          <ChuD co={14.5} mau={D.chu2}>AiiGrow sẽ kết thúc phiên Con và ngừng quản lý thiết bị này. Để quản lý lại, Ba Mẹ cần ghép máy lần nữa.</ChuD>
          <LoiD loi={loi} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <View style={{ flex: 1 }}><NutD chu="Hủy" loai="phu" bam={() => { setHoiGo(false); setLoi(null); }} tat={dang} /></View>
            <View style={{ flex: 1 }}><NutD chu="Gỡ máy" bam={goMay} dangChay={dang} /></View>
          </View>
        </TamTruot>}
      </ManD>
    );
  }

  const tat = ma.length < 6 || cho > 0 || dienThoai === null;
  if (viec === "go") {
    return (
      <ManD lui="/tre/chon-ten" tieu="Mã gỡ máy" day={<NutD chu="Gỡ máy" loai="do" ic="x" bam={goNgay} dangChay={dang} tat={!veGo && tat} />}>
        <ChuD co={15} mau={D.chu2}>{"Ba Mẹ nhập mã 6 số để gỡ máy này khỏi AiiGrow. Đúng mã, bấm «Gỡ máy» là xong."}</ChuD>
        <ChiMa />
        <View style={{ gap: 8 }}>
          <O6 gia={ma} loi={!!loi && !ma} />
          <ChuD kieu="rat" co={13.5} mau={D.chu2} giua>{cho > 0 ? `Sai nhiều lần — chờ ${mmss(cho)} rồi thử lại` : "Mã 6 số · đổi mỗi 5 phút"}</ChuD>
        </View>
        <LoiD loi={loi} />
        {/* gõ mã mới ⇒ bỏ vé cũ (vd vé máy chủ mà mất mạng trước ba-me-go-may) ⇒ mã mới đi lại layVe, kể cả đường máy tự kiểm #1096 */}
        <BanPhim go={(k) => { if (veGo) setVeGo(null); setMa((m) => (m.length < 6 ? m + k : m)); }}
          xoa={() => setMa((m) => m.slice(0, -1))} tat={dang || cho > 0} nho />
        <ChuD co={13} mau={D.chu2} giua>{"Gỡ xong, AiiGrow ngừng quản lý máy này. Muốn quản lý lại, Ba Mẹ ghép máy lần nữa."}</ChuD>
      </ManD>
    );
  }
  return (
    <ManD lui="/tre/chon-ten" tieu={viec === "mo" ? "Mở máy cho Ba Mẹ" : "Ba Mẹ nhập mã"} day={dienThoai
      ? <NutD chu="Xác nhận mã" ic="mo_khoa" bam={xacThuc} dangChay={dang} tat={tat} />
      : <NutD chu="Đăng xuất" ic="thoat" bam={dangXuat} dangChay={dang} tat={tat} />}>
      <ChuD co={15} mau={D.chu2}>{dienThoai ? "Nhập mã rồi bấm «Xác nhận mã»" : "Nhập mã rồi bấm «Đăng xuất»"}</ChuD>
      <ChiMa />
      <View style={{ gap: 8 }}>
        <O6 gia={ma} loi={!!loi && !ma} />
        <ChuD kieu="rat" co={13.5} mau={D.chu2} giua>{cho > 0 ? `Sai nhiều lần — chờ ${mmss(cho)} rồi thử lại` : "Mã 6 số · đổi mỗi 5 phút"}</ChuD>
      </View>
      <LoiD loi={loi} />
      <BanPhim go={(k) => setMa((m) => (m.length < 6 ? m + k : m))}
        xoa={() => setMa((m) => m.slice(0, -1))} tat={dang || cho > 0} nho />
      <ChuD co={13} mau={D.chu2} giua>{viec === "mo"
        ? "Mã đúng: Ba Mẹ chọn dùng đến khi kết thúc hoặc đặt thời lượng."
        : dienThoai
          ? "Mã đúng: Ba Mẹ chọn mở máy cho Ba Mẹ hoặc gỡ máy này."
          : "Mã đúng: kết thúc phiên đang dùng ngay. Máy về màn chọn người dùng."}</ChuD>
    </ManD>
  );
}

/** Mã đã xác thực (vé máy chủ, hoặc VE_OFF + mã máy tự kiểm lúc mất mạng). */
type VeDung = { ve: string; off: { ma: string; luc: string } | null };

/** Dòng chỉ chỗ lấy mã (#1139: chữ khớp đường bấm thật trong app Ba Mẹ). */
function ChiMa() {
  return (
    <TheD mong>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <IconNet ten="dt" co={24} mau={D.chu} />
        {/* paddingRight 4: thẻ mỏng lề 14 — dòng dài ở 390px sát mép phải còn 11,8 (cổng LE-THE cần ≥ 12) */}
        <ChuD kieu="rat" co={14.5} style={{ flex: 1, paddingRight: 4 }}>{"Mở AiiGrow của Ba Mẹ → Cả nhà → hàng «… máy đã ghép» → chọn máy này → «Mã mở máy» (mục Cài đặt máy)"}</ChuD>
      </View>
    </TheD>
  );
}

/** #1071 iPhone bản bật khiên: Ba Mẹ (đã nhập mã) chọn app trên máy này cho hai nhóm — bảng chọn của Apple (FamilyActivityPicker), máy chủ chỉ
 *  biết số lượng. Chữ theo ios-khien/HeThong/LuaChon.swift (NhanApp.ten / moTa). Chọn xong ⇒ đồng bộ để khiên theo danh sách mới. */
const NHOM_APP: { nhan: NhanChon; ten: string; moTa: string }[] = [
  { nhan: "giaiTri", ten: "Tính phút", moTa: "YouTube, phim, game: 1 sao = 1 phút, hết sao thì dừng." },
  { nhan: "hoc", ten: "Không tính phút", moTa: "App học: vào thoải mái, không trừ sao." },
];
function ChonAppMay() {
  const [so, setSo] = useState(() => Khien.soApp());
  const [dang, setDang] = useState<NhanChon | null>(null);
  const quyen = Khien.trangThaiQuyen();
  const coQuyen = quyen === "duoc";
  const chon = async (n: NhanChon) => {
    if (dang) return;
    setDang(n);
    try {
      if (await Khien.moChonApp(n)) { setSo(Khien.soApp()); void nhipKhien.dongBo("tay"); }
    } finally { setDang(null); }
  };
  return (
    <TheD style={{ gap: 10 }}>
      <ChuD kieu="den" co={16}>App trên máy này</ChuD>
      {coQuyen ? NHOM_APP.map((x) => (
        <DongD key={x.nhan} ic={x.nhan === "hoc" ? "sach" : "game"} tieu={`${x.ten} · ${so[x.nhan]} app`} phu={x.moTa} bam={() => chon(x.nhan)} />
        )) : quyen === "khong_ho_tro" ? <ChuD co={14} mau={D.chu2}>{CAU_KHONG_HO_TRO}</ChuD> : <ChuD co={14} mau={D.chu2}>Cần cho phép Thời gian sử dụng trước (màn chính của con › «AiiGrow chưa giữ được giờ chơi»).</ChuD>}
    </TheD>
  );
}
