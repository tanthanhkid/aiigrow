// #1359: máy Con thoát khỏi vòng quản lý ⇒ ĐẨY thông báo ngay về điện thoại Ba Mẹ (trước chỉ có dòng «Lệch chuẩn tuân thủ» / cảnh báo trong app).
// Ba tình huống, mọi nền tảng (iPhone/iPad, Android, Windows, Mac):
//   · app_tat — nhịp báo AiiGrow bị tắt một phần: iOS thu hồi quyền Thời gian sử dụng, Android tắt quyền quản lý / Trợ năng, Windows dừng dịch vụ…
//     Đẩy khi vấn đề MỚI xuất hiện (nhịp trước không có), tối đa SO_LAN_NGAY lần / máy / ngày (Con bật tắt liên tục không thành bão thông báo).
//   · ngoai_vong — máy im quá ngưỡng (app bị xoá / máy tắt hẳn AiiGrow / rời mạng): đẩy đúng lúc cảnh báo may_ngoai_vong được ghi (một lần mỗi lần mất nhịp).
//     Cron /api/cron/mat-nhip quét định kỳ ⇒ máy bị xoá app vẫn được phát hiện khi không ai mở app.
// Ai nhận: mọi người lớn còn trong nhà (vai <> 'roi'). Công tắc «Máy mất mạng» (nhóm mat_mang) tắt ⇒ không đẩy ngoai_vong; app_tat là cảnh báo nghiêm trọng
// (nhóm canh_bao) — luôn đẩy, cùng luật thong-bao.ts › quyetDinhDay. Bấm thông báo ⇒ mở trang máy (/may/<id>). Gửi lỗi không làm hỏng nhịp.
import { q } from "./db.ts";
import { guiPushChoBaMe, type TinPush } from "./push.ts";

export const SO_LAN_NGAY = 3;

type MayBao = { id: string; name: string; platform: string; family_id: string };

/** Tên dễ hiểu của thành phần agent báo tắt (`thanhPhan` trong nhịp). Thuần. */
function tenThanhPhan(k: string, nen: string): string {
  switch (k) {
    case "quyenQuanLy": return nen === "ios" ? "quyền Thời gian sử dụng" : nen === "android" ? "quyền quản lý thiết bị" : "quyền quản lý";
    case "monitor": return "phần theo dõi thời gian";
    case "troNang": return "quyền Trợ năng";
    case "usageStats": return "quyền Truy cập dữ liệu sử dụng";
    case "dichVu": return "dịch vụ AiiGrow";
    case "khay": return "biểu tượng AiiGrow";
    default: return k;
  }
}

const thoiGian = (phut: number | null) =>
  phut === null ? "lâu" : phut < 120 ? `${phut} phút` : phut < 48 * 60 ? `${Math.round(phut / 60)} giờ` : `${Math.round(phut / 1440)} ngày`;

/** Nội dung thông báo đẩy. Thuần, test được. */
export function tinMatQuanLy(may: Pick<MayBao, "id" | "name" | "platform">, v: { loai: "app_tat"; tat: string[] } | { loai: "ngoai_vong"; phut: number | null }): TinPush {
  const data = { den: `/may/${may.id}`, loai: "mat_quan_ly" };
  if (v.loai === "app_tat") {
    const ds = [...new Set(v.tat.map((k) => tenThanhPhan(k, may.platform)))];
    return { title: `${may.name} vừa tắt AiiGrow`, data,
      body: `Con có thể đang dùng máy không giới hạn${ds.length ? ` — đã tắt ${ds.join(", ")}` : ""}. Bấm để mở trang máy.` };
  }
  return { title: `${may.name} không còn báo về AiiGrow`, data,
    body: `${thoiGian(v.phut)} không có tín hiệu — AiiGrow có thể đã bị xoá hoặc tắt, con có thể đang dùng máy không giới hạn. Bấm để mở trang máy.` };
}

/** Người nhận: người lớn còn trong nhà; `nhom` bị tắt trong cài đặt thông báo ⇒ bỏ (chỉ áp cho mat_mang — canh_bao nghiêm trọng không tắt được). */
async function nguoiNhan(fam: string, nhom: "canh_bao" | "mat_mang") {
  const ds = await q<{ id: string; tat: unknown }>(
    `select p.id, t.tat from parents p left join ba_me_tb t on t.parent_id = p.id where p.family_id = $1 and p.vai <> 'roi'`, [fam]);
  return ds.filter((x) => nhom !== "mat_mang" || !(Array.isArray(x.tat) && x.tat.includes("mat_mang"))).map((x) => x.id);
}

/** Đẩy cho mọi Ba Mẹ của nhà. → số máy Ba Mẹ nhận được. Không ném lỗi. */
async function day(fam: string, nhom: "canh_bao" | "mat_mang", tin: TinPush) {
  try {
    const ids = await nguoiNhan(fam, nhom);
    return (await Promise.all(ids.map((id) => guiPushChoBaMe(id, tin)))).reduce((s, n) => s + n, 0);
  } catch (e) {
    console.error("bao mat quan ly loi:", e instanceof Error ? e.message : e);
    return 0;
  }
}

/** Nhịp vừa báo AiiGrow bị tắt (vấn đề MỚI so với nhịp trước). `ngay` = ngày theo giờ gia đình (khoá trần SO_LAN_NGAY lần / máy / ngày). */
/** Đếm lượt đẩy `loai` của máy trong ngày (bền qua restart, nguyên tử khi nhiều tiến trình). → true nếu đã vượt trần SO_LAN_NGAY. */
async function vuotTran(loai: string, mayId: string, ngay: string) {
  const khoa = `${loai}:${mayId}:${ngay}`;
  await q(`delete from pin_sai where khoa like $1 and khoa <> $2`, [`${loai}:${mayId}:%`, khoa]);   // bộ đếm ngày cũ của máy này
  const r = await q<{ so_lan: number }>(`insert into pin_sai(khoa, so_lan, cap_nhat) values ($1, 1, now())
    on conflict (khoa) do update set so_lan = pin_sai.so_lan + 1, cap_nhat = now() returning so_lan`, [khoa]);
  return (r[0]?.so_lan ?? 1) > SO_LAN_NGAY;
}

export async function baoAppTat(may: MayBao, tat: string[], ngay: string) {
  if (await vuotTran("bao_mat_ql", may.id, ngay)) return 0;
  return day(may.family_id, "canh_bao", tinMatQuanLy(may, { loai: "app_tat", tat }));
}

/** Máy vừa bị đánh dấu «ngoài vòng» (cảnh báo may_ngoai_vong mới ghi — một lần mỗi lần mất nhịp); máy chập chờn mạng cũng tối đa SO_LAN_NGAY lần / ngày. */
export async function baoNgoaiVong(may: MayBao, phut: number | null, ngay: string) {
  if (await vuotTran("bao_nv", may.id, ngay)) return 0;
  return day(may.family_id, "mat_mang", tinMatQuanLy(may, { loai: "ngoai_vong", phut }));
}
