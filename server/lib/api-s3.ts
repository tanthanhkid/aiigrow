// Đường mới của thiết kế chốt 06/11 (S3 — PIN theo bé, quà bảng giá, mã mở máy, chuông) — docs/KE-HOACH-KHOP-THIET-KE-0611.md L13 L14 L19.
// Như api-sao.ts: mỗi router (api-m / api-con / api-may) gọi hàm ở đây TRƯỚC đường cũ; trả null = không phải đường của S3 ⇒ đi tiếp.
// Hợp đồng: docs/API.md mục «S3 thiết kế chốt 06/11».
import { json } from "./api.ts";
import { q } from "./db.ts";
import * as pin from "./pin-be.ts";
import * as qb from "./qua-bang-gia.ts";
import * as pt from "./phan-thuong.ts";
import { canDeY } from "./can-de-y.ts";
import { thongBaoDayDu } from "./thong-bao.ts";
import type { BaMe } from "./auth.ts";
import { chonCon, type May } from "./gia-dinh.ts";
import { LoiNghiepVu } from "./loi.ts";
import { goiOfflineMay } from "./goi-offline.ts";
import { goiYRa } from "./goi-y-qua.ts";
import { laLyDoAgent } from "./tu-dang-xuat.ts";

const tham = (req: Request, k: string) => new URL(req.url).searchParams.get(k);

/** /api/m/* — `bm` đã đăng nhập và đã qua chặn «Người trông giúp» cho POST. */
export async function xuLyMS3(bm: BaMe, req: Request, p: string[], b: Record<string, unknown>): Promise<Response | null> {
  const get = req.method === "GET", post = req.method === "POST", d = p.join("/"), fam = bm.family_id;
  // L13: PIN theo bé
  if (p[0] === "con" && p[1] && p[2] === "pin" && p.length === 3) {
    if (get) return json(await pin.xemPin(fam, p[1]));
    if (post) return json(await pin.datPin(fam, p[1], b.pin === null ? null : b.pin, bm.id));
  }
  // L19: «Cần Ba Mẹ để ý» + số chuông (máy mất mạng hôm nay nằm trong đó — lib/can-de-y.ts)
  // #1281: ?tb=1 (thanh tab) ⇒ thêm `soChuaDoc` = số thông báo chưa đọc của Ba Mẹ này (cùng số chuông) cho chấm tab Hôm nay
  if (d === "can-de-y" && get) {
    const c = await canDeY(fam);
    return json(tham(req, "tb") === "1" ? { ...c, soChuaDoc: (await thongBaoDayDu(bm, c.ds)).soChuaDoc } : c);
  }
  // L14: quà bảng giá
  if (p[0] === "qua") {
    if (d === "qua" && get) return json(await qb.dsQua(fam, tham(req, "con")));
    if (d === "qua" && post) return json({ id: await qb.taoQuaRieng(fam, b, bm.id) });
    if (d === "qua/mac-dinh" && get) {
      const co = new Set((await q<{ mau: string }>(`select mau from rewards where family_id = $1 and mau is not null`, [fam])).map((x) => x.mau));
      return json({ ds: qb.QUA_MAC_DINH.filter((m) => !qb.khongGieoKhiTatMua(m)).map((m) => ({ ma: m.ma, ten: m.ten, moTa: m.mo_ta ?? null, hinh: m.hinh ?? null, sao: m.diem, loai: m.loai,
        menhGia: m.menh_gia ?? null, chiCuoiTuan: !!m.chi_cuoi_tuan, tonKho: m.ton_kho ?? null, daCo: co.has(m.ma) })) });
    }
    if (d === "qua/mac-dinh" && post) return json(await qb.luuQuaMacDinh(fam, { chon: b.chon, con: b.con }, bm.id));
    // «Mẫu» cũ (app bản trước) ⇒ thêm quà mặc định còn thiếu (không xoá gì)
    if (d === "qua/mau" && post) {
      const truoc = (await q(`select 1 from rewards where family_id = $1`, [fam])).length;
      const ds = await qb.luuQuaMacDinh(fam, {}, bm.id);
      return json({ taoMoi: (await q(`select 1 from rewards where family_id = $1`, [fam])).length - truoc, ds: ds.ds });
    }
    if (d === "qua/thu-vien" && get) return json(await qb.thuVien(fam, tham(req, "con")));
    if (d === "qua/goi-y" && get) return json(goiYRa());   // #1157: gợi ý quà nhà + trần sao — một nguồn cho app
    if (d === "qua/thu-vien" && post) return json(await qb.themTuThuVien(fam, { mau: b.mau, con: b.con, soLuong: b.soLuong }, bm.id));
    if (p[1] && p[2] === "so-luong" && p.length === 3 && post) return json(await qb.datSoLuong(fam, p[1], Number(b.soLuong)));    // #502: +/− «Đang có: N»
    if (p[1] && p[2] === "mua-them" && p.length === 3 && post) return json(await qb.muaThem(fam, p[1], b.them, bm.id));          // #502: «Hết» ⇒ «Mua thêm»
    if (p[1] && p.length === 2 && post) return json({ ok: true, qua: await qb.suaQuaS3(fam, p[1], b) });
    if (p[1] && p[2] === "xoa" && p.length === 3 && post) return json(await qb.xoaQua(fam, p[1], bm.id));
  }
  if (p[0] === "phieu" && p[1] && p.length === 2 && get) return json(await qb.chiTietPhieu(fam, p[1]));
  return null;
}

/** Màn Con /api/kid/* (app web). Quà: voucher AiiCafe đổi được lại (giữ sao chờ Ba Mẹ trao). */
export async function xuLyConS3(con: string, req: Request, p: string[]): Promise<Response | null> {
  const get = req.method === "GET", post = req.method === "POST", d = p.join("/");
  // #1157: `?kemHet=1` ⇒ kèm quà Ba Mẹ mua đã hết hàng (mờ, lyDo het_hang)
  if (d === "cua-hang" && get) return json(await pt.cuaHang(con, { kemHet: tham(req, "kemHet") === "1" }));
  if (p[0] === "doi" && p[1] && p.length === 2 && post) return json(await pt.doiQua(con, p[1], new Date(), { voucherTraoTay: true }));
  return null;
}

/** /api/device/* — máy đã xác thực bằng token. Đường của máy dùng chung (chọn tên + PIN, quên PIN, Ba Mẹ nhập mã, đổi bé / đăng xuất). */
export async function xuLyMayS3(may: May, req: Request, p: string[], b: Record<string, unknown>): Promise<Response | null> {
  const post = req.method === "POST", d = p.join("/");
  if (d === "ho-so" || d === "nguoi-dung") {
    const h = await pin.hoSoMay(may);
    // #337: agent mới xin kèm luật của TỪNG bé (`?offline=1`) ⇒ lưu riêng theo bé, mất mạng đổi bé thì dùng đúng luật bé đó (lib/goi-offline.ts)
    if (d === "ho-so" && tham(req, "offline") === "1" && h.mayChung) {
      const goi = await goiOfflineMay(may);
      if (goi) return json({ ...h, con: h.con.map((c) => ({ ...c, ...(goi[c.id] ? { offline: goi[c.id] } : {}) })), offlineLuc: new Date().toISOString() });
    }
    return json(h);
  }
  if (d === "dang-nhap-be" && post) return json(await pin.dangNhapBe(may, String(b.con ?? ""), b.pin));
  if (d === "quen-pin" && post) return json(await pin.quenPin(may, String(b.con ?? "")));
  if (d === "ba-me-mo" && post) return json(b.ve !== undefined ? await pin.baMeMoTheoVe(may, b.ve, b.phut) : await pin.baMeMoMay(may, b.ma));
  if (d === "ba-me-dang-xuat" && post) return json(await pin.baMeDangXuat(may, b.ma));   // #1079
  // #1091 điện thoại: xác thực mã ⇒ vé; rồi «Mở máy cho Ba Mẹ» (ba-me-mo {ve, phut|null}) hoặc «Đăng xuất và gỡ máy» (ba-me-go-may {ve})
  if (d === "ba-me-xac-thuc" && post) return json(await pin.baMeXacThuc(may, b.ma));
  if (d === "ba-me-go-may" && post) return json(b.offline === true ? await pin.baMeGoMayOffline(may, b) : await pin.baMeGoMay(may, b.ve));
  // #1096 iPhone: lượt «Mở máy cho Ba Mẹ» máy tự kiểm mã lúc mất mạng ⇒ có mạng lại báo (kiểm lại mã đúng mốc `luc`)
  if (d === "ba-me-mo-offline" && post) return json(await pin.baMeMoOffline(may, b));
  // #1005: `lyDo` (khong_dung | khoa_man | ngu) = máy chung tự đăng xuất ⇒ sự kiện tu_dang_xuat; ngoài danh sách ⇒ như bé tự bấm
  if ((d === "dang-xuat" || d === "khoa-lai") && post) return json(await pin.roiMay(may, new Date(), d === "dang-xuat" && laLyDoAgent(b.lyDo) ? b.lyDo : undefined));
  // Agent cũ: chọn tên không PIN (L5 05/11) — vẫn chạy y như trước: KHÔNG ghi «bé đang dùng» (agent cũ gửi không header nghĩa là
  // «không bé nào», và không có đường đăng xuất) — chỉ dang-nhap-be mới ghi
  // #1127: bé có PIN trên máy chung ⇒ chonCon từ chối can_pin; agent cũ gửi kèm PIN (`pin {con, pin}`) ⇒ kiểm PIN như dang-nhap-be (đếm sai, khoá), phiên như chonCon (không ghi bé đang dùng)
  if (d === "chon-con" || d === "pin") {
    try { return json({ phienCon: await chonCon(may, String(b.con ?? "")) }); }
    catch (e) {
      if (!(e instanceof LoiNghiepVu && e.ma === "can_pin") || !String(b.pin ?? "").trim()) throw e;
      return json({ phienCon: (await pin.dangNhapBe(may, String(b.con ?? ""), b.pin, new Date(), { agentCu: true })).phienCon });
    }
  }
  return null;
}
