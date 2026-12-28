// #741: trang chặn tiếng Việt cho máy Con Windows — khay AiiGrow chuyển tab bị chặn (Edge / Chrome / Cốc Cốc chỉ có trang lỗi tiếng Anh của chính sách
// URLBlocklist) sang /trang-chan?trang=<tên miền>. #1487: khay mở kèm vé («#ve=…») ⇒ con xin ngay trên trang (TrangXin). Không có vé ⇒ chỉ chữ, không đọc dữ liệu:
// lời xin gửi bằng nút «Xin Ba Mẹ mở» trên hộp AiiGrow (khay → dịch vụ → /api/device/xin-duyet), Ba Mẹ thấy ở mục Yêu cầu. Clay gương (docs/THIET-KE-CLAY.md), cùng khung trang 404.
import type { Metadata } from "next";
import { dauLanTai, loiTrangChan, tenTrangChan, tieuDeTrangChan } from "@/lib/trang-chan.ts";
import { I3d } from "../_clay/Icon";
import { TrangXin } from "./TrangXin";

type Q = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// `trang` đã qua tenTrangChan (chỉ a–z, 0–9, dấu chấm, gạch nối) nên chèn thẳng vào script được
const GIAU_CHU = (trang: string) => `try{if(location.hash.startsWith("#ve=")||sessionStorage.getItem("aiig_ve:${trang}")){const h=document.documentElement.classList;h.add("co-ve");setTimeout(()=>h.remove("co-ve"),5000)}}catch(e){}`;

export async function generateMetadata({ searchParams }: Q): Promise<Metadata> {
  return { title: tieuDeTrangChan(tenTrangChan((await searchParams).trang)) + dauLanTai(Date.now()), robots: { index: false }, other: { google: "notranslate" } };   // không để trình duyệt mời dịch: hộp đó che trang
}

export default async function TrangChan({ searchParams }: Q) {
  const q = await searchParams;
  const trang = tenTrangChan(q.trang);
  const loi = loiTrangChan(q.ly);
  const chu = (
    <section className="the trang-loi">
      <div className="dau-tai"><I3d ten="shield" mau="cam" co={56} /><h1>{loi.dau ? <>{loi.dau}{trang ? <> · <b>{trang}</b></> : null}</> : trang ? <>Trang <b>{trang}</b> chưa được mở</> : "Trang này chưa được mở"}</h1></div>
      {loi.dong.map((d) => <p key={d} className="phu-de">{d}</p>)}
    </section>
  );
  return (
    <div className="ag">
      {/* có vé ⇒ giấu trang chữ ngay từ khung hình đầu, chờ câu trả lời của máy chủ (TrangXin gỡ lớp này nếu vé hỏng) */}
      {trang ? <script dangerouslySetInnerHTML={{ __html: GIAU_CHU(trang) }} /> : null}
      <main className="trang vao">{trang ? <TrangXin trang={trang} chu={chu} /> : chu}</main>
    </div>
  );
}
