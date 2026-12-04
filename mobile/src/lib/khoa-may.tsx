// Bảng «Khoá máy ngay» (trang chủ + Giờ dùng máy): chọn khoá bao lâu — 15 phút / 1 giờ / tới sáng mai / tới khi Ba Mẹ mở.
// Server lưu hạn (`khoa_den`) và tự hết khi qua giờ đó (server/lib/cau-hinh.ts › khoaGoc); máy Con nhận ở lần đồng bộ kế.
// `khoaNgay` của API = khoá gốc (vẫn true lúc đang mở tạm) — máy có đang mở hay không thì xem thêm `moTamDen`.
import { useState } from "react";
import { View } from "react-native";
import { bm } from "@/lib/api";
import { thanKhoaMay, type KhoaMayTt } from "@/lib/noi-1411";
import { BangTruot, BaoLoi, BieuTron, Chu, M, Nut, OChon, gioPhut, useLam } from "@/lib/ui";

type Han = "15" | "60" | "sang" | "mo";
export function denCua(han: Han, now = new Date()): Date | null {
  return han === "15" ? new Date(now.getTime() + 15 * 60_000) : han === "60" ? new Date(now.getTime() + 3600_000) : null;   // «sang» do máy chủ tính theo múi giờ gia đình
}

/** #738: Con chưa có máy nào ⇒ lệnh khoá chưa tới máy nào — báo rõ (máy chủ trả `soMay`; máy chủ cũ không có ⇒ không nói gì). */
export const cauChuaCoMay = (soMay: number | undefined, ten: string) => (soMay === 0 ? ` · ${ten} chưa ghép máy nào nên chưa có máy bị khoá` : "");

/** #967: máy chủ trả `choMang` = tên máy đang mất mạng (lệnh chưa tới). Mọi máy đều mất mạng ⇒ «Đã gửi — <máy> sẽ nhận khi có mạng» thay câu «Đã …»;
 *  chỉ một phần ⇒ câu cũ kèm «· <máy> sẽ nhận khi có mạng». Máy chủ cũ không trả ⇒ câu cũ. */
export function cauDaGui(chu: string, choMang: string[] | undefined, soMay?: number) {
  if (!choMang?.length) return chu;
  const ten = choMang.join(", ");
  return soMay !== undefined && choMang.length < soMay ? `${chu} · ${ten} sẽ nhận khi có mạng` : `Đã gửi — ${ten} sẽ nhận khi có mạng`;
}

/** Khoá còn hiệu lực theo hạn: không hạn = tới khi mở; hạn đã qua = hết khoá. */
export const conHan = (den: string | null | undefined, now = new Date()) => !den || Date.parse(den) > now.getTime();

/** Đang mở tạm (Ba Mẹ duyệt thêm giờ lúc khoá), chữ thường để ghép sau tên: «mở tạm tới 10:41, rồi khoá lại»; mở tới đúng hạn khoá ⇒ không khoá lại.
 *  null = không mở tạm. */
export function cauMoTam(moTamDen: string | null | undefined, khoaDen?: string | null, now = new Date()) {
  if (!moTamDen || !(Date.parse(moTamDen) > now.getTime())) return null;
  return khoaDen && Date.parse(khoaDen) <= Date.parse(moTamDen) ? `đã mở — khoá hết lúc ${gioPhut(khoaDen)}` : `mở tạm tới ${gioPhut(moTamDen)}, rồi khoá lại`;
}

/** Gọi API khoá (có hạn hoặc không) / mở lại. «sang» để máy chủ tính 6:30 theo múi giờ gia đình (Ba Mẹ ở nước ngoài vẫn đúng giờ Con).
 *  `hoanTac`: Hoàn tác «Mở lại máy» — máy chủ bật lại đúng khoá đang lưu (hạn + mốc mở tạm), không dựa dữ liệu màn (Ba Mẹ khác có thể vừa đổi). */
export async function datKhoa(con: string, khoa: boolean, den: Date | "sang" | null, hoanTac = false) {
  return bm.goi<{ ok: boolean; soMay?: number; choMang?: string[] }>(`con/${con}/khoa`, { ...thanKhoaMay(khoa, den), ...(khoa && hoanTac ? { hoanTac } : {}) });
}

/** «Mở lại máy» (trang chủ + Giờ dùng máy). Hoàn tác = máy chủ bật lại khoá đang lưu (hạn đã qua thì tự hết); lỗi thì báo. */
export async function moLaiMay(con: string, ten: string, bao: (chu: string, hoan?: () => void) => void, tai: () => unknown) {
  const kq = await datKhoa(con, false, null);
  bao(cauDaGui(`Đã mở lại máy của ${ten}`, kq?.choMang, kq?.soMay), () => {
    datKhoa(con, true, null, true).then(() => tai(), () => { bao(`Chưa khoá lại được máy của ${ten} — bấm «Khoá máy ngay»`); tai(); });
  });
}

export function BangKhoa({ mo, dong, con, ten, xong }: {
  mo: boolean; dong: () => void; con: string; ten: string;
  /** sau khi khoá xong: chữ báo + hàm hoàn tác (mở lại) */
  xong: (chu: string, hoan: () => Promise<void>) => void;
}) {
  const [han, setHan] = useState<Han>("60");
  const { lam, loi, dangChay } = useLam();
  const now = new Date();
  const lua: { gia: Han; tieu: string; phu?: string; ic: "dongho" | "trang_ngu" | "khoa" }[] = [
    { gia: "15", tieu: "15 phút", phu: `tới ${gioPhut(denCua("15", now))}`, ic: "dongho" },
    { gia: "60", tieu: "1 giờ", phu: `tới ${gioPhut(denCua("60", now))}`, ic: "dongho" },
    { gia: "sang", tieu: "Tới sáng mai", phu: "mở lúc 6:30", ic: "trang_ngu" },
    { gia: "mo", tieu: "Cho tới khi tôi mở", ic: "khoa" },
  ];
  return (
    <BangTruot mo={mo} dong={dong} tieu={`Khoá máy của ${ten}`}>
      <Chu co={14} mau={M.chu2}>Máy khoá ở lần đồng bộ kế (thường dưới 2 phút). Con vẫn xem được nhiệm vụ và xin mở.</Chu>
      <View style={{ gap: 8 }}>
        {lua.map((x) => (
          <OChon key={x.gia} chon={han === x.gia} bam={() => setHan(x.gia)} trai={<BieuTron ic={x.ic} mau={x.gia === "mo" ? "do" : "xanh"} />} tieu={x.tieu} phu={x.phu} />
        ))}
      </View>
      <BaoLoi loi={loi} />
      <Nut chu="Khoá ngay" ic="khoa" loai="huy" rong dangChay={dangChay} bam={() => lam(async () => {
        const den = han === "sang" ? "sang" : denCua(han);
        const kq = await datKhoa(con, true, den);
        dong();
        xong(cauDaGui(`Đã khoá máy của ${ten}${den === "sang" ? " tới 6:30 sáng" : den ? ` tới ${gioPhut(den)}` : ""}${cauChuaCoMay(kq?.soMay, ten)}`, kq?.choMang, kq?.soMay), async () => { await datKhoa(con, false, null); });
      })} />
    </BangTruot>
  );
}

/** Khoá / mở RIÊNG một máy (PR #253 `POST may/:id/khoa {khoa, den?}`) — không đụng hồ sơ Con; «sang» = 6:30 theo múi giờ gia đình. */
export async function datKhoaMay(may: string, khoa: boolean, den: Date | "sang" | null = null) {
  return bm.goi<KhoaMayTt>(`may/${may}/khoa`, thanKhoaMay(khoa, den));
}
