// Universal link ghép iPhone/iPad vào app AiiGrow (MỘT app cho Ba Mẹ và máy Con, #1068): `huongDanCai("ios")` in QR `<máy chủ>/cai/<token>`
// (lib/chuyen-doi.ts). iOS chỉ mở thẳng app khi máy chủ phục vụ apple-app-site-association (AASA) khớp appID và app khai
// `applinks:<miền>` (mobile/app.config.ts); chưa cài app thì rơi vào trang /cai/<token>. App nhận /cai/<token> ⇒ màn ghép, bấm «Ghép máy với Ba Mẹ» là ghép bằng token (#1086).
const BUNDLE_APP = "vn.aiilab.aiigrow";
/** App rời «AiiGrow Con» cũ (agent-ios) — bỏ hẳn từ 08/12; giữ trong AASA tới khi gỡ agent-ios khỏi repo (máy còn cài bản cũ vẫn mở được). */
const BUNDLE_APP_CON_CU = "vn.aiilab.aiigrow.con";
// Team ID của tài khoản Apple Developer AiiLab (không phải bí mật — nằm trong mọi appID công khai). Đổi bằng env APPLE_TEAM_ID khi đổi tài khoản.
const TEAM_MAC_DINH = "ADUL7HT969";

export const teamId = (env: Record<string, string | undefined> = process.env) => (env.APPLE_TEAM_ID ?? "").trim() || TEAM_MAC_DINH;

export function aasa(env: Record<string, string | undefined> = process.env) {
  const t = teamId(env);
  return { applinks: { details: [{ appIDs: [`${t}.${BUNDLE_APP}`, `${t}.${BUNDLE_APP_CON_CU}`], components: [{ "/": "/cai/*" }] }] } };
}

/** Token trong đường /cai/<token>: chỉ giữ ký tự an toàn (token gói cài là chuỗi base64url/hex) — tránh chèn chữ lạ vào trang. */
export const chuanToken = (t: unknown): string => String(t ?? "").replace(/[^A-Za-z0-9_-]/g, "").slice(0, 200);
/** Mở app AiiGrow bằng scheme (nút trên trang /cai khi universal link không tự mở app) ⇒ app vào màn ghép với token. */
export const lienKetApp = (token: string) => `aiigrow://cai/${chuanToken(token)}`;
