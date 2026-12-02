// #896: phần «xác nhận là Ba Mẹ» trong bảng Gỡ máy / Xoá hẳn — theo ĐÚNG cách tài khoản đăng nhập (máy chủ quyết định: GET toi › xacNhan,
// server/lib/xac-nhan-lai.ts; máy chủ kiểm lại khi gỡ):
//   · có mật khẩu ⇒ ô mật khẩu đăng nhập AiiGrow (ghi rõ tài khoản nào) + «Quên mật khẩu? Nhận mã …» ngay trong bảng (không phải đăng xuất);
//   · không mật khẩu, đăng nhập bằng Google / Facebook ⇒ nút «Xác nhận bằng Google / Facebook» (đăng nhập lại đúng tài khoản đó), không cần mật khẩu;
//   · mã 6 số gửi về chính SĐT / email đăng nhập;
//   · không xác nhận ngay được (SĐT quên mật khẩu — chưa có kênh tin nhắn, không Google / Facebook) ⇒ «Hẹn gỡ sau N giờ» (xacNhan.henGio, chỉ ở
//     bảng Gỡ: lệnh gỡ có hiệu lực sau N giờ, mọi Ba Mẹ được báo và huỷ được — server/lib/lenh-may.ts › henGoMay).
import { useState } from "react";
import { Pressable, View } from "react-native";
import { bm } from "./api";
import { NutMxhThat, useCoMxh, type TokenMxh } from "./dang-nhap-mxh";
import { Bao, BaoLoi, Chu, M, Nut, ONhap } from "./ui";

export type XacNhan = { matKhau: boolean; google: boolean; facebook: boolean; ma: "sdt" | "email" | null; den: string; henGio?: number | null };
/** Thân gửi kèm POST may/:id/go. */
export type BangChung = { matKhau: string } | { ma: string } | TokenMxh | { henGio: true };

/** #896: dòng phụ của «Gỡ AiiGrow khỏi máy này (từ xa)» trên trang máy — theo đúng cách tài khoản xác nhận (không bảo nhập mật khẩu khi tài khoản
 *  không có mật khẩu). */
export function cauXacNhanNgan(xn: XacNhan): string {
  if (xn.matKhau) return "cần nhập lại mật khẩu đăng nhập AiiGrow";
  if (xn.google || xn.facebook) return `cần đăng nhập lại ${xn.google ? "Google" : "Facebook"}`;
  if (xn.ma) return `cần mã gửi tới ${xn.den}`;
  return xn.henGio ? `hẹn gỡ sau ${xn.henGio} giờ` : "cần xác nhận là Ba Mẹ";
}

/** Bản app cũ / máy chủ cũ chưa trả `xacNhan` ⇒ suy từ coMatKhau như trước. */
export const xacNhanTu = (b: { coMatKhau?: boolean; dinhDanh?: string; laFacebook?: boolean; xacNhan?: XacNhan }): XacNhan =>
  b.xacNhan ?? { matKhau: b.coMatKhau !== false, google: b.coMatKhau === false && !b.laFacebook, facebook: b.coMatKhau === false && !!b.laFacebook, ma: null, den: b.dinhDanh ?? "" };

const tenKenh = (x: XacNhan) => (x.ma === "email" ? "email" : "số điện thoại");

type Gui = { guiDen: string; ma?: string };
/** Trạng thái phần xác nhận — giữ ở MÀN (dùng chung cho bảng Gỡ và Xoá hẳn): chuyển bảng (máy chưa đồng bộ ⇒ «Xoá hẳn») không mất mật khẩu đã
 *  gõ / mã đã gửi. `datLai()` khi đóng bảng. */
export function useXacNhanGo() {
  const [cach, setCach] = useState<"mk" | "ma" | "hen" | null>(null);
  const [mk, setMk] = useState("");
  const [ma, setMa] = useState("");
  const [gui, setGui] = useState<Gui | null>(null);
  return { cach, setCach, mk, setMk, ma, setMa, gui, setGui, datLai: () => { setCach(null); setMk(""); setMa(""); setGui(null); } };
}
export type TrangThaiXn = ReturnType<typeof useXacNhanGo>;

export function XacNhanGo({ xn, tt, chuNut, dangChay, loi, lam, quenMk, choHen }: {
  xn: XacNhan; tt: TrangThaiXn; chuNut: string; dangChay: boolean; loi: string | null;
  /** gửi lệnh với bằng chứng đã có */ lam: (bc: BangChung) => Promise<unknown> | void;
  /** tài khoản có mật khẩu nhưng không nhận mã được và không hẹn gỡ được (máy chủ cũ) ⇒ sang «Quên mật khẩu» */ quenMk: () => void;
  /** #896 (b): bảng này cho «Hẹn gỡ» (bảng Gỡ; bảng Xoá hẳn thì không) */ choHen?: boolean;
}) {
  const co = useCoMxh();
  const mxh = (["google", "facebook"] as const).filter((n) => xn[n] && co[n]);
  const cach = tt.cach ?? (xn.matKhau || !xn.ma ? "mk" : "ma");
  const { mk, setMk, ma, setMa, gui, setGui } = tt;
  const [dangGui, setDangGui] = useState(false);
  const [loiGui, setLoiGui] = useState<string | null>(null);
  const [loiMxh, setLoiMxh] = useState<string | null>(null);
  const nop = async (bc: BangChung) => { setLoiMxh(null); setLoiGui(null); await lam(bc); };
  const tenTk = xn.den && xn.den !== "Facebook" ? `Tài khoản ${xn.den}` : "Tài khoản này";
  const guiMa = async () => {
    setDangGui(true); setLoiGui(null);
    try { setGui(await bm.goi<Gui>("xac-nhan/gui-ma", {})); setMa(""); }
    catch (e) { setLoiGui(e instanceof Error ? e.message : "Chưa gửi được mã — thử lại"); }
    finally { setDangGui(false); }
  };
  const nutMxh = mxh.map((n) => (
    <View key={n} style={{ marginTop: 8 }}>
      <NutMxhThat loai={n} chu={`Xác nhận bằng ${n === "google" ? "Google" : "Facebook"}`} bao={setLoiMxh} khiCo={(t) => nop(t)} />
    </View>
  ));
  const tenMxh = xn.google ? "Google" : "Facebook";

  // ---- không mật khẩu, đăng nhập bằng Google / Facebook
  if (!xn.matKhau && (xn.google || xn.facebook)) return (
    <View style={{ marginTop: 12 }}>
      <Chu co={13} mau={M.chu3}>{`${tenTk} đăng nhập bằng ${tenMxh}. Đăng nhập lại ${tenMxh} để xác nhận là Ba Mẹ — không cần mật khẩu.`}</Chu>
      {co.san && !mxh.length ? <Bao loai="canh" tieu="Chưa xác nhận được" loi={`Đăng nhập ${tenMxh} đang tắt — thử lại sau.`} /> : nutMxh}
      <BaoLoi loi={loiMxh ?? loi} />
    </View>
  );

  const hen = choHen && xn.henGio ? xn.henGio : null;
  // ---- #896 (b): hẹn gỡ — không xác nhận ngay được (quên mật khẩu, SĐT chưa nhận được mã)
  if (hen && (cach === "hen" || (!xn.matKhau && !xn.ma && !xn.google && !xn.facebook))) return (
    <View style={{ marginTop: 12, gap: 8 }}>
      <Chu co={13} mau={M.chu3}>{`${/^\d/.test(xn.den) ? "Chưa gửi được mã qua số điện thoại. " : ""}Gỡ không cần mật khẩu: hẹn gỡ sau ${hen} giờ. Mọi Ba Mẹ trong nhà được báo ngay và huỷ được trước giờ gỡ; tới giờ máy tự gỡ ở lần đồng bộ tới.`}</Chu>
      <BaoLoi loi={loi} />
      <Nut chu={`Hẹn gỡ sau ${hen} giờ`} loai="huy" rong dangChay={dangChay} bam={() => nop({ henGio: true })} />
      {xn.matKhau ? (
        <Pressable onPress={() => tt.setCach("mk")} accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}>
          <Chu kieu="rat" co={14} mau={M.chinhInk}>Nhập mật khẩu để gỡ ngay</Chu>
        </Pressable>
      ) : null}
    </View>
  );

  // ---- chưa có cách nào dùng được lúc này (vd đăng nhập Google đang tắt phía máy chủ)
  if (!xn.matKhau && !xn.ma && !xn.google && !xn.facebook) return (
    <View style={{ marginTop: 12 }}>
      <Bao loai="canh" tieu="Chưa xác nhận được" loi={`${tenTk} chưa có cách xác nhận dùng được lúc này — thử lại sau ít phút hoặc nhờ hỗ trợ AiiGrow.`} />
    </View>
  );

  // ---- mã 6 số
  if (cach === "ma" && xn.ma) return (
    <View style={{ marginTop: 12, gap: 8 }}>
      {gui ? (
        <>
          <Chu co={13} mau={M.chu3}>{`Đã gửi mã 6 số tới ${gui.guiDen}. Mã dùng trong 10 phút.`}</Chu>
          {gui.ma ? <Bao loai="canh" tieu={`Bản thử: mã là ${gui.ma}`} loi="Chưa có kênh gửi tin nhắn thật — mã hiện ở đây để dùng thử." /> : null}
          <ONhap nhan="Mã 6 số" value={ma} onChangeText={(t) => setMa(t.replace(/\D/g, "").slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" placeholder="••••••" />
          <BaoLoi loi={loiGui ?? loi} />
          <Nut chu={chuNut} loai="huy" rong dangChay={dangChay} tat={ma.length !== 6} bam={() => nop({ ma })} />
          <Pressable onPress={guiMa} disabled={dangGui} accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}>
            <Chu kieu="rat" co={14} mau={M.chinhInk}>{dangGui ? "Đang gửi…" : "Gửi lại mã"}</Chu>
          </Pressable>
        </>
      ) : (
        <>
          <Chu co={13} mau={M.chu3}>{`Nhận mã 6 số qua ${tenKenh(xn)} ${xn.den} để xác nhận là Ba Mẹ.`}</Chu>
          <BaoLoi loi={loiGui} />
          <Nut chu={`Gửi mã tới ${xn.den}`} loai="vien" rong dangChay={dangGui} bam={guiMa} />
        </>
      )}
      {xn.matKhau ? (
        <Pressable onPress={() => tt.setCach("mk")} accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}>
          <Chu kieu="rat" co={14} mau={M.chinhInk}>Nhập mật khẩu thay cho mã</Chu>
        </Pressable>
      ) : null}
    </View>
  );

  // ---- mật khẩu (+ lối khác ngay trong bảng)
  return (
    <View style={{ marginTop: 12 }}>
      <ONhap nhan={`Mật khẩu đăng nhập AiiGrow của tài khoản ${xn.den || "này"}`} value={mk} onChangeText={setMk} secureTextEntry autoCapitalize="none" placeholder="••••••••" />
      {xn.ma || hen || !xn.henGio ? (
        <Pressable onPress={() => { if (xn.ma) { tt.setCach("ma"); if (!gui) guiMa(); } else if (hen) tt.setCach("hen"); else quenMk(); }} accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}>
          <Chu kieu="rat" co={14} mau={M.chinhInk}>{xn.ma ? `Quên mật khẩu? Nhận mã qua ${tenKenh(xn)}` : hen ? `Quên mật khẩu? Hẹn gỡ sau ${hen} giờ` : "Quên mật khẩu? Nhận mã để đặt mật khẩu mới"}</Chu>
        </Pressable>
      ) : null}
      <BaoLoi loi={loiMxh ?? loi} />
      <Nut chu={chuNut} loai="huy" rong dangChay={dangChay} tat={mk.length < 1} bam={() => nop({ matKhau: mk })} />
      {nutMxh.length ? <Chu co={13} mau={M.chu3} style={{ marginTop: 10, textAlign: "center" }}>hoặc</Chu> : null}
      {nutMxh}
    </View>
  );
}
