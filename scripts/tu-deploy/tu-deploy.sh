#!/bin/bash
# Tự deploy máy chủ AiiGrow sau khi gộp main — launchd vn.aiigrow.tu-deploy trên Mac, 10 phút một lượt (cài: scripts/tu-deploy/cai.sh).
# Chạy trên Mac vì khoá SSH vào VPS chỉ có ở đây (không đưa secret lên GitHub). KHÔNG phát TestFlight / APK / bản Windows — phần đó vẫn do người bấm.
#
#   TẠM DỪNG : touch ~/.aiigrow-tu-deploy/TAM-DUNG      CHẠY LẠI: rm ~/.aiigrow-tu-deploy/TAM-DUNG      (cảnh báo máy mồ côi vẫn chạy khi tạm dừng)
#   TẮT HẲN  : launchctl bootout gui/$(id -u)/vn.aiigrow.tu-deploy
#   Nhật ký  : ~/Library/Logs/aiigrow-tu-deploy.log (xoay ở 2 MB, giữ 3) · log từng lượt dựng: ~/.aiigrow-tu-deploy/log/ (giữ 10)
#   Thử lại commit đã hỏng 2 lần: rm ~/.aiigrow-tu-deploy/lan-loi
#
# Một lượt: cảnh báo máy mồ côi (may-mo-coi.mjs) → đọc bản đang chạy trên VPS → commit MỚI NHẤT trên main đạt mọi cổng (scripts/ci/cong.mjs main: CI trừ
# job macOS + nghiệm thu đúng commit), chỉ khi server/ hoặc mobile/ có đổi → không có câu lược đồ làm mất dữ liệu (kiem-luoc-do.mjs) → máy đủ tài nguyên
# → scripts/deploy-vps.sh --tu-dong (kiểm sức khoẻ, hỏng thì tự về bản cũ) → đối chiếu BAN trên VPS + trang + API ngoài trả 200.
# Hỏng ⇒ issue P0 nhãn tu-deploy (gộp trùng, tự đóng khi deploy lại được); cùng một commit hỏng 2 lần liên tiếp ⇒ thôi, chờ commit mới hơn.
# Người deploy tay bản ngoài main (--ep) ⇒ dừng + issue, không đè lên; nhánh đó vào main rồi thì deploy tay một lần từ main.
# Người quay VPS về bản cũ ⇒ job không đưa lại đúng commit vừa bị quay lui; commit mới hơn (bản sửa) thì lên bình thường.
# Thử mọi nhánh mà không đụng prod / GitHub: bash scripts/tu-deploy/thu.sh (kho git, ssh, gh, deploy đều giả qua biến TD_*).
set -uo pipefail
KHOA_DEPLOY="loi ngoai-main luoc-do cho-may cho-cong git-loi doc-vps"   # các khoá issue hết lý do khi máy chủ đã chạy đúng bản mới nhất
export PATH="${TD_PATH:+$TD_PATH:}$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin" LANG=en_US.UTF-8

chinh() {   # cả tệp nằm trong một hàm: bash đọc hết trước khi chạy ⇒ checkout đổi chính tệp này giữa chừng không sao
  GOC="$(cd "$(dirname "$0")/../.." && pwd)"; cd "$GOC" || exit 1
  TT="${TD_TRANG_THAI:-$HOME/.aiigrow-tu-deploy}"; LOG="${TD_LOG:-$HOME/Library/Logs/aiigrow-tu-deploy.log}"
  VPS="${VPS_HOST:-trinity-crm}"; WEB="${TD_WEB:-https://aiigrow.aiilab.vn}"
  mkdir -p "$TT/log" "$(dirname "$LOG")"
  # khoá: hai lượt (launchd + chạy tay) không chồng nhau; tiến trình chết thì khoá tự nhả
  if [[ -z "${TD_CO_KHOA:-}" ]]; then TD_CO_KHOA=1 exec /usr/bin/lockf -k -s -t 0 "$TT/khoa" /bin/bash "$0" "$@"; fi
  if [[ "$(stat -f %z "$LOG" 2>/dev/null || echo 0)" -gt 2000000 ]]; then mv -f "$LOG.2" "$LOG.3" 2>/dev/null; mv -f "$LOG.1" "$LOG.2" 2>/dev/null; mv -f "$LOG" "$LOG.1"; fi
  exec >>"$LOG" 2>&1 </dev/null

  gui_lai        # issue lượt trước chưa gửi được
  canh_bao       # trước mọi bước git: checkout hỏng thì cảnh báo vẫn chạy
  # Checkout này chỉ của job: luôn về main mới nhất (lượt sau chạy bản script mới), bỏ mọi thay đổi do lần dựng trước để lại.
  # Đang giữ khoá của job ⇒ index.lock còn lại chỉ có thể là rác của lượt bị giết giữa chừng.
  rm -f .git/index.lock
  if ! { co_han 180 git fetch -q origin main && git reset -q --hard && git checkout -q --detach origin/main; }; then
    ghi "không lấy được main mới — thử lại lượt sau"; qua_han git-loi 12 "P0: tự deploy không lấy được mã từ GitHub" "Checkout của job trên Mac không cập nhật được main 12 lượt liền."; exit 0
  fi
  rm -f "$TT/git-loi"
  if [[ -f "$TT/TAM-DUNG" ]]; then mot_lan "đang tạm dừng ($TT/TAM-DUNG)"; exit 0; fi
  deploy
}

ghi() { echo "$(date '+%F %T') $*"; }
mot_lan() { [[ "$(cat "$TT/cau-cuoi" 2>/dev/null)" = "$*" ]] || ghi "$*"; echo "$*" > "$TT/cau-cuoi"; }   # trạng thái không đổi thì không ghi lặp mỗi 10 phút
dem() { local n; n=$(( $(cat "$TT/$1" 2>/dev/null || echo 0) + 1 )); echo $n > "$TT/$1"; echo $n; }
# chạy lệnh có hạn giờ, hết giờ giết CẢ nhóm tiến trình (next build, expo, ssh…)
co_han() { /usr/bin/perl -e 'use POSIX; my $g=shift; my $p=fork; if(!$p){setpgrp(0,0); exec @ARGV or exit 127} $SIG{TERM}=$SIG{INT}=sub{kill "TERM",-$p; exit 143}; $SIG{ALRM}=sub{kill "TERM",-$p; sleep 5; kill "KILL",-$p; exit 124}; alarm $g; waitpid $p,0; exit(WIFEXITED($?)?WEXITSTATUS($?):128+WTERMSIG($?))' "$@"; }
# mo_issue <khoá> <tiêu đề> [dấu] < thân — ghi ra cho-gui/ trước rồi mới gửi: GitHub lỗi lúc đó thì lượt sau gửi lại, không mất
mo_issue() { mkdir -p "$TT/cho-gui"; { printf '%s\n%s\n' "$2" "${3:-}"; cat; } > "$TT/cho-gui/$1"; touch "$TT/mo-$1"; gui_issue "$1"; }
gui_issue() {
  local f="$TT/cho-gui/$1"
  if tail -n +3 "$f" | co_han 120 node scripts/tu-deploy/bao-loi.mjs mo "$1" "$(sed -n 1p "$f")" "$(sed -n 2p "$f")"; then rm -f "$f"; else ghi "chưa mở được issue «$(sed -n 1p "$f")» — lượt sau gửi lại"; fi
}
gui_lai() { local f; for f in "$TT"/cho-gui/*; do [[ ! -f "$f" ]] || gui_issue "$(basename "$f")"; done; }
dong_issue() { [[ ! -f "$TT/mo-$1" ]] || { co_han 120 node scripts/tu-deploy/bao-loi.mjs dong "$@" && rm -f "$TT/mo-$1" "$TT/cho-gui/$1"; }; }
# qua_han <bộ đếm = khoá issue> <số lượt> <tiêu đề> <thân>: chuyện tạm thời kéo dài quá số lượt ⇒ một issue (im lặng mãi cũng là hỏng)
qua_han() { local n; n=$(dem "$1"); [[ "$n" -lt "$2" ]] || [[ -f "$TT/mo-$1" ]] || mo_issue "$1" "$3" <<<"$4 Nhật ký: \`~/Library/Logs/aiigrow-tu-deploy.log\` trên Mac."; }
dong_het() { local b; for b in $KHOA_DEPLOY; do dong_issue $b "$1"; done; }
tren_vps() { if [[ -n "${TD_SSH:-}" ]]; then "$TD_SSH" "$@"; else co_han 60 ssh -o ControlPath=none -o ConnectTimeout=30 -o BatchMode=yes "$VPS" "$@"; fi; }
# ControlPath=none: kết nối dùng chung (~/.ssh/config, ControlPersist) giữ ống ra của lệnh đầu tiên ⇒ $(…) treo, và hỏng theo sau khi Mac ngủ dậy

canh_bao() {   # máy Con rời danh sách mà vẫn gọi về (server/lib/may-da-go.ts)
  local o
  if o="$(co_han 180 node scripts/tu-deploy/may-mo-coi.mjs 2>&1)"; then
    rm -f "$TT/canh-bao-hong"; dong_issue canh-bao-hong "Đọc lại được cảnh báo máy mồ côi."
    case "$o" in *"không có"*|*"đều đã có"*) ;; *) ghi "$o";; esac
  else
    ghi "cảnh báo máy mồ côi lỗi: $(grep -m1 -iE 'error|lỗi' <<<"$o" | cut -c1-300)"
    # cảnh báo hỏng trong im lặng thì cũng như không có cảnh báo
    qua_han canh-bao-hong 12 "P0: không đọc được cảnh báo máy Con mất quản lý" "\`scripts/tu-deploy/may-mo-coi.mjs\` lỗi 12 lượt liền (~2 giờ) ⇒ máy Con rời danh sách lúc này sẽ không ai biết."
  fi
}

deploy() {
  local ban cu moi="" cho="" c n=0 ma tep o b lan
  ban="$(tren_vps 'cat /opt/aiigrow/current/BAN' | tr -d '[:space:]')"
  [[ "$ban" =~ ^[0-9a-f]{7,40}$ ]] || { ghi "không đọc được bản đang chạy trên VPS («${ban:0:40}»)"; qua_han doc-vps 12 "P0: tự deploy không đọc được bản đang chạy trên máy chủ" "Không ssh được vào VPS hoặc thiếu \`/opt/aiigrow/current/BAN\` 12 lượt liền."; exit 0; }
  rm -f "$TT/doc-vps"
  if ! cu="$(git rev-parse -q --verify "$ban^{commit}")" || ! git merge-base --is-ancestor "$cu" origin/main; then
    mot_lan "bản đang chạy $ban không nằm trên main — không tự deploy đè"
    mo_issue ngoai-main "P0: tự deploy dừng — bản đang chạy không nằm trên main" "$ban" <<<"Máy chủ đang chạy \`$ban\`, không phải commit trên main (deploy tay bằng \`--ep\`?). Tự deploy không đè lên bản sửa gấp. Khi sửa gấp đã vào main: checkout \`origin/main\`, chạy \`scripts/deploy-vps.sh\` một lần là tự deploy chạy tiếp."
    exit 0
  fi
  # commit mới nhất đạt cổng; dừng khi phần còn lại không đổi gì ở máy chủ / web
  for c in $(git rev-list --first-parent -n 8 "$cu..origin/main"); do
    git diff --quiet "$cu" "$c" -- server mobile ':!server/nghiem-thu' ':!server/lib/*.test.ts' ':!mobile/ios-khien' ':!mobile/scripts' ':!mobile/*.md' && break
    if o="$(co_han 300 ${TD_CONG:-node scripts/ci/cong.mjs main} --sha "$c")"; then moi=$c; break; fi
    n=$((n + 1)); cho="$cho${c:0:8} chưa đạt cổng: $(grep -vE '^ *xanh' <<<"$o" | tr -s ' ' | cut -d' ' -f2-7 | paste -sd';' - | cut -c1-300) · "
  done
  if [[ -z "$moi" ]]; then
    if [[ $n != 0 ]]; then mot_lan "$cho"; qua_han cho-cong 36 "P0: main đi trước máy chủ hơn 6 giờ vì chưa đạt cổng" "Máy chủ vẫn chạy \`$ban\`; không commit nào mới hơn đạt đủ cổng (CI đỏ, bị huỷ hoặc nghiệm thu đỏ)."; exit 0; fi
    rm -f "$TT/cho-cong"
    mot_lan "không có gì để deploy (đang chạy $ban)"
    # người đã deploy tay qua chỗ vướng, hoặc trang ngoài đã vào lại được ⇒ issue hết lý do
    if [[ -n "$(ls "$TT" | grep -xE "mo-($(tr ' ' '|' <<<"$KHOA_DEPLOY"))")" ]] && kiem_ngoai "$cu"; then rm -f "$TT/lan-loi"; dong_het "Máy chủ đang chạy \`$ban\`, không còn gì chờ deploy; trang + API trả 200."; fi
    exit 0
  fi

  if [[ "$(cat "$TT/lan-loi" 2>/dev/null)" = "$moi 2" ]]; then mot_lan "${moi:0:8} đã hỏng 2 lần — chờ commit mới hơn"; exit 0; fi
  # đã đưa lên thành công mà nay VPS chạy bản cũ hơn ⇒ người quay lui tay vì bản đó có lỗi: không đưa lại, chờ commit sửa
  if [[ "$(cut -d' ' -f1 "$TT/da-deploy" 2>/dev/null)" = "$moi" ]]; then mot_lan "máy chủ đã được quay lui từ ${moi:0:8} về $ban — không đưa lại, chờ commit mới hơn"; exit 0; fi
  o="$(node scripts/tu-deploy/kiem-luoc-do.mjs "$cu" "$moi")"; ma=$?
  if [[ $ma != 0 ]]; then
    mot_lan "${moi:0:8} có thay đổi lược đồ cần người xem (mã $ma): $(head -3 <<<"$o" | cut -c1-300)"
    mo_issue luoc-do "P0: tự deploy dừng — thay đổi lược đồ có thể làm mất dữ liệu" "${moi:0:8}" <<<"Giữa \`$ban\` và \`${moi:0:8}\` có câu xoá / đổi kiểu / đổi tên cột hoặc sửa dữ liệu chạy lúc khởi động:

\`\`\`
$(head -10 <<<"$o" | cut -c1-240)
\`\`\`

Xem rồi sao lưu (\`/usr/local/bin/aiigrow-sao-luu\` trên VPS) và deploy tay: \`scripts/deploy-vps.sh\`."
    exit 0
  fi
  rm -f "$TT/cho-cong"
  if ! du_may; then qua_han cho-may 36 "P0: tự deploy chờ tài nguyên máy hơn 6 giờ" "\`${moi:0:8}\` đạt cổng nhưng Mac thiếu đĩa / RAM hoặc đang dựng việc khác suốt 36 lượt."; exit 0; fi
  rm -f "$TT/cho-may"

  ghi "deploy ${moi:0:8} (đang chạy $ban, gộp $(git rev-list --count --first-parent "$cu..$moi") commit)"
  tep="$TT/log/$(date +%Y%m%d-%H%M%S)-${moi:0:8}.log"
  chay_deploy "$moi" "$ban" > "$tep" 2>&1; ma=$?
  ls -1t "$TT/log" | tail -n +11 | while read -r b; do rm -f "$TT/log/$b"; done
  case $ma in 12|13) ghi "nhường lượt deploy khác (mã $ma)"; exit 0;; esac
  if [[ $ma = 0 ]]; then kiem_ngoai "$moi" || ma=20; fi
  if [[ $ma = 0 ]]; then
    rm -f "$TT/lan-loi"; echo "$moi $(date '+%F %T')" > "$TT/da-deploy"; ghi "XONG ${moi:0:8} — BAN khớp, trang + API 200"
    dong_het "Đã deploy được \`${moi:0:8}\`."
    exit 0
  fi
  lan=1; [[ "$(cut -d' ' -f1 "$TT/lan-loi" 2>/dev/null)" = "$moi" ]] && lan=2
  echo "$moi $lan" > "$TT/lan-loi"
  case $ma in
    10) b="bản mới không qua kiểm sức khoẻ, máy chủ đã tự về bản cũ \`$ban\`";;
    11) b="**bản mới không lên và bản cũ cũng không lên — máy chủ có thể đang ngừng**";;
    20) b="đã đẩy nhưng BAN trên VPS, trang hoặc API bên ngoài không đúng như mong đợi";;
    124) b="quá giờ"; trang_song || b="$b, **trang hoặc API bên ngoài đang không trả 200**";;
    *) b="lỗi khi dựng / cài / đẩy"; if trang_song; then b="$b; trang và API hiện vẫn trả 200"; else b="$b; **trang hoặc API bên ngoài đang không trả 200**"; fi;;
  esac
  ghi "HỎNG ${moi:0:8} lần $lan, mã $ma — $tep"
  mo_issue loi "P0: tự deploy máy chủ hỏng" "${moi:0:8}:$lan" <<<"Commit \`${moi:0:8}\`, lần $lan, mã thoát $ma: $b.
$([[ $lan = 2 ]] && echo "Hỏng 2 lần liên tiếp ⇒ không thử lại commit này nữa, chờ commit mới hơn." || echo "Thử lại ở lượt sau (~10 phút).")
Log đầy đủ trên Mac: \`~/.aiigrow-tu-deploy/log/$(basename "$tep")\`. Issue tự đóng khi deploy được."
  exit 1
}

du_may() {   # Mac 16 GB, nhiều việc khác cùng chạy: nhường thay vì làm đứng máy
  [[ -z "${TD_BO_KIEM_MAY:-}" ]] || return 0
  local tai ram dia p
  tai="$(sysctl -n vm.loadavg | awk '{print int($2)}')"; ram="$(sysctl -n kern.memorystatus_level)"; dia="$(df -g "$GOC" | awk 'NR==2{print $4}')"
  p="$(awk '{print $2}' /tmp/aiigrow-nang.lock/chu 2>/dev/null)"   # khoá «một việc nặng một lúc» của các phiên sửa AiiGrow trên Mac này
  if [[ -n "$p" ]] && kill -0 "$p" 2>/dev/null; then mot_lan "chờ: việc nặng khác đang chạy"; return 1; fi
  [ "$tai" -le 8 ] && [ "$ram" -ge 25 ] && [ "$dia" -ge 5 ] && return 0
  mot_lan "chờ: máy bận (tải $tai, RAM rảnh $ram%, đĩa còn ${dia}G)"; return 1
}

chay_deploy() {   # $1 sha mới, $2 bản đang chạy. Chạy trong ngữ cảnh không set -e ⇒ tự kiểm từng bước
  local h ma
  git checkout -q --detach "$1" || return 3
  if [[ -n "${TD_DEPLOY:-}" ]]; then "$TD_DEPLOY" "$1" "$2"; return $?; fi
  # deploy-vps.sh chỉ cài mobile/ khi thiếu node_modules ⇒ lockfile đổi thì cài lại ở đây
  h="$(cat mobile/package-lock.json mobile/package.json | shasum -a 256 | cut -c1-16)"
  if [[ "$(cat mobile/node_modules/.tu-deploy-khoa 2>/dev/null)" != "$h" ]]; then (cd mobile && co_han 900 nice -n 10 npm ci --prefer-offline --no-audit --no-fund) || return 4; echo "$h" > mobile/node_modules/.tu-deploy-khoa; fi
  BAN_DANG_CHAY="$2" NODE_OPTIONS="--max-old-space-size=3072" co_han 2400 /usr/bin/caffeinate -i nice -n 10 bash scripts/deploy-vps.sh --tu-dong; ma=$?
  git reset -q --hard   # pnpm / deploy-vps.sh sửa pnpm-workspace.yaml
  return $ma
}

kiem_ngoai() {   # đúng bản, và người dùng bên ngoài vào được (qua nginx + https)
  local b i
  b="$(tren_vps 'cat /opt/aiigrow/current/BAN' | tr -d '[:space:]')"
  [[ -n "$b" ]] && [[ "$(git rev-parse -q --verify "$b^{commit}")" = "$1" ]] || { ghi "BAN trên VPS «${b:0:40}» khác ${1:0:8}"; return 1; }
  for i in 1 2 3 4 5 6; do trang_song && return 0; sleep "${TD_NGHI:-10}"; done
  ghi "$WEB không trả 200"; return 1
}
trang_song() { curl -fsS -m 20 -o /dev/null "$WEB/" && curl -fsS -m 20 -o /dev/null "$WEB/api/suc-khoe"; }

chinh "$@"; exit $?
