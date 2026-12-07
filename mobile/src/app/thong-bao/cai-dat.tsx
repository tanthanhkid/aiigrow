// «Cài đặt thông báo» (thiết kế 14/11 bm-ca-nha/12 them-2ru3t5iw) của RIÊNG Ba Mẹ đang dùng:
// «Báo ngay» (con xin · con nộp ảnh nhiệm vụ · máy mất bảo vệ & cảnh báo nội dung xấu — Luôn bật), «Để biết» (con đổi sao lấy quà),
// «Giờ yên lặng» (không rung, cảnh báo vẫn báo ngay; chạm để đổi giờ). Ghi GET/POST thong-bao/cai-dat {yenLang, tat[]}.
// Nhóm `canh_bao` luôn bật (không gửi vào `tat`). 14/11 bỏ khỏi màn: huy hiệu, việc người lớn khác làm, người nhà vào/rời (thiết kế không còn — giữ lựa chọn cũ
// ở máy chủ). «Con sắp hết sao», «Báo cáo tuần» của thiết kế chưa có nhóm thông báo ở máy chủ — chưa hiện (không để công tắc chết).
// 15/11 (#264–#266, thiết kế them-2ru3t5iw): «Con xin vay sao · Và xin thêm app, web vào danh sách»; công tắc mới «Cảnh báo nợ quá 1.000 sao» (nhóm `canh_bao_no`:
// tắt ⇒ vẫn có dòng ở Thông báo, chỉ không đẩy).
// #325 (bàn them-2ru3t5iw@v7, 16/11 khớp #291): bỏ hàng «Cảnh báo nội dung xấu» (bàn bỏ mục ngoài phạm vi — nhóm `canh_bao` vẫn luôn bật, nằm chung
// «Máy của con mất bảo vệ»); giờ viết «22:00 – 6:00»; câu dưới «Cảnh báo vẫn báo ngay» (chạm hàng vẫn mở bảng đổi giờ). «Báo cáo tuần · Tối Chủ nhật»
// của bàn chưa có nhóm thông báo ở máy chủ — chưa hiện.
// #970: tách công tắc «Con xin vay sao» (nhóm `yeu_cau`) và «Con xin thêm app / web» (nhóm `xin_app`); giờ yên lặng có hai hàng «Bắt đầu» / «Kết thúc»
// — chạm mở bảng chọn giờ (chip giờ 0–23 + phút 00/15/30/45), lưu POST thong-bao/cai-dat, máy chủ áp vào cờ «trong giờ yên lặng» / quyết định đẩy.
// #1037: thêm công tắc «Con xin mở tệp trên máy» (nhóm `mo_tep`) và «Máy mất mạng» (nhóm `mat_mang`, tắt ⇒ máy chủ không đẩy cả cảnh báo máy im lâu);
// giờ yên lặng đang tắt ⇒ hai hàng «Bắt đầu» / «Kết thúc» mờ đi và không chạm được.
import { useEffect, useState } from "react";
import { View } from "react-native";
import { bm } from "@/lib/api";
import { MucTieu, NhanLuon, OIcon } from "@/lib/ui-bm3";
import { gioGon } from "@/lib/hang-ngay";
import { NGUONG_NO, soVN } from "@/lib/so-sao";
import { BangTruot, BaoLoi, ChoTai, Chips, Chu, CongTac, Dong, M, Man, Nhom, Nut, type TenIcon, useHoanTac, useLam, useTai } from "@/lib/ui";

type CaiDat = { yenLang: { bat: boolean; tu: string; den: string }; tat: string[] };
type Hang = { ma: string; ten: string; phu?: string; ic: TenIcon };
const BAO_NGAY: Hang[] = [
  { ma: "yeu_cau", ten: "Con xin vay sao", phu: "Khi con hết sao, xin Ba Mẹ cho vay", ic: "sao" },
  { ma: "xin_app", ten: "Con xin thêm app / web", phu: "App, trang web chưa có trong danh sách", ic: "web" },
  { ma: "mo_tep", ten: "Con xin mở tệp trên máy", phu: "Tệp bị chặn trên máy tính của con", ic: "may_tinh" },
  { ma: "nhiem_vu", ten: "Con nộp bài nhiệm vụ", phu: "Ảnh, ghi âm, bài viết hoặc bấm «Xong»", ic: "camera" },
  { ma: "canh_bao_no", ten: `Cảnh báo nợ quá ${soVN(NGUONG_NO)} sao`, phu: "Mỗi lần vượt mốc · nhắc lại khi Ba Mẹ cho vay thêm", ic: "canh_bao" },
  { ma: "mat_mang", ten: "Máy mất mạng", phu: "Máy lâu không báo về — mất mạng hoặc AiiGrow bị tắt", ic: "wifi" },
];
const DE_BIET: Hang[] = [
  { ma: "qua", ten: "Con đổi sao lấy quà", ic: "qua" },
];
const GIO_CHON = Array.from({ length: 24 }, (_, i) => ({ gia: i, chu: `${i}h` }));
const PHUT_CHON = [0, 15, 30, 45].map((p) => ({ gia: p, chu: `:${String(p).padStart(2, "0")}` }));
const hai = (n: number) => String(n).padStart(2, "0");

export default function CaiDatThongBao() {
  const { d, loi, matMang, tai, setD } = useTai(async () => {
    // #970: tài khoản cũ tắt công tắc gộp ⇒ máy chủ trả thêm `tatHieuLuc` (gồm `xin_app`) — hiện và ghi theo nó
    const r = await bm.goi<CaiDat & { tatHieuLuc?: string[] }>("thong-bao/cai-dat");
    return { yenLang: r.yenLang, tat: r.tatHieuLuc ?? r.tat };
  });
  const { lam, loi: loiLam, dangChay } = useLam();
  const { bao, noi } = useHoanTac();
  const [sua, setSua] = useState<"tu" | "den" | null>(null);   // đang chọn giờ bắt đầu / kết thúc
  const [gio, setGio] = useState(22);
  const [phut, setPhut] = useState(0);
  // «Cảnh báo» giờ luôn bật: tài khoản cũ từng tắt nhóm canh_bao ⇒ gỡ khỏi `tat` một lần khi mở màn
  const coTatCanhBao = !!d?.tat.includes("canh_bao");
  useEffect(() => {
    if (!coTatCanhBao || !d) return;
    bm.goi<CaiDat>("thong-bao/cai-dat", { yenLang: d.yenLang, tat: d.tat.filter((x) => x !== "canh_bao"), daTach: true, tachMoTep: true }).then(setD, () => {});
  }, [coTatCanhBao]);     // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <Man lui={{ chu: "" }} tieu="Cài đặt thông báo"><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const luu = (moi: Partial<CaiDat>, chu: string) => lam(async () => {
    const tat = (moi.tat ?? d.tat).filter((x) => x !== "canh_bao");
    const r = await bm.goi<CaiDat>("thong-bao/cai-dat", { yenLang: moi.yenLang ?? d.yenLang, tat, daTach: true, tachMoTep: true });   // #970: app có công tắc riêng xin_app
    setD(r);
    bao(chu);
  }, { hangDoi: true });
  const hang = (x: Hang, i: number) => {
    const bat = !d.tat.includes(x.ma);
    return <Dong key={x.ma} dau={i === 0} tieu={x.ten} phu={x.phu} trai={<OIcon ic={x.ic} />}
      phai={<CongTac bat={bat} nhan={x.ten} doi={(v) => luu({ tat: v ? d.tat.filter((y) => y !== x.ma) : [...d.tat, x.ma] }, `${v ? "Bật" : "Tắt"}: ${x.ten}`)} />} />;
  };
  const yl = d.yenLang;
  const moChon = (k: "tu" | "den") => {
    const [h, p] = yl[k].split(":").map(Number);
    setGio(h); setPhut(PHUT_CHON.some((x) => x.gia === p) ? p : 0); setSua(k);
  };
  const moi = `${hai(gio)}:${hai(phut)}`;
  const trung = sua !== null && moi === (sua === "tu" ? yl.den : yl.tu);
  return (
    <Man lui={{ chu: "" }} tieu="Cài đặt thông báo" noi={noi}>
      <MucTieu chu="Báo ngay" />
      <Nhom>
        {BAO_NGAY.map(hang)}
        <Dong tieu="Máy của con mất bảo vệ" phu="Để con an toàn" trai={<OIcon ic="khien" />} phai={<NhanLuon />} />
      </Nhom>
      <MucTieu chu="Để biết" />
      <Nhom>{DE_BIET.map(hang)}</Nhom>
      <MucTieu chu="Giờ yên lặng" />
      <Nhom>
        <Dong dau tieu={`Không rung ${gioGon(yl.tu)} – ${gioGon(yl.den)}`} phu="Cảnh báo vẫn báo ngay" trai={<OIcon ic="trang_ngu" />}
          phai={<CongTac bat={yl.bat} nhan="Giờ yên lặng" doi={(v) => luu({ yenLang: { ...yl, bat: v } }, v ? "Đã bật giờ yên lặng" : "Đã tắt giờ yên lặng")} />} />
        <View style={yl.bat ? undefined : { opacity: 0.45 }} pointerEvents={yl.bat ? "auto" : "none"}>
          <Dong tieu="Bắt đầu" docThem={yl.tu} trai={<OIcon ic="trang_ngu" />} bam={yl.bat ? () => moChon("tu") : undefined} phai={<Chu kieu="rat" co={15} mau={yl.bat ? M.lienKet : M.chu3}>{`${yl.tu}${yl.bat ? " ›" : ""}`}</Chu>} />
          <Dong tieu="Kết thúc" docThem={yl.den} trai={<OIcon ic="dongho" />} bam={yl.bat ? () => moChon("den") : undefined} phai={<Chu kieu="rat" co={15} mau={yl.bat ? M.lienKet : M.chu3}>{`${yl.den}${yl.bat ? " ›" : ""}`}</Chu>} />
        </View>
      </Nhom>
      <BaoLoi loi={loiLam} />
      <BangTruot mo={sua !== null} dong={() => setSua(null)} tieu={sua === "den" ? "Giờ kết thúc yên lặng" : "Giờ bắt đầu yên lặng"}>
        <Chu kieu="rat" co={30} so style={{ textAlign: "center" }}>{moi}</Chu>
        <Chu kieu="dam7" co={14} mau={M.chu3}>Giờ</Chu>
        <Chips ds={GIO_CHON} chon={[gio]} doi={setGio} />
        <Chu kieu="dam7" co={14} mau={M.chu3}>Phút</Chu>
        <Chips ds={PHUT_CHON} chon={[phut]} doi={setPhut} />
        <Chu co={13} mau={trung ? M.loi : M.chu3}>{trung ? "Giờ bắt đầu và kết thúc phải khác nhau." : "Qua nửa đêm được, ví dụ 22:00 – 06:30."}</Chu>
        <BaoLoi loi={loiLam} />
        <Nut chu="Lưu giờ" rong dangChay={dangChay} tat={trung}
          bam={async () => {
            if (!sua) return;
            const yenLang = { ...yl, [sua]: moi };
            if (await luu({ yenLang }, `Giờ yên lặng ${gioGon(yenLang.tu)} – ${gioGon(yenLang.den)}`)) setSua(null);
          }} />
      </BangTruot>
    </Man>
  );
}
