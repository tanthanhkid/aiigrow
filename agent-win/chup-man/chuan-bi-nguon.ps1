# Chép mã nguồn AiiGrow.Tray + AiiGrow.Setup vào obj/nguon cho AiiGrow.ChupMan (công cụ chụp màn), kèm HAI chỗ đổi để giả lập DPI:
#   1) mọi «new Font(» (kể cả trong PhongChu mà UI.F gọi) và «new("Segoe UI", pt, st)» (UI.F bản cũ) → ChupDpi.Tao(…)      — cỡ chữ × hệ số (--ti-le)
#   2) Clay.Scale «_scale = g.DpiX / 96f;» → ChupDpi.Dpi(…)                        — hệ số Px/Si × hệ số
# Mã gốc trong src/ KHÔNG bị sửa. Nếu một mẫu không còn khớp (mã gốc đổi) ⇒ dừng build, không để ảnh 150% âm thầm sai.
param([Parameter(Mandatory = $true)][string]$Ra)
$ErrorActionPreference = 'Stop'
$goc = Join-Path $PSScriptRoot '../src'
if (Test-Path $Ra) { Remove-Item -Recurse -Force $Ra }
$utf8 = New-Object System.Text.UTF8Encoding $true
$dem = @{ font = 0; uiF = 0; scale = 0; phong = 0; fontClay = 0; veThe = 0; nen = 0 }
foreach ($p in 'AiiGrow.Tray', 'AiiGrow.Setup') {
  $dich = Join-Path $Ra $p
  New-Item -ItemType Directory -Force $dich | Out-Null
  foreach ($f in Get-ChildItem (Join-Path $goc $p) -Filter *.cs) {
    $t = [IO.File]::ReadAllText($f.FullName)
    $n = ([regex]::Matches($t, [regex]::Escape('new Font('))).Count
    if ($f.Name -eq 'Clay.cs' -and $p -eq 'AiiGrow.Tray') { $dem.fontClay += $n }   # PhongChu.Tao: 3 chỗ mã + 1 trong chú thích
    if ($f.Name -eq 'UI.cs' -and $t.Contains('=> PhongChu.Tao(pt, st);')) { $dem.phong++ }   # UI.F phải đi qua PhongChu
    $dem.font += $n
    $t = $t.Replace('new Font(', 'global::AiiGrow.ChupMan.ChupDpi.Tao(')
    if ($t.Contains('=> new("Segoe UI", pt, st);')) {
      $dem.uiF++
      $t = $t.Replace('=> new("Segoe UI", pt, st);', '=> global::AiiGrow.ChupMan.ChupDpi.Tao("Segoe UI", pt, st);')
    }
    # #1175: đếm số lần dựng thân thẻ (do-ve-pin-1175) — chèn bộ đếm (+ vết control / chuỗi gọi) vào đầu VeThe.Ve
    $mauVe = '(public static void Ve\(Control c, Graphics g, float bo, bool lom\)\s*\{)'
    if ($f.Name -eq 'Clay.cs' -and $p -eq 'AiiGrow.Tray') {
      $dem.veThe += ([regex]::Matches($t, $mauVe)).Count
      $t = [regex]::Replace($t, $mauVe, '$1 global::AiiGrow.ChupMan.DemVe.Ghi(c);')
      $t = [regex]::Replace($t, '(public void Bo\(object\? s, EventArgs e\)\s*\{)', '$1 global::AiiGrow.ChupMan.DemVe.GhiBo(_c);')
      # #1210: đếm lần vẽ control Clay (NenCache.Ve) và ảnh nền dựng (NenCache.Anh)
      $mauNenVe = '(public void Ve\(PaintEventArgs e\)\s*\{)'
      $mauNenDung = '(var bmp = new Bitmap\(w, h, System\.Drawing\.Imaging\.PixelFormat\.Format32bppPArgb\);)'
      $dem.nen += ([regex]::Matches($t, $mauNenVe)).Count + ([regex]::Matches($t, $mauNenDung)).Count
      $t = [regex]::Replace($t, $mauNenVe, '$1 global::AiiGrow.ChupMan.DemVe.VeNen++;')
      $t = [regex]::Replace($t, $mauNenDung, '$1 global::AiiGrow.ChupMan.DemVe.DungNen++;')
    }
    if ($t.Contains('_scale = g.DpiX / 96f;')) {
      $dem.scale++
      $t = $t.Replace('_scale = g.DpiX / 96f;', '_scale = global::AiiGrow.ChupMan.ChupDpi.Dpi(g.DpiX / 96f);')
    }
    [IO.File]::WriteAllText((Join-Path $dich $f.Name), $t, $utf8)
  }
}
Write-Host ("chuan-bi-nguon: new Font {0} chỗ, UI.F {1}, Clay.Scale {2} → {3}" -f $dem.font, $dem.uiF, $dem.scale, $Ra)
if ($dem.uiF -gt 1 -or $dem.phong -ne 1 -or $dem.fontClay -ne 4 -or $dem.scale -ne 1 -or $dem.font -lt 4 -or $dem.veThe -ne 1 -or $dem.nen -ne 2) { throw "chuan-bi-nguon: mẫu giả lập DPI không khớp mã nguồn (UI.F cũ=$($dem.uiF), UI.F→PhongChu=$($dem.phong), new Font trong Clay.cs=$($dem.fontClay), Clay.Scale=$($dem.scale), new Font=$($dem.font), VeThe.Ve=$($dem.veThe), NenCache.Ve/Anh=$($dem.nen)) — sửa chup-man/chuan-bi-nguon.ps1" }
