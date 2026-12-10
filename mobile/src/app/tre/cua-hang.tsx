// «Đổi quà» (cửa hàng) bản «Dịu» (con-dt-ngay 16 cdt-cua-hang, Nghi chốt 06/11 — L14): quà theo bảng giá sao (50 / 100 / 200 / 200 / 300 /
// 500 / 800), mỗi quà: ô icon + tên + nhãn điều kiện nhỏ («Ba Mẹ trao», «Mã QR», «T7, CN», «Còn 1 bộ») + «Còn thiếu X sao» + thanh tới giá +
// giá sao; đủ sao ⇒ thẻ nổi «Đủ sao rồi! Bấm để đổi»; quà đang giữ sao ⇒ «chờ Ba Mẹ trao». 15/11 (#263): chạm quà chưa đủ ⇒ xin vay phần thiếu;
// chân màn «Thiếu sao? Xin Ba Mẹ cho vay sao · Sao vay ghi nợ · sao nhiệm vụ trả nợ trước» (bỏ «Đổi 10 sao lấy 10 phút» — sao chính là phút).
// #1160 (máy chủ #1157): quà mờ luôn có MỘT dòng lý do «Thiếu N sao» / «Chỉ Thứ 7, CN» / «Hết hàng» / «Hết lượt tháng này» (`?kemHet=1` ⇒ thấy cả quà Ba Mẹ mua
// đã hết, mờ); quà Ba Mẹ cất không hiện; quà đang chờ trao vẫn ở trên danh sách và đổi tiếp được (quà nhà đổi bao nhiêu lần cũng được) — chỉ thêm nhãn «Chờ Ba Mẹ trao».
import { router } from "expo-router";
import { View } from "react-native";
import { kid, taiSao, type QuaTre } from "@/lib/api-tre";
import { lyDoQuaCon, nhanQua, soSao, soVN } from "@/lib/con-diu";
import { docBoSo, type BoSo } from "@/lib/quy-doi-sao";
import { D } from "@/lib/diu";
import { SaoV, type TenIcon } from "@/lib/ui";
import { icQua } from "@/lib/s3";
import { CamXuc, ChoD, ChuD, IcO, ManD, MatMangD, NutD, PillD, TheD, ThanhD } from "@/lib/ui-diu";
import { NO, VienSao } from "@/lib/man-con";
import { useTaiTre, useTre } from "@/lib/ui-tre";

type QuaS3 = QuaTre & { hinh?: string | null; tonKho?: number | null; chiCuoiTuan?: boolean; choTraoTu?: string | null; bat?: boolean;
  /** #1157 — máy chủ cũ không gửi */ doiDuoc?: boolean; lyDo?: string | null; lyDoChu?: string | null; hetHang?: boolean; daDoiThang?: number; conLuotThang?: number | null };

export default function CuaHang() {
  const { ten } = useTre();
  const { d, loi, matMang, tai, cu } = useTaiTre("cua-hang", async () => {
    const [ch, s] = await Promise.all([kid.goi<{ so?: BoSo; soDu: number; sao?: number; saoGiu?: number; cuoiTuan?: boolean; qua: QuaS3[] }>("cua-hang?kemHet=1"), taiSao().catch(() => null)]);
    return { ch, s };
  });
  if (!d) return <ManD lui="/tre/vi-qua" tieu="Đổi quà"><ChoD loi={loi} matMang={matMang} tai={tai} /></ManD>;
  // sao TIÊU ĐƯỢC (đổi quà được, gồm sao Ba Mẹ cho vay chưa tiêu) — đúng số máy chủ dùng cho `du` / «Còn thiếu» từng món; nợ hiện dòng riêng.
  // #903: sao khả dụng của bộ số (kid/cua-hang › so = kid/sao › so) — không phải phút chơi được (đã kẹp giới hạn giờ chơi)
  const sao = docBoSo(d.ch).sao;
  const no = d.s?.no ?? 0;
  const qua = d.ch.qua.filter((q) => q.loai !== "phut" && q.bat !== false);   // quà Ba Mẹ cất: máy chủ đã bỏ, chặn thêm phía app
  return (
    <ManD lui="/tre/vi-qua" tieu="Đổi quà" phai={<VienSao sao={sao} chu={`Có ${soSao(sao)}`} />}
      day={<><NutD chu="Thiếu sao? Xin Ba Mẹ cho vay sao" loai="phu" ic="tin" bam={() => router.push("/tre/them-gio")} />
        <ChuD kieu="rat" co={13} mau={D.chu2} giua>Sao vay ghi nợ · sao nhiệm vụ trả nợ trước</ChuD></>}>
      {matMang || cu ? <MatMangD chu={`Mất mạng rồi — xem được quà nhưng chưa đổi được; sao của ${ten} không bị trừ.`} /> : null}
      {no > 0 ? <ChuD kieu="rat" co={13.5} mau={NO.chu}>{`Đang nợ Ba Mẹ ${soVN(no)} sao · sao nhiệm vụ trả nợ trước`}</ChuD> : null}
      {!qua.length ? (
        <CamXuc lv="canh-trong" co={130} tieu="Chưa có quà nào" phu={`Nhờ Ba Mẹ thêm quà cho ${ten} nhé.`} />
      ) : (
        <>
          <ChuD kieu="den" co={15}>Quà con đổi được</ChuD>
          {qua.map((x) => {
            const dangGiu = !!x.choTraoTu;
            const ly = lyDoQuaCon(x, d.ch.cuoiTuan);
            const mo = !!ly;   // quà mờ: thẻ nổi thường như trước (chỉ quà đổi được mới lõm `xanh`), không giảm opacity để chữ giữ tương phản; luôn kèm dòng lý do
            const nhan = nhanQua(x) ?? (x.loai === "qua" || x.loai === "dac_quyen" ? "Ba Mẹ trao" : null);
            // đổi được / chỉ thiếu sao ⇒ chạm (thiếu ⇒ màn đổi hiện «Xin Ba Mẹ cho vay N sao»); đang chờ trao vẫn đổi thêm được (#1157)
            const bam = !ly || ly.ma === "thieu_sao" ? () => router.push(`/tre/doi/${x.id}`) : undefined;
            const dong = ly ? ly.chu : "Đủ sao rồi! Bấm để đổi";
            return (
              <TheD key={x.id} bam={bam} mong xanh={!mo}
                nhanDoc={`${x.ten}, ${x.diem} sao. ${dong}${dangGiu ? ". Chờ Ba Mẹ trao" : ""}`}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
                  <IcO ic={icQua(x) as TenIcon} co={46} />
                  <View style={{ flex: 1, minWidth: 0, gap: 3 }}>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                      <ChuD kieu="rat" co={16.5} dong={1}>{x.ten}</ChuD>
                      {nhan ? <View style={{ height: 22, paddingHorizontal: 8, borderRadius: 11, backgroundColor: D.xamNhat, justifyContent: "center" }}>
                        <ChuD kieu="rat" co={11.5} mau={D.chu2}>{nhan}</ChuD></View> : null}
                    </View>
                    <ChuD kieu="rat" co={13} mau={mo ? (ly?.ma === "thieu_sao" ? D.saoInk : D.chu2) : D.xanhD}>{dong}</ChuD>
                    {ly?.ma === "thieu_sao" ? <ThanhD ti={x.diem ? Math.max(0, sao) / x.diem : 0} mau={D.sao} /> : null}
                    {dangGiu ? <PillD chu="Chờ Ba Mẹ trao" ic="dong_ho_cat" loai="cho" /> : null}
                  </View>
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 3 }}>
                    <SaoV co={16} />
                    <ChuD kieu="den" co={15} mau={D.saoInk} so>{String(x.diem)}</ChuD>
                  </View>
                </View>
              </TheD>
            );
          })}
        </>
      )}
    </ManD>
  );
}
