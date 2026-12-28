// Ứng dụng khay của HỌC VIÊN (agent-win Tray) — hai chiều với Ba Mẹ: nhận nhiệm vụ, làm + nộp, xem điểm + quà, nhận thông báo.
// Không thêm bảng: dựng từ tasks / submissions / points / rewards / redemptions / messages / events sẵn có (lib/nhiem-vu.ts, phan-thuong.ts,
// vi.ts). Đường /api/device/hoc-vien/* chỉ là cổng cho token thiết bị (máy riêng của Con) — mọi luật (tần suất, thời gian tối thiểu, ảnh trùng,
// trừ điểm, tồn kho) vẫn nằm ở các hàm nghiệp vụ gốc, khay không tự quyết điều gì.
import { boSoTuQuy } from "./bo-so.ts";
import { one, q } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { ghiSuKien } from "./nhat-ky.ts";
import { nop, nvCuaCon, type AnhNop } from "./nhiem-vu.ts";
import { cuaHang, doiQua } from "./phan-thuong.ts";
import { tomTatVi } from "./vi.ts";
import { tuanChuoi } from "./thanh-tich.ts";
import { gioiHanMay, quyHomNay, saoKepGioiHan } from "./quy-gio.ts";
import { cheDoCua, TEN_NHOM_DS } from "./chan-co-ban.ts";
import { hhmmDiaPhuong } from "./gio.ts";

/** `phieu` (#963): id phiếu quà của tin «đã trao» / «đã huỷ» — máy Con chỉ đóng hộp «Chờ Ba Mẹ trao» của ĐÚNG phiếu đó (sự kiện cũ không có ⇒ bỏ trống). */
/** `sao` (#947): tin «đã trao» của lần «Phát quà» — sao khả dụng trước / sau lần phát, giá, phần ứng; `huy`: phiếu đó Ba Mẹ đã huỷ sau đó. */
type TinHocVien = { id: string; loai: string; tieu: string; noi: string; luc: string; phieu?: string;
  sao?: { gia: number; truoc: number; sau: number; ung: number }; huy?: boolean };
/** #759: tin duyệt đã gửi Con rồi bị Ba Mẹ «Hoàn tác» — `id` = id tin duyệt cũ (khay đã hiện thì đóng popup, báo «Ba Mẹ đã hoàn tác»). */
type TinThuHoi = { id: string; ten: string; luc: string };

const iso = (d: Date) => new Date(d).toISOString();
const KHONG_LAM_DUOC = new Set(["da_xong"]);

/** Màn chính của khay: điểm + cấp, việc cần làm (kèm lý do «cần bổ sung»), lượt gần đây, lời khen, quà đang chờ Ba Mẹ trao. */
export async function tongQuan(con: string, now = new Date()) {
  const c = await one<{ id: string; ten: string; family_id: string; che_do_chan: string | null }>(`select id, ten, family_id, che_do_chan from children where id = $1`, [con]);
  if (!c) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
  // 14/11: chuỗi ngày (thanh-tich.tuanChuoi) chạy song song với phần còn lại — máy Con hỏi tong-quan thường xuyên
  const [vi, nvs, boSung, qy, chuoi] = await Promise.all([
    tomTatVi(con), nvCuaCon(con),
    q<{ task_id: string; ly_do: string | null }>(
      `select distinct on (task_id) task_id, ly_do from submissions where child_id = $1 and trang_thai = 'can_bo_sung' order by task_id, created_at desc`, [con]),
    quyHomNay(con, now), tuanChuoi(con),
  ]);
  const ds = nvs.filter((x) => !KHONG_LAM_DUOC.has(x.trang_thai_con));
  const lyDo = new Map(boSung.map((x) => [x.task_id, x.ly_do]));
  return {
    con: { id: c.id, ten: c.ten },
    // #262: «Mở hết» (không chặn, không trừ sao) | «Theo danh sách» — khay «Hôm nay Ba Mẹ để chế độ Mở hết»
    cheDo: cheDoCua(c.che_do_chan),
    soDu: vi.soDu, tongKiem: vi.tongKiem, capDo: vi.capDo, diemChoDuyet: vi.diemChoDuyet,
    // 05/11: sao (= điểm) + quỹ giờ chơi hôm nay (lib/quy-gio.ts) cho khay mới «Hôm nay»: «Giờ chơi còn lại 18 phút · Đã chơi 42 / 60»
    // 15/11: `sao` = số dư Con thấy (ÂM khi đang nợ) · soSao = nợ, phút còn chơi (1 sao = 1 phút), hết sao + câu sẵn
    sao: vi.sao, saoChoDuyet: vi.diemChoDuyet, soSao: saoKepGioiHan(qy), so: boSoTuQuy(qy), gioiHan: gioiHanMay(qy.gioiHan),   // #302: phút chơi được kẹp theo giới hạn ngày / lượt
    // 14/11 (con-ngay-thuong 25): «5 ngày liền!» + 7 ô ngày — máy Con hiện sau «Ba Mẹ duyệt rồi!»
    chuoi,
    quy: { conPhut: qy.conPhut, daDung: qy.daDung, tongPhut: qy.tongPhut, quyNgayPhut: qy.quyNgayPhut, themPhut: qy.themPhut, dangNgu: qy.dangNgu,
      dangHoc: qy.dangHoc, khoa: qy.khoa, gioNgu: qy.gioNgu, gioHoc: qy.gioHoc, tyLe: qy.tyLe, doiSao: qy.doiSao, choXinThem: qy.choXinThem },
    nhiemVu: ds.map((x) => ({
      id: x.id, ten: x.ten, moTa: x.mo_ta, nhom: x.nhom, diem: x.diem, bangChung: x.bang_chung, kieu: x.kieu, han: x.han ? new Date(x.han).toISOString() : null,
      phutToiThieu: x.phut_toi_thieu, trangThai: x.trang_thai_con, luot: x.luot_dang, homNay: x.hom_nay, dangCho: x.dang_cho, toiDaNgay: x.toi_da_ngay,
      giaoRieng: !!x.giao_cho, lyDo: x.trang_thai_con === "can_bo_sung" ? (x.ly_do ?? lyDo.get(x.id) ?? null) : null,
      sao: x.diem, hinh: x.hinh ?? null, lapLai: x.lap_lai ?? null, gioNhac: x.gio_nhac ?? null, lamLai: x.lam_lai, loiNhan: x.loi_nhan, bo: x.bo ?? null,
    })),
    gan: (await q<{ id: string; ten: string; trang_thai: string; diem: number | null; ly_do: string | null; loi_khen: string | null; luc: Date }>(
      `select s.id, t.ten, s.trang_thai, s.diem, s.ly_do, s.loi_khen, coalesce(s.duyet_luc, s.nop_luc, s.created_at) as luc
       from submissions s join tasks t on t.id = s.task_id
       where s.child_id = $1 and s.trang_thai in ('cho_duyet', 'duoc_duyet', 'tu_choi', 'can_bo_sung') and s.created_at > now() - interval '14 days'
       order by s.created_at desc limit 15`, [con])).map((x) => ({ id: x.id, ten: x.ten, trangThai: x.trang_thai, diem: x.diem, lyDo: x.ly_do, loiKhen: x.loi_khen, luc: iso(x.luc) })),
    loiKhen: (await q<{ id: string; noi_dung: string; phan_hoi: string | null; created_at: Date }>(
      `select id, noi_dung, phan_hoi, created_at from messages where child_id = $1 order by created_at desc limit 5`, [con]))
      .map((x) => ({ id: x.id, noiDung: x.noi_dung, phanHoi: x.phan_hoi, luc: iso(x.created_at) })),
    phieuCho: (await q<{ id: string; ten: string; diem: number; created_at: Date }>(
      `select id, ten, diem, created_at from redemptions where child_id = $1 and trang_thai = 'giu' order by created_at desc`, [con]))
      .map((x) => ({ id: x.id, ten: x.ten, diem: x.diem, luc: iso(x.created_at) })),
  };
}

const SO_NGAY_TIN = 7;
/** Sự kiện ghi trong giao dịch mang giờ LÚC MỞ giao dịch (`now()`), nên có thể «cũ» hơn mốc khay vừa hỏi — lùi 5 phút cho khỏi sót; khay lọc trùng theo `id`. */
const LUI_PHUT = 5;

/** Thông báo cho khay: nhiệm vụ mới (giao riêng hoặc mở cho cả nhà), Ba Mẹ duyệt / từ chối / yêu cầu bổ sung, lời khen, quà đã trao / bị huỷ.
 *  `sau` = `bay` của lần hỏi trước (máy chủ tự lùi 5 phút, khay lọc trùng theo `id`); không có `sau` ⇒ 7 ngày gần nhất (để khay hiện trong hộp thư, không bật toast). */
/** `may`: máy đang hỏi (khay) — tin khoá riêng máy / mở khẩn cấp (gắn với MỘT máy) chỉ tới đúng máy đó, kể cả máy dùng chung (sự kiện không có child_id). */
export async function tinCho(con: string, sau?: Date | null, may?: string | null): Promise<{ ds: TinHocVien[]; thuHoi: TinThuHoi[]; bay: string }> {
  const c = await one<{ family_id: string; tz: string | null }>(`select c.family_id, f.tz from children c join families f on f.id = c.family_id where c.id = $1`, [con]);
  if (!c) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
  const tu = sau && Number.isFinite(sau.getTime()) ? new Date(sau.getTime() - LUI_PHUT * 60_000) : new Date(Date.now() - SO_NGAY_TIN * 86_400_000);
  const evQ = q<{ id: string; loai: string; chi_tiet: Record<string, unknown>; created_at: Date; ten_nguoi: string | null }>(
    `select e.id, e.loai, e.chi_tiet, e.created_at, p.ten as ten_nguoi from events e left join parents p on p.id = e.nguoi
     where e.family_id = $4 and (e.child_id = $1 or (e.loai = 'doi_luat_web' and e.chi_tiet->>'ca_nha' = 'true') or (e.device_id = $3 and e.loai in ('khoa_may', 'mo_khan_cap'))) and e.created_at > $2
     and e.loai in ('giao_nhiem_vu', 'duyet_nhiem_vu', 'tu_duyet_nhiem_vu', 'tu_choi_nhiem_vu', 'can_bo_sung', 'loi_khen', 'xac_nhan_qua', 'huy_qua', 'huy_hieu',
                  'lam_lai_nhiem_vu', 'them_gio', 'dong_y_yeu_cau', 'bo_qua_yeu_cau', 'cho_vay', 'tu_choi_yeu_cau', 'tang_sao',
                  'khoa_ngay', 'khoa_may', 'mo_khan_cap', 'doi_luat_web', 'them_vao_danh_sach', 'duyet_ke_hoach', 'nho_sua_ke_hoach')
       -- #902: chỉ tin Ba Mẹ THẬT SỰ thêm / chặn web: luật web đặt cho cả nhà (ca_nha) tới mọi Con; danh sách chỉ mục có cờ web
       and (e.loai <> 'doi_luat_web' or e.child_id = $1 or e.chi_tiet->>'ca_nha' = 'true')
       and (e.loai <> 'them_vao_danh_sach' or (e.child_id = $1 and e.chi_tiet->'ds' @> '[{"web": true}]'::jsonb))
       -- #822 / #823: khoá / mở khẩn cấp — chỉ máy được khoá / mở (máy khác của bé không đổi gì); chỉ báo LƯỢT CÒN HIỆU LỰC: hạn đã qua, đã mở lại / huỷ,
       -- hoặc có lượt mới cùng loại (đổi hạn, «Hoàn tác Mở lại» bật lại khoá) ⇒ lượt cũ không báo (giờ cũ sai). Lọc theo family_id + created_at để dùng events_gd.
       and (e.loai not in ('khoa_may', 'mo_khan_cap') or e.device_id is not distinct from $3)
       and not (e.loai in ('khoa_ngay', 'khoa_may', 'mo_khan_cap') and e.chi_tiet ? 'den' and (e.chi_tiet->>'den')::timestamptz <= now())
       and not (e.loai = 'khoa_ngay' and exists (select 1 from events h where h.family_id = e.family_id and h.created_at >= e.created_at and h.seq > e.seq
              and h.child_id = e.child_id and h.loai in ('mo_lai', 'khoa_ngay')))
       and not (e.loai = 'khoa_may' and exists (select 1 from events h where h.family_id = e.family_id and h.created_at >= e.created_at and h.seq > e.seq
              and h.device_id = e.device_id and h.loai in ('mo_khoa_may', 'khoa_may')))
       and not (e.loai = 'mo_khan_cap' and exists (select 1 from events h where h.family_id = e.family_id and h.created_at >= e.created_at and h.seq > e.seq
              and h.device_id = e.device_id and h.loai in ('huy_mo_khan_cap', 'mo_khan_cap')))
       -- #258: «Bỏ qua» chỉ báo Con sau 60 giây (Ba Mẹ còn Hoàn tác được — hoàn tác thì sự kiện bị thu hồi)
       and (e.loai <> 'bo_qua_yeu_cau' or e.created_at <= now() - interval '60 seconds')
       -- #759: lượt duyệt đã bị Ba Mẹ «Hoàn tác» được đánh dấu thu_hoi ngay lúc hoàn tác ⇒ không báo Con (duyệt lại tạo sự kiện mới, số sao đúng)
       and coalesce(e.chi_tiet->>'thu_hoi', '') <> 'true'
       -- #263: «Ba Mẹ cho vay N sao» cũng chờ hết 60 giây Hoàn tác; khoản vay đã rút trọn (hoan_tac_vay không «mot_phan») thì không báo
       and (e.loai <> 'cho_vay' or (e.created_at <= now() - interval '60 seconds' and not exists (select 1 from events h where h.child_id = e.child_id
              and h.loai = 'hoan_tac_vay' and h.created_at >= e.created_at and h.created_at <= e.created_at + interval '61 seconds' and not (h.chi_tiet ? 'mot_phan'))))
       -- «Ba Mẹ chưa cho vay sao»: chỉ lời xin vay (lời xin cũ them_gio / ngoai_le / ngoai_gio cũng là vay từ 15/11)
       and (e.loai <> 'tu_choi_yeu_cau' or e.chi_tiet->>'loai' in ('vay_sao', 'them_gio', 'ngoai_le', 'ngoai_gio'))
     order by e.created_at desc limit 50`, [con, tu, may ?? null, c.family_id]);
  // #759 (ba câu chạy song song): hoàn tác SAU khi khay có thể đã nhận tin duyệt ⇒ id tin duyệt bị thu hồi
  const thuHoiQ = q<{ id: string; ten: string | null; created_at: Date }>(
    `select chi_tiet->>'thu_hoi_id' as id, chi_tiet->>'ten' as ten, created_at from events
     where child_id = $1 and loai = 'hoan_tac_duyet' and created_at > $2 and chi_tiet ? 'thu_hoi_id' order by created_at desc limit 20`, [con, tu]);
  const moiQ = q<{ id: string; ten: string; diem: number; created_at: Date }>(
    `select id, ten, diem, created_at from tasks where family_id = $1 and bat and ke_hoach_id is null and giao_cho is null and bang_chung <> 'tu_dong' and created_at > $2
     and (han is null or han > now()) order by created_at desc limit 20`, [c.family_id, tu]);
  // #947: phiếu «Phát quà» đã bị huỷ ⇒ tin «đã trao» của nó mang cờ huy (khay không bật hộp «Ba Mẹ đã trao quà!» cho quà đã huỷ)
  const huyQ = q<{ id: string }>(
    `select id from redemptions where child_id = $1 and ba_me_phat and trang_thai = 'huy' and xu_ly_luc > $2`, [con, tu]);
  const [ev, moi, thuHoiR, huyR] = await Promise.all([evQ, moiQ, thuHoiQ, huyQ]);
  const daHuy = new Set(huyR.map((x) => x.id));
  const s = (v: unknown) => String(v ?? "").trim();
  const tz = c.tz || "Asia/Ho_Chi_Minh";
  const ra: TinHocVien[] = [];
  for (const e of ev) {
    const d = e.chi_tiet ?? {};
    const luc = new Date(e.created_at).toISOString();
    const phieu = (e.loai === "xac_nhan_qua" || e.loai === "huy_qua") && d.phieu ? { phieu: s(d.phieu) } : {};
    const them = (tieu: string, noi: string, loai = e.loai) => ra.push({ id: e.id, loai, tieu, noi, luc, ...phieu });
    switch (e.loai) {
      case "giao_nhiem_vu": them("Nhiệm vụ mới từ Ba Mẹ", `«${s(d.ten)}» · ${s(d.diem)} sao`); break;
      case "duyet_nhiem_vu": them("Ba Mẹ đã duyệt", `«${s(d.ten)}» · +${s(d.diem)} sao`); break;
      case "tu_duyet_nhiem_vu": them("Con được cộng sao", `«${s(d.ten)}» · +${s(d.diem)} sao`); break;
      case "lam_lai_nhiem_vu": them("Ba Mẹ nhờ con làm lại", `«${s(d.ten)}»${d.loi_nhan ? ` · ${s(d.loi_nhan)}` : d.ly_do ? ` · ${s(d.ly_do)}` : ""}`); break;
      case "them_gio": them("Ba Mẹ cho thêm giờ", `+${s(d.phut)} phút chơi hôm nay`); break;
      case "tu_choi_nhiem_vu": them("Ba Mẹ chưa nhận bài", `«${s(d.ten)}» · ${s(d.ly_do)}`); break;
      case "can_bo_sung": them("Ba Mẹ nhờ bổ sung", `«${s(d.ten)}» · ${s(d.ly_do)}`); break;
      case "loi_khen": them("Lời nhắn từ Ba Mẹ", s(d.noi_dung)); break;
      case "xac_nhan_qua": {
        them("Ba Mẹ đã trao quà!", d.phut ? `${s(d.ten)} · +${s(d.phut)} phút` : s(d.ten));
        const tin = ra[ra.length - 1];
        if (d.diem !== undefined && d.truoc !== undefined && d.sau !== undefined) tin.sao = { gia: Number(d.diem) || 0, truoc: Number(d.truoc) || 0, sau: Number(d.sau) || 0, ung: Number(d.ung) || 0 };
        if (d.phieu && daHuy.has(s(d.phieu))) tin.huy = true;
        break;
      }
      // #757: Ba Mẹ từ chối phiếu đang chờ trao ⇒ «Ba Mẹ đã từ chối · đã hoàn 50 sao»; quà bị xoá khỏi bảng giá (ly_do xoa_qua) ⇒ câu riêng
      case "huy_qua": {
        // sao thật về ví = giá quà − phần ứng đã gỡ (go_vay, phiếu «Phát quà · ứng N») — không báo «hoàn 100» khi con chỉ được lại 80
        const soHoan = Number(d.hoan) - (Number(d.go_vay) || 0);
        const hoan = soHoan > 0 ? ` · đã hoàn ${soHoan} sao` : "";
        // #947: Ba Mẹ huỷ lần «Phát quà» (ly_do huy_phat) ⇒ «Ba Mẹ đã huỷ quà · đã hoàn N sao»
        them(d.ly_do === "xoa_qua" ? `Quà không còn trong danh sách${hoan}` : d.ly_do === "huy_phat" ? `Ba Mẹ đã huỷ quà${hoan}` : `Ba Mẹ đã từ chối${hoan}`, `«${s(d.ten)}»`);
        break;
      }
      // #1461: Ba Mẹ trả lời kế hoạch con lập
      case "duyet_ke_hoach": {
        const bo = Array.isArray(d.bo) ? d.bo.map(s) : [];
        them(`Ba Mẹ đã duyệt kế hoạch ${s(d.khoang)}`, bo.length ? `Ba Mẹ bỏ ${bo.length} việc: ${bo.slice(0, 3).map((x) => `«${x}»`).join(", ")}${bo.length > 3 ? "…" : ""}` : `${s(d.so_viec)} việc, tới ngày con làm nhé`);
        break;
      }
      case "nho_sua_ke_hoach": them(`Ba Mẹ nhờ con sửa kế hoạch ${s(d.khoang)}`, `«${s(d.loi_nhan)}»`); break;
      case "huy_hieu": them("Huy hiệu mới", s(d.ten ?? d.ma)); break;
      // #258: kết quả lời xin app / web — «Mẹ Lan đã thêm Roblox · Tính phút» / «Ba Mẹ chưa thêm Roblox lúc này. Con xin lại sau được nhé»
      case "dong_y_yeu_cau":
        if (d.gia_tri && d.tep) them(`${s(d.ten_nguoi) || "Ba Mẹ"} cho mở tệp ${s(d.gia_tri)}`, "Con mở lại tệp trên máy nhé · tệp bị sửa thì phải xin lại");   // #1018
        else if (d.gia_tri && d.mo_tam) them(`${s(d.ten_nguoi) || "Ba Mẹ"} cho mở ${s(d.gia_tri)} ${s(d.phut)} phút`, "Lần này thôi · chưa thêm vào danh sách");
        else if (d.gia_tri && d.nhom) them(`${s(d.ten_nguoi) || "Ba Mẹ"} đã thêm ${s(d.gia_tri)}`,
          d.nhom === "khong_tinh_phut" ? `Nhóm «${TEN_NHOM_DS.khong_tinh_phut}» · không trừ sao${d.loi_nhan ? ` · «${s(d.loi_nhan)}»` : ""}`
            : `Nhóm «${TEN_NHOM_DS.tinh_phut}» · 1 sao = 1 phút${d.loi_nhan ? ` · «${s(d.loi_nhan)}»` : ""}`);
        break;
      case "bo_qua_yeu_cau": them(`${s(d.ten_nguoi) || "Ba Mẹ"} chưa thêm ${s(d.gia_tri)} lúc này`, "Con xin lại sau được nhé"); break;
      // #263 / #265: kết quả lời xin vay sao — «Mẹ Lan cho vay 15 sao» / «Mẹ Lan chưa cho vay sao» (khay Windows bật màn them-fsif1cbl / them-zo8kohea)
      case "cho_vay": them(`${s(e.ten_nguoi) || "Ba Mẹ"} cho vay ${s(d.so_sao)} sao`, `+${s(d.so_sao)} sao · con đang nợ ${s(d.no_sau)} sao · sao nhiệm vụ trả nợ trước`); break;
      case "tang_sao": them(`${s(e.ten_nguoi) || "Ba Mẹ"} tặng con ${s(d.so_sao)} sao`, `+${s(d.so_sao)} sao · ${s(d.ly_do)}`); break;
      case "tu_choi_yeu_cau": them(`${s(e.ten_nguoi) || "Ba Mẹ"} chưa cho vay sao`, d.ly_do ? `«${s(d.ly_do)}»` : "Con làm nhiệm vụ để có sao nhé"); break;
      // #822 / #823: Ba Mẹ khoá máy / mở khẩn cấp ⇒ dòng trong thông báo của bé (khay báo cùng đường với các tin khác, cả khi bé không nhìn lúc máy đổi)
      // #902: Ba Mẹ thật sự thêm / chặn web (không đoán từ chênh lệch danh sách — mở khoá, tên miền đi kèm tự sinh không ghi các sự kiện này)
      case "doi_luat_web": case "them_vao_danh_sach": { const t = tinWeb(e.loai, d); if (t) them(t.tieu, t.noi, t.loai); break; }
      case "khoa_ngay": case "khoa_may": case "mo_khan_cap": { const t = tinKhoaMo(e.loai, d, tz); if (t) them(t.tieu, t.noi); break; }
    }
  }
  for (const t of moi) ra.push({ id: "nv:" + t.id, loai: "nhiem_vu_moi", tieu: "Nhiệm vụ mới cho cả nhà", noi: `«${t.ten}» · ${t.diem} sao`, luc: new Date(t.created_at).toISOString() });
  ra.sort((a, b) => (a.luc < b.luc ? 1 : -1));
  // #759: hoàn tác SAU khi khay có thể đã nhận tin duyệt ⇒ trả id tin duyệt bị thu hồi (khay chỉ xử lý id nó đã thấy; khay cũ bỏ qua trường này)
  const thuHoi = thuHoiR.map((x) => ({ id: x.id, ten: x.ten ?? "", luc: new Date(x.created_at).toISOString() }));
  return { ds: ra, thuHoi, bay: new Date().toISOString() };
}

/** #902: tin «Ba Mẹ vừa cho phép thêm web» (`them_web`) / «vừa chặn thêm web» (`chan_web`) từ sự kiện `doi_luat_web` {muc, trang_thai} hoặc
 *  `them_vao_danh_sach` {ds:[{ten, nhom, web?}]} — sự kiện cũ không có cờ (`them` / `chan` / `web`) ⇒ không báo (không backfill). */
export function tinWeb(loai: string, d: Record<string, unknown>): { loai: "them_web" | "chan_web"; tieu: string; noi: string } | null {
  const s = (v: unknown) => String(v ?? "").trim();
  if (loai === "doi_luat_web") {
    const muc = s(d.muc);
    if (!muc) return null;
    if ((d.trang_thai === "giai_tri" || d.trang_thai === "cho_phep") && d.them === true)
      return { loai: "them_web", tieu: "Ba Mẹ vừa cho phép thêm web", noi: `${muc}. Con mở lại trình duyệt nếu trang chưa vào được nhé.` };
    if (d.trang_thai === "mac_dinh" && d.chan === true)
      return { loai: "chan_web", tieu: "Ba Mẹ vừa chặn thêm web", noi: `${muc}. Con mở lại trình duyệt nếu trang chưa đổi nhé.` };
    return null;
  }
  if (loai === "them_vao_danh_sach") {
    const ten = (Array.isArray(d.ds) ? d.ds as Record<string, unknown>[] : []).filter((x) => x?.web === true).map((x) => s(x.ten)).filter(Boolean);
    if (!ten.length) return null;
    const dong = ten.length <= 3 ? ten.join(", ") : `${ten.slice(0, 3).join(", ")} và ${ten.length - 3} trang khác`;
    return { loai: "them_web", tieu: "Ba Mẹ vừa cho phép thêm web", noi: `${dong}. Con mở lại trình duyệt nếu trang chưa vào được nhé.` };
  }
  return null;
}

/** #822 / #823: chữ tin cho bé khi Ba Mẹ khoá máy (theo bé `khoa_ngay` / riêng máy `khoa_may`) hoặc mở khẩn cấp (`mo_khan_cap`). `den` ISO ⇒ «hh:mm» giờ gia đình. */
export function tinKhoaMo(loai: string, d: Record<string, unknown>, tz: string): { tieu: string; noi: string } | null {
  const den = typeof d.den === "string" && Number.isFinite(Date.parse(d.den)) ? new Date(d.den) : null;
  const hhmm = den ? hhmmDiaPhuong(den, tz) : null;
  if (loai === "khoa_ngay" || loai === "khoa_may") {
    const may = loai === "khoa_may" && typeof d.ten === "string" && d.ten.trim() ? ` ${d.ten.trim()}` : "";
    return { tieu: `Ba Mẹ đã khoá máy${may}`, noi: hhmm ? `Máy mở lại lúc ${hhmm}. Con vẫn xem được nhiệm vụ và xin Ba Mẹ mở.` : "Khi Ba Mẹ mở máy, con học và chơi tiếp nhé." };
  }
  if (loai === "mo_khan_cap") return hhmm ? { tieu: `Ba Mẹ mở máy cho con đến ${hhmm}`, noi: "Con chơi và học thoải mái tới lúc đó nhé." } : null;
  return null;
}

/** Con trả lời một lời nhắn / lời khen của Ba Mẹ (một câu ngắn hoặc một biểu tượng) — Ba Mẹ thấy ở dòng thời gian của Con. */
export async function phanHoiLoiKhen(con: string, id: string, noi: unknown) {
  const ph = s2(noi);
  if (!ph) throw new LoiNghiepVu("thieu_noi_dung", "Viết vài chữ để trả lời nhé");
  const r = await q<{ family_id: string }>(`update messages set phan_hoi = $3 where id = $1 and child_id = $2 returning family_id`, [id, con, ph]);
  if (!r.length) throw new LoiNghiepVu("khong_thay", "Không thấy lời nhắn", 404);
  await ghiSuKien(r[0].family_id, "phan_hoi_con", { noi_dung: ph }, { con });          // Ba Mẹ nhận thông báo «Con nhắn lại»
  return { ok: true };
}
const s2 = (v: unknown) => String(v ?? "").trim().slice(0, 60);

/** Cửa hàng cho khay: chỉ các trường khay cần (camelCase), kèm «đủ điểm» / «còn thiếu». */
export async function cuaHangKhay(con: string, now = new Date(), o: { kemHet?: boolean } = {}) {
  // 06/11 (L14): voucher AiiCafe hiện lại (giữ sao chờ Ba Mẹ trao ⇒ mã QR + hạn); thêm dòng phụ, hình, điều kiện, sao đang giữ
  const r = await cuaHang(con, { kemHet: o.kemHet }, now);
  return {
    soDu: r.soDu, sao: r.soDu, saoGiu: r.saoGiu, so: r.so, tranSao: r.tranSao,
    qua: r.qua.map((x) => ({ id: x.id, ten: x.ten, loai: x.loai, diem: x.diem, sao: x.diem, phut: x.phut ?? null, menhGia: x.menh_gia, chiCuoiTuan: x.chi_cuoi_tuan,
      du: x.du, conThieu: x.conThieu, choTraoTu: x.choTraoTu, moTa: x.moTa, hinh: x.hinh, toiDaThang: x.toi_da_thang, tonKho: x.ton_kho, hetHang: x.hetHang,
      daDoiThang: x.daDoiThang, conLuotThang: x.conLuotThang, doiDuoc: x.doiDuoc, lyDo: x.lyDo, lyDoChu: x.lyDoChu })),   // #1157
  };
}

/** Kết quả đổi quà cho khay: `trangThai` = cho_trao | cho_xac_nhan | da_phat_hanh; voucher (nếu có) kèm mã. */
export async function doiQuaKhay(con: string, quaId: string) {
  const r = await doiQua(con, quaId, new Date(), { voucherTraoTay: true });
  return { phieu: r.phieu, trangThai: r.trang_thai, saoGiu: r.saoGiu, voucher: r.voucher ? { ma: r.voucher.ma, hetHan: iso(r.voucher.het_han) } : null };
}

/** Nộp bài cho khay: `trangThai` = cho_duyet | duoc_duyet (nhiệm vụ tự duyệt). */
export async function nopKhay(con: string, luot: string, b: { anh?: AnhNop[]; ghiChu?: unknown; ghiAm?: AnhNop | null }, now = new Date()) {
  const r = await nop(con, luot, b, now);
  return { trangThai: r.trang_thai, nghiTrung: r.nghi_trung };
}
