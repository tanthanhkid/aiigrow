// #1336 — hai máy Windows KHÁC NHAU có cùng maMay (băm MachineGuid: cài từ cùng một ảnh ghost / clone, thường trùng cả tên máy). Tiêu chí:
//   · một nhà, 2 bé, 2 máy trùng maMay ghép lần lượt ⇒ cả hai còn trong danh sách của Ba Mẹ, đúng bé, cả hai còn đồng bộ + gửi nhịp được;
//   · Ba Mẹ khoá / mở từng máy độc lập: máy được khoá nhận lệnh khoá, máy kia không;
//   · cùng tiêu chí khi trùng cả tên máy, và khi máy không gửi maMay (agent cũ);
//   · cùng bé, trùng cả maMay lẫn tên: máy chủ không phân biệt được lúc ghép ⇒ máy đầu còn chạy thì tự về danh sách (sau vài phút);
//   · ghép lại THẬT một máy (cài lại: token cũ không dùng nữa) ⇒ không để lại máy ma, không đụng máy của bé kia.
// «Cùng một máy» hay «máy khác» ở đây = sau lần ghép sau, token cũ có còn được gọi nữa không (như agent thật). maMay trong kịch bản là số giả.
import { moTheGioi, soKetQua } from "./khung.mjs";

export default async function () {
  const kq = soKetQua(1336);
  const w = await moTheGioi({ ten: "1336", gioDau: "2026-12-16T09:00:00+07:00" });
  try {
    let so = 0;
    const maMoi = () => (++so).toString(16).padStart(64, "0");
    const nhaHaiBe = async (sdt, ten) => {
      const P = await w.dangKy(sdt, ten, `mk-${sdt}`);
      const con = async (t, namSinh) => (await w.m("con", { tok: P.token, body: { ten: t, namSinh } })).id;
      return { tok: P.token, be: [await con("Bé Một", 2014), await con("Bé Hai", 2016)] };
    };
    /** Ghép một máy Windows bằng mã 6 số rồi đồng bộ lần đầu — đúng đường bộ cài. `maMay` null ⇒ agent cũ, không gửi. */
    const ghep = async (n, con, tenMay, maMay) => {
      const ma = (await w.m("ma-ghep", { tok: n.tok, body: { con, nen: "windows" } })).ma;
      const g = await w.may("ghep", { body: { ma, nen: "windows", tenMay, ...(maMay ? { maMay } : {}) } });
      const x = { id: g.deviceId, tok: g.token, con, ten: tenMay };
      const r = await dongBo(x);
      if (r.status !== 200) throw new Error(`máy vừa ghép không đồng bộ được: ${r.status}`);
      return x;
    };
    const dongBo = (x) => w.may("dong-bo", { tok: x.tok, body: { clientTime: w.gio().toISOString(), status: { agent: "windows", version: "0.2.63", online: true } }, choLoi: true });
    const nhip = (x) => w.may("nhip", { tok: x.tok, body: { clientTime: w.gio().toISOString(), phienBan: "0.2.63" }, choLoi: true });
    const ds = async (n) => (await w.m("tuan-thu", { tok: n.tok })).ds;   // màn Máy của Ba Mẹ
    /** Bé của một máy trong danh sách Ba Mẹ (máy riêng ⇒ đúng một bé). */
    const beCua = (x) => (x?.conDs?.length === 1 ? x.conDs[0].id : null);
    const khoa = (n, x, bat) => w.m(`may/${x.id}/khoa`, { tok: n.tok, body: { khoa: bat }, choLoi: true });
    /** Máy có đang bị Ba Mẹ khoá không, theo chính phản hồi máy nhận: đồng bộ VÀ nhịp phải cùng nói. null = máy không gọi được. */
    const dangKhoa = async (x) => {
      const a = await dongBo(x), b = await nhip(x);
      if (a.status !== 200 || b.status !== 200) return null;
      const ka = a.body.khoaNgay === true && a.body.windows?.lockReason === "khoa", kb = b.body.chinhSach?.khoaNgay === true;
      return ka === kb ? ka : `lệch (đồng bộ ${ka}, nhịp ${kb})`;
    };

    /** Hai máy ở hai bé: danh sách, đồng bộ, khoá / mở độc lập. */
    const haiMayDocLap = async (ca, n, A, B) => {
      const goiA = await dongBo(A), goiB = await dongBo(B), l = await ds(n);
      const tim = (x) => l.find((y) => y.id === x.id);
      kq.xet(l.length === 2 && beCua(tim(A)) === A.con && beCua(tim(B)) === B.con, `${ca}: cả hai máy còn trong danh sách, đúng bé`,
        `${l.length} máy · máy 1 ${tim(A) ? `bé ${beCua(tim(A)) === A.con ? "đúng" : "SAI"}` : "MẤT"} · máy 2 ${tim(B) ? `bé ${beCua(tim(B)) === B.con ? "đúng" : "SAI"}` : "MẤT"}`);
      kq.xet(goiA.status === 200 && goiB.status === 200 && goiA.body.con?.ten === "Bé Một" && goiB.body.con?.ten === "Bé Hai", `${ca}: cả hai máy còn đồng bộ được, nhận luật của đúng bé`,
        `máy 1: ${goiA.status} «${goiA.body.con?.ten ?? goiA.body.error ?? "-"}» · máy 2: ${goiB.status} «${goiB.body.con?.ten ?? goiB.body.error ?? "-"}»`);
      const buoc = [];
      const xem = async (ten, r, mong) => { const co = [await dangKhoa(A), await dangKhoa(B)]; buoc.push({ ok: r.every((x) => x.status === 200) && co[0] === mong[0] && co[1] === mong[1], ct: `${ten}: API ${r.map((x) => x.status).join("/")} ⇒ máy 1 ${co[0]}, máy 2 ${co[1]}` }); };
      await xem("chưa khoá", [], [false, false]);
      await xem("khoá máy 1", [await khoa(n, A, true)], [true, false]);
      await xem("mở máy 1, khoá máy 2", [await khoa(n, A, false), await khoa(n, B, true)], [false, true]);
      await xem("mở máy 2", [await khoa(n, B, false)], [false, false]);
      kq.xet(buoc.every((x) => x.ok), `${ca}: Ba Mẹ khoá / mở từng máy độc lập`, buoc.filter((x) => !x.ok).map((x) => x.ct).join(" · ") || buoc.map((x) => x.ct).join(" · "));
    };

    // ---- 1. trùng maMay, khác tên máy
    const n1 = await nhaHaiBe("0912001336", "Mẹ Một"), m1 = maMoi();
    const a1 = await ghep(n1, n1.be[0], "PC-PHONG-KHACH", m1), b1 = await ghep(n1, n1.be[1], "PC-PHONG-NGU", m1);
    await haiMayDocLap("trùng maMay", n1, a1, b1);

    // ---- 2. trùng maMay VÀ trùng tên máy (hai máy cùng ảnh ghost)
    const n2 = await nhaHaiBe("0922001336", "Mẹ Hai"), m2 = maMoi();
    const a2 = await ghep(n2, n2.be[0], "DESKTOP-ANH", m2), b2 = await ghep(n2, n2.be[1], "DESKTOP-ANH", m2);
    await haiMayDocLap("trùng cả maMay lẫn tên máy", n2, a2, b2);

    // ---- 3. agent cũ không gửi maMay, hai máy trùng tên
    const n3 = await nhaHaiBe("0932001336", "Mẹ Ba");
    const a3 = await ghep(n3, n3.be[0], "DESKTOP-ANH", null), b3 = await ghep(n3, n3.be[1], "DESKTOP-ANH", null);
    await haiMayDocLap("thiếu maMay", n3, a3, b3);

    // ---- 4. ghép lại THẬT máy 1 của nhà 2 (cài lại: bản cũ không gọi nữa) ⇒ thay đúng dòng của nó
    const a2moi = await ghep(n2, n2.be[0], "DESKTOP-ANH", m2);
    for (let i = 0; i < 3; i++) { await w.toi(10 * 60); await dongBo(a2moi); await dongBo(b2); }
    const l4 = await ds(n2), id4 = l4.map((x) => x.id).sort();
    kq.xet(JSON.stringify(id4) === JSON.stringify([a2moi.id, b2.id].sort()), "ghép lại chính máy đó ⇒ không để lại máy ma, máy của bé kia không đổi",
      `${l4.length} máy · bản cũ ${id4.includes(a2.id) ? "CÒN (máy ma)" : "đã bỏ"} · bản mới ${id4.includes(a2moi.id) ? "có" : "MẤT"} · máy bé kia ${id4.includes(b2.id) ? "có" : "MẤT"}`);

    // ---- 5. cùng bé, trùng cả maMay lẫn tên, máy đầu VẪN chạy ⇒ tự về danh sách
    const n5 = await nhaHaiBe("0952001336", "Mẹ Năm"), m5 = maMoi();
    const a5 = await ghep(n5, n5.be[0], "DESKTOP-ANH", m5), b5 = await ghep(n5, n5.be[0], "DESKTOP-ANH", m5);
    for (let i = 0; i < 4; i++) { await w.toi(3 * 60); await dongBo(b5); await dongBo(a5); }
    const l5 = await ds(n5), goi5 = await dongBo(a5);
    kq.xet(l5.length === 2 && l5.some((x) => x.id === a5.id) && goi5.status === 200, "cùng bé, trùng cả maMay lẫn tên: máy đầu còn chạy ⇒ tự về danh sách trong 15 phút", `${l5.length} máy · máy đầu đồng bộ ${goi5.status}`);

    // ---- máy thật: hai máy Windows clone thật
    kq.bo("hai máy Windows thật cài từ cùng một ảnh", "cần máy thật — bộ này gọi đúng API bộ cài / agent gọi, maMay giả trùng nhau");
  } finally { await w.dong(); }
  return kq.ds;
}
