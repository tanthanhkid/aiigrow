// Ô «Hoặc tự nhập số sao» dùng chung (#302): giao-nv/tu-dat, giao-nv/sua, thiet-lap/qua. Rỗng = dùng chip; xoá ô thì không còn giá trị ẩn.
// #1056: ô GIỮ dấu «-» (gõ «-5» thấy «-5» và được báo «Số sao phải lớn hơn 0», nút Thêm / Lưu mờ) — trước đây dấu trừ bị bỏ, lặng lẽ thành 5.
import { useState } from "react";
import { docSoNguyen, loiSoTrongKhoang, soCoDauGo } from "./so-nguyen.ts";

/** Hàm thuần của ô tự nhập (node --test): `mo` = «Tự chọn…» đang mở. → lỗi (null khi hợp lệ / ô trống chưa mở). */
export function loiSaoTu(chu: string, toiDa: number, mo: boolean): string | null {
  if (!chu.trim()) return mo ? "Nhập số sao" : null;
  return loiSoTrongKhoang(chu, toiDa);
}

export function useSaoTu(toiDa: number) {
  const [chu, setChu] = useState("");
  const [mo, setMo] = useState(false);   // «Tự chọn…» đang mở
  const so = docSoNguyen(chu);               // NaN khi gõ phần lẻ (#743) hoặc số âm ⇒ loi
  const thongBao = loiSaoTu(chu, toiDa, mo);
  const thieu = thongBao === "Nhập số sao";   // mở ô tự chọn mà chưa nhập số ⇒ chặn Lưu, không lặng lẽ giữ giá trị cũ
  const loi = !!thongBao;
  const dai = String(toiDa).length + 2;    // +2 chỗ cho dấu «-» và . , để báo lỗi rõ thay vì cắt
  return {
    chu, so, loi, toiDa, mo, setMo, thieu, maxLength: dai,
    nhap: (t: string) => setChu(soCoDauGo(t).slice(0, dai)),
    xoa: () => setChu(""),
    /** số sao dùng: ô tự nhập hợp lệ thắng chip */
    dung: (chip: number) => (so !== null && !loi ? so : chip),
    thongBao,
  };
}
