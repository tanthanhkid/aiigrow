// «Máy đang khoá · Ai đang dùng máy?» (con-dt-khac 05 them-28ir0qe4, PIN theo bé 06/11 — L13): chạm tên ⇒ nhập PIN 4 số (/tre/pin);
// bé chưa có PIN ⇒ vào thẳng (máy chủ trả `canDatPin`, Ba Mẹ được nhắc đặt). «Ba Mẹ nhập mã» ⇒ mã Ba Mẹ đăng xuất phiên (/tre/ba-me, #1091).
// #1183 điện thoại: hai nút đúng việc — «Mở máy cho Ba Mẹ» (/tre/ba-me?viec=mo) và «Gỡ máy này» (/tre/ba-me?viec=go, nhập mã là gỡ luôn).
// Máy chưa ghép ⇒ /tre/ghep. Ba Mẹ đang dùng máy (ho-so › baMeDung) ⇒ /tre/ba-me (màn «Ba Mẹ đang dùng»).
// #267 (máy dùng chung nhiều bé): «Máy cả nhà · Android · đang khoá», mỗi bé hiện số sao (ho-so › con[].sao — âm khi nợ), «Sao, danh sách đi
// theo bé đang dùng.»
import { useState } from "react";
import { Platform, Pressable, View } from "react-native";
import { Redirect, router } from "expo-router";
import { usePhien } from "@/lib/phien";
import { Rob, useLam, useTai } from "@/lib/ui";
import { useTre } from "@/lib/ui-tre";
import { may, type HoSoBe, type HoSoMay } from "@/lib/api-tre";
import { Khien } from "@/lib/khien-app";
import { BONG_D, D } from "@/lib/diu";
import { chuAvt } from "@/lib/con-diu";
import { VienSao } from "@/lib/man-con";
import { AvtD, ChoD, ChuD, LoiD, ManD, NutD, PillD } from "@/lib/ui-diu";

export default function ChonTen() {
  const { san } = useTre();
  // link sâu mở app nguội (vd thông báo từ màn chặn, #1071): chờ TreProvider nạp token máy rồi mới kết luận «chưa ghép»
  if (!san) return <ManD><ChoD tai={() => {}} /></ManD>;
  if (!may.co()) return <Redirect href="/tre/ghep" />;
  // #1096 phiên Ba Mẹ mở lúc mất mạng còn hạn (app bị tắt giữa chừng) ⇒ về màn «Ba Mẹ đang dùng» để còn «Kết thúc phiên»
  const off = Khien.phienBaMeOffline();
  if (off) return <Redirect href={`/tre/ba-me?den=${encodeURIComponent(off.den)}${off.denKhiKetThuc ? "&vo=1" : ""}`} />;
  return <DanhSach />;
}

function DanhSach() {
  const { vao } = useTre();
  // Ba Mẹ còn đang dùng máy (ho-so › baMeDung) — xét lúc tải, không gọi Date.now() khi vẽ
  const { d, loi, matMang, tai } = useTai(async () => { const r = await may.goi<HoSoMay>("ho-so"); return { ...r, baMeCon: !!r.baMeDung && Date.parse(r.baMeDung.den) > Date.now() }; });
  const [chon, setChon] = useState<string | null>(null);
  const { dangChay, loi: loiVao, lam } = useLam();
  if (!d) return <ManD><ChoD loi={loi} matMang={matMang} tai={tai} /></ManD>;
  if (d.baMeCon && d.baMeDung) return <Redirect href={`/tre/ba-me?den=${encodeURIComponent(d.baMeDung.den)}${d.baMeDung.denKhiKetThuc ? "&vo=1" : ""}`} />;
  const ds = d.con;
  const cham = (c: HoSoBe, i: number) => {
    if (c.coPin !== false || c.khoaDen) { router.push(`/tre/pin?con=${c.id}&i=${i}`); return; }
    // bé chưa có PIN (S3: chạm tên vào thẳng)
    setChon(c.id);
    lam(async () => {
      const r = await may.goi<{ phienCon: string }>("dang-nhap-be", { con: c.id });
      await vao(r.phienCon, i);
    });
  };
  const dienThoai = d.dienThoai ?? Platform.OS !== "web";
  const day = dienThoai ? (
    <>
      <NutD chu="Mở máy cho Ba Mẹ" ic="mo_khoa" bam={() => router.push("/tre/ba-me?viec=mo")} />
      <NutD chu="Gỡ máy này" loai="phu" ic="x" bam={() => router.push("/tre/ba-me?viec=go")} />
      <ChuD co={13} mau={D.chu2} giua>Cả hai cần «Mã mở máy» trong app Ba Mẹ.</ChuD>
    </>
  ) : <NutD chu="Ba Mẹ nhập mã" loai="phu" ic="khoa" bam={() => router.push("/tre/ba-me")} />;
  return (
    <ManD day={day}>
      <View style={{ alignSelf: "flex-start" }}><PillD chu={d.tenMay ? `${d.tenMay} · đang khoá` : "Máy đang khoá"} ic="khoa" /></View>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Rob ten="rob-goc" co={110} />
        <View style={{ flex: 1, backgroundColor: D.the, borderRadius: 20, padding: 15, boxShadow: BONG_D.the }}>
          <ChuD kieu="den" co={18}>Ai đang dùng máy?</ChuD>
          <ChuD co={14} mau={D.chu2}>Chạm vào tên của con nhé.</ChuD>
        </View>
      </View>
      {!ds.length ? <ChuD co={15} mau={D.chu2} giua>Máy này chưa có hồ sơ con nào — nhờ Ba Mẹ thêm trong app nhé.</ChuD> : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {ds.map((c, i) => {
          const dang = chon === c.id && dangChay;
          return (
            <Pressable key={c.id} onPress={() => cham(c, i)} disabled={dangChay} accessibilityRole="button" accessibilityLabel={`Mình là ${c.ten}`}
              accessibilityState={{ busy: dang }}
              style={({ pressed }) => ({ flexBasis: "46%", flexGrow: 1, alignItems: "center", gap: 10, paddingVertical: 18, borderRadius: 24, backgroundColor: D.the,
                borderWidth: dang ? 2 : 0, borderColor: dang ? D.vangVien : "transparent", boxShadow: pressed || dang ? BONG_D.lom : BONG_D.the })}>
              <AvtD ten={c.ten} i={i} co={80} chu={chuAvt(c.ten, ds.map((x) => x.ten))} chon={dang} />
              <ChuD kieu="den" co={18} dong={1}>{c.ten}</ChuD>
              {typeof c.sao === "number" ? <VienSao sao={c.sao} /> : null}
            </Pressable>
          );
        })}
      </View>
      {dangChay ? <ChuD kieu="rat" co={14} mau={D.chu2} giua>Đang mở…</ChuD> : null}
      <LoiD loi={loiVao} />
      <ChuD co={13.5} mau={D.chu2} giua>{"Chưa ai vào thì máy chỉ mở màn này.\nSao, danh sách đi theo bé đang dùng."}</ChuD>
      <VeBaMe />
    </ManD>
  );
}

/** App native: lối Ba Mẹ đăng nhập app Ba Mẹ (luôn qua mật khẩu / OTP). Web (khung Kid trên máy tính) không hiện. */
function VeBaMe() {
  const { co } = usePhien();
  if (Platform.OS === "web" || co) return null;
  return <NutD chu="Ba Mẹ? Đăng nhập app Ba Mẹ" loai="chu" bam={() => router.push("/dang-nhap")} />;
}
