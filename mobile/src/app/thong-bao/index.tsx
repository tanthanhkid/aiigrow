// «Thông báo» (thiết kế chốt bm-hang-ngay/33 them-0xf9hrgn — bm-cai-dat/14 đã gộp vào đây): «Cần Ba Mẹ để ý · N» (việc mới phải làm: cảnh báo,
// con xin, con nộp bài — thẻ trắng vạch cam + «Xem ›/Trả lời ›/Duyệt ›») rồi «Để biết» (quà, người nhà, việc người lớn khác làm…).
// 15/11 (#266): nhóm «canh_bao_no» — dòng máy chủ «Bảo Anh đã nợ quá 1.000 sao (đang nợ 1.020)» hiện như thiết kế «Nợ quá 1.000 sao · Bảo Anh · đang nợ 1.020»
// (ô icon sao, «Xem ›» → /canh-bao/<id> màn them-5twxl6hf). Lời xin vay: «Xin vay 20 sao» (chữ của máy chủ).
// Mở màn là đánh dấu đã đọc (thẻ «mới» vẫn hiện tới lần mở sau). Bấm một thẻ ⇒ tới đúng chỗ xử lý (`den` của máy chủ). Nút «Cài đặt» ở đầu màn.
import { useEffect, useState, type ReactNode } from "react";
import { router } from "expo-router";
import { Pressable, View } from "react-native";
import { MEN, BONG, KHOI } from "@/lib/clay";
import { OLomIcon } from "@/lib/ui-viec";
import { bm } from "@/lib/api";
import { type MucCanDeY } from "@/lib/s3";
import { CanhGiua, ChoTai, Chu, Icon3D, M, Man, gioPhut, type TenIcon, useTai } from "@/lib/ui";
import { denThongBao } from "@/lib/chon-be";

type Nhom = "nhiem_vu" | "yeu_cau" | "xin_app" | "mo_tep" | "qua" | "thanh_tich" | "ba_me_khac" | "canh_bao" | "canh_bao_no" | "mat_mang" | "gia_dinh";
type ThongBao = {
  id: string; nhom: Nhom; muc: "thong_tin" | "chu_y" | "nghiem_trong";
  tieu: string; phu: string; luc: string; con: string | null; den: string; so: number; moi: boolean; day: boolean; imLang: boolean;
  /** #1037: máy của cảnh báo (nhóm mat_mang gom theo MÁY, không theo bé) */ may?: string | null;
};
type DsThongBao = { ds: ThongBao[]; chuaDoc: number; /** S3 06/11: mục «Cần Ba Mẹ để ý» do máy chủ gom + số chuông */ canDeY?: MucCanDeY[]; soChuong?: number; caiDat: { yenLang: { bat: boolean; tu: string; den: string }; tat: string[] } };

/** icon + nền ô icon (.ic · .ic.cam · .ic.vang) + chữ hành động của thẻ cần để ý */
const KIEU: Record<Nhom, { ic: TenIcon; nen?: string; lam?: string }> = {
  canh_bao: { ic: "canh_bao", nen: M.chonSoft, lam: "Xem ›" }, canh_bao_no: { ic: "canh_bao", nen: M.chonSoft, lam: "Xem ›" }, yeu_cau: { ic: "web", lam: "Trả lời ›" }, xin_app: { ic: "web", lam: "Trả lời ›" }, mo_tep: { ic: "may_tinh", lam: "Trả lời ›" }, mat_mang: { ic: "wifi", nen: M.chonSoft, lam: "Xem ›" }, nhiem_vu: { ic: "lau", nen: M.diemSoft, lam: "Duyệt ›" },
  qua: { ic: "qua", nen: M.diemSoft }, thanh_tich: { ic: "sao", nen: M.diemSoft }, ba_me_khac: { ic: "nguoi" }, gia_dinh: { ic: "nguoi" },
};
/** icon của mục «Cần Ba Mẹ để ý» theo loại (can-de-y.ts) */
// bàn them-0xf9hrgn@v15: cảnh báo / nợ quá 1.000 «canh_bao», con xin web «web» (xin vay «sao»), nộp bài «lau», máy chưa đặt mật mã «khoa»
const IC_CAN: Record<string, TenIcon> = { mat_mang: "wifi", quen_pin: "mo_khoa", canh_bao: "canh_bao", con_xin: "web", nop_bai: "lau", qua: "qua", app_moi: "luoi", chua_bao_ve: "khoa" };
/** lời xin vay («Xin vay 20 sao» của máy chủ) ⇒ ô icon sao */
const icXin = (tieu: string, ic: TenIcon): TenIcon => (/^Xin vay /.test(tieu) ? "sao" : ic);
/** Dòng «moi» mà «Cần Ba Mẹ để ý» của máy chủ ĐANG có mục cùng loại cho cùng Con (con xin / nộp bài / cảnh báo) ⇒ không lặp ở «Để biết».
 *  Dòng khác (con nhắn lại, lời xin Ba/Mẹ kia đã trả lời, cảnh báo đã đọc) vẫn ở «Để biết». */
const LOAI_GOM: Partial<Record<Nhom, string>> = { yeu_cau: "con_xin", xin_app: "con_xin", mo_tep: "con_xin", mat_mang: "mat_mang", nhiem_vu: "nop_bai", canh_bao: "canh_bao", canh_bao_no: "canh_bao" };
const daGom = (x: ThongBao, gom: MucCanDeY[]) => x.moi && ((!!LOAI_GOM[x.nhom] && gom.some((g) => g.loai === LOAI_GOM[x.nhom]
  && (x.nhom === "mat_mang" && x.may ? g.may === x.may : !x.con || g.con === x.con)))   // #1037: mục «mất mạng» theo từng máy (dòng cũ không có máy ⇒ theo bé)
  // #1035: tin «<Con> đổi «quà»» (nhóm qua, mở /diem-qua) trùng tiêu đề với một dòng «quà chờ trao» của Con đó khi máy chủ đang có dòng đó — nhóm qua còn có nạp quỹ / dùng phiếu (không gom)
  || (x.nhom === "qua" && !!x.con && x.den === "/diem-qua" && gom.some((g) => g.loai === "qua" && g.con === x.con && g.tieu === x.tieu)));
const canDeY = (x: ThongBao) => x.muc === "nghiem_trong" || (x.moi && (x.nhom === "canh_bao" || x.nhom === "canh_bao_no" || x.nhom === "yeu_cau" || x.nhom === "xin_app" || x.nhom === "mo_tep" || x.nhom === "mat_mang" || x.nhom === "nhiem_vu"));
/** «(Cảnh báo: )Bảo Anh đã nợ quá 1.000 sao (đang nợ 1.020)» ⇒ thiết kế: tiêu «Nợ quá 1.000 sao», phụ «Bảo Anh · đang nợ 1.020». Không khớp ⇒ null. */
export function chuNoQua(tieu: string): { tieu: string; phu: string } | null {
  const m = /^(?:Cảnh báo: )?(.+?) đã nợ quá ([\d.]+) sao \(đang nợ ([\d.]+)\)$/.exec(tieu.trim());
  return m ? { tieu: `Nợ quá ${m[2]} sao`, phu: `${m[1]} · đang nợ ${m[3]}` } : null;
}

/** #1066: tab «Cần trả lời» chia nhóm theo loại — việc con nộp · app & web con xin · con xin vay sao · con xin khác · quà · máy & cảnh báo (thứ tự hiện). */
type LoaiCan = "viec" | "app" | "sao" | "xin" | "qua" | "may";
const NHOM_CAN: [LoaiCan, string][] = [["viec", "Việc con nộp"], ["app", "App & web con xin"], ["sao", "Con xin vay sao"], ["xin", "Con xin khác"], ["qua", "Quà"], ["may", "Máy & cảnh báo"]];
// lời xin của máy chủ (con_xin) / nhóm yeu_cau (xin vay sao + lời xin khác — app / web tách sang xin_app, mo_tep) ⇒ «xin», loaiCan tách tiếp theo chữ
const LOAI_CAN_MC: Record<string, LoaiCan> = { nop_bai: "viec", con_xin: "xin", app_moi: "app", qua: "qua" };
const LOAI_CAN_NHOM: Partial<Record<Nhom, LoaiCan>> = { nhiem_vu: "viec", thanh_tich: "viec", yeu_cau: "xin", xin_app: "app", mo_tep: "app", qua: "qua" };
/** loại của một dòng cần trả lời. Lời xin: xin vay («Xin vay 20 sao», «Ken xin vay 15 sao») ⇒ «sao»; xin mở / dùng app, web, tệp ⇒ «app»; còn lại
 *  («Xin phép», «Xin thêm 15 phút», «Ken xin: đi chơi») ⇒ «xin». Dòng khác theo loại máy chủ / nhóm, không rõ ⇒ «máy & cảnh báo». */
const loaiCan = (tieu: string, l: LoaiCan | undefined): LoaiCan =>
  l !== "xin" ? l ?? "may" : /(^|\s)xin vay/i.test(tieu) ? "sao" : /(^|\s)xin (mở|dùng)(\s|$)/i.test(tieu) ? "app" : "xin";   // không dùng \b: «ở» không phải chữ với \b

const ngayCua = (s: string) => {
  const t = new Date(s), h = new Date();
  const hq = new Date(h.getFullYear(), h.getMonth(), h.getDate() - 1);
  if (t.toDateString() === h.toDateString()) return gioPhut(s);
  if (t.toDateString() === hq.toDateString()) return "Hôm qua";
  return `${String(t.getDate()).padStart(2, "0")}/${String(t.getMonth() + 1).padStart(2, "0")}`;
};

export default function DsThongBaoMan() {
  const { d, loi, matMang, tai } = useTai(() => bm.goi<DsThongBao>("thong-bao"));
  const [loc, setLoc] = useState<"tat" | "can">("tat");
  const chuaDoc = d?.chuaDoc ?? 0;
  useEffect(() => { if (chuaDoc) bm.goi("thong-bao/doc", {}).catch(() => {}); }, [chuaDoc]);
  // thiết kế .cai: nút tròn sáng 44 với bánh răng 3D
  const phai = (
    <Pressable onPress={() => router.push("/thong-bao/cai-dat")} accessibilityRole="button" accessibilityLabel="Cài đặt thông báo"
      style={[{ width: 44, height: 44, borderRadius: 22, backgroundColor: M.the, alignItems: "center", justifyContent: "center" }, KHOI.nho]}>
      <Icon3D ten="banhrang" co={24} />
    </Pressable>
  );
  if (!d) return <Man lui={{ chu: "" }} tieu="Thông báo" phai={phai}><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  if (!d.ds.length && !d.canDeY?.length) {
    return (
      <Man lui={{ chu: "" }} tieu="Thông báo" phai={phai}>
        <CanhGiua lv="ngu" tieu="Chưa có gì mới" loi="Khi con xin, nộp bài hay đổi quà, Grow báo Ba Mẹ ở đây." />
      </Man>
    );
  }
  // máy chủ mới gom «Cần Ba Mẹ để ý» (mất mạng, quên PIN, cảnh báo, con xin, nộp bài, máy chưa bảo vệ) ⇒ dùng nguyên; «Để biết» = các dòng còn lại
  const mayChu = d.canDeY;
  const can = mayChu ? [] : d.ds.filter(canDeY), biet = d.ds.filter((x) => !(mayChu ? daGom(x, mayChu) : canDeY(x)));
  type Dong = { id: string; deY: boolean; loai: LoaiCan; iso: string; luc: string; ic: TenIcon; tieu: string; phu?: string; lam?: string; bam: () => void };
  const dsDong: Dong[] = [
    ...(mayChu ?? []).map((x): Dong => {
      const no = x.loai === "canh_bao" ? chuNoQua(x.tieu) : null;
      return { id: x.id, deY: true, loai: loaiCan(x.tieu, LOAI_CAN_MC[x.loai]), iso: x.luc, luc: ngayCua(x.luc), ic: no ? "canh_bao" : icXin(x.tieu, IC_CAN[x.loai] ?? "chuong"), tieu: no?.tieu ?? x.tieu, phu: no?.phu ?? x.phu,
        lam: `${x.nut} ›`, bam: () => router.push(denThongBao(x.den, x.con) as never) };
    }),
    ...[...can.map((x) => [x, true] as const), ...biet.map((x) => [x, false] as const)].map(([x, deY]): Dong => {
      const kk = KIEU[x.nhom] ?? KIEU.canh_bao;
      const no = x.nhom === "canh_bao_no" || x.nhom === "canh_bao" ? chuNoQua(x.tieu) : null;
      return { id: x.id, deY, loai: loaiCan(x.tieu, LOAI_CAN_NHOM[x.nhom]), iso: x.luc, luc: ngayCua(x.luc), ic: no ? "canh_bao" : icXin(x.tieu, kk.ic), tieu: no?.tieu ?? x.tieu,
        phu: [no?.phu ?? x.phu, x.imLang ? "trong giờ yên lặng" : null].filter(Boolean).join(" · "), lam: deY ? kk.lam ?? "Xem ›" : undefined, bam: () => router.push(denThongBao(x.den, x.con) as never) };
    }),
  ].sort((p, q) => (Date.parse(q.iso) || 0) - (Date.parse(p.iso) || 0));
  const soCan = dsDong.filter((x) => x.deY).length;
  const hien = loc === "can" ? dsDong.filter((x) => x.deY) : dsDong;
  const homNay = hien.filter((x) => new Date(x.iso).toDateString() === new Date().toDateString());
  const truocDo = hien.filter((x) => !homNay.includes(x));
  // Bàn them-0xf9hrgn: hộp thư — lọc «Tất cả · Cần trả lời (N)», nhóm «Hôm nay» / «Trước đó», chấm vàng = chưa đọc / cần trả lời.
  // #1066: «Cần trả lời» chia nhóm theo loại (NHOM_CAN), mỗi nhóm mới nhất trước — không lẫn việc, app, quà
  const nhom = (chu: string, ds: Dong[]) => ds.length ? (
    <View key={chu} style={{ gap: 8 }}>
      <Chu kieu="rat" co={13.5} mau={M.chu3} style={{ marginHorizontal: 8, marginTop: 6 }}>{chu}</Chu>
      <NhomTb>{ds.map((x, k) => <DongTb key={x.id} k={k} deY={x.deY} luc={x.luc} ic={x.ic} tieu={x.tieu} phu={x.phu} lam={x.lam} bam={x.bam} />)}</NhomTb>
    </View>
  ) : null;
  return (
    <Man lui={{ chu: "" }} tieu="Thông báo" phai={phai} tai={tai} vongTai>
      <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="tablist">
        {([["tat", "Tất cả"], ["can", "Cần trả lời"]] as const).map(([v, chu]) => {
          const on = loc === v;
          return (
            <Pressable key={v} onPress={() => setLoc(v)} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={[{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, flexDirection: "row", alignItems: "center", gap: 8 },
                on ? { backgroundColor: M.chinh, boxShadow: BONG.ngoc } : { backgroundColor: M.the, ...KHOI.nho }]}>
              <Chu kieu="rat" co={14.5} mau={on ? M.diem : M.chu}>{chu}</Chu>
              {v === "can" && soCan ? <View style={{ minWidth: 22, height: 22, borderRadius: 11, paddingHorizontal: 6, backgroundColor: M.chinh, alignItems: "center", justifyContent: "center" }}>
                <Chu kieu="rat" co={12} mau={on ? M.diem : "#FFFBF5"} so>{String(soCan)}</Chu></View> : null}
            </Pressable>
          );
        })}
      </View>
      {loc === "can" ? NHOM_CAN.map(([l, chu]) => nhom(chu, hien.filter((x) => x.loai === l)))
        : <>{nhom("Hôm nay", homNay)}{nhom("Trước đó", truocDo)}</>}
      {!hien.length ? <Chu kieu="dam" co={14} mau={M.chu3} style={{ marginHorizontal: 8 }}>{loc === "can" ? "Không có thông báo nào cần trả lời." : "Chưa có thông báo nào."}</Chu> : null}
    </Man>
  );
}

/** Thẻ nhóm (thiết kế .de-y đào / .ds sáng): các dòng cách nhau bằng vạch mảnh. */
function NhomTb({ children }: { children: ReactNode }) {
  return <View style={[{ paddingVertical: 4, paddingHorizontal: 16, borderRadius: 28, backgroundColor: M.the }, KHOI.the]}>{children}</View>;
}

/** Một dòng thông báo (.lg): giờ (cột 40) · ô icon lõm · tiêu đề + dòng phụ · hành động («Trả lời» viên than chì, còn lại chữ «Xem ›»). */
function DongTb({ k, deY, luc, ic, tieu, phu, lam, bam }: { k: number; deY?: boolean; luc: string; ic: TenIcon; tieu: string; phu?: string; lam?: string; bam: () => void }) {
  // «Trả lời» viên than chì chỉ ở «Cần Ba Mẹ để ý»; «Để biết» chỉ để biết — không chữ hành động (Trả lời / Duyệt), chạm dòng vẫn mở chi tiết
  const traLoi = !!deY && !!lam && /^Trả lời/.test(lam);
  return (
    <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={[tieu, phu, luc].filter(Boolean).join(", ")}
      style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 64, paddingVertical: 8, borderTopWidth: k ? 1.5 : 0, borderTopColor: M.vien }}>
      <OLomIcon ic={ic} nen={deY ? M.chonSoft : M.xamSoft} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Chu kieu="rat" co={15} dong={2}>{tieu}</Chu>
        {phu ? <Chu kieu="dam" co={12.5} mau={M.chu3} dong={1}>{phu}</Chu> : null}
      </View>
      <View style={{ alignItems: "flex-end", gap: 4 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
          {deY ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: M.dauSach }} accessibilityLabel="Chưa xử lý" /> : null}
          <Chu kieu="rat" co={13} mau={M.chu3} so dong={1}>{luc}</Chu>
        </View>
        {lam ? traLoi ? (
          <View style={{ height: 36, paddingHorizontal: 11, borderRadius: 18, backgroundColor: M.diem, backgroundImage: MEN.vang, justifyContent: "center", boxShadow: BONG.vang }}>
            <Chu kieu="rat" co={13} mau={M.chu}>{lam.replace(/ ›$/, "")}</Chu>
          </View>
        ) : <Chu kieu="rat" co={13.5} mau={M.chinhInk}>{lam}</Chu> : null}
      </View>
    </Pressable>
  );
}
