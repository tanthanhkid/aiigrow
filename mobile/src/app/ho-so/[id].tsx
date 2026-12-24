// bm2-ho-so «Hồ sơ con» (thiết kế chốt 15/11 #264/#266, bm-gio-ho-so/04): chip đổi con (N9); thẻ đầu ảnh + tên + «9 tuổi · 2 máy» + viên sao (âm = viên
// cảnh báo — lib/so-sao), ô «Hôm nay chơi 42 phút = 42 sao» + «Đang nợ Ba Mẹ 20 sao» + «Xem ›» (⇒ con dùng gì hôm nay); «Cài đặt của X»: «Sao & phút chơi ·
// 1 sao = 1 phút» (⇒ Ví sao — màn Giờ chơi bm2-gio đã bỏ), #302 «Giờ chơi» (giới hạn ngày + mỗi lượt ⇒ /ho-so/<id>/gio-choi), App & web (15/11 #262: bỏ Giờ ngủ, Giờ học)
// («Theo danh sách» / «Mở hết» · Được mở N app), Máy của X (N máy · «iPad cần sửa»), Nhiệm vụ & sao (N việc mỗi ngày); «Về X»: «Sửa hồ sơ · Tên, năm sinh, ảnh» ·
// «PIN vào máy · Đặt lại» luôn hiện (#1306 — trước đây chỉ khi có máy chung, #774) · «Xoá hồ sơ X» chữ đỏ canh giữa (⇒ /ho-so/<id>/xoa, them-canktzlq). #325: theo bm2-ho-so@v22 (thẻ đầu ngọc nhạt). Người trông giúp: xem được mọi dòng, không có «Sửa» / «Xoá».
import { canSuaMay } from "@/lib/trang-thai-may";
import { tomTatGioiHan, type GioiHan } from "@/lib/gioi-han";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { bm, type GiaDinh } from "@/lib/api";
import {
  CAU_TRONG_GIUP, HangViec, mauCon, TieuMuc, tenGoi, quyenToi, soAppDuocMo, tuoiCua, type ConCt, type LuatDem, type NhiemVuMoi,
} from "@/lib/hang-ngay";
import { Avt, ChoTai, Chu, CongTac, Icon, Icon3D, M, Man, NhanMen, Nut, The, useHoanTac, useTai } from "@/lib/ui";
import { saoChep } from "@/lib/luu-tep";
import { HangChonBe } from "@/lib/ui-chung";
import { KHOI, MEN, HERO, KHOI_HERO } from "@/lib/clay";
import { chuPhut } from "@/lib/chu-phut";

type Luat = { ds: LuatDem[] };

export default function HoSoCon() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { d, loi, matMang, tai } = useTai(async () => {
    const [con, g, nv, quyen, luat, gc] = await Promise.all([
      bm.goi<ConCt>(`con/${id}`), bm.goi<GiaDinh>("gia-dinh"),
      bm.goi<{ ds: NhiemVuMoi[] }>("nhiem-vu").catch(() => null), quyenToi(),
      bm.goi<Luat>("luat").catch(() => null),
      bm.goi<{ gioiHanNgayThuong?: number; gioiHanCuoiTuan?: number; phutMoiLuot?: number }>(`con/${id}/gio-choi`).catch(() => null),
    ]);
    // «Được mở N app»: luật Xanh / Vàng (hoc, giai_tri, cho_phep) của con này hoặc chung cả nhà (N3)
    const duocMo = luat ? soAppDuocMo(luat.ds, id) : null;
    // #302: giới hạn ngày + mỗi lượt (máy chủ cũ không có trường ⇒ ẩn hàng «Giờ chơi»)
    const gioiHan = gc && gc.gioiHanNgayThuong !== undefined
      ? { ngayThuong: gc.gioiHanNgayThuong, cuoiTuan: gc.gioiHanCuoiTuan ?? 0, moiLuot: gc.phutMoiLuot ?? 0 } : null;
    return { con, g, nv: nv?.ds.filter((x) => x.bat && (!x.giao_cho || x.giao_cho === id)) ?? null, trongGiup: quyen === "trong_giup", duocMo, gioiHan };
  });
  // M6: mã liên kết AiiRob «<family_id>.<child_id>» — thiết kế 05/11 không nói ⇒ giữ (không có mã thì Ba Mẹ không nối được AiiRob).
  // Tải riêng: lỗi thì chỉ ẩn mục này, không hỏng cả màn.
  const lk = useTai(() => bm.goi<{ ma: string }>(`con/${id}/lien-ket-aiirob`));
  const { bao, noi } = useHoanTac();
  // #1136: «Hỏi con về nhiệm vụ khi mở máy» — lật ngay trên màn, lưu xong mới mở khoá công tắc; lỗi ⇒ trả về như cũ + báo
  const [hoi, setHoi] = useState<{ bat: boolean; luu: boolean } | null>(null);
  const doiHoi = (v: boolean) => {
    setHoi({ bat: v, luu: true });
    bm.goi(`con/${id}/hoi-nhiem-vu`, { bat: v })
      .then(() => { setHoi({ bat: v, luu: false }); bao(v ? "Đã bật — mở máy là hỏi con về nhiệm vụ" : "Đã tắt hỏi nhiệm vụ khi mở máy"); })
      .catch((e: { message?: string }) => { setHoi({ bat: !v, luu: false }); bao(e?.message || "Chưa lưu được — thử lại nhé"); });
  };
  if (!d) return <Man lui={{ chu: "Cả nhà" }} tieu="Hồ sơ con"><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const c = d.con;
  const thu = Math.max(0, d.g.con.findIndex((x) => x.id === id));
  const mau = mauCon(c.avatar, thu);
  const tuoi = tuoiCua(c.namSinh);
  const cg = d.g.con.find((x) => x.id === id);
  // #903: đã chơi hôm nay của bộ số (gia-dinh › con[] › so) — cùng số Trang chủ, ví, app Con; máy chủ cũ: gia-dinh › phutChoi
  const phutHomNay = cg ? (cg.so ? cg.so.daChoi : cg.phutChoi ?? null) : null;
  const canSua = c.may.filter(canSuaMay);
  return (
    <Man lui={{ chu: "Cả nhà", ve: "/cai-dat" }} tieu="Hồ sơ con" tai={() => { tai(); lk.tai(); }} noi={noi}>
      {d.g.con.length > 1 ? <HangChonBe ds={d.g.con.map((x) => ({ ...x, ten: tenGoi(x.ten) }))} chon={id} doi={(x) => x && router.replace(`/ho-so/${x.id}` as never)} /> : null}

      {/* thẻ đầu .hs (#1306, bm2-ho-so 14/12 «Thẻ bé gọn»): hero navy thấp — ảnh 40 + tên 18 cùng một dòng với «9 tuổi · 2 máy» (vàng); ô «Hôm nay chơi …» cao 44 */}
      <View style={{ gap: 8, paddingVertical: 10, paddingHorizontal: 12, borderRadius: 22, overflow: "hidden", ...KHOI_HERO }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 40 }}>
          <Avt ten={c.ten} mau={mau} co={40} con={c} toi />
          <View style={{ flex: 1, minWidth: 0, flexDirection: "row", alignItems: "baseline", gap: 8 }}>
            <Chu kieu="rat" co={18} dong={1} mau={HERO.chu} style={{ flexShrink: 1 }}>{c.ten}</Chu>
            <Chu kieu="dam7" co={12.5} dong={1} mau={HERO.phu} style={{ flexShrink: 0 }}>{[tuoi ? `${tuoi} tuổi` : null, `${c.may.length} máy`].filter(Boolean).join(" · ")}</Chu>
          </View>
        </View>
        {/* ô «Hôm nay chơi 42 phút = 42 sao» + dòng nợ (cam); «Xem ›» = con dùng gì hôm nay */}
        <NhanMen onPress={() => router.push(`/da-dung/${id}` as never)} accessibilityRole="button" accessibilityLabel={`Xem ${c.ten} dùng gì hôm nay`} muc="khoi" sang men={MEN.sang}
          style={[{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingVertical: 4, paddingHorizontal: 12, borderRadius: 14, backgroundColor: M.the }, KHOI.heroThe]}>
          <View style={{ flex: 1, gap: 2 }}>
            <Chu kieu="dam" co={13} mau={M.chu2} dong={1} so>{phutHomNay !== null
              ? <>Hôm nay chơi <Chu kieu="rat" co={16} so>{chuPhut(phutHomNay)}</Chu></>
              : "1 sao = 1 phút chơi"}</Chu>
          </View>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingLeft: 10, borderLeftWidth: 1, borderLeftColor: M.vien }}>
            <Icon3D ten="laptop" co={18} mau={M.chu2} />
            <Chu kieu="rat" co={12.5} mau={M.chu2}>Xem ›</Chu>
          </View>
        </NhanMen>
      </View>

      <TieuMuc chu={`Cài đặt của ${tenGoi(c.ten)}`} />
      <The dem style={{ paddingVertical: 4 }}>
        {/* thiết kế .lg: tên mục bên trái, giá trị (1–2 dòng nhỏ) canh phải + › */}
        <HangViec dau ic="dongho" mau="cam" tieu="Sao & phút chơi" phai={<GiaPhai tren="1 sao = 1 phút" />} bam={() => router.push(`/vi/${id}` as never)} />
        {d.gioiHan ? <HangViec ic="dong_ho_cat" mau="cam" tieu="Giờ chơi mỗi ngày" phu={tomTat(d.gioiHan)}
          bam={() => router.push(`/ho-so/${id}/gio-choi` as never)} /> : null}
        <HangViec ic="laptop" mau="xam" tieu={`Máy của ${tenGoi(c.ten)}`}
          phai={<GiaPhai tren={c.may.length ? `${c.may.length} máy` : "Chưa ghép"} duoi={canSua.length ? `${canSua.map((m) => m.ten.replace(/ của .*$/, "")).join(", ")} cần sửa` : undefined} canh={!!canSua.length} />}
          bam={() => router.push(`/may?con=${id}` as never)} />
        {/* #1136: máy chủ cũ không có trường ⇒ ẩn hàng; mặc định TẮT; Người trông giúp chỉ xem */}
        {c.hoiNhiemVu !== undefined ? <HangViec ic="sach" mau="xanh" tieu="Hỏi con về nhiệm vụ khi mở máy"
          phu={`Mở máy là ${tenGoi(c.ten)} được hỏi còn nhiệm vụ nào chưa làm. Câu trả lời ở Nhật ký.`}
          phai={d.trongGiup ? <Chu kieu="dam7" co={12.5} mau={M.chu2}>{(hoi?.bat ?? c.hoiNhiemVu) ? "Bật" : "Tắt"}</Chu>
            : <CongTac bat={hoi?.bat ?? c.hoiNhiemVu} tat={!!hoi?.luu} nhan={`Hỏi ${tenGoi(c.ten)} về nhiệm vụ khi mở máy`} doi={doiHoi} />} /> : null}
      </The>

      {lk.d ? (
        <The dem style={{ gap: 10 }}>
          <HangViec dau ic="sach" mau="xanh" tieu="Liên kết AiiRob" phu={`AiiRob là app học cùng robot Rob của AiiLab, có tiếng Anh và nhiều khoá khác (không bắt buộc). Nếu ${c.ten} học trên AiiRob: bấm «Sao chép mã», dán vào AiiRob. Bài đạt sẽ tự cộng sao cho ${c.ten}.`} />
          <Nut chu="Sao chép mã" nho loai="vien" rong bam={() => saoChep(lk.d!.ma).then((ok) => ok && bao("Đã sao chép mã — dán vào AiiRob"))} />
        </The>
      ) : null}

      <TieuMuc chu={`Về ${tenGoi(c.ten)}`} />
      {d.trongGiup ? <Chu co={13.5} mau={M.chu3} style={{ marginHorizontal: 4 }}>{CAU_TRONG_GIUP}</Chu> : (
        <The dem style={{ paddingVertical: 4 }}>
          <HangViec dau ic="but" mau="lam" tieu="Sửa hồ sơ" phu="Tên, năm sinh, ảnh" bam={() => router.push(`/ho-so/sua?id=${id}` as never)} />
          {/* #1306: PIN luôn hiện ở ngoài (Ba Mẹ phải thấy), không còn trong màn Sửa hồ sơ */}
          <HangViec ic="mo_khoa" mau="xanh" tieu="PIN vào máy" phu={c.coPin ? "Con nhập khi mở máy" : "Chưa đặt · chạm tên là vào thẳng"}
            phai={<View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><Chu kieu="rat" co={14} mau={M.chinhInk}>{c.coPin ? "Đặt lại" : "Đặt PIN"}</Chu><Icon ten="phai" mau={M.oNhap} co={18} /></View>}
            nhanDoc={c.coPin ? `Đặt lại PIN vào máy của ${c.ten}` : `Đặt PIN vào máy cho ${c.ten}`}
            bam={() => router.push(`/ho-so/${id}/pin` as never)} />
        </The>
      )}
      {/* .xoa: chữ đỏ canh giữa dưới thẻ «Về X» */}
      {d.trongGiup ? null : (
        <Pressable onPress={() => router.push(`/ho-so/${id}/xoa` as never)} accessibilityRole="button"
          style={{ minHeight: 46, alignItems: "center", justifyContent: "center", marginTop: 4 }}>
          <Chu kieu="rat" co={14} mau={M.loi} dong={1}>{`Xoá hồ sơ ${c.ten}`}</Chu>
        </Pressable>
      )}

    </Man>
  );
}

/** Giá trị bên phải hàng cài đặt (thiết kế: 12.5/700 xám, dòng dưới cam khi «cần sửa») + mũi tên. */
/** #658: cùng lời với form «Giờ chơi» (0 = không giới hạn, không ghi «0 phút»). */
const tomTat = (g: GioiHan) => { const t = tomTatGioiHan(g); return t.duoi ? `${t.tren} · ${t.duoi}` : t.tren; };

function GiaPhai({ tren, duoi, canh }: { tren: string; duoi?: string; canh?: boolean }) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6, maxWidth: "58%" }}>
      <View style={{ alignItems: "flex-end", flexShrink: 1 }}>
        <Chu kieu="dam7" co={12.5} mau={M.chu2} dong={1}>{tren}</Chu>
        {duoi ? <Chu kieu="dam7" co={12.5} mau={canh ? M.canh : M.chu3} dong={1}>{duoi}</Chu> : null}
      </View>
      <Icon ten="phai" mau={M.oNhap} co={18} />
    </View>
  );
}
