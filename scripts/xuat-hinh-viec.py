#!/usr/bin/env python3
"""Xuất kho 55 hình việc (#1166, mobile/src/lib/kho-hinh.ts) sang app Con trên Windows / Mac / iOS (#1180).
Chạy từ gốc repo:  python3 scripts/xuat-hinh-viec.py   (cần Pillow).
Đổi KHO_HINH / BI_DANH / HINH_CU trong kho-hinh.ts hoặc icon-net.json ⇒ chạy lại, KHÔNG sửa tay tệp sinh ra:
  agent-win/src/AiiGrow.Core/HinhViecKho.g.cs            bảng mã → icon (C#)
  agent-mac/Sources/AiiGrowCore/HinhViecKho.swift        bảng mã → icon (Swift, Mac)
  mobile/ios-khien/ConCore/HinhViecKho.swift             bảng mã → icon (Swift, iOS)
  agent-win/src/AiiGrow.Tray/Assets/hinhviec/<ic>.png    112 px — nhúng «icon3d.hv_<ic>.png»
  agent-mac/Sources/AiiGrowTray/HinhViec/<ic>.png        96 px, ảnh template (tô theo màu chữ)
  agent-ios/TaiNguyen/Diu.xcassets/hv_<ic>.imageset      144 px @3x
Icon = Phosphor Regular 2.1.1 (MIT, mobile/src/lib/icon-net.json) — cùng bộ app Con mobile hiện (IcO › IconNet), màu chữ navy #0A1629.
mobile/src/lib/kho-hinh-nen.test.ts kiểm bảng sinh ra còn khớp kho-hinh.ts."""
import json, math, os, re, shutil
from PIL import Image

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".."))
SRC = open("mobile/src/lib/kho-hinh.ts", encoding="utf-8").read()
ICON_NET = json.load(open("mobile/src/lib/icon-net.json", encoding="utf-8"))
NAVY = (0x0A, 0x16, 0x29)

KHO = re.findall(r'h\("(\w+)", "(\w+)", "[^"]+", "(\w+)"', SRC)               # (nhóm, mã, ic)
assert len(KHO) == 55, f"kho-hinh.ts: đọc được {len(KHO)} hình, cần 55"
BI_DANH = dict(re.findall(r'(\w+): "(\w+)"', re.search(r"const BI_DANH[^{]*\{([^}]*)\}", SRC).group(1)))
cu = re.search(r"const HINH_CU[^{]*\{(.*?)\n\};", SRC, re.S).group(1)
# Mã cũ KHÔNG trùng mã kho — như icHinhViec: «sach» vừa cũ vừa kho ⇒ tính là mã kho (Con thấy quyển sách như Ba Mẹ chọn).
HINH_CU = sorted(set(re.findall(r"(\w+): \[", cu)) - {ma for _, ma, _ in KHO})
ICS = sorted({ic for _, _, ic in KHO})
for ic in ICS: assert ic in ICON_NET, f"icon-net.json thiếu {ic}"

# ---------- Vẽ path SVG (nonzero) — đủ lệnh Phosphor dùng: M L H V C S Q T A Z (hoa / thường)
def _cung(x1, y1, rx, ry, phi, fa, fs, x2, y2):
    """Cung elip SVG → danh sách điểm (theo phụ lục F.6 của SVG 1.1)."""
    if rx == 0 or ry == 0: return [(x2, y2)]
    rx, ry = abs(rx), abs(ry); c, s = math.cos(math.radians(phi)), math.sin(math.radians(phi))
    dx, dy = (x1 - x2) / 2, (y1 - y2) / 2
    xp, yp = c * dx + s * dy, -s * dx + c * dy
    lam = xp * xp / (rx * rx) + yp * yp / (ry * ry)
    if lam > 1: rx, ry = rx * math.sqrt(lam), ry * math.sqrt(lam)
    num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp
    k = math.sqrt(max(0, num / (rx * rx * yp * yp + ry * ry * xp * xp))) * (-1 if fa == fs else 1)
    cxp, cyp = k * rx * yp / ry, -k * ry * xp / rx
    cx, cy = c * cxp - s * cyp + (x1 + x2) / 2, s * cxp + c * cyp + (y1 + y2) / 2
    goc = lambda ux, uy, vx, vy: math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
    t1 = goc(1, 0, (xp - cxp) / rx, (yp - cyp) / ry)
    dt = goc((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry)
    if not fs and dt > 0: dt -= 2 * math.pi
    elif fs and dt < 0: dt += 2 * math.pi
    n = max(4, int(abs(dt) / (math.pi / 32)))
    return [(cx + rx * math.cos(t1 + dt * i / n) * c - ry * math.sin(t1 + dt * i / n) * s,
             cy + rx * math.cos(t1 + dt * i / n) * s + ry * math.sin(t1 + dt * i / n) * c) for i in range(1, n + 1)]

def path_ra_vong(d):
    """Path SVG → các vòng kín (danh sách điểm)."""
    tok = re.findall(r"[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?", d)
    vong, cur, i, cmd = [], [], 0, None
    x = y = sx = sy = 0.0; cx2 = cy2 = None; qx = qy = None
    def so():
        nonlocal i; v = float(tok[i]); i += 1; return v
    def co(): return i < len(tok) and not tok[i].isalpha()
    while i < len(tok):
        if tok[i].isalpha(): cmd = tok[i]; i += 1
        rel = cmd.islower(); C = cmd.upper()
        ox, oy = (x, y) if rel else (0.0, 0.0)
        if C == "Z":
            if cur: vong.append(cur)
            cur = []; x, y = sx, sy; cx2 = qx = None; continue
        if C == "M":
            if cur: vong.append(cur)
            x, y = ox + so(), oy + so(); sx, sy = x, y; cur = [(x, y)]; cmd = "l" if rel else "L"; cx2 = qx = None; continue
        if C == "L": x, y = ox + so(), oy + so(); cur.append((x, y)); cx2 = qx = None
        elif C == "H": x = ox + so(); cur.append((x, y)); cx2 = qx = None
        elif C == "V": y = oy + so(); cur.append((x, y)); cx2 = qx = None
        elif C in "CS":
            if C == "C": x1, y1 = ox + so(), oy + so()
            else: x1, y1 = (2 * x - cx2, 2 * y - cy2) if cx2 is not None else (x, y)
            x2_, y2_, x3, y3 = ox + so(), oy + so(), ox + so(), oy + so()
            for k in range(1, 17):
                t = k / 16; u = 1 - t
                cur.append((u**3 * x + 3 * u * u * t * x1 + 3 * u * t * t * x2_ + t**3 * x3, u**3 * y + 3 * u * u * t * y1 + 3 * u * t * t * y2_ + t**3 * y3))
            cx2, cy2, x, y = x2_, y2_, x3, y3; qx = None
        elif C in "QT":
            if C == "Q": x1, y1 = ox + so(), oy + so()
            else: x1, y1 = (2 * x - qx, 2 * y - qy) if qx is not None else (x, y)
            x3, y3 = ox + so(), oy + so()
            for k in range(1, 17):
                t = k / 16; u = 1 - t
                cur.append((u * u * x + 2 * u * t * x1 + t * t * x3, u * u * y + 2 * u * t * y1 + t * t * y3))
            qx, qy, x, y = x1, y1, x3, y3; cx2 = None
        elif C == "A":
            rx, ry, phi, fa, fs = so(), so(), so(), so(), so(); x3, y3 = ox + so(), oy + so()
            cur += _cung(x, y, rx, ry, phi, int(fa), int(fs), x3, y3); x, y = x3, y3; cx2 = qx = None
        else: raise ValueError("lệnh path chưa hỗ trợ: " + cmd)
    if cur: vong.append(cur)
    return vong

def ve(ic, co, ss=4):
    """Icon `ic` (viewBox 256) → ảnh RGBA co×co, tô nonzero, khử răng cưa bằng lấy mẫu ss×ss."""
    vong = [v for d in re.findall(r' d="([^"]+)"', ICON_NET[ic]) for v in path_ra_vong(d)]
    N = co * ss; k = N / 256
    canh = []   # (y0, y1, x tại y0, dx/dy, chiều)
    for v in vong:
        for (ax, ay), (bx, by) in zip(v, v[1:] + v[:1]):
            ay, by, ax, bx = ay * k, by * k, ax * k, bx * k
            if ay == by: continue
            w = 1 if by > ay else -1
            if ay > by: ax, ay, bx, by = bx, by, ax, ay
            canh.append((ay, by, ax, (bx - ax) / (by - ay), w))
    mask = bytearray(N * N)
    for r in range(N):
        yc = r + 0.5; cat = sorted((a[2] + (yc - a[0]) * a[3], a[4]) for a in canh if a[0] <= yc < a[1])
        quan = 0
        for j in range(len(cat) - 1):
            quan += cat[j][1]
            if quan != 0:
                x0, x1 = max(0, int(round(cat[j][0]))), min(N, int(round(cat[j + 1][0])))
                if x1 > x0: mask[r * N + x0:r * N + x1] = b"\xff" * (x1 - x0)
    a = Image.frombytes("L", (N, N), bytes(mask)).resize((co, co), Image.BOX)
    o = Image.new("RGBA", (co, co), NAVY + (0,)); o.putalpha(a); return o

def lam_moi(thu_muc):
    if os.path.isdir(thu_muc): shutil.rmtree(thu_muc)
    os.makedirs(thu_muc)

# ---------- Ảnh
lam_moi("agent-win/src/AiiGrow.Tray/Assets/hinhviec")
lam_moi("agent-mac/Sources/AiiGrowTray/HinhViec")
for p in os.listdir("agent-ios/TaiNguyen/Diu.xcassets"):
    if p.startswith("hv_"): shutil.rmtree("agent-ios/TaiNguyen/Diu.xcassets/" + p)
for ic in ICS:
    ve(ic, 112).save(f"agent-win/src/AiiGrow.Tray/Assets/hinhviec/{ic}.png", optimize=True)
    ve(ic, 96).save(f"agent-mac/Sources/AiiGrowTray/HinhViec/{ic}.png", optimize=True)
    d = f"agent-ios/TaiNguyen/Diu.xcassets/hv_{ic}.imageset"; os.makedirs(d)
    ve(ic, 144).save(f"{d}/hv_{ic}.png", optimize=True)
    json.dump({"images": [{"filename": f"hv_{ic}.png", "idiom": "universal", "scale": "3x"}], "info": {"author": "xcode", "version": 1}},
              open(f"{d}/Contents.json", "w"), separators=(",", ":"))
for d in ("agent-win/src/AiiGrow.Tray/Assets/hinhviec", "agent-mac/Sources/AiiGrowTray/HinhViec"):
    open(f"{d}/NGUON.md", "w", encoding="utf-8").write(
        "Icon hình việc (#1180) — Phosphor Icons 2.1.1 Regular (MIT, https://phosphoricons.com), cùng bộ `mobile/src/lib/icon-net.json`.\n"
        "Sinh bằng `python3 scripts/xuat-hinh-viec.py` từ `mobile/src/lib/kho-hinh.ts` — không sửa tay.\n")

# ---------- Bảng mã
DAU = "Sinh bởi scripts/xuat-hinh-viec.py từ mobile/src/lib/kho-hinh.ts (#1166, #1180) — KHÔNG sửa tay, sửa kho-hinh.ts rồi chạy lại."
cs_kho = "\n".join(f'        ["{ma}"] = "{ic}",' for _, ma, ic in KHO)
cs_bd = ", ".join(f'["{a}"] = "{b}"' for a, b in BI_DANH.items())
cs_cu = ", ".join(f'"{m}"' for m in HINH_CU)
open("agent-win/src/AiiGrow.Core/HinhViecKho.g.cs", "w", encoding="utf-8").write(f"""// {DAU}
namespace AiiGrow.Core;

/// <summary>Kho 55 hình việc của Ba Mẹ (mã `tasks.hinh`, vd «dan_piano») → tên icon Phosphor (Assets/hinhviec, nhúng «icon3d.hv_&lt;ic&gt;.png»).
/// Luật như `icHinhViec` (mobile/src/lib/kho-hinh.ts): việc tự chấm và mã CŨ giữ icon cũ ⇒ null.</summary>
public static class HinhViecKho
{{
    public static readonly IReadOnlyDictionary<string, string> Kho = new Dictionary<string, string>
    {{
{cs_kho}
    }};

    /// <summary>Mã gần nghĩa → mã trong kho.</summary>
    public static readonly IReadOnlyDictionary<string, string> BiDanh = new Dictionary<string, string> {{ {cs_bd} }};

    /// <summary>Mã hình CŨ (bộ nhiệm vụ + form cũ) — giữ cách hiện trước #1166.</summary>
    public static readonly IReadOnlySet<string> MaCu = new HashSet<string> {{ {cs_cu} }};

    /// <summary>Icon kho của việc; null ⇒ dùng icon như trước (tự chấm, mã cũ, mã lạ, không có mã).</summary>
    public static string? Ic(string? hinh, string? bangChung)
    {{
        if (string.IsNullOrEmpty(hinh) || bangChung == "tu_dong" || MaCu.Contains(hinh)) return null;
        if (Kho.TryGetValue(hinh, out var ic)) return ic;
        return BiDanh.TryGetValue(hinh, out var ma) && Kho.TryGetValue(ma, out ic) ? ic : null;
    }}
}}
""")
sw_kho = "\n".join(f'    "{ma}": "{ic}",' for _, ma, ic in KHO)
sw_bd = ", ".join(f'"{a}": "{b}"' for a, b in BI_DANH.items())
sw_cu = ", ".join(f'"{m}"' for m in HINH_CU)
SWIFT = f"""// {DAU}

/// Kho 55 hình việc của Ba Mẹ (mã `tasks.hinh`, vd «dan_piano») → tên icon Phosphor (ảnh «hv_<ic>» / HinhViec/<ic>.png).
/// Luật như `icHinhViec` (mobile/src/lib/kho-hinh.ts): việc tự chấm và mã CŨ giữ icon cũ ⇒ nil.
public enum HinhViecKho {{
  public static let kho: [String: String] = [
{sw_kho}
  ]
  /// Mã gần nghĩa → mã trong kho.
  public static let biDanh: [String: String] = [{sw_bd}]
  /// Mã hình CŨ (bộ nhiệm vụ + form cũ) — giữ cách hiện trước #1166.
  public static let maCu: Set<String> = [{sw_cu}]

  /// Icon kho của việc; nil ⇒ dùng icon như trước (tự chấm, mã cũ, mã lạ, không có mã).
  public static func ic(hinh: String?, bangChung: String?) -> String? {{
    guard let h = hinh, !h.isEmpty, bangChung != "tu_dong", !maCu.contains(h) else {{ return nil }}
    return kho[h] ?? biDanh[h].flatMap {{ kho[$0] }}
  }}
}}
"""
for p in ("agent-mac/Sources/AiiGrowCore/HinhViecKho.swift", "mobile/ios-khien/ConCore/HinhViecKho.swift"):
    open(p, "w", encoding="utf-8").write(SWIFT)
print(f"{len(KHO)} mã, {len(ICS)} icon, {len(BI_DANH)} bí danh, {len(HINH_CU)} mã cũ")
