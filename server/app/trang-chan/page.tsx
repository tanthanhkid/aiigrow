// #741: trang chặn tiếng Việt cho máy Con Windows — khay AiiGrow chuyển tab bị chặn (Edge / Chrome / Cốc Cốc chỉ có trang lỗi tiếng Anh của chính sách
// URLBlocklist) sang /trang-chan?trang=<tên miền>. Không đăng nhập, không đọc dữ liệu: lời xin gửi bằng nút «Xin Ba Mẹ mở» trên hộp AiiGrow (khay → dịch vụ →
// /api/device/xin-duyet), Ba Mẹ thấy ở mục Yêu cầu. Clay gương (docs/THIET-KE-CLAY.md), cùng khung trang 404.
import type { Metadata } from "next";
import { dauLanTai, loiTrangChan, tenTrangChan, tieuDeTrangChan } from "@/lib/trang-chan.ts";
import { I3d } from "../_clay/Icon";

type Q = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export async function generateMetadata({ searchParams }: Q): Promise<Metadata> {
  return { title: tieuDeTrangChan(tenTrangChan((await searchParams).trang)) + dauLanTai(Date.now()), robots: { index: false } };
}

export default async function TrangChan({ searchParams }: Q) {
  const q = await searchParams;
  const trang = tenTrangChan(q.trang);
  const loi = loiTrangChan(q.ly);
  return (
    <div className="ag">
      <main className="trang vao">
        <section className="the trang-loi">
          <div className="dau-tai"><I3d ten="shield" mau="cam" co={56} /><h1>{loi.dau ? <>{loi.dau}{trang ? <> · <b>{trang}</b></> : null}</> : trang ? <>Trang <b>{trang}</b> chưa được mở</> : "Trang này chưa được mở"}</h1></div>
          {loi.dong.map((d) => <p key={d} className="phu-de">{d}</p>)}
        </section>
      </main>
    </div>
  );
}
