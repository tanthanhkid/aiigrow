// them-79kgpij8@v4 «Sửa quà» / «Tự đặt quà nhà» (bàn 17/11; thiết kế chốt 06/11, L14) + bảng «Xoá quà X?» (them-t49meex8@v2): tên, hình (4–8 ô), giá −/+ 10 sao
// («Bảo Anh làm đủ việc được khoảng 60 sao/ngày → 2 ngày đổi được»), điều kiện bật/tắt (chỉ đổi cuối tuần · tối đa mỗi tháng N lần · số lượng có sẵn ·
// Ba Mẹ xác nhận khi trao), «Áp cho» từng Con, «Lưu quà X», «Xoá quà này». Tạo = POST qua {loai: qua, …}; sửa = POST qua/:id; xoá = POST qua/:id/xoa
// (phiếu đang giữ sao ⇒ hoàn sao cho con). docs/API.md «S3».
// #1163 (bàn f0fnp733 «Tự đặt quà nhà» · 79kgpij8 «Sửa quà»): form chuẩn quà nhà — Tên (+ chip gợi ý GET qua/goi-y khi tạo mới) · Hình · Giá chip + «＋» (#1132: HangSao
// chung form Thiết lập con; trần 9.999 chung máy chủ) · dòng «Con đổi bao nhiêu lần cũng được» khi không giới hạn tháng · KHÔNG số lượng (dòng «Có hạn số quà» chỉ còn ở quà
// Ba Mẹ mua đang đếm). Lùi / lưu / xoá ⇒ về thẳng tab «Việc & quà › Quà» của bé đang xem (lib/ve-tab-qua).
import { useState, type ReactNode } from "react";
import { useLocalSearchParams } from "expo-router";
import { Pressable, View } from "react-native";
import { bm, type GiaDinh } from "@/lib/api";
import { KHOI } from "@/lib/clay";
import { tenGoi, type NhiemVuMoi } from "@/lib/hang-ngay";
import { cauNgayDoi, HINH_CHON, icQua, khoaTenQua, saoMoiNgay, thanSuaQua, TRAN_SAO_QUA, type QuaS3 } from "@/lib/s3";
import { veTabQua } from "@/lib/ve-tab-qua";
import { GiaSao } from "@/lib/ui-s3";
import { HangSao } from "@/lib/form-qua-nha";
import { useSaoTu } from "@/lib/sao-tu-nhap";
import { HoiLai } from "@/lib/ui-chung";
import { BaoLoi, baoKhiVe, ChoTai, Chips, Chu, CongTac, Icon3D, M, Man, NhanMen, Nut, ONhap, The, useLam, useTai, type TenIcon } from "@/lib/ui";

const SO_LAN = [1, 2, 4, 8];

/** Một dòng điều kiện: tên + dòng phụ, công tắc bên phải; `duoi` = chọn số khi bật. */
function DongDk({ tieu, phu, bat, doi, dau, duoi }: { tieu: string; phu: string; bat: boolean; doi: (v: boolean) => void; dau?: boolean; duoi?: ReactNode }) {
  return (
    <View style={{ paddingVertical: 12, paddingHorizontal: 14, borderTopWidth: dau ? 0 : 1, borderTopColor: M.vien, gap: 10 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}><Chu kieu="rat" co={15}>{tieu}</Chu><Chu co={13} mau={M.chu3}>{phu}</Chu></View>
        <CongTac bat={bat} doi={doi} nhan={tieu} />
      </View>
      {bat && duoi ? duoi : null}
    </View>
  );
}

export default function SuaQua() {
  const { id, con: conSan } = useLocalSearchParams<{ id?: string; con?: string }>();
  const { d, loi, matMang, tai } = useTai(async () => {
    const [qua, g, nv, gy] = await Promise.all([bm.goi<{ ds: QuaS3[]; tranSao?: number }>("qua"), bm.goi<GiaDinh>("gia-dinh"), bm.goi<{ ds: NhiemVuMoi[] }>("nhiem-vu").catch(() => null),
      // #1163: gợi ý quà nhà + trần sao — một nguồn ở máy chủ (#1157); máy chủ cũ (404) ⇒ không chip gợi ý, trần mặc định
      id ? null : bm.goi<{ tranSao?: number; ds: { ten: string }[] }>("qua/goi-y").catch(() => null)]);
    return { q: id ? qua.ds.find((x) => x.id === id) ?? null : null, ds: qua.ds, con: g.con, nv: nv?.ds ?? [],
      goiY: (gy?.ds ?? []).map((x) => x.ten), tranSao: gy?.tranSao ?? qua.tranSao ?? TRAN_SAO_QUA };
  });
  const [ten, setTen] = useState<string | null>(null);
  const [hinh, setHinh] = useState<string | null | undefined>(undefined);
  const [sao, setSao] = useState<number | null>(null);
  const [cuoiTuan, setCuoiTuan] = useState<boolean | null>(null);
  const [toiDa, setToiDa] = useState<number | null | undefined>(undefined);
  const [tonKho, setTonKho] = useState<number | null | undefined>(undefined);
  const [xacNhan, setXacNhan] = useState<boolean | null>(null);
  const [apCho, setApCho] = useState<string[] | null>(null);
  const [batLai, setBatLai] = useState<boolean | null>(null);
  const [xoa, setXoa] = useState(false);
  const st = useSaoTu(d?.tranSao ?? TRAN_SAO_QUA);
  const { lam, loi: loiLam, dangChay, setLoi } = useLam();
  const tieu = id ? "Sửa quà" : "Tự đặt quà nhà";
  const lui = { chu: "", bam: () => veTabQua(conSan) };
  if (!d) return <Man lui={lui} tieu={tieu}><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const q = d.q;
  if (id && !q) {
    return (
      <Man lui={lui} tieu={tieu}>
        <Chu co={14.5} mau={M.chu2}>Quà này không còn — có thể đã bị xoá trên máy khác.</Chu>
        <Nut chu="Về danh sách quà" loai="vien" rong bam={() => veTabQua(conSan)} />
      </Man>
    );
  }
  const moiCon = d.con.map((c) => c.id);
  // chip gợi ý: bỏ tên quà đang bật đã có (cùng khoá tên với kiểm trùng)
  const goiY = d.goiY.filter((x) => !d.ds.some((y) => y.bat && khoaTenQua(y.ten) === khoaTenQua(x))).slice(0, 8);
  const t = ten ?? q?.ten ?? "";
  // quà cũ chưa có hình (cột mới) ⇒ giữ null, icon vẫn đoán theo tên; chỉ gửi hình khi Ba Mẹ chọn. Quà mới mặc định «kem».
  const h = hinh === undefined ? (q ? q.hinh : "kem") : hinh;
  const s0 = sao ?? q?.sao ?? 100;
  const s = st.dung(s0);
  const ct = cuoiTuan ?? q?.chiCuoiTuan ?? false;
  const td = toiDa === undefined ? q?.toiDaThang ?? null : toiDa;
  const tk = tonKho === undefined ? q?.tonKho ?? null : tonKho;
  const xn = xacNhan ?? q?.canXacNhan ?? false;
  // #1163: quà Ba Mẹ đang cất (mờ «Ba Mẹ cất» ở tab Quà) ⇒ «Sửa» có công tắc bật lại cho con (POST qua/:id {bat}; máy chủ kiểm trùng tên khi bật lại)
  const bt = batLai ?? q?.bat ?? true;
  const ap = apCho ?? (q?.apCho ?? (conSan && !q ? [conSan] : moiCon));
  // «Bảo Anh làm đủ việc được khoảng 60 sao/ngày → 2 ngày đổi được» — theo Con đang xem (hoặc Con đầu tiên được áp)
  const conXem = d.con.find((c) => c.id === conSan) ?? d.con.find((c) => ap.includes(c.id)) ?? d.con[0];
  const ghi = conXem ? cauNgayDoi(conXem.ten, s, saoMoiNgay(d.nv, conXem.id)) : null;
  // #964: trùng tên quà đang bật cho cùng con (không phân biệt hoa thường, dấu cách) ⇒ báo ngay tại ô, chặn Lưu (máy chủ cũng chặn)
  const k = khoaTenQua(t);
  const doiTen = !q || k !== khoaTenQua(q.ten) || (bt && !q.bat);
  const trung = k && doiTen ? d.ds.find((x) => x.bat && x.id !== q?.id && khoaTenQua(x.ten) === k && (ap.length === moiCon.length || !x.apCho || x.apCho.some((c) => ap.includes(c)))) : undefined;
  const ok = t.trim().length > 0 && ap.length > 0 && !st.loi && !trung;
  const hinhDs = [...new Set([...(h ? [h] : []), ...HINH_CHON])];
  const icHienTai = icQua({ hinh: h, loai: q?.loai ?? "qua", ten: t });
  const luu = () => lam(async () => {
    const than = thanSuaQua({ ten: t, sao: s, hinh: h, chiCuoiTuan: ct, toiDa: td, tonKho: tk, canXacNhan: xn, apCho: ap, moiCon }, !q);
    if (q) await bm.goi(`qua/${q.id}`, q.bat !== bt ? { ...than, bat: bt } : than);
    else await bm.goi("qua", than);
    baoKhiVe(q ? `Đã lưu quà «${t.trim()}»` : `Đã thêm quà «${t.trim()}» · ${s} sao`);
    veTabQua(conSan);
  });
  const xoaQua = () => lam(async () => {
    if (!q) return;
    const r = await bm.goi<{ hoanPhieu?: number; hoanSao?: number }>(`qua/${q.id}/xoa`, {});
    setXoa(false);
    baoKhiVe(r.hoanSao ? `Đã xoá quà «${q.ten}» · hoàn ${r.hoanSao} sao cho con` : `Đã xoá quà «${q.ten}»`);
    veTabQua(conSan);
  });
  return (
    <Man lui={lui} tieu={tieu}
      day={<><BaoLoi loi={xoa ? null : loiLam} />
        <Nut chu={`Lưu quà ${t.trim() || ""}`.trim()} rong dangChay={dangChay} tat={!ok} bam={luu} />
        {/* thiết kế 79kgpij8: «Xoá quà này» là nút chữ đỏ */}
        {q ? <Pressable onPress={() => setXoa(true)} accessibilityRole="button" style={({ pressed }) => [{ minHeight: 44, alignItems: "center", justifyContent: "center" }, pressed && { opacity: 0.6 }]}>
          <Chu kieu="rat" co={15} mau={M.huy}>Xoá quà này</Chu></Pressable> : null}</>}>
      <ONhap nhan="Tên quà" value={t} onChangeText={(v) => { setLoi(null); setTen(v); }} placeholder="Đi ăn kem" maxLength={60} loi={trung ? `Đã có quà «${trung.ten}» — đặt tên khác nhé` : null} />
      {/* bàn f0fnp733: tạo mới có hàng chip gợi ý dưới ô tên (bỏ tên con đã có) */}
      {!q && goiY.length ? <Chips ds={goiY.map((x) => ({ gia: x, chu: x }))} chon={goiY.includes(t.trim()) ? [t.trim()] : []} doi={(v) => { setLoi(null); setTen(v); }} /> : null}

      <View style={{ gap: 8 }}>
        <Chu kieu="rat" co={14} style={{ paddingHorizontal: 4 }}>Hình quà</Chu>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 10 }} accessibilityRole="radiogroup">
          {hinhDs.map((x) => {
            const on = h ? x === h : icQua({ hinh: x, loai: "qua" }) === icHienTai;
            return (
              <NhanMen key={x} onPress={() => setHinh(x)} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={`Hình ${x}`} muc="chip" sang={!on}
                style={[{ flexBasis: "21%", flexGrow: 1, height: 64, borderRadius: 20, alignItems: "center", justifyContent: "center", backgroundColor: on ? M.chonSoft : M.the },
                  on ? { boxShadow: `0px 0px 0px 2.5px ${M.chinh}` } : KHOI.nho]}>
                <Icon3D ten={icQua({ hinh: x, loai: "qua" }) as TenIcon} co={38} />
              </NhanMen>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <Chu kieu="rat" co={14} style={{ paddingHorizontal: 4 }}>Giá</Chu>
        <HangSao muc={[...new Set([50, 100, 200, 300, s0])].sort((x, y) => x - y)} gia={s0} doi={setSao} st={st} tran={d.tranSao} />
        {/* bàn 79kgpij8 / f0fnp733: quà nhà không có số lượng — không giới hạn tháng thì nói rõ «Con đổi bao nhiêu lần cũng được» */}
        {!td || ghi ? <Chu co={13} mau={M.chu3} style={{ paddingHorizontal: 4 }}>{[td ? null : "Con đổi bao nhiêu lần cũng được.", ghi].filter(Boolean).join(" ")}</Chu> : null}
      </View>

      <View style={{ gap: 8 }}>
        <Chu kieu="rat" co={14} style={{ paddingHorizontal: 4 }}>Điều kiện</Chu>
        <The sat>
          {q && !q.bat ? <DongDk dau tieu="Con thấy quà này" phu={bt ? "Bật lại · con đổi được như trước" : "Ba Mẹ đang cất · con không thấy"} bat={bt} doi={setBatLai} /> : null}
          <DongDk dau={!q || q.bat} tieu="Chỉ đổi cuối tuần" phu="Thứ 7 và Chủ nhật" bat={ct} doi={setCuoiTuan} />
          <DongDk tieu="Mỗi tháng đổi được" phu={td ? `${td} lần · bấm để đổi số` : "Con đổi bao nhiêu lần cũng được"} bat={!!td} doi={(v) => setToiDa(v ? td ?? 4 : null)}
            duoi={<Chips ds={[...new Set([...SO_LAN, td ?? 4])].sort((a, b) => a - b).map((n) => ({ gia: n, chu: `${n} lần` }))} chon={[td ?? 4]} doi={(n) => setToiDa(n)} />} />
          {/* #1163: quà nhà không đếm số lượng — dòng này chỉ còn cho quà Ba Mẹ mua đang đếm (tonKho có số) */}
          {q?.tonKho != null ? <DongDk tieu="Có hạn số quà" phu={tk !== null ? `Còn ${tk} · hết thì con không đổi được` : "Hết thì con không đổi được"} bat={tk !== null} doi={(v) => setTonKho(v ? tk ?? 1 : null)}
            duoi={
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Nut chu="−" nho loai="vien" tat={(tk ?? 0) <= 0} bam={() => setTonKho(Math.max(0, (tk ?? 1) - 1))} nhanDoc="Bớt 1" />
                <Chu kieu="rat" co={18} so style={{ minWidth: 40, textAlign: "center" }}>{String(tk ?? 0)}</Chu>
                <Nut chu="+" nho loai="vien" bam={() => setTonKho(Math.min(999, (tk ?? 0) + 1))} nhanDoc="Thêm 1" />
              </View>
            } /> : null}
          <DongDk tieu="Ba Mẹ xác nhận khi trao" phu="Sao trừ lúc con đổi · từ chối thì hoàn" bat={xn} doi={setXacNhan} />
        </The>
      </View>

      {!d.con.length ? <Chu kieu="dam" co={13.5} mau={M.loi}>Thêm hồ sơ con trước (Cả nhà › Thêm con), rồi đặt quà cho con.</Chu> : null}
      {d.con.length ? (
        <View style={{ gap: 8 }}>
          <Chu kieu="rat" co={14} style={{ paddingHorizontal: 4 }}>Áp cho</Chu>
          <Chips ds={d.con.map((c) => ({ gia: c.id, chu: c.ten }))} chon={ap}
            doi={(cid) => setApCho(ap.includes(cid) ? ap.filter((x) => x !== cid) : [...ap, cid])} />
          {!ap.length ? <Chu kieu="dam" co={13} mau={M.loi}>Chọn ít nhất một con.</Chu> : null}
        </View>
      ) : null}

      {/* thiết kế t49meex8: HoiLai dùng chung — thẻ quà · hình · tên · «Áp cho …» · giá sao; nút đỏ nêu quà, «Giữ lại» */}
      <HoiLai mo={xoa} dong={() => setXoa(false)} tieu={`Xoá quà ${q?.ten ?? ""}?`} phu="Con sẽ không thấy quà này trên máy nữa. Sao con đã có không bị mất."
        nutDo={`Xoá quà ${q?.ten ?? ""}`} lamDo={xoaQua} dangChay={dangChay} loi={loiLam}
        the={q ? (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 44, height: 44, borderRadius: 15, backgroundColor: M.xamSoft, alignItems: "center", justifyContent: "center" }}><Icon3D ten={icQua(q) as TenIcon} co={28} /></View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Chu kieu="rat" co={15}>{q.ten}</Chu>
              <Chu kieu="dam" co={12.5} mau={M.chu3} dong={1}>{`Áp cho ${d.con.filter((c) => (q.apCho ?? moiCon).includes(c.id)).map((c) => tenGoi(c.ten)).join(", ") || "cả nhà"}`}</Chu>
            </View>
            <GiaSao n={q.sao} />
          </View>
        ) : undefined}>
        {q?.dangGiu ? <Chu co={14} mau={M.chu2}>{`${q.dangGiu} phiếu đang chờ trao sẽ được huỷ và hoàn sao cho con.`}</Chu> : null}
      </HoiLai>
    </Man>
  );
}
