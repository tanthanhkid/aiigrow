// #1487 — con xin Ba Mẹ ngay trên trang /trang-chan (trang mở kèm vé, đóng vai khay + dịch vụ của máy con bằng token máy). Tiêu chí:
//   · 7 màn của thiết kế hiện đúng chữ, đúng nút, TỰ ĐỔI theo câu trả lời của Ba Mẹ, không tải lại trang;
//   · «Vào» chỉ hiện khi máy đã báo mở; Enter khi đang gõ không gửi gì; không nút nào được chọn sẵn; vé rời khỏi thanh địa chỉ;
//   · ba nút mở app chỉ đổi tiêu đề tab, không tạo lời xin; không vé / vé sai / vé chép sang trình duyệt khác ⇒ trang chữ như trước.
import { moTheGioi, soKetQua, sleep } from "./khung.mjs";

const X = "youtube.com";
export default async function () {
  const kq = soKetQua(1487);
  const w = await moTheGioi({ ten: "1487", gioDau: "2026-12-28T14:05:10+07:00" });
  try {
    const P = await w.dangKy("0900001487", "Mẹ thử", "mk-0900001487");
    const con = (await w.m("con", { tok: P.token, body: { ten: "Bé thử", namSinh: 2011 } })).id;
    const ma = (await w.m("ma-ghep", { tok: P.token, body: { con, nen: "windows" } })).ma;
    const may = (await w.may("ghep", { body: { ma, nen: "windows", tenMay: "Máy thử" } })).token;
    const capVe = async (ly) => (await w.may("trang-chan/ve", { tok: may, body: { trang: X, ly } })).ve;
    const bao = (tinhTrang) => w.may("trang-chan/may", { tok: may, body: { ds: [{ trang: X, tinhTrang }] } });
    const yeuCau = async () => (await w.m("cho-duyet", { tok: P.token })).yeuCau;
    const mo = async (ve, them = "") => { await w.moChrome(); await w.cdpGoi("Page.navigate", { url: "about:blank" }); await w.cdpGoi("Page.navigate", { url: `${w.GOC}/trang-chan?trang=${X}${them}${ve ? `#ve=${ve}` : ""}` }); await sleep(1500); };
    const man = () => w.js(`document.querySelector(".xin-trang")?.dataset.man ?? "chu"`);
    const doiMan = async (m, ms = 15000) => { for (let t = 0; t < ms; t += 250) { if (await man() === m) { await sleep(700); return true; } await sleep(250); } return false; };
    const nut = () => w.js(`[...document.querySelectorAll(".xin-trang button")].map((b) => b.innerText).join(" | ")`);
    const tieuDe = () => w.js("document.title");
    const nhin = async () => (await tieuDe()).replace(/[\u200b\u200c]/g, "");
    const song = async () => /[\u200b\u200c]{16}/.test(await tieuDe());
    const phim = async (key, code, vk) => { for (const type of ["keyDown", "keyUp"]) await w.cdpGoi("Input.dispatchKeyEvent", { type, key, code, windowsVirtualKeyCode: vk, ...(type === "keyDown" && key === "Enter" ? { text: "\r" } : {}) }); };
    /** Một màn: đúng chữ, đúng nút, đúng tiêu đề tab + chụp ảnh. */
    const xetMan = async (ma, ten, chu, nutMong, tieu) => {
      const den = await doiMan(ma), c = (await w.chu()).replace(/\s+/g, " "), n = await nut(), t = await nhin();
      const thieu = chu.filter((x) => !c.includes(x));
      kq.xet(den && !thieu.length && n === nutMong && t === tieu && await song(), ten, `màn: ${await man()} · nút: ${n} · tiêu đề: ${t}${thieu.length ? ` · thiếu chữ: ${thieu.join(" / ")}` : ""}`);
      await w.chup(ma + (chu.includes("Ba Mẹ chưa cho vay sao. Ba Mẹ nhắn con:") ? "-chua-cho-vay" : ""));
    };

    // ---- không vé, vé sai
    await mo(null);
    kq.xet(await man() === "chu" && (await w.chu()).includes("bấm «Xin Ba Mẹ mở» trong hộp AiiGrow") && !(await song()), "không có vé ⇒ trang chữ như trước, tiêu đề thường", await nhin());
    await mo("a".repeat(43)); await sleep(800);
    kq.xet(await man() === "chu" && !(await song()) && await w.js(`getComputedStyle(document.querySelector(".trang-loi")).visibility`) === "visible", "vé sai ⇒ trang chữ, tiêu đề thường");

    await w.js(`location.hash = "ve=${await capVe("chua_co")}"`);
    kq.xet(await doiMan("chua_xin") && await song(), "trang chữ đang mở nhận vé mới (chỉ đổi phần sau dấu #) ⇒ thành màn xin, không cần tải lại", await man());

    // ---- chưa xin → chờ
    const ve = await capVe("chua_co");
    await mo(ve);
    await xetMan("chua_xin", "chưa xin", [`Trang ${X} chưa được mở`, "Trang này chưa có trong danh sách Ba Mẹ cho con dùng. Con muốn vào thì xin Ba Mẹ nhé.", "Con muốn vào để làm gì? (không ghi cũng được)"],
      "Xin Ba Mẹ mở | Về AiiGrow", `AiiGrow · Trang ${X} chưa được mở`);
    const dc = await w.js("location.href");
    kq.xet(!dc.includes(ve) && dc.endsWith(`/trang-chan?trang=${X}`), "vé không còn trên thanh địa chỉ", dc.replace(ve, "<vé>"));
    kq.xet(await w.js("document.activeElement === document.body"), "không nút nào được chọn sẵn");
    await phim("Enter", "Enter", 13);
    await w.js(`document.querySelector("#ly-do").focus()`);
    await w.cdpGoi("Input.insertText", { text: "xem bài tập Khoa học" });
    await phim("Enter", "Enter", 13); await sleep(800);
    kq.xet((await yeuCau()).length === 0 && await man() === "chua_xin", "bấm Enter lúc vừa vào trang và lúc đang gõ lý do ⇒ không gửi gì");
    await w.bam("Xin Ba Mẹ mở");
    await xetMan("dang_cho", "đã gửi, đang chờ", ["Đã gửi Ba Mẹ rồi!", `Con xin mở ${X} lúc 14:05. Con chờ Ba Mẹ trả lời nhé.`, "Lời con gửi", "xem bài tập Khoa học", `Vào lại ${X} là thấy câu trả lời của Ba Mẹ.`],
      "Nhắn Ba Mẹ | Về AiiGrow", "AiiGrow · Đang chờ Ba Mẹ trả lời");
    let ds = await yeuCau();
    kq.xet(ds.length === 1 && ds[0].loai === "mo_web" && ds[0].gia_tri === X && ds[0].child_id === con && ds[0].ly_do === "xem bài tập Khoa học", "Ba Mẹ thấy đúng một lời xin, đúng trang, đúng bé, đúng lý do", `${ds.length} lời xin`);

    // ---- đóng rồi vào lại bằng vé mới, vé cũ ở trình duyệt khác
    await mo(ve); await sleep(500);
    kq.xet(await man() === "chu", "địa chỉ kèm vé đã dùng, mở lại như một trang khác ⇒ trang chữ");
    await mo(await capVe("chua_co"));
    kq.xet(await doiMan("dang_cho") && (await yeuCau()).length === 1, "vào lại trang ⇒ thấy ngay đang chờ, không gửi lần hai", await man());
    await w.cdpGoi("Page.reload"); await sleep(1500);
    kq.xet(await doiMan("dang_cho"), "tải lại trang ⇒ vẫn thấy đang chờ", await man());

    // ---- ba nút mở app
    const moApp = [];
    for (const [n, t] of [["Nhắn Ba Mẹ", "AiiGrow · Mở tin nhắn"], ["Về AiiGrow", "AiiGrow · Mở AiiGrow"]]) { await w.bam(n); moApp.push(await nhin() === t && await song()); }
    kq.xet(moApp.every(Boolean) && (await yeuCau()).length === 1, "«Nhắn Ba Mẹ», «Về AiiGrow» chỉ đổi tiêu đề tab");
    await sleep(8500);
    kq.xet(await nhin() === "AiiGrow · Đang chờ Ba Mẹ trả lời", "… sau 8 giây tiêu đề về như cũ", await nhin());

    // ---- chưa cho → xin lại → đồng ý
    await w.m(`yeu-cau/${ds[0].id}/bo-qua`, { tok: P.token, body: { loiNhan: "Con làm xong bài tập Toán rồi xin lại nhé." } });
    await w.toi(120);
    await xetMan("chua_cho", "Ba Mẹ chưa cho", [`Ba Mẹ chưa cho mở ${X}`, "Ba Mẹ trả lời lúc 14:05.", "Ba Mẹ nhắn con", "Con làm xong bài tập Toán rồi xin lại nhé."], "Xin lại | Về AiiGrow", "AiiGrow · Ba Mẹ chưa cho mở");
    await w.bam("Xin lại"); await doiMan("chua_xin"); await w.bam("Xin Ba Mẹ mở");
    kq.xet(await doiMan("dang_cho") && !(await w.chu()).includes("Lời con gửi"), "xin lại không ghi lý do ⇒ đang chờ, không có khung lời con");
    ds = await yeuCau();
    await w.m(`con/${con}/diem`, { tok: P.token, body: { delta: 20, lyDo: "Thưởng thử" } });
    await w.m(`yeu-cau/${ds[0].id}/dong-y`, { tok: P.token, body: { nhom: "tinh_phut" } });
    kq.xet(await doiMan("dang_mo") && !(await nut()).includes("Vào"), "Ba Mẹ đồng ý nhưng máy chưa nhận luật mới ⇒ chưa có nút Vào", await nut());
    await bao("mo");
    await xetMan("dong_y", "Ba Mẹ cho mở", ["Ba Mẹ cho mở rồi!", `Con vào được ${X} rồi. Trang này có trừ sao.`, "Con còn 20 sao", "1 sao = 1 phút xem"], `Vào ${X} | Về AiiGrow`, "AiiGrow · Ba Mẹ cho mở rồi");

    // ---- hết sao → xin vay → chưa cho → xin lại → cho vay
    await w.m(`con/${con}/diem`, { tok: P.token, body: { delta: -20, lyDo: "Trừ thử" } });
    await bao("het_sao");
    await xetMan("het_sao", "hết sao", ["Con hết sao rồi", `${X} có trừ sao nên đang tạm dừng. Con làm nhiệm vụ để có thêm sao, hoặc xin Ba Mẹ cho vay.`, "Con còn 0 sao"],
      "Làm nhiệm vụ | Xin Ba Mẹ cho vay sao | Về AiiGrow", "AiiGrow · Con hết sao rồi");
    await w.bam("Làm nhiệm vụ");
    kq.xet(await nhin() === "AiiGrow · Mở nhiệm vụ" && (await yeuCau()).length === 0, "«Làm nhiệm vụ» chỉ đổi tiêu đề tab");
    await sleep(8500);
    await w.bam("Xin Ba Mẹ cho vay sao");
    await xetMan("da_xin_vay", "đã xin vay", ["Đã xin Ba Mẹ cho vay sao!", "Con xin vay 10 sao lúc 14:07. Trong lúc chờ, con làm nhiệm vụ cũng có thêm sao đó.", "Con còn 0 sao"], "Làm nhiệm vụ | Nhắn Ba Mẹ | Về AiiGrow", "AiiGrow · Đang chờ Ba Mẹ trả lời");
    ds = await yeuCau();
    kq.xet(ds.length === 1 && ds[0].loai === "vay_sao" && ds[0].phut === 10, "Ba Mẹ thấy một lời xin vay 10 sao", ds.map((x) => `${x.loai} ${x.phut}`).join(", "));
    await w.m(`yeu-cau/${ds[0].id}/tu-choi`, { tok: P.token, body: { lyDo: "Con làm nhiệm vụ trước nhé" } });
    await xetMan("het_sao", "chưa cho vay ⇒ về hết sao", ["Con hết sao rồi", "Ba Mẹ chưa cho vay sao. Ba Mẹ nhắn con:", "Con làm nhiệm vụ trước nhé"], "Làm nhiệm vụ | Xin Ba Mẹ cho vay sao | Về AiiGrow", "AiiGrow · Con hết sao rồi");
    await w.toi(60);
    await w.bam("Xin Ba Mẹ cho vay sao"); await doiMan("da_xin_vay");
    ds = await yeuCau();
    await w.m(`yeu-cau/${ds[0].id}/dong-y`, { tok: P.token, body: {} });
    await doiMan("dang_mo"); await bao("mo");
    await xetMan("cho_vay", "Ba Mẹ cho vay", ["Ba Mẹ cho con vay 10 sao!", `Con vào lại ${X} được rồi. Con nhớ làm nhiệm vụ để trả 10 sao nhé.`, "Con còn 10 sao"], `Vào ${X} | Về AiiGrow`, "AiiGrow · Ba Mẹ cho vay rồi");

    // ---- Ba Mẹ chuyển «Mở hết»; «Vào» giữ «www.» con đã gõ
    const vao = async () => { await w.js(`window.__di = ""; navigation.addEventListener("navigate", (e) => { if (!e.destination.url.startsWith(location.origin)) { window.__di = e.destination.url; e.preventDefault(); } })`); await w.bam(`Vào ${X}`); return w.js("window.__di"); };
    await w.m(`con/${con}/che-do`, { tok: P.token, body: { cheDo: "mo_het" } });
    kq.xet(await doiMan("dong_y") && await vao() === `https://${X}/`, "Ba Mẹ chuyển «Mở hết» ⇒ trang tự đổi, có nút Vào", `${await man()} · ${await nut()}`);
    await mo(await capVe("mo"), "&www=1");
    await bao("mo"); await doiMan("dong_y");
    const diWww = await vao();
    kq.xet(diWww === `https://www.${X}/`, "con vào bằng địa chỉ có www ⇒ «Vào» đưa về đúng địa chỉ đó", diWww);
    await w.m(`con/${con}/che-do`, { tok: P.token, body: { cheDo: "theo_danh_sach" } });
    await doiMan("cho_vay");

    // ---- mất liên lạc với máy chủ ⇒ trang chữ + tiêu đề thường (khay bật hộp); có lại ⇒ trang sống lại
    await w.cdpGoi("Network.enable"); await w.cdpGoi("Network.setBlockedURLs", { urls: ["*/api/trang-chan"] });
    kq.xet(await doiMan("chu", 20000) && !(await song()), "mất mạng ⇒ về trang chữ, tiêu đề thường", await nhin());
    await w.cdpGoi("Network.setBlockedURLs", { urls: [] });
    kq.xet(await doiMan("cho_vay", 20000) && await song(), "có mạng lại ⇒ trang sống lại, đúng trạng thái", await man());
    await w.cdpGoi("Network.setBlockedURLs", { urls: ["*/_next/*"] });
    await mo(await capVe("chua_co")); await sleep(5000);
    kq.xet(await w.js("getComputedStyle(document.querySelector('.trang-loi')).visibility") === "visible", "script của trang không tải được ⇒ vẫn hiện trang chữ, không để trống");
    await w.cdpGoi("Network.setBlockedURLs", { urls: [] });
    kq.bo("khay Windows mở đúng mục app, chuyển tab, hộp nổi khi mất mạng", "cần máy Windows thật — quy tắc nằm ở test C# TrangChanSong1487Tests");
  } finally {
    await w.dong();
  }
}
