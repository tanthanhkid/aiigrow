// Màn gửi bài của Con cho một lượt làm: «Khoe Ba Mẹ» bằng hình (#1460), ghi âm, viết kể lại hoặc bấm «Xong».
// #1460 (đổi FR-03.02 cũ «chỉ chụp trong app, không chọn từ thư viện»): Con CHỤP hoặc CHỌN TỪ THƯ VIỆN, trộn được, 1–3 hình (việc trước/sau: đủ 2);
// màn hình ở lib/gui-hinh.tsx. Hình đã gửi lần trước vẫn bị máy chủ gắn cờ nghi_trung cho Ba Mẹ. Mất mạng ⇒ bài xếp hàng chờ trên máy.
// Nhiệm vụ «kể lại» (văn bản): ô viết vài câu. 05/11 «ghi âm»: web ghi bằng micro của trình duyệt (MediaRecorder, ≤ 90 giây,
// gửi `ghiAm {mime: audio/*, base64}`); app native chưa có thư viện ghi âm ⇒ viết vài câu kể lại (máy chủ nhận, Ba Mẹ vẫn duyệt).
// #1152: nút chọn cách chỉ hiện các cách Ba Mẹ đã tick (`bang_chung_ds`), thêm «Xong» nếu Ba Mẹ cho; chỉ một cách ⇒ không hiện nút chọn.
// Gửi kèm `cach` để máy chủ kiểm cách nộp nằm trong các cách đã tick. #1159: việc cũ loại video ⇒ màn gửi hình.
// #1465: `?kh=<kế hoạch>&viec=<việc>` = bài của một việc trong «Kế hoạch» (GuiKeHoach): cùng các màn, chỉ cách con đã chọn khi lập, xong thì về kế hoạch.
import React, { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Platform, Pressable, Text, TextInput, View } from "react-native";
import { LoiApi, NHOM_NV } from "@/lib/api";
import { kid, nopBai, type AnhNop, type NvTreSao } from "@/lib/api-tre";
import { soAnhCan } from "@/lib/anh-bang-chung";
import { BONG_D, D, FD, MEN_D } from "@/lib/diu";
import { GuiHinh, LoiBaMeD, useBaiHinh } from "@/lib/gui-hinh";
import { maLoi } from "@/lib/ke-hoach-con";
import { useQuaMoc } from "@/lib/ke-hoach-lam";
import { taiKeHoach, useVeLai } from "@/lib/ke-hoach-ui";
import { icHinhViec } from "@/lib/kho-hinh";
import { taoKhoaGui } from "@/lib/khoe-ba-me";
import { baoSauGui, CAU_BAI, viecThanhNv, type BaoBai } from "@/lib/lam-ke-hoach";
import { useLam } from "@/lib/ui";
import { CamXuc, ChoD, ChuD, LoiD, ManD, NutD, SaoD, TheD } from "@/lib/ui-diu";
import { cachNop, useTaiTre } from "@/lib/ui-tre";

type Bai = Parameters<typeof nopBai>[1];
type PropsGui = {
  /** null = chưa tải được việc */ d: NvTreSao | null; loiTai: string | null; matMang: boolean; tai: () => void; lui: () => void;
  /** nộp bài rồi chuyển màn; ném lỗi ⇒ hiện dưới nút, con bấm lại được */ nop: (b: Bai) => Promise<void>;
  /** việc của kế hoạch: đúng một cách đã chọn khi lập, thu tiếng phải có bản ghi thật (máy chủ không nhận viết thay) */ keHoach?: boolean;
  lam: ReturnType<typeof useLam>;
};

export default function Chup() {
  const { luot, nv, kh, viec } = useLocalSearchParams<{ luot: string; nv?: string; kh?: string; viec?: string }>();
  return kh ? <GuiKeHoach luot={luot} id={kh} viec={viec ?? ""} /> : <GuiNhiemVu luot={luot} nv={nv} />;
}

function GuiNhiemVu({ luot, nv }: { luot: string; nv?: string }) {
  const { d, loi: loiTai, matMang, tai } = useTaiTre(`nv-${nv}`, async () => {
    const x = (await kid.goi<{ ds: NvTreSao[] }>("nhiem-vu?tuCham=1")).ds.find((n) => n.id === nv);
    if (!x) throw new LoiApi("khong_thay", "Nhiệm vụ này không còn nữa — chọn việc khác nhé.", 404);
    return x;
  });
  const lam = useLam();
  const nop = async (b: Bai) => {
    const r = await nopBai(luot, b);
    const q = new URLSearchParams({ diem: String(d?.sao ?? d?.diem ?? ""), ten: d?.ten ?? "", ...(r.daXepHang ? { xep: r.ben ? "1" : "ram" } : {}), ...(b.anh?.length ? { anh: "1" } : {}) }).toString();
    router.replace(r.trang_thai === "duoc_duyet" ? `/tre/duoc-duyet/${luot}` : `/tre/cho-duyet?${q}`);
  };
  return <ManGui d={d} loiTai={loiTai} matMang={matMang} tai={tai} nop={nop} lam={lam} lui={() => (router.canGoBack() ? router.back() : router.replace("/tre/nhiem-vu"))} />;
}

/** #1465: bài của một việc trong kế hoạch. Gửi xong, xếp hàng chờ mạng hay không gửi được nữa đều về đúng kế hoạch đó. */
function GuiKeHoach({ luot, id, viec }: { luot: string; id: string; viec: string }) {
  const { d: kh, loi: loiTai, matMang, tai } = useTaiTre(`kh-${id}`, () => taiKeHoach(id));
  useVeLai(tai);
  useQuaMoc(useMemo(() => (kh ? [kh] : null), [kh]), tai);       // đang mở màn mà hết hạn ⇒ báo ngay, không đợi con bấm gửi
  const lam = useLam();
  const ve = (bao?: BaoBai) => router.dismissTo(`/tre/ke-hoach/${id}${bao ? `?bao=${bao}` : ""}` as never);
  const v = kh?.viec.find((x) => x.id === viec) ?? null;
  if (kh && (!v?.taskId || kh.trangThai !== "dang_lam") && !lam.dangChay) {
    return (
      <ManD lui={() => ve()} tieu="Khoe Ba Mẹ" day={<NutD chu="Xem kế hoạch" bam={() => ve()} />}>
        <CamXuc lv="nghi" co={130} tieu={kh.trangThai === "het_han" ? "Kế hoạch hết hạn rồi" : "Chưa gửi được"}
          phu={CAU_BAI[kh.trangThai === "het_han" ? "qua_han" : v?.taskId ? "chua_toi_ngay" : "khong_thay"]} />
      </ManD>
    );
  }
  const nop = async (b: Bai) => {
    try {
      const r = await nopBai(luot, { ...b, keHoach: { id, viec, ten: v?.ten ?? "" } });
      ve(!r.daXepHang ? "da_gui_bai" : r.ben ? "cho_mang" : "cho_ram");
    } catch (e) {
      const bao = baoSauGui(maLoi(e));
      if (!bao) throw e;
      ve(bao);
    }
  };
  return <ManGui keHoach d={v ? viecThanhNv(v, luot) : null} loiTai={loiTai} matMang={matMang} tai={tai} nop={nop} lam={lam} lui={() => (router.canGoBack() ? router.back() : ve())} />;
}

function ManGui({ d, loiTai, matMang, tai, lui, nop, keHoach, lam: { dangChay, loi, lam, setLoi } }: PropsGui) {
  const [chon, setChon] = useState<Cach | null>(null);
  const bai = useBaiHinh();
  const [khoaGui] = useState(() => taoKhoaGui());
  const ds = d ? cachNop(d) : ["anh"];
  // chưa tải được việc (mất mạng, chưa có bản lưu) ⇒ cho đủ Ghi âm · Ảnh · Viết như trước #1152 (không gửi `cach`, máy chủ kiểm theo bằng chứng)
  const duoc0 = d ? THU_TU.filter((c) => ds.includes(CACH_MAY[c])) : THU_TU.filter((c) => c !== "xong");
  // máy chưa ghi âm được (app native) mà Ba Mẹ còn cho cách khác ⇒ không hiện «Ghi âm» (máy chủ đòi bản ghi thật khi việc có nhiều cách)
  const duoc = duoc0.length > 1 && !coGhiAm() ? duoc0.filter((c) => c !== "ghi") : duoc0;
  const macDinh: Cach = duoc.find((c) => CACH_MAY[c] === ds[0]) ?? duoc[0] ?? "anh";
  const cach = chon && duoc.includes(chon) ? chon : macDinh;
  // `cachGui`: null = không gửi cách (máy chủ nhận theo bằng chứng); mặc định = cách đang chọn
  // `khoaGui`: bấm gửi hai lần liền chỉ một bài (nút tắt theo state thì chậm một nhịp vẽ)
  // chưa tải được việc (mất mạng, không có bản lưu) ⇒ không gửi cách: máy chủ nhận theo bằng chứng, không 409 làm hàng chờ bỏ bài
  const gui = (anh: AnhNop[], ghiChu?: string, ghiAm?: AnhNop, cachGui?: string | null) => khoaGui(() => lam(() =>
    nop({ anh, ghiChu, ghiAm, ...(d && cachGui !== null ? { cach: cachGui ?? CACH_MAY[cach] } : {}) })));
  const diem = d?.sao ?? d?.diem;
  const doi = duoc.length > 1 ? <ChonCach ds={duoc} cach={cach} doi={(c) => { setLoi(null); setChon(c); }} /> : null;
  // lần tải đầu chưa về ⇒ chờ (không hiện nhầm màn gửi hình cho việc ghi âm / viết); tải lỗi / mất mạng ⇒ vẫn cho gửi như dưới.
  // Việc của kế hoạch chỉ có một cách: chưa biết cách nào thì không đoán
  if (!d && (keHoach || (!loiTai && !matMang))) return <ManD lui={lui} tieu="Khoe Ba Mẹ"><ChoD loi={loiTai} matMang={matMang} tai={tai} /></ManD>;
  const loiNhan = d?.trang_thai_con === "can_bo_sung" ? d.loi_nhan?.trim() || d.ly_do?.trim() : null;
  const chung = { loiNhan, ten: d?.ten ?? "Nhiệm vụ", dangChay, loi, doi, lui };
  if (cach === "xong") return <BamXong {...chung} diem={diem} gui={() => gui([])} />;
  if (cach === "viet") return <KeLai {...chung} diem={diem} gui={(t) => gui([], t)} />;
  if (cach === "ghi") {
    if (coGhiAm()) return <GhiAm {...chung} gui={(a, t) => gui([], t, a)} viet={keHoach ? undefined : duoc0.length === 1 ? (t) => gui([], t) : duoc0.includes("viet") ? (t) => gui([], t, undefined, "van_ban") : undefined} />;
    if (keHoach) {
      return (
        <ManD lui={lui} tieu="Khoe Ba Mẹ" day={<><NutD chu="Nhắn Ba Mẹ" ic="tin" bam={() => router.push("/tre/tin")} /><NutD chu="Để sau" loai="chu" bam={lui} /></>}>
          <CamXuc lv="chi" co={130} tieu="Máy này chưa thu tiếng được" phu={`Việc «${chung.ten}» cần bài thu tiếng nên con chưa gửi được từ máy này. Con nhắn Ba Mẹ nhé.`} />
          <LoiBaMeD loi={loiNhan} />
        </ManD>
      );
    }
    return <KeLai {...chung} diem={diem} goiY="Máy này chưa ghi âm được — viết vài câu kể lại cho Ba Mẹ nhé!" gui={(t) => gui([], t)} />;
  }
  return <GuiHinh bai={bai} ten={d?.ten ?? null} moTa={d?.mo_ta} ic={d ? icHinhViec(d) ?? NHOM_NV[d.nhom]?.ic ?? NHOM_NV.khac.ic : undefined} sao={diem} can={soAnhCan(d)}
    loiNhan={loiNhan} gui={(hinh, ghiChu) => gui(hinh, ghiChu)} dangChay={dangChay} loi={loi} xoaLoi={() => setLoi(null)} lui={lui} doi={doi} />;
}

type Cach = "ghi" | "anh" | "viet" | "xong";
/** Thứ tự nút + tên cách ở máy chủ (tasks.bang_chung_ds). */
const THU_TU: Cach[] = ["ghi", "anh", "viet", "xong"];
const CACH_MAY: Record<Cach, string> = { ghi: "ghi_am", anh: "anh", viet: "van_ban", xong: "xong" };
const TEN_CACH: Record<Cach, string> = { ghi: "Ghi âm", anh: "Ảnh", viet: "Viết", xong: "Xong" };
/** Nút cách nộp ở đáy (Ghi âm · Ảnh · Viết · Xong — chỉ các cách Ba Mẹ cho): rãnh kem lõm, đang chọn = vàng kim chữ navy. */
function ChonCach({ ds: dsCach, cach, doi }: { ds: Cach[]; cach: Cach; doi: (c: Cach) => void }) {
  const ds = dsCach.map((c): [Cach, string] => [c, TEN_CACH[c]]);
  return (
    <View accessibilityRole="tablist" style={{ flexDirection: "row", gap: 6, padding: 5, borderRadius: 26, backgroundColor: D.lom, boxShadow: BONG_D.lom }}>
      {ds.map(([c, chu]) => {
        const d = c === cach;
        return (
          <Pressable key={c} onPress={() => doi(c)} accessibilityRole="tab" accessibilityState={{ selected: d }} accessibilityLabel={`Nộp bằng ${chu.toLowerCase()}`}
            style={{ flex: 1, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: d ? D.sao : "transparent",
              backgroundImage: d ? MEN_D.kim : undefined, boxShadow: d ? BONG_D.nut : undefined }}>
            <Text style={{ fontFamily: FD.rat, fontSize: 15, color: d ? D.chu : D.chu2 }}>{chu}</Text>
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
function GhiAm({ loiNhan, ten, gui, dangChay, loi, viet, doi, lui }: { loiNhan?: string | null; ten: string; gui: (a: AnhNop, ghiChu?: string) => void; dangChay: boolean; loi: string | null; viet?: (t: string) => void; doi: ReactNode; lui: () => void }) {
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
  if (thayViet && viet) return <KeLai loiNhan={loiNhan} ten={ten} goiY="Viết vài câu kể lại cho Ba Mẹ nhé!" gui={viet} dangChay={dangChay} loi={loi} doi={doi} lui={lui} />;
  const mmss = (g: number) => `${String(Math.floor(g / 60)).padStart(2, "0")}:${String(g % 60).padStart(2, "0")}`;
  const day = trang === "ghi" ? <NutD chu={`Dừng · ${mmss(giay)}`} loai="phu" bam={() => rec.current?.stop()} />
    : trang === "xong" && bai ? <><NutD chu={`Gửi Ba Mẹ bản ghi ${mmss(giay)}`} ic="gui" bam={() => gui(bai.a, t.trim() || undefined)} dangChay={dangChay} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <NutD chu="Thu lại" loai="phu" nho style={{ flex: 1 }} bam={() => { setBai(null); setTrang("cho"); }} />
      </View></>
      : <><NutD chu="Bắt đầu ghi âm" ic="tin" bam={batDau} />{nhac && viet ? <NutD chu="Viết kể lại thay" loai="chu" bam={() => setThayViet(true)} /> : null}</>;
  return (
    <ManD lui={lui} tieu={ten} day={<><LoiD loi={nhac ?? loi} />{day}{doi}</>}>
      <LoiBaMeD loi={loiNhan} />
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
function BamXong({ loiNhan, ten, gui, dangChay, loi, diem, doi, lui }: { loiNhan?: string | null; ten: string; gui: () => void; dangChay: boolean; loi: string | null; diem?: number; doi: ReactNode; lui: () => void }) {
  return (
    <ManD lui={lui} tieu={ten} day={<><LoiD loi={loi} /><NutD chu="Xong · gửi Ba Mẹ" ic="tick" bam={gui} dangChay={dangChay} />{doi}</>}>
      <ChuD kieu="den" co={17}>{ten}</ChuD>
      <ChuD co={15} mau={D.chu2}>Làm xong rồi thì bấm «Xong» là được, không cần ảnh!</ChuD>
      <LoiBaMeD loi={loiNhan} />
      {diem ? <View style={{ alignSelf: "center" }}><SaoD chu={`+${diem} sao khi Ba Mẹ duyệt`} /></View> : null}
    </ManD>
  );
}

function KeLai({ loiNhan, ten, gui, dangChay, loi, goiY, diem, doi, lui }: { loiNhan?: string | null; ten: string; gui: (t: string) => void; dangChay: boolean; loi: string | null; goiY?: string; diem?: number; doi: ReactNode; lui: () => void }) {
  const [t, setT] = useState("");
  const [nhac, setNhac] = useState<string | null>(null);
  const soCau = t.split(/[.!?…]+/).filter((x) => x.trim().length > 2).length;
  return (
    <ManD lui={lui} tieu="Viết cho Ba Mẹ" day={<><LoiD loi={nhac ?? loi} />
      <NutD chu="Gửi Ba Mẹ" ic="gui" bam={() => (t.trim().length < 3 ? setNhac("Viết vài câu kể lại rồi gửi nhé") : (setNhac(null), gui(t)))} dangChay={dangChay} />{doi}</>}>
      <ChuD kieu="den" co={17}>{ten}</ChuD>
      <ChuD co={15} mau={D.chu2}>{goiY ?? "Kể lại 2 câu về việc con đã làm"}</ChuD>
      <LoiBaMeD loi={loiNhan} />
      <OChu nhan="Con đã làm gì?" gia={t} doi={setT} />
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
        <ChuD kieu="rat" co={13.5} mau={soCau >= 2 ? D.xanhD : D.chu3}>{soCau >= 2 ? `${soCau} câu · đủ rồi` : `${soCau} câu`}</ChuD>
        {diem ? <SaoD chu={`+${diem} sao khi Ba Mẹ duyệt`} /> : null}
      </View>
    </ManD>
  );
}
