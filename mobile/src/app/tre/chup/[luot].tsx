// 06/11 bản «Dịu» (con-dt-ngay 06/07/09/10): nút chọn cách nộp «Ghi âm · Ảnh · Viết» ở đáy mọi màn nộp; khung camera tối + thẻ trắng
// «📷 Ảnh 1/1 · <việc>»; ghi âm có đồng hồ «02:40», «Thu lại» / «Nghe lại» / «Gửi Ba Mẹ bản ghi 02:40»; viết có ô chữ + «+10 sao khi Ba Mẹ duyệt».
// con-chup «Chụp bằng chứng» (FR-03.02): camera mở ngay trong app, không chọn từ thư viện; ảnh gắn giờ + mã lượt. Nộp ≤ 4 chạm
// (trước #1158: bấm nút chụp là gửi luôn). #1158: chụp xong sang «Xem lại ảnh» (ảnh to · «Chụp lại» bỏ ảnh vừa chụp, không gửi gì · «Gửi Ba Mẹ»); việc trước/sau
// chụp 2 ảnh (tối đa 3, ✕ bỏ từng ảnh); dòng nhắc «Chụp việc đã làm, đừng chụp mặt hay giấy tờ» trên khung chụp. Web: nút chụp mở camera của trình duyệt (capture) — máy tính không có camera thì chọn tệp. Mất mạng ⇒ ảnh xếp hàng chờ trên máy.
// Nhiệm vụ «kể lại» (văn bản): ô viết vài câu thay cho camera. 05/11 «ghi âm»: web ghi bằng micro của trình duyệt (MediaRecorder, ≤ 90 giây,
// gửi `ghiAm {mime: audio/*, base64}`); app native chưa có thư viện ghi âm ⇒ viết vài câu kể lại (máy chủ nhận, Ba Mẹ vẫn duyệt).
// #1152: nút chọn cách chỉ hiện các cách Ba Mẹ đã tick (`bang_chung_ds`), thêm «Xong» nếu Ba Mẹ cho; chỉ một cách ⇒ không hiện nút chọn.
// Gửi kèm `cach` để máy chủ kiểm cách nộp nằm trong các cách đã tick. #1159: việc cũ loại video ⇒ màn chụp ảnh.
import React, { useEffect, useRef, useState, type ReactNode } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { ActivityIndicator, Image, Platform, Pressable, ScrollView, Text, TextInput, View } from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { SafeAreaView } from "react-native-safe-area-context";
import { cauLoi, IconNet, useLam } from "@/lib/ui";
import { cachNop, useTaiTre, gioCua } from "@/lib/ui-tre";
import { BONG_D, D, FD, MEN_D } from "@/lib/diu";
import { ChuD, LoiD, ManD, NutD, SaoD, TheD } from "@/lib/ui-diu";
import { kid, nopBai, type AnhNop, type NvTreSao } from "@/lib/api-tre";
import { ANH_TOI_DA_LUOT, boAnh, duAnh, NHAC_AN_TOAN, soAnhCan, themAnh, tieuKhungChup } from "@/lib/anh-bang-chung";

const ANH_TOI_DA = 300 * 1024;

/** Web: nén ảnh về ≤ 300 KB (KE-HOACH 5.2) bằng canvas — cạnh dài ≤ 1280, JPEG chất lượng giảm dần. */
function nenAnhWeb(f: File): Promise<AnhNop> {
  return new Promise((ok, hong) => {
    const url = URL.createObjectURL(f);
    const img = new (globalThis as unknown as { Image: new () => HTMLImageElement }).Image();
    img.onload = () => {
      const ti = Math.min(1, 1280 / Math.max(img.width || 1, img.height || 1));
      const cv = document.createElement("canvas");
      cv.width = Math.max(1, Math.round(img.width * ti));
      cv.height = Math.max(1, Math.round(img.height * ti));
      cv.getContext("2d")?.drawImage(img, 0, 0, cv.width, cv.height);
      URL.revokeObjectURL(url);
      const MUC = [0.72, 0.6, 0.45, 0.32, 0.2];
      for (let i = 0; i < MUC.length; i++) {
        const b64 = cv.toDataURL("image/jpeg", MUC[i]).split(",")[1] ?? "";
        if (b64.length * 0.75 <= ANH_TOI_DA || i === MUC.length - 1) return ok({ mime: "image/jpeg", base64: b64 });
      }
    };
    img.onerror = () => { URL.revokeObjectURL(url); hong(new Error("anh")); };
    img.src = url;
  });
}

export default function Chup() {
  const { luot, nv } = useLocalSearchParams<{ luot: string; nv?: string }>();
  const { d } = useTaiTre(`nv-${nv}`, async () => (await kid.goi<{ ds: NvTreSao[] }>("nhiem-vu?tuCham=1")).ds.find((x) => x.id === nv) ?? null);
  const { dangChay, loi, lam, setLoi } = useLam();
  const [chon, setChon] = useState<Cach | null>(null);
  const ds = d ? cachNop(d) : ["anh"];
  // chưa tải được việc (mất mạng, chưa có bản lưu) ⇒ cho đủ Ghi âm · Ảnh · Viết như trước #1152 (không gửi `cach`, máy chủ kiểm theo bằng chứng)
  const duoc0 = d ? THU_TU.filter((c) => ds.includes(CACH_MAY[c])) : THU_TU.filter((c) => c !== "xong");
  // máy chưa ghi âm được (app native) mà Ba Mẹ còn cho cách khác ⇒ không hiện «Ghi âm» (máy chủ đòi bản ghi thật khi việc có nhiều cách)
  const duoc = duoc0.length > 1 && !coGhiAm() ? duoc0.filter((c) => c !== "ghi") : duoc0;
  const macDinh: Cach = duoc.find((c) => CACH_MAY[c] === ds[0]) ?? duoc[0] ?? "anh";
  const cach = chon && duoc.includes(chon) ? chon : macDinh;
  // `cachGui`: null = không gửi cách (máy chủ nhận theo bằng chứng); mặc định = cách đang chọn
  const gui = (anh: AnhNop[], ghiChu?: string, ghiAm?: AnhNop, cachGui?: string | null) => lam(async () => {
    // chưa tải được việc (mất mạng, không có bản lưu) ⇒ không gửi cách: máy chủ nhận theo bằng chứng, không 409 làm hàng chờ bỏ bài
    const r = await nopBai(luot, { anh, ghiChu, ghiAm, ...(d && cachGui !== null ? { cach: cachGui ?? CACH_MAY[cach] } : {}) });
    const q = new URLSearchParams({ diem: String(d?.sao ?? d?.diem ?? ""), ten: d?.ten ?? "", ...(r.daXepHang ? { xep: r.ben ? "1" : "ram" } : {}), ...(anh.length ? { anh: "1" } : {}) }).toString();
    router.replace(r.trang_thai === "duoc_duyet" ? `/tre/duoc-duyet/${luot}` : `/tre/cho-duyet?${q}`);
  });
  const diem = d?.sao ?? d?.diem;
  const doi = duoc.length > 1 ? <ChonCach ds={duoc} cach={cach} doi={(c) => { setLoi(null); setChon(c); }} toi={cach === "anh"} /> : null;
  if (cach === "xong") return <BamXong ten={d?.ten ?? "Nhiệm vụ"} diem={diem} gui={() => gui([])} dangChay={dangChay} loi={loi} doi={doi} />;
  if (cach === "viet") return <KeLai ten={d?.ten ?? "Nhiệm vụ"} diem={diem} gui={(t) => gui([], t)} dangChay={dangChay} loi={loi} doi={doi} />;
  if (cach === "ghi") {
    return coGhiAm()
      ? <GhiAm ten={d?.ten ?? "Nhiệm vụ"} gui={(a, t) => gui([], t, a)} dangChay={dangChay} loi={loi} viet={duoc0.length === 1 ? (t) => gui([], t) : duoc0.includes("viet") ? (t) => gui([], t, undefined, "van_ban") : undefined} doi={doi} />
      : <KeLai ten={d?.ten ?? "Nhiệm vụ"} diem={diem} goiY="Máy này chưa ghi âm được — viết vài câu kể lại cho Ba Mẹ nhé!" gui={(t) => gui([], t)} dangChay={dangChay} loi={loi} doi={doi} />;
  }
  return <Camera ten={d?.ten ?? null} can={soAnhCan(d)} phu={d?.mo_ta || "Chụp rõ việc đã làm nhé!"} ma={luot} gui={(ds) => gui(ds)} dangChay={dangChay} loi={loi}
    xoaLoi={() => setLoi(null)} doi={doi} />;
}

type Cach = "ghi" | "anh" | "viet" | "xong";
/** Thứ tự nút + tên cách ở máy chủ (tasks.bang_chung_ds). */
const THU_TU: Cach[] = ["ghi", "anh", "viet", "xong"];
const CACH_MAY: Record<Cach, string> = { ghi: "ghi_am", anh: "anh", viet: "van_ban", xong: "xong" };
const TEN_CACH: Record<Cach, string> = { ghi: "Ghi âm", anh: "Ảnh", viet: "Viết", xong: "Xong" };
/** Nút cách nộp ở đáy (Ghi âm · Ảnh · Viết · Xong — chỉ các cách Ba Mẹ cho): rãnh kem lõm, đang chọn = vàng kim chữ navy. `toi` = đặt trên nền camera navy. */
function ChonCach({ ds: dsCach, cach, doi, toi }: { ds: Cach[]; cach: Cach; doi: (c: Cach) => void; toi?: boolean }) {
  const ds = dsCach.map((c): [Cach, string] => [c, TEN_CACH[c]]);
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 6, padding: 5, borderRadius: 26, backgroundColor: toi ? D.demThe : D.lom,
      boxShadow: toi ? undefined : BONG_D.lom }}>
      {ds.map(([c, chu]) => {
        const d = c === cach;
        return (
          <Pressable key={c} onPress={() => doi(c)} accessibilityRole="tab" accessibilityState={{ selected: d }} accessibilityLabel={`Nộp bằng ${chu.toLowerCase()}`}
            style={{ flex: 1, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: d ? D.sao : "transparent",
              backgroundImage: d ? MEN_D.kim : undefined, boxShadow: d && !toi ? BONG_D.nut : undefined }}>
            <Text style={{ fontFamily: FD.rat, fontSize: 15, color: d ? D.chu : toi ? D.demChu : D.chu2 }}>{chu}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Web có micro (MediaRecorder) ⇒ ghi âm được; app native / trình duyệt cũ ⇒ không. */
const coGhiAm = () => Platform.OS === "web" && typeof (globalThis as { MediaRecorder?: unknown }).MediaRecorder === "function"
  && !!globalThis.navigator?.mediaDevices?.getUserMedia;
const GHI_TOI_DA_GIAY = 90;

/** Ghi âm bằng micro của trình duyệt: Ghi → Dừng → nghe lại → Gửi (kèm vài chữ nếu muốn). Base64 ≤ 2 MB (máy chủ: ghi_am_qua_lon). */
function GhiAm({ ten, gui, dangChay, loi, viet, doi }: { ten: string; gui: (a: AnhNop, ghiChu?: string) => void; dangChay: boolean; loi: string | null; viet?: (t: string) => void; doi: ReactNode }) {
  const [thayViet, setThayViet] = useState(false);
  const [trang, setTrang] = useState<"cho" | "ghi" | "xong">("cho");
  const [giay, setGiay] = useState(0);
  const [bai, setBai] = useState<{ a: AnhNop; url: string } | null>(null);
  const [nhac, setNhac] = useState<string | null>(null);
  const [t, setT] = useState("");
  const rec = useRef<{ stop: () => void } | null>(null);
  useEffect(() => () => { rec.current?.stop(); if (bai) URL.revokeObjectURL(bai.url); }, [bai]);
  useEffect(() => {
    if (trang !== "ghi") return;
    const h = setInterval(() => setGiay((g) => { if (g + 1 >= GHI_TOI_DA_GIAY) rec.current?.stop(); return g + 1; }), 1000);
    return () => clearInterval(h);
  }, [trang]);
  const batDau = async () => {
    setNhac(null);
    let luong: MediaStream | null = null;
    try {
      luong = await globalThis.navigator.mediaDevices.getUserMedia({ audio: true });
      const ls = luong;
      const MR = (globalThis as unknown as { MediaRecorder: new (s: MediaStream) => { start: () => void; stop: () => void; state: string; mimeType: string;
        ondataavailable: ((e: { data: Blob }) => void) | null; onstop: (() => void) | null } }).MediaRecorder;
      const r = new MR(ls);
      const manh: Blob[] = [];
      r.ondataavailable = (e) => { if (e.data.size) manh.push(e.data); };
      r.onstop = () => {
        ls.getTracks().forEach((x) => x.stop());
        const mime = (r.mimeType || "audio/webm").split(";")[0];
        const blob = new Blob(manh, { type: mime });
        const doc = new FileReader();
        doc.onload = () => {
          const b64 = String(doc.result ?? "").split(",")[1] ?? "";
          if (b64.length * 0.75 > 2 * 1024 * 1024) { setNhac("Bài ghi dài quá — ghi ngắn lại nhé"); setTrang("cho"); return; }
          setBai({ a: { mime: mime.startsWith("audio/") ? mime : "audio/webm", base64: b64 }, url: URL.createObjectURL(blob) });
          setTrang("xong");
        };
        doc.readAsDataURL(blob);
      };
      rec.current = { stop: () => { if (r.state === "recording") r.stop(); } };
      setGiay(0);
      r.start();
      setTrang("ghi");
    } catch {
      luong?.getTracks().forEach((x) => x.stop());     // micro đã mở mà MediaRecorder hỏng ⇒ tắt micro, không để đèn ghi âm sáng
      setNhac("Chưa mở được micro — cho phép trình duyệt dùng micro rồi thử lại nhé");
    }
  };
  // không có / bị chặn micro ⇒ viết kể lại thay: việc CHỈ ghi âm (máy chủ nhận vì không gửi ghiAmDuoc) hoặc Ba Mẹ cho cả «Viết» (#1152);
  // việc nhiều cách không có «Viết» ⇒ không hiện (chữ không đủ cho cách nào) — con chọn cách khác ở nút đáy
  if (thayViet && viet) return <KeLai ten={ten} goiY="Viết vài câu kể lại cho Ba Mẹ nhé!" gui={viet} dangChay={dangChay} loi={loi} doi={doi} />;
  const mmss = (g: number) => `${String(Math.floor(g / 60)).padStart(2, "0")}:${String(g % 60).padStart(2, "0")}`;
  const day = trang === "ghi" ? <NutD chu={`Dừng · ${mmss(giay)}`} loai="phu" bam={() => rec.current?.stop()} />
    : trang === "xong" && bai ? <><NutD chu={`Gửi Ba Mẹ bản ghi ${mmss(giay)}`} ic="gui" bam={() => gui(bai.a, t.trim() || undefined)} dangChay={dangChay} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <NutD chu="Thu lại" loai="phu" nho style={{ flex: 1 }} bam={() => { setBai(null); setTrang("cho"); }} />
      </View></>
      : <><NutD chu="Bắt đầu ghi âm" ic="tin" bam={batDau} />{nhac && viet ? <NutD chu="Viết kể lại thay" loai="chu" bam={() => setThayViet(true)} /> : null}</>;
  return (
    <ManD lui={true} tieu={ten} day={<><LoiD loi={nhac ?? loi} />{day}{doi}</>}>
      <View style={{ alignItems: "center", gap: 10, paddingTop: 16 }}>
        <View style={{ width: 150, height: 150, borderRadius: 75, backgroundColor: trang === "ghi" ? D.xanhN : D.lom, borderWidth: trang === "ghi" ? 3 : 0,
          borderColor: trang === "ghi" ? D.kimDam : "transparent", alignItems: "center", justifyContent: "center", boxShadow: BONG_D.lom }}>
          <Text style={{ fontFamily: FD.den, fontSize: 38, color: D.chu, fontVariant: ["tabular-nums"] }}>{mmss(giay)}</Text>
        </View>
        <ChuD kieu="rat" co={15} mau={D.chu2} giua>{trang === "ghi" ? "Grow đang nghe… nói xong bấm Dừng nhé!" : trang === "xong" ? "Nghe lại rồi gửi Ba Mẹ nhé!" : "Kể lại hoặc đọc to cho Ba Mẹ nghe"}</ChuD>
      </View>
      {trang === "xong" && bai ? (
        <View style={{ gap: 10 }}>
          {Platform.OS === "web" ? React.createElement("audio", { src: bai.url, controls: true, style: { width: "100%" }, "aria-label": "Nghe lại" }) : null}
          <OChu nhan="Viết thêm (không bắt buộc)" gia={t} doi={setT} dong={2} />
        </View>
      ) : null}
    </ManD>
  );
}

/** Ô chữ (kem lõm, chữ Be Vietnam Pro). */
function OChu({ nhan, gia, doi, dong = 4 }: { nhan: string; gia: string; doi: (t: string) => void; dong?: number }) {
  return (
    <TheD mong lom>
      <ChuD kieu="rat" co={13} mau={D.chu2}>{nhan}</ChuD>
      <TextInput value={gia} onChangeText={doi} multiline maxLength={400} accessibilityLabel={nhan} placeholder="Con gõ ở đây…" placeholderTextColor={D.chu3}
        style={{ minHeight: dong * 24, fontFamily: FD.dam, fontSize: 16, color: D.chu, textAlignVertical: "top", padding: 0 }} />
    </TheD>
  );
}

/** #1152: Ba Mẹ cho «Bấm Xong» cùng các cách khác ⇒ con chọn «Xong» là nộp, không cần bằng chứng. */
function BamXong({ ten, gui, dangChay, loi, diem, doi }: { ten: string; gui: () => void; dangChay: boolean; loi: string | null; diem?: number; doi: ReactNode }) {
  return (
    <ManD lui={true} tieu={ten} day={<><LoiD loi={loi} /><NutD chu="Xong · gửi Ba Mẹ" ic="tick" bam={gui} dangChay={dangChay} />{doi}</>}>
      <ChuD kieu="den" co={17}>{ten}</ChuD>
      <ChuD co={15} mau={D.chu2}>Làm xong rồi thì bấm «Xong» là được, không cần ảnh!</ChuD>
      {diem ? <View style={{ alignSelf: "center" }}><SaoD chu={`+${diem} sao khi Ba Mẹ duyệt`} /></View> : null}
    </ManD>
  );
}

function KeLai({ ten, gui, dangChay, loi, goiY, diem, doi }: { ten: string; gui: (t: string) => void; dangChay: boolean; loi: string | null; goiY?: string; diem?: number; doi: ReactNode }) {
  const [t, setT] = useState("");
  const [nhac, setNhac] = useState<string | null>(null);
  const soCau = t.split(/[.!?…]+/).filter((x) => x.trim().length > 2).length;
  return (
    <ManD lui={true} tieu="Viết cho Ba Mẹ" day={<><LoiD loi={nhac ?? loi} />
      <NutD chu="Gửi Ba Mẹ" ic="gui" bam={() => (t.trim().length < 3 ? setNhac("Viết vài câu kể lại rồi gửi nhé") : (setNhac(null), gui(t)))} dangChay={dangChay} />{doi}</>}>
      <ChuD kieu="den" co={17}>{ten}</ChuD>
      <ChuD co={15} mau={D.chu2}>{goiY ?? "Kể lại 2 câu về việc con đã làm"}</ChuD>
      <OChu nhan="Con đã làm gì?" gia={t} doi={setT} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <ChuD kieu="rat" co={13.5} mau={soCau >= 2 ? D.xanhD : D.chu3}>{soCau >= 2 ? `${soCau} câu · đủ rồi` : `${soCau} câu`}</ChuD>
        {diem ? <SaoD chu={`+${diem} sao khi Ba Mẹ duyệt`} /> : null}
      </View>
    </ManD>
  );
}

/** Dòng nhắc an toàn (khiên + chữ): khung chụp, «Xem lại ảnh», nộp lại. `toi` = chữ kem trên nền navy. */
function NhacAnToan({ toi }: { toi?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <IconNet ten="khien" co={15} mau={toi ? D.demChu2 : D.chu2} />
      <ChuD kieu="rat" co={13} mau={toi ? D.demChu2 : D.chu2} style={{ flexShrink: 1 }}>{NHAC_AN_TOAN}</ChuD>
    </View>
  );
}

const uriAnh = (a: AnhNop) => `data:${a.mime};base64,${a.base64}`;

/** Khung chụp + «Xem lại ảnh» (#1158). Chụp đủ `can` ảnh (việc trước/sau: 2) ⇒ sang «Xem lại ảnh»; chỉ «Gửi Ba Mẹ» mới gửi (tối đa 3 ảnh). */
function Camera({ ten, can, phu, ma, gui, dangChay, loi, xoaLoi, doi }: { ten: string | null; can: number; phu: string; ma: string; gui: (ds: AnhNop[]) => void;
  dangChay: boolean; loi: string | null; xoaLoi: () => void; doi: ReactNode }) {
  const web = Platform.OS === "web";
  const [quyen, xinQuyen] = useCameraPermissions();
  const cam = useRef<CameraView>(null);
  const oTep = useRef<HTMLInputElement | null>(null);
  const [gio, setGio] = useState(() => gioCua(new Date().toISOString()));
  const [loiAnh, setLoiAnh] = useState<string | null>(null);
  const [anh, setAnh] = useState<AnhNop[]>([]);
  const [xem, setXem] = useState(false);
  const [dangXem, setDangXem] = useState(0);
  // ô vừa bỏ (✕ / «Chụp lại» ảnh 1 của việc trước/sau): ảnh chụp kế lấp lại đúng ô đó để giữ thứ tự trước → sau
  const [oTrong, setOTrong] = useState<number | null>(null);
  const dangChupRef = useRef(false);
  // ảnh mới chụp: thêm vào hàng (≤ 3); đủ số ảnh cần ⇒ sang «Xem lại ảnh» với ảnh vừa chụp
  const nhan = (a: AnhNop) => {
    const o = oTrong != null && oTrong < anh.length ? oTrong : null;
    const moi = o != null ? [...anh.slice(0, o), a, ...anh.slice(o)] : themAnh(anh, a);
    setAnh(moi);
    setOTrong(null);
    if (duAnh(moi.length, can)) { setXem(true); setDangXem(o ?? moi.length - 1); }
  };
  const nhanRef = useRef(nhan);
  useEffect(() => { nhanRef.current = nhan; });
  useEffect(() => { const t = setInterval(() => setGio(gioCua(new Date().toISOString())), 15000); return () => clearInterval(t); }, []);
  // web: một ô chọn tệp ẩn, mở camera sau của máy (capture) — giữ trong trang để chụp lại nhiều lần
  useEffect(() => {
    if (!web) return;
    const i = document.createElement("input");
    i.type = "file";
    i.accept = "image/*";
    i.setAttribute("capture", "environment");
    i.id = "tre-anh";
    i.setAttribute("aria-label", "Chụp ảnh bằng chứng");
    i.style.cssText = "position:fixed;left:-9999px;width:1px;height:1px;opacity:0";
    i.onchange = async () => {
      const f = i.files?.[0];
      i.value = "";
      if (!f) return;
      try { nhanRef.current(await nenAnhWeb(f)); } catch { setLoiAnh("Ảnh chưa đọc được — chụp lại nhé"); }
    };
    document.body.appendChild(i);
    oTep.current = i;
    return () => { i.remove(); };
  }, [web]);
  const chup = async () => {
    xoaLoi();
    setLoiAnh(null);
    if (anh.length >= ANH_TOI_DA_LUOT) { setXem(true); return; }
    if (web) { oTep.current?.click(); return; }
    if (!quyen?.granted) { await xinQuyen(); return; }
    if (dangChupRef.current) return;   // bấm nút chụp hai lần liền: chỉ một lượt chụp, không mất ảnh
    dangChupRef.current = true;
    try {
      const a = await cam.current?.takePictureAsync({ quality: 0.3, base64: true, shutterSound: false });
      if (!a?.base64) throw new Error("anh");
      nhanRef.current({ mime: "image/jpeg", base64: a.base64 });   // bản `nhan` mới nhất (hàng ảnh có thể đã đổi trong lúc chụp)
    } catch (e) {
      setLoiAnh(cauLoi(e));
    } finally {
      dangChupRef.current = false;
    }
  };
  // bỏ ảnh i (✕ / «Chụp lại»): không gửi gì; còn thiếu ảnh hoặc «Chụp lại» ⇒ về khung chụp, ảnh mới lấp đúng ô vừa bỏ
  const bo = (i: number, chupLai = false) => {
    xoaLoi();
    const con = boAnh(anh, i);
    setAnh(con);
    setDangXem(Math.max(0, con.length - 1));
    if (chupLai || !con.length || !duAnh(con.length, can)) { setXem(false); setOTrong(i < con.length ? i : null); }
  };
  const huy = () => (router.canGoBack() ? router.back() : router.replace("/tre/nhiem-vu"));
  const loiHien = loiAnh ?? loi;
  const nutX = (
    <Pressable onPress={huy} accessibilityRole="button" accessibilityLabel="Huỷ" hitSlop={8}
      style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: D.demThe, alignItems: "center", justifyContent: "center" }}>
      <IconNet ten="x" co={20} mau={D.demChu} />
    </Pressable>
  );

  if (xem && anh.length) {
    const hien = anh[Math.min(dangXem, anh.length - 1)];
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: D.dem }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingHorizontal: 16, paddingTop: 8 }}>
          {nutX}
          <View style={{ flex: 1, alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6, backgroundColor: D.demThe, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8, maxWidth: "100%" }}>
              <IconNet ten="camera" co={16} mau={D.demChu} />
              <Text style={{ fontFamily: FD.rat, fontSize: 15, color: D.demChu, flexShrink: 1, minWidth: 0 }}>{ten ? `Xem lại ảnh · ${ten}` : "Xem lại ảnh"}</Text>
            </View>
          </View>
          <View style={{ width: 48 }} />
        </View>
        <View style={{ flex: 1, margin: 16, borderRadius: 28, overflow: "hidden", backgroundColor: D.demThe }}>
          <Image source={{ uri: uriAnh(hien) }} resizeMode="contain" accessibilityLabel="Ảnh vừa chụp" style={{ flex: 1, width: "100%" }} />
          <View style={{ position: "absolute", left: 12, bottom: 12, backgroundColor: D.dem, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 }}>
            <Text style={{ fontFamily: FD.rat, fontSize: 13, color: D.demChu }}>{anh.length > 1 ? `Ảnh ${Math.min(dangXem, anh.length - 1) + 1}/${anh.length}` : "Ảnh vừa chụp"}</Text>
          </View>
        </View>
        {anh.length > 1 || can > 1 ? (
          <ScrollView horizontal contentContainerStyle={{ gap: 12, paddingHorizontal: 16, paddingTop: 6 }} style={{ flexGrow: 0 }}>
            {anh.map((a, i) => (
              <View key={i} style={{ width: 72, height: 72 }}>
                <Pressable onPress={() => setDangXem(i)} accessibilityRole="button" accessibilityLabel={`Xem ảnh ${i + 1}`}
                  style={{ width: 72, height: 72, borderRadius: 16, overflow: "hidden", borderWidth: 2, borderColor: i === dangXem ? D.sao : "transparent" }}>
                  <Image source={{ uri: uriAnh(a) }} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
                </Pressable>
                <Pressable onPress={() => bo(i)} accessibilityRole="button" accessibilityLabel={`Bỏ ảnh ${i + 1}`} hitSlop={8}
                  style={{ position: "absolute", top: 4, right: 4, width: 28, height: 28, borderRadius: 14, backgroundColor: D.dem, borderWidth: 2, borderColor: D.demChu,
                    alignItems: "center", justifyContent: "center" }}>
                  <IconNet ten="x" co={14} mau={D.demChu} />
                </Pressable>
              </View>
            ))}
            {anh.length < ANH_TOI_DA_LUOT ? (
              <Pressable onPress={() => { xoaLoi(); setXem(false); }} accessibilityRole="button" accessibilityLabel="Chụp thêm ảnh"
                style={{ width: 72, height: 72, borderRadius: 16, borderWidth: 2, borderStyle: "dashed", borderColor: D.demChu2, alignItems: "center", justifyContent: "center" }}>
                <Text style={{ fontFamily: FD.rat, fontSize: 26, color: D.demChu }}>+</Text>
              </Pressable>
            ) : null}
          </ScrollView>
        ) : null}
        <View style={{ paddingHorizontal: 16, paddingTop: 14, paddingBottom: 12, gap: 10 }}>
          <ChuD kieu="den" co={18} mau={D.demChu} giua>Ảnh rõ chưa con?</ChuD>
          <View style={{ alignSelf: "center" }}><NhacAnToan toi /></View>
          {!duAnh(anh.length, can) ? <ChuD kieu="rat" co={14} mau={D.demChu} giua>{`Việc này cần ${can} ảnh — bấm ô «+» chụp thêm nhé`}</ChuD> : null}
          <LoiD loi={loi} />
          <View style={{ flexDirection: "row", gap: 10 }}>
            <NutD chu="Chụp lại" ic="camera" loai="phu" du style={{ flex: 1 }} tat={dangChay} bam={() => bo(Math.min(dangXem, anh.length - 1), true)} />
            {/* chưa đủ ảnh (xem lại từ «Ảnh 2/2», hoặc dữ liệu việc trước/sau tải xong sau khi đã chụp 1 ảnh) ⇒ chưa gửi được, chụp thêm bằng «+» */}
            <NutD chu="Gửi Ba Mẹ" ic="gui" du style={{ flex: 1 }} dangChay={dangChay} tat={!duAnh(anh.length, can)} bam={() => { xoaLoi(); gui(anh); }} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: D.dem }}>
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: D.demThe, overflow: "hidden" }}>
        {!web && quyen?.granted ? <CameraView ref={cam} facing="back" style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0 }} /> : null}
        <View pointerEvents="none" style={{ width: "78%", maxWidth: 420, aspectRatio: 1, borderWidth: 3, borderColor: D.sao, borderRadius: 28 }} />
        <View style={{ position: "absolute", left: 16, bottom: 16, backgroundColor: D.dem, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 10 }}>
          <Text style={{ fontFamily: FD.rat, fontSize: 13, color: D.demChu }}>{`${gio} · ${ma.slice(0, 8).toUpperCase()}`}</Text>
        </View>
        <View style={{ position: "absolute", left: 12, right: 12, top: 16, backgroundColor: D.the, borderRadius: 22, paddingVertical: 12, paddingHorizontal: 14, gap: 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><IconNet ten="camera" co={18} mau={D.chu} />
            <ChuD kieu="den" co={16} style={{ flexShrink: 1, minWidth: 0 }}>{ten ? tieuKhungChup(oTrong ?? anh.length, can, ten) : `${tieuKhungChup(oTrong ?? anh.length, can)} · việc đã làm`}</ChuD></View>
          <ChuD co={13.5} mau={D.chu2}>{!web && !quyen?.granted ? "Cho AiiGrow dùng camera để chụp nhé" : phu}</ChuD>
          <View style={{ paddingTop: 4 }}><NhacAnToan /></View>
        </View>
        {loiHien ? <View style={{ position: "absolute", left: 12, right: 12, bottom: 56 }}><LoiD loi={loiHien} /></View> : null}
      </View>
      <View style={{ height: 130, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 56 }}>
        <Pressable onPress={huy} accessibilityRole="button" hitSlop={8}
          style={{ minWidth: 48, minHeight: 48, alignItems: "center", justifyContent: "center" }}>
          <Text style={{ fontFamily: FD.rat, fontSize: 16, color: D.demChu }}>Huỷ</Text>
        </Pressable>
        <Pressable onPress={chup} disabled={dangChay} accessibilityRole="button" accessibilityLabel={web || quyen?.granted ? "Chụp ảnh" : "Cho phép dùng camera"}
          style={{ width: 84, height: 84, borderRadius: 42, borderWidth: 5, borderColor: D.sao, alignItems: "center", justifyContent: "center" }}>
          {dangChay ? <ActivityIndicator color={D.sao} /> : <View style={{ width: 64, height: 64, borderRadius: 32, backgroundColor: D.sao, backgroundImage: MEN_D.kim }} />}
        </Pressable>
        {anh.length ? (
          // ảnh đã chụp (việc 2 ảnh, đang ở «Ảnh 2/2»): bấm để xem lại / bỏ
          <Pressable onPress={() => { setDangXem(anh.length - 1); setXem(true); }} accessibilityRole="button" accessibilityLabel={`Xem lại ${anh.length} ảnh đã chụp`}
            style={{ width: 56, height: 56, borderRadius: 16, overflow: "hidden", borderWidth: 2, borderColor: D.sao }}>
            <Image source={{ uri: uriAnh(anh[anh.length - 1]) }} resizeMode="cover" style={{ width: "100%", height: "100%" }} />
          </Pressable>
        ) : <View style={{ width: 48 }} />}
      </View>
      {doi ? <View style={{ paddingHorizontal: 16, paddingBottom: 12 }}>{doi}</View> : null}
    </SafeAreaView>
  );
}
