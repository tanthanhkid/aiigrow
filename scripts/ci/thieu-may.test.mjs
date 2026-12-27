import { test } from "node:test";
import assert from "node:assert/strict";
import { LAN_TOI_DA, phanLoai, quyetDinh, xetDem } from "./thieu-may.mjs";

const KHONG_MAY = "The job was not acquired by Runner of type hosted even after multiple attempts";
const job = (name, conclusion, o = {}) => ({ name, status: "completed", conclusion, steps: ["Set up job"], ...o });
const thieu = (name) => job(name, "cancelled", { steps: [] });
const ct = () => [KHONG_MAY];
const rong = { do: [], thieuMay: [], boQuaTheo: [], huy: [] };

test("không được cấp máy ⇒ thiếu máy, không phải đỏ; job chờ nó bị bỏ qua cũng là chưa kiểm", () => {
  const pl = phanLoai([thieu("agent-mac / build"), job("agent-mac / e2e", "skipped", { steps: [] }), job("mobile / web", "skipped", { steps: [] }), job("mobile / kiem", "success")], ct);
  assert.deepEqual(pl, { ...rong, thieuMay: ["agent-mac / build"], boQuaTheo: ["agent-mac / e2e"] });
});

test("lỗi thật và hết giờ thật vẫn đỏ, kể cả khi có chú thích giống thiếu máy", () => {
  assert.deepEqual(phanLoai([job("a", "failure"), job("b", "timed_out"), job("c", "timed_out", { steps: [] })], ct), { ...rong, do: ["a", "b", "c"] });
});

test("bị huỷ mà đã chạy bước, hoặc không có đúng chú thích, hoặc không đọc được chú thích ⇒ không coi là thiếu máy", () => {
  assert.deepEqual(phanLoai([job("a", "cancelled")], ct).huy, ["a"]);
  assert.deepEqual(phanLoai([thieu("a")], () => ["The run was canceled by @x."]).huy, ["a"]);
  assert.deepEqual(phanLoai([thieu("a")], () => { throw new Error("403"); }).huy, ["a"]);
  assert.deepEqual(phanLoai([job("a", "failure", { steps: [] })], () => []).do, ["a"]);
});

test("job chưa xong (chính job đang đọc) không tính", () => {
  assert.deepEqual(phanLoai([{ name: "bao", status: "in_progress", conclusion: null, steps: [] }], ct), rong);
});

test("chạy lại có hạn, và chỉ khi không lẫn lỗi thật", () => {
  const chi = { ...rong, thieuMay: ["a"] };
  assert.equal(quyetDinh(chi, 1), "chay-lai");
  assert.equal(quyetDinh(chi, LAN_TOI_DA), "chua-kiem");
  assert.equal(quyetDinh({ ...chi, do: ["b"] }, 1), "do");
  assert.equal(quyetDinh({ ...chi, huy: ["b"] }, 1), "do");
  assert.equal(quyetDinh(rong, 1), "khong");
});

test("lượt đêm: thiếu máy là chưa kiểm (không đỏ, không xanh); lỗi thật nằm cạnh job thiếu máy vẫn đỏ", () => {
  const needs = { "agent-mac": { result: "abandoned" }, mobile: { result: "success" } };
  assert.deepEqual(xetDem(needs, { ...rong, thieuMay: ["agent-mac / unit"] }), { do: [], chuaKiem: ["agent-mac"], khac: [] });
  assert.deepEqual(xetDem(needs, { ...rong, thieuMay: ["agent-mac / unit"], do: ["agent-mac / build"] }), { do: ["agent-mac"], chuaKiem: ["agent-mac"], khac: [] });
  assert.deepEqual(xetDem({ mobile: { result: "failure" } }, rong).do, ["mobile"], "đỏ mà không rõ job nào ⇒ vẫn đỏ");
  assert.deepEqual(xetDem({ mobile: { result: "cancelled" } }, { ...rong, huy: ["mobile / kiem"] }).khac, ["mobile=cancelled"]);
  assert.deepEqual(xetDem({ "agent-win": { result: "success" } }, { ...rong, do: ["agent-win / chup-man"] }), { do: [], chuaKiem: [], khac: [] }, "job chỉ cảnh báo không làm đỏ workflow");
});
