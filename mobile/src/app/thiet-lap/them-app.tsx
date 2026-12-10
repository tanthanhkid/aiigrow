// Lần đầu · bước 5 «Thêm app cho <con>» (bàn bm-thiet-lap-con: them-at57ypdc@v9 — #490): CÙNG khối với Thêm app của Hằng ngày (lib/ds-chung › KetQuaThem), khác chỉ ở
// thanh bước 5 trên đầu. Ô tìm trơn, «Kết quả cho «…»», chạm dòng ⇒ chọn (✓ navy) và ngay dưới hiện «<app> có trừ sao không?» (2 ô nhóm lớn); nút đáy vàng
// «Thêm <app> · <nhóm>» ghi vào lib/thiet-lap (layTl().apps) rồi về màn app. App đã thêm không hiện lại. ?q= điền sẵn ô tìm (từ «Gợi ý cho <con>»).
// App ngoài danh mục (Ba Mẹ gõ tên) mặc định «Trừ sao», gửi theo tên; máy chủ khớp với app thật máy Con báo.
// #1155: ô tìm trống ⇒ «Gợi ý cho <con>» theo 4 nhóm (lib/goi-y-app); chạm ＋ ⇒ chọn, chế độ mặc định theo nhóm, đổi được. Tìm khớp cả danh mục lẫn danh sách gợi ý.
import { useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { DM_APP } from "@/lib/danh-muc-lan-dau";
import { DauMan } from "@/lib/lan-dau";
import { goiYAppConLai, khoaApp, tatCaGoiYApp } from "@/lib/goi-y-app";
import { GoiYAppTheoNhom, mucGoiYApp } from "@/lib/goi-y-app-ui";
import { boDau, tinhGioDm } from "@/lib/lan-dau-ds";
import { bamChonThem, chuNutThem, datNhomThem, DongNhacThem, KetQuaThem, nhacThem, type ChonThem, type MucThem } from "@/lib/ds-chung";
import { icCuaApp, OTim } from "@/lib/ui-bm3";
import { ThanhBuoc5 } from "@/lib/ui-s3";
import { datTl, layTl, nhomCua, type AppChon } from "@/lib/thiet-lap";
import { Chu, Man, Nut } from "@/lib/ui";

export default function ThemApp() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const ten = layTl().tenCon ?? "con";
  const [go, setGo] = useState(q ?? "");
  const [chon, setChon] = useState<ChonThem>(new Map());
  const da = layTl().apps ?? [];
  const k = boDau(go);
  const daCo = (t: string) => da.some((a) => boDau(a.ten) === boDau(t));
  const goiY = goiYAppConLai(da.map((a) => a.ten));
  // app gợi ý (chế độ mặc định theo nhóm) trước, rồi danh mục Lần đầu; trùng tên ⇒ giữ bản gợi ý
  const nguon = useMemo(() => {
    const m = new Map<string, MucThem>();
    for (const a of tatCaGoiYApp()) m.set(khoaApp(a.ten), mucGoiYApp(a, a.nhom));
    for (const a of DM_APP) if (!m.has(khoaApp(a.ten))) m.set(khoaApp(a.ten), { k: khoaApp(a.ten), ten: a.ten, phu: a.phu, ic: icCuaApp(`${a.ten} ${a.phu}`), nhom: nhomCua(tinhGioDm(a)) });
    return [...m.values()];
  }, []);
  const khop = k ? nguon.filter((a) => boDau(a.ten).includes(k) || boDau(a.phu).includes(k)) : [];
  const goTen = go.trim().slice(0, 60);
  const kq: MucThem[] = [
    ...khop,
    ...(k && !khop.some((a) => boDau(a.ten) === k) ? [{ k: khoaApp(goTen) || goTen, ten: goTen, phu: "Đúng tên Ba Mẹ gõ", ic: icCuaApp(go), nhom: nhomCua(true) }] : []),
  ].filter((m) => !daCo(m.ten));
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
      {!k && goiY.length ? (
        <GoiYAppTheoNhom tieu={`Gợi ý cho ${ten}`} nhom={goiY} chon={chon} doi={(m) => setChon(bamChonThem(m))} datNhom={(m, n) => setChon(datNhomThem(m, n))} />
      ) : (
        <KetQuaThem go={go} kq={kq} chon={chon} doi={(m) => setChon(bamChonThem(m))} datNhom={(m, n) => setChon(datNhomThem(m, n))}
          trong="Chưa thấy app nào. Gõ đúng tên app trên máy con."
          chuaGo={`Gõ tên app ${ten} sẽ dùng. App chưa thêm thì con chưa mở được — con xin Ba Mẹ.`} />
      )}
    </Man>
  );
}
