// #896 — gỡ máy từ xa không bắt nhớ mật khẩu. Tiêu chí (Nghi 01/12 + trả lời 01/12 14:19):
//   · tài khoản Google / Facebook (không mật khẩu): xác nhận gỡ được KHÔNG cần mật khẩu (đăng nhập lại Google / Facebook);
//   · tài khoản SĐT / email có mật khẩu: vẫn dùng mật khẩu; nhập sai ⇒ báo rõ lý do + cách khác;
//   · quên mật khẩu: «Quên mật khẩu? Nhận mã …» ngay trong hộp ⇒ nhận mã là gỡ được, không bế tắc, không phải đăng xuất.
// Chạy cấu hình như bản thật (NODE_ENV=production, RESEND có khoá — thư giả, đọc mã trong thư; chưa có nhà cung cấp SMS như bản thật).
import { moTheGioi, soKetQua, sleep } from "./khung.mjs";

export default async function () {
  const kq = soKetQua(896);
  const w = await moTheGioi({ ten: "896", gioDau: "2026-12-01T09:00:00+07:00" });
  try {
    /** Nhà có 1 bé + 1 máy Windows đã đồng bộ (gỡ từ xa chỉ có nghĩa với máy đã đồng bộ). */
    const nhaCoMay = async (bm, tenMay) => {
      const con = (await w.m("con", { tok: bm, body: { ten: "Bé Bin", namSinh: 2016 } })).id;
      const ma = (await w.m("ma-ghep", { tok: bm, body: { con, nen: "windows" } })).ma;
      const g = await w.may("ghep", { body: { ma, nen: "windows", tenMay } });
      await w.may("dong-bo", { tok: g.token, body: { clientTime: w.gio().toISOString(), status: { agent: "windows", version: "0.2.47", online: true } } });
      const mayId = (await w.m("tuan-thu", { tok: bm })).ds.find((x) => x.ten === tenMay)?.id;
      return { con, mayId, tokMay: g.token };
    };
    const moHopGo = async (bm, mayId) => {
      await w.vao(`/may/${mayId}`, bm); await w.doi("Gỡ AiiGrow khỏi máy này", 12000);
      await w.bam("Gỡ AiiGrow khỏi máy này (từ xa)"); await w.doi(/Gỡ .*\?/, 8000); await sleep(800);
      return w.chu();
    };
    const coONhapMk = () => w.js(`[...document.querySelectorAll("input")].some((i) => i.type === "password" || /mật khẩu/i.test(i.getAttribute("aria-label") || i.placeholder || ""))`);

    // ---- 1. Tài khoản chỉ Google
    const gg = await w.m("dang-nhap/google", { body: { idToken: w.idTokenGoogle("me.google@gmail.com", "Mẹ Google") }, ip: "10.9.2.1" });
    const nG = await nhaCoMay(gg.token, "MAY-GOOGLE");
    const hopG = await moHopGo(gg.token, nG.mayId); await w.chup("google-hop");
    if (process.env.NT_IN_MAN) console.log("----- hộp Google\n" + hopG.slice(0, 2500));
    const mkG = await coONhapMk();
    const phuDeG = /Gỡ AiiGrow khỏi máy này \(từ xa\)\n([^\n]*)/.exec(hopG)?.[1] ?? "";
    kq.xet(!/mật khẩu/i.test(phuDeG), "TK Google: dòng «Gỡ AiiGrow khỏi máy này (từ xa)» trên trang máy không bảo nhập mật khẩu", `dòng phụ: «${phuDeG}»`);
    kq.xet(/Xác nhận bằng Google/.test(hopG) && !mkG, "TK Google: hộp gỡ có «Xác nhận bằng Google», không đòi mật khẩu", `nút Google: ${/Xác nhận bằng Google/.test(hopG)} · ô mật khẩu: ${mkG}`);
    const goGsai = await w.m(`may/${nG.mayId}/go`, { tok: gg.token, body: { idToken: w.idTokenGoogle("nguoi.khac@gmail.com", "Người khác") }, choLoi: true });
    kq.xet(goGsai.status === 403 && /không phải tài khoản đang đăng nhập/.test(goGsai.body.message ?? ""), "TK Google: tài khoản Google KHÁC không gỡ được (máy chưa gỡ)", `${goGsai.status} ${goGsai.body.message ?? ""}`);
    const goG = await w.m(`may/${nG.mayId}/go`, { tok: gg.token, body: { idToken: w.idTokenGoogle("me.google@gmail.com", "Mẹ Google") }, choLoi: true });
    kq.xet(goG.status === 200 && /dang_go|da_xoa/.test(JSON.stringify(goG.body)), "TK Google: đăng nhập lại Google ⇒ máy chuyển «Đang gỡ» (không cần mật khẩu)", `${goG.status} ${JSON.stringify(goG.body).slice(0, 200)}`);

    // ---- 2. Tài khoản chỉ Facebook
    const fb = await w.m("dang-nhap/facebook", { body: { accessToken: "fb-77001" }, ip: "10.9.2.2" });
    const nF = await nhaCoMay(fb.token, "MAY-FACEBOOK");
    const hopF = await moHopGo(fb.token, nF.mayId); await w.chup("facebook-hop");
    const mkF = await coONhapMk();
    kq.xet(/Xác nhận bằng Facebook/.test(hopF) && !mkF, "TK Facebook: hộp gỡ có «Xác nhận bằng Facebook», không đòi mật khẩu", `nút Facebook: ${/Xác nhận bằng Facebook/.test(hopF)} · ô mật khẩu: ${mkF}`);
    const goF = await w.m(`may/${nF.mayId}/go`, { tok: fb.token, body: { accessToken: "fb-77001" }, choLoi: true });
    kq.xet(goF.status === 200, "TK Facebook: đăng nhập lại Facebook ⇒ gỡ được (không cần mật khẩu)", `${goF.status} ${JSON.stringify(goF.body).slice(0, 200)}`);

    // ---- 3. Tài khoản SĐT có mật khẩu: mật khẩu đúng / sai / quên
    const sdt = await w.dangKy("0996111765", "Mẹ SĐT", "matkhau-896");
    const nS = await nhaCoMay(sdt.token, "MAY-SDT");
    const hopS = await moHopGo(sdt.token, nS.mayId); await w.chup("sdt-hop");
    if (process.env.NT_IN_MAN) console.log("----- hộp SĐT\n" + hopS.slice(0, 2500));
    kq.xet(/Mật khẩu đăng nhập AiiGrow/.test(hopS) && /0996 \*\*\* 765/.test(hopS), "TK SĐT có mật khẩu: hộp ghi rõ «Mật khẩu đăng nhập AiiGrow của tài khoản 0996 *** 765»", hopS.match(/Mật khẩu[^\n]*/)?.[0] ?? "(không thấy dòng mật khẩu)");
    const sai = await w.m(`may/${nS.mayId}/go`, { tok: sdt.token, body: { matKhau: "sai-mat-khau" }, choLoi: true, ip: sdt.ip });
    kq.xet(sai.status === 401 && /Mật khẩu chưa đúng/.test(sai.body.message ?? ""), "TK SĐT: sai mật khẩu ⇒ báo rõ «Mật khẩu chưa đúng …»", `${sai.status} ${sai.body.message ?? ""}`);
    // quên mật khẩu trong hộp
    const coQuen = /Quên mật khẩu/.test(hopS);
    let sauQuen = "";
    let ketQuaGuiMa = "";
    if (coQuen) {
      await w.bam("Quên mật khẩu? Nhận mã để đặt mật khẩu mới"); await sleep(1500); sauQuen = await w.chu(); await w.chup("sdt-quen");
      if (/Gửi mã/.test(sauQuen)) {
        await w.js(`(() => { const i = [...document.querySelectorAll("input")].find((e) => e.offsetParent); if (!i) return; const set = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(i), "value").set; set.call(i, "0996111765"); i.dispatchEvent(new Event("input", { bubbles: true })); })()`);
        await w.bam("Gửi mã"); await sleep(2000); ketQuaGuiMa = await w.chu(); await w.chup("sdt-quen-gui-ma");
      }
    }
    // bằng chứng ĐÃ gửi mã: đếm ngược «Gửi lại sau mm:ss» hoặc hộp «Bản thử: mã là …» (nhãn «Nhập mã 6 số vừa nhận» luôn có sẵn, không tính)
    const quenOk = /Gửi lại sau \d|Bản thử: mã là \d{6}/.test(ketQuaGuiMa) && !/Chưa gửi được/i.test(ketQuaGuiMa);
    if (process.env.NT_IN_MAN) console.log("----- sau bấm Quên (SĐT)\n" + sauQuen.slice(0, 2500));
    const guiMaS = await w.m("xac-nhan/gui-ma", { tok: sdt.token, body: {}, choLoi: true, ip: sdt.ip });
    kq.xet(coQuen && (guiMaS.status === 200 || quenOk), "TK SĐT quên mật khẩu: «Quên mật khẩu? Nhận mã» trong hộp ⇒ nhận được mã để gỡ (không bế tắc)",
      `link trong hộp: ${coQuen} · (bản thật chưa có nhà cung cấp SMS) API gửi mã xác nhận gỡ: ${guiMaS.status} ${guiMaS.body.message ?? JSON.stringify(guiMaS.body).slice(0, 120)} · màn sau khi bấm link: ${sauQuen.split("\n").slice(0, 3).join(" / ")} · bấm «Gửi mã»: ${(ketQuaGuiMa.match(/[^\n]*(mã|Mã)[^\n]*/g) ?? []).slice(-3).join(" / ")}`);
    const okS = await w.m(`may/${nS.mayId}/go`, { tok: sdt.token, body: { matKhau: "matkhau-896" }, choLoi: true, ip: sdt.ip });
    kq.xet(okS.status === 200, "TK SĐT: mật khẩu đúng ⇒ gỡ được", `${okS.status} ${JSON.stringify(okS.body).slice(0, 160)}`);

    // ---- 4. Tài khoản email có mật khẩu, quên mật khẩu ⇒ mã gửi về email
    const em = await w.dangKy("me.email@vidu.vn", "Mẹ Email", "matkhau-896e");
    const nE = await nhaCoMay(em.token, "MAY-EMAIL");
    const hopE = await moHopGo(em.token, nE.mayId);
    const coQuenE = /Quên mật khẩu/.test(hopE);
    if (coQuenE) { await w.bam("Quên mật khẩu"); await sleep(1500); await w.chup("email-quen"); }
    const truoc = w.thu().length;
    const guiMaE = await w.m("xac-nhan/gui-ma", { tok: em.token, body: {}, choLoi: true, ip: em.ip });
    const thuMoi = w.thu().slice(truoc).find((x) => JSON.stringify(x.den).includes("me.email@vidu.vn"));
    const maE = /\b(\d{6})\b/.exec(thuMoi?.text ?? "")?.[1];
    const goE = maE ? await w.m(`may/${nE.mayId}/go`, { tok: em.token, body: { ma: maE }, choLoi: true, ip: em.ip }) : { status: 0, body: {} };
    kq.xet(coQuenE && guiMaE.status === 200 && !!maE && goE.status === 200, "TK email quên mật khẩu: mã 6 số gửi về email ⇒ nhập mã là gỡ được",
      `link trong hộp: ${coQuenE} · gửi mã ${guiMaE.status} · thư ${thuMoi ? "có" : "không"} · gỡ bằng mã ${goE.status} ${JSON.stringify(goE.body).slice(0, 120)}`);
    // mã sai (khi đang có mã còn hạn) ⇒ báo rõ
    const nE2 = await nhaCoMay(em.token, "MAY-EMAIL-2");
    await w.m("xac-nhan/gui-ma", { tok: em.token, body: {}, choLoi: true, ip: em.ip });
    const maThat = /\b(\d{6})\b/.exec(w.thu().pop()?.text ?? "")?.[1];
    const maSai = await w.m(`may/${nE2.mayId}/go`, { tok: em.token, body: { ma: maThat === "000000" ? "111111" : "000000" }, choLoi: true, ip: em.ip });
    kq.xet(maSai.status === 401 && /Mã chưa đúng/.test(maSai.body.message ?? ""), "TK email: nhập sai mã ⇒ báo «Mã chưa đúng …»", `${maSai.status} ${maSai.body.message ?? ""}`);
    kq.bo("Nút «Xác nhận bằng Google/Facebook» mở cửa sổ đăng nhập thật", "cần tài khoản Google/Facebook thật — bộ này kiểm máy chủ nhận id_token/access token hợp lệ (ký bằng khoá giả) và hộp có đúng nút");
  } finally { await w.dong(); }
  return kq.ds;
}
