// #876 — lời mời người nhà. Tiêu chí (Nghi 01/12 11:11 + trả lời 01/12 14:19, cộng tiêu chí gốc của issue):
//   · mở link mời sai / hết hạn / đã huỷ / đã dùng ⇒ màn nói đúng lý do (không chung «Chưa thấy lời mời»);
//   · dòng «Đang chờ nhận lời mời» ở Cả nhà có nút «Huỷ lời mời» ngay trên dòng; huỷ thật ở máy chủ (link cũ báo «đã bị huỷ»);
//   · mời bằng email ⇒ thư mời (Resend — ở đây thư giả, không gửi thật) có người mời, nút / link «Mở lời mời»; «Gửi lại» ra thư thứ hai;
//   · người được mời đang đăng nhập thấy lời mời trên web Ba Mẹ (banner «… mời bạn vào nhà …», bấm «Xem lời mời»).
// Hộp thư thật (spam / hộp đến) và push trên điện thoại thật: không kiểm tự động được (BỎ).
import { moTheGioi, soKetQua, sleep } from "./khung.mjs";

export default async function () {
  const kq = soKetQua(876);
  const w = await moTheGioi({ ten: "876", gioDau: "2026-12-01T10:00:00+07:00" });
  try {
    const A = await w.dangKy("0912000876", "Mẹ Lan", "matkhau-876a");
    await w.m("con", { tok: A.token, body: { ten: "Bé Su", namSinh: 2016 } });
    const B = await w.dangKy("ba.huy@vidu.vn", "Ba Huy", "matkhau-876b");
    const moi = (body) => w.m("thanh-vien/moi", { tok: A.token, body: { quyen: "ba_me", ...body }, ip: A.ip });
    const maTu = (lienKet) => new URL(lienKet).searchParams.get("ma");

    // ---- thư mời qua email + Gửi lại
    const t0 = w.thu().length;
    const m1 = await moi({ dinhDanh: "ba.huy@vidu.vn", tenGoi: "Ba Huy" });
    await sleep(1500);
    const thu1 = w.thu().slice(t0).filter((x) => JSON.stringify(x.den).includes("ba.huy@vidu.vn"));
    const noiDung = thu1[0] ? `${thu1[0].tieuDe}\n${thu1[0].text ?? ""}\n${thu1[0].html ?? ""}` : "";
    kq.xet(thu1.length === 1 && noiDung.includes(maTu(m1.lienKet)) && /Mẹ Lan/.test(noiDung) && /Mở lời mời/.test(noiDung),
      "Mời bằng email ⇒ một thư tới đúng địa chỉ, có tên người mời, nút «Mở lời mời» chứa đúng link", `số thư ${thu1.length} · tiêu đề «${thu1[0]?.tieuDe ?? ""}»`);
    await w.m(`thanh-vien/moi/${m1.id}/gui-lai`, { tok: A.token, body: {}, ip: A.ip }); await sleep(1500);
    const thu2 = w.thu().slice(t0).filter((x) => JSON.stringify(x.den).includes("ba.huy@vidu.vn"));
    kq.xet(thu2.length === 2, "«Gửi lại» ⇒ thư thứ hai", `số thư ${thu2.length}`);

    // ---- người được mời đang đăng nhập web thấy banner
    await w.vao("/hom-nay", B.token); await w.doi(/mời bạn/, 10000); await sleep(800);
    const hnB = await w.chu(); await w.chup("banner-B");
    kq.xet(/Mẹ Lan mời bạn vào nhà/.test(hnB) && /Xem lời mời/.test(hnB), "Người được mời (đang đăng nhập web) thấy banner «Mẹ Lan mời bạn vào nhà …» + «Xem lời mời»",
      (hnB.match(/[^\n]*mời bạn[^\n]*/) ?? ["(không thấy banner)"])[0]);

    // ---- dòng «Đang chờ» có Huỷ ngay trên dòng; huỷ thật
    const m3 = await moi({ dinhDanh: "0933000876", tenGoi: "Bà ngoại" });
    await w.vao("/cai-dat", A.token); await w.doi("Đang chờ nhận lời mời", 10000); await sleep(600);
    await w.chup("ca-nha-dang-cho");
    const coHuy = await w.coNhan("Huỷ lời mời Bà ngoại");
    kq.xet(coHuy, "Cả nhà: dòng «Đang chờ nhận lời mời» có nút «Huỷ lời mời» ngay trên dòng", `nút Huỷ trên dòng Bà ngoại: ${coHuy}`);
    let huyThat = false;
    if (coHuy) {
      await w.bamNhan("Huỷ lời mời Bà ngoại"); await w.doi("Giữ lời mời", 5000); await w.chup("ca-nha-hoi-huy");
      const hoi = await w.chu();
      // hộp hỏi lại: bấm nút «Huỷ lời mời» CỦA HỘP (nút cuối cùng có chữ đó)
      await w.js(`(() => { const ds = [...document.querySelectorAll('[role=button],button')].filter((x) => x.innerText.trim() === "Huỷ lời mời"); ds[ds.length - 1]?.click(); })()`);
      await sleep(1500);
      const ds = (await w.m("thanh-vien", { tok: A.token })).loiMoi;
      huyThat = !ds.some((x) => x.id === m3.id);
      kq.xet(/Giữ lời mời/.test(hoi) && huyThat, "Bấm Huỷ ⇒ hộp hỏi lại («Huỷ lời mời» / «Giữ lời mời») ⇒ lời mời bị huỷ ở máy chủ", `hộp hỏi: ${/Giữ lời mời/.test(hoi)} · còn trong danh sách chờ: ${!huyThat}`);
    }

    // ---- link mời: sai / đã huỷ / đã dùng / hết hạn — mở khi ĐÃ đăng nhập (B) và khi CHƯA đăng nhập
    const xemLink = async (ma, token) => { await w.vao(`/moi${token ? "/vao" : ""}?ma=${encodeURIComponent(ma)}`, token); await w.doi(/Link mời|Lời mời|lời mời/, 10000); await sleep(1200); return w.chu(); };
    const C = await w.dangKy("0944000876", "Cô Út", "matkhau-876c");
    const m4 = await moi({ tenGoi: "Cô Út" });
    await w.m("moi/nhan", { tok: C.token, body: { ma: maTu(m4.lienKet) }, ip: C.ip });
    const m5 = await moi({ tenGoi: "Chú Tư" });
    const ca = [["sai", "KHONGCO99", /Link mời không đúng/], ["đã huỷ", maTu(m3.lienKet), /đã bị huỷ/], ["đã dùng", maTu(m4.lienKet), /đã được dùng/]];
    for (const [ten, ma, mau] of ca) {
      if (ten === "đã huỷ" && !huyThat) await w.m(`thanh-vien/moi/${m3.id}/huy`, { tok: A.token, body: {}, ip: A.ip });
      const vao = await xemLink(ma, B.token); await w.chup(`link-${ten}-dang-nhap`);
      kq.xet(mau.test(vao), `Link ${ten} (đã đăng nhập) ⇒ nói đúng lý do`, (vao.match(/[^\n]*(Link mời|Lời mời|lời mời)[^\n]*/g) ?? []).slice(0, 2).join(" / ") || vao.slice(0, 160));
      const ngoai = await xemLink(ma, null); await w.chup(`link-${ten}-chua-dang-nhap`);
      kq.xet(mau.test(ngoai), `Link ${ten} (chưa đăng nhập) ⇒ nói đúng lý do`, (ngoai.match(/[^\n]*(Link mời|Lời mời|lời mời)[^\n]*/g) ?? []).slice(0, 2).join(" / ") || ngoai.slice(0, 160));
    }
    // hết hạn: 72 giờ + 1 phút sau
    await w.toi(72 * 3600 + 60);
    const hh = await xemLink(maTu(m5.lienKet), B.token); await w.chup("link-het-han-dang-nhap");
    kq.xet(/đã hết hạn/.test(hh), "Link hết hạn (đã đăng nhập) ⇒ «Lời mời đã hết hạn»", (hh.match(/[^\n]*(Link mời|Lời mời|lời mời)[^\n]*/g) ?? []).slice(0, 2).join(" / ") || hh.slice(0, 160));
    const hh2 = await xemLink(maTu(m5.lienKet), null);
    kq.xet(/đã hết hạn/.test(hh2), "Link hết hạn (chưa đăng nhập) ⇒ «Lời mời đã hết hạn»", (hh2.match(/[^\n]*(Link mời|Lời mời|lời mời)[^\n]*/g) ?? []).slice(0, 2).join(" / ") || hh2.slice(0, 160));
    kq.bo("Thư vào Hộp thư đến (không spam) / push trên điện thoại thật", "cần hộp thư và máy thật — bộ này kiểm thư được dựng và gửi qua Resend (giả)");
  } finally { await w.dong(); }
  return kq.ds;
}
