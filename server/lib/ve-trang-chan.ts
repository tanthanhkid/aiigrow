// #1487: con xin Ba Mẹ ngay trên trang /trang-chan. Dịch vụ trên máy con (token máy) xin một VÉ rồi mở trang kèm vé trong phần sau dấu # của
// địa chỉ (không vào nhật ký máy chủ, không vào Referer). Vé gắn với MỘT máy + MỘT bé + MỘT tên miền, sống VE_PHUT phút, chỉ làm được ba việc:
// xem trạng thái, xin mở đúng trang đó, xin vay VAY_SAO sao. Lời xin đi qua xinDuyet / guiYeuCau như hộp trên khay — không có luồng duyệt riêng.
import { taoToken, sha } from "./auth.ts";
import { cheDoCua } from "./chan-co-ban.ts";
import { xinDuyet } from "./che-do-chan.ts";
import { one, q } from "./db.ts";
import { gioDiaPhuong, hhmmDiaPhuong } from "./gio.ts";
import type { NenTang } from "./gia-dinh.ts";
import { LoiNghiepVu } from "./loi.ts";
import { phanLoai } from "./luat-app.ts";
import { baMeDen } from "./pin-be.ts";
import { trangThaiSao } from "./so-sao.ts";
import { tenTrangChan } from "./trang-chan.ts";
import { hanMoCuaMay } from "./tuan-thu.ts";
import { tenMienSach } from "./web.ts";
import { guiYeuCau, ketQuaYc } from "./yeu-cau.ts";

export const VE_PHUT = 60;
export const VAY_SAO = 10;
/** Máy xin quá số vé này trong 10 phút ⇒ 429 (mỗi lần mở trang bị chặn là một vé). */
export const VE_MOI_MAY = 40;
/** Mỗi vé, mỗi phút: lượt xem (trang hỏi 4 giây / lần ≈ 15) và lượt gửi. */
export const DOC_MOI_PHUT = 60, GUI_MOI_PHUT = 6;
/** Mỗi nguồn (IP), mỗi phút: lượt dùng vé không có thật. Cả nhà chung một IP nên chỉ đếm vé sai. */
export const VE_SAI_MOI_PHUT = 60;
/** Câu «chưa cho mở» còn hiện khi con vào lại trang; quá hạn thì về màn xin bình thường. */
const GIU_TRA_LOI_NGAY = 7;
/** «Ba Mẹ cho con vay …» / «chưa cho vay sao» chỉ nói về lần xin vay gần đây. */
const VAY_GAN_GIO = 12;

const MAY_THAY = ["mo", "chua_co", "het_sao", "gioi_han"] as const;
type MayThay = (typeof MAY_THAY)[number];
const mayThay = (v: unknown): MayThay | null => (MAY_THAY as readonly string[]).includes(String(v)) ? (v as MayThay) : null;

const NHIEU = () => new LoiNghiepVu("qua_nhieu_lan", "Con bấm nhanh quá, đợi một chút rồi thử lại nhé", 429);
/** Vé không dùng được nữa ⇒ trang về bản chữ, khay xin vé mới hoặc hiện hộp. */
const HONG = (ma: "ve_sai" | "ve_het_han" | "doi_be") => new LoiNghiepVu(ma, "Trang này cần mở lại", 401);

const mienCua = (v: unknown) => {
  const t = typeof v === "string" ? tenTrangChan(v) : null;
  return t && tenMienSach(t);
};

/** Dịch vụ trên máy con xin vé cho trang vừa bị chặn. Bé lấy từ máy chủ (bé đang dùng máy), không nhận từ máy. */
export async function capVe(may: string, con: string, b: { trang?: unknown; ly?: unknown }, now = new Date()) {
  const mien = mienCua(b.trang);
  if (!mien) throw new LoiNghiepVu("web_sai", "Địa chỉ trang web không đúng");
  // vé của bé khác trên máy này hết tác dụng ngay
  await q(`delete from ve_trang_chan where device_id = $1 and child_id <> $2`, [may, con]);
  const n = (await one<{ n: number }>(`select count(*)::int as n from ve_trang_chan where device_id = $1 and tao_luc > $2`, [may, new Date(now.getTime() - 600_000)]))!.n;
  if (n >= VE_MOI_MAY) throw NHIEU();
  const ve = taoToken(), hetHan = new Date(now.getTime() + VE_PHUT * 60_000);
  // vé trước của cùng trang đã ghi đúng tình trạng này ⇒ vẫn là một lần, giữ mốc cũ (con vào lại trang khi máy chưa kịp nhận số sao vừa cộng).
  // Đã có phút chơi trừ sao sau lần cộng gần nhất ⇒ con chơi tiếp rồi mới hết: lần mới, mốc mới
  await q(`insert into ve_trang_chan(ve_bam, device_id, child_id, mien, tao_luc, het_han, may_thay, may_doi_luc) values ($1, $2, $3, $4, $5, $6, $7, coalesce(
    (select case when c.may_thay = $7 and not exists (select 1 from points ch where ch.child_id = $3 and ch.loai = 'choi'
      and ch.created_at > (select max(p.created_at) from points p where p.child_id = $3 and p.delta > 0 and p.created_at > c.may_doi_luc)) then c.may_doi_luc end from ve_trang_chan c where c.device_id = $2 and c.child_id = $3 and c.mien = $4 and c.het_han > $5 order by c.tao_luc desc limit 1), $5))`,
    [sha(ve), may, con, mien, now, hetHan, mayThay(b.ly) ?? "chua_co"]);
  return { ve, hetHan: hetHan.toISOString() };
}

/** Máy con báo từng trang trên máy đang mở hay chặn (sau khi trình duyệt đã nhận luật mới) → các trang còn vé của bé này trên máy, để máy biết phải
 *  báo trang nào (khay vừa chạy lại không nhớ gì vẫn báo tiếp được). `ds` trống ⇒ chỉ hỏi danh sách. */
export async function mayBaoTrang(may: string, con: string, b: { ds?: unknown }, now = new Date()) {
  for (const x of Array.isArray(b.ds) ? b.ds.slice(0, 20) : []) {
    const mien = mienCua(x?.trang), tt = mayThay(x?.tinhTrang);
    if (mien && tt) await q(`update ve_trang_chan set may_doi_luc = case when may_thay is distinct from $4 then $5 else may_doi_luc end, may_thay = $4
      where device_id = $1 and child_id = $2 and mien = $3 and het_han > $5`, [may, con, mien, tt, now]);
  }
  const r = await q<{ mien: string }>(`select mien from ve_trang_chan where device_id = $1 and child_id = $2 and het_han > $3 group by mien order by max(tao_luc) desc limit 20`, [may, con, now]);
  return { trang: r.map((x) => x.mien) };
}

type Ve = { ve_bam: string; device_id: string; child_id: string; mien: string; tao_luc: Date; het_han: Date; may_thay: MayThay | null; may_doi_luc: Date | null; family_id: string; tz: string; platform: NenTang };

async function docVe(b: { trang?: unknown; ve?: unknown; khoa?: unknown }, gui: boolean, nguon: string, now: Date): Promise<Ve> {
  const khung = Math.floor(now.getTime() / 60_000);
  const saiVe = async () => {
    const n = (await q<{ so_lan: number }>(`insert into pin_sai(khoa, so_lan, cap_nhat) values ($1, 1, $2)
      on conflict (khoa) do update set so_lan = pin_sai.so_lan + 1, cap_nhat = $2 returning so_lan`, [`ve_trang_sai:${nguon}:${khung}`, now]))[0].so_lan;
    return n > VE_SAI_MOI_PHUT ? NHIEU() : HONG("ve_sai");
  };
  const ve = typeof b.ve === "string" && /^[\w-]{20,128}$/.test(b.ve) ? b.ve : null;
  const khoa = typeof b.khoa === "string" && /^[\w-]{16,64}$/.test(b.khoa) ? sha(b.khoa) : null;
  if (!ve || !khoa) throw await saiVe();
  // đếm TRƯỚC mọi việc khác, trong một câu ⇒ gọi song song cũng không lọt quá trần
  const v = await one<Ve & { so_doc: number; so_gui: number }>(
    `update ve_trang_chan set so_doc = case when khung = $2 then so_doc else 0 end + $3, so_gui = case when khung = $2 then so_gui else 0 end + $4, khung = $2
      where ve_bam = $1 returning *`, [sha(ve), khung, gui ? 0 : 1, gui ? 1 : 0]);
  if (!v) throw await saiVe();
  if (gui ? v.so_gui > GUI_MOI_PHUT : v.so_doc > DOC_MOI_PHUT) throw NHIEU();
  if (mienCua(b.trang) !== v.mien) throw await saiVe();
  if (new Date(v.het_han) <= now) throw HONG("ve_het_han");
  // vé thuộc về trang mở nó đầu tiên (khoá ngẫu nhiên trang tự sinh): chép địa chỉ sang máy khác thì khoá khác ⇒ từ chối
  if (!(await one(`update ve_trang_chan set trinh_duyet = $2 where ve_bam = $1 and (trinh_duyet is null or trinh_duyet = $2) returning 1 as ok`, [v.ve_bam, khoa]))) throw await saiVe();
  // bé đang dùng máy ngay lúc này phải là bé của vé; bé đăng xuất rồi vào lại, hoặc Ba Mẹ đang dùng máy ⇒ vé hết tác dụng
  const m = (await one<{ child_id: string | null; con_dang_dung: string | null; ba_me_den: Date | null; family_id: string; tz: string; platform: NenTang; vao_lai: boolean; con_phien: boolean }>(
    `select d.child_id, d.con_dang_dung, d.ba_me_den, d.family_id, d.platform, f.tz, coalesce(d.dang_nhap_luc > ve.tao_luc, false) as vao_lai,
            exists (select 1 from kid_sessions k where k.device_id = d.id and k.child_id = d.con_dang_dung and k.expires_at > $2) as con_phien
       from ve_trang_chan ve join devices d on d.id = ve.device_id join families f on f.id = d.family_id where ve.ve_bam = $1`, [v.ve_bam, now]));
  const dang = !m || baMeDen(m as never, now) ? null : m.child_id ?? (m.con_phien ? m.con_dang_dung : null);
  if (!m || dang !== v.child_id || (!m.child_id && m.vao_lai)) {
    await q(`delete from ve_trang_chan where ve_bam = $1`, [v.ve_bam]);
    throw HONG("doi_be");
  }
  return { ...v, family_id: m.family_id, tz: m.tz, platform: m.platform };
}

export type TrangThaiTrang = {
  trangThai: "chua_xin" | "dang_cho" | "dong_y" | "chua_cho" | "het_sao" | "da_xin_vay" | "cho_vay" | "dang_mo" | "gioi_han";
  trang: string;
  /** giờ gửi / giờ Ba Mẹ trả lời («14:06», khác ngày thì «14:06 ngày 27/12») */ gio?: string;
  lyDo?: string; loiNhan?: string; truSao?: boolean; sao?: number; soSao?: number;
  /** đang hết sao và lần xin vay gần nhất Ba Mẹ chưa cho */ chuaChoVay?: boolean;
};

type Yc = { id: string; loai: string; trang_thai: string; ly_do: string; phut: number | null; created_at: Date; xu_ly_luc: Date | null; het_han: Date; loi_nhan: string | null;
  ly_do_tu_choi: string | null; phan_loai: string | null; pham_vi: string | null };
const COT = "id, loai, trang_thai, ly_do, phut, created_at, xu_ly_luc, het_han, loi_nhan, ly_do_tu_choi, phan_loai, pham_vi";
const vayMoiNhat = (con: string) => one<Yc>(`select ${COT} from requests where child_id = $1 and loai = 'vay_sao' and coalesce(muc_dich, 'choi') = 'choi' order by created_at desc limit 1`, [con]);
const vayDangCho = (con: string, now: Date) => one<Yc>(`select ${COT} from requests where child_id = $1 and loai = 'vay_sao' and coalesce(muc_dich, 'choi') = 'choi'
  and trang_thai = 'cho' and het_han > $2 order by created_at desc limit 1`, [con, now]);

async function trangThai(v: Ve, now: Date): Promise<TrangThaiTrang> {
  const trang = v.mien, con = v.child_id;
  const gio = (d: Date | string) => {
    const x = new Date(d), n = gioDiaPhuong(x, v.tz).ngay;
    return hhmmDiaPhuong(x, v.tz) + (n === gioDiaPhuong(now, v.tz).ngay ? "" : ` ngày ${n.slice(8)}/${n.slice(5, 7)}`);
  };
  // máy báo «mở» từ trước mà luật giờ lại chặn ⇒ lời báo đó cũ rồi: phải đợi máy báo lại mới có nút «Vào»
  const boMayMo = async () => { if (v.may_thay === "mo") await q(`update ve_trang_chan set may_thay = null where ve_bam = $1`, [v.ve_bam]); };
  // «Mở hết»: danh sách và số sao tạm không tính (may-con.ts › apMoHet) ⇒ không còn gì để xin, chỉ chờ máy báo đã mở
  if (cheDoCua((await one<{ m: string | null }>(`select che_do_chan as m from children where id = $1`, [con]))?.m) === "mo_het")
    return { trangThai: v.may_thay === "mo" ? "dong_y" : "dang_mo", trang, truSao: false };
  const loai = (await phanLoai(v.family_id, con, trang)).loai;
  if (loai === "chua_phan_loai") {
    await boMayMo();
    const r = await one<Yc>(`select ${COT} from requests where child_id = $1 and loai = 'mo_web' and gia_tri = $2 order by created_at desc limit 1`, [con, trang]);
    const kq = r && ketQuaYc(r, now);
    if (r && kq!.ketQua === "cho" && (r.trang_thai !== "cho" || new Date(r.het_han) > now)) return { trangThai: "dang_cho", trang, gio: gio(r.created_at), lyDo: r.ly_do || undefined };
    if (r && kq!.ketQua === "chua_them" && now.getTime() - new Date(r.xu_ly_luc ?? r.created_at).getTime() < GIU_TRA_LOI_NGAY * 86_400_000)
      return { trangThai: "chua_cho", trang, gio: gio(r.xu_ly_luc ?? r.created_at), loiNhan: kq!.loiNhan || r.ly_do_tu_choi || undefined };
    return { trangThai: "chua_xin", trang };
  }
  const truSao = loai === "giai_tri";
  const gan = (r: Yc) => now.getTime() - new Date(r.xu_ly_luc ?? r.created_at).getTime() < VAY_GAN_GIO * 3600_000;
  if (!truSao) return v.may_thay === "mo" ? { trangThai: "dong_y", trang, truSao } : { trangThai: "dang_mo", trang, truSao };
  // mở khẩn cấp / thêm giờ có hạn: trang trừ sao mở dù hết sao (web.ts › moGiaiTri). Trang chưa có trong danh sách thì vẫn bị chặn nên không xét ở trên
  if (v.may_thay === "mo" && await hanMoCuaMay({ id: v.device_id, platform: v.platform }, con, now)) return { trangThai: "dong_y", trang, truSao: false };
  const sao = (await trangThaiSao(con)).phutCon;
  // máy trừ sao tại chỗ, sổ máy chủ chỉ trừ khi nhận lịch sử (khoảng một phút một lần) ⇒ máy đã hết sao mà sổ còn dư vài sao thì tin máy, trừ khi có sao
  // cộng thêm SAU lúc máy chuyển sang hết sao: khi đó máy chỉ chưa kịp nhận số mới. Mốc là lúc CHUYỂN, không phải lần báo gần nhất (máy báo lại đều đặn).
  const mayHet = async () => v.may_thay === "het_sao" && !(await one(`select 1 as co from points where child_id = $1 and delta > 0 and created_at > $2 limit 1`, [con, v.may_doi_luc ?? v.tao_luc]));
  if (sao <= 0 || await mayHet()) {
    await boMayMo();
    const cho = await vayDangCho(con, now);
    if (cho) return { trangThai: "da_xin_vay", trang, truSao, sao: 0, soSao: cho.phut ?? VAY_SAO, gio: gio(cho.created_at) };
    const r = await vayMoiNhat(con), chua = !!r && gan(r) && (r.trang_thai === "tu_choi" || r.trang_thai === "bo_qua");
    return { trangThai: "het_sao", trang, truSao, sao: 0, ...(chua ? { chuaChoVay: true, loiNhan: r!.loi_nhan || r!.ly_do_tu_choi || undefined } : {}) };
  }
  if (v.may_thay === "gioi_han") return { trangThai: "gioi_han", trang, truSao };
  if (v.may_thay !== "mo") return { trangThai: "dang_mo", trang, truSao, sao };
  // vừa mở lại nhờ vay hay nhờ Ba Mẹ thêm trang: việc nào Ba Mẹ trả lời sau thì nói việc đó
  const vay = await vayMoiNhat(con);
  if (vay && gan(vay) && (vay.trang_thai === "dong_y" || vay.trang_thai === "da_thuc_thi")) {
    const them = await one<{ luc: Date | null }>(`select max(xu_ly_luc) as luc from requests where child_id = $1 and loai = 'mo_web' and gia_tri = $2 and trang_thai in ('dong_y', 'da_thuc_thi')`, [con, trang]);
    if (!them?.luc || new Date(them.luc) <= new Date(vay.xu_ly_luc ?? vay.created_at)) return { trangThai: "cho_vay", trang, truSao, sao, soSao: vay.phut ?? VAY_SAO };
  }
  return { trangThai: "dong_y", trang, truSao, sao };
}

/** POST /api/trang-chan {trang, ve, khoa, viec: xem | xin | vay, lyDo?} — vé là quyền duy nhất, không đọc token / cookie nào khác. Gửi xong trả luôn trạng thái mới. */
export async function xuLyTrangChan(b: { trang?: unknown; ve?: unknown; khoa?: unknown; viec?: unknown; lyDo?: unknown }, nguon: string, now = new Date()): Promise<TrangThaiTrang> {
  const viec = b.viec === "xin" || b.viec === "vay" || b.viec === "xem" ? b.viec : null;
  if (!viec) throw new LoiNghiepVu("viec_sai", "Trang này không làm được việc đó");
  const v = await docVe(b, viec !== "xem", nguon, now);
  const tt = await trangThai(v, now);
  // chỉ gửi khi đúng trạng thái: đang chờ / đã có trong danh sách / còn sao ⇒ trả trạng thái hiện tại, không tạo lời xin
  if (viec === "xin" && (tt.trangThai === "chua_xin" || tt.trangThai === "chua_cho"))
    await xinDuyet(v.child_id, v.device_id, { muc: v.mien, kieu: "web", lyDo: typeof b.lyDo === "string" ? b.lyDo : "" });
  else if (viec === "vay" && tt.trangThai === "het_sao") {
    // khoá theo lời xin vay gần nhất ⇒ hai lần gửi song song (hai tab, bấm đúp) chung một khoá, guiYeuCau trả về cùng một lời xin
    const truoc = await vayMoiNhat(v.child_id);
    await guiYeuCau(v.child_id, v.device_id, { loai: "vay_sao", soSao: VAY_SAO, mucDich: "choi", lyDo: "", khoa: `tc-${sha(`${v.child_id}:${truoc?.id ?? ""}`).slice(0, 40)}` }, now);
  } else return tt;
  return trangThai(v, new Date(Math.max(now.getTime(), Date.now())));
}

/** Cron hằng ngày: vé hết hạn quá một ngày + bộ đếm vé sai của khung đã qua. */
export async function donVeTrangChan(now = new Date()) {
  const moc = new Date(now.getTime() - 86_400_000);
  await q(`delete from pin_sai where khoa like 've\\_trang\\_sai:%' and cap_nhat < $1`, [moc]);
  return (await q(`delete from ve_trang_chan where het_han < $1 returning 1 as x`, [moc])).length;
}
