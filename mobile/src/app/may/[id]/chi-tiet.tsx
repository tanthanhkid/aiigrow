// them-1016dwpz «Máy cả nhà · chi tiết» (thiết kế chốt 15/11, #267): một máy chung nhiều bé — thẻ «<bé> đang dùng» (app · phút hôm nay trên máy
// này · sao còn = phút chơi, nút «Đổi người» — bảng them-jjrfg2hs: 3 bước đổi trên máy), «Sao của từng bé · luật đi theo bé» (số dư từng bé, nợ hiện riêng), «Khoá»:
// theo máy (POST may/:id/khoa — mọi bé, them-tmezw761). #1284: bỏ thẻ khoá theo bé «Khoá mọi máy của <bé>» — khoá theo bé ở Hôm nay.
// Dữ liệu: GET may/:id/con + GET tuan-thu (máy khác) + GET phien-dang (app đang mở). Mở từ thẻ sân của màn máy (bm2-may-m1).
import { docBoSo } from "@/lib/quy-doi-sao";
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, View } from "react-native";
import { bm, type PhienDang, type TuanThuMay } from "@/lib/api";
import { KHOI, HERO, KHOI_HERO } from "@/lib/clay";
import { quyenToi, tenGoi } from "@/lib/hang-ngay";
import { datKhoaMay } from "@/lib/khoa-may";
import {
  appTrenMay, AvtCon, BangKhoaTheoMay, cauDangDung, gioVao, HangTuDangXuat, nganTen as ngan, DauHaiDong, keDau, laMayChung, MucPhai, SaoNho, TheDs, type ConCuaMay, type ConMay,
} from "@/lib/may-nhieu-con";
import { cauKhoaMay, mayDangKhoa } from "@/lib/noi-1411";
import { BangTruot, BaoLoi, ChoTai, Chu, gioPhut, Icon3D, M, Man, Nut, useHoanTac, useLam, useTai } from "@/lib/ui";
import { chuPhut } from "@/lib/chu-phut";


/** Nợ của một bé: máy chủ gửi `no`; máy chủ cũ chỉ gửi sao âm ⇒ suy từ đó (#745). */
const noCua = (c: { sao: number; no?: number }) => c.no ?? (c.sao < 0 ? -c.sao : 0);

export default function MayChiTiet() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { d, loi, matMang, tai } = useTai(async () => {
    const [cm, tt, ph, quyen] = await Promise.all([bm.goi<ConMay>(`may/${id}/con`), bm.goi<{ ds: TuanThuMay[] }>("tuan-thu").catch(() => null),
      bm.goi<{ ds: PhienDang[] }>("phien-dang").catch(() => null), quyenToi()]);
    return { cm, may: tt?.ds ?? [], phien: ph?.ds ?? [], xem: quyen === "trong_giup" };
  });
  const [mo, setMo] = useState<"may" | "doi" | null>(null);
  const { bao, noi } = useHoanTac();
  const { lam, loi: loiLam, dangChay } = useLam();
  const lui = () => (router.canGoBack() ? router.back() : router.replace({ pathname: "/may/[id]", params: { id } }));
  if (!d) return <Man dau={<DauHaiDong tieu="Máy" lui={lui} />}><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const { cm } = d;
  const ten = ngan(cm.may.ten), tenNgan = ten.replace(/ của .*$/, "");
  const gan = cm.ds.filter((c) => c.gan);
  const dangDung = cm.dangDung ? gan.find((c) => c.id === cm.dangDung!.id) ?? null : null;
  const app = appTrenMay(d.phien, { ten: cm.may.ten, dangDung }, gan.length === 1 ? gan[0].id : null);
  const khac = d.may.filter((x) => x.id !== id).map((x) => ({ id: x.id, ten: ngan(x.ten), nen: x.nen, rieng: !laMayChung(x) }));
  const khoaMay = mayDangKhoa(cm.khoaMay);
  const xong = (chu: string, hoan: () => Promise<unknown>) => { bao(chu, () => { hoan().then(tai, tai); }); tai(); };
  const dongBe = (c: ConCuaMay, k: number) => {
    const no = noCua(c);
    // #810: phutHomNay = phút đã chơi trừ sao trên máy (cùng số Hôm nay); dùng máy mà không trừ sao (Mở hết, Không trừ sao) ⇒ phutDungHomNay
    const phu = c.phutHomNay ? `${chuPhut(c.phutHomNay)} trên máy này hôm nay` : c.phutDungHomNay ? "dùng máy này hôm nay · không trừ sao" : c.lanCuoi ? `dùng máy này lúc ${gioPhut(c.lanCuoi)}` : "chưa dùng máy này";
    return (
      <View key={c.id} style={[{ flexDirection: "row", alignItems: "flex-start", gap: 10, paddingVertical: 10, paddingRight: 4 }, keDau(k)]}>
        <View style={{ marginTop: 2 }}><AvtCon c={c} co={36} /></View>
        <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <Chu kieu="rat" dong={1} style={{ flex: 1 }}>{tenGoi(c.ten)}</Chu>
            <SaoNho n={c.sao} co={12.5} />
          </View>
          {no > 0 ? <Chu kieu="dam7" co={12} mau={M.canh} style={{ lineHeight: 16 }}>{`Đang nợ Ba Mẹ ${no} sao · sao nhiệm vụ trả nợ trước`}</Chu> : null}
          <Chu kieu="dam" co={12} mau={M.chu3} style={{ lineHeight: 16 }}>{`${c.dangDung ? "Đang dùng · " : ""}${phu}`}</Chu>
        </View>
      </View>
    );
  };
  return (
    <Man noi={noi} tai={tai} dau={<DauHaiDong tieu={ten} phu={`${gan.length >= 2 ? "Máy chung" : gan.length === 1 ? "Máy riêng" : "Chưa bé nào"}${gan.length ? ` · ${gan.map((c) => tenGoi(c.ten)).join(", ")}` : ""}`} lui={lui} />}>
      {/* thẻ «<bé> đang dùng» (.dangd) */}
      <View style={{ padding: 16, borderRadius: 28, gap: 10, ...KHOI_HERO }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
          {dangDung ? <AvtCon c={dangDung} co={36} toi /> : <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: M.the, alignItems: "center", justifyContent: "center" }}><Icon3D ten="nguoi" co={22} /></View>}
          <View style={{ flex: 1, minWidth: 0 }}>
            <Chu kieu="rat" co={16} dong={2} mau={HERO.chu}>{dangDung ? cauDangDung(tenGoi(dangDung.ten), cm.dangDung) : "Chưa bé nào đang dùng"}</Chu>
            <Chu kieu="dam7" co={12.5} mau={HERO.phu} dong={2}>
              {dangDung ? `● ${app ? `${app.tenApp} · Trừ sao` : gioVao(cm.dangDung) ? `vào máy lúc ${gioVao(cm.dangDung)}` : "đang dùng"}` : "Bé chọn tên + nhập PIN để vào máy"}
            </Chu>
          </View>
          {gan.length >= 2 ? (
            <Pressable onPress={() => setMo("doi")} accessibilityRole="button" style={{ minHeight: 44, justifyContent: "center" }}>
              <View style={{ paddingVertical: 7, paddingHorizontal: 11, borderRadius: 16, backgroundColor: M.the, ...KHOI.heroNho }}><Chu kieu="rat" co={13} mau={M.chinhInk}>Đổi người</Chu></View>
            </Pressable>
          ) : null}
        </View>
        {dangDung ? (
          <View style={{ flexDirection: "row", gap: 8 }}>
            <View style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 18, backgroundColor: M.the, ...KHOI.heroNho }}>
              <Chu kieu="rat" co={20} so style={{ lineHeight: 24 }}>{chuPhut(cm.dangDung?.phutHomNay ?? dangDung.phutHomNay)}</Chu>
              <Chu kieu="dam7" co={12} mau={M.chu2}>hôm nay trên máy này</Chu>
            </View>
            <View style={{ flex: 1, paddingVertical: 8, paddingHorizontal: 10, borderRadius: 18, backgroundColor: M.the, ...KHOI.heroNho }}>
              <Chu kieu="rat" co={20} so mau={noCua(dangDung) > 0 && dangDung.sao <= 0 ? M.canh : M.diemInk} style={{ lineHeight: 24 }}>{docBoSo(dangDung).cau.sao}</Chu>
              <Chu kieu="dam7" co={12} mau={M.chu2}>{noCua(dangDung) > 0 && dangDung.sao <= 0 ? "đang nợ Ba Mẹ" : docBoSo(dangDung).cau.phut}</Chu>
            </View>
          </View>
        ) : null}
      </View>

      {gan.length ? <>
        <MucPhai chu="Sao của từng bé" phai="luật đi theo bé" />
        {/* bé đang dùng lên đầu (thiết kế them-1016dwpz) */}
        <TheDs>{[...gan].sort((a, b) => Number(b.dangDung) - Number(a.dangDung)).map((c, k) => dongBe(c, k))}</TheDs>
      </> : null}

      {/* #1005: máy chung — tự đăng xuất bé sau N phút không dùng (máy riêng / iPhone không có) */}
      {cm.may.mayChung && !cm.may.motCon && cm.tuDangXuatPhut != null ? <>
        <MucPhai chu="Máy chung" />
        <TheDs><HangTuDangXuat dau may={id} phut={cm.tuDangXuatPhut} xem={d.xem} xong={(chu) => { bao(chu); tai(); }} /></TheDs>
      </> : null}

      <MucPhai chu="Khoá" />
      {khoaMay ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 12, borderRadius: 24, backgroundColor: M.xamSoft }}>
          <Icon3D ten="khoa" co={24} />
          <Chu kieu="rat" co={13.5} mau={M.chu2} style={{ flex: 1 }}>{`${tenNgan} ${(cauKhoaMay(cm.khoaMay) ?? "đang khoá").replace(/^./, (x) => x.toLowerCase())} · mọi bé`}</Chu>
          {d.xem ? null : <Nut chu="Mở khoá" ic="mo_khoa" loai="vien" nho dangChay={dangChay} bam={() => lam(async () => {
            const kq = await datKhoaMay(id, false); xong(kq?.choMang ? `Đã gửi — ${tenNgan} sẽ nhận khi có mạng` : `Đã mở khoá ${tenNgan}`, () => datKhoaMay(id, true, cm.khoaMay.den ? new Date(cm.khoaMay.den) : null));
          })} />}
        </View>
      ) : null}
      <BaoLoi loi={loiLam} />
      {/* khoá theo máy (them-tmezw761) — mọi bé trên máy này */}
      <View style={[{ padding: 16, borderRadius: 24, backgroundColor: M.the, gap: 4 }, KHOI.the]}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon3D ten="may_tinh" co={20} /><Chu kieu="rat" co={14}>Theo máy</Chu></View>
        <Chu kieu="dam" co={12} mau={M.chu3} style={{ lineHeight: 16 }}>{`${gan.length >= 2 ? `Cả ${gan.length} bé` : gan[0] ? tenGoi(gan[0].ten) : "Bé"} không vào được ${tenNgan}. Máy riêng vẫn dùng.`}</Chu>
        <View style={{ marginTop: 6 }}><Nut chu="Khoá máy này" nho rong tat={khoaMay || !gan.length} bam={() => setMo("may")} /></View>
      </View>
      <Chu kieu="dam" co={12.5} mau={M.chu3} style={{ marginHorizontal: 8, lineHeight: 18 }}>Một bé mở 2 máy cùng lúc: phút tính theo đồng hồ thật một lần, không trừ sao gấp đôi.</Chu>

      <BangKhoaTheoMay mo={mo === "may"} dong={() => setMo(null)} may={{ id, ten: tenNgan, nen: cm.may.nen }} con={gan} dangDung={dangDung?.id ?? null} app={app?.tenApp ?? null}
        khac={khac} xong={xong} />
      {/* them-jjrfg2hs «Đổi người trên máy»: 3 bước làm TRÊN máy (bé chọn tên + PIN) — app Ba Mẹ không đổi người từ xa */}
      <BangTruot mo={mo === "doi"} dong={() => setMo(null)} tieu="Đổi người trên máy" hinh="nguoi">
        <Chu kieu="dam" co={13.5} mau={M.chu2} style={{ textAlign: "center", marginTop: -4, lineHeight: 19 }}>{`Bé khác muốn dùng ${tenNgan} thì làm 3 bước trên máy đó.`}</Chu>
        <TheDs>
          {([["may_tinh", "1. Bấm tên bé ở góc màn hình", dangDung ? `${tenGoi(dangDung.ten)} đang dùng · chạm «Đổi người»` : "Chạm «Đổi người»"],
            ["nguoi", "2. Bé kia chọn tên, nhập PIN", "PIN 4 số do Ba Mẹ đặt"],
            ["sao", "3. Phút của bé trước dừng ngay", "Sao trừ đúng bé đang chơi"]] as const).map(([ic, tieu, phu], k) => (
            <View key={ic} style={[{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 58 }, keDau(k)]}>
              <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: M.xamSoft, alignItems: "center", justifyContent: "center" }}><Icon3D ten={ic} co={22} /></View>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Chu kieu="rat" co={14.5}>{tieu}</Chu>
                <Chu kieu="dam" co={12} mau={M.chu3}>{phu}</Chu>
              </View>
            </View>
          ))}
        </TheDs>
        <Nut chu="Xong" rong bam={() => setMo(null)} />
      </BangTruot>
    </Man>
  );
}
