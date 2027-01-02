// API app Ba Mẹ: /api/m/<đường> — Bearer = phiên Ba Mẹ. Hợp đồng: docs/API.md. Mọi ID Con / nhiệm vụ / yêu cầu đều kiểm thuộc gia đình
// của người gọi (lib/* trả «không thấy» như không tồn tại). Quyền (L6, lib/quyen.ts): «Người trông giúp» GET hết, POST chỉ xem / duyệt / khoá máy.
import { boSoCon } from "./bo-so.ts";
import { batLoi, docJson, json, loi } from "./api.ts";
import { docLog, nhanLog } from "./log-may.ts";
import { baMeGoi, bearer, dangKy, dangNhap, datLaiMatKhau, guiOtp, hienDinhDanh, sha, TIEN_TO_FB, taoPhien, xoaPhien, type BaMe } from "./auth.ts";
import { one, q, trongYeuCau, tx } from "./db.ts";
import { datHoiNhiemVu } from "./hoi-nhiem-vu.ts";
import { napTongHopNha } from "./gia-dinh-tong-hop.ts";
import { LoiNghiepVu } from "./loi.ts";
import { lichCua, sachCauHinh, thamSo, khoaGoc, khoaDen, moTamDen } from "./cau-hinh.ts";
import * as gd from "./gia-dinh.ts";
import { phanGhi } from "./gioi-han-choi.ts";
import { luuGioiHan } from "./quy-gio.ts";
import * as nv from "./nhiem-vu.ts";
import * as yc from "./yeu-cau.ts";
import * as pt from "./phan-thuong.ts";
import * as la from "./luat-app.ts";
import { tenApp, tenHienThi } from "./ten-app.ts";
import * as am from "./app-may.ts";
import { dungPhien } from "./phien.ts";
import { dieuChinhTayKq, lichSu, tomTatVi } from "./vi.ts";
import { thanhTich } from "./thanh-tich.ts";
import { baoCaoTuan, homNay, luiTuan } from "./bao-cao.ts";
import { thoiGianManHinh } from "./man-hinh.ts";
import { homNayDung } from "./hom-nay-dung.ts";
import { nhatKyCaNha } from "./nhat-ky-ca-nha.ts";
import { khoaNgay } from "./may-con.ts";
import { docCanhBao, dsCanhBao, dsSuKien, ghiSuKien } from "./nhat-ky.ts";
import { newId } from "./db.ts";
// M4b độ bền máy con (chỉ thêm): tuân thủ, mở khẩn cấp, gói cài một chạm, gỡ từ xa, cấu hình nền tảng, luật tầng mạng (TV)
import * as tt from "./tuan-thu.ts";
import { dangChoCon } from "./bao-ve-may.ts";
import { datCheDo, goMayAnToan, huyGoMay, taoGoiCai } from "./lenh-may.ts";
import { cauHinhNenTangMay, luatMangCon } from "./nhip-may.ts";
// M4b kiểm soát mạng (chỉ thêm): hồ sơ DNS gia đình, máy con loại mạng (TV, console), nhật ký tóm tắt, hướng dẫn router / TV
import * as dns from "./dns-gia-dinh.ts";
// Giám sát + lọc web theo tên miền (Windows): thống kê, cho phép / chặn từng trang
import { datTrangWeb, tenMienSach, thongKeWeb } from "./web.ts";
// Thành viên gia đình + thông báo trong app (chỉ thêm)
import * as gt from "./api-gia-dinh.ts";
import * as hta from "./ho-tro-admin.ts";
import { ghiKiemToan } from "./admin.ts";
import { xoaTaiKhoan } from "./xoa-tai-khoan.ts";
// 14/11: xoá hồ sơ Con · khoá riêng một máy · «Trao luôn» quà Ba Mẹ mua
import { xoaCon } from "./xoa-con.ts";
import { dsTepCon, goTep } from "./tep-may.ts";
import { khoaMay, trangThaiKhoaMay } from "./khoa-may.ts";
import { mayChoMang } from "./may-mat-mang.ts";
import { traoLuon } from "./phan-thuong.ts";
import { cauHinhMxh, dangNhapMxh, datMatKhauMxh, doiMatKhau, lienKetMxh } from "./dang-nhap-mxh.ts";
import { cachXacNhan, guiMaXacNhan } from "./xac-nhan-lai.ts";
// S2 thiết kế 05/11 (L4–L8): quyền 2 mức, chế độ chặn theo Con, thiết lập lần đầu, phiên ghép máy
import { baMeTuToken } from "./auth.ts";
import { laChuNha, quyenCua, trongGiupDuoc, vaiCu } from "./quyen.ts";
import { doiTenToi, loiMoiChoToi } from "./thanh-vien.ts";
import { timSauPhanHoi } from "./dong-y-mot-lan.ts";
import { kiemTuoiLoiXin, kiemTuoiTruocKhiCho } from "./gioi-han-tuoi.ts";
import { boKhoiDanhSach, danhSachCon, datAppChoPhep, datCheDoChan, doiNhomDanhSach, luoiApp, themVaoDanhSach } from "./che-do-chan.ts";
import { cheDoChanCua, cheDoCua, TEN_CHE_DO } from "./chan-co-ban.ts";
import { thietLapLanDau, tomTatThietLap, webLanDau } from "./thiet-lap.ts";
import { chepThietLap, nguonChep } from "./chep-thiet-lap.ts";
import { taoPhienGhep, trangThaiGhep } from "./ghep-may.ts";
// Thiết kế chốt 05/11 (S1): sao, quỹ giờ chơi, nhiệm vụ theo bộ, làm lại, quà trao tay — lib/api-sao.ts
import { xuLyMSao } from "./api-sao.ts";
import { xuLyKeHoachM } from "./ke-hoach.ts";   // #1461 «Kế hoạch của con»
// S3 thiết kế 06/11 (L13 L14 L19): PIN theo bé, quà bảng giá, mã mở máy, chuông «Cần Ba Mẹ để ý» — lib/api-s3.ts
import { xuLyMS3 } from "./api-s3.ts";
import { canDeY, mayMatMang } from "./can-de-y.ts";
import { baMeDen } from "./pin-be.ts";
import { baoThayDoi } from "./cho-thay-doi.ts";
import * as mnc from "./may-nhieu-con.ts";
import { datTuDangXuat, hetDoMatKetNoi } from "./tu-dang-xuat.ts";

const s = (v: unknown, n = 200) => String(v ?? "").trim().slice(0, n);
/** `den` của con/:id/khoa và may/:id/khoa: "sang" | ISO | không có (không hạn) — kiểm ở may-con.ts › hanKhoa. */
const hanTuBody = (den: unknown): Date | "sang" | null => (den === "sang" ? "sang" : typeof den === "string" ? new Date(den) : null);

async function chiTietCon(bm: BaMe, id: string) {
  const c = await gd.conCua(bm.family_id, id);
  const may = await q<gd.May>(`select d.* from devices d where d.family_id = $2 and exists (select 1 from device_children x where x.device_id = d.id and x.child_id = $1) order by d.created_at`, [id, bm.family_id]);
  const f = (await one<{ cau_hinh: Record<string, unknown> }>(`select cau_hinh from families where id = $1`, [bm.family_id]))!;
  const matMang = new Set((await mayMatMang(bm.family_id)).map((x) => x.mayId));
  // «bé đang dùng» chỉ khi phiên Con của bé trên máy còn hạn (như api-may.ts / pin-be.ts › hoSoMay)
  const conPhien = new Set((await q<{ d: string }>(`select distinct k.device_id || ':' || k.child_id as d from kid_sessions k
      where k.device_id = any($1::text[]) and k.expires_at > now()`, [may.map((m) => m.id)])).map((x) => x.d));
  const noi = await mnc.tomTatNoi(bm.family_id, may);
  const moHet = await gd.conMoHet(bm.family_id);   // #1072: iPhone của Con «Mở hết» không cần chọn app
  const hienThi = new Map(await Promise.all(may.map(async (m) => [m.id, await tt.hienThiCuaMay(m, matMang, undefined, gd.moHetCuaMay(m, moHet))] as const)));   // #657: cùng trạng thái với màn Máy
  return {
    // coPin + pinDatLuc: 06/11 L13 (PIN theo bé — đảo L5); xem PIN ở GET con/:id/pin. cheDo (#262): mo_het | theo_danh_sach · cheDoChan: giá trị cũ.
    id: c.id, ten: c.ten, namSinh: c.nam_sinh, avatar: c.avatar, nhom: c.nhom, coPin: !!c.pin_ma,
    pinDatLuc: c.pin_dat_luc ? new Date(c.pin_dat_luc).toISOString() : null,
    cheDo: cheDoCua((c as { che_do_chan?: unknown }).che_do_chan), cheDoChan: cheDoChanCua((c as { che_do_chan?: unknown }).che_do_chan), khoaNgay: khoaGoc(c.cau_hinh), khoaDen: khoaDen(c.cau_hinh), moTamDen: moTamDen(c.cau_hinh),
    // #1136: «Hỏi con về nhiệm vụ khi mở máy» (mặc định tắt)
    hoiNhiemVu: (c as { hoi_nhiem_vu?: unknown }).hoi_nhiem_vu === true,
    lich: lichCua(c.lich as never), thamSo: thamSo(f.cau_hinh, c.cau_hinh), ...(await tomTatVi(c.id)), so: await boSoCon(c.id),   // #903: bộ số duy nhất
    may: may.map((m) => ({ id: m.id, ten: m.name, nen: m.platform, dungChung: m.dung_chung, ...((bv) => ({ baoVe: bv.muc, baoVeThieu: bv.thieu, baoVeCau: bv.cau, choCon: hienThi.get(m.id) === "bao_ve" && bv.muc === "chua" && dangChoCon(m) }))(gd.chiTietBaoVe(m, gd.moHetCuaMay(m, moHet))),
      lanCuoi: m.last_seen ? new Date(m.last_seen).toISOString() : null,
      truc: !!m.last_seen && Date.now() - new Date(m.last_seen).getTime() < 3 * 60_000, lechGiay: m.status?.lechGiay ?? null,
      // 06/11 (L13, L19): ai đang dùng máy dùng chung · Ba Mẹ đang dùng tới · máy mất mạng hôm nay
      // #1005: máy chung im quá N + 2 phút ⇒ coi như bé đã ra
      dangDung: m.con_dang_dung && conPhien.has(`${m.id}:${m.con_dang_dung}`) && !hetDoMatKetNoi(m, noi.get(m.id)?.soCon ?? 0, new Date()) ? m.con_dang_dung : null, baMeDungDen: baMeDen(m)?.toISOString() ?? null,
      matMang: matMang.has(m.id), hienThi: hienThi.get(m.id),
      // 14/11: khoá riêng máy này (lib/khoa-may.ts) — {khoa, den}
      khoaMay: trangThaiKhoaMay(m.khoa_may),
      // #267: Con nối với máy · số Con · iPhone/iPad (một Con)
      conDs: noi.get(m.id)?.conDs ?? [], soCon: noi.get(m.id)?.soCon ?? 0, motCon: noi.get(m.id)?.motCon ?? false })),
  };
}

/** Mọi lời gọi ghi (POST) của Ba Mẹ ⇒ tăng phiên bản gia đình + đánh thức máy Con đang chờ (lib/cho-thay-doi.ts): máy áp trong ≤5 giây. */
export async function xuLyM(req: Request, p: string[]): Promise<Response> {
  const ngu: { fam?: string } = {};
  const kq = await xuLyMTrong(req, p, ngu);
  if (ngu.fam && kq.status < 400) await baoThayDoi(ngu.fam);   // chỉ khi ghi thành công (lỗi 4xx/5xx không đánh thức máy Con)
  return kq;
}

async function xuLyMTrong(req: Request, p: string[], ngu: { fam?: string }): Promise<Response> {
  try {
    const get = req.method === "GET", post = req.method === "POST";
    const d = p.join("/");
    // ---- không cần đăng nhập
    if (d === "otp" && post) { const b = await docJson(req); return json(await guiOtp(b.dinhDanh, b.mucDich === "quen_mk" ? "quen_mk" : "dang_ky", gd.nguonGoi(req.headers))); }
    // L6/L7: đăng ký / đăng nhập trả kèm lời mời đang chờ gửi tới đúng SĐT / email này ⇒ app rẽ nhánh «Vào nhà cùng …» (không tạo Con)
    if ((d === "dang-ky" || d === "dang-nhap") && post) {
      const b = await docJson(req);
      const token = await taoPhien(d === "dang-ky" ? await dangKy(b) : await dangNhap(b.dinhDanh, b.matKhau, gd.nguonGoi(req.headers)));
      const toi = await baMeTuToken(token);
      return json({ token, ...(d === "dang-ky" ? { moi: true } : {}), loiMoi: toi ? await loiMoiChoToi(toi) : [] });
    }
    // Đăng nhập Google / Facebook (lib/dang-nhap-mxh.ts, docs/OAUTH.md): app hỏi trước nút nào bật; trả như đăng nhập thường + `moi` khi vừa tạo nhà
    if (d === "cau-hinh-dang-nhap" && get) return json(cauHinhMxh());
    if ((d === "dang-nhap/google" || d === "dang-nhap/facebook") && post) {
      const { id, moi } = await dangNhapMxh(p[1] as "google" | "facebook", await docJson(req), gd.nguonGoi(req.headers));
      const token = await taoPhien(id);
      const toi = await baMeTuToken(token);
      return json({ token, ...(moi ? { moi: true } : {}), loiMoi: toi ? await loiMoiChoToi(toi) : [] });
    }
    if (d === "quen-mat-khau" && post) { const b = await docJson(req); await datLaiMatKhau(b.dinhDanh, b.ma, b.matKhauMoi); return json({ ok: true }); }
    { const r = await gt.xuLyMoiCongKhai(req, p); if (r) return r; }          // lời mời thành viên (không cần đăng nhập)
    // ---- cần đăng nhập
    const bm = await baMeGoi(req);
    if (!bm) return loi("chua_dang_nhap", "Phiên đăng nhập đã hết — đăng nhập lại nhé", 401);
    { const r = await gt.xuLyThongBao(req, bm, p); if (r) return r; }       // thông báo riêng từng Ba Mẹ (cả vai Chỉ xem)
    // Xoá tài khoản (Apple 5.1.1(v)): mọi vai, kể cả Chỉ xem — lib/xoa-tai-khoan.ts
    if (d === "dat-mat-khau" && post) { await datMatKhauMxh(bm, await docJson(req), gd.nguonGoi(req.headers)); return json({ ok: true }); }   // tài khoản Google / Facebook đặt mật khẩu lần đầu
    // Gắn Google / Facebook vào CHÍNH tài khoản đang đăng nhập (không gắn theo email) — dang-nhap-mxh.ts › lienKetMxh
    if ((d === "lien-ket/google" || d === "lien-ket/facebook") && post)
      return json(await lienKetMxh(bm, p[1] as "google" | "facebook", await docJson(req), gd.nguonGoi(req.headers)));
    if (d === "xoa-tai-khoan" && post) return json(await xoaTaiKhoan(bm, await docJson(req)));
    // «Tài khoản của bạn» (thiết kế 14/11 bm-ca-nha/08–09): đổi tên hiển thị · đổi mật khẩu — mọi vai (việc của riêng mình)
    if (d === "toi/ten" && post) return json(await doiTenToi(bm, (await docJson(req)).ten));
    // #896: mã 6 số xác nhận lại chủ tài khoản (gỡ máy) — gửi về chính SĐT / email đăng nhập (lib/xac-nhan-lai.ts)
    if (d === "xac-nhan/gui-ma" && post) return json(await guiMaXacNhan(bm));
    if (d === "doi-mat-khau" && post) return json(await doiMatKhau(bm, await docJson(req), (() => { const t = bearer(req); return t ? sha(t) : null; })()));
    // L6: Người trông giúp — POST chỉ các việc xem / duyệt / khoá máy (lib/quyen.ts › trongGiupDuoc); còn lại là đổi cài đặt.
    if (post && quyenCua(bm) === "trong_giup" && !trongGiupDuoc(p))
      throw new LoiNghiepVu("chi_xem", "Vai «Chỉ trông con» xem, duyệt, khoá máy và cho vay sao được — đổi luật, mua quà, mời người, ghép máy thì nhờ Ba Mẹ nhé", 403);
    const fam = bm.family_id, b = post ? await docJson(req) : {};
    if (post && !["thong-bao", "dang-xuat", "dat-mat-khau", "xoa-tai-khoan"].includes(p[0])) ngu.fam = fam;
    { const r = await gt.xuLyThanhVien(req, bm, p, b); if (r) return r; }   // thành viên gia đình (FR-01.04)
    { const r = await xuLyMS3(bm, req, p, b); if (r) return r; }            // 06/11: PIN theo bé, quà bảng giá, chuông
    { const r = await xuLyMSao(bm, req, p, b); if (r) return r; }           // 05/11: sao, quỹ giờ chơi, bộ nhiệm vụ, làm lại, trao quà
    { const r = await xuLyKeHoachM(bm, req, p, b); if (r) return r; }       // #1461: xem / duyệt / nhờ sửa kế hoạch con lập
    if (d === "toi" && get) return json({ baMe: { id: bm.id, ten: bm.ten, dinhDanh: hienDinhDanh(bm.dinh_danh), laFacebook: bm.dinh_danh.startsWith(TIEN_TO_FB), vai: vaiCu(bm), quyen: quyenCua(bm), laChuNha: laChuNha(bm),
      coMatKhau: bm.co_mat_khau !== false, xacNhan: await cachXacNhan(bm) },
      laAdmin: hta.laQuanTri(bm.id) });
    if (d === "dang-xuat" && post) { await xoaPhien(bearer(req)!); return json({ ok: true }); }

    if (d === "gia-dinh" && get) {
      // song song: mỗi câu SQL là một vòng mạng tới DB
      // #561: chỉ đọc (không xử lý quá hạn / không ghi — việc của cron qua-han) + gộp «Hôm nay» theo cả nhà (lib/gia-dinh-tong-hop.ts) trong bộ nhớ đệm yêu cầu
      return trongYeuCau(async () => {
      const now = new Date();
      const [con, f, cho, ycCho, cb, phieuCho, mm] = await Promise.all([gd.dsCon(fam),
        one<{ ten: string; quy_voucher: number; tz: string }>(`select ten, quy_voucher, tz from families where id = $1`, [fam]), nv.choDuyet(fam), yc.dsChoYc(fam, now, { ghi: false }), dsCanhBao(fam, true), pt.dsPhieuCho(fam),
        mayMatMang(fam, now)]);
      await napTongHopNha(fam, con as never, f!.tz, now);
      const cdy = await canDeY(fam, now, { yc: ycCho, nv: cho, mm, phieu: phieuCho });
      // 06/11 (L19): soChuong = số mục «Cần Ba Mẹ để ý» (lib/can-de-y.ts) · con[].matMang = máy của Con mất mạng hôm nay (dòng «Máy mất mạng · Laptop»)
      return json({ ten: f!.ten, quyVoucher: f!.quy_voucher, choDuyet: cho.length + ycCho.length + phieuCho.length,
        canhBao: cb.filter((x) => x.canSua).length, soChuong: cdy.soChuong,
        con: await Promise.all(con.map(async (c) => ({ id: c.id, ten: c.ten, avatar: c.avatar, nhom: c.nhom, ...(await homNay(fam, c.id, now)),
          coPin: !!c.pin_ma,
          matMang: mm.filter((x) => x.conId === c.id).map((x) => ({ mayId: x.mayId, ten: x.ten, nen: x.nen, tu: x.tu, phut: x.phut })) }))) });
      });
    }
    // #965 «Thêm con»: Ba Mẹ chọn sao ban đầu (0…200, bước 10 — không gửi ⇒ 0, trước đây tự tặng 30) và giờ chơi mỗi ngày
    // (gioiHanNgayThuong / gioiHanCuoiTuan / phutMoiLuot — lib/gioi-han-choi.ts) trong CÙNG lời tạo. Giờ chơi sai ⇒ lỗi TRƯỚC khi tạo Con.
    if (d === "con" && post) {
      phanGhi(b);
      const id = await gd.taoCon(fam, b, bm.id);
      await luuGioiHan(fam, id, b, bm.id);
      return json({ id });
    }
    if (p[0] === "con" && p[1]) {
      const id = p[1], sau = p.slice(2).join("/");
      if (!sau && get) return json(await chiTietCon(bm, id));
      await gd.conCua(fam, id);
      // #947: các lần Ba Mẹ «Phát quà» gần đây (xem / huỷ — POST phieu/:id/huy) — tab Việc & quà, Ví sao
      if (sau === "da-phat" && get) return json({ ds: await pt.daPhat(id) });
      if (sau === "anh" && get) return json(await gd.anhDaiDien(fam, id));
      if (sau === "anh" && post) return json(await gd.datAnhDaiDien(fam, id, b, bm.id));
      if (sau === "sua" && post) { await gd.suaCon(fam, id, b, bm.id); return json({ ok: true }); }
      // 14/11: xoá hồ sơ Con (chỉ quyền Ba Mẹ — trongGiupDuoc không có) — lib/xoa-con.ts
      if (sau === "xoa" && post) return json(await xoaCon(fam, id, b, bm.id));
      // #262: chế độ theo Con (Mở hết / Theo danh sách — đường cũ che-do-chan vẫn nhận) · app được phép (lưới gợi ý + «Thêm app khác» theo tên)
      // #1136: bật / tắt «Hỏi con về nhiệm vụ khi mở máy» {bat} — máy Con thấy ở lượt dong-bo / nhip kế (chờ thay đổi đánh thức)
      if (sau === "hoi-nhiem-vu" && post) return json(await datHoiNhiemVu(fam, id, b.bat, bm.id));
      if ((sau === "che-do" || sau === "che-do-chan") && post) return json(await datCheDoChan(fam, id, b.cheDo ?? b.cheDoChan, bm.id));
      // #262 danh sách trắng của Con: xem · thêm {nhom, ma | ten | muc} · đổi nhóm {muc[], nhom} · bỏ {muc[]} (che-do-chan.ts)
      if (sau === "danh-sach" && get) return json(await danhSachCon(fam, id));
      if (sau === "danh-sach" && post) {
        // #751: trang 13+ cho bé dưới 13 tuổi ⇒ 409 can_xac_nhan_tuoi, Ba Mẹ xác nhận tiếp bằng xacNhanTuoi: true
        await kiemTuoiTruocKhiCho(id, (Array.isArray(b.ds) ? b.ds : [b]).map((x: any) => x?.muc ?? x?.ten), b.xacNhanTuoi, fam);
        return json(await themVaoDanhSach(fam, id, b, bm.id));
      }
      if (sau === "danh-sach/doi" && post) return json(await doiNhomDanhSach(fam, id, b, bm.id));
      if (sau === "danh-sach/bo" && post) return json(await boKhoiDanhSach(fam, id, b, bm.id));
      // #1018: tệp HTML trên máy đã cho mở — xem · gỡ {url} (lib/tep-may.ts)
      if (sau === "tep" && get) return json({ ds: await dsTepCon(id) });
      if (sau === "tep/go" && post) return json(await goTep(id, b));
      if (sau === "app-cho-phep" && post) return json(await tx((t) => datAppChoPhep(fam, id, b.apps, bm.id, t)));
      if (sau === "thiet-lap" && get) return json(await tomTatThietLap(fam, id));
      // #420 «Giống <con trước>»: nguồn chép (các Con khác + tóm tắt) · chép luật App & web + việc mỗi ngày + chơi bằng sao từ Con {tu} (lib/chep-thiet-lap.ts)
      if (sau === "chep-tu" && get) return json(await nguonChep(fam, id));
      if (sau === "chep-tu" && post) return json(await chepThietLap(fam, id, b, bm.id));
      if (sau === "lich" && post) {
        // #258: giờ ngủ / giờ học bỏ — chỉ lưu khung giờ chơi cũ (không ghi lại ngu / hoc vào CSDL)
        const { ngu: _ngu, hoc: _hoc, ...l } = lichCua(b as never);
        await q(`update children set lich = $2::text::jsonb where id = $1`, [id, JSON.stringify(l)]);
        await ghiSuKien(fam, "doi_lich", l, { con: id, nguoi: bm.id });
        return json({ lich: l });
      }
      if (sau === "cau-hinh" && post) {
        const moi = sachCauHinh(b);
        await q(`update children set cau_hinh = cau_hinh || $2::text::jsonb where id = $1`, [id, JSON.stringify(moi)]);
        await ghiSuKien(fam, "doi_cau_hinh", moi, { con: id, nguoi: bm.id });
        return json({ ok: true });
      }
      if (sau === "web" && get) return json(await thongKeWeb(fam, id, Number(new URL(req.url).searchParams.get("ngay")) || 7));
      if (sau === "web/trang" && post) {
        const conLuat = b.caNha === true ? "" : id;
        // #902: tin cho bé chỉ khi luật THẬT SỰ đổi — thêm mục chưa có luật (thử lại / bấm đôi / đổi nhóm không báo lại); «chặn» chỉ khi có luật bị gỡ
        const mucTruoc = tenMienSach(b.muc);
        const daCo = mucTruoc ? (await q(`select 1 from app_rules where family_id = $1 and child_id = $2 and muc = $3`, [fam, conLuat, mucTruoc])).length > 0 : false;
        const r = await datTrangWeb(fam, conLuat, b);
        const baoChan = r.trangThai === "mac_dinh" && b.nhom === undefined && b.trangThai === "chan" && daCo;
        const baoCho = r.trangThai !== "mac_dinh" && !daCo;
        await ghiSuKien(fam, "doi_luat_web", { muc: r.muc, trang_thai: r.trangThai, ...(b.caNha === true ? { ca_nha: true } : {}), ...(baoChan ? { chan: true } : {}), ...(baoCho ? { them: true } : {}) }, { con: id, nguoi: bm.id });
        return json(r);
      }
      if (sau === "khoa" && post) { await khoaNgay(fam, id, b.khoa !== false, bm.id, hanTuBody(b.den), new Date(),
        b.hoanTac === true);
        // #738: Con chưa có máy nào ⇒ lệnh khoá không tới máy nào — app báo Ba Mẹ thay vì im lặng (`soMay` = máy nối với Con này)
        // (#967: cả lúc mở — app so với số máy chưa nhận `choMang`); lỗi đếm không làm hỏng lệnh đã áp
        const soMay = await one<{ n: number }>(`select count(*)::int as n from devices d where d.family_id = $2
            and (d.child_id = $1 or exists (select 1 from device_children x where x.device_id = d.id and x.child_id = $1))`, [id, fam]).then((r) => Number(r?.n ?? 0), () => undefined);
        // #967: máy của Con đang mất mạng ⇒ lệnh chưa tới — app báo «Đã gửi — <máy> sẽ nhận khi có mạng»; lỗi đếm không làm hỏng lệnh đã áp
        const choMang = await mayChoMang(fam, { con: id }).catch(() => undefined);
        return json({ ok: true, ...(soMay === undefined ? {} : { soMay }), ...(choMang ? { choMang } : {}) }); }
      if (sau === "diem" && post) return json(await dieuChinhTayKq(fam, id, Number(b.delta), s(b.lyDo, 120), bm.id));
      if (sau === "vi" && get) return json({ ...(await tomTatVi(id)), so: await boSoCon(id), lichSu: await lichSu(id) });
      // #1064: ?lui=N lùi N tuần (0 = tuần này, tối đa 52) · ?may=<id máy> chỉ phút trên máy đó (máy không thuộc Con ⇒ 404)
      if (sau === "bao-cao" && get) { const sp = new URL(req.url).searchParams;
        return json(await baoCaoTuan(fam, id, new Date(), sp.get("bay") === "1", { lui: luiTuan(sp.get("lui")), may: sp.get("may") })); }
      // 14/11: «<Con> đã dùng gì» hôm nay — app/trang + giờ bắt đầu + máy + Chơi/Học, bị chặn hôm nay (lib/hom-nay-dung.ts)
      if (sau === "hom-nay" && get) return json(await homNayDung(fam, id));
      if (sau === "man-hinh" && get) return json(await thoiGianManHinh(fam, id, Number(new URL(req.url).searchParams.get("lui")) || 0));
      if (sau === "thanh-tich" && get) return json(await thanhTich(id));
      // M6: mã liên kết AiiRob «<family_id>.<child_id>» Ba Mẹ dán vào AiiRob (webhook gửi lại giaDinh + con, xem lib/aiirob.ts)
      if (sau === "lien-ket-aiirob" && get) return json({ ma: `${fam}.${id}` });
      if (sau === "loi-khen" && post) {
        const nd = s(b.noiDung, 200);
        if (!nd) throw new LoiNghiepVu("thieu_noi_dung", "Viết lời khen ngắn cho Con");
        await q(`insert into messages(id, family_id, child_id, parent_id, noi_dung) values ($1,$2,$3,$4,$5)`, [newId(), fam, id, bm.id, nd]);
        await ghiSuKien(fam, "loi_khen", { noi_dung: nd }, { con: id, nguoi: bm.id });
        return json({ ok: true });
      }
    }
    // L8: mã 6 số hạn 10 phút; `nen` bỏ trống = không gắn loại máy. Đường đủ (mã + link bộ cài + QR + chia sẻ): POST ghep-may.
    if (d === "ma-ghep" && post) return json({ ma: await gd.taoMaGhep(fam, b.con ? s(b.con, 40) : null, s(b.nen, 20), { nguoi: bm.id }), hanPhut: gd.MA_GHEP_PHUT });
    if (d === "ghep-may" && post) return json(await taoPhienGhep(fam, b, process.env.AIIGROW_APP_URL || new URL(req.url).origin, bm.id));
    if (p[0] === "ghep-may" && p[1] && p.length === 2 && get) return json(await trangThaiGhep(fam, p[1]));
    // L7: thiết lập lần đầu (tên Con + giờ chơi + giờ ngủ + chế độ chặn + app) · lưới app gợi ý · nhóm web luôn chặn
    if (d === "thiet-lap" && post) return json(await thietLapLanDau(fam, b, bm.id));
    // Lần đầu «Thêm web»: kiểm một địa chỉ Ba Mẹ dán TRƯỚC khi thêm (cùng luật với thiet-lap › web) ⇒ {muc} hoặc ten_mien_sai
    if (d === "thiet-lap/kiem-web" && post) return json({ muc: webLanDau([b.muc])[0].muc });
    if (d === "app-goi-y" && get) return json(await luoiApp(fam, new URL(req.url).searchParams.get("con")));
    // (cũ) màn «Luôn chặn» đã bỏ (#258) — app cũ còn gọi: không còn nhóm nào Ba Mẹ chỉnh; cheDo = hai chế độ mới
    if (d === "luon-chan" && get) return json({ nhom: [], cheDo: Object.entries(TEN_CHE_DO).map(([ma, ten]) => ({ ma, ten })) });
    // «Gỡ máy này» an toàn: chủ gia đình + mật khẩu; máy đã đồng bộ ⇒ lệnh gỡ (xoá khi agent báo xong) — lib/lenh-may.ts › goMayAnToan
    if (p[0] === "may" && p[2] === "go" && !p[3] && post) return json(await goMayAnToan(bm, p[1], b));
    // #858 «Huỷ gỡ»: lệnh gỡ đang chờ huỷ, máy về chặn thật ở lần đồng bộ tới (không cần mật khẩu — huỷ là giữ bảo vệ)
    if (p[0] === "may" && p[2] === "go" && p[3] === "huy" && !p[4] && post) return json(await huyGoMay(bm, p[1]));
    // M4b
    if (d === "tuan-thu" && get) return json({ ds: await tt.dsTuanThu(fam, new Date(), { nhe: new URL(req.url).searchParams.get("nhe") === "1" }) });
    if (d === "goi-cai" && post) return json(await taoGoiCai(fam, b, process.env.AIIGROW_APP_URL || new URL(req.url).origin, bm.id));
    if (p[0] === "may" && p[1]) {
      const sau = p.slice(2).join("/");
      // nhật ký agent máy con (đọc từ xa khi thử / hỗ trợ): ?gioiHan=200&muc=loi
      if (sau === "log" && get) { const sp = new URL(req.url).searchParams; return json(await docLog(fam, p[1], { gioiHan: sp.get("gioiHan"), muc: sp.get("muc") })); }
      if (sau === "tuan-thu" && get) return json(await tt.chiTietTuanThu(fam, p[1]));
      if (sau === "cau-hinh-nen-tang" && get) return json(await cauHinhNenTangMay(fam, p[1]));
      if (sau === "mo-khan-cap" && post) return json(await tt.moKhanCap(fam, p[1], b, bm.id));
      if (sau === "doi-ten" && post) return json(await gd.doiTenMay(fam, p[1], b.ten, bm.id));
      // 14/11 «Khoá riêng máy này»: {khoa, den?: "sang" | ISO} — Người trông giúp được (khoá máy) — lib/khoa-may.ts
      if (sau === "khoa" && post)
        return json({ ...(await khoaMay(fam, p[1], b.khoa !== false, bm.id, hanTuBody(b.den))), choMang: (await mayChoMang(fam, { may: p[1] }).catch(() => [])).length > 0 });
      if (sau === "gan-con" && post) return json(await gd.ganConMay(fam, p[1], b.con, bm.id));
      // #267 «Máy này ai dùng?»: GET danh sách Con (đã gán, đang dùng, sao, phút hôm nay…) · POST {ds} đặt danh sách · gán / bỏ gán một Con
      if (sau === "con" && get) return json(await mnc.conMay(fam, p[1]));
      if (sau === "con" && post) return json(await mnc.datConMay(fam, p[1], b.ds ?? b.con, bm.id));
      // #1005 máy chung tự đăng xuất bé sau N phút không dùng: {phut: 0|5|10|15|30|60} (0 = tắt) — lib/tu-dang-xuat.ts
      if (sau === "tu-dang-xuat" && post) return json(await datTuDangXuat(fam, p[1], b.phut, bm.id));
      if (p[2] === "con" && p[3] && p[4] === "gan" && p.length === 5 && post) return json(await mnc.ganThemCon(fam, p[1], p[3], bm.id));
      if (p[2] === "con" && p[3] && p[4] === "bo" && p.length === 5 && post) return json(await mnc.boGanCon(fam, p[1], p[3], bm.id));
      if (sau === "mo-khan-cap/huy" && post) { await tt.huyMoKhanCap(fam, p[1], bm.id); return json({ ok: true }); }
      // L6: Người trông giúp được duyệt lời xin (mở máy) ⇒ cũng được đọc mã mở offline cho Con lúc máy mất mạng
      if (sau === "ma-offline" && get) return json(await tt.maOfflineChoMay(fam, p[1], bm.id, new Date(), new URL(req.url).searchParams.get("phut") ?? 60));
      // màn mã dò «đã mở bằng mã» — đường nhẹ, chỉ sự kiện mới sau `sau` (docs/API.md «S3» › Mã mở máy)
      if (sau === "mo-bang-ma" && get) return json(await tt.moBangMaSau(fam, p[1], new URL(req.url).searchParams.get("sau")));
      if (sau === "tai-khoan-tin-cay" && post) return json(await tt.tinCayAdmin(fam, p[1], b, bm.id));
      // Thiết kế 05/11: máy luôn chặn thật — chỉ còn nhận «chan» (giam-sat ⇒ 409 che_do_bo); mức chặn đổi ở con/:id/che-do-chan
      if (sau === "che-do" && post) return json(await datCheDo(fam, p[1], b, bm.id));
      // Danh sách app ĐÃ CÀI THẬT trên máy (agent gửi) — Ba Mẹ xếp / chặn đúng app của máy (lib/app-may.ts)
      // #560: `?gon=1` ⇒ danh sách KHÔNG kèm icon base64 (chỉ iconBam) — icon tải lười ở may/:id/icon/:bam; không gửi ⇒ như cũ (app bản cũ)
      // #338: máy chung ⇒ ?con=<bé>
      if (sau === "ung-dung" && get) { const u = new URL(req.url).searchParams; return json(await am.dsAppMay(fam, p[1], u.get("con"), u.get("gon") === "1", u.get("phutCon"))); }
      if (p[2] === "icon" && p[3] && p.length === 4 && get) {
        const bam = p[3].toLowerCase(), etag = `"${bam}"`, h = { etag, "cache-control": "private, max-age=31536000, immutable" };
        // If-None-Match: danh sách etag, bỏ tiền tố W/, hoặc *
        const khop = (req.headers.get("if-none-match") ?? "").split(",").map((x) => x.trim().replace(/^W\//, "")).some((x) => x === etag || x === "*");
        const png = await am.iconApp(fam, p[1], bam, khop);   // khớp ⇒ chỉ kiểm quyền + sự tồn tại, không kéo/giải mã blob
        if (!png) return json({ error: "khong_thay", message: "Không có icon này" }, 404);
        if (png === "khop") return new Response(null, { status: 304, headers: h });
        return new Response(new Uint8Array(png), { headers: { ...h, "content-type": "image/png" } });
      }
      if (sau === "ung-dung/lam-moi" && post) return json(await am.yeuCauLamMoi(fam, p[1]));
      if (sau === "ung-dung/dat-nhieu" && post) {   // #1526: xếp nhiều app một lượt
        const kq = await am.datNhieuApp(fam, p[1], b);
        for (const x of kq.xong) await ghiSuKien(fam, "dat_luat_app", { muc: x.muc, loai: x.trangThai, con: x.con || null, may: p[1] }, { nguoi: bm.id });
        return json(kq);
      }
      if (sau === "ung-dung/dat" && post) {
        const kq = await am.datTrangThaiApp(fam, p[1], b);
        if (b.trangThai !== "bo") await ghiSuKien(fam, "dat_luat_app", { muc: kq.muc, loai: b.trangThai, con: kq.con || null, may: p[1] }, { nguoi: bm.id });
        else if (kq.truoc) await ghiSuKien(fam, "xoa_luat_app", { muc: kq.muc }, { nguoi: bm.id });
        return json(kq);
      }
    }
    // M4b mạng
    if (d === "dns" && get) return json({ nhaCungCap: (await dns.nhaCungCap(fam)).loai, thietBi: await dns.dsThietBiDns(fam), huongDan: dns.huongDanMang() });
    if (d === "dns/huong-dan" && get) return json(dns.huongDanMang());
    if (d === "dns/nha-cung-cap" && post) return json(await dns.datNhaCungCap(fam, b, bm.id));
    if (d === "dns/thiet-bi" && post) return json({ id: await dns.themThietBiMang(fam, b, bm.id) });
    if (p[0] === "dns" && p[1] === "thiet-bi" && p[2]) {
      const sau = p.slice(3).join("/");
      if (sau === "ho-so" && get) return json(await dns.hoSoDnsThietBi(fam, p[2]));
      if (sau === "mobileconfig" && get) {
        const h = await dns.hoSoDnsThietBi(fam, p[2]);
        return new Response(h.apple.mobileconfig, { headers: { "content-type": "application/x-apple-aspen-config", "content-disposition": `attachment; filename="${h.apple.tep}"`, "cache-control": "no-store" } });
      }
      if (sau === "nhat-ky" && get) return json(await dns.tomTatNhatKy(fam, p[2], new URL(req.url).searchParams.get("ngay")));
      if (sau === "day" && post) return json(await dns.dayChinhSach(fam, p[2]));
      if (sau === "xoa" && post) { await dns.xoaThietBiMang(fam, p[2], bm.id); return json({ ok: true }); }
    }
    if (p[0] === "may" && p[1] && p[2] === "ho-so-dns" && get) {
      const mc = await one<gd.May>(`select * from devices where id = $1 and family_id = $2`, [p[1], fam]);
      if (!mc) throw new LoiNghiepVu("khong_thay", "Không thấy thiết bị", 404);
      return json(await dns.hoSoDns(await dns.thietBiChoMay(mc)));
    }
    if (p[0] === "con" && p[1] && p[2] === "luat-mang" && get) {
      const sp = new URL(req.url).searchParams;
      return json(await luatMangCon(fam, p[1], { mac: sp.get("mac"), ten: sp.get("ten"), nen: sp.get("nen") }));
    }

    // #1152: bang_chung_ds luôn là mảng đã chuẩn hoá (việc cũ = [bang_chung]; video ⇒ anh — #1159) để app Ba Mẹ không phải đoán
    if (d === "nhiem-vu" && get) return json({ ds: (await q<{ bang_chung: string; bang_chung_ds: string[] | null }>(`select * from tasks where family_id = $1 and ke_hoach_id is null order by created_at`, [fam]))
      .map((x) => ({ ...x, bang_chung_ds: nv.dsBc(x) })) });
    if (d === "nhiem-vu" && post) return json({ id: await nv.taoNv(fam, b, bm.id) });
    if (d === "nhiem-vu/mau" && post) return json({ taoMoi: await nv.apDungMau(fam, b.nhom === "teen" ? "teen" : "nhi") });
    if (p[0] === "nhiem-vu" && p[1] && p.length === 2 && post) { await nv.suaNv(fam, p[1], b, undefined, bm.id); return json({ ok: true }); }

    if (d === "cho-duyet" && get) { await nv.xuLyQuaHan(fam); }   // màn «Chờ duyệt»: Ba Mẹ chủ động mở ⇒ xử lý quá hạn như trước (GET gia-dinh thì không — #561)
    if (d === "cho-duyet" && get) return json({ nhiemVu: await nv.choDuyet(fam), yeuCau: await yc.dsChoYc(fam), phieu: await pt.dsPhieuCho(fam), tuDong: await nv.tuDongHomNay(fam) });
    if (p[0] === "luot" && p[1]) {
      if (p.length === 2 && get) return json(await nv.chiTietLuot(fam, p[1]));
      if (p[2] === "hoan-tac" && post) { await nv.hoanTacDuyet(fam, p[1], bm.id); return json({ ok: true }); }
      if (p[2] === "duyet" && post) return json(await nv.duyet(fam, p[1], bm.id, { diem: b.diem === undefined ? undefined : Number(b.diem), loiKhen: s(b.loiKhen) }));
      if (p[2] === "tu-choi" && post) { await nv.tuChoi(fam, p[1], bm.id, s(b.lyDo), b.boSung === true); return json({ ok: true }); }
      if (p[2] === "anh" && get)
        return json({ anh: (await nv.anhBangChung(fam, p[1])).map((a) => ({ id: a.id, mime: a.mime, base64: Buffer.from(a.du_lieu).toString("base64"), chupLuc: a.chup_luc })) });
    }
    if (d === "duyet-hang-loat" && post) {
      const boQua: string[] = [];   // #1162: lượt nghi trùng không duyệt hàng loạt
      return json({ daDuyet: await nv.duyetHangLoat(fam, Array.isArray(b.ids) ? b.ids.map(String) : [], bm.id, { boQua }), boQua });
    }

    // #258 «Lời xin đã bỏ qua» (?con= bỏ trống = cả nhà) — đặt TRƯỚC yeu-cau/:id
    if (d === "yeu-cau/bo-qua" && get) return json(await yc.dsBoQua(fam, new URL(req.url).searchParams.get("con") || null));
    if (p[0] === "yeu-cau" && p[1]) {
      if (p.length === 2 && get) return json(await yc.chiTietYc(fam, p[1]));
      // #258: «Bỏ qua» {loiNhan?} ⇒ {hoanTacDen} · «Hoàn tác» (60 giây sau Bỏ qua) · «Thêm luôn» {nhom} (lời xin đã bỏ qua)
      if (p[2] === "bo-qua" && post) return json(await yc.boQuaYc(fam, p[1], bm.id, b));
      if (p[2] === "hoan-tac" && post) return json(await yc.moLaiYc(fam, p[1], bm.id));
      if ((p[2] === "them-luon" || p[2] === "dong-y") && post && b.soSao === undefined) await kiemTuoiLoiXin(fam, p[1], b.xacNhanTuoi);   // #751
      if (p[2] === "them-luon" && post) { const r = await yc.themLuonYc(fam, p[1], bm.id, b); if (r.trangCai) timSauPhanHoi(fam, r.trangCai); return json(r); }
      if (p[2] === "xem-truoc" && get) return json(await yc.xemTruocDongY(fam, p[1], new URL(req.url).searchParams.get("soSao") ?? undefined));
      if (p[2] === "dong-y" && post) { const r = await yc.dongY(fam, p[1], bm.id, b as yc.DongY); if (r.trangCai) timSauPhanHoi(fam, r.trangCai); return json(r); }   // #1506
      if (p[2] === "tu-choi" && post) { await yc.tuChoiYc(fam, p[1], bm.id, s(b.lyDo)); return json({ ok: true }); }
      if (p[2] === "mo-lai" && post) return json(await yc.moLaiYc(fam, p[1], bm.id));
    }

    if (d === "qua" && get) return json({ ds: await q(`select * from rewards where family_id = $1 order by diem`, [fam]) });
    if (d === "qua" && post) return json({ id: await pt.taoQua(fam, b) });
    if (p[0] === "qua" && p[1] && p.length === 2 && post) { await pt.suaQua(fam, p[1], b); return json({ ok: true }); }
    // 14/11 «Trao luôn cho <Con>» (quà Ba Mẹ mua): trao ngay, không trừ sao — {con} ⇒ {phieu, trangThai, voucher?, phut?, saoTru: 0} (phan-thuong.ts › traoLuon)
    if (p[0] === "qua" && p[1] && p[2] === "trao-luon" && p.length === 3 && post) return json({ ok: true, ...(await traoLuon(fam, p[1], s(b.con, 40), bm.id)) });
    // #887 «Phát quà cho con» (không cần máy của con; thiếu sao tự ứng): {con} ⇒ {phieu, trangThai, saoTru, ung} — chỉ Ba Mẹ (không nằm trong trongGiupDuoc)
    if (p[0] === "qua" && p[1] && p[2] === "phat" && p.length === 3 && post) return json({ ok: true, ...(await pt.phatQua(fam, p[1], s(b.con, 40), bm.id)) });
    if (p[0] === "phieu" && p[1] && p[2] === "xac-nhan" && post) return json({ ok: true, ...(await pt.xacNhanPhieu(fam, p[1], bm.id)) });   // 06/11: kèm voucher {ma, qr, hetHan}
    if (p[0] === "phieu" && p[1] && p[2] === "huy" && post) { const r = await pt.huyPhieu(fam, p[1], bm.id, new Date(), { baMe: quyenCua(bm) === "ba_me" }); return json({ ok: true, hoan: r.hoan, goVay: r.goVay }); }
    if (d === "phieu" && get)
      return json({ ds: await pt.dsPhieuCho(fam) });
    if (d === "quy" && get)
      return json({ soDu: (await one<{ quy_voucher: number }>(`select quy_voucher from families where id = $1`, [fam]))!.quy_voucher,
        giaoDich: await q(`select so_tien, loai, ghi_chu, created_at from quy_gd where family_id = $1 order by created_at desc limit 50`, [fam]) });

    if (d === "luat" && get) {
      // «Chưa xếp»: mục máy Con gặp trong 30 ngày (phút dùng ghi loại chưa phân loại) mà VẪN chưa có luật hiệu lực cho chính Con đó —
      // so như phanLoai: luật cả nhà hoặc riêng Con đó, khớp cả tên miền cha (m.youtube.com ⇐ youtube.com), luật hết hạn không tính.
      const ds = await la.dsLuat(fam);
      const daCo = new Set(ds.map((r) => `${r.child_id}|${r.muc}`));        // '' = cả nhà
      const coLuat = (muc: string, con: string) => la.khoaSo(muc).some((k) => daCo.has(`|${k}`) || daCo.has(`${con}|${k}`));
      const chuaTheoCon = await q<{ muc: string; child_id: string; phut: number }>(
        // SQL bỏ trước mục đã có luật khớp ĐÚNG tên (phần lớn) rồi mới gom; JS chỉ còn kiểm tên miền cha + allowlist trên ≤ 500 dòng
        `select u.muc, u.child_id, sum(u.phut)::int as phut from usage u join children c on c.id = u.child_id where c.family_id = $1 and u.loai = 'chua_phan_loai'
           and u.ngay >= to_char(now() - interval '30 days', 'YYYY-MM-DD')
           and not exists (select 1 from app_rules r where r.family_id = $1 and r.muc = u.muc and r.child_id in ('', u.child_id) and (r.het is null or r.het > now()))
         group by u.muc, u.child_id order by phut desc limit 500`, [fam]);
      const gop = new Map<string, number>();
      const he = la.allowlistHieuLuc();                                       // mục Admin thêm vào hệ thống sau khi đã ghi usage: không còn «chờ xếp»
      for (const x of chuaTheoCon) if (!coLuat(x.muc, x.child_id) && !la.laAppAiiGrow(x.muc) && !la.laTienTrinhNenWindows(x.muc) && !la.khoaSo(x.muc).some((k) => he.includes(k))) gop.set(x.muc, (gop.get(x.muc) ?? 0) + x.phut);
      const chuaXep = [...gop].map(([muc, phut]) => ({ muc, phut })).sort((a, b) => b.phut - a.phut).slice(0, 50);
      // «Đã thấy trên máy Con» (30 ngày) để Ba Mẹ CHỌN thay vì gõ tên tệp (DX-028): tên dễ hiểu + loại hiện tại; mục hệ thống không liệt kê
      // Chỉ màn Ứng dụng cần (`?thay=1`): Trang chủ / Chờ duyệt chỉ đọc chuaXep + ds, khỏi gộp 30 ngày usage mỗi lần tải.
      const canThay = new URL(req.url).searchParams.get("thay") === "1";
      const thay = !canThay ? [] : await q<{ muc: string; phut: number }>(
        `select u.muc, sum(u.phut)::int as phut from usage u join children c on c.id = u.child_id where c.family_id = $1 and u.loai <> 'he_thong'
           and u.ngay >= to_char(now() - interval '30 days', 'YYYY-MM-DD') group by u.muc order by phut desc limit 100`, [fam]);   // bỏ mục hệ thống TRƯỚC limit
      // «loại hiện tại» = luật CẢ NHÀ lâu dài, khớp cụ thể nhất (như phanLoai: mục dài hơn thắng). Luật riêng một Con / có hạn (Lần này, Hôm nay) không tính.
      const caNha = ds.filter((r) => !r.child_id && !r.het);
      const loaiCaNha = (muc: string) => caNha.filter((r) => la.khoaSo(muc).includes(r.muc)).sort((a, b) => b.muc.length - a.muc.length)[0]?.loai ?? "chua_xep";
      // tên THẬT agent gửi trong danh sách app của máy (lib/app-may.ts) thắng tên đoán từ tệp
      const tenThat = await am.tenAppThat(fam);
      const ten = (muc: string) => tenThat.get(muc) ?? tenApp(muc);   // danh sách để Ba Mẹ xếp: gói lạ giữ định danh
      const daThay = thay.filter((x) => !la.laAppAiiGrow(x.muc) && !la.laTienTrinhNenWindows(x.muc) && !la.khoaSo(x.muc).some((k) => he.includes(k)))
        .map((x) => ({ muc: x.muc, ten: ten(x.muc), phut: x.phut, loai: loaiCaNha(x.muc) }));
      return json({ ds: ds.filter((r) => r.loai !== la.LOAI_TRU), heThong: he, chuaXep: chuaXep.map((x) => ({ ...x, ten: ten(x.muc) })), ...(canThay ? { daThay } : {}) });
    }
    // Thẻ «Đang chơi» ở Trang chủ: phiên giải trí đang chạy / tạm của cả nhà (Con, máy, app, phút còn lại). «Dừng» = như Khoá ngay một phiên.
    if (d === "phien-dang" && get) {
      const r = await q<{ id: string; child_id: string; ten_con: string; muc: string; may: string | null; toi_da_phut: number; phut_dung: number; trang_thai: string }>(
        `select p.id, p.child_id, c.ten as ten_con, p.muc, d.name as may, p.toi_da_phut, p.phut_dung, p.trang_thai
           from play_sessions p join children c on c.id = p.child_id left join devices d on d.id = p.device_id
          where c.family_id = $1 and p.trang_thai in ('chay', 'tam') and p.nhip_cuoi > now() - interval '15 minutes' order by p.bat_dau`, [fam]);
      // phiên mất nhịp > 15 phút (máy ngủ / mất mạng) không phải «đang chơi»: không hiện thẻ đứng hình hàng giờ
      const tenThat = r.length ? await am.tenAppThat(fam, [...new Set(r.map((x) => x.muc))]) : undefined;   // #691: cùng nguồn tên với danh sách app, không lộ mã gói
      return json({ ds: r.map((x) => ({ id: x.id, con: x.child_id, tenCon: x.ten_con, may: x.may, muc: x.muc, tenApp: tenHienThi(x.muc, tenThat), tam: x.trang_thai === "tam",
        conPhut: Math.max(0, Math.ceil(x.toi_da_phut - x.phut_dung)) })) });
    }
    if (p[0] === "phien" && p[1] && p[2] === "dung" && post) {
      const ph = await one<{ child_id: string; trang_thai: string }>(`select p.child_id, p.trang_thai from play_sessions p join children c on c.id = p.child_id where p.id = $1 and c.family_id = $2`, [p[1], fam]);
      if (!ph) return loi("khong_thay", "Không thấy phiên chơi", 404);
      // thẻ cũ (phiên đã kết thúc vì Con dừng / hết giờ…) ⇒ nói thật, không báo «Đã dừng» mà không có giờ nghỉ nào
      if (ph.trang_thai === "ket_thuc") return loi("da_ket_thuc", "Phiên chơi này đã kết thúc rồi", 409);
      if (!(await dungPhien(ph.child_id, p[1], "ba_me_khoa", new Date(), { nghi: true, nguoi: bm.id })))   // phiên vừa tự kết thúc trong lúc dừng
        return loi("da_ket_thuc", "Phiên chơi này đã kết thúc rồi", 409);   // Con nghỉ nghi_giua phút; tính nốt phút như mọi đường dừng khác (≤ 2 phút/nhịp)
      return json({ ok: true });
    }
    if (d === "luat" && post) {
      // `truoc` = luật cũ của đúng (Con, mục) — app gửi lại nó (hoặc gọi luat/xoa nếu null) để «Hoàn tác»
      const con = b.con ? s(b.con, 40) : "";
      const het = b.het ? new Date(String(b.het)) : null;               // chỉ khi Hoàn tác khôi phục một luật có hạn
      if (het && Number.isNaN(+het)) return loi("het_sai", "Hạn của luật không hợp lệ", 400);   // không lặng lẽ biến luật có hạn thành vĩnh viễn
      // Đọc luật cũ + ghi trong MỘT giao dịch, khoá dòng: Hoàn tác (`neuLoai`) chỉ khôi phục khi luật vẫn đúng loại vừa đặt —
      // người khác đổi trong lúc đó thì không đè (kiểm và ghi không bị chen giữa)
      const kq = await tx(async (t) => {
        const truoc = await la.luatHienCo(fam, con, b.muc, t, true);
        if (b.neuLoai !== undefined && !la.dungLoaiHoanTac(truoc?.loai, b.neuLoai)) return null;
        return { muc: await la.datLuat(fam, { con, muc: b.muc, ten: b.ten, loai: b.loai, nhom: b.nhom, het }, t), truoc };
      });
      if (!kq) return loi("da_doi", "Luật này vừa được đổi ở nơi khác — không hoàn tác nữa", 409);
      const { muc, truoc } = kq;
      await ghiSuKien(fam, "dat_luat_app", { muc, loai: b.loai, con: con || null, hoan_tac: b.neuLoai !== undefined }, { nguoi: bm.id });
      return json({ muc, truoc: truoc && { con, muc: truoc.muc, ten: truoc.ten, loai: truoc.loai, nhom: truoc.nhom, het: truoc.het } });
    }
    if (d === "luat/xoa" && post) {
      const con = b.con ? s(b.con, 40) : "";
      const muc = await tx(async (t) => {
        if (b.neuLoai !== undefined && !la.dungLoaiHoanTac((await la.luatHienCo(fam, con, b.muc, t, true))?.loai, b.neuLoai)) return null;
        return la.xoaLuat(fam, { con, muc: b.muc }, t);
      });
      if (!muc) return loi("da_doi", "Luật này vừa được đổi ở nơi khác — không hoàn tác nữa", 409);
      await ghiSuKien(fam, "xoa_luat_app", { muc }, { nguoi: bm.id });
      return json({ muc });
    }

    if (p[0] === "admin" && p[1] === "ho-tro") {       // hộp thư hỗ trợ của AiiLab: chỉ Ba Mẹ có cờ admin
      if (!hta.laQuanTri(bm.id)) return loi("khong_du_quyen", "Tính năng này chỉ dành cho quản trị AiiLab", 403);
      // 14/11 (bm-cai-dat/13): ?loc=cho|da_tra_loi|cua_toi ⇒ {ds[+nguoi_gui, cho_tu, cho_phut, gap, nguoi_tra_loi, cua_toi], soCho, soGap}
      if (p.length === 2 && get) return json(await hta.dsHoTro({ loc: new URL(req.url).searchParams.get("loc"), toi: `admin-app:${bm.id}` }));
      if (p.length === 3 && get) return json(await hta.chiTietHoTro(p[2]));
      if (p.length === 3 && post) {
        const doDai = await hta.traLoiHoTro(p[2], `admin-app:${bm.id}`, s(b.noiDung, 1000));
        await ghiKiemToan({ id: bm.id, vai: "admin-app" }, "tra_loi_ho_tro", { doDai, qua: "app" }, p[2]);
        return json({ ok: true });
      }
    }
    if (d === "ho-tro" && get)
      return json({ tin: await q(`select id, tu, noi_dung, created_at from ho_tro where family_id = $1 order by created_at, seq limit 200`, [fam]) });
    if (d === "ho-tro" && post) {
      const nd = s(b.noiDung, 1000);
      if (!nd) throw new LoiNghiepVu("thieu_noi_dung", "Viết tin nhắn trước khi gửi");
      await q(`insert into ho_tro(id, family_id, tu, nguoi, noi_dung) values ($1,$2,'ba_me',$3,$4)`, [newId(), fam, bm.id, nd]);
      return json({ ok: true });
    }
    if (d === "thanh-vien" && get)       // (đường này đã do api-gia-dinh.ts trả trước; giữ phòng khi thứ tự đổi)
      return json({ ds: (await q<{ dinh_danh: string }>(`select id, ten, vai, dinh_danh from parents where family_id = $1 and vai <> 'roi' order by created_at`, [fam]))
        .map((x) => ({ ...x, dinh_danh: hienDinhDanh(x.dinh_danh), laFacebook: x.dinh_danh.startsWith(TIEN_TO_FB) })) });
    if (d === "canh-bao" && get) return json({ ds: await dsCanhBao(fam) });
    // #657: đánh dấu đã đọc cả các dòng trùng (cùng loại + nội dung + Con) — danh sách chỉ hiện một dòng nên dòng cũ không được hiện lại
    if (p[0] === "canh-bao" && p[2] === "doc" && post) {
      await docCanhBao(fam, p[1]);
      return json({ ok: true });
    }
    // 14/11 «Nhật ký cả nhà»: ?ca-nha=1 [&con=&ngay=7] ⇒ câu đời thường + «cho ngoài quy tắc» (lib/nhat-ky-ca-nha.ts); không có ⇒ sự kiện thô như cũ
    if (d === "nhat-ky" && get) {
      const u = new URL(req.url).searchParams;
      if (u.get("ca-nha") === "1") return json(await nhatKyCaNha(fam, { con: u.get("con") || null, ngay: Number(u.get("ngay")) || 7 }));
      return json({ ds: await dsSuKien(fam, u.get("con")) });
    }
    if (d === "cau-hinh" && get) return json({ thamSo: thamSo((await one<{ cau_hinh: Record<string, unknown> }>(`select cau_hinh from families where id = $1`, [fam]))!.cau_hinh) });
    if (d === "cau-hinh" && post) {
      const moi = sachCauHinh(b);
      await q(`update families set cau_hinh = cau_hinh || $2::text::jsonb where id = $1`, [fam, JSON.stringify(moi)]);
      await ghiSuKien(fam, "doi_cau_hinh", moi, { nguoi: bm.id });
      return json({ ok: true });
    }
    return loi("khong_co_duong", "Không có đường này", 404);
  } catch (e) {
    return batLoi(e);
  }
}
