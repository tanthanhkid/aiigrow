# #1315: chạy AiiGrow.ChupMan.exe --kiem-luot-may-yeu trên «máy yếu giả lập» (bắt lại #1295 — lướt Nhiệm vụ của con giật / thẻ vẽ dở):
#   • Job Object: CPU cứng ~1 nhân (JOB_OBJECT_CPU_RATE_CONTROL HARD_CAP, 100/số nhân % — runner 4 nhân ⇒ 25 %), affinity 2 nhân (0x3), RAM commit 2 GB
#     (JOB_OBJECT_LIMIT_JOB_MEMORY). Tiến trình tạo ở trạng thái treo, gán vào job rồi mới chạy ⇒ không có khoảnh khắc nào ngoài giới hạn.
#   • Một tiến trình nền ăn CPU (vòng lặp bận, ưu tiên thường) chạy trên cùng 2 nhân, ngoài job.
#   • AIIGROW_DO_CUON=1: app ghi mốc cuộn (AiiGrow.Tray/DoCuon.cs) — bản phát hành không bật.
# Chạy: pwsh -File may-yeu.ps1 -Exe <...\AiiGrow.ChupMan.exe> -Ra <thư mục>      Mã thoát = mã thoát của ChupMan (0 = ĐẠT).
param(
  [Parameter(Mandatory = $true)][string]$Exe,
  [Parameter(Mandatory = $true)][string]$Ra,
  [int]$SoNhan = 2,
  [int]$RamMB = 2048,
  [int]$HanGiay = 300,
  [double]$CpuPhanTram = -1,      # % CPU toàn máy cho job; -1 = 100/số nhân (~1 nhân); 0 = không giới hạn CPU
  [int]$TienTrinhNen = 1          # số tiến trình nền ăn CPU (0 = không)
)
$ErrorActionPreference = 'Stop'

Add-Type -TypeDefinition @'
using System;
using System.ComponentModel;
using System.Runtime.InteropServices;

public static class MayYeu
{
    [StructLayout(LayoutKind.Sequential)] struct IoCounters { public ulong a, b, c, d, e, f; }
    [StructLayout(LayoutKind.Sequential)]
    struct BasicLimit
    {
        public long PerProcessUserTimeLimit, PerJobUserTimeLimit; public uint LimitFlags; public UIntPtr MinimumWorkingSetSize, MaximumWorkingSetSize;
        public uint ActiveProcessLimit; public UIntPtr Affinity; public uint PriorityClass, SchedulingClass;
    }
    [StructLayout(LayoutKind.Sequential)]
    struct ExtendedLimit
    {
        public BasicLimit Basic; public IoCounters Io; public UIntPtr ProcessMemoryLimit, JobMemoryLimit, PeakProcessMemoryUsed, PeakJobMemoryUsed;
    }
    [StructLayout(LayoutKind.Sequential)] struct CpuRate { public uint ControlFlags; public uint CpuRateValue; }
    [StructLayout(LayoutKind.Sequential, CharSet = CharSet.Unicode)]
    struct StartupInfo
    {
        public int cb; public string lpReserved, lpDesktop, lpTitle; public int dwX, dwY, dwXSize, dwYSize, dwXCountChars, dwYCountChars, dwFillAttribute, dwFlags;
        public short wShowWindow, cbReserved2; public IntPtr lpReserved2, hStdInput, hStdOutput, hStdError;
    }
    [StructLayout(LayoutKind.Sequential)] struct ProcInfo { public IntPtr hProcess, hThread; public int dwProcessId, dwThreadId; }

    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)] static extern IntPtr CreateJobObjectW(IntPtr a, string n);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr j, int cls, ref ExtendedLimit i, int cb);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr j, int cls, ref CpuRate i, int cb);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool QueryInformationJobObject(IntPtr j, int cls, ref ExtendedLimit i, int cb, IntPtr ret);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
    [DllImport("kernel32.dll", SetLastError = true, CharSet = CharSet.Unicode)]
    static extern bool CreateProcessW(string app, System.Text.StringBuilder cmd, IntPtr pa, IntPtr ta, bool inherit, uint flags, IntPtr env, string dir, ref StartupInfo si, out ProcInfo pi);
    [DllImport("kernel32.dll")] static extern uint ResumeThread(IntPtr t);
    [DllImport("kernel32.dll")] static extern uint WaitForSingleObject(IntPtr h, uint ms);
    [DllImport("kernel32.dll")] static extern bool GetExitCodeProcess(IntPtr h, out uint code);
    [DllImport("kernel32.dll")] static extern bool TerminateProcess(IntPtr h, uint code);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr h);

    const uint LimitAffinity = 0x10, LimitJobMemory = 0x200, LimitKillOnClose = 0x2000;
    const uint CpuEnable = 0x1, CpuHardCap = 0x4;
    const uint CreateSuspended = 0x4;

    public static string MoTa = "";
    public static ulong DinhRam;

    /// <summary>Chạy exe trong job đã giới hạn; trả mã thoát (hết hạn ⇒ giết, trả 124).</summary>
    public static int Chay(string exe, string args, string dir, uint cpuRate, ulong affinity, ulong ramBytes, int hanGiay)
    {
        var job = CreateJobObjectW(IntPtr.Zero, null);
        if (job == IntPtr.Zero) throw new Win32Exception();
        var ext = new ExtendedLimit();
        ext.Basic.LimitFlags = LimitAffinity | LimitJobMemory | LimitKillOnClose;
        ext.Basic.Affinity = new UIntPtr(affinity);
        ext.JobMemoryLimit = new UIntPtr(ramBytes);
        if (!SetInformationJobObject(job, 9 /* JobObjectExtendedLimitInformation */, ref ext, Marshal.SizeOf(typeof(ExtendedLimit)))) throw new Win32Exception();
        if (cpuRate > 0)
        {
            var cpu = new CpuRate { ControlFlags = CpuEnable | CpuHardCap, CpuRateValue = cpuRate };
            if (!SetInformationJobObject(job, 15 /* JobObjectCpuRateControlInformation */, ref cpu, Marshal.SizeOf(typeof(CpuRate)))) throw new Win32Exception();
        }

        var si = new StartupInfo(); si.cb = Marshal.SizeOf(typeof(StartupInfo));
        ProcInfo pi;
        var cmd = new System.Text.StringBuilder("\"" + exe + "\" " + args);
        if (!CreateProcessW(exe, cmd, IntPtr.Zero, IntPtr.Zero, false, CreateSuspended, IntPtr.Zero, dir, ref si, out pi)) throw new Win32Exception();
        if (!AssignProcessToJobObject(job, pi.hProcess)) { var e = new Win32Exception(); TerminateProcess(pi.hProcess, 1); throw e; }
        ResumeThread(pi.hThread);
        MoTa = string.Format("PID {0} trong job: CPU cứng {1:0.##} % toàn máy, affinity 0x{2:X}, RAM commit tối đa {3} MB", pi.dwProcessId, cpuRate / 100.0, affinity, ramBytes >> 20);
        Console.WriteLine(MoTa);
        int ma;
        if (WaitForSingleObject(pi.hProcess, (uint)(hanGiay * 1000)) != 0) { TerminateProcess(pi.hProcess, 124); WaitForSingleObject(pi.hProcess, 5000); ma = 124; }
        else { uint c; GetExitCodeProcess(pi.hProcess, out c); ma = (int)c; }
        var q = new ExtendedLimit();
        if (QueryInformationJobObject(job, 9, ref q, Marshal.SizeOf(typeof(ExtendedLimit)), IntPtr.Zero)) DinhRam = q.PeakJobMemoryUsed.ToUInt64();
        CloseHandle(pi.hThread); CloseHandle(pi.hProcess); CloseHandle(job);
        return ma;
    }
}
'@

$soNhanMay = [Environment]::ProcessorCount
if ($CpuPhanTram -lt 0) { $CpuPhanTram = 100.0 / $soNhanMay }   # ~1 nhân
$cpuPhanTram = [math]::Round($CpuPhanTram, 2)
$cpuRate = [uint32]([math]::Round($CpuPhanTram * 100))           # đơn vị 1/100 %; 0 = không bật giới hạn CPU
$affinity = [uint64]((1 -shl [math]::Min($SoNhan, $soNhanMay)) - 1)
Add-Type -AssemblyName System.Windows.Forms
$man = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
$ramMay = [math]::Round((Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory / 1GB, 1)
Write-Host "== Máy yếu giả lập (#1315)"
Write-Host ("   runner: {0} nhân logic, RAM {1} GB, màn {2}×{3}, scale 100% (DPI hệ thống)" -f $soNhanMay, $ramMay, $man.Width, $man.Height)
Write-Host ("   job   : CPU cứng {0} % toàn máy (0 = không giới hạn) · affinity 0x{1:X} ({2} nhân) · RAM commit ≤ {3} MB" -f $cpuPhanTram, $affinity, [math]::Min($SoNhan, $soNhanMay), $RamMB)

# tiến trình nền ăn CPU trên cùng các nhân (ngoài job), ưu tiên thường
$nen = @()
for ($k = 0; $k -lt $TienTrinhNen; $k++) {
  $an = Start-Process -FilePath (Get-Process -Id $PID).Path -ArgumentList '-NoProfile', '-Command', 'while ($true) { $x = 0; for ($i = 0; $i -lt 1000000; $i++) { $x += $i } }' -PassThru -WindowStyle Hidden
  $an.ProcessorAffinity = [IntPtr][int64]$affinity
  $an.PriorityClass = 'Normal'
  Write-Host ("   nền   : PID {0} vòng lặp bận, ưu tiên {1}, affinity 0x{2:X}" -f $an.Id, $an.PriorityClass, [int64]$an.ProcessorAffinity)
  $nen += $an
}

New-Item -ItemType Directory -Force $Ra | Out-Null
$env:AIIGROW_DO_CUON = '1'
try {
  $ma = [MayYeu]::Chay($Exe, ('--chup-man "{0}" --kiem-luot-may-yeu' -f $Ra), (Split-Path $Exe), $cpuRate, $affinity, [uint64]$RamMB * 1MB, $HanGiay)
} finally {
  $nen | ForEach-Object { Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue }
  Remove-Item Env:AIIGROW_DO_CUON -ErrorAction SilentlyContinue
}
Write-Host ("   RAM job dùng tối đa: {0} MB · mã thoát {1}" -f ([MayYeu]::DinhRam -shr 20), $ma)
exit $ma
