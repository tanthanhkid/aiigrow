# E2E agent Windows AiiGrow trên máy Windows thật (GitHub Actions windows-latest, quyền admin).
# KHÔNG phải mã sản phẩm: chỉ điều khiển bộ cài / dịch vụ / API như Ba Mẹ và quản trị viên sẽ làm, rồi kiểm kết quả.
# Chạy bằng Windows PowerShell 5.1 (AppLocker, DPAPI có sẵn). Tệp lưu UTF-8 có BOM để 5.1 đọc đúng tiếng Việt.
# Mỗi kiểm tra in PASS / FAIL / BỎ; cuối cùng ghi bảng vào $env:GITHUB_STEP_SUMMARY và e2e-logs\ket-qua.md. Có FAIL ⇒ exit 1.
# Xem agent-win/e2e/README.md (giới hạn của runner, vì sao một số kiểm tra BỎ).
param(
  [Parameter(Mandatory = $true)][string]$SetupGoc,     # bộ cài bản đang phát (Directory.Build.props)
  [Parameter(Mandatory = $true)][string]$SetupMoi1,    # bộ cài bản cao hơn — cập nhật đè bằng tay
  [Parameter(Mandatory = $true)][string]$SetupMoi2,    # bộ cài bản cao hơn nữa — giả lỗi + tự cập nhật qua ban-moi
  [Parameter(Mandatory = $true)][string]$BanGoc,
  [string]$BanMoi1 = '9.9.8',
  [string]$BanMoi2 = '9.9.9',
  [string]$Goc = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path,
  [string]$ThuMucLog = (Join-Path (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path 'e2e-logs'),
  [ValidateSet('', 'chinh', 'app-la', 'bo-cai')][string]$Phan = '',   # CI chia ba máy chạy song song; để trống = chạy hết trên một máy
  [switch]$KhongChayServer
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$Utf8 = New-Object System.Text.UTF8Encoding $false
[Console]::OutputEncoding = $Utf8
New-Item -ItemType Directory -Force $ThuMucLog | Out-Null
$ThuMucLog = (Resolve-Path $ThuMucLog).Path

$CONG_NEXT = 3310; $CONG_PROXY = 3311; $CONG_TEP = 3443
$Next = "http://127.0.0.1:$CONG_NEXT"
$MayChu = "http://127.0.0.1:$CONG_PROXY"   # agent nói chuyện qua proxy (đè manifest ban-moi)
$Svc = 'AiiGrowService'
$DataDir = Join-Path $env:ProgramData 'AiiGrow'
$InstallDir = Join-Path $env:ProgramFiles 'AiiGrow'
$TenCon = 'aiicon'
$TenMienChan = 'chan-thu-e2e.vn'   # 15/11 (#262): không còn «Chặn» — tên miền này Ba Mẹ THÊM vào danh sách «Không tính phút» (danh sách trắng)
$WebCam = 'pornhub.com'   # một tên miền ngoài danh sách (lưới web cấm cứng đã bỏ theo #258)
$WebQuanTri = 'quan-tri-gia.example.com'
$KQ = New-Object System.Collections.ArrayList
$TienTrinh = @()
$Chung = @{}   # trạng thái chung giữa các kịch bản
# Kịch bản nào chạy ở phần nào (mỗi phần là một máy mới, tự cài lại từ đầu bằng KB1–KB3). Thêm kịch bản mới thì PHẢI xếp vào đây, không thì báo FAIL.
$ChayMoiPhan = @('KB1', 'KB2', 'KB3')
$CacPhan = @{
  'chinh'  = @('KB10', 'KB4', 'KB11', 'KB5', 'KB6', 'KB7a', 'KB8', 'KB7b', 'KB9')
  'app-la' = @('CB', 'KB12', 'KB14')
  'bo-cai' = @('CB', 'KB13')
}
$DaGap = New-Object System.Collections.ArrayList

# ------------------------------------------------------------------ tiện ích
function Log($m) { Write-Host ("[{0:HH:mm:ss}] {1}" -f (Get-Date), $m) }
function Ghi($ma, $ten, $ketQua, $chiTiet) {
  [void]$KQ.Add([pscustomobject]@{ Ma = $ma; Ten = $ten; KetQua = $ketQua; ChiTiet = [string]$chiTiet })
  $mau = 'Yellow'; if ($ketQua -eq 'PASS') { $mau = 'Green' } elseif ($ketQua -eq 'FAIL') { $mau = 'Red' }
  Write-Host ("{0,-4} {1} {2} — {3}" -f $ketQua, $ma, $ten, $chiTiet) -ForegroundColor $mau
  if ($ketQua -eq 'FAIL' -and $env:GITHUB_ACTIONS) { Write-Host ("::error title=E2E {0}::{1} — {2}" -f $ma, $ten, ($chiTiet -replace "`r?`n", ' ')) }
}
function Dat($ma, $ten, $dk, $chiTiet) { if ([bool]$dk) { Ghi $ma $ten 'PASS' $chiTiet } else { Ghi $ma $ten 'FAIL' $chiTiet } }
function Bo($ma, $ten, $lyDo) { Ghi $ma $ten 'BỎ' $lyDo }

function Cho([scriptblock]$dk, [int]$giay = 180, [int]$buoc = 5) {
  $het = (Get-Date).AddSeconds($giay)
  while ((Get-Date) -lt $het) {
    try { $r = & $dk; if ($r) { return $r } } catch { }
    Start-Sleep -Seconds $buoc
  }
  try { return (& $dk) } catch { return $null }
}

function KichBan($ma, $ten, [scriptblock]$sb) {
  [void]$DaGap.Add($ma)
  if ($ma -notin $ChayMoiPhan) {
    if (-not @($CacPhan.Values | Where-Object { $_ -contains $ma }).Count) { Ghi $ma $ten 'FAIL' 'kịch bản chưa xếp vào phần nào ($CacPhan) ⇒ CI sẽ bỏ sót'; return }
    if ($Phan -and $CacPhan[$Phan] -notcontains $ma) { Log "$ma · thuộc phần khác, không chạy ở «$Phan»"; return }
  }
  Log "===== $ma · $ten ====="
  try { & $sb }
  catch { Ghi $ma $ten 'FAIL' ("harness gặp ngoại lệ: " + $_.Exception.Message + " (" + $_.InvocationInfo.ScriptLineNumber + ")") }
}

function Bam($s) {
  $h = [System.Security.Cryptography.SHA256]::Create().ComputeHash($Utf8.GetBytes([string]$s))
  -join ($h | ForEach-Object { $_.ToString('x2') })
}

function Api($method, $path, $body = $null, $token = $null, $base = $Next) {
  $h = @{}
  if ($token) { $h['Authorization'] = "Bearer $token" }
  $p = @{ Method = $method; Uri = "$base$path"; Headers = $h; UseBasicParsing = $true; TimeoutSec = 180 }
  if ($null -ne $body) { $p['ContentType'] = 'application/json; charset=utf-8'; $p['Body'] = $Utf8.GetBytes((ConvertTo-Json $body -Depth 10 -Compress)) }
  try { $r = Invoke-WebRequest @p }
  catch {
    $resp = $_.Exception.Response; $txt = ''; $ma = 0
    if ($resp) {
      $ma = [int]$resp.StatusCode
      try { $sr = New-Object System.IO.StreamReader($resp.GetResponseStream(), $Utf8); $txt = $sr.ReadToEnd() } catch { }
    }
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
function DocConfigJson {
  $b = [System.IO.File]::ReadAllBytes($TepConfig)
  $Utf8.GetString([System.Security.Cryptography.ProtectedData]::Unprotect($b, $Entropy, [System.Security.Cryptography.DataProtectionScope]::LocalMachine))
}
function DocConfig { ConvertFrom-Json (DocConfigJson) }
# lỗi giữa lúc dừng dịch vụ để sửa cấu hình ⇒ bật lại, không để kịch bản sau chạy trên máy đã tắt dịch vụ
function BatLaiDichVu { if (-not (DangChay)) { try { Start-Service $Svc -ErrorAction Stop; [void](Cho { DangChay } 60 2) } catch { Log "bật lại dịch vụ lỗi: $($_.Exception.Message)" } } }
function GhiConfigJson($json) {
  $enc = [System.Security.Cryptography.ProtectedData]::Protect($Utf8.GetBytes($json), $Entropy, [System.Security.Cryptography.DataProtectionScope]::LocalMachine)
  [System.IO.File]::WriteAllBytes($TepConfig, $enc)
}

function AppLocker([switch]$Effective) {
  if ($Effective) { [xml](Get-AppLockerPolicy -Effective -Xml) } else { [xml](Get-AppLockerPolicy -Local -Xml) }
}
function LuatAiiGrow($xml, $sid = $null) {
  @($xml.SelectNodes("//*[starts-with(@Name,'AiiGrow: ')]") | Where-Object { -not $sid -or $_.UserOrGroupSid -eq $sid })
}
function LuatQuanTri($xml) { @($xml.SelectNodes("//*[starts-with(@Name,'QuanTri E2E')]")) }

$KhoaWeb = [ordered]@{ Chrome = 'HKLM:\SOFTWARE\Policies\Google\Chrome'; Edge = 'HKLM:\SOFTWARE\Policies\Microsoft\Edge' }
# 0.2.6 (issue #68): luật web của AiiGrow nằm trong hive của tài khoản CON (HKU\<SID>), không còn HKLM. Con KHÔNG đăng nhập trong e2e ⇒ dịch vụ phải
# nạp tạm NTUSER.DAT (đường thật khi Con chưa đăng nhập). e2e chỉ nạp hive lúc ĐỌC (tên riêng AiiE2E_Con) rồi gỡ nạp ngay — không giữ HKU\<SID>.
$KhoaWebCon = [ordered]@{ Chrome = ''; Edge = '' }
function DatKhoaWebCon($sid) {
  $KhoaWebCon.Chrome = "Registry::HKEY_USERS\$sid\SOFTWARE\Policies\Google\Chrome"
  $KhoaWebCon.Edge = "Registry::HKEY_USERS\$sid\SOFTWARE\Policies\Microsoft\Edge"
}
# Chạy $sb trên khoá $khoa; khoá thuộc hive Con chưa nạp ⇒ nạp tạm NTUSER.DAT ở HKU\AiiE2E_Con, đọc, gỡ nạp (thử lại khi dịch vụ đang giữ tệp).
function VoiHiveCon([string]$khoa, [scriptblock]$sb) {
  $goc = "Registry::HKEY_USERS\$($Chung.SidCon)"
  if (-not $Chung.SidCon -or -not $khoa.StartsWith($goc) -or (Test-Path -LiteralPath $goc) -or -not $Chung.NtUserCon) {
    if ($Chung.SidCon -and $khoa.StartsWith($goc)) { [void](GoNapE2E) }   # hive Con đã nạp thật (HKU\<SID>) mà mount tạm cũ còn ⇒ gỡ (chỉ khoá của Con)
    return (& $sb $khoa)
  }
  # lần trước gỡ nạp hỏng ⇒ hive còn ở tên tạm: dùng luôn (nạp lại sẽ hỏng vì tệp đang mở) rồi gỡ nạp lần nữa
  $nap = Test-Path -LiteralPath 'Registry::HKEY_USERS\AiiE2E_Con'
  for ($i = 0; $i -lt 20 -and -not $nap; $i++) { $nap = ((RegExe load 'HKU\AiiE2E_Con' $Chung.NtUserCon) -eq 0); if (-not $nap) { Start-Sleep -Milliseconds 500 } }
  if (-not $nap) { throw 'không nạp được hive của Con để đọc' }
  try { return (& $sb ('Registry::HKEY_USERS\AiiE2E_Con' + $khoa.Substring($goc.Length))) }
  finally { [void](GoNapE2E) }
}
# reg.exe trả lỗi qua stderr (vd «ERROR: Access is denied.» khi hive còn handle mở): Windows PowerShell 5.1 với $ErrorActionPreference = 'Stop' biến
# stderr của lệnh ngoài thành NGOẠI LỆ ⇒ vòng thử lại không chạy, cả kịch bản đỏ (KB9 chập chờn). Chạy reg.exe với 'Continue' cục bộ, chỉ xem mã thoát.
function RegExe {
  $ErrorActionPreference = 'Continue'
  & reg.exe @args 2>&1 | Out-Null
  $LASTEXITCODE
}
# Gỡ nạp hive tạm của e2e (thử ≤ 30 lần / ~15 giây). Hive Con kẹt ở tên tạm ⇒ Con «đăng nhập» (Start-Process -LoadUserProfile, 4.17) bị hồ sơ TẠM.
function GoNapE2E {
  for ($i = 0; $i -lt 30; $i++) {
    if (-not (Test-Path -LiteralPath 'Registry::HKEY_USERS\AiiE2E_Con')) { return $true }
    [gc]::Collect(); [gc]::WaitForPendingFinalizers()
    if ((RegExe unload 'HKU\AiiE2E_Con') -eq 0) { return $true }
    Start-Sleep -Milliseconds 500
  }
  $false
}
function GiaTriDs($khoa, $ds) {
  @(VoiHiveCon "$khoa\$ds" {
    param($k)
    if (-not (Test-Path -LiteralPath $k)) { return }
    $it = Get-Item -LiteralPath $k
    $it.GetValueNames() | ForEach-Object { [pscustomobject]@{ Ten = $_; GiaTri = [string]$it.GetValue($_) } }
    $it.Close()
  })
}
function CoWebCon { VoiHiveCon $KhoaWebCon.Chrome { param($k) Get-ItemProperty -LiteralPath $k -ErrorAction SilentlyContinue } }
function MucIT {
  # Mục «1» do IT/Ba Mẹ đặt sẵn ở cả Chrome và Edge — AiiGrow không được đụng.
  $ds = @(foreach ($e in $KhoaWeb.GetEnumerator()) { $v = (Get-ItemProperty "$($e.Value)\URLBlocklist" -Name '1' -ErrorAction SilentlyContinue).'1'; [pscustomobject]@{ Ten = $e.Key; GiaTri = [string]$v } })
  [pscustomobject]@{ Ok = (@($ds | Where-Object { $_.GiaTri -eq $WebQuanTri }).Count -eq $ds.Count); ChiTiet = (($ds | ForEach-Object { "$($_.Ten): 1=$($_.GiaTri)" }) -join ' · ') }
}

function MucAiiGrow($khoa, $ds) { @(GiaTriDs $khoa $ds | Where-Object { ($_.Ten -as [int]) -gt 90000 }) }

function BanTep($f) {
  if (-not (Test-Path $f)) { return $null }
  $v = (Get-Item $f).VersionInfo.ProductVersion
  if ($v) { return ($v -split '[+ ]')[0] }
}
function BanDichVu { BanTep (Join-Path $InstallDir 'AiiGrow.Service.exe') }
function DichVu { Get-Service -Name $Svc -ErrorAction SilentlyContinue }
function DangChay { $s = DichVu; return ($s -and $s.Status -eq 'Running') }
function Recovery {
  $o = (& sc.exe qfailure $Svc 2>&1) -join "`n"; $f = (& sc.exe qfailureflag $Svc 2>&1) -join "`n"
  [pscustomobject]@{ Ok = (($o -match 'RESTART') -and ($f -match 'TRUE')); Text = ($o + "`n" + $f) }
}

function ChaySetup($exe, [string[]]$thamSo, [int]$giay = 900) {
  $an = ($thamSo | ForEach-Object { if ($_ -like '--enroll=*') { '--enroll=***' } else { $_ } }) -join ' '
  Log ("chạy {0} {1}" -f $exe, $an)
  $t = Get-Date
  $p = Start-Process -FilePath $exe -ArgumentList $thamSo -PassThru
  $null = $p.Handle   # giữ handle để đọc được ExitCode
  if (-not $p.WaitForExit($giay * 1000)) { try { $p.Kill() } catch { }; throw "bộ cài chạy quá $giay giây" }
  Log ("  → mã thoát {0} sau {1:N0} giây" -f $p.ExitCode, ((Get-Date) - $t).TotalSeconds)
  return $p.ExitCode
}

function DuoiLog($n = 15) {
  $f = Join-Path $DataDir 'install.log'
  if (Test-Path $f) { (Get-Content $f -Encoding UTF8 -Tail $n) -join ' | ' } else { '(không có install.log)' }
}

function ChepLog($nhan) {
  $dich = Join-Path $ThuMucLog "programdata-$nhan"
  New-Item -ItemType Directory -Force $dich | Out-Null
  if (Test-Path $DataDir) { Get-ChildItem $DataDir -Filter *.log -ErrorAction SilentlyContinue | Copy-Item -Destination $dich -Force -ErrorAction SilentlyContinue }
  try { (Get-AppLockerPolicy -Local -Xml) | Out-File -Encoding utf8 (Join-Path $dich 'applocker-local.xml') } catch { }
  try { Get-WinEvent -LogName 'Microsoft-Windows-AppLocker/EXE and DLL' -MaxEvents 200 -ErrorAction Stop | Format-List TimeCreated, Id, Message | Out-File -Encoding utf8 (Join-Path $dich 'applocker-events.txt') } catch { }
  try { Get-WinEvent -FilterHashtable @{ LogName = 'System'; ProviderName = 'Service Control Manager' } -MaxEvents 100 -ErrorAction Stop | Format-List TimeCreated, Id, Message | Out-File -Encoding utf8 (Join-Path $dich 'scm-events.txt') } catch { }
}

function MayCuaToi {
  $ds = @((Api GET '/api/m/tuan-thu' $null $Chung.TokenBaMe).ds)
  @($ds | Where-Object { $_.nen -eq 'windows' })
}

Add-Type -Namespace E2E -Name Wts -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint WTSGetActiveConsoleSessionId();'

# ------------------------------------------------------------------ chuẩn bị: máy chủ, proxy, chứng chỉ, luật «quản trị» giả
try {
  Log "Máy: $env:COMPUTERNAME · $((Get-CimInstance Win32_OperatingSystem).Caption) · phiên tiến trình $([System.Diagnostics.Process]::GetCurrentProcess().SessionId) · phiên console $([E2E.Wts]::WTSGetActiveConsoleSessionId()) · người chạy $env:USERNAME"

  if (-not $KhongChayServer) {
    $env:PGLITE_DIR = Join-Path $env:RUNNER_TEMP 'aiigrow-pg'
    if (-not $env:RUNNER_TEMP) { $env:PGLITE_DIR = Join-Path $env:TEMP 'aiigrow-pg' }
    Remove-Item -Recurse -Force $env:PGLITE_DIR -ErrorAction SilentlyContinue
    $env:NEXT_TELEMETRY_DISABLED = '1'
    $TienTrinh += Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', "pnpm dev > `"$ThuMucLog\server.log`" 2>&1" -WorkingDirectory (Join-Path $Goc 'server') -WindowStyle Hidden -PassThru
  }
  $ok = Cho { (Invoke-WebRequest -UseBasicParsing "$Next/api/suc-khoe" -TimeoutSec 60).StatusCode -eq 200 } 300 5
  if (-not $ok) { throw "máy chủ Next không lên ở $Next sau 300 giây" }
  Log "máy chủ Next đã lên"

  # chứng chỉ tự ký cho https://127.0.0.1 (tệp bộ cài bản mới) — tin cậy ở LocalMachine\Root (dịch vụ chạy SYSTEM dùng SChannel)
  $ThuMucTep = Join-Path $ThuMucLog '..\e2e-tep'
  New-Item -ItemType Directory -Force $ThuMucTep | Out-Null
  $ThuMucTep = (Resolve-Path $ThuMucTep).Path
  $cert = New-SelfSignedCertificate -Subject 'CN=127.0.0.1' -TextExtension @('2.5.29.17={text}IPAddress=127.0.0.1&DNS=localhost') -CertStoreLocation 'Cert:\LocalMachine\My' -NotAfter (Get-Date).AddDays(2)
  $mk = 'e2e-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
  $pfx = Join-Path $ThuMucTep 'e2e.pfx'
  Export-PfxCertificate -Cert $cert -FilePath $pfx -Password (ConvertTo-SecureString $mk -AsPlainText -Force) | Out-Null
  Export-Certificate -Cert $cert -FilePath (Join-Path $ThuMucTep 'e2e.cer') | Out-Null
  Import-Certificate -FilePath (Join-Path $ThuMucTep 'e2e.cer') -CertStoreLocation 'Cert:\LocalMachine\Root' | Out-Null
  $Chung.TenTepMoi2 = "AiiGrow-Setup-$BanMoi2.exe"
  Copy-Item $SetupMoi2 (Join-Path $ThuMucTep $Chung.TenTepMoi2) -Force
  $Chung.ShaMoi2 = (Get-FileHash (Join-Path $ThuMucTep $Chung.TenTepMoi2) -Algorithm SHA256).Hash.ToLowerInvariant()

  $env:CONG_PROXY = "$CONG_PROXY"; $env:CONG_NEXT = "$CONG_NEXT"; $env:CONG_TEP = "$CONG_TEP"
  $env:PFX = $pfx; $env:PFX_MK = $mk; $env:THU_MUC_TEP = $ThuMucTep
  $TienTrinh += Start-Process -FilePath 'node' -ArgumentList "`"$PSScriptRoot\proxy.mjs`"" -RedirectStandardOutput "$ThuMucLog\proxy.log" -RedirectStandardError "$ThuMucLog\proxy.err.log" -WindowStyle Hidden -PassThru
  if (-not (Cho { (Invoke-WebRequest -UseBasicParsing "$MayChu/__e2e/manifest" -TimeoutSec 10).StatusCode -eq 200 } 60 2)) { throw 'proxy không lên' }
  if (-not (Cho { (Invoke-WebRequest -UseBasicParsing "https://127.0.0.1:$CONG_TEP/$($Chung.TenTepMoi2)" -Method Head -TimeoutSec 30).StatusCode -eq 200 } 60 2)) { Log 'CẢNH BÁO: https tệp chưa trả 200 (tự cập nhật sẽ lỗi)' }

  # hâm nóng các đường (next dev biên dịch lần đầu chậm — agent chỉ chờ 20 giây mỗi request)
  foreach ($u in @('/api/m/toi', '/api/device/dong-bo', '/api/agent/ban-moi')) { try { Invoke-WebRequest -UseBasicParsing "$MayChu$u" -TimeoutSec 180 | Out-Null } catch { } }
  try { Invoke-WebRequest -UseBasicParsing "$MayChu/api/device/ghep-goi" -Method Post -ContentType 'application/json' -Body '{"token":"khong-co","nen":"windows","tenMay":"x"}' -TimeoutSec 180 | Out-Null } catch { }

  # Luật AppLocker của «quản trị» (giả) đặt TRƯỚC khi cài: AiiGrow không được xoá. AuditOnly + Allow Everyone ⇒ vô hại cho runner.
  $guid = [guid]::NewGuid().ToString()
  $xmlQt = @"
<AppLockerPolicy Version="1"><RuleCollection Type="Exe" EnforcementMode="AuditOnly"><FilePathRule Id="$guid" Name="QuanTri E2E: cho phép mọi người" Description="Luật quản trị giả của e2e — AiiGrow phải giữ nguyên" UserOrGroupSid="S-1-1-0" Action="Allow"><Conditions><FilePathCondition Path="*" /></Conditions></FilePathRule></RuleCollection></AppLockerPolicy>
"@
  $tepQt = Join-Path $ThuMucTep 'quan-tri.xml'
  [System.IO.File]::WriteAllText($tepQt, $xmlQt, $Utf8)
  Set-AppLockerPolicy -XmlPolicy $tepQt
  # Chính sách web của «IT» (giả): mục tên «1» trong URLBlocklist — AiiGrow chỉ được đụng mục ≥ 90001
  foreach ($k in $KhoaWeb.Values) { New-Item -Path "$k\URLBlocklist" -Force | Out-Null; New-ItemProperty -Path "$k\URLBlocklist" -Name '1' -Value $WebQuanTri -PropertyType String -Force | Out-Null; New-ItemProperty -Path "$k\URLBlocklist" -Name '90001' -Value 'luat-cu-hklm.example.com' -PropertyType String -Force | Out-Null }   # 90001 = luật AiiGrow bản cũ (HKLM) — bản 0.2.6 phải gỡ
  Log ("luật quản trị giả: AppLocker {0} luật, web «1»={1}" -f @(LuatQuanTri (AppLocker)).Count, $WebQuanTri)
} catch {
  Ghi 'KB0' 'Chuẩn bị môi trường thử' 'FAIL' $_.Exception.Message
}

# ------------------------------------------------------------------ KB1 — Ba Mẹ, Con, tài khoản Windows, gói cài
KichBan 'KB1' 'Đăng ký Ba Mẹ, tạo Con, gói cài một chạm' {
  $sdt = '09' + (Get-Random -Minimum 10000000 -Maximum 99999999)
  $otp = Api POST '/api/m/otp' @{ dinhDanh = $sdt; mucDich = 'dang_ky' }
  Dat '1.1' 'OTP chế độ thử trả mã' ($otp.ma -match '^\d{6}$') "gửi đến $($otp.guiDen)"
  $dk = Api POST '/api/m/dang-ky' @{ dinhDanh = $sdt; ma = $otp.ma; ten = 'Ba E2E'; matKhau = 'MatKhau-E2e-' + (Get-Random) }
  $Chung.TokenBaMe = $dk.token
  Dat '1.2' 'Đăng ký Ba Mẹ → token phiên' ([bool]$dk.token) 'có token'
  $con = Api POST '/api/m/con' @{ ten = 'Con E2E'; namSinh = ((Get-Date).Year - 10); pin = '2580' } $Chung.TokenBaMe
  $Chung.ConId = $con.id
  Dat '1.3' 'Tạo Con' ([bool]$con.id) "con $($con.id)"
  # Giờ ngủ mặc định 21:00–06:30 (giờ gia đình) ⇒ chạy CI buổi tối giờ VN thì máy bị khoá «ngu», mode khoa, AppLocker không áp.
  # Dời giờ ngủ ra xa giờ hiện tại (+11h..+12h theo UTC+7) để kết quả không phụ thuộc lúc chạy.
  $vn = (Get-Date).ToUniversalTime().AddHours(7)
  $lich = Api POST "/api/m/con/$($con.id)/lich" @{ ngu = @{ tu = $vn.AddHours(11).ToString('HH:00'); den = $vn.AddHours(12).ToString('HH:00') } } $Chung.TokenBaMe
  Log ("giờ ngủ thử: {0}–{1}" -f $lich.lich.ngu.tu, $lich.lich.ngu.den)
  # Bộ cài một chạm KHÔNG hỏi tài khoản Windows (Installer.RunOneTouchAsync); tạo sẵn tài khoản thường của Con để dùng ở KB4.
  $mkCon = ConvertTo-SecureString ('Aa1!' + [guid]::NewGuid().ToString('N')) -AsPlainText -Force
  if (-not (Get-LocalUser -Name $TenCon -ErrorAction SilentlyContinue)) { New-LocalUser -Name $TenCon -Password $mkCon -FullName 'Con E2E' -Description 'Tài khoản thử của e2e AiiGrow' | Out-Null }
  else { Set-LocalUser -Name $TenCon -Password $mkCon }
  $Chung.MkCon = $mkCon   # KB4.17: chạy Chrome bằng tài khoản Con (Start-Process -Credential) để thử AppLocker + lọc web thật
  Add-LocalGroupMember -SID 'S-1-5-32-545' -Member $TenCon -ErrorAction SilentlyContinue
  $Chung.SidCon = (Get-LocalUser -Name $TenCon).SID.Value
  # Hồ sơ của Con: tài khoản mới tạo chưa đăng nhập thì chưa có NTUSER.DAT ⇒ tạo hồ sơ (Con vẫn chưa đăng nhập ⇒ dịch vụ phải nạp tạm hive)
  Add-Type -Namespace AiiE2E -Name Prof -MemberDefinition '[DllImport("userenv.dll", CharSet=CharSet.Unicode)] public static extern int CreateProfile(string sid, string user, System.Text.StringBuilder path, uint size);' -ErrorAction SilentlyContinue
  $sbHs = New-Object System.Text.StringBuilder 260
  $hrHs = [AiiE2E.Prof]::CreateProfile($Chung.SidCon, $TenCon, $sbHs, 260)
  $duongHs = (Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$($Chung.SidCon)" -ErrorAction SilentlyContinue).ProfileImagePath
  $ntuser = if ($duongHs) { Join-Path $duongHs 'NTUSER.DAT' } else { $null }
  $nap = $false
  if ($ntuser -and (Test-Path -LiteralPath $ntuser)) { $Chung.NtUserCon = $ntuser; $nap = $true }
  DatKhoaWebCon $Chung.SidCon
  Dat '1.4b' 'Hồ sơ của Con có NTUSER.DAT (để kiểm luật web theo tài khoản Con)' $nap ("CreateProfile 0x{0:x} · NTUSER {1}" -f $hrHs, $ntuser)
  $laAdmin = [bool](Get-LocalGroupMember -SID 'S-1-5-32-544' | Where-Object { $_.SID.Value -eq $Chung.SidCon })
  Dat '1.4' 'Tài khoản Windows thường của Con' ($Chung.SidCon -and -not $laAdmin) "$TenCon $($Chung.SidCon)"
  $goi = Api POST '/api/m/goi-cai' @{ con = $Chung.ConId; nen = 'windows' } $Chung.TokenBaMe
  if ($env:GITHUB_ACTIONS) { Write-Host "::add-mask::$($goi.token)" }
  $json = '{"server":"' + $MayChu + '","token":"' + $goi.token + '"}'
  $Chung.Enroll = [Convert]::ToBase64String($Utf8.GetBytes($json)).TrimEnd('=').Replace('+', '-').Replace('/', '_')
  if ($env:GITHUB_ACTIONS) { Write-Host "::add-mask::$($Chung.Enroll)" }
  Dat '1.5' 'Gói cài một chạm (goi-cai)' ([bool]$goi.token -and $goi.het) "hết hạn $($goi.het); lệnh im lặng máy chủ gợi ý: $($goi.cai.chiTiet.lenhIm -replace [regex]::Escape($goi.token), '***')"
}

# ------------------------------------------------------------------ KB2 — cài im lặng
KichBan 'KB2' 'Cài im lặng một chạm' {
  if (-not $Chung.Enroll) { Bo 'KB2' 'Cài im lặng' 'KB1 không tạo được gói cài'; return }
  $ma = ChaySetup $SetupGoc @('--silent', "--enroll=$($Chung.Enroll)")
  Dat '2.1' 'Mã thoát bộ cài = 0' ($ma -eq 0) "mã $ma · install.log: $(DuoiLog 6)"
  $s = Cho { $x = DichVu; if ($x -and $x.Status -eq 'Running') { $x } } 60 3
  Dat '2.2' 'Dịch vụ AiiGrowService Running' ([bool]$s) "trạng thái $((DichVu).Status)"
  $st = (Get-CimInstance Win32_Service -Filter "Name='$Svc'")
  Dat '2.3' 'StartType Automatic, chạy LocalSystem' ($st.StartMode -eq 'Auto' -and $st.StartName -eq 'LocalSystem') "StartMode=$($st.StartMode) StartName=$($st.StartName) Path=$($st.PathName)"
  $rc = Recovery
  Dat '2.4' 'Recovery (sc qfailure) bật restart + failureflag' $rc.Ok ($rc.Text -replace "`n", ' ' -replace '\s+', ' ')
  $tep = @('AiiGrow.Service.exe', 'AiiGrow.Tray.exe', 'AiiGrow.Setup.exe') | ForEach-Object { Join-Path $InstallDir $_ }
  $thieu = @($tep | Where-Object { -not (Test-Path $_) })
  Dat '2.5' 'Tệp cài ở Program Files\AiiGrow' ($thieu.Count -eq 0) ("bản dịch vụ {0}; thiếu: {1}" -f (BanDichVu), ($thieu -join ', '))
  Dat '2.6' 'Bản dịch vụ = bản build' ((BanDichVu) -eq $BanGoc) "ProductVersion $(BanDichVu), mong $BanGoc"
  $cfg = DocConfig
  $Chung.TokenHash = Bam $cfg.token; $Chung.DeviceId = $cfg.deviceId
  Dat '2.7' 'Config ProgramData mã DPAPI có token máy' ($cfg.token.Length -ge 16 -and $cfg.server -eq $MayChu -and $cfg.deviceId) ("token {0} ký tự (sha256 {1}…), deviceId {2}, server {3}, cheDo {4}" -f $cfg.token.Length, $Chung.TokenHash.Substring(0, 8), $cfg.deviceId, $cfg.server, $cfg.cheDo)
  $acl = (Get-Acl $DataDir).Access | ForEach-Object { $_.IdentityReference.Value }
  Dat '2.8' 'Thư mục dữ liệu chỉ SYSTEM + Administrators' (-not ($acl | Where-Object { $_ -notmatch 'SYSTEM|Administrators' })) ($acl -join ', ')
  $app = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AiiGrow' -ErrorAction SilentlyContinue
  Dat '2.9' 'Mục Ứng dụng (Uninstall\AiiGrow)' ($app -and $app.DisplayVersion -eq $BanGoc) "DisplayVersion $($app.DisplayVersion) · UninstallString $($app.UninstallString)"
  $Chung.CfgChildSidLucCai = $cfg.childSid
}

# ------------------------------------------------------------------ KB3 — máy xuất hiện ở app Ba Mẹ
KichBan 'KB3' 'Máy hiện ở app Ba Mẹ, đồng bộ lần đầu ≤ 3 phút' {
  if (-not $Chung.TokenBaMe) { Bo 'KB3' 'Máy hiện ở app Ba Mẹ' 'chưa có Ba Mẹ'; return }
  $t = Get-Date
  $may = Cho { $m = @(MayCuaToi | Where-Object { $_.lanCuoi -and $_.phienBan }); if ($m.Count) { $m[0] } } 180 5
  $giay = [int]((Get-Date) - $t).TotalSeconds
  Dat '3.1' 'Máy Windows trong tuan-thu, đã đồng bộ' ([bool]$may) "sau $giay giây · $(if ($may) { "id $($may.id) ten $($may.ten) lanCuoi $($may.lanCuoi)" } else { 'không thấy' })"
  if ($may) {
    $Chung.MayId = $may.id
    Dat '3.2' 'status.version = bản build' ($may.phienBan -eq $BanGoc) "phienBan $($may.phienBan), mong $BanGoc"
    Dat '3.3' 'Máy gắn đúng Con của gói cài' ($may.con -eq $Chung.ConId) "con $($may.con)"
    $ct = Api GET "/api/m/con/$($Chung.ConId)" $null $Chung.TokenBaMe
    Dat '3.4' 'Chi tiết Con thấy máy đang trực tuyến' ([bool](@($ct.may) | Where-Object { $_.id -eq $Chung.MayId -and $_.truc })) ("{0} máy; baoVe {1}" -f @($ct.may).Count, ((@($ct.may) | ForEach-Object { "$($_.baoVe):$($_.baoVeThieu -join '/')" }) -join ','))
  }
  $st = TrangThai
  Dat '3.5' 'Pipe state: paired, chế độ mặc định Chặn thật (cài xong là chặn luôn, #107/#108)' ($st.paired -and $st.cheDo -eq 'chan') "paired $($st.paired) cheDo $($st.cheDo) mode $($st.mode) lastSyncAt $($st.lastSyncAt)"
}

# ------------------------------------------------------------------ KB10 — named pipe như khay
KichBan 'KB10' 'Named pipe (lệnh của khay)' {
  $r = Pipe @{ cmd = 'state' }
  Dat '10.1' 'Lệnh state trả trạng thái' ($r.ok -and $r.state) "ok $($r.ok)"
  $hv = Pipe @{ cmd = 'hoc-vien'; method = 'GET'; path = 'hoc-vien/tong-quan' } 10000
  Dat '10.2' 'GET hoc-vien/tong-quan qua pipe (mọi phiên được đọc)' ($hv.ok -and $hv.data) ("ok {0} lỗi {1} dữ liệu {2} ký tự" -f $hv.ok, $hv.error, ([string]$hv.data).Length)
  $sai = Pipe @{ cmd = 'hoc-vien'; method = 'GET'; path = 'hoc-vien/../m/toi' }
  Dat '10.3' 'Đường ngoài danh sách bị từ chối' (-not $sai.ok) "lỗi «$($sai.error)»"
  $x = Pipe @{ cmd = 'khong-co' }
  Dat '10.4' 'Lệnh lạ bị từ chối' (-not $x.ok) "lỗi «$($x.error)»"
  # Lệnh GHI từ phiên không phải Con: chỉ kiểm được khi Con có phiên đăng nhập thật (runner không có) — xem README.
  $phien = [System.Diagnostics.Process]::GetCurrentProcess().SessionId; $console = [E2E.Wts]::WTSGetActiveConsoleSessionId()
  $ghi = Pipe @{ cmd = 'hoc-vien'; method = 'POST'; path = 'hoc-vien/doi/khong-co-qua'; body = '{}' } 10000
  Bo '10.5' 'Lệnh ghi từ phiên không phải Con bị từ chối' ("runner không có phiên đăng nhập của Con (ChildSessionId = -1 ⇒ QuyenPhien.LaPhienCon cho mọi phiên). Quan sát: phiên harness $phien, console $console, POST doi → ok $($ghi.ok), lỗi «$($ghi.error)»")
}

# Gắn tài khoản Con vào config như luồng cài có giao diện; trả các luật AppLocker của Con (rỗng = chưa áp được)
function GanTaiKhoanCon {
  Stop-Service $Svc -Force
  $json = DocConfigJson
  $json = $json -replace '"childUser":"[^"]*"', ('"childUser":"' + $TenCon + '"') -replace '"childSid":"[^"]*"', ('"childSid":"' + $Chung.SidCon + '"')
  if ($json -notmatch '"childSid"') { $json = $json.TrimEnd('}') + ',"childUser":"' + $TenCon + '","childSid":"' + $Chung.SidCon + '"}' }
  GhiConfigJson $json
  Start-Service $Svc
  [void](Cho { DangChay } 30 2)
  [void](Cho { TrangThai } 30 2)
  DongBoNgay
  Cho { $l = @(LuatAiiGrow (AppLocker) $Chung.SidCon); if ($l.Count) { $l } } 150 5
}

# ------------------------------------------------------------------ KB4 — Chặn thật: AppLocker + chính sách web
KichBan 'KB4' 'Chặn thật: AppLocker + web (Theo danh sách — danh sách trắng)' {
  if (-not $Chung.MayId) { Bo 'KB4' 'Chặn thật' 'chưa có máy'; return }
  # 15/11 (#262 / #258): Con «Theo danh sách» = danh sách trắng — ngoài danh sách không mở. Ba Mẹ thêm một tên miền vào nhóm «Không tính phút».
  $cdCon = Api POST "/api/m/con/$($Chung.ConId)/che-do" @{ cheDo = 'theo_danh_sach' } $Chung.TokenBaMe
  $w = Api POST "/api/m/con/$($Chung.ConId)/danh-sach" @{ nhom = 'khong_tinh_phut'; muc = $TenMienChan; kieu = 'web' } $Chung.TokenBaMe
  $cd = Api POST "/api/m/may/$($Chung.MayId)/che-do" @{ cheDo = 'chan' } $Chung.TokenBaMe
  $daThem = [bool]@($w.daDat | Where-Object { @($_.muc) -contains $TenMienChan -or $_.ten -eq $TenMienChan }).Count
  Dat '4.1' 'Ba Mẹ để «Theo danh sách» + thêm một tên miền vào «Không tính phút» (máy chặn thật)' ($cd.cheDo -eq 'chan' -and $cdCon.cheDo -eq 'theo_danh_sach' -and $daThem) "cheDo máy $($cd.cheDo) · cheDo Con $($cdCon.cheDo) · thêm $TenMienChan=$daThem ($(ConvertTo-Json $w -Compress -Depth 4))"
  DongBoNgay
  $st = Cho { $x = TrangThai; if ($x.cheDo -eq 'chan') { $x } } 60 3
  Dat '4.2' 'Agent nhận chế độ chan sau đồng bộ' ([bool]$st) "cheDo $((TrangThai).cheDo) mode $((TrangThai).mode)"
  DongBoNgay   # trạng thái gửi ở lần đồng bộ trước còn là chế độ cũ (agent tính cheDo trước khi đồng bộ) ⇒ đồng bộ thêm một lần
  $may = Cho { $m = @(MayCuaToi | Where-Object { $_.id -eq $Chung.MayId -and $_.cheDoMay -eq 'chan' }); if ($m.Count) { $m[0] } } 90 5
  Dat '4.3' 'Máy chủ thấy cheDoMay = chan' ([bool]$may) "cheDoMay $((@(MayCuaToi))[0].cheDoMay)"

  # 4.4 — chính sách web trong registry (không cần SID Con): danh sách trắng ⇒ URLBlocklist có «*» (ngoài danh sách không mở), tên miền đã thêm KHÔNG bị chặn
  $webOk = Cho { $all = $true; foreach ($k in $KhoaWebCon.Values) { $m = @(MucAiiGrow $k 'URLBlocklist'); if (-not @($m | Where-Object { $_.GiaTri -eq '*' }).Count -or @($m | Where-Object { $_.GiaTri -like "*$TenMienChan*" }).Count) { $all = $false } }; $all } 90 5
  $chiTiet = ($KhoaWebCon.GetEnumerator() | ForEach-Object { $m = @(MucAiiGrow $_.Value 'URLBlocklist'); "$($_.Key): «*»=$([bool]@($m | Where-Object { $_.GiaTri -eq '*' }).Count) $TenMienChan=$([bool]@($m | Where-Object { $_.GiaTri -like "*$TenMienChan*" }).Count) ($($m.Count) mục)" }) -join ' · '
  Dat '4.4' "URLBlocklist Chrome + Edge có «*» (ngoài danh sách không mở), $TenMienChan (trong danh sách) không bị chặn" $webOk $chiTiet
  # 4.4c — #258/#262: không còn lưới web cấm riêng; ở «Theo danh sách» web ngoài danh sách (vd $WebCam) bị «*» chặn và KHÔNG có trong URLAllowlist
  $camOk = Cho { $all = $true; foreach ($k in $KhoaWebCon.Values) { $bl = @(MucAiiGrow $k 'URLBlocklist'); $al = @(MucAiiGrow $k 'URLAllowlist'); if (-not @($bl | Where-Object { $_.GiaTri -eq '*' }).Count -or @($al | Where-Object { $_.GiaTri -like "*$WebCam*" }).Count) { $all = $false } }; $all } 60 5
  $ctCam = ($KhoaWebCon.GetEnumerator() | ForEach-Object { $bl = @(MucAiiGrow $_.Value 'URLBlocklist'); $al = @(MucAiiGrow $_.Value 'URLAllowlist'); "$($_.Key): «*»=$([bool]@($bl | Where-Object { $_.GiaTri -eq '*' }).Count) $WebCam trong allowlist=$([bool]@($al | Where-Object { $_.GiaTri -like "*$WebCam*" }).Count)" }) -join ' · '
  Dat '4.4c' "Web ngoài danh sách ($WebCam) bị chặn bởi «*» và không có trong URLAllowlist" $camOk $ctCam
  $hklmCu = @(); foreach ($k in $KhoaWeb.Values) { $hklmCu += MucAiiGrow $k 'URLBlocklist' }
  Dat '4.4b' 'HKLM không còn luật AiiGrow (luật cũ 90001 đã gỡ — luật chỉ ở hive Con)' ($hklmCu.Count -eq 0) ("còn {0} mục HKLM: {1}" -f $hklmCu.Count, (($hklmCu | ForEach-Object { "$($_.Ten)=$($_.GiaTri)" }) -join ';'))
  $co = CoWebCon
  Dat '4.5' 'Cờ trình duyệt (tắt ẩn danh / xoá lịch sử / khách)' ($co.IncognitoModeAvailability -eq 1 -and $co.AllowDeletingBrowserHistory -eq 0 -and $co.BrowserGuestModeEnabled -eq 0) "Incognito=$($co.IncognitoModeAvailability) XoaLS=$($co.AllowDeletingBrowserHistory) Khach=$($co.BrowserGuestModeEnabled)"
  $it = MucIT; Dat '4.6' 'Mục web của «IT» (tên 1) giữ nguyên' $it.Ok $it.ChiTiet
  $ket = Cho { @(Get-ChildItem 'Registry::HKEY_USERS' | Where-Object { $_.PSChildName -like 'AiiGrow*' }).Count -eq 0 } 30 3
  Dat '4.6b' 'Dịch vụ đã gỡ nạp hive tạm của Con (không kẹt AiiGrowTmp_*)' $ket ((@(Get-ChildItem 'Registry::HKEY_USERS' | Where-Object { $_.PSChildName -like 'AiiGrow*' }) | ForEach-Object { $_.PSChildName }) -join ',')

  # 4.7 — cài MỘT CHẠM không gắn tài khoản Con ⇒ AppLocker có áp không?
  Start-Sleep -Seconds 30
  $n = @(LuatAiiGrow (AppLocker)).Count
  $cfg = DocConfig
  Dat '4.7' 'Cài một chạm + Chặn thật ⇒ có luật AppLocker AiiGrow' ($n -gt 0) ("{0} luật AiiGrow; config childUser «{1}» childSid «{2}» (one-touch không ghi tài khoản Con ⇒ AppLockerController bỏ qua khi SID rỗng)" -f $n, $cfg.childUser, $cfg.childSid)

  # 4.8 — gắn tài khoản Con vào config như luồng cài có giao diện (Installer.RunAsync ghi ChildUser/ChildSid) rồi kiểm AppLocker thật
  $luat = @(GanTaiKhoanCon | Where-Object { $_ })
  $tenLuat = (@($luat) | ForEach-Object { "$($_.Action):$($_.Name)" }) -join ' | '
  Dat '4.8' 'AppLocker -Local có luật AiiGrow cho SID Con (sau khi gắn tài khoản Con)' ($luat.Count -gt 0) ("{0} luật cho SID: {1}" -f @($luat).Count, $tenLuat)
  $eff = @(LuatAiiGrow (AppLocker -Effective) $Chung.SidCon)
  Dat '4.9' 'AppLocker -Effective có luật AiiGrow' ($eff.Count -gt 0) "$($eff.Count) luật"
  $exe = (AppLocker).SelectSingleNode("//RuleCollection[@Type='Exe']")
  Dat '4.10' 'Bộ Exe ở EnforcementMode Enabled; luật quản trị còn' ($exe.EnforcementMode -eq 'Enabled' -and @(LuatQuanTri (AppLocker)).Count -eq 1) "EnforcementMode $($exe.EnforcementMode); luật quản trị $(@(LuatQuanTri (AppLocker)).Count)"
  $appid = Get-Service AppIDSvc -ErrorAction SilentlyContinue
  Dat '4.11' 'AppIDSvc chạy' ($appid.Status -eq 'Running') "AppIDSvc $($appid.Status)"
  $Chung.CoSid = $true

  # 4.12–4.17 — «CHẶN THEO LỌC» (Thanh 25/10): ở Chặn thật trình duyệt lọc được (Chrome/Edge/Brave/Cốc Cốc) CHẠY ĐƯỢC khi luật web đã áp trong hive
  # của Con; web vẫn lọc theo danh sách Ba Mẹ; «chrome.exe» giả / Firefox vẫn bị chặn như app chưa xếp loại.
  $ChromeExe = Join-Path $env:ProgramFiles 'Google\Chrome\Application\chrome.exe'
  $EdgeExe = Join-Path ${env:ProgramFiles(x86)} 'Microsoft\Edge\Application\msedge.exe'
  if (-not (Test-Path $EdgeExe)) { $EdgeExe = Join-Path $env:ProgramFiles 'Microsoft\Edge\Application\msedge.exe' }
  $FirefoxExe = Join-Path $env:ProgramFiles 'Mozilla Firefox\firefox.exe'
  $ThuMucCong = 'C:\Users\Public\aiigrow-e2e'
  New-Item -ItemType Directory -Force $ThuMucCong | Out-Null
  $ChromeGia = Join-Path $ThuMucCong 'chrome.exe'
  Copy-Item (Join-Path $env:WINDIR 'System32\notepad.exe') $ChromeGia -Force   # «chrome.exe» giả: không ký Google, không ở thư mục cài
  $TepHieuLuc = Join-Path $ThuMucLog 'applocker-hieu-luc.xml'
  function QuyetDinh($duong) {
    (Get-AppLockerPolicy -Effective -Xml) | Out-File -Encoding utf8 $TepHieuLuc
    [string](Test-AppLockerPolicy -XmlPolicy $TepHieuLuc -Path $duong -User $TenCon).PolicyDecision
  }
  # Danh sách web CẢ MÁY của «IT» (mục «1» ở HKLM) thắng danh sách trong hive Con ⇒ AiiGrow (đúng thiết kế) KHÔNG thả Chrome/Edge khi có nó.
  # Gỡ tạm mục IT để thử đường thả; KB6 đặt lại trước khi kiểm 6.4 (mục IT còn nguyên). Gỡ MỤC (không gỡ khoá) ⇒ còn khoá URLBlocklist RỖNG ở HKLM:
  # Chrome đọc khoá rỗng thành chính sách máy «danh sách trống», vẫn thắng hive Con (gốc lỗi 4.17 ở 0.2.9) ⇒ agent phải tự gỡ khoá rỗng rồi mới thả.
  foreach ($k in $KhoaWeb.Values) { Remove-ItemProperty -Path "$k\URLBlocklist" -Name '1' -ErrorAction SilentlyContinue }
  DongBoNgay
  if (-not (Test-Path $ChromeExe)) { Bo '4.12' 'Chặn thật: Chrome chạy được cho Con' "runner không có $ChromeExe" }
  else {
    $qd = Cho { $x = QuyetDinh $ChromeExe; if ($x -eq 'Allowed') { $x } } 150 5
    $khoaRong = (@($KhoaWeb.GetEnumerator() | Where-Object { Test-Path "$($_.Value)\URLBlocklist" } | ForEach-Object { $_.Key }) -join ',')
    Dat '4.12' 'Chặn thật: AppLocker cho Con chạy Chrome (luật web đã áp, khoá danh sách rỗng ở HKLM đã gỡ)' ($qd -eq 'Allowed' -and -not $khoaRong) ("Chrome: {0} · khoá URLBlocklist HKLM còn: «{1}»" -f (QuyetDinh $ChromeExe), $khoaRong)
  }
  if (Test-Path $EdgeExe) { $null = Cho { $x = QuyetDinh $EdgeExe; if ($x -eq 'Allowed') { $x } } 150 5; $qe = QuyetDinh $EdgeExe; Dat '4.13' 'Chặn thật: AppLocker cho Con chạy Edge' ($qe -eq 'Allowed') "Edge ($EdgeExe): $qe" }
  else { Bo '4.13' 'Chặn thật: Edge chạy được cho Con' "runner không có msedge.exe" }
  $qg = QuyetDinh $ChromeGia
  $qf = if (Test-Path $FirefoxExe) { QuyetDinh $FirefoxExe } else { 'không có Firefox' }
  Dat '4.14' '«chrome.exe» giả (notepad đổi tên) + Firefox vẫn bị chặn' ($qg -like 'Denied*' -and ($qf -like 'Denied*' -or $qf -eq 'không có Firefox')) "chrome.exe giả: $qg · Firefox: $qf"
  # 4.18 — #777: Ba Mẹ / bé chạy lại bộ cài AiiGrow ở tài khoản bé (tài khoản chuẩn, «Chỉ app được phép»): bản trình duyệt tải lần hai
  # («AiiGrow-Setup (1).exe», ngoài thư mục cài) vẫn được AppLocker cho chạy theo băm; tệp lạ đổi tên thành «AiiGrow-Setup.exe» vẫn bị chặn.
  $BoCaiBan = Join-Path $ThuMucCong 'AiiGrow-Setup (1).exe'
  $BoCaiGia = Join-Path $ThuMucCong 'AiiGrow-Setup.exe'
  Copy-Item (Join-Path $InstallDir 'AiiGrow.Setup.exe') $BoCaiBan -Force
  Copy-Item (Join-Path $env:WINDIR 'System32\notepad.exe') $BoCaiGia -Force
  $qb = Cho { $x = QuyetDinh $BoCaiBan; if ($x -eq 'Allowed') { $x } } 150 5
  $qbg = QuyetDinh $BoCaiGia
  Dat '4.18' 'TK bé, lớp AppLocker: bản sao bộ cài AiiGrow (tên khác, ngoài thư mục cài) được cho theo băm, tệp giả cùng tên bị chặn' ($qb -eq 'Allowed' -and $qbg -like 'Denied*') ("«AiiGrow-Setup (1).exe»: {0} · notepad đổi tên: {1}" -f (QuyetDinh $BoCaiBan), $qbg)
  # tên nhà phát hành / sản phẩm AiiGrow ghim (agent-win/src/AiiGrow.Core/TrinhDuyetLoc.cs) phải khớp chữ ký thật của bản trên máy
  $ky = @()
  $okKy = $true
  foreach ($x in @(@{ Exe = $ChromeExe; Pub = 'O=GOOGLE LLC, L=MOUNTAIN VIEW, S=CALIFORNIA, C=US'; Sp = 'GOOGLE CHROME' }, @{ Exe = $EdgeExe; Pub = 'O=MICROSOFT CORPORATION, L=REDMOND, S=WASHINGTON, C=US'; Sp = 'MICROSOFT EDGE' })) {
    if (-not (Test-Path $x.Exe)) { continue }
    $fi = Get-AppLockerFileInformation -Path $x.Exe
    $pub = [string]$fi.Publisher.PublisherName; $sp = [string]$fi.Publisher.ProductName
    if ($pub -ne $x.Pub -or $sp -ne $x.Sp) { $okKy = $false }
    $ky += "$(Split-Path $x.Exe -Leaf): «$pub» / «$sp»"
  }
  Dat '4.15' 'Chữ ký thật của Chrome/Edge khớp nhà phát hành + sản phẩm AiiGrow ghim' $okKy ($ky -join ' · ')
  $co = VoiHiveCon $KhoaWebCon.Edge { param($k) Get-ItemProperty -LiteralPath $k -ErrorAction SilentlyContinue }
  $cc = CoWebCon
  Dat '4.16' 'Tắt DoH + InPrivate/ẩn danh (Chrome + Edge, hive Con)' ($cc.DnsOverHttpsMode -eq 'off' -and $co.DnsOverHttpsMode -eq 'off' -and $co.InPrivateModeAvailability -eq 1 -and $cc.IncognitoModeAvailability -eq 1) "Chrome DoH=$($cc.DnsOverHttpsMode) Incognito=$($cc.IncognitoModeAvailability) · Edge DoH=$($co.DnsOverHttpsMode) InPrivate=$($co.InPrivateModeAvailability)"

  # 4.17 — mở Chrome THẬT bằng tài khoản Con: trang Ba Mẹ cho phép (example.org) vào được, trang Ba Mẹ chặn (example.com) thì không.
  # Thiết kế 05/11 (L4): Con mới ở «Chỉ app được phép» ⇒ web chặn mọi trang trừ trang được phép (URLBlocklist «*») ⇒ example.org phải được CHO PHÉP rõ.
  if (-not (Test-Path $ChromeExe) -or -not $Chung.MkCon) { Bo '4.17' 'Chrome của Con: trang chặn không vào được' 'không có Chrome / mật khẩu Con'; return }
  [void](Api POST "/api/m/con/$($Chung.ConId)/web/trang" @{ muc = 'example.org'; trangThai = 'cho_phep' } $Chung.TokenBaMe)
  [void](Api POST "/api/m/con/$($Chung.ConId)/web/trang" @{ muc = 'example.com'; trangThai = 'chan' } $Chung.TokenBaMe)
  DongBoNgay
  $coMuc = Cho { (@(MucAiiGrow $KhoaWebCon.Chrome 'URLBlocklist') | Where-Object { $_.GiaTri -eq 'example.com' }) -and (@(MucAiiGrow $KhoaWebCon.Chrome 'URLAllowlist') | Where-Object { $_.GiaTri -eq 'example.org' }) } 120 5
  $cred = New-Object System.Management.Automation.PSCredential($TenCon, $Chung.MkCon)
  # Chạy $exe bằng tài khoản Con (Start-Process -Credential -LoadUserProfile ⇒ HKCU của tiến trình = hive của Con)
  function ChayBangCon($exe, $ts, $nhan) {
    $ra = Join-Path $ThuMucCong "$nhan.out.txt"; $loi = Join-Path $ThuMucCong "$nhan.err.txt"
    Remove-Item $ra, $loi -Force -ErrorAction SilentlyContinue
    try {
      $pr = Start-Process -FilePath $exe -ArgumentList $ts -Credential $cred -LoadUserProfile -WorkingDirectory $ThuMucCong -RedirectStandardOutput $ra -RedirectStandardError $loi -WindowStyle Hidden -PassThru
      # tiến trình của tài khoản khác: không chắc mở được handle để WaitForExit ⇒ thăm dò theo Id (≤ 90 giây) rồi giết cả cây nếu còn
      for ($i = 0; $i -lt 45; $i++) { if (-not (Get-Process -Id $pr.Id -ErrorAction SilentlyContinue)) { break }; Start-Sleep -Seconds 2 }
      if (Get-Process -Id $pr.Id -ErrorAction SilentlyContinue) { & taskkill.exe /PID $pr.Id /T /F 2>&1 | Out-Null }
      $maThoat = '?'; try { $maThoat = $pr.ExitCode } catch { }
      $txt = if (Test-Path $ra) { Get-Content $ra -Raw -ErrorAction SilentlyContinue } else { '' }
      $err = if (Test-Path $loi) { (Get-Content $loi -Raw -ErrorAction SilentlyContinue) } else { '' }
      [pscustomobject]@{ Ma = $maThoat; Dom = [string]$txt; Loi = ([string]$err -replace "`r?`n", ' '); Ngoai = $null }
    } catch { [pscustomobject]@{ Ma = -1; Dom = ''; Loi = ''; Ngoai = $_.Exception.Message } }
  }
  function ChromeCuaCon($url, $nhan) {
    $ud = Join-Path $ThuMucCong ("ud-" + $nhan)
    ChayBangCon $ChromeExe @('--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', "--user-data-dir=$ud", '--virtual-time-budget=5000', '--dump-dom', $url) $nhan
  }
  # mount tạm AiiE2E_Con còn ⇒ -LoadUserProfile không nạp được NTUSER.DAT ⇒ Con vào hồ sơ TẠM (HKCU trống) ⇒ 4.17 đỏ giả: gỡ, không được thì BỎ có lý do
  if (-not (GoNapE2E)) { Bo '4.17' 'Chrome của Con: trang chặn không vào được' 'hive tạm HKU\AiiE2E_Con của harness không gỡ nạp được (NTUSER.DAT của Con bị khoá ⇒ hồ sơ tạm)'; return }
  # Chẩn đoán (ghi log): hive nào đang nạp; tiến trình của Con thấy USERPROFILE (hồ sơ tạm?) + chính sách Chrome trong HKCU gì
  Log ("4.17 HKU trước khi chạy Chrome: " + ((Get-ChildItem Registry::HKEY_USERS -ErrorAction SilentlyContinue | ForEach-Object { $_.PSChildName }) -join ', '))
  $dg = ChayBangCon (Join-Path $env:WINDIR 'System32\cmd.exe') @('/c', 'whoami & echo UP=%USERPROFILE% & reg query HKCU\Software\Policies\Google\Chrome /s') 'diag'
  Log ("4.17 cmd của Con: mã $($dg.Ma) $($dg.Ngoai) · " + ($dg.Dom -replace '\s+', ' ') + " · err " + $dg.Loi)
  $mo = ChromeCuaCon 'https://example.org/' 'mo'
  $chan = ChromeCuaCon 'https://example.com/' 'chan'
  $vaoDuoc = $mo.Dom -match 'Example Domain'
  # «bị chặn» phải là lỗi CHẶN THẬT của Chrome (ERR_BLOCKED_BY_ADMINISTRATOR) — lần chạy hỏng / hết giờ / DOM rỗng không được tính là chặn.
  # Headless (--dump-dom) không dump trang lỗi: DOM rỗng + stderr «Page load failed: net::ERR_BLOCKED_BY_ADMINISTRATOR» (headless_command_handler)
  $loiChan = ($chan.Dom -match 'BLOCKED_BY_ADMINISTRATOR') -or ($chan.Loi -match 'ERR_BLOCKED_BY_ADMINISTRATOR')
  $biChan = ($chan.Dom -notmatch 'Example Domain') -and $loiChan
  $ddChan = [string]($chan.Dom -replace '\s+', ' ')
  $ct = "mục example.com (chặn) + example.org (cho phép) trong hive: $([bool]$coMuc) · example.org (mở): mã $($mo.Ma), $($mo.Dom.Length) ký tự, «Example Domain»=$vaoDuoc $($mo.Ngoai) · example.com (chặn): mã $($chan.Ma), $($chan.Dom.Length) ký tự, «Example Domain»=$($chan.Dom -match 'Example Domain'), ERR_BLOCKED=$loiChan $($chan.Ngoai) · đầu DOM chặn: $($ddChan.Substring(0, [Math]::Min(160, $ddChan.Length))) · stderr: $(($chan.Loi + ' ' + $mo.Loi).Substring(0, [Math]::Min(300, ($chan.Loi + ' ' + $mo.Loi).Length)))"
  Dat '4.17' 'Chrome chạy bằng tài khoản Con: trang Ba Mẹ cho phép vào được, trang Ba Mẹ chặn thì không' ($vaoDuoc -and $biChan) $ct
}

# ------------------------------------------------------------------ KB11 — Ba Mẹ thêm / bỏ app lấy từ DANH SÁCH APP THẬT của máy (25/10; 15/11 #262 danh sách trắng)
# Agent quét app đã cài (registry / Start Menu / Store) ⇒ POST /api/device/ung-dung; Ba Mẹ đọc GET /api/m/may/<id>/ung-dung, THÊM một app thật vào
# «Không tính phút» ⇒ allowedApps có exe đó ⇒ luật AppLocker «Deny * cho SID Con» có ngoại lệ *\<exe>; «bỏ khỏi danh sách» ⇒ ngoại lệ mất (không mở được).
# (Bỏ «Chặn» / blockedApps / luật Deny theo băm — #262.)
# Chạy app thật dưới phiên Con: BỎ (runner không có phiên đăng nhập của Con — README).
KichBan 'KB11' 'Thêm / bỏ app chọn từ danh sách app thật của máy (danh sách trắng)' {
  if (-not $Chung.MayId -or -not $Chung.CoSid) { Bo 'KB11' 'Chặn app thật' 'chưa có máy / chưa gắn tài khoản Con (KB4)'; return }
  $t = Get-Date
  $ds = @(Cho { $r = Api GET "/api/m/may/$($Chung.MayId)/ung-dung" $null $Chung.TokenBaMe; $d = @($r.ds); if ($d.Count) { $d } } 300 10)
  $giay = [int]((Get-Date) - $t).TotalSeconds
  $nguon = (@($ds | Group-Object nguon) | ForEach-Object { "$($_.Name)=$($_.Count)" }) -join ' '
  Dat '11.1' 'Máy chủ có danh sách app thật của máy (agent gửi /ung-dung)' ($ds.Count -gt 0) "$($ds.Count) app sau $giay giây · $nguon"
  if (-not $ds.Count) { return }
  # Chọn một app Win32 thật có trên runner windows-latest: ưu tiên Firefox / Notepad++ / 7-Zip / Git Bash, không thì app exe đầu tiên ở Program Files
  $uuTien = @('firefox.exe', 'notepad++.exe', '7zfm.exe', 'git-bash.exe')
  $app = $null
  foreach ($m in $uuTien) { $app = @($ds | Where-Object { $_.muc -eq $m -and $_.duongDan -and (Test-Path -LiteralPath $_.duongDan) })[0]; if ($app) { break } }
  if (-not $app) { $app = @($ds | Where-Object { $_.khoa -like 'exe:*' -and $_.duongDan -like '*\Program Files*' -and (Test-Path -LiteralPath $_.duongDan) } | Sort-Object khoa)[0] }
  Dat '11.2' 'Chọn một app thật trong danh sách' ([bool]$app) ("chọn «{0}» muc {1} · {2} · thuMuc {3} · nguon {4}" -f $app.ten, $app.muc, $app.duongDan, $app.thuMuc, $app.nguon)
  if (-not $app) { return }
  $Chung.AppChan = $app
  $dat = Api POST "/api/m/may/$($Chung.MayId)/ung-dung/dat" @{ khoa = $app.khoa; trangThai = 'khong_tinh_phut' } $Chung.TokenBaMe
  Dat '11.3' 'Ba Mẹ thêm app đó vào «Không tính phút» (ung-dung/dat)' ([bool]$dat) (ConvertTo-Json $dat -Compress -Depth 4)
  DongBoNgay
  $exe = [System.IO.Path]::GetFileName([string]$app.duongDan).ToLowerInvariant()
  $ngoaiLe = "*\$exe"   # #727: luật «<thư mục cài đã quét>\*» chứa exe của app cũng tính; đã quét app thì KHÔNG còn luật tên «*\firefox.exe» (chỉ khi chưa quét)
  function CoNgoaiLe { @(LuatAiiGrow (AppLocker) $Chung.SidCon | Where-Object { $_.Action -eq 'Deny' -and @($_.SelectNodes('.//Exceptions/FilePathCondition') | Where-Object { ($_.Path.EndsWith('\*') -and ([string]$app.duongDan).StartsWith($_.Path.Substring(0, $_.Path.Length - 1), [StringComparison]::OrdinalIgnoreCase)) }).Count }).Count -gt 0 }
  $co = Cho { CoNgoaiLe } 180 5
  Dat '11.4' "AppLocker «chỉ app trong danh sách» cho SID Con có ngoại lệ $ngoaiLe (app trong danh sách mở được)" ([bool]$co) ("{0} luật Deny AiiGrow của Con" -f @(LuatAiiGrow (AppLocker) $Chung.SidCon | Where-Object { $_.Action -eq 'Deny' }).Count)
  [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/dat" @{ khoa = $app.khoa; trangThai = 'chan' } $Chung.TokenBaMe)   # «chan» cũ = bỏ khỏi danh sách
  DongBoNgay
  $bo = Cho { -not (CoNgoaiLe) } 180 5
  Dat '11.5' "Bỏ app khỏi danh sách ⇒ ngoại lệ $ngoaiLe mất (ngoài danh sách không mở)" ([bool]$bo) "còn ngoại lệ: $(CoNgoaiLe)"
  Bo '11.6' 'AppLocker có luật Deny theo thư mục cài' '15/11 (#262): bỏ «Chặn» — máy chủ luôn gửi blockedApps rỗng, chặn bằng danh sách trắng'
  Dat '11.7' 'Luật quản trị giả vẫn còn' (@(LuatQuanTri (AppLocker)).Count -eq 1) "$(@(LuatQuanTri (AppLocker)).Count) luật"
  Bo '11.8' "Chạy $($app.muc) dưới phiên Con ⇒ bị chặn / bị đóng" 'runner không có phiên đăng nhập của Con (xem README) — đã kiểm luật AppLocker ở 11.4–11.6'
  # trả lại như trước để KB5–KB9 không mang luật chặn app này
  try { [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/dat" @{ khoa = $app.khoa; trangThai = 'bo' } $Chung.TokenBaMe); DongBoNgay } catch { Log "bỏ chặn app KB11 lỗi: $($_.Exception.Message)" }
}

# Từ W3 (06/11, L13) máy dùng chung CHƯA có bé đăng nhập luôn ở màn «Ai đang dùng máy?» (khoá chon_ten + AppLocker, kể cả «Mở hết»/mở lại — DangNhapView.ApDung).
# KB6 trở đi chạy với bé đã vào máy (như máy thật sau khi bé chọn tên). Runner không có khay nên không gõ tên + PIN được ⇒ báo máy chủ «bé vào máy» bằng token máy (đúng lời gọi khay làm) rồi ghi trạng thái «bé đang dùng» vào cấu hình.
function BeVaoMay {
  $cfg = DocConfig
  [void](Api POST '/api/device/dang-nhap-be' @{ con = $Chung.ConId; pin = '2580' } $cfg.token)
  Stop-Service $Svc -Force
  $json = DocConfigJson
  $tu = (Get-Date).ToUniversalTime().ToString('o')
  $dn = '"dangNhap":{"loai":"con","conId":"' + $Chung.ConId + '","tenCon":"Con E2E","tu":"' + $tu + '"'
  # cấu hình mới cài: dangNhap chỉ có «loai»: «chua» (mọi trường khác null ⇒ không ghi) ⇒ thay đúng một chỗ; không khớp ⇒ dừng rõ, không ghi JSON hỏng
  $re = [regex]::new('"dangNhap":\{"loai":"[a-z_]*"')
  if (-not $re.IsMatch($json)) { Start-Service $Svc; throw 'BeVaoMay: config không có khối dangNhap dạng {"loai":...} — sửa regex' }
  $json = $re.Replace($json, [System.Text.RegularExpressions.MatchEvaluator]{ param($m) $dn }, 1)
  $null = ConvertFrom-Json $json   # còn đọc được
  GhiConfigJson $json
  Start-Service $Svc
  [void](Cho { DangChay } 30 2)
  [void](Cho { (TrangThai).nguoiDung -eq 'con' } 60 2)
}

# ------------------------------------------------------------------ CB — phần «app-la» / «bo-cai» không chạy KB4 / KB5 ⇒ đưa máy về đúng trạng thái hai kịch bản đó để lại
if ($Phan -and $Phan -ne 'chinh') {
  KichBan 'CB' 'Chuẩn bị máy đang chặn thật, đã gắn tài khoản Con' {
    if (-not $Chung.MayId) { throw 'chưa có máy (KB3)' }
    [void](Api POST "/api/m/con/$($Chung.ConId)/che-do" @{ cheDo = 'theo_danh_sach' } $Chung.TokenBaMe)
    [void](Api POST "/api/m/may/$($Chung.MayId)/che-do" @{ cheDo = 'chan' } $Chung.TokenBaMe)
    foreach ($k in $KhoaWeb.Values) { Remove-ItemProperty -Path "$k\URLBlocklist" -Name '1' -ErrorAction SilentlyContinue }   # như KB4.12
    $luat = @(GanTaiKhoanCon | Where-Object { $_ })
    $st = TrangThai
    $Chung.CoSid = $luat.Count -gt 0 -and $st.cheDo -eq 'chan'
    Dat 'CB.1' 'Máy chặn thật, AppLocker có luật cho tài khoản Con' $Chung.CoSid "$($luat.Count) luật · cheDo $($st.cheDo) mode $($st.mode)"
    if ($Phan -eq 'bo-cai') { BeVaoMay; $nd = (TrangThai).nguoiDung; Dat 'CB.2' 'Bé đã vào máy (như sau KB5)' ($nd -eq 'con') "nguoiDung $nd" }
  }
}

# ------------------------------------------------------------------ KB12 — #1506: app ký số cài trong AppData của Con, exe thật nằm ở thư mục con theo bản và KHÔNG ghi tên sản phẩm
# (kiểu Zalo). App giả tự biên dịch + tự ký, không tải app thật. Đã cho app ⇒ cả hai exe mở được; exe khác người ký / không ký trong cùng thư mục vẫn bị chặn; bỏ app ⇒ chặn hết.
KichBan 'KB12' 'App ký số trong AppData của Con: mở được lâu dài, tệp lạ cùng thư mục vẫn bị chặn (#1506)' {
  $hoSo = if ($Chung.SidCon) { [string](Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$($Chung.SidCon)" -ErrorAction SilentlyContinue).ProfileImagePath }
  $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  if (-not $Chung.MayId -or -not $Chung.CoSid -or -not $hoSo -or -not (Test-Path $hoSo) -or -not (Test-Path $csc)) { Bo 'KB12' 'App ký số trong AppData' "chưa có máy / hồ sơ của Con («$hoSo») / csc"; return }
  $goc = Join-Path $hoSo 'AppData\Local\Programs\AppKyE2E'
  $chinh = Join-Path $goc 'appkye2e.exe'; $ban = Join-Path $goc 'AppKyE2E-1.2.3\appkye2e.exe'
  $khac = Join-Path $goc 'khac\appkye2e.exe'; $khongKy = Join-Path $goc 'khongky\appkye2e.exe'
  $khoaGo = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AppKyE2E'
  $chungChi = @()
  function QuyetDinh12($duong) {
    $f = Join-Path $ThuMucLog 'applocker-kb12.xml'
    (Get-AppLockerPolicy -Effective -Xml) | Out-File -Encoding utf8 $f
    [string](Test-AppLockerPolicy -XmlPolicy $f -Path $duong -User $TenCon).PolicyDecision
  }
  try {
    foreach ($d in @($chinh, $ban, $khac, $khongKy)) { New-Item -ItemType Directory -Force (Split-Path $d) | Out-Null }
    $ma1 = Join-Path $ThuMucLog 'kb12-sp.cs'; $ma2 = Join-Path $ThuMucLog 'kb12.cs'
    Set-Content -Encoding utf8 $ma1 '[assembly: System.Reflection.AssemblyProduct("App Ky E2E")] class P { static void Main() { } }'
    Set-Content -Encoding utf8 $ma2 'class P { static void Main() { } }'
    & $csc /nologo /target:exe "/out:$chinh" $ma1 | Out-Null
    & $csc /nologo /target:exe "/out:$ban" $ma2 | Out-Null
    # tệp lạ có nội dung riêng, không phải bản chép của app (bản chép y hệt có cùng băm với app đã cho)
    foreach ($d in @(@($khac, 'khac'), @($khongKy, 'khong ky'))) {
      $maLa = Join-Path $ThuMucLog 'kb12-la.cs'; Set-Content -Encoding utf8 $maLa ('class P { static void Main() { System.Console.WriteLine("' + $d[1] + '"); } }')
      & $csc /nologo /target:exe "/out:$($d[0])" $maLa | Out-Null
    }
    foreach ($h in @('A', 'B')) {
      $c = New-SelfSignedCertificate -Type CodeSigningCert -Subject "CN=E2E Hang $h, O=E2E Hang $h, L=Ha Noi, C=VN" -CertStoreLocation 'Cert:\LocalMachine\My' -NotAfter (Get-Date).AddDays(2)
      $chungChi += $c
      $kho = New-Object System.Security.Cryptography.X509Certificates.X509Store('Root', 'LocalMachine'); $kho.Open('ReadWrite'); $kho.Add($c); $kho.Close()
    }
    $kyTot = @($chinh, $ban | ForEach-Object { (Set-AuthenticodeSignature -FilePath $_ -Certificate $chungChi[0] -HashAlgorithm SHA256).Status }) + (Set-AuthenticodeSignature -FilePath $khac -Certificate $chungChi[1] -HashAlgorithm SHA256).Status
    $sp = [string](Get-Item $ban).VersionInfo.ProductName
    Dat '12.1' 'Dựng app giả: ký số hợp lệ, exe theo bản không ghi tên sản phẩm' (@($kyTot | Where-Object { "$_" -ne 'Valid' }).Count -eq 0 -and -not $sp.Trim()) "chữ ký: $($kyTot -join ',') · sản phẩm exe theo bản: «$sp»"
    New-Item -Path $khoaGo -Force | Out-Null
    foreach ($x in @(@('DisplayName', 'App Ky E2E'), @('Publisher', 'E2E Hang A'), @('DisplayIcon', $chinh), @('InstallLocation', $goc), @('UninstallString', "$chinh /go"))) { Set-ItemProperty -Path $khoaGo -Name $x[0] -Value $x[1] }
    [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/lam-moi" @{} $Chung.TokenBaMe)
    DongBoNgay
    $app = Cho { @((Api GET "/api/m/may/$($Chung.MayId)/ung-dung" $null $Chung.TokenBaMe).ds | Where-Object { $_.muc -eq 'appkye2e.exe' })[0] } 240 10
    Dat '12.2' 'Agent thấy app trong AppData của Con' ([bool]$app) "$($app.duongDan)"
    if (-not $app) { return }
    Dat '12.3' 'Chưa cho ⇒ cả hai exe bị chặn' ((QuyetDinh12 $chinh) -like 'Denied*' -and (QuyetDinh12 $ban) -like 'Denied*') "$(QuyetDinh12 $chinh) / $(QuyetDinh12 $ban)"
    [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/dat" @{ khoa = $app.khoa; trangThai = 'khong_tinh_phut' } $Chung.TokenBaMe)
    DongBoNgay
    # nhìn mỗi nửa giây: exe không ký cùng thư mục không được mở lúc nào trong khi luật của app đang được áp
    $tu = Get-Date; $mo = $false
    function NhinKhongKy12 { if ((QuyetDinh12 $khongKy) -notlike 'Denied*') { $g = [math]::Round(((Get-Date) - $tu).TotalSeconds, 1); if ($null -eq $script:hoTu12) { $script:hoTu12 = $g }; $script:hoDen12 = $g; $true } else { $false } }
    $script:hoTu12 = $null; $script:hoDen12 = $null
    while (-not $mo -and ((Get-Date) - $tu).TotalSeconds -lt 300) { [void](NhinKhongKy12); $mo = (QuyetDinh12 $chinh) -eq 'Allowed' -and (QuyetDinh12 $ban) -eq 'Allowed'; if (-not $mo) { Start-Sleep -Milliseconds 500 } }
    $moSau = [math]::Round(((Get-Date) - $tu).TotalSeconds, 1)
    Dat '12.4' 'Đã cho ⇒ exe chính và exe theo bản (không tên sản phẩm) đều mở được' ([bool]$mo) "$(QuyetDinh12 $chinh) / $(QuyetDinh12 $ban)"
    Dat '12.5' 'Cùng thư mục, cùng tên tệp: exe khác người ký và exe không ký vẫn bị chặn' ((QuyetDinh12 $khac) -like 'Denied*' -and (QuyetDinh12 $khongKy) -like 'Denied*') "khác người ký: $(QuyetDinh12 $khac) · không ký: $(QuyetDinh12 $khongKy)"
    while ((NhinKhongKy12) -and ((Get-Date) - $tu).TotalSeconds -lt 420) { Start-Sleep -Milliseconds 500 }
    Dat '12.8' 'Từ lúc Ba Mẹ thêm app tới lúc xét xong người ký: exe không ký cùng thư mục không mở được lúc nào' ($null -eq $script:hoTu12) "app mở được sau $moSau giây · exe không ký mở được từ giây «$($script:hoTu12)» tới giây «$($script:hoDen12)»"
    Restart-Service $Svc -Force; [void](Cho { DangChay } 60 2); Start-Sleep -Seconds 45
    Dat '12.6' 'Dịch vụ khởi động lại ⇒ app vẫn mở được, tệp lạ vẫn bị chặn' ((QuyetDinh12 $chinh) -eq 'Allowed' -and (QuyetDinh12 $ban) -eq 'Allowed' -and (QuyetDinh12 $khac) -like 'Denied*' -and (QuyetDinh12 $khongKy) -like 'Denied*') "$(QuyetDinh12 $chinh) / $(QuyetDinh12 $ban) · tệp lạ $(QuyetDinh12 $khac) / $(QuyetDinh12 $khongKy)"
    [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/dat" @{ khoa = $app.khoa; trangThai = 'bo' } $Chung.TokenBaMe)
    DongBoNgay
    $dong = Cho { (QuyetDinh12 $chinh) -like 'Denied*' -and (QuyetDinh12 $ban) -like 'Denied*' } 180 5
    Dat '12.7' 'Ba Mẹ bỏ app ⇒ cả hai exe bị chặn lại' ([bool]$dong) "$(QuyetDinh12 $chinh) / $(QuyetDinh12 $ban)"
  } finally {
    Remove-Item $khoaGo -Recurse -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $goc -Recurse -Force -ErrorAction SilentlyContinue
    foreach ($c in $chungChi) { Remove-Item "Cert:\LocalMachine\Root\$($c.Thumbprint)", "Cert:\LocalMachine\My\$($c.Thumbprint)" -Force -ErrorAction SilentlyContinue }
  }
}

# ------------------------------------------------------------------ KB14 — #1506: thư mục khác mang cùng tên tệp với app đã cho ⇒ chỉ mở khi đúng người ký; app không ký chỉ mở thư mục có lúc Ba Mẹ cho
# Mọi exe là tệp riêng (nội dung khác nhau). Chỉ chấm khi máy đã xét xong thư mục mới (có trong cấu hình, sau lượt quét), rồi chấm lại sau khi dịch vụ khởi động lại và quét thêm một lượt.
KichBan 'KB14' 'Thư mục khác mang tên app đã cho: chỉ mở khi đúng app đó (#1506)' {
  $hoSo = if ($Chung.SidCon) { [string](Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$($Chung.SidCon)" -ErrorAction SilentlyContinue).ProfileImagePath }
  $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  if (-not $Chung.MayId -or -not $Chung.CoSid -or -not $hoSo -or -not (Test-Path $hoSo) -or -not (Test-Path $csc)) { Bo 'KB14' 'Thư mục khác mang tên app đã cho' "chưa có máy / hồ sơ của Con («$hoSo») / csc"; return }
  $local = Join-Path $hoSo 'AppData\Local\Programs'
  $uCu = Join-Path $local 'KhongKy14\khongky14.exe'; $uMoi = Join-Path $local 'KhongKy14Moi\khongky14.exe'
  $kCu = Join-Path $env:ProgramFiles 'CoKy14\coky14.exe'; $kKhac = Join-Path $local 'CoKy14Khac\coky14.exe'; $kCung = Join-Path $local 'CoKy14Cung\coky14.exe'
  $tk = Join-Path $local 'TuKy14\tuky14.exe'; $tkLa = Join-Path $local 'TuKy14\la14.exe'
  $gocGo = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall'
  $khoa14 = @(); $cc14 = @()
  function QuyetDinh14($duong) {
    $f = Join-Path $ThuMucLog 'applocker-kb14.xml'
    (Get-AppLockerPolicy -Effective -Xml) | Out-File -Encoding utf8 $f
    [string](Test-AppLockerPolicy -XmlPolicy $f -Path $duong -User $TenCon).PolicyDecision
  }
  function Dung14($duong, $chu, $sp, $chungChi) {
    New-Item -ItemType Directory -Force (Split-Path $duong) | Out-Null
    $f = Join-Path $ThuMucLog 'kb14.cs'
    Set-Content -Encoding utf8 $f ('[assembly: System.Reflection.AssemblyProduct("' + $sp + '")] class P { static void Main() { System.Console.WriteLine("' + $chu + '"); } }')
    & $csc /nologo /target:exe "/out:$duong" $f | Out-Null
    if ($chungChi) { [void](Set-AuthenticodeSignature -FilePath $duong -Certificate $chungChi -HashAlgorithm SHA256) }
  }
  function Quet14 { [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/lam-moi" @{} $Chung.TokenBaMe); DongBoNgay }
  function Khai14($ten, $exe) {
    New-Item -Path "$gocGo\$ten" -Force | Out-Null
    foreach ($v in @(@('DisplayName', $ten), @('Publisher', "E2E $ten"), @('DisplayIcon', $exe), @('InstallLocation', (Split-Path $exe)), @('UninstallString', "$exe /go"))) { Set-ItemProperty -Path "$gocGo\$ten" -Name $v[0] -Value $v[1] }
  }
  # máy đã quét và xét xong thư mục này: dịch vụ chỉ ghi «tên|thư mục» vào cấu hình sau khi xét người ký
  function DaXet14($exe) { $d = "$(Split-Path -Leaf $exe)|$(Split-Path $exe)"; @(@((DocConfig).thuMucTheoTen) | Where-Object { "$_".TrimEnd('\') -eq $d }).Count -gt 0 }
  # máy đã KẾT LUẬN không nhận thư mục này là của app đã cho (khác với «đang chờ xét»: khi đó thư mục không có trong danh sách này)
  function XinRieng14($exe) { $d = Split-Path $exe; @(@((DocConfig).thuMucXinRieng) | Where-Object { "$_".TrimEnd('\') -eq $d }).Count -gt 0 }
  function TheoNguoiKy14($exe) { $d = Split-Path $exe; @(@((DocConfig).hoSoAppKy) | Where-Object { "$($_.thuMuc)".TrimEnd('\') -eq $d -and @($_.exe).Count -gt 0 }).Count -gt 0 }
  function KetLuan14($exe) { if (XinRieng14 $exe) { 'app khác' } elseif (TheoNguoiKy14 $exe) { 'đúng người ký' } elseif (DaXet14 $exe) { 'đang chờ xét' } else { 'chưa quét' } }
  function Cho14($muc, $exe, [switch]$KhongDoiMo) {
    $a = Cho { @((Api GET "/api/m/may/$($Chung.MayId)/ung-dung" $null $Chung.TokenBaMe).ds | Where-Object { $_.muc -eq $muc })[0] } 240 10
    if (-not $a) { return $false }
    $script:duyet14 += $a.khoa
    [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/dat" @{ khoa = $a.khoa; trangThai = 'khong_tinh_phut' } $Chung.TokenBaMe); DongBoNgay
    if ($KhongDoiMo) { return $true }
    [bool](Cho { (QuyetDinh14 $exe) -eq 'Allowed' } 240 5)
  }
  # mọi lần nhìn trong 40 giây đều đúng (không chấm một thời điểm)
  function Giu14([scriptblock]$dung) { foreach ($i in 1..8) { if (-not (& $dung)) { return $false }; Start-Sleep -Seconds 5 }; $true }
  $script:duyet14 = @(); $script:mucTk14 = $null
  try {
    foreach ($h in @('D', 'E')) {
      $c = New-SelfSignedCertificate -Type CodeSigningCert -Subject "CN=E2E Hang $h, O=E2E Hang $h, L=Ha Noi, C=VN" -CertStoreLocation 'Cert:\LocalMachine\My' -NotAfter (Get-Date).AddDays(2)
      $cc14 += $c
      $kho = New-Object System.Security.Cryptography.X509Certificates.X509Store('Root', 'LocalMachine'); $kho.Open('ReadWrite'); $kho.Add($c); $kho.Close()
    }
    Dung14 $uCu 'mot' 'Khong Ky 14' $null; Dung14 $kCu 'mot' 'Co Ky 14' $cc14[0]
    Khai14 'KhongKy14' $uCu; Khai14 'CoKy14' $kCu; $khoa14 += 'KhongKy14', 'CoKy14'
    Quet14
    $moU = Cho14 'khongky14.exe' $uCu; $moK = Cho14 'coky14.exe' $kCu
    Dat '14.1' 'Ba Mẹ cho hai app (một không ký, một có ký ở Program Files) ⇒ mở được' ($moU -and $moK) "không ký: $(QuyetDinh14 $uCu) · có ký: $(QuyetDinh14 $kCu)"
    if (-not ($moU -and $moK)) { return }

    Dung14 $uMoi 'hai' 'Khong Ky 14' $null; Dung14 $kKhac 'hai' 'Co Ky 14' $cc14[1]; Dung14 $kCung 'ba' 'Co Ky 14' $cc14[0]
    Khai14 'KhongKy14Moi' $uMoi; Khai14 'CoKy14Khac' $kKhac; Khai14 'CoKy14Cung' $kCung; $khoa14 += 'KhongKy14Moi', 'CoKy14Khac', 'CoKy14Cung'
    $bam14 = @($uCu, $uMoi, $kCu, $kKhac, $kCung | ForEach-Object { (Get-FileHash -Algorithm SHA256 $_).Hash } | Select-Object -Unique).Count
    Quet14
    $xet = Cho { (DaXet14 $uMoi) -and (XinRieng14 $uMoi) -and (XinRieng14 $kKhac) -and (TheoNguoiKy14 $kCung) } 300 5
    $cung = Cho { (QuyetDinh14 $kCung) -eq 'Allowed' } 120 5
    function Tom14 { "không ký, thư mục mới: $(QuyetDinh14 $uMoi) · khác người ký: $(QuyetDinh14 $kKhac) · cùng người ký: $(QuyetDinh14 $kCung) · app đã cho: $(QuyetDinh14 $uCu) / $(QuyetDinh14 $kCu)" }
    $chan = { (QuyetDinh14 $uMoi) -like 'Denied*' -and (QuyetDinh14 $kKhac) -like 'Denied*' }
    $dung = { (QuyetDinh14 $uCu) -eq 'Allowed' -and (QuyetDinh14 $kCu) -eq 'Allowed' -and (QuyetDinh14 $kCung) -eq 'Allowed' }
    Dat '14.2' 'Máy kết luận thư mục mới trùng tên là app khác (không phải đang chờ): tệp không ký và tệp khác người ký bị chặn' ([bool]$xet -and $bam14 -eq 5 -and (Giu14 $chan)) "không ký: $(KetLuan14 $uMoi) · khác người ký: $(KetLuan14 $kKhac) · cùng người ký: $(KetLuan14 $kCung) · $bam14 tệp khác nhau · $(Tom14)"
    Dat '14.3' 'Bản cùng người ký ở thư mục khác và hai app đã cho vẫn mở được' ([bool]$cung -and (& $dung)) (Tom14)

    Restart-Service $Svc -Force; [void](Cho { DangChay } 60 2); Quet14; Start-Sleep -Seconds 60
    Dat '14.4' 'Dịch vụ khởi động lại và quét lại ⇒ kết quả như trước' ((Giu14 $chan) -and (& $dung) -and (XinRieng14 $uMoi) -and (XinRieng14 $kKhac)) "$(KetLuan14 $uMoi) / $(KetLuan14 $kKhac) · $(Tom14)"

    # app Ba Mẹ cho mà Windows không tin chữ ký (chứng chỉ tự ký, không đưa vào gốc tin cậy): không mở cả thư mục, không bắt con đợi mãi; con xin đúng tệp là dùng được
    $ccF = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=E2E Hang F, O=E2E Hang F, L=Ha Noi, C=VN' -CertStoreLocation 'Cert:\LocalMachine\My' -NotAfter (Get-Date).AddDays(2); $cc14 += $ccF
    Dung14 $tk 'tu ky' 'Tu Ky 14' $ccF; Dung14 $tkLa 'la' 'La 14' $null
    $tt = [string](Get-AuthenticodeSignature $tk).Status
    Khai14 'TuKy14' $tk; $khoa14 += 'TuKy14'
    Quet14
    $choTk = Cho14 'tuky14.exe' $tk -KhongDoiMo
    $klTk = Cho { XinRieng14 $tk } 240 5
    Dat '14.5' 'App đã cho mà chữ ký không tin được ⇒ kết luận ngay, không mở cả thư mục' ($choTk -and $tt -notin @('Valid', 'NotSigned') -and [bool]$klTk -and (Giu14 { (QuyetDinh14 $tk) -like 'Denied*' -and (QuyetDinh14 $tkLa) -like 'Denied*' })) "chữ ký: $tt · $(KetLuan14 $tk) · app $(QuyetDinh14 $tk) · tệp khác cùng thư mục $(QuyetDinh14 $tkLa)"
    # runner không có phiên của Con ⇒ ghi lần bị chặn vào cấu hình như dịch vụ ghi (như KB13), rồi gửi lời xin bằng token máy
    $shaTk = (Get-FileHash -Algorithm SHA256 $tk).Hash.ToLowerInvariant(); $tepTk = Get-Item $tk
    Stop-Service $Svc -Force
    $json = DocConfigJson
    $muc = ConvertTo-Json -Compress @{ ten = 'tuky14.exe'; duongDan = $tk; dai = $tepTk.Length; suaUtc = $tepTk.LastWriteTimeUtc.ToString('o'); luc = (Get-Date).ToUniversalTime().ToString('o'); sha256 = $shaTk }
    $json = if ($json -match '"tepBiChan":\[\]') { $json.Replace('"tepBiChan":[]', '"tepBiChan":[' + $muc + ']') } elseif ($json -match '"tepBiChan":\[') { $json.Replace('"tepBiChan":[', '"tepBiChan":[' + $muc + ',') } else { '{"tepBiChan":[' + $muc + '],' + $json.TrimStart().Substring(1) }
    $null = ConvertFrom-Json $json
    GhiConfigJson $json
    Start-Service $Svc; [void](Cho { DangChay } 60 2)
    $xinTk = Api POST '/api/device/xin-duyet' @{ muc = 'tuky14.exe'; ten = 'Tu Ky 14'; sha256 = $shaTk; kyBoi = '' } (DocConfig).token
    $script:mucTk14 = $xinTk.muc
    [void](Api POST "/api/m/yeu-cau/$($xinTk.id)/dong-y" @{ nhom = 'khong_tinh_phut' } $Chung.TokenBaMe); DongBoNgay
    $moTk = Cho { (QuyetDinh14 $tk) -eq 'Allowed' } 240 5
    Dat '14.6' 'Con xin đúng tệp đó, Ba Mẹ đồng ý ⇒ mở được; tệp khác cùng thư mục vẫn bị chặn' ($xinTk.trang_thai -eq 'cho' -and [bool]$moTk -and (Giu14 { (QuyetDinh14 $tk) -eq 'Allowed' -and (QuyetDinh14 $tkLa) -like 'Denied*' })) "lời xin: $($xinTk.trang_thai) · app $(QuyetDinh14 $tk) · tệp khác $(QuyetDinh14 $tkLa)"
  } finally {
    BatLaiDichVu
    foreach ($k in $script:duyet14) { try { [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/dat" @{ khoa = $k; trangThai = 'bo' } $Chung.TokenBaMe) } catch { Log "bỏ app KB14 lỗi: $($_.Exception.Message)" } }
    if ($script:mucTk14) { try { [void](Api POST "/api/m/con/$($Chung.ConId)/danh-sach/bo" @{ muc = @($script:mucTk14) } $Chung.TokenBaMe) } catch { Log "bỏ tệp KB14 lỗi: $($_.Exception.Message)" } }
    foreach ($k in $khoa14) { Remove-Item "$gocGo\$k" -Recurse -Force -ErrorAction SilentlyContinue }
    foreach ($d in @($uCu, $uMoi, $kCu, $kKhac, $kCung, $tk)) { Remove-Item -LiteralPath (Split-Path $d) -Recurse -Force -ErrorAction SilentlyContinue }
    foreach ($c in $cc14) { Remove-Item "Cert:\LocalMachine\Root\$($c.Thumbprint)", "Cert:\LocalMachine\My\$($c.Thumbprint)" -Force -ErrorAction SilentlyContinue }
    try { Quet14 } catch { }
  }
}

# ------------------------------------------------------------------ KB5 — Khoá ngay / mở lại
KichBan 'KB5' 'Khoá ngay rồi mở lại' {
  if (-not $Chung.MayId) { Bo 'KB5' 'Khoá ngay' 'chưa có máy'; return }
  BeVaoMay
  Log "KB5: bé đã vào máy, nguoiDung = $((TrangThai).nguoiDung)"
  [void](Api POST "/api/m/con/$($Chung.ConId)/khoa" @{ khoa = $true } $Chung.TokenBaMe)
  DongBoNgay
  $st = Cho { $x = TrangThai; if ($x.locked -and $x.mode -eq 'khoa') { $x } } 60 3
  $hien = TrangThai
  Dat '5.1' 'Agent báo chế độ khoá' ([bool]$st) "locked $($hien.locked) mode $($hien.mode) lockReason $($hien.lockReason)"
  [void](Api POST "/api/m/con/$($Chung.ConId)/khoa" @{ khoa = $false } $Chung.TokenBaMe)
  DongBoNgay
  $st2 = Cho { $x = TrangThai; if (-not $x.locked -and $x.mode -ne 'khoa') { $x } } 60 3
  $hien = TrangThai
  Dat '5.2' 'Mở lại ⇒ hết khoá' ([bool]$st2) "locked $($hien.locked) mode $($hien.mode)"
  Bo '5.3' 'Màn khoá / ngắt phiên Con' 'runner không có phiên đăng nhập của Con và không có khay (xem README)'
}

# ------------------------------------------------------------------ KB13 — #1506: đồng ý bộ cài chỉ mở đúng app của bộ cài, không mở app khác trùng tên tệp
# Bộ cài + app giả tự biên dịch, tự ký. Runner không có phiên của Con nên lần chặn bộ cài được ghi thẳng vào cấu hình (đúng dạng dịch vụ ghi), lời xin gửi bằng token máy.
KichBan 'KB13' 'Đồng ý bộ cài: app của nó dùng được, tệp mang tên app khác không mở app kia (#1506)' {
  $hoSo = if ($Chung.SidCon) { [string](Get-ItemProperty "HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\ProfileList\$($Chung.SidCon)" -ErrorAction SilentlyContinue).ProfileImagePath }
  $csc = Join-Path $env:WINDIR 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
  if (-not $Chung.MayId -or -not $Chung.CoSid -or -not $hoSo -or -not (Test-Path $hoSo) -or -not (Test-Path $csc)) { Bo 'KB13' 'Đồng ý bộ cài' "chưa có máy / hồ sơ của Con («$hoSo») / csc"; return }
  $local = Join-Path $hoSo 'AppData\Local'
  $dirX = Join-Path $env:ProgramFiles 'XeKhac13'; $x = Join-Path $dirX 'xekhac13.exe'
  $dirChep = Join-Path $local 'Zz13'; $chep = Join-Path $dirChep 'xekhac13.exe'
  $dirApp = Join-Path $local 'Programs\VeTranh13'; $app = Join-Path $dirApp 'vetranh13.exe'
  $dirBo = Join-Path $hoSo 'Downloads'; $bo = Join-Path $dirBo 'vetranh13-setup.exe'
  $goc = 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall'
  $cc = $null
  function QuyetDinh13($duong) {
    $f = Join-Path $ThuMucLog 'applocker-kb13.xml'
    (Get-AppLockerPolicy -Effective -Xml) | Out-File -Encoding utf8 $f
    [string](Test-AppLockerPolicy -XmlPolicy $f -Path $duong -User $TenCon).PolicyDecision
  }
  function KhaiApp13($khoa, $ten, $exe) {
    New-Item -Path "$goc\$khoa" -Force | Out-Null
    foreach ($v in @(@('DisplayName', $ten), @('Publisher', 'E2E Hang C'), @('DisplayIcon', $exe), @('InstallLocation', (Split-Path $exe)), @('UninstallString', "$exe /go"))) { Set-ItemProperty -Path "$goc\$khoa" -Name $v[0] -Value $v[1] }
    [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/lam-moi" @{} $Chung.TokenBaMe); DongBoNgay
    Cho { @((Api GET "/api/m/may/$($Chung.MayId)/ung-dung" $null $Chung.TokenBaMe).ds | Where-Object { "$($_.duongDan)" -eq $exe })[0] } 240 10
  }
  function MucCuaCon13 { $d = Api GET "/api/m/con/$($Chung.ConId)/danh-sach" $null $Chung.TokenBaMe; @(@($d.app.tinhPhut) + @($d.app.khongTinhPhut) | ForEach-Object { $_.muc }) }
  try {
    foreach ($d in @($dirX, $dirChep, $dirApp, $dirBo)) { New-Item -ItemType Directory -Force $d | Out-Null }
    $ma = Join-Path $ThuMucLog 'kb13.cs'; $maBo = Join-Path $ThuMucLog 'kb13-bo.cs'; $maX = Join-Path $ThuMucLog 'kb13-x.cs'
    Set-Content -Encoding utf8 $ma '[assembly: System.Reflection.AssemblyProduct("VeTranh13")] class P { static void Main() { } }'
    Set-Content -Encoding utf8 $maBo '[assembly: System.Reflection.AssemblyProduct("VeTranh13")] class P { static void Main() { System.Console.WriteLine("cai"); } }'
    Set-Content -Encoding utf8 $maX 'class P { static void Main() { System.Console.WriteLine("x"); } }'
    $tam = Join-Path $ThuMucLog 'vetranh13.exe'
    # tệp KHÁC app chính: cùng người ký, cùng tên sản phẩm, tên gốc riêng. Không dùng bản chép của app chính — luật theo người ký nhận đúng app đó ở mọi chỗ, đặt tên nào cũng vậy
    $phu = Join-Path $ThuMucLog 'phu13.exe'; $maPhu = Join-Path $ThuMucLog 'kb13-phu.cs'
    Set-Content -Encoding utf8 $maPhu '[assembly: System.Reflection.AssemblyProduct("VeTranh13")] class P { static void Main() { System.Console.WriteLine("phu"); } }'
    & $csc /nologo /target:exe "/out:$phu" $maPhu | Out-Null
    & $csc /nologo /target:exe "/out:$tam" $ma | Out-Null; & $csc /nologo /target:exe "/out:$bo" $maBo | Out-Null; & $csc /nologo /target:exe "/out:$x" $maX | Out-Null
    $cc = New-SelfSignedCertificate -Type CodeSigningCert -Subject 'CN=E2E Hang C, O=E2E Hang C, L=Ha Noi, C=VN' -CertStoreLocation 'Cert:\LocalMachine\My' -NotAfter (Get-Date).AddDays(2)
    $kho = New-Object System.Security.Cryptography.X509Certificates.X509Store('Root', 'LocalMachine'); $kho.Open('ReadWrite'); $kho.Add($cc); $kho.Close()
    $ky = @($tam, $bo, $phu | ForEach-Object { "$((Set-AuthenticodeSignature -FilePath $_ -Certificate $cc -HashAlgorithm SHA256).Status)" })
    $thayX = KhaiApp13 'XeKhac13' 'Xe Khac 13' $x
    Dat '13.1' 'App khác có sẵn ở Program Files, chưa cho ⇒ bị chặn' (@($ky | Where-Object { $_ -ne 'Valid' }).Count -eq 0 -and [bool]$thayX -and (QuyetDinh13 $x) -like 'Denied*') "chữ ký $($ky -join ',') · $($thayX.duongDan) · $(QuyetDinh13 $x)"

    $sha = (Get-FileHash -Algorithm SHA256 $bo).Hash.ToLowerInvariant(); $tep = Get-Item $bo
    Stop-Service $Svc -Force
    $json = DocConfigJson
    $muc = ConvertTo-Json -Compress @{ ten = 'vetranh13-setup.exe'; duongDan = $bo; dai = $tep.Length; suaUtc = $tep.LastWriteTimeUtc.ToString('o'); luc = (Get-Date).ToUniversalTime().ToString('o'); sha256 = $sha; o = 'E2E Hang C'; tenKy = @('VeTranh13') }
    $json = if ($json -match '"tepBiChan":\[\]') { $json.Replace('"tepBiChan":[]', '"tepBiChan":[' + $muc + ']') } elseif ($json -match '"tepBiChan":\[') { $json.Replace('"tepBiChan":[', '"tepBiChan":[' + $muc + ',') } else { '{"tepBiChan":[' + $muc + '],' + $json.TrimStart().Substring(1) }
    $null = ConvertFrom-Json $json
    GhiConfigJson $json
    Start-Service $Svc; [void](Cho { DangChay } 60 2)
    $xin = Api POST '/api/device/xin-duyet' @{ muc = 'vetranh13-setup.exe'; ten = 'VeTranh13'; sha256 = $sha; kyBoi = 'E2E Hang C' } (DocConfig).token
    [void](Api POST "/api/m/yeu-cau/$($xin.id)/dong-y" @{ nhom = 'khong_tinh_phut' } $Chung.TokenBaMe)
    DongBoNgay
    $moc = Cho { @((DocConfig).mocBoCai | Where-Object { $_.sha256 -eq $sha })[0] } 300 5
    Dat '13.2' 'Ba Mẹ đồng ý bộ cài ⇒ máy ghi mốc các app đang có' ([bool]$moc -and @($moc.daCo) -contains 'muc:xekhac13.exe') "đã có $(@($moc.daCo).Count) mục"
    if (-not $moc) { return }

    Copy-Item $phu $chep -Force
    $thayChep = KhaiApp13 'Zz13' 'Zz Muoi Ba' $chep
    Start-Sleep -Seconds 30; DongBoNgay; Start-Sleep -Seconds 15
    Dat '13.3' 'Tệp cùng người ký mang tên app khác ⇒ app kia không vào danh sách, vẫn bị chặn' ([bool]$thayChep -and @(MucCuaCon13) -notcontains 'xekhac13.exe' -and (QuyetDinh13 $x) -like 'Denied*') "máy thấy $($thayChep.duongDan) · app kia $(QuyetDinh13 $x) · bản chép $(QuyetDinh13 $chep)"

    Copy-Item $tam $app -Force
    $thayApp = KhaiApp13 'VeTranh13' 'VeTranh13' $app
    $vao = Cho { @(MucCuaCon13) -contains 'vetranh13.exe' } 240 10
    $mo = Cho { (QuyetDinh13 $app) -eq 'Allowed' } 240 10
    Dat '13.4' 'App chính của bộ cài tự vào danh sách và mở được, không xin lần hai' ([bool]$thayApp -and [bool]$vao -and [bool]$mo) "danh sách: $([bool]$vao) · $(QuyetDinh13 $app)"
    Dat '13.5' 'Sau đó app khác trùng tên vẫn bị chặn' (@(MucCuaCon13) -notcontains 'xekhac13.exe' -and (QuyetDinh13 $x) -like 'Denied*') "$(QuyetDinh13 $x)"
    $lai = Api POST '/api/device/xin-duyet' @{ muc = 'vetranh13-setup.exe'; ten = 'VeTranh13'; sha256 = $sha; kyBoi = 'E2E Hang C' } (DocConfig).token
    Dat '13.6' 'Gửi lại lời xin của tệp đã đồng ý ⇒ cùng kết quả' ($lai.trang_thai -eq 'dong_y' -and $lai.id -eq $xin.id) "$($lai.trang_thai)"

    # cửa sổ cài (tệp cùng người ký, 30 phút) đã đóng: lùi mốc trong cấu hình hai giờ thay vì đợi
    function DongCuaSo13 {
      [void](Cho { @((DocConfig).cuaSoCai | Where-Object { $_.sha256 -eq $sha }).Count -gt 0 } 120 5)
      Stop-Service $Svc -Force
      $truoc = DocConfigJson
      $sau = [regex]::Replace($truoc, '("sha256":"' + $sha + '","tu":")[^"]+', '${1}' + (Get-Date).ToUniversalTime().AddHours(-2).ToString('o'))
      GhiConfigJson $sau
      Start-Service $Svc; [void](Cho { DangChay } 60 2); DongBoNgay
      $sau -ne $truoc
    }
    $lui = DongCuaSo13
    # chấm khi app chính đã theo luật người ký (trạng thái lâu dài), không chấm lúc máy còn chưa xét xong
    $hoSo13 = Cho { @((DocConfig).hoSoAppKy | Where-Object { @($_.ten) -contains 'vetranh13.exe' -and @($_.exe).Count -gt 0 }).Count -gt 0 } 240 5
    $dong = Cho { (QuyetDinh13 $chep) -like 'Denied*' } 240 10
    Dat '13.7' 'Hết cửa sổ cài ⇒ tệp mang tên app khác bị chặn, app kia vẫn bị chặn, app chính của bộ cài vẫn mở được' ([bool]$lui -and [bool]$hoSo13 -and [bool]$dong -and (QuyetDinh13 $x) -like 'Denied*' -and (QuyetDinh13 $app) -eq 'Allowed') "lùi mốc cửa sổ: $lui · app chính theo người ký: $([bool]$hoSo13) · tệp mang tên app khác $(QuyetDinh13 $chep) · app kia $(QuyetDinh13 $x) · app chính $(QuyetDinh13 $app)"
    Copy-Item (Join-Path $ThuMucLog 'applocker-kb13.xml') (Join-Path $ThuMucLog 'applocker-kb13-7.xml') -Force

    # app không ghi tên nào: chỉ cho đúng tệp; tự cập nhật (tệp mới, cùng người ký, cùng chỗ) ⇒ mở được tiếp, không xin lại. Đóng cửa sổ cài trước nên chỉ có thể mở nhờ băm.
    Remove-Item "$goc\VeTranh13", "$goc\Zz13" -Recurse -Force; Remove-Item -LiteralPath $dirChep, $dirApp -Recurse -Force
    [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/lam-moi" @{} $Chung.TokenBaMe)
    [void](Api POST "/api/m/con/$($Chung.ConId)/danh-sach/bo" @{ muc = @('vetranh13.exe', 'vetranh13-setup.exe') } $Chung.TokenBaMe); DongBoNgay
    $het = Cho { @((DocConfig).mocBoCai | Where-Object { $_.sha256 -eq $sha }).Count -eq 0 -and @((Api GET "/api/m/may/$($Chung.MayId)/ung-dung" $null $Chung.TokenBaMe).ds | Where-Object { $_.muc -eq 'vetranh13.exe' }).Count -eq 0 } 240 5
    $xin2 = Api POST '/api/device/xin-duyet' @{ muc = 'vetranh13-setup.exe'; ten = 'VeTranh13'; sha256 = $sha; kyBoi = 'E2E Hang C' } (DocConfig).token
    [void](Api POST "/api/m/yeu-cau/$($xin2.id)/dong-y" @{ nhom = 'khong_tinh_phut' } $Chung.TokenBaMe); DongBoNgay
    $moc2 = Cho { @((DocConfig).mocBoCai | Where-Object { $_.sha256 -eq $sha })[0] } 300 5
    $lui2 = DongCuaSo13
    # tài nguyên Win32 tự đưa vào ⇒ csc không tự ghi thông tin phiên bản (tên gốc)
    $res = Join-Path $ThuMucLog 'kb13.res'
    [System.IO.File]::WriteAllBytes($res, [byte[]](@(0,0,0,0,32,0,0,0,255,255,0,0,255,255,0,0) + @(0) * 16 + @(4,0,0,0,32,0,0,0,255,255,10,0,255,255,1,0) + @(0) * 16 + @(1,2,3,4)))
    function BanKhongTen13($chu) {
      $m = Join-Path $ThuMucLog 'kb13-kt.cs'; $r = Join-Path $ThuMucLog 'khongten13.exe'
      Set-Content -Encoding utf8 $m ('class P { static void Main() { System.Console.WriteLine("' + $chu + '"); } }')
      & $csc /nologo /target:exe "/win32res:$res" "/out:$r" $m | Out-Null
      [void](Set-AuthenticodeSignature -FilePath $r -Certificate $cc -HashAlgorithm SHA256)
      $r
    }
    $dirKt = Join-Path $local 'Programs\KhongTen13'; $kt = Join-Path $dirKt 'khongten13.exe'; New-Item -ItemType Directory -Force $dirKt | Out-Null
    Copy-Item (BanKhongTen13 'mot') $kt -Force
    $vi = (Get-Item $kt).VersionInfo
    $thayKt = KhaiApp13 'KhongTen13' 'Khong Ten 13' $kt
    $sha1 = (Get-FileHash -Algorithm SHA256 $kt).Hash.ToLowerInvariant()
    function CoBam13($s) { @((DocConfig).mocBoCai | Where-Object { $_.mucTheoBam -eq 'khongten13.exe' }).Count -gt 0 -and @((Api POST '/api/device/dong-bo' @{} (DocConfig).token).windows.boCai | Where-Object { $_.sha256 -eq $s }).Count -gt 0 }
    $mot = Cho { (CoBam13 $sha1) -and (QuyetDinh13 $kt) -eq 'Allowed' } 300 10
    Dat '13.8' 'App không ghi tên nào ⇒ cho đúng tệp theo băm, không vào danh sách theo tên' ([bool]$het -and [bool]$moc2 -and $lui2 -and [bool]$thayKt -and -not "$($vi.OriginalFilename)$($vi.ProductName)".Trim() -and [bool]$mot -and @(MucCuaCon13) -notcontains 'khongten13.exe') "tên gốc «$($vi.OriginalFilename)» sản phẩm «$($vi.ProductName)» · dọn $([bool]$het) · mốc $([bool]$moc2) · đóng cửa sổ $lui2 · $(QuyetDinh13 $kt)"
    Copy-Item (BanKhongTen13 'hai') $kt -Force
    $sha2 = (Get-FileHash -Algorithm SHA256 $kt).Hash.ToLowerInvariant()
    $truocBao = QuyetDinh13 $kt
    [void](Api POST "/api/m/may/$($Chung.MayId)/ung-dung/lam-moi" @{} $Chung.TokenBaMe); DongBoNgay
    $hai = Cho { (CoBam13 $sha2) -and (QuyetDinh13 $kt) -eq 'Allowed' } 300 10
    Dat '13.9' 'App đó tự cập nhật ⇒ bản mới được cho tiếp, không có lời xin mới' ($sha2 -ne $sha1 -and $truocBao -like 'Denied*' -and [bool]$hai) "vừa đổi bản: $truocBao · sau khi máy báo: $(QuyetDinh13 $kt)"
  } finally {
    foreach ($k in @('XeKhac13', 'Zz13', 'VeTranh13', 'KhongTen13')) { Remove-Item "$goc\$k" -Recurse -Force -ErrorAction SilentlyContinue }
    foreach ($d in @($dirX, $dirChep, $dirApp, (Join-Path $local 'Programs\KhongTen13'))) { Remove-Item -LiteralPath $d -Recurse -Force -ErrorAction SilentlyContinue }
    Remove-Item -LiteralPath $bo -Force -ErrorAction SilentlyContinue
    try { [void](Api POST "/api/m/con/$($Chung.ConId)/danh-sach/bo" @{ muc = @('vetranh13.exe', 'vetranh13-setup.exe') } $Chung.TokenBaMe) } catch { Log "dọn KB13: $($_.Exception.Message)" }
    if ($cc) { Remove-Item "Cert:\LocalMachine\Root\$($cc.Thumbprint)", "Cert:\LocalMachine\My\$($cc.Thumbprint)" -Force -ErrorAction SilentlyContinue }
  }
}

# ------------------------------------------------------------------ KB6 — «Mở hết» (thiết kế 05/11, L4)
# Máy luôn chặn thật (POST may/:id/che-do {giam-sat} ⇒ 409 che_do_bo). Mức chặn đổi theo CON: «Mở hết» ⇒ mode tu_do (không grantEndsAt)
# ⇒ agent gỡ luật AppLocker «chỉ app được phép» của AiiGrow, giữ luật quản trị; web về «mở» (không «*») nhưng trang Ba Mẹ chặn + web cấm VẪN chặn.
# Để Con ở «Mở hết» cho KB7a/KB8/KB7b (gần nhất với «Giám sát» cũ: không luật AppLocker AiiGrow); KB9 tự bật lại «Chỉ app được phép».
KichBan 'KB6' 'Mở hết: gỡ luật chỉ-app-được-phép, giữ luật quản trị, web không chặn' {
  # agent vừa đồng bộ có thể đang dọn đúng khoá này (Windows báo «marked for deletion») ⇒ đặt lại; quá mười lần thì để lỗi hiện ra
  foreach ($k in $KhoaWeb.Values) { for ($lan = 1; ; $lan++) { try { New-Item -Path "$k\URLBlocklist" -Force -ErrorAction Stop | Out-Null; New-ItemProperty -Path "$k\URLBlocklist" -Name '1' -Value $WebQuanTri -PropertyType String -Force -ErrorAction Stop | Out-Null; break } catch { if ($lan -ge 10) { throw }; Start-Sleep -Seconds 2 } } }   # đặt lại mục IT gỡ tạm ở KB4.12
  if (-not $Chung.MayId -or -not $Chung.ConId) { Bo 'KB6' 'Mở hết' 'chưa có máy / chưa có Con'; return }
  # «Giám sát» đã bỏ ⇒ máy chủ phải từ chối rõ (409 che_do_bo), không âm thầm đổi. Api ghi «lỗi <mã HTTP>: <thân>» vào thông điệp.
  $ma409 = $null; $nhan = $false
  try { [void](Api POST "/api/m/may/$($Chung.MayId)/che-do" @{ cheDo = 'giam-sat' } $Chung.TokenBaMe); $nhan = $true } catch { $ma409 = $_.Exception.Message }
  if ($nhan) { try { [void](Api POST "/api/m/may/$($Chung.MayId)/che-do" @{ cheDo = 'chan' } $Chung.TokenBaMe) } catch { } }   # máy chủ lỡ nhận ⇒ trả về chặn ngay
  Dat '6.0' 'Máy chủ từ chối «Giám sát» (409 che_do_bo — máy luôn chặn thật)' (-not $nhan -and ([string]$ma409 -match 'che_do_bo')) "nhận=$nhan · $ma409"
  $cd = $null
  try { $cd = Api POST "/api/m/con/$($Chung.ConId)/che-do-chan" @{ cheDo = 'mo_het' } $Chung.TokenBaMe } catch { Dat '6.1' 'Mở hết ⇒ agent mode tu_do + AppLocker không còn luật AiiGrow' $false "đổi «Mở hết» lỗi: $($_.Exception.Message)"; return }
  DongBoNgay
  $tuDo = Cho { (TrangThai).mode -eq 'tu_do' } 60 3
  $het = Cho { @(LuatAiiGrow (AppLocker)).Count -eq 0 } 120 5
  $st = $null; try { $st = TrangThai } catch { }
  Dat '6.1' 'Mở hết ⇒ agent mode tu_do + AppLocker không còn luật AiiGrow' ([bool]$tuDo -and $het) "cheDoChan $($cd.cheDoChan) · mode tu_do: $([bool]$tuDo) · còn $(@(LuatAiiGrow (AppLocker)).Count) luật (mode agent $($st.mode), cheDo $($st.cheDo))"
  Dat '6.2' 'Luật quản trị giả vẫn còn' (@(LuatQuanTri (AppLocker)).Count -eq 1) "$(@(LuatQuanTri (AppLocker)).Count) luật"
  function XetWebMo($k) { $m = @(MucAiiGrow $k 'URLBlocklist'); [pscustomobject]@{ Sao = [bool]@($m | Where-Object { $_.GiaTri -eq '*' }).Count; Cam = [bool]@($m | Where-Object { $_.GiaTri -eq $WebCam }).Count; Chan = [bool]@($m | Where-Object { $_.GiaTri -like "*$TenMienChan*" }).Count; So = $m.Count } }
  # 15/11 (#262): «Mở hết» = không chặn gì (máy chủ: web.chan rỗng, webLuonChan []) ⇒ không «*», không cả web nhóm cấm
  $webMo = Cho { $all = $true; foreach ($k in $KhoaWebCon.Values) { $x = XetWebMo $k; if ($x.Sao -or $x.Cam -or $x.Chan) { $all = $false } }; $all } 90 5
  $ct = ($KhoaWebCon.GetEnumerator() | ForEach-Object { $x = XetWebMo $_.Value; "$($_.Key): «*»=$($x.Sao) $WebCam=$($x.Cam) $TenMienChan=$($x.Chan) ($($x.So) mục)" }) -join ' · '
  Dat '6.3' "Mở hết: web không chặn gì (không «*», $TenMienChan, $WebCam đều mở)" $webMo $ct
  $it = MucIT; Dat '6.4' 'Mục web «IT» vẫn còn' $it.Ok $it.ChiTiet
}

# ------------------------------------------------------------------ KB7a — cập nhật đè bằng tay
KichBan 'KB7a' "Cập nhật đè --capnhat --im-lang lên $BanMoi1" {
  if (-not (DichVu)) { Bo 'KB7a' 'Cập nhật đè' 'chưa cài'; return }
  $ma = ChaySetup $SetupMoi1 @('--capnhat', '--im-lang')
  Dat '7.1' 'Mã thoát 0' ($ma -eq 0) "mã $ma · $(DuoiLog 3)"
  $ok = Cho { DangChay } 60 3
  Dat '7.2' "Dịch vụ chạy bản $BanMoi1" ($ok -and (BanDichVu) -eq $BanMoi1) "Running $ok · ProductVersion $(BanDichVu)"
  $cfg = DocConfig
  Dat '7.3' 'Config/token/deviceId giữ nguyên (không ghép lại)' ((Bam $cfg.token) -eq $Chung.TokenHash -and $cfg.deviceId -eq $Chung.DeviceId -and (-not $Chung.CoSid -or $cfg.childSid -eq $Chung.SidCon)) "deviceId $($cfg.deviceId) childSid $($cfg.childSid)"
  $rc = Recovery
  Dat '7.4' 'Recovery bật lại sau cập nhật' $rc.Ok ($rc.Text -replace "`n", ' ' -replace '\s+', ' ')
  DongBoNgay
  $may = Cho { $m = @(MayCuaToi); if ($m.Count -eq 1 -and $m[0].phienBan -eq $BanMoi1) { $m[0] } } 90 5
  Dat '7.5' "App Ba Mẹ: vẫn 1 máy, phienBan $BanMoi1" ([bool]$may) ("{0} máy, phienBan {1}" -f @(MayCuaToi).Count, ((@(MayCuaToi) | ForEach-Object { $_.phienBan }) -join ','))
  $app = Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AiiGrow' -ErrorAction SilentlyContinue
  Dat '7.6' 'Mục Ứng dụng ghi số bản mới' ($app.DisplayVersion -eq $BanMoi1) "DisplayVersion $($app.DisplayVersion) BanVuaCapNhat $($app.BanVuaCapNhat)"
  Dat '7.7' 'Không còn thư mục sao lưu' (-not (Test-Path "$InstallDir.sao-luu")) ''
}

# ------------------------------------------------------------------ KB8 — giả lỗi giữa chừng
KichBan 'KB8' 'Cập nhật lỗi giữa chừng (tệp đích bị khoá) ⇒ máy vẫn có dịch vụ' {
  if (-not (DichVu)) { Bo 'KB8' 'Khôi phục' 'chưa cài'; return }
  $banTruoc = BanDichVu
  $tray = Join-Path $InstallDir 'AiiGrow.Tray.exe'
  # Giữ handle đọc, KHÔNG chia sẻ ghi/xoá ⇒ không ghi đè được, cũng không đổi tên được (giống phần mềm diệt virus đang quét tệp).
  $lenh = "`$f = [System.IO.File]::Open('$tray', 'Open', 'Read', 'Read'); Start-Sleep -Seconds 900"
  $giu = Start-Process powershell.exe -ArgumentList '-NoProfile', '-Command', $lenh -WindowStyle Hidden -PassThru
  $khoa = Cho { try { [System.IO.File]::Open($tray, 'Open', 'ReadWrite', 'ReadWrite').Dispose(); $false } catch { $true } } 20 1
  Log "tệp khay bị giữ: $khoa"
  $ma = ChaySetup $SetupMoi2 @('--capnhat', '--im-lang')
  $chay = Cho { DangChay } 30 3
  Dat '8.1' 'Bộ cài báo lỗi + đã khôi phục (mã 7)' ($ma -eq 7) "mã $ma (0 ok · 7 lỗi đã khôi phục · 8 lỗi chưa khôi phục) · $(DuoiLog 2)"
  Dat '8.2' 'Sau lỗi: dịch vụ vẫn chạy' $chay ("trạng thái {0}, bản {1} (trước {2})" -f (DichVu).Status, (BanDichVu), $banTruoc)
  Dat '8.3' 'Sau lỗi: vẫn là bản cũ' ((BanDichVu) -eq $banTruoc) "ProductVersion $(BanDichVu)"
  $rc = Recovery
  Dat '8.4' 'Sau lỗi: recovery vẫn bật' $rc.Ok ($rc.Text -replace "`n", ' ' -replace '\s+', ' ')
  try { Stop-Process -Id $giu.Id -Force } catch { }
  if (-not (DangChay)) { Log 'dịch vụ không chạy sau KB8 — harness tự Start-Service để chạy tiếp'; try { Start-Service $Svc } catch { Log "Start-Service lỗi: $($_.Exception.Message)" } }
  Get-ChildItem $InstallDir -Filter '*.cu-*' -ErrorAction SilentlyContinue | ForEach-Object { Log "tệp cũ còn lại: $($_.Name)" }
}

# ------------------------------------------------------------------ KB7b — tự cập nhật qua /api/agent/ban-moi
KichBan 'KB7b' "Tự cập nhật qua ban-moi lên $BanMoi2" {
  if (-not (DichVu)) { Bo 'KB7b' 'Tự cập nhật' 'chưa cài'; return }
  if ((BanDichVu) -eq $BanMoi2) { Bo '7b' 'Tự cập nhật' "máy đã là $BanMoi2 (KB8 không lỗi như dự kiến)"; return }
  # 7.12 — #777: khay cũ KHÔNG tự chạy lại (khay bản cũ / bé đang có hộp) — giả bằng cách tạm dừng tiến trình khay trong phiên của harness.
  # Dịch vụ bản mới phải tự bật khay mới vào phiên đó và kết thúc khay cũ trong ≤30 giây kể từ lúc dịch vụ mới chạy.
  $trayExe = Join-Path $InstallDir 'AiiGrow.Tray.exe'
  $phienToi = (Get-Process -Id $PID).SessionId
  # chỉ lấy khay BẢN ĐANG CÀI (bật sau khi dịch vụ hiện tại chạy): khay «.cu-» còn lại từ KB7 sẽ bị chính dịch vụ này thay sau vài giây
  $svcTruoc = (Get-Process -Name 'AiiGrow.Service' -ErrorAction SilentlyContinue | Select-Object -First 1).StartTime
  $khayBanNay = { @(Get-Process -Name 'AiiGrow.Tray*' -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $phienToi -and $svcTruoc -and $_.StartTime -gt $svcTruoc }) | Sort-Object StartTime -Descending | Select-Object -First 1 }
  $khayCu = Cho $khayBanNay 40 2
  if (-not $khayCu -and (Test-Path $trayExe)) { try { Start-Process $trayExe | Out-Null } catch { Log "7.12 bật khay lỗi: $($_.Exception.Message)" }; Start-Sleep -Seconds 5; $khayCu = Cho $khayBanNay 30 2 }
  $idKhayCu = if ($khayCu) { $khayCu.Id } else { $null }
  if ($idKhayCu) {
    try {
      if (-not ('E2E.Ntdll' -as [type])) { Add-Type -Namespace E2E -Name Ntdll -MemberDefinition '[DllImport("ntdll.dll")] public static extern int NtSuspendProcess(IntPtr h);' }
      $st = [E2E.Ntdll]::NtSuspendProcess((Get-Process -Id $idKhayCu).Handle)
      Log "7.12 khay cũ pid $idKhayCu (phiên $phienToi) tạm dừng: NTSTATUS $st"
      if ($st -ne 0) { throw "NtSuspendProcess trả $st" }
      $Chung.KhayTamDung = $idKhayCu   # KB7b dừng giữa chừng ⇒ KB9 kết thúc khay này
    } catch { Log "7.12 tạm dừng khay lỗi: $($_.Exception.Message)"; $idKhayCu = $null }
  }
  $m = @{ version = $BanMoi2; url = "https://127.0.0.1:$CONG_TEP/$($Chung.TenTepMoi2)"; sha256 = $Chung.ShaMoi2 }
  [void](Invoke-WebRequest -UseBasicParsing "$MayChu/__e2e/manifest" -Method Post -ContentType 'application/json' -Body (ConvertTo-Json $m -Compress))
  $ilTruoc = if (Test-Path (Join-Path $DataDir 'install.log')) { @(Get-Content (Join-Path $DataDir 'install.log') -Encoding UTF8).Count } else { 0 }   # 7.11 chỉ xét dòng của lượt này (KB8 cố ý hỏng cùng bản)
  Restart-Service $Svc -Force   # UpdateWorker hỏi ban-moi 2 phút sau khi dịch vụ chạy
  $t = Get-Date
  $ok = Cho { (BanDichVu) -eq $BanMoi2 -and (DangChay) } 480 10
  $mf = (Invoke-WebRequest -UseBasicParsing "$MayChu/__e2e/manifest").Content | ConvertFrom-Json
  Dat '7.8' "Dịch vụ tự lên $BanMoi2 (tải https, kiểm sha256, tác vụ SYSTEM)" $ok ("sau {0:N0} giây · bản {1} · agent hỏi ban-moi {2} lần · {3}" -f ((Get-Date) - $t).TotalSeconds, (BanDichVu), $mf.soLanHoiManifest, (DuoiLog 2))
  $cfg = DocConfig
  Dat '7.9' 'Tự cập nhật giữ token/deviceId' ((Bam $cfg.token) -eq $Chung.TokenHash -and $cfg.deviceId -eq $Chung.DeviceId) "deviceId $($cfg.deviceId)"
  # Bộ cài bật lại recovery ở khối finally SAU khi dịch vụ đã chạy bản mới ⇒ chờ, đừng đọc ngay (đua vài giây)
  [void](Cho { (Recovery).Ok } 60 3)
  $rc = Recovery
  Dat '7.10' 'Recovery bật sau tự cập nhật' $rc.Ok ($rc.Text -replace "`n", ' ' -replace '\s+', ' ')
  # 7.11 — #854: bộ cập nhật chạy thử exe dịch vụ mới trước khi SCM bật, không khôi phục bản cũ; install.log ghi thời gian từng bước (chẩn đoán máy chậm)
  $il = Join-Path $DataDir 'install.log'
  $dong = if (Test-Path $il) { @(Get-Content $il -Encoding UTF8 | Select-Object -Skip $ilTruoc | Where-Object { $_ -match 'chạy thử dịch vụ mới mất|chờ dịch vụ Running|khôi phục bản cũ' }) } else { @() }
  $thu = @($dong | Where-Object { $_ -match 'chạy thử dịch vụ mới mất' -and $_ -match [regex]::Escape($BanMoi2) })   # dòng của chính lượt lên $BanMoi2 (in bản exe mới)
  $khoiPhuc = @($dong | Where-Object { $_ -match 'khôi phục bản cũ' -and $_ -match [regex]::Escape($BanMoi2) })
  Dat '7.11' 'Cập nhật: chạy thử exe mới rồi mới bật dịch vụ, không khôi phục' ($thu.Count -gt 0 -and $khoiPhuc.Count -eq 0) (($dong | Select-Object -Last 4) -join ' | ')
  if ($idKhayCu -and $ok) {
    $svcLuc = (Get-Process -Name 'AiiGrow.Service' -ErrorAction SilentlyContinue | Select-Object -First 1).StartTime
    $moi = Cho { if (-not (Get-Process -Id $idKhayCu -ErrorAction SilentlyContinue)) { @(Get-Process -Name 'AiiGrow.Tray*' -ErrorAction SilentlyContinue | Where-Object { $_.SessionId -eq $phienToi -and $_.Id -ne $idKhayCu }) | Select-Object -First 1 } } 90 2
    $giay = if ($moi -and $svcLuc) { ($moi.StartTime - $svcLuc).TotalSeconds } else { $null }
    $conCu = [bool](Get-Process -Id $idKhayCu -ErrorAction SilentlyContinue)
    Dat '7.12' 'Khay cũ không tự chạy lại ⇒ dịch vụ mới bật khay mới ≤30 giây, khay cũ đã thoát' ($moi -and -not $conCu -and $null -ne $giay -and $giay -ge 0 -and $giay -le 30) ("khay mới pid {0} lên sau {1} giây kể từ lúc dịch vụ mới chạy ({2}) · khay cũ còn: {3} · {4}" -f $moi.Id, $(if ($null -ne $giay) { '{0:N1}' -f $giay } else { '?' }), $svcLuc, $conCu, ((Select-String -Path (Join-Path $DataDir '*.log') -Pattern '#777' -ErrorAction SilentlyContinue | Select-Object -Last 1).Line))
    if ($conCu) { try { Stop-Process -Id $idKhayCu -Force } catch { } }
  } elseif (-not $idKhayCu) { Bo '7.12' 'Khay mới lên ≤30 giây sau cập nhật' 'không có / không tạm dừng được khay trong phiên của harness' }
  else { Bo '7.12' 'Khay mới lên ≤30 giây sau cập nhật' 'dịch vụ không lên bản mới (xem 7.8)'; try { Stop-Process -Id $idKhayCu -Force -ErrorAction SilentlyContinue } catch { } }
  $Chung.KhayTamDung = $null
  $tv = Get-ScheduledTask -TaskName 'AiiGrowCapNhat' -ErrorAction SilentlyContinue
  Log ("tác vụ AiiGrowCapNhat: {0} · kết quả lần chạy cuối {1}" -f $tv.State, ($tv | Get-ScheduledTaskInfo -ErrorAction SilentlyContinue).LastTaskResult)
  [void](Invoke-WebRequest -UseBasicParsing "$MayChu/__e2e/manifest" -Method Post -ContentType 'application/json' -Body '{}')
}

# ------------------------------------------------------------------ KB9 — gỡ cài đặt
KichBan 'KB9' 'Gỡ --uninstall' {
  if ($Chung.KhayTamDung) { try { Stop-Process -Id $Chung.KhayTamDung -Force -ErrorAction SilentlyContinue } catch { }; $Chung.KhayTamDung = $null }
  if (-not (DichVu)) { Bo 'KB9' 'Gỡ' 'chưa cài'; return }
  # bật lại «Chỉ app được phép» (KB6 để Con ở «Mở hết») ⇒ có luật AiiGrow + chính sách web cho bộ gỡ dọn
  if ($Chung.MayId) {
    [void](Api POST "/api/m/may/$($Chung.MayId)/che-do" @{ cheDo = 'chan' } $Chung.TokenBaMe)
    if ($Chung.ConId) { try { [void](Api POST "/api/m/con/$($Chung.ConId)/che-do-chan" @{ cheDo = 'chi_app_duoc_phep' } $Chung.TokenBaMe) } catch { Log "KB9 bật Chỉ app được phép lỗi: $($_.Exception.Message)" } }
    DongBoNgay
    [void](Cho { (TrangThai).cheDo -eq 'chan' } 60 3)
    [void](Cho { @(LuatAiiGrow (AppLocker)).Count -gt 0 -and @(MucAiiGrow $KhoaWebCon.Chrome 'URLBlocklist').Count -gt 0 } 150 5)
  }
  $truoc = "{0} luật AiiGrow, {1} mục web AiiGrow" -f @(LuatAiiGrow (AppLocker)).Count, @(MucAiiGrow $KhoaWebCon.Chrome 'URLBlocklist').Count
  Log "trước khi gỡ: $truoc"
  ChepLog 'truoc-go'
  $setup = Join-Path $InstallDir 'AiiGrow.Setup.exe'   # đúng bản Cài đặt › Ứng dụng › Gỡ gọi
  # #739: gỡ tại máy cần Ba Mẹ ⇒ lấy mã mở máy (máy đã ghép) từ máy chủ, đưa qua --ma=
  $maGo = $null
  if ($Chung.MayId -and $Chung.TokenBaMe) { try { $maGo = (Api GET "/api/m/may/$($Chung.MayId)/ma-offline?phut=15" $null $Chung.TokenBaMe).ma } catch { Log "KB9 lấy mã gỡ lỗi: $($_.Exception.Message)" } }
  $tsGo = @('--uninstall', '--silent'); if ($maGo) { $tsGo += "--ma=$maGo" }
  $ma = ChaySetup $setup $tsGo
  ChepLog 'sau-go'
  Dat '9.1' 'Mã thoát gỡ = 0' ($ma -eq 0) "mã $ma (5 = chưa gỡ AppLocker, 9 = thiếu/sai mã Ba Mẹ) · trước gỡ: $truoc · $(DuoiLog 4)"
  $mat = Cho { -not (DichVu) } 60 3
  Dat '9.2' 'Dịch vụ AiiGrowService đã mất' $mat "$(if (DichVu) { (DichVu).Status } else { 'không còn' })"
  Dat '9.3' 'AppLocker không còn luật AiiGrow' (@(LuatAiiGrow (AppLocker)).Count -eq 0) "còn $(@(LuatAiiGrow (AppLocker)).Count)"
  Dat '9.4' 'Luật quản trị giả vẫn còn' (@(LuatQuanTri (AppLocker)).Count -eq 1) "$(@(LuatQuanTri (AppLocker)).Count)"
  $conWeb = @(); foreach ($k in (@($KhoaWeb.Values) + @($KhoaWebCon.Values))) { $conWeb += MucAiiGrow $k 'URLBlocklist'; $conWeb += MucAiiGrow $k 'URLAllowlist' }
  $co = CoWebCon
  Dat '9.5' 'Chính sách web của AiiGrow đã dọn (danh sách + cờ)' ($conWeb.Count -eq 0 -and $null -eq $co.IncognitoModeAvailability -and $null -eq $co.BrowserGuestModeEnabled) ("còn {0} mục; Incognito={1} Khach={2}" -f $conWeb.Count, $co.IncognitoModeAvailability, $co.BrowserGuestModeEnabled)
  $it = MucIT; Dat '9.6' 'Mục web «IT» vẫn còn' $it.Ok $it.ChiTiet
  $run = (Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Run' -ErrorAction SilentlyContinue).AiiGrowTray
  $uk = Test-Path 'HKLM:\SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall\AiiGrow'
  Dat '9.7' 'Khay (Run) + mục Ứng dụng đã gỡ' (-not $run -and -not $uk) "Run=$run · Uninstall\AiiGrow=$uk"
  if ($Chung.TokenBaMe) {
    $con = @(MayCuaToi)
    Dat '9.8' 'Máy rời gia đình trên app Ba Mẹ (da-go)' ($con.Count -eq 0) "$($con.Count) máy Windows còn lại"
  }
  $don = Cho { -not (Test-Path $InstallDir) -and -not (Test-Path $TepConfig) } 120 5
  Dat '9.9' 'Thư mục cài + config (token) đã xoá (tác vụ dọn)' $don ("Program Files\AiiGrow còn: {0} · config còn: {1}" -f (Test-Path $InstallDir), (Test-Path $TepConfig))
}

# ------------------------------------------------------------------ tổng kết
foreach ($m in $(if ($Phan) { $CacPhan[$Phan] } else { $CacPhan.Values | ForEach-Object { $_ } | Where-Object { $_ -ne 'CB' } })) {
  if ($DaGap -notcontains $m) { Ghi $m 'Kịch bản có trong $CacPhan nhưng không chạy' 'FAIL' 'tên sai hoặc kịch bản đã bị xoá' }
}
# matrix «phan» của workflow phải đúng bằng các phần trong $CacPhan — thiếu một phần là cả nhóm kịch bản không chạy ở đâu mà CI vẫn xanh
if ($Phan) {
  $khop = [regex]::Match([System.IO.File]::ReadAllText((Join-Path $Goc '.github\workflows\agent-win.yml')), '(?m)^\s*phan: \[([^\]]+)\]')
  $trongCi = (@($khop.Groups[1].Value -split ',' | ForEach-Object { $_.Trim() }) | Sort-Object) -join ','
  $trongBang = (@($CacPhan.Keys) | Sort-Object) -join ','
  if ($trongCi -ne $trongBang) { Ghi 'PHAN' 'Các phần trong workflow khớp $CacPhan' 'FAIL' "workflow: $trongCi · bảng: $trongBang" }
}
ChepLog 'cuoi'
foreach ($p in $TienTrinh) { try { if ($p -and -not $p.HasExited) { & taskkill.exe /PID $p.Id /T /F 2>&1 | Out-Null } } catch { } }

$dem = @{ PASS = 0; FAIL = 0; 'BỎ' = 0 }
foreach ($k in $KQ) { $dem[$k.KetQua]++ }
$md = New-Object System.Text.StringBuilder
[void]$md.AppendLine("## E2E agent Windows$(if ($Phan) { " · phần $Phan" }) — $($dem.PASS) PASS · $($dem.FAIL) FAIL · $($dem['BỎ']) BỎ")
[void]$md.AppendLine('')
[void]$md.AppendLine("Bản build $BanGoc → cập nhật tay $BanMoi1 → tự cập nhật $BanMoi2 · máy $env:COMPUTERNAME · $((Get-CimInstance Win32_OperatingSystem).Caption)")
[void]$md.AppendLine('')
[void]$md.AppendLine('| Mã | Kiểm tra | Kết quả | Chi tiết |')
[void]$md.AppendLine('|---|---|---|---|')
foreach ($k in $KQ) {
  $icon = if ($k.KetQua -eq 'PASS') { '✅ PASS' } elseif ($k.KetQua -eq 'FAIL') { '❌ FAIL' } else { '⏭️ BỎ' }
  $ct = ($k.ChiTiet -replace '\|', '\|' -replace "`r?`n", ' ')
  if ($ct.Length -gt 400) { $ct = $ct.Substring(0, 400) + '…' }
  [void]$md.AppendLine("| $($k.Ma) | $($k.Ten) | $icon | $ct |")
}
$txt = $md.ToString()
[System.IO.File]::WriteAllText((Join-Path $ThuMucLog 'ket-qua.md'), $txt, $Utf8)
if ($env:GITHUB_STEP_SUMMARY) { [System.IO.File]::AppendAllText($env:GITHUB_STEP_SUMMARY, $txt, $Utf8) }
Write-Host ''
Write-Host $txt
if ($dem.FAIL -gt 0) { exit 1 } else { exit 0 }
