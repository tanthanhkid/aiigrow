// Cửa hàng phần thưởng (FR-04.01, 04.04, 04.05) + phiếu quà AiiCafe (FR-04.03, FR-09.02, Phụ lục A.4).
// Phút chơi KHÔNG bán ở cửa hàng: phiên giải trí trừ điểm theo phút thực dùng (lib/phien.ts); cửa hàng chỉ hiện bảng giá phút cho Con xem.
// Quà / đặc quyền: chọn là TRỪ điểm ngay (giữ chỗ) với phiếu «Chờ Ba Mẹ trao»; Ba Mẹ xác nhận đã trao, hoặc huỷ ⇒ hoàn điểm + trả tồn kho.
// Voucher AiiCafe (mô hình trả trước — mặc định, KE-HOACH 5.5): quỹ gia đình phải đủ mệnh giá; phát hành trừ điểm + trừ quỹ; mệnh giá
// ≥ `voucher_xac_nhan_tu` thì chờ Ba Mẹ xác nhận (điểm giữ, quỹ chưa trừ). Quầy quét: dùng MỘT lần (update có điều kiện, nguyên tử).
import { randomInt } from "node:crypto";
import { newId, one, q, tx, type Q } from "./db.ts";
import { LoiNghiepVu } from "./loi.ts";
import { thamSo } from "./cau-hinh.ts";
import { dauNgayUtc, gioDiaPhuong, laCuoiTuan } from "./gio.ts";
import { ghiDiem, khoaCon, noCua, saoKhaDung, soDu } from "./vi.ts";
import { ghiSuKien } from "./nhat-ky.ts";
import { choVay } from "./so-sao.ts";
import { boSoCon } from "./bo-so.ts";
import { anViTatMua } from "./mua-qua.ts";
import { goiY, LOI_TRAN_SAO, TRAN_SAO_QUA } from "./goi-y-qua.ts";

// TỪ 05/11 (thiết kế chốt L10): quà đổi bằng sao ⇒ «Đã gửi Ba Mẹ» (phiếu giu = chờ trao) ⇒ Ba Mẹ bấm «Đã trao» (da_trao). Quà «Thêm N phút
// chơi» (loai phut) trao xong ⇒ N phút cộng vào QUỸ hôm nay (lib/quy-gio.ts). Phiếu AiiCafe + quỹ: NGỪNG PHÁT — API Ba Mẹ / Con không tạo,
// không đổi, không hiện voucher nữa (`ngungVoucher`); bảng + hàm giữ nguyên để voucher cũ còn hạn vẫn quét ở quầy và Admin đối soát.
// 06/11 (L14 đảo L10 phần voucher): voucher AiiCafe BẬT LẠI theo kiểu trao tay (giữ sao ⇒ Ba Mẹ trao ⇒ mã QR + hạn) — đường mới ở lib/api-s3.ts
// (gọi trước api-sao.ts), không cần quỹ phiếu. Cờ này chỉ còn cho đường cũ của api-sao (không còn tới được với API Ba Mẹ / Con / khay).
export const NGUNG_VOUCHER = true;
export const LOAI_QUA = ["voucher", "qua", "dac_quyen", "tiet_kiem", "phut"] as const;

export type Qua = { id: string; family_id: string; ten: string; loai: string; diem: number; menh_gia: number | null; ton_kho: number | null;
  toi_da_thang: number | null; chi_cuoi_tuan: boolean; can_xac_nhan: boolean; bat: boolean;
  /** 06/11 (L14, SCHEMA_S3): dòng phụ, mã hình, áp cho Con nào (null = mọi Con), mã quà mẫu (lib/qua-bang-gia.ts) */
  mo_ta?: string | null; hinh?: string | null; ap_cho?: string[] | null; mau?: string | null };

/** Mẫu quà cho thư viện Admin (POST qua/mau của Ba Mẹ dùng QUA_MAC_DINH). #433 B11: khớp bảng giá sao hiện tại — cùng tên / số sao với quà mặc định.
 *  #1157: lấy từ goi-y-qua.ts (một nguồn), không chép tay nữa. Bỏ «Thêm 30 phút chơi»: phút chơi không còn là quà (1 sao = 1 phút). */
export const MAU_QUA = ["bua_toi", "an_kem", "do_choi_nho", "xem_phim"].map((ma) => { const { ma: _, ...m } = goiY(ma); return { ...m, loai: m.loai as string }; });

function kiemQua(b: Record<string, unknown>, o: { diemCu?: number } = {}) {
  const ten = String(b.ten ?? "").trim().slice(0, 60);
  if (!ten) throw new LoiNghiepVu("thieu_ten", "Đặt tên phần thưởng");
  const loai = (LOAI_QUA as readonly string[]).includes(String(b.loai)) ? String(b.loai) : "qua";
  const diem = Number(b.diem);   // #1056: 2.5 / -5 ⇒ lỗi rõ, không làm tròn / đổi dấu lặng lẽ
  // #1056 + #1157: trần chung với app (TRAN_SAO_QUA). `diemCu` (sửa quà): quà cũ đã lỡ vượt trần vẫn sửa tên / hình… được khi không đổi giá
  const trongTran = diem <= TRAN_SAO_QUA || (o.diemCu !== undefined && diem === o.diemCu);
  if (!Number.isInteger(diem) || diem < 1 || !trongTran) { const e = new LoiNghiepVu("diem_sai", LOI_TRAN_SAO); e.them = { tranSao: TRAN_SAO_QUA }; throw e; }
  const menh = loai === "voucher" ? Math.round(Number(b.menh_gia)) : null;
  if (loai === "voucher" && !(menh! >= 1000)) throw new LoiNghiepVu("menh_gia_sai", "Phiếu quà cần mệnh giá");
  const phut = loai === "phut" ? Math.round(Number(b.phut)) : null;
  if (loai === "phut" && !(phut! >= 5 && phut! <= 240)) throw new LoiNghiepVu("phut_sai", "Quà phút chơi cần số phút (5–240)");
  const so = (v: unknown) => (v === null || v === undefined || v === "" ? null : Math.max(0, Math.round(Number(v)) || 0));
  // 06/11 (L14): dòng phụ, hình, áp cho (mảng id Con — đã kiểm thuộc nhà ở lib/qua-bang-gia.ts; null = mọi Con), mã mẫu
  const chu = (v: unknown, n: number) => (v === null || v === undefined || String(v).trim() === "" ? null : String(v).trim().slice(0, n));
  const ap = Array.isArray(b.ap_cho) && b.ap_cho.length ? [...new Set(b.ap_cho.map(String))].slice(0, 20) : null;
  return { ten, loai, diem, menh_gia: menh, phut, ton_kho: so(b.ton_kho), toi_da_thang: so(b.toi_da_thang),
    chi_cuoi_tuan: b.chi_cuoi_tuan === true, can_xac_nhan: b.can_xac_nhan === true, mo_ta: chu(b.mo_ta, 80), hinh: chu(b.hinh, 40), ap_cho: ap, mau: chu(b.mau, 40) };
}

/** `o.ngungVoucher` (API Ba Mẹ từ 05/11): không tạo phiếu AiiCafe mới. */
export async function taoQua(fam: string, b: Record<string, unknown>, o: { ngungVoucher?: boolean; t?: Q } = {}) {
  const v = kiemQua(b);
  if (o.ngungVoucher && v.loai === "voucher") throw new LoiNghiepVu("voucher_ngung", "Phiếu quà AiiCafe đã ngừng — tạo quà Ba Mẹ trao tay nhé", 400);
  const id = newId();
  await (o.t ?? q)(`insert into rewards(id, family_id, ten, loai, diem, menh_gia, ton_kho, toi_da_thang, chi_cuoi_tuan, can_xac_nhan, phut, mo_ta, hinh, ap_cho, mau)
     values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::text::jsonb,$15)`,
    [id, fam, v.ten, v.loai, v.diem, v.menh_gia, v.ton_kho, v.toi_da_thang, v.chi_cuoi_tuan, v.can_xac_nhan, v.phut, v.mo_ta, v.hinh,
      v.ap_cho ? JSON.stringify(v.ap_cho) : null, v.mau]);
  return id;
}

export async function suaQua(fam: string, id: string, b: Record<string, unknown>) {
  const cu = await one<Qua>(`select * from rewards where id = $1 and family_id = $2`, [id, fam]);
  if (!cu) throw new LoiNghiepVu("khong_thay", "Không thấy phần thưởng", 404);
  const v = kiemQua({ ...cu, ...b }, { diemCu: cu.diem });
  await q(`update rewards set ten=$2, diem=$3, menh_gia=$4, ton_kho=$5, toi_da_thang=$6, chi_cuoi_tuan=$7, can_xac_nhan=$8, bat=$9, phut=$10,
             mo_ta=$11, hinh=$12, ap_cho=$13::text::jsonb, loai=$14 where id = $1`,
    [id, v.ten, v.diem, v.menh_gia, v.ton_kho, v.toi_da_thang, v.chi_cuoi_tuan, v.can_xac_nhan, b.bat === undefined ? cu.bat : b.bat === true, v.phut,
      v.mo_ta, v.hinh, v.ap_cho ? JSON.stringify(v.ap_cho) : null, v.loai]);
}

/** Lần CON đổi trong tháng — phiếu 0 sao («Trao luôn», traoLuon) là Ba Mẹ trao, không tính vào «tối đa / tháng». */
async function soLanThang(t: Q, con: string, qua: string, tz: string, now: Date) {
  const ngay = gioDiaPhuong(now, tz).ngay;
  return (await t<{ n: number }>(`select count(*)::int as n from redemptions where child_id = $1 and reward_id = $2 and trang_thai <> 'huy' and diem > 0 and created_at >= $3`,
    [con, qua, dauNgayUtc(`${ngay.slice(0, 8)}01`, tz)]))[0].n;
}

/** #1157: lý do quà mờ (không đổi được lúc này) — mã + chữ hiện cho Con. `ba_me_cat` chỉ ở danh sách của Ba Mẹ (quà cất thì Con không thấy). */
export const LY_DO_QUA = { het_hang: "Hết hàng", du_thang: "Hết lượt tháng này", chi_cuoi_tuan: "Chỉ Thứ 7, CN", thieu_sao: "Thiếu {n} sao", ba_me_cat: "Ba Mẹ cất" } as const;
export type LyDoQua = keyof typeof LY_DO_QUA;
export const chuLyDo = (ma: LyDoQua, thieu = 0) => LY_DO_QUA[ma].replace("{n}", thieu.toLocaleString("vi-VN"));

/** Cửa hàng của Con: mọi phần thưởng đang bật (hết tồn kho thì ẩn — trừ khi `o.kemHet`), kèm «Đủ sao» / «Còn thiếu X sao».
 *  #1157: mỗi quà thêm `doiDuoc`, `lyDo` (het_hang · du_thang · chi_cuoi_tuan · thieu_sao · null) + `lyDoChu`, `daDoiThang`, `conLuotThang`; gốc thêm `tranSao`.
 *  `o.kemHet` (`?kemHet=1`, app mới): trả cả quà Ba Mẹ mua đã hết hàng (mờ, «Hết hàng») — app cũ không gửi nên vẫn ẩn như trước.
 *  `o.anVoucher` (API từ 05/11): bỏ phiếu AiiCafe. */
export async function cuaHang(con: string, o: { anVoucher?: boolean; kemHet?: boolean } = {}, now = new Date()) {
  const c = await one<{ family_id: string; tz: string }>(`select c.family_id, f.tz from children c join families f on f.id = c.family_id where c.id = $1`, [con]);
  if (!c) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
  const du = saoKhaDung(await soDu(con), con);
  // 06/11: quà «Áp cho» Con khác thì không hiện (ap_cho null = mọi Con)
  const tat = (await q<Qua & { phut: number | null }>(`select * from rewards where family_id = $1 and bat and ($3 or ton_kho is null or ton_kho > 0)
      and (ap_cho is null or ap_cho ? $2) order by diem`, [c.family_id, con, !!o.kemHet]))
    .filter((x) => !(o.anVoucher && x.loai === "voucher") && !anViTatMua(x));   // #1047: tắt mua quà ⇒ Con không thấy voucher
  // kemHet: dòng hết hàng cùng mã mẫu với dòng khác Con cũng thấy (themTuThuVien dồn số về một dòng, dòng kia ton_kho 0) ⇒ chỉ hiện một dòng mỗi mẫu
  const het = (x: Qua) => x.ton_kho !== null && x.ton_kho <= 0;
  const conHang = new Set(tat.filter((x) => x.mau && !het(x)).map((x) => x.mau)), daCo = new Set<string>();
  const ds = tat.filter((x) => {
    if (!het(x) || !x.mau) return true;
    if (conHang.has(x.mau) || daCo.has(x.mau)) return false;
    daCo.add(x.mau); return true;
  });
  // phiếu đang chờ Ba Mẹ trao của từng quà — «Đã đổi hôm qua · chờ Ba Mẹ trao»
  const cho = await q<{ reward_id: string; created_at: Date }>(`select reward_id, max(created_at) as created_at from redemptions
    where child_id = $1 and trang_thai = 'giu' and reward_id is not null group by reward_id`, [con]);
  const choTheo = new Map(cho.map((x) => [x.reward_id, new Date(x.created_at).toISOString()]));
  const saoGiu = (await q<{ n: number }>(`select coalesce(sum(diem), 0)::int as n from redemptions where child_id = $1 and trang_thai = 'giu'`, [con]))[0].n;
  // #1157: lần đổi tháng này theo từng quà — cùng luật với doiQua (soLanThang: bỏ phiếu huỷ, bỏ phiếu 0 sao Ba Mẹ «Trao luôn»; mốc đầu tháng giờ nhà)
  const tuThang = dauNgayUtc(`${gioDiaPhuong(now, c.tz).ngay.slice(0, 8)}01`, c.tz);
  const daDoi = new Map((await q<{ reward_id: string; n: number }>(`select reward_id, count(*)::int as n from redemptions where child_id = $1 and reward_id is not null
      and trang_thai <> 'huy' and diem > 0 and created_at >= $2 group by reward_id`, [con, tuThang])).map((x) => [x.reward_id, x.n]));
  const cuoiTuan = laCuoiTuan(gioDiaPhuong(now, c.tz).thu);
  return { soDu: du, sao: du, saoGiu, tranSao: TRAN_SAO_QUA, cuoiTuan, so: await boSoCon(con, now), qua: ds.map((x) => {
    const n = daDoi.get(x.id) ?? 0, conThieu = Math.max(0, x.diem - du);
    const hetHang = x.ton_kho !== null && x.ton_kho <= 0;
    // thứ tự ưu tiên: điều Con không tự gỡ được (hết hàng, hết lượt, sai ngày) trước «thiếu sao»
    const lyDo: LyDoQua | null = hetHang ? "het_hang" : x.toi_da_thang && n >= x.toi_da_thang ? "du_thang"
      : x.chi_cuoi_tuan && !cuoiTuan ? "chi_cuoi_tuan" : conThieu > 0 ? "thieu_sao" : null;
    return { ...x, sao: x.diem, du: du >= x.diem, conThieu, choTraoTu: choTheo.get(x.id) ?? null,
      moTa: x.mo_ta ?? null, hinh: x.hinh ?? null, menhGia: x.menh_gia, chiCuoiTuan: x.chi_cuoi_tuan, toiDaThang: x.toi_da_thang, tonKho: x.ton_kho,
      hetHang, daDoiThang: n, conLuotThang: x.toi_da_thang ? Math.max(0, x.toi_da_thang - n) : null,
      doiDuoc: lyDo === null, lyDo, lyDoChu: lyDo ? chuLyDo(lyDo, conThieu) : null };
  }) };
}

function maVoucher() {
  const CHU = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
  return "AG" + Array.from({ length: 10 }, () => CHU[randomInt(0, CHU.length)]).join("");
}

/** Con đổi một phần thưởng. → { phieu, trang_thai, voucher? }. `o.ngungVoucher` (API Con / khay từ 05/11): phiếu AiiCafe không đổi được nữa.
 *  `o.voucherTraoTay` (06/11, L14): voucher AiiCafe cũng GIỮ sao chờ Ba Mẹ trao như mọi quà — không cần quỹ phiếu; trao ⇒ phát mã QR + hạn. */
export async function doiQua(con: string, quaId: string, now = new Date(), o: { ngungVoucher?: boolean; voucherTraoTay?: boolean } = {}) {
  return tx(async (t) => {
    const fam = await khoaCon(t, con);
    const x = (await t<Qua & { phut: number | null }>(`select * from rewards where id = $1 and family_id = $2 and bat for update`, [quaId, fam]))[0];
    if (!x || (x.ap_cho && !x.ap_cho.includes(con))) throw new LoiNghiepVu("khong_thay", "Không thấy phần thưởng", 404);
    if (o.ngungVoucher && x.loai === "voucher") throw new LoiNghiepVu("voucher_ngung", "Phiếu quà AiiCafe đã ngừng — con chọn quà khác nhé", 409);
    if (anViTatMua(x)) throw new LoiNghiepVu("mua_qua_tat", "Quà này chưa đổi được — con chọn quà khác nhé", 409);   // #1047
    const f = (await t<{ tz: string; cau_hinh: Record<string, unknown>; quy_voucher: number }>(
      `select tz, cau_hinh, quy_voucher from families where id = $1 for update`, [fam]))[0];
    if (x.ton_kho !== null && x.ton_kho <= 0) throw new LoiNghiepVu("het_hang", "Phần thưởng này đã hết", 409);
    if (x.chi_cuoi_tuan && !laCuoiTuan(gioDiaPhuong(now, f.tz).thu)) throw new LoiNghiepVu("chi_cuoi_tuan", "Phần thưởng này chỉ đổi vào cuối tuần", 409);
    if (x.toi_da_thang && (await soLanThang(t, con, x.id, f.tz, now)) >= x.toi_da_thang)
      throw new LoiNghiepVu("du_thang", `Hết lượt tháng này — con đã đổi đủ ${x.toi_da_thang} lần`, 409);   // #1157
    const ts = thamSo(f.cau_hinh);
    const laVoucher = x.loai === "voucher";
    const canXacNhan = x.can_xac_nhan || (laVoucher && (o.voucherTraoTay || x.menh_gia! >= ts.voucher_xac_nhan_tu));
    if (laVoucher && !canXacNhan && f.quy_voucher < x.menh_gia!)
      throw new LoiNghiepVu("quy_thieu", "Quỹ phiếu quà của nhà mình chưa đủ — nhờ Ba Mẹ nạp thêm nhé", 409);
    await ghiDiem(t, con, -x.diem, laVoucher ? "voucher" : "doi_qua", `Đổi ${x.ten}`, { ref: x.id });
    if (x.ton_kho !== null) await t(`update rewards set ton_kho = ton_kho - 1 where id = $1`, [x.id]);
    const phieu = newId();
    const tt = laVoucher && !canXacNhan ? "xong" : "giu";       // quà / đặc quyền / tiết kiệm / voucher lớn: chờ Ba Mẹ
    await t(`insert into redemptions(id, child_id, reward_id, ten, loai, diem, trang_thai, phut) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [phieu, con, x.id, x.ten, x.loai, x.diem, tt, x.loai === "phut" ? x.phut : null]);
    let voucher: { ma: string; het_han: Date } | undefined;
    if (laVoucher) {
      const ma = maVoucher();
      const het = new Date(now.getTime() + ts.voucher_han_ngay * 86_400_000);
      await t(`insert into vouchers(id, ma, family_id, child_id, redemption_id, menh_gia, diem, trang_thai, het_han, trao_tay) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,
        [newId(), ma, fam, con, phieu, x.menh_gia, x.diem, canXacNhan ? "cho_xac_nhan" : "da_phat_hanh", het, !!o.voucherTraoTay]);
      if (!canXacNhan) {
        await t(`update families set quy_voucher = quy_voucher - $2 where id = $1`, [fam, x.menh_gia]);
        await t(`insert into quy_gd(id, family_id, so_tien, loai, ghi_chu, ref) values ($1,$2,$3,'phat_hanh',$4,$5)`, [newId(), fam, -x.menh_gia!, x.ten, ma]);
        voucher = { ma, het_han: het };
      }
    }
    await ghiSuKien(fam, "doi_qua", { ten: x.ten, diem: x.diem, cho_xac_nhan: canXacNhan }, { con }, t);
    // saoGiu = TỔNG sao Con đang giữ (mọi phiếu chờ trao, gồm phiếu này) — khớp ví (tomTatVi)
    const saoGiu = (await t<{ n: number }>(`select coalesce(sum(diem), 0)::int as n from redemptions where child_id = $1 and trang_thai = 'giu'`, [con]))[0].n;
    return { phieu, trang_thai: o.voucherTraoTay && laVoucher ? "cho_trao" : canXacNhan ? "cho_xac_nhan" : laVoucher ? "da_phat_hanh" : "cho_trao", voucher, saoGiu,
      quyConLai: laVoucher && !canXacNhan ? f.quy_voucher - x.menh_gia! : f.quy_voucher };
  });
}

type Phieu = { id: string; child_id: string; reward_id: string | null; ten: string; loai: string; diem: number; trang_thai: string; phut: number | null;
  ba_me_phat: boolean; ung_sao: number; vay_id: string | null; xu_ly_luc: Date | null };
/** #947: huỷ lần «Phát quà» bấm nhầm được trong 24 giờ (trước: 5 phút — hết thông báo «Hoàn tác» là không còn chỗ huỷ).
 *  Con đã tiêu / trả bớt phần sao ứng ⇒ vẫn chặn (da_tieu); quà phút chơi đã cộng ⇒ không huỷ. */
export const HAN_HUY_PHAT_GIAY = 24 * 3600;
/** `choPhat`: huỷ cho phép cả phiếu «Phát quà» (đã trao ngay) còn trong HAN_HUY_PHAT_GIAY. */
async function layPhieu(t: Q, fam: string, phieu: string, o: { choPhat?: boolean; now?: Date } = {}) {
  const p = (await t<Phieu>(
    `select r.* from redemptions r join children c on c.id = r.child_id where r.id = $1 and c.family_id = $2 for update of r`, [phieu, fam]))[0];
  if (!p) throw new LoiNghiepVu("khong_thay", "Không thấy phiếu quà", 404);
  const phatConHan = !!o.choPhat && p.ba_me_phat && p.trang_thai === "da_trao" && p.xu_ly_luc !== null
    && (o.now ?? new Date()).getTime() - new Date(p.xu_ly_luc).getTime() <= HAN_HUY_PHAT_GIAY * 1000;
  if (p.trang_thai !== "giu" && !phatConHan) throw new LoiNghiepVu("da_xu_ly", "Phiếu này đã được xử lý", 409);
  return p;
}

/** Ba Mẹ xác nhận / «Đã trao»: quà / đặc quyền đã trao; quà «Thêm N phút chơi» ⇒ N phút vào quỹ hôm nay (05/11); voucher mệnh giá lớn được
 *  phát hành (trừ quỹ lúc này — chỉ phiếu cũ còn chờ). → `{phut?}` = phút đã cộng vào quỹ. */
export async function xacNhanPhieu(fam: string, phieu: string, nguoi: string, now = new Date()) {
  return tx((t) => xacNhanTrong(t, fam, phieu, nguoi, now));
}

async function xacNhanTrong(t: Q, fam: string, phieu: string, nguoi: string, now: Date,
  o: { traoLuon?: boolean; sao?: { truoc: number; sau: number; ung: number } } = {}) {
  const p = await layPhieu(t, fam, phieu);
  let phut: number | null = null;
  if (p.loai === "phut") {
    // số phút chốt lúc Con đổi (redemptions.phut); phiếu cũ trước cột này ⇒ đọc quà hiện tại
    phut = p.phut ?? (await t<{ phut: number | null }>(`select phut from rewards where id = $1`, [p.reward_id]))[0]?.phut ?? null;
    // 15/11 (#264): không còn quỹ ngày — quà «Thêm N phút chơi» trao xong = +N sao (1 sao = 1 phút, không dùng trả nợ)
    if (phut) await ghiDiem(t, p.child_id, phut, "qua_phut", `Quà ${phut} phút chơi`, { ref: p.id, nguoi });
  }
  let voucher: { ma: string; qr: string; hetHan: string; menhGia: number } | undefined;
  const vt = p.loai === "voucher" ? (await t<{ ma: string; menh_gia: number; trao_tay: boolean }>(`select ma, menh_gia, trao_tay from vouchers where redemption_id = $1`, [p.id]))[0] : undefined;
  if (vt?.trao_tay) {
    // 06/11: Ba Mẹ trao ⇒ phát mã QR (= mã phiếu, quầy quét) + hạn tính từ lúc trao; không đụng quỹ phiếu (đã ngừng)
    const f = (await t<{ cau_hinh: Record<string, unknown> }>(`select cau_hinh from families where id = $1`, [fam]))[0];
    const het = new Date(now.getTime() + thamSo(f.cau_hinh).voucher_han_ngay * 86_400_000);
    await t(`update vouchers set trang_thai = 'da_phat_hanh', het_han = $2 where redemption_id = $1`, [p.id, het]);
    voucher = { ma: vt.ma, qr: vt.ma, hetHan: het.toISOString(), menhGia: vt.menh_gia };
  } else if (p.loai === "voucher") {
    const f = (await t<{ quy_voucher: number }>(`select quy_voucher from families where id = $1 for update`, [fam]))[0];
    const v = (await t<{ ma: string; menh_gia: number }>(`select ma, menh_gia from vouchers where redemption_id = $1`, [p.id]))[0];
    if (f.quy_voucher < v.menh_gia) throw new LoiNghiepVu("quy_thieu", "Quỹ phiếu quà chưa đủ — nạp thêm tại AiiCafe rồi xác nhận lại", 409);
    await t(`update vouchers set trang_thai = 'da_phat_hanh' where redemption_id = $1`, [p.id]);
    await t(`update families set quy_voucher = quy_voucher - $2 where id = $1`, [fam, v.menh_gia]);
    await t(`insert into quy_gd(id, family_id, so_tien, loai, ghi_chu, ref, nguoi) values ($1,$2,$3,'phat_hanh',$4,$5,$6)`, [newId(), fam, -v.menh_gia, p.ten, v.ma, nguoi]);
  }
  // xu_ly_luc theo `now` của lời gọi (cùng đồng hồ với hạn huỷ phát — layPhieu, daPhat), không theo đồng hồ DB
  await t(`update redemptions set trang_thai = $2, xu_ly_boi = $3, xu_ly_luc = $4 where id = $1`, [p.id, p.loai === "voucher" ? "xong" : "da_trao", nguoi, now]);
  await ghiSuKien(fam, "xac_nhan_qua", { ten: p.ten, phieu: p.id, ...(phut ? { phut } : {}), ...(voucher ? { voucher: true } : {}), ...(o.traoLuon ? { trao_luon: true } : {}),
    // #947: «Phát quà» ghi sao khả dụng trước / sau lần phát (và phần ứng) ⇒ máy Con hiện «43 → 0 sao · ứng 7» đúng ví lúc đó, không tự cộng giá vào số đang có
    ...(o.sao && p.loai !== "phut" ? { diem: p.diem, truoc: o.sao.truoc, sau: o.sao.sau, ung: o.sao.ung } : {}) },   // quà phút: +N sao cộng sau ⇒ máy Con dùng nhánh phút
    { con: p.child_id, nguoi }, t);
  return { trangThai: p.loai === "voucher" ? "xong" : "da_trao", ...(phut ? { phut } : {}), ...(voucher ? { voucher } : {}), saoTru: p.diem };
}

/** «Trao luôn cho <Con>» (thiết kế 14/11 bm-sao-qua/03 them-sp8ijd1b — «Quà Ba Mẹ mua»): Ba Mẹ trao ngay, con KHÔNG phải tích / trừ sao.
 *  Một giao dịch: phiếu 0 sao ⇒ trao như «Đã trao» (xacNhanTrong); quà «Thêm N phút» ⇒ cộng quỹ hôm nay. Voucher AiiCafe ⇒ 409 (cần thanh toán — chưa làm).
 *  Ba Mẹ quyết nên bỏ qua điều kiện của con (chỉ cuối tuần, tối đa X lần / tháng); vẫn giữ: quà đang bật, «Áp cho» đúng Con, tồn kho (trừ 1).
 *  → `{phieu, trangThai, voucher?, phut?, saoTru: 0}`. */
export async function traoLuon(fam: string, quaId: string, con: string, nguoi: string, now = new Date()) {
  return tx(async (t) => {
    const c = (await t<{ id: string }>(`select id from children where id = $1 and family_id = $2`, [con, fam]))[0];
    if (!c) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
    const x = (await t<Qua & { phut: number | null }>(`select * from rewards where id = $1 and family_id = $2 and bat for update`, [quaId, fam]))[0];
    if (!x || (x.ap_cho && !x.ap_cho.includes(con))) throw new LoiNghiepVu("khong_thay", "Không thấy phần thưởng", 404);
    // voucher AiiCafe có mệnh giá thật: «Ba Mẹ đã trả» cần thu tiền (chưa có cổng thanh toán — chờ Thanh) ⇒ chưa trao luôn, không phát phiếu 0 sao
    if (x.loai === "voucher") throw new LoiNghiepVu("voucher_can_thanh_toan", "Voucher AiiCafe chưa trao luôn được — cần thanh toán (sắp có). Con đổi bằng sao như thường nhé", 409);
    if (x.ton_kho !== null && x.ton_kho <= 0) throw new LoiNghiepVu("het_hang", "Phần thưởng này đã hết", 409);
    if (x.ton_kho !== null) await t(`update rewards set ton_kho = ton_kho - 1 where id = $1`, [x.id]);
    const phieu = newId();
    await t(`insert into redemptions(id, child_id, reward_id, ten, loai, diem, trang_thai, phut) values ($1,$2,$3,$4,$5,0,'giu',$6)`,
      [phieu, con, x.id, x.ten, x.loai, x.loai === "phut" ? x.phut : null]);
    return { phieu, ...(await xacNhanTrong(t, fam, phieu, nguoi, now, { traoLuon: true })) };
  });
}

/** «Phát quà cho con» (#887, bm-sao-qua them-1akngbxb v9): Ba Mẹ đứng cạnh con, KHÔNG cần máy của con. Một giao dịch, khoá Con:
 *  thiếu sao ⇒ ghi khoản `vay` X = giá − sao con đang có (gắn quaId) rồi đổi quà trừ ĐỦ giá (sao tiêu được về 0, nợ +X); đủ sao ⇒ chỉ trừ giá.
 *  Phiếu ra thẳng «đã trao» (không vào hàng chờ trao), đánh dấu ba_me_phat + ung_sao + vay_id để huỷ (huyPhieu) hoàn sao và gỡ phần ứng.
 *  Khác traoLuon (0 sao): có trừ sao; «tối đa / tháng» vẫn tính lần này (phiếu diem > 0); Ba Mẹ quyết nên bỏ qua «chỉ cuối tuần» và hạn tháng.
 *  Voucher AiiCafe ⇒ 409 voucher_can_thanh_toan như traoLuon. → `{phieu, trangThai, saoTru, ung, ...}`. */
export async function phatQua(fam: string, quaId: string, con: string, nguoi: string, now = new Date()) {
  return tx(async (t) => {
    if ((await khoaCon(t, con)) !== fam) throw new LoiNghiepVu("khong_thay", "Không thấy hồ sơ Con", 404);
    const x = (await t<Qua & { phut: number | null }>(`select * from rewards where id = $1 and family_id = $2 and bat for update`, [quaId, fam]))[0];
    if (!x || (x.ap_cho && !x.ap_cho.includes(con))) throw new LoiNghiepVu("khong_thay", "Không thấy phần thưởng", 404);
    if (x.loai === "voucher") throw new LoiNghiepVu("voucher_can_thanh_toan", "Voucher AiiCafe chưa phát luôn được — cần thanh toán (sắp có). Con đổi bằng sao như thường nhé", 409);
    if (x.ton_kho !== null && x.ton_kho <= 0) throw new LoiNghiepVu("het_hang", "Phần thưởng này đã hết", 409);
    const co = saoKhaDung(await soDu(con, t), con);
    const ung = Math.max(0, x.diem - co);
    const phieu = newId();
    let vayId: string | null = null;
    if (ung > 0) vayId = (await choVay(fam, con, ung, nguoi, { mucDich: "qua", quaId: x.id }, t, now)).id;
    await ghiDiem(t, con, -x.diem, "doi_qua", `Đổi ${x.ten}`, { ref: x.id, nguoi });
    if (x.ton_kho !== null) await t(`update rewards set ton_kho = ton_kho - 1 where id = $1`, [x.id]);
    await t(`insert into redemptions(id, child_id, reward_id, ten, loai, diem, trang_thai, phut, ba_me_phat, ung_sao, vay_id) values ($1,$2,$3,$4,$5,$6,'giu',$7,true,$8,$9)`,
      [phieu, con, x.id, x.ten, x.loai, x.diem, x.loai === "phut" ? x.phut : null, ung, vayId]);
    // #947: sao khả dụng sau lần trừ — đọc TRƯỚC xacNhanTrong (quà phút cộng +N sao ở đó; quà phút không gửi số trước / sau)
    const sao = x.loai === "phut" ? undefined : { truoc: co, sau: saoKhaDung(await soDu(con, t), con), ung };
    const r = await xacNhanTrong(t, fam, phieu, nguoi, now, { sao });
    await ghiSuKien(fam, "phat_qua", { ten: x.ten, diem: x.diem, ung }, { con, nguoi }, t);
    return { phieu, ...r, ung };
  });
}

/** #947 «Đã phát gần đây» của một Con: phiếu Ba Mẹ phát (ba_me_phat) trong 30 ngày, mới nhất trước, ≤ 20.
 *  `huyDuoc` = còn trong HAN_HUY_PHAT_GIAY, chưa huỷ, không phải quà phút chơi (đã cộng sao); `ung` = sao Ba Mẹ đã ứng. Con phải thuộc nhà (gọi conCua trước). */
export async function daPhat(con: string, now = new Date()) {
  const ds = await q<{ id: string; ten: string; loai: string; diem: number; ung_sao: number; trang_thai: string; xu_ly_luc: Date | null; created_at: Date; hinh: string | null }>(
    `select r.id, r.ten, r.loai, r.diem, r.ung_sao, r.trang_thai, r.xu_ly_luc, r.created_at, w.hinh from redemptions r left join rewards w on w.id = r.reward_id
      where r.child_id = $1 and r.ba_me_phat and r.trang_thai in ('da_trao', 'huy') and r.created_at > $2 order by r.created_at desc, r.id desc limit 20`,
    [con, new Date(now.getTime() - 30 * 86_400_000)]);
  // như huyPhieu: phiếu có phần ứng chỉ huỷ được khi con còn đủ nợ và sao để gỡ (đã tiêu / trả bớt ⇒ 409 da_tieu) — không hiện nút «Huỷ» sẽ bị từ chối
  // (huyPhieu hoàn giá quà TRƯỚC rồi mới gỡ: gỡ được = min(nợ, sao hiện có + giá quà))
  const coUng = ds.some((x) => x.ung_sao > 0);
  const [no, du] = coUng ? [await noCua(con), await soDu(con)] : [0, 0];
  return ds.map((x) => {
    const luc = new Date(x.xu_ly_luc ?? x.created_at);   // lúc phát = lúc trao (xacNhanTrong ghi theo `now`, cùng đồng hồ với hạn huỷ)
    const conHan = x.trang_thai === "da_trao" && x.xu_ly_luc !== null && now.getTime() - new Date(x.xu_ly_luc).getTime() <= HAN_HUY_PHAT_GIAY * 1000
      && (x.ung_sao <= 0 || Math.min(no, du + x.diem) >= x.ung_sao);
    return { id: x.id, ten: x.ten, loai: x.loai, diem: x.diem, ung: x.ung_sao, hinh: x.hinh, luc: luc.toISOString(),
      trangThai: x.trang_thai as "da_trao" | "huy", huyDuoc: conHan && x.loai !== "phut" };
  });
}

/** Phiếu quà đang chờ Ba Mẹ trao / xác nhận (gồm voucher lớn «Chờ xác nhận») — cho màn «Chờ duyệt», «Điểm & quà» và số đếm. */
export const dsPhieuCho = (fam: string) =>
  q<{ id: string; child_id: string; ten_con: string; ten: string; loai: string; diem: number; trang_thai: string; created_at: Date; hinh: string | null }>(
    // `hinh` (hình quà, null khi quà đã xoá) — ô hình to giữa bảng «Trao quà» (them-5otw85h4). Một câu truy vấn duy nhất: GET /api/m/phieu cũng dùng hàm này.
    `select r.id, r.child_id, r.ten, r.loai, r.diem, r.trang_thai, r.created_at, c.ten as ten_con, w.hinh from redemptions r join children c on c.id = r.child_id
     left join rewards w on w.id = r.reward_id
     where c.family_id = $1 and r.trang_thai = 'giu' order by r.created_at`, [fam]);

/** Ba Mẹ từ chối / huỷ phiếu đang giữ ⇒ hoàn đúng số sao đã trừ (phiếu «Trao luôn» 0 sao ⇒ không hoàn), trả tồn kho. → `{hoan, ten}`. */
export async function huyPhieu(fam: string, phieu: string, nguoi: string, now = new Date(), o: { baMe?: boolean } = {}) {
  return tx(async (t) => {
    // #947: lần «Phát quà» (ba_me_phat) chỉ Ba Mẹ huỷ — «Chỉ trông con» không phát được thì cũng không huỷ lần Ba Mẹ đã phát
    const p = await layPhieu(t, fam, phieu, { choPhat: true, now });
    if (o.baMe === false && p.ba_me_phat) throw new LoiNghiepVu("chi_ba_me", "Vai «Chỉ trông con» không huỷ được quà Ba Mẹ đã phát — nhờ Ba Mẹ làm nhé", 403);
    await khoaCon(t, p.child_id);
    if (p.trang_thai === "da_trao" && p.loai === "phut") throw new LoiNghiepVu("da_xu_ly", "Quà phút chơi đã cộng cho con — không huỷ được", 409);
    await t(`update redemptions set trang_thai = 'huy', xu_ly_boi = $2, xu_ly_luc = $3 where id = $1`, [p.id, nguoi, now]);
    await ghiDiem(t, p.child_id, p.diem, "hoan", `Hoàn điểm ${p.ten}`, { ref: p.id, nguoi });
    if (p.reward_id) await t(`update rewards set ton_kho = ton_kho + 1 where id = $1 and ton_kho is not null`, [p.reward_id]);
    if (p.loai === "voucher") await t(`update vouchers set trang_thai = 'thu_hoi' where redemption_id = $1`, [p.id]);
    // phiếu «Phát quà · ứng X»: gỡ đúng phần vay đã ứng (nợ không âm; Con đã tiêu / trả bớt ⇒ không huỷ được, giao dịch quay lại)
    let goVay = 0;
    if (p.ung_sao > 0 && p.vay_id) {
      goVay = Math.min(p.ung_sao, await noCua(p.child_id, t), await soDu(p.child_id, t));
      if (goVay < p.ung_sao) throw new LoiNghiepVu("da_tieu", "Con đã dùng hoặc đã trả bớt phần sao ứng — không huỷ được", 409);
      await t(`insert into points(id, child_id, delta, loai, ly_do, ref, nguoi) values ($1,$2,$3,'vay',$4,$5,$6)`,
        [newId(), p.child_id, -goVay, `Gỡ ${goVay} sao ứng · huỷ ${p.ten}`.slice(0, 120), `hoan:${p.vay_id}`, nguoi]);
    }
    // #947: huỷ lần «Phát quà» (quà đã trao) ⇒ ly_do huy_phat — máy Con báo «Ba Mẹ đã huỷ quà», không phải «đã từ chối» (phiếu con đổi đang chờ)
    await ghiSuKien(fam, "huy_qua", { ten: p.ten, phieu: p.id, hoan: p.diem, ...(goVay ? { go_vay: goVay } : {}), ...(p.ba_me_phat ? { ly_do: "huy_phat" } : {}) }, { con: p.child_id, nguoi }, t);
    return { hoan: p.diem, goVay };
  });
}

// ---------------------------------------------------------------- quỹ + quầy AiiCafe

/** Ghi nhận Ba Mẹ nạp quỹ phiếu quà (tiền mặt / chuyển khoản tại AiiCafe — Admin hoặc quầy ghi). */
export async function napQuy(fam: string, soTien: number, ghiChu: string, nguoi: string) {
  const n = Math.round(Number(soTien));
  if (!(n >= 1000 && n <= 50_000_000)) throw new LoiNghiepVu("so_tien_sai", "Số tiền nạp chưa hợp lệ");
  return tx(async (t) => {
    const r = (await t<{ quy_voucher: number }>(`update families set quy_voucher = quy_voucher + $2 where id = $1 returning quy_voucher`, [fam, n]))[0];
    if (!r) throw new LoiNghiepVu("khong_thay", "Không thấy gia đình", 404);
    await t(`insert into quy_gd(id, family_id, so_tien, loai, ghi_chu, nguoi) values ($1,$2,$3,'nap',$4,$5)`, [newId(), fam, n, String(ghiChu ?? "").slice(0, 120), nguoi]);
    await ghiSuKien(fam, "nap_quy", { so_tien: n }, { nguoi }, t);
    return r.quy_voucher;
  });
}

type KetQuaQuet = { ketQua: "hop_le" | "da_dung" | "het_han" | "chua_phat_hanh" | "thu_hoi" | "khong_thay"; menhGia?: number; dungLuc?: string; tenCon?: string };

/** Quầy quét mã: hợp lệ ⇒ đánh dấu «Đã dùng» NGAY (một lần — hai lượt quét cùng lúc chỉ một lượt hợp lệ). */
export async function quetVoucher(ma: string, quay: string): Promise<KetQuaQuet> {
  const m = String(ma ?? "").trim().toUpperCase();
  const r = (await q<{ menh_gia: number; family_id: string; ten: string }>(
    `update vouchers v set trang_thai = 'da_dung', dung_luc = now(), quay = $2 from children c
     where v.ma = $1 and v.trang_thai = 'da_phat_hanh' and v.het_han > now() and c.id = v.child_id returning v.menh_gia, v.family_id, c.ten`, [m, quay]))[0];
  if (r) {
    await ghiSuKien(r.family_id, "dung_voucher", { ma: m, menh_gia: r.menh_gia, quay });
    return { ketQua: "hop_le", menhGia: r.menh_gia, tenCon: r.ten };
  }
  const v = await one<{ trang_thai: string; het_han: Date; dung_luc: Date | null; menh_gia: number }>(`select trang_thai, het_han, dung_luc, menh_gia from vouchers where ma = $1`, [m]);
  if (!v) return { ketQua: "khong_thay" };
  if (v.trang_thai === "da_dung") return { ketQua: "da_dung", menhGia: v.menh_gia, dungLuc: new Date(v.dung_luc!).toISOString() };
  if (v.trang_thai === "thu_hoi") return { ketQua: "thu_hoi" };
  if (v.trang_thai === "cho_xac_nhan") return { ketQua: "chua_phat_hanh" };
  if (new Date(v.het_han) <= new Date()) {
    await q(`update vouchers set trang_thai = 'het_han' where ma = $1 and trang_thai = 'da_phat_hanh'`, [m]);
    return { ketQua: "het_han", menhGia: v.menh_gia };
  }
  return { ketQua: "khong_thay" };
}

/** Ví quà của Con: voucher còn dùng được / đã dùng / hết hạn + phiếu quà chờ trao + quà đã trao gần đây («Quà của con», 05/11). */
export async function viQua(con: string) {
  await q(`update vouchers set trang_thai = 'het_han' where child_id = $1 and trang_thai = 'da_phat_hanh' and het_han <= now()`, [con]);
  return {
    daTrao: await q<{ id: string; ten: string; loai: string; diem: number; xu_ly_luc: Date }>(
      `select id, ten, loai, diem, xu_ly_luc from redemptions where child_id = $1 and trang_thai = 'da_trao' order by xu_ly_luc desc limit 20`, [con]),
    // 06/11: chỉ voucher đã phát (đã trao) mới có mã; mỗi voucher thêm `qr` (= mã, quầy quét) + `conNgay` («Còn 49 ngày»)
    voucher: (await q<{ ma: string; menh_gia: number; trang_thai: string; het_han: Date; dung_luc: Date | null; ten: string | null }>(
      `select v.ma, v.menh_gia, v.trang_thai, v.het_han, v.dung_luc, r.ten from vouchers v left join redemptions r on r.id = v.redemption_id
        where v.child_id = $1 and v.trang_thai <> 'cho_xac_nhan' and v.trang_thai <> 'thu_hoi' order by v.created_at desc limit 50`, [con]))
      .map((v) => ({ ...v, qr: v.trang_thai === "da_phat_hanh" ? v.ma : null,
        conNgay: v.trang_thai === "da_phat_hanh" ? Math.max(0, Math.ceil((new Date(v.het_han).getTime() - Date.now()) / 86_400_000)) : 0 })),
    phieu: await q<{ id: string; ten: string; loai: string; diem: number; trang_thai: string; created_at: Date }>(
      `select id, ten, loai, diem, trang_thai, created_at from redemptions where child_id = $1 and trang_thai = 'giu' order by created_at desc`, [con]),
    // quà Ba Mẹ từ chối / huỷ trong 14 ngày gần đây (quà bị xoá khỏi bảng giá ⇒ reward_id null ⇒ không tính là từ chối) — con thấy «Ba Mẹ đã từ chối · hoàn N sao»
    // #947 `ba_me_phat` = lần «Phát quà» Ba Mẹ đã huỷ ⇒ con thấy «Ba Mẹ đã huỷ quà», không phải «đã từ chối»
    //   `hoan` = sao thật về ví (giá quà − phần ứng Ba Mẹ đã gỡ lại khi huỷ)
    daTuChoi: (await q<{ id: string; ten: string; loai: string; diem: number; xu_ly_luc: Date; ba_me_phat: boolean; ung_sao: number }>(
      `select id, ten, loai, diem, xu_ly_luc, ba_me_phat, case when vay_id is not null then ung_sao else 0 end as ung_sao from redemptions where child_id = $1 and trang_thai = 'huy' and reward_id is not null and xu_ly_luc > now() - interval '14 days' order by xu_ly_luc desc limit 5`, [con]))
      .map(({ ung_sao, ...x }) => ({ ...x, hoan: Math.max(0, x.diem - (Number(ung_sao) || 0)) })),
  };
}

/** Đối soát (FR-09.02): theo gia đình trong khoảng thời gian — nạp, phát hành, đã dùng, hết hạn. */
export async function doiSoat(fam: string | null, tu: Date, den: Date) {
  return q<{ family_id: string; nap: number; phat_hanh: number; da_dung: number; het_han: number; thu_hoi: number }>(
    `select f.id as family_id,
       coalesce((select sum(so_tien) from quy_gd g where g.family_id = f.id and g.loai = 'nap' and g.created_at between $2 and $3), 0)::int as nap,
       coalesce((select sum(menh_gia) from vouchers v where v.family_id = f.id and v.trang_thai <> 'cho_xac_nhan' and v.created_at between $2 and $3), 0)::int as phat_hanh,
       coalesce((select sum(menh_gia) from vouchers v where v.family_id = f.id and v.trang_thai = 'da_dung' and v.dung_luc between $2 and $3), 0)::int as da_dung,
       coalesce((select sum(menh_gia) from vouchers v where v.family_id = f.id and v.trang_thai = 'het_han' and v.het_han between $2 and $3), 0)::int as het_han,
       coalesce((select sum(menh_gia) from vouchers v where v.family_id = f.id and v.trang_thai = 'thu_hoi' and v.created_at between $2 and $3), 0)::int as thu_hoi
     from families f where ($1::text is null or f.id = $1)`, [fam, tu, den]);
}
