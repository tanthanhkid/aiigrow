// «Ba Mẹ tự thêm» — màn dự phòng khi mở thẳng bằng đường dẫn; bình thường là bảng trượt trên «Giao việc» (bàn 17/11 them-6pjz1stu@v4,
// app/giao-nv/index.tsx). Thân form ở lib/tu-them-viec.tsx → form chuẩn lib/form-viec-chuan (#1150). ?muc= không còn chọn sẵn mục (mục không bắt buộc).
import { router, useLocalSearchParams } from "expo-router";
import { bm, type GiaDinh } from "@/lib/api";
import { baoKhiVe, ChoTai, Man, useTai } from "@/lib/ui";
import { FormTuThem } from "@/lib/tu-them-viec";
import { xemViecCuaCon } from "@/lib/nv-tab";

export default function BaMeTuThem() {
  const p = useLocalSearchParams<{ con?: string; muc?: string; sau?: string; ve?: string }>();
  const { d, loi, matMang, tai } = useTai(() => bm.goi<GiaDinh>("gia-dinh"));
  const tieu = "Thêm việc riêng";
  if (!d) return <Man lui={{ chu: "" }} tieu={tieu}><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  // #996: nút «Thêm việc» dính đáy (Man › day) như các màn khác, không nằm cuối trang dài
  // #1048: thêm xong ⇒ về thẳng «Việc & quà» của bé (bé đang giao, hoặc bé đầu tiên được áp), việc vừa thêm ở đầu danh sách, báo ngay tại đó —
  // không quay về «Giao việc» (danh mục không có việc tự điền ⇒ trông như chưa thêm được gì)
  const xong = (ten: string, tenCon: string, ids: string[], giao: string[]) => {
    baoKhiVe(`Đã thêm «${ten}»${tenCon ? ` cho ${tenCon}` : ""}`);
    if (p.ve === "1") { router.back(); return; }   // mở từ danh sách bước của bé mới (qua Giao việc) ⇒ quay lại như cũ
    xemViecCuaCon(p.con && giao.includes(p.con) ? p.con : giao[0], ids);
  };
  return (
    <FormTuThem dsCon={d.con} con={p.con} xong={xong} nhanNut="Thêm việc"
      veDay={(day, than) => <Man lui={{ chu: "" }} tieu={tieu} day={day}>{than}</Man>} />
  );
}
