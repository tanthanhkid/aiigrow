// #896 — gỡ máy từ xa không bắt nhớ mật khẩu. Tiêu chí (Nghi 01/12 + trả lời 01/12 14:19):
//   · tài khoản Google / Facebook (không mật khẩu): xác nhận gỡ được KHÔNG cần mật khẩu (đăng nhập lại Google / Facebook);
//   · tài khoản SĐT / email có mật khẩu: vẫn dùng mật khẩu; nhập sai ⇒ báo rõ lý do + cách khác;
//   · quên mật khẩu: «Quên mật khẩu? …» ngay trong hộp ⇒ nhận mã là gỡ được (email); SĐT chưa có kênh tin nhắn ⇒ «Hẹn gỡ sau 24 giờ» không mật khẩu
//     (mọi Ba Mẹ được báo, huỷ được, tới giờ máy nhận lệnh gỡ) — không bế tắc, không phải đăng xuất.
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
    /** Trang máy đang mở: «Gỡ máy» ở đáy màn ⇒ bảng «Gỡ <máy> bằng cách nào?» (#967). Trả dòng phụ của «Gỡ từ xa» ("" = không đọc được ⇒ tiêu chí ĐỎ). */
    const moBangChon = async (tenMay) => {
      if (!(await w.doi("Gỡ máy", 12000)) || !(await w.bam("Gỡ máy")) || !(await w.doi(`Gỡ ${tenMay} bằng cách nào?`, 8000))) return "";
      await sleep(800);
      const c = await w.chu();
      return /\nGỡ từ xa\n([^\n]+)/.exec(c.slice(c.indexOf(`Gỡ ${tenMay} bằng cách nào?`)))?.[1]?.trim() ?? "";
    };
    /** Đi đúng đường Ba Mẹ bấm: trang máy ⇒ «Gỡ máy» ⇒ «Gỡ từ xa» ⇒ bảng «Gỡ <máy>?». Không tới được bảng ⇒ hop rỗng (mọi tiêu chí về hộp ĐỎ). */
    const moHopGo = async (bm, mayId, tenMay) => {
      await w.vao(`/may/${mayId}`, bm);
      const phu = await moBangChon(tenMay);
      if (!phu || !(await w.bam("Gỡ từ xa")) || !(await w.doi(`Gỡ ${tenMay}?`, 8000))) return { phu, hop: "" };
      await sleep(800);
      return { phu, hop: await w.chu() };
    };
    const coONhapMk = () => w.js(`[...document.querySelectorAll("input")].some((i) => i.type === "password" || /mật khẩu/i.test(i.getAttribute("aria-label") || i.placeholder || ""))`);

    // ---- 1. Tài khoản chỉ Google
    const gg = await w.m("dang-nhap/google", { body: { idToken: w.idTokenGoogle("me.google@gmail.com", "Mẹ Google") }, ip: "10.9.2.1" });
    const nG = await nhaCoMay(gg.token, "MAY-GOOGLE");
    const { phu: phuG, hop: hopG } = await moHopGo(gg.token, nG.mayId, "MAY-GOOGLE"); await w.chup("google-hop");
    if (process.env.NT_IN_MAN) console.log("----- hộp Google\n" + hopG.slice(0, 2500));
    const mkG = await coONhapMk();
    kq.xet(/đăng nhập lại Google/.test(phuG) && !/mật khẩu/i.test(phuG), "TK Google: dòng «Gỡ từ xa» trên trang máy ghi cần đăng nhập lại Google, không bảo nhập mật khẩu", phuG ? `dòng phụ: «${phuG}»` : "(không đọc được dòng phụ của «Gỡ từ xa»)");
    kq.xet(/Xác nhận bằng Google/.test(hopG) && !mkG, "TK Google: hộp gỡ có «Xác nhận bằng Google», không đòi mật khẩu", `nút Google: ${/Xác nhận bằng Google/.test(hopG)} · ô mật khẩu: ${mkG}`);
    const goGsai = await w.m(`may/${nG.mayId}/go`, { tok: gg.token, body: { idToken: w.idTokenGoogle("nguoi.khac@gmail.com", "Người khác") }, choLoi: true });
    kq.xet(goGsai.status === 403 && /không phải tài khoản đang đăng nhập/.test(goGsai.body.message ?? ""), "TK Google: tài khoản Google KHÁC không gỡ được (máy chưa gỡ)", `${goGsai.status} ${goGsai.body.message ?? ""}`);
    const goG = await w.m(`may/${nG.mayId}/go`, { tok: gg.token, body: { idToken: w.idTokenGoogle("me.google@gmail.com", "Mẹ Google") }, choLoi: true });
    kq.xet(goG.status === 200 && /dang_go|da_xoa/.test(JSON.stringify(goG.body)), "TK Google: đăng nhập lại Google ⇒ máy chuyển «Đang gỡ» (không cần mật khẩu)", `${goG.status} ${JSON.stringify(goG.body).slice(0, 200)}`);

    // ---- 2. Tài khoản chỉ Facebook
    const fb = await w.m("dang-nhap/facebook", { body: { accessToken: "fb-77001" }, ip: "10.9.2.2" });
    const nF = await nhaCoMay(fb.token, "MAY-FACEBOOK");
    const { hop: hopF } = await moHopGo(fb.token, nF.mayId, "MAY-FACEBOOK"); await w.chup("facebook-hop");
    const mkF = await coONhapMk();
    kq.xet(/Xác nhận bằng Facebook/.test(hopF) && !mkF, "TK Facebook: hộp gỡ có «Xác nhận bằng Facebook», không đòi mật khẩu", `nút Facebook: ${/Xác nhận bằng Facebook/.test(hopF)} · ô mật khẩu: ${mkF}`);
    const goF = await w.m(`may/${nF.mayId}/go`, { tok: fb.token, body: { accessToken: "fb-77001" }, choLoi: true });
    kq.xet(goF.status === 200, "TK Facebook: đăng nhập lại Facebook ⇒ gỡ được (không cần mật khẩu)", `${goF.status} ${JSON.stringify(goF.body).slice(0, 200)}`);

    // ---- 3. Tài khoản SĐT có mật khẩu: mật khẩu đúng / sai / quên
    const sdt = await w.dangKy("0996111765", "Mẹ SĐT", "matkhau-896");
    const nS = await nhaCoMay(sdt.token, "MAY-SDT");
    const { hop: hopS } = await moHopGo(sdt.token, nS.mayId, "MAY-SDT"); await w.chup("sdt-hop");
    if (process.env.NT_IN_MAN) console.log("----- hộp SĐT\n" + hopS.slice(0, 2500));
    kq.xet(/Mật khẩu đăng nhập AiiGrow/.test(hopS) && /0996 \*\*\* 765/.test(hopS), "TK SĐT có mật khẩu: hộp ghi rõ «Mật khẩu đăng nhập AiiGrow của tài khoản 0996 *** 765»", hopS.match(/Mật khẩu[^\n]*/)?.[0] ?? "(không thấy dòng mật khẩu)");
    const sai = await w.m(`may/${nS.mayId}/go`, { tok: sdt.token, body: { matKhau: "sai-mat-khau" }, choLoi: true, ip: sdt.ip });
    kq.xet(sai.status === 401 && /Mật khẩu chưa đúng/.test(sai.body.message ?? ""), "TK SĐT: sai mật khẩu ⇒ báo rõ «Mật khẩu chưa đúng …»", `${sai.status} ${sai.body.message ?? ""}`);
    // quên mật khẩu trong hộp. Bản thật chưa có nhà cung cấp SMS ⇒ không gửi được mã về SĐT; lối gỡ: «Hẹn gỡ sau 24 giờ» (không mật khẩu,
    // mọi Ba Mẹ được báo, huỷ được; tới giờ máy nhận lệnh gỡ). Làm trên máy thứ hai của cùng tài khoản (máy đầu để ca «mật khẩu đúng»).
    const nS2 = await nhaCoMay(sdt.token, "MAY-SDT-2");
    const { hop: hopS2 } = await moHopGo(sdt.token, nS2.mayId, "MAY-SDT-2");
    const coQuen = /Quên mật khẩu/.test(hopS2);
    let sauQuen = "", sauHen = "", sauHuy = "", phuSauHuy = "";
    if (coQuen) {
      await w.bam("Quên mật khẩu? Hẹn gỡ sau 24 giờ"); await sleep(1200); sauQuen = await w.chu(); await w.chup("sdt-quen");
      if (/Hẹn gỡ sau \d+ giờ/.test(sauQuen)) {
        await w.bam("Hẹn gỡ sau 24 giờ"); await w.doi("Huỷ hẹn gỡ", 8000).catch(() => {}); await sleep(800); sauHen = await w.chu(); await w.chup("sdt-hen-go");
      }
    }
    if (process.env.NT_IN_MAN) console.log("----- sau bấm Quên (SĐT)\n" + sauQuen.slice(0, 2500) + "\n----- sau hẹn\n" + sauHen.slice(0, 2000));
    const lenhTruoc = (await w.may("dong-bo", { tok: nS2.tokMay, body: { clientTime: w.gio().toISOString(), status: { agent: "windows", version: "0.2.47", online: true } } })).lenh ?? [];
    const thongBao = await w.m("canh-bao", { tok: sdt.token, choLoi: true, ip: sdt.ip });
    const coBao = /hẹn gỡ AiiGrow khỏi MAY-SDT-2/.test(JSON.stringify(thongBao.body));
    kq.xet(coQuen && /Hẹn gỡ AiiGrow lúc \d\d:\d\d/.test(sauHen) && lenhTruoc.length === 0 && !/Chưa gửi được mã xác thực/.test(sauQuen),
      "TK SĐT quên mật khẩu: «Quên mật khẩu?» trong hộp ⇒ «Hẹn gỡ sau 24 giờ» không cần mật khẩu (không bế tắc); chưa tới giờ máy chưa nhận lệnh",
      `link trong hộp: ${coQuen} · sau bấm: ${(sauQuen.match(/[^\n]*(Hẹn gỡ|mã|Mã)[^\n]*/g) ?? []).slice(0, 3).join(" / ")} · trang máy: ${(sauHen.match(/Hẹn gỡ AiiGrow lúc[^\n]*/) ?? ["(không thấy hẹn)"])[0]} · lệnh máy nhận trước giờ: ${lenhTruoc.length}`);
    kq.xet(coBao, "TK SĐT hẹn gỡ: Ba Mẹ được báo «… hẹn gỡ AiiGrow khỏi MAY-SDT-2 …» (Thông báo)", `GET canh-bao ${thongBao.status}`);
    if (/Huỷ hẹn gỡ/.test(sauHen)) { await w.bam("Huỷ hẹn gỡ"); await sleep(1500); sauHuy = await w.chu(); await w.chup("sdt-huy-hen"); phuSauHuy = await moBangChon("MAY-SDT-2"); await w.chup("sdt-huy-hen-go-lai"); }
    kq.xet(/Đã huỷ hẹn gỡ/.test(sauHuy) && !/Hẹn gỡ AiiGrow lúc/.test(sauHuy) && /cần nhập lại mật khẩu/.test(phuSauHuy) && !/không chờ hẹn/.test(phuSauHuy),
      "TK SĐT: «Huỷ hẹn gỡ» ⇒ hết hẹn, máy vẫn được bảo vệ", `${(sauHuy.match(/[^\n]*hẹn gỡ[^\n]*/gi) ?? ["(không bấm được Huỷ hẹn gỡ)"]).slice(0, 2).join(" / ")} · «Gỡ từ xa» sau khi huỷ: «${phuSauHuy || "không đọc được"}»`);
    const henLai = await w.m(`may/${nS2.mayId}/go`, { tok: sdt.token, body: { henGio: true }, choLoi: true, ip: sdt.ip });
    const okS = await w.m(`may/${nS.mayId}/go`, { tok: sdt.token, body: { matKhau: "matkhau-896" }, choLoi: true, ip: sdt.ip });
    kq.xet(okS.status === 200, "TK SĐT: mật khẩu đúng ⇒ gỡ được", `${okS.status} ${JSON.stringify(okS.body).slice(0, 160)}`);

    // ---- 4. Tài khoản email có mật khẩu, quên mật khẩu ⇒ mã gửi về email
    const em = await w.dangKy("me.email@vidu.vn", "Mẹ Email", "matkhau-896e");
    const nE = await nhaCoMay(em.token, "MAY-EMAIL");
    const { hop: hopE } = await moHopGo(em.token, nE.mayId, "MAY-EMAIL");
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
    // ---- 5. (cuối kịch bản vì đẩy đồng hồ 24 giờ) hẹn gỡ của TK SĐT tới giờ ⇒ máy nhận lệnh gỡ ở lượt đồng bộ, báo xong ⇒ rời danh sách
    await w.toi(24 * 3600 + 5);
    const pol2 = await w.may("dong-bo", { tok: nS2.tokMay, body: { clientTime: w.gio().toISOString(), status: { agent: "windows", version: "0.2.47", online: true } } });
    const lenhGo = (pol2.lenh ?? []).find((x) => x.loai === "go");
    const xong = lenhGo ? await w.may(`lenh/${lenhGo.id}/xong`, { tok: nS2.tokMay, body: {} }) : null;
    const conMay = (await w.m("tuan-thu", { tok: sdt.token })).ds.some((x) => x.id === nS2.mayId);
    kq.xet(henLai.status === 200 && henLai.body.trangThai === "hen_go" && !!lenhGo && xong?.ok === true && !conMay,
      "TK SĐT hẹn gỡ: sau 24 giờ máy nhận lệnh gỡ, gỡ xong thì rời danh sách", `hẹn ${henLai.status} ${henLai.body.trangThai ?? henLai.body.message ?? ""} · lệnh sau 24 giờ: ${lenhGo ? "có" : "không"} · báo xong ${JSON.stringify(xong)} · còn trong danh sách: ${conMay}`);
    kq.bo("Nút «Xác nhận bằng Google/Facebook» mở cửa sổ đăng nhập thật", "cần tài khoản Google/Facebook thật — bộ này kiểm máy chủ nhận id_token/access token hợp lệ (ký bằng khoá giả) và hộp có đúng nút");
  } finally { await w.dong(); }
  return kq.ds;
}
