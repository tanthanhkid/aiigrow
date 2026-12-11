// «<Con> đã dùng gì» hôm nay (bàn 17/11 them-c95l1cwc@v13; thiết kế chốt 15/11 — bm-bao-cao-ngay/03, #264 sao = phút): mở từ Báo cáo «Dùng nhiều nhất · Xem hết ›».
//  · 2 ô: «Trừ sao 42′ = 42 sao · Còn −20 sao (nợ 20)» (→ Ví sao) · «Không trừ sao 50′» (→ App & web)
//  · «Đã dùng N»: từng app / trang hôm nay — giờ bắt đầu, máy, «● Đang mở» / «● Mất mạng», mục Trừ sao «−39 sao» / Không trừ sao «10′ · không trừ sao»
//  · «Con xin hôm nay N»: con đang xin (Trả lời ›) · Chưa cho (ngoài danh sách)
// Số liệu: GET con/:id/hom-nay (server/lib/hom-nay-dung.ts) + con/:id/vi-sao (số dư / nợ). Chỉ tên app / tên miền + thời lượng — không nội dung.
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, useWindowDimensions, View } from "react-native";
import { bm } from "@/lib/api";
import { TieuMuc } from "@/lib/hang-ngay";
import { OLomIcon } from "@/lib/ui-viec";
import { saoTu, soVN } from "@/lib/so-sao";
import { hoaDau } from "@/lib/con-diu";
import { BONG } from "@/lib/clay";
import { ChoTai, Chu, gioPhut, IconNet, M, Man, Nhan, Nut, The, useTai, type TenIcon } from "@/lib/ui";
import { icDung, nhanDung, tenNgan, type HomNayDung } from "@/lib/da-dung";

export type { HomNayDung };

export default function DaDung() {
  const { con } = useLocalSearchParams<{ con: string }>();
  const hep = useWindowDimensions().width < 360;   // #1260: màn hẹp ⇒ viên thời lượng xuống dưới tên (bên phải thì tên chỉ còn «T.», «…»)
  const { d, loi, matMang, tai } = useTai(async () => {
    const hn = await bm.goi<HomNayDung>(`con/${con}/hom-nay`);
    // #903: MỘT bộ số máy chủ (hom-nay › so): sao, đã chơi, giới hạn hôm nay (đã cộng sao cho vay, thứ theo giờ gia đình), còn — không tự tính lại
    // máy chủ cũ (chưa có `so`): sao từ hom-nay › choi.sao, đã chơi / giới hạn từ các trường #705
    const cu = hn.so ? null : hn.choi;
    const sao = saoTu(cu ? { ...(cu.sao ?? {}), phutChoiHomNay: cu.daChoi } : hn);
    return { ...hn, sao, daChoi: sao.daChoi, tran: cu ? cu.gioiHanNgay ?? null : sao.so.gioiHanNgay, conNgay: cu ? (cu.gioiHanNgay != null ? Math.max(0, Math.floor(cu.conNgay ?? 0)) : null) : sao.so.conNgay };
  });
  if (!d) return <Man lui={{ chu: "Báo cáo" }} tieu="Hôm nay con dùng gì"><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const sao = d.sao;
  const conCau = sao.hetSao ? (sao.no > 0 ? `Hết sao (nợ ${soVN(sao.no)})` : "Hết sao") : `${hoaDau(sao.so.cau.con)}${sao.no > 0 ? ` (nợ ${soVN(sao.no)})` : ""}`;
  return (
    <Man lui={{ chu: "Báo cáo" }} tieu={`${d.ten} đã dùng gì`} tai={tai} vongTai>
      {/* #492 Bàn them-c95l1cwc: «Giờ chơi 42 / 60 phút · Còn 18 phút hôm nay» (→ Giờ chơi mỗi ngày) · «Không trừ sao 50 phút · Không trừ giờ chơi» (→ App & web) */}
      <View style={{ flexDirection: "row", gap: 10 }}>
        <Pressable onPress={() => router.push(`/ho-so/${con}/gio-choi` as never)} accessibilityRole="button" style={{ flex: 1 }}>
          <The dem style={{ gap: 4, padding: 14, minHeight: 138 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><IconNet ten="game" co={18} /><Chu kieu="rat" co={13.5}>Giờ chơi</Chu></View>
            <Chu kieu="tieu7" co={32} so style={{ lineHeight: 38 }}>{`${d.daChoi}`}{d.tran ? <Chu kieu="dam7" co={14} mau={M.chu3}>{` / ${d.tran} phút`}</Chu> : <Chu kieu="dam7" co={14} mau={M.chu3}>{" phút"}</Chu>}</Chu>
            {d.tran ? (
              <View style={{ height: 8, borderRadius: 4, backgroundColor: M.ranh, boxShadow: BONG.lom, overflow: "hidden" }}>
                <View style={{ width: `${Math.min(100, Math.round((d.daChoi / d.tran) * 100))}%`, height: 8, borderRadius: 4, backgroundColor: M.badge }} />
              </View>
            ) : null}
            <Chu kieu="rat" co={13} mau={M.chu}>{d.tran ? `Còn ${d.conNgay ?? 0} phút hôm nay` : conCau}</Chu>
          </The>
        </Pressable>
        <Pressable onPress={() => router.push({ pathname: "/chan", params: { con } })} accessibilityRole="button" style={{ flex: 1 }}>
          <The dem style={{ gap: 4, padding: 14, minHeight: 138 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><IconNet ten="sach" co={18} /><Chu kieu="rat" co={13.5}>Không trừ sao</Chu></View>
            <Chu kieu="tieu7" co={32} so style={{ lineHeight: 38 }}>{`${d.khongTinhPhut?.phut ?? d.hoc.phut}`}<Chu kieu="dam7" co={14} mau={M.chu3}>{" phút"}</Chu></Chu>
            <Chu kieu="rat" co={13} mau={M.chu2} style={{ marginTop: 6 }}>Không trừ giờ chơi</Chu>
          </The>
        </Pressable>
      </View>
      {/* #970: lối rõ ràng tới màn đặt giờ chơi của bé (Cả nhà › <bé> › Giờ chơi) */}
      <Nut chu="Đặt giờ chơi" ic="dong_ho_cat" loai="vien" rong bam={() => router.push(`/ho-so/${con}/gio-choi` as never)} />

      <TieuMuc chu="Đã dùng" so={d.soDung ?? d.dung.length} />
      <The style={{ paddingVertical: 4 }}>
        {!d.dung.length ? <Chu co={14} mau={M.chu3} style={{ paddingVertical: 14 }}>{`Hôm nay ${d.ten} chưa dùng app nào.`}</Chu> : null}
        {d.dung.map((x, k) => (
          <Pressable key={`${x.kieu}:${x.muc}`} onPress={() => x.mayId && router.push(`/may/${x.mayId}` as never)} disabled={!x.mayId} accessibilityRole="button"
            style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60, paddingVertical: 8, borderTopWidth: k ? 1 : 0, borderTopColor: M.vien }}>
            <Chu kieu="dam" co={12.5} mau={M.chu3} so style={{ width: 40 }}>{x.luc ? gioPhut(x.luc) : ""}</Chu>
            <OLomIcon ic={icDung(x)} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Chu kieu="rat" co={15} dong={1}>{x.ten}</Chu>
              <Chu co={13} mau={x.dangMo || x.matMang ? (x.matMang ? M.canh : M.chinhInk) : M.chu3} dong={1}>
                {[x.matMang ? "● Mất mạng" : x.dangMo ? "● Đang mở" : null, tenNgan(x.may) || (x.nen ? x.nen : null)].filter(Boolean).join(" · ")}
              </Chu>
              {hep ? <View style={{ alignSelf: "flex-start", marginTop: 4 }}><Nhan chu={nhanDung(x).chu} loai={x.tinhGio ? "canh" : "xam"} /></View> : null}
            </View>
            {/* cùng kiểu với Trang chủ (lib/da-dung › nhanDung): Trừ sao «−39 sao» (1 phút = 1 sao) / «10′ · không trừ sao» (xám) */}
            {hep ? null : <Nhan chu={nhanDung(x).chu} loai={x.tinhGio ? "canh" : "xam"} />}
          </Pressable>
        ))}
      </The>

      {d.biChan.length ? (
        <>
          <TieuMuc chu="Con xin hôm nay" so={d.biChan.length} />
          <The style={{ paddingVertical: 4 }}>
            {d.biChan.map((x, k) => {
              const phu = x.ly === "dang_xin" ? (x.phut ? `Con đang xin ${x.phut} phút` : "Con đang xin") : x.ly === "grow_chan" ? "Trang này chưa mở được"
                : `${tenNgan(x.may) || "Máy của con"} · chưa có trong app được mở`;
              const ic: TenIcon = x.ly === "chua_cho" || x.ly === "grow_chan" ? "khoa" : "web";
              return (
                <Pressable key={`${x.ly}:${x.ten}:${k}`} disabled={x.ly !== "dang_xin" || !x.yeuCau} accessibilityRole="button"
                  onPress={() => router.push(`/yeu-cau?con=${con}` as never)}
                  style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60, paddingVertical: 8, borderTopWidth: k ? 1 : 0, borderTopColor: M.vien }}>
                  <Chu kieu="dam" co={12.5} mau={M.chu3} so style={{ width: 40 }}>{x.ly === "grow_chan" ? "" : gioPhut(x.luc)}</Chu>
                  <OLomIcon ic={ic} />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Chu kieu="rat" co={15} dong={1}>{x.ten}</Chu>
                    <Chu co={13} mau={M.chu3} dong={1}>{phu}</Chu>
                  </View>
                  {x.ly === "dang_xin" ? <Nhan chu="Trả lời ›" loai="canh" />
                    : <Nhan chu={"Chưa cho"} loai="xam" />}
                </Pressable>
              );
            })}
          </The>
                  </>
      ) : null}
      <Chu co={13} mau={M.chu3} style={{ marginHorizontal: 6 }}>Mục chưa được mở thì con chưa vào được và không tính vào giờ chơi.</Chu>
    </Man>
  );
}
