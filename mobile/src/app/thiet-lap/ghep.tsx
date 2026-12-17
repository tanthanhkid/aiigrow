// bm1-ob-ghep / bm1-may-ghep «Ghép máy cho con» (#492) — MỘT nội dung cho Lần đầu và Ghép thêm máy. Bản 10/12 (#1128) chia HAI thẻ:
// Cách 1 «Máy con đã có app AiiGrow» — QR (chạm phóng to) + mã 6 số + «Dùng được 10 phút · hết hạn HH:MM»;
// Cách 2 «Máy con chưa có app» — Windows·Mac (trang tải) · Android (file APK) · iPhone·iPad (App Store), ô link aiigrow.aiilab.vn/tai + «Sao chép»,
// «Gửi link:» Zalo · Tin nhắn · Messenger · «Thêm…»; gửi xong ⇒ «Đang chờ máy của con»;
// dòng «Đang chờ máy con… ghép xong tự chuyển» (hỏi máy chủ 4 giây/lần), «Để sau, ghép máy sau».
// MỚI 14/11: them-q44uxha5 «Mã đã hết hạn» (mã quá 10 phút — Lấy mã mới / Để sau, vào trang chủ) và them-ytmgijqo «Chưa thấy máy của con»
// (chờ 5 phút chưa ghép — 3 việc cần thử, «Thử lại, chờ máy con» / «Hỏi AiiGrow»).
// Link mang sẵn mã gia đình (…/tai?g=…&ma=…) ⇒ trang tải tự ghép; mã 6 số là dự phòng. Không chọn loại máy (trang tải tự nhận).
// Tham số: con, giong (= «Cài giống máy trước»: id máy), nguon = lan-dau | them, moi = 1 (bắt buộc lấy mã mới),
// conDs = «c1,c2» (#267 — máy chung nhiều bé: tiêu đề «Ghép máy chung · N bé», dòng «Cho … dùng chung. Máy con là iPhone/iPad thì chọn 1 bé khi quét.»).
// Một bé: dòng «Máy riêng của <bé>. Windows, Mac, Android thêm bé khác dùng chung sau được.» (thiết kế chốt 15/11 bm1-ob-ghep / bm1-may-ghep).
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Linking, Platform, Pressable, Share, Text, View, useWindowDimensions } from "react-native";
import { BONG, KHOI, MEN } from "@/lib/clay";
import { diTiepSauGhep, docSau, layMaGhep, xemGhep, type KqGhep } from "@/lib/ghep-may";
import { DauMan, DongTrangThai, HangChiaSe, KhoiTrangThaiGhep, LienKet, linkNgan, NutHoi } from "@/lib/lan-dau";
import { saoChep } from "@/lib/luu-tep";
import { MaQr } from "@/lib/qr";
import { ThanhBuoc5 } from "@/lib/ui-s3";
import { veLuiChuoi } from "@/lib/thiet-lap";
import { BangTruot, BaoLoi, Chu, F, IconNet, LopMen, M, Man, Nut, useHoanTac, useLam, useTai, type TenIcon } from "@/lib/ui";
import { bm, type GiaDinh } from "@/lib/api";
import { laMayTinhWeb } from "@/lib/api-tre";
import { HUONG_DAN_APPLE_ID_TRE_EM } from "@/lib/khien-tre";
import { tenGoi } from "@/lib/hang-ngay";
import { AvtCon, CapAvt } from "@/lib/may-nhieu-con";

const CHO_PHUT = 5;
const gioPhut = (ms: number) => { const d = new Date(ms); return `${d.getHours()}:${String(d.getMinutes()).padStart(2, "0")}`; };

type He = "windows" | "mac" | "android" | "ios";
// trang tải (server app/tai) nhận ?os= chọn bộ cài; «Windows · Mac» không gắn os (link mở trên máy CON — trang tự nhận Windows/Mac)
const TAI_HE: { ten: string; phu: string; ic: TenIcon; os: He | null }[] = [
  { ten: "Windows · Mac", phu: "Trang tải", ic: "may_tinh", os: null },
  { ten: "Android", phu: "File APK", ic: "dt", os: "android" },
  { ten: "iPhone · iPad", phu: "App Store", ic: "tablet", os: "ios" },
];
const linkHe = (lienKet: string, os: He | null) => (os ? `${lienKet}${lienKet.includes("?") ? "&" : "?"}os=${os}` : lienKet);

/** Thẻ một cách ghép (bm1-ob-ghep 10/12): đầu thẻ ô icon + tiêu đề + «Cách N» bên phải, rồi nội dung. */
function TheCach({ ic, tieu, cach, children }: { ic: TenIcon; tieu: string; cach: number; children: ReactNode }) {
  return (
    <View style={{ borderRadius: 32, backgroundColor: M.chinhSoft, padding: 16, gap: 14, ...KHOI.the }}>
      <LopMen men={MEN.vien} bo={32} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
        <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: M.the, alignItems: "center", justifyContent: "center", boxShadow: BONG.nho }}>
          <IconNet ten={ic} co={18} mau={M.chinhInk} />
        </View>
        <Chu kieu="rat" co={15} mau={M.chinhInk} style={{ flex: 1 }}>{tieu}</Chu>
        <Chu kieu="dam7" co={12.5} mau={M.chu2}>{`Cách ${cach}`}</Chu>
      </View>
      {children}
    </View>
  );
}

export default function GhepMay() {
  const p = useLocalSearchParams<{ con?: string; giong?: string; nguon?: string; moi?: string; conDs?: string; sau?: string }>();
  const may = useMemo(() => laMayTinhWeb(), []);
  const hep = useWindowDimensions().width < 360;               // máy 320: QR trên, mã dưới (mã 6 số không gãy dòng, QR không nhỏ quá khó quét)
  const [heChon, setHeChon] = useState<(typeof TAI_HE)[number] | null>(null);          // #792: trang mở trên máy tính ⇒ hướng dẫn không «quét», không «vuốt ngang»
  const sau = docSau(p.sau);
  const con = p.con ? String(p.con) : null;
  const conDsChu = p.conDs ? String(p.conDs) : "";
  const conDs = useMemo(() => conDsChu.split(",").filter(Boolean), [conDsChu]);
  const chung = conDs.length > 1;
  const nguon = p.nguon === "them" ? "them" : "lan-dau";
  const [kq, setKq] = useState<KqGhep | null>(null);
  const [qrTo, setQrTo] = useState(false);
  const [moc, setMoc] = useState(() => Date.now());           // bắt đầu chờ (lấy mã / «Thử lại») — quá 5 phút ⇒ «Chưa thấy máy»
  // hạn mã theo SỐ GIÂY CÒN LẠI máy chủ trả (conGiay) cộng vào đồng hồ máy lúc nhận — không so `het` với đồng hồ máy (máy Ba Mẹ có thể lệch giờ)
  const [hetLuc, setHetLuc] = useState<number | null>(null);
  const [bay, setBay] = useState(() => Date.now());
  const { lam, loi } = useLam();
  const { bao, noi } = useHoanTac();
  // tên + avatar các bé (gia-dinh): tiêu đề «Ghép máy của <bé>» / dòng «Cho <bé>, <bé> dùng chung»
  const { d: caNha } = useTai(() => bm.goi<GiaDinh>("gia-dinh").then((g) => g.con.map((x) => ({ id: x.id, ten: x.ten, avatar: x.avatar }))));
  const cacBe = (caNha ?? []).filter((x) => (chung ? conDs.includes(x.id) : x.id === con));
  const ten = cacBe[0] ? tenGoi(cacBe[0].ten) : "con";
  const lay = useCallback((moi: boolean) => lam(async () => {
    const r = await layMaGhep(con, p.giong ? String(p.giong) : null, moi, conDs);
    const h = Date.now() + r.conGiay * 1000;
    setKq(r); setHetLuc(h); setBay(Date.now());
    setHeChon(null); setQrTo(false);                          // mã mới (kể cả từ «Mã đã hết hạn») ⇒ bảng cũ không tự bật lại
    // mã dùng lại (còn hạn) ⇒ mốc chờ = lúc mã được tạo
    setMoc(Math.min(Date.now(), h - r.hanPhut * 60_000));
  }), [lam, con, p.giong, conDs]);
  useEffect(() => { lay(p.moi === "1"); }, [lay, p.moi]);
  // chỉ vẽ lại đúng lúc tới mốc kế (5 phút chờ / hết hạn) — không đếm từng giây (vẽ lại cả QR)
  useEffect(() => {
    if (hetLuc == null) return;
    const ke = [hetLuc, moc + CHO_PHUT * 60_000].filter((x) => x > bay);
    if (!ke.length) return;
    const t = setTimeout(() => setBay(Date.now()), Math.min(...ke) - Date.now() + 50);
    return () => clearTimeout(t);
  }, [hetLuc, moc, bay]);
  const qr = useMemo(() => (may ? null : kq ? <MaQr noiDung={kq.qr} co={hep ? 140 : 120} /> : <View style={{ width: hep ? 140 : 120, height: hep ? 140 : 120 }} />), [kq, may, hep]);
  const sangCho = useCallback(() => kq && router.push({ pathname: "/thiet-lap/cho", params: { ma: kq.ma, con: con ?? "", nguon, sau, ...(chung ? { conDs: conDsChu } : {}) } }), [kq, con, nguon, sau, chung, conDsChu]);
  // Máy mở link là tự ghép — đang ở màn này cũng chuyển thẳng sang «Đã ghép». CHỈ khi màn đang hiện: đã sang «Đang chờ» thì màn đó lo.
  useFocusEffect(useCallback(() => {
    if (!kq) return;
    const t = setInterval(async () => {
      try {
        const g = await xemGhep(kq.ma);
        if (!g.daGhep && !g.hetHan) setHetLuc(Date.now() + g.conGiay * 1000);        // đồng bộ lại hạn theo máy chủ
        if (g.daGhep) { clearInterval(t); router.replace({ pathname: "/thiet-lap/da-ghep", params: { con: g.conDs?.[0]?.id ?? g.con ?? con ?? "", may: g.may?.id ?? "", nguon, sau } }); }
      } catch { /* thử lại nhịp sau */ }
    }, 4000);
    return () => clearInterval(t);
  }, [kq, con, nguon, sau]));
  const deSau = () => (nguon === "lan-dau" ? diTiepSauGhep(sau, con ?? "") : router.canGoBack() ? router.back() : router.replace("/may"));
  const lui = () => (router.canGoBack() ? router.back() : router.replace((nguon === "them" ? "/may" : sau === "app" ? "/thiet-lap/app" : veLuiChuoi()) as never));
  const hetHan = !!kq && hetLuc != null && hetLuc <= bay;
  const linkConHan = !!kq && Date.parse(kq.hetGoi) - Date.parse(kq.het) > 0;        // link cài 48 giờ còn sau khi mã 6 số hết (so hai mốc của máy chủ)
  const chuaThay = !!kq && !hetHan && bay - moc >= CHO_PHUT * 60_000;

  if (hetHan) return (
    <Man dau={<DauMan bamLui={lui} />}
      day={<><BaoLoi loi={loi} /><Nut chu={chung ? "Lấy mã mới" : `Lấy mã mới cho ${ten}`} rong bam={() => lay(true)} /><LienKet chu={nguon === "lan-dau" ? "Để sau, ghép máy sau" : "Để sau"} bam={deSau} /></>}>
      <KhoiTrangThaiGhep lv="cho" ic="dong_ho_cat" tieu="Mã đã hết hạn" phu="Mã chỉ dùng được 10 phút">
        <DongTrangThai ic="khien" chu="Mã cũ đã bị huỷ" phu={`${chung ? "Máy" : `Máy ${ten}`} chưa bị ghép nhầm${linkConHan ? " · link đã gửi vẫn dùng được trong 48 giờ" : ""}`} />
      </KhoiTrangThaiGhep>
    </Man>
  );
  if (chuaThay) return (
    <Man dau={<DauMan bamLui={lui} />}
      day={<><Nut chu="Thử lại, chờ máy con" rong bam={() => { setHeChon(null); setQrTo(false); setMoc(Date.now()); }} /><LienKet chu="Hỏi AiiGrow" bam={() => router.push("/hoi-aiigrow")} /></>}>
      <KhoiTrangThaiGhep lv="nghi" ic="canh_bao" tieu="Chưa thấy máy của con" phu={`Đã chờ ${CHO_PHUT} phút, máy chưa trả lời`}>
        <Chu kieu="rat" co={15} style={{ paddingHorizontal: 4 }}>Thử một trong 3 việc</Chu>
        <DongTrangThai ic="wifi" chu="Máy con có mạng chưa?" />
        <DongTrangThai ic="tai" chu="Đã cài AiiGrow chưa?" />
        <DongTrangThai ic="dau_hoi" chu="Mã nhập đúng chưa?" />
      </KhoiTrangThaiGhep>
    </Man>
  );
  return (
    <Man noi={noi} dau={nguon === "lan-dau" && sau === "mau"
      ? <DauMan bamLui={lui} phai={<View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><ThanhBuoc5 dang={1} gon /><NutHoi /></View>} />
      : <DauMan tieu={chung ? `Ghép máy chung · ${conDs.length} bé` : "Ghép máy cho con"} bamLui={lui} phai={<NutHoi />} />}
      day={<>
        <BaoLoi loi={loi} />
        {/* thiết kế 01/03: viên lõm «● Đang chờ máy con…» rồi nút trắng «Để sau, ghép máy sau» */}
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 50, paddingHorizontal: 14, borderRadius: 25, backgroundColor: M.xamSoft, boxShadow: BONG.lom }}
          accessibilityLiveRegion="polite">
          <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: M.chinhSoft, alignItems: "center", justifyContent: "center" }}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: M.chinh }} />
          </View>
          <Chu kieu="rat" co={14} mau={M.chinhInk} style={{ flex: 1 }}>Đang chờ máy con… ghép xong tự chuyển</Chu>
        </View>
        {cacBe.length ? (
          // #267: máy riêng một bé / máy chung nhiều bé — iPhone/iPad chỉ một bé (chọn khi quét)
          <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 8 }}>
            {chung ? <CapAvt ds={cacBe} co={24} /> : <AvtCon c={cacBe[0]} co={24} />}
            <Chu kieu="dam7" co={12.5} mau={M.chu2} style={{ flex: 1, lineHeight: 17, textAlign: "center" }}>
              {chung ? `Cho ${cacBe.map((x) => tenGoi(x.ten)).join(", ")} dùng chung.\nMáy con là iPhone/iPad thì chọn 1 bé khi ${may ? "ghép" : "quét"}.`
                : `Máy này cho ${ten}. Windows, Mac, Android thêm bé khác dùng chung sau được.`}
            </Chu>
          </View>
        ) : null}
        <Nut chu={nguon === "lan-dau" ? "Để sau · đi tiếp, ghép máy sau" : "Để sau, ghép máy sau"} loai="vien" rong bam={deSau} />
      </>}>
      {nguon === "lan-dau" && sau === "mau" ? (
        <View style={{ paddingHorizontal: 4, gap: 2 }}>
          <Chu kieu="rat" co={24} style={{ letterSpacing: -0.5 }}>{chung ? `Ghép máy chung · ${conDs.length} bé` : `Ghép máy cho ${ten}`}</Chu>
          <Chu co={13.5} mau={M.chu2}>{`Ghép trước để thấy app trên máy ${ten}`}</Chu>
        </View>
      ) : null}
      {/* bm1-ob-ghep bản 10/12 (#1128): hai thẻ — Cách 1 «Máy con đã có app AiiGrow» (QR + mã 6 số), Cách 2 «Máy con chưa có app» (tải đúng hệ + gửi link) */}
      <TheCach ic="dt" tieu="Máy con đã có app AiiGrow" cach={1}>
        <View style={{ flexDirection: hep ? "column" : "row", alignItems: "center", gap: hep ? 10 : 14 }}>
          {may ? null : (
            <Pressable onPress={() => kq && setQrTo(true)} accessibilityRole="button" accessibilityLabel="Mã QR ghép máy — chạm để phóng to"
              style={{ padding: 8, borderRadius: 20, backgroundColor: M.the, ...KHOI.nho }}>
              {qr}
            </Pressable>
          )}
          <View style={{ flex: hep ? undefined : 1, alignSelf: hep ? "stretch" : undefined, gap: 2, minWidth: 0 }}>
            {may ? <Chu kieu="dam7" co={13.5} mau={M.chu2}>Mở app AiiGrow trên máy con, nhập mã này</Chu>
              : <Chu kieu="dam7" co={13.5} mau={M.chu2}>Mở app AiiGrow trên máy con, rồi <Chu kieu="rat" co={13.5}>quét QR</Chu> hoặc <Chu kieu="rat" co={13.5}>nhập mã</Chu>:</Chu>}
            <Text numberOfLines={Platform.OS === "web" ? undefined : 1} adjustsFontSizeToFit minimumFontScale={0.6} accessibilityLabel={kq ? `Mã ghép ${kq.ma.split("").join(" ")}` : undefined}
              style={{ fontFamily: F.rat, fontSize: 34, lineHeight: 40, letterSpacing: 1.5, color: M.chu, fontVariant: ["tabular-nums"] }}>{kq?.maHien ?? "··· ···"}</Text>
            <Chu kieu="dam" co={12.5} mau={M.chu2}>{kq && hetLuc ? `Dùng được ${kq.hanPhut} phút · hết hạn ${gioPhut(hetLuc)}` : "Đang lấy mã…"}</Chu>
          </View>
        </View>
      </TheCach>
      <TheCach ic="tai" tieu="Máy con chưa có app" cach={2}>
        {/* link mang sẵn mã gia đình (…/tai?g=…&ma=…) ⇒ máy con tải xong tự ghép; ?os= chọn đúng bộ cài trên trang tải */}
        <View style={{ flexDirection: "row", gap: 8 }}>
          {TAI_HE.map((h) => (
            // chạm ⇒ bảng hướng dẫn tải cho đúng hệ, gửi link sang máy con — KHÔNG mở link cài (mang token ghép) trên chính máy Ba Mẹ
            <Pressable key={h.ten} onPress={() => setHeChon(h)} disabled={!kq}
              accessibilityRole="button" accessibilityLabel={`Tải cho ${h.ten} · ${h.phu}`}
              style={{ flex: 1, minHeight: 76, borderRadius: 20, backgroundColor: M.the, alignItems: "center", justifyContent: "center", gap: 3, paddingHorizontal: 4, paddingVertical: 8, ...KHOI.nho }}>
              <IconNet ten={h.ic} co={22} mau={M.chu} />
              <Chu kieu="rat" co={12.5} dong={2} style={{ textAlign: "center" }}>{h.ten}</Chu>
              <Chu co={11} dong={1} mau={M.chu3} style={{ textAlign: "center" }}>{h.phu}</Chu>
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 52, borderRadius: 26, backgroundColor: M.xamSoft, boxShadow: BONG.lom, paddingLeft: 16, paddingRight: 6 }}>
          <Chu kieu="rat" co={14} dong={1} style={{ flex: 1 }}>{kq ? linkNgan(kq.lienKet) : "aiigrow.aiilab.vn/tai"}</Chu>
          <Pressable onPress={() => kq && saoChep(kq.lienKet).then((ok) => { if (ok) bao("Đã chép link tải — dán gửi sang máy của con"); else if (Platform.OS === "web") bao("Chưa chép được — dùng Zalo / Tin nhắn bên dưới"); })} disabled={!kq}
            accessibilityRole="button" accessibilityLabel="Sao chép link tải"
            style={{ minHeight: 40, minWidth: 44, paddingHorizontal: 14, borderRadius: 20, backgroundColor: M.the, alignItems: "center", justifyContent: "center", ...KHOI.nho }}>
            <Chu kieu="rat" co={13.5}>Sao chép</Chu>
          </Pressable>
        </View>
        {kq ? <HangChiaSe chiaSe={kq.chiaSe} bao={bao} daGui={sangCho} /> : <View style={{ height: 63 }} />}
      </TheCach>
      <BangTruot mo={!!heChon && !!kq} dong={() => setHeChon(null)} tieu={heChon ? `Tải cho ${heChon.ten}` : ""}>
        {heChon && kq ? (() => {
          const link = linkHe(kq.lienKet, heChon.os);          // «Windows · Mac» không gắn os ⇒ trang tải tự nhận Windows/Mac trên máy CON
          // web: chép (lỗi ⇒ báo, không chuyển); app: bảng chia sẻ — chỉ chuyển «Đang chờ» khi đã gửi (iOS huỷ ⇒ dismissedAction)
          const gui = () => (Platform.OS === "web"
            ? saoChep(link).then((ok) => bao(ok ? "Đã chép link tải — dán gửi sang máy của con" : "Chưa chép được — bôi đen link bên dưới để chép tay"))
            : Share.share({ title: kq.chiaSe.tieuDe, message: `${kq.chiaSe.tieuDe}: ${link}` }).then((r) => { if (r.action !== Share.dismissedAction) { setHeChon(null); sangCho(); } }, () => {}));
          return (<>
            <View style={{ gap: 10 }}>
              <DongTrangThai ic="web" chu={`Trên máy của ${ten}, mở link`} phu={linkNgan(kq.lienKet)} />
              <DongTrangThai ic="tai" chu={`Bấm tải · ${heChon.phu}`} phu="Cài xong thì mở app AiiGrow" />
              <DongTrangThai ic="tick" chu="App tự ghép vào nhà" phu={`Link mang sẵn mã ${kq.maHien} — không cần nhập lại`} />
            </View>
            {/* #1360: iPhone dùng Apple ID người lớn ⇒ con tự gỡ AiiGrow bằng Face ID / mật mã máy */}
            {heChon.os === "ios" ? <Chu kieu="rat" co={13.5} mau={M.chu2} style={{ textAlign: "center", lineHeight: 19 }}>{HUONG_DAN_APPLE_ID_TRE_EM}</Chu> : null}
            <Text selectable style={{ fontFamily: F.dam, fontSize: 12, lineHeight: 17, color: M.chu3, textAlign: "center" }}>{link}</Text>
            <Nut chu={Platform.OS === "web" ? "Sao chép link tải" : "Gửi link sang máy của con"} rong bam={gui} />
            {may ? <LienKet chu="Đang ở máy của con? Mở trang tải tại đây" bam={() => { setHeChon(null); Linking.openURL(link); }} /> : null}
          </>);
        })() : null}
      </BangTruot>
      <BangTruot mo={qrTo && !may} dong={() => setQrTo(false)} tieu="Quét bằng camera máy của con">
        <View style={{ alignItems: "center", gap: 10 }}>
          {kq ? <MaQr noiDung={kq.qr} co={260} /> : null}
          <Chu co={14} mau={M.chu2} style={{ textAlign: "center" }}>{`Hoặc mở aiigrow.aiilab.vn/tai trên máy của ${ten} rồi nhập mã ${kq?.maHien ?? ""}`}</Chu>
        </View>
        <Nut chu="Đã quét, chờ máy của con" rong bam={() => { setQrTo(false); sangCho(); }} />
      </BangTruot>
    </Man>
  );
}
