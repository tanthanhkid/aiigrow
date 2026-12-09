// «Được duyệt» bản «Dịu» (con-dt-ngay 12 cdt-duoc-duyet): «+10 sao» to, «Giỏi quá! Ba Mẹ duyệt <việc> rồi!», sao cũ → sao mới, lời Ba Mẹ
// trong thẻ, «Về Hôm nay»; Con gửi lại một biểu cảm (phản hồi lời khen — #1078: icon nét IconNet + chữ, gửi Ba Mẹ câu chữ thay emoji). Hiện một lần mỗi lượt. 15/11 (#263): đang nợ ⇒ «−20 → −10 sao»,
// «Trả nợ 10 sao · còn nợ Ba Mẹ 10 sao», «Làm thêm việc trả nợ» (sao nhiệm vụ trả nợ trước); bỏ «Đổi 10 sao lấy 10 phút».
import { useEffect, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { ghiDaXem, kid, taiSao, type LuotTre, type NhaTreSao, type ToiTre } from "@/lib/api-tre";
import { soSao, soVN, traNoKhiDuyet, traNoTuSo } from "@/lib/con-diu";
import { NO } from "@/lib/man-con";
import { BONG_D, D, FD } from "@/lib/diu";
import { Icon, IconNet, Rob, type TenIcon } from "@/lib/ui";
import { ChoD, ChuD, ManD, NutD, TheD, TieuD } from "@/lib/ui-diu";
import { gioCua, useTaiTre } from "@/lib/ui-tre";

/** Biểu cảm gửi Ba Mẹ: icon nét + nhãn ngắn; `gui` là câu Ba Mẹ nhận (thông báo «Con nhắn lại», màn Tin nhắn). */
const BIEU_CAM: { ic: TenIcon; chu: string; gui: string }[] = [
  { ic: "tim", chu: "Thương", gui: "Con thương Ba Mẹ" },
  { ic: "cuoi", chu: "Vui quá", gui: "Con vui quá" },
  { ic: "tia", chu: "Cố lên", gui: "Con sẽ cố gắng tiếp" },
];

export default function DuocDuyet() {
  const { luot } = useLocalSearchParams<{ luot: string }>();
  const { d, loi, matMang, tai } = useTaiTre(`duyet-${luot}`, async () => {
    const [nha, ls, toi, s] = await Promise.all([kid.goi<NhaTreSao>("nha"), kid.goi<{ ds: LuotTre[] }>("luot"), kid.goi<ToiTre>("toi"), taiSao().catch(() => null)]);
    const l = ls.ds.find((x) => x.id === luot) ?? null;
    const khen = l?.loi_khen ? toi.loiKhen.find((x) => x.noi_dung === l.loi_khen) ?? null : null;
    return { nha, l, khen, s };
  });
  const [chon, setChon] = useState<string | null>(null);
  useEffect(() => { ghiDaXem(luot); }, [luot]);
  if (!d) return <ManD><ChoD loi={loi} matMang={matMang} tai={tai} /></ManD>;
  const diem = d.l?.diem ?? 0;
  const sao = d.s?.sao ?? d.nha.sao ?? d.nha.soDu;
  // #810: `sao` = sao khả dụng (không âm) ⇒ phần trả nợ lấy từ sổ (dòng «tra_no» mới nhất ngay sau lượt duyệt), nợ còn lại từ máy chủ (`no`)
  const tn = d.s ? traNoTuSo(sao, diem, d.s.no, d.s.lichSu) : traNoKhiDuyet(sao, diem);
  const coNo = tn.traNo > 0 || tn.conNo > 0;
  const ve = async (den: string) => {
    if (chon && d.khen) await kid.goi(`loi-khen/${d.khen.id}/phan-hoi`, { phanHoi: chon }).catch(() => {});
    router.replace(den as never);
  };
  return (
    <ManD giua day={<>
      {tn.conNo > 0 ? <NutD chu="Làm thêm việc trả nợ" ic="sao" bam={() => ve("/tre/nhiem-vu")} /> : null}
      <NutD chu="Về Hôm nay" loai={tn.conNo > 0 ? "chu" : "chinh"} bam={() => ve("/tre/nha")} />
    </>}>
      <View style={{ alignItems: "center", gap: 6 }}>
        <Rob ten="xong" co={150} />
        <Text style={{ fontFamily: FD.den, fontSize: 44, color: D.saoInk }}>{`+${diem} sao`}</Text>
        <TieuD chu={`Giỏi quá! Ba Mẹ duyệt ${d.l?.ten ?? "nhiệm vụ"} rồi!`} nho giua />
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 4 }}>
          <ChuD kieu="den" co={20} mau={coNo ? NO.chu : D.chu3} so>{soVN(tn.truoc)}</ChuD>
          <Icon ten="mui_ten" co={18} mau={D.chu3} />
          <ChuD kieu="den" co={22} mau={sao < 0 ? NO.chu : D.saoInk} so>{soSao(sao)}</ChuD>
        </View>
        {tn.traNo > 0 ? <ChuD kieu="rat" co={14} mau={NO.chu} giua>{`Trả nợ ${soVN(tn.traNo)} sao · ${tn.conNo > 0 ? `còn nợ Ba Mẹ ${soVN(tn.conNo)} sao` : "hết nợ rồi!"}`}</ChuD> : null}
      </View>
      {d.l?.loi_khen ? (
        <TheD>
          <ChuD kieu="rat" co={13.5} mau={D.chu2}>{d.khen ? `Ba Mẹ · ${gioCua(d.khen.created_at)}` : "Ba Mẹ nhắn"}</ChuD>
          <ChuD kieu="rat" co={17}>{`«${d.l.loi_khen}»`}</ChuD>
          {d.khen && !d.khen.phan_hoi ? (
            <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Gửi biểu cảm cho Ba Mẹ">
              {BIEU_CAM.map(({ ic, chu, gui }) => {
                const c = gui === chon;
                return (
                  <Pressable key={gui} onPress={() => setChon(c ? null : gui)} accessibilityRole="radio" accessibilityLabel={`${chu}, gửi «${gui}»`} accessibilityState={{ checked: c }} aria-checked={c}
                    style={{ flex: 1, minHeight: 60, paddingVertical: 8, paddingHorizontal: 6, gap: 4, borderRadius: 18, borderWidth: 2, alignItems: "center", justifyContent: "center",
                      borderColor: c ? D.vangVien : "transparent", backgroundColor: c ? D.xanhN : D.the, boxShadow: c ? BONG_D.lom : BONG_D.phim }}>
                    <IconNet ten={ic} co={24} mau={c ? D.xanhD : D.chu} />
                    <ChuD kieu="den" co={13} mau={c ? D.xanhD : D.chu} dong={1}>{chu}</ChuD>
                  </Pressable>
                );
              })}
            </View>
          ) : null}
        </TheD>
      ) : null}
    </ManD>
  );
}
