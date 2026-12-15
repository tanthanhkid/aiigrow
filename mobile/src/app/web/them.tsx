// «Thêm web cho <con>» (bàn bm-ung-dung them-yzl99l3y — #262, #1156): CÙNG thân màn với Lần đầu › Thêm web (lib/them-web › ThemWebKhoi). Mở ra thấy ngay
// «Gợi ý cho <con> · bấm ＋ để chọn» chia 5 nhóm (lib/goi-y-web — Học tập, Tra cứu, Liên lạc học tập, Sáng tạo: Không trừ sao; Giải trí: Trừ sao), bỏ trang đã có
// trong danh sách (GET con/:id/danh-sach). Gõ địa chỉ (vd vuihoc.vn) ⇒ «Kết quả cho «…»»: chính tên miền đó + trang gợi ý khớp chữ + trang con đã vào 30 ngày
// (GET con/:id/web?ngay=30 — dòng phụ «Con đã vào N lần»), phía dưới «Gợi ý theo nhóm». Chạm ＋ ⇒ ngay dưới hiện «<trang> có trừ sao không?» + lưu ý (trang 13+
// khi con nhỏ hơn). Trang gợi ý chọn sẵn mặc định của nhóm; trang ngoài danh sách Ba Mẹ phải tự chọn (chưa chọn mà bấm Thêm ⇒ hiện nhắc, chưa gọi máy chủ).
// #1329: gõ tên chưa có dấu chấm (vd «tiktok») ⇒ gợi ý luôn tiktok.com (lib/goi-y-web › doanTenWeb), không biết ⇒ <chữ>.com / <chữ>.vn.
// «Thêm tiktok.com · Trừ sao» ⇒ POST con/:id/danh-sach {ds: [{nhom, muc, kieu: web}]} ⇒ về danh sách Web.
import { useMemo, useState } from "react";
import { View } from "react-native";
import { Redirect, useLocalSearchParams } from "expo-router";
import { bm, type ConChiTiet, type ThongKeWeb } from "@/lib/api";
import type { Nhom } from "@/lib/app-web";
import { napDanhSach, themVaoDs } from "@/lib/app-web";
import { tenMien as tenMienDung } from "@/lib/lan-dau-ds";
import { bamChonThem, chuNutThem, datNhomThem, DongNhacThem, type ChonThem, type MucThem } from "@/lib/ds-chung";
import { doanTenWeb, luuYTuoi, macDinhWeb, timGoiYWeb, trongGoiYWeb } from "@/lib/goi-y-web";
import { nhacThemWeb, ThemWebKhoi } from "@/lib/them-web";
import { OTim, veHoac } from "@/lib/ui-bm3";
import { BaoLoi, ChoTai, Man, Nut, useLam, useTai } from "@/lib/ui";

const tenMien = (t: string) => t.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").split(/[/?#\s]/)[0];
/** #964: tên miền thật (cùng luật máy chủ) — địa chỉ IP (192.168.1.1), router.local… không đề xuất. */
const hopLe = (m: string) => tenMienDung(m) === m;
/** «m.tiktok.com» ⇒ «tiktok»: nhãn đứng trước đuôi (bỏ đuôi 2 tầng .com.vn). */
const goc = (m: string) => { const p = m.split("."); const bo = p.length > 2 && p[p.length - 2].length <= 3 ? 2 : 1; return p[p.length - 1 - bo] ?? p[0]; };
type Trang = { muc: string; phu: string };

export default function ThemWeb() {
  const { con } = useLocalSearchParams<{ con: string }>();
  // #661: không có ?con (mở thẳng/tải lại) ⇒ về màn chọn bé
  if (!con) return <Redirect href="/chan" />;
  return <ThemWebCon con={con} />;
}
function ThemWebCon({ con }: { con: string }) {
  const { d, loi, matMang, tai } = useTai(async () => {
    const [ct, w, ds] = await Promise.all([bm.goi<ConChiTiet>(`con/${con}`), bm.goi<ThongKeWeb>(`con/${con}/web?ngay=30`).catch(() => null), napDanhSach(con)]);   // danh sách lỗi ⇒ báo lỗi + Thử lại (không coi như trống: gợi ý sẽ chọn sẵn đè nhóm trang đã có)
    const daCo = new Set([...ds.web.tinhPhut, ...ds.web.khongTinhPhut].flatMap((r) => [r.ten, ...r.muc]).map((m) => m.toLowerCase()));
    return { ten: ct.ten, tuoi: ct.namSinh ? new Date().getFullYear() - ct.namSinh : null, w, daCo };
  });
  const [go, setGo] = useState("");
  const [chon, setChon] = useState<ChonThem>(new Map());
  const [nhac, setNhac] = useState<string | null>(null);
  const { lam, loi: loiLam, dangChay } = useLam();
  const ve = () => veHoac(`/web/${con}`);
  const luat = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of d?.w?.luat ?? []) if (l.nguon === "gia_dinh") m.set(l.tenMien, l.trangThai);
    for (const l of d?.w?.luat ?? []) if (l.nguon === "con") m.set(l.tenMien, l.trangThai);
    return m;
  }, [d]);
  if (!d) return <Man lui={{ chu: "", bam: ve }} tieu="Thêm web"><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;

  const muc = tenMien(go);
  // #964: địa chỉ IP / localhost / tên mạng nội bộ ⇒ không đề xuất, nói rõ vì sao
  const noiBo = muc === "localhost" || /^\d+(\.\d+){1,3}$/.test(muc) || /\.(local|lan|home|internal|intranet|localhost|localdomain|arpa)$/.test(muc);
  const da = d.w?.top ?? [];
  const daCo = (m: string) => d.daCo.has(m.toLowerCase());
  // #1329: gõ TÊN chưa có dấu chấm (vd «tiktok») ⇒ đoán tên miền: trang quen đứng đầu (tiktok.com); không biết ⇒ <chữ>.com / <chữ>.vn
  const doan = noiBo || muc.includes(".") ? [] : doanTenWeb(go).filter((w) => hopLe(w.muc));
  const ketQua = (): Trang[] => {
    if (muc.length < 2) return [];
    const ra = new Map<string, string>();
    const vao = (m: string) => da.find((t) => t.tenMien === m);
    const dat = (m: string, phu: string) => { if (!ra.has(m)) { const v = vao(m); ra.set(m, v ? `Con đã vào ${v.soLan} lần` : phu); } };
    if (hopLe(muc)) dat(muc, trongGoiYWeb(muc)?.phu ?? "Trang web");
    for (const w of doan) if (w.quen) dat(w.muc, w.phu);
    for (const w of timGoiYWeb(go)) dat(w.muc, w.phu);
    const k = hopLe(muc) ? goc(muc) : muc;
    for (const t of da) if (!ra.has(t.tenMien) && k.length >= 3 && t.tenMien.includes(k)) ra.set(t.tenMien, `Con đã vào ${t.soLan} lần`);
    // trang không quen: chỉ đoán <chữ>.com / <chữ>.vn khi chưa có kết quả nào đúng tên đó (gõ «olm» đã ra olm.vn thì không thêm olm.com)
    if (!doan.some((w) => w.quen) && ![...ra.keys()].some((m) => goc(m) === muc)) for (const w of doan) dat(w.muc, w.phu);
    return [...ra].filter(([m]) => !daCo(m)).slice(0, 12).map(([m, phu]) => ({ muc: m, phu }));
  };
  const kq = ketQua();
  const luuY = (m: string) => {
    const tt = luat.get(m);
    return [luuYTuoi(m, d.tuoi),
      tt === "cho_phep" || tt === "hoc" ? "Trang này đang ở nhóm «Không trừ sao»." : tt === "giai_tri" ? "Trang này đang ở nhóm «Trừ sao»." : null]
      .filter(Boolean).join(" ");
  };
  // trang đã có luật (cả nhà / của con) ⇒ chọn sẵn đúng nhóm đang có, không lấy mặc định của nhóm gợi ý
  const nhomLuat = (m: string): Nhom | null => { const tt = luat.get(m); return tt === "cho_phep" || tt === "hoc" ? "khong_tinh_phut" : tt === "giai_tri" ? "tinh_phut" : null; };
  const mt = (t: Trang): MucThem => ({ k: t.muc, ten: t.muc, phu: t.phu, ic: "web", luuY: luuY(t.muc) || undefined, nhom: nhomLuat(t.muc) ?? macDinhWeb(t.muc) });
  const luu = () => lam(async () => {
    const chua = [...chon.values()].filter((x) => !x.nhom);
    if (chua.length) { setNhac(chua.length === 1 ? `Chọn «Trừ sao» hoặc «Không trừ sao» cho ${chua[0].m.ten}.` : "Chọn «Trừ sao» hoặc «Không trừ sao» cho từng trang."); return; }
    setNhac(null);
    await themVaoDs(con, [...chon.values()].map(({ m, nhom }) => ({ nhom: nhom!, muc: m.k, kieu: "web" as const })));
    ve();
  });
  return (
    <Man lui={{ chu: "", bam: ve }} tieu={`Thêm web cho ${d.ten}`} dau={<View style={{ paddingHorizontal: 16, paddingBottom: 6 }}>
      <OTim gia={go} doi={(v) => { setNhac(null); setGo(v); }} goiY="Gõ tên hoặc dán địa chỉ trang web" nhan="Địa chỉ trang web" url khongKinh />
    </View>} day={<>
      <BaoLoi loi={nhac ?? loiLam} />
      <DongNhacThem chu={nhacThemWeb(chon, go, kq.length)} />
      <Nut thu chu={chuNutThem(chon, "trang")} rong dangChay={dangChay} tat={!chon.size} bam={luu} />
    </>}>
      <ThemWebKhoi ten={d.ten} go={go} kq={kq.map(mt)} chon={chon} daCo={daCo} doi={(m) => { setNhac(null); setChon(bamChonThem(m)); }} datNhom={(m, n) => { setNhac(null); setChon(datNhomThem(m, n)); }}
        nhomSan={nhomLuat}
        trong={noiBo ? "Đây là địa chỉ trong mạng nhà (modem, máy in) — không phải trang web. Gõ tên trang, vd vuihoc.vn."
          : daCo(muc) ? `${muc} đã có trong danh sách của ${d.ten}. Đổi nhóm ở danh sách Web.`
          : doan.find((w) => w.quen && daCo(w.muc)) ? `${doan.find((w) => w.quen && daCo(w.muc))!.muc} đã có trong danh sách của ${d.ten}. Đổi nhóm ở danh sách Web.`
          : "Gõ đủ địa chỉ trang, vd vuihoc.vn."} />
    </Man>
  );
}
