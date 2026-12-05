// #969 — nút Google / Facebook ở màn Đăng nhập (web Ba Mẹ). Tiêu chí (issue #969 + Nghi test 05/12):
//   · bấm Google ⇒ nút chuyển ngay «Đang mở Google…» (khoá bấm lần hai) VÀ cửa sổ đăng nhập Google mở ra;
//   · cửa sổ Google còn mở mà bấm Facebook ⇒ cửa sổ Google đóng, nút Google về thường, nút Facebook «Đang mở Facebook…» + cửa sổ Facebook mở
//     (trước: thư viện khoá một phiên một lúc ⇒ Facebook đứng im, không đổi chữ);
//   · Ba Mẹ tự đóng cửa sổ ⇒ nút về thường, không báo lỗi;
//   · cửa sổ Google trả id_token (giả, ký bằng khoá của thế giới này) ⇒ vào được nhà (luồng đăng nhập chạy hết).
// Tài khoản Google / Facebook thật: không kiểm tự động được (BỎ) — cửa sổ được điều hướng thẳng về /oauthredirect như Google trả.
import { moTheGioi, soKetQua, sleep } from "./khung.mjs";

export default async function () {
  const kq = soKetQua(969);
  const w = await moTheGioi({ ten: "969", gioDau: "2026-12-05T09:00:00+07:00", chanMxh: true });
  try {
    const G = "Tiếp tục với Google", F = "Tiếp tục với Facebook", GD = "Đang mở Google…", FD = "Đang mở Facebook…";
    const cuaSo = async (host) => (await w.trangMo()).filter((t) => { try { return new URL(t.url).host.endsWith(host); } catch { return false; } });
    const doiDk = async (dk, ms = 6000) => { for (let t = 0; t < ms; t += 250) { if (await dk()) return true; await sleep(250); } return false; };

    await w.vao("/dang-nhap", null);
    await w.doi("Chào Ba Mẹ!");
    const coNut = await doiDk(() => w.coNhan(G), 10000);
    kq.xet(coNut && await w.coNhan(F), "màn Đăng nhập có nút Google và Facebook", `Google: ${coNut} · Facebook: ${await w.coNhan(F)}`);

    // ---- 1. Google: đổi chữ + mở cửa sổ
    await w.bamThat(G);
    const gMo = await doiDk(async () => (await cuaSo("accounts.google.com")).length > 0);
    kq.xet(await w.coNhan(GD), "bấm Google ⇒ nút «Đang mở Google…» (khoá bấm lần hai)", `nhãn nút: ${await w.coNhan(GD) ? GD : "(vẫn chữ cũ)"}`);
    kq.xet(gMo, "bấm Google ⇒ cửa sổ đăng nhập Google mở ra", (await w.trangMo()).map((t) => t.url.slice(0, 80)).join(" | "));
    await w.chup("google-dang-mo");

    // ---- 2. Google còn mở ⇒ bấm Facebook
    await w.bamThat(F);
    const fMo = await doiDk(async () => (await cuaSo("facebook.com")).length > 0);
    const gDong = await doiDk(async () => (await cuaSo("accounts.google.com")).length === 0);
    kq.xet(await w.coNhan(FD), "cửa sổ Google còn mở, bấm Facebook ⇒ nút «Đang mở Facebook…»", `nhãn: ${await w.coNhan(FD) ? FD : "(không đổi)"}`);
    await sleep(2000);   // thư viện dò cửa sổ đóng mỗi giây — cửa sổ Facebook phải còn sống sau đó, nút vẫn «đang»
    const fCon = (await cuaSo("facebook.com")).length > 0 && await w.coNhan(FD);
    kq.xet(fMo && gDong && fCon, "… cửa sổ Facebook mở (vẫn còn sau 2 giây), cửa sổ Google đóng", `Facebook mở: ${fMo} · còn sau 2 giây: ${fCon} · Google đóng: ${gDong}`);
    kq.xet(await w.coNhan(G), "… nút Google về «Tiếp tục với Google»", `Google thường: ${await w.coNhan(G)}`);
    await w.chup("facebook-dang-mo");

    // ---- 3. Ba Mẹ tự đóng cửa sổ Facebook ⇒ nút về thường, không báo lỗi
    for (const t of await cuaSo("facebook.com")) await w.dongTrang(t.id);
    const fVe = await doiDk(() => w.coNhan(F), 5000);
    const chu3 = await w.chu();
    kq.xet(fVe && !/Chưa xác minh được|đang chặn cửa sổ/.test(chu3), "đóng cửa sổ Facebook ⇒ nút về «Tiếp tục với Facebook», không báo lỗi", `về thường: ${fVe}`);

    // ---- 4. Google trả id_token ⇒ vào nhà
    await w.bamThat(G);
    await doiDk(async () => (await cuaSo("accounts.google.com")).length > 0);
    const gc = (await cuaSo("accounts.google.com"))[0];
    if (!gc) kq.xet(false, "Google trả id_token ⇒ vào được nhà", "không có cửa sổ Google để trả kết quả");
    else {
      const u = new URL(gc.url);
      const state = u.searchParams.get("state") ?? "";
      const tok = w.idTokenGoogle("me.969@gmail.com", "Mẹ Hoa");
      // điều hướng TỪ trong cửa sổ (như trang Google tự chuyển về) — Page.navigate của CDP là điều hướng phía trình duyệt, cắt window.opener
      await w.jsTrang(gc, `location.href = ${JSON.stringify(`${w.GOC}/oauthredirect#id_token=${encodeURIComponent(tok)}&state=${encodeURIComponent(state)}`)}`);
      await sleep(800);
      const vaoDuoc = await doiDk(async () => !!(await w.js(`localStorage.getItem("aiig_bm")`)), 15000);
      const conCuaSo = (await w.trangMo()).length;
      kq.xet(vaoDuoc, "cửa sổ Google trả id_token ⇒ app đăng nhập (có phiên Ba Mẹ)", `phiên: ${vaoDuoc} · trang còn mở: ${conCuaSo} · state: ${state ? "có" : "thiếu"}`);
      await sleep(1500);
      await w.chup("google-vao");
    }
    kq.bo("đăng nhập bằng tài khoản Google / Facebook thật", "cần tài khoản thật — bộ này mở đúng cửa sổ và trả id_token giả về /oauthredirect như Google trả");
  } finally {
    await w.dong();
  }
}
