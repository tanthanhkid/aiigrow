// #302 «Giờ chơi của <Con>» trong hồ sơ Con: GIỚI HẠN TỐI ĐA mỗi ngày (ngày thường / T7–CN) + «Mỗi lượt tối đa» (chơi đủ lượt thì máy nghỉ
// đúng chừng đó phút) — chơi vẫn trả bằng sao (1 sao = 1 phút). GET / POST con/:id/gio-choi {gioiHanNgayThuong, gioiHanCuoiTuan, phutMoiLuot}.
// #1052: ô sai ⇒ dòng đỏ dưới ô + «Sửa để lưu · <ô>: từ … đến … phút» sát nút; chưa đổi gì mà bấm Lưu ⇒ báo giữ nguyên rồi về.
// Cùng khối ChonGioiHan với Lần đầu (bàn bm1-ob-gio v21, #306) — không có thanh bước, không có thẻ «Quà khởi đầu». Người trông giúp: chỉ xem.
import { useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { bm } from "@/lib/api";
import { CAU_TRONG_GIUP, quyenToi } from "@/lib/hang-ngay";
import { thanGioiHan, type GioiHan } from "@/lib/gioi-han";
import { ChonGioiHan } from "@/lib/gioi-han-ui";
import { BaoLoi, baoKhiVe, ChoTai, Chu, M, Man, Nut, useLam, useTai } from "@/lib/ui";

type GioChoi = { gioiHanNgayThuong?: number; gioiHanCuoiTuan?: number; phutMoiLuot?: number;
  homNay?: { gioiHan?: { cau: string | null } } };

export default function GioChoiCon() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { d, loi, matMang, tai } = useTai(async () => {
    const [g, con, quyen] = await Promise.all([bm.goi<GioChoi>(`con/${id}/gio-choi`), bm.goi<{ ten: string }>(`con/${id}`).catch(() => null), quyenToi()]);
    return { g, ten: con?.ten ?? "con", xem: quyen === "trong_giup" };
  });
  const [moi, setMoi] = useState<GioiHan | null>(null);
  const [loiO, setLoiO] = useState<string | null>(null);
  const { lam, loi: loiLam, dangChay } = useLam();
  const tieu = `Giờ chơi của ${d?.ten ?? "con"}`;
  if (!d) return <Man lui={{ chu: "Hồ sơ con" }} tieu={tieu}><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const cu: GioiHan = { ngayThuong: d.g.gioiHanNgayThuong ?? 0, cuoiTuan: d.g.gioiHanCuoiTuan ?? 0, moiLuot: d.g.phutMoiLuot ?? 0 };
  const gt = moi ?? cu;
  const doi = JSON.stringify(gt) !== JSON.stringify(cu);
  const ve = () => (router.canGoBack() ? router.back() : router.replace(`/ho-so/${id}` as never));
  // #1052: chưa đổi gì ⇒ nút vẫn bấm được, báo «giữ nguyên» rồi về (trước: nút mờ không nói vì sao)
  const luu = () => lam(async () => {
    if (!doi) { baoKhiVe(`Giờ chơi của ${d.ten} giữ nguyên, chưa đổi gì`); ve(); return; }
    await bm.goi(`con/${id}/gio-choi`, thanGioiHan(gt));
    baoKhiVe(`Đã lưu giờ chơi của ${d.ten}`);
    ve();
  });
  return (
    <Man lui={{ chu: "Hồ sơ con", ve: `/ho-so/${id}` }} tieu={tieu}
      day={d.xem ? undefined : <><BaoLoi loi={loiLam} />
        {/* #1052: nút mờ vì một ô sai ⇒ nói ô nào, khoảng cho phép ngay sát nút */}
        {loiO ? <Chu kieu="dam" co={13.5} mau={M.canh} style={{ textAlign: "center" }}>{`Sửa để lưu · ${loiO}`}</Chu> : null}
        <Nut chu="Lưu giờ chơi" rong dangChay={dangChay} tat={!!loiO} bam={luu} /></>}>
      <Chu kieu="dam7" co={13.5} mau={M.chu3} style={{ marginHorizontal: 4 }}>Chơi vẫn trả bằng sao · 1 sao = 1 phút</Chu>
      {d.xem ? <Chu co={13.5} mau={M.chu3} style={{ marginHorizontal: 4 }}>{CAU_TRONG_GIUP}</Chu> : null}
      <ChonGioiHan gt={gt} doi={(g, l) => { setMoi(g); setLoiO(l); }} />
      {d.g.homNay?.gioiHan?.cau ? <Chu kieu="dam" co={13.5} mau={M.chu3} style={{ marginHorizontal: 4 }}>{`Hôm nay: ${d.g.homNay.gioiHan.cau}`}</Chu> : null}
    </Man>
  );
}
