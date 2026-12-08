import { test } from "node:test";
import assert from "node:assert/strict";
import { boPhienKhiMo, duongVao, HAN_PHIEN_TAM_MS, laPhienTam, phienTamHet, ROI_APP_TOI_DA_MS } from "./phien-tam.ts";

const T0 = Date.parse("2026-12-08T09:00:00+07:00");

test("#1076: chỉ phiên Ba Mẹ trên máy có token máy mới là phiên tạm; mở app còn sót thì bỏ", () => {
  assert.equal(laPhienTam(true, true), true);
  assert.equal(laPhienTam(true, false), false);              // máy của Ba Mẹ: phiên thường
  assert.equal(laPhienTam(false, true), false);
  assert.equal(boPhienKhiMo(true, true), true);
  assert.equal(boPhienKhiMo(true, false), false);
  assert.equal(boPhienKhiMo(false, true), false);
});

test("#1076: phiên tạm hết sau 15 phút hoặc khi rời app từ 30 giây", () => {
  assert.equal(phienTamHet(T0, T0 + HAN_PHIEN_TAM_MS - 1, null), false);
  assert.equal(phienTamHet(T0, T0 + HAN_PHIEN_TAM_MS, null), true);
  assert.equal(phienTamHet(T0, T0 + 60_000, T0 + 50_000), false);               // rời 10 giây (chọn ảnh) ⇒ còn
  assert.equal(phienTamHet(T0, T0 + 60_000 + ROI_APP_TOI_DA_MS, T0 + 60_000), true);
  assert.equal(phienTamHet(T0, T0 + HAN_PHIEN_TAM_MS + 5, T0 + HAN_PHIEN_TAM_MS), true);   // về lại app sau mốc 15 phút
});

test("#1076: cửa vào ưu tiên /tre khi máy có token máy", () => {
  assert.equal(duongVao({ san: false, co: false, tokenMay: true, mayCon: null }), null);
  assert.equal(duongVao({ san: true, co: false, tokenMay: true, mayCon: null }), "/tre");      // không chờ nạp phiên Con
  assert.equal(duongVao({ san: true, co: true, tokenMay: true, mayCon: null }), "/hom-nay");   // đang trong phiên tạm vừa đăng nhập
  assert.equal(duongVao({ san: true, co: true, tokenMay: false, mayCon: null }), "/hom-nay");
  assert.equal(duongVao({ san: true, co: false, tokenMay: false, mayCon: null }), null);
  assert.equal(duongVao({ san: true, co: false, tokenMay: false, mayCon: true }), "/tre");
  assert.equal(duongVao({ san: true, co: false, tokenMay: false, mayCon: false }), "chao");
});
