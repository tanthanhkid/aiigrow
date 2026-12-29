using System.Text.RegularExpressions;

namespace AiiGrow.Core;

// #1477, #1478, #1479, #1480: MỘT nơi quyết định trang con đang xem thuộc loại nào — trang chưa có trong danh sách, trang «Tính phút» đã hết sao, hết giờ chơi,
// trang tab mới của trình duyệt… Dịch vụ tính (biết luật, số sao, lịch sử), khay chỉ chọn hộp và chuyển tab theo kết quả này.
// THUẦN: không đọc đồng hồ (mốc giờ truyền vào), không đụng giao diện / đĩa.

public enum LoaiTrang
{
    /// <summary>Chưa biết tab là trang nào ⇒ không nhắc, không chuyển.</summary>
    KhongRo,
    /// <summary>Trang tab mới / trang nội bộ của trình duyệt: không bao giờ thành lời xin (#1480).</summary>
    TabMoi,
    Duoc,
    /// <summary>Trang «Tính phút», còn sao.</summary>
    TinhPhut,
    /// <summary>Chưa có trong danh sách / Ba Mẹ đã bỏ.</summary>
    ChuaCo,
    /// <summary>Trang «Tính phút» mà con hết sao.</summary>
    HetSao,
    /// <summary>Trang «Tính phút», đang nghỉ giữa hai lượt / đã chơi đủ hôm nay.</summary>
    GioiHan,
}

public enum NguonTrang
{
    Khong,
    /// <summary>Trang lỗi tiếng Anh của trình duyệt (URLBlocklist) — tiêu đề là địa chỉ.</summary>
    TrangLoi,
    /// <summary>Trang chặn tiếng Việt /trang-chan.</summary>
    TrangAiiGrow,
    /// <summary>Trang thật đang mở (nhận ra nhờ lịch sử trình duyệt).</summary>
    DangMo,
}

public sealed record TrangXet(LoaiTrang Loai, string? Mien = null, NguonTrang Nguon = NguonTrang.Khong, bool ChacChan = true)
{
    public static readonly TrangXet Khong = new(LoaiTrang.KhongRo);
    public const string MaChuaCo = "chua_co", MaHetSao = "het_sao", MaGioiHan = "gioi_han";
    public const string MaTrangLoi = "loi", MaTrangAiiGrow = "aiigrow", MaDangMo = "dang_mo";

    public bool ViPham => Loai is LoaiTrang.ChuaCo or LoaiTrang.HetSao or LoaiTrang.GioiHan;
    /// <summary>Con đang xem trang «Tính phút» thật (kể cả vừa hết sao) — như app «Tính phút» ở tiền cảnh.</summary>
    public bool DangChoiTinhPhut => Nguon == NguonTrang.DangMo && (Loai is LoaiTrang.TinhPhut or LoaiTrang.HetSao or LoaiTrang.GioiHan);
    public string? MaLoai => Loai switch { LoaiTrang.ChuaCo => MaChuaCo, LoaiTrang.HetSao => MaHetSao, LoaiTrang.GioiHan => MaGioiHan, _ => null };
    public string? MaNguon => Nguon switch { NguonTrang.TrangLoi => MaTrangLoi, NguonTrang.TrangAiiGrow => MaTrangAiiGrow, NguonTrang.DangMo => MaDangMo, _ => null };
}

/// <summary>Luật web + số sao lúc xét.</summary>
/// <param name="Chan">Danh sách chặn đang áp vào trình duyệt; null = không áp luật web ⇒ không trang nào vi phạm.</param>
/// <param name="TinhPhut">Trang «Tính phút» Ba Mẹ đã xếp.</param>
/// <param name="HetSao">Trang «Tính phút» phải đóng lúc này (<see cref="QuyTaiCho.WebHetSao"/>).</param>
/// <param name="GioiHan">Đóng vì giới hạn giờ chơi, không phải hết sao.</param>
/// <param name="KhopLuat">Danh sách đang áp đã theo luật mới nhất. false (Ba Mẹ vừa đổi, trình duyệt chưa kịp áp) ⇒ không đụng trang thật đang mở.</param>
public sealed record LuatTrang(IReadOnlyCollection<string>? Chan, IReadOnlyCollection<string>? Cho, bool ChiChoPhep, string? MayChu,
    IReadOnlyCollection<string> TinhPhut, bool HetSao, bool GioiHan = false, bool KhopLuat = true);

public static class XetTrang
{
    /// <summary>Trang tab mới của Edge khi bị chặn hiện đúng tên miền này; con không gõ nó.</summary>
    private static readonly HashSet<string> TrangTabMoi = new(StringComparer.Ordinal) { "ntp.msn.com", "ntp.msn.cn" };
    private static readonly Regex NoiBo = new(@"^(edge|chrome|coccoc|brave|about|devtools|chrome-extension|chrome-search|extension|view-source):", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));
    private static readonly Regex TrangAiiGrow = new(@"^AiiGrow · Trang ([a-z0-9][a-z0-9.-]*) chưa được mở( - .*)?$", RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));

    public static bool LaTabMoi(string? mien)
    {
        var m = (mien ?? "").Trim().ToLowerInvariant();
        return TrangTabMoi.Contains(m);
    }

    /// <summary>Tiêu đề tab /trang-chan (server/lib/trang-chan.ts › tieuDeTrangChan) ⇒ tên miền ghi trong đó. Máy chủ chèn ký tự không hiện để mỗi lần tải một khác.</summary>
    public static string? MienTrangAiiGrow(string? tieuDe)
    {
        var m = TrangAiiGrow.Match(TabDangXem.ChuanHoa((tieuDe ?? "").Replace("\u200b", "").Replace("\u200c", "")));
        return m.Success && m.Groups[1].Value.Contains('.') ? m.Groups[1].Value : null;
    }

    /// <param name="tieuDe">Tiêu đề cửa sổ trình duyệt đang ở tiền cảnh.</param>
    /// <param name="timHost">Tiêu đề ⇒ các host trong lịch sử có đúng tiêu đề đó (<see cref="NhanTrang.Tim"/>).</param>
    public static TrangXet Xet(string? tieuDe, LuatTrang l, Func<string, HostTab> timHost)
    {
        var t = TabDangXem.ChuanHoa(tieuDe);
        if (t.Length == 0) return TrangXet.Khong;
        if (NoiBo.IsMatch(t)) return new(LoaiTrang.TabMoi);
        if (TrangChanSong.La(tieuDe)) return new(LoaiTrang.Duoc, MienTrangAiiGrow(tieuDe), NguonTrang.TrangAiiGrow);   // #1487: trang tự lo lời xin ⇒ không hỏi thêm
        if (MienTrangAiiGrow(tieuDe) is { } mienAg)
        {
            var (loai, muc) = PhanLoai(mienAg, l);
            // đã được mở lại ⇒ trang chặn còn đó nhưng không còn gì để hỏi
            return loai is LoaiTrang.ChuaCo or LoaiTrang.HetSao or LoaiTrang.GioiHan ? new(loai, muc, NguonTrang.TrangAiiGrow) : new(LoaiTrang.Duoc, mienAg, NguonTrang.TrangAiiGrow);
        }
        if (TrangChanWeb.TimMien(tieuDe, l.Chan, l.Cho, l.ChiChoPhep, l.MayChu) is { } loi)
        {
            if (LaTabMoi(loi)) return new(LoaiTrang.TabMoi);
            var (loai, muc) = PhanLoai(loi, l);
            // còn sao mà trình duyệt vẫn chặn: luật cũ chưa kịp gỡ, trang sắp vào được ⇒ không hỏi
            if (loai == LoaiTrang.TinhPhut) return new(LoaiTrang.TinhPhut, muc, NguonTrang.TrangLoi);
            return loai is LoaiTrang.HetSao or LoaiTrang.GioiHan ? new(loai, muc, NguonTrang.TrangLoi) : new(LoaiTrang.ChuaCo, loi, NguonTrang.TrangLoi);
        }
        var (host, chac) = timHost(t);
        if (host.Count == 0) return TrangXet.Khong;
        if (host.All(LaTabMoi)) return new(LoaiTrang.TabMoi);
        var ds = host.Select(h => PhanLoai(h, l)).ToList();
        // cùng một tiêu đề ở nhiều trang: chỉ kết luận khi mọi trang cùng một phía — thà để sót còn hơn chuyển mất bài con đang làm
        if (ds.All(x => x.Loai is LoaiTrang.ChuaCo or LoaiTrang.HetSao or LoaiTrang.GioiHan))
        {
            if (!chac) return TrangXet.Khong;   // trang mới có thể chỉ trùng tên với trang cũ ⇒ chờ đọc lại lịch sử
            var chon = ds.FirstOrDefault(x => x.Loai != LoaiTrang.ChuaCo, ds[0]);
            if (chon.Loai == LoaiTrang.ChuaCo && !l.KhopLuat) return TrangXet.Khong;
            return new(chon.Loai, chon.Muc, NguonTrang.DangMo);
        }
        if (ds.All(x => x.Loai == ds[0].Loai)) return new(ds[0].Loai, ds[0].Muc, NguonTrang.DangMo, chac);
        return TrangXet.Khong;
    }

    /// <summary>Xét tab đang xem của trình duyệt <paramref name="exe"/>. Trang lỗi chặn và /trang-chan nhận ở mọi trình duyệt có URLBlocklist; trang thật đang mở chỉ
    /// nhận ở trình duyệt mà lịch sử đọc được (<see cref="TabDangXem.LaTrinhDuyet"/>) — không thì sẽ đoán theo lịch sử của trình duyệt khác.</summary>
    /// <param name="duocDem">Dịch vụ đang ghi giây cho tab của <paramref name="exe"/> (<see cref="TabDangXem.Ghi"/>) ⇒ sao trừ tại máy luôn khớp số giây gửi lên.</param>
    public static TrangXet XetTab(string? exe, bool duocDem, string? tieuDe, LuatTrang l, NhanTrang nhan, DateTimeOffset now)
    {
        if (!TabDangXem.CoTrangChan(exe)) return TrangXet.Khong;
        var coLichSu = duocDem && TabDangXem.LaTrinhDuyet(exe);
        var daTra = false;
        var kq = Xet(tieuDe, l, t =>
        {
            if (!coLichSu) return HostTab.Khong;
            daTra = true;
            return nhan.Tim(t, now, exe);
        });
        if (!daTra) nhan.RoiTab();
        return kq;
    }

    /// <summary>Một host thuộc loại nào: mục cụ thể nhất thắng, như trình duyệt (URLAllowlist thắng khi dài bằng nhau).</summary>
    public static (LoaiTrang Loai, string Muc) PhanLoai(string host, LuatTrang l)
    {
        var h = host.Trim().TrimEnd('.').ToLowerInvariant();
        if (h == "youtu.be") h = "youtube.com";   // liên kết rút gọn của chính YouTube
        var ten = h.StartsWith("www.", StringComparison.Ordinal) ? h[4..] : h;
        if (LaTabMoi(h)) return (LoaiTrang.TabMoi, ten);
        if (l.MayChu is { Length: > 0 } mc && ManChanView.DoKhop(h, new[] { mc }) >= 0) return (LoaiTrang.Duoc, ten);
        int tinh = ManChanView.DoKhop(h, l.TinhPhut), cho = ManChanView.DoKhop(h, l.Cho), chan = ManChanView.DoKhop(h, l.Chan);
        if (tinh >= 0 && tinh >= cho && tinh >= chan)
        {
            var muc = l.TinhPhut.Select(x => (x ?? "").Trim().ToLowerInvariant().TrimStart('*', '.')).First(x => x.Length == tinh && ManChanView.DoKhop(h, new[] { x }) >= 0);
            if (!l.HetSao || l.Chan == null) return (LoaiTrang.TinhPhut, muc);
            return (l.GioiHan ? LoaiTrang.GioiHan : LoaiTrang.HetSao, muc);
        }
        if (l.Chan == null) return (LoaiTrang.Duoc, ten);
        if (chan > cho || (l.ChiChoPhep && cho < 0)) return (LoaiTrang.ChuaCo, ten);
        return (LoaiTrang.Duoc, ten);
    }

    private static readonly Dictionary<string, string> TenDep = new(StringComparer.OrdinalIgnoreCase)
    {
        ["youtube.com"] = "YouTube", ["youtubekids.com"] = "YouTube Kids", ["roblox.com"] = "Roblox", ["tiktok.com"] = "TikTok",
        ["facebook.com"] = "Facebook", ["instagram.com"] = "Instagram", ["netflix.com"] = "Netflix", ["discord.com"] = "Discord",
    };
    /// <summary>Tên trang để nói với con («YouTube»); không có tên riêng ⇒ tên miền.</summary>
    public static string Ten(string? mien) => mien != null && TenDep.TryGetValue(mien, out var t) ? t : mien ?? "";
}

/// <param name="Chac">false = tiêu đề khớp lịch sử CŨ, chưa đọc lại sau khi tab mở: trang mới có thể trùng tên («Đăng nhập») ⇒ không được kết luận vi phạm.</param>
public sealed record HostTab(IReadOnlyCollection<string> Host, bool Chac)
{
    public static readonly HostTab Khong = new(Array.Empty<string>(), false);
}

/// <summary>Tiêu đề tab ⇒ host, nhờ lịch sử trình duyệt («Tên video - YouTube» ⇒ www.youtube.com). Chỉ giữ trong RAM.
/// Trình duyệt ghi lịch sử chậm ~10 giây ⇒ tab vừa mở thì xin đọc lại (<see cref="CanDoc"/>) rồi mới chắc là trang nào.
/// Tiêu đề hoàn toàn mới mà đuôi là tên một trang quen («- YouTube») ⇒ nhận ngay, để lướt video ngắn không lọt.</summary>
public sealed class NhanTrang
{
    /// <summary>Lịch sử phải được đọc sau lúc tab mở ít nhất chừng này giây.</summary>
    public const int ChoGiay = 12;
    /// <summary>Lần đọc thứ hai (cũng là cuối) cho cùng một tiêu đề chưa nhận ra.</summary>
    public const int ChoLanHaiGiay = 40;
    /// <summary>Không thấy tab chừng này giây ⇒ lần sau gặp lại coi như tab mới mở.</summary>
    private const int VangGiay = 30;
    /// <summary>Đuôi phải có ở ít nhất chừng này tiêu đề, mọi host cùng một tên miền gốc (www / m.youtube.com), mới coi là tên trang.</summary>
    public const int DuoiToiThieu = 3;

    private static readonly Regex HoSoMacDinh = new(@"^((Hồ sơ|Profile|Person|Người dùng) \d+|Cá nhân|Personal)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));
    private static readonly Regex TenTrinhDuyet = new(@"^(Microsoft\s*Edge|Google Chrome|Chromium|Brave|Cốc Cốc|CocCoc)$", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));

    private sealed class NhomDuoi { public int So; public readonly HashSet<string> Host = new(StringComparer.Ordinal); }

    private readonly object _khoa = new();
    private Dictionary<string, HashSet<string>> _bang = new(StringComparer.OrdinalIgnoreCase);
    private Dictionary<string, NhomDuoi> _duoi = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<string> _hoSo = new(StringComparer.OrdinalIgnoreCase);   // tên hồ sơ trình duyệt đã học được («Bé Na») — chỉ tên, không nhớ trang
    private readonly List<(string TieuDe, DateTimeOffset Tu, string? Exe)> _chuaRo = new();
    private DateTimeOffset _docLuc = DateTimeOffset.MinValue;
    private string? _cho;
    private DateTimeOffset _choTu, _thay;
    private bool _xong;
    private HashSet<string>? _nhanDuoi;   // các host đã nhận theo đuôi cho lần mở này
    private string? _exe;
    private IReadOnlyCollection<string> _thieu = Array.Empty<string>();

    /// <param name="luc">Lúc BẮT ĐẦU đọc lịch sử.</param>
    /// <param name="du">false = có tệp lịch sử không đọc được ⇒ giữ thêm bảng cũ và không dời mốc: chưa chắc trang vừa mở đã có trong bảng.</param>
    /// <param name="thieu">Thư mục các trình duyệt có tệp đã bỏ vì hỏng mãi (<see cref="SoTepHong"/>) ⇒ tab của chính trình duyệt đó không được kết luận chắc
    /// theo tiêu đề trùng: bảng chỉ còn lịch sử của trình duyệt / hồ sơ khác.</param>
    public void Nap(IEnumerable<WebVisit> visits, DateTimeOffset luc, bool du = true, IReadOnlyCollection<string>? thieu = null)
    {
        var moi = new Dictionary<string, HashSet<string>>(StringComparer.OrdinalIgnoreCase);
        foreach (var v in visits)
        {
            // chặng giữa của chuỗi chuyển hướng mang cùng tiêu đề với trang đích ⇒ bỏ, chỉ lấy trang đích
            if (!v.CuoiChuoi || string.IsNullOrWhiteSpace(v.TieuDe)) continue;
            if (!Uri.TryCreate(v.Url, UriKind.Absolute, out var u) || (u.Scheme != Uri.UriSchemeHttp && u.Scheme != Uri.UriSchemeHttps) || u.IdnHost.Length == 0) continue;
            var t = TabDangXem.ChuanHoa(v.TieuDe);
            if (t.Length == 0) continue;
            if (!moi.TryGetValue(t, out var ds)) moi[t] = ds = new(StringComparer.Ordinal);
            ds.Add(u.IdnHost.ToLowerInvariant());
        }
        lock (_khoa)
        {
            if (!du)
                foreach (var (t, host) in _bang)
                    if (moi.TryGetValue(t, out var coRoi)) coRoi.UnionWith(host); else moi[t] = host;
            var duoi = GomDuoi(moi);
            _bang = moi; _duoi = duoi; _thieu = thieu ?? Array.Empty<string>();
            if (!du) return;
            if (luc > _docLuc) _docLuc = luc;
            // lịch sử đã đọc sau khi tab mở, không có đúng tiêu đề đó mà có phần trước đuôi ⇒ đuôi là tên hồ sơ trình duyệt («… - Bé Na»)
            foreach (var (t, tu, exe) in _chuaRo)
                if (!Thieu(exe) && luc >= tu.AddSeconds(ChoGiay) && !moi.ContainsKey(t) && Tach(t) is { } x && moi.ContainsKey(x.Dau)) _hoSo.Add(x.Duoi);
            _chuaRo.RemoveAll(x => luc >= x.Tu.AddSeconds(ChoLanHaiGiay));
            _hoSo.RemoveWhere(duoi.ContainsKey);   // có trang thật mang đuôi này ⇒ không phải tên hồ sơ
        }
    }

    private static Dictionary<string, NhomDuoi> GomDuoi(Dictionary<string, HashSet<string>> bang)
    {
        var duoi = new Dictionary<string, NhomDuoi>(StringComparer.OrdinalIgnoreCase);
        foreach (var (t, host) in bang)
        {
            if (Tach(t) is not { } x) continue;
            if (!duoi.TryGetValue(x.Duoi, out var n)) duoi[x.Duoi] = n = new();
            n.So++;
            n.Host.UnionWith(host);
        }
        return duoi;
    }

    /// <summary>Tab đang xem không phải trang tra theo lịch sử (trang lỗi, /trang-chan, tab mới) ⇒ tiêu đề gặp sau đó là một lần mở mới.</summary>
    public void RoiTab() { lock (_khoa) _cho = null; }

    /// <param name="tieuDe">Tiêu đề đã qua <see cref="TabDangXem.ChuanHoa"/>.</param>
    /// <param name="exe">Trình duyệt đang xem: sang trình duyệt khác mà trùng tiêu đề cũng là một lần mở mới.</param>
    public HostTab Tim(string tieuDe, DateTimeOffset now, string? exe = null)
    {
        lock (_khoa)
        {
            if (_cho != tieuDe || !string.Equals(_exe, exe, StringComparison.OrdinalIgnoreCase) || now < _choTu || (now - _thay).TotalSeconds > VangGiay) { _cho = tieuDe; _exe = exe; _choTu = now; _nhanDuoi = null; }
            _thay = now;
            _xong = false;
            var goc = tieuDe;
            if (!_bang.TryGetValue(tieuDe, out var ds) && Tach(tieuDe) is { } x && LaHoSo(x.Duoi))
            {
                goc = x.Dau;
                _bang.TryGetValue(goc, out ds);
            }
            if (ds != null)
            {
                // trùng tên với trang đã vào trước đây: chỉ chắc khi lịch sử đã đọc sau lúc tab này mở
                _xong = (_docLuc >= _choTu.AddSeconds(ChoGiay) && !Thieu(exe)) || (_nhanDuoi != null && ds.IsSubsetOf(_nhanDuoi));
                return new(ds.ToList(), _xong);
            }
            if (Tach(goc) is { } y && !LaHoSo(y.Duoi) && !TenTrinhDuyet.IsMatch(y.Duoi)
                && _duoi.TryGetValue(y.Duoi, out var nhom) && nhom.So >= DuoiToiThieu
                && nhom.Host.Select(h => WebDomain.GocTuHost(h) ?? h).Distinct().Count() == 1)   // đuôi chung («- Đăng nhập») ở nhiều trang khác nhau không phải tên trang
            {
                _nhanDuoi = nhom.Host;
                _xong = true;
                return new(nhom.Host.ToList(), true);   // mọi host của đuôi: XetTrang chỉ kết luận khi tất cả cùng một phía
            }
            if (!_chuaRo.Any(c => c.TieuDe == tieuDe && c.Exe == exe))
            {
                if (_chuaRo.Count >= 20) _chuaRo.RemoveAt(0);
                _chuaRo.Add((tieuDe, now, exe));
            }
            return HostTab.Khong;
        }
    }

    public bool CanDoc(DateTimeOffset now)
    {
        lock (_khoa)
        {
            if (_cho == null || _xong) return false;
            var tuoi = (now - _choTu).TotalSeconds;
            return (tuoi >= ChoGiay && _docLuc < _choTu.AddSeconds(ChoGiay)) || (tuoi >= ChoLanHaiGiay && _docLuc < _choTu.AddSeconds(ChoLanHaiGiay));
        }
    }

    private bool Thieu(string? exe) => _thieu.Any(d => SoTepHong.Cua(d, exe));

    private bool LaHoSo(string duoi) => HoSoMacDinh.IsMatch(duoi) || _hoSo.Contains(duoi);

    private static (string Dau, string Duoi)? Tach(string t)
    {
        var cat = t.LastIndexOf(" - ", StringComparison.Ordinal);
        if (cat <= 0) return null;
        var (dau, duoi) = (t[..cat].Trim(), t[(cat + 3)..].Trim());
        return dau.Length > 0 && duoi.Length > 0 ? (dau, duoi) : null;
    }
}

/// <summary>Giây xem trang «Tính phút» đếm tại máy. Máy chủ trừ sao web theo lịch sử gửi mỗi phút, nên số sao vừa đồng bộ chưa gồm phần chưa gửi và phần lẻ
/// dưới một phút — không cộng lại thì mỗi lần đồng bộ con được thêm tới một phút và đếm ngược nhảy lùi. Mất mạng thì đây là chỗ duy nhất trừ sao web (#331).</summary>
public sealed class SoWebTaiMay
{
    private string? _be;
    private double _tong, _daGui, _moc;
    private double? _quy;

    public double Tong => _tong;

    public void Dem(string? be, double giay)
    {
        if (giay <= 0) return;
        if (!string.Equals(_be, be, StringComparison.Ordinal)) { _be = be; _tong = _daGui = _moc = 0; _quy = null; }
        _tong += giay;
    }

    /// <summary>Lịch sử web đã tới máy chủ, gồm mọi giây đếm tới lúc sổ là <paramref name="tong"/>.</summary>
    public void DaGui(double tong) { if (tong <= _tong && tong > _daGui) _daGui = tong; }

    /// <summary>Luật mới về với <paramref name="quy"/> phút ⇒ số giây đã xem mà số phút đó chưa trừ.</summary>
    public double KhiNhanLuat(string? be, double? quy)
    {
        if (!string.Equals(_be, be, StringComparison.Ordinal)) return 0;
        if (quy.HasValue != _quy.HasValue || Math.Abs((quy ?? 0) - (_quy ?? 0)) > 0.001) { _quy = quy; _moc = _daGui; }
        return Math.Max(0, _tong - _daGui) + Math.Min(59, Math.Max(0, _daGui - _moc));
    }
}

/// <summary>Khay: khi nào bật hộp cho trang đang xem, khi nào chuyển tab. Con chủ động vào lại / tải lại ⇒ hiện ngay; ở yên trên trang chặn ⇒ nghỉ
/// <see cref="NghiGiay"/> giây kể từ lúc hộp còn mở. THUẦN: mốc giờ truyền vào.</summary>
public sealed class NhipHopTrang
{
    public const int NghiGiay = 120;
    private const int ChuyenLaiGiay = 5, ChuyenLaiToiDaGiay = 60;

    private string? _xem, _choNhan, _chuyen;
    private DateTimeOffset _luc, _chuyenLuc = DateTimeOffset.MinValue;
    private int _chuyenLan;

    /// <summary>Con đã sang trang khác không bị chặn ⇒ lần sau gặp lại trang chặn là một lần vào mới.</summary>
    public void RoiTrang() { _xem = null; _chuyen = null; }

    /// <param name="tieuDe">Tiêu đề thô của cửa sổ — đổi là con vừa vào trang khác hoặc tải lại.</param>
    /// <param name="hopMo">Hộp đúng trang này (hoặc màn «Hết sao rồi») đang mở.</param>
    public bool NenHien(string loai, string mien, string tieuDe, bool trangAiiGrow, bool hopMo, DateTimeOffset bay)
    {
        var k = loai + "|" + mien + "|" + tieuDe;
        // chính khay vừa đưa tab sang /trang-chan (hộp đã hiện cho lần đó) ⇒ không phải lần vào mới
        var doKhay = trangAiiGrow && string.Equals(_choNhan, mien, StringComparison.OrdinalIgnoreCase);
        if (doKhay) _choNhan = null;
        if (trangAiiGrow) _chuyen = null;   // chuyển được rồi ⇒ lần sau vào lại không tính là «gõ lại»
        if (doKhay || hopMo) { _xem = k; _luc = bay; return false; }
        if (k == _xem && (bay - _luc).Duration().TotalSeconds < NghiGiay) return false;
        _xem = k; _luc = bay;
        return true;
    }

    /// <summary>Có nên gõ địa chỉ trang chặn vào tab này lúc này không; lần trước chưa ăn thì giãn dần, không gõ liên tục.</summary>
    public bool NenChuyen(string tieuDe, DateTimeOffset bay)
    {
        var cung = _chuyen == tieuDe;
        var nghi = cung ? Math.Min(ChuyenLaiToiDaGiay, ChuyenLaiGiay << Math.Min(6, Math.Max(0, _chuyenLan - 1))) : ChuyenLaiGiay;
        if (_chuyenLuc != DateTimeOffset.MinValue && (bay - _chuyenLuc).Duration().TotalSeconds < nghi) return false;
        _chuyenLan = cung ? _chuyenLan + 1 : 1;
        _chuyen = tieuDe; _chuyenLuc = bay;
        return true;
    }

    public void DaChuyen(string mien) => _choNhan = mien;

    /// <summary>#1487: trang chặn đang tự lo lời xin, không có hộp nào ⇒ khi nó về trang chữ thì đó là một lần vào mới.</summary>
    public void TrangSong() { RoiTrang(); _choNhan = null; }
}

/// <summary>Khay chọn hộp nào cho trang vi phạm.</summary>
public enum HopTrang { Khong, ChuaCo, HetSao }

public static class HopTrangView
{
    /// <summary>Hộp tự bật: Enter / dấu cách con đang gõ dở trong chừng này mili giây sau khi hộp vẽ không được bấm nút.</summary>
    public const int NuotPhimMs = 1000;

    public static HopTrang Chon(string? mien, string? loai) =>
        string.IsNullOrEmpty(mien) ? HopTrang.Khong
        : loai is TrangXet.MaHetSao or TrangXet.MaGioiHan ? HopTrang.HetSao
        : HopTrang.ChuaCo;

    /// <summary>#1479: lời xin mở <paramref name="mien"/> của đúng bé, Ba Mẹ chưa trả lời ⇒ hộp mở thẳng màn «đang chờ», không gửi lần hai.</summary>
    public static XinAppWebDangCho? LoiXinDangCho(IEnumerable<XinAppWebDangCho> ds, string mien, string? beId) =>
        ds.LastOrDefault(i => i.Kieu != XinThemChonView.KieuApp && i.Kieu != XinThemChonView.KieuTep
            && HopMotApp.Khoa(i.Muc) == HopMotApp.Khoa(mien) && (i.BeId == null || i.BeId == beId));
}
