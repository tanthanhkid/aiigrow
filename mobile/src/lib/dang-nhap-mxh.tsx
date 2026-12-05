// Đăng nhập / tạo tài khoản bằng Google, Facebook (thiết kế chốt 04–05/11, màn Chào / Đăng ký / Đăng nhập) — expo-auth-session.
//   · Google: lấy id_token (web: popup, luồng id_token; iOS / Android: trình duyệt hệ thống + đổi mã lấy token, redirect
//     `vn.aiilab.aiigrow:/oauthredirect`) ⇒ POST dang-nhap/google. Đổi mã do app tự làm (doi-ma-google.ts) — thư viện tự đổi thì nuốt lỗi.
//   · Facebook: lấy access token (redirect native `fb<APP_ID>://authorize`) ⇒ POST dang-nhap/facebook.
// Client id là giá trị CÔNG KHAI, gắn lúc dựng app bằng EXPO_PUBLIC_* (docs/OAUTH.md). Nút chỉ hiện khi app có client id cho nền tảng đang chạy
// VÀ máy chủ báo bật (GET cau-hinh-dang-nhap — thiếu env phía máy chủ thì ẩn, không để Ba Mẹ bấm vào lỗi 503).
// Popup web quay về /oauthredirect: _layout gọi WebBrowser.maybeCompleteAuthSession() (một chỗ duy nhất).
// Sau khi vào: giống đăng nhập / đăng ký thường (useVaoSau — dùng chung với màn Đăng nhập).
import { useEffect, useRef, useState } from "react";
import { Platform, View } from "react-native";
import * as Google from "expo-auth-session/providers/google";
import * as Facebook from "expo-auth-session/providers/facebook";
import { exchangeCodeAsync, type AuthRequest, type AuthSessionResult } from "expo-auth-session";
import * as WebBrowser from "expo-web-browser";
import { bm } from "./api";
import { layIdTokenGoogle } from "./doi-ma-google";
import { usePhien } from "./phien";
import { DieuKhoan, NutMxh, NutSdt, TieuDe } from "./lan-dau";

const GOOGLE = {
  web: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID || undefined,
  ios: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID || undefined,
  android: process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID || undefined,
};
const FB_APP_ID = process.env.EXPO_PUBLIC_FACEBOOK_APP_ID || undefined;
const googleMayNay = Platform.OS === "ios" ? GOOGLE.ios : Platform.OS === "android" ? GOOGLE.android : GOOGLE.web;
/** Web: redirect về đúng nguồn đang chạy (prod https://aiigrow.aiilab.vn/oauthredirect) — native để thư viện tự chọn scheme. */
const veWeb = () => (Platform.OS === "web" ? `${globalThis.location?.origin ?? ""}/oauthredirect` : undefined);

export type LoaiMxh = "google" | "facebook";
/** Thân gửi máy chủ: {idToken} (Google) hoặc {accessToken} (Facebook). */
export type TokenMxh = { idToken: string } | { accessToken: string };
type CauHinh = { google: boolean; facebook: boolean };
type CoMxh = CauHinh & { san: boolean };
let nhoCauHinh: { p: Promise<CauHinh>; luc: number } | null = null;
/** Nút nào hiện được: máy chủ bật + app có client id. Nhớ 60 giây (máy chủ vừa bật env thì lần mở màn sau thấy ngay); lỗi mạng ⇒ coi như tắt. */
export function useCoMxh(): CoMxh {
  const [ch, setCh] = useState<CoMxh>({ google: false, facebook: false, san: !googleMayNay && !FB_APP_ID });
  useEffect(() => {
    if (!googleMayNay && !FB_APP_ID) return;
    if (!nhoCauHinh || Date.now() - nhoCauHinh.luc > 60_000)
      nhoCauHinh = { luc: Date.now(), p: bm.goi<CauHinh>("cau-hinh-dang-nhap").catch(() => { nhoCauHinh = null; return { google: false, facebook: false }; }) };
    let song = true;
    nhoCauHinh.p.then((r) => song && setCh({ google: !!r.google && !!googleMayNay, facebook: !!r.facebook && !!FB_APP_ID, san: true }));
    return () => { song = false; };
  }, []);
  return ch;
}

/** Ngữ cảnh rẽ nhánh sau khi vào: `moi` = token link mời (…/moi?ma=; "1" = được mời nhưng không có link), `duocMoi` = nhánh «Tôi được mời vào nhà». */
export type NgaCanh = { moi?: string; duocMoi?: boolean };
export type KetQuaVao = { token: string; moi?: boolean; loiMoi?: unknown[] };

/** Có phiên rồi thì đi đâu — chung cho đăng nhập mật khẩu (dang-nhap.tsx) và Google / Facebook. */
export function useVaoSau(nc: NgaCanh) {
  const { vao } = usePhien();
  return async (r: KetQuaVao) => {
    const denMoi = nc.moi && nc.moi !== "1" ? `/moi/vao?ma=${encodeURIComponent(nc.moi)}` : "/moi/vao";
    // tài khoản mới: như đăng ký (otp.tsx) — có lời mời / có link mời / nhánh được mời ⇒ màn Lời mời, không thì Lần đầu (tên Con)
    if (r.moi) { await vao(r.token, true, r.loiMoi?.length || nc.moi || nc.duocMoi ? denMoi : "/thiet-lap/ten-con"); return; }
    // tài khoản cũ: mở từ link mời / bấm «Tôi được mời» ⇒ luôn sang Lời mời (#877: nhà đã có Con / máy vẫn nhận được, xác nhận ở /moi/vao);
    // chỉ có lời mời chờ (không chủ ý) mà nhà đã có Con ⇒ vào Trang chủ, lời mời hiện ở đó
    if (!r.loiMoi?.length && !nc.moi && !nc.duocMoi) { await vao(r.token); return; }
    await bm.dat(r.token);
    const g = await bm.goi<{ con: unknown[] }>("gia-dinh").catch(() => ({ con: [1] }));
    await vao(r.token, false, g.con.length && !nc.moi && !nc.duocMoi ? "/" : denMoi);
  };
}

const LOI_HUY = "Chưa xác minh được — thử lại, hoặc dùng số điện thoại nhé.";

/** Nút Google / Facebook đã nối OAuth: lấy token xong gọi `khiCo`. Chỉ dựng khi `useCoMxh()` báo bật (hook thư viện ném lỗi khi thiếu client id).
 *  Đọc kết quả từ `response` của hook (không từ promise của promptAsync): Google trên iOS / Android chỉ có id_token SAU bước đổi mã. */
export function NutMxhThat(p: { loai: LoaiMxh; to?: boolean; bien?: "moi" | "dn"; chu?: string; bao: (chu: string) => void; khiCo: (t: TokenMxh) => Promise<void> }) {
  return p.loai === "google" ? <NutGoogle {...p} /> : <NutFacebook {...p} />;
}

/** Kết quả «success» của hook (params + authentication). */
type KqXong = { params: Record<string, string>; authentication: { idToken?: string; accessToken?: string } | null };

/** `layToken`: kết quả «success» ⇒ token gửi máy chủ (Google native: đổi mã ở đây). Ném lỗi có câu báo ⇒ hiện đúng câu đó cho Ba Mẹ.
 *  #969: bấm là nút chuyển NGAY sang «Đang mở …» và khoá bấm lần hai tới khi xong / Ba Mẹ đóng cửa sổ / lỗi. Yêu cầu OAuth chưa dựng xong
 *  (lần bấm đầu sau khi mở màn — trước đây nút đứng im) ⇒ nhớ lần bấm, dựng xong thì tự mở; quá HAN_CHO_MS vẫn chưa dựng được ⇒ báo lỗi.
 *  Web (Nghi test 05/12): cửa sổ Google còn mở (Ba Mẹ không thấy — nằm sau / ở tab khác) thì bấm Facebook đứng im — thư viện khoá một phiên
 *  một lúc, trả «locked» ⇒ nút về ngay, không đổi chữ. Nên web tự mở cửa sổ (WebBrowser.openAuthSessionAsync, không qua khoá promptAsync):
 *  bấm nút kia ⇒ đóng cửa sổ cũ, nút cũ về thường, mở cửa sổ mới ngay trong lần bấm; trình duyệt chặn cửa sổ bật lên ⇒ báo rõ cách mở. */
const HAN_CHO_MS = 10_000;
export const LOI_CHAN_CUA_SO = "Trình duyệt đang chặn cửa sổ đăng nhập — cho phép cửa sổ bật lên của trang này rồi bấm lại nhé.";
export const LOI_BAM_LAI = "Cửa sổ đăng nhập chưa mở được — bấm lại nút nhé.";
// không đặt windowName: cửa sổ cũ vừa close() có thể vẫn trả về theo tên ⇒ cửa sổ mới chết theo (mỗi lần một cửa sổ _blank)
const CUA_SO_WEB = { windowFeatures: { width: 515, height: 680 } };
/** Web: phiên đăng nhập đang mở (một cửa sổ một lúc, chung mọi nút MXH trên màn). `bo` = nút đó về thường, bỏ kết quả muộn. */
let phienWeb: { bo: () => void } | null = null;
function useXuLy(loai: LoaiMxh, req: AuthRequest | null, res: AuthSessionResult | null, moCua: () => Promise<AuthSessionResult>, bao: (chu: string) => void,
  khiCo: (t: TokenMxh) => Promise<void>, layToken: (r: KqXong) => Promise<string | undefined>) {
  const [dang, setDang] = useState(false);
  const dangRef = useRef(false);       // chặn bấm đúp trong cùng một khung hình (state chưa kịp vẽ lại)
  const choReq = useRef(false);        // đã bấm khi yêu cầu chưa sẵn ⇒ mở khi sẵn
  const daXuLy = useRef<AuthSessionResult | null>(null);
  const cuaToi = useRef<{ bo: () => void } | null>(null);   // phiên web của chính nút này (rời màn chỉ đóng cửa sổ của mình)
  const san = Platform.OS === "web" ? !!req?.url : !!req;   // web luôn tự mở cửa sổ (không lẫn promptAsync — khoá của nó treo khi cửa sổ bị đóng hộ)
  const datDang = (v: boolean) => { dangRef.current = v; setDang(v); };
  /** `muon`: mở sau lần bấm (yêu cầu vừa dựng xong) — bị chặn là do mất cử chỉ bấm, không phải cài đặt trình duyệt ⇒ bảo bấm lại. */
  const baoLoi = (e: unknown, muon = false) => bao((e as { code?: string } | null)?.code === "ERR_WEB_BROWSER_BLOCKED" ? (muon ? LOI_BAM_LAI : LOI_CHAN_CUA_SO) : LOI_HUY);
  /** Kết quả cửa sổ (đã ở «đang» từ lúc bấm). Khác «success» thì về thường; Ba Mẹ tự đóng cửa sổ ⇒ không báo lỗi. */
  const xuLy = (r: AuthSessionResult) => {
    if (r.type === "cancel" || r.type === "dismiss" || r.type === "opened" || r.type === "locked") { datDang(false); return; }
    if (r.type !== "success") { datDang(false); bao(LOI_HUY); return; }
    vaoBang(r);
  };
  const vaoBang = (r: AuthSessionResult) => {
    dangRef.current = true;
    layToken(r as KqXong)
      .then((tk) => {
        if (!tk) { bao(LOI_HUY); return; }
        return khiCo(loai === "google" ? { idToken: tk } : { accessToken: tk });
      })
      .catch((e) => bao(e instanceof Error && e.message ? e.message : LOI_HUY))
      .finally(() => datDang(false));
  };
  const moWeb = (rq: AuthRequest, muon: boolean) => {
    phienWeb?.bo();                        // nút kia đang mở cửa sổ ⇒ về thường (kết quả muộn của nó bị bỏ)
    WebBrowser.dismissAuthSession();       // đóng cửa sổ cũ ⇒ cửa sổ mới mở ngay trong lần bấm này (không bị coi là bật lên tự ý)
    let bo = false;
    const phien = { bo: () => { bo = true; datDang(false); } };
    phienWeb = phien; cuaToi.current = phien;
    const xong = () => { if (phienWeb === phien) phienWeb = null; if (cuaToi.current === phien) cuaToi.current = null; };
    let mo: Promise<WebBrowser.WebBrowserAuthSessionResult>;
    try { mo = WebBrowser.openAuthSessionAsync(rq.url ?? "", rq.redirectUri, CUA_SO_WEB); } catch (e) { mo = Promise.reject(e); }
    const luc = performance.now();   // không Date.now(): đồng hồ trang có thể bị chỉnh / giả
    mo.then((r) => {
      if (bo) return; xong();
      // trình chặn cửa sổ bật lên kiểu đóng ngay (Brave, tiện ích chặn, trình duyệt trong app) ⇒ «dismiss» sau ~1 giây: báo, không im lặng
      if (r.type === "dismiss" && performance.now() - luc < 1500) { datDang(false); bao(LOI_CHAN_CUA_SO); return; }
      xuLy(r.type === "success" ? (rq.parseReturnUrl(r.url) as AuthSessionResult) : { type: r.type } as AuthSessionResult); })
      .catch((e) => { if (bo) return; xong(); datDang(false); baoLoi(e, muon); });
  };
  const mo = (muon = false) => {
    if (Platform.OS === "web") { if (req?.url) moWeb(req, muon); return; }
    moCua()
      .then((r) => { if (r.type !== "success") datDang(false); })
      .catch((e) => { datDang(false); baoLoi(e); });
  };
  useEffect(() => {
    if (!choReq.current) return;
    if (san) { choReq.current = false; mo(true); return; }
    const t = setTimeout(() => { if (!choReq.current) return; choReq.current = false; datDang(false); bao(LOI_HUY); }, HAN_CHO_MS);
    return () => clearTimeout(t);
  }, [san, dang]);    // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    // native: kết quả đọc từ `response` của hook (Google iOS / Android chỉ có id_token SAU bước đổi mã); nút về thường do mo() (moCua().then)
    if (!res || daXuLy.current === res) return;
    daXuLy.current = res;
    if (res.type === "cancel" || res.type === "dismiss" || res.type === "opened" || res.type === "locked") return;
    if (res.type !== "success") { bao(LOI_HUY); return; }
    vaoBang(res);
  }, [res]);          // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => { if (cuaToi.current && phienWeb === cuaToi.current) { phienWeb = null; WebBrowser.dismissAuthSession(); } }, []);   // rời màn ⇒ đóng cửa sổ của mình
  const bam = () => {
    if (dangRef.current) return;
    datDang(true);
    if (san) mo(); else choReq.current = true;
  };
  return { dang, bam };
}

type PNut = { to?: boolean; bien?: "moi" | "dn"; chu?: string; bao: (chu: string) => void; khiCo: (t: TokenMxh) => Promise<void> };
function NutGoogle({ to, bien, chu, bao, khiCo }: PNut) {
  // shouldAutoExchangeCode: false — thư viện tự đổi mã thì lỗi bị nuốt (nút đứng im); app tự đổi để báo lỗi rõ (doi-ma-google.ts)
  const [req, res, moCua] = Google.useIdTokenAuthRequest({
    webClientId: GOOGLE.web, iosClientId: GOOGLE.ios, androidClientId: GOOGLE.android, selectAccount: true, redirectUri: veWeb(),
    shouldAutoExchangeCode: false,
  });
  const { dang, bam } = useXuLy("google", req, res, moCua, bao, khiCo, (r) => layIdTokenGoogle(r, (code) => exchangeCodeAsync({
    clientId: googleMayNay ?? "", redirectUri: req?.redirectUri ?? "", code, extraParams: { code_verifier: req?.codeVerifier ?? "" },
  }, Google.discovery)));
  return <NutMxh loai="google" to={to} bien={bien} chu={chu} dang={dang} bam={bam} />;
}

function NutFacebook({ to, bien, chu, bao, khiCo }: PNut) {
  const [req, res, moCua] = Facebook.useAuthRequest({ clientId: FB_APP_ID, scopes: ["public_profile", "email"], redirectUri: veWeb() });
  const { dang, bam } = useXuLy("facebook", req, res, moCua, bao, khiCo, async (r) => r.params.access_token || r.authentication?.accessToken);
  return <NutMxh loai="facebook" to={to} bien={bien} chu={chu} dang={dang} bam={bam} />;
}

/** Nút «Tiếp tục với Google / Facebook» ở màn Chào / Đăng ký / Đăng nhập: token ⇒ POST dang-nhap/<loai> ⇒ vào. */
export function NutDangNhapMxh({ loai, to, bien, bao, nc = {} }: { loai: LoaiMxh; to?: boolean; bien?: "moi" | "dn"; bao: (chu: string) => void; nc?: NgaCanh }) {
  const vaoSau = useVaoSau(nc);
  return <NutMxhThat loai={loai} to={to} bien={bien} bao={bao} khiCo={async (t) => vaoSau(await bm.goi<KetQuaVao>(`dang-nhap/${loai}`, t))} />;
}

/** Phần dưới màn «Tạo tài khoản» / «Vào nhà cùng …» (bm1-chao + nhánh được mời): Google (to, vàng kim), Facebook + Số điện thoại, điều khoản
 *  (bàn bm1-chao `.day`: các hàng cách 6, hai nút nhỏ cách 10). Nút MXH nào chưa bật thì ẩn — Số điện thoại giãn ra chiếm chỗ.
 *  `tieu` + `loi` (chỉ nhánh được mời, màn moi/index): tiêu đề + một câu đứng NGAY TRÊN nút; màn Tạo tài khoản đặt tiêu đề dưới sân Grow (TieuSan). */
export function ChonCachTaoTk({ tieu, loi, sdt, bao, nc, bien }: { /** `moi` = bàn them-ux0c23p4 (nút cao 56, điều khoản vàng nâu) */ bien?: "moi"; tieu?: string; loi?: string; sdt: () => void; bao: (chu: string) => void; nc?: NgaCanh }) {
  const co = useCoMxh();
  return (
    <View style={{ gap: tieu ? 14 : 10 }}>
      {tieu ? <TieuDe chu={tieu} phu={loi} giua /> : null}
      {co.google ? <NutDangNhapMxh loai="google" to bien={bien} bao={bao} nc={nc} /> : null}
      <View style={{ flexDirection: "row", gap: 10 }}>
        {co.facebook ? <NutDangNhapMxh loai="facebook" bien={bien} bao={bao} nc={nc} /> : null}
        <NutSdt bien={bien} bam={sdt} />
      </View>
      <DieuKhoan vang={bien === "moi"} />
    </View>
  );
}
