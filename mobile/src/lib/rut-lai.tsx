// #928: «Về lại nhà cũ» — trong 7 ngày sau khi nhận lời mời bằng «Mang các bé theo» / «Bỏ nhà cũ», thẻ ở đầu Cả nhà cho rút lại
// (GET / POST moi/rut-lai): người lớn về nhà cũ với các bé, máy, dữ liệu như trước. Hết hạn / không có ⇒ không hiện gì.
// #966: Hôm nay có MỘT dòng nhắc (NhacRutLai) dẫn tới thẻ đó ở tab Cả nhà — cùng nguồn GET moi/rut-lai.
import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { bm } from "./api";
import { Pressable, View } from "react-native";
import { BangTruot, Bao, BaoLoi, Chu, IconNet, M, Nut, useLam, useTai } from "./ui";

type RutLai = { kieu: "mang_theo" | "bo"; tenNhaCu: string; soBe: number; soMay: number; hetLuc: string; conNgay: number };

export function TheRutLai({ lan = 0 }: { lan?: number }) {
  const { d, tai } = useTai(() => bm.goi<{ rutLai: RutLai | null }>("moi/rut-lai"));
  // màn cha kéo làm mới ⇒ tải lại thẻ, giữ dữ liệu cũ tới khi có mới (không nháy)
  const lan0 = useRef(lan);
  useEffect(() => { if (lan !== lan0.current) { lan0.current = lan; void tai(); } }, [lan, tai]);
  const [daVe, setDaVe] = useState(false);
  const { lam, loi, dangChay, setLoi } = useLam();
  const [hoi, setHoi] = useState(false);
  const r = d?.rutLai;
  if (!r || daVe) return null;
  const coBe = r.soBe > 0;
  const cau = r.kieu === "mang_theo"
    ? `Bạn vừa mang ${coBe ? `${r.soBe} bé, ` : ""}${r.soMay} máy từ «${r.tenNhaCu}» sang nhà này. Còn ${r.conNgay} ngày để về lại như trước.`
    : `Bạn vừa bỏ nhà «${r.tenNhaCu}». Còn ${r.conNgay} ngày để về lại; sau đó nhà cũ bị xoá hẳn.`;
  const ve = () => lam(async () => {
    await bm.goi("moi/rut-lai", {});
    setHoi(false);
    setDaVe(true);
    router.replace("/hom-nay");
  });
  const dong = () => { setHoi(false); setLoi(null); };
  return (
    <View style={{ marginBottom: 8 }}>
      <Bao loai="lam" ic="nha" tieu="Đổi ý? Về lại nhà cũ" loi={cau}>
        <View style={{ marginTop: 8 }}><Nut chu="Về lại nhà cũ" loai="vien" nho bam={() => setHoi(true)} /></View>
      </Bao>
      <BangTruot mo={hoi} dong={() => { if (!dangChay) dong(); }} tieu={`Về lại «${r.tenNhaCu}»?`}>
        <Chu kieu="dam" co={14.5} mau={M.chu2}>{r.kieu === "mang_theo"
          ? `Bạn rời nhà này và về «${r.tenNhaCu}» cùng ${coBe ? `${r.soBe} bé, ` : ""}${r.soMay} máy. Người trong nhà này không còn thấy ${coBe ? "các bé" : "máy đó"} nữa.`
          : `Bạn rời nhà này và về «${r.tenNhaCu}», các bé và dữ liệu như trước.`}</Chu>
        <BaoLoi loi={loi} />
        <Nut chu="Về lại nhà cũ" rong dangChay={dangChay} bam={ve} />
        <Nut chu="Ở lại nhà này" loai="vien" rong tat={dangChay} bam={dong} />
      </BangTruot>
    </View>
  );
}

/** #966: dòng nhắc ở Hôm nay — còn hạn rút lại ⇒ «Còn N ngày để về lại «<nhà cũ>» · Về lại nhà cũ ›» → tab Cả nhà (thẻ «Đổi ý? Về lại nhà cũ»).
 *  `lan` đổi (màn cha tải lại) ⇒ tải lại; hết hạn / không có / lỗi ⇒ không hiện gì. */
export function NhacRutLai({ lan }: { lan?: unknown }) {
  const { d, tai } = useTai(() => bm.goi<{ rutLai: RutLai | null }>("moi/rut-lai").catch(() => ({ rutLai: null })));
  const lan0 = useRef(lan);
  useEffect(() => { if (lan !== lan0.current) { lan0.current = lan; void tai(); } }, [lan, tai]);
  const r = d?.rutLai;
  if (!r) return null;
  const cau = `Còn ${r.conNgay} ngày để về lại «${r.tenNhaCu}»`;
  return (
    <Pressable onPress={() => router.push("/cai-dat" as never)} accessibilityRole="button" accessibilityLabel={`${cau}. Về lại nhà cũ`}
      style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingVertical: 8, paddingHorizontal: 14, marginBottom: 12,
        borderRadius: 16, backgroundColor: M.chonSoft }}>
      <IconNet ten="nha" co={18} mau={M.chinhInk} />
      <Chu kieu="dam" co={13.5} mau={M.chu2} style={{ flex: 1, minWidth: 0 }}>{cau}</Chu>
      <Chu kieu="rat" co={13.5} mau={M.chinhInk} style={{ flexShrink: 0 }}>{"Về lại nhà cũ\u00A0›"}</Chu>
    </Pressable>
  );
}
