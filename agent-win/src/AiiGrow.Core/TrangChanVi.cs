using System.Text.RegularExpressions;

namespace AiiGrow.Core;

/// <summary>
/// #741 (test Nghi 01/12 trên 0.2.45): hộp tiếng Việt đã hiện, nhưng nền trình duyệt phía sau vẫn là trang lỗi tiếng Anh của chính sách URLBlocklist
/// («Your organization doesn't allow…» / «This page has been blocked»). Chromium (Edge, Chrome, Cốc Cốc, Brave) KHÔNG có chính sách nào thay trang đó bằng
/// trang tuỳ biến, và cài tiện ích ép buộc ngoài cửa hàng chỉ chạy trên máy domain — nên khay CHUYỂN tab đang bị chặn sang trang chặn tiếng Việt của AiiGrow
/// trên máy chủ (máy chủ AiiGrow luôn nằm trong danh sách cho phép — WebPolicyKeys.Lap), rồi mới hiện hộp «Xin Ba Mẹ mở».
/// THUẦN: không đụng giao diện / bàn phím.
/// </summary>
public static class TrangChanVi
{
    /// <summary>Đường trang chặn trên máy chủ (server/app/trang-chan/page.tsx; «/chan» là màn Chặn của app Ba Mẹ).</summary>
    public const string Duong = "/trang-chan";

    /// <summary>Địa chỉ trang chặn tiếng Việt cho <paramref name="mien"/> trên máy chủ <paramref name="mayChu"/>; thiếu / sai ⇒ null (khay giữ nền cũ, vẫn hiện hộp).</summary>
    /// <param name="webChan">Danh sách chặn đang áp: Ba Mẹ chặn tên miền chứa máy chủ (vd aiilab.vn) ⇒ trang chặn cũng bị chặn — không chuyển (null).</param>
    /// <param name="loai">Lý do đóng (<see cref="TrangXet.MaLoai"/>) để trang ghi đúng câu; «chưa có trong danh sách» ⇒ không thêm gì.</param>
    /// <param name="ve">#1487: vé của trang, đặt sau dấu # (trình duyệt không gửi phần này đi đâu). Sai dạng ⇒ bỏ, mở trang chữ.</param>
    public static string? Url(string? mayChu, string? mien, IEnumerable<string>? webChan = null, string? loai = null, string? ve = null)
    {
        var m = WebPolicy.Sach(mien);
        if (m == null || string.IsNullOrWhiteSpace(mayChu)) return null;
        try
        {
            var goc = new Uri(ApiClient.NormalizeServer(mayChu));
            if (goc.Scheme is not ("https" or "http")) return null;
            var host = goc.Host.ToLowerInvariant();
            foreach (var raw in webChan ?? Array.Empty<string>())
            {
                var c = (raw ?? "").Trim().ToLowerInvariant().TrimStart('*', '.');
                if (c.Length > 0 && (host == c || host.EndsWith("." + c, StringComparison.Ordinal))) return null;
            }
            return $"{goc.Scheme}://{goc.Authority}{Duong}?trang={Uri.EscapeDataString(m)}" + (loai is TrangXet.MaHetSao or TrangXet.MaGioiHan ? "&ly=" + loai : "") + (TrangChanSong.VeDung(ve) ? "#ve=" + ve : "");
        }
        catch (Exception e) when (e is UriFormatException or ApiException) { return null; }
    }

    /// <summary>Cửa sổ vẫn đang ở đúng tab đã xét (#1477): cùng tiêu đề, không tính số thông báo «(3)» và tên trình duyệt.</summary>
    public static bool CungTab(string? tieuDe, string? tieuDeDaXet)
    {
        var a = TabDangXem.ChuanHoa(tieuDe);
        return a.Length > 0 && a == TabDangXem.ChuanHoa(tieuDeDaXet);
    }

    /// <summary>Tiêu đề cửa sổ trình duyệt ĐANG tiền cảnh vẫn là trang lỗi chặn của <paramref name="mien"/> (tiêu đề = địa chỉ trang đó)? Chỉ khi đó mới gõ địa chỉ
    /// vào thanh địa chỉ — bé đã chuyển sang cửa sổ / tab khác thì không đụng.</summary>
    public static bool VanLaTrangChan(string? tieuDe, string? mien)
    {
        var m = (mien ?? "").Trim().ToLowerInvariant();
        return m.Length > 0 && HostTrangLoi(tieuDe) is { } s && (s == m || s.EndsWith("." + m, StringComparison.Ordinal));
    }

    /// <summary>#1512: tab đang xem là trang lỗi chặn của trình duyệt (tiêu đề = địa chỉ một trang luật đang chặn) ⇒ con chưa xem được gì.</summary>
    public static bool LaTrangLoiChan(string? tieuDe, IEnumerable<string>? webChan, IEnumerable<string>? webCho, bool chiChoPhep, string? mayChu)
        => TrangChanWeb.TimMien(tieuDe, webChan, webCho, chiChoPhep, mayChu) is { } m && VanLaTrangChan(tieuDe, m);

    /// <summary>#1487: con vào địa chỉ có «www.» ⇒ báo cho trang chặn biết, nút «Vào» đưa về đúng địa chỉ đó (có trang chỉ chạy ở «www.»). Chỉ là một cờ:
    /// tên miền của vé không đổi.</summary>
    public static string GiuWww(string url, string? tieuDe, string? mien)
    {
        var m = TrangChanSong.BoWww(mien);
        if (m.Length == 0 || HostTrangLoi(tieuDe) != "www." + m) return url;
        var thang = url.IndexOf('#');
        return thang < 0 ? url + "&www=1" : url[..thang] + "&www=1" + url[thang..];
    }

    /// <summary>Tiêu đề là địa chỉ (trang lỗi của trình duyệt) ⇒ tên miền trong đó, giữ nguyên «www.»; không phải ⇒ null.</summary>
    private static string? HostTrangLoi(string? tieuDe)
    {
        var s = TabDangXem.ChuanHoa(tieuDe).ToLowerInvariant();
        var gach = s.IndexOf(" - ", StringComparison.Ordinal);
        var duoi = gach > 0 ? s[(gach + 3)..].Trim() : "";
        if (gach > 0) s = s[..gach];
        // trang lỗi chặn đặt tiêu đề = ĐÚNG địa chỉ (sau nó chỉ còn tên hồ sơ trình duyệt); «tiktok.com - Google Search» là trang thật ⇒ không chuyển tab
        if (duoi.Length > 0 && (duoi.Contains(" - ") || duoi.Length > 40 || TrangChanWeb.TrangThat.IsMatch(duoi))) return null;
        s = Regex.Replace(s.Trim(), @"^[a-z][a-z0-9+.-]*://", "", RegexOptions.None, TimeSpan.FromSeconds(1));
        var cat = s.IndexOfAny(new[] { '/', '?', '#' });
        if (cat >= 0) s = s[..cat];
        s = Regex.Replace(s, @":\d+$", "", RegexOptions.None, TimeSpan.FromSeconds(1));
        return s.Length == 0 || s.Contains(' ') ? null : s;
    }
}
