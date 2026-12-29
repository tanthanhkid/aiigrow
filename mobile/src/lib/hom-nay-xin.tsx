// Lời xin của Con (thiết kế chốt 15/11 — bm-con-xin/01 them-a4nqjrmp, bm2-trang-chu, them-0kwhgpq6): MỘT chỗ cho tiêu đề, xử lý một chạm và thẻ lời xin
// dùng ở Hôm nay, «<Con> đang xin» (/yeu-cau?con=) và Chờ duyệt.
//  • vay_sao (và them_gio / ngoai_le / ngoai_gio của máy cũ — máy chủ nhận như xin vay, #263/#265) — «Xin Ba Mẹ cho vay 20 sao»: «Cho vay 20 sao» =
//    yeu-cau/:id/dong-y {soSao} ⇒ khoản vay (grantId) để Hoàn tác 60 giây (vay/:id/hoan-tac). Không còn «ngoại lệ», «thêm giờ».
//  • Máy đang khoá (them-0kwhgpq6): lời xin chơi hiện «Xin mở khoá máy · chơi vẫn trừ sao» — «Mở khoá» = mở khoá máy (không cho vay; máy chủ chưa có
//    loại lời xin «mở khoá» riêng nên lời xin được đóng bằng tu-choi kèm lý do «Ba Mẹ đã mở khoá máy»).
//  • mo_web / cai_app — app / web chưa có trong danh sách (#262, #258 — PR #279): «Trừ sao» / «Không trừ sao» = yeu-cau/:id/dong-y {nhom} (thêm lâu dài
//    vào danh sách) · «Bỏ qua» = yeu-cau/:id/bo-qua ⇒ màn «Đã bỏ qua» (/yeu-cau-web/bo-qua, Hoàn tác 60 giây).
//  • mo_tep (#1018) — tệp HTML trên máy: «Xin mở tệp gemini-code-1.html»; thẻ chỉ có «Không cho» (= bo-qua, Hoàn tác 60 giây) | «Xem tệp» ⇒ màn
//    /yeu-cau-web/:id (tên tệp + đường dẫn đầy đủ, «Cho mở tệp này» = yeu-cau/:id/dong-y) — Ba Mẹ luôn thấy đường dẫn trước khi cho.
//  • Không cho = yeu-cau/:id/tu-choi {lyDo: «Ba Mẹ chưa cho lúc này»}.
// Sau khi xử lý ⇒ màn kết quả /yeu-cau/xong (params: kieu, ten, phut, muc, may, grant, con, no, sao, noTruoc, canh).
import { router } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { BONG } from "./clay";
import { bm, laXinVay, tenYc, type MayCon } from "./api";
import { boQuaXin, cauKyBoi, coOCaiApp, hoanTacXin, tenTep, themTuXin } from "./app-web";
import type { YeuCauMoi } from "./hang-ngay";
import { cauNo, saoTu, soVN, VienSao, type KqVay, type SaoCon } from "./so-sao";
import { Chu, gioPhut, HaiNut, IconNet, M, Nut, type TenIcon } from "./ui";
import { OLomIcon } from "./ui-viec";
import { icCuaApp } from "./ui-bm3";

export const LY_DO_KHONG = "Ba Mẹ chưa cho lúc này";
export const LY_DO_MO_KHOA = "Ba Mẹ đã mở khoá máy · chơi vẫn trừ sao";
/** Lời xin vay sao (vay_sao + loại cũ them_gio / ngoai_le / ngoai_gio). */
export const laVay = (y: Pick<YeuCauMoi, "loai">) => laXinVay(y);
export const laAppWeb = (y: Pick<YeuCauMoi, "loai">) => y.loai === "mo_web" || y.loai === "cai_app";
/** #1018: lời xin mở một tệp HTML trên máy. */
export const laTep = (y: Pick<YeuCauMoi, "loai">) => (y.loai as string) === "mo_tep";
/** Tên tệp của lời xin tệp (máy chủ gửi ten_app; thiếu thì khúc cuối đường dẫn). */
export const tenTepXin = (y: Pick<YeuCauMoi, "gia_tri" | "ten_app">) => y.ten_app || tenTep(y.gia_tri);

/** Tiêu đề lời xin như thiết kế: «Xin Ba Mẹ cho vay 20 sao», «Xin thêm YouTube», «Xin thêm app CapCut». */
export function tieuXin(y: Pick<YeuCauMoi, "loai" | "phut" | "gia_tri" | "pham_vi" | "ten_app"> & { muc_dich?: string | null }) {
  if (laVay(y)) return `Xin Ba Mẹ cho vay ${soVN(y.phut ?? 15)} sao${y.muc_dich === "qua" ? " để đổi quà" : ""}`;
  if (y.loai === "cai_app") return `Xin thêm ${tenYc(y) ?? "app mới"}`;
  if (y.loai === "mo_web") return y.gia_tri ? `Xin mở trang ${y.gia_tri}` : "Xin mở trang web";   // #422: lời xin web ghi rõ là trang
  if (laTep(y)) return `Xin mở tệp ${tenTepXin(y)}`;
  return y.gia_tri ?? "Xin Ba Mẹ";
}

/** Tên máy con gửi lời xin (requests.device_id) — null khi không rõ. */
export const tenMayXin = (y: YeuCauMoi, may: Pick<MayCon, "id" | "ten">[] | undefined) => {
  const id = (y as YeuCauMoi & { device_id?: string | null }).device_id;
  return (id && may?.find((m) => m.id === id)?.ten) || null;
};

export type KetQua = {
  kieu: "vay" | "mo" | "khong" | "mo_khoa" | "bo_qua" | "tep"; ten: string; con: string; phut?: number; muc?: string; may?: string | null; grant?: string;
  /** «Bỏ qua» (app / web): hoàn tác trong 60 giây — POST yeu-cau/:id/hoan-tac */ hoan?: () => Promise<unknown>;
  /** «mo»: định danh máy chủ trả (dong-y › muc) — tìm đúng hàng trong danh sách khi đổi nhóm / hoàn tác */ ma?: string;
  /** cho vay: trạng thái sao sau vay + nợ trước + câu cảnh báo nợ > 1.000 */ sau?: SaoCon; noTruoc?: number; canh?: string | null;
};
/** Mở màn kết quả. */
export const denXong = (k: KetQua) => router.push({ pathname: "/yeu-cau/xong", params: {
  kieu: k.kieu, ten: k.ten, con: k.con, ...(k.phut ? { phut: String(k.phut) } : {}), ...(k.muc ? { muc: k.muc } : {}), ...(k.may ? { may: k.may } : {}),
  ...(k.grant ? { grant: k.grant } : {}), ...(k.ma ? { ma: k.ma } : {}), ...(k.sau ? { no: String(k.sau.no), sao: String(k.sau.sao) } : {}),
  ...(k.noTruoc !== undefined ? { noTruoc: String(k.noTruoc) } : {}), ...(k.canh ? { canh: k.canh } : {}) } } as never);

/** «Cho vay N sao» một chạm đúng số sao con xin (hoặc `soSao`). `truoc` = sao của con trước khi vay (để ghi «Nợ cũ 20 + vay 20 sao»). */
export async function choXin(y: YeuCauMoi, may: string | null, soSao = y.phut ?? 15, truoc?: SaoCon | null): Promise<KetQua> {
  const r = await bm.goi<{ grantId?: string; vay?: KqVay }>(`yeu-cau/${y.id}/dong-y`, { soSao });
  return { kieu: "vay", ten: y.ten_con, con: y.child_id, phut: soSao, may, grant: r.grantId ?? r.vay?.id, sau: r.vay ? saoTu(r.vay) : undefined,
    noTruoc: truoc?.no, canh: r.vay?.canhBaoNo?.cau ?? null };
}
/** App / web chưa có trong danh sách: thêm vào nhóm «Trừ sao» (trừ sao) hoặc «Không trừ sao». */
export async function choAppWeb(y: YeuCauMoi, may: string | null, tinhPhut: boolean, choCaiApp?: boolean): Promise<KetQua> {
  const r = await themTuXin(y.id, tinhPhut ? "tinh_phut" : "khong_tinh_phut", undefined, choCaiApp);
  return { kieu: "mo", ten: y.ten_con, con: y.child_id, muc: tenYc(y) ?? "", ma: r?.muc, may, phut: tinhPhut ? 1 : undefined };
}
/** #1018 «Cho mở tệp này»: máy chủ ghi đúng tệp (đường dẫn + băm) ⇒ màn kết quả «Đã cho mở tệp …». */
export async function choTep(y: YeuCauMoi, may: string | null): Promise<KetQua> {
  await bm.goi(`yeu-cau/${y.id}/dong-y`, {});
  return { kieu: "tep", ten: y.ten_con, con: y.child_id, muc: tenTepXin(y), ma: y.id, may };
}
/** «Bỏ qua» lời xin app / web: không ghi gì, Con xin lại được. Không có `sau` ⇒ màn «Đã bỏ qua» có Hoàn tác (60 giây, đếm theo đồng hồ máy);
 *  có `sau` (Chờ duyệt) ⇒ trả kết quả kèm `hoan` để màn đó báo toast + tải lại tại chỗ. */
export async function boQuaAppWeb(y: YeuCauMoi, may: string | null, sau?: (k: KetQua) => void) {
  await boQuaXin(y.id);
  if (sau) { sau({ kieu: "bo_qua", ten: y.ten_con, con: y.child_id, muc: tenYc(y) ?? "lời xin", may, hoan: () => hoanTacXin(y.id) }); return; }
  router.push({ pathname: "/yeu-cau-web/bo-qua", params: { id: y.id, ten: tenYc(y) ?? "lời xin", con: y.ten_con, ...(may ? { may } : {}) } });
}
export async function khongChoXin(y: YeuCauMoi, may: string | null, lyDo = LY_DO_KHONG): Promise<KetQua> {
  const ly = lyDo.trim().slice(0, 120) || LY_DO_KHONG;
  await bm.goi(`yeu-cau/${y.id}/tu-choi`, { lyDo: ly });
  return { kieu: "khong", ten: y.ten_con, con: y.child_id, may, muc: ly };
}

/** #1506 — lời xin trang web từ máy Windows: tick «Cho cài app từ trang này» ⇒ con tải và cài một app từ trang, không phải xin nữa. Mặc định tắt: chỉ xem trang. */
export function OChoCaiApp({ bat, doi, tat }: { bat: boolean; doi: (b: boolean) => void; tat?: boolean }) {
  return (
    <Pressable onPress={() => doi(!bat)} disabled={tat} accessibilityRole="checkbox" accessibilityState={{ checked: bat }} aria-checked={bat} accessibilityLabel="Cho cài app từ trang này"
      style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 48, paddingVertical: 4 }}>
      <View style={{ width: 24, height: 24, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: bat ? M.chinh : M.xamSoft, boxShadow: bat ? undefined : BONG.lom }}>
        {bat ? <IconNet ten="tick" co={14} mau={M.diem} /> : null}
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Chu kieu="rat" co={14.5}>Cho cài app từ trang này</Chu>
        <Chu kieu="dam" co={12.5} mau={M.chu3}>Con tải và cài một app, không phải xin lại</Chu>
      </View>
    </Pressable>
  );
}

/** Thẻ một lời xin: tiêu đề · «19:20 · con đang chờ trên Laptop» · lời con · hàng nút. `lam` bọc thao tác (useLam của màn).
 *  `sau` (mặc định: mở màn kết quả) — Chờ duyệt dùng toast «Hoàn tác» tại chỗ. `truc`: app / web trả lời ngay 3 nút (Chờ duyệt, «đang xin»).
 *  `sao`: sao của con (lời xin vay hiện «−20 sao · Đang nợ Ba Mẹ 20 sao»). `moKhoa`: máy của con đang khoá ⇒ lời xin chơi = «Xin mở khoá máy».
 *  `oIcon` (Trang chủ — bàn bm2-trang-chu@v35 / them-0kwhgpq6@v9 .de-y .dong): ô icon đào bên trái, tiêu đề + dòng phụ mỗi thứ một dòng.
 *  `dangXin` («<Con> đang xin phép» — bàn them-a4nqjrmp@v13 .the): ô icon · tiêu đề · «Laptop · con đang chờ» · giờ bên phải; lời con / `phu` trong ô lõm;
 *  app / web: «Trừ sao» nút lớn 2 dòng («Trừ sao của con · 1 sao = 1 phút» — #264) · «Không trừ sao» ngọc nhạt | «Bỏ qua». */
export function TheXin({ y, may, lam, dang, phu, bo, sau = denXong, truc, sao, moKhoa, oIcon, dangXin }: {
  y: YeuCauMoi; may: string | null; lam: (fn: () => Promise<unknown>) => void; dang?: boolean; phu?: string; bo?: boolean; sau?: (k: KetQua) => void; truc?: boolean;
  sao?: SaoCon | null; moKhoa?: () => Promise<void>; oIcon?: boolean; dangXin?: boolean;
}) {
  const [caiApp, setCaiApp] = useState(false);
  const coCai = coOCaiApp(y) && !!(truc || oIcon);
  const xong = (fn: () => Promise<KetQua>) => lam(async () => sau(await fn()));
  const vay = laVay(y), mayNgan = may ? may.replace(/ của .*$/, "") : null;
  const xinMoKhoa = vay && !!moKhoa && (y as YeuCauMoi & { muc_dich?: string | null }).muc_dich !== "qua";
  // Trang chủ (bàn bm2-trang-chu@v35): lời xin app / web «Xin mở YouTube»
  const tieu = xinMoKhoa ? "Xin mở khoá máy" : oIcon && y.loai === "cai_app" && y.gia_tri ? `Xin mở ${tenYc(y)}` : tieuXin(y as YeuCauMoi & { muc_dich?: string | null });
  const dong2 = xinMoKhoa ? `${gioPhut(y.created_at)} · chơi vẫn trừ sao`
    : laAppWeb(y) ? `${gioPhut(y.created_at)} · chưa có trong danh sách${mayNgan ? ` · ${mayNgan}` : ""}`
    : laTep(y) ? `${gioPhut(y.created_at)} · tệp trên máy${mayNgan ? ` · ${mayNgan}` : ""}`
      : `${gioPhut(y.created_at)} · ${vay && sao?.hetSao ? "hết sao, muốn chơi tiếp" : "con đang chờ"}${mayNgan ? ` · ${mayNgan}` : ""}`;
  const kyBoi = cauKyBoi(y.loai, y.ky_boi);
  const no = vay && sao && !xinMoKhoa ? cauNo(sao) : null;
  // icon theo bàn: xin mở khoá máy «sach», app / web «web», xin vay «dongho» (them-1mnk3mjz)
  const ic: TenIcon = xinMoKhoa || laTep(y) ? "sach" : y.loai === "mo_web" ? "web" : y.loai === "cai_app" ? icCuaApp(`${tenYc(y) ?? ""} ${y.gia_tri ?? ""}`) : vay ? "dongho" : "chuong";
  return (
    <View style={{ gap: 8, paddingVertical: 12, borderTopWidth: bo ? 1 : 0, borderTopColor: M.vien }}>
      {dangXin ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <OLomIcon ic={ic} co={44} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Chu kieu="rat" co={16}>{tieu}</Chu>
            <Chu kieu="dam" co={12.5} mau={M.chu3}>{[mayNgan, xinMoKhoa ? "chơi vẫn trừ sao" : vay && sao?.hetSao ? "hết sao" : "con đang chờ"].filter(Boolean).join(" · ")}</Chu>
          </View>
          <Chu kieu="rat" co={13} mau={M.chu3} so>{gioPhut(y.created_at)}</Chu>
        </View>
      ) : oIcon ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <OLomIcon ic={ic} co={44} nen={M.chonSoft} />
          <View style={{ flex: 1, minWidth: 0 }}>
            <Chu kieu="rat" co={16} dong={1}>{tieu}</Chu>
            <Chu kieu="dam" co={13} mau={M.canh} dong={1}>{dong2}</Chu>
          </View>
        </View>
      ) : (
        <View>
          <Chu kieu="rat" co={16}>{tieu}</Chu>
          <Chu co={13.5} mau={xinMoKhoa ? M.canh : M.chu3}>{dong2}</Chu>
        </View>
      )}
      {kyBoi ? <Chu kieu="dam" co={13} mau={y.ky_boi ? M.chu2 : M.canh}>{kyBoi}</Chu> : null}
      {/* Trang chủ (oIcon): bàn bm2-trang-chu / them-0kwhgpq6 không có lời con cho xin app / web, xin mở khoá; xin vay giữ (them-1mnk3mjz) */}
      {/* dangXin: lời con viết (ly_do) luôn hiện trong ô lõm; xin app / web thêm dòng phụ (máy / nhóm) dưới */}
      {dangXin || (oIcon && laAppWeb(y)) ? (y.ly_do?.trim() || (laAppWeb(y) && phu)) ? (
        <View style={{ gap: 4, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: M.xamSoft, boxShadow: BONG.lom }}>
          {y.ly_do?.trim() ? <Chu kieu="dam" co={13.5} mau={M.chu2}>{`«${y.ly_do.trim()}»`}</Chu> : null}
          {laAppWeb(y) && phu ? <Chu kieu="dam" co={13} mau={M.chu3}>{phu}</Chu> : null}
        </View>
      ) : null : y.ly_do?.trim() && !(oIcon && xinMoKhoa) ? <Chu co={14.5} mau={M.chu2}>{`«${y.ly_do.trim()}»`}</Chu> : null}
      {vay && sao && !xinMoKhoa ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <VienSao s={sao} />
          {no ? <Chu kieu="dam" co={13} mau={M.canh}>{no.replace(/ · .*$/, "")}</Chu> : null}
        </View>
      ) : null}
      {phu && !dangXin && !(oIcon && laAppWeb(y)) ? <Chu co={13} mau={M.chu3}>{phu}</Chu> : null}
      {coCai ? <OChoCaiApp bat={caiApp} doi={setCaiApp} tat={dang} /> : null}
      {xinMoKhoa ? (
        <HaiNut>
          <Nut chu="Không cho" loai="vien" nho dangChay={dang} bam={() => xong(() => khongChoXin(y, may))} />
          <Nut chu="Mở khoá" nho dangChay={dang} bam={() => xong(async () => {
            await moKhoa!();
            await khongChoXin(y, may, LY_DO_MO_KHOA);
            return { kieu: "mo_khoa", ten: y.ten_con, con: y.child_id, may };
          })} />
        </HaiNut>
      ) : laTep(y) ? (
        // #1018: tệp trên máy — Ba Mẹ xem tên + đường dẫn đầy đủ trước khi cho (màn /yeu-cau-web/:id); «Không cho» = bỏ qua (Hoàn tác 60 giây)
        <HaiNut>
          <Nut chu="Không cho" loai="vien" nho dangChay={dang} bam={() => lam(() => boQuaAppWeb(y, may, sau === denXong ? undefined : sau))} />
          <Nut chu="Xem tệp" nho bam={() => router.push({ pathname: "/yeu-cau-web/[id]", params: { id: y.id } } as never)} />
        </HaiNut>
      ) : laAppWeb(y) && ((truc && dangXin) || oIcon) ? (
        // khuôn them-a4nqjrmp@v17 (#490): hàng 1 «Trừ sao» (vàng kim) | «Không trừ sao» (kem nổi) rộng ngang nhau; «Bỏ qua» chữ nhỏ bấm được cao ≥ 44
        <View style={{ gap: 2, marginTop: 4 }}>
          <HaiNut>
            <Nut chu="Trừ sao" loai="vang" dangChay={dang} bam={() => xong(() => choAppWeb(y, may, true, coCai && caiApp))} nhanDoc="Trừ sao của con khi dùng" />
            <Nut chu="Không trừ sao" loai="nho" dangChay={dang} bam={() => xong(() => choAppWeb(y, may, false, coCai && caiApp))} />
          </HaiNut>
          <Pressable onPress={() => lam(() => boQuaAppWeb(y, may, sau === denXong ? undefined : sau))} disabled={dang} accessibilityRole="button" accessibilityLabel="Bỏ qua"
            style={{ minHeight: 44, alignItems: "center", justifyContent: "center" }}>
            <Chu kieu="dam7" co={13.5} mau={M.chu2}>Bỏ qua</Chu>
          </Pressable>
        </View>
      ) : laAppWeb(y) && truc ? (
        // thiết kế 15/11 them-a4nqjrmp: «Trừ sao · 1 phút = 1 sao» (nút chính) · «Không trừ sao» | «Bỏ qua»
        <View style={{ gap: 8 }}>
          <Nut chu="Trừ sao" nho rong dangChay={dang} bam={() => xong(() => choAppWeb(y, may, true, coCai && caiApp))} />
          <HaiNut>
            <Nut chu="Không trừ sao" loai="vien" nho dangChay={dang} bam={() => xong(() => choAppWeb(y, may, false, coCai && caiApp))} />
            <Nut chu="Bỏ qua" loai="vien" nho dangChay={dang} bam={() => lam(() => boQuaAppWeb(y, may, sau === denXong ? undefined : sau))} />
          </HaiNut>
        </View>
      ) : laAppWeb(y) ? (
        // Trang chủ (bm2-trang-chu 15/11): «Bỏ qua» | «Thêm · Trừ sao»
        <HaiNut>
          <Nut chu="Bỏ qua" loai="vien" nho dangChay={dang} bam={() => lam(() => boQuaAppWeb(y, may, sau === denXong ? undefined : sau))} />
          <Nut chu="Thêm · Trừ sao" nho dangChay={dang} bam={() => xong(() => choAppWeb(y, may, true, coCai && caiApp))} />
        </HaiNut>
      ) : vay ? (
        <HaiNut>
          <Nut chu="Không cho" loai="vien" nho dangChay={dang} bam={() => xong(() => khongChoXin(y, may))} />
          <Nut chu={`Cho vay ${soVN(y.phut ?? 15)} sao`} nho dangChay={dang} bam={() => xong(() => choXin(y, may, y.phut ?? 15, sao))} />
        </HaiNut>
      ) : (
        <HaiNut>
          <Nut chu="Không cho" loai="vien" nho dangChay={dang} bam={() => xong(() => khongChoXin(y, may))} />
          <Nut chu="Xem" nho bam={() => router.push(`/yeu-cau/${y.id}` as never)} />
        </HaiNut>
      )}
    </View>
  );
}
