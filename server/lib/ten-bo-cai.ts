// #1506: thẻ xin ghi TÊN APP, không ghi tên tệp. «ZaloSetup-26.11.12.exe» ⇒ «Zalo» · «tsetup-x64.6.2.exe» ⇒ «Bộ cài của <người ký>».
// Chỉ để hiện: quyền vẫn theo băm + người ký.
const CHU_THUA = new Set(["setup", "installer", "install", "installation", "bootstrapper", "win", "win32", "win64", "windows", "x64", "x86", "x32", "amd64", "arm64", "64bit", "32bit", "64", "32", "bit",
  "exe", "msi", "full", "offline", "online", "web", "latest", "stable", "release", "copy"]);

/** Tên app từ tên bộ cài / tên sản phẩm; không còn chữ nào có nghĩa ⇒ "". */
export function tenGonBoCai(tho: unknown): string {
  const s = String(tho ?? "").replace(/\p{C}/gu, "").trim().replace(/\.(exe|msi)$/i, "").replace(/\(\d+\)/g, " ").replace(/[\s_.-]v?\d+(\.\d+)+/gi, " ");
  const tu = s.replace(/([\p{Ll}\d])(?=(Setup|Installer|Bootstrapper))/gu, "$1 ").replace(/(Setup|Installer)(?=\p{Lu})/gu, "$1 ").split(/[\s_\-–]+|\.(?=\D)|(?<=\D)\./u)
    .map((t) => t.replace(/(setup|installer)$/i, "")).filter((t, i) => t && !CHU_THUA.has(t.toLowerCase()) && !(i > 0 && /^v?\d[\d.]*$/i.test(t)));
  const ten = tu.join(" ").slice(0, 60);
  return ten.replace(/[^\p{L}\p{N}]/gu, "").length >= 2 ? ten : "";
}

/** Tên hiện ở thẻ xin một tệp cài: tên máy gửi › tên tệp › «Bộ cài của <người ký>»; không có gì ⇒ null (hiện như trước). */
export const tenBoCai = (ten: unknown, muc: unknown, kyBoi: unknown): string | null =>
  tenGonBoCai(ten) || tenGonBoCai(muc) || (typeof kyBoi === "string" && kyBoi.trim() ? `Bộ cài của ${kyBoi.trim()}`.slice(0, 60) : null);
