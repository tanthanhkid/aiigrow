using System.Text.RegularExpressions;

namespace AiiGrow.Core;

// #1487: con xin Ba Mẹ ngay trên trang /trang-chan. Trang mở kèm vé thì tự lo lời xin và báo khay qua tiêu đề tab: một dãy ĐÚNG 16 dấu không hiện
// (U+200B / U+200C) sau chữ. Trang chữ (không vé, vé hỏng, mất mạng) chỉ có 12 dấu ⇒ khay xin vé mới hoặc bật hộp nổi. Quy ước chung với
// server/lib/trang-chan-song.ts. Tiêu đề chỉ dùng để MỞ APP, không bao giờ thành lời xin. THUẦN: không đọc đồng hồ, không đụng giao diện.

public enum LenhMoApp { Khong, App, NhiemVu, TinNhan }

public static class TrangChanSong
{
    /// <summary>Bốn dấu đứng trước 12 dấu giờ tải.</summary>
    public const string Dau = "\u200c\u200b\u200c\u200b";
    private static readonly Regex Mau = new(@"^(?:\(\d+\) )?(AiiGrow · [^\u200b\u200c]{1,140})(\u200c\u200b\u200c\u200b[\u200b\u200c]{12})(?![\u200b\u200c])", RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));
    private static readonly Regex VeHopLe = new(@"^[A-Za-z0-9_-]{20,128}\z", RegexOptions.CultureInvariant, TimeSpan.FromSeconds(1));

    private static readonly Dictionary<string, LenhMoApp> Lenh = new(StringComparer.Ordinal)
    {
        ["AiiGrow · Mở AiiGrow"] = LenhMoApp.App, ["AiiGrow · Mở nhiệm vụ"] = LenhMoApp.NhiemVu, ["AiiGrow · Mở tin nhắn"] = LenhMoApp.TinNhan,
    };
    private static readonly HashSet<string> TieuDe = new(StringComparer.Ordinal)
    {
        "AiiGrow · Đang chờ Ba Mẹ trả lời", "AiiGrow · Ba Mẹ cho mở rồi", "AiiGrow · Ba Mẹ chưa cho mở", "AiiGrow · Con hết sao rồi", "AiiGrow · Ba Mẹ cho vay rồi",
        "AiiGrow · Nghỉ một chút nhé",
    };

    private static (string Chu, string Dau)? Tach(string? tieuDe)
    {
        var m = Mau.Match(tieuDe ?? "");
        if (!m.Success) return null;
        var chu = m.Groups[1].Value;
        return Lenh.ContainsKey(chu) || TieuDe.Contains(chu) || XetTrang.MienTrangAiiGrow(chu) != null ? (chu, m.Groups[2].Value) : null;
    }

    /// <summary>Tab đang xem là /trang-chan còn vé tốt ⇒ không bật hộp nổi, không chuyển tab.</summary>
    public static bool La(string? tieuDe) => Tach(tieuDe) != null;

    /// <summary>Con vừa bấm nút mở app trên trang. <c>Khoa</c> đổi theo mỗi lần bấm ⇒ một lần bấm mở app một lần (<see cref="NhipMoApp"/>).</summary>
    public static (LenhMoApp Lenh, string Khoa) DocLenh(string? tieuDe)
        => Tach(tieuDe) is { } t && Lenh.TryGetValue(t.Chu, out var l) ? (l, t.Chu + t.Dau) : (LenhMoApp.Khong, "");

    public static bool VeDung(string? ve) => ve != null && VeHopLe.IsMatch(ve);
}

/// <summary>Tiêu đề mở app nằm trên tab vài giây, khay đọc nhiều lần trong lúc đó ⇒ mỗi lần bấm chỉ mở app một lần.</summary>
public sealed class NhipMoApp
{
    private string _daMo = "";
    public LenhMoApp Nhan(string? tieuDe)
    {
        var (lenh, khoa) = TrangChanSong.DocLenh(tieuDe);
        if (lenh == LenhMoApp.Khong || khoa == _daMo) return LenhMoApp.Khong;
        _daMo = khoa;
        return lenh;
    }
}

/// <summary>Khi nào khay xin vé cho một trang bị chặn. Trang đã sống ⇒ lần sau xin ngay; xin rồi mà trang không sống được (máy chủ cũ, vé bị từ chối) ⇒ giãn dần,
/// trong lúc đó dùng trang chữ + hộp nổi như trước. Mốc giờ truyền vào.</summary>
public sealed class NhipVe
{
    private static readonly int[] Gian = { 20, 60, 300 };
    private readonly Dictionary<string, (int Lan, DateTimeOffset Luc)> _hong = new(StringComparer.OrdinalIgnoreCase);

    /// <param name="loai"><see cref="TrangXet.MaLoai"/>. Nghỉ giữa hai lượt / chơi đủ giờ thì không có gì để xin ⇒ giữ trang chữ và hộp «Nghỉ một chút nhé».</param>
    /// <param name="hopMo">Hộp nổi của đúng trang này đang mở (con có thể đang gõ lý do) ⇒ không chuyển tab.</param>
    public bool Nen(string mien, string? loai, bool matMang, bool hopMo, DateTimeOffset bay)
        => !matMang && !hopMo && loai != TrangXet.MaGioiHan
           && (!_hong.TryGetValue(mien, out var h) || (bay - h.Luc).Duration().TotalSeconds >= Gian[Math.Min(h.Lan, Gian.Length) - 1]);

    /// <summary>Ghi ngay lúc xin; trang sống lên thì xoá (<see cref="Song"/>).</summary>
    public void DaXin(string mien, DateTimeOffset bay) => _hong[mien] = (_hong.TryGetValue(mien, out var h) ? h.Lan + 1 : 1, bay);
    public void Song(string mien) => _hong.Remove(mien);
    public void DatLai() => _hong.Clear();
}

/// <summary>Dịch vụ: các trang còn vé của bé đang dùng máy, và lần báo máy chủ gần nhất cho từng trang. Mốc giờ truyền vào.</summary>
public sealed class SoVeTrang
{
    /// <summary>Tình trạng không đổi vẫn báo lại sau chừng này giây (máy chủ bỏ lời báo «mở» cũ khi thấy trang bị chặn).</summary>
    public const int BaoLaiGiay = 15;
    public const string Mo = "mo";

    private readonly object _khoa = new();
    private string? _be;
    private readonly Dictionary<string, (string TinhTrang, DateTimeOffset Luc)> _trang = new(StringComparer.OrdinalIgnoreCase);
    private DateTimeOffset _hoiLuc = DateTimeOffset.MinValue;

    private void Doi(string? be) { if (_be == be) return; _be = be; _trang.Clear(); _hoiLuc = DateTimeOffset.MinValue; }

    /// <summary>Vừa có vé cho <paramref name="mien"/>.</summary>
    public void Them(string? be, string mien) { lock (_khoa) { Doi(be); _trang[mien] = ("", DateTimeOffset.MinValue); } }

    /// <summary>Danh sách máy chủ trả: bỏ trang hết vé, thêm trang chưa biết (dịch vụ vừa chạy lại).</summary>
    public void Nap(string? be, IEnumerable<string> ds)
    {
        lock (_khoa)
        {
            Doi(be);
            var moi = new HashSet<string>(ds, StringComparer.OrdinalIgnoreCase);
            foreach (var cu in _trang.Keys.Where(k => !moi.Contains(k)).ToList()) _trang.Remove(cu);
            foreach (var m in moi) _trang.TryAdd(m, ("", DateTimeOffset.MinValue));
        }
    }

    public IReadOnlyList<string> Ds(string? be) { lock (_khoa) { Doi(be); return _trang.Keys.ToList(); } }

    /// <summary>Các dòng cần báo lúc này; null = chưa cần gọi máy chủ. Chưa biết trang nào ⇒ danh sách rỗng (chỉ hỏi).</summary>
    /// <param name="tinhTrang">Tình trạng hiện tại từng trang; trang luật đã mở mà trình duyệt chưa nhận thì KHÔNG có trong này.</param>
    public IReadOnlyList<KeyValuePair<string, string>>? CanBao(string? be, IReadOnlyDictionary<string, string> tinhTrang, DateTimeOffset bay)
    {
        lock (_khoa)
        {
            Doi(be);
            var ds = tinhTrang.Where(x => _trang.TryGetValue(x.Key, out var t) && (t.TinhTrang != x.Value || (bay - t.Luc).Duration().TotalSeconds >= BaoLaiGiay)).ToList();
            if (ds.Count == 0 && (_trang.Count > 0 || (bay - _hoiLuc).Duration().TotalSeconds < BaoLaiGiay)) return null;
            foreach (var x in ds) _trang[x.Key] = (x.Value, bay);
            _hoiLuc = bay;
            return ds;
        }
    }

    /// <summary>Gọi máy chủ không được ⇒ lượt sau báo lại.</summary>
    public void Hong(IEnumerable<KeyValuePair<string, string>> ds) { lock (_khoa) foreach (var x in ds) if (_trang.ContainsKey(x.Key)) _trang[x.Key] = ("", DateTimeOffset.MinValue); }
}
