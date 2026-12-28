// «Nhiệm vụ» mỗi ngày của Con (#1460, Bàn cdt-nhiem-vu): một thẻ liệt kê mọi việc, mỗi việc tên + dòng phụ + nút «Khoe Ba Mẹ» / «Chờ Ba Mẹ xem» /
// «Xong» / «Vào học» (luật ở lib/khoe-ba-me.ts). Bấm «Khoe Ba Mẹ» mở thẳng màn gửi. Gửi xong việc vẫn ở đây, hôm sau làm tiếp. Việc Ba Mẹ nhờ làm lại đứng đầu.
import { Fragment } from "react";
import { router } from "expo-router";
import { View } from "react-native";
import { kid, type NhaTre, type NvTreSao } from "@/lib/api-tre";
import { D } from "@/lib/diu";
import { nutKhoe } from "@/lib/khoe-ba-me";
import { NutKhoeD, useKhoe } from "@/lib/khoe-ui";
import { SaoV } from "@/lib/ui";
import { CamXuc, ChoD, ChuD, LoiD, ManD, MatMangD, NutD, PillD, TheD } from "@/lib/ui-diu";
import { cachNop, cauTuChoi, phuNv, useTaiTre, useTre } from "@/lib/ui-tre";

const CACH: Record<string, string> = { anh: "Gửi hình", ghi_am: "Ghi âm", van_ban: "Viết kể lại", xong: "Bấm «Xong»" };

/** Dòng phụ dưới tên việc. */
function phuViec(x: NvTreSao): string {
  const { loai } = nutKhoe(x), cach = cachNop(x);
  if (loai === "cho") return cach.length === 1 && cach[0] === "anh" ? "Con đã gửi hình" : "Con đã gửi bài";
  const tuChoi = cauTuChoi(x);                                  // #433 B12: Con thấy vì sao Ba Mẹ chưa nhận lượt trước
  if (loai === "xong") return tuChoi ?? phuNv(x);
  if (x.trang_thai_con === "can_bo_sung") {                     // lời Ba Mẹ nhờ làm lại (có khi chỉ có lý do)
    const nhan = x.loi_nhan?.trim() || x.ly_do?.trim();
    return nhan ? `Ba Mẹ nhờ làm lại: “${nhan}”` : phuNv(x);
  }
  if (tuChoi) return `${tuChoi} — làm lại nhé`;
  const lam = x.trang_thai_con === "dang_lam" ? "Đang làm" : (x.toi_da_ngay ?? 0) > 1 && x.hom_nay > 0 ? `Đã làm ${x.hom_nay}/${x.toi_da_ngay} lần` : "Chưa làm";
  return [lam, `+${x.sao ?? x.diem} sao`, x.dang_cho > 0 ? `${x.dang_cho} bài đang chờ Ba Mẹ xem` : null, x.phut_toi_thieu > 0 ? `ít nhất ${x.phut_toi_thieu} phút` : null,
    loai === "khoe" && cach.length > 1 ? cach.map((c) => CACH[c] ?? CACH.anh).join(" hoặc ") : null].filter(Boolean).join(" · ");   // #1152: Ba Mẹ cho nhiều cách
}

export default function NhiemVu() {
  const { ten } = useTre();
  const { d, loi, matMang, tai, cu } = useTaiTre("nhiem-vu", async () => ({
    nha: await kid.goi<NhaTre & { sao?: number }>("nha"), ds: (await kid.goi<{ ds: NvTreSao[] }>("nhiem-vu?tuCham=1")).ds,
  }));
  const { khoe, loi: loiKhoe, dangMo } = useKhoe();
  if (!d) return <ManD tab="nhiem-vu" tieu="Nhiệm vụ"><ChoD loi={loi} matMang={matMang} tai={tai} /></ManD>;
  const sao = d.nha.sao ?? d.nha.soDu;
  if (!d.ds.length) {
    return (
      <ManD tab="nhiem-vu" tieu="Nhiệm vụ" giua>
        <CamXuc lv="canh-trong" co={140} tieu="Chưa có nhiệm vụ nào" phu={`Nhờ Ba Mẹ thêm nhiệm vụ cho ${ten} nhé.`}>
          <NutD chu="Xin Ba Mẹ thêm nhiệm vụ" ic="tin" bam={() => router.push(`/tre/xin-phep?loai=khac&gia=${encodeURIComponent("Thêm nhiệm vụ mới")}`)} />
        </CamXuc>
      </ManD>
    );
  }
  const lai = (x: NvTreSao) => x.trang_thai_con === "can_bo_sung";
  const ds = [...d.ds.filter(lai), ...d.ds.filter((x) => !lai(x))];
  const daKhoe = ds.filter((x) => { const { loai } = nutKhoe(x); return loai === "cho" || loai === "xong"; }).length;
  return (
    <ManD tab="nhiem-vu" tieu="Nhiệm vụ" phai={<PillD chu={`Hôm nay ${daKhoe}/${ds.length}`} />}>
      {matMang || cu ? <MatMangD chu="Mất mạng rồi — vẫn làm và chụp được, bài tự gửi khi có mạng." /> : null}
      <ChuD co={14.5} mau={D.chu2}>Việc ngày nào cũng có. Khoe xong việc vẫn ở đây, mai con làm tiếp.</ChuD>
      <LoiD loi={loiKhoe} />
      <TheD>
        {ds.map((x, i) => (
          <Fragment key={x.id}>
            {i ? <View style={{ height: 1, backgroundColor: D.vien }} /> : null}
            <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
              <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                <ChuD kieu="rat" co={16}>{x.ten}</ChuD>
                <ChuD co={13.5} mau={D.chu2}>{phuViec(x)}</ChuD>
              </View>
              <NutKhoeD x={x} dangChay={dangMo === x.id} bam={() => (nutKhoe(x).loai === "vao_hoc" ? router.push(`/tre/nv/${x.id}`) : khoe(x))} />
            </View>
          </Fragment>
        ))}
      </TheD>
      <TheD vang>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <SaoV co={40} />
          <View style={{ flex: 1 }}>
            <ChuD kieu="den" co={16} mau={D.saoInk}>Ba Mẹ duyệt là sao vào ví</ChuD>
            <ChuD kieu="rat" co={13.5} mau={D.saoInk}>{`Đang có ${sao} sao`}</ChuD>
          </View>
        </View>
      </TheD>
    </ManD>
  );
}
