// Chi tiết một máy (thiết kế chốt 15/11, #267 một máy nhiều Con): bm2-may-m1 «Máy cả nhà» (bảo vệ đủ) · bm2-may-m2 «iPad của Bảo Minh» (chưa bảo vệ) ·
// them-tmezw761 «Khoá <máy>?» (khoá theo máy) · them-sll7clha «Khoá máy <bé>?» (khoá theo bé, lib/hang-ngay › BangKhoaMay) · them-tw6apkag / them-4e4o5c72 «Đổi tên máy» (màn /may/<id>/doi-ten) ·
// them-v4ovqk42 / them-18q14mik «Gỡ <máy>?» (bảng trượt, gỡ xong về «Máy của con») · them-slv33bgc «Sửa trên <máy> của con» (màn /may/<id>/sua).
// Bảo vệ đủ: thẻ sân «<bé> đang dùng · ✓ Đang bảo vệ · Máy chung · 2 bé» (chạm ⇒ «Máy cả nhà · chi tiết» /may/<id>/chi-tiet), hai ô «<app> N phút ·
// ● Đang mở» / «<bé> còn N sao = N phút chơi», lời xin đang chờ trên máy, «Máy này ai dùng?» (công tắc gán / bỏ gán từng bé — POST may/:id/con/:con/gan|bo;
// đầu mục ⇒ /may/<id>/con), «Cài đặt», Đổi tên; thanh nút cố định ở đáy màn «Khoá máy này» | «Gỡ máy» (#1284, #1305).
// Chưa bảo vệ: cảnh đào (bong bóng việc thiếu, chip «Hôm nay N phút · vẫn trừ sao»), «Nếu để vậy», «Sửa <máy> trong N bước», Đổi tên / Gỡ, «Để sau».
// iPhone / iPad: «Máy riêng của <bé> · iPad không đổi người dùng được nên chỉ một bé dùng» (không có «Máy này ai dùng?»).
// #1063: trang chia nhóm «Khoá / Mở» (trạng thái khoá, mở khẩn cấp) · «Máy này ai dùng?» · «Cài đặt máy» (chế độ — chỉ hiện, chỉnh ở tab App & web;
// phần mềm, tự đăng xuất, mã mở máy, Đổi tên máy) · Nhật ký (#1305: 5 dòng mới nhất + «Xem hết nhật ký ›») · thanh nút cố định ở đáy màn «Khoá máy này» | «Gỡ máy»
// (#1305 them-1016dwpz — luôn thấy, không phải lướt hết trang; #1284: bỏ «Vùng nguy hiểm», bỏ «Khoá mọi máy của <bé>» — khoá theo bé ở Hôm nay). Người trông giúp: xem, khoá máy, mã mất mạng.
// #967: MỘT nút «Gỡ máy» ⇒ bảng «Gỡ <máy> bằng cách nào?» (gỡ từ xa — nhập lại mật khẩu · gỡ tại máy), mỗi cách một câu giải thích;
// lệnh khoá / mở chưa tới máy đang mất mạng ⇒ «Đã gửi — máy sẽ nhận khi có mạng» tới khi máy báo về.
// Dữ liệu: GET may/:id/tuan-thu (conDs, dangDung, khoaMay, tungCon) + GET may/:id/con (mọi bé, gán chưa, sao) + GET tuan-thu (máy khác) + gia-dinh.
import { cauGo, CHO_CON, goiYMayImLau, maMay, TEN_HIEN_THI } from "@/lib/trang-thai-may";
import { cheDoTu } from "@/lib/app-web";
import { chuImLau, chuPhut } from "@/lib/chu-phut";
import { saoTu } from "@/lib/so-sao";
import { useCallback, useRef, useState } from "react";
import { Redirect, router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { Pressable, View, useWindowDimensions } from "react-native";
import { bm, coMaOff, GOC, LoiApi, type ChiTietTuanThu, type GiaDinh, type KqGoMay, type PhienDang, type SuKienTuanThu, type TuanThuMay } from "@/lib/api";
import { HangViec, quyenToi, tenGoi, TieuMuc, type ChoDuyetMoi, type ConCt } from "@/lib/hang-ngay";
import { cauMoTam, conHan, datKhoaMay, moLaiMay } from "@/lib/khoa-may";
import { cauKhoaMay, mayDangKhoa } from "@/lib/noi-1411";
import { tieuXin } from "@/lib/hom-nay-xin";
import { cauXacNhanNgan, useXacNhanGo, xacNhanTu, XacNhanGo, type BangChung } from "@/lib/xac-nhan-go";
import {
  appTrenMay, AvtCon, BangKhoaTheoMay, cauDangDung, conCuaMay, nganTen as ngan, ganBoCon, hinhMay, HangTuDangXuat, HopChu, keDau, laMayChung, laMotCon, MucPhai, SaoNho, tenNen, TheDs, type ConMay, type ConNganMay,
} from "@/lib/may-nhieu-con";
import {
  BangTruot, Bao, BaoLoi, baoKhiVe, BieuTron, Chips, ChoTai, Chu, CongTac, Dong, gioPhut, Icon3D, M, Man, Nhom, NhomTieu, Nut, ONhap, Rob, TickDong, truoc, useHoanTac, useLam, useTai,
} from "@/lib/ui";
import { BONG, KHOI, HERO, KHOI_HERO } from "@/lib/clay";

const PHUT = [15, 30, 60, 120];
/** Giờ hẹn gỡ «09:15 ngày 03/12» theo giờ máy đang xem (như mọi giờ khác trên app; câu thông báo của máy chủ theo giờ gia đình). */
const gioHen = (iso: string) => { const d = new Date(iso), h = (n: number) => String(n).padStart(2, "0"); return `${h(d.getHours())}:${h(d.getMinutes())} ngày ${h(d.getDate())}/${h(d.getMonth() + 1)}`; };
const SU_KIEN: Record<string, string> = {
  tuan_thu_lech: "Máy chưa đúng cài đặt AiiGrow", tuan_thu_on: "Máy đúng cài đặt trở lại", may_ngoai_vong: "Máy không báo về AiiGrow", may_tro_lai: "Máy báo về trở lại",
  mo_khan_cap: "Ba Mẹ mở khẩn cấp", huy_mo_khan_cap: "Huỷ mở khẩn cấp", het_mo_khan_cap: "Hết giờ mở khẩn cấp", tin_cay_admin: "Xác nhận tài khoản quản trị",
  lenh_go: "Ra lệnh gỡ từ xa", hen_go: "Hẹn gỡ (không mật khẩu)", huy_hen_go: "Huỷ hẹn gỡ", huy_lenh_go: "Huỷ lệnh gỡ", go_may: "Máy đã gỡ AiiGrow", xem_ma_offline: "Xem mã mở offline", may_mo_ma_offline: "Máy mở bằng mã offline", may_sai_ma_offline: "Gõ sai mã offline nhiều lần", may_het_ma_offline: "Có mạng lại, hết mở bằng mã", may_dang_xuat_ma_offline: "Ba Mẹ đăng xuất bằng mã (mất mạng)", doi_che_do: "Đổi chế độ", doi_ten_may: "Đổi tên máy",
  doi_con_may: "Đổi bé dùng máy", quan_tri_trong_mat_khau: "Có tài khoản quản trị chưa có mật khẩu", quan_tri_co_mat_khau: "Tài khoản quản trị đã có mật khẩu", khoa_may: "Ba Mẹ khoá máy", mo_khoa_may: "Ba Mẹ mở khoá máy", khoa_ngay: "Ba Mẹ khoá bé trên mọi máy", mo_lai: "Ba Mẹ mở khoá bé",
};
const NGAY_XOA_HAN = 7;
/** Sự kiện khoá / mở (theo máy, theo bé) — máy chưa báo về từ sau lệnh gần nhất ⇒ «Đã gửi — máy sẽ nhận khi có mạng» (#967). */
const LENH_KHOA = ["khoa_may", "mo_khoa_may", "khoa_ngay", "mo_lai"];
/** Agent-win tự thôi theo danh sách khi bị bỏ khỏi gia đình quá ngần này giờ (agent-win AnToan.cs › MoCoi.GioNguong). */
const GIO_MO_COI = 6;

export default function AnToanMay() {
  const { id, mo: moSan } = useLocalSearchParams<{ id: string; mo?: string }>();
  const { d, loi, matMang, tai } = useTai(async () => {
    // #896: xác nhận gỡ máy theo đúng cách tài khoản đăng nhập (GET toi › xacNhan — lib/xac-nhan-go.tsx)
    const [quyen, { xn, dd }] = await Promise.all([quyenToi(), bm.goi<{ baMe: Parameters<typeof xacNhanTu>[0] }>("toi")
      .then((t) => ({ xn: xacNhanTu(t.baMe), dd: t.baMe.dinhDanh ?? "" }), () => ({ xn: xacNhanTu({}), dd: "" }))]);
    // Máy đã gỡ xong (agent báo đã gỡ / đã xoá hẳn) ⇒ không còn trong gia đình
    const m = await bm.goi<ChiTietTuanThu>(`may/${id}/tuan-thu`).catch((e) => { if (e instanceof LoiApi && e.ma === "khong_thay") return null; throw e; });
    // bé «chính» của máy (bé đang dùng › máy riêng = bé của máy) suy ngay từ tuan-thu ⇒ gọi con/:id SONG SONG với các lời gọi khác
    const aiId = m ? m.dangDung?.id ?? (m.conDs ? (m.conDs.length === 1 ? m.conDs[0].id : null) : m.con) ?? null : null;
    const [g, tt, cm, cd, ph, ct0] = await Promise.all([bm.goi<GiaDinh>("gia-dinh"), bm.goi<{ ds: TuanThuMay[] }>("tuan-thu").catch(() => null),
      // «Máy này ai dùng?»: mọi bé trong nhà kèm đã gán chưa, sao — máy chủ trước #267 không có ⇒ null (ẩn công tắc)
      m ? bm.goi<ConMay>(`may/${id}/con`).catch(() => null) : null,
      bm.goi<ChoDuyetMoi>("cho-duyet").catch(() => null), bm.goi<{ ds: PhienDang[] }>("phien-dang").catch(() => null),
      aiId ? bm.goi<ConCt>(`con/${aiId}`).catch(() => null) : null]);
    const caNha: ConNganMay[] = g.con.map((c) => ({ id: c.id, ten: c.ten, avatar: c.avatar }));
    const conDs = m ? cm ? cm.ds.filter((c) => c.gan) : conCuaMay(m, caNha) : [];
    // bé «chính» của máy — luật (chế độ App & web) và sao hiện theo bé này
    const ai = m ? (m.dangDung ? conDs.find((c) => c.id === m.dangDung!.id) ?? m.dangDung : conDs.length === 1 ? conDs[0] : null) : null;
    const ct = ai && ai.id === aiId ? ct0 : ai ? await bm.goi<ConCt>(`con/${ai.id}`).catch(() => null) : null;
    const xem = quyen === "trong_giup";
    const ids = new Set(conDs.map((c) => c.id));
    // lời xin của các bé dùng máy: lời xin trên MÁY NÀY trước (requests.device_id)
    const xin = (cd?.yeuCau ?? []).filter((y) => ids.has(y.child_id))
      .sort((a, b) => Number((b as { device_id?: string | null }).device_id === id) - Number((a as { device_id?: string | null }).device_id === id));
    const app = m ? appTrenMay(ph?.ds ?? [], m, ai?.id) : null;
    // khoá theo máy: máy chủ #267 trả `khoaMay` ở tuan-thu; máy chủ cũ chỉ có ở GET con/:id › may[] — máy dùng chung chưa gắn Con có trong may[]
    // của MỌI Con ⇒ hỏi Con đầu tiên
    const ctMay = m && !m.khoaMay && !ct?.may.some((x) => x.id === id) && g.con[0] ? await bm.goi<ConCt>(`con/${g.con[0].id}`).catch(() => null) : ct;
    const km = m?.khoaMay ?? ctMay?.may.find((x) => x.id === id)?.khoaMay ?? null;
    // #903: bộ số của bé (may/:id/con › ds[] › so; chưa có ⇒ gia-dinh › con[] › so) — cùng số Hôm nay, ví, app Con
    const sao = (cid: string) => { const x = cm?.ds.find((c) => c.id === cid) ?? g.con.find((c) => c.id === cid); return x ? saoTu(x) : null; };
    return { m, caNha, conDs, cm, ai, ct, xin, app, km, sao, khac: (tt?.ds ?? []).filter((x) => x.id !== id), chu: !xem, xem, xn, dd };
  });
  const [mo, setMo] = useState<"khan" | "chon_go" | "go" | "xoa" | "tai_may" | "khoa" | null>(null);
  const [phut, setPhut] = useState(30);
  const [lyDo, setLyDo] = useState("");
  const { lam, loi: loiLam, dangChay, setLoi } = useLam();
  const { lam: lamGan, loi: loiGan } = useLam();
  // #1041: công tắc «Máy này ai dùng?» — khoá đồng bộ (ref) + bé đang lưu (hiện trạng thái mới, mờ, «Đang lưu…») tới khi máy chủ trả lời;
  // bỏ bé đang dùng máy ⇒ hỏi lại; bỏ bé cuối ⇒ nói lý do ngay, không gửi
  const khoaGan = useRef(false);
  const [luuGan, setLuuGan] = useState<{ id: string; gan: boolean } | null>(null);
  const [hoiBo, setHoiBo] = useState<ConNganMay | null>(null);
  const [canMot, setCanMot] = useState(false);
  // #1305: nhật ký máy chỉ hiện 5 dòng mới nhất; «Xem hết nhật ký ›» mở cả danh sách ngay tại chỗ
  const [hetNk, setHetNk] = useState(false);
  const { bao, noi } = useHoanTac();
  // 320px: thanh đáy «Khoá máy này» | «Gỡ máy» bỏ icon để hai nút vẫn vừa một hàng
  const hep = useWindowDimensions().width < 360;
  const xnTt = useXacNhanGo();
  const dong = () => { setMo(null); setLyDo(""); setLoi(null); xnTt.datLai(); };
  // Trang chủ mở thẳng bảng «Mở khẩn cấp» / «Mã mở khi mất mạng» (?mo=khan|offline): Ba Mẹ đang vội, không đi qua thêm màn nào
  // Chỉ đổi state ⇒ chỉnh ngay lúc render (mẫu «điều chỉnh state khi dữ liệu đổi» của React), không setState trong effect; mở MỘT lần khi dữ liệu máy về.
  const [daMoSan, setDaMoSan] = useState(false);
  if (d?.m && !daMoSan && moSan) {
    setDaMoSan(true);
    // đang mở khẩn cấp / đang gỡ ⇒ không mở bảng (màn này cũng ẩn nút đó): khỏi tạo/kéo dài mở khẩn cấp thứ hai
    const dangKhan = !!d.m.moKhanCapDen && new Date(d.m.moKhanCapDen) > new Date();
    if (moSan === "khan" && !d.xem && !dangKhan && !d.m.dangGo) setMo("khan");
    // «Gỡ máy» từ màn kết quả xoá hồ sơ Con (ho-so/[id]/xoa) ⇒ hỏi cách gỡ như nút «Gỡ máy» trên màn này
    if (moSan === "go" && d.chu && !d.m.dangGo) setMo("chon_go");
  }
  const dangGo = !!d?.m?.dangGo;
  // Đang chờ máy nhận lệnh gỡ ⇒ tự tải lại mỗi 20 giây để thấy «đã gỡ» ngay khi máy báo xong — chỉ khi màn đang hiện
  // (expo-router giữ màn trong stack khi mở màn khác ⇒ useFocusEffect dừng hẹn giờ khi rời màn).
  useFocusEffect(useCallback(() => {
    if (!dangGo) return;
    const t = setInterval(() => { tai(); }, 20_000);
    return () => clearInterval(t);
  }, [dangGo, tai]));
  const goMay = (xoaHan: boolean, bc: BangChung) => lam(async () => {
    try {
      const r = await bm.goi<KqGoMay>(`may/${id}/go`, { ...bc, ...(xoaHan ? { xoaHan: true } : {}) });
      dong();
      if (r.trangThai === "hen_go") { bao(`${r.lapLai ? "Đã có hẹn gỡ" : "Đã hẹn gỡ"} ${d?.m?.ten ?? "máy"} lúc ${gioHen(r.luc)} — mọi Ba Mẹ trong nhà được báo`); await tai(); return; }
      if (r.trangThai === "da_xoa") { bao(r.canGoTaiMay ? "Đã xoá khỏi danh sách — nhớ gỡ tại máy nếu AiiGrow còn trên đó" : "Đã xoá máy khỏi danh sách"); await tai(); return; }
      const chu = r.lapLai ? `${d?.m?.ten ?? "Máy"} đã có lệnh gỡ đang chờ` : `Đã gửi lệnh gỡ tới ${d?.m?.ten ?? "máy"}`;
      // thiết kế them-v4ovqk42 / them-18q14mik: gỡ xong về «Máy của con» (máy hiện «Đang gỡ AiiGrow khỏi máy này» tới khi máy báo đã gỡ);
      // câu báo hiện ở màn đích (baoKhiVe — useHoanTac của «Máy của con» nhận)
      if (!xoaHan) { baoKhiVe(chu); router.dismissTo("/may"); return; }
      bao(chu); await tai();
    } catch (e) {
      // Máy chưa đồng bộ lần nào ⇒ không nhận được lệnh gỡ ⇒ hỏi lại: xoá hẳn khỏi danh sách
      if (e instanceof LoiApi && e.ma === "can_xoa_han") { setLoi(null); setMo("xoa"); return; }
      throw e;
    }
  });
  // «Mã mở khi mất mạng» (06/11): một màn duy nhất them-rz77kk45 (/may/<id>/ma-offline, chọn 15/30/60 phút) — lối cũ ?mo=offline chuyển sang đó; bảng trượt cũ đã bỏ.
  if (moSan === "offline") return <Redirect href={{ pathname: "/may/[id]/ma-offline", params: { id } }} />;
  if (!d) return <Man lui={{ chu: "Quay lại" }} tieu="Máy"><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  if (!d.m) return (
    <Man lui={{ chu: "Quay lại" }} tieu="Máy">
      <Bao loai="ok" ic="tick" tieu="Máy này không còn trong gia đình" loi="AiiGrow đã được gỡ (hoặc máy đã được xoá khỏi danh sách). Máy không còn bị hạn chế gì từ AiiGrow." />
      <Nut chu="Quay lại" loai="vien" rong bam={() => router.back()} />
    </Man>
  );
  const m = d.m;
  const win = m.nen === "windows";
  // #657: cùng trạng thái hiển thị với Máy trong nhà / Hồ sơ Con (lib/trang-thai-may.ts)
  const hien = maMay(m), tot = hien === "bao_ve", sua = hien === "can_sua";
  const ten = ngan(m.ten);
  const tenNgan = ten.replace(/ của .*$/, "");
  const ai = d.ai;
  const tenAi = ai ? tenGoi(ai.ten) : null;
  const motCon = laMotCon(m);
  const chung = d.conDs.length >= 2 || (d.cm ? d.cm.may.mayChung : laMayChung(m));
  const boAi = ai ? d.sao(ai.id) : null, saoAi = boAi ? boAi.sao : null;
  const noAi = !!boAi && boAi.hetSao && boAi.no > 0;   // tiêu hết sao mà còn nợ ⇒ thẻ cảnh báo «đang nợ Ba Mẹ» (số âm đã bỏ từ #745)
  const phutAi = ai ? d.cm?.ds.find((c) => c.id === ai.id)?.phutHomNay ?? m.tungCon?.find((c) => c.id === ai.id)?.phutHomNay ?? null : null;
  const khanCap = m.moKhanCapDen && new Date(m.moKhanCapDen) > new Date();
  // Windows: «đang mở» gồm cả thêm giờ đã duyệt (moDen) — «Khoá lại ngay» đóng cả hai
  const moDen = m.moDen && new Date(m.moDen) > new Date() ? m.moDen : khanCap ? m.moKhanCapDen : null;
  const cheDo = cheDoTu(d.ct) === "mo_het" ? "Mở hết" : "Theo danh sách";
  // khoá theo máy (POST may/:id/khoa) — mọi bé trên máy này
  const km = d.km;
  const khoaRieng = mayDangKhoa(km);
  const cauKhoaRieng = cauKhoaMay(km);
  // khoá theo bé (bé chính) vẫn còn ⇒ mở khoá máy xong máy VẪN khoá với bé đó — nói rõ
  const conConKhoa = !!d.ct?.khoaNgay && conHan(d.ct.khoaDen) && !cauMoTam(d.ct.moTamDen, d.ct.khoaDen);
  const moKhoaRieng = () => lam(async () => {
    const kq = await datKhoaMay(id, false);
    // #967: máy đang mất mạng ⇒ lệnh chưa tới, không báo «Đã mở khoá»
    bao(kq?.choMang ? `Đã gửi — ${tenNgan} sẽ nhận khi có mạng` : conConKhoa && !chung ? `Đã mở khoá ${tenNgan} — máy vẫn khoá theo khoá của ${tenAi}` : `Đã mở khoá ${tenNgan}`, () => { datKhoaMay(id, true, km?.den ? new Date(km.den) : null).then(tai, tai); }); await tai();
  });
  // công tắc «Máy này ai dùng?»: gán / bỏ gán một bé (máy chủ chặn bỏ bé cuối — 400 can_mot_con; iPhone/iPad — 409 ios_mot_con)
  const doiGan = (c: ConNganMay, gan: boolean) => {
    if (khoaGan.current) return;
    khoaGan.current = true; setLuuGan({ id: c.id, gan }); setCanMot(false);
    let xong = false;
    void lamGan(async () => {
      await ganBoCon(id, c.id, gan); xong = true;
      await tai();
    }).finally(() => {
      khoaGan.current = false; setLuuGan(null);
      // báo SAU khi mở khoá: «Hoàn tác» đi cùng khoá công tắc (không gửi chồng lời gọi, lỗi hiện ở BaoLoi) — bấm ngay không bị nuốt
      if (xong) bao(gan ? `${tenGoi(c.ten)} dùng được ${tenNgan}` : `${tenGoi(c.ten)} không còn dùng ${tenNgan}`, () => doiGan(c, !gan));
    });
  };
  const bamCongTac = (c: ConNganMay & { gan: boolean; dangDung: boolean }, v: boolean) => {
    if (khoaGan.current) return;
    if (!v && (d.cm?.ds.filter((x) => x.gan).length ?? 0) <= 1) { setCanMot(true); return; }
    if (!v && c.dangDung) { setHoiBo(c); return; }
    doiGan(c, v);
  };
  const khac = d.khac.map((x) => ({ id: x.id, ten: ngan(x.ten), nen: x.nen, rieng: !laMayChung(x) }));
  const xin0 = d.xin[0];
  // #967: lệnh khoá / mở gần nhất gửi SAU lần cuối máy báo về, máy đang mất mạng / tắt ⇒ máy chưa nhận
  const lenhKhoa = m.suKien.find((s) => LENH_KHOA.includes(s.loai));
  const choNhan = lenhKhoa && (hien === "mat_mang" || hien === "tat") && (!m.lanCuoi || Date.parse(lenhKhoa.created_at) > Date.parse(m.lanCuoi)) ? lenhKhoa : null;
  const tenXin = xin0 ? tenGoi(d.caNha.find((c) => c.id === xin0.child_id)?.ten ?? xin0.ten_con) : "";

  const hangRieng = motCon && d.conDs[0] ? (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, padding: 10, paddingRight: 14, borderRadius: 18, backgroundColor: M.xamSoft }}>
      <AvtCon c={d.conDs[0]} co={26} />
      <Chu kieu="rat" co={13} mau={M.chu2} style={{ flex: 1, lineHeight: 18 }}>{`Máy riêng của ${tenGoi(d.conDs[0].ten)} · ${tenNgan} không đổi người dùng được nên chỉ một bé dùng.`}</Chu>
    </View>
  ) : null;
  // them-tw6apkag / them-4e4o5c72 «Đổi tên máy»: màn riêng /may/<id>/doi-ten
  const doiTen = () => router.push({ pathname: "/may/[id]/doi-ten", params: { id } });
  // #1063: trang máy chia nhóm Khoá / Mở · Cài đặt máy · hàng cuối (#1284) — «Đổi tên máy» là một hàng trong Cài đặt máy, «Gỡ máy» nằm riêng cuối trang
  // (vẫn qua bảng «Gỡ <máy> bằng cách nào?» + xác nhận), không còn đứng sát nhau
  const caiDat = (
    <>
      <TieuMuc chu="Cài đặt máy" />
      <TheDs>
        {/* #1063: chế độ chặn chỉnh ở MỘT nơi (tab App & web) — trang máy chỉ hiện chế độ hiện tại và dẫn về đó */}
        {chung && ["windows", "mac", "android"].includes(m.nen)
          ? <HangViec dau ic="khien" mau="xanh" tieu="Chế độ: theo từng bé" phu="Mỗi bé một chế độ · chọn bé ở tab App & web"
            phai={<Chu kieu="rat" co={14} mau={M.chinhInk}>App & web ›</Chu>} bam={() => router.push("/app-web" as never)} />
          : <HangViec dau ic="khien" mau="xanh" tieu={`Chế độ: ${cheDo}`} phu={`${cheDoTu(d.ct) === "mo_het" ? "Con mở mọi app, web · không trừ sao" : "Chỉ mở app, web Ba Mẹ đã thêm"} · chỉnh ở tab App & web`}
            phai={<Chu kieu="rat" co={14} mau={M.chinhInk}>App & web ›</Chu>} bam={() => router.push((ai ? `/app-web?con=${ai.id}` : "/app-web") as never)} />}
        {["windows", "mac", "android"].includes(m.nen) ? <HangViec ic="laptop" mau="lam" tieu={`Phần mềm đã cài trên ${tenNgan}`}
          phu={chung ? "Từng app trên máy theo bé đang dùng" : "Chọn từ app có thật trên máy để đưa vào App & web"}
          bam={() => router.push({ pathname: "/ung-dung/[may]", params: { may: id } })} /> : null}
        {/* #1005: máy chung (không iPhone/iPad) — tự đăng xuất bé sau N phút không dùng */}
        {chung && !motCon && d.cm?.tuDangXuatPhut != null ? <HangTuDangXuat may={id} phut={d.cm.tuDangXuatPhut} xem={d.xem} xong={(chu) => { bao(chu); tai(); }} />
          // #1041: máy 1 bé vẫn nói vì sao không có (đọc #1005 khỏi tưởng chưa phát bản)
          : !chung && !motCon && d.cm?.tuDangXuatPhut != null ? <View style={{ opacity: 0.6 }}><HangViec ic="dongho" mau="lam" tieu="Tự đăng xuất" phu="Chỉ dùng cho máy dùng chung (từ 2 bé)" /></View> : null}
        {coMaOff(m) ? <HangViec ic="mo_khoa" mau="xanh" tieu="Mã mở máy" phu={d.ct?.may.find((x) => x.id === id)?.matMang ? "Máy đang mất mạng · lấy mã cho con" : "Mã 6 số, máy không cần mạng"}
          bam={() => router.push({ pathname: "/may/[id]/ma-offline", params: { id } })} /> : null}
        {/* «Đổi tên máy» luôn có cho Ba Mẹ (cả lúc máy đang gỡ) */}
        {d.xem ? null : <HangViec ic="but" mau="lam" tieu="Đổi tên máy" phu={`Đang tên «${tenNgan}»`} bam={doiTen} />}
      </TheDs>
    </>
  );
  // #1284: đúng một hàng «Khoá máy này» (khoá theo máy — bảng them-tmezw761) | «Gỡ máy» (Ba Mẹ — bảng «Gỡ <máy> bằng cách nào?» + xác nhận);
  // máy đang khoá ⇒ «Mở khoá» ở nhóm Khoá / Mở, không còn nút khoá. Vai «Chỉ trông con» chỉ xem được cách gỡ tại máy.
  // #1305 (them-1016dwpz): hàng này là thanh nút cố định ở đáy màn (Man › day), luôn thấy — trước đây nằm cuối trang, phải lướt hết mới bấm được.
  const coKhoa = !khoaRieng && d.conDs.length > 0;
  const coGo = d.chu && !m.dangGo;
  const hangCuoi = coKhoa || coGo ? (
    <View style={{ flexDirection: "row", gap: 10 }}>
      {coKhoa ? <View style={{ flex: 1, minWidth: 0 }}><Nut chu="Khoá máy này" ic={hep ? undefined : "khoa"} ic3d nho={hep} sat rong motDong bam={() => setMo("khoa")} /></View> : null}
      {coGo ? <View style={{ flex: 1, minWidth: 0 }}><Nut chu="Gỡ máy" loai="huy" ic={hep ? undefined : "thoat"} ic3d nho={hep} sat rong motDong bam={() => setMo("chon_go")} /></View> : null}
    </View>
  ) : null;
  const goTaiMay = d.chu ? null : (
    <>
      <TieuMuc chu="Gỡ cài đặt" />
      <Nhom>
        <Dong dau tieu="Gỡ tại máy" phu="Cài đặt › Ứng dụng › AiiGrow trên máy của Con — cần mật khẩu quản trị của Ba Mẹ" trai={<BieuTron ic="may_tinh" mau="lam" />} bam={() => setMo("tai_may")} />
      </Nhom>
      <Chu co={13} mau={M.chu3}>Chỉ vai «Như Ba Mẹ» mới gỡ AiiGrow được — vai «Chỉ trông con» nhờ Ba Mẹ.</Chu>
    </>
  );
  return (
    <Man lui={{ chu: "Quay lại" }} tieu={ten} noi={noi} tai={tai} day={hangCuoi}
      phai={tot && !d.xem ? (
        <Pressable onPress={doiTen} accessibilityRole="button" accessibilityLabel="Đổi tên máy" style={{ width: 44, height: 44, alignItems: "center", justifyContent: "center" }}>
          <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: M.the, alignItems: "center", justifyContent: "center", ...KHOI.nho }}><Icon3D ten="but" co={20} /></View>
        </Pressable>
      ) : undefined}>
      {tot ? (
        // thiết kế m1 .san: thẻ hero navy (bàn Navy 17/11) — hình máy 88 (khiên) · bé đang dùng · «✓ Đang bảo vệ» + chip «Máy chung · 2 bé» · nền máy
        <Pressable onPress={chung ? () => router.push({ pathname: "/may/[id]/chi-tiet", params: { id } }) : undefined} disabled={!chung} accessibilityRole={chung ? "button" : undefined}
          accessibilityLabel={chung ? `${ten}, xem chi tiết từng bé` : undefined}
          style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 14, borderRadius: 28, overflow: "hidden", ...KHOI_HERO }}>
          <View style={{ width: 88, height: 88, borderRadius: 24, backgroundColor: M.the, alignItems: "center", justifyContent: "center", ...KHOI.heroThe }}>
            <Icon3D ten={hinhMay(m.nen, chung, m.ten)} co={64} />
            <View style={{ position: "absolute", right: -6, bottom: -6 }}><Icon3D ten="khien" co={36} /></View>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
            {ai ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingRight: 4 }}>
                <AvtCon c={ai} co={28} toi />
                <Chu kieu="rat" co={16} dong={2} mau={HERO.chu} style={{ flexShrink: 1 }}>{chung ? cauDangDung(tenAi!, d.cm?.dangDung ?? m.dangDung) : tenAi!}</Chu>
              </View>
            ) : <Chu kieu="rat" co={16} mau={HERO.chu}>{d.conDs.length ? "Chưa bé nào đang dùng" : "Chưa có bé dùng máy"}</Chu>}
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", columnGap: 8, rowGap: 2, marginTop: 2 }}>
              {m.choCon ? <Chu kieu="rat" co={13} mau={HERO.chu}>{CHO_CON}</Chu> : <Chu kieu="rat" co={13} mau={M.ok}>✓ Đang bảo vệ</Chu>}
              <View style={{ paddingHorizontal: 7, paddingVertical: 1, borderRadius: 9, backgroundColor: M.the }}>
                <Chu kieu="rat" co={11.5} mau={M.chu}>{chung ? `Máy chung · ${d.conDs.length} bé` : "Máy riêng"}</Chu>
              </View>
              {m.phienBan ? <Chu kieu="dam7" co={12} mau="#E3D9CB">{`Bản ${m.phienBan}`}</Chu> : null}
            </View>
            <Chu kieu="dam7" co={12} mau="#E3D9CB" dong={1}>{`${tenNen(m.nen, m.ten)}${!chung && d.ct ? ` · ${cheDo}` : ""}${chung ? " · xem từng bé ›" : ""}`}</Chu>
          </View>
        </Pressable>
      ) : !sua ? (
        // #657: mất mạng / đang tắt / đang gỡ — một trạng thái, không còn «Đang bảo vệ» cạnh «Máy đang mất mạng»
        <Bao loai="canh" ic={hien === "mat_mang" ? "wifi" : "canh_bao"} tieu={`${tenNgan} · ${TEN_HIEN_THI[hien]}`}
          loi={hien === "mat_mang" ? `${m.lanCuoi ? `Báo về lần cuối ${truoc(m.lanCuoi)}` : "Chưa nhận được tin từ máy"}. Lúc này máy chưa gửi phút chơi về nên chưa trừ sao, và chưa nhận danh sách app mới. ${goiYMayImLau(m.lanCuoi, m.nen) ?? "Ba Mẹ không cần làm gì: máy có mạng lại là tự gửi phút, trừ sao và theo danh sách như cũ."}`
            : hien === "dang_go" ? "AiiGrow đang được gỡ khỏi máy này, máy biến khỏi danh sách khi gỡ xong."
            : "Máy đang tắt hoặc chưa báo về nên chưa trừ sao, chưa nhận lệnh mới. Ba Mẹ không cần làm gì: bật máy lên là máy tự trừ sao và theo danh sách như cũ."} />
      ) : (
        // bm2-may-m2 «lệch chuẩn»: cảnh đào cao 210 — bong bóng việc thiếu đầu tiên, máy 3D + dấu «!» cam, Grow «so-tay» góc phải, chip «… · vẫn trừ sao»;
        // dưới là tiêu đề «<máy> chưa được bảo vệ» 20/800 + một câu
        <>
          <View style={{ height: 210, borderRadius: 28, backgroundColor: M.the, overflow: "hidden", ...KHOI.the }}
            accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <View style={{ position: "absolute", left: 22, top: 60 }}><Icon3D ten={hinhMay(m.nen, chung, m.ten)} co={80} /></View>
            {/* máy 80 (HTML 104): chip «… · vẫn trừ sao» xuống 2–3 dòng khi giãn chữ (WCAG 1.4.12) không chạm máy — cổng DE-ANH */}
            <View style={{ position: "absolute", left: 88, top: 54, width: 40, height: 40, borderRadius: 20, backgroundColor: "#0A1629", alignItems: "center", justifyContent: "center",
              boxShadow: `${BONG.nho}, inset 0px 0px 0px 2px rgba(217,174,87,0.85)` }}>
              <Chu kieu="tieu" co={24} mau={M.diem}>!</Chu>
            </View>
            <View style={{ position: "absolute", right: -10, bottom: -34 }}><Rob ten="so-tay" co={136} /></View>
            {m.baoVeThieu?.[0] || m.vanDe[0] ? (
              <View style={{ position: "absolute", left: 16, top: 14, right: 16, alignSelf: "flex-start" }}>
                <View style={{ alignSelf: "flex-start", paddingVertical: 8, paddingHorizontal: 12, borderTopLeftRadius: 16, borderTopRightRadius: 16, borderBottomRightRadius: 16, borderBottomLeftRadius: 4,
                  backgroundColor: M.the, boxShadow: BONG.nho }}>
                  <Chu kieu="rat" co={13.5} dong={2} style={{ lineHeight: 18 }}>{`${(m.baoVeThieu?.[0]?.ten ?? m.vanDe[0]?.cauBaMe ?? "").replace(/[.!]$/, "")}!`}</Chu>
                </View>
              </View>
            ) : null}
            <View style={{ position: "absolute", left: 16, bottom: 14, right: 132, alignItems: "flex-start" }}><View style={{ paddingHorizontal: 11, paddingVertical: 5, borderRadius: 12, backgroundColor: M.the }}>
              <Chu kieu="rat" co={12.5} mau={M.canh} dong={2}>{phutAi != null ? `Hôm nay ${chuPhut(phutAi)} · vẫn trừ sao` : `Báo về ${truoc(m.lanCuoi) || "chưa lần nào"} · vẫn trừ sao`}</Chu>
            </View></View>
          </View>
          <View style={{ paddingHorizontal: 6, gap: 4 }}>
            <Chu kieu="rat" co={20} style={{ lineHeight: 26, letterSpacing: -0.3 }}>{`${tenNgan} chưa được bảo vệ`}</Chu>
            <Chu kieu="dam" co={14} mau={M.chu2} style={{ lineHeight: 20 }}>{m.baoVeCau && !/việc cần sửa/.test(m.baoVeCau) ? m.baoVeCau
              : `Grow vẫn trừ sao khi ${tenAi ?? "con"} chơi, nhưng ${tenNgan} chưa được khoá đủ nên con tự tắt được.`}</Chu>
            {/* bong bóng chỉ nêu việc đầu ⇒ các việc còn lại (và vấn đề tuân thủ khi không có danh sách việc thiếu) liệt kê ở đây */}
            {(m.baoVeThieu?.length ?? 0) > 1 ? <View>{m.baoVeThieu!.slice(1).map((x) => <TickDong key={x.ma} trang="x" chu={x.ten} />)}</View> : null}
            {!m.baoVeThieu?.length && m.vanDe.length ? <View>{m.vanDe.map((v) => <TickDong key={v.loai} trang="x" chu={v.cauBaMe} />)}</View> : null}
          </View>
        </>
      )}
      {hangRieng}

      {/* #861: agent Windows báo tài khoản quản trị chưa có mật khẩu (status.quanTriTrong) ⇒ bé tự vào tài khoản đó và gỡ được AiiGrow; hết khi máy báo đã ổn */}
      {win && m.quanTriTrong?.length ? (
        <Bao loai="canh" ic="canh_bao" tieu={`${ten}: tài khoản quản trị chưa có mật khẩu — bé có thể tự vào và gỡ AiiGrow (${m.quanTriTrong.join(", ")})`}
          loi="Cách sửa: trên máy Con, vào Settings › Accounts › Sign-in options đặt mật khẩu cho tài khoản đó, hoặc mở AiiGrow trên máy Con bằng tài khoản Ba Mẹ." />
      ) : null}

      {/* Máy chưa nối bé nào (bé riêng của máy vừa bị xoá hồ sơ…): máy khoá, chờ Ba Mẹ chọn bé */}
      {!d.conDs.length && d.cm ? (
        <Bao loai="canh" ic="canh_bao" tieu="Chưa bé nào dùng máy này" loi="Máy đang khoá cho tới khi Ba Mẹ chọn bé dùng máy.">
          {d.xem ? null : <Nut chu="Chọn bé dùng máy này" loai="vien" nho bam={() => router.push({ pathname: "/may/[id]/ai-dung", params: { id } })} />}
        </Bao>
      ) : null}

      {/* m2 «Nếu để vậy»: 3 hậu quả khi máy chưa được bảo vệ — ô lõm xám 88 (thiết kế .vi) */}
      {sua ? (
        <>
          <TieuMuc chu="Nếu để vậy" />
          <View style={{ flexDirection: "row", gap: 8 }}>
            {([["mo_khoa", "Con tự tắt\nđược Grow"], ["game", "Mở cả app\nngoài danh sách"], ["dongho", "Chơi không\ntrừ sao"]] as const).map(([ic, chu]) => (
              <View key={ic} style={{ flex: 1, minHeight: 88, paddingVertical: 8, borderRadius: 20, backgroundColor: M.xamSoft, boxShadow: BONG.lom, alignItems: "center", justifyContent: "center", gap: 6 }}>
                <Icon3D ten={ic} co={28} />
                <Chu kieu="rat" co={12.5} mau={M.chu2} style={{ textAlign: "center", lineHeight: 16 }}>{chu}</Chu>
              </View>
            ))}
          </View>
          {/* #1360: chỉ còn «Con tự gỡ được khoá» ⇒ nút nói rõ là xem cách chuyển Apple ID trẻ em */}
          {!d.xem && m.baoVeThieu?.length ? <Nut chu={m.baoVeThieu.length === 1 && m.baoVeThieu[0].ma === "appleIdTreEm" ? "Xem cách chuyển sang Apple ID trẻ em" : `Sửa ${tenNgan} trong ${m.baoVeThieu.length} bước`} rong bam={() => router.push({ pathname: "/may/[id]/sua", params: { id } })} /> : null}
        </>
      ) : null}
      {/* data-toi bm2-trang-chu: về màn trước (Trang chủ hoặc Máy của con); mở thẳng (không có màn trước) ⇒ Trang chủ */}
      {!tot ? <Nut chu="Để sau" loai="vien" rong bam={() => (router.canGoBack() ? router.back() : router.replace("/hom-nay"))} /> : null}

      {/* m1: hai ô nổi — app đang mở (phút trên máy này) · sao còn của bé (= phút chơi) */}
      {tot && ai && (d.app || saoAi != null || phutAi != null) ? (
        <View style={{ flexDirection: "row", gap: 10 }}>
          <Pressable onPress={() => router.push(`/da-dung/${ai.id}` as never)} accessibilityRole="button" style={[{ flex: 1, gap: 2, padding: 16, borderRadius: 26, backgroundColor: M.the }, KHOI.the]}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon3D ten={d.app ? "game" : "dongho"} co={22} /><Chu kieu="rat" co={13.5} mau={M.chu2} dong={1} style={{ flexShrink: 1 }}>{d.app?.tenApp ?? "Hôm nay"}</Chu></View>
            <Chu kieu="rat" co={28} so style={{ letterSpacing: -0.8, lineHeight: 32, marginTop: 4 }}>{String(phutAi ?? 0)}<Chu kieu="rat" co={14} mau={M.chu2}> phút</Chu></Chu>
            {d.app ? <Chu kieu="rat" co={12.5} mau={M.chinhInk} dong={1}><Chu kieu="rat" co={12.5} mau={M.chinh}>● Đang mở</Chu>{m.dangDung?.tu ? ` từ ${gioPhut(m.dangDung.tu)}` : " trên máy này"}</Chu>
              : <Chu kieu="rat" co={12.5} mau={M.chinhInk} dong={1}>trên máy này</Chu>}
          </Pressable>
          {saoAi != null ? (
            <Pressable onPress={() => router.push(`/vi/${ai.id}` as never)} accessibilityRole="button" style={[{ flex: 1, gap: 2, padding: 16, borderRadius: 26, backgroundColor: M.the }, KHOI.the]}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Icon3D ten="sao" co={22} /><Chu kieu="rat" co={13.5} mau={M.chu2} dong={1} style={{ flexShrink: 1 }}>{`${tenAi} còn`}</Chu></View>
              <Chu kieu="rat" co={28} so mau={noAi ? M.canh : M.diemInk} style={{ letterSpacing: -0.8, lineHeight: 32, marginTop: 4 }}>{`${saoAi}`}<Chu kieu="rat" co={14} mau={noAi ? M.canh : M.diemInk}> sao</Chu></Chu>
              <Chu kieu="rat" co={12.5} mau={noAi ? M.canh : M.chinhInk} dong={1}>{noAi ? "đang nợ Ba Mẹ" : boAi!.so.cau.phut}</Chu>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* lời xin đang chờ của bé dùng máy (thẻ đào .xin) */}
      {tot && xin0 ? (
        <Pressable onPress={() => router.push(`/yeu-cau/${xin0.id}` as never)} accessibilityRole="button"
          style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 66, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 28, backgroundColor: M.chonSoft, ...KHOI.the }}>
          <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: M.xamSoft, boxShadow: BONG.lom, alignItems: "center", justifyContent: "center" }}><Icon3D ten={xin0.loai === "them_gio" ? "dongho" : "web"} co={24} /></View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Chu kieu="rat" co={15} dong={1}>{`${tenXin} xin ${/^xin\s/i.test(tieuXin(xin0)) ? tieuXin(xin0).replace(/^xin\s+/i, "") : tieuXin(xin0).replace(/^./, (x) => x.toLowerCase())}`}</Chu>
            <Chu kieu="dam7" co={12.5} mau={M.canh} dong={1}>{`${gioPhut(xin0.created_at)} · ${(xin0 as { device_id?: string | null }).device_id === id ? "đang chờ trên máy này" : "đang chờ"}${d.xin.length > 1 ? ` · +${d.xin.length - 1} lời xin` : ""}`}</Chu>
          </View>
          <Chu kieu="rat" co={14} mau={M.canh}>Xem ›</Chu>
        </Pressable>
      ) : null}

      {/* #1063: lệnh gỡ / hẹn gỡ đang chờ — trạng thái, hiện trước các nhóm */}
      {m.dangGo ? (
        <Bao loai="lam" ic="dong_ho_cat" tieu={cauGo(m) ?? "Đang chờ máy nhận lệnh gỡ…"}
          loi={m.banMoi
            ? `Bản «${m.ten}» này không còn trên máy nên không nhận được lệnh gỡ. Xoá hẳn bản cũ khỏi danh sách; muốn gỡ AiiGrow khỏi máy thì gỡ «${m.banMoi.ten}».`
            : `Gửi ${truoc(m.dangGo.tu)}.${m.choMayBat ? ` Máy chưa liên lạc từ lúc gửi${m.lienLacCuoi ? ` (lần cuối ${truoc(m.lienLacCuoi)})` : ""}.` : ""} Trong lúc chờ, máy chạy Giám sát (không theo danh sách App & web). Khi có mạng, máy tự gỡ AiiGrow rồi tự rời danh sách; gỡ tại máy cũng tự báo về. Máy không bật lại nữa? Lệnh chờ quá ${NGAY_XOA_HAN} ngày mà máy vẫn không liên lạc thì bạn xoá hẳn được.`}>
          {d.chu ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              {m.coTheXoaHan ? <Nut chu="Xoá hẳn khỏi danh sách" loai="vien" nho bam={() => setMo("xoa")} /> : null}
              {m.banMoi ? <Nut chu={`Mở «${m.banMoi.ten}»`} loai="vien" nho bam={() => router.push({ pathname: "/may/[id]", params: { id: m.banMoi!.id } })} /> : null}
              {m.banMoi ? null : <Nut chu="Huỷ gỡ" loai="vien" nho dangChay={dangChay} bam={() => lam(async () => { const r = await bm.goi<{ huy: boolean }>(`may/${id}/go/huy`, {}); bao(r.huy ? `Đã huỷ lệnh gỡ — ${m.ten} tiếp tục được bảo vệ` : "Không còn lệnh gỡ nào đang chờ"); await tai(); })} />}
              {m.banMoi ? null : <Nut chu="Gỡ tại máy" loai="vien" nho bam={() => setMo("tai_may")} />}
            </View>
          ) : null}
        </Bao>
      ) : null}

      {m.henGo && !m.dangGo ? (
        <Bao loai="canh" ic="dong_ho_cat" tieu={`Hẹn gỡ AiiGrow lúc ${gioHen(m.henGo.luc)}`}
          loi={`Đặt ${truoc(m.henGo.tu)}, không nhập mật khẩu. Tới giờ máy nhận lệnh gỡ như bình thường; tới lúc đó máy vẫn được bảo vệ. Không phải bạn đặt hoặc đổi ý: bấm «Huỷ hẹn gỡ».`}>
          {d.chu ? (
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <Nut chu="Huỷ hẹn gỡ" loai="vien" nho dangChay={dangChay} bam={() => lam(async () => { const r = await bm.goi<{ huy: boolean }>(`may/${id}/go/huy`, {}); bao(r.huy ? `Đã huỷ hẹn gỡ — ${m.ten} tiếp tục được bảo vệ` : "Không còn hẹn gỡ nào"); await tai(); })} />
            </View>
          ) : null}
        </Bao>
      ) : null}

      {/* #1063 nhóm «Khoá / Mở»: khoá riêng máy, khoá mọi máy của bé, mở khẩn cấp */}
      <TieuMuc chu="Khoá / Mở" />
      {/* #772: khoá THEO BÉ (con/:id/khoa) áp xuống mọi máy của bé — hiện ở trang máy + nút Mở khoá (trước chỉ khoá theo máy mới có) */}
      {choNhan ? (
        <Bao loai="canh" ic="wifi" tieu="Đã gửi — máy sẽ nhận khi có mạng"
          loi={`Lệnh «${SU_KIEN[choNhan.loai]}» gửi lúc ${gio(choNhan.created_at)}; ${tenNgan} chưa báo về từ lúc đó. Máy có mạng lại là tự làm theo.`} />
      ) : null}
      {(m.khoaBe ?? []).map((b) => (
        <Bao key={b.id} loai="lam" ic="khoa" tieu={`${tenGoi(b.ten)} đang bị khoá · mọi máy`}
          loi={`${b.den ? `Khoá tới ${gio(b.den)}` : "Khoá tới khi Ba Mẹ mở"} — ${(m.conDs?.length ?? 0) >= 2 ? `máy dùng chung: khoá áp khi ${tenGoi(b.ten)} dùng máy này, ` : ""}các máy khác của ${tenGoi(b.ten)} cũng khoá.`}>
          {d.xem ? null : <Nut chu={`Mở khoá ${tenGoi(b.ten)}`} ic="mo_khoa" loai="vien" nho dangChay={dangChay} bam={() => lam(async () => {
            await moLaiMay(b.id, tenGoi(b.ten), bao, tai); await tai();
          })} />}
        </Bao>
      ))}
      {khoaRieng && cauKhoaRieng ? (
        <Bao loai="lam" ic="khoa" tieu={`${tenNgan} ${cauKhoaRieng.charAt(0).toLowerCase()}${cauKhoaRieng.slice(1)}`}
          loi={chung ? "Mọi bé đều không vào được máy này — máy khác vẫn dùng bình thường." : "Chỉ máy này khoá — máy khác của con vẫn dùng bình thường."}>
          <Nut chu={`Mở khoá ${tenNgan}`} ic="mo_khoa" loai="vien" nho dangChay={dangChay} bam={moKhoaRieng} />
        </Bao>
      ) : null}
      {moDen ? (
        <Bao loai="lam" ic="mo_khoa" tieu={khanCap && moDen === m.moKhanCapDen ? "Đang mở khẩn cấp" : "Đang mở thêm giờ"} loi={`Giải trí được mở tới ${gio(moDen)} — trừ khi đang Khoá ngay (lúc đó máy vẫn khoá).`}>
          {d.xem ? null : <Nut chu="Khoá lại ngay" loai="vien" nho bam={() => lam(async () => { await bm.goi(`may/${id}/mo-khan-cap/huy`, {}); bao(ai ? `Đã khoá lại ${ten} — thêm giờ của ${tenAi} trên mọi máy cũng đóng` : `Đã khoá lại ${ten}`); await tai(); })} />}
        </Bao>
      ) : null}

      {!khanCap ? (
        <Nhom>
          <Dong dau tieu="Mở khẩn cấp" phu="Tạm mở giải trí có hạn giờ khi Con đang cần (vẫn giữ giờ chơi trong ngày)" trai={<BieuTron ic="mo_khoa" mau="vang" />} bam={() => setMo("khan")} />
        </Nhom>
      ) : null}

      {/* «Máy này ai dùng?» (Windows / Mac / Android): công tắc gán / bỏ gán từng bé; đầu mục ⇒ màn chọn đủ (them-okpa735o) */}
      {!motCon && d.cm && d.cm.ds.length > 1 ? (
        <>
          <MucPhai chu="Máy này ai dùng?" phai={`${d.conDs.length}/${d.cm.ds.length} bé ›`} bam={() => router.push({ pathname: "/may/[id]/ai-dung", params: { id } })} />
          <TheDs>
            {[...d.cm.ds].sort((a, b) => Number(b.dangDung) - Number(a.dangDung)).map((c, k) => {
              const rieng = c.mayKhac.find((x) => x.rieng);
              const luu = luuGan?.id === c.id ? luuGan : null;
              return (
                <View key={c.id} style={[{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60 }, keDau(k)]}>
                  <AvtCon c={c} co={36} />
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <Chu kieu="rat" dong={1}>{tenGoi(c.ten)}</Chu>
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 4, flexWrap: "wrap" }}>
                      {luu ? <Chu kieu="dam" co={12.5} mau={M.chinhInk}>Đang lưu…</Chu> : null}
                      {c.dangDung ? <Chu kieu="dam" co={12.5} mau={M.chu3}>Đang dùng</Chu> : null}
                      <SaoNho n={saoTu(c).sao} />
                      {!c.dangDung && rieng ? <Chu kieu="dam" co={12.5} mau={M.chu3} dong={1} style={{ flexShrink: 1 }}>{`· có ${rieng.ten.replace(/ (của|·) .*$/, "")} riêng`}</Chu> : null}
                    </View>
                  </View>
                  {d.xem ? null : <CongTac bat={luu ? luu.gan : c.gan} tat={!!luuGan} nhan={`${tenGoi(c.ten)} được dùng ${tenNgan}`} doi={(v) => bamCongTac(c, v)} />}
                </View>
              );
            })}
          </TheDs>
          {canMot && d.conDs.length <= 1 ? <HopChu loai="dao">Máy cần ít nhất 1 bé. Muốn bỏ hẳn máy này thì gỡ máy («Gỡ máy» bên dưới).</HopChu> : null}
          <BaoLoi loi={loiGan} />
          <Chu kieu="dam" co={12.5} mau={M.chu3} style={{ marginHorizontal: 8, lineHeight: 18 }}>
            {chung ? "Mỗi bé chọn tên + PIN để vào máy. Chơi trên máy này chỉ trừ sao của bé đang dùng; «Đổi người» dừng trừ sao của bé trước."
              : d.conDs.length === 1 ? "Một bé dùng máy này nên bé vào thẳng, không hỏi PIN. Bật thêm bé thì máy thành dùng chung: mỗi bé chọn tên + PIN để vào."
              : "Bật bé nào thì bé đó dùng được máy này. Từ 2 bé trở lên, mỗi bé chọn tên + PIN để vào."}
          </Chu>
        </>
      ) : null}

      {caiDat}

      {m.suKien.length ? (
        <>
          <NhomTieu chu="Nhật ký" />
          <Nhom>
            {(hetNk ? m.suKien : m.suKien.slice(0, 5)).map((s, i) => <DongSuKien key={i} s={s} dau={i === 0} nen={m.nen} />)}
          </Nhom>
          {!hetNk && m.suKien.length > 5 ? (
            <Pressable onPress={() => setHetNk(true)} accessibilityRole="button" hitSlop={8} style={{ alignSelf: "center", minHeight: 44, justifyContent: "center", paddingHorizontal: 12 }}>
              <Chu kieu="rat" co={14} mau={M.lienKet}>Xem hết nhật ký ›</Chu>
            </Pressable>
          ) : null}
        </>
      ) : null}

      {goTaiMay}

      {/* #1041: bỏ bé đang dùng máy ⇒ hỏi lại (máy chủ đăng xuất bé ngay — devices.con_dang_dung = null) */}
      <BangTruot mo={!!hoiBo} dong={() => setHoiBo(null)} hinh={hinhMay(m.nen, chung, m.ten)} hinhDao tieu={hoiBo ? `Bỏ ${tenGoi(hoiBo.ten)} khỏi ${tenNgan}?` : ""}>
        <Chu kieu="dam" mau={M.chu2} style={{ textAlign: "center", marginTop: -4, lineHeight: 20 }}>
          {hoiBo ? `${tenGoi(hoiBo.ten)} đang dùng máy này — bỏ ra sẽ đăng xuất bé ngay.` : ""}
        </Chu>
        <Nut chu={hoiBo ? `Bỏ ${tenGoi(hoiBo.ten)} ra` : "Bỏ ra"} loai="huy" rong bam={() => { const c = hoiBo; setHoiBo(null); if (c) doiGan(c, false); }} />
        <Nut chu="Để sau" loai="vien" rong bam={() => setHoiBo(null)} />
      </BangTruot>

      <BangTruot mo={mo === "khan"} dong={dong} tieu={`Mở khẩn cấp ${m.ten}`}>
        <Chu mau={M.chu2}>Giải trí được mở trong khoảng thời gian bạn chọn. Khoá ngày vẫn giữ nguyên. Việc này được ghi nhật ký và báo cho Ba Mẹ khác.</Chu>
        <Chu kieu="rat" co={14} style={{ marginTop: 12, marginBottom: 6 }}>Thời lượng</Chu>
        <Chips ds={PHUT.map((p) => ({ gia: p, chu: `${p} phút` }))} chon={[phut]} doi={(v) => setPhut(v)} />
        <View style={{ marginTop: 12 }}>
          <ONhap nhan="Lý do (tuỳ chọn)" value={lyDo} onChangeText={(t) => setLyDo(t.slice(0, 200))} placeholder="VD: Con làm xong bài, thưởng 30 phút" />
        </View>
        <BaoLoi loi={loiLam} />
        <Nut chu={`Mở ${phut} phút`} rong dangChay={dangChay} bam={() => lam(async () => {
          await bm.goi(`may/${id}/mo-khan-cap`, { phut, lyDo: lyDo.trim() || undefined }); dong(); bao(`Đã mở khẩn cấp ${m.ten} ${phut} phút`); await tai();
        })} />
      </BangTruot>

      {/* #967 «Gỡ <máy> bằng cách nào?»: một nút «Gỡ máy» rồi mới chọn gỡ từ xa (hoặc xoá khỏi danh sách khi máy chưa đồng bộ lần nào) hay gỡ tại máy */}
      <BangTruot mo={mo === "chon_go"} dong={dong} hinh={hinhMay(m.nen, chung, m.ten)} hinhDao tieu={`Gỡ ${ten} bằng cách nào?`}>
        <Nhom>
          {/* đã có hẹn gỡ mà tài khoản không có mật khẩu ⇒ gỡ từ xa chỉ hẹn lại đúng hẹn cũ (#945) ⇒ ẩn, hẹn gỡ hiện ở thẻ trên */}
          {m.daDongBo ? (!m.henGo || d.xn.matKhau ? (
            <Dong dau tieu="Gỡ từ xa" phu={m.henGo ? "Gỡ ngay, không chờ hẹn — cần nhập lại mật khẩu đăng nhập AiiGrow"
              : `Không cần cầm máy của con: máy tự gỡ sạch AiiGrow ở lần có mạng tới — ${cauXacNhanNgan(d.xn)}`}
              trai={<BieuTron ic="thoat" mau="do" />} bam={() => setMo("go")} />
          ) : null) : (
            <Dong dau tieu="Xoá khỏi danh sách" phu="Máy chưa đồng bộ lần nào nên không nhận được lệnh gỡ từ xa — chỉ bỏ máy khỏi danh sách"
              trai={<BieuTron ic="thoat" mau="do" />} bam={() => setMo("xoa")} />
          )}
          <Dong dau={!!m.daDongBo && !!m.henGo && !d.xn.matKhau} tieu="Gỡ tại máy" phu="Cầm máy của con, gỡ AiiGrow trong Cài đặt bằng mật khẩu quản trị của Ba Mẹ — dùng được cả khi máy mất mạng"
            trai={<BieuTron ic="may_tinh" mau="lam" />} bam={() => setMo("tai_may")} />
        </Nhom>
        <View style={{ marginTop: 8 }}><Nut chu="Giữ máy này" loai="vien" rong bam={dong} /></View>
      </BangTruot>

      {/* them-v4ovqk42 «Gỡ Máy cả nhà?» · them-18q14mik «Gỡ iPad của Bảo Minh?» */}
      <BangTruot mo={mo === "go"} dong={dong} hinh={hinhMay(m.nen, chung, m.ten)} hinhDao tieu={`Gỡ ${ten}?`}>
        <Chu kieu="dam" co={14} mau={M.chu2} style={{ textAlign: "center", marginTop: -4, lineHeight: 20 }}>{`Grow thôi trông máy này. ${chung ? `Các bé dùng ${ten}` : `Con dùng ${tenNgan}`} sẽ không bị trừ sao, không theo danh sách App & web.`}</Chu>
        <TheDs>
          {([["lich", "Báo cáo cũ vẫn giữ", "Lịch sử dùng máy không mất"], ["lap", "Ghép lại lúc nào cũng được", "Bằng mã 6 số như lần đầu"]] as const).map(([ic, tieu, phu], k) => (
            <View key={ic} style={[{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 56 }, keDau(k)]}>
              <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: M.xamSoft, alignItems: "center", justifyContent: "center" }}><Icon3D ten={ic} co={22} /></View>
              <View style={{ flex: 1, minWidth: 0 }}><Chu kieu="rat" co={14.5}>{tieu}</Chu><Chu kieu="dam" co={12} mau={M.chu3}>{phu}</Chu></View>
            </View>
          ))}
        </TheDs>
        <Chu co={13} mau={M.chu3}>Máy tự gỡ sạch AiiGrow ở lần đồng bộ tới (máy tắt / mất mạng thì chờ tới khi có mạng). Xác nhận lại tài khoản để chắc là Ba Mẹ.</Chu>
        <XacNhanGo xn={d.xn} tt={xnTt} chuNut={`Gỡ ${tenNgan} khỏi AiiGrow`} choHen dangChay={dangChay} loi={loiLam} lam={(bc) => goMay(false, bc)} quenMk={() => { const dd = d.dd; dong(); router.push({ pathname: "/quen-mat-khau", params: /^\d+$/.test(dd) ? { dd } : {} }); }} />
        <View style={{ marginTop: 8 }}><Nut chu="Giữ máy này" loai="vien" rong bam={dong} /></View>
      </BangTruot>

      <BangTruot mo={mo === "xoa"} dong={dong} tieu={`Xoá hẳn ${m.ten} khỏi danh sách?`}>
        <Chu mau={M.chu2}>
          {m.banMoi
            ? `Máy đã được cài lại thành «${m.banMoi.ten}» nên bản cũ này không nhận được lệnh gỡ. Xoá hẳn chỉ bỏ bản cũ khỏi danh sách — «${m.banMoi.ten}» vẫn được bảo vệ như cũ.`
            : m.daDongBo
            ? `Máy đã ${NGAY_XOA_HAN} ngày không liên lạc nên chưa nhận được lệnh gỡ. Xoá hẳn thì máy rời danh sách ngay, nhưng nếu AiiGrow vẫn còn trên máy, bạn phải gỡ tại máy (xem «Gỡ tại máy»).`
            : "Máy này chưa đồng bộ lần nào nên không nhận được lệnh gỡ. Xoá hẳn thì máy rời danh sách ngay. Nếu đã lỡ cài AiiGrow trên máy đó, hãy gỡ tại máy (xem «Gỡ tại máy»)."}
        </Chu>
        <XacNhanGo xn={d.xn} tt={xnTt} chuNut="Xoá hẳn" dangChay={dangChay} loi={loiLam} lam={(bc) => goMay(true, bc)} quenMk={() => { const dd = d.dd; dong(); router.push({ pathname: "/quen-mat-khau", params: /^\d+$/.test(dd) ? { dd } : {} }); }} />
        <View style={{ marginTop: 8 }}><Nut chu="Xem cách gỡ tại máy" loai="vien" rong bam={() => { dong(); setMo("tai_may"); }} /></View>
        <View style={{ marginTop: 8 }}><Nut chu="Giữ lại" loai="ma" rong bam={dong} /></View>
      </BangTruot>

      <BangTruot mo={mo === "tai_may"} dong={dong} tieu="Gỡ AiiGrow ngay trên máy">
        {win ? (
          <>
            <Chu mau={M.chu2}>Máy có mạng thì dùng «Gỡ từ xa» cho nhanh. Gỡ ngay trên máy của Con (có mạng hay không đều được):</Chu>
            <Chu style={{ marginTop: 10 }}>1. Trên máy đó, mở Cài đặt → Ứng dụng → Ứng dụng đã cài → AiiGrow → Gỡ cài đặt. Đang ở tài khoản của Con cũng được: Windows sẽ hỏi tài khoản và mật khẩu quản trị — của Ba Mẹ, nên Con không tự gỡ được.</Chu>
            <Chu style={{ marginTop: 6 }}>2. Bấm Yes. AiiGrow gỡ dịch vụ, danh sách app, khay, thông báo đăng nhập, tệp và cấu hình. Máy có mạng thì tự báo về và rời danh sách ở đây; không có mạng thì vào lại đây bấm «Gỡ máy» › «Gỡ từ xa», sau {NGAY_XOA_HAN} ngày bạn xoá hẳn được.</Chu>
            <Chu style={{ marginTop: 6 }}>3. Không thấy AiiGrow trong «Ứng dụng» (máy cài bản cũ)? Bấm Start, gõ PowerShell, chuột phải → «Run as administrator», rồi gõ:</Chu>
            <Chu kieu="rat" co={13.5} style={{ marginTop: 6 }} mau={M.chinhInk}>{'& "C:\\Program Files\\AiiGrow\\AiiGrow.Setup.exe" --uninstall'}</Chu>
            <Chu co={13} mau={M.chu3} style={{ marginTop: 4 }}>Báo không tìm thấy tệp thì tải lại bộ cài ở {GOC}/tai, giải nén, rồi chạy AiiGrow.Setup.exe --uninstall từ thư mục đó (thường là thư mục Tải về của tài khoản bạn đang dùng).</Chu>
            <Chu co={13} mau={M.chu3} style={{ marginTop: 6 }}>Lỡ xoá máy khỏi danh sách mà chưa gỡ được tại máy: sau {GIO_MO_COI} giờ không còn trong gia đình, AiiGrow trên máy tự thôi theo danh sách (không khoá, không giới hạn app) cho tới khi được gỡ.</Chu>
          </>
        ) : (
          <Chu mau={M.chu2}>Trên máy của Con: mở phần quản lý ứng dụng / hồ sơ quản lý của hệ điều hành, gỡ AiiGrow bằng mật khẩu của Ba Mẹ. Cần giúp thì chat với AiiLab.</Chu>
        )}
        <View style={{ marginTop: 12 }}><Nut chu="Đã hiểu" loai="vien" rong bam={dong} /></View>
      </BangTruot>

      {/* them-tmezw761 «Khoá <máy>?»: khoá THEO MÁY (POST may/:id/khoa) — mọi bé trên máy «Sẽ khoá», máy khác «Vẫn dùng» */}
      <BangKhoaTheoMay mo={mo === "khoa"} dong={dong} may={{ id, ten: tenNgan, nen: m.nen }} con={d.conDs} dangDung={m.dangDung?.id ?? null} app={d.app?.tenApp ?? null}
        khac={khac} xong={(chu, hoan) => { bao(chu, () => { hoan().then(tai, tai); }); tai(); }} />
    </Man>
  );
}

function DongSuKien({ s, dau, nen }: { s: SuKienTuanThu; dau: boolean; nen?: string }) {
  const xau = s.loai === "may_ngoai_vong" || s.loai === "tuan_thu_lech";
  const tot = s.loai === "may_tro_lai" || s.loai === "tuan_thu_on" || s.loai === "go_may";
  return (
    <Dong dau={dau} tieu={SU_KIEN[s.loai] ?? s.loai} phu={`${truoc(s.created_at)}${chiTiet(s, nen)}`}
      trai={<BieuTron ic={xau ? "canh_bao" : tot ? "tick" : "lich"} mau={xau ? "do" : tot ? "xanh" : "lam"} />} />
  );
}

const gio = (iso: string) => new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" });
// #1359: tên dễ hiểu của phần AiiGrow bị tắt (khớp server/lib/cau-de-hieu.ts › tenThanhPhan) — không hiện tên trường kỹ thuật
const TEN_THANH_PHAN: Record<string, string> = { monitor: "phần theo dõi thời gian", troNang: "quyền Trợ năng", usageStats: "quyền Truy cập dữ liệu sử dụng",
  dichVu: "dịch vụ AiiGrow", khay: "biểu tượng AiiGrow" };
const tenThanhPhan = (k: string, nen?: string) => k === "quyenQuanLy"
  ? (nen === "ios" ? "quyền Thời gian sử dụng" : nen === "android" ? "quyền quản lý thiết bị" : "quyền quản lý") : TEN_THANH_PHAN[k] ?? "một phần của AiiGrow";
function chiTiet(s: SuKienTuanThu, nen?: string) {
  const c = s.chi_tiet || {};
  if (s.loai === "tuan_thu_lech" && c.loai === "app_tat") {
    const ds = [...new Set((Array.isArray(c.tat) ? c.tat : []).map((k: unknown) => tenThanhPhan(String(k), nen)))];
    return ds.length ? ` · AiiGrow bị tắt ${ds.join(", ")}` : " · AiiGrow bị tắt";
  }
  if (s.loai === "may_ngoai_vong" && typeof c.matNhipPhut === "number") return ` · ${chuImLau(c.matNhipPhut)} không có tín hiệu`;
  if (s.loai === "doi_ten_may" && c.tu && c.den) return ` · từ «${c.tu}» thành «${c.den}»`;
  if (s.loai === "khoa_ngay") return typeof c.den === "string" ? ` · tới ${gio(c.den)}` : " · tới khi Ba Mẹ mở";
  if (s.loai === "mo_khan_cap" && c.phut) return ` · ${c.phut} phút${c.lyDo ? ` — ${c.lyDo}` : ""}`;
  return "";
}
