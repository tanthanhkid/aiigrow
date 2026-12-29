// «App của <con>» / «Web của <con>» và màn một app / một trang (bàn bm-ung-dung, cập nhật 20/11 — #490):
//  · DsMucCon (them-g7g1cel5@v11 · bm2-web@v19): thẻ con xin theo khuôn them-a4nqjrmp (Trừ sao | Không trừ sao, «Bỏ qua»), HAI NHÓM — «● Trừ sao» ĐỨNG TRƯỚC
//    rồi «● Không trừ sao» (lib/ds-chung › HaiNhomMuc), dòng phụ «Hôm nay N phút», «Đã bỏ qua N lời xin · Xem ›», nút «+ Thêm app / trang web cho <con>» ghim đáy.
//  · MotMuc (bm2-app-web@v20 · them-2nupeqju): chi tiết dùng chung với Lần đầu «Đổi app / web đã thêm» — lib/ds-chung › ChiTietMuc.
//  · #1018 «Web của <con>»: lời xin tệp trên máy (kieu tep) cùng chỗ lời xin web + nhóm «Tệp trên máy» (tệp đã cho, «Gỡ» = con/:id/tep/go).
//    Đọc: GET con/:id/danh-sach. Ghi: danh-sach/doi · danh-sach/bo · POST danh-sach (mục chưa có — thẻ «app mới»).
import { useEffect, useState } from "react";
import { Redirect, router } from "expo-router";
import { View } from "react-native";
import { bm, laChiXem, type GiaDinh, type ThongKeWeb } from "./api";
import { boKhoiDs, doiNhom, goTep, hangCua, napBoQua, napDanhSach, phuHomNay, themVaoDs, type DongDs, type Kieu, type Nhom, type XinDs } from "./app-web";
import { ChiTietMuc, HaiNhomMuc } from "./ds-chung";
import type { YeuCauMoi } from "./hang-ngay";
import { laAppWeb, TheXin } from "./hom-nay-xin";
import { HangBoQua, icCuaApp, veHoac } from "./ui-bm3";
import { BaoLoi, ChoTai, Chu, M, Man, Nut, The, useHoanTac, useLam, useTai, type TenIcon } from "./ui";
import { chuPhut } from "@/lib/chu-phut";
import { quyenToi, tenGoi } from "./hang-ngay";
import { ChipChonBe } from "./ui-chung";
import { datBeDangChon } from "./chon-be";

/** Icon một mục trong DANH SÁCH: trang / app xem video (YouTube, Netflix, TikTok) = máy quay, trang web khác không rõ loại = sách. */
export const icMuc = (ten: string, kieu: Kieu): TenIcon => {
  if (/youtube|netflix|tiktok|video|phim/i.test(ten)) return "camera";
  const i = icCuaApp(ten); return kieu === "web" && i === "web" ? "sach" : i;
};

/** Lời xin của danh sách (XinDs) ⇒ dạng lời xin của TheXin (cùng một khuôn thẻ ở Trang chủ, «<Con> đang xin phép», tab App & web, danh sách App / Web). */
export const xinThanhYc = (y: XinDs, con: { id: string; ten: string }): YeuCauMoi => ({
  id: y.id, child_id: con.id, ten_con: con.ten, loai: y.loai, phut: null, gia_tri: y.muc ?? y.ten, ten_app: y.ten, ly_do: y.lyDo ?? "", ky_boi: y.kyBoi, cai_app_duoc: y.caiAppDuoc, created_at: y.luc, het_han: y.luc });

const khoa = (t: string) => t.trim().toLowerCase();

export function DsMucCon(p: Parameters<typeof DsMucConTrong>[0]) {
  // #661: mở thẳng/tải lại không có ?con ⇒ về màn chọn bé thay vì «Không thấy hồ sơ Con»
  if (!p.con) return <Redirect href="/chan" />;
  return <DsMucConTrong key={p.con} {...p} />;
}

/** #1134: chip chọn bé chuẩn dưới tiêu đề «App / Web của <bé>» — đổi bé thì mở danh sách của bé đó và thành bé dùng chung mọi tab.
 *  Mở từ ?con= (tab App & web, Hôm nay) ⇒ bé đó thành bé chung. Nhà một bé ⇒ không vẽ. */
function ChipBeDs({ con, kieu }: { con: string; kieu: Kieu }) {
  const g = useTai(() => bm.goi<GiaDinh>("gia-dinh"), "tab:chan");
  const coBe = !!g.d?.con.some((x) => x.id === con);
  useEffect(() => { if (coBe) datBeDangChon(con); }, [coBe, con]);
  if (!g.d || g.d.con.length < 2) return null;
  return <ChipChonBe ds={g.d.con.map((x) => ({ ...x, ten: tenGoi(x.ten) }))} chon={con} doi={(x) => {
    if (!x || x.id === con) return;
    datBeDangChon(x.id);
    router.replace(kieu === "web" ? `/web/${x.id}` as never : { pathname: "/ung-dung", params: { con: x.id } });
  }} />;
}
function DsMucConTrong({ con, kieu }: { con: string; kieu: Kieu }) {
  const { d, loi, matMang, tai } = useTai(async () => {
    // «Đã bỏ qua N lời xin» đếm ĐÚNG loại của màn (app / web) — danh-sach chỉ trả tổng ⇒ đọc danh sách bỏ qua của Con
    // #752: các trang hệ thống luôn mở (Teams, Zoom, Office…) — chỉ màn Web cần; lỗi thì ẩn mục này (không chặn màn)
    const [ds, xem, bq, heThong] = await Promise.all([napDanhSach(con), laChiXem(), napBoQua(con).catch(() => null),
      kieu === "web" ? bm.goi<ThongKeWeb>(`con/${con}/web?ngay=1`).then((w) => w.heThong ?? []).catch(() => [] as string[]) : Promise.resolve([] as string[])]);
    // #1018: «Gỡ» tệp đã cho là đổi cài đặt — chỉ Ba Mẹ (người trông giúp: máy chủ 403)
    const baMe = kieu === "web" && (ds.tep ?? []).length ? (await quyenToi().catch(() => null)) === "ba_me" : false;
    return { ds, xem, heThong, baMe, soBoQua: bq ? bq.ds.filter((x) => x.kieu === kieu).length : 0 };
  });
  const { lam, loi: loiLam, dangChay } = useLam();
  const { noi } = useHoanTac();   // #996: nhận câu «Đã thêm …» từ màn Thêm app (baoKhiVe)
  const web = kieu === "web";
  const ve = () => veHoac(`/chan?con=${con}`);
  const chips = <ChipBeDs con={con} kieu={kieu} />;
  if (!d) return <Man lui={{ chu: "", bam: ve }} tieu={web ? "Web của con" : "App của con"}>{chips}<ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const ten = d.ds.con.ten;
  const tat = hangCua(d.ds, kieu);
  const xin = d.ds.dangXin.filter((y) => y.kieu === kieu || (web && y.kieu === "tep"));
  const tep = web ? d.ds.tep ?? [] : [];
  const mo = (h: DongDs) => router.push({ pathname: web ? "/web/trang" : "/ung-dung/app", params: { con, ten: h.ten } });
  return (
    <Man lui={{ chu: "", bam: ve }} tieu={`${web ? "Web" : "App"} của ${ten}`} tai={tai} vongTai noi={noi}
      day={d.xem ? undefined : (
        <Nut thu chu={web ? `+ Thêm trang web cho ${ten}` : `+ Thêm app cho ${ten}`} rong
          bam={() => router.push({ pathname: web ? "/web/them" : "/ung-dung/them", params: { con } })} />
      )}>
      {chips}
      <BaoLoi loi={loiLam} />
      {xin.map((y) => (
        <The key={y.id} style={{ paddingVertical: 2 }}>
          <TheXin y={xinThanhYc(y, d.ds.con)} may={y.may} lam={(fn) => lam(fn)} dang={dangChay} dangXin truc={laAppWeb({ loai: y.loai })}
            phu={`${y.ten ?? y.muc ?? (web ? "Trang" : "App")} chưa có trong danh sách được mở`} />
        </The>
      ))}
      {tep.length ? (
        <The>
          <Chu kieu="rat" co={15} mau={M.chu}>Tệp trên máy</Chu>
          <Chu kieu="dam" co={13} mau={M.chu3} style={{ marginTop: 4 }}>{`Tệp bài học ${ten} đã xin và Ba Mẹ cho mở. Tệp bị sửa hoặc thay thì máy chặn lại.`}</Chu>
          {tep.map((x, i) => (
            <View key={x.url} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: M.vien, marginTop: i ? 0 : 6 }}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Chu kieu="rat" co={15} dong={1}>{x.ten}</Chu>
                <Chu kieu="dam" co={12.5} mau={M.chu3} dong={2}>{x.duong}</Chu>
              </View>
              {!d.baMe ? null : <Nut chu="Gỡ" loai="vien" nho dangChay={dangChay} nhanDoc={`Gỡ tệp ${x.ten}`} bam={() => lam(async () => { await goTep(con, { url: x.url }); await tai(); })} />}
            </View>
          ))}
        </The>
      ) : null}
      {!tat.length ? (
        <Chu kieu="dam" co={14} mau={M.chu3} style={{ marginHorizontal: 6 }}>
          {`Chưa có ${web ? "trang" : "app"} nào trong danh sách. ${web ? "Trang" : "App"} chưa thêm thì ${ten} chưa mở được — con muốn dùng sẽ xin Ba Mẹ.`}
        </Chu>
      ) : null}
      <HaiNhomMuc ds={tat.map((h) => ({ k: `${h.ten}|${h.muc.join(",")}`, ten: h.ten, phu: phuHomNay(h, web), nhom: h.nhom,
        ic: icMuc(`${h.ten} ${h.muc.join(" ")}`, kieu), bam: d.xem ? undefined : () => mo(h) }))} />
      {!web && tat.length ? (
        <Chu kieu="dam" co={12.5} mau={M.chu3} style={{ marginHorizontal: 6 }}>
          {d.ds.tamNghi ? `Đang «Mở hết»: ${ten} mở được mọi app. Danh sách giữ nguyên, bật «Theo danh sách» là dùng tiếp.`
            : `${ten} chỉ mở được ${tat.length} app này${hangCua(d.ds, "web").length ? ", cùng các trang web trong mục Web" : ""}. Bấm vào app để đổi loại hoặc bỏ khỏi danh sách.`}
        </Chu>
      ) : null}
      {web && d.heThong.length ? (
        <The>
          <Chu kieu="rat" co={15} mau={M.chu}>Luôn mở theo hệ thống</Chu>
          <Chu kieu="dam" co={13} mau={M.chu3} style={{ marginTop: 4 }}>
            {`Những trang này thường được mở trên máy của ${ten}, dù không có trong danh sách ở trên — để học online và họp lớp không bị cắt giữa chừng. Chỉ để xem, không đổi được.`}
          </Chu>
          <Chu kieu="dam" co={14} mau={M.chu2} style={{ marginTop: 8 }}>{d.heThong.join(" · ")}</Chu>
        </The>
      ) : null}
      {d.soBoQua ? <HangBoQua so={d.soBoQua} bam={() => router.push({ pathname: "/bo-qua", params: { con, kieu } })} /> : null}
    </Man>
  );
}

/** Một app / một trang trong danh sách. `muc` (không bắt buộc) = định danh khi mục CHƯA có trong danh sách (thẻ «app mới» Trang chủ ⇒ thêm mới).
 *  `caNha`: thẻ «app mới» của cả nhà (không kèm con) ⇒ ghi luật cả nhà (POST luat không `con`, loai tinh_phut | khong_tinh_phut) — mọi bé + máy chung. */
export function MotMuc(p: Parameters<typeof MotMucTrong>[0]) {
  // #661: mở thẳng/tải lại không có ?con ⇒ về màn chọn bé thay vì «Không thấy hồ sơ Con»
  if (!p.con) return <Redirect href="/chan" />;
  return <MotMucTrong {...p} />;
}
function MotMucTrong({ con, kieu, ten, muc, caNha }: { con: string; kieu: Kieu; ten: string; muc?: string; caNha?: boolean }) {
  const { d, loi, matMang, tai } = useTai(async () => {
    const [ds, xem] = await Promise.all([napDanhSach(con), laChiXem()]);
    return { ds, xem };
  });
  const [chon, setChon] = useState<Nhom | null>(null);
  const { lam, loi: loiLam, dangChay } = useLam();
  const web = kieu === "web";
  const ve = () => veHoac(web ? `/web/${con}` : `/ung-dung?con=${con}`);
  if (!d) return <Man lui={{ chu: "", bam: ve }} tieu={ten}><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const tenCon = d.ds.con.ten;
  const h = caNha ? undefined : hangCua(d.ds, kieu).find((x) => khoa(x.ten) === khoa(ten) || (!!muc && x.muc.includes(muc)));
  const nhom = chon ?? h?.nhom ?? null;
  const luu = () => lam(async () => {
    if (!nhom) return;
    if (caNha) await bm.goi("luat", { muc: muc ?? ten, ten, loai: nhom });
    else if (!h) await themVaoDs(con, [{ nhom, kieu, ...(muc ? { muc, ten } : { ten }) }]);
    else if (nhom !== h.nhom) await doiNhom(con, h, nhom);
    ve();
  });
  const bo = () => lam(async () => { if (h) await boKhoiDs(con, h); ve(); });
  const phu = caNha ? "Áp cho cả nhà · mọi bé" : h ? (h.phutHomNay ? `Hôm nay đã ${web ? "vào" : h.nhom === "tinh_phut" ? "chơi" : "dùng"} ${chuPhut(h.phutHomNay)}` : `Hôm nay chưa ${web ? "vào" : "dùng"}`)
    : "Chưa có trong danh sách";
  return (
    <Man lui={{ chu: "", bam: ve }} tieu={caNha ? `${web ? "Web" : "App"} của cả nhà` : `${web ? "Web" : "App"} của ${tenCon}`}>
      <ChiTietMuc ten={ten} phu={phu} ic={icMuc(`${ten} ${muc ?? ""}`, kieu)} nhom={nhom} doi={setChon} tat={d.xem} luu={luu} bo={h ? bo : undefined}
        loi={loiLam} dangChay={dangChay}
        ghiChu={h?.theoCaNha ? `Mục này đang theo danh sách cả nhà — đổi ở đây chỉ áp cho ${tenCon}.` : null} />
    </Man>
  );
}
