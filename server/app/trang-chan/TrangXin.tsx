"use client";
// #1487: trang chặn khi có vé — con xin Ba Mẹ ngay trên trang, trang tự đổi theo câu trả lời. Không có vé / vé hỏng / mất mạng ⇒ hiện `chu`
// (trang chữ như trước) với tiêu đề thường, khay thấy vậy thì xin vé mới hoặc bật hộp nổi.
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { MO_APP, MO_APP_MS, dauSong, laVeHong, manCua, veTrongDiaChi, type MucApp, type Nut } from "@/lib/trang-chan-song.ts";
import type { TrangThaiTrang } from "@/lib/ve-trang-chan.ts";
import { F3 } from "../_clay/Icon";

const HOI_MS = 4000, HOI_AN_MS = 20000;
type Phien = { ve: string; khoa: string };
const oVe = (trang: string) => `aiig_ve:${trang}`, oLyDo = (trang: string) => `aiig_ly_do:${trang}`, oWww = (trang: string) => `aiig_www:${trang}`;
const nho = {
  doc: (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } },
  ghi: (k: string, v: string | null) => { try { if (v) sessionStorage.setItem(k, v); else sessionStorage.removeItem(k); } catch { /* trình duyệt chặn ⇒ chỉ mất nhớ khi tải lại */ } },
};

/** Vé mới trong địa chỉ (gỡ khỏi thanh địa chỉ ngay) hoặc vé tab này đang giữ (tải lại trang). */
function layPhien(trang: string): Phien | null {
  const ve = veTrongDiaChi(location.hash);
  if (ve) {
    const p = { ve, khoa: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, "0")).join("") };
    nho.ghi(oVe(trang), JSON.stringify(p));
    history.replaceState(history.state, "", location.pathname + location.search);
    return p;
  }
  try { return JSON.parse(nho.doc(oVe(trang)) ?? "null"); } catch { return null; }
}

export function TrangXin({ trang, chu }: { trang: string; chu: ReactNode }) {
  const [tt, datTt] = useState<TrangThaiTrang | null>(null);
  const [xinLai, datXinLai] = useState(false);
  const [lyDo, datLyDo] = useState("");
  const [dangGui, datDangGui] = useState(false);
  const [loi, datLoi] = useState("");
  const phien = useRef<Phien | null>(null), tieuDeGoc = useRef(""), hong = useRef(0), luot = useRef(0), dangXin = useRef(false), moDen = useRef(0);
  const man = tt && manCua(tt, xinLai);
  const tieuDeTab = man?.tieuDeTab ?? null;

  const goi = useCallback(async (viec: "xem" | "xin" | "vay", ly?: string) => {
    const p = phien.current;
    if (!p || (viec === "xem" && dangXin.current)) return;
    const so = ++luot.current;       // câu trả lời của lượt hỏi cũ về sau lượt mới thì bỏ
    const veTrangChu = () => { datTt(null); document.documentElement.classList.remove("co-ve"); };
    try {
      const r = await fetch("/api/trang-chan", { method: "POST", headers: { "content-type": "application/json" }, cache: "no-store", signal: AbortSignal.timeout(10000),
        body: JSON.stringify({ trang, ve: p.ve, khoa: p.khoa, viec, ...(viec === "xin" ? { lyDo: ly } : {}) }) });
      const b = await r.json();
      if (r.ok) {
        hong.current = 0;
        if (viec === "xem" && so !== luot.current) return;
        datTt(b); datLoi("");
        if (viec === "xin") { datXinLai(false); datLyDo(""); nho.ghi(oLyDo(trang), null); }
        return;
      }
      if (laVeHong(b.error)) {
        phien.current = null; nho.ghi(oVe(trang), null);
        if (b.error === "doi_be") nho.ghi(oLyDo(trang), null);
        return veTrangChu();
      }
      if (r.status === 429) { if (viec !== "xem") datLoi(b.message); return; }
      throw new Error(b.error);
    } catch {
      if (viec !== "xem") datLoi("Chưa gửi được. Con thử lại nhé.");
      if (++hong.current >= 2) veTrangChu();
    }
  }, [trang]);

  // hỏi máy chủ đều đặn; tab ẩn hỏi thưa, quay lại tab thì hỏi ngay
  useEffect(() => {
    let hen: ReturnType<typeof setTimeout> | undefined, dung = false;
    const vong = async () => { clearTimeout(hen); await goi("xem"); if (!dung && phien.current) { clearTimeout(hen); hen = setTimeout(vong, document.hidden ? HOI_AN_MS : HOI_MS); } };
    const hien = () => { if (!document.hidden && phien.current) void vong(); };
    const bat = () => {
      phien.current = layPhien(trang);
      if (!phien.current) { document.documentElement.classList.remove("co-ve"); return; }
      hong.current = 0;
      // con vào bằng địa chỉ «www.…» (khay báo bằng cờ www=1) ⇒ «Vào» đưa về đúng địa chỉ đó; nhớ theo tab vì lần mở lại bằng vé mới không còn cờ
      if (new URLSearchParams(location.search).get("www") === "1") nho.ghi(oWww(trang), "1");
      datLyDo(nho.doc(oLyDo(trang)) ?? "");
      void vong();
    };
    // vé hết hạn lúc trang còn mở: khay đưa vé mới vào đúng địa chỉ này ⇒ trình duyệt chỉ đổi phần sau dấu #, không tải lại trang
    const veMoi = () => { if (veTrongDiaChi(location.hash)) bat(); };
    bat();
    document.addEventListener("visibilitychange", hien);
    window.addEventListener("hashchange", veMoi);
    return () => { dung = true; clearTimeout(hen); document.removeEventListener("visibilitychange", hien); window.removeEventListener("hashchange", veMoi); };
  }, [trang, goi]);

  // tiêu đề tab: có dấu «trang đang sống» khi hiện màn xin; về trang chữ thì trả tiêu đề máy chủ dựng
  useEffect(() => {
    if (!tieuDeGoc.current) tieuDeGoc.current = document.title;
    const dat = () => { document.title = tieuDeTab ? tieuDeTab + dauSong(Date.now()) : tieuDeGoc.current; };
    const con = tieuDeTab ? moDen.current - Date.now() : 0;
    if (con <= 0) { dat(); return; }
    const h = setTimeout(dat, con);
    return () => clearTimeout(h);
  }, [tieuDeTab]);

  const moApp = (muc: MucApp) => {
    const t = MO_APP[muc] + dauSong(Date.now());
    moDen.current = Date.now() + MO_APP_MS;
    document.title = t;
    setTimeout(() => { if (document.title === t && tieuDeTab) document.title = tieuDeTab + dauSong(Date.now()); }, MO_APP_MS);
  };
  const gui = async (viec: "xin" | "vay") => { if (dangXin.current) return; dangXin.current = true; datDangGui(true); await goi(viec, lyDo); dangXin.current = false; datDangGui(false); };
  const bam = (n: Nut) => {
    if (n.viec === "mo") moApp(n.muc!);
    else if (n.viec === "vao") location.href = `https://${nho.doc(oWww(trang)) ? "www." : ""}${trang}`;
    else if (n.viec === "xin_lai") datXinLai(true);
    else void gui(n.viec);
  };

  if (!tt || !man) return chu;
  const X = <b>{trang}</b>;
  const dau: Record<typeof man.man, ReactNode> = {
    chua_xin: <>Trang {X} chưa được mở</>, dang_cho: "Đã gửi Ba Mẹ rồi!", dong_y: "Ba Mẹ cho mở rồi!", chua_cho: <>Ba Mẹ chưa cho mở {X}</>, het_sao: "Con hết sao rồi",
    da_xin_vay: "Đã xin Ba Mẹ cho vay sao!", cho_vay: <>Ba Mẹ cho con vay {tt.soSao} sao!</>, dang_mo: "AiiGrow đang mở trang cho con", gioi_han: "Nghỉ một chút nhé",
  };
  const cau: Record<typeof man.man, ReactNode> = {
    chua_xin: "Trang này chưa có trong danh sách Ba Mẹ cho con dùng. Con muốn vào thì xin Ba Mẹ nhé.",
    dang_cho: <>Con xin mở {X} lúc {tt.gio}. Con chờ Ba Mẹ trả lời nhé.</>,
    dong_y: <>Con vào được {X} rồi.{tt.truSao ? " Trang này có trừ sao." : ""}</>,
    chua_cho: <>Ba Mẹ trả lời lúc {tt.gio}.</>,
    het_sao: <>{X} có trừ sao nên đang tạm dừng. Con làm nhiệm vụ để có thêm sao, hoặc xin Ba Mẹ cho vay.</>,
    da_xin_vay: <>Con xin vay <b>{tt.soSao} sao</b> lúc {tt.gio}. Trong lúc chờ, con làm nhiệm vụ cũng có thêm sao đó.</>,
    cho_vay: <>Con vào lại {X} được rồi. Con nhớ làm nhiệm vụ để trả {tt.soSao} sao nhé.</>,
    dang_mo: <>Ba Mẹ cho con dùng {X} rồi. Con chờ một chút, trang mở xong sẽ có nút vào.</>,
    gioi_han: "Con đã chơi đủ giờ Ba Mẹ đặt. Các trang không tính phút con vẫn dùng bình thường.",
  };
  return (
    <section className="the xin-trang" data-man={man.man}>
      <div aria-live="polite">
        <h1>{dau[man.man]}</h1>
        <p className="phu-de">{cau[man.man]}</p>
        {man.oLyDo ? <>
          <label className="cauhoi" htmlFor="ly-do">Con muốn vào để làm gì? <span>(không ghi cũng được)</span></label>
          {/* không nằm trong <form>: Enter khi đang gõ không gửi gì */}
          <div className="o-nhap"><input id="ly-do" value={lyDo} maxLength={100} autoComplete="off" placeholder="Ví dụ: xem video bài tập Khoa học"
            onChange={(e) => { datLyDo(e.target.value); nho.ghi(oLyDo(trang), e.target.value); }} /></div>
        </> : null}
        {man.man === "het_sao" && tt.chuaChoVay ? <div className="tin">{tt.loiNhan ? <small>Ba Mẹ chưa cho vay sao. Ba Mẹ nhắn con:</small> : null}{tt.loiNhan || "Ba Mẹ chưa cho vay sao"}</div> : null}
        {man.man === "chua_cho" && tt.loiNhan ? <div className="tin"><small>Ba Mẹ nhắn con</small>{tt.loiNhan}</div> : null}
        {man.man === "dang_cho" && tt.lyDo ? <div className="tin"><small>Lời con gửi</small>{tt.lyDo}</div> : null}
        {man.man === "dang_cho" ? <p className="nho-chu">Con đóng trang này cũng được. Vào lại {trang} là thấy câu trả lời của Ba Mẹ.</p> : null}
        {man.sao !== undefined ? <div className="con-sao"><F3 ten="star" co={38} /><div><b>Con còn {man.sao.toLocaleString("vi-VN")} sao</b><small>1 sao = 1 phút xem</small></div></div> : null}
        {loi ? <p className="nho-chu" role="alert">{loi}</p> : null}
      </div>
      <img className="rob" src={`/linh-vat/nho-${man.hinh}.webp`} alt="" />
      <div className="nuts">
        {man.nut.map((n) => <button key={n.chu} type="button" className={`nut ${n.kieu}`} disabled={dangGui && (n.viec === "xin" || n.viec === "vay")} onClick={() => bam(n)}>{n.chu}</button>)}
      </div>
    </section>
  );
}
