// #903 — sao / phút chơi lệch giữa các màn. Tiêu chí (Nghi 01/12 + trả lời 01/12 14:07):
//   · mọi màn web Ba Mẹ (Hôm nay, Ví sao, Báo cáo, App & web, Việc & quà, trang máy, Đã dùng gì) và khay (Policy gửi máy) cùng MỘT số sao / phút còn;
//   · giới hạn ngày 45, đã chơi 9 phút ⇒ «còn 36» (không 35), kể cả khi đang ở GIỮA phút thứ 10;
//   · nhật ký: phút = sao 1:1 (không «13′ · −9 sao»); tổng sao các dòng = «đã chơi».
// Máy Con giả lập agent Windows: dong-bo mỗi ~1 phút, usage cộng dồn theo app + mốc cuối khung chơi (cuoiLuc); máy chủ nhận trễ 3 giây.
//   Ca C: phiên «Chơi bằng sao» máy Mac nhịp 30 giây, dừng ở 9 phút 24 giây (đúng ca «45 − 9,4 ⇒ còn 35»). Ca A: nhịp đều 60 giây. Ca B: nhịp lệch 62/58 giây (đồng bộ thật không đều; tổng thời gian trôi luôn ≥ số phút đã báo).
// Mỗi nhà hai bé: từ #1134 / #1273 hàng chọn bé (Hôm nay) và viên «bé đang xem» (Việc & quà, App & web, Báo cáo) — chỗ các màn này ghi số sao —
//   chỉ vẽ khi nhà có từ hai bé. Bé thứ hai không có máy, giữ 21 sao: lẫn số giữa hai bé thì lộ ngay. Ca C đọc thêm Hôm nay lúc nhà còn một bé.
import { moTheGioi, soKetQua, sleep } from "./khung.mjs";

const EM = "Bé Tí", SAO_EM = 21;
const so = (re, txt) => { const m = re.exec(txt ?? ""); return m ? Number(m[1]) : null; };

export default async function () {
  const kq = soKetQua(903);
  const w = await moTheGioi({ ten: "903", gioDau: "2026-12-01T11:00:05+07:00" });
  try {
    // mỗi ca một nhà riêng (Hôm nay hiện một bé một lúc)
    const taoBe = async (ten, may, sdt, nen = "windows") => {
      const { token: bm } = await w.dangKy(sdt, "Mẹ Nghi", "matkhau-903");
      await w.m("luat", { tok: bm, body: { muc: "robloxplayerbeta.exe", ten: "Roblox", loai: "giai_tri", nhom: "game" } });
      const con = (await w.m("con", { tok: bm, body: { ten, namSinh: 2017 } })).id;
      const vi0 = await w.m(`con/${con}/vi-sao`, { tok: bm });
      await w.m(`con/${con}/diem`, { tok: bm, body: { delta: 53 - vi0.sao, lyDo: "Sao thử nghiệm thu" } });
      await w.m(`con/${con}/gio-choi`, { tok: bm, body: { gioiHanNgayThuong: 45, gioiHanCuoiTuan: 45 } });
      if (nen === "mac") await w.m("luat", { tok: bm, body: { muc: "com.roblox.robloxplayer", ten: "Roblox", loai: "giai_tri", nhom: "game" } });
      const ma = (await w.m("ma-ghep", { tok: bm, body: { con, nen } })).ma;
      const g = await w.may("ghep", { body: { ma, nen, tenMay: may } });
      return { bm, con, tok: g.token, mayId: g.deviceId ?? g.id };
    };
    const themEm = async (be) => {
      const id = (await w.m("con", { tok: be.bm, body: { ten: EM, namSinh: 2019 } })).id;
      const vi0 = await w.m(`con/${id}/vi-sao`, { tok: be.bm });
      await w.m(`con/${id}/diem`, { tok: be.bm, body: { delta: SAO_EM - vi0.sao, lyDo: "Sao thử nghiệm thu" } });
      return id;
    };
    /** Bé nào đang được chọn ở hàng chọn bé (Hôm nay) — null = không có hàng / không bé nào được chọn. */
    const beDangChon = (...ten) => w.js(`[...document.querySelectorAll('[role=tab][aria-selected=true]')].map((x) => x.getAttribute("aria-label")).find((x) => ${JSON.stringify(ten)}.includes(x)) ?? null`);
    const dongBo = (be, phut) => w.may("dong-bo", { tok: be.tok, body: {
      clientTime: w.gio().toISOString(), status: { agent: "windows", version: "0.2.47", online: true, childSessionActive: true },
      usage: phut > 0 ? [{ muc: "robloxplayerbeta.exe", phut, day: "2026-12-01", cuoiLuc: new Date(w.gio().getTime() - 3000).toISOString() }] : [] } });

    for (const ca of [{ ten: "A", be: "Máy ảo", may: "AIIGROW-CON", sdt: "0996000765", nhip: [60], dau: "2026-12-01T11:06:17+07:00" },
      { ten: "B", be: "Bé Na", may: "AIIGROW-CON-2", sdt: "0996000766", nhip: [62, 58], dau: "2026-12-01T13:06:17+07:00" },
      { ten: "C", be: "Bé Mây", may: "MAC-CUA-MAY", sdt: "0996000767", nen: "mac", motBeTruoc: true, nhip: [30], dau: "2026-12-01T15:06:17+07:00" }]) {   // theo thứ tự giờ (đồng hồ chỉ tiến)
      const be = await taoBe(ca.be, ca.may, ca.sdt, ca.nen), bm = be.bm;
      let em = ca.motBeTruoc ? null : await themEm(be);
      let t = new Date(ca.dau).getTime(), pol, nhan;
      await w.datGio(t); await dongBo(be, 0);
      if (ca.nen === "mac") {
        // phiên «Chơi bằng sao» trên máy Mac: daemon mở phiên rồi nhịp 30 giây/lần (máy chủ trừ sao theo thời gian trôi giữa hai nhịp)
        const ph = await w.may("phien/mo", { tok: be.tok, body: { muc: "com.roblox.robloxplayer" } });
        for (let i = 1; i <= 18; i++) { await w.datGio(t + i * 30_000); await w.may("phien/nhip", { tok: be.tok, body: { id: ph.id ?? ph.phien?.id, dangDung: true } }); }
        await w.datGio(t + 9 * 60_000 + 24_000);        // giây 24 của phút thứ 10: nhịp giữa phút
        await w.may("phien/nhip", { tok: be.tok, body: { id: ph.id ?? ph.phien?.id, dangDung: true } });
        pol = await w.may("dong-bo", { tok: be.tok, body: { clientTime: w.gio().toISOString(), status: { agent: "mac", online: true } } });
        nhan = `ca ${ca.ten} (phiên chơi máy Mac, nhịp 30″, đã chơi 9 phút 24 giây)`;
      } else {
        for (let i = 1; i <= 9; i++) { t += ca.nhip[(i - 1) % ca.nhip.length] * 1000; await w.datGio(t + 3000); pol = await dongBo(be, i); }
        await w.datGio(t + 24_000);                     // giữa phút thứ 10
        pol = await dongBo(be, 9);                      // khay hỏi lại giữa phút (chưa đủ phút mới)
        nhan = `ca ${ca.ten} (nhịp ${ca.nhip.join("/")}″, máy báo 9 phút, đang ở giây 24 của phút thứ 10)`;
      }
      const mayId = be.mayId ?? (await w.m("tuan-thu", { tok: bm })).ds.find((x) => x.ten === ca.may)?.id;

      // ---- đọc từng màn web Ba Mẹ (bản web app thật, số từ máy chủ thật)
      const man = {};
      const doc = async (ten, duong, cho) => { await w.vao(duong, bm); await w.doi(cho, 12000); await sleep(800); man[ten] = await w.chu(); await w.chup(`ca${ca.ten}-${ten.replace(/\W+/g, "-")}`); };
      if (!em) { await doc("Hôm nay (một bé)", "/hom-nay", "Đã dùng"); em = await themEm(be); }
      await doc("Hôm nay", "/hom-nay", "Đã dùng");
      const chonDau = await beDangChon(ca.be, EM);
      await doc("Ví sao", `/vi/${be.con}`, "Ví sao");
      await doc("Báo cáo", `/bao-cao?con=${be.con}`, "Nay:");
      await doc("App & web", `/chan?con=${be.con}`, /· \d+ sao/);
      await doc("Việc & quà", `/diem-qua?con=${be.con}`, /· \d+ sao/);
      await doc("Trang máy", `/may/${mayId}`, "Hôm nay");
      await doc("Đã dùng gì", `/da-dung/${be.con}`, "Giờ chơi");
      if (process.env.NT_IN_MAN) for (const [k, v] of Object.entries(man)) console.log(`----- ${k}\n${v.slice(0, 1500)}`);

      const S = {}, CON = {}, DA = {};
      // Hôm nay: sao ở hàng chọn bé; thẻ chính dưới hàng là của bé ĐANG CHỌN ⇒ chỉ nhận số của thẻ khi đúng bé của ca đang được chọn
      const khoiBe = chonDau === ca.be ? man["Hôm nay"] : "";
      S["Hôm nay"] = so(new RegExp(`\\n${ca.be}\\n(\\d+) sao`), man["Hôm nay"]);
      DA["Hôm nay"] = so(/Đã dùng (\d+) phút/, khoiBe) ?? so(/(\d+) phút\nĐã chơi/, khoiBe); CON["Hôm nay"] = so(/chơi được (\d+) phút/, khoiBe);
      const motBe = man["Hôm nay (một bé)"];
      if (motBe !== undefined) {
        DA["Hôm nay (một bé)"] = so(/Đã dùng (\d+) phút/, motBe) ?? so(/(\d+) phút\nĐã chơi/, motBe);
        CON["Hôm nay (một bé)"] = so(/chơi được (\d+) phút/, motBe);
      }
      // đang chơi: thẻ ghi «Tự khoá lúc HH:MM» thay cho «còn N phút» ⇒ đổi ra số phút còn (so với giờ hiện tại, làm tròn xuống)
      const khoaLuc = /Tự khoá lúc (\d\d):(\d\d)/.exec(khoiBe);
      let conTheoGioKhoa = null;
      if (CON["Hôm nay"] === null && khoaLuc) {
        delete CON["Hôm nay"];
        const bay = new Date(w.gio().getTime() + 7 * 3600_000), phutNay = bay.getUTCHours() * 60 + bay.getUTCMinutes() + bay.getUTCSeconds() / 60;
        conTheoGioKhoa = Number(khoaLuc[1]) * 60 + Number(khoaLuc[2]) - phutNay;   // phút còn tới giờ khoá (có phần lẻ)
      }
      S["Ví sao"] = so(/\n(\d+)\nsao\n/, `\n${man["Ví sao"]}`); CON["Ví sao"] = so(/chơi được (\d+) phút/, man["Ví sao"]);
      DA["Báo cáo"] = so(/Nay: (\d+) phút \/ 45 phút/, man["Báo cáo"]); CON["Báo cáo"] = so(/Nay: \d+ phút \/ 45 phút = \d+ sao · còn (\d+) phút/, man["Báo cáo"]);
      // viên «bé đang xem»: «<bé>» + «· N sao» (lib/ui-chung › VienBeDangXem)
      const saoVien = (ten, txt) => so(new RegExp(`\\n${ten}\\n· (\\d+) sao`), txt);
      for (const k of ["Báo cáo", "App & web", "Việc & quà"]) S[k] = saoVien(ca.be, man[k]);
      DA["Trang máy"] = so(/Hôm nay (\d+) phút/, man["Trang máy"]);
      DA["Đã dùng gì"] = so(/(\d+) \/ 45 phút/, man["Đã dùng gì"]); CON["Đã dùng gì"] = so(/Còn (\d+) phút hôm nay/, man["Đã dùng gì"]);
      // khay / máy Con: Policy vừa trả cho agent (khay đọc bộ số này)
      const soMay = pol?.sao?.so ?? {};
      S["Khay (Policy)"] = soMay.sao ?? null; DA["Khay (Policy)"] = soMay.daChoi ?? null; CON["Khay (Policy)"] = soMay.conNgay ?? null;

      const bang = (o) => Object.entries(o).map(([k, v]) => `${k}=${v ?? "không đọc được"}`).join(", ");
      const dong = (o) => Object.values(o).every((v) => v !== null) && new Set(Object.values(o)).size === 1;
      kq.xet(dong(S), `${nhan}: số sao còn giống nhau ở mọi màn`, bang(S));
      kq.xet(DA["Đã dùng gì"] !== null && Object.values(S).every((v) => v === 53 - DA["Đã dùng gì"]), `${nhan}: sao còn = 53 − «đã chơi»`, `đã chơi ${DA["Đã dùng gì"]} · ${bang(S)}`);
      kq.xet(dong(DA), `${nhan}: «đã chơi» giống nhau ở mọi màn`, bang(DA));
      kq.xet(dong(CON), `${nhan}: «còn … phút» giống nhau ở mọi màn`, bang(CON));
      const daChoi = DA["Đã dùng gì"], con = CON["Đã dùng gì"];
      if (conTheoGioKhoa !== null) kq.xet(con !== null && conTheoGioKhoa > con - 1 && conTheoGioKhoa <= con + 1, `${nhan}: thẻ Hôm nay (đang chơi) «Tự khoá lúc …» khớp «còn ${con} phút» (lệch < 1 phút do giây lẻ)`,
        `${khoaLuc[0]} = còn ${conTheoGioKhoa.toFixed(1)} phút tính từ giờ hiện tại`);
      kq.xet(daChoi !== null && con !== null && daChoi + con === 45, `${nhan}: «đã chơi» + «còn» = giới hạn 45`, `đã chơi ${daChoi} + còn ${con}`);
      kq.xet(daChoi === 9 && con === 36, `${nhan}: chơi 9 phút ⇒ «đã chơi 9», «còn 36»`, `màn ghi đã chơi ${daChoi}, còn ${con}; sao còn ${S["Ví sao"]} (53 − 9 = 44)`);
      // bé thứ hai không lẫn số: hàng chọn bé, rồi chọn bé đó ở Hôm nay ⇒ thẻ chính và App & web (không ?con=) theo bé đó; Ví sao của bé đó
      const E = { "Hôm nay": so(new RegExp(`\\n${EM}\\n(\\d+) sao`), man["Hôm nay"]) };
      await w.vao("/hom-nay", bm); await w.doi("Đã dùng", 12000); await w.bamNhan(EM); await w.doi("Chưa có máy", 8000); await sleep(800);
      const chonEm = await beDangChon(ca.be, EM), theEm = await w.chu(); await w.chup(`ca${ca.ten}-be-hai-Hom-nay`);
      await doc("be-hai App & web", "/chan", /· \d+ sao/); E["App & web"] = saoVien(EM, man["be-hai App & web"]);
      await doc("be-hai Ví sao", `/vi/${em}`, "Ví sao"); E["Ví sao"] = so(/\n(\d+)\nsao\n/, `\n${man["be-hai Ví sao"]}`);
      kq.xet(Object.values(E).every((v) => v === SAO_EM) && chonEm === EM && /Chưa có máy/.test(theEm) && !/Đã dùng \d+ phút/.test(theEm),
        `${nhan}: bé thứ hai (không chơi) giữ đúng ${SAO_EM} sao, thẻ Hôm nay không lẫn phút của bé đang chơi`, `${bang(E)} · đang chọn ở Hôm nay: ${chonEm ?? "không đọc được"} · thẻ: ${/Đã dùng \d+ phút|Chưa có máy/.exec(theEm)?.[0] ?? "không đọc được"}`);
      // nhật ký 1:1: chỗ nào ghi phút của app (Báo cáo «Chơi N′», Ví sao «Chơi Roblox N phút … −S sao», Đã dùng gì «N′ · −S sao») phải = sao trừ
      const phutApp = so(/Roblox\n[^\n]*\nChơi (\d+)′/, man["Báo cáo"]);
      const viDong = /Chơi Roblox (\d+) phút[\s\S]*?−(\d+) sao/.exec(man["Ví sao"]);
      const ddDong = /Roblox\n(?:(?!−)[^\n]*\n)?(?:(\d+)′ · )?−(\d+) sao/.exec(man["Đã dùng gì"]);
      const saoTru = ddDong ? Number(ddDong[2]) : null;
      const cap = [["Báo cáo › Dùng nhiều nhất", phutApp], ["Ví sao › lịch sử", viDong && Number(viDong[1])], ["Đã dùng gì › dòng", ddDong?.[1] ? Number(ddDong[1]) : null]].filter(([, v]) => v !== null);
      kq.xet(saoTru !== null && cap.every(([, v]) => v === saoTru) && (!viDong || Number(viDong[2]) === saoTru),
        `${nhan}: nhật ký phút = sao 1:1`, `sao trừ ${saoTru}; phút ghi: ${cap.map(([k, v]) => `${k} ${v}′`).join(" · ") || "(không dòng nào ghi phút)"}`);
    }
  } finally { await w.dong(); }
  return kq.ds;
}
