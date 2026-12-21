// /api/m/* — thành viên gia đình (L6 thiết kế 05/11: mời bằng SĐT/email + link, 2 quyền) + thông báo trong app (FR-08.01). Gọi từ lib/api-m.ts.
//   không cần đăng nhập: GET moi/:ma · POST moi/dang-ky
//   cần đăng nhập:       GET thanh-vien · POST thanh-vien/moi · POST thanh-vien/moi/:id/gui-lai · POST thanh-vien/moi/:id/huy
//                        POST thanh-vien/:id/quyen (bí danh /vai) · POST thanh-vien/:id/moi-ra · POST thanh-vien/roi-nha
//                        GET moi/cho-toi · GET moi/nha-cu · POST moi/nhan {id | ma, huong?, ten?} · POST moi/tu-choi {id | ma} · GET|POST moi/rut-lai · GET con/:id/bao-cao/csv
//                        GET thong-bao · POST thong-bao/doc {id | het} · GET/POST thong-bao/cai-dat · POST thong-bao/push-token[/huy]
// Thông báo là của RIÊNG từng người ⇒ Người trông giúp vẫn đánh dấu đã đọc / đổi cài đặt thông báo được (đi trước chặn quyền của api-m).
import { docJson, json, loi } from "./api.ts";
import { q } from "./db.ts";
import { taoPhien, type BaMe } from "./auth.ts";
import { laChuNha, quyenCua, vaiCu } from "./quyen.ts";
import * as tv from "./thanh-vien.ts";
import * as tb from "./thong-bao.ts";
import * as rl from "./rut-lai-nha.ts";
import { dangKyPushToken, huyPushToken } from "./push.ts";
import { conCua } from "./gia-dinh.ts";
import { canDeY } from "./can-de-y.ts";
import { xuatCsvBaoCao } from "./xuat-csv.ts";
import { luiTuan } from "./bao-cao.ts";

const goc = (req: Request) => process.env.AIIGROW_APP_URL || new URL(req.url).origin;

/** Đường không cần đăng nhập. null = không phải đường của mô-đun này. */
export async function xuLyMoiCongKhai(req: Request, p: string[]): Promise<Response | null> {
  if (p[0] !== "moi") return null;
  if (p[1] === "dang-ky" && p.length === 2 && req.method === "POST")
    return json({ token: await taoPhien(await tv.dangKyTheoLoiMoi(await docJson(req))) });
  if (p[1] && !["nhan", "dang-ky", "cho-toi", "nha-cu", "tu-choi", "rut-lai"].includes(p[1]) && p.length === 2 && req.method === "GET") return json(await tv.xemLoiMoi(p[1]));
  return null;
}

/** Thông báo — trước chặn «chỉ xem». */
export async function xuLyThongBao(req: Request, bm: BaMe, p: string[]): Promise<Response | null> {
  if (p[0] !== "thong-bao") return null;
  const d = p.join("/"), get = req.method === "GET", post = req.method === "POST";
  // 06/11 (L19): thêm `canDeY[]` + `soChuong` (= số mục «Cần Ba Mẹ để ý» — số trên chuông), lib/can-de-y.ts
  // #1281: mỗi dòng (ds + canDeY) có `daDoc`; dòng «Để biết» trùng mục cần để ý có `gom`; `soChuaDoc` = số chưa đọc (chuông + chấm tab Hôm nay).
  // `soChuong` giữ nghĩa cũ (số mục cần để ý) cho app đã phát.
  if (d === "thong-bao" && get) {
    const cho = canDeY(bm.family_id);
    const [r, c] = await Promise.all([tb.thongBaoDayDu(bm, cho.then((x) => x.ds)), cho]);
    return json({ ...r, soChuong: c.soChuong });
  }
  // #1281: POST thong-bao/doc {id} = một thông báo đã đọc · {het: true} = «Đánh dấu đã đọc hết» · {} = app đã phát (mở màn ⇒ đọc hết) · {den} = đọc tới mốc (cũ)
  if (d === "thong-bao/doc" && post) {
    const b = await docJson(req);
    if (b.id !== undefined) {
      if (typeof b.id !== "string" || !b.id || b.id.length > 200) return loi("thieu_ma", "Thiếu mã thông báo");
      // mục «Cần Ba Mẹ để ý» (id không phải e:/m: của dòng thời gian) ⇒ đọc kèm dòng thời gian đang gom vào nó (tb.idGomVao)
      let kem: string[] = [];
      if (!/^[em]:/.test(b.id)) {
        const [c, t] = await Promise.all([canDeY(bm.family_id), tb.dsThongBao(bm)]);
        kem = tb.idGomVao(b.id, c.ds, t.ds);
      }
      await tb.danhDauDocMot(bm.id, b.id, new Date(), kem);
      return json({ ok: true });
    }
    if (b.den && b.het !== true) {
      const den = new Date(String(b.den));
      await tb.danhDauDoc(bm.id, Number.isFinite(den.getTime()) && den <= new Date() ? den : new Date());
      return json({ ok: true });
    }
    await tb.danhDauDocHet(bm.id, (await canDeY(bm.family_id)).ds.map((x) => x.id));
    return json({ ok: true });
  }
  if (d === "thong-bao/cai-dat" && get) { const c = await tb.caiDatTb(bm.id);
    // #970: `tatHieuLuc` chỉ khi khác `tat` (tài khoản cũ tắt công tắc gộp) — app mới hiện theo nó, app cũ bỏ qua
    return json({ yenLang: tb.YEN_LANG_CU, tat: c.tat, ...(c.tatHieuLuc && c.tatHieuLuc.length !== c.tat.length ? { tatHieuLuc: c.tatHieuLuc } : {}) }); }
  if (d === "thong-bao/cai-dat" && post) return json(await tb.luuCaiDatTb(bm.id, await docJson(req)));
  if (d === "thong-bao/push-token" && post) return json(await dangKyPushToken(bm.id, await docJson(req)));
  if (d === "thong-bao/push-token/huy" && post) return json(await huyPushToken(bm.id, await docJson(req)));
  return null;
}

/** Thành viên — sau chặn quyền của api-m (Người trông giúp chỉ tới đây với moi/nhan; các hàm tv.* tự kiểm quyền Ba Mẹ). */
export async function xuLyThanhVien(req: Request, bm: BaMe, p: string[], b: Record<string, any>): Promise<Response | null> {
  const get = req.method === "GET", post = req.method === "POST";
  if (p[0] === "moi" && p[1] === "nhan" && p.length === 2 && post) return json(await tv.nhanLoiMoi(bm, { ...(b.id ? { id: b.id } : { ma: b.ma }), huong: b.huong, ...("ten" in b ? { ten: b.ten } : {}) }));
  if (p[0] === "moi" && p[1] === "cho-toi" && p.length === 2 && get) return json({ ds: await tv.loiMoiChoToi(bm), chiQuaLink: await tv.emailChuaXacMinh(q, bm.id) });   // Facebook: chỉ nhận qua link
  if (p[0] === "moi" && p[1] === "nha-cu" && p.length === 2 && get) return json(await tv.tomTatNhaCu(bm));   // #877: «Nhà của bạn đang có N bé, M máy, K người lớn»
  // #928: «Không nhận, ở lại nhà của tôi» · rút lại «Mang các bé theo» / «Bỏ nhà cũ» trong 7 ngày
  if (p[0] === "moi" && p[1] === "tu-choi" && p.length === 2 && post) return json(await tv.tuChoiLoiMoi(bm, b.id ? { id: b.id } : { ma: b.ma }));
  if (p[0] === "moi" && p[1] === "rut-lai" && p.length === 2 && get) return json({ rutLai: await rl.xemRutLai(bm) });
  if (p[0] === "moi" && p[1] === "rut-lai" && p.length === 2 && post) return json(await rl.rutLai(bm));
  // FR-03.06 đóng băng chuỗi ngày · FR-06.02 xuất CSV báo cáo tuần
  if (p[0] === "con" && p[1] && p.length >= 3) {
    const sau = p.slice(2).join("/");
    if (sau === "bao-cao/csv" && get) { await conCua(bm.family_id, p[1]); const sp = new URL(req.url).searchParams;   // #1064: ?lui=&may= như GET bao-cao
      return json(await xuatCsvBaoCao(bm.family_id, p[1], new Date(), { lui: luiTuan(sp.get("lui")), may: sp.get("may") })); }
  }
  if (p[0] !== "thanh-vien") return null;
  if (p.length === 1 && get) {
    const { ds, loiMoi } = await tv.dsThanhVien(bm.family_id);
    return json({ ds: ds.map((x) => tv.tvRa(x, bm.id)), loiMoi: loiMoi.map(tv.moiRaApi),
      toi: { id: bm.id, quyen: quyenCua(bm), vai: vaiCu(bm), laChuNha: laChuNha(bm) }, hanGio: tv.LOI_MOI_GIO });
  }
  if (p[1] === "moi" && p.length === 2 && post) return json(await tv.taoLoiMoi(bm, b, goc(req)));
  if (p[1] === "moi" && p[2] && p[3] === "huy" && post) { await tv.huyLoiMoi(bm, p[2]); return json({ ok: true }); }
  if (p[1] === "moi" && p[2] && p[3] === "gui-lai" && post) return json(await tv.guiLaiLoiMoi(bm, p[2], goc(req)));
  if (p[1] === "roi-nha" && p.length === 2 && post) return json(await tv.roiNha(bm));
  if (p[1] && (p[2] === "quyen" || p[2] === "vai") && p.length === 3 && post) return json(await tv.doiQuyen(bm, p[1], b.quyen ?? b.vai));
  if (p[1] && p[2] === "moi-ra" && p.length === 3 && post) { await tv.moiRa(bm, p[1]); return json({ ok: true }); }
  return null;
}
