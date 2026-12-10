// #1150: form việc CHUẨN dùng chung cho Lần đầu (them-bwlkjyw5), Thêm việc (them-6pjz1stu) và Sửa việc (them-ncq0jtzo) — bàn 10/12:
// Tên việc (+ gợi ý khi tạo — #1167: màn đưa vào theo mục, lib/goi-y-viec) · Hình (lưới 8 ô + «Xem tất cả») · Mục (không bắt buộc: Học / Vận động / Giúp Ba Mẹ / Khác — «Khác» hiện ô tên mục)
// · Sao thưởng (5/10/20/30 + nút «＋» tự nhập 1–1000, báo lỗi tại ô) · Con nộp bằng (lưới chip 2 cột).
// Chỉ vẽ; trạng thái do màn giữ (Thêm: state thường — lib/tu-them-viec; Sửa: «null = chưa đổi» — app/giao-nv/sua). Các mục riêng từng màn
// (Lặp lại, Nhắc con, Ba Mẹ xem rồi mới cộng sao, Áp cho) màn tự vẽ bên dưới.
// #1152: «Con nộp bằng» tick NHIỀU cách (ô tick, ít nhất một — `doiTickNop`), gửi `bang_chung_ds` + `bang_chung` (= cách đầu, khay / máy chủ cũ đọc).
// #1159: không có «Video» (máy chủ chưa nhận video) — việc cũ loại video hiện là «Ảnh» (`nopCuaViec`).
import { useState, type ReactNode } from "react";
import { Pressable, TextInput, View } from "react-native";
import { BONG } from "./clay";
import { type useSaoTu } from "./sao-tu-nhap";
import { Chips, Chu, F, IconNet, M, ONhap } from "./ui";
import { hinhNv } from "./hang-ngay";
import { HINH_NHANH, hinhTrongKho } from "./kho-hinh";
import { ChonHinhViec } from "./chon-hinh-viec";
import { MucTieu } from "./ui-bm3";
import { gonTenMuc, type MucViec } from "./muc-viec.ts";

export { boCuaMuc, gonTenMuc, mucCuaViec, type MucViec } from "./muc-viec.ts";

export const MUC_VIEC: { gia: MucViec; chu: string; rong: number }[] = [
  { gia: "hoc", chu: "Học", rong: 0.8 }, { gia: "van_dong", chu: "Vận động", rong: 1.1 }, { gia: "giup_ba_me", chu: "Giúp Ba Mẹ", rong: 1.3 }, { gia: "khac", chu: "Khác", rong: 0.8 },
];
export const TEN_MUC_TOI_DA = 30;
export const SAO_VIEC_TOI_DA = 1000;
/** Mã hình (tasks.hinh): 8 ô nhanh của kho 55 hình (lib/kho-hinh, #1166); «Xem tất cả» mở màn «Chọn hình cho việc» (đủ kho). */
export const HINH_VIEC = HINH_NHANH;
const HINH_SAN = 8;
export const NOP_VIEC: { gia: string; chu: string }[] = [{ gia: "anh", chu: "Ảnh" }, { gia: "ghi_am", chu: "Ghi âm" }, { gia: "van_ban", chu: "Chữ" }, { gia: "xong", chu: "Bấm «Xong»" }];
/** #1152: tick / bỏ tick một cách nộp — luôn giữ ít nhất một cách; thứ tự theo NOP_VIEC (không theo thứ tự bấm). */
export function doiTickNop(ds: string[], gia: string): string[] {
  if (ds.includes(gia)) return ds.length > 1 ? ds.filter((x) => x !== gia) : ds;
  const thu = (x: string) => { const i = NOP_VIEC.findIndex((y) => y.gia === x); return i < 0 ? NOP_VIEC.length : i; };
  return [...ds, gia].sort((a, b) => thu(a) - thu(b));
}
/** #1152 / #1159: các cách nộp của một việc để điền form — `bang_chung_ds` (máy chủ mới) hoặc `[bang_chung]` (việc cũ); bí danh viet ⇒ van_ban,
 *  video ⇒ anh (chưa nhận video), AiiRob tự chấm hiện «Bấm «Xong»» như trước (không gửi lại nếu Ba Mẹ không đổi). */
export function nopCuaViec(v: { bang_chung: string; bang_chung_ds?: string[] | null }): string[] {
  const goc = v.bang_chung_ds?.length ? v.bang_chung_ds : [v.bang_chung];
  const ds = [...new Set(goc.map((x) => (x === "viet" ? "van_ban" : x === "video" ? "anh" : x === "tu_dong" || x === "tu_cham" ? "xong" : x)))];
  return ds.length ? ds : ["anh"];
}

export function FormViecChuan(p: {
  ten: string; doiTen: (t: string) => void; loiTen?: string | null;
  /** gợi ý dưới ô tên (chip đang chọn = tên đúng gợi ý); bấm ⇒ `chonGoiY(gia)` */ goiY?: { gia: string; chu: string }[]; chonGoiY?: (gia: string) => void;
  hinh: string; doiHinh: (h: string) => void; dsHinh?: string[];
  muc: MucViec | null; doiMuc: (m: MucViec | null) => void; tenMuc: string; doiTenMuc: (t: string) => void;
  sao: number; doiSao: (n: number) => void; dsSao: number[]; st: ReturnType<typeof useSaoTu>;
  nop: string[]; doiNop: (gia: string) => void; dsNop?: { gia: string; chu: string }[];
}) {
  return (
    <View style={{ gap: 10 }}>
      <MucTieu chu="Tên việc" />
      <TextInput value={p.ten} onChangeText={p.doiTen} placeholder="Ví dụ: Tập đàn 15 phút" placeholderTextColor={M.chu3} maxLength={90} accessibilityLabel="Tên việc"
        style={{ minHeight: 52, borderRadius: 26, paddingHorizontal: 20, backgroundColor: M.xamSoft, boxShadow: BONG.lom, fontFamily: F.dam7, fontSize: 16, color: M.chu }} />
      {p.loiTen ? <Chu kieu="dam" co={13.5} mau={M.loi} style={{ marginHorizontal: 4 }}>{p.loiTen}</Chu> : null}
      {p.goiY?.length ? <Chips ds={p.goiY} chon={p.goiY.filter((x) => x.chu === p.ten.trim()).map((x) => x.gia)} doi={(g) => p.chonGoiY?.(g)} /> : null}

      <MucTieu chu="Hình" />
      <LuoiHinh ds={p.dsHinh ?? HINH_VIEC} chon={p.hinh} doi={p.doiHinh} />

      <MucTieu chu="Mục (không bắt buộc)" />
      <View style={{ flexDirection: "row", gap: 8 }} accessibilityRole="radiogroup">
        {MUC_VIEC.map((x) => (
          <O key={x.gia} on={p.muc === x.gia} nhan={x.chu} bam={() => p.doiMuc(p.muc === x.gia ? null : x.gia)} style={{ flex: x.rong, paddingHorizontal: 4 }}>
            <Chu kieu="rat" co={13.5} mau={p.muc === x.gia ? M.diem : M.chu} dong={1}>{x.chu}</Chu>
          </O>
        ))}
      </View>
      {p.muc === "khac" ? <ONhap nhan="Tên mục" value={p.tenMuc} onChangeText={(t) => p.doiTenMuc(t.slice(0, TEN_MUC_TOI_DA))} placeholder="Ví dụ: Âm nhạc" maxLength={TEN_MUC_TOI_DA}
        loi={gonTenMuc(p.tenMuc) ? null : "Nhập tên mục, hoặc bỏ chọn «Khác»"} /> : null}

      <MucTieu chu="Sao thưởng" />
      <SaoCong muc={p.dsSao} gia={p.sao} doi={p.doiSao} st={p.st} />

      <MucTieu chu="Con nộp bằng" />
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        {(p.dsNop ?? NOP_VIEC).map((x) => {
          const on = p.nop.includes(x.gia);
          return (
            <O key={x.gia} on={on} nhan={x.chu} vai="checkbox" bam={() => p.doiNop(x.gia)} style={{ flexBasis: "45%", flexGrow: 1, minHeight: 46, justifyContent: "flex-start", paddingHorizontal: 12, gap: 8 }}>
              <View style={{ width: 22, height: 22, borderRadius: 11, alignItems: "center", justifyContent: "center", backgroundColor: on ? M.diem : M.xamSoft, boxShadow: on ? undefined : BONG.lom }}>
                {on ? <IconNet ten="tick" co={13} mau={M.chinh} /> : null}
              </View>
              <Chu kieu="rat" co={13.5} mau={on ? M.diem : M.chu} dong={1} style={{ flexShrink: 1 }}>{x.chu}</Chu>
            </O>
          );
        })}
      </View>
    </View>
  );
}

/** Ô chọn (viên 44): đang chọn = navy chữ vàng, viền vàng mảnh (bàn 10/12); chưa chọn = viên nổi nhẹ. `vai` checkbox = ô tick nhiều (#1152). */
function O({ on, nhan, bam, style, children, vai = "radio" }: { on: boolean; nhan: string; bam: () => void; style?: object; children: ReactNode; vai?: "radio" | "checkbox" }) {
  return (
    <Pressable onPress={bam} accessibilityRole={vai} accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={nhan}
      style={[{ minHeight: 44, borderRadius: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5 },
        on ? { backgroundColor: M.chinh, boxShadow: BONG.ngoc, borderWidth: 2, borderColor: M.dauSach } : { backgroundColor: M.xamSoft, boxShadow: BONG.nho }, style]}>
      {children}
    </Pressable>
  );
}

/** Lưới hình 5 cột: 8 ô + «Xem tất cả» (rộng 2 ô) mở màn «Chọn hình cho việc» (#1166, kho 55 hình). Hình đang chọn nằm ngoài 8 ô đầu (chọn từ kho / mã cũ của việc) ⇒ đưa lên đầu. */
function LuoiHinh({ ds, chon, doi }: { ds: string[]; chon: string; doi: (h: string) => void }) {
  const [moKho, setMoKho] = useState(false);
  const xep = chon && !ds.slice(0, HINH_SAN).includes(chon) ? [chon, ...ds.filter((h) => h !== chon)] : ds;
  const hien = xep.slice(0, HINH_SAN);
  const o: { k: string; rong: 1 | 2; hinh?: string }[] = [...hien.map((h) => ({ k: h, rong: 1 as const, hinh: h })), { k: "xem", rong: 2 as const }];
  const hang: (typeof o)[] = [];
  for (const x of o) { const h = hang[hang.length - 1]; if (h && h.reduce((s, y) => s + y.rong, 0) + x.rong <= 5) h.push(x); else hang.push([x]); }
  return (
    <View style={{ gap: 8 }} accessibilityRole="radiogroup">
      {hang.map((h, i) => {
        const du = 5 - h.reduce((s, y) => s + y.rong, 0);
        return (
          <View key={i} style={{ flexDirection: "row", gap: 8 }}>
            {h.map((x) => x.hinh ? (
              <Pressable key={x.k} onPress={() => doi(x.hinh!)} accessibilityRole="radio" accessibilityState={{ checked: x.hinh === chon }} aria-checked={x.hinh === chon} accessibilityLabel={`Hình ${hinhTrongKho(x.hinh)?.nhan ?? x.hinh}`}
                style={[{ flex: 1, height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center" },
                  x.hinh === chon ? { backgroundColor: M.chinh, borderWidth: 2, borderColor: M.dauSach } : { backgroundColor: M.xamSoft, boxShadow: BONG.lom }]}>
                <IconNet ten={hinhNv({ hinh: x.hinh })[0]} co={26} mau={x.hinh === chon ? M.diem : M.chu} />
              </Pressable>
            ) : (
              <Pressable key={x.k} onPress={() => setMoKho(true)} accessibilityRole="button" accessibilityLabel="Xem tất cả hình"
                style={{ flex: 2, height: 54, borderRadius: 16, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: M.xamSoft, boxShadow: BONG.nho}}>
                <IconNet ten="luoi" co={18} mau={M.chu} />
                <Chu kieu="rat" co={13.5}>Xem tất cả</Chu>
              </Pressable>
            ))}
            {Array.from({ length: du }, (_, j) => <View key={`trong${j}`} style={{ flex: 1 }} />)}
          </View>
        );
      })}
      <ChonHinhViec mo={moKho} hinh={chon || null} dong={() => setMoKho(false)} chon={(ma) => { doi(ma); setMoKho(false); }} />
    </View>
  );
}

/** Hàng sao 5/10/20/30 + «＋» (#1150 — thay chip «Tự chọn…»): bấm «＋» mở ô «Số sao» (1–1000); số hợp lệ thành chip đang chọn ngay trong hàng;
 *  số sai báo tại ô và `st.loi` chặn Lưu ở màn. Bấm một chip có sẵn ⇒ bỏ số tự nhập. */
export function SaoCong({ muc, gia, doi, st }: { muc: number[]; gia: number; doi: (n: number) => void; st: ReturnType<typeof useSaoTu> }) {
  const { mo, setMo } = st;
  const tuNhap = st.chu !== "" && !st.loi && st.so !== null ? st.so : null;
  const chon = st.loi ? null : st.dung(gia);
  const ds = tuNhap !== null && !muc.includes(tuNhap) ? [...muc, tuNhap] : muc;
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }} accessibilityRole="radiogroup">
        {ds.map((x) => {
          const on = x === chon;
          return (
            <O key={x} on={on} nhan={`${x} sao`} bam={() => { if (x !== tuNhap) { st.xoa(); doi(x); } setMo(false); }} style={{ flexGrow: 1, flexBasis: 52 }}>
              <IconNet ten="sao" co={14} mau={on ? M.diem : M.dauSach} />
              <Chu kieu="rat" co={14.5} so mau={on ? M.diem : M.chu}>{String(x)}</Chu>
            </O>
          );
        })}
        <Pressable onPress={() => { if (mo && st.loi) st.xoa(); setMo(!mo); }} accessibilityRole="button" accessibilityLabel="Tự nhập số sao" accessibilityState={{ expanded: mo }}
          style={{ flexGrow: 1, flexBasis: 52, minHeight: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: M.diem, boxShadow: BONG.vang }}>
          <Chu kieu="rat" co={22} mau={M.chinh}>＋</Chu>
        </Pressable>
      </View>
      {mo ? <ONhap nhan="Số sao" value={st.chu} onChangeText={st.nhap} placeholder={`Từ 1 đến ${SAO_VIEC_TOI_DA.toLocaleString("vi-VN")}`} keyboardType="number-pad" maxLength={st.maxLength}
        loi={st.thongBao} autoFocus={st.chu === ""} onSubmitEditing={() => { if (!st.loi) setMo(false); }} /> : null}
    </View>
  );
}
