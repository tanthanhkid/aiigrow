// «Hôm nay» — Trang chủ Ba Mẹ (thiết kế chốt 14/11: bm-hang-ngay/14 «Trang chủ gọn: để ý + App & web», 02 «máy đang khoá», 04 «máy con mất mạng»,
// 13/03 nhà nhiều con — luật N8 docs/KE-HOACH-KHOP-THIET-KE-1411.md: Trang chủ KHÔNG lặp tab):
//  1. Thẻ con: đang làm gì (chip → máy) · SỐ SAO (15/11 #263–#266, lib/so-sao: «⭐ 30 sao» · «còn 10 sao = 10 phút chơi» + «Đang nợ Ba Mẹ 20 sao» ·
//     «⭐ −20 sao» + «Đang nợ Ba Mẹ 20 sao · sao nhiệm vụ trả nợ trước ›» → Ví sao) · «Khoá mọi máy» rộng hết thẻ (#421 — cho vay chỉ ở thẻ «Con xin vay … sao»).
//     Máy đang khoá (them-0kwhgpq6): «Laptop, iPad đã khoá» · «Mở lại lúc HH:MM» · «Đang khoá · còn N sao = N phút ›» · «Mở khoá ngay» rộng hết thẻ (#421).
//     #1134 (Nghi 10/12): bỏ dải avatar — chip chọn bé chuẩn dưới tiêu đề (cả khi máy khoá / mất mạng), bé dùng chung mọi tab. Bỏ vạch quỹ phút, «Giờ dùng máy» (bm2-gio đã bỏ).
//  2. «Cần Ba Mẹ để ý N» — #1280: tối đa 3 dòng mới nhất (máy chủ cũ không có mốc giờ ⇒ gấp nhất trước) + «Xem tất cả N thông báo ›» (→ Thông báo): máy mất mạng (+ «Lấy mã mở máy») › lời xin của con (Không cho / Cho vay N sao;
//     máy đang khoá ⇒ «Xin mở khoá máy · chơi vẫn trừ sao» Không cho / Mở khoá)
//     › máy chưa được bảo vệ › quên PIN › cảnh báo › app mới chờ xếp. N = tổng các mục của con này.
//  3. «<Con> đã dùng gì hôm nay · Xem hết ›» (khớp bàn bm2-trang-chu@v35, #325): ≤ 4 app / web mới nhất (GET con/:id/hom-nay — cùng nguồn màn
//     «<Con> đã dùng gì» them-c95l1cwc): giờ · ô icon · tên + máy · viên «−39 sao» (Trừ sao, 1 sao = 1 phút) / «10 phút» (Không trừ sao).
//     Bỏ khối «App & web của <Con>» + ô «Trừ sao» (bàn v29+ đã chuyển sang tab App & web) và chip «Roblox · Laptop ›» ở thẻ đầu (bàn không còn).
//  4. «<Con> vừa làm xong N · Việc & quà ›» (bàn v35 17/11: tab Nhiệm vụ đổi tên «Việc & quà») (≤ 3 việc chờ duyệt / tự cộng hôm nay) → màn bằng chứng;
//     «Xem và duyệt N việc».
// Máy đang khoá (them-0kwhgpq6@v9): thẻ đầu nền xám, Grow «ngu», nhãn «Laptop, iPad đã khoá» (không bấm), «… còn N sao = N phút ›» → Máy của con.
// Bỏ so với 05/11 (N8): danh sách nhiệm vụ hôm nay (tab Việc & quà), «Cài cho con», «Con khác»
// (chip đổi con ở đầu màn đã đủ; hồ sơ con mở từ tab Cả nhà / Báo cáo).
// Người trông giúp vẫn khoá máy / cho vay sao / trả lời lời xin (máy chủ cho phép — quyen.ts › trongGiupDuoc).
import { memo, useMemo, useState } from "react";
import { router, useLocalSearchParams } from "expo-router";
import { Pressable, useWindowDimensions, View } from "react-native";
import { bm, type AppChuaXep, type CanhBao, type GiaDinh, type PhienDang, type TuanThuMay } from "@/lib/api";
import { ChuongTb } from "@/lib/chuong-tb";
import { moLaiMay } from "@/lib/khoa-may";
import {
  BangKhoaMay, chiXemKeHoach, HangViec, hinhNv, icMay, SaoVien, tenGoi, TieuMuc,
  type ChoDuyetMoi, type ConCt, type LuatDem, type NhiemVuMoi, type QuyCon,
} from "@/lib/hang-ngay";
import { tenMayXin, TheXin } from "@/lib/hom-nay-xin";
import { mayCuaCon } from "@/lib/may-nhieu-con";
import { denMuc } from "@/lib/ke-hoach";
import { xemViecCuaCon } from "@/lib/nv-tab";
import { NhacRutLai } from "@/lib/rut-lai";
import { mayCanDeY } from "@/lib/trang-thai-may";
import { cauNo, saoTu } from "@/lib/so-sao";
import { OLomIcon } from "@/lib/ui-viec";
import { DauTroi, HangChonBe } from "@/lib/ui-chung";
import { useBeDangChon } from "@/lib/be-dang-chon";
import { icDung, nhanDung, type HomNayDung } from "@/lib/da-dung";
import { demViecRiengBe, mucCuaCon, type MucCanDeY } from "@/lib/s3";
import { tieuTheChinh } from "@/lib/tieu-the-chinh";
import { BaoLoi, CanhGiua, ChoTai, Chu, DauSach, gioPhut, IconNet, M, Man, Nhan, Nut, Rob, The, useHoanTac, useLam, useTai, type TenIcon } from "@/lib/ui";
import Svg, { Circle } from "react-native-svg";
import { HERO } from "@/lib/clay";

// Robot Grow 3D ở thẻ đầu (Bàn bm2-trang-chu v44 `.rob`: cao 104, sát mép phải, trên 8; máy khoá = Grow «ngủ», còn lại = Grow chỉ tay — #509).
// Chữ chừa 96 bên phải (Bàn `.trai{margin-right:96px}`) = phần Grow nằm trong thẻ.
const ROB_CO = 104, ROB_PHAI = 0, ROB_TREN = 8, CHUA_ROB = 96;
// máy khoá: nhãn «Laptop, iPad đã khoá» (cao 32) + khoảng 10 trên khối tiêu đề; không khoá: khối tiêu đề ở ngay lề trên thẻ (16)
const NHAN_CAO = 32;
/** #1251: màn hẹp (320px) — chip «<máy> · Đã khoá» và hai nút hero không đủ chỗ cạnh Grow ⇒ bố cục hẹp (dưới ngưỡng này). */
const HEP = 360;
/** nền thẻ lời xin (bàn .de-y) */
const NEN_XIN = M.chonSoft;
const THU = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
/** Giờ máy tự khoá khi hết sao: bây giờ + số phút còn. */
/** Giờ máy tự khoá (mốc kế tiếp, trong vài giờ tới) — chỉ «HH:MM», không kèm ngày kể cả qua nửa đêm: nút «Tự khoá lúc … ›» giữ một dòng ở 320px. */
const gioHetSao = (phut: number, bayGio = Date.now()) => {
  const t = new Date(bayGio + phut * 60000);
  return `${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
};
/** #1278 (Bàn chip-ngay): «Thứ Ba 3/11». */
const ngayHomNay = () => { const t = new Date(); return `${THU[t.getDay()]} ${t.getDate()}/${t.getMonth() + 1}`; };
/** «21:30» → phút trong ngày. */

export default function HomNay() {
  const { d, loi, matMang, tai } = useTai(async () => {
    const [g, cd, cb, choi, tt, luat, cdy, nvTat] = await Promise.all([
      bm.goi<GiaDinh>("gia-dinh"), bm.goi<ChoDuyetMoi>("cho-duyet").catch(() => null), bm.goi<{ ds: CanhBao[] }>("canh-bao").catch(() => null),
      bm.goi<{ ds: PhienDang[] }>("phien-dang").catch(() => null), bm.goi<{ ds: TuanThuMay[] }>("tuan-thu?nhe=1").catch(() => null),
      // app mới chưa xếp loại vẫn là việc chờ Ba Mẹ (issue #70 §2.3) ⇒ một mục «Cần Ba Mẹ để ý»; ds = luật để đếm «N app được mở»
      bm.goi<{ ds: LuatDem[]; chuaXep: AppChuaXep[] }>("luat").catch(() => null),
      // «Cần Ba Mẹ để ý» của máy chủ (mất mạng, quên PIN…) — máy chủ cũ không có ⇒ bỏ qua
      bm.goi<{ ds: MucCanDeY[]; soTheoCon?: Record<string, number>; soCaNha?: number }>("can-de-y").catch(() => null),
      // #1278: việc đang bật của cả nhà — tổng việc hôm nay từng bé (vòng tiến độ quanh avatar + chip «x/y việc» trong dải trời); lỗi ⇒ chỉ đếm việc đã thấy
      bm.goi<{ ds: NhiemVuMoi[] }>("nhiem-vu").catch(() => null),
    ]);
    return { g, cd, cb: (cb?.ds ?? []).filter((x) => !x.da_doc), choi: choi?.ds ?? [], tt: tt?.ds ?? [], luat: luat?.ds ?? [], appMoi: luat?.chuaXep ?? [], cdy: cdy?.ds ?? [], cdyOk: !!cdy?.soTheoCon, soTheoCon: cdy?.soTheoCon ?? {}, soCaNha: cdy?.soCaNha ?? 0, nvDs: nvTat?.ds ?? [],
      chiXemKh: await chiXemKeHoach(cdy?.ds) };
  });
  // #1134: bé đang chọn dùng chung Hôm nay · Việc & quà · App & web · Báo cáo · Chờ duyệt, nhớ qua tải lại / mở lại app; ?con= (thông báo) thắng một lần
  const { con: conVao } = useLocalSearchParams<{ con?: string }>();
  const [chon, datChon] = useBeDangChon(d?.g.con, conVao);
  const { bao, noi } = useHoanTac();
  // #1278 (Bàn Trang chủ .dau-trang): dải trời buổi sáng — «Hôm nay» 30 + chip «Thứ Ba 3/11 · 10/18 việc» (việc hôm nay cả nhà) + chuông.
  // #1302 (Bàn bm2-trang-chu .troi: dải chỉ tiêu đề + chip + chuông): hàng chọn bé nằm DƯỚI dải, không trong dải ⇒ dải cao bằng các tab khác
  const viec = d ? tienDoViec(d) : null;
  const tong = viec ? Object.values(viec).reduce((a, x) => ({ xong: a.xong + x.xong, tong: a.tong + x.tong }), { xong: 0, tong: 0 }) : null;
  const dau = () => (
    <DauTroi tieu="Hôm nay" chip={ngayHomNay()} chipDam={tong && tong.tong ? `${tong.xong}/${tong.tong} việc` : null} phai={<ChuongTb troi />} />
  );
  if (!d) return <View style={{ flex: 1 }}><Man troi>{dau()}<ChoTai loi={loi} matMang={matMang} tai={tai} /></Man></View>;
  if (!d.g.con.length) {
    return (
      <View style={{ flex: 1 }}>
        <Man troi>{dau()}
          <CanhGiua lv="canh-trong" tieu="Chưa có con nào" loi="Thêm hồ sơ con đầu tiên để bắt đầu.">
            <Nut chu="Thêm con" ic="cong" bam={() => router.push("/thiet-lap/ten-con" as never)} />
          </CanhGiua>
        </Man>
      </View>
    );
  }
  const c = d.g.con.find((x) => x.id === chon) ?? d.g.con[0];
  return (
    <View style={{ flex: 1 }}>
      <Man troi tai={tai} vongTai noi={noi}>
        {/* #1263 (Bàn Trang chủ): hàng chọn bé hình tròn + sao dưới tên (chung với Nhật ký, Giao việc — lib/ui-chung › HangChonBe); bé dùng chung mọi tab (lib/be-dang-chon) */}
        {/* #1432: số góc trên vòng tròn = mọi việc của riêng bé đó đang chờ Ba Mẹ (can-de-y lỗi / máy chủ cũ ⇒ chỉ số lời xin); #1278: vòng tiến độ việc hôm nay quanh avatar; #1302: hàng ngay dưới dải trời (Bàn .hang) */}
        {dau()}
        {d.g.con.length > 1 ? <HangChonBe ds={d.g.con.map((x) => ({ ...x, ten: tenGoi(x.ten) }))} chon={c.id} doi={(x) => x && datChon(x.id)}
          so={Object.fromEntries(d.g.con.map((x) => [x.id, d.cdyOk ? demViecRiengBe(d.cdy, x.id) : x.yeuCauCho ?? 0]))} nhanSo="việc chờ Ba Mẹ"
          tienDo={Object.fromEntries(d.g.con.map((x) => { const v = viec?.[x.id]; return [x.id, v?.tong ? v.xong / v.tong : 0]; }))} /> : null}
        {/* #966: vừa «Mang các bé theo» / «Bỏ nhà cũ» — còn hạn 7 ngày ⇒ một dòng nhắc dẫn tới «Về lại nhà cũ» (tab Cả nhà) */}
        <NhacRutLai lan={d} />
        <BangCon key={c.id} conId={c.id} d={d} taiLai={tai} bao={bao} />
      </Man>
    </View>
  );
}

type DuLieu = { g: GiaDinh; cd: ChoDuyetMoi | null; cb: CanhBao[]; choi: PhienDang[]; tt: TuanThuMay[]; luat: LuatDem[]; appMoi: AppChuaXep[]; cdy: MucCanDeY[]; cdyOk: boolean; soTheoCon: Record<string, number>; soCaNha: number; nvDs: NhiemVuMoi[]; /** #1463: chỉ trông con ⇒ kế hoạch chỉ xem */ chiXemKh: boolean };

/** #1278: việc hôm nay từng bé — xong = nhiemVuXong (gia-dinh); tổng = việc mỗi ngày đang bật giao cho bé (hoặc cả nhà), ít nhất xong + đang chờ duyệt
 *  (cùng cách đếm ô «x/y việc · Đã làm» của thẻ đầu). */
function tienDoViec(d: Pick<DuLieu, "g" | "cd" | "nvDs">) {
  return Object.fromEntries(d.g.con.map((c) => {
    const xong = c.nhiemVuXong ?? 0;
    const cho = (d.cd?.nhiemVu ?? []).filter((x) => x.child_id === c.id).length;
    const bat = d.nvDs.filter((x) => x.bat && (!x.lap_lai || x.lap_lai === "hang_ngay") && (!x.giao_cho || x.giao_cho === c.id)).length;
    return [c.id, { xong, tong: Math.max(xong + cho, bat) }];
  })) as Record<string, { xong: number; tong: number }>;
}
/** Một mục «Cần Ba Mẹ để ý» (không phải lời xin — lời xin vẽ bằng TheXin). */
type MucDeY = { id: string; ic: TenIcon; tieu: string; phu: string; nut: string; den: string; maMay?: string; luc?: string; /** #1463: kế hoạch con gửi ⇒ thêm nút «Xem và duyệt» */ keHoach?: boolean };
/** #1280: một dòng «Cần Ba Mẹ để ý» trên Trang chủ — mục (máy mất mạng / quên PIN / cảnh báo…) hoặc lời xin của con. */
type DongDeY<Y> = { loai: "muc"; m: MucDeY; luc?: string } | { loai: "xin"; y: Y; luc?: string };
/** #1280: Trang chủ chỉ hiện tối đa N dòng «Cần Ba Mẹ để ý» mới nhất — phần còn lại ở màn Thông báo («Xem tất cả N thông báo ›»). */
const SO_DE_Y_HIEN = 3;

const BangCon = memo(function BangCon({ conId, d, taiLai, bao }: {
  conId: string; d: DuLieu; taiLai: () => void; bao: (chu: string, hoan?: () => void) => void;
}) {
  const hep = useWindowDimensions().width < HEP;
  const c = d.g.con.find((x) => x.id === conId)!;
  const ct = useTai(() => bm.goi<ConCt>(`con/${conId}`));
  const qy = useTai(() => bm.goi<QuyCon>(`con/${conId}/quy`));
  // «<Con> đã dùng gì hôm nay» — máy chủ cũ chưa có con/:id/hom-nay ⇒ bỏ mục
  const hn = useTai(() => bm.goi<HomNayDung>(`con/${conId}/hom-nay`).catch(() => null));
  // «x/y việc · Đã làm» (Bàn bm2-trang-chu v44 ô số thứ hai): y = việc đang bật giao cho con này (hoặc cả nhà) — máy chủ cũ / lỗi ⇒ chỉ đếm việc đã thấy;
  // #1278: dùng d.nvDs (GET nhiem-vu một lần ở HomNay, chung với vòng tiến độ + chip dải trời) — không gọi lại mỗi lần đổi bé
  const [bang, setBang] = useState<"khoa" | null>(null);
  const { lam, loi, dangChay } = useLam();
  const tai = () => { ct.tai(); qy.tai(); hn.tai(); taiLai(); };

  const may = ct.d?.may ?? [];
  const q = qy.d?.quy;
  // #903: MỘT bộ số cho cả thẻ (sao, phút chơi được, đã chơi): con/:id/quy › so mới nhất, chưa tải xong ⇒ gia-dinh › con[] › so
  const s = saoTu(qy.d?.so ? qy.d : qy.d?.soSao ?? c);
  const khoa = !!ct.d?.khoaNgay || !!q?.khoa;
  // #1230: bé chưa ghép máy nào (đã tải xong hồ sơ) ⇒ thẻ chính «Chưa có máy» + nút «Ghép máy» thay «Khoá mọi máy» (không có máy nào để khoá)
  const chuaCoMay = !!ct.d && may.length === 0;

  // ---- 2. cần Ba Mẹ để ý (mục của con này; mục cả nhà — cảnh báo không gắn con — cũng tính)
  // #1280: memo — chỉ dựng lại khi dữ liệu Trang chủ / bé đổi, không mỗi lần state khác của thẻ (bảng khoá, đang chạy…) đổi
  const { soDeY, hien: deY } = useMemo(() => {
    const xin0 = (d.cd?.yeuCau ?? []).filter((y) => y.child_id === conId);
    const cuaCon = (x: { con: string | null }) => !x.con || x.con === conId;
    const muc0: MucDeY[] = [];
    for (const m of c.matMang ?? []) muc0.push({ id: `mm:${m.mayId}`, ic: "wifi", tieu: `${m.ten.replace(/ của .*$/, "")} mất mạng`, phu: "Hết sao vẫn tự khoá · con cần mã",
      nut: "Lấy mã mở máy", den: `/may/${m.mayId}/ma-offline`, maMay: m.mayId });
    const sau0: MucDeY[] = [];
    for (const m of d.tt.filter((x) => mayCuaCon(x, conId) && mayCanDeY(x)))
      sau0.push({ id: `bv:${m.id}`, ic: icMay(m.nen, m.ten), tieu: `${m.ten} chưa được bảo vệ`, phu: m.baoVeCau ?? "Con tự tắt Grow được", nut: "Sửa ›", den: `/may/${m.id}` });
    // quên PIN: từ can-de-y; lời gọi đó lỗi ⇒ dựng lại từ cảnh báo loai quen_pin
    const quenPin = d.cdy.some((x) => x.loai === "quen_pin") ? d.cdy.filter((x) => x.loai === "quen_pin" && x.con === conId)
      : d.cb.filter((x) => x.loai === "quen_pin" && x.child_id === conId).slice(0, 1).map((x) => ({ id: x.id, tieu: x.noi_dung, den: `/ho-so/${conId}/pin` }));
    for (const x of quenPin) sau0.push({ id: `pin:${x.id}`, ic: "mo_khoa", tieu: x.tieu, phu: "Đặt PIN mới cho con", nut: "Đặt PIN ›", den: x.den });
    for (const x of d.cb.filter((a) => cuaCon({ con: a.child_id }) && a.loai !== "quen_pin" && a.canSua !== false && a.chiBiet !== true).slice(0, 3))
      sau0.push({ id: `cb:${x.id}`, ic: "canh_bao", tieu: x.noi_dung, phu: gioPhut(x.created_at), nut: "Xem ›", den: `/canh-bao/${x.id}` });
    // #508: Con CÀI app mới trên máy (máy chủ gửi qua «Cần Ba Mẹ để ý» — app_moi) ⇒ Ba Mẹ chọn Trừ sao / Không trừ sao
    for (const x of d.appMoi.length ? [] : d.cdy.filter((y) => y.loai === "app_moi" && mucCuaCon(y, conId))) sau0.push({ id: x.id, ic: "luoi", tieu: x.tieu, phu: x.phu, nut: "Chọn ›", den: x.den });
    if (d.appMoi.length) sau0.push({ id: "app-moi", ic: "luoi", tieu: `${d.appMoi.length} app mới chờ Ba Mẹ xếp`, phu: d.appMoi.slice(0, 2).map((x) => x.ten ?? x.muc).join(", "),
      nut: "Xếp ›", den: "/app-web" });
    // #727: MỘT nguồn đếm — máy chủ (can-de-y › demCanDeY): thẻ vẽ từ CHÍNH các dòng đó, số tiêu đề = soTheoCon của máy chủ = số thẻ hiện ra (cũng là số trên chuông, chấm tab).
    // Máy chủ cũ không có can-de-y ⇒ dựng như trước từ các nguồn lẻ.
    // bài nộp không lên thẻ này (mục «vừa làm xong» bên dưới); quà chờ trao thì có (#1035 — máy chủ đếm cùng vào soTheoCon)
    // #1103: mục của máy dùng chung chỉ lên Trang chủ các Con nối với máy đó (cacCon), không lên mọi Con
    const hang = d.cdyOk ? d.cdy.filter((x) => x.loai !== "nop_bai" && mucCuaCon(x, conId)) : null;
    const IC_DONG: Record<string, TenIcon> = { quen_pin: "mo_khoa", canh_bao: "canh_bao", app_moi: "luoi", chua_bao_ve: "khoa", qua: "qua", ke_hoach: "lich" };
    const muc: MucDeY[] = hang ? hang.filter((x) => x.loai === "mat_mang").map((x) => ({ id: x.id, ic: "wifi" as TenIcon, tieu: `${x.tieu.replace(/ của .*? mất mạng$/, " mất mạng")}`, phu: "Hết sao vẫn tự khoá · con cần mã",
      nut: "Lấy mã mở máy", den: x.den, maMay: x.may, luc: x.luc })) : muc0;
    const xinKhop = (x: MucCanDeY) => xin0.find((y) => `con_xin:${y.id}` === x.id);
    const xin = hang ? hang.filter((x) => x.loai === "con_xin").map(xinKhop).filter((y): y is NonNullable<typeof y> => !!y) : xin0;
    // lời xin máy chủ đếm mà danh sách Chờ duyệt chưa có (tải lệch nhịp) vẫn là MỘT thẻ — số và thẻ luôn bằng nhau
    const sau: MucDeY[] = hang ? hang.filter((x) => x.loai !== "mat_mang" && (x.loai !== "con_xin" || !xinKhop(x))).map((x) => ({ id: x.id, ic: IC_DONG[x.loai] ?? (x.loai === "con_xin" ? "web" : "canh_bao"), tieu: x.tieu, phu: x.phu, nut: `${x.nut} ›`, den: denMuc(x), luc: x.luc, keHoach: !!x.keHoach })) : sau0;
    const soDeY = hang ? (d.soTheoCon[conId] ?? d.soCaNha) : muc.length + xin.length + sau.length;
    // #1280: MỘT danh sách — máy chủ có mốc giờ (luc) ⇒ mới nhất trước; máy chủ cũ (không có mốc) ⇒ giữ thứ tự gấp nhất (mất mạng › lời xin › còn lại).
    // Cắt còn SO_DE_Y_HIEN dòng TRƯỚC khi vẽ (không vẽ rồi ẩn) — trải hết danh sách làm Trang chủ giật khi cuộn trên iPhone.
    const lucXin = new Map((hang ?? []).filter((x) => x.loai === "con_xin").map((x) => [x.id, x.luc]));
    const tatCa: DongDeY<(typeof xin)[number]>[] = [
      ...muc.map((m) => ({ loai: "muc" as const, m, luc: m.luc })),
      ...xin.map((y) => ({ loai: "xin" as const, y, luc: lucXin.get(`con_xin:${y.id}`) })),
      ...sau.map((m) => ({ loai: "muc" as const, m, luc: m.luc })),
    ];
    const mocGio = (x: { luc?: string }) => (x.luc ? Date.parse(x.luc) || 0 : 0);
    // sort ổn định: cùng mốc giờ giữ thứ tự gấp nhất
    const hien = (hang ? [...tatCa].sort((a, b) => mocGio(b) - mocGio(a)) : tatCa).slice(0, SO_DE_Y_HIEN);
    return { soDeY, hien };
  }, [d, conId, c]);

  // ---- 3. đã dùng gì hôm nay: 4 mục mới nhất
  const daDung = [...(hn.d?.dung ?? [])].sort((a, b) => (b.luc ? Date.parse(b.luc) : -Infinity) - (a.luc ? Date.parse(a.luc) : -Infinity) || 0).slice(0, 4);
  const veDaDung = () => router.push(`/da-dung/${conId}` as never);

  // ---- 4. vừa làm xong (chờ duyệt + tự cộng hôm nay), ≤ 3
  const nopCho = (d.cd?.nhiemVu ?? []).filter((x) => x.child_id === conId);
  const tuDong = (d.cd?.tuDong ?? []).filter((x) => x.child_id === conId);
  const xong = [
    ...nopCho.map((x) => ({ id: x.id, ten: x.ten, ic: hinhNv(x)[0], phu: `${x.so_ghi_am ? "Ghi âm" : x.so_anh ? `${x.so_anh} ảnh` : x.ghi_chu && x.bang_chung !== "xong" ? "Con viết" : "Đã báo xong"} · ${gioPhut(x.nop_luc)}`,
      sao: x.sao ?? x.diem, den: `/duyet/${x.id}` })),
    ...tuDong.map((x) => ({ id: x.id, ten: x.ten, ic: "may_tinh" as TenIcon, phu: `Tự cộng sao · ${gioPhut(x.duyet_luc)}`, sao: x.diem, den: "/diem-qua" })),
  ];

  // ---- 1. thẻ con
  const xViec = c.nhiemVuXong ?? 0;
  const yViec = Math.max(xViec + nopCho.length, d.nvDs.filter((x) => x.bat && (!x.lap_lai || x.lap_lai === "hang_ngay") && (!x.giao_cho || x.giao_cho === conId)).length);
  // tên máy trong viên trạng thái gọn ≤ 14 ký tự (tên máy dài sẽ lấn sang Grow); nhiều máy mất mạng ⇒ «Laptop +1»
  const gonTen = (t: string) => (t.length > 14 ? `${t.slice(0, 13)}…` : t);
  const matMangMay = (c.matMang ?? []).slice(0, 1).map((m) => gonTen(m.ten.replace(/ của .*$/, "")) + ((c.matMang?.length ?? 0) > 1 ? ` +${(c.matMang?.length ?? 1) - 1}` : ""));
  const mayKhoa = may.filter((m) => !m.dungChung || m.truc).map((m) => m.ten.replace(/ của .*$/, ""));
  const khoaDen = ct.d?.khoaDen ?? null;
  // bảng Khoá máy: máy đang chạy app gì (thiết kế 05 «Laptop ● Roblox · từ 19:02»)
  const dangTheoMay: Record<string, { chu: string; mo?: boolean }> = {};
  for (const m of may) {
    const p = d.choi.find((x) => x.con === conId && x.may === m.ten);
    if (p) dangTheoMay[m.id] = { chu: `● ${p.tenApp}`, mo: true };
  }
  // tiêu đề thẻ chính: khoá ⇒ giờ mở lại · con đang chơi ⇒ «Đang chơi <app>» · đã chơi phút nào hôm nay (cùng nguồn «Đã chơi»/«Đã dùng») ⇒ «Đã dùng N phút» · chưa chơi ⇒ «Chưa dùng máy»
  const dangChoi = d.choi.find((x) => x.con === conId) ?? null;
  // #700: một nguồn «đã chơi hôm nay» = phút đã trừ sao (máy chủ: hom-nay › choi.daChoi, quy › phutTruHomNay) — số nguyên như Hồ sơ Con, Màn hình, máy Con
  const daChoiPhut = s.daChoi;
  const tieuLon = tieuTheChinh({ khoa, mo: khoaDen, dangChoi: dangChoi?.tenApp, daChoiPhut, gio: gioPhut, chuaCoMay });
  const cheDo = ct.d?.cheDoChan === "mo_het" ? "Mở hết" : "Theo danh sách";
  const veVi = () => router.push(`/vi/${conId}` as never);
  // máy khoá: «… còn N sao = N phút ›» → Máy của con; còn lại → Ví sao
  const bamPhu = khoa ? () => router.push(`/may?con=${conId}` as never) : veVi;
  // #903: câu có số lấy nguyên từ bộ số máy chủ (so.cau) — sao khả dụng và phút chơi được khác nhau thì câu đã ghi lý do
  const phuSao = khoa ? `Đang khoá · ${s.so.cau.con} ›`
    : dangChoi ? (s.phutChoiDuoc > 0 ? `Tự khoá lúc ${gioHetSao(s.phutChoiDuoc)} ›` : s.hetSao ? "Hết sao · máy tự khoá ›" : `${s.so.cau.phut} ›`)
    : s.hetSao ? "Hết sao · con xin Ba Mẹ cho vay khi cần ›" : `${s.so.cau.phut} ›`;

  return (
    <>
      {/* 1. thẻ chính (Bàn #492 bm2-trang-chu v44 · them-0kwhgpq6 · them-1mnk3mjz): trả lời «máy con lúc này ra sao», LUÔN có 2 nút (vàng + sáng) */}
      <The hero style={{ overflow: "visible" }}>
        <View style={{ position: "absolute", left: 24, top: 0 }} pointerEvents="none"><DauSach mau={HERO.phu} rong={16} cao={22} /></View>
        <View style={{ position: "absolute", right: ROB_PHAI, top: ROB_TREN }} pointerEvents="none"><Rob ten={khoa ? "ngu" : "chi"} co={ROB_CO} /></View>
        {/* chip trạng thái: máy khoá «Laptop, iPad · Đã khoá» (không bấm) — còn lại nút «Chặn: Theo danh sách / Mở App & web ›» (#966, #1063) → tab App & web (Mở hết / Theo danh sách) */}
        {/* #1251: màn hẹp ⇒ tên máy phải đọc được: «Đã khoá» bỏ chữ (icon khoá + dòng «Đang khoá · …» bên dưới đã nói), «Mất mạng» xuống dòng dưới tên */}
        {khoa ? <ChipThe ic="khoa" nen="#1F2A44" dau={mayKhoa.length ? mayKhoa.join(", ") : "Máy"} cuoi="Đã khoá" hep={hep ? "an" : undefined} />
          : matMangMay.length ? <ChipThe ic="wifi" icMau={HERO.phu} dau={matMangMay.join(", ")} cuoi="Mất mạng" cuoiMau={HERO.phu} hep={hep ? "xuong" : undefined} />
          : <NutCheDo cheDo={cheDo} bam={() => router.push(`/chan?con=${conId}&k=${Date.now()}` as never)} />}
        <View style={{ marginTop: 10, marginRight: CHUA_ROB, minHeight: 30 }}>
          <Chu kieu="tieu7" co={24} so mau={khoa ? HERO.phu : HERO.chu} style={{ letterSpacing: -0.6 }}>{tieuLon}</Chu>
        </View>
        <Pressable onPress={bamPhu} accessibilityRole="button" style={{ minHeight: 36, paddingVertical: 6, paddingRight: 8, marginRight: CHUA_ROB - 8, justifyContent: "center", alignSelf: "stretch", minWidth: 0 }}>
          <Chu kieu="dam" co={13} mau={HERO.chu} style={{ flexShrink: 1, minWidth: 0 }}>{phuSao}</Chu>
        </Pressable>
        {cauNo(s) ? (
          <Pressable onPress={veVi} accessibilityRole="button" style={{ minHeight: 32, paddingVertical: 6, justifyContent: "center", marginRight: CHUA_ROB - 8 }}>
            <Chu kieu="rat" co={13} mau={HERO.chu}>{`${cauNo(s)} ›`}</Chu>
          </Pressable>
        ) : null}
        {!khoa ? (
          // #1260: màn hẹp (< 360) mỗi ô chỉ còn ~45px cho chữ («3/6…», «Đã là…») ⇒ hai ô chồng dọc, rộng hết thẻ
          <View style={{ flexDirection: hep ? "column" : "row", gap: 8, marginTop: 10 }}>
            <OSo hep={hep} vong={daChoiPhut + s.phutChoiDuoc > 0 ? daChoiPhut / (daChoiPhut + s.phutChoiDuoc) : 0} mau={HERO.phu} ic="dongho" so={`${daChoiPhut} phút`} nhan="Đã chơi"
              bam={() => router.push("/bao-cao" as never)} />
            {/* #1048: ô việc bấm được ⇒ nói rõ «Xem ›», mở danh sách việc của ĐÚNG bé đang xem */}
            <OSo hep={hep} vong={yViec ? xViec / yViec : 0} mau="#5cb98f" ic="tick" so={yViec ? `${xViec}/${yViec} việc` : `${xViec} việc`} nhan="Đã làm · Xem" mui nhanDoc={`Đã làm, xem việc của ${c.ten}`} bam={() => xemViecCuaCon(conId, [], true)} />
          </View>
        ) : null}
        {/* hai nút: vàng (Khoá mọi máy / Mở khoá ngay) + sáng (Giao việc / Đổi giờ) — #1048: một tên «việc» như màn Giao việc, tab Việc & quà */}
        {/* #1251: màn hẹp ⇒ hai nút chồng dọc, mỗi nút rộng hết thẻ — nhãn đủ chữ («Mở khoá ngay» không thành «Mở kho…») */}
        <View style={{ flexDirection: hep ? "column" : "row", gap: 8, marginTop: 10 }}>
          <View style={hep ? undefined : { flex: 1 }}>
            {khoa ? <Nut chu="Mở khoá ngay" ic="mo_khoa" ic3d nho sat rong motDong loai="vang" toi dangChay={dangChay} bam={() => lam(async () => { await moLaiMay(conId, c.ten, bao, tai); tai(); })} />
              : chuaCoMay ? <Nut chu="Ghép máy" ic="laptop" nho sat rong motDong loai="vang" toi nhanDoc={`Ghép máy cho ${c.ten}`} bam={() => router.push(`/may/them?con=${conId}` as never)} />
              : <Nut chu="Khoá mọi máy" ic="khoa" ic3d nho sat rong motDong loai="vang" toi nhanDoc={`Khoá máy của ${c.ten}`} tat={!ct.d} bam={() => setBang("khoa")} />}
          </View>
          <View style={hep ? undefined : { flex: 1 }}>
            {khoa ? <Nut chu="Đổi giờ" ic="dongho" ic3d nho sat rong motDong loai="nho" bam={() => setBang("khoa")} />
              : <Nut chu="Giao việc" ic="cong" nho sat rong motDong loai="nho" bam={() => router.push(`/giao-nv?con=${conId}` as never)} />}
          </View>
        </View>
        <BaoLoi loi={loi ?? ct.loi ?? qy.loi} />
      </The>

      {/* 2. cần Ba Mẹ để ý — #1280: tối đa 3 dòng mới nhất + «Xem tất cả N thông báo ›» (→ Thông báo) */}
      {/* #1318 (Bàn bm2-trang-chu v53): cách đếm giữ nguyên, chỉ ghi phạm vi — số này của bé đang chọn, gồm cả việc chung cả nhà (chuông/Thông báo là của cả nhà) */}
      <TieuMuc chu="Cần Ba Mẹ để ý" pv={`· của ${c.ten}`} so={soDeY} />
      <Chu co={12.5} mau={M.chu3} style={{ marginLeft: 22, marginTop: -4 }}>Gồm cả việc chung cả nhà</Chu>
      {/* mục cần để ý: thẻ cảnh (Ánh kim: canhSoft #F0DCC8, thay đào #ffe6d6); lời xin — ô icon + tiêu đề một dòng + «Bỏ qua | Thêm · Trừ sao» */}
      {/* #727: số trên tiêu đề (soDeY) = tổng số mục máy chủ đếm (= số trong «Xem tất cả N thông báo»); thẻ chỉ vẽ deY (đã cắt ≤ 3) */}
      <The style={deY.length ? { backgroundColor: NEN_XIN, paddingVertical: 4 } : undefined}>
        {!deY.length ? <HangViec dau ic="tick" mau="xanh" tieu="Không có gì cần Ba Mẹ trả lời" /> : deY.map((r, k) => (r.loai === "xin" ? (
          <TheXin key={r.y.id} y={r.y} may={tenMayXin(r.y, may)} lam={(fn) => lam(fn)} dang={dangChay} sao={s} oIcon
            moKhoa={khoa ? async () => { await moLaiMay(conId, c.ten, bao, tai); } : undefined} />
        ) : (
          <View key={r.m.id}>
            <HangViec dau={k === 0} ic={r.m.ic} mau="cam" tieu={r.m.tieu} phu={r.m.phu}
              phai={r.m.maMay || r.m.keHoach ? undefined : <Chu kieu="rat" co={14} mau={M.chinhInk}>{r.m.nut}</Chu>}
              bam={() => router.push((r.m.maMay ? `/may/${r.m.maMay}` : r.m.den) as never)} />
            {r.m.maMay ? (
              <View style={{ marginTop: 4, marginBottom: 6 }}>
                <Nut chu="Lấy mã mở máy" ic="mo_khoa" ic3d rong bam={() => router.push({ pathname: "/may/[id]/ma-offline", params: { id: r.m.maMay! } })} />
              </View>
            ) : null}
            {r.m.keHoach ? (
              <View style={{ marginTop: 4, marginBottom: 6 }}>
                <Nut chu={d.chiXemKh ? "Xem" : "Xem và duyệt"} ic="lich" rong nhanDoc={`${d.chiXemKh ? "Xem" : "Xem và duyệt"}: ${r.m.tieu}`} bam={() => router.push(r.m.den as never)} />
              </View>
            ) : null}
          </View>
        )))}
        {soDeY > 0 ? (
          <Pressable onPress={() => router.push("/thong-bao" as never)} accessibilityRole="button" accessibilityLabel={`Xem tất cả ${soDeY} thông báo`}
            style={{ minHeight: 48, justifyContent: "center", alignItems: "center", borderTopWidth: 1, borderTopColor: M.vien }}>
            <Chu kieu="rat" co={14} mau={M.chinhInk}>{`Xem tất cả ${soDeY} thông báo ›`}</Chu>
          </Pressable>
        ) : null}
      </The>

      {/* 3. đã dùng gì hôm nay (bàn bm2-trang-chu@v35 .ls; máy khoá — them-0kwhgpq6 — không có mục này) — dòng Trừ sao có máy → máy đó; còn lại → «<Con> đã dùng gì» */}
      {daDung.length && !khoa ? (
        <>
          <TieuMuc chu={`${c.ten} đã dùng gì hôm nay`} phai={{ chu: "Xem hết ›", bam: veDaDung }} />
          <The style={{ paddingVertical: 4, paddingHorizontal: 12 }}>
            {daDung.map((x, k) => (
              <Pressable key={`${x.kieu}:${x.muc}`} accessibilityRole="button" accessibilityLabel={`${x.ten}, ${nhanDung(x).doc}`}
                onPress={() => (x.tinhGio && x.mayId ? router.push(`/may/${x.mayId}` as never) : veDaDung())}
                style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 62, borderTopWidth: k ? 1.5 : 0, borderTopColor: M.vien }}>
                <Chu kieu="rat" co={13} mau={M.chu3} so style={{ width: 42 }}>{x.luc ? gioPhut(x.luc) : ""}</Chu>
                <OLomIcon ic={icDung(x)} />
                <View style={{ flex: 1, minWidth: 0, paddingVertical: hep ? 8 : 0 }}>
                  <Chu kieu="rat" co={15} dong={1}>{x.ten}</Chu>
                  <Chu kieu="dam" co={12.5} mau={x.matMang ? M.canh : M.chu3} dong={1}>
                    {[x.matMang ? "● Mất mạng" : x.dangMo ? "● Đang mở" : null, (x.may ?? "").replace(/ của .*$/, "") || x.nen].filter(Boolean).join(" · ")}
                  </Chu>
                  {/* #1260: màn hẹp ⇒ viên «10′ · không trừ sao» xuống dưới tên (đứng bên phải thì tên chỉ còn «…») */}
                  {hep ? <View style={{ alignSelf: "flex-start", marginTop: 4 }}><Nhan chu={nhanDung(x).chu} loai={x.tinhGio ? "canh" : "xam"} /></View> : null}
                </View>
                {hep ? null : <View style={{ alignSelf: "center" }}><Nhan chu={nhanDung(x).chu} loai={x.tinhGio ? "canh" : "xam"} /></View>}
              </Pressable>
            ))}
          </The>
        </>
      ) : null}

      {/* 4. vừa làm xong */}
      {xong.length ? (
        <>
          <TieuMuc chu={`${c.ten} vừa làm xong`} so={xong.length} phai={{ chu: "Việc & quà ›", bam: () => xemViecCuaCon(conId, [], true) }} />
          <The>
            {xong.slice(0, 3).map((x, k) => (
              <HangViec key={x.id} dau={k === 0} ic={x.ic} mau="xanh" tieu={x.ten} phu={x.phu} phai={<SaoVien n={x.sao} nho />} bam={() => router.push(x.den as never)}
                nhanDoc={`Xem ${x.ten}`} />
            ))}
            {nopCho.length ? (
              <View style={{ marginTop: 8 }}>
                <Nut chu={`Xem và duyệt ${nopCho.length} việc`} rong ic="sao" bam={() => router.push(`/duyet?con=${conId}` as never)} />
              </View>
            ) : null}
          </The>
        </>
      ) : null}

      <BangKhoaMay mo={bang === "khoa"} dong={() => setBang(null)} con={conId} ten={c.ten} may={may} dang={dangTheoMay}
        xong={(chu, hoan) => { bao(chu, () => { hoan().then(tai, tai); }); tai(); }} />
    </>
  );
});

/** Ô số trên thẻ navy (Bàn bm2-trang-chu v44 `.o`: cao 52, vòng tiến độ 34 + icon, số 16 đậm + nhãn 11,5). `vong` 0..1. */
function OSo({ vong, mau, ic, so, nhan, nhanDoc, mui, hep, bam }: { vong: number; mau: string; ic: TenIcon; so: string; nhan: string; /** nhãn đọc màn hình */ nhanDoc?: string;
  /** «›» cuối ô, không co (nhãn dài ở 320px có cắt «…» thì mũi tên vẫn còn) */ mui?: boolean; /** #1260: ô nằm trong cột (màn hẹp) — rộng hết, không flex 1 */ hep?: boolean; bam: () => void }) {
  const C = 2 * Math.PI * 15, t = Math.max(0, Math.min(1, vong));
  return (
    <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={`${so}, ${nhanDoc ?? nhan}`}
      style={{ ...(hep ? null : { flex: 1 }), minWidth: 0, flexDirection: "row", alignItems: "center", gap: 9, minHeight: 52, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 16,
        backgroundColor: "rgba(255,255,255,0.08)", boxShadow: "inset 0px 0px 0px 1px rgba(244,199,106,0.22)" }}>
      <View style={{ width: 34, height: 34, alignItems: "center", justifyContent: "center" }}>
        <Svg width={34} height={34} viewBox="0 0 36 36" style={{ position: "absolute", transform: [{ rotate: "-90deg" }] }}>
          <Circle cx={18} cy={18} r={15} fill="none" stroke="rgba(255,255,255,0.15)" strokeWidth={4} />
          {t > 0 ? <Circle cx={18} cy={18} r={15} fill="none" stroke={mau} strokeWidth={4} strokeLinecap="round" strokeDasharray={`${C * t} ${C}`} /> : null}
        </Svg>
        <IconNet ten={ic} co={15} mau={mau} />
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Chu kieu="tieu7" co={16} so dong={1} mau={HERO.chu}>{so}</Chu>
        <Chu kieu="dam" co={11.5} dong={1} mau={HERO.chu} style={{ opacity: 0.8 }}>{nhan}</Chu>
      </View>
      {mui ? <Chu kieu="rat" co={16} mau={HERO.chu} style={{ flexShrink: 0 }}>›</Chu> : null}
    </Pressable>
  );
}

/** #966: nút chế độ chặn đầu thẻ navy — dòng 1 chế độ hiện tại «Chặn: Theo danh sách», dòng 2 «Mở App & web ›» (vàng) — #1063: chế độ chỉnh ở MỘT nơi (tab App & web), chỗ này chỉ hiện và dẫn về đó.
 *  Cao ≥ 44 (chạm được), vừa phần chữ chừa Grow ở 320px; chữ chế độ quá dài thì «…». */
function NutCheDo({ cheDo, bam }: { cheDo: string; bam: () => void }) {
  return (
    <View style={{ alignSelf: "stretch", marginRight: ROB_CO + 4, flexDirection: "row" }}>
      <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={`Chặn: ${cheDo}. Mở App & web để chỉnh`}
        style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, paddingVertical: 5, paddingLeft: 10, paddingRight: 12, borderRadius: 14,
          backgroundColor: "rgba(255,255,255,0.12)", boxShadow: "inset 0px 0px 0px 1px rgba(244,199,106,0.35)", maxWidth: "100%" }}>
        <IconNet ten="khien" co={18} mau={HERO.chu} />
        <View style={{ flexShrink: 1, minWidth: 0 }}>
          <Chu kieu="dam" co={12} dong={1} mau={HERO.chu} style={{ opacity: 0.85 }}>{`Chặn: ${cheDo}`}</Chu>
          <Chu kieu="rat" co={14} dong={1} mau={HERO.phu}>{"Mở App\u00A0&\u00A0web\u00A0›"}</Chu>
        </View>
      </Pressable>
    </View>
  );
}

/** Viên trạng thái đầu thẻ navy (Bàn `.chan`: cao 30, bo 15, icon vàng + «<máy> · <trạng thái>»). Chừa chỗ cho Grow bên phải; chữ quá dài thì «…» ở phần đầu.
 *  `hep` (#1251, màn hẹp 320 — cạnh Grow chỉ còn ~140px, tên máy bị cắt còn «La…»): tên được trọn bề ngang viên (tối đa 2 dòng);
 *  "an" = bỏ chữ trạng thái (icon đã nói, nhãn đọc vẫn đủ), "xuong" = chữ trạng thái xuống dòng dưới tên. */
function ChipThe({ ic, icMau = HERO.chu, nen = "rgba(255,255,255,0.12)", dau, cuoi, cuoiMau = HERO.chu, hep }: {
  ic: TenIcon; icMau?: string; nen?: string; dau: string; cuoi: string; cuoiMau?: string; hep?: "an" | "xuong";
}) {
  const trong = hep ? (
    <View accessible accessibilityLabel={`${dau} · ${cuoi}`}
      style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: NHAN_CAO, paddingVertical: 4, paddingLeft: 8, paddingRight: 12, borderRadius: 16, backgroundColor: nen, maxWidth: "100%" }}>
      <IconNet ten={ic} co={17} mau={icMau} />
      <View style={{ flexShrink: 1, minWidth: 0 }}>
        <Chu kieu="rat" co={13.5} dong={2} mau={HERO.chu}>{dau}</Chu>
        {hep === "xuong" ? <Chu kieu="rat" co={12} dong={1} mau={cuoiMau}>{cuoi}</Chu> : null}
      </View>
    </View>
  ) : (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: NHAN_CAO, paddingLeft: 8, paddingRight: 12, borderRadius: 16, backgroundColor: nen, maxWidth: "100%" }}>
      <IconNet ten={ic} co={17} mau={icMau} />
      <Chu kieu="rat" co={13.5} dong={1} mau={HERO.chu} style={{ flexShrink: 1, minWidth: 0 }}>{dau}</Chu>
      <Chu kieu="rat" co={13.5} mau={cuoiMau} style={{ flexShrink: 0, marginLeft: -2 }}>{`· ${cuoi}`}</Chu>
    </View>
  );
  return (
    <View style={{ alignSelf: "stretch", marginRight: ROB_CO + 4, flexDirection: "row" }}>
      {trong}
    </View>
  );
}
