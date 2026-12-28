using AiiGrow.Core;

namespace AiiGrow.Service;

/// <summary>Mỗi 5 phút đọc lịch sử trình duyệt của Con và gửi TỔNG theo (ngày, tên miền) lên máy chủ (POST web/lich-su).
/// Chạy ở cả hai chế độ (Giám sát và Chặn thật) — ghi lịch sử không chặn gì cả. Lỗi mạng: lần sau gửi lại (tổng, không cộng đôi).</summary>
public sealed class WebHistoryWorker : BackgroundService
{
    public static readonly TimeSpan Nhip = TimeSpan.FromMinutes(5);
    private readonly ILogger<WebHistoryWorker> _log;
    private readonly ConfigStore _store = new();
    private readonly ChromiumHistorySource _src = new();
    private string? _daGui;   // dấu vân tay lần gửi thành công cuối: không đổi ⇒ khỏi gửi lại

    private readonly AgentRuntime? _rt;
    private bool _daNap;

    public WebHistoryWorker(ILogger<WebHistoryWorker> log, AgentRuntime? rt = null) { _log = log; _rt = rt; }

    private static string TepTab => Path.Combine(Paths.DataDir, "tab-xem.json");

    /// <summary>#771: sổ giây theo TÊN MIỀN giữ qua khởi động lại dịch vụ (máy chủ lấy giá trị lớn hơn nên mất sổ chỉ làm số hôm nay đứng chờ, không tăng ảo).
    /// Tiêu đề tab KHÔNG ghi đĩa — chỉ tên miền đã quy + số giây; tiêu đề chưa quy được nằm trong RAM.</summary>
    private void NapSo()
    {
        if (_daNap || _rt == null) return;
        _daNap = true;
        try
        {
            if (!File.Exists(TepTab)) return;
            var ds = System.Text.Json.JsonSerializer.Deserialize<List<DongTab>>(File.ReadAllText(TepTab)) ?? new();
            _rt.TabXem.Nap(ds.Select(d => new KeyValuePair<(string, string), double>((d.Ngay, d.TenMien), d.Giay)));
        }
        catch { /* tệp hỏng: bắt đầu lại sổ */ }
    }

    private string? _daLuu;

    private void LuuSo(IReadOnlyDictionary<(string Ngay, string Mien), double> snap)
    {
        try
        {
            var noiDung = System.Text.Json.JsonSerializer.Serialize(snap.Select(kv => new DongTab(kv.Key.Ngay, kv.Key.Mien, kv.Value)).ToList());
            if (noiDung == _daLuu) return;   // không đổi ⇒ khỏi ghi đĩa
            Directory.CreateDirectory(Paths.DataDir);
            var tam = TepTab + ".tmp";
            File.WriteAllText(tam, noiDung);
            File.Move(tam, TepTab, true);   // ghi tệp tạm rồi đổi tên: tắt máy giữa chừng không để tệp cụt
            _daLuu = noiDung;
        }
        catch { }
    }

    private sealed record DongTab(string Ngay, string TenMien, double Giay);

    protected override async Task ExecuteAsync(CancellationToken ct)
    {
        try { await Task.Delay(TimeSpan.FromSeconds(45), ct); } catch (OperationCanceledException) { return; }
        double tongTruoc = 0;
        while (!ct.IsCancellationRequested)
        {
            try { await MotLuot(ct); }
            catch (Exception e) when (e is not OperationCanceledException) { _log.LogDebug("Gửi lịch sử web lỗi (lần sau thử lại): {m}", e.Message); }
            // #744: trình duyệt đang ở tiền cảnh ⇒ gửi mỗi phút (web «Tính phút» trừ sao đúng phút); không ⇒ 5 phút như cũ
            var tong = _rt?.TabXem.TongGiayGhi ?? 0;
            var cho = NhipWeb.Chon(tongTruoc, tong);
            tongTruoc = tong;
            try { await ChoHoacDocTen(cho, ct); } catch (OperationCanceledException) { break; }
        }
    }

    /// <summary>#1477: trong lúc chờ lượt gửi sau, tab đang xem có tiêu đề chưa nhận ra ⇒ đọc lại lịch sử (chỉ để biết là trang nào, không gửi gì).</summary>
    private async Task ChoHoacDocTen(TimeSpan cho, CancellationToken ct)
    {
        for (var den = Environment.TickCount64 + (long)cho.TotalMilliseconds; ;)
        {
            var con = den - Environment.TickCount64;
            if (con <= 0) return;
            await Task.Delay((int)Math.Min(con, 4000), ct);
            if (_rt?.CanDocTenTrang(DateTimeOffset.Now) != true) continue;
            try
            {
                var luc = DateTimeOffset.Now;
                if (_store.Load() is not { Paired: true } cfg) continue;
                var visits = _src.Doc(ChromiumHistorySource.HoSoCanDoc(cfg), WebHistory.MocDoc(luc));
                _rt.NhanTrang.Nap(visits, luc, _src.DocDu, _src.Thieu);
            }
            catch (Exception e) when (e is not OperationCanceledException) { _log.LogDebug("Đọc lại lịch sử web lỗi: {m}", e.Message); }
        }
    }

    public async Task MotLuot(CancellationToken ct)
    {
        var cfg = _store.Load();
        if (cfg is not { Paired: true }) return;
        var hoSo = ChromiumHistorySource.HoSoCanDoc(cfg);
        if (hoSo.Count == 0) return;
        string? host = null;
        try { host = new Uri(ApiClient.NormalizeServer(cfg.Server)).Host; } catch { }
        var tz = PolicyParser.TryParse(cfg.LastPolicyJson, out var pol) ? pol?.Tz : null;   // #703
        NgayGiaDinh.DangKy(tz, pol?.TzPhut);
        var webDaDem = _rt?.WebDaDem ?? 0;   // chốt TRƯỚC khi quy sổ tab: giây đếm sau mốc này để lượt sau
        var lucDoc = DateTimeOffset.Now;
        var visits = _src.Doc(hoSo, WebHistory.MocDoc(lucDoc));
        _rt?.NhanTrang.Nap(visits, lucDoc, _src.DocDu, _src.Thieu);
        Dictionary<(string Ngay, string Mien), double>? giayTab = null;
        HashSet<string>? ngayTheoDoi = null;
        Dictionary<string, double>? chuaQuy = null;
        if (_rt != null)
        {
            NapSo();
            _rt.TabXem.DonCu(NgayGiaDinh.Cua(DateTimeOffset.Now.AddDays(-3), tz));
            _rt.TabXem.Chot(visits);
            giayTab = _rt.TabXem.GiayTheoMien();
            ngayTheoDoi = _rt.TabXem.NgayDaGhi();
            chuaQuy = _rt.TabXem.GiayChuaQuyDuoc();
            LuuSo(giayTab);
        }
        var ds = WebHistory.TongHop(visits, host is null ? null : WebDomain.GocTuHost(host), tz, giayTab, ngayTheoDoi, chuaQuy);
        if (ds.Count == 0) return;
        var vt = string.Join("\n", ds.Select(x => $"{x.Ngay}|{x.TenMien}|{x.SoLan}|{x.Giay}"));
        if (vt == _daGui) { _rt?.WebDaGui(webDaDem); return; }
        using var c = new WebHistoryClient(cfg.Server, cfg.Token);
        foreach (var lo in ds.Chunk(400)) await c.GuiAsync(lo, ct);
        _daGui = vt;
        _rt?.WebDaGui(webDaDem);
        _rt?.RequestSyncSoon();   // #744: sao / chặn theo phút web vừa gửi — nhận Policy mới ngay, không đợi nhịp đồng bộ
        _log.LogInformation("Đã gửi lịch sử web: {n} dòng (tên miền × ngày)", ds.Count);
    }
}
