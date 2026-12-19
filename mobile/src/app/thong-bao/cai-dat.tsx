// «Cài đặt thông báo» (thiết kế 14/11 bm-ca-nha/12 them-2ru3t5iw) của RIÊNG Ba Mẹ đang dùng:
// «Báo ngay» (con xin · con nộp ảnh nhiệm vụ · máy mất bảo vệ & cảnh báo nội dung xấu — Luôn bật), «Để biết» (con đổi sao lấy quà),
// Ghi GET/POST thong-bao/cai-dat {tat[]}.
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
// #1283: bỏ hẳn mục «Giờ yên lặng» (công tắc, chọn giờ, toast) — màn chỉ còn công tắc nhóm; không gửi `yenLang` khi lưu (máy chủ bỏ qua nếu app cũ gửi).
import { useEffect } from "react";
import { bm } from "@/lib/api";
import { MucTieu, NhanLuon, OIcon } from "@/lib/ui-bm3";
import { NGUONG_NO, soVN } from "@/lib/so-sao";
import { BaoLoi, ChoTai, CongTac, Dong, Man, Nhom, type TenIcon, useHoanTac, useLam, useTai } from "@/lib/ui";

type CaiDat = { tat: string[] };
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

export default function CaiDatThongBao() {
  const { d, loi, matMang, tai, setD } = useTai(async () => {
    // #970: tài khoản cũ tắt công tắc gộp ⇒ máy chủ trả thêm `tatHieuLuc` (gồm `xin_app`) — hiện và ghi theo nó
    const r = await bm.goi<CaiDat & { tatHieuLuc?: string[] }>("thong-bao/cai-dat");
    return { tat: r.tatHieuLuc ?? r.tat };
  });
  const { lam, loi: loiLam } = useLam();
  const { bao, noi } = useHoanTac();
  // «Cảnh báo» giờ luôn bật: tài khoản cũ từng tắt nhóm canh_bao ⇒ gỡ khỏi `tat` một lần khi mở màn
  const coTatCanhBao = !!d?.tat.includes("canh_bao");
  useEffect(() => {
    if (!coTatCanhBao || !d) return;
    bm.goi<CaiDat>("thong-bao/cai-dat", { tat: d.tat.filter((x) => x !== "canh_bao"), daTach: true, tachMoTep: true }).then((r) => setD({ tat: r.tat }), () => {});
  }, [coTatCanhBao]);     // eslint-disable-line react-hooks/exhaustive-deps
  if (!d) return <Man lui={{ chu: "" }} tieu="Cài đặt thông báo"><ChoTai loi={loi} matMang={matMang} tai={tai} /></Man>;
  const luu = (tatMoi: string[], chu: string) => lam(async () => {
    const tat = tatMoi.filter((x) => x !== "canh_bao");
    const r = await bm.goi<CaiDat>("thong-bao/cai-dat", { tat, daTach: true, tachMoTep: true });   // #970: app có công tắc riêng xin_app
    setD({ tat: r.tat });
    bao(chu);
  }, { hangDoi: true });
  const hang = (x: Hang, i: number) => {
    const bat = !d.tat.includes(x.ma);
    return <Dong key={x.ma} dau={i === 0} tieu={x.ten} phu={x.phu} trai={<OIcon ic={x.ic} />}
      phai={<CongTac bat={bat} nhan={x.ten} doi={(v) => luu(v ? d.tat.filter((y) => y !== x.ma) : [...d.tat, x.ma], `${v ? "Bật" : "Tắt"}: ${x.ten}`)} />} />;
  };
  return (
    <Man lui={{ chu: "" }} tieu="Cài đặt thông báo" noi={noi}>
      <MucTieu chu="Báo ngay" />
      <Nhom>
        {BAO_NGAY.map((x, i) => hang(x, i))}
        <Dong tieu="Máy của con mất bảo vệ" phu="Để con an toàn" trai={<OIcon ic="khien" />} phai={<NhanLuon />} />
      </Nhom>
      <MucTieu chu="Để biết" />
      <Nhom>{DE_BIET.map((x, i) => hang(x, i))}</Nhom>
      <BaoLoi loi={loiLam} />
    </Man>
  );
}
