// Lần đầu · bước 5 «Thêm app cho <con>» (bàn bm-thiet-lap-con: them-at57ypdc@v9 — #490): CÙNG khối với Thêm app của Hằng ngày (lib/ds-chung › KetQuaThem), khác chỉ ở
// thanh bước 5 trên đầu. Ô tìm trơn, «Kết quả cho «…»», chạm dòng ⇒ chọn (✓ navy) và ngay dưới hiện «<app> có trừ sao không?» (2 ô nhóm lớn); nút đáy vàng
// «Thêm <app> · <nhóm>» ghi vào lib/thiet-lap (layTl().apps) rồi về màn app. App đã thêm không hiện lại. ?q= điền sẵn ô tìm (từ «Gợi ý cho <con>»).
// App ngoài danh mục (Ba Mẹ gõ tên) mặc định «Trừ sao», gửi theo tên; máy chủ khớp với app thật máy Con báo.
// #1155: ô tìm trống ⇒ «Gợi ý cho <con>» theo 4 nhóm (lib/goi-y-app); chạm ＋ ⇒ chọn, chế độ mặc định theo nhóm, đổi được. Tìm khớp danh sách gợi ý, app thật trên máy đã ghép
// của bé (máy gửi về) và danh mục Lần đầu. App chọn từ ô tìm mà không nằm trong gợi ý ⇒ vẫn thấy ở khối «Đã chọn» dưới gợi ý khi xoá ô tìm.
import { useEffect, useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { DM_APP } from "@/lib/danh-muc-lan-dau";
import { DauMan } from "@/lib/lan-dau";
import { taiAppCuaCon, type MayApp } from "@/lib/app-may-ui";
import { laAppHeThong } from "@/lib/xep-app-them";
import { goiYAppConLai, khoaApp, tatCaGoiYApp } from "@/lib/goi-y-app";
import { GoiYAppTheoNhom, mucGoiYApp } from "@/lib/goi-y-app-ui";
import { boDau, tinhGioDm } from "@/lib/lan-dau-ds";
import { bamChonThem, chuNutThem, datNhomThem, DongNhacThem, KetQuaThem, nhacThem, type ChonThem, type MucThem } from "@/lib/ds-chung";
import { icCuaApp, OTim } from "@/lib/ui-bm3";
import { ThanhBuoc5 } from "@/lib/ui-s3";
import { datTl, layTl, nhomCua, type AppChon } from "@/lib/thiet-lap";
import { Chu, Man, Nut } from "@/lib/ui";

export default function ThemApp() {
  const { q: qSan } = useLocalSearchParams<{ q?: string }>();   // ?q= điền sẵn ô tìm
  const ten = layTl().tenCon ?? "con";
  const [go, setGo] = useState(qSan ?? "");
  const [chon, setChon] = useState<ChonThem>(new Map());
  const da = layTl().apps ?? [];
  const k = boDau(go);
  const daCo = (t: string) => da.some((a) => khoaApp(a.ten) === khoaApp(t));
  const [may, setMay] = useState<MayApp[]>([]);           // app thật trên máy đã ghép của bé — chưa ghép / lỗi tải ⇒ rỗng
  useEffect(() => { const con = layTl().conId; if (con) taiAppCuaCon(con).then(setMay, () => setMay([])); }, []);
  const goiY = goiYAppConLai(da.map((a) => a.ten));
  // app gợi ý (chế độ mặc định theo nhóm) trước, rồi app thật trên máy của bé, rồi danh mục Lần đầu; trùng tên ⇒ giữ bản đứng trước
  // app máy: chế độ mặc định lấy theo danh mục Lần đầu khi có (Scratch, Từ điển… = Không trừ sao), không có ⇒ Trừ sao; dòng phụ «trên <máy>» KHÔNG dùng để tìm
  const { nguon, tuMay } = useMemo(() => {
    const m = new Map<string, MucThem>(), tuMay = new Set<string>();
    const dm = new Map(DM_APP.map((a) => [khoaApp(a.ten), a]));
    for (const a of tatCaGoiYApp()) m.set(khoaApp(a.ten), mucGoiYApp(a, a.nhom));
    for (const x of may) for (const a of x.ds) {
      const kk = khoaApp(a.ten), y = dm.get(kk);
      if (kk && !m.has(kk) && !laAppHeThong(a) && !a.trinhDuyet) {
        m.set(kk, { k: kk, ten: a.ten, phu: `trên ${x.ten}`, anh: a.icon, ic: icCuaApp(`${a.ten} ${a.muc}`), nhom: nhomCua(y ? tinhGioDm(y) : true) });
        tuMay.add(kk);
      }
    }
    for (const a of DM_APP) if (!m.has(khoaApp(a.ten))) m.set(khoaApp(a.ten), { k: khoaApp(a.ten), ten: a.ten, phu: a.phu, ic: icCuaApp(`${a.ten} ${a.phu}`), nhom: nhomCua(tinhGioDm(a)) });
    return { nguon: [...m.values()], tuMay };
  }, [may]);
  // khớp đúng tên trước, rồi tên bắt đầu bằng chữ gõ, rồi chứa chữ gõ; tối đa 20 dòng (máy có hàng trăm app)
  // so theo khoaApp (bỏ dấu, khoảng trắng, ký hiệu) — «Photo math» khớp Photomath, cùng khoá với dòng «Đúng tên Ba Mẹ gõ» bên dưới
  const q = khoaApp(go.trim());
  const khop = q ? nguon.filter((a) => khoaApp(a.ten).includes(q) || (!tuMay.has(a.k) && khoaApp(a.phu).includes(q)))
    .sort((a, b) => Number(khoaApp(b.ten) === q) - Number(khoaApp(a.ten) === q) || Number(khoaApp(b.ten).startsWith(q)) - Number(khoaApp(a.ten).startsWith(q)))
    .slice(0, 20) : [];
  const goTen = go.trim().slice(0, 60);
  const kq: MucThem[] = [
    ...khop,
    ...(k && !khop.some((a) => khoaApp(a.ten) === khoaApp(goTen)) ? [{ k: khoaApp(goTen) || goTen, ten: goTen, phu: "Đúng tên Ba Mẹ gõ", ic: icCuaApp(go), nhom: nhomCua(true) }] : []),
  ].filter((m) => !daCo(m.ten));
  const trongGoiY = new Set(goiY.flatMap((g) => g.ds.map((a) => khoaApp(a.ten))));
  const nhac = !k && !chon.size && goiY.length ? "Chạm ＋ ở app muốn thêm, hoặc gõ tên app để tìm" : nhacThem(chon, "app", { go, soKq: kq.length });
  const ve = () => (router.canGoBack() ? router.back() : router.replace("/thiet-lap/app"));
  const luu = () => {
    const moi: AppChon[] = [...da, ...[...chon.values()].filter(({ m }) => !daCo(m.ten)).map(({ m, nhom }) => ({ ten: m.ten, tinhGio: nhom === "tinh_phut" }))];
    datTl({ apps: moi });
    ve();
  };
  return (
    <Man dau={<>
      <DauMan ve="/thiet-lap/app" phai={<ThanhBuoc5 dang={5} />} />
      <Chu kieu="rat" co={22} dong={1} style={{ letterSpacing: -0.4, marginHorizontal: 20, marginBottom: 8 }}>{`Thêm app cho ${ten}`}</Chu>
      <OTim gia={go} doi={setGo} khongKinh nhan="Tên app" goiY="Gõ tên app, ví dụ Photomath" />
    </>} day={<><DongNhacThem chu={nhac} /><Nut thu chu={chuNutThem(chon, "app")} rong tat={!chon.size} bam={luu} /></>}>
      {!k && goiY.length ? <>
        <GoiYAppTheoNhom tieu={`Gợi ý cho ${ten}`} nhom={goiY} chon={chon} doi={(m) => setChon(bamChonThem(m))} datNhom={(m, n) => setChon(datNhomThem(m, n))} />
        {/* app đã chọn từ ô tìm (không nằm trong gợi ý) ⇒ khối «Đã chọn» để còn thấy / bỏ chọn */}
        {[...chon.keys()].some((x) => !trongGoiY.has(x)) ? (
          <KetQuaThem go="" kq={[]} chon={new Map([...chon].filter(([x]) => !trongGoiY.has(x)))} doi={(m) => setChon(bamChonThem(m))} datNhom={(m, n) => setChon(datNhomThem(m, n))} trong="" chuaGo="" />
        ) : null}
      </> : (
        <KetQuaThem go={go} kq={kq} chon={chon} doi={(m) => setChon(bamChonThem(m))} datNhom={(m, n) => setChon(datNhomThem(m, n))}
          trong="Chưa thấy app nào. Gõ đúng tên app trên máy con."
          chuaGo={`Gõ tên app ${ten} sẽ dùng. App chưa thêm thì con chưa mở được — con xin Ba Mẹ.`} />
      )}
    </Man>
  );
}
