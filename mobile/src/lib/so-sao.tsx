// Sổ sao 15/11 (#263–#266 — máy chủ PR #269, docs/API.md «Sổ sao 15/11»): 1 sao = 1 phút «Tính phút», vay sao, số dư âm, cảnh báo nợ > 1.000.
// MỘT chỗ cho cách hiện sao của app Ba Mẹ (chốt 15/11):
//  • chưa nợ ⇒ «⭐ N sao» (viên vàng);
//  • đang nợ mà còn sao vay chưa tiêu ⇒ số chính «còn N sao = N phút chơi» (câu của bộ số máy chủ) + dòng «Đang nợ Ba Mẹ M sao»;
//  • tiêu hết ⇒ số âm «⭐ −M sao» viên cảnh báo (nền canhSoft #F0DCC8, chữ canh #983e04 5,2:1) + dòng «Đang nợ Ba Mẹ M sao · sao nhiệm vụ trả nợ trước».
// Bảng «Cho <Con> vay sao» (thiết kế them-6wjhze1d · them-y1r1eidm khi đang nợ > 1.000): 10 / 15 / 30 sao (mặc định 15), «Đang có … · vay xong sẽ nợ N sao»,
// dải nhắc nợ (không chặn) ⇒ POST con/:id/cho-vay hoặc yeu-cau/:id/dong-y {soSao}. Hoàn tác 60 giây: POST vay/:id/hoan-tac.
import { useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { bm } from "./api";
import { BONG } from "./clay";
import { BangTruot, BaoLoi, Chu, Icon3D, IconNet, M, Nut, ONhap, useLam } from "./ui";
import { ChipMuc } from "./ui-chung";
import { docBoSo, type BoSo } from "./quy-doi-sao";
export { docBoSo, type BoSo };

/** #903: trạng thái sao của một Con = BỘ SỐ máy chủ gửi ở khoá `so` (server/lib/bo-so.ts) + tổng vay / đã trả. App KHÔNG tự tính lại:
 *  `sao` = sao khả dụng («N sao» ở mọi màn) · `phutChoiDuoc` = phút chơi được lúc này (đã kẹp giới hạn giờ chơi) · `daChoi` = đã chơi hôm nay.
 *  Không còn trường `phutCon` (trước đây lúc là sao, lúc là phút đã kẹp ⇒ «49 sao» cạnh «38 sao»). Câu có số lấy ở `so.cau`. */
export type SaoCon = {
  /** sao khả dụng (≥ 0) */ sao: number;
  /** nợ Ba Mẹ còn lại */ no: number;
  /** phút chơi được lúc này = min(sao, phần còn của giới hạn giờ chơi) */ phutChoiDuoc: number;
  /** phút «Tính phút» đã chơi hôm nay = sao đã trừ hôm nay */ daChoi: number;
  saoVayChuaTieu: number; hetSao: boolean; /** nợ quá mốc */ canhBaoNo?: boolean; tongVay?: number; daTraNo?: number;
  so: BoSo;
};
/** Phản hồi máy chủ có sổ sao: khoá `so` (máy chủ mới) hoặc trường cũ. */
export type SaoMayChu = { so?: BoSo; sao?: number; soDu?: number | null; no?: number; canhBaoNo?: boolean; tongVay?: number; daTraNo?: number;
  /** chỉ máy chủ cũ (docBoSo) */ saoTieuDuoc?: number; phutCon?: number; phutChoiHomNay?: number };
/** Mốc cảnh báo nợ (máy chủ NGUONG_NO). */
export const NGUONG_NO = 200;
export const MUC_VAY = [10, 15, 30] as const;
export const VAY_MAC_DINH = 15;
/** Sao tặng khởi đầu khi tạo hồ sơ Con (POST con / thiet-lap › saoKhoiDau): số nguyên 0…200, nút −/+ bước 10, mặc định 30 (#306). */
export { doiSaoKhoiDau, SAO_KHOI_DAU_BUOC, SAO_KHOI_DAU_MD, SAO_KHOI_DAU_TOI_DA } from "./sao-khoi-dau";

/** Số kiểu Việt: 1.020 · âm dùng dấu trừ thật «−» (U+2212). */
export const soVN = (n: number | null | undefined) => {
  const x = Math.round(Number(n ?? 0));
  return `${x < 0 ? "−" : ""}${String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, ".")}`;
};

/** Trạng thái sao từ một phản hồi máy chủ (gia-dinh › con[], con/:id, vi, quy › soSao, hom-nay…) — đọc khoá `so`; máy chủ cũ ⇒ docBoSo dựng từ trường cũ. */
export function saoTu(x: SaoMayChu | SaoCon | null | undefined): SaoCon {
  const so = docBoSo(x);
  return { sao: so.sao, no: so.no, phutChoiDuoc: so.phutChoiDuoc, daChoi: so.daChoi, saoVayChuaTieu: so.saoVayChuaTieu, hetSao: so.hetSao,
    canhBaoNo: x?.canhBaoNo ?? so.no > NGUONG_NO, tongVay: x?.tongVay, daTraNo: x?.daTraNo, so };
}
/** Bộ số ĐOÁN TRƯỚC khi máy chủ chưa trả lời (vd. màn kết quả ngay sau «Cho vay»): cùng công thức, không giới hạn. Có phản hồi thì dùng saoTu(phản hồi). */
export const saoDoan = (sao: number, no: number): SaoCon => saoTu({ sao, no });

/** «thuong» chưa nợ · «vay» đang nợ, còn sao vay chưa tiêu · «am» tiêu hết, số âm. */
export type KieuSao = "thuong" | "vay" | "am";
export const kieuSao = (s: SaoCon): KieuSao => (s.no <= 0 ? "thuong" : s.sao > 0 ? "vay" : "am");

/** Chữ chính: «30 sao» · đang nợ còn sao: «còn 10 sao = 10 phút chơi» (câu máy chủ) · «0 sao» (hết sao mà còn nợ; nợ hiện riêng ở cauNo, #745). */
export function soChinh(s: SaoCon) {
  return kieuSao(s) === "vay" ? s.so.cau.con : s.so.cau.sao;
}
/** Dòng nợ: «Đang nợ Ba Mẹ 20 sao» (còn sao vay) / «… · sao nhiệm vụ trả nợ trước» (tiêu hết). Không nợ ⇒ null. */
export function cauNo(s: SaoCon) {
  const k = kieuSao(s);
  return k === "thuong" ? null : `Đang nợ Ba Mẹ ${soVN(s.no)} sao${k === "am" ? " · sao nhiệm vụ trả nợ trước" : ""}`;
}
/** Chữ viên nhỏ (dải avatar, danh sách): số dư Con thấy — còn sao vay chưa tiêu thì hiện số sao tiêu được. */
export const chuVien = (s: SaoCon) => s.so.cau.sao;

const VANG = { nen: M.diemSoft, chu: M.diemInk }, CANH = { nen: M.canhSoft, chu: M.canh };
export const MAU_NO = CANH;

/** Viên sao nhỏ (thiết kế .be .diem / .diem.no): vàng khi còn sao, cảnh báo khi số âm. `n` (tuỳ chọn) = số thay cho trạng thái — viên «−39 sao». */
export function VienSao({ s, n, nho, chu }: { s?: SaoCon; n?: number; nho?: boolean; chu?: string }) {
  const am = n !== undefined ? n < 0 : s ? kieuSao(s) === "am" : false;
  const nhan = chu ?? (n !== undefined ? `${soVN(n)} sao` : s ? chuVien(s) : "");
  // #492 Bàn: nợ = «−20 sao» chữ đỏ #A2412C trên chip LÕM nền kem, không sao 3D
  if (am) {
    return (
      <View style={{ alignSelf: "center", paddingVertical: nho ? 2 : 4, paddingHorizontal: nho ? 8 : 10, borderRadius: 12, backgroundColor: M.nen, boxShadow: BONG.lom }} accessible accessibilityLabel={nhan}>
        <Chu kieu="rat" co={nho ? 11.5 : 13} mau="#A2412C" so dong={1}>{nhan}</Chu>
      </View>
    );
  }
  const m = VANG;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 3, alignSelf: "center", paddingVertical: nho ? 2 : 4, paddingLeft: nho ? 4 : 5, paddingRight: nho ? 7 : 9,
      borderRadius: 12, backgroundColor: m.nen }} accessible accessibilityLabel={nhan}>
      <Icon3D ten="sao" co={nho ? 13 : 16} />
      <Chu kieu="rat" co={nho ? 11.5 : 13} mau={m.chu} so dong={1}>{nhan}</Chu>
    </View>
  );
}

/** Dải nhắc / cảnh báo nợ (nền canhSoft #F0DCC8, chữ canh #983e04, icon cảnh báo): «Bảo Anh đã nợ quá 1.000 sao (đang nợ 1.020)». */
export function DaiNhacNo({ chu, phu }: { chu: string; phu?: string }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 12, paddingHorizontal: 14, borderRadius: 22, backgroundColor: CANH.nen,
      boxShadow: "inset 0px 1.5px 0px #FFFBF5, 0px 8px 16px -12px rgba(120,98,70,.4)" }} accessibilityRole="alert">
      <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: M.nen, boxShadow: BONG.lom, alignItems: "center", justifyContent: "center" }}><Icon3D ten="canh_bao" co={26} /></View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Chu kieu="rat" co={14} mau={CANH.chu}>{chu}</Chu>
        {phu ? <Chu kieu="dam" co={12.5} mau={CANH.chu}>{phu}</Chu> : null}
      </View>
    </View>
  );
}
/** «Bảo Anh đã nợ quá 1.000 sao (đang nợ 1.020)» khi đang nợ > 1.000, không thì null. */
export const cauNhacNo = (ten: string, no: number) => (no > NGUONG_NO ? `${ten} đã nợ quá ${soVN(NGUONG_NO)} sao (đang nợ ${soVN(no)})` : null);

/** GET con/:id/cho-vay/xem-truoc */
export type XemTruocVay = SaoCon & { ten: string; soSao: number; mucVay?: number[]; macDinh?: number; noSau: number; cau?: string; nhacNo: string | null; seCanhBao?: boolean };
/** POST con/:id/cho-vay — `id` = khoản vay (Hoàn tác). */
export type KqVay = SaoCon & { id: string; soSao: number; canhBaoNo: { cau: string; no: number; vuotMoc: boolean } | null };

/** Hoàn tác cho vay (60 giây, đúng người cho; 409 het_hoan_tac / da_tieu). */
export const hoanTacVay = (id: string) => bm.goi<SaoCon & { ok: boolean; soSaoHoan: number; tron: boolean }>(`vay/${id}/hoan-tac`, {});

/** Bảng trượt «Cho <Con> vay sao». `yeuCau` (lời xin vay của Con) ⇒ đồng ý lời xin với số sao đã chọn; không có ⇒ Ba Mẹ chủ động cho vay.
 *  `soSao` = số chọn sẵn (lời xin của Con) — không thuộc 10/15/30 thì thêm ô đó. `xong(kq)` sau khi cho vay (bảng đã đóng). */
export function BangChoVay({ mo, dong, con, ten, soSao, yeuCau, mucDich, quaId, xong, choTang, tabDau, tangXong }: {
  mo: boolean; dong: () => void; con: string; ten: string; soSao?: number | null; yeuCau?: string | null; mucDich?: "choi" | "qua"; quaId?: string | null;
  xong: (kq: { id: string; soSao: number; sau: SaoCon; truoc: SaoCon | null; canhBao: string | null }) => void;
  /** #502: hiện tab «Tặng» (Ba Mẹ «Như Ba Mẹ»; vai «Chỉ trông con» chỉ cho vay — không truyền) */ choTang?: boolean;
  /** tab mở sẵn khi có `choTang` */ tabDau?: "vay" | "tang";
  /** sau khi tặng xong (bảng đã đóng) — màn tải lại ví + báo «Đã tặng …» */ tangXong?: (kq: { soSao: number; lyDo: string; traNo: number; no?: number; sao?: number }) => void;
}) {
  const [tabTay, setTab] = useState<"vay" | "tang" | null>(null);    // tab Ba Mẹ bấm tay (null = tab mở sẵn)
  const tab = tabTay ?? tabDau ?? "vay";
  const muc = [...new Set([...MUC_VAY, ...(soSao && soSao > 0 ? [soSao] : [])])].sort((a, b) => a - b);
  const macDinh = soSao && soSao > 0 ? soSao : VAY_MAC_DINH;
  // số Ba Mẹ đã bấm chọn (null = mặc định); đóng bảng ⇒ về mặc định cho lần mở sau
  const [chonTay, setChonTay] = useState<number | null>(null);
  const chon = chonTay ?? macDinh, setChon = setChonTay;
  const [xt, setXt] = useState<XemTruocVay | null>(null);
  const { lam, loi, dangChay } = useLam();
  const dongBang = () => { setChonTay(null); setTab(null); dong(); };
  // mở bảng ⇒ đọc «đang có / đang nợ» mới nhất (máy chủ cũ không có đường này ⇒ bỏ dòng «Đang có»)
  useEffect(() => {
    if (!mo) return;
    let huy = false;
    bm.goi<XemTruocVay>(`con/${con}/cho-vay/xem-truoc?soSao=${macDinh}`).then((x) => { if (!huy) setXt(x); }, () => { if (!huy) setXt(null); });
    return () => { huy = true; };
  }, [mo, con, macDinh]);
  const s = xt ? saoTu(xt) : null;
  const noSau = s ? s.no + chon : null;
  const nhac = xt ? xt.nhacNo ?? cauNhacNo(ten, xt.no) : null;
  const cho = () => lam(async () => {
    const truoc = s;
    let id: string, sau: SaoCon, canh: string | null = null;
    if (yeuCau) {
      const r = await bm.goi<{ grantId?: string; vay?: KqVay }>(`yeu-cau/${yeuCau}/dong-y`, { soSao: chon });
      id = r.grantId ?? r.vay?.id ?? "";
      sau = r.vay ? saoTu(r.vay) : saoDoan((truoc?.sao ?? 0) + chon, (truoc?.no ?? 0) + chon);
      canh = r.vay?.canhBaoNo?.cau ?? null;
    } else {
      const r = await bm.goi<KqVay>(`con/${con}/cho-vay`, { soSao: chon, ...(mucDich ? { mucDich } : {}), ...(quaId ? { quaId } : {}) });
      id = r.id; sau = saoTu(r); canh = r.canhBaoNo?.cau ?? null;
    }
    dongBang();
    xong({ id, soSao: chon, sau, truoc, canhBao: canh });
  });
  if (choTang && tab === "tang") return <BangTang mo={mo} dong={dongBang} con={con} ten={ten} seg={<TabVayTang tab={tab} doi={setTab} />} xong={tangXong} />;
  return (
    <BangTruot mo={mo} dong={dongBang} tieu={`Cho ${ten} vay sao`} hinh="sao" dauBang={choTang ? <TabVayTang tab={tab} doi={setTab} /> : undefined}>
      <Chu kieu="dam" co={15} mau={M.chu2} style={{ textAlign: "center", marginTop: -4 }}>{`= ${soVN(chon)} phút chơi hoặc đổi quà\nSao nhiệm vụ của con sẽ trả nợ trước`}</Chu>
      {/* Bàn them-6wjhze1d: chip 10 · 15 · 30 · Tự nhập… (ui-chung › ChipMuc) */}
      <ChipMuc muc={muc} gia={chon} doi={setChon} nhanTuChon="Tự nhập…" toiDa={500} />
      {s && noSau !== null ? (
        <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, flexWrap: "wrap" }}>
          <Chu kieu="dam" co={13} mau={M.chu3}>Đang có</Chu>
          <VienSao s={s} />
          <Chu kieu="dam" co={13} mau={M.chu3}>· vay xong</Chu>
          <Chu kieu="rat" co={13} mau={CANH.chu}>{`sẽ nợ ${soVN(noSau)} sao`}</Chu>
        </View>
      ) : null}
      {nhac ? <DaiNhacNo chu={nhac} phu="Chỉ nhắc thôi · Ba Mẹ vẫn cho vay được" /> : null}
      <BaoLoi loi={loi} />
      <Nut chu={`Cho ${ten} vay ${soVN(chon)} sao`} rong dangChay={dangChay} bam={cho} />
      <Nut chu="Thôi" loai="vien" rong bam={dongBang} />
    </BangTruot>
  );
}

/** Mở màn kết quả «Đã cho <Con> vay N sao» (thiết kế them-3wp5ty1o) với «Hoàn tác». */
export function thamSoXongVay(k: { ten: string; con: string; id: string; soSao: number; sau: SaoCon; truoc: SaoCon | null; canhBao: string | null; may?: string | null }) {
  return {
    kieu: "vay", ten: k.ten, con: k.con, phut: String(k.soSao), grant: k.id, no: String(k.sau.no), sao: String(k.sau.sao),
    ...(k.truoc ? { noTruoc: String(k.truoc.no) } : {}), ...(k.canhBao ? { canh: k.canhBao } : {}), ...(k.may ? { may: k.may } : {}),
  };
}

/** Sao kiếm được trả nợ lần lượt: với nợ `no` và các khoản `ds` (theo thứ tự), mỗi khoản trả bao nhiêu + nợ còn sau khoản đó. */
export function traNoLanLuot(no: number, ds: number[]) {
  return ds.reduce<{ tra: number; conNo: number }[]>((kq, s) => {
    const con = kq.length ? kq[kq.length - 1].conNo : Math.max(0, no);
    const tra = Math.min(s, con);
    return [...kq, { tra, conNo: con - tra }];
  }, []);
}

/** Hai tab «Cho vay · Tặng» (bàn them-cblmebw3 v2): rãnh lõm, tab đang chọn navy chữ vàng kem viền vàng. */
function TabVayTang({ tab, doi }: { tab: "vay" | "tang"; doi: (t: "vay" | "tang") => void }) {
  const ds: { ma: "vay" | "tang"; chu: string; ic: "sao" | "qua" }[] = [{ ma: "vay", chu: "Cho vay", ic: "sao" }, { ma: "tang", chu: "Tặng", ic: "qua" }];
  return (
    <View style={{ flexDirection: "row", gap: 6, padding: 5, borderRadius: 24, backgroundColor: M.xamSoft, boxShadow: BONG.lom, alignSelf: "stretch" }} accessibilityRole="tablist">
      {ds.map((x) => {
        const on = x.ma === tab;
        return (
          <Pressable key={x.ma} onPress={() => doi(x.ma)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={[{ flex: 1, minHeight: 44, borderRadius: 19, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6 }, on && { backgroundColor: M.chinh, boxShadow: BONG.ngoc }]}>
            <IconNet ten={x.ic} co={18} mau={on ? M.diem : M.chu3} />
            <Chu kieu="rat" co={15} mau={on ? M.diem : M.chu3} dong={1}>{x.chu}</Chu>
          </Pressable>
        );
      })}
    </View>
  );
}

export const MUC_TANG = [5, 10, 20] as const;
export const TANG_MAC_DINH = 10;
/** Máy chủ so-sao.ts › TANG_TOI_DA_NGAY. */
export const TANG_TOI_DA_NGAY = 100;

/** Tab «Tặng» (them-cblmebw3): 5 · 10 · 20 · Tự nhập…, «Không cần trả lại · Cộng thẳng vào sao của <Con>», lý do BẮT BUỘC (Nghi chốt #502), POST con/:id/tang-sao. */
function BangTang({ mo, dong, con, ten, seg, xong }: { mo: boolean; dong: () => void; con: string; ten: string; seg: React.ReactNode;
  xong?: (kq: { soSao: number; lyDo: string; traNo: number; no?: number; sao?: number }) => void }) {
  const [chon, setChon] = useState<number>(TANG_MAC_DINH);
  const [lyDo, setLyDo] = useState("");
  const [xt, setXt] = useState<SaoCon | null>(null);
  const { lam, loi, dangChay } = useLam();
  useEffect(() => {
    if (!mo) return;
    let huy = false;
    bm.goi<SaoCon>(`con/${con}/vi-sao?gioiHan=1`).then((x) => { if (!huy) setXt(x); }, () => { if (!huy) setXt(null); });
    return () => { huy = true; };
  }, [mo, con]);
  const no = xt ? Math.max(0, xt.no) : 0;
  const traNo = Math.min(no, chon);
  const dongBang = () => { setChon(TANG_MAC_DINH); setLyDo(""); dong(); };
  const tang = () => lam(async () => {
    const r = await bm.goi<{ soSao: number; traNo: number; no?: number; sao?: number }>(`con/${con}/tang-sao`, { soSao: chon, lyDo: lyDo.trim() });
    const ly = lyDo.trim();
    dongBang();
    xong?.({ soSao: r.soSao, lyDo: ly, traNo: r.traNo, no: r.no, sao: r.sao });
  });
  const ly = lyDo.trim();
  return (
    <BangTruot mo={mo} dong={dongBang} tieu={`Tặng sao cho ${ten}`} hinh="sao" dauBang={seg}>
      <ChipMuc muc={[...MUC_TANG]} gia={chon} doi={(n) => setChon(Math.min(n, TANG_TOI_DA_NGAY))} nhanTuChon="Tự nhập…" toiDa={TANG_TOI_DA_NGAY} />
      <View style={{ paddingVertical: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: M.xamSoft, boxShadow: BONG.lom, alignItems: "center" }}>
        <Chu kieu="rat" co={14} style={{ textAlign: "center" }}>{traNo > 0 ? `Trả nợ trước ${soVN(traNo)} sao` : "Không cần trả lại"}</Chu>
        <Chu kieu="dam" co={12.5} mau={M.chu2} style={{ textAlign: "center" }}>{traNo > 0 ? `${ten} đang nợ ${soVN(no)} sao · còn ${soVN(chon - traNo)} sao vào số dư` : `Cộng thẳng vào sao của ${ten}`}</Chu>
      </View>
      <ONhap nhan="Thưởng vì… (bắt buộc)" value={lyDo} onChangeText={setLyDo} placeholder="Ví dụ: Thưởng điểm 10" maxLength={100} />
      <Chu kieu="dam" co={12.5} mau={M.chu3} style={{ textAlign: "center" }}>{`Lý do hiện trong nhật ký sao của ${ten}. Tối đa ${TANG_TOI_DA_NGAY} sao mỗi ngày.`}</Chu>
      <BaoLoi loi={loi} />
      <Nut chu={`Tặng ${ten} ${soVN(chon)} sao`} rong dangChay={dangChay} tat={!ly || !(chon >= 1)} bam={tang} />
      <Nut chu="Thôi" loai="vien" rong bam={dongBang} />
    </BangTruot>
  );
}
