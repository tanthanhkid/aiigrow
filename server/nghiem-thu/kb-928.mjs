// #928 — nhận lời mời an toàn khi đã có nhà riêng. Tiêu chí (issue #928 «Tiêu chí xong»):
//   · TK có nhà riêng mở lời mời ⇒ màn xem trước «Nhà của bạn đang có N bé, M máy» + 3 lựa chọn, mặc định «Không nhận, ở lại nhà của tôi»;
//   · «Không nhận» ⇒ nhà, bé, máy giữ nguyên; lời mời bị từ chối (link không dùng lại được);
//   · «Mang các bé theo» ⇒ cảnh báo đúng câu trong issue ⇒ bé + máy sang nhà mới, máy vẫn được quản lý bình thường;
//   · «Bỏ nhà cũ» ⇒ xác nhận rõ dữ liệu bị xoá; nhà cũ còn máy thì không bỏ được (không sinh máy mồ côi);
//   · rút lại trong 7 ngày ⇒ về đúng như trước (bé, máy, sao);
//   · không còn máy nào ghép mà không thuộc bé / nhà nào.
// iOS / Android: không kiểm tự động được ở đây (BỎ) — bộ này chạy web Ba Mẹ.
import { moTheGioi, soKetQua, sleep } from "./khung.mjs";

export default async function () {
  const kq = soKetQua(928);
  const w = await moTheGioi({ ten: "928", gioDau: "2026-12-02T09:00:00+07:00" });
  try {
    const A = await w.dangKy("0912000928", "Mẹ Lan", "matkhau-928a");
    await w.m("con", { tok: A.token, body: { ten: "Bé Su", namSinh: 2016 } });
    const maTu = (lk) => new URL(lk).searchParams.get("ma");
    const moi = async () => maTu((await w.m("thanh-vien/moi", { tok: A.token, body: { quyen: "ba_me" }, ip: A.ip })).lienKet);
    /** Người được mời có nhà riêng: 1 bé (có sao) + (tuỳ) 1 máy Windows đã đồng bộ. */
    const nhaRieng = async (sdt, ten, tenBe, coMay = true) => {
      const P = await w.dangKy(sdt, ten, `mk-${sdt}`);
      const con = (await w.m("con", { tok: P.token, body: { ten: tenBe, namSinh: 2015 } })).id;
      let tokMay = null;
      if (coMay) {
        const ma = (await w.m("ma-ghep", { tok: P.token, body: { con, nen: "windows" } })).ma;
        tokMay = (await w.may("ghep", { body: { ma, nen: "windows", tenMay: `MAY-${tenBe.toUpperCase().replace(/\W+/g, "")}` } })).token;
        await w.may("dong-bo", { tok: tokMay, body: { clientTime: w.gio().toISOString(), status: { agent: "windows", version: "0.2.47", online: true } } });
      }
      const fam = (await w.m("gia-dinh", { tok: P.token })).ten;
      return { ...P, con, tokMay, tenNha: fam };
    };
    const xemMoi = async (P, ma) => { await w.vao(`/moi/vao?ma=${ma}`, P.token); await w.doi("mời bạn vào nhà", 12000); await sleep(1000); return w.chu(); };
    const bamCuoi = async (txt) => { const ok = await w.js(`(() => { const ds = [...document.querySelectorAll('[role=button],button,[role=radio]')].filter((x) => x.innerText.trim() === ${JSON.stringify(txt)} && x.getBoundingClientRect().width > 0);
      const e = ds[ds.length - 1]; if (!e) return false; e.scrollIntoView({ block: "center" }); e.click(); return true; })()`); await sleep(1200); return ok; };
    const trangThai = async (P) => {
      const gd = await w.m("gia-dinh", { tok: P.token });
      const may = (await w.m("tuan-thu", { tok: P.token })).ds;
      return { nha: gd.ten, be: gd.con.map((c) => c.ten).sort(), may: may.map((x) => x.ten).sort(), sao: gd.con.map((c) => c.soDu) };
    };

    // ---- B: Không nhận (mặc định)
    const B = await nhaRieng("0933000928", "Ba Bình", "Bé Bông");
    const truocB = await trangThai(B);
    const maB = await moi();
    const manB = await xemMoi(B, maB); await w.chup("B-xem-truoc");
    if (process.env.NT_IN_MAN) console.log("----- màn B\n" + manB.slice(0, 3000));
    const coXemTruoc = /Nhà của bạn đang có 1 bé, 1 máy/.test(manB);
    const ba = ["Không nhận, ở lại nhà của tôi", "Mang các bé theo", "Bỏ nhà cũ"].map((x) => manB.includes(x));
    // mặc định: nút chính là «Không nhận, ở lại nhà của tôi» (không phải «Vào nhà cùng …»)
    const nutChinh = await w.js(`[...document.querySelectorAll('[role=button],button')].filter((x) => x.getBoundingClientRect().width > 0).map((x) => x.innerText.trim()).filter((t) => /^(Không nhận, ở lại nhà của tôi|Vào nhà cùng)/.test(t)).pop() ?? ""`);
    kq.xet(coXemTruoc && ba.every(Boolean), "TK có nhà riêng mở lời mời ⇒ màn xem trước «Nhà của bạn đang có 1 bé, 1 máy» + đủ 3 lựa chọn",
      `xem trước: ${coXemTruoc} · lựa chọn: ${ba.join("/")} · ${(manB.match(/Nhà của bạn[^\n]*/) ?? [""])[0]}`);
    kq.xet(nutChinh === "Không nhận, ở lại nhà của tôi", "Mặc định là «Không nhận, ở lại nhà của tôi»", `nút chính lúc mở màn: «${nutChinh}»`);
    await bamCuoi("Không nhận, ở lại nhà của tôi"); await sleep(1500);
    const sauB = await trangThai(B);
    const lai = await w.m("moi/nhan", { tok: B.token, body: { ma: maB }, choLoi: true, ip: B.ip });
    const linkB = await w.m(`moi/${maB}`, { choLoi: true });
    // lời mời đã từ chối ⇒ máy chủ báo link không dùng được nữa (410), không phải 409 «chọn mang các bé theo / bỏ nhà cũ» của lời mời còn chờ
    kq.xet(JSON.stringify(truocB) === JSON.stringify(sauB) && lai.status === 410 && linkB.status === 410, "«Không nhận» ⇒ nhà, bé, máy giữ nguyên; lời mời bị từ chối (link không dùng lại được)",
      `trước ${JSON.stringify(truocB)} · sau ${JSON.stringify(sauB)} · nhận lại bằng link: ${lai.status} ${lai.body.message ?? ""} · xem link: ${linkB.status} ${linkB.body.message ?? ""}`);

    // ---- C: Mang các bé theo
    const C = await nhaRieng("0944000928", "Mẹ Cúc", "Bé Cam");
    const truocC = await trangThai(C);
    const maC = await moi();
    await xemMoi(C, maC);
    await w.bam("Mang các bé theo"); await sleep(600);
    await bamCuoi("Vào nhà cùng Mẹ Lan"); await w.doi("Mang các bé theo?", 6000); await sleep(600);
    const hoiC = await w.chu(); await w.chup("C-canh-bao");
    const CAU = /Người trong nhà Mẹ Lan sẽ thấy và quản lý được 1 bé \(luật, khoá máy, nhiệm vụ, quà\) và xem được cả lịch sử cũ \(sao, tin nhắn, nhật ký web\/app\)\. Sau này bạn rời nhà thì các bé ở lại nhà Mẹ Lan\./;
    kq.xet(CAU.test(hoiC) && /Chỉ hợp khi hai người là bố mẹ của cùng các bé/.test(hoiC), "«Mang các bé theo» ⇒ cảnh báo đúng câu trong issue + «chỉ hợp khi hai người là bố mẹ của cùng các bé»",
      (hoiC.match(/Người trong nhà[^\n]*/) ?? ["(không thấy câu cảnh báo)"])[0]);
    await bamCuoi("Mang các bé theo"); await sleep(2000);
    const sauC = await trangThai(C), cuaA = await trangThai(A);
    const polC = await w.may("dong-bo", { tok: C.tokMay, body: { clientTime: w.gio().toISOString(), status: { agent: "windows", version: "0.2.47", online: true } }, choLoi: true });
    kq.xet(sauC.nha === cuaA.nha && cuaA.be.includes("Bé Cam") && cuaA.may.some((x) => truocC.may.includes(x)) && polC.status === 200 && polC.body?.con?.ten === "Bé Cam",
      "Sau «Mang các bé theo»: bé + máy sang nhà mới, máy vẫn đồng bộ được và nhận luật của bé",
      `nhà của C: ${sauC.nha} · nhà A có bé ${cuaA.be.join(", ")} · máy ${cuaA.may.join(", ")} · máy đồng bộ ${polC.status} bé «${polC.body?.con?.ten ?? "-"}»`);

    // rút lại trong 7 ngày (sau 3 ngày)
    await w.toi(3 * 86400);
    const rl = await w.m("moi/rut-lai", { tok: C.token, choLoi: true });
    await w.vao("/cai-dat", C.token); await w.doi(/Về lại nhà cũ|Đổi ý/, 8000); await sleep(600);
    const caiDatC = await w.chu(); await w.chup("C-rut-lai");
    const coTheRut = /Về lại nhà cũ/.test(caiDatC);
    const rut = await w.m("moi/rut-lai", { tok: C.token, body: {}, choLoi: true, ip: C.ip });
    const veC = await trangThai(C);
    const polC2 = await w.may("dong-bo", { tok: C.tokMay, body: { clientTime: w.gio().toISOString(), status: { agent: "windows", version: "0.2.47", online: true } }, choLoi: true });
    kq.xet(coTheRut && rut.status === 200 && veC.nha === truocC.nha && JSON.stringify(veC.be) === JSON.stringify(truocC.be) && JSON.stringify(veC.may) === JSON.stringify(truocC.may) && polC2.body?.con?.ten === "Bé Cam",
      "Rút lại trong 7 ngày (sau 3 ngày) ⇒ về đúng nhà cũ với bé, máy như trước",
      `thẻ «Về lại nhà cũ» ở Cả nhà: ${coTheRut} · GET rut-lai ${rl.status} · POST ${rut.status} ${rut.body.message ?? ""} · trước ${JSON.stringify(truocC)} · sau ${JSON.stringify(veC)}`);

    // ---- D: Bỏ nhà cũ — nhà còn máy ⇒ không bỏ được (không sinh máy mồ côi); nhà không máy ⇒ xác nhận rõ, bỏ được
    const D = await nhaRieng("0955000928", "Ba Dũng", "Bé Dưa");
    const maD = await moi();
    await xemMoi(D, maD); await w.bam("Bỏ nhà cũ"); await sleep(800);
    const manD = await w.chu(); await w.chup("D-bo-nha-co-may");
    const nutTat = await w.js(`(() => { const e = [...document.querySelectorAll('[role=button],button')].filter((x) => /^Vào nhà cùng/.test(x.innerText.trim())).pop(); return !!e && (e.getAttribute("aria-disabled") === "true" || e.disabled === true); })()`);
    const apiD = await w.m("moi/nhan", { tok: D.token, body: { ma: maD, huong: "bo_nha_cu" }, choLoi: true, ip: D.ip });
    kq.xet(nutTat && apiD.status === 409 && /máy/.test(apiD.body.message ?? ""), "«Bỏ nhà cũ» khi nhà cũ còn máy ⇒ không cho bỏ (phải gỡ máy trước) — không sinh máy mồ côi",
      `nút vào nhà tắt: ${nutTat} · máy chủ: ${apiD.status} ${apiD.body.message ?? ""} · ${(manD.match(/[^\n]*gỡ[^\n]*máy[^\n]*/i) ?? [""])[0]}`);
    const E = await nhaRieng("0966000928", "Mẹ Én", "Bé Em", false);
    const maE = await moi();
    await xemMoi(E, maE); await w.bam("Bỏ nhà cũ"); await sleep(600);
    await bamCuoi("Vào nhà cùng Mẹ Lan"); await w.doi("Bỏ nhà cũ?", 6000); await sleep(600);
    const hoiE = await w.chu(); await w.chup("E-xac-nhan-bo");
    kq.xet(/bị xoá/.test(hoiE) && /Bé Em|1 bé/.test(hoiE), "«Bỏ nhà cũ» ⇒ bảng xác nhận nói rõ nhà cũ và dữ liệu bị xoá", (hoiE.match(/Nhà «[^\n]*/) ?? ["(không thấy câu xác nhận)"])[0]);
    await bamCuoi("Bỏ nhà cũ"); await sleep(2000);
    const sauE = await trangThai(E);
    kq.xet(sauE.nha === (await trangThai(A)).nha, "Sau «Bỏ nhà cũ»: vào nhà mới", `nhà của E: ${sauE.nha}`);

    // ---- không máy mồ côi: mọi máy đã ghép đều thuộc một nhà còn người lớn và một bé còn trong nhà đó
    const dsMay = [...(await w.m("tuan-thu", { tok: A.token })).ds, ...(await w.m("tuan-thu", { tok: B.token })).ds, ...(await w.m("tuan-thu", { tok: C.token })).ds, ...(await w.m("tuan-thu", { tok: D.token })).ds];
    const moCoi = dsMay.filter((x) => !x.con && !x.dungChung);
    // độc lập với danh sách nhà: chính các máy đã ghép đồng bộ lại ⇒ mỗi máy phải còn bé + nhà quản lý (máy rơi vào nhà không người lớn không hiện ở tuan-thu của ai)
    const theoMay = [];
    for (const [ten, P] of [["B", B], ["C", C], ["D", D]]) {
      const r = await w.may("dong-bo", { tok: P.tokMay, body: { clientTime: w.gio().toISOString(), status: { agent: "windows", version: "0.2.47", online: true } }, choLoi: true });
      const thuocNha = dsMay.some((x) => x.ten === `MAY-${ten === "B" ? "BBNG" : ten === "C" ? "BCAM" : "BDA"}`);
      theoMay.push({ ten, ok: r.status === 200 && !!r.body?.con?.ten && thuocNha, ct: `${ten}: ${r.status} bé «${r.body?.con?.ten ?? "-"}» trong danh sách nhà: ${thuocNha}` });
    }
    kq.xet(moCoi.length === 0 && theoMay.every((x) => x.ok), "Không có máy ghép mà không thuộc bé / nhà nào (kiểm từ chính máy)",
      `${theoMay.map((x) => x.ct).join(" · ")} · danh sách: ${dsMay.map((x) => `${x.ten}→${x.con ? "bé" : "∅"}`).join(", ")}`);
    kq.bo("Chạy trên iOS / Android", "bộ này chạy web Ba Mẹ; app điện thoại cần thử trên bản phát (TestFlight / APK)");
  } finally { await w.dong(); }
  return kq.ds;
}
