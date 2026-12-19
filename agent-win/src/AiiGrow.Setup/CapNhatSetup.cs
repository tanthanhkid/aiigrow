using System.Diagnostics;
using AiiGrow.Core;
using Microsoft.Win32;

namespace AiiGrow.Setup;

/// <summary>Phát hiện máy đã cài + chạy cập nhật đè (giữ config/token/tài khoản Con/AppLocker, lỗi thì khôi phục bản cũ).</summary>
internal static class CapNhatSetup
{
    private const string DichVuKey = @"SYSTEM\CurrentControlSet\Services\" + Paths.ServiceName;
    /// <summary>Ghi vào mục Ứng dụng sau khi cập nhật xong ⇒ khay (chạy bằng tài khoản thường, đọc được HKLM) báo «đã cập nhật lên bản X» một lần.</summary>
    public const string GiaTriBanVuaCapNhat = "BanVuaCapNhat";

    public static string BanBoCai => typeof(CapNhatSetup).Assembly.GetName().Version?.ToString(3) ?? "0.1.0";

    public static PhatHienCai PhatHien()
    {
        bool coDichVu;
        try { using var k = Registry.LocalMachine.OpenSubKey(DichVuKey); coDichVu = k != null; } catch { coDichVu = false; }
        AgentConfig? cfg = null;
        try { cfg = new ConfigStore().Load(); } catch { }
        return CapNhat.PhatHien(coDichVu, cfg, BanDangCai(), BanBoCai);
    }

    private static string? BanDangCai()
    {
        try
        {
            var svc = Path.Combine(Paths.InstallDir, Paths.ServiceExeName);
            if (File.Exists(svc) && FileVersionInfo.GetVersionInfo(svc).ProductVersion is { Length: > 0 } v) return v;
        }
        catch { }
        try
        {
            using var k = Registry.LocalMachine.OpenSubKey(AppsEntry.Key);
            return k?.GetValue("DisplayVersion") as string;
        }
        catch { return null; }
    }

    /// <summary>Không đóng/mở khay của ai (cả khi có giao diện): tệp khay đang chạy được đổi tên rồi chép bản mới, dịch vụ bản mới thay khay cũ trong vài giây (#777 ThayKhayCu).</summary>
    /// <param name="imLang">Chạy từ dịch vụ (SYSTEM, không có màn hình) — chỉ để ghi log; hai đường chạy như nhau.</param>
    public static KetQuaCapNhat Chay(bool imLang) =>
        CapNhatMay.Chay(Paths.InstallDir, BanBoCai, new WindowsCapNhatOps(), buoc: m => Program.WriteLog((imLang ? "Cập nhật im lặng " : "Cập nhật ") + BanBoCai + ": " + m));

    private sealed class WindowsCapNhatOps : ICapNhatOps
    {

        // KHÔNG giết khay: khay chạy ở mọi tài khoản đang đăng nhập (cả phiên Con khi Ba Mẹ cập nhật từ tài khoản quản trị).
        // Tệp khay đang chạy được đổi tên rồi chép bản mới (ChepDe); dịch vụ bản mới bật khay mới và kết thúc khay cũ trong vài giây (#777).
        public void DungDichVuVaKhay()
        {
            Shell.PowerShell($"try {{ Stop-Service -Name {Paths.ServiceName} -Force -ErrorAction Stop }} catch {{}}", 60000);
            Giet(Paths.ServiceExeName, 10000);
            DonTepCu();
        }

        public void TatTuKhoiDong()
        {
            Shell.Run("sc.exe", new[] { "failure", Paths.ServiceName, "reset=", "0", "actions=", "" }, 30000);
            Shell.Run("sc.exe", new[] { "failureflag", Paths.ServiceName, "0" }, 30000);
        }

        public void BatTuKhoiDong() =>
            Shell.PowerShell($"& sc.exe failure {Paths.ServiceName} reset= 86400 actions= restart/5000/restart/5000/restart/30000 | Out-Null; " +
                             $"& sc.exe failureflag {Paths.ServiceName} 1 | Out-Null", 30000);

        public void ChepTepMoi(string thuMucCai)
        {
            if (!Goi.Co(Paths.ServiceExeName)) throw new FileNotFoundException("bộ cài thiếu " + Paths.ServiceExeName);
            Chep(Paths.ServiceExeName, thuMucCai);
            Chep(Paths.TrayExeName, thuMucCai);
            // Exe vừa chép phải đúng bản của bộ cài này (không phải exe cũ nằm cạnh bộ cài) — lệch ⇒ ném để khôi phục bản cũ
            var banSvc = CapNhat.DocBan(FileVersionInfo.GetVersionInfo(Path.Combine(thuMucCai, Paths.ServiceExeName)).ProductVersion);
            if (banSvc == null || banSvc.ToString(3) != BanBoCai)
                throw new InvalidOperationException($"dịch vụ vừa chép là bản {banSvc?.ToString(3) ?? "?"}, không phải {BanBoCai}");
            var self = Environment.ProcessPath;
            var setupDest = Path.Combine(thuMucCai, Paths.SetupExeName);
            if (!string.IsNullOrEmpty(self) && File.Exists(self) && !string.Equals(Path.GetFullPath(self), Path.GetFullPath(setupDest), StringComparison.OrdinalIgnoreCase))
                ChepDe(() => File.Copy(self, setupDest, true), setupDest);
        }

        /// <summary>#854: «sc.exe start» chỉ GỬI lệnh chạy cho SCM rồi trả về (không chờ Running như Start-Service — Start-Service hết giờ từng bị tính
        /// là cập nhật hỏng trong khi SCM vẫn đang bật dịch vụ). Chờ Running là việc của <see cref="DichVuDangChay"/>.</summary>
        public void ChayDichVuVaKhay()
        {
            try { Installer.SetTrayAndNotice(); } catch (Exception e) { Program.WriteLog("Cập nhật: chưa ghi được mục khay / thông báo: " + e.Message); }
            var dongHo = Stopwatch.StartNew();
            var r = Shell.Run("sc.exe", new[] { "start", Paths.ServiceName }, (int)LuatThuCapNhat.ChoLenhScStart.TotalMilliseconds);
            Program.WriteLog($"Cập nhật: sc start trả mã {r.ExitCode} sau {dongHo.Elapsed.TotalSeconds:0.0} giây");
            // 1056 = ERROR_SERVICE_ALREADY_RUNNING (SCM tự bật lại trước) — không phải lỗi. Chỉ ghi mã: chữ của sc.exe theo bảng mã OEM (Windows tiếng Việt vỡ chữ)
            if (!r.Ok && r.ExitCode != 1056) throw new InvalidOperationException("không chạy được dịch vụ (sc start mã " + r.ExitCode + (r.ExitCode == -1 ? ", " + r.Error : "") + ")");
        }

        /// <summary>#854: chạy thử exe dịch vụ mới (in số bản rồi thoát) để diệt virus quét + .NET giải thư viện gốc xong TRƯỚC khi SCM bật dịch vụ.
        /// Ghi thời gian vào install.log (chẩn đoán từ xa: dịch vụ đọc install.log khi cập nhật hỏng).</summary>
        public void LamNong(string thuMucCai)
        {
            var exe = Path.Combine(thuMucCai, Paths.ServiceExeName);
            var ban = CapNhat.DocBan(FileVersionInfo.GetVersionInfo(exe).ProductVersion);
            if (!CapNhatMay.ChayThuDuoc(ban)) { Program.WriteLog($"Cập nhật: bỏ chạy thử — dịch vụ bản {ban?.ToString(3) ?? "?"} chưa hiểu {CapNhatMay.ThamSoKiemBan}"); return; }
            var dongHo = Stopwatch.StartNew();
            var r = Shell.Run(exe, new[] { CapNhatMay.ThamSoKiemBan }, (int)LuatThuCapNhat.ChoLamNong.TotalMilliseconds);
            Program.WriteLog($"Cập nhật: chạy thử dịch vụ mới mất {dongHo.Elapsed.TotalSeconds:0.0} giây (mã {r.ExitCode}, bản {r.Output.Trim()})");
            if (!r.Ok) throw new InvalidOperationException("chạy thử dịch vụ mới: " + (r.Error.Length > 0 ? r.Error : "mã " + r.ExitCode).Trim());
        }

        public bool DichVuDangChay()
        {
            var han = Stopwatch.StartNew();
            try { return ChoRunning(han); }
            finally { Program.WriteLog($"Cập nhật: chờ dịch vụ Running {han.Elapsed.TotalSeconds:0.0} giây"); }
        }

        /// <summary>Chờ Running tối đa ChoDichVuRunning; dịch vụ báo Stopped liền nhau quá ChoKhiDaDung (đã đổ khi khởi động) ⇒ thôi chờ, không ngồi đủ 3 phút.</summary>
        private static bool ChoRunning(Stopwatch han)
        {
            TimeSpan? dungTu = null;
            do
            {
                var r = Shell.PowerShell($"(Get-Service -Name {Paths.ServiceName}).Status", 15000);
                var tt = r.Ok ? r.Output.Trim() : "";
                if (tt.Equals("Running", StringComparison.OrdinalIgnoreCase)) return true;
                if (tt.Equals("Stopped", StringComparison.OrdinalIgnoreCase)) { dungTu ??= han.Elapsed; if (han.Elapsed - dungTu >= LuatThuCapNhat.ChoKhiDaDung) return false; }
                else dungTu = null;
                Thread.Sleep(2000);
            } while (han.Elapsed < LuatThuCapNhat.ChoDichVuRunning);
            return false;
        }

        public void GhiPhienBan(string thuMucCai, string ban)
        {
            AppsEntry.Register(thuMucCai, ban);
            using var k = Registry.LocalMachine.CreateSubKey(AppsEntry.Key);
            k.SetValue(GiaTriBanVuaCapNhat, ban);
        }

        private static void Giet(string exe, int cho)
        {
            foreach (var p in Process.GetProcessesByName(Path.GetFileNameWithoutExtension(exe)))
            {
                try { p.Kill(); p.WaitForExit(cho); } catch { }
                p.Dispose();
            }
        }

        private static void Chep(string tep, string thuMucCai)
        {
            var dich = Path.Combine(thuMucCai, tep);
            ChepDe(() => { if (!Goi.ChepRa(tep, dich)) throw new FileNotFoundException("bộ cài thiếu " + tep); }, dich);
        }

        /// <summary>Tệp đích đang chạy (khay của người đang dùng máy) ⇒ Windows cho ĐỔI TÊN tệp đang chạy: đổi sang «.cu-…» rồi chép bản mới.</summary>
        private static void ChepDe(Action chep, string dich)
        {
            try { chep(); }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException)
            {
                if (!File.Exists(dich)) throw;
                var cu = dich + ".cu-" + Guid.NewGuid().ToString("N")[..8];
                File.Move(dich, cu);
                try { chep(); }
                catch
                {
                    try { if (!File.Exists(dich)) File.Move(cu, dich); } catch { }   // đầy đĩa… ⇒ giữ exe cũ
                    throw;
                }
            }
        }

        /// <summary>Xoá các tệp «.cu-…» của lần cập nhật trước (khay cũ đã thoát).</summary>
        private static void DonTepCu()
        {
            try
            {
                foreach (var f in Directory.GetFiles(Paths.InstallDir, "*.cu-*"))
                    try { File.Delete(f); } catch { }
            }
            catch { }
        }
    }
}

/// <summary>Màn cập nhật: «Cập nhật AiiGrow lên bản X» (bản đang cài → bản mới), hoặc «Đã là bản mới nhất» + Mở lại / Sửa cài đặt.</summary>
internal sealed class CapNhatForm : Form
{
    private readonly PhatHienCai _ph;
    // Xếp dọc tự co theo nội dung (không toạ độ cố định): chữ dài / 150% đẩy nút xuống chứ không đẩy nút ra khỏi khung.
    private static int S(int v) => AiiGrow.ClayUi.Clay.Si(v);
    private readonly Label _tieuDe = new() { AutoSize = true, MaximumSize = new Size(S(520), 0), Font = AiiGrow.ClayUi.PhongChu.Tao(16f, FontStyle.Bold), ForeColor = SetupForm.Chu, Margin = new Padding(0, 0, 0, S(12)) };
    private readonly Label _loi = new() { AutoSize = true, MaximumSize = new Size(S(520), 0), Font = AiiGrow.ClayUi.PhongChu.Tao(11f), ForeColor = SetupForm.Chu2, Margin = new Padding(0, 0, 0, S(16)) };
    private readonly ProgressBar _thanh = new() { Size = new Size(S(520), S(6)), Style = ProgressBarStyle.Marquee, Visible = false, Margin = new Padding(0, 0, 0, S(16)) };
    private readonly FlowLayoutPanel _nut = new() { AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, FlowDirection = FlowDirection.LeftToRight, WrapContents = true, MaximumSize = new Size(S(540), 0), Margin = Padding.Empty };
    private bool _dangChay;

    /// <summary>Ba Mẹ chọn «Sửa cài đặt» ⇒ Program mở trình cài đầy đủ (ghép lại / đổi tài khoản Con).</summary>
    public bool MuonSua { get; private set; }

    public CapNhatForm(PhatHienCai ph)
    {

        AiiGrow.ClayUi.Clay.KhongMnemonic(this);   // «&» trong chữ (Phần quà & điểm) hiện đúng, không thành phím tắt
        _ph = ph;
        Text = "AiiGrow";
        using (var ic = typeof(CapNhatForm).Assembly.GetManifestResourceStream("aiigrow.ico")) if (ic != null) Icon = new Icon(ic);   // icon E ở thanh tiêu đề
        Font = AiiGrow.ClayUi.PhongChu.Tao(11f);
        AutoSize = true; AutoSizeMode = AutoSizeMode.GrowAndShrink;
        MinimumSize = new Size(S(600), 0);
        FormBorderStyle = FormBorderStyle.FixedDialog;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        BackColor = SetupForm.Nen;
        var cot = new FlowLayoutPanel
        {
            AutoSize = true, AutoSizeMode = AutoSizeMode.GrowAndShrink, FlowDirection = FlowDirection.TopDown, WrapContents = false,
            Padding = new Padding(S(32), S(28), S(32), S(20)), Margin = Padding.Empty, BackColor = SetupForm.Nen,
        };
        cot.Controls.AddRange(new Control[] { _tieuDe, _loi, _thanh, _nut });
        Controls.Add(cot);
        FormClosing += (_, e) => { if (_dangChay) e.Cancel = true; };
        // #854: hộp mở sau hộp UAC / từ trình duyệt hay nằm khuất sau cửa sổ khác (trông như bộ cài treo) ⇒ lúc hiện thì nổi lên trước + lấy
        // tiêu điểm; TopMost chỉ bật thoáng qua (không đè hộp UAC / cửa sổ khác suốt lúc hộp mở)
        Shown += (_, _) => NoiLenTruoc();
        if (ph.CheDo == CheDoBoCai.CapNhat) ManCapNhat(); else ManMoiNhat();
        // #854: đọc tài khoản (PowerShell + ADSI, vài giây) ngoài luồng giao diện — hộp mở ngay; xong thì chỉ NỐI lời nhắc (+ nút «Sửa cài đặt»
        // ở màn cập nhật), không vẽ lại nút đang được bấm
        Load += async (_, _) =>
        {
            var nhac = await Task.Run(() => LoiNhacTenCam());
            if (nhac.Length == 0 || IsDisposed || _dangChay || _daChay) return;
            _loi.Text += nhac;
            if (ph.CheDo == CheDoBoCai.CapNhat && _nut.Controls.Count > 0)
            {
                var sua = Nut("Sửa cài đặt", false, () => { MuonSua = true; Close(); });
                _nut.Controls.Add(sua);
                _nut.Controls.SetChildIndex(sua, _nut.Controls.Count - 2);   // trước «Để sau»
            }
            CenterToScreen();   // hộp tự giãn theo chữ dài ⇒ canh giữa lại, nút không tụt khỏi màn
        };
    }

    /// <summary>Đã bấm «Cập nhật» (màn kết quả thay màn đầu) ⇒ không vẽ lại màn đầu.</summary>
    private bool _daChay;

    private void NoiLenTruoc()
    {
        try
        {
            TopMost = true;
            Activate();
            BringToFront();
            var t = new System.Windows.Forms.Timer { Interval = 1500 };
            t.Tick += (_, _) => { t.Stop(); t.Dispose(); try { if (!IsDisposed) TopMost = false; } catch { } };
            t.Start();
        }
        catch { }
    }

    private void ManCapNhat()
    {
        _tieuDe.Text = "Cập nhật AiiGrow lên bản " + CapNhat.Hien(_ph.BanMoi);
        _loi.Text = $"Máy này đang chạy AiiGrow bản {CapNhat.Hien(_ph.BanDangCai)} → bản mới {CapNhat.Hien(_ph.BanMoi)}.\n\n" +
                    "Cập nhật giữ nguyên ghép máy, tài khoản của Con và các luật Ba Mẹ đã đặt — không phải ghép lại. " +
                    "Mất khoảng một phút; nếu có lỗi, AiiGrow tự quay về bản cũ để máy vẫn được bảo vệ.";
        _nut.Controls.Clear();
        _nut.Controls.Add(Nut("Cập nhật", true, CapNhatNgay));
        _nut.Controls.Add(Nut("Để sau", false, Close));
    }

    private void ManMoiNhat()
    {
        _tieuDe.Text = "AiiGrow đã là bản mới nhất";
        _loi.Text = $"Máy này đang chạy AiiGrow bản {CapNhat.Hien(_ph.BanDangCai)} (bộ cài này: {CapNhat.Hien(_ph.BanMoi)}). Không cần cập nhật.\n\n" +
                    "«Mở lại AiiGrow» chạy lại dịch vụ và biểu tượng ở khay. «Sửa cài đặt» mở trình cài đầy đủ (ghép lại, đổi tài khoản của Con).";
        _nut.Controls.Clear();
        _nut.Controls.Add(Nut("Mở lại AiiGrow", true, MoLai));
        _nut.Controls.Add(Nut("Sửa cài đặt", false, () => { MuonSua = true; Close(); }));
        _nut.Controls.Add(Nut("Đóng", false, Close));
    }

    /// <summary>#854: tài khoản của bé mang tên cấm (vd «con») ⇒ lời nhắc cho Ba Mẹ; không đọc được danh sách thì im. Chạy ngoài luồng giao diện.</summary>
    private static string LoiNhacTenCam()
    {
        try
        {
            // chỉ tài khoản AiiGrow đang áp cho bé (cấu hình có SID) — tài khoản tên cấm bỏ không ai dùng thì không nhắc
            var ds = TaiKhoanCon.DocMay();
            AgentConfig? cfg = null;
            try { cfg = new ConfigStore().Load(); } catch { }
            var cam = TenThietBi.TaiKhoanCam(ds, TaiKhoanCon.ChonSids(cfg?.ChildSid, ds));
            if (cam.Count == 0) return "";
            Program.WriteLog($"Cập nhật: {cam.Count} tài khoản Windows của bé mang tên cấm (hồ sơ tạm)");   // không ghi tên: install.log có thể lên log chẩn đoán
            return "\n\n" + CauLoiCai.TaiKhoanTenCam(cam);
        }
        catch { return ""; }
    }

    private async void CapNhatNgay()
    {
        _dangChay = true;
        _daChay = true;
        _nut.Enabled = false;
        _thanh.Visible = true;
        _loi.Text = "Đang cập nhật… (dừng AiiGrow, sao lưu bản cũ, chép bản mới, chạy lại)";
        var kq = await Task.Run(() => CapNhatSetup.Chay(imLang: false));
        Program.WriteLog("Cập nhật (có giao diện): " + kq.Log);
        _dangChay = false;
        _thanh.Visible = false;
        _nut.Enabled = true;
        _tieuDe.Text = kq.Ok ? "Đã cập nhật lên bản " + CapNhat.Hien(_ph.BanMoi) : "Chưa cập nhật được";
        _tieuDe.ForeColor = kq.Ok ? SetupForm.Chinh : SetupForm.Loi;
        _loi.Text = kq.Ok ? "AiiGrow đang chạy bản mới. Ghép máy và luật của Ba Mẹ giữ nguyên. Biểu tượng khay chạy lại bằng bản mới trong ít giây." : CauLoiCai.CapNhatLoi(kq);   // #689: nhật ký bước chỉ ở install.log
        _nut.Controls.Clear();
        _nut.Controls.Add(Nut("Đóng", true, Close));
    }

    private async void MoLai()
    {
        _daChay = true;   // kết quả «Đã chạy lại» không bị lời nhắc tới muộn vẽ đè
        _nut.Enabled = false;
        var r = await Task.Run(() => Shell.PowerShell($"Start-Service -Name {Paths.ServiceName}", 60000));
        var tray = Path.Combine(Paths.InstallDir, Paths.TrayExeName);
        // chỉ xét khay BẢN MỚI (tên đúng «AiiGrow.Tray»): khay cũ bộ cập nhật đổi tên «AiiGrow.Tray.exe.cu-…» vẫn chạy thì vẫn mở bản mới —
        // bản mới (#308, Program.cs) thấy mutex do khay cũ giữ mà không ai nhận lời gọi ⇒ kết thúc khay cũ cùng phiên rồi tự làm bản chính
        if (File.Exists(tray) && Process.GetProcessesByName(Path.GetFileNameWithoutExtension(Paths.TrayExeName)).Length == 0)
            try { Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows), "explorer.exe"), "\"" + tray + "\"") { UseShellExecute = false })?.Dispose(); } catch { }
        _nut.Enabled = true;
        _loi.Text = r.Ok ? "Đã chạy lại AiiGrow." : CauLoiCai.DichVu;   // #689: stderr PowerShell không hiện cho Ba Mẹ
    }

    private static Button Nut(string chu, bool chinh, Action bam)
    {
        // Nút Clay như trình cài (thân 44 theo DPI + lề bóng); rộng theo chữ, tối thiểu 150/180 theo DPI
        var font = AiiGrow.ClayUi.PhongChu.Tao(11f, FontStyle.Bold);
        var rong = Math.Max(S(chinh ? 180 : 150), TextRenderer.MeasureText(chu, font).Width + S(48));
        var b = new AiiGrow.ClayUi.ClayButton
        {
            Text = chu, AutoSize = false, Size = new Size(rong, AiiGrow.ClayUi.Clay.Si(44) + AiiGrow.ClayUi.VeNut.LeBong.Vertical),
            BackColor = chinh ? SetupForm.Chinh : AiiGrow.ClayUi.Clay.The, ForeColor = SetupForm.Chu, LaChinh = chinh,
            Font = font, Margin = new Padding(0, 0, S(12), 0), UseMnemonic = false,
        };
        b.Click += (_, _) => bam();
        return b;
    }
}
