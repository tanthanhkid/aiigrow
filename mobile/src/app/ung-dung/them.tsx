// «Thêm app cho <con>» (bàn bm-ung-dung them-vw103x88@v8 — #262): TÌM TRƯỚC, làm hết trong 1 màn. Ô tìm ở đầu; gõ tên mới hiện
// «Kết quả cho «…»» — app THẬT trên các máy của con (GET may/:id/ung-dung) + app Grow gợi ý (GET app-goi-y) khớp tên / tương tự. Chạm ＋ ⇒ ngay dưới
// app đó hiện «<app> có trừ sao không?» (Trừ sao · 1 phút = 1 sao | Không trừ sao · Vào thoải mái); chọn được nhiều app.
// #1155: ô tìm trống khi mở; chưa gõ ⇒ «Gợi ý cho <con>» theo 4 nhóm (lib/goi-y-app, mặc định theo nhóm) thay «Chưa xếp» + 5 app lưới; khối máy chỉ còn dòng
// «App trên <máy>» / thẻ Ghép máy. Gõ tên ⇒ khớp app trên máy + lưới + danh sách gợi ý; không khớp đúng tên ⇒ thêm theo tên Ba Mẹ gõ (máy chủ chờ khớp app thật).
// «Thêm Minecraft · Trừ sao» ⇒ POST con/:id/danh-sach {ds: [{nhom, ma} | {nhom, ten}]} (máy chủ ghi mọi định danh cùng tên trên mọi máy) ⇒ về danh sách App.
import { useMemo, useRef, useState } from "react";
import { View } from "react-native";
import { Redirect, router, useLocalSearchParams } from "expo-router";
import { bm, type ConChiTiet } from "@/lib/api";
import { napDanhSach, themVaoDs, type Nhom } from "@/lib/app-web";
import { KhoiAppMay, taiAppCuaCon } from "@/lib/app-may-ui";
import { laAppHeThong, soThuTuThem } from "@/lib/xep-app-them";
import { bamChonThem, chuNutThem, datNhomThem, DongNhacThem, KetQuaThem, nhacThem, type ChonThem, type MucThem } from "@/lib/ds-chung";
import { goiYAppConLai, khoaApp, tatCaGoiYApp, timGoiYApp } from "@/lib/goi-y-app";
import { GoiYAppTheoNhom } from "@/lib/goi-y-app-ui";
import { OTim, icCuaApp, laWeb, luatCuaCon, veHoac, type LuatApp } from "@/lib/ui-bm3";
import { BaoLoi, baoKhiVe, ChoTai, Man, Nut, useHoanTac, useLam, useTai } from "@/lib/ui";

type GoiY = { ma: string; ten: string; tinhGio: boolean; chon: boolean };
type Ung = { k: string; ten: string; muc: string; anh: string | null; phu: string; tinhGio: boolean; ma?: string; trinhDuyet?: boolean; phutDung?: number };
// đoán «không tính giờ» khi lưới gợi ý không có app này: so TỪ trọn vẹn (không so chuỗi con — «book» khớp nhầm Facebook)
const KHONG_TINH = new Set(["scratch", "zoom", "teams", "meet", "word", "excel", "powerpoint", "onenote", "office", "sách", "sach", "ebook", "kindle", "dictionary", "từ", "điển", "khanacademy", "khan", "aiirob", "học", "hoc", "edu", "classroom", "duolingo", "geogebra"]);
const khongTinh = (t: string) => t.toLowerCase().split(/[^\p{L}\p{N}]+/u).some((w) => KHONG_TINH.has(w));
// #1155: mọi khoá của màn này (tìm, đã xếp, vừa thêm) dùng khoaApp — tên không có chữ Latin giữ nguyên ký tự như máy chủ khoaTen
const chuan = khoaApp;

export default function ThemApp() {
  const { con } = useLocalSearchParams<{ con: string }>();
  // #661: không có ?con (mở thẳng/tải lại) ⇒ về màn chọn bé
  if (!con) return <Redirect href="/chan" />;
  return <ThemAppCon con={con} />;
}
function ThemAppCon({ con }: { con: string }) {
  const { d, loi, matMang, tai } = useTai(async () => {
    const [ct, gy, luat] = await Promise.all([
      bm.goi<ConChiTiet>(`con/${con}`), bm.goi<{ ds: GoiY[] }>(`app-goi-y?con=${con}`).catch(() => ({ ds: [] as GoiY[] })), bm.goi<{ ds: LuatApp[] }>("luat"),
    ]);
    // #996: app thêm theo tên mà máy chưa báo (chờ khớp) không có trong luat ⇒ đọc thêm danh sách của Con để không hiện lại ở gợi ý
    const [may, ds] = await Promise.all([taiAppCuaCon(con, ct), napDanhSach(con).catch(() => null)]);
    const trongDs = ds ? [...ds.app.tinhPhut, ...ds.app.khongTinhPhut].map((x) => x.ten) : [];
    return { ten: ct.ten, gy: gy.ds, luat: luatCuaCon(luat.ds, con).filter((l) => !laWeb(l.muc)), may, trongDs };
  });
  const [tim, setTim] = useState("");
  const [chon, setChon] = useState<ChonThem>(new Map());
  const { lam, loi: loiLam, dangChay } = useLam();
  const { bao, noi } = useHoanTac();
  // #996: app vừa thêm ở màn này (kể cả app chờ máy khớp tên) ⇒ biến khỏi «Chưa xếp» / gợi ý / kết quả tìm ngay, không đợi tải lại
  const [vuaThem, setVuaThem] = useState<Set<string>>(new Set());
  const ve = () => veHoac(`/ung-dung?con=${con}`);

  // mọi app có thể thêm: app thật của máy trước (có icon, đúng tên), rồi app gợi ý chưa có trên máy; bỏ app đã được dùng (xanh / vàng)
  const tatCa = useMemo<Ung[]>(() => {
    if (!d) return [];
    const den = new Map<string, string>();
    for (const l of d.luat) den.set(chuan(l.ten || l.muc), l.loai);
    const gy = new Map(d.gy.map((g) => [chuan(g.ten), g]));
    const m = new Map<string, Ung>();
    for (const x of d.may) for (const a of x.ds) {
      const k = chuan(a.ten);
      if (!k || laAppHeThong(a)) continue;
      const co = m.get(k);
      if (co) { co.phutDung = (co.phutDung ?? 0) + (a.phutDung ?? 0); continue; }
      const g = gy.get(k), dsGy = timGoiYApp(a.ten);
      m.set(k, { k, ten: a.ten, muc: a.muc, anh: a.icon, phu: [a.nhaPhatHanh, `trên ${x.ten}`].filter(Boolean).join(" · "),
        tinhGio: dsGy ? dsGy.nhom === "tinh_phut" : g ? g.tinhGio : !khongTinh(`${a.ten} ${a.muc}`),
        ma: g?.ma, trinhDuyet: a.trinhDuyet, phutDung: a.phutDung });
    }
    for (const g of d.gy) {
      const k = chuan(g.ten);
      const dsGy = timGoiYApp(g.ten);
      if (!m.has(k)) m.set(k, { k, ten: g.ten, muc: g.ten, anh: null, phu: dsGy?.phu ?? "Grow gợi ý", tinhGio: dsGy ? dsGy.nhom === "tinh_phut" : g.tinhGio, ma: g.ma });
    }
    // #1155: app trong danh sách gợi ý 4 nhóm (chưa có trên máy / lưới) — tìm được, chế độ mặc định theo nhóm, gửi theo tên
    for (const a of tatCaGoiYApp()) {
      const k = chuan(a.ten);
      if (!m.has(k)) m.set(k, { k, ten: a.ten, muc: a.ten, anh: null, phu: a.phu, tinhGio: a.nhom === "tinh_phut" });
    }
    const daCo = new Set([...(d.trongDs ?? []).map(chuan), ...vuaThem]);
    return [...m.values()].filter((u) => { const l = den.get(u.k); return l !== "hoc" && l !== "giai_tri" && !daCo.has(u.k); });
  }, [d, vuaThem]);

  // Lần đầu · bước App và màn này CÙNG bố cục (#508 mục 6): «App trên <máy>» + «Chưa xếp» (hai nút nhóm ngay dòng), chưa ghép máy ⇒ thẻ «Ghép máy» + gợi ý ＋
  const daXep = useMemo(() => new Set([...(d?.luat ?? []).map((l) => chuan(l.ten || l.muc)), ...(d?.trongDs ?? []).map(chuan), ...vuaThem]), [d, vuaThem]);
  // #1155: gợi ý 4 nhóm hiện cả khi đã ghép máy; app đã có trong danh sách của bé thì bỏ
  // «đã có trong danh sách» = luật Trừ sao / Không trừ sao + danh sách của bé + vừa thêm (cùng cách tatCa) — app đang bị chặn (loai khác) vẫn gợi ý / thêm được
  const daCoDs = useMemo(() => new Set([...(d?.luat ?? []).filter((l) => l.loai === "hoc" || l.loai === "giai_tri").map((l) => chuan(l.ten || l.muc)), ...(d?.trongDs ?? []).map(chuan), ...vuaThem]), [d, vuaThem]);
  const goiYHien = useMemo(() => goiYAppConLai(daCoDs), [daCoDs]);
  // #948: bấm đúp «Thêm» — dangChay (state) chỉ khoá nút ở lần vẽ sau, lần bấm thứ hai trong cùng khung vẫn lọt ⇒ khoá bằng ref ngay khi bấm
  // khoá theo từng app + nhóm (bấm nhanh app khác / sửa sang nhóm kia vẫn gửi được); nút «Thêm» đáy có khoá riêng
  const dangGui = useRef(new Set<string>());
  const motLan = async (k: string, fn: () => Promise<unknown>) => {
    if (dangGui.current.has(k)) return;
    // #996: nút đáy và thêm nhanh không chạy chồng nhau (cùng một app có thể nằm ở cả hai chỗ ⇒ gửi hai lần)
    if (k === "luu" ? dangGui.current.size > 0 : dangGui.current.has("luu")) return;
    dangGui.current.add(k);
    try { await fn(); } finally { dangGui.current.delete(k); }
  };
  // app đã thêm ⇒ bỏ luôn khỏi lựa chọn đang chờ ở nút đáy (không gửi lại lần hai theo tên)
  const daThem = (ds: string[]) => {
    const k = new Set(ds.map(chuan));
    setVuaThem((x) => new Set([...x, ...k]));
    setChon((c) => (c.size && [...c.keys()].some((x) => k.has(x)) ? new Map([...c].filter(([x]) => !k.has(x))) : c));
  };
  const themNgay = (ten: string, nhom: Nhom, ma?: string) => motLan(`app:${ma ?? chuan(ten)}:${nhom}`, () => lam(async () => {
    await themVaoDs(con, [ma ? { nhom, ma } : { nhom, ten }]);
    daThem([ten]);
    bao(`Đã thêm ${ten} cho ${d?.ten ?? "con"} · ${nhom === "tinh_phut" ? "Trừ sao" : "Không trừ sao"}`);
    await tai();
  }));
  if (!d) return <Man lui={{ chu: "", bam: ve }} tieu="Thêm app"><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  // tên không có chữ Latin / số (抖音, emoji) ⇒ giữ nguyên ký tự, chỉ bỏ khoảng trắng (cùng cách máy chủ khoaTen) — không để thành "" rồi không thêm được
  const q = chuan(tim.trim());
  // gõ ≥ 2 ký tự mới hiện kết quả: khớp đúng tên trước, rồi tên bắt đầu bằng chữ gõ, rồi tên chứa chữ gõ (app tương tự); cùng mức ⇒ app bé dùng nhiều / phổ biến trước (#1065)
  const kq = q.length < 2 ? [] : tatCa.filter((u) => chuan(u.ten).includes(q) || chuan(u.muc).includes(q))
    .sort((a, b) => Number(chuan(b.ten) === q) - Number(chuan(a.ten) === q) || Number(chuan(b.ten).startsWith(q)) - Number(chuan(a.ten).startsWith(q)) || soThuTuThem(a, b))
    .slice(0, 20);
  // #1155: app ngoài danh sách vẫn thêm được — không khớp đúng tên ⇒ dòng «Đúng tên Ba Mẹ gõ» (gửi theo tên, máy chủ chờ máy báo app thật)
  const goTen = tim.trim().slice(0, 60);
  const trongGoiY = new Set(goiYHien.flatMap((g) => g.ds.map((a) => chuan(a.ten))));
  if (q.length >= 2 && !kq.some((u) => chuan(u.ten) === q) && !daCoDs.has(q)) kq.push({ k: chuan(goTen), ten: goTen, muc: goTen, anh: null, phu: "Đúng tên Ba Mẹ gõ", tinhGio: !khongTinh(goTen) });
  const mt = (u: Ung): MucThem => ({ k: u.k, ten: u.ten, phu: u.phu, anh: u.anh, ic: icCuaApp(`${u.ten} ${u.muc}`), nhom: u.tinhGio ? "tinh_phut" : "khong_tinh_phut" });
  const luu = () => motLan("luu", () => lam(async () => {
    const ds = [...chon.values()].filter(({ m }) => !vuaThem.has(m.k));
    if (!ds.length) { setChon(new Map()); ve(); return; }     // mọi app đã chọn vừa thêm nhanh rồi ⇒ về danh sách như thường
    await themVaoDs(con, ds.map(({ m, nhom: n }) => { const nhom = n ?? "khong_tinh_phut"; const u = tatCa.find((x) => x.k === m.k); return u?.ma ? { nhom, ma: u.ma } : { nhom, ten: m.ten }; }));
    // #996: thêm xong nói rõ rồi đóng màn (về danh sách App của bé)
    baoKhiVe(ds.length === 1 ? `Đã thêm ${ds[0].m.ten} cho ${d.ten}` : `Đã thêm ${ds.length} app cho ${d.ten}`);
    daThem(ds.map(({ m }) => m.ten)); setChon(new Map());
    ve();
  }));
  return (
    <Man lui={{ chu: "", bam: ve }} tieu={`Thêm app cho ${d.ten}`} noi={noi} dau={<View style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
      <OTim gia={tim} doi={setTim} goiY="Gõ tên app, ví dụ Minecraft" nhan="Tìm app" khongKinh />
    </View>} day={<>
      <BaoLoi loi={loiLam} />
      {/* #1052: chưa chọn gì ⇒ nói đúng cách thêm (danh sách phía trên thêm ngay; gõ tên ⇒ chạm ＋ ở kết quả) */}
      <DongNhacThem chu={!tim.trim() && !chon.size && goiYHien.length ? "Chạm ＋ ở app muốn thêm, hoặc gõ tên app để tìm"
        : nhacThem(chon, "app", { go: q.length >= 2 ? tim : "", soKq: q.length >= 2 ? kq.length : 0 })} />
      <Nut thu chu={chuNutThem(chon, "app")} rong dangChay={dangChay} tat={!chon.size} bam={luu} />
    </>}>
      {q.length < 2 ? <>
        <KhoiAppMay chiDau ten={d.ten} may={d.may} loc={tim.trim()} daXep={(a) => daXep.has(chuan(a.ten))} chon={(a, n) => themNgay(a.ten, n)}
          ghep={() => router.push({ pathname: "/may/them", params: { con } })} />
        <GoiYAppTheoNhom tieu={`Gợi ý cho ${d.ten}`} nhom={goiYHien} chon={chon} doi={(m) => setChon(bamChonThem(m))} datNhom={(m, n) => setChon(datNhomThem(m, n))} />
        {/* app đã chọn từ ô tìm (không nằm trong gợi ý) ⇒ khối «Đã chọn» để còn thấy / bỏ chọn */}
        {[...chon.keys()].some((x) => !trongGoiY.has(x)) ? (
          <KetQuaThem go="" kq={[]} chon={new Map([...chon].filter(([x]) => !trongGoiY.has(x)))} doi={(m) => setChon(bamChonThem(m))} datNhom={(m, n) => setChon(datNhomThem(m, n))} trong="" chuaGo="" />
        ) : null}
      </> : null}
      {q.length >= 2 ? (
        <KetQuaThem go={tim} kq={kq.map(mt)} chon={chon} doi={(m) => setChon(bamChonThem(m))} datNhom={(m, n) => setChon(datNhomThem(m, n))}
          trong={`App này đã có trong danh sách của ${d.ten}.`}
          chuaGo={`Gõ tên app ${d.ten} muốn dùng. App chưa thêm thì con chưa mở được — con muốn dùng sẽ xin Ba Mẹ.`} />
      ) : null}
    </Man>
  );
}
