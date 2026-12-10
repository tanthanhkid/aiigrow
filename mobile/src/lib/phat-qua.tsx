// «Phát quà cho con» dùng chung (#887 bàn them-1akngbxb v9 · #947): Ba Mẹ phát ngay, không cần máy của con; thiếu sao thì Ba Mẹ cho vay trước (#1062: chữ «cho vay», không «ứng»; một giao dịch ở
// máy chủ — POST qua/:id/phat). Mỗi quà của bé: «N sao» / «N sao · Ba Mẹ cho vay X» + nút «Phát quà»; voucher AiiCafe «Con tự đổi»; quà con đã đổi đang chờ ⇒
// «Đã trao» (traoTaiCho) hoặc nhãn «Chờ trao» (tab Việc & quà — đã có khối «Quà chờ trao» riêng). Dưới là «Đã phát gần đây» (GET con/:id/da-phat):
// xem lại các lần đã phát, huỷ lần bấm nhầm trong 24 giờ (POST phieu/:id/huy — hoàn sao, gỡ phần Ba Mẹ đã cho vay). Nút xác nhận giữ chữ ngắn «Phát quà · cho vay N». Dùng ở tab «Việc & quà» và màn Ví sao.
// Gắn `key={con}` ở chỗ gọi: useTai giữ hàm tải của lần đầu.
import { useEffect, useRef, useState } from "react";
import { router } from "expo-router";
import { Platform, Pressable, View } from "react-native";
import { bm, LoiApi, type Qua } from "./api";
import { BangTruot, BaoLoi, ChoTai, Chu, IconNet, M, Nhan, Nut, The, gioPhut, useLam, useTai, type TenIcon } from "./ui";
import { OLomIcon } from "./ui-viec";
import { HangViec, TieuMuc, type PhieuCho } from "./hang-ngay";
import { HangThemCuoi, HoiLai } from "./ui-chung";
import { icQua, tenVoucher } from "./s3";
import { soVN } from "./so-sao";

/** GET con/:id/da-phat (#947). */
export type DaPhat = { id: string; ten: string; loai: string; diem: number; ung: number; hinh: string | null; luc: string; trangThai: "da_trao" | "huy"; huyDuoc: boolean };

/** «hôm nay 18:40» / «hôm qua 09:05» / «3/11». */
const khiPhat = (iso: string) => {
  const t = new Date(iso), h = new Date();
  if (t.toDateString() === h.toDateString()) return `hôm nay ${gioPhut(t)}`;
  h.setDate(h.getDate() - 1);
  return t.toDateString() === h.toDateString() ? `hôm qua ${gioPhut(t)}` : `${t.getDate()}/${t.getMonth() + 1}`;
};

/** #1061: vị trí khối «Đã phát gần đây» (y trong nội dung cuộn của Man) + số lần / số lần còn huỷ được — màn dựng lối tắt từ đầu trang. */
export type ViTriDaPhat = { y: number; so: number; huyDuoc: number;
  /** web: react-native-web chỉ gọi onLayout khi khối ĐỔI CỠ (không khi bị đẩy lên/xuống) ⇒ y có thể cũ — cuộn bằng chính phần tử DOM */ cuonWeb?: () => void };

export function MucPhatQua({ con, ten, sao, baMe, phieu, traoTaiCho, anKhiTrong, tieu, phaiTieu, xong, bao, lanTai, viTriDaPhat, themCuoi }: {
  con: string; /** tên gọi của bé */ ten: string; /** sao con đang tiêu được (ứng = giá − sao) */ sao: number; baMe: boolean;
  /** phiếu con đã đổi đang chờ trao (của bé này) */ phieu: PhieuCho[];
  /** true (Ví sao): quà chờ trao có nút «Đã trao» + liệt kê cả phiếu không còn quà; false (tab): chỉ nhãn «Chờ trao» */ traoTaiCho?: boolean;
  /** nhà chưa có quà nào và chưa phát lần nào ⇒ không vẽ gì (tab) */ anKhiTrong?: boolean;
  tieu: string; phaiTieu?: Parameters<typeof TieuMuc>[0]["phai"];
  /** sau khi phát / huỷ / trao: màn gọi tải lại số sao */ xong: () => void; bao: (chu: string, hoan?: () => void) => void;
  /** đổi mỗi lần màn tải lại (kéo để tải) ⇒ mục này tải lại theo */ lanTai?: unknown;
  /** #1061: báo vị trí khối «Đã phát gần đây» (null = không có khối) — chỉ dùng khi MucPhatQua là con trực tiếp của Man (y theo nội dung cuộn); truyền hàm ổn định (setState) */
  viTriDaPhat?: (v: ViTriDaPhat | null) => void;
  /** #1134 (tab Việc & quà › Quà): dòng «＋ Thêm quà» ở cuối danh sách quà (thay nút «Thêm quà» khi trống) */ themCuoi?: () => void;
}) {
  const { d, loi, matMang, tai } = useTai(async () => {
    const [qua, dp] = await Promise.all([bm.goi<{ ds: Qua[] }>(`qua?con=${encodeURIComponent(con)}`),
      // máy chủ cũ chưa có da-phat (404) ⇒ chỉ thiếu mục «Đã phát»; lỗi khác báo như lỗi tải
      bm.goi<{ ds: DaPhat[] }>(`con/${con}/da-phat`).catch((e) => { if (e instanceof LoiApi && e.status === 404) return { ds: [] as DaPhat[] }; throw e; })]);
    // #1163: quà Ba Mẹ đang cất vẫn hiện cho Ba Mẹ (mờ, «Ba Mẹ cất», bấm Sửa để bật lại); quà đang bật hiện trước
    return { qua: [...qua.ds.filter((x) => x.bat), ...(baMe ? qua.ds.filter((x) => !x.bat) : [])], daPhat: dp.ds };
  });
  const [phat, setPhat] = useState<Qua | null>(null);
  const [huy, setHuy] = useState<DaPhat | null>(null);
  const [loiPhat, setLoiPhat] = useState<string | null>(null);
  // ba việc ba useLam riêng: lỗi của bảng này không hiện sang bảng kia
  const lamPhat = useLam(), lamHuy = useLam(), lamTrao = useLam();
  const taiHet = async () => { await tai(); xong(); };
  // màn kéo để tải lại ⇒ tải lại quà + «Đã phát gần đây» (lần đầu useTai đã tự tải)
  const dau = useRef(true);
  useEffect(() => { if (dau.current) { dau.current = false; return; } void tai(); }, [lanTai, tai]);
  // 5 lần gần nhất + mọi lần còn huỷ được (không giấu chỗ huỷ của lần cũ hơn)
  const daPhat = d ? d.daPhat.filter((x, i) => i < 5 || x.huyDuoc) : [];
  const soHuy = baMe ? daPhat.filter((x) => x.trangThai !== "huy" && x.huyDuoc).length : 0;   // chỉ Ba Mẹ có nút «Huỷ»
  // không còn khối (chưa tải / trống / gỡ mục) ⇒ báo null để màn bỏ lối tắt; có khối thì onLayout báo vị trí
  const coKhoi = daPhat.length > 0;
  const yRef = useRef<number | null>(null);
  const khoiRef = useRef<{ scrollIntoView?: (o: object) => void } | null>(null);   // web: phần tử DOM của View
  const viTri = (y: number): ViTriDaPhat => ({ y, so: daPhat.length, huyDuoc: soHuy,
    cuonWeb: Platform.OS === "web" ? () => khoiRef.current?.scrollIntoView?.({ block: "start", behavior: "smooth" }) : undefined });
  useEffect(() => {
    if (!coKhoi) { yRef.current = null; viTriDaPhat?.(null); }
    else if (yRef.current !== null) viTriDaPhat?.(viTri(yRef.current));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- viTri chỉ ghép số đã có trong deps
  }, [coKhoi, daPhat.length, soHuy, viTriDaPhat]);
  useEffect(() => () => viTriDaPhat?.(null), [viTriDaPhat]);
  if (!d) return loi ? <><TieuMuc ic="qua" chu={tieu} phai={phaiTieu} /><ChoTai loi={loi} matMang={matMang} tai={tai} /></> : null;
  const phieuLe = traoTaiCho ? phieu.filter((p) => !d.qua.some((q) => tenVoucher(q.ten) === tenVoucher(p.ten))) : [];
  if (anKhiTrong && !d.qua.length && !d.daPhat.length && !phieuLe.length) return null;
  const daTrao = (id: string) => lamTrao.lam(async () => { await bm.goi(`phieu/${id}/xac-nhan`, {}); bao("Đã trao quà"); await taiHet(); });
  const ungPhat = phat ? Math.max(0, phat.diem - sao) : 0;
  const huyPhieu = (id: string) => bm.goi(`phieu/${id}/huy`, {});
  const xacNhanPhat = () => lamPhat.lam(async () => {
    if (!phat) return;
    setLoiPhat(null);
    try {
      const r = await bm.goi<{ phieu: string; ung: number }>(`qua/${phat.id}/phat`, { con });
      const tq = tenVoucher(phat.ten);
      setPhat(null);
      bao(`Đã phát ${tq} cho ${ten}${r.ung > 0 ? ` · Ba Mẹ cho vay ${soVN(r.ung)} sao` : ""}`, () => {
        // toast thuộc màn — mục này có thể đã đổi bé (gỡ) ⇒ báo lỗi bằng toast, không dựa vào state của mục
        void huyPhieu(r.phieu).then(() => { void taiHet(); }, (e: unknown) => bao(`Chưa huỷ được: ${e instanceof Error ? e.message : "lỗi mạng"}`));
      });
      await taiHet();
    } catch (e) {
      if (e instanceof LoiApi && e.ma === "het_hang") { setLoiPhat("Quà này đã hết"); return; }
      if (e instanceof LoiApi && e.ma === "voucher_can_thanh_toan") { setLoiPhat("Voucher AiiCafe chưa phát luôn được — con đổi bằng sao như thường nhé"); return; }
      throw e;
    }
  });
  const xacNhanHuy = () => lamHuy.lam(async () => {
    if (!huy) return;
    let veVi = huy.diem - huy.ung;   // sao thật về ví = giá − phần ứng gỡ lại (máy chủ trả goVay)
    try { const r = await huyPhieu(huy.id) as { hoan?: number; goVay?: number }; veVi = (r.hoan ?? huy.diem) - (r.goVay ?? 0); } catch (e) {
      // hết hạn / con đã dùng phần ứng ⇒ tải lại để nút «Huỷ» biến mất, lỗi vẫn hiện trong bảng
      if (e instanceof LoiApi && (e.ma === "da_tieu" || e.ma === "da_xu_ly")) void taiHet();
      throw e;
    }
    setHuy(null);
    bao(`Đã huỷ ${tenVoucher(huy.ten)}${veVi > 0 ? ` · hoàn ${soVN(veVi)} sao cho ${ten}` : ""}`);
    await taiHet();
  });
  return (
    <>
      <TieuMuc ic="qua" chu={tieu} phai={phaiTieu} />
      {baMe && d.qua.length ? <Chu co={13.5} mau={M.chu2} style={{ marginTop: -4, marginHorizontal: 4 }}>
        {"Quà nhà con đổi bao nhiêu lần cũng được. Đủ sao thì trừ sao. "}<Chu kieu="dam" co={13.5} mau={M.chu}>Thiếu thì Ba Mẹ cho vay trước</Chu>{", con trả bằng sao nhiệm vụ."}</Chu> : null}
      <The>
        {d.qua.map((q, i) => {
          const cho = phieu.find((p) => tenVoucher(p.ten) === tenVoucher(q.ten));
          const ung = Math.max(0, q.diem - sao);
          // #1163: quà mờ có lý do (như phía Con) — Ba Mẹ cất / hết hàng: không «Phát quà», nhãn lý do bên phải
          const mo = lyDoMo(q);
          // quà Ba Mẹ mua (có đếm, vd Lego, voucher) giữ «có N»; quà nhà không có số lượng
          const conLai = q.ton_kho != null && q.ton_kho > 0 ? ` · có ${soVN(q.ton_kho)}` : "";
          const phuQua = cho ? "Con đã đổi · chờ trao" : mo ? `${soVN(q.diem)} sao${conLai}` : ung > 0 ? `${soVN(q.diem)} sao · Ba Mẹ cho vay ${soVN(ung)}` : `${soVN(q.diem)} sao${conLai}`;
          const hang = (
            // #1061: lối sửa / xoá quà ngay ở dòng quà (trước chỉ vào được từ «+ Quà») — ô hình có viên bút «Sửa», không lấy thêm bề ngang của tên quà;
            // voucher (Ba Mẹ mua bằng tiền) không sửa ở màn Sửa quà — như danh sách quà (vi/qua › qua-mua)
            <HangViec key={q.id} dau={i === 0} tieu={tenVoucher(q.ten)} phu={phuQua}
              trai={baMe && q.loai !== "voucher" ? <NutSua ic={icQua(q) as TenIcon} nhan={`Sửa ${tenVoucher(q.ten)}`} bam={() => router.push({ pathname: "/vi/qua-sua", params: { id: q.id, con } })} />
                : <OLomIcon ic={icQua(q) as TenIcon} />}
              phai={!baMe ? (cho ? <Nhan loai="canh" chu="Chờ Ba Mẹ trao" /> : undefined)
                : cho ? (traoTaiCho ? <Nut chu="Đã trao" ic="tick" loai="ngoc" nho dangChay={lamTrao.dangChay} bam={() => daTrao(cho.id)} /> : <Nhan loai="canh" chu="Chờ trao" />)
                : mo ? <Nhan loai="xam" chu={mo} />
                : q.loai === "voucher" ? <Nhan loai="xam" chu="Con tự đổi" />
                : <Nut chu="Phát quà" ic="qua" loai="chinh" nho nhanDoc={`Phát ${tenVoucher(q.ten)} cho ${ten}`} bam={() => { setLoiPhat(null); setPhat(q); }} />} />
          );
          // dòng mờ: giảm độ đậm cả dòng, nút Sửa ở ô hình vẫn bấm được
          return mo && !cho ? <View key={q.id} style={{ opacity: 0.6 }}>{hang}</View> : hang;
        })}
        {phieuLe.map((p, i) => (
          <HangViec key={p.id} dau={!d.qua.length && i === 0} trai={<OLomIcon ic={icQua({ loai: p.loai, ten: p.ten }) as TenIcon} />} tieu={tenVoucher(p.ten)} phu="Con đã đổi · chờ trao"
            phai={baMe ? <Nut chu="Đã trao" ic="tick" loai="ngoc" nho dangChay={lamTrao.dangChay} bam={() => daTrao(p.id)} /> : <Nhan loai="canh" chu="Chờ Ba Mẹ trao" />} />
        ))}
        {!d.qua.length && !phieuLe.length ? (
          <Chu co={14} mau={M.chu2}>{baMe ? "Chưa có quà nào. Thêm quà để con có mục tiêu." : "Chưa có quà nào."}</Chu>
        ) : null}
        {/* lỗi «Đã trao» / «Hoàn tác» (không có bảng nào đang mở để hiện) */}
        <BaoLoi loi={lamTrao.loi} />
        {themCuoi ? <HangThemCuoi chu="Thêm quà" phu="chọn sẵn hoặc tự đặt" bam={themCuoi} />
          : baMe && !d.qua.length ? <Nut chu="Thêm quà" ic="cong" loai="vien" nho bam={() => router.push({ pathname: "/vi/qua-thu-vien", params: { con } })} /> : null}
      </The>

      {daPhat.length ? (
        // gap 12 = khoảng cách con của Man ⇒ bọc View không đổi bố cục; onLayout cho lối tắt «Đã phát gần đây» ở đầu tab (#1061)
        <View ref={khoiRef as never} style={{ gap: 12 }} onLayout={(e) => { yRef.current = e.nativeEvent.layout.y; viTriDaPhat?.(viTri(e.nativeEvent.layout.y)); }}>
          <TieuMuc chu="Đã phát gần đây" so={daPhat.length} xam />
          <The>
            {daPhat.map((x, i) => (
              <HangViec key={x.id} dau={i === 0} trai={<OLomIcon ic={icQua({ hinh: x.hinh, loai: x.loai, ten: x.ten }) as TenIcon} />} tieu={tenVoucher(x.ten)}
                phu={x.trangThai === "huy" ? (x.diem - x.ung > 0 ? `Đã huỷ · hoàn ${soVN(x.diem - x.ung)} sao` : "Đã huỷ") : `${khiPhat(x.luc)} · ${soVN(x.diem)} sao${x.ung > 0 ? ` · Ba Mẹ cho vay ${soVN(x.ung)}` : ""}`}
                phai={x.trangThai === "huy" ? <Nhan loai="xam" chu="Đã huỷ" />
                  : baMe && x.huyDuoc ? <Nut chu="Huỷ" loai="vien" nho nhanDoc={`Huỷ lần phát ${tenVoucher(x.ten)}`} bam={() => setHuy(x)} />
                  : <Nhan loai="ok" chu="Đã trao" />} />
            ))}
          </The>
          {baMe ? <Chu co={12.5} mau={M.chu3} style={{ marginTop: -4, marginHorizontal: 4 }}>Bấm nhầm thì huỷ trong 24 giờ: sao về lại cho con, phần Ba Mẹ cho vay cũng gỡ.</Chu> : null}
        </View>
      ) : null}

      <BangTruot mo={phat !== null} dong={() => setPhat(null)} tieu={phat ? `Phát ${tenVoucher(phat.ten)} cho ${ten}?` : ""}>
        <Chu co={14.5} mau={M.chu2}>
          {ungPhat > 0 ? `${ten} còn ${soVN(sao)} sao, quà ${soVN(phat?.diem ?? 0)} sao. Ba Mẹ cho vay trước ${soVN(ungPhat)} sao, con trả bằng sao nhiệm vụ.`
            : `Trừ ${soVN(phat?.diem ?? 0)} sao của ${ten}. Quà ghi là đã trao.`}
        </Chu>
        <BaoLoi loi={loiPhat ?? lamPhat.loi} />
        <Nut chu={ungPhat > 0 ? `Phát quà · cho vay ${soVN(ungPhat)}` : "Phát quà"} rong dangChay={lamPhat.dangChay} bam={xacNhanPhat} />
        <Nut chu="Thôi" loai="ma" rong bam={() => setPhat(null)} />
      </BangTruot>
      <HoiLai mo={huy !== null} dong={() => setHuy(null)} tieu={huy ? `Huỷ lần phát ${tenVoucher(huy.ten)}?` : ""}
        phu={huy ? cauHuy(huy, ten) : undefined}
        nutDo={huy ? `Huỷ quà ${tenVoucher(huy.ten)}` : "Huỷ"} lamDo={xacNhanHuy} dangChay={lamHuy.dangChay} loi={lamHuy.loi} />
    </>
  );
}

/** #1163: chữ lý do quà mờ phía Ba Mẹ — máy chủ #1157 gửi `lyDo`/`lyDoChu`; máy chủ cũ: quà tắt ⇒ «Ba Mẹ cất», quà đếm hết ⇒ «Hết hàng». null = phát được. */
export function lyDoMo(q: { bat: boolean; ton_kho: number | null; lyDo?: string | null; lyDoChu?: string | null }): string | null {
  if (q.lyDo) return q.lyDoChu || (q.lyDo === "ba_me_cat" ? "Ba Mẹ cất" : q.lyDo === "het_hang" ? "Hết hàng" : null);
  if (!q.bat) return "Ba Mẹ cất";
  if (q.ton_kho != null && q.ton_kho <= 0) return "Hết hàng";   // như máy chủ (qua-bang-gia › quaRa): mọi quà có đếm, kể cả voucher
  return null;
}

/** #1036: hộp huỷ nói đúng số sao về ví như lịch sử ghi («hoàn 43 sao»): giá − phần Ba Mẹ đã ứng (máy chủ gỡ phần ứng trước). */
function cauHuy(h: Pick<DaPhat, "diem" | "ung">, ten: string) {
  if (h.ung <= 0) return `${ten} nhận lại ${soVN(h.diem)} sao.`;
  const ve = h.diem - h.ung;
  return ve > 0 ? `${ten} nhận lại ${soVN(ve)} sao (${soVN(h.diem)} − ${soVN(h.ung)} Ba Mẹ đã cho vay).`
    : `Gỡ ${soVN(h.ung)} sao Ba Mẹ đã cho vay, ${ten} không nhận lại sao.`;
}

/** #1061: ô hình quà bấm được để sửa (44×44) — viên bút nhỏ góc dưới phải cho biết «Sửa» → màn Sửa quà (có «Xoá quà này»). */
function NutSua({ ic, nhan, bam }: { ic: TenIcon; nhan: string; bam: () => void }) {
  return (
    <Pressable onPress={bam} accessibilityRole="button" accessibilityLabel={nhan} hitSlop={4} style={({ pressed }) => [{ width: 44, height: 44 }, pressed && { opacity: 0.7 }]}>
      <OLomIcon ic={ic} co={44} />
      <View style={{ position: "absolute", right: -4, bottom: -4, width: 22, height: 22, borderRadius: 11, backgroundColor: M.chinh, alignItems: "center", justifyContent: "center",
        borderWidth: 2, borderColor: M.the }}>
        <IconNet ten="but" co={11} mau="#FFFBF5" />
      </View>
    </Pressable>
  );
}
