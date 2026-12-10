// #1161: form «Tạo quà nhà» CHUẨN (Bàn them-u60j9p7w, bt-mxgxwwt1-1 — 10/12): Tên quà · Hình (lưới + «Xem tất cả») · Giá sao (chip + «＋» nhập số)
// · dòng «Con đổi bao nhiêu lần cũng được» (tuỳ chọn «Tối đa N lần/tháng» — máy chủ #1157 `toiDaThang`) · nút «Thêm quà này» · «Gợi ý, chạm để điền».
// Không có ô số lượng (quà nhà không đếm), không còn chip «Tự chọn…». Trần giá sao + gợi ý lấy từ máy chủ: GET qua/goi-y → {tranSao, saoGoiY, ds}
// (một nguồn — server/lib/goi-y-qua.ts), mỗi quà một tên ở mọi màn. Dùng ở bước Chọn quà Lần đầu (app/thiet-lap/qua); màn Quà Ba Mẹ dùng lại được.
import { useEffect, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { bm } from "./api";
import { BONG, KHOI } from "./clay";
import { icQua, khoaTenQua } from "./s3";
import { useSaoTu } from "./sao-tu-nhap";
import { docSoNguyen, loiSoTrongKhoang, soCoDauGo } from "./so-nguyen";
import { BaoLoi, Chu, F, IconNet, M, Nut, ONhap, useLam, type TenIcon } from "./ui";

/** GET qua/goi-y (#1157). */
export type GoiYQuaNha = { tranSao: number; saoGoiY: number[]; ds: { ma: string; ten: string; sao: number; loai: string; moTa: string | null; hinh: string | null; chiCuoiTuan: boolean }[] };
/** Máy chủ chưa trả (mạng chậm / bản cũ) ⇒ vẫn vẽ được form; trần đúng bằng TRAN_SAO_QUA máy chủ. */
export const GOI_Y_QUA_RONG: GoiYQuaNha = { tranSao: 9999, saoGoiY: [50, 100, 200, 300], ds: [] };
export const taiGoiYQua = () => bm.goi<GoiYQuaNha>("qua/goi-y").catch(() => GOI_Y_QUA_RONG);

/** Mã hình quà (rewards.hinh, cùng bộ mã máy chủ) — 7 ô hiện sẵn + «Xem tất cả». */
export const HINH_QUA_NHA = ["lego", "kem", "phim", "game", "bua_toi", "sach", "dong_ho", "ngu", "heo_dat"];
const HINH_SAN = 7;
const LUOT_THANG_TOI_DA = 99;
const soCham = (n: number) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ".");

export function FormQuaNha({ con, goiY, daCo, chonCoSan, lt, ban, xoaLoiMan, xong }: {
  con?: string; goiY: GoiYQuaNha;
  /** gợi ý trùng quà thư viện ngay trên màn (cùng nguồn goi-y-qua.ts) ⇒ màn chọn dòng đó (trả true), không tạo quà riêng trùng tên */
  chonCoSan?: (ten: string) => boolean;
  /** khoá tên các quà đã có (khoaTenQua) — gợi ý trùng thì ẩn (#964, máy chủ chặn trùng tên) */ daCo: string[];
  /** lỗi riêng của form (#996: hiện ngay dưới form, mất khi sửa tên) */ lt: ReturnType<typeof useLam>;
  /** màn đang gửi «Xong» ⇒ khoá nút */ ban: boolean; xoaLoiMan: () => void;
  /** thêm xong ⇒ màn tải lại danh sách */ xong: () => unknown;
}) {
  const { lam, loi, dangChay, setLoi } = lt;
  useEffect(() => () => setLoi(null), [setLoi]);
  const tran = goiY.tranSao;
  const [ten, setTen] = useState("");
  // gợi ý vừa chạm: loai / chỉ cuối tuần chỉ theo gợi ý ĐÃ CHẠM và tên còn giữ nguyên — không đoán theo chữ gõ tay
  const [gy, setGy] = useState<GoiYQuaNha["ds"][number] | null>(null);
  const [hinh, setHinh] = useState<string | null>(null);
  const [sao, setSao] = useState(goiY.saoGoiY[0] ?? 50);
  const st = useSaoTu(tran);
  const [gioiHan, setGioiHan] = useState(false);
  const [chuLuot, setChuLuot] = useState("4");
  const loiLuot = gioiHan ? (chuLuot.trim() ? loiSoTrongKhoang(chuLuot, LUOT_THANG_TOI_DA, "lần") : "Nhập số lần mỗi tháng") : null;
  // ô «＋» đang có số: dùng đúng số đó; số sai / mở mà trống ⇒ nút mờ, không gửi số chip cũ
  const saoGui = st.loi || st.thieu ? null : st.dung(sao);
  const guiDuoc = saoGui !== null && Number.isInteger(saoGui) && saoGui > 0 && !loiLuot && !!ten.trim();
  const dsGoiY = goiY.ds.filter((g) => !daCo.includes(khoaTenQua(g.ten)));
  const dien = (g: GoiYQuaNha["ds"][number]) => {
    setLoi(null);
    if (chonCoSan?.(g.ten)) return;
    setTen(g.ten); setGy(g); setHinh(g.hinh ?? null);
    if (g.sao <= tran) { st.xoa(); st.setMo(false); if (goiY.saoGoiY.includes(g.sao)) setSao(g.sao); else st.nhap(String(g.sao)); }
  };
  const them = () => { if (!ban && guiDuoc) lam(async () => {
    const t = ten.trim();
    if ([...t].length < 2) throw new Error("Điền tên quà con muốn.");
    xoaLoiMan();
    const g = gy && khoaTenQua(gy.ten) === khoaTenQua(t) ? gy : null;
    await bm.goi("qua", { ten: t, sao: saoGui, loai: g?.loai ?? "dac_quyen", ...(hinh ? { hinh } : {}), ...(g?.chiCuoiTuan ? { chiCuoiTuan: true } : {}),
      ...(gioiHan ? { toiDaThang: docSoNguyen(chuLuot) } : {}), ...(con ? { apCho: [con] } : {}) });
    setTen(""); setHinh(null); setGy(null); setGioiHan(false);
    // quà sau bắt đầu lại từ chip (giá vừa gửi nếu là chip, không thì chip đầu) — không mang số tự nhập sang quà kế
    setSao(goiY.saoGoiY.includes(saoGui!) ? saoGui! : goiY.saoGoiY[0] ?? 50); st.xoa(); st.setMo(false);
    await xong();
  }); };
  return (
    <View style={{ gap: 14 }}>
      <View style={{ borderRadius: 24, backgroundColor: M.the, padding: 16, gap: 10, ...KHOI.the }}>
        <Chu kieu="rat" co={14}>Tên quà</Chu>
        <TextInput value={ten} onChangeText={(t) => { setLoi(null); setTen(t); }} placeholder="Ví dụ: Đi ăn kem" placeholderTextColor={M.chu3} maxLength={60} accessibilityLabel="Tên quà"
          style={{ minHeight: 52, borderRadius: 26, paddingHorizontal: 20, backgroundColor: M.xamSoft, boxShadow: BONG.lom, fontFamily: F.dam, fontSize: 15.5, color: M.chu, outlineStyle: "none" } as never} />
        <Chu kieu="rat" co={14}>Hình</Chu>
        <LuoiHinhQua chon={hinh} doi={setHinh} />
        <Chu kieu="rat" co={14}>Giá sao</Chu>
        <HangSao muc={goiY.saoGoiY} gia={sao} doi={setSao} st={st} tran={tran} />
        <Pressable onPress={() => setGioiHan((v) => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: gioiHan }} aria-checked={gioiHan} accessibilityLabel="Giới hạn số lần mỗi tháng"
          style={{ flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44 }}>
          <View style={{ width: 22, height: 22, borderRadius: 7, alignItems: "center", justifyContent: "center", backgroundColor: gioiHan ? M.chinh : M.xamSoft, boxShadow: gioiHan ? undefined : BONG.lom }}>
            {gioiHan ? <IconNet ten="tick" co={13} mau={M.diem} /> : null}
          </View>
          <Chu kieu="dam" co={13.5} mau={M.chu2} style={{ flex: 1 }}>{gioiHan ? "Con đổi tối đa mỗi tháng:" : "Con đổi bao nhiêu lần cũng được"}</Chu>
        </Pressable>
        {gioiHan ? <ONhap nhan="Số lần mỗi tháng" value={chuLuot} onChangeText={(t) => setChuLuot(soCoDauGo(t).slice(0, 4))} keyboardType="number-pad" placeholder="Ví dụ: 4" loi={loiLuot} /> : null}
        <Nut chu="Thêm quà này" loai="vien" rong dangChay={dangChay} tat={ban || !guiDuoc} bam={them} />
        <BaoLoi loi={loi} />
      </View>
      {dsGoiY.length ? (
        <View style={{ gap: 8 }}>
          <Chu kieu="rat" co={15} style={{ marginHorizontal: 4 }}>Gợi ý, chạm để điền</Chu>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
            {dsGoiY.map((g) => (
              <Pressable key={g.ma} onPress={() => dien(g)} accessibilityRole="button" accessibilityLabel={`Điền ${g.ten}`}
                style={{ minHeight: 44, borderRadius: 22, paddingHorizontal: 16, alignItems: "center", justifyContent: "center", backgroundColor: M.the, boxShadow: BONG.nho }}>
                <Chu kieu="rat" co={14}>{g.ten}</Chu>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}
    </View>
  );
}

/** Lưới hình 4 cột: 7 ô + «Xem tất cả»; mở ra đủ hình + «Thu gọn». Bấm lại ô đang chọn ⇒ bỏ chọn (máy chủ đoán hình theo tên). */
function LuoiHinhQua({ chon, doi }: { chon: string | null; doi: (h: string | null) => void }) {
  const [het, setHet] = useState(false);
  // hình đang chọn ngoài 7 ô đầu — kể cả mã gợi ý máy chủ không có trong lưới (vd «do_choi» của «Đồ chơi nhỏ») — đưa lên đầu để luôn thấy ô đang chọn;
  // chỉ khi lưới thu gọn — lưới mở thì giữ thứ tự cố định (không xô ô dưới ngón tay)
  const ngoaiLuoi = !!chon && !HINH_QUA_NHA.includes(chon);
  const xep = het ? (ngoaiLuoi ? [...HINH_QUA_NHA, chon!] : HINH_QUA_NHA)
    : chon && !HINH_QUA_NHA.slice(0, HINH_SAN).includes(chon) ? [chon, ...HINH_QUA_NHA.filter((h) => h !== chon)] : HINH_QUA_NHA;
  const o: (string | null)[] = [...(het ? xep : xep.slice(0, HINH_SAN)), null];
  const hang: (string | null)[][] = [];
  for (let i = 0; i < o.length; i += 4) hang.push(o.slice(i, i + 4));
  return (
    <View style={{ gap: 8 }} accessibilityRole="radiogroup">
      {hang.map((h, i) => (
        <View key={i} style={{ flexDirection: "row", gap: 8 }}>
          {h.map((x) => x ? (
            <Pressable key={x} onPress={() => doi(x === chon ? null : x)} accessibilityRole="radio" accessibilityState={{ checked: x === chon }} aria-checked={x === chon} accessibilityLabel={`Hình ${x}`}
              style={[{ flex: 1, height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center" },
                x === chon ? { backgroundColor: M.chinh, borderWidth: 2, borderColor: M.dauSach } : { backgroundColor: M.xamSoft, boxShadow: BONG.lom }]}>
              <IconNet ten={icQua({ hinh: x, loai: "dac_quyen" }) as TenIcon} co={26} mau={x === chon ? M.diem : M.chu} />
            </Pressable>
          ) : (
            <Pressable key="xem" onPress={() => setHet((v) => !v)} accessibilityRole="button" accessibilityLabel={het ? "Thu gọn hình" : "Xem tất cả hình"} accessibilityState={{ expanded: het }}
              style={{ flex: 1, height: 54, borderRadius: 16, alignItems: "center", justifyContent: "center", gap: 2, backgroundColor: M.xamSoft, boxShadow: BONG.nho }}>
              <IconNet ten={het ? "xuong" : "luoi"} co={16} mau={M.chu} />
              <Chu kieu="rat" co={11.5} dong={1}>{het ? "Thu gọn" : "Xem tất cả"}</Chu>
            </Pressable>
          ))}
          {Array.from({ length: 4 - h.length }, (_, j) => <View key={`trong${j}`} style={{ flex: 1 }} />)}
        </View>
      ))}
    </View>
  );
}

/** Chip sao gợi ý (máy chủ `saoGoiY`) + «＋» vàng: mở ô «Số sao» (1 – trần máy chủ); số hợp lệ thành chip đang chọn; quá trần báo đúng con số trần. */
function HangSao({ muc, gia, doi, st, tran }: { muc: number[]; gia: number; doi: (n: number) => void; st: ReturnType<typeof useSaoTu>; tran: number }) {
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
            <Pressable key={x} onPress={() => { if (x !== tuNhap) { st.xoa(); doi(x); } setMo(false); }} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`${x} sao`}
              style={[{ flexGrow: 1, flexBasis: 52, minHeight: 44, borderRadius: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 4 },
                on ? { backgroundColor: M.chinh, boxShadow: BONG.ngoc, borderWidth: 2, borderColor: M.dauSach } : { backgroundColor: M.xamSoft, boxShadow: BONG.nho }]}>
              <IconNet ten="sao" co={13} mau={on ? M.diem : M.dauSach} />
              <Chu kieu="rat" co={14} so mau={on ? M.diem : M.chu}>{String(x)}</Chu>
            </Pressable>
          );
        })}
        <Pressable onPress={() => { if (mo && st.loi) st.xoa(); setMo(!mo); }} accessibilityRole="button" accessibilityLabel="Tự nhập số sao" accessibilityState={{ expanded: mo }}
          style={{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: M.diem, boxShadow: BONG.vang }}>
          <IconNet ten="cong" co={20} mau={M.chinh} />
        </Pressable>
      </View>
      {mo ? <ONhap nhan="Số sao" value={st.chu} onChangeText={st.nhap} placeholder={`Từ 1 đến ${soCham(tran)}`} keyboardType="number-pad" maxLength={st.maxLength}
        loi={st.thongBao} autoFocus={st.chu === ""} onSubmitEditing={() => { if (!st.loi) setMo(false); }} /> : null}
    </View>
  );
}
