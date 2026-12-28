// #1464 «Kế hoạch của con» — luật LÀM: khi nào được khoe một việc, còn mấy lần, và số liệu từng việc cho màn của con / Ba Mẹ.
// Tách khỏi ke-hoach.ts để nhiem-vu.ts (batDau / nop) dùng chung mà không kéo theo phần thông báo, đẩy tin. Hợp đồng: docs/API-KE-HOACH.md.
import type { Q } from "./db.ts";
import { gioDiaPhuong } from "./gio.ts";
import { LoiNghiepVu } from "./loi.ts";

/** Bài đang giữ một lần của việc: đang chờ, đã được duyệt, hoặc Ba Mẹ nhờ làm lại / bổ sung. Bị từ chối ⇒ trả lại lần đó. */
const GIU_CHO = ["cho_duyet", "duoc_duyet", "can_bo_sung", "lam_lai"];

/** Được khoe việc `task` lúc `now` không: theo NGÀY của gia đình, giờ máy chủ. Chưa tới ngày ⇒ 409 `chua_toi_ngay`, qua ngày cuối ⇒ 409 `qua_han`.
 *  Người gọi PHẢI khoá dòng Con trước (khoaCon) để hai máy gửi lần cuối cùng lúc không cùng thấy còn chỗ. `truLuot`: không đếm lượt đang nộp. */
export async function luatLamKeHoach(t: Q, con: string, task: string, now: Date, truLuot: string | null = null) {
  const r = (await t<{ tu_ngay: string; den_ngay: string; tz: string; so_lan: number; da: number }>(
    `select k.tu_ngay, k.den_ngay, f.tz, v.so_lan,
            (select count(*)::int from submissions s where s.child_id = $2 and s.task_id = $1 and s.trang_thai = any($4::text[]) and s.id is distinct from $3::text) as da
       from ke_hoach_viec v join ke_hoach k on k.id = v.ke_hoach_id join families f on f.id = k.family_id
      where v.task_id = $1 and k.child_id = $2 and k.trang_thai = 'da_duyet'`, [task, con, truLuot, GIU_CHO]))[0];
  if (!r) throw new LoiNghiepVu("khong_thay", "Không thấy việc này trong kế hoạch", 404);
  const homNay = gioDiaPhuong(now, r.tz).ngay;
  if (homNay < r.tu_ngay) throw new LoiNghiepVu("chua_toi_ngay", `Chưa tới ngày, từ ${r.tu_ngay.slice(8, 10)}/${r.tu_ngay.slice(5, 7)} con mới khoe được nhé`, 409);
  if (homNay > r.den_ngay) throw new LoiNghiepVu("qua_han", "Kế hoạch đã hết hạn nên không gửi thêm được nữa. Sao con đã được vẫn còn nhé", 409);
  return { du: r.da >= r.so_lan, soLan: r.so_lan };
}
export const duSoLan = (soLan: number) => new LoiNghiepVu("du_so_lan", `Việc này con đã gửi đủ ${soLan} lần rồi`, 409);

/** Kế hoạch đã qua ngày cuối: con không gửi lại được nữa ⇒ Ba Mẹ chỉ còn duyệt hoặc từ chối bài đang chờ. */
export async function chanLamLaiQuaHan(t: Q, keHoach: string, now: Date) {
  const r = (await t<{ den_ngay: string; tz: string }>(`select k.den_ngay, f.tz from ke_hoach k join families f on f.id = k.family_id where k.id = $1`, [keHoach]))[0];
  if (r && gioDiaPhuong(now, r.tz).ngay > r.den_ngay)
    throw new LoiNghiepVu("ke_hoach_het_han", "Kế hoạch đã hết hạn nên con không gửi lại được. Ba Mẹ duyệt hoặc từ chối bài này nhé", 409);
}

export type LuotViec = { id: string; task_id: string; trang_thai: string; diem: number | null; ly_do: string | null; loi_nhan: string | null; nop_luc: Date | null; duyet_luc: Date | null };
type TinhTrang = "chua_toi_ngay" | "con_lan" | "lam_lai" | "cho_duyet" | "xong" | "het_han";

/** Số liệu một việc. `luot`: các lượt của việc, mới trước. `trangThai` của kế hoạch; null = chưa duyệt / Ba Mẹ đã bỏ việc này. Thuần. */
export function tinhViec(soLan: number, luot: LuotViec[], trangThai: "da_duyet" | "dang_lam" | "het_han" | null) {
  const duoc = luot.filter((x) => x.trang_thai === "duoc_duyet"), cho = luot.filter((x) => x.trang_thai === "cho_duyet").reverse();
  const dangLam = trangThai === "dang_lam";
  const lai = dangLam ? luot.find((x) => x.trang_thai === "lam_lai" || x.trang_thai === "can_bo_sung") : undefined;
  const conCho = luot.filter((x) => GIU_CHO.includes(x.trang_thai)).length < soLan;
  const tinhTrang: TinhTrang | null = !trangThai ? null : trangThai === "da_duyet" ? "chua_toi_ngay" : lai ? "lam_lai"
    : duoc.length >= soLan ? "xong" : cho.length ? "cho_duyet" : dangLam ? "con_lan" : "het_han";
  // lần bị từ chối gần nhất, tới khi con gửi bài khác
  const luc = (d: Date | null) => (d ? new Date(d).getTime() : 0);
  const tuChoi = luot.filter((x) => x.trang_thai === "tu_choi").sort((a, b) => luc(b.duyet_luc) - luc(a.duyet_luc))[0];
  return {
    daLam: duoc.length, saoDuoc: duoc.reduce((s, x) => s + (x.diem ?? 0), 0), luotCho: cho.map((x) => x.id), tinhTrang,
    guiDuoc: dangLam && (!!lai || conCho), soLanLo: trangThai === "het_han" ? Math.max(0, soLan - duoc.length - cho.length) : 0,
    lamLai: lai ? { luot: lai.id, loiNhan: lai.loi_nhan, lyDo: lai.ly_do } : null,
    tuChoi: tuChoi && !luot.some((x) => luc(x.nop_luc) > luc(tuChoi.duyet_luc)) ? { lyDo: tuChoi.ly_do, luc: new Date(luc(tuChoi.duyet_luc)).toISOString() } : null,
  };
}
