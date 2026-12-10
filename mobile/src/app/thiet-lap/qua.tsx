// them-s416tfdj «Quà của X» (bước 3/5 Lần đầu; bàn v13 19/11 + bt-mxgxw3v9-1 10/12, kèm them-u60j9p7w / them-x9x2u07e): 3 tab Tất cả · Ba Mẹ mua · Quà nhà.
//  · «Ba Mẹ mua» (voucher AiiCafe, sách AiiLab, Lego — tốn tiền): có số lượng thật (#502) — chưa có ⇒ ＋ vàng; có ⇒ −/＋ và viên «Có N»; hết ⇒ «Mua thêm»;
//    bấm tên ⇒ chi tiết them-hn2754ce (/thiet-lap/qua-mua). +/− đổi số ⇒ POST qua/thu-vien {mau, soLuong:{mã: N}, con}.
//  · «Quà nhà» (không tốn tiền, #1161): KHÔNG đếm số lượng — mỗi dòng «＋» (chọn) / «✓ Đã thêm»; quà nhà con đổi bao nhiêu lần cũng được.
//    Tab «Quà nhà» có form chuẩn «Tạo quà nhà riêng» (lib/form-qua-nha — them-u60j9p7w: Tên · Hình · Giá sao chip + ＋ · không số lượng);
//    tab «Tất cả» có lối «＋ Tạo quà nhà riêng» sang tab đó. Gợi ý + trần sao lấy từ máy chủ (GET qua/goi-y, #1157).
//  · Nút cuối ghi tổng: «Xong, thêm N quà · trả X đ». Quà nhà chọn ⇒ POST qua/thu-vien {mau, con}; quà TRẢ TIỀN mua thêm (chưa có cổng thanh toán)
//    ⇒ bảng «Mua quà qua AiiGrow» rồi đi tiếp. «Để sau, chọn quà sau» ⇒ Chơi bằng sao.
// 7 quà mặc định (N12) máy chủ đã gieo khi tạo Con (qua-bang-gia › gieoQuaMacDinh) — màn này không bỏ chúng.
import { useState, type ReactNode } from "react";
import { router } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { bm } from "@/lib/api";
import { BONG, MEN } from "@/lib/clay";
import { FormQuaNha, taiGoiYQua } from "@/lib/form-qua-nha";
import { DauMan, LienKet } from "@/lib/lan-dau";
import { TheDs } from "@/lib/lan-dau-ds";
import { khoaTenQua, tenVoucher, type NhomThuVien, type MauQua } from "@/lib/s3";
import { layTl } from "@/lib/thiet-lap";
import { MUA_QUA_BAT } from "@/lib/mua-qua";
import { BangTruot, BaoLoi, ChoTai, Chu, F, IconNet, LopMen, M, Man, Nut, useHoanTac, useLam, useTai } from "@/lib/ui";
import { ThanhBuoc5 } from "@/lib/ui-s3";
import { dong, soCham } from "@/lib/voucher-lan-dau";

type Tab = "tat_ca" | "ba_me_mua" | "qua_nha";
type Qua = { id: string; ten: string; sao: number; mau: string | null; loai: string; bat?: boolean };
/** Mã mẫu thư viện ⇒ mã voucher của màn chi tiết (them-hn2754ce). */
const CHI_TIET: Record<string, string> = { aiicafe_20k: "cafe20", aiicafe_50k: "cafe50", aiicafe_100k: "cafe100", sach_aiilab: "sach", workshop_aiilab: "workshop" };
/** Dòng phụ theo bàn: «20.000đ · 200 sao · QR 60 ngày». */
const phuMau = (m: MauQua) => [m.menhGia ? dong(m.menhGia) : null, `${soCham(m.sao)} sao`,
  m.loai === "voucher" && m.ma.startsWith("aiicafe") ? "QR 60 ngày" : m.chiCuoiTuan ? "Thứ 7, Chủ nhật" : m.moTa && !/^Ba Mẹ|^Có tồn/.test(m.moTa) ? m.moTa : m.ma === "lego" ? "còn hàng, hết thì ẩn" : null].filter(Boolean).join(" · ");

export default function ObQua() {
  const tl = layTl();
  const ten = tl.tenCon ?? "con";
  const con = tl.conId;
  // #1047: tắt mua quà ⇒ không tab, chỉ «Quà nhà» (form «Tạo quà nhà riêng» + danh sách)
  const [tab, setTab] = useState<Tab>(MUA_QUA_BAT ? "tat_ca" : "qua_nha");
  const [sl, setSl] = useState<Record<string, number>>({});
  const [hoi, setHoi] = useState(false);
  const { guiCham, noi } = useHoanTac();            // xoá quà đã điền: hoàn tác 8 giây trước khi gửi máy chủ
  const { lam, loi, dangChay, setLoi } = useLam();
  const lt = useLam();      // #996: form tạo quà nhà có lỗi riêng (mất khi sửa tên); «Xong» vẫn chờ khi đang thêm
  const { d, loi: loiTai, matMang, tai } = useTai(async () => {
    const [tv, q, goiY] = await Promise.all([bm.goi<{ nhom: NhomThuVien[] }>(`qua/thu-vien${con ? `?con=${encodeURIComponent(con)}` : ""}`),
      bm.goi<{ ds: Qua[] }>(`qua${con ? `?con=${encodeURIComponent(con)}` : ""}`), taiGoiYQua()]);
    return { nhom: tv.nhom, goiY, rieng: q.ds.filter((x) => !x.mau && x.loai !== "voucher"), daCo: q.ds.filter((x) => x.bat !== false).map((x) => khoaTenQua(x.ten)) };
  });
  const [daXoa, setDaXoa] = useState<string[]>([]);
  const sang = () => router.push("/thiet-lap/gio");
  const dsMua = (MUA_QUA_BAT ? d?.nhom.find((g) => g.ma === "ba_me_mua")?.ds : null) ?? [];
  const dsNha = d?.nhom.find((g) => g.ma === "qua_nha")?.ds ?? [];
  // quà tự tạo trùng tên một dòng thư viện (vd tạo từ gợi ý máy chủ — cùng nguồn goi-y-qua.ts): dòng thư viện đã hiện «✓ Đã thêm» (máy chủ khớp theo tên) ⇒ không vẽ dòng thứ hai
  const rieng = (d?.rieng ?? []).filter((q) => !daXoa.includes(q.id) && !dsNha.some((m) => khoaTenQua(m.ten) === khoaTenQua(q.ten)));
  const dat = (ma: string, n: number) => setSl((x) => ({ ...x, [ma]: Math.max(0, Math.min(99, n)) }));
  // #502: «Ba Mẹ mua» có số lượng — số ban đầu = «Đang có» máy chủ (quà đã thêm từ trước), +/− đặt lại số; quà nhà không đếm
  const goc = (m: MauQua) => m.dangCo ?? (m.daCo ? 1 : 0);   // quà cũ không đếm (dangCo null) = đang có 1, không phải «Hết»
  const soMua = (m: MauQua) => sl[m.ma] ?? goc(m);
  const doiMua = dsMua.filter((m) => soMua(m) !== goc(m));                      // món Ba Mẹ đã đổi số
  const themMua = doiMua.filter((m) => soMua(m) > goc(m));                     // món mua thêm (để tính tiền / số quà)
  const chonNha = dsNha.filter((m) => !m.daCo && (sl[m.ma] ?? 0) > 0);      // quà nhà không đếm: chọn = 1
  const tongQua = themMua.reduce((t, m) => t + soMua(m) - goc(m), 0) + chonNha.reduce((t, m) => t + (sl[m.ma] ?? 0), 0);
  const tongTien = themMua.reduce((t, m) => t + (m.menhGia ?? 0) * (soMua(m) - goc(m)), 0);
  const traTien = themMua.filter((m) => (m.menhGia ?? 0) > 0);
  const xong = () => lam(async () => {
    // quà nhà chọn mới vào kho của con; quà Ba Mẹ mua đổi số ⇒ máy chủ ghi «Đang có: N» (hết = 0 ⇒ ẩn bên Con)
    const vaoNha = chonNha.map((m) => m.ma);
    const mua = doiMua.filter((m) => soMua(m) > 0 || m.daCo);
    const soLuong = Object.fromEntries(mua.map((m) => [m.ma, soMua(m)]));
    const vao = [...vaoNha, ...mua.map((m) => m.ma)];
    if (vao.length) await bm.goi("qua/thu-vien", { mau: vao, ...(mua.length ? { soLuong } : {}), ...(con ? { con } : {}) });
    if (traTien.length) setHoi(true); else sang();
  });
  const cauNut = tongQua ? `Xong, thêm ${tongQua} quà${tongTien ? ` · trả ${dong(tongTien)}` : ""}` : "Xong, sang chơi bằng sao";
  return (
    <Man dau={<DauMan ve="/thiet-lap/mau" phai={<ThanhBuoc5 dang={3} />} />} noi={noi}
      day={<><BaoLoi loi={loi} /><Nut chu={cauNut} rong dangChay={dangChay || lt.dangChay} bam={tongQua ? xong : sang} /><LienKet chu="Để sau, chọn quà sau" bam={() => { if (!dangChay && !lt.dangChay) sang(); }} /></>}>
      <Text accessibilityRole="header" style={{ fontFamily: F.tieu, fontSize: 24, lineHeight: 30, letterSpacing: -0.5, color: M.chu, marginLeft: 4 }}>Quà của {ten}</Text>
      {MUA_QUA_BAT ? <TabQua dang={tab} doi={setTab} /> : null}
      {!d ? <ChoTai loi={loiTai} matMang={matMang} tai={tai} /> : (
        <>
          {tab !== "qua_nha" ? (
            <Nhom ic="the_qua" chu="Ba Mẹ mua" phu="trả tiền · mua thêm được">
              <TheDs le>
                {dsMua.map((m, i) => {
                  const n = soMua(m);
                  const het = !!m.daCo && n === 0;
                  return (
                    <DongChon key={m.ma} i={i} ten={m.ten} phu={phuMau(m)} xem={CHI_TIET[m.ma] ? () => router.push({ pathname: "/thiet-lap/qua-mua", params: { ma: CHI_TIET[m.ma] } }) : undefined}>
                      {het ? <NutChu chu="Mua thêm" nhan={`Mua thêm ${m.ten}`} vang bam={() => dat(m.ma, goc(m) + 1)} /> : n > 0 ? <>
                        <NutTron chu="−" nhan={`Bớt 1 ${m.ten}`} bam={() => dat(m.ma, n - 1)} />
                        <VienDa chu={`Có ${n}`} />
                        <NutTron chu="＋" nhan={`Thêm 1 ${m.ten}`} tat={n >= 9} bam={() => dat(m.ma, n + 1)} />
                      </> : <NutTron chu="＋" nhan={`Thêm ${m.ten}`} bam={() => dat(m.ma, 1)} />}
                    </DongChon>
                  );
                })}
              </TheDs>
            </Nhom>
          ) : null}
          {tab === "qua_nha" ? <FormQuaNha con={con} goiY={d.goiY} daCo={[...d.daCo, ...chonNha.map((m) => khoaTenQua(m.ten))]} lt={lt} ban={dangChay} xoaLoiMan={() => setLoi(null)} xong={tai} /> : null}
          {tab !== "ba_me_mua" ? (
            <Nhom ic="nha" chu="Quà nhà" phu={tab === "qua_nha" ? `${dsNha.length + rieng.length} quà` : "không tốn tiền · đổi mãi được"}>
              <TheDs le>
                {dsNha.map((m, i) => {
                  const da = !!m.daCo || (sl[m.ma] ?? 0) > 0;
                  return (
                    <DongChon key={m.ma} i={i} ten={m.ten} phu={phuMau(m)}>
                      {da ? <VienDa chu="Đã thêm" nhan={m.daCo ? `${m.ten} đã thêm` : `Bỏ chọn ${m.ten}`} bam={m.daCo ? undefined : () => dat(m.ma, 0)} />
                        : <NutTron chu="＋" nhan={`Thêm ${m.ten}`} bam={() => dat(m.ma, 1)} />}
                    </DongChon>
                  );
                })}
                {rieng.map((q, i) => (
                  <DongChon key={q.id} i={dsNha.length + i} ten={tenVoucher(q.ten)} phu={`${soCham(q.sao)} sao`}>
                    {/* quà tự tạo: viên «✓ Đã thêm» chỉ hiện; xoá bằng nút «−» riêng (có hoàn tác 8 giây) — không giấu thao tác xoá trong viên trạng thái */}
                    <VienDa chu="Đã thêm" nhan={`${tenVoucher(q.ten)} đã thêm`} />
                    <NutTron chu="−" nhan={`Xoá quà ${tenVoucher(q.ten)}`} bam={() => { setDaXoa((x) => [...x, q.id]); guiCham(`Đã xoá quà «${tenVoucher(q.ten)}»`, () => {
                      bm.goi(`qua/${q.id}/xoa`, {}).then(() => tai(), () => { setDaXoa((x) => x.filter((y) => y !== q.id)); setLoi(`Chưa xoá được quà «${tenVoucher(q.ten)}», thử lại nhé.`); tai(); });
                    }, () => setDaXoa((x) => x.filter((y) => y !== q.id))); }} />
                  </DongChon>
                ))}
              </TheDs>
              {tab === "tat_ca" ? <NutChu chu="＋ Tạo quà nhà riêng" nhan="Tạo quà nhà riêng" bam={() => setTab("qua_nha")} rong /> : null}
            </Nhom>
          ) : null}
        </>
      )}
      <BangTruot mo={hoi} dong={() => setHoi(false)} tieu="Mua quà qua AiiGrow">
        <Chu co={14.5} mau={M.chu2}>Thanh toán trong app đang được chuẩn bị. Ba Mẹ nhắn AiiGrow để mua {traTien.map((m) => `${soMua(m) - goc(m)} × ${m.ten}`).join(", ")} ({dong(tongTien)}) — quà sẽ nằm sẵn trong kho của con.</Chu>
        <Nut chu="Nhắn AiiGrow" rong bam={() => { setHoi(false); router.push("/ho-tro"); }} />
        <Nut chu="Để sau, đi tiếp" loai="ma" rong bam={() => { setHoi(false); sang(); }} />
      </BangTruot>
    </Man>
  );
}

/** Tab 3 mục (bàn: rãnh lõm, mục đang chọn navy chữ vàng kem). */
function TabQua({ dang, doi }: { dang: Tab; doi: (t: Tab) => void }) {
  const ds: { ma: Tab; chu: string }[] = [{ ma: "tat_ca", chu: "Tất cả" }, { ma: "ba_me_mua", chu: "Ba Mẹ mua" }, { ma: "qua_nha", chu: "Quà nhà" }];
  return (
    <View style={{ flexDirection: "row", gap: 4, padding: 4, minHeight: 52, borderRadius: 26, backgroundColor: M.xamSoft, boxShadow: BONG.lom }} accessibilityRole="tablist">
      {ds.map((x) => {
        const on = x.ma === dang;
        return (
          <Pressable key={x.ma} onPress={() => doi(x.ma)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={[{ flex: 1, minWidth: 0, alignItems: "center", justifyContent: "center", borderRadius: 22 }, on && { backgroundColor: M.chinh, boxShadow: BONG.ngoc }]}>
            <Text numberOfLines={1} style={{ fontFamily: F.rat, fontSize: 14, color: on ? M.diem : M.chu3 }}>{x.chu}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

function Nhom({ ic, chu, phu, children }: { ic: "the_qua" | "nha"; chu: string; phu: string; children: React.ReactNode }) {
  return (
    <View style={{ gap: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 4, marginTop: 4 }}>
        <IconNet ten={ic === "the_qua" ? "the_qua" : "nha"} co={20} mau={M.chinh} />
        <Chu kieu="rat" co={16} style={{ flex: 1 }}>{chu}</Chu><Chu kieu="dam" co={12.5} mau={M.chu3}>{phu}</Chu>
      </View>
      {children}
    </View>
  );
}

/** Một dòng quà ở bước Chọn quà: tên + dòng phụ (bấm ⇒ chi tiết nếu có) + nút bên phải (`children`). */
function DongChon({ i, ten, phu, xem, children }: { i: number; ten: string; phu: string; xem?: () => void; children: ReactNode }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: M.ranh }}>
      <Pressable onPress={xem} disabled={!xem} accessibilityRole={xem ? "button" : undefined} accessibilityLabel={xem ? `Xem chi tiết ${ten}` : undefined} style={{ flex: 1, minWidth: 0, gap: 3 }}>
        <Chu kieu="rat" co={15.5} dong={2}>{ten}</Chu>
        <Chu kieu="dam" co={12.5} mau={M.chu2} dong={2}>{phu}</Chu>
      </Pressable>
      {children}
    </View>
  );
}

/** Nút tròn 44: ＋ vàng kim / − kem. */
function NutTron({ chu, nhan, bam, tat }: { chu: "−" | "＋"; nhan: string; bam: () => void; tat?: boolean }) {
  return (
    <Pressable onPress={bam} disabled={tat} accessibilityRole="button" accessibilityLabel={nhan} hitSlop={4}
      style={[{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", opacity: tat ? 0.4 : 1, overflow: "hidden" },
        chu === "＋" ? { backgroundColor: M.diem, boxShadow: BONG.vang } : { backgroundColor: M.the, boxShadow: BONG.nho }]}>
      {chu === "＋" ? <LopMen men={MEN.vang} bo={22} /> : null}
      <IconNet ten={chu === "＋" ? "cong" : "tru"} co={20} mau={M.chinh} />
    </Pressable>
  );
}

/** Viên navy «✓ Đã thêm» / «✓ Có N» (bàn bt-mxgxw3v9-1). `bam` ⇒ bỏ chọn / xoá (có hoàn tác); không `bam` ⇒ chỉ hiện. */
function VienDa({ chu, nhan, bam }: { chu: string; nhan?: string; bam?: () => void }) {
  return (
    <Pressable onPress={bam} disabled={!bam} accessibilityRole={bam ? "button" : "text"} accessibilityLabel={nhan ?? chu}
      style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 22, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: M.chinh, boxShadow: BONG.ngoc }}>
      <IconNet ten="tick" co={14} mau={M.diem} /><Chu kieu="rat" co={14} mau={M.diem} so>{chu}</Chu>
    </Pressable>
  );
}

/** Nút chữ viên 44 («Mua thêm» vàng kim · «＋ Tạo quà nhà riêng» kem nổi). */
function NutChu({ chu, nhan, bam, vang, rong }: { chu: string; nhan: string; bam: () => void; vang?: boolean; rong?: boolean }) {
  return (
    <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={nhan} hitSlop={4}
      style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 22, alignItems: "center", justifyContent: "center", overflow: "hidden", alignSelf: rong ? "stretch" : undefined,
        backgroundColor: vang ? M.diem : M.the, boxShadow: vang ? BONG.vang : BONG.nho }}>
      {vang ? <LopMen men={MEN.vang} bo={22} /> : null}<Chu kieu="rat" co={14} mau={M.chinh}>{chu}</Chu>
    </Pressable>
  );
}
