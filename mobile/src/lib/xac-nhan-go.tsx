// #896: phần «xác nhận là Ba Mẹ» trong bảng Gỡ máy / Xoá hẳn — theo ĐÚNG cách tài khoản đăng nhập (máy chủ quyết định: GET toi › xacNhan,
// server/lib/xac-nhan-lai.ts; máy chủ kiểm lại khi gỡ):
//   · có mật khẩu ⇒ ô mật khẩu đăng nhập AiiGrow (ghi rõ tài khoản nào) + «Quên mật khẩu? Nhận mã …» ngay trong bảng (không phải đăng xuất);
//   · đăng nhập bằng Google / Facebook ⇒ nút «Xác nhận bằng Google / Facebook» (đăng nhập lại đúng tài khoản đó), không cần mật khẩu;
//   · mã 6 số gửi về chính SĐT / email đăng nhập.
import { useState } from "react";
import { Pressable, View } from "react-native";
import { bm } from "./api";
import { NutMxhThat, useCoMxh, type TokenMxh } from "./dang-nhap-mxh";
import { Bao, BaoLoi, Chu, M, Nut, ONhap } from "./ui";

export type XacNhan = { matKhau: boolean; google: boolean; facebook: boolean; ma: "sdt" | "email" | null; den: string };
/** Thân gửi kèm POST may/:id/go. */
export type BangChung = { matKhau: string } | { ma: string } | TokenMxh;

/** Bản app cũ / máy chủ cũ chưa trả `xacNhan` ⇒ suy từ coMatKhau như trước. */
export const xacNhanTu = (b: { coMatKhau?: boolean; dinhDanh?: string; laFacebook?: boolean; xacNhan?: XacNhan }): XacNhan =>
  b.xacNhan ?? { matKhau: b.coMatKhau !== false, google: b.coMatKhau === false && !b.laFacebook, facebook: b.coMatKhau === false && !!b.laFacebook, ma: null, den: b.dinhDanh ?? "" };

const tenKenh = (x: XacNhan) => (x.ma === "email" ? "email" : "số điện thoại");

export function XacNhanGo({ xn, chuNut, dangChay, loi, lam, quenMk }: {
  xn: XacNhan; chuNut: string; dangChay: boolean; loi: string | null;
  /** gửi lệnh với bằng chứng đã có */ lam: (bc: BangChung) => void;
  /** tài khoản có mật khẩu nhưng không nhận mã được (SĐT chưa có tin nhắn) ⇒ sang «Quên mật khẩu» */ quenMk: () => void;
}) {
  const co = useCoMxh();
  const mxh = (["google", "facebook"] as const).filter((n) => xn[n] && co[n]);
  const [cach, setCach] = useState<"mk" | "ma">(xn.matKhau || !xn.ma ? "mk" : "ma");
  const [mk, setMk] = useState("");
  const [ma, setMa] = useState("");
  const [gui, setGui] = useState<{ guiDen: string; ma?: string } | null>(null);
  const [dangGui, setDangGui] = useState(false);
  const [loiGui, setLoiGui] = useState<string | null>(null);
  const [loiMxh, setLoiMxh] = useState<string | null>(null);
  const guiMa = async () => {
    setDangGui(true); setLoiGui(null);
    try { setGui(await bm.goi<{ guiDen: string; ma?: string }>("xac-nhan/gui-ma", {})); setMa(""); }
    catch (e) { setLoiGui(e instanceof Error ? e.message : "Chưa gửi được mã — thử lại"); }
    finally { setDangGui(false); }
  };
  const nutMxh = mxh.map((n) => (
    <View key={n} style={{ marginTop: 8 }}>
      <NutMxhThat loai={n} chu={`Xác nhận bằng ${n === "google" ? "Google" : "Facebook"}`} bao={setLoiMxh} khiCo={async (t) => { setLoiMxh(null); lam(t); }} />
    </View>
  ));
  const tenMxh = xn.google ? "Google" : "Facebook";

  // ---- không mật khẩu, đăng nhập bằng Google / Facebook
  if (!xn.matKhau && (xn.google || xn.facebook)) return (
    <View style={{ marginTop: 12 }}>
      <Chu co={13} mau={M.chu3}>{`Tài khoản ${xn.den} đăng nhập bằng ${tenMxh}. Đăng nhập lại ${tenMxh} để xác nhận là Ba Mẹ — không cần mật khẩu.`}</Chu>
      {co.san && !mxh.length ? <Bao loai="canh" tieu="Chưa xác nhận được" loi={`Đăng nhập ${tenMxh} đang tắt — thử lại sau.`} /> : nutMxh}
      <BaoLoi loi={loiMxh ?? loi} />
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
          <BaoLoi loi={loi ?? loiGui} />
          <Nut chu={chuNut} loai="huy" rong dangChay={dangChay} tat={ma.length !== 6} bam={() => lam({ ma })} />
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
        <Pressable onPress={() => setCach("mk")} accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}>
          <Chu kieu="rat" co={14} mau={M.chinhInk}>Nhập mật khẩu thay cho mã</Chu>
        </Pressable>
      ) : null}
    </View>
  );

  // ---- mật khẩu (+ lối khác ngay trong bảng)
  return (
    <View style={{ marginTop: 12 }}>
      <ONhap nhan={`Mật khẩu đăng nhập AiiGrow của tài khoản ${xn.den || "này"}`} value={mk} onChangeText={setMk} secureTextEntry autoCapitalize="none" placeholder="••••••••" />
      <Pressable onPress={() => { if (xn.ma) { setCach("ma"); if (!gui) guiMa(); } else quenMk(); }} accessibilityRole="link" style={{ minHeight: 44, justifyContent: "center" }}>
        <Chu kieu="rat" co={14} mau={M.chinhInk}>{xn.ma ? `Quên mật khẩu? Nhận mã qua ${tenKenh(xn)}` : "Quên mật khẩu? Nhận mã để đặt mật khẩu mới"}</Chu>
      </Pressable>
      <BaoLoi loi={loiMxh ?? loi} />
      <Nut chu={chuNut} loai="huy" rong dangChay={dangChay} tat={mk.length < 1} bam={() => lam({ matKhau: mk })} />
      {nutMxh.length ? <Chu co={13} mau={M.chu3} style={{ marginTop: 10, textAlign: "center" }}>hoặc</Chu> : null}
      {nutMxh}
    </View>
  );
}
