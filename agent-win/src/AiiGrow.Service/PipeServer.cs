using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Text;
using System.Text.Json;
using AiiGrow.Core;

namespace AiiGrow.Service;

/// <summary>Named pipe cho tray. ACL: SYSTEM + Administrators toàn quyền, người dùng đã đăng nhập đọc/ghi.</summary>
public sealed class PipeServer : BackgroundService
{
    private readonly ILogger<PipeServer> _log;
    /// <summary>#741: ghi nhật ký «trang bị chặn đang mở» mỗi trang một lần / <see cref="TrangChanWeb.NghiGiay"/> giây.</summary>
    private readonly TrangChanWeb _baoTrangChan = new();
    private readonly AgentRuntime _rt;

    /// <summary>Khách của pipe có phải đúng exe khay đã cài không (review PR #59, P2-3a) — tiêm được cho dev/test.</summary>
    private readonly Func<IntPtr, bool> _laKhayThat;
    private readonly Dictionary<string, (DateTimeOffset Luc, PipeResponse Tra)> _playInfoNho = new(StringComparer.OrdinalIgnoreCase);
    private int _playInfoRev = -1;   // AgentRuntime.PolicyRev lúc nhớ — dong-bo đổi phần ảnh hưởng đổi sao (bật/tắt, chế độ, phiên chơi, mục) ⇒ bỏ hết. Policy KHÔNG mang số sao / giá ⇒ sao đổi trên máy chủ chỉ hiện sau hạn nhớ (60 / 15 giây)

    public PipeServer(ILogger<PipeServer> log, AgentRuntime rt) : this(log, rt, KhayDaCai) { }
    public PipeServer(ILogger<PipeServer> log, AgentRuntime rt, Func<IntPtr, bool> laKhayThat) { _log = log; _rt = rt; _laKhayThat = laKhayThat; _nd = new NguoiDungMay(rt, log); }

    /// <summary>06/11 (L13): chọn tên + PIN, quên PIN, Ba Mẹ nhập mã, đổi bé / khoá lại.</summary>
    private readonly NguoiDungMay _nd;
    private readonly ChanBaoLap _baoThoat = new();   // 14/11: «Thoát AiiGrow…» báo Ba Mẹ tối đa 1 lần / bé / 10 phút

    /// <summary>Mặc định: exe của tiến trình khách (GetNamedPipeClientProcessId) = AiiGrow.Tray.exe (hoặc bản cũ «.cu-…» lúc cập nhật) cùng
    /// thư mục với dịch vụ. Dịch vụ chạy ngoài thư mục cài (bản dev) ⇒ không kiểm (<see cref="KhayThat.LaBanDev"/>).</summary>
    public static bool KhayDaCai(IntPtr pipeHandle)
        => KhayThat.LaBanDev(AppContext.BaseDirectory, Paths.InstallDir)
           || KhayThat.La(SessionHelper.PipeClientImage(pipeHandle), Path.Combine(AppContext.BaseDirectory, Paths.TrayExeName));

    private static NamedPipeServerStream Create()
    {
        var sec = new PipeSecurity();
        sec.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.LocalSystemSid, null), PipeAccessRights.FullControl, AccessControlType.Allow));
        sec.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.BuiltinAdministratorsSid, null), PipeAccessRights.FullControl, AccessControlType.Allow));
        sec.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.AuthenticatedUserSid, null), PipeAccessRights.ReadWrite, AccessControlType.Allow));
        return NamedPipeServerStreamAcl.Create(PipeNames.Tray, PipeDirection.InOut,
            NamedPipeServerStream.MaxAllowedServerInstances, PipeTransmissionMode.Byte, PipeOptions.Asynchronous, 0, 0, sec);
    }

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        while (!ct.IsCancellationRequested)
        {
            NamedPipeServerStream server;
            try { server = Create(); }
            catch (Exception e)
            {
                _log.LogError(e, "Không tạo được named pipe");
                await Task.Delay(5000, ct);
                continue;
            }
            try { await server.WaitForConnectionAsync(ct); }
            catch (OperationCanceledException) { server.Dispose(); break; }
            catch { server.Dispose(); continue; }
            _ = Task.Run(() => HandleAsync(server, ct), ct);
        }
    }

    private async Task HandleAsync(NamedPipeServerStream pipe, CancellationToken ct)
    {
        using (pipe)
        {
            try
            {
                using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                cts.CancelAfter(TimeSpan.FromSeconds(25));
                var enc = new UTF8Encoding(false);
                using var r = new StreamReader(pipe, enc, false, 4096, leaveOpen: true);
                using var w = new StreamWriter(pipe, enc, 4096, leaveOpen: true) { AutoFlush = true };
                var line = await r.ReadLineAsync(cts.Token);
                PipeResponse resp;
                try
                {
                    var req = string.IsNullOrEmpty(line) ? null : JsonSerializer.Deserialize<PipeRequest>(line, Json.Options);
                    var h = pipe.SafePipeHandle.DangerousGetHandle();
                    var clientSession = SessionHelper.PipeClientSession(h);
                    bool khay = (req?.Cmd is PipeCmd.Foreground or PipeCmd.Play or PipeCmd.PlayInfo or PipeCmd.XinDuyet
                                     or PipeCmd.HoSo or PipeCmd.DangNhapBe or PipeCmd.QuenPin or PipeCmd.BaMeDangXuat or PipeCmd.BaMeMo or PipeCmd.MaOffline
                                     or PipeCmd.DangXuat or PipeCmd.KhoaLai or PipeCmd.BaoThoat or PipeCmd.HoiNhiemVu or PipeCmd.BoGo or PipeCmd.VeTrang or PipeCmd.MayTrang
                                 || (req?.Cmd == PipeCmd.Request && (LoaiXin.LaXinMo(req.Kind) || req.Kind == LoaiXin.VaySao))) && _laKhayThat(h);
                    resp = req == null ? new PipeResponse { Ok = false, Error = "Lệnh rỗng" } : await DispatchAsync(req, clientSession, khay, cts.Token);
                }
                catch (Exception e)
                {
                    _log.LogWarning(e, "Lệnh pipe lỗi");
                    resp = new PipeResponse { Ok = false, Error = CauLoi.Tu(e) };   // #688: chi tiết vào log, khay chỉ nhận câu tiếng Việt
                }
                if (resp is { Ok: false, Error: { } loi } && !CauLoi.HienDuoc(loi))   // #688: chốt chung — mọi lệnh (NguoiDungMay trả e.Message…) không lọt câu .NET ra khay
                {
                    _log.LogInformation("Câu lỗi kỹ thuật đã thay trước khi gửi khay: {Loi}", loi);
                    resp.Error = CauLoi.LoiTrongMay;
                }
                if (resp is { Ok: false, Message: { } cau } && !CauLoi.HienDuoc(cau)) resp.Message = null;   // Loi() chép câu sang Message
                await w.WriteLineAsync(JsonSerializer.Serialize(resp, Json.Options).AsMemory(), ct);   // ct dịch vụ, không cts: hết 25 giây vẫn gửi được câu lỗi cho khay
                try { pipe.WaitForPipeDrain(); } catch { }
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                _log.LogDebug(e, "Pipe client lỗi");
            }
            catch (OperationCanceledException) { }
        }
    }

    /// <summary>05/11 (L11): mất mạng ⇒ lưu lời xin vào config, lần đồng bộ được kế tiếp dịch vụ tự gửi (AgentWorker › GuiXinChoMang).</summary>
    private PipeResponse LuuChoMang(LoiXinCho x)
    {
        int n = 0;
        var dn = _rt.Config?.DangNhap;   // #684: nhớ bé đang dùng máy — lời xin bị bỏ chỉ báo lại đúng bé đó
        if (dn != null && DangNhapView.HienTai(dn, DateTimeOffset.Now) == LoaiNguoiDung.Con) x.BeId ??= dn.ConId;
        try { var moi = _rt.Store.Update(c => c.XinCho.Them(x)) ?? throw new IOException("không ghi được cấu hình"); n = moi.XinCho.Items.Count; _rt.NapLaiConfig(moi); }
        catch (Exception e) { _log.LogWarning("Không lưu được lời xin chờ mạng: {m}", e.Message); return new PipeResponse { Ok = false, Error = "Chưa có mạng, con thử lại sau nhé." }; }
        _log.LogInformation("Mất mạng: đã lưu lời xin {loai} {muc} chờ có mạng ({n})", x.Loai, x.Muc, n);
        return new PipeResponse { Ok = true, Status = "cho_mang", Id = x.Ma, Message = n.ToString() };
    }

    /// <summary>Trạng thái cho khay của phiên <paramref name="phienGoi"/> + cờ «phiên này có phải của Con không» (khay phiên Ba Mẹ tự thoát — BUG-007).</summary>
    private TrayState TrangThaiChoPhien(DateTimeOffset now, int phienGoi)
    {
        var st = _rt.BuildState(now);
        st.PhienCon = QuyenPhien.KhayChayOPhien(SessionHelper.SessionUser(phienGoi), _rt.Config?.ChildUser, _rt.TaiKhoanMay);
        if (st.PhienCon && QuyenPhien.ChacLaPhienCon(phienGoi, _rt.ChildSessionId)) st.BoGoMay = _rt.BoGoMay?.ToList();   // #1406
        return st;
    }

    private string? _trangVeLog;   // chỉ ghi nhật ký khi đổi
    private string? BeDangDung(DateTimeOffset now)
        => _rt.BuildState(now) is { NguoiDung: LoaiNguoiDung.Con } s ? s.BeId : null;

    /// <param name="khayThat">Khách là đúng exe khay đã cài — chỉ tính cho Foreground / Play (lệnh khác: false, không dùng).</param>
    private async Task<PipeResponse> DispatchAsync(PipeRequest req, int clientSession, bool khayThat, CancellationToken ct)
    {
        var childSession = _rt.ChildSessionId;
        // Báo app tiền cảnh: chỉ phiên của Con. Xin giờ / mở phiên chơi / lệnh ghi học viên: thêm phiên đang ngồi trước màn hình. Học viên đọc: mọi phiên.
        bool fromChild = QuyenPhien.LaPhienCon(clientSession, childSession);
        var manHinh = SessionHelper.ActiveConsoleSession();
        bool duocXin = QuyenPhien.DuocXinHoacChoi(clientSession, childSession, manHinh);
        var now = DateTimeOffset.Now;

        switch (req.Cmd)
        {
            case PipeCmd.State:
                return new PipeResponse { Ok = true, State = TrangThaiChoPhien(now, clientSession) };

            case PipeCmd.Foreground:
            {
                // Chỉ khay thật: app khác trong phiên Con giả lời báo («không có cửa sổ») sẽ ngừng được đồng hồ phiên chơi.
                if (fromChild && khayThat) _rt.SetForeground(req.AppId, req.AppName, req.TieuDe, clientSession);
                var stFg = TrangThaiChoPhien(now, clientSession);
                if (fromChild && khayThat && stFg.TrangXem is { ViPham: true } tx)   // #741: tab của phiên Con — chỉ khay thật của phiên Con nhận
                {
                    stFg.TrangChan = tx.Mien; stFg.TrangChanLoai = tx.MaLoai; stFg.TrangChanNguon = tx.MaNguon;
                    if (tx.Nguon != NguonTrang.TrangAiiGrow) stFg.TrangChanUrl = TrangChanVi.Url(_rt.Config?.Server, tx.Mien, _rt.WebChanDangAp, tx.MaLoai);   // #741: nền trang chặn tiếng Việt
                }
                bool baoTc;
                lock (_baoTrangChan) baoTc = stFg.TrangChan is { } tc0 && _baoTrangChan.NenHien(tc0, now);
                if (baoTc && stFg.TrangChan is { } tc)
                    _log.LogInformation("#741 Trang bị chặn đang mở trên {exe}: {mien} ({loai}, {nguon}; Theo danh sách: {ds})", req.AppId, tc, stFg.TrangChanLoai, stFg.TrangChanNguon, _rt.WebChiChoPhepDangAp);
                return new PipeResponse { Ok = true, State = stFg };
            }

            case PipeCmd.PlayInfo:
            {
                // Grow hiện «≈ X phút chơi»: phien/xet cho mục Giải trí đầu tiên (hoặc AppId nếu có). Chỉ trả số phút, không trả sao.
                if (!duocXin) return new PipeResponse { Ok = false, Error = "Chỉ tài khoản của con xem được" };
                // như Play: chỉ khay đã cài, chỉ mục trong PlayChoices (không cho tiến trình lạ dùng token máy hỏi phien/xet tuỳ ý — review #75)
                if (!khayThat) return new PipeResponse { Ok = false, Error = "Chỉ ứng dụng AiiGrow đã cài trên máy được hỏi" };
                var cfg = _rt.Config;
                if (cfg is not { Paired: true }) return new PipeResponse { Ok = false, Error = "Máy chưa ghép với bố mẹ" };
                var choices = _rt.PlayChoices;
                var muc = !string.IsNullOrWhiteSpace(req.AppId) ? req.AppId!.Trim() : choices.FirstOrDefault() ?? "";
                if (muc.Length == 0) return new PipeResponse { Ok = true, Status = "khong_co_muc" };
                if (!choices.Contains(muc, StringComparer.OrdinalIgnoreCase)) return new PipeResponse { Ok = false, Error = "Mục này Ba Mẹ chưa cho đổi sao" };
                // nhớ: «được» 60 giây, «từ chối» 15 giây (hết sao thì mỗi lần mở hộp / làm mới không bắn thêm phien/xet; Ba Mẹ thêm sao thì hiện sau ≤15 giây)
                lock (_playInfoNho)
                {
                    if (_playInfoRev != _rt.PolicyRev) { _playInfoNho.Clear(); _playInfoRev = _rt.PolicyRev; }
                    if (_playInfoNho.TryGetValue(muc, out var nho) && now - nho.Luc < (nho.Tra.Status == "duoc" ? TimeSpan.FromSeconds(60) : TimeSpan.FromSeconds(15))) return nho.Tra;
                }
                try
                {
                    using var api = new ApiClient(cfg.Server, cfg.Token);
                    var xet = await api.CheckPlayAsync(muc, ct);
                    var tra = new PipeResponse { Ok = true, Status = xet.Duoc ? "duoc" : "tu_choi", Message = xet.Duoc ? null : (xet.Cau ?? xet.LyDo), PlayMinutes = xet.Duoc ? xet.PhutHienThi : 0 };
                    lock (_playInfoNho) _playInfoNho[muc] = (now, tra);
                    return tra;
                }
                catch (Exception e) when (e is not OperationCanceledException) { _log.LogDebug(e, "play-info lỗi"); return new PipeResponse { Ok = false, Error = CauLoi.Tu(e) }; }   // cả lỗi đọc JSON (phutToiDa lẻ…)
            }

            case PipeCmd.Request:
            {
                if (!duocXin) return new PipeResponse { Ok = false, Error = "Chỉ tài khoản của con được gửi lời xin" };
                var cfg = _rt.Config;
                if (cfg is not { Paired: true }) return new PipeResponse { Ok = false, Error = "Máy chưa ghép với bố mẹ" };
                // «Xin mở trang hoặc app» (mo_web / cai_app): giá trị ở AppId. Máy chủ chuẩn hoá + quyết; ở đây chỉ chặn ô trống / quá dài.
                if (LoaiXin.LaXinMo(req.Kind))
                {
                    // như Play: chỉ khay đã cài — tiến trình lạ trong phiên Con không gửi được lời xin mở tuỳ ý bằng token máy (review #75)
                    if (!khayThat) return new PipeResponse { Ok = false, Error = "Chỉ ứng dụng AiiGrow đã cài trên máy được gửi lời xin này" };
                    var muc = XinMoView.ChuanMuc(req.AppId);
                    if (muc == null) return new PipeResponse { Ok = false, Error = "Con ghi địa chỉ trang hoặc tên app nhé." };
                    try
                    {
                        using var api = new ApiClient(cfg.Server, cfg.Token);
                        var res = await api.CreateOpenRequestAsync(req.Kind!, muc, req.Note, ct);
                        if (res.KetQua == XinMoView.BoQua) return new PipeResponse { Ok = false, Status = res.KetQua, Error = XinMoView.BoQuaCau };   // #741: không có lời xin ở Ba Mẹ
                        if (res.KetQua != "cho") _rt.RequestSyncSoon();   // quy tắc tự duyệt ⇒ luật mới về ngay
                        return new PipeResponse { Ok = true, Id = res.Id, Status = res.KetQua };
                    }
                    catch (ApiException e) { return new PipeResponse { Ok = false, Error = e.Message }; }
                }
                // 15/11 (#263/#265): «Xin Ba Mẹ cho vay sao» (số sao ở Minutes) — thay «xin thêm giờ» / «ngoại lệ»; mất mạng ⇒ lưu, có mạng tự gửi (L11).
                if (req.Kind != LoaiXin.VaySao) return new PipeResponse { Ok = false, Error = "Lời xin này không còn dùng nữa. Con xin Ba Mẹ cho vay sao nhé." };
                // như «xin mở»: chỉ khay đã cài — tiến trình lạ trong phiên Con không gửi được lời xin bằng token máy (review #75)
                if (!khayThat) return new PipeResponse { Ok = false, Error = "Chỉ ứng dụng AiiGrow đã cài trên máy được gửi lời xin này" };
                var soSao = XinVayView.Kep(req.Minutes > 0 ? req.Minutes : XinVayView.MacDinh);
                var nhan = XinVayView.LyDo(req.Note);
                try
                {
                    using var api = new ApiClient(cfg.Server, cfg.Token);
                    var res = await api.XinVayAsync(soSao, nhan, string.IsNullOrWhiteSpace(req.Id) ? null : req.Id!.Trim(), ct);
                    if (res.KetQua is not ("cho" or "")) _rt.RequestSyncSoon();
                    return new PipeResponse { Ok = true, Id = res.Id, Status = string.IsNullOrEmpty(res.KetQua) ? "cho" : res.KetQua };
                }
                catch (ApiException e) when (e.LaLoiDuongTruyen)
                {
                    return LuuChoMang(new LoiXinCho { Loai = LoaiXin.VaySao, Muc = string.IsNullOrWhiteSpace(req.Id) ? null : req.Id!.Trim(), Phut = soSao, LyDo = nhan, Luc = now });
                }
                catch (ApiException e) when (XinTrung.La(e)) { return new PipeResponse { Ok = false, Error = XinTrung.Cau }; }   // #727 (#684)
                catch (ApiException e) { return new PipeResponse { Ok = false, Error = e.Message }; }
            }

            case PipeCmd.XinDuyet:
            {
                // 05/11 (L4): «Xin Ba Mẹ duyệt» app / web lạ (màn chặn tự gửi, hoặc Con bấm). Như «xin mở»: chỉ khay đã cài, chỉ phiên Con / màn hình.
                if (!duocXin) return new PipeResponse { Ok = false, Error = "Chỉ tài khoản của con được gửi lời xin" };
                if (!khayThat) return new PipeResponse { Ok = false, Error = "Chỉ ứng dụng AiiGrow đã cài trên máy được gửi lời xin này" };
                var cfg = _rt.Config;
                if (cfg is not { Paired: true }) return new PipeResponse { Ok = false, Error = "Máy chưa ghép với Ba Mẹ" };
                var kieu = XinThemChonView.ChuanKieu(req.Kieu);
                string? sha256 = null, kyBoi = null, trangCai = null;
                string? muc;
                if (kieu == XinThemChonView.KieuTep)
                {
                    // #1019: khay gửi URL file:/// của tệp bé chọn; DỊCH VỤ tự băm (không tin băm của khay) và tự dựng lại URL chuẩn từ đường dẫn
                    var tep = XinTepView.DuongDan(req.AppId);
                    if (tep == null) return new PipeResponse { Ok = false, Status = "tep_sai", Error = XinTepView.LaChuoiFile(req.AppId) ? XinTepView.KhongPhaiOMay : XinTepView.KhongThay };
                    if (!XinTepView.DuoiHopLe(tep)) return new PipeResponse { Ok = false, Status = "tep_sai", Error = XinTepView.SaiDuoi };
                    // ổ mạng / subst chỉ có trong phiên của bé — dịch vụ (phiên 0) không thấy, Chrome cũng không mở qua luật này được
                    try { if (new DriveInfo(tep[..1]).DriveType is not (DriveType.Fixed or DriveType.Removable)) return new PipeResponse { Ok = false, Status = "tep_sai", Error = XinTepView.KhongPhaiOMay }; }
                    catch { return new PipeResponse { Ok = false, Status = "tep_sai", Error = XinTepView.KhongPhaiOMay }; }
                    // đúng hoa thường trên đĩa: URL được duyệt phải trùng URL Chrome dùng khi mở tệp từ Explorer / thanh tải về
                    tep = XinTepView.HoaThuongThat(tep, TepMayThat.Mot);
                    if (tep == null) return new PipeResponse { Ok = false, Status = "tep_sai", Error = XinTepView.KhongThay };
                    muc = XinTepView.Url(tep);
                    if (muc == null) return new PipeResponse { Ok = false, Status = "tep_sai", Error = XinTepView.DuongDai };
                    sha256 = XinTepView.BamTep(tep);
                    if (sha256 == null)
                        return new PipeResponse { Ok = false, Status = "tep_sai", Error = File.Exists(tep) && new FileInfo(tep).Length > XinTepView.TranByte ? XinTepView.QuaLon : XinTepView.KhongThay };
                    req.AppName = XinTepView.Ten(tep);
                }
                else muc = XinMoView.ChuanMuc(req.AppId);
                if (muc == null) return new PipeResponse { Ok = false, Error = "Con ghi địa chỉ trang hoặc tên app nhé." };
                // #422: thẻ «Trang web» ⇒ kiểm tên miền tại máy (máy chủ cũng kiểm, trả web_sai) — lưu chờ mạng chỉ lời xin đúng dạng
                // #1019: chuỗi «file:» ở thẻ web ⇒ báo đúng lý do (khay mới đã tự chuyển sang thẻ «Tệp trên máy»)
                if (kieu == XinThemChonView.KieuWeb && XinTepView.LaChuoiFile(muc)) return new PipeResponse { Ok = false, Status = "la_tep", Error = XinTepView.LaTep };
                if (kieu == XinThemChonView.KieuWeb)
                {
                    muc = XinThemChonView.ChuanWeb(muc);
                    if (muc == null) return new PipeResponse { Ok = false, Status = "web_sai", Error = XinThemChonView.WebSai };
                }
                else if (kieu != XinThemChonView.KieuTep)
                {
                    // #1482: băm + người ký do dịch vụ tự đọc, không lấy của khay. Chưa có băm ⇒ nói con làm gì, không gửi lời xin không mở được tệp
                    (sha256, kyBoi, var cau) = await _rt.BoCai.ChoLoiXin(muc, ct);
                    if (cau != null) return new PipeResponse { Ok = false, Status = "mo_lai_tep", Error = cau };
                    // #1506: tên app lấy từ tệp đã kiểm chữ ký; tệp tải từ trang Ba Mẹ đã cho cài app ⇒ máy chủ đồng ý luôn
                    if (sha256 != null && !string.IsNullOrEmpty(kyBoi))
                    {
                        req.AppName = _rt.BoCai.TenHien(sha256) ?? req.AppName;
                        trangCai = await _rt.BoCai.TrangCaiCua(sha256, ct);
                    }
                }
                try
                {
                    using var api = new ApiClient(cfg.Server, cfg.Token);
                    var res = await api.XinDuyetAsync(muc, req.AppName, req.Note, kieu, ct, sha256, kyBoi, trangCai);
                    var st = string.IsNullOrEmpty(res.KetQua) ? "cho" : res.KetQua;
                    // #741: máy chủ bỏ qua lời xin (công cụ hệ thống — bảng #780) ⇒ KHÔNG có lời xin nào ở Ba Mẹ: không báo bé «Đã gửi»
                    if (st == XinMoView.BoQua) return new PipeResponse { Ok = false, Status = st, Error = XinMoView.BoQuaCau };
                    RequestStatus? kq = null;
                    if (st != "cho")
                    {
                        _rt.RequestSyncSoon();
                        // #307: có kết quả ngay (máy chủ tự duyệt / lời xin cũ đã trả lời) ⇒ kèm đủ nhóm, người duyệt, lời nhắn — khay không phải đoán
                        if (!string.IsNullOrEmpty(res.Id))
                            try { kq = await api.GetRequestAsync(res.Id, ct); } catch (ApiException) { /* hộp hỏi lại theo id */ }
                    }
                    return new PipeResponse { Ok = true, Id = res.Id, Status = st, KetQua = kq };
                }
                catch (ApiException e) when (e.Code == "web_cam")
                {
                    // máy chủ cũ (trước khi bỏ lưới web cấm) còn trả 409 web_cam ⇒ hiện như «Ba Mẹ chưa thêm … · xin lại sau», không lỗi thô / không thử lại
                    return new PipeResponse { Ok = true, Status = "chua_them", KetQua = new RequestStatus { KetQua = "chua_them" } };
                }
                catch (ApiException e) when (e.LaLoiDuongTruyen)
                {
                    return LuuChoMang(new LoiXinCho { Loai = LoaiXin.XinDuyet, Muc = muc, Ten = req.AppName, LyDo = req.Note, Kieu = kieu, Sha256 = sha256, KyBoi = kyBoi, TrangCai = trangCai, Luc = now });
                }
                catch (ApiException e) when (XinTrung.La(e)) { return new PipeResponse { Ok = false, Error = XinTrung.Cau }; }   // #727 (#684)
                catch (ApiException e) { return new PipeResponse { Ok = false, Error = e.Message }; }
            }

            case PipeCmd.QuanTriTrong:
            {
                // #860: chỉ phiên của tài khoản quản trị (cùng lượt đọc với bộ kiểm — tính cả nhóm lồng); phiên bé ⇒ từ chối
                // #863: chưa đọc được danh sách quản trị / người của phiên ⇒ chua_kiem (khay giữ như cũ, không xoá lần «Để sau»); đã biết không phải quản trị ⇒ khong_quan_tri
                var user = SessionHelper.SessionUser(clientSession);
                var tenQt = _rt.TenQuanTri;
                if (string.IsNullOrWhiteSpace(user) || tenQt == null)
                    return new PipeResponse { Ok = false, Error = "Chưa kiểm xong", Status = QuanTriTrongStatus.ChuaKiem };
                if (!tenQt.Contains(user, StringComparer.OrdinalIgnoreCase))
                    return new PipeResponse { Ok = false, Error = "Chỉ tài khoản quản trị xem được", Status = QuanTriTrongStatus.KhongQuanTri };
                var qt = _rt.QuanTriTrong;
                return new PipeResponse { Ok = true, Data = JsonSerializer.Serialize(qt ?? Array.Empty<string>(), Json.Options), Status = qt == null ? QuanTriTrongStatus.ChuaKiem : QuanTriTrongStatus.Ok };
            }

            case PipeCmd.AppMay:
            {
                // #422: chỉ đọc (mục + tên app đã cài, không đường dẫn / icon) — lưới «App trên máy»; chưa quét xong ⇒ mảng rỗng
                if (!duocXin) return new PipeResponse { Ok = false, Error = "Chỉ tài khoản của con được xem danh sách này" };
                var ds = _rt.AppMay;   // đọc một lần: Data và Status cùng một lần quét
                // #1154: đánh dấu app Ba Mẹ đã cho phép (theo luật hiện tại — thu hồi thì lần hỏi sau hết dấu) ⇒ lưới ẩn; vẫn trả để khay tra tên app
                var danhDau = XinThemChonView.DanhDauDaDuyet(ds, _rt.MucDaDuyetChoBe(), _rt.MucChinh);
                return new PipeResponse { Ok = true, Data = JsonSerializer.Serialize(danhDau, Json.Options), Status = ds == null ? "chua_quet" : "ok" };
            }

            case PipeCmd.KiemCapNhat:
            {
                var cfg = _rt.Config;
                var ban = TuCapNhat.BanHienTai().ToString(3);
                if (cfg is not { Paired: true }) return new PipeResponse { Ok = false, Status = ban, Error = "Máy chưa ghép với Ba Mẹ" };
                try
                {
                    var moi = await UpdateWorker.KiemBanMoiAsync(cfg.Server, ct);
                    return new PipeResponse { Ok = true, Status = ban, Message = moi };
                }
                catch (Exception e) when (e is not OperationCanceledException || !ct.IsCancellationRequested)
                {
                    return new PipeResponse { Ok = false, Status = ban, Error = e.Message };
                }
            }

            case PipeCmd.CapNhatNgay:
                // Không cần quyền gì thêm: dịch vụ chỉ cài đúng bản manifest máy chủ ký sha256 (như lượt tự cập nhật định kỳ).
                UpdateWorker.KiemNgay();
                return new PipeResponse { Ok = true };

            case PipeCmd.Play:
            {
                // «Dùng sao để chơi»: xét trước (phien/xet) rồi mở (phien/mo). Máy chủ quyết định; khay không thấy số sao.
                if (!duocXin) return new PipeResponse { Ok = false, Error = "Chỉ tài khoản của con được mở phiên chơi" };
                if (!khayThat) return new PipeResponse { Ok = false, Error = "Chỉ ứng dụng AiiGrow đã cài trên máy được mở phiên chơi" };
                lock (_playInfoNho) _playInfoNho.Clear();   // sao sắp đổi ⇒ số phút nhớ không còn đúng (xoá SAU khi kiểm quyền)
                var cfg = _rt.Config;
                if (cfg is not { Paired: true }) return new PipeResponse { Ok = false, Error = "Máy chưa ghép với bố mẹ" };
                var muc = string.IsNullOrWhiteSpace(req.AppId) ? "" : req.AppId!;
                try
                {
                    using var api = new ApiClient(cfg.Server, cfg.Token);
                    var xet = await api.CheckPlayAsync(muc, ct);
                    if (!xet.Duoc)
                        return new PipeResponse { Ok = true, Status = "tu_choi", Message = xet.Cau ?? xet.LyDo };
                    var mo = await api.OpenPlayAsync(muc, ct);
                    _rt.RequestSyncSoon();
                    return new PipeResponse { Ok = true, Status = string.IsNullOrEmpty(mo.TrangThai) ? "mo" : mo.TrangThai, Id = mo.Id, Message = xet.Cau };
                }
                catch (ApiException e) { return new PipeResponse { Ok = false, Error = e.Message }; }
            }

            case PipeCmd.Status:
            {
                var cfg = _rt.Config;
                if (cfg is not { Paired: true } || string.IsNullOrEmpty(req.Id))
                    return new PipeResponse { Ok = false, Error = "Thiếu thông tin", KhongCon = true };
                try
                {
                    using var api = new ApiClient(cfg.Server, cfg.Token);
                    var st = await api.GetRequestAsync(req.Id!, ct);
                    // chỉ ép đồng bộ khi vừa được duyệt (để thả chặn ngay) — không ép mỗi lần khay hỏi lại
                    if (TrayView.XinGio(st.Status) == TrayView.KetQuaXin.Duoc) _rt.RequestSyncSoon();
                    return new PipeResponse { Ok = true, Id = req.Id, Status = st.Status, GrantEndsAt = st.GrantEndsAt, KetQua = st };
                }
                catch (ApiException e)
                {
                    // #686: chỉ lỗi «không bao giờ hỏi được» (4xx: id không còn, không thuộc máy) mới tính trần lỗi; mất mạng / 5xx / 401-403 / 408 / 429 thì khay cứ chờ
                    return new PipeResponse { Ok = false, Error = e.Message, KhongCon = HangXinCho.PhanLoai(e) == KetQuaGuiXin.Bo };   // chung luật với hàng chờ: 401/403 tường lửa, 408/429 không tính
                }
            }

            case PipeCmd.QuyenHieuLuc:
            {
                // #1412: chỉ đọc — khay hỏi trước khi hiện «đã thêm» + nút «Mở …»
                if (!duocXin) return new PipeResponse { Ok = false, Error = "Chỉ tài khoản của con hỏi được" };
                if (_rt.Config is not { Paired: true } || string.IsNullOrWhiteSpace(req.AppId)) return new PipeResponse { Ok = false, Error = "Thiếu thông tin" };
                var ten = SessionHelper.SessionUser(clientSession);
                var sid = string.IsNullOrEmpty(ten) ? null : _rt.TaiKhoanMay?.FirstOrDefault(a => string.Equals(a.Name, ten, StringComparison.OrdinalIgnoreCase))?.Sid;
                return _rt.XetQuyen(req.AppId.Trim(), XinThemChonView.ChuanKieu(req.Kieu), sid);
            }

            case PipeCmd.VeTrang:
            {
                // #1487: chỉ khay thật trong phiên của Con; bé nào thì máy chủ tự biết. Chờ tối đa 5 giây: con đang đứng ở trang lỗi
                if (!fromChild || !khayThat) return new PipeResponse { Ok = false, Error = "Chỉ ứng dụng AiiGrow trong tài khoản của con dùng được" };
                var mien = WebPolicy.Sach(req.AppId);
                if (_rt.Config is not { Paired: true } cfgVe || mien == null || TrangChanVi.Url(cfgVe.Server, mien, _rt.WebChanDangAp) == null) return new PipeResponse { Ok = false, Error = "Thiếu thông tin" };
                using var han = CancellationTokenSource.CreateLinkedTokenSource(ct);
                han.CancelAfter(TimeSpan.FromSeconds(5));
                try
                {
                    using var api = new ApiClient(cfgVe.Server, cfgVe.Token);
                    var ve = await api.VeTrangChanAsync(mien, req.Kind, han.Token);
                    _rt.VeTrang.Them(BeDangDung(now), mien);
                    return new PipeResponse { Ok = true, Data = TrangChanVi.Url(cfgVe.Server, mien, _rt.WebChanDangAp, req.Kind, ve) };
                }
                catch (Exception e) when (e is ApiException or OperationCanceledException)
                {
                    _log.LogInformation("#1487 chưa xin được vé cho trang chặn {mien}: {m}", mien, e.Message);   // không ghi vé vào nhật ký
                    return new PipeResponse { Ok = false, Error = "Chưa mở được trang xin" };
                }
            }

            case PipeCmd.MayTrang:
            {
                if (!fromChild || !khayThat) return new PipeResponse { Ok = false, Error = "Chỉ ứng dụng AiiGrow trong tài khoản của con dùng được" };
                if (_rt.Config is not { Paired: true } cfgTr) return new PipeResponse { Ok = false, Error = "Thiếu thông tin" };
                var be = BeDangDung(now);
                var gioiHan = _rt.BuildState(now).GioiHanLyDo != null;
                var daKiem = (req.Note ?? "").Split(',', StringSplitOptions.RemoveEmptyEntries);
                var tt = _rt.VeTrang.Ds(be).ToDictionary(m => m, m => _rt.TinhTrangTrang(m, now, gioiHan), StringComparer.OrdinalIgnoreCase);
                // luật đã mở nhưng trình duyệt chưa chắc đã đọc luật mới ⇒ khay kiểm rồi mới báo «mở» (nút «Vào» bấm là vào được)
                var choKiem = tt.Where(x => x.Value == SoVeTrang.Mo && !daKiem.Contains(x.Key, StringComparer.OrdinalIgnoreCase)).Select(x => x.Key).ToList();
                foreach (var m in choKiem) tt.Remove(m);
                var tomTat = $"đang chặn / đã mở: {string.Join(", ", tt.Select(x => x.Key + "=" + x.Value))}; chờ trình duyệt nhận luật: {string.Join(", ", choKiem)} {req.TieuDe}; hộp nổi trên trang: {(req.Kind == "co" ? "có" : "không")}";
                if (Interlocked.Exchange(ref _trangVeLog, tomTat) != tomTat) _log.LogInformation("#1487 Trang chặn có vé — {tt}", tomTat);
                if (_rt.VeTrang.CanBao(be, tt, now) is { } ds)
                {
                    try
                    {
                        using var api = new ApiClient(cfgTr.Server, cfgTr.Token);
                        _rt.VeTrang.Nap(be, await api.BaoTrangChanAsync(ds, ct));
                    }
                    catch (ApiException e) { _rt.VeTrang.Hong(ds); _log.LogDebug("#1487 chưa báo được tình trạng trang: {m}", e.Message); }
                }
                return new PipeResponse { Ok = true, Data = string.Join(',', choKiem), Message = string.Join(',', _rt.VeTrang.Ds(be)) };
            }

            case PipeCmd.SyncNow:
                // «Thử kết nối lại»: đồng bộ ngay ở vòng kế (≤5 giây); khay hỏi lại trạng thái sau đó.
                _rt.RequestSyncSoon();
                return new PipeResponse { Ok = true, State = TrangThaiChoPhien(now, clientSession) };

            case PipeCmd.HocVien:
            {
                // Khay học viên: nhiệm vụ / nộp bài / sao / phần quà / thông báo. Xem: mọi phiên; ghi: phiên Con/console (QuyenPhien); chỉ các đường trong HocVienPaths.
                var cfg = _rt.Config;
                if (cfg is not { Paired: true }) return new PipeResponse { Ok = false, Error = "Máy chưa ghép với bố mẹ" };
                if (!HocVienPaths.Allowed(req.Method, req.Path)) return new PipeResponse { Ok = false, Error = "Đường không hỗ trợ" };
                if (!QuyenPhien.DuocHocVien(req.Method, clientSession, childSession, manHinh))
                    return new PipeResponse { Ok = false, Error = "Nhận việc, nộp bài, đổi quà chỉ làm được ở tài khoản Windows của con." };
                // #1466 máy dùng chung: màn đang hiện của bé khác (vừa đổi người) ⇒ không đọc / gửi nhầm sang bé đang đăng nhập
                var beHv = _rt.BeDangDungMay;
                if (req.Con != null && req.Con != beHv) return new PipeResponse { Ok = false, Ma = "doi_be", Error = "Máy vừa đổi người dùng. Con mở lại AiiGrow nhé." };
                try
                {
                    using var api = new ApiClient(cfg.Server, cfg.Token);
                    var method = string.Equals(req.Method, "POST", StringComparison.OrdinalIgnoreCase) ? HttpMethod.Post : HttpMethod.Get;
                    var data = await api.RawAsync(method, "api/device/" + req.Path, req.Body, ct);
                    return new PipeResponse { Ok = true, Data = data };
                }
                catch (ApiException e) when (e.LaLoiDuongTruyen && BaiChoMang.LaNop(req.Method, req.Path))
                {
                    // 05/11 (L11): nộp bài lúc mất mạng ⇒ lưu bài, có mạng dịch vụ tự gửi (AgentWorker › GuiBaiChoMang)
                    try
                    {
                        _rt.BaiCho.Them(req.Path!, req.Body ?? "{}", now, beHv, req.Viec, req.TenViec, req.Kieu);
                        _rt.DemLaiBaiCho();
                        _log.LogInformation("Mất mạng: đã lưu bài nộp {p} chờ có mạng ({n} bài)", req.Path, _rt.SoBaiCho);
                        return new PipeResponse { Ok = true, Status = "cho_mang", Data = "{\"trangThai\":\"cho_mang\"}" };
                    }
                    catch (Exception ex) when (ex is IOException or UnauthorizedAccessException)
                    {
                        return new PipeResponse { Ok = false, Error = "Chưa có mạng, con thử lại sau nhé.", MatMang = true };
                    }
                }
                catch (ApiException e)
                {
                    var cau = e.IsNetwork ? "Chưa có mạng, con thử lại sau nhé." : e.Message;
                    return new PipeResponse { Ok = false, Error = cau, Ma = e.Code, Than = e.Body, MatMang = e.IsNetwork };
                }
            }

            // 06/11 (L13): máy dùng chung — chỉ khay đã cài, ở phiên Con / phiên trước màn hình (màn khoá chọn tên nằm trong phiên Con)
            // #1095: mã Ba Mẹ chỉ «Đăng xuất» — khay cũ gửi ba-me-mo / ma-offline cũng đi đường này (không mở tạm nữa)
            case PipeCmd.HoSo or PipeCmd.DangNhapBe or PipeCmd.QuenPin or PipeCmd.BaMeDangXuat or PipeCmd.BaMeMo or PipeCmd.MaOffline or PipeCmd.DangXuat or PipeCmd.KhoaLai:
            {
                if (!khayThat) return new PipeResponse { Ok = false, Error = "Chỉ ứng dụng AiiGrow đã cài trên máy làm được" };
                if (!duocXin) return new PipeResponse { Ok = false, Error = "Chỉ tài khoản của con làm được" };
                var r = req.Cmd switch
                {
                    PipeCmd.HoSo => await _nd.HoSoAsync(ct),
                    PipeCmd.DangNhapBe => await _nd.DangNhapBeAsync(req.Id, req.Code, ct),
                    PipeCmd.QuenPin => await _nd.QuenPinAsync(req.Id, ct),
                    PipeCmd.BaMeDangXuat or PipeCmd.BaMeMo => await _nd.BaMeDangXuatAsync(req.Code, ct),
                    PipeCmd.MaOffline => await _nd.BaMeDangXuatAsync(req.Code ?? req.Note, ct),
                    _ => _nd.Roi(khoaLai: req.Cmd == PipeCmd.KhoaLai, lyDo: req.Cmd == PipeCmd.DangXuat ? req.LyDo : null, conId: req.Cmd == PipeCmd.DangXuat && req.LyDo != null ? req.Id : null),
                };
                r.State = TrangThaiChoPhien(DateTimeOffset.Now, clientSession);
                return r;
            }

            case PipeCmd.BaoThoat:
            {
                // 14/11 (con-ngay-thuong 24): Con định tắt / gỡ AiiGrow ⇒ báo Ba Mẹ (cảnh báo «chú ý» trên app Ba Mẹ). Không tắt gì ở đây —
                // muốn tắt / gỡ thì Ba Mẹ gõ mã 6 số (ba-me-dang-xuat ⇒ phiên Con kết thúc; Ba Mẹ dùng tài khoản quản trị).
                if (!khayThat) return new PipeResponse { Ok = false, Error = "Chỉ ứng dụng AiiGrow đã cài trên máy làm được" };
                if (!duocXin) return new PipeResponse { Ok = false, Error = "Chỉ tài khoản của con làm được" };
                var cfg = _rt.Config;
                if (cfg is not { Paired: true }) return new PipeResponse { Ok = false, Error = "Máy chưa ghép với Ba Mẹ" };
                var be = cfg.DangNhap?.ConId;
                if (_baoThoat.DaBao(be, now) is { } st) return new PipeResponse { Ok = true, Status = st };   // vừa báo rồi — không báo lặp
                var e = new SuKien { Loai = "con_muon_thoat", Luc = now.ToUniversalTime(), ChiTiet = new() { ["may"] = Environment.MachineName, ["tu"] = "khay" } };
                try
                {
                    using var api = new HeartbeatClient(cfg.Server, cfg.Token);
                    using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                    cts.CancelAfter(TimeSpan.FromSeconds(8));
                    await api.SuKienAsync(new[] { e }, cts.Token);
                    _log.LogInformation("Con bấm «Thoát AiiGrow…»: đã báo Ba Mẹ");
                    _baoThoat.Ghi(be, now, "da_bao");
                    return new PipeResponse { Ok = true, Status = "da_bao" };
                }
                catch (Exception ex) when (!ct.IsCancellationRequested)
                {
                    // mất mạng / máy chủ lỗi ⇒ vào hàng đợi offline (HeartbeatWorker gửi khi có mạng; mã một lần nên không báo lặp)
                    try { var moi = _rt.Store.Update(c => c.Queue.Add(e)); if (moi != null) _rt.NapLaiConfig(moi); }
                    catch (Exception ex2) { _log.LogWarning("Không lưu được sự kiện con_muon_thoat: {m}", ex2.Message); }
                    _log.LogInformation("Con bấm «Thoát AiiGrow…»: chưa gửi được ({m}) — đã lưu chờ mạng", ex.Message);
                    _baoThoat.Ghi(be, now, "cho_mang");
                    return new PipeResponse { Ok = true, Status = "cho_mang" };
                }
            }

            case PipeCmd.BoGo:
            {
                if (!khayThat || !QuyenPhien.ChacLaPhienCon(clientSession, childSession)) return new PipeResponse { Ok = false, Error = "Chỉ tài khoản của con làm được" };
                if (!KetQuaBoGo.HopLe(req.Kind)) return new PipeResponse { Ok = false, Error = "Lệnh không hỗ trợ" };
                if (_rt.BoGo != req.Kind)
                {
                    _log.LogInformation("Bộ gõ tiếng Việt trong tài khoản con: {kq}", req.Kind);
                    _rt.BoGo = req.Kind;
                    _rt.RequestSyncSoon();
                }
                return new PipeResponse { Ok = true };
            }

            case PipeCmd.HoiNhiemVu:
            {
                // #1136: câu trả lời màn «Con nghĩ còn nhiệm vụ nào con chưa làm không?» — chỉ nhắc nhở, không đổi khoá / phiên.
                // Gửi ngay (8 giây); mất mạng / máy chủ lỗi ⇒ lưu hàng đợi trong cấu hình, AgentWorker gửi bù khi đồng bộ được (giữ luc + ma).
                if (!khayThat) return new PipeResponse { Ok = false, Error = "Chỉ ứng dụng AiiGrow đã cài trên máy làm được" };
                if (!duocXin) return new PipeResponse { Ok = false, Error = "Chỉ tài khoản của con làm được" };
                var cfg = _rt.Config;
                if (cfg is not { Paired: true }) return new PipeResponse { Ok = false, Error = "Máy chưa ghép với Ba Mẹ" };
                var be = _rt.BeDangDungMay;
                var tl = TraLoiNhiemVu.Tao(req.Kind, req.Note, req.Id, req.Luc ?? now, req.Con ?? be);
                if (tl == null) return new PipeResponse { Ok = false, Status = "sai", Error = "Câu trả lời chưa đúng" };
                try
                {
                    using var api = new ApiClient(cfg.Server, cfg.Token);
                    using var cts = CancellationTokenSource.CreateLinkedTokenSource(ct);
                    cts.CancelAfter(TimeSpan.FromSeconds(8));
                    await api.HoiNhiemVuAsync(tl, be, cts.Token);
                    _log.LogInformation("Đã gửi câu trả lời nhiệm vụ của bé ({luaChon})", tl.LuaChon);
                    return new PipeResponse { Ok = true, Status = "da_gui", Id = tl.Ma };
                }
                catch (Exception ex) when (!ct.IsCancellationRequested)
                {
                    if (HangNhiemVuCho.PhanLoai(ex) is KetQuaGuiXin.Bo)
                    {
                        _log.LogWarning("Máy chủ không nhận câu trả lời nhiệm vụ ({luaChon}): {m}", tl.LuaChon, ex.Message);
                        return new PipeResponse { Ok = true, Status = "bo", Id = tl.Ma };
                    }
                    try { var moi = _rt.Store.Update(c => { c.NhiemVuCho ??= new(); HangNhiemVuCho.Them(c.NhiemVuCho, tl); }); if (moi != null) _rt.NapLaiConfig(moi); }
                    catch (Exception ex2) { _log.LogWarning("Không lưu được câu trả lời nhiệm vụ chờ mạng: {m}", ex2.Message); }
                    _log.LogInformation("Câu trả lời nhiệm vụ chưa gửi được ({m}) — đã lưu chờ mạng", ex.Message);
                    return new PipeResponse { Ok = true, Status = "cho_mang", Id = tl.Ma };
                }
            }

            default:
                return new PipeResponse { Ok = false, Error = "Lệnh không hỗ trợ" };
        }
    }
}
