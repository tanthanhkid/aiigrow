# Nghiệm thu tự động #777 (khay chạy lại bằng bản mới ngay sau tự cập nhật) và #741 (Edge «Theo danh sách» ⇒ nền là trang chặn tiếng Việt,
# «Xin Ba Mẹ mở» gửi lời xin mo_web) trên runner Windows của GitHub Actions. KHÔNG phải mã sản phẩm, KHÔNG thay agent-win/e2e/chay.ps1.
#
# Khác e2e 7.12 (giả bằng cách tạm dừng khay trong phiên của runner — khay đó bị dịch vụ coi là «phiên không phải của Con» nên tự ẩn, không bao giờ
# chạy nhánh #741 / hộp thật): ở đây bé có PHIÊN ĐĂNG NHẬP THẬT — tài khoản chuẩn «aiicon» đăng nhập bằng Remote Desktop vòng lặp (127.0.0.2) ngay
# trên runner. Khay bật từ HKLM Run trong phiên đó như máy thật; dịch vụ thấy phiên Con thật; Edge chạy trong phiên Con với chính sách trong hive Con.
# Runner (phiên console, runneradmin) chỉ quan sát: tiến trình theo phiên + đường dẫn exe, log dịch vụ, hive, API máy chủ, Edge qua cổng gỡ lỗi
# (--remote-debugging-port), ảnh màn hình (cửa sổ Remote Desktop toàn màn hình = màn hình của bé), phím Enter gửi qua cửa sổ Remote Desktop.
#
# Mỗi lượt (một job của ma trận): cài BẢN PHÁT HÀNH THẬT -BanCu (bộ cài công khai) → ghép máy chủ Next cục bộ (PGlite) → bé vào máy, «Theo danh sách»
# → bé đăng nhập → [-CoHop: #741 + để hộp chặn «chờ Ba Mẹ» mở] → tự cập nhật lên -BanMoi (build từ mã nguồn) qua /api/agent/ban-moi → đo khay.
# Kết quả: ĐẠT / ĐỎ / BỎ (BỎ = runner không dựng được tiền đề — kèm lý do; KHÔNG BAO GIỜ tính là đạt). Có ĐỎ ⇒ exit 1.
# Tệp lưu UTF-8 có BOM (Windows PowerShell 5.1 đọc đúng tiếng Việt).
param(
  [Parameter(Mandatory = $true)][string]$SetupCu,    # bộ cài bản phát hành thật (AiiGrow-Setup-<BanCu>.exe)
  [Parameter(Mandatory = $true)][string]$BanCu,
  [Parameter(Mandatory = $true)][string]$SetupMoi,   # bộ cài build từ mã nguồn hiện tại với số bản cao hơn
  [Parameter(Mandatory = $true)][string]$BanMoi,
  [switch]$CoHop,                                    # chạy #741 trước, để hộp chặn đang mở khi cập nhật
  [switch]$DoiChung,                                 # bản cũ chưa có sửa #741 (trước PR #927): mục #741 là đối chứng — mong ĐỎ, không làm đỏ job
  [string]$Goc = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path,
  [string]$ThuMucLog = (Join-Path (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path 'nghiem-thu-logs')
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Utf8 = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = $Utf8
New-Item -ItemType Directory -Force $ThuMucLog | Out-Null
$ThuMucLog = (Resolve-Path $ThuMucLog).Path
$ThuMucAnh = Join-Path $ThuMucLog 'anh'
New-Item -ItemType Directory -Force $ThuMucAnh | Out-Null

$CONG_NEXT = 3310; $CONG_PROXY = 3311; $CONG_TEP = 3443; $CONG_EDGE = 9333
$Next = "http://127.0.0.1:$CONG_NEXT"
$MayChu = "http://127.0.0.1:$CONG_PROXY"
$Svc = 'AiiGrowService'
$DataDir = Join-Path $env:ProgramData 'AiiGrow'
$InstallDir = Join-Path $env:ProgramFiles 'AiiGrow'
$TenCon = 'aiicon'
$TrangChan = 'www.tiktok.com'
$NhanLuot = "$BanCu→$BanMoi" + $(if ($CoHop) { ' (có hộp chặn đang mở)' } else { ' (không hộp)' })
$KQ = New-Object System.Collections.ArrayList
$TienTrinh = @()
$Chung = @{}

# ------------------------------------------------------------------ tiện ích (cùng cách với agent-win/e2e/chay.ps1)
function Log($m) { Write-Host ("[{0:HH:mm:ss}] {1}" -f (Get-Date), $m) }
function Ghi($ma, $ten, $ketQua, $chiTiet) {
  [void]$KQ.Add([pscustomobject]@{ Ma = $ma; Ten = $ten; KetQua = $ketQua; ChiTiet = [string]$chiTiet })
  $mau = 'Yellow'; if ($ketQua -eq 'ĐẠT') { $mau = 'Green' } elseif ($ketQua -eq 'ĐỎ') { $mau = 'Red' }
  Write-Host ("{0,-4} {1} {2} — {3}" -f $ketQua, $ma, $ten, $chiTiet) -ForegroundColor $mau
  if ($ketQua -eq 'ĐỎ' -and $env:GITHUB_ACTIONS) { Write-Host ("::error title=Nghiệm thu {0}::{1} — {2}" -f $ma, $ten, ($chiTiet -replace "`r?`n", ' ')) }
}
function Dat($ma, $ten, $dk, $chiTiet) {
  if ($DoiChung -and $ma -like '741*') { $ten = "[đối chứng: bản $BanCu chưa có sửa #741, mong ĐỎ] $ten" }
  if ([bool]$dk) { Ghi $ma $ten 'ĐẠT' $chiTiet } else { Ghi $ma $ten 'ĐỎ' $chiTiet }
}
function Bo($ma, $ten, $lyDo) { Ghi $ma $ten 'BỎ' $lyDo }
function Cho([scriptblock]$dk, [int]$giay = 180, [double]$buoc = 5) {
  $het = (Get-Date).AddSeconds($giay)
  while ((Get-Date) -lt $het) {
    try { $r = & $dk; if ($r) { return $r } } catch { }
    Start-Sleep -Milliseconds ([int]($buoc * 1000))
  }
  try { return (& $dk) } catch { return $null }
}
function Api($method, $path, $body = $null, $token = $null, $base = $Next) {
  $h = @{}
  if ($token) { $h['Authorization'] = "Bearer $token" }
  $p = @{ Method = $method; Uri = "$base$path"; Headers = $h; UseBasicParsing = $true; TimeoutSec = 180 }
  if ($null -ne $body) { $p['ContentType'] = 'application/json; charset=utf-8'; $p['Body'] = $Utf8.GetBytes((ConvertTo-Json $body -Depth 10 -Compress)) }
  try { $r = Invoke-WebRequest @p }
  catch {
    $resp = $_.Exception.Response; $txt = ''; $ma = 0
    if ($resp) { $ma = [int]$resp.StatusCode; try { $sr = New-Object System.IO.StreamReader($resp.GetResponseStream(), $Utf8); $txt = $sr.ReadToEnd() } catch { } }
    throw ("API {0} {1} lỗi {2}: {3} {4}" -f $method, $path, $ma, $txt, $_.Exception.Message)
  }
  $txt = $Utf8.GetString($r.RawContentStream.ToArray())
  if ($txt) { return (ConvertFrom-Json $txt) }
}
function Pipe($req, [int]$cho = 5000) {
  $c = New-Object System.IO.Pipes.NamedPipeClientStream('.', 'AiiGrow.Tray', [System.IO.Pipes.PipeDirection]::InOut)
  try {
    $c.Connect($cho)
    $w = New-Object System.IO.StreamWriter($c, $Utf8, 4096, $true); $w.AutoFlush = $true
    $r = New-Object System.IO.StreamReader($c, $Utf8, $false, 4096, $true)
    $w.WriteLine((ConvertTo-Json $req -Compress -Depth 5))
    $line = $r.ReadLine()
    if (-not $line) { throw 'dịch vụ không trả lời qua pipe' }
    return (ConvertFrom-Json $line)
  } finally { $c.Dispose() }
}
function TrangThai { (Pipe @{ cmd = 'state' }).state }
function DongBoNgay { try { [void](Pipe @{ cmd = 'sync-now' }) } catch { Log "sync-now lỗi: $($_.Exception.Message)" } }

Add-Type -AssemblyName System.Security
$Entropy = [System.Text.Encoding]::UTF8.GetBytes('AiiGrow.config.v1')
$TepConfig = Join-Path $DataDir 'config.json'
function DocConfigJson { $b = [System.IO.File]::ReadAllBytes($TepConfig); $Utf8.GetString([System.Security.Cryptography.ProtectedData]::Unprotect($b, $Entropy, [System.Security.Cryptography.DataProtectionScope]::LocalMachine)) }
function DocConfig { ConvertFrom-Json (DocConfigJson) }
function GhiConfigJson($json) { [System.IO.File]::WriteAllBytes($TepConfig, [System.Security.Cryptography.ProtectedData]::Protect($Utf8.GetBytes($json), $Entropy, [System.Security.Cryptography.DataProtectionScope]::LocalMachine)) }

function BanTep($f) { if (-not $f -or -not (Test-Path -LiteralPath $f)) { return $null }; $v = (Get-Item -LiteralPath $f).VersionInfo.ProductVersion; if ($v) { return ($v -split '[+ ]')[0] } }
function BanDichVu { BanTep (Join-Path $InstallDir 'AiiGrow.Service.exe') }
function DichVu { Get-Service -Name $Svc -ErrorAction SilentlyContinue }
function DangChay { $s = DichVu; return ($s -and $s.Status -eq 'Running') }
function ChaySetup($exe, [string[]]$thamSo, [int]$giay = 900) {
  $an = ($thamSo | ForEach-Object { if ($_ -like '--enroll=*') { '--enroll=***' } else { $_ } }) -join ' '
  Log ("chạy {0} {1}" -f $exe, $an)
  $p = Start-Process -FilePath $exe -ArgumentList $thamSo -PassThru
  $null = $p.Handle
  if (-not $p.WaitForExit($giay * 1000)) { try { $p.Kill() } catch { }; throw "bộ cài chạy quá $giay giây" }
  Log "  → mã thoát $($p.ExitCode)"
  return $p.ExitCode
}
function ChepLog($nhan) {
  $dich = Join-Path $ThuMucLog "programdata-$nhan"
  New-Item -ItemType Directory -Force $dich | Out-Null
  if (Test-Path $DataDir) { Get-ChildItem $DataDir -Filter *.log -ErrorAction SilentlyContinue | Copy-Item -Destination $dich -Force -ErrorAction SilentlyContinue }
}
function DongLogDichVu([string]$mau, [datetime]$tu, [switch]$CaLogs) {
  # -CaLogs: đọc cả thư mục logs\ (nhật ký thật của dịch vụ), dùng cho #1487. Bước #741 để nguyên cách đọc cũ.
  # dòng log dịch vụ khớp $mau (regex) — đọc mọi *.log của ProgramData\AiiGrow, chỉ tệp sửa sau $tu (log cũ không đếm)
  if (-not (Test-Path $DataDir)) { return @() }
  @(Get-ChildItem $DataDir -Filter *.log -Recurse:$CaLogs -ErrorAction SilentlyContinue | Where-Object { $_.LastWriteTime -ge $tu } |
    ForEach-Object { Select-String -LiteralPath $_.FullName -Pattern $mau -Encoding UTF8 -ErrorAction SilentlyContinue } | ForEach-Object { $_.Line })
}

# đường dẫn exe THẬT của tiến trình (phản ánh việc bộ cập nhật đổi tên tệp đang chạy sang «.cu-…») + tiến trình theo phiên
Add-Type -Namespace NT -Name W32 -MemberDefinition @'
[DllImport("kernel32.dll", SetLastError=true)] public static extern IntPtr OpenProcess(uint a, bool i, int pid);
[DllImport("kernel32.dll", SetLastError=true, CharSet=CharSet.Unicode)] public static extern bool QueryFullProcessImageName(IntPtr h, int f, System.Text.StringBuilder s, ref int n);
[DllImport("kernel32.dll")] public static extern bool CloseHandle(IntPtr h);
[DllImport("kernel32.dll")] public static extern uint WTSGetActiveConsoleSessionId();
[DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
[DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
[DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
[DllImport("user32.dll")] public static extern void mouse_event(uint f, uint x, uint y, uint d, IntPtr e);
[DllImport("user32.dll")] public static extern void keybd_event(byte vk, byte scan, uint f, IntPtr e);
'@
function DuongExe([int]$id) {
  $h = [NT.W32]::OpenProcess(0x1000, $false, $id)
  if ($h -eq [IntPtr]::Zero) { return $null }
  try { $sb = New-Object System.Text.StringBuilder 1024; $n = 1024; if ([NT.W32]::QueryFullProcessImageName($h, 0, $sb, [ref]$n)) { return $sb.ToString() } } finally { [void][NT.W32]::CloseHandle($h) }
  $null
}
function TienTrinh([string]$loc) {
  @(Get-CimInstance Win32_Process -Filter $loc -ErrorAction SilentlyContinue | ForEach-Object {
    $d = DuongExe ([int]$_.ProcessId)
    [pscustomobject]@{ Id = [int]$_.ProcessId; Phien = [int]$_.SessionId; Duong = $d; Luc = $_.CreationDate; Ban = (BanTep $d) }
  })
}
function Khay { TienTrinh "Name LIKE 'AiiGrow.Tray%'" }
function TienTrinhDichVu { @(TienTrinh "Name LIKE 'AiiGrow.Service%'") | Sort-Object Luc -Descending | Select-Object -First 1 }
function MoTaKhay($ds) { (@($ds) | ForEach-Object { "pid $($_.Id) phiên $($_.Phien) bản $($_.Ban) bật $('{0:HH:mm:ss}' -f $_.Luc) «$(Split-Path -Leaf ([string]$_.Duong))»" }) -join ' · ' }
function PhienCuaCon {
  foreach ($p in @(Get-CimInstance Win32_Process -Filter "Name='explorer.exe'" -ErrorAction SilentlyContinue)) {
    try { $o = Invoke-CimMethod -InputObject $p -MethodName GetOwner -ErrorAction Stop; if ($o.User -eq $TenCon) { return [int]$p.SessionId } } catch { }
  }
  $null
}

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
function Chup($ten) {
  try {
    $b = [System.Windows.Forms.SystemInformation]::VirtualScreen
    $bmp = New-Object System.Drawing.Bitmap $b.Width, $b.Height
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.CopyFromScreen($b.Location, [System.Drawing.Point]::Empty, $b.Size)
    $f = Join-Path $ThuMucAnh ("{0:HHmmss}-{1}.png" -f (Get-Date), $ten)
    $bmp.Save($f, [System.Drawing.Imaging.ImageFormat]::Png); $g.Dispose(); $bmp.Dispose()
    Log "ảnh: $f"
  } catch { Log "chụp màn hình lỗi: $($_.Exception.Message)" }
}
# đưa cửa sổ Remote Desktop lên trước trong phiên runner — phím / chuột sau đó đi vào phiên của bé
function MoCuaSoRdp {
  $p = Get-Process mstsc -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne [IntPtr]::Zero } | Select-Object -First 1
  if (-not $p) { return $false }
  [void][NT.W32]::ShowWindow($p.MainWindowHandle, 3)
  [void][NT.W32]::SetForegroundWindow($p.MainWindowHandle)
  try { [void](New-Object -ComObject WScript.Shell).AppActivate($p.Id) } catch { }
  Start-Sleep -Milliseconds 700
  $true
}
# Chạy một biểu thức trong tab của Edge phiên bé (cổng DevTools của lượt chạy này). Lỗi / không có tab ⇒ $null
function ChayTrongTab($tab, [string]$js) {
  $ws = New-Object System.Net.WebSockets.ClientWebSocket
  $han = New-Object System.Threading.CancellationTokenSource 15000
  try {
    $ws.ConnectAsync([Uri]$tab.webSocketDebuggerUrl, $han.Token).GetAwaiter().GetResult() | Out-Null
    $gui = [Text.Encoding]::UTF8.GetBytes((ConvertTo-Json @{ id = 1; method = 'Runtime.evaluate'; params = @{ expression = $js; returnByValue = $true } } -Compress -Depth 5))
    $ws.SendAsync((New-Object 'ArraySegment[byte]' (,$gui)), [System.Net.WebSockets.WebSocketMessageType]::Text, $true, $han.Token).GetAwaiter().GetResult() | Out-Null
    $dem = New-Object byte[] 65536; $nhan = New-Object System.IO.MemoryStream
    do {
      $r = $ws.ReceiveAsync((New-Object 'ArraySegment[byte]' (,$dem)), $han.Token).GetAwaiter().GetResult()
      $nhan.Write($dem, 0, $r.Count)
    } until ($r.EndOfMessage)
    return ([Text.Encoding]::UTF8.GetString($nhan.ToArray()) | ConvertFrom-Json).result.result.value
  } catch { Log "ChayTrongTab: $($_.Exception.Message)"; return $null } finally { $ws.Dispose(); $han.Dispose() }
}
function BamPhim([byte]$vk) { [NT.W32]::keybd_event($vk, 0, 0, [IntPtr]::Zero); Start-Sleep -Milliseconds 60; [NT.W32]::keybd_event($vk, 0, 2, [IntPtr]::Zero) }
function BamChuot($x, $y) { [void][NT.W32]::SetCursorPos($x, $y); Start-Sleep -Milliseconds 100; [NT.W32]::mouse_event(2, 0, 0, 0, [IntPtr]::Zero); Start-Sleep -Milliseconds 60; [NT.W32]::mouse_event(4, 0, 0, 0, [IntPtr]::Zero) }
function TabEdge { try { @((Invoke-WebRequest -UseBasicParsing "http://127.0.0.1:$CONG_EDGE/json/list" -TimeoutSec 5).Content | ConvertFrom-Json) | Where-Object { $_.type -eq 'page' } } catch { @() } }

# ------------------------------------------------------------------ chạy chính (tổng kết ghi trong finally)
try {
  Log "Máy $env:COMPUTERNAME · $((Get-CimInstance Win32_OperatingSystem).Caption) · phiên harness $((Get-Process -Id $PID).SessionId) · console $([NT.W32]::WTSGetActiveConsoleSessionId()) · lượt $NhanLuot"
  $ftCu = BanTep $SetupCu; $ftMoi = BanTep $SetupMoi
  Log "bộ cài cũ: $SetupCu (ProductVersion $ftCu) · bộ cài mới: $SetupMoi (ProductVersion $ftMoi)"

  # ---------------- máy chủ Next (PGlite) + proxy đè ban-moi + https phục vụ bộ cài mới (đồ của e2e: agent-win/e2e/proxy.mjs)
  $env:PGLITE_DIR = Join-Path $(if ($env:RUNNER_TEMP) { $env:RUNNER_TEMP } else { $env:TEMP }) 'aiigrow-pg-nt'
  Remove-Item -Recurse -Force $env:PGLITE_DIR -ErrorAction SilentlyContinue
  $env:NEXT_TELEMETRY_DISABLED = '1'
  $TienTrinh += Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "pnpm dev > `"$ThuMucLog\server.log`" 2>&1" -WorkingDirectory (Join-Path $Goc 'server') -WindowStyle Hidden -PassThru
  if (-not (Cho { (Invoke-WebRequest -UseBasicParsing "$Next/api/suc-khoe" -TimeoutSec 60).StatusCode -eq 200 } 300 5)) { throw "máy chủ Next không lên ở $Next sau 300 giây" }
  $ThuMucTep = Join-Path $ThuMucLog '..\nghiem-thu-tep'
  New-Item -ItemType Directory -Force $ThuMucTep | Out-Null
  $ThuMucTep = (Resolve-Path $ThuMucTep).Path
  $cert = New-SelfSignedCertificate -Subject 'CN=127.0.0.1' -TextExtension @('2.5.29.17={text}IPAddress=127.0.0.1&DNS=localhost') -CertStoreLocation 'Cert:\LocalMachine\My' -NotAfter (Get-Date).AddDays(2)
  $mk = 'nt-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
  $pfx = Join-Path $ThuMucTep 'nt.pfx'
  Export-PfxCertificate -Cert $cert -FilePath $pfx -Password (ConvertTo-SecureString $mk -AsPlainText -Force) | Out-Null
  Export-Certificate -Cert $cert -FilePath (Join-Path $ThuMucTep 'nt.cer') | Out-Null
  Import-Certificate -FilePath (Join-Path $ThuMucTep 'nt.cer') -CertStoreLocation 'Cert:\LocalMachine\Root' | Out-Null
  $Chung.TenTepMoi = "AiiGrow-Setup-$BanMoi.exe"
  Copy-Item $SetupMoi (Join-Path $ThuMucTep $Chung.TenTepMoi) -Force
  $Chung.ShaMoi = (Get-FileHash (Join-Path $ThuMucTep $Chung.TenTepMoi) -Algorithm SHA256).Hash.ToLowerInvariant()
  $env:CONG_PROXY = "$CONG_PROXY"; $env:CONG_NEXT = "$CONG_NEXT"; $env:CONG_TEP = "$CONG_TEP"; $env:PFX = $pfx; $env:PFX_MK = $mk; $env:THU_MUC_TEP = $ThuMucTep
  $TienTrinh += Start-Process -FilePath 'node' -ArgumentList "`"$Goc\agent-win\e2e\proxy.mjs`"" -RedirectStandardOutput "$ThuMucLog\proxy.log" -RedirectStandardError "$ThuMucLog\proxy.err.log" -WindowStyle Hidden -PassThru
  if (-not (Cho { (Invoke-WebRequest -UseBasicParsing "$MayChu/__e2e/manifest" -TimeoutSec 10).StatusCode -eq 200 } 60 2)) { throw 'proxy không lên' }
  foreach ($u in @('/api/m/toi', '/api/device/dong-bo', '/api/agent/ban-moi', '/trang-chan?trang=hamnong.vn')) { try { Invoke-WebRequest -UseBasicParsing "$MayChu$u" -TimeoutSec 180 | Out-Null } catch { } }
  try { Invoke-WebRequest -UseBasicParsing "$MayChu/api/device/ghep-goi" -Method Post -ContentType 'application/json' -Body '{"token":"khong-co","nen":"windows","tenMay":"x"}' -TimeoutSec 180 | Out-Null } catch { }
  Log 'máy chủ + proxy đã lên'

  # ---------------- Ba Mẹ, Con, tài khoản Windows chuẩn của bé, gói cài một chạm
  $sdt = '09' + (Get-Random -Minimum 10000000 -Maximum 99999999)
  $otp = Api POST '/api/m/otp' @{ dinhDanh = $sdt; mucDich = 'dang_ky' }
  $Chung.TokenBaMe = (Api POST '/api/m/dang-ky' @{ dinhDanh = $sdt; ma = $otp.ma; ten = 'Ba NT'; matKhau = 'MatKhau-Nt-' + (Get-Random) }).token
  $Chung.ConId = (Api POST '/api/m/con' @{ ten = 'Con NT'; namSinh = ((Get-Date).Year - 10); pin = '2580' } $Chung.TokenBaMe).id
  $vn = (Get-Date).ToUniversalTime().AddHours(7)   # giờ ngủ ra xa giờ chạy (máy bị khoá «ngủ» thì dịch vụ hoãn thay khay — đỏ giả)
  [void](Api POST "/api/m/con/$($Chung.ConId)/lich" @{ ngu = @{ tu = $vn.AddHours(11).ToString('HH:00'); den = $vn.AddHours(12).ToString('HH:00') } } $Chung.TokenBaMe)
  $mkCon = 'Aa1!' + [guid]::NewGuid().ToString('N').Substring(0, 20)
  if ($env:GITHUB_ACTIONS) { Write-Host "::add-mask::$mkCon" }
  New-LocalUser -Name $TenCon -Password (ConvertTo-SecureString $mkCon -AsPlainText -Force) -FullName 'Con NT' -PasswordNeverExpires | Out-Null
  Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $TenCon -ErrorAction SilentlyContinue
  Add-LocalGroupMember -SID 'S-1-5-32-555' -Member $TenCon -ErrorAction SilentlyContinue   # Remote Desktop Users (đăng nhập vòng lặp)
  $Chung.SidCon = (Get-LocalUser -Name $TenCon).SID.Value
  $goi = Api POST '/api/m/goi-cai' @{ con = $Chung.ConId; nen = 'windows' } $Chung.TokenBaMe
  if ($env:GITHUB_ACTIONS) { Write-Host "::add-mask::$($goi.token)" }
  $enroll = [Convert]::ToBase64String($Utf8.GetBytes('{"server":"' + $MayChu + '","token":"' + $goi.token + '"}')).TrimEnd('=').Replace('+', '-').Replace('/', '_')
  if ($env:GITHUB_ACTIONS) { Write-Host "::add-mask::$enroll" }

  # Edge: không màn chào lần đầu, không chạy nền / tăng tốc khởi động (để lần mở có cổng gỡ lỗi là một phiên Edge mới). Chỉ cờ trình duyệt ở HKLM —
  # KHÔNG đụng URLBlocklist/URLAllowlist của HKLM (khoá danh sách ở HKLM đè hive Con).
  $kEdge = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge'
  New-Item -Path $kEdge -Force | Out-Null
  foreach ($v in @(@('HideFirstRunExperience', 1), @('StartupBoostEnabled', 0), @('BackgroundModeEnabled', 0), @('AutoImportAtFirstRun', 4), @('BrowserSignin', 0), @('SyncDisabled', 1))) { New-ItemProperty -Path $kEdge -Name $v[0] -Value $v[1] -PropertyType DWord -Force | Out-Null }
  New-ItemProperty -Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Policies\System' -Name EnableFirstLogonAnimation -Value 0 -PropertyType DWord -Force | Out-Null

  # ---------------- cài bản phát hành thật
  $ma = ChaySetup $SetupCu @('--silent', "--enroll=$enroll")
  $chay = Cho { DangChay } 90 3
  Dat 'C1' "Cài bản phát hành $BanCu (bộ cài công khai, một chạm, im lặng)" ($ma -eq 0 -and $chay -and (BanDichVu) -eq $BanCu) "mã $ma · dịch vụ $((DichVu).Status) · bản $(BanDichVu)"
  if ((BanDichVu) -ne $BanCu) { throw "dịch vụ không phải bản $BanCu" }
  $may = Cho { $m = @((Api GET '/api/m/tuan-thu' $null $Chung.TokenBaMe).ds | Where-Object { $_.nen -eq 'windows' -and $_.lanCuoi }); if ($m.Count) { $m[0] } } 180 5
  if (-not $may) { throw 'máy không hiện ở app Ba Mẹ sau 180 giây' }
  $Chung.MayId = $may.id

  # «Theo danh sách» (như máy thử của người test): web ngoài danh sách bị «*» chặn; máy chặn thật
  [void](Api POST "/api/m/con/$($Chung.ConId)/che-do" @{ cheDo = 'theo_danh_sach' } $Chung.TokenBaMe)
  [void](Api POST "/api/m/may/$($Chung.MayId)/che-do" @{ cheDo = 'chan' } $Chung.TokenBaMe)

  # Gắn tài khoản Con vào cấu hình (luồng cài có giao diện ghi ChildUser/ChildSid — cài một chạm thì không) + bé đã vào máy (chạm tên + PIN):
  # chưa ai vào máy ⇒ dịch vụ khoá «chọn tên» và NGẮT phiên của bé sau thời gian ân hạn — không dựng được kịch bản.
  $cfg = DocConfig
  [void](Api POST '/api/device/dang-nhap-be' @{ con = $Chung.ConId; pin = '2580' } $cfg.token)
  Stop-Service $Svc -Force
  $json = DocConfigJson
  $json = $json -replace '"childUser":"[^"]*"', ('"childUser":"' + $TenCon + '"') -replace '"childSid":"[^"]*"', ('"childSid":"' + $Chung.SidCon + '"')
  if ($json -notmatch '"childSid"') { $json = $json.Substring(0, $json.LastIndexOf('}')) + ',"childUser":"' + $TenCon + '","childSid":"' + $Chung.SidCon + '"}' }
  $re = [regex]::new('"dangNhap":\{"loai":"[a-z_]*"')
  if (-not $re.IsMatch($json)) { Start-Service $Svc; throw 'config không có khối dangNhap dạng {"loai":...}' }
  $dn = '"dangNhap":{"loai":"con","conId":"' + $Chung.ConId + '","tenCon":"Con NT","tu":"' + (Get-Date).ToUniversalTime().ToString('o') + '"'
  $json = $re.Replace($json, [System.Text.RegularExpressions.MatchEvaluator]{ param($m) $dn }, 1)
  $null = ConvertFrom-Json $json
  GhiConfigJson $json
  Start-Service $Svc
  [void](Cho { DangChay } 30 2)
  DongBoNgay
  $st = Cho { $x = TrangThai; if ($x.nguoiDung -eq 'con' -and -not $x.locked -and $x.cheDo -eq 'chan') { $x } } 120 3
  $hien = $null; try { $hien = TrangThai } catch { }
  if (-not $st) { throw "dịch vụ chưa ở trạng thái «bé đang dùng, không khoá, chặn thật»: nguoiDung $($hien.nguoiDung) locked $($hien.locked) lockReason $($hien.lockReason) cheDo $($hien.cheDo)" }
  Log "dịch vụ: nguoiDung $($st.nguoiDung) · locked $($st.locked) · cheDo $($st.cheDo) · mode $($st.mode)"

  # Máy runner tự bật app lúc đăng nhập (vd «Service Fabric Local Cluster Manager») — máy gia đình không có; trong phiên bé AiiGrow chặn app đó và
  # hiện hộp «Xin thêm app» giành tiền cảnh khỏi Edge ⇒ kết quả #741 lẫn đồ của runner. Gỡ mục tự chạy KHÔNG phải AiiGrow (ghi log mục đã gỡ).
  $goTuChay = @()
  foreach ($k in @('HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run', 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Run')) {
    $it = Get-Item -LiteralPath $k -ErrorAction SilentlyContinue
    if (-not $it) { continue }
    foreach ($n in $it.GetValueNames()) { if ($n -and $n -notlike 'AiiGrow*') { $goTuChay += "$n=$($it.GetValue($n))"; Remove-ItemProperty -LiteralPath $k -Name $n -ErrorAction SilentlyContinue } }
  }
  $khoiDong = Join-Path $env:ProgramData 'Microsoft\Windows\Start Menu\Programs\StartUp'
  Get-ChildItem -LiteralPath $khoiDong -File -ErrorAction SilentlyContinue | Where-Object { $_.Name -ne 'desktop.ini' } | ForEach-Object { $goTuChay += $_.Name; Remove-Item -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue }
  Log ('gỡ mục tự chạy của runner: ' + ($goTuChay -join ' · '))

  # ---------------- phiên đăng nhập thật của bé: Remote Desktop vòng lặp 127.0.0.2 (Windows Server cho 2 phiên quản trị từ xa, không cần giấy phép RDS)
  Log ("qwinsta trước: " + ((& qwinsta 2>&1) -join ' | '))
  $ts = 'HKLM:\SYSTEM\CurrentControlSet\Control\Terminal Server'
  Set-ItemProperty $ts -Name fDenyTSConnections -Value 0
  New-Item -Path 'HKLM:\SOFTWARE\Policies\Microsoft\Windows NT\Terminal Services' -Force | Out-Null
  Set-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows NT\Terminal Services' -Name fPromptForPassword -Value 0 -Type DWord
  # NLA (CredSSP) với thông tin đăng nhập đã lưu: máy không vào domain ⇒ máy chủ xác thực bằng NTLM ⇒ cần cho phép uỷ quyền «saved credentials NTLM-only» tới TERMSRV/*
  $cd = 'HKLM:\SOFTWARE\Policies\Microsoft\Windows\CredentialsDelegation'
  foreach ($k in @('AllowSavedCredentials', 'AllowSavedCredentialsWhenNTLMOnly', 'AllowDefaultCredentials', 'AllowDefCredentialsWhenNTLMOnly')) {
    New-Item -Path "$cd\$k" -Force | Out-Null
    New-ItemProperty -Path "$cd\$k" -Name '1' -Value 'TERMSRV/*' -PropertyType String -Force | Out-Null
    New-ItemProperty -Path $cd -Name $k -Value 1 -PropertyType DWord -Force | Out-Null
  }
  foreach ($k in @('ConcatenateDefaults_AllowSaved', 'ConcatenateDefaults_AllowSavedNTLMOnly', 'ConcatenateDefaults_AllowDefault', 'ConcatenateDefaults_AllowDefNTLMOnly')) { New-ItemProperty -Path $cd -Name $k -Value 1 -PropertyType DWord -Force | Out-Null }
  try { Set-Service TermService -StartupType Manual; Start-Service TermService } catch { Log "TermService: $($_.Exception.Message)" }
  $nghe = Cho { Get-NetTCPConnection -LocalPort 3389 -State Listen -ErrorAction SilentlyContinue } 30 2
  Log "cổng 3389 nghe: $([bool]$nghe)"
  New-Item -Path 'HKCU:\Software\Microsoft\Terminal Server Client' -Force | Out-Null
  Set-ItemProperty 'HKCU:\Software\Microsoft\Terminal Server Client' -Name AuthenticationLevelOverride -Value 0 -Type DWord
  & cmdkey.exe "/generic:TERMSRV/127.0.0.2" "/user:$env:COMPUTERNAME\$TenCon" "/pass:$mkCon" | Out-Null
  $mkRdp = -join ([System.Security.Cryptography.ProtectedData]::Protect([System.Text.Encoding]::Unicode.GetBytes($mkCon), $null, [System.Security.Cryptography.DataProtectionScope]::CurrentUser) | ForEach-Object { $_.ToString('X2') })
  $man = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  # Default.rdp (hồ sơ mặc định của mstsc) thay vì mở tệp .rdp: Windows mới hỏi «tệp .rdp không rõ nhà phát hành» khi mở tệp .rdp chưa ký
  $docs = [Environment]::GetFolderPath('MyDocuments'); New-Item -ItemType Directory -Force $docs | Out-Null
  $rdp = Join-Path $docs 'Default.rdp'
  function KetNoiRdp([int]$credssp, [string]$nhan) {
    Get-Process mstsc -ErrorAction SilentlyContinue | Stop-Process -Force -ErrorAction SilentlyContinue
    if (Test-Path -LiteralPath $rdp) { (Get-Item -LiteralPath $rdp -Force).Attributes = 'Normal' }
    @(
      'full address:s:127.0.0.2', "username:s:$env:COMPUTERNAME\$TenCon", "password 51:b:$mkRdp", 'screen mode id:i:2',
      "desktopwidth:i:$($man.Width)", "desktopheight:i:$($man.Height)", 'session bpp:i:24', 'authentication level:i:0', 'prompt for credentials:i:0',
      "enablecredsspsupport:i:$credssp", 'negotiate security layer:i:1', 'autoreconnection enabled:i:1', 'displayconnectionbar:i:0', 'keyboardhook:i:1',
      'redirectclipboard:i:0', 'audiomode:i:2'
    ) | Set-Content -LiteralPath $rdp -Encoding Unicode
    Log "RDP lượt $nhan (CredSSP $credssp)"
    $script:TienTrinh += Start-Process mstsc.exe -ArgumentList '/v:127.0.0.2', '/f' -PassThru
    # Trước màn đăng nhập có thông báo «Máy được Ba Mẹ quản lý» của AiiGrow (nút OK) ⇒ như bé: bấm Enter qua cửa sổ Remote Desktop
    $ph = $null; $het = (Get-Date).AddSeconds(90); $lanEnter = 0
    while (-not $ph -and (Get-Date) -lt $het) {
      Start-Sleep -Seconds 8
      $ph = PhienCuaCon
      if (-not $ph -and (Get-Process mstsc -ErrorAction SilentlyContinue)) {
        if ($lanEnter -eq 0) { Chup "rdp-$nhan-truoc-ok" }
        if (MoCuaSoRdp) { BamPhim 0x0D; $lanEnter++ }
      }
    }
    if ($lanEnter) { Log "RDP lượt ${nhan}: đã bấm Enter $lanEnter lần (thông báo trước đăng nhập)" }
    if (-not $ph) { Chup "rdp-$nhan"; Log ('mstsc: ' + ((Get-Process mstsc -ErrorAction SilentlyContinue | ForEach-Object { "pid $($_.Id) «$($_.MainWindowTitle)»" }) -join ' · ')) }
    $ph
  }
  $tLogon = Get-Date
  $Chung.PhienCon = KetNoiRdp 1 'nla'
  if (-not $Chung.PhienCon -and (& qwinsta 2>&1 | Out-String) -match '>console') {
    # lượt 2: tắt NLA ở máy chủ (chính sách + WinStation) rồi khởi động lại TermService — phiên runner là console, không bị ngắt
    Set-ItemProperty 'HKLM:\SOFTWARE\Policies\Microsoft\Windows NT\Terminal Services' -Name UserAuthentication -Value 0 -Type DWord
    Set-ItemProperty "$ts\WinStations\RDP-Tcp" -Name UserAuthentication -Value 0
    try { Restart-Service TermService -Force -ErrorAction Stop; $nghe = Cho { Get-NetTCPConnection -LocalPort 3389 -State Listen -ErrorAction SilentlyContinue } 60 2 } catch { Log "Restart TermService: $($_.Exception.Message)" }
    $tLogon = Get-Date
    $Chung.PhienCon = KetNoiRdp 0 'khong-nla'
  }
  if (-not $Chung.PhienCon) { $Chung.PhienCon = Cho { PhienCuaCon } 30 3 }
  Start-Sleep -Seconds 5
  Chup 'sau-dang-nhap'
  Log ("qwinsta sau: " + ((& qwinsta 2>&1) -join ' | '))
  if (-not $Chung.PhienCon) {
    $ev = try { (Get-WinEvent -LogName 'Microsoft-Windows-TerminalServices-RemoteConnectionManager/Operational' -MaxEvents 8 -ErrorAction Stop | ForEach-Object { "$($_.Id): $($_.Message -replace '\s+', ' ')" }) -join ' | ' } catch { '(không đọc được log RCM)' }
    throw "không dựng được phiên đăng nhập của bé qua Remote Desktop vòng lặp (cổng 3389 nghe: $([bool]$nghe); ảnh rdp-*.png) — $ev"
  }
  $khayCon = Cho { @(Khay | Where-Object { $_.Phien -eq $Chung.PhienCon }) | Select-Object -First 1 } 120 3
  Dat 'C2' 'Bé có phiên đăng nhập thật (tài khoản chuẩn aiicon); khay bật từ HKLM Run trong phiên đó' ([bool]$khayCon) ("phiên bé $($Chung.PhienCon) sau {0:N0} giây · khay: {1}" -f ((Get-Date) - $tLogon).TotalSeconds, (MoTaKhay (Khay)))
  if (-not $khayCon) { throw 'khay không chạy trong phiên của bé' }
  $st = Cho { $x = TrangThai; if (-not $x.locked) { $x } } 30 3
  if (-not $st) { throw 'máy còn bị khoá sau khi bé đăng nhập — không kiểm #741/#777 trên màn khoá' }
  Log "sau đăng nhập: locked $($st.locked) · nguoiDung $($st.nguoiDung) · cheDo $($st.cheDo)"

  # ======================================================== #741 — Edge «Theo danh sách» › trang bị chặn
  if ($CoHop) {
    $khoaCon = "Registry::HKEY_USERS\$($Chung.SidCon)\SOFTWARE\Policies\Microsoft\Edge\URLBlocklist"
    $sao = Cho { $k = Get-Item -LiteralPath $khoaCon -ErrorAction SilentlyContinue; if ($k) { @($k.GetValueNames() | Where-Object { [string]$k.GetValue($_) -eq '*' }).Count -gt 0 } } 120 5
    $EdgeExe = Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'
    if (-not (Test-Path $EdgeExe)) { $EdgeExe = Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe' }
    $ud = 'C:\Users\Public\nt-edge'
    New-Item -ItemType Directory -Force $ud | Out-Null
    & icacls.exe $ud /grant '*S-1-5-32-545:(OI)(CI)M' | Out-Null
    # mở Edge TRONG phiên của bé (tác vụ «chỉ khi người dùng đã đăng nhập» chạy ở phiên tương tác của tài khoản đó)
    $tac = New-ScheduledTaskAction -Execute $EdgeExe -Argument "--remote-debugging-port=$CONG_EDGE --user-data-dir=$ud --no-first-run --no-default-browser-check --start-maximized https://$TrangChan/"
    $chu = New-ScheduledTaskPrincipal -UserId "$env:COMPUTERNAME\$TenCon" -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName 'NghiemThuEdge' -Action $tac -Principal $chu -Force | Out-Null
    $tMo = Get-Date
    Start-ScheduledTask -TaskName 'NghiemThuEdge'
    $tab0 = Cho { $t = @(TabEdge | Where-Object { $_.url -match 'tiktok' -or $_.title -match 'tiktok' }); if ($t.Count) { $t[0] } } 60 1
    $edgePhien = @(TienTrinh "Name='msedge.exe'" | ForEach-Object { $_.Phien } | Sort-Object -Unique) -join ','
    Start-Sleep -Seconds 2
    Chup 'edge-mo'
    $tabTruoc = TabEdge
    Log ("Edge (phiên $edgePhien) tab: " + ((@($tabTruoc) | ForEach-Object { "«$($_.title)» $($_.url)" }) -join ' · '))
    $tienDe = $sao -and $tab0
    if (-not $tienDe) {
      Bo '741.0' 'Tiền đề: hive Con có URLBlocklist «*», Edge của bé mở trang bị chặn' ("URLBlocklist «*» trong hive Con: $([bool]$sao) · Edge phiên $edgePhien · tab: " + ((@($tabTruoc) | ForEach-Object { "«$($_.title)» $($_.url)" }) -join ' · '))
    } else {
      Ghi '741.0' 'Tiền đề: hive Con có URLBlocklist «*», Edge của bé mở trang bị chặn' 'ĐẠT' ("Edge trong phiên $edgePhien (phiên bé $($Chung.PhienCon)); tab đầu: «$($tab0.title)» $($tab0.url)")
      # Dịch vụ nhận ra trang chặn từ tiêu đề cửa sổ tiền cảnh khay báo. Edge do tác vụ mở có thể chưa lên tiền cảnh ⇒ bấm vào giữa màn (qua cửa sổ RDP).
      $mauLog = '#741 Trang bị chặn đang mở.*tiktok'
      $thay = Cho { (DongLogDichVu $mauLog $tMo).Count -gt 0 } 25 1
      if (-not $thay -and (MoCuaSoRdp)) { Log '741: chưa thấy log — bấm giữa màn để Edge lên tiền cảnh'; BamChuot ([int]($man.Width / 2)) ([int]($man.Height / 2)); $thay = Cho { (DongLogDichVu $mauLog $tMo).Count -gt 0 } 40 1 }
      # chỉ để chẩn đoán: dòng log này không phải tiêu chí (tiêu chí là 741.2) — không thấy thì ghi chú, không tính ĐỎ
      Log ("741 log dịch vụ «Trang bị chặn đang mở»: $([bool]$thay) · " + ((@(DongLogDichVu '#741' $tMo) | Select-Object -Last 2) -join ' | '))
      $tabVi = Cho { $t = @(TabEdge | Where-Object { $_.url -match '/trang-chan\?trang=' }); if ($t.Count) { $t[0] } } 60 1
      Start-Sleep -Seconds 3
      Chup 'sau-chuyen-tab'
      $tabSau = TabEdge
      $dungTrang = $tabVi -and $tabVi.url -match 'tiktok' -and $tabVi.url.StartsWith("$MayChu/trang-chan")
      Dat '741.2' "Tab bị chặn chuyển sang trang chặn tiếng Việt $MayChu/trang-chan?trang=<tên trang>" $dungTrang ("tab: " + ((@($tabSau) | ForEach-Object { "«$($_.title)» $($_.url)" }) -join ' · '))
      $u = if ($tabVi) { $tabVi.url } else { "$MayChu/trang-chan?trang=$TrangChan" }
      $tc = $null; try { $tc = Invoke-WebRequest -UseBasicParsing $u -TimeoutSec 120 } catch { }
      $html = if ($tc) { $Utf8.GetString($tc.RawContentStream.ToArray()) } else { '' }
      Dat '741.3' 'Trang chặn tiếng Việt của máy chủ trả 200, có «… chưa được mở» + tên trang' ($tc -and $tc.StatusCode -eq 200 -and $html -match 'chưa được mở' -and $html -match 'tiktok') ("GET $u → $(if ($tc) { $tc.StatusCode } else { 'lỗi' }) · $(([regex]::Match($html, '<title>[^<]*</title>')).Value)")
      if (-not $dungTrang) { Log '741.2 ĐỎ ⇒ vẫn thử nút «Xin Ba Mẹ mở» trên hộp (nếu hộp có hiện)' }
      # «Xin Ba Mẹ mở»: hộp chặn hiện trên cùng, nút đầu tiên giữ tiêu điểm ⇒ Enter (qua cửa sổ RDP) = bấm nút. Đếm lời xin mo_web trước / sau.
      $dsYcTiktok = { @((Api GET '/api/m/cho-duyet' $null $Chung.TokenBaMe).yeuCau | Where-Object { $_.loai -eq 'mo_web' -and [string]$_.gia_tri -match 'tiktok' }) }
      $idTruoc = @(& $dsYcTiktok | ForEach-Object { $_.id })
      $ycTruoc = $idTruoc.Count
      $tBam = Get-Date
      $daBam = $false
      if (MoCuaSoRdp) { BamPhim 0x0D; $daBam = $true }
      $yc = Cho { @(& $dsYcTiktok | Where-Object { $idTruoc -notcontains $_.id }) | Select-Object -First 1 } 40 2   # chỉ lời xin MỚI sau phím Enter
      Start-Sleep -Seconds 2
      Chup 'sau-enter'
      if ($yc) { Ghi '741.4' 'Bấm «Xin Ba Mẹ mở» trên hộp ⇒ lời xin mo_web tới máy chủ (Ba Mẹ › Yêu cầu)' 'ĐẠT' ("lời xin $($yc.id) loai $($yc.loai) gia_tri $($yc.gia_tri) · trước có $ycTruoc lời xin mo_web") }
      elseif (-not $daBam) { Bo '741.4' 'Bấm «Xin Ba Mẹ mở» ⇒ lời xin mo_web tới máy chủ' 'không đưa được cửa sổ Remote Desktop lên trước để gửi phím vào phiên của bé' }
      else { Bo '741.4' 'Bấm «Xin Ba Mẹ mở» ⇒ lời xin mo_web tới máy chủ' ("40 giây sau phím Enter (gửi qua cửa sổ Remote Desktop) Ba Mẹ chưa có lời xin mo_web tiktok — runner không xác nhận được phím có tới đúng nút trên hộp; xem ảnh *-sau-enter.png (hộp chuyển «Đã gửi» = nút chạy). Dòng log: " + ((@(DongLogDichVu 'mo_web|xin' $tBam) | Select-Object -Last 2) -join ' | ')) }
      $Chung.HopDangMo = if ($yc) { 'hộp chặn web «Đã gửi, chờ Ba Mẹ» (sau khi bấm Xin Ba Mẹ mở)' } else { 'hộp chặn web (nếu khay bản này hiện) — không xác nhận được trạng thái' }
    }
  }

  # ======================================================== #777 — tự cập nhật ⇒ khay trong phiên bé chạy lại bằng bản mới
  $cuTruoc = @(Khay | Where-Object { $_.Phien -eq $Chung.PhienCon })
  Log ("khay trước cập nhật: " + (MoTaKhay $cuTruoc))
  Chup 'truoc-cap-nhat'
  $idCu = @($cuTruoc | ForEach-Object { $_.Id })
  $m = @{ version = $BanMoi; url = "https://127.0.0.1:$CONG_TEP/$($Chung.TenTepMoi)"; sha256 = $Chung.ShaMoi }
  [void](Invoke-WebRequest -UseBasicParsing "$MayChu/__e2e/manifest" -Method Post -ContentType 'application/json' -Body (ConvertTo-Json $m -Compress))
  $tCapNhat = Get-Date
  Restart-Service $Svc -Force   # UpdateWorker hỏi ban-moi 2 phút sau khi dịch vụ chạy
  # chụp lại khay CŨ sau khi dịch vụ cũ khởi động lại xong (khởi động lại dịch vụ không được tính là «khay cũ thoát»)
  [void](Cho { DangChay } 30 2); Start-Sleep -Seconds 10
  $cuTruoc = @(Khay | Where-Object { $_.Phien -eq $Chung.PhienCon -and $_.Ban -eq $BanCu })
  $idCu = @($cuTruoc | ForEach-Object { $_.Id })
  Log ("khay cũ (sau khởi động lại dịch vụ cũ): " + (MoTaKhay $cuTruoc))
  # đo theo giây: lúc dịch vụ bản mới chạy, lúc khay bản mới (đúng tệp AiiGrow.Tray.exe, ProductVersion mới) có trong phiên bé, lúc khay cũ thoát
  $svcMoiLuc = $null; $khayMoi = $null; $cuThoatLuc = $null; $han = $tCapNhat.AddMinutes(9)
  while ((Get-Date) -lt $han) {
    $bayGio = Get-Date   # mốc TRƯỚC các truy vấn CIM (một lượt có thể mất vài giây) — không đẩy «khay cũ thoát» muộn hơn thật
    if (-not $svcMoiLuc) {
      $sv = TienTrinhDichVu
      if ($sv -and $sv.Ban -eq $BanMoi) { $svcMoiLuc = $sv.Luc; $han = $svcMoiLuc.AddMinutes(3); Log ("dịch vụ $BanMoi chạy lúc {0:HH:mm:ss} ({1:N0} giây sau khi đặt manifest)" -f $svcMoiLuc, ($svcMoiLuc - $tCapNhat).TotalSeconds) }
    }
    $ds = @(Khay | Where-Object { $_.Phien -eq $Chung.PhienCon })
    if (-not $cuThoatLuc -and $idCu.Count -and -not @($ds | Where-Object { $idCu -contains $_.Id }).Count) { $cuThoatLuc = $bayGio; Log "khay cũ đã thoát ($('{0:HH:mm:ss}' -f $cuThoatLuc))" }
    if (-not $khayMoi) { $khayMoi = @($ds | Where-Object { $idCu -notcontains $_.Id -and $_.Ban -eq $BanMoi -and (Split-Path -Leaf ([string]$_.Duong)) -ieq 'AiiGrow.Tray.exe' }) | Select-Object -First 1; if ($khayMoi) { Log "khay mới: $(MoTaKhay $khayMoi)" } }
    if ($svcMoiLuc -and $khayMoi -and $cuThoatLuc) { break }
    Start-Sleep -Seconds 1
  }
  Chup 'sau-cap-nhat'
  $conLai = @(Khay | Where-Object { $_.Phien -eq $Chung.PhienCon })
  $mf = (Invoke-WebRequest -UseBasicParsing "$MayChu/__e2e/manifest").Content | ConvertFrom-Json
  Dat '777.0' "Dịch vụ tự cập nhật $BanCu → $BanMoi (ban-moi → tải https → kiểm sha256 → bộ cập nhật)" ([bool]$svcMoiLuc) ("bản dịch vụ $(BanDichVu) · agent hỏi ban-moi $($mf.soLanHoiManifest) lần · " + $(if ($svcMoiLuc) { '{0:N0} giây sau khi đặt manifest' -f ($svcMoiLuc - $tCapNhat).TotalSeconds } else { 'không lên bản mới trong 9 phút' }))
  if ($svcMoiLuc) {
    $giayMoi = if ($khayMoi) { ($khayMoi.Luc - $svcMoiLuc).TotalSeconds } else { $null }
    $giayCu = if ($cuThoatLuc) { ($cuThoatLuc - $svcMoiLuc).TotalSeconds } else { $null }
    $conCu = @($conLai | Where-Object { $idCu -contains $_.Id -or (Split-Path -Leaf ([string]$_.Duong)) -match '\.cu-' })
    $dat = $khayMoi -and $cuThoatLuc -and $conCu.Count -eq 0 -and $giayMoi -le 30 -and $giayCu -le 30
    $ct = "khay mới {0} · khay mới bật {1} giây · khay cũ thoát {2} giây (tính từ lúc dịch vụ $BanMoi chạy) · khay trong phiên bé lúc kết thúc đo: {3} · hộp lúc cập nhật: {4} · log: {5}" -f `
      $(if ($khayMoi) { "pid $($khayMoi.Id) bản $($khayMoi.Ban)" } else { 'KHÔNG CÓ' }), $(if ($null -ne $giayMoi) { '{0:N1}' -f $giayMoi } else { '>' + [int]($han - $svcMoiLuc).TotalSeconds }),
      $(if ($null -ne $giayCu) { '{0:N1}' -f $giayCu } else { 'chưa thoát' }), (MoTaKhay $conLai), $(if ($Chung.HopDangMo) { $Chung.HopDangMo } else { 'không mở hộp' }),
      ((@(DongLogDichVu '#777|khay' $tCapNhat) | Select-Object -Last 2) -join ' | ')
    Dat '777.1' "Sau tự cập nhật, khay trong phiên bé chạy bằng bản $BanMoi ≤30 giây kể từ lúc dịch vụ mới chạy, khay cũ đã thoát" $dat $ct
  } else {
    Bo '777.1' 'Khay bản mới ≤30 giây sau cập nhật' 'dịch vụ không lên bản mới (xem 777.0) — không đo được khay'
  }
  # ======================================================== #1487 — khay bản MỚI: con xin ngay trên trang chặn, không cần hộp nổi (bản cũ ở #741 vẫn dùng trang chữ + hộp)
  if ($CoHop) {
    if (-not $khayMoi) { Bo '1487.1' 'Trang chặn mở kèm vé' 'không có khay bản mới (xem 777.1)' }
    else {
      $jsMan = "(document.querySelector('.xin-trang') || { dataset: {} }).dataset.man || ''"
      $tabXin = { @(TabEdge | Where-Object { $_.url -match '/trang-chan\?trang=' }) | Select-Object -First 1 }
      $manXin = { $t = & $tabXin; if ($t) { ChayTrongTab $t $jsMan } }
      $dangXin = { $x = & $manXin; if ($x -in @('chua_xin', 'dang_cho')) { $x } }
      $thayMan = Cho $dangXin 60 2
      if (-not $thayMan -and (MoCuaSoRdp)) { Log '1487: bấm giữa màn để Edge lên tiền cảnh'; BamChuot ([int]($man.Width / 2)) ([int]($man.Height / 2)); $thayMan = Cho $dangXin 90 2 }
      Chup 'trang-xin'
      $tXin = $tCapNhat
      $diaChi = (@(TabEdge) | ForEach-Object { $_.url -replace '#ve=.*', '#ve=…' }) -join ' · '
      Dat '1487.1' 'Khay bản mới mở trang chặn kèm vé: con xin ngay trên trang, vé không nằm lại trên thanh địa chỉ' ($thayMan -and $diaChi -notmatch '#ve=') "màn: $thayMan · tab: $diaChi"
      if ($thayMan) {
        $bamNut = { param($chu) [bool](ChayTrongTab (& $tabXin) "(() => { const n = [...document.querySelectorAll('.xin-trang button')].find((b) => b.textContent.startsWith('$chu')); if (!n) return false; n.click(); return true; })()") }
        if ($thayMan -eq 'chua_xin') { Log ("bấm nút xin trên trang: " + (& $bamNut 'Xin Ba')) }
        $dsYc = { @((Api GET '/api/m/cho-duyet' $null $Chung.TokenBaMe).yeuCau | Where-Object { [string]$_.gia_tri -match 'tiktok' }) }
        $cho = Cho { if ((& $manXin) -eq 'dang_cho') { 'dang_cho' } } 30 2
        $ycs = @(& $dsYc)
        Dat '1487.2' 'Trang ở màn chờ, Ba Mẹ có đúng một lời xin' ($cho -and $ycs.Count -eq 1) "màn: $(& $manXin) · $($ycs.Count) lời xin"
        Chup 'trang-cho'
        # con đang xem trang ⇒ khay nhận ra trang có vé và dịch vụ báo máy chủ trang còn chặn. Có dòng này rồi mới cho Ba Mẹ đồng ý
        $baoMay = Cho { @(Select-String -LiteralPath "$ThuMucLog\proxy.log" -Pattern '/api/device/trang-chan/may' -ErrorAction SilentlyContinue).Count -gt 0 } 40 2
        Dat '1487.2b' 'Khay nhận ra trang có vé ⇒ máy báo máy chủ trang còn chặn' $baoMay ('dòng gọi trang-chan/may: ' + @(Select-String -LiteralPath "$ThuMucLog\proxy.log" -Pattern 'trang-chan/may' -ErrorAction SilentlyContinue).Count)
        # ca 1 của #1487: trang có vé thì không có hộp nổi. Khay ghi kèm mỗi lượt báo «lúc thấy trang có hộp nổi không» (đếm cửa sổ thật, trước khi tự đóng).
        # Chờ 15 giây (quá hạn 10 giây khay chờ trang) rồi mọi dòng từ đó, kể cả dòng cuối trước đó, phải là «không»
        $mauHop = '#1487 Trang chặn có vé.*hộp nổi trên trang: '
        Start-Sleep -Seconds 15
        $daCo = @(DongLogDichVu $mauHop $tXin -CaLogs).Count
        Start-Sleep -Seconds 20
        $dongHop = @(DongLogDichVu $mauHop $tXin -CaLogs | Select-Object -Skip ([Math]::Max(0, $daCo - 1)))
        $coHopNoi = @($dongHop | Where-Object { $_ -notmatch 'hộp nổi trên trang: không' }).Count
        Dat '1487.2c' 'Trang còn vé ⇒ không có hộp nổi nào trên trang' ($dongHop.Count -gt 0 -and $coHopNoi -eq 0 -and (& $manXin) -eq 'dang_cho') ("$($dongHop.Count) dòng, có hộp: $coHopNoi · trang giữ tiêu điểm: $(ChayTrongTab (& $tabXin) 'document.hasFocus()') · " + ($dongHop | Select-Object -Last 1))
        Chup 'trang-khong-hop'
        if ($ycs.Count) {
          [void](Api POST "/api/m/yeu-cau/$($ycs[0].id)/dong-y" @{ nhom = 'khong_tinh_phut'; xacNhanTuoi = $true } $Chung.TokenBaMe)
          $duoc = Cho { if ((& $manXin) -eq 'dong_y') { 'dong_y' } } 180 2
          Chup 'trang-duoc-mo'
          $bam = $duoc -and (& $bamNut 'Vào')
          $vao = if ($bam) { Cho { @(TabEdge | Where-Object { $_.url -match '^https://(www\.)?tiktok\.com' }) | Select-Object -First 1 } 30 1 }
          Dat '1487.3' 'Ba Mẹ đồng ý ⇒ nút «Vào» chỉ hiện khi máy đã nhận luật mới, bấm là vào được' ([bool]$vao) ("màn: $duoc · bấm Vào: $bam · tab: " + ((@(TabEdge) | ForEach-Object { "«$($_.title)» $($_.url)" }) -join ' · ') + ' · log: ' + ((@(DongLogDichVu '#1487' $tXin -CaLogs) | Select-Object -Last 4) -join ' | '))
          Chup 'da-vao-trang'
          DongLogDichVu '#1487|pipe lỗi|đọc lại chính sách|chính sách web' $tXin -CaLogs | Select-Object -Last 25 | ForEach-Object { Log "nhật ký dịch vụ: $_" }
        }
      }
    }
  }
} catch {
  Ghi 'LỖI' 'Kịch bản dừng giữa chừng (tiền đề không dựng được / lỗi harness)' 'BỎ' ($_.Exception.Message + ' (dòng ' + $_.InvocationInfo.ScriptLineNumber + ')')
} finally {
  try { Chup 'cuoi' } catch { }
  try { ChepLog 'cuoi' } catch { }
  try { Unregister-ScheduledTask -TaskName 'NghiemThuEdge' -Confirm:$false -ErrorAction SilentlyContinue } catch { }
  foreach ($p in $TienTrinh) { try { if ($p -and -not $p.HasExited) { & taskkill.exe /PID $p.Id /T /F 2>&1 | Out-Null } } catch { } }
  $dem = @{ 'ĐẠT' = 0; 'ĐỎ' = 0; 'BỎ' = 0 }
  foreach ($k in $KQ) { $dem[$k.KetQua]++ }
  $md = New-Object System.Text.StringBuilder
  [void]$md.AppendLine("## Nghiệm thu Windows #777 #741 — ${NhanLuot}: $($dem['ĐẠT']) ĐẠT · $($dem['ĐỎ']) ĐỎ · $($dem['BỎ']) BỎ")
  [void]$md.AppendLine('')
  [void]$md.AppendLine("Bản phát hành thật $BanCu (bộ cài công khai) → tự cập nhật lên $BanMoi build từ mã nguồn ($env:GITHUB_SHA) · máy $env:COMPUTERNAME · $((Get-CimInstance Win32_OperatingSystem).Caption)")
  [void]$md.AppendLine('')
  [void]$md.AppendLine('| Mã | Tiêu chí | Kết quả | Chi tiết |')
  [void]$md.AppendLine('|---|---|---|---|')
  foreach ($k in $KQ) {
    $icon = if ($k.KetQua -eq 'ĐẠT') { '✅ ĐẠT' } elseif ($k.KetQua -eq 'ĐỎ') { '❌ ĐỎ' } else { '⏭️ BỎ' }
    $ct = ($k.ChiTiet -replace '\|', '\|' -replace "`r?`n", ' ')
    if ($ct.Length -gt 600) { $ct = $ct.Substring(0, 600) + '…' }
    [void]$md.AppendLine("| $($k.Ma) | $($k.Ten) | $icon | $ct |")
  }
  $txt = $md.ToString()
  [System.IO.File]::WriteAllText((Join-Path $ThuMucLog 'ket-qua.md'), $txt, $Utf8)
  if ($env:GITHUB_STEP_SUMMARY) { [System.IO.File]::AppendAllText($env:GITHUB_STEP_SUMMARY, $txt, $Utf8) }
  Write-Host ''
  Write-Host $txt
}
# (#1487 chạy sau khi máy lên bản mới, có ĐỎ thì job đỏ như các mục khác)
# ĐỎ (lỗi sản phẩm) hoặc kịch bản dừng giữa chừng (tiền đề không dựng được) ⇒ job đỏ: không để job xanh khi #777 / #741 chưa được kiểm
$loiHarness = @($KQ | Where-Object { $_.Ma -eq 'LỖI' }).Count
$doThat = @($KQ | Where-Object { $_.KetQua -eq 'ĐỎ' -and -not ($DoiChung -and $_.Ma -like '741*') }).Count
# lượt «có hộp» của bản có sửa #741: #741 chưa kiểm được (BỎ) hoặc thiếu dòng nào ⇒ không cho job xanh
if ($CoHop -and -not $DoiChung) { foreach ($ma in @('741.0', '741.2', '741.4')) { if (-not @($KQ | Where-Object { $_.Ma -eq $ma -and $_.KetQua -eq 'ĐẠT' }).Count) { $doThat++ } } }
if (-not @($KQ | Where-Object { $_.Ma -eq '777.1' -and $_.KetQua -eq 'ĐẠT' }).Count) { $doThat++ }
if ($doThat -gt 0 -or $loiHarness -gt 0) { exit 1 } else { exit 0 }
