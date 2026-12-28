// #1463 «Kế hoạch của con» phía Ba Mẹ: duyệt (chọn sao mỗi lần, bỏ bớt việc), nhờ con sửa, xem con đã đổi gì, theo dõi khi con đang làm.
// Vào từ thông báo đẩy, thẻ ở Hôm nay, tab Việc & quà, chuông (lib/ke-hoach › denMuc). Luật tính và chữ: lib/ke-hoach.ts; hợp đồng máy chủ: docs/API-KE-HOACH.md.
// `xem` = bản ĐANG HIỆN trên màn, tách khỏi bản vừa tải: con gửi bản mới thì báo «Con vừa sửa kế hoạch», không tự đổi dưới tay Ba Mẹ; mọi lần gửi đều kèm `ban` của `xem`.
import { useCallback, useEffect, useState } from "react";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import { BackHandler, Pressable, View } from "react-native";
import { bm, LoiApi } from "@/lib/api";
import { BONG, HERO, KHOI } from "@/lib/clay";
import { quyenToi, SaoVien, tenGoi, TieuMuc } from "@/lib/hang-ngay";
import {
  boViec, buocManXem, cacLanSua, cachKhoe, cauNutDuyet, doiSao, duocBo, duocGuiSua, khoangGon, layLai, phuViec, saoCua, tenGan, tenLoai, thanDuyet, thuNgay, tienDo,
  tienDoViec, tongToiDa, type KeHoach, type SaoChon, type ViecKh,
} from "@/lib/ke-hoach";
import { xemViecCuaCon } from "@/lib/nv-tab";
import { soVN } from "@/lib/so-sao";
import { Bao, BangTruot, BaoLoi, ChoTai, Chu, gioPhut, Icon, M, Man, Nhan, Nut, ONhap, Rob, The, useLam, useTai } from "@/lib/ui";

const TAI_LAI_MS = 20_000;
type Tra = { keHoach: KeHoach };

export default function ManKeHoach() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <NoiDung key={id} id={id} />;   // mở thông báo của kế hoạch khác khi đang ở đây ⇒ dựng lại từ đầu, không lẫn sao đã chọn
}

function NoiDung({ id }: { id: string }) {
  const { d, loi, matMang, tai, setD } = useTai(async () => {
    const [r, quyen] = await Promise.all([bm.goi<Tra>(`ke-hoach/${id}`), quyenToi()]);
    return { k: r.keHoach, quyen };
  });
  const [xem, setXem] = useState<KeHoach | null>(null);
  const [chon, setChon] = useState<SaoChon>({});
  const [bo, setBo] = useState<readonly string[]>([]);
  const [sua, setSua] = useState<readonly string[] | null>(null);   // các việc cần sửa; khác null = đang ở khung «Nhờ con sửa»
  const [loiNhan, setLoiNhan] = useState("");        // giữ khi lùi về khung duyệt hoặc xem bản mới: Ba Mẹ không phải gõ lại
  const [banMoi, setBanMoi] = useState(0);           // số bản mới nhất máy chủ báo qua 409 da_sua_ban_moi
  const [anTam, setAnTam] = useState(0);             // Ba Mẹ đã đóng tấm «Con vừa sửa» của bản này: không bật lại mỗi lần tự tải, còn dòng «Có bản mới»
  const [vuaDuyet, setVuaDuyet] = useState(false);
  const [nguoiKhac, setNguoiKhac] = useState<string | null>(null);
  const { lam, loi: loiLam, dangChay, setLoi } = useLam();

  const buoc = !d || d.k === xem ? "giu" : xem ? buocManXem(xem, d.k) : "thay";
  if (d && buoc === "thay") {
    if (xem && xem.ban !== d.k.ban) {                // bản khác: lựa chọn trên danh sách việc cũ không còn đúng (việc có thể đã mất)
      setBo([]);
      setSua(null);
      setLoiNhan("");
      if (d.k.trangThai === "cho_duyet") setNguoiKhac(null);   // câu «… đã nhờ con sửa» là chuyện của bản trước; vừa có người duyệt thì vẫn phải nói
    }
    setXem(d.k);
  }

  const cho = xem?.trangThai === "cho_duyet";
  const conDoi = cho || xem?.trangThai === "can_sua";
  useFocusEffect(useCallback(() => {                 // chưa ngã ngũ: biết sớm con vừa sửa / người lớn kia đã duyệt
    if (!conDoi) return;
    const t = setInterval(tai, TAI_LAI_MS);
    return () => clearInterval(t);
  }, [conDoi, tai]));
  const dangSua = !!sua && cho;
  useEffect(() => {                                  // nút lùi của Android: từ «Nhờ con sửa» về khung duyệt, không rời màn
    if (!dangSua) return;
    const h = BackHandler.addEventListener("hardwareBackPress", () => { setSua(null); return true; });
    return () => h.remove();
  }, [dangSua]);

  if (!d || !xem) return <Man lui={{ chu: "Quay lại" }} tieu="Kế hoạch của con"><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;

  const k = xem, ten = tenGoi(k.tenCon), baMe = d.quyen === "ba_me";
  const banBiet = Math.max(banMoi, buoc === "hoi" ? d.k.ban : 0), conBanMoi = cho && banBiet > k.ban;
  const moTam = conBanMoi && anTam !== banBiet;

  /** Gửi một quyết định; lỗi do kế hoạch đã đổi ở nơi khác thì tải lại để màn nói đúng sự thật, không để «Đã duyệt» giả. */
  const gui = (duong: "duyet" | "nho-sua", than: object) => lam(async () => {
    setNguoiKhac(null);
    try {
      const r = await bm.goi<Tra>(`ke-hoach/${k.id}/${duong}`, than);
      setD({ k: r.keHoach, quyen: d.quyen });
      setXem(r.keHoach);
      setVuaDuyet(duong === "duyet");
      setSua(null);
      setLoiNhan("");
    } catch (e) {
      if (!(e instanceof LoiApi)) throw e;
      if (e.ma === "da_sua_ban_moi") { setAnTam(0); setBanMoi(Math.max(k.ban + 1, Number(e.them?.ban) || 0)); return; }
      if (e.ma === "da_xu_ly") {                     // laToi: lần bấm trước đã tới máy chủ mà mất phản hồi ⇒ chính là thành công
        if (e.them?.laToi === true) setVuaDuyet(e.them.trangThai === "da_duyet"); else setNguoiKhac(e.message);
        await tai();
        return;
      }
      if (e.ma === "het_han") await tai();
      throw e;
    }
  });
  const duyet = () => { if (conBanMoi) { setAnTam(0); return; } void gui("duyet", thanDuyet(k, chon, bo)); };
  const guiSua = () => {
    if (!sua) return;
    if (conBanMoi) { setAnTam(0); return; }
    void gui("nho-sua", { ban: k.ban, viec: sua, loiNhan: loiNhan.trim() });
  };
  /** Luôn lấy bản mới nhất từ máy chủ. Giữ sao đã chọn theo từng việc; việc đã bỏ và việc cần sửa thì chọn lại vì con vừa đổi danh sách.
   *  Về khung duyệt để thấy con đổi gì; lời nhắn đang gõ còn nguyên khi mở lại «Nhờ con sửa». */
  const xemBanMoi = () => lam(async () => {
    const r = await bm.goi<Tra>(`ke-hoach/${k.id}`);
    setD({ k: r.keHoach, quyen: d.quyen });
    setXem(r.keHoach);
    setBo([]);
    setSua(null);
    setNguoiKhac(null);
  });
  const dongTam = () => { setAnTam(banBiet); setLoi(null); };
  const veViec = () => xemViecCuaCon(k.con);

  const tam = (
    <BangTruot mo={moTam} dong={dongTam} tieu="Con vừa sửa kế hoạch" giua dauBang={<View style={{ alignItems: "center" }}><Rob ten="chi" co={110} /></View>}>
      <Chu kieu="dam" co={15} mau={M.chu2} style={{ textAlign: "center" }}>{baMe ? "Bản Ba Mẹ đang xem là bản cũ. Ba Mẹ xem bản mới rồi hãy duyệt nhé." : "Bản đang xem là bản cũ."}</Chu>
      <BaoLoi loi={loiLam} />
      <Nut chu="Xem bản mới" rong dangChay={dangChay} bam={xemBanMoi} />
    </BangTruot>
  );
  const loiMan = moTam ? null : <BaoLoi loi={loiLam ?? loi} />;
  const dongBanMoi = conBanMoi && !moTam ? (
    <Pressable onPress={xemBanMoi} disabled={dangChay} accessibilityRole="button" accessibilityLabel="Có bản mới, xem"
      style={[{ flexDirection: "row", alignItems: "center", justifyContent: "center", minHeight: 44, borderRadius: 22, paddingHorizontal: 16, backgroundColor: M.chonSoft }, KHOI.nho]}>
      <Chu kieu="rat" co={14.5}>Có bản mới · Xem</Chu>
    </Pressable>
  ) : null;
  const baoNguoiKhac = nguoiKhac ? <Bao loai="lam" ic="nguoi" tieu={nguoiKhac} /> : null;

  if (cho && sua) {
    const duoc = duocGuiSua(sua, loiNhan);
    return (
      <Man lui={{ chu: "Về duyệt kế hoạch", bam: () => setSua(null) }} tieu="Nhờ con sửa" day={<>
        {baoNguoiKhac}{loiMan}
        <Nut chu="Gửi cho con" ic="gui" rong tat={!duoc} dangChay={dangChay} bam={guiSua} />
        <Chu co={13} mau={M.chu3} style={{ textAlign: "center" }}>{duoc ? "Con sẽ đọc đúng lời này ở việc cần sửa." : "Chọn việc và ghi điều muốn sửa thì mới gửi được."}</Chu>
      </>}>
        {dongBanMoi}
        <TieuMuc chu="Việc nào cần sửa?" />
        <The>
          {k.viec.map((v, i) => {
            const on = sua.includes(v.id);
            return (
              <Pressable key={v.id} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={`${v.ten}, ${phuViec(v)}`}
                onPress={() => setSua(on ? sua.filter((x) => x !== v.id) : [...sua, v.id])}
                style={{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 60, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderTopColor: M.vien }}>
                <TenViec v={v} />
                <View style={[{ minHeight: 36, paddingHorizontal: 14, borderRadius: 18, justifyContent: "center", backgroundColor: on ? M.chinh : M.the }, on ? null : KHOI.nho]}>
                  <Chu kieu="rat" co={13.5} mau={on ? M.diem : M.chu}>{on ? "Đã chọn" : "Chọn"}</Chu>
                </View>
              </Pressable>
            );
          })}
        </The>
        <The>
          <ONhap nhan="Ba Mẹ muốn con sửa gì?" value={loiNhan} onChangeText={setLoiNhan} multiline maxLength={500}
            placeholder="Ba Mẹ ghi lý do hoặc điều muốn con sửa" style={{ minHeight: 96, textAlignVertical: "top" }} />
        </The>
        {tam}
      </Man>
    );
  }

  if (cho) {
    const tong = tongToiDa(k.viec, chon, bo), lanSua = cacLanSua(k), boDuoc = duocBo(k.viec, bo);
    return (
      <Man lui={{ chu: "Quay lại" }} tieu={lanSua.length ? tenLoai(k) : `Duyệt ${tenLoai(k).toLowerCase()}`} tai={tai} vongTai
        phai={lanSua.length ? <Nhan chu="Con đã sửa" loai="canh" /> : <Nhan chu={`${k.viec.length} việc`} loai="xam" />}
        day={baMe ? <>
          {baoNguoiKhac}{loiMan}
          <Nut chu={cauNutDuyet(tong)} rong dangChay={dangChay} bam={duyet} />
          <Nut chu="Nhờ con sửa" loai="nho" rong tat={dangChay} bam={() => { setLoi(null); setSua([]); }} />
        </> : <Chu co={13.5} mau={M.chu2} style={{ textAlign: "center" }}>Vai «Chỉ trông con» xem được kế hoạch. Nhờ Ba Mẹ duyệt giúp nhé.</Chu>}>
        <CuaAi ten={ten} />
        {dongBanMoi}
        <The>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <Rob ten="chi" co={72} />
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Chu kieu="rat" co={16}>{`${tenGan(k)} · ${khoangGon(k)}`}</Chu>
              <Chu kieu="dam" co={14} mau={M.chu2}>{`Hạn: hết ${thuNgay(k.denNgay)}`}</Chu>
              {baMe ? <Chu co={14} mau={M.chu3}>Ba Mẹ chọn sao cho mỗi lần con làm.</Chu> : null}
            </View>
          </View>
        </The>
        {lanSua.map((x) => (
          <The key={x.ban} hero>
            <Chu kieu="rat" co={14.5} mau={HERO.phu}>{x.luc ? `Con sửa lúc ${gioPhut(x.luc)}` : "Con vừa sửa"}</Chu>
            {x.dong.map((t) => <Chu key={t} kieu="dam" co={14.5} mau={HERO.chu} style={{ marginTop: 4 }}>{t}</Chu>)}
          </The>
        ))}
        {k.viec.map((v) => (
          <TheChonSao key={v.id} v={v} sao={saoCua(v, chon)} daBo={bo.includes(v.id)} boDuoc={boDuoc} chiXem={!baMe} suaDuoc={!dangChay}
            doi={(n) => setChon((c) => doiSao(v, c, n))} bo={() => setBo((b) => boViec(k.viec, b, v.id))} layLai={() => setBo((b) => layLai(b, v.id))} />
        ))}
        {baMe && !boDuoc ? <Chu co={13} mau={M.chu3} style={{ marginHorizontal: 6 }}>Kế hoạch cần ít nhất một việc nên không bỏ tiếp được.</Chu> : null}
        {baMe ? null : loiMan}
        {tam}
      </Man>
    );
  }

  const giu = k.viec.filter((x) => !x.baMeBo), daBo = k.viec.filter((x) => x.baMeBo);
  const nutVe = <Nut chu="Về Việc & quà" rong bam={veViec} />;

  if (k.trangThai === "can_sua") {
    const canSua = k.viec.filter((x) => x.canSua);
    return (
      <Man lui={{ chu: "Quay lại" }} tieu={tenLoai(k)} phai={<Nhan chu="Chờ con sửa" loai="canh" />} tai={tai} vongTai day={nutVe}>
        <CuaAi ten={ten} />
        {baoNguoiKhac}{loiMan}
        <DauKetQua lv="cho" tieu={`Đang chờ ${ten} sửa`} phu={`Con gửi lại thì ${baMe ? "Ba Mẹ" : "nhà mình"} nhận được thông báo.`} />
        {k.loiNhan ? <The><Chu kieu="rat" co={14} mau={M.chu2}>{k.nguoiXuLy ? `Lời nhắn của ${k.nguoiXuLy}` : "Lời nhắn cho con"}</Chu><Chu co={15.5} style={{ marginTop: 4 }}>{k.loiNhan}</Chu></The> : null}
        {canSua.length ? <><TieuMuc chu="Việc cần sửa" /><The>{canSua.map((v, i) => <Hang key={v.id} dau={i === 0}><TenViec v={v} /></Hang>)}</The></> : null}
      </Man>
    );
  }

  const t = tienDo(k), chuaTreo = k.trangThai === "da_duyet";
  if (k.daDuyet && (vuaDuyet || chuaTreo)) {
    return (
      <Man lui={{ chu: "Quay lại" }} tieu="Đã duyệt kế hoạch" tai={tai} vongTai day={nutVe}>
        <CuaAi ten={ten} />
        {baoNguoiKhac}{loiMan}
        <DauKetQua lv="xong" tieu={vuaDuyet ? `Đã báo cho ${ten}!` : tenGan(k)} phu={chuaTreo ? `${thuNgay(k.tuNgay)} con bắt đầu làm.` : `Con làm được từ hôm nay tới hết ${thuNgay(k.denNgay)}.`} />
        <The>{giu.map((v, i) => (
          <Hang key={v.id} dau={i === 0}><TenViec v={v} phu={`${v.soLan} lần · mỗi lần ${soVN(v.sao)} sao`} /><SaoVien n={v.soLan * (v.sao ?? 0)} dau nho /></Hang>
        ))}</The>
        <Chu kieu="dam" co={14.5} mau={M.chu2} style={{ textAlign: "center" }}>{`Con làm đủ ${t.tong} lần thì được ${soVN(t.toiDa)} sao.`}</Chu>
        <ViecDaBo ds={daBo} />
        <AiDuyet k={k} />
      </Man>
    );
  }

  if (!k.daDuyet) {
    return (
      <Man lui={{ chu: "Quay lại" }} tieu={tenLoai(k)} phai={<Nhan chu="Quá hạn" loai="xam" />} day={nutVe}>
        <CuaAi ten={ten} />
        {loiMan}
        <DauKetQua lv="nghi" tieu="Kế hoạch đã quá hạn" phu={`Hạn là hết ${thuNgay(k.denNgay)}, lúc đó kế hoạch chưa được duyệt. Con lập kế hoạch mới nhé.`} />
        <The>{k.viec.map((v, i) => <Hang key={v.id} dau={i === 0}><TenViec v={v} /></Hang>)}</The>
      </Man>
    );
  }

  const dong = k.trangThai === "het_han";
  return (
    <Man lui={{ chu: "Quay lại" }} tieu={dong ? tenLoai(k) : `Kế hoạch ${tenGan(k).toLowerCase()}`} tai={tai} vongTai
      phai={<Nhan chu={dong ? "Đã đóng" : `Còn ${k.conNgay} ngày`} loai={dong ? "xam" : "canh"} />}>
      <CuaAi ten={ten} />
      {baoNguoiKhac}{loiMan}
      <The hero>
        <Chu kieu="tieu" co={20} mau={HERO.chu}>{`${ten} xong ${t.xong}/${t.tong} lần`}</Chu>
        <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: t.tong, now: t.xong }} style={{ height: 10, borderRadius: 5, marginVertical: 10, backgroundColor: HERO.vien, overflow: "hidden" }}>
          <View style={{ height: 10, borderRadius: 5, width: `${t.tong ? Math.round((t.xong / t.tong) * 100) : 0}%`, backgroundColor: M.diem }} />
        </View>
        <Chu kieu="dam" co={14.5} mau={HERO.phu}>{`Được ${soVN(t.sao)}/${soVN(t.toiDa)} sao · hạn hết ${thuNgay(k.denNgay)}`}</Chu>
      </The>
      <TieuMuc chu="Từng việc" />
      <The>{giu.map((v, i) => <DongTheoDoi key={v.id} v={v} dau={i === 0} dong={dong} />)}</The>
      <ViecDaBo ds={daBo} />
      <AiDuyet k={k} />
      <Chu co={13.5} mau={M.chu3} style={{ marginHorizontal: 6 }}>
        {dong ? "Kế hoạch đã đóng. Con giữ số sao đã được." : `Kế hoạch đã duyệt nên con không sửa được nữa. Hết ${thuNgay(k.denNgay)}, kế hoạch tự đóng. Con giữ số sao đã được.`}</Chu>
    </Man>
  );
}

/** Tên bé ngay dưới tiêu đề: nhà nhiều bé mở từ thông báo vẫn biết đang xem của ai. */
const CuaAi = ({ ten }: { ten: string }) => <Chu kieu="dam" co={13.5} mau={M.chu3} style={{ marginHorizontal: 6, marginTop: -4 }}>{`Kế hoạch của ${ten}`}</Chu>;

const TenViec = ({ v, phu }: { v: ViecKh; phu?: string }) => (
  <View style={{ flex: 1, minWidth: 0 }}>
    <Chu kieu="rat" co={15.5}>{v.ten}</Chu>
    <Chu co={13.5} mau={M.chu3}>{phu ?? phuViec(v)}</Chu>
  </View>
);

const Hang = ({ dau, children }: { dau: boolean; children: React.ReactNode }) => (
  <View style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 60, paddingVertical: 10, borderTopWidth: dau ? 0 : 1, borderTopColor: M.vien }}>{children}</View>
);

const DauKetQua = ({ lv, tieu, phu }: { lv: "xong" | "cho" | "nghi"; tieu: string; phu: string }) => (
  <View style={{ alignItems: "center", gap: 6, paddingVertical: 4 }}>
    <Rob ten={lv} co={130} />
    <Chu kieu="tieu" co={22} style={{ textAlign: "center" }}>{tieu}</Chu>
    <Chu kieu="dam" co={15} mau={M.chu2} style={{ textAlign: "center" }}>{phu}</Chu>
  </View>
);

const AiDuyet = ({ k }: { k: KeHoach }) => (k.nguoiXuLy ? <Chu co={13} mau={M.chu3} style={{ marginHorizontal: 6 }}>{`${k.nguoiXuLy} đã duyệt${k.xuLyLuc ? ` lúc ${gioPhut(k.xuLyLuc)}` : ""}.`}</Chu> : null);

const ViecDaBo = ({ ds }: { ds: ViecKh[] }) => (ds.length ? (
  <Chu co={13.5} mau={M.chu3} style={{ marginHorizontal: 6 }}>{`Ba Mẹ đã bỏ: ${ds.map((x) => x.ten).join(", ")}`}</Chu>
) : null);

/** Một việc ở khung duyệt: tên, số lần, − sao +, «Bỏ việc này». Đã bỏ ⇒ thẻ lõm, tên gạch, «Lấy lại việc này». */
function TheChonSao({ v, sao, daBo, boDuoc, chiXem, suaDuoc, doi, bo, layLai: lay }: {
  v: ViecKh; sao: number; daBo: boolean; boDuoc: boolean; chiXem: boolean; suaDuoc: boolean; doi: (n: number) => void; bo: () => void; layLai: () => void;
}) {
  if (daBo) {
    return (
      <View style={{ borderRadius: 24, padding: 16, backgroundColor: M.the, boxShadow: BONG.lom }}>
        <Chu kieu="rat" co={16} mau={M.chu3} style={{ textDecorationLine: "line-through" }}>{v.ten}</Chu>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
          <Chu kieu="dam" co={13.5} mau={M.chu3}>Đã bỏ</Chu>
          <NutChu chu="Lấy lại việc này" mau={M.lienKet} nhan={`Lấy lại việc ${v.ten}`} tat={!suaDuoc} bam={lay} />
        </View>
      </View>
    );
  }
  return (
    <The>
      <Chu kieu="rat" co={16}>{v.ten}</Chu>
      <Chu co={13.5} mau={M.chu3}>{phuViec(v)}</Chu>
      {chiXem ? null : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8, marginTop: 6 }}>
          {boDuoc ? <NutChu chu="Bỏ việc này" mau={M.huy} nhan={`Bỏ việc ${v.ten}`} tat={!suaDuoc} bam={bo} /> : <View />}
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <NutTron ic="tru" nhan={`Bớt sao cho ${v.ten}`} tat={!suaDuoc || sao <= 1} doi={(n) => doi(-n)} />
            <View accessibilityLiveRegion="polite" accessibilityLabel={`${v.ten}: ${sao} sao mỗi lần`} style={{ minWidth: 68, alignItems: "center" }}>
              <Chu kieu="rat" co={16} so>{`${soVN(sao)} sao`}</Chu>
            </View>
            <NutTron ic="cong" nhan={`Thêm sao cho ${v.ten}`} tat={!suaDuoc || sao >= 1000} doi={doi} />
          </View>
        </View>
      )}
    </The>
  );
}

const NutChu = ({ chu, mau, nhan, tat, bam }: { chu: string; mau: string; nhan: string; tat: boolean; bam: () => void }) => (
  <Pressable onPress={bam} disabled={tat} accessibilityRole="button" accessibilityLabel={nhan} accessibilityState={{ disabled: tat }} style={{ minHeight: 44, justifyContent: "center" }}>
    <Chu kieu="rat" co={14} mau={mau}>{chu}</Chu>
  </Pressable>
);

/** Nút tròn 44 «−» / «+»: bấm = 1 sao, giữ = 10 sao. */
const NutTron = ({ ic, nhan, tat, doi }: { ic: "cong" | "tru"; nhan: string; tat: boolean; doi: (n: number) => void }) => (
  <Pressable onPress={() => doi(1)} onLongPress={() => doi(10)} disabled={tat} accessibilityRole="button" accessibilityLabel={nhan} accessibilityHint="Giữ để đổi 10 sao" accessibilityState={{ disabled: tat }}
    style={({ pressed }) => [{ width: 44, height: 44, borderRadius: 22, alignItems: "center", justifyContent: "center", backgroundColor: tat ? M.tatNen : M.the }, tat ? null : KHOI.nho, pressed && { opacity: 0.7 }]}>
    <Icon ten={ic} co={18} mau={tat ? M.chu3 : M.chu} />
  </Pressable>
);

/** Một việc lúc theo dõi: có bài chờ ⇒ «Xem hình» mở đúng bài đó để duyệt. */
function DongTheoDoi({ v, dau, dong }: { v: ViecKh; dau: boolean; dong: boolean }) {
  const t = tienDoViec(v), cho = t.cho;
  const daLam = `Đã làm ${t.xong}/${v.soLan} lần · được ${soVN(t.sao)} sao`;
  const nut = v.cach === "anh" ? "Xem hình" : "Xem bài";
  return (
    <Hang dau={dau}>
      <TenViec v={v} phu={cho ? `${v.cach === "anh" ? "Con đã gửi hình" : `Con đã gửi bài (${cachKhoe(v.cach)})`} · ${daLam.toLowerCase()}` : daLam} />
      {cho ? <View><Nut chu={nut} nho nhanDoc={`${nut}: ${v.ten}`} bam={() => router.push(`/duyet/${cho}` as never)} /></View>
        : t.con === 0 ? <Nhan chu="Xong" loai="ok" /> : <Nhan chu={dong ? `Thiếu ${t.con} lần` : `Còn ${t.con} lần`} loai="xam" />}
    </Hang>
  );
}
