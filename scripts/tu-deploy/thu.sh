#!/bin/bash
# Thử tu-deploy.sh trên Mac với kho git tạm, ssh / gh / cổng CI / deploy giả — không đụng prod, không đụng GitHub.   bash scripts/tu-deploy/thu.sh
set -euo pipefail
NGUON="$(cd "$(dirname "$0")/../.." && pwd)"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir -p "$T/bin" "$T/cong"
export TD_PATH="$T/bin" TD_TRANG_THAI="$T/tt" TD_LOG="$T/log.txt" TD_SSH="$T/ssh" TD_CONG="$T/cong.sh" TD_DEPLOY="$T/deploy" TD_BO_KIEM_MAY=1 TD_NGHI=0 TD_WEB=http://thu MMC_NGUON="$T/mmc.json" T
echo '[]' > "$T/mmc.json"; echo '[]' > "$T/issues.json"
cat > "$T/ssh" <<'X'
#!/bin/bash
cat "$T/BAN"
X
cat > "$T/cong.sh" <<'X'
#!/bin/bash
m="$(cat "$T/cong/$2" 2>/dev/null || echo 0)"; [ "$m" = 0 ] || echo "  ĐỎ   mobile — failure"; exit "$m"
X
cat > "$T/deploy" <<'X'
#!/bin/bash
echo "deploy $1 (đang $2)" >> "$T/da-goi"; m="$(cat "$T/ma-deploy" 2>/dev/null || echo 0)"; [ "$m" != 0 ] || echo "${1:0:8}" > "$T/BAN"; exit "$m"
X
cat > "$T/bin/curl" <<'X'
#!/bin/bash
[ ! -f "$T/web-hong" ]
X
cat > "$T/bin/gh" <<'X'
#!/usr/bin/env node
const fs = require("fs"), F = process.env.T + "/issues.json", a = process.argv.slice(2), ds = JSON.parse(fs.readFileSync(F)), co = (k) => a[a.indexOf(k) + 1];
if (fs.existsSync(process.env.T + "/gh-hong")) process.exit(1);
const than = () => fs.readFileSync(0, "utf8"), luu = () => fs.writeFileSync(F, JSON.stringify(ds, null, 1)), i = ds.find((x) => String(x.number) === a[2]);
if (a[0] === "issue" && a[1] === "list") console.log(JSON.stringify(ds.filter((x) => x.nhan.includes(co("--label")) && (co("--state") === "all" || x.state === "OPEN") && !x.moi)));   // như GitHub thật: danh sách không thấy issue vừa mở
else if (a[1] === "view") console.log(JSON.stringify(i));
else if (a[1] === "create" && a[0] === "issue") { ds.push({ moi: true, number: ds.length + 1, state: "OPEN", title: co("--title"), body: than(), comments: [], closedAt: null, nhan: a.filter((_, k) => a[k - 1] === "--label") }); luu(); console.log("https://thu/" + ds.length); }
else if (a[1] === "comment") { i.comments.push({ body: a.includes("--body") ? co("--body") : than() }); luu(); }
else if (a[1] === "close") { i.state = "CLOSED"; i.closedAt = new Date().toISOString(); i.comments.push({ body: co("--comment") }); luu(); }
else if (a[1] === "edit") { i.body = than(); luu(); }
X
chmod +x "$T/ssh" "$T/cong.sh" "$T/deploy" "$T/bin/"*

# kho tạm: gốc = HEAD hiện tại + các script đang sửa
git clone -q --shared --no-tags "$NGUON" "$T/goc"; cd "$T/goc"; git config user.email t@t; git config user.name t; git checkout -q -B main
rm -rf scripts/tu-deploy && cp -R "$NGUON/scripts/tu-deploy" scripts/; cp "$NGUON/scripts/ci/"*.mjs scripts/ci/; git add -A scripts; git commit -qm goc --allow-empty
git clone -q --shared "$T/goc" "$T/lam"; git -C "$T/goc" rev-parse --short=8 HEAD > "$T/BAN"
gop() { (cd "$T/goc"; mkdir -p "$(dirname "$1")"; echo "$2" >> "$1"; git add -A; git commit -qm "$1"; git rev-parse HEAD); }
chay() { bash "$T/lam/scripts/tu-deploy/tu-deploy.sh" || true; }
goi() { [[ -f "$T/da-goi" ]] && wc -l < "$T/da-goi" | tr -d ' ' || echo 0; }
iss() { node -e 'const d=JSON.parse(require("fs").readFileSync(process.env.T+"/issues.json"));console.log(d.map(x=>x.state[0]+x.comments.length).join(" "))'; }
SAI=0; xem() { if [[ "$2" = "$3" ]]; then echo "ĐẠT $1"; else SAI=1; echo "SAI $1 — có «$2», mong «$3»"; tail -5 "$T/log.txt"; fi; }

chay; xem "không có gì mới ⇒ không deploy" "$(goi)" 0
gop docs/x.md a >/dev/null; gop server/lib/x.test.ts a >/dev/null; chay; xem "chỉ đổi tài liệu / test ⇒ không deploy" "$(goi)" 0
A=$(gop server/a.ts 1); B=$(gop server/a.ts 2); C=$(gop docs/y.md a); echo 2 > "$T/cong/$C"; echo 1 > "$T/cong/$B"
chay; xem "gộp nhiều commit: lấy commit mới nhất ĐẠT cổng, bỏ commit đỏ / đang chạy" "$(goi) $(cat "$T/BAN")" "1 ${A:0:8}"
rm "$T/cong/$B"; chay; xem "cổng xanh thêm ⇒ deploy tiếp tới đó" "$(goi) $(cat "$T/BAN")" "2 ${B:0:8}"
touch "$T/tt/TAM-DUNG"; D=$(gop server/a.ts 3); chay; xem "công tắc tạm dừng ⇒ đứng yên" "$(goi)" 2; rm "$T/tt/TAM-DUNG"
echo 10 > "$T/ma-deploy"; chay; xem "bản mới hỏng, tự về bản cũ ⇒ một issue" "$(goi) $(cat "$T/BAN") $(iss)" "3 ${B:0:8} O0"
chay; xem "hỏng lần 2 ⇒ comment, không issue mới" "$(goi) $(iss)" "4 O1"
chay; chay; xem "đã hỏng 2 lần ⇒ không thử nữa, không comment nữa" "$(goi) $(iss)" "4 O1"
touch "$T/gh-hong"; echo 11 > "$T/ma-deploy"; gop server/a.ts 3b >/dev/null; chay; chay; rm "$T/gh-hong"; chay; chay; xem "GitHub lỗi đúng lúc deploy hỏng ⇒ lượt sau gửi lại, không mất" "$(goi) $(iss) $(ls "$T/tt/cho-gui" | wc -l | tr -d ' ')" "6 O2 0"
echo 0 > "$T/ma-deploy"; E=$(gop server/a.ts 4); chay; xem "commit mới hơn deploy được ⇒ đóng issue" "$(goi) $(cat "$T/BAN") $(iss)" "7 ${E:0:8} C3"
echo "${B:0:8}" > "$T/BAN"; chay; xem "người quay VPS về bản cũ ⇒ không đưa lại bản vừa bị quay lui" "$(goi) $(cat "$T/BAN")" "7 ${B:0:8}"; echo "${E:0:8}" > "$T/BAN"
echo 12 > "$T/ma-deploy"; gop server/a.ts 5 >/dev/null; chay; xem "đang có lượt deploy khác ⇒ nhường, không tính là hỏng" "$(goi) $(iss) $([[ -f "$T/tt/lan-loi" ]] && echo co || echo khong)" "8 C3 khong"
echo 0 > "$T/ma-deploy"; touch "$T/web-hong"; chay; xem "deploy xong mà trang ngoài không trả 200 ⇒ issue" "$(goi) $(iss)" "9 C3 O0"; rm "$T/web-hong"
chay; xem "trang vào lại được ⇒ đóng issue, không deploy lại" "$(goi) $(iss)" "9 C3 C1"
F=$(gop server/lib/schema.ts '  `alter table devices drop column ma_may`,'); chay; chay; xem "lược đồ xoá cột ⇒ không deploy, một issue" "$(goi) $(iss)" "9 C3 C1 O0"
echo "${F:0:8}" > "$T/BAN"; (cd "$T/goc"; git checkout -q -b nhanh; echo z > server/z.ts; git add -A; git commit -qm z; git rev-parse --short=8 HEAD > "$T/BAN-la"; git checkout -q main)
git -C "$T/lam" fetch -q origin nhanh; cp "$T/BAN-la" "$T/BAN"; gop server/a.ts 6 >/dev/null; chay; chay; xem "VPS chạy bản ngoài main ⇒ không đè, một issue" "$(goi) $(iss)" "9 C3 C1 O0 O0"
touch "$T/lam/.git/index.lock"; echo "${F:0:8}" > "$T/BAN"; chay; xem "index.lock mồ côi + về lại main ⇒ deploy, đóng hết issue của tự deploy" "$(goi) $(iss)" "10 C3 C1 C1 C1"
M='{"ma":"abcDEF123456","nen":"windows","ban":"0.2.63","lyDo":"khong_ro","soLan":99,"goLuc":"2026-12-16T01:00:00Z","goiDau":"2026-12-16T01:00:00Z","goiCuoi":"2026-12-16T05:00:00Z"}'
echo "[$M]" > "$T/mmc.json"; chay; chay; chay; xem "máy mồ côi gọi mãi ⇒ một issue" "$(iss)" "C3 C1 C1 C1 O0"
echo "[$M,${M/abcDEF/zzzDEF}]" > "$T/mmc.json"; touch "$T/tt/TAM-DUNG"; chay; chay; xem "thêm máy ⇒ vào issue đó; tạm dừng deploy vẫn cảnh báo" "$(iss)" "C3 C1 C1 C1 O1"
[[ $SAI = 0 ]] && echo "== mọi ca ĐẠT" || { echo "== có ca SAI"; exit 1; }
