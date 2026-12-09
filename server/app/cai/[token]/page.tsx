// Trang dự phòng của link ghép /cai/<token> khi mở bằng trình duyệt (iPhone chưa cài app AiiGrow, hoặc không phải iPhone/iPad).
// Theo Bàn thiết kế web-tai «Cài cho iPhone/iPad (/cai)» (bm1-web-cai, #307); #1086: một app AiiGrow (TestFlight) — mở chế độ máy Con rồi ghép.
// Đã cài app: iOS mở thẳng app qua universal link (AASA, lib/ios-link.ts) — nút «Mở AiiGrow» là đường dự phòng bằng scheme aiigrow://.
import { chuanToken, lienKetApp } from "@/lib/ios-link.ts";
import { LINK_TESTFLIGHT } from "@/lib/trang-tai.ts";
import { Bt, Canh, MuiTiep, MuiVe, NutTai } from "../../tai/Ban";

export const metadata = { title: "Cài AiiGrow cho iPhone/iPad của Con — AiiGrow", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function TrangCai({ params }: { params: Promise<{ token: string }> }) {
  const token = chuanToken((await params).token);
  return (
    <div className="tb"><div className="tb-pg hep" style={{ minHeight: "100vh" }}>
      <div className="tb-top"><a className="tb-ve" href={token ? `/tai?os=ios&g=${encodeURIComponent(token)}` : "/tai?os=ios"} aria-label="Quay lại"><MuiVe /></a><b>Cài cho iPhone / iPad</b></div>
      <Canh rob="chi" co={110} nho="Làm trên máy của con.">3 bước là xong!</Canh>
      <div className="tb-ds">
        {/* #267: iPhone / iPad chỉ một bé — máy dùng chung là Windows, Mac, Android */}
        <div className="tb-dong mot"><Bt ten="tablet" /><div><h3>Máy này chỉ dùng cho một bé</h3><p>iPhone, iPad không đổi bé được. Máy dùng chung: Windows, Mac, Android.</p></div></div>
        <div className="tb-dong"><span className="tb-so">1</span><div><h3>Cài app AiiGrow</h3><p>Qua TestFlight của Apple</p></div><Bt ten="tai" mau="lam" /></div>
        <div className="tb-dong"><span className="tb-so">2</span><div><h3>Mở chế độ máy Con</h3><p>Mở app, bấm «Máy của con?»</p></div><Bt ten="khien" mau="vang" /></div>
        <div className="tb-dong"><span className="tb-so">3</span><div><h3>Cho phép Thời gian sử dụng</h3><p>Ba Mẹ xác nhận một lần</p></div><Bt ten="dongho" /></div>
      </div>
      <div style={{ marginTop: "auto", display: "grid", gap: 10 }}>
        <NutTai href={LINK_TESTFLIGHT}>Cài AiiGrow qua TestFlight</NutTai>
        {token ? (
          <>
            <a className="tb-tai" href={lienKetApp(token)} style={{ minHeight: 70 }}><span>Đã cài? Mở AiiGrow để ghép</span><MuiTiep /></a>
            <p className="tb-nho">Mở AiiGrow từ nút trên rồi bấm «Ghép máy với Ba Mẹ», không cần gõ mã.<br />Hoặc gõ mã 6 số trên điện thoại Ba Mẹ (dùng được 10 phút) hay quét QR. Mã gói cài: <code>{token}</code></p>
          </>
        ) : <p className="tb-nho">Mở AiiGrow, bấm «Máy của con?» rồi gõ mã 6 số trên điện thoại Ba Mẹ (dùng được 10 phút) hoặc quét QR</p>}
      </div>
    </div></div>
  );
}
