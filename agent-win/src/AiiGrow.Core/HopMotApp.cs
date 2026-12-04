namespace AiiGrow.Core;

/// <summary>#963: loại hộp của MỘT app / trang trên máy Con (hộp chặn, hộp xin thêm, hộp kết quả lời xin).</summary>
public enum LoaiHopApp
{
    /// <summary>«Paint chưa được thêm» (hộp chặn, chưa gửi lời xin) hoặc màn soạn lời xin.</summary>
    Chan,
    /// <summary>Đã gửi lời xin, đang chờ Ba Mẹ.</summary>
    Cho,
    /// <summary>«Mẹ Lan đã thêm! · Paint · Mở Paint».</summary>
    DaThem,
    /// <summary>«Ba Mẹ cho mở 30 phút» (lần này thôi — không vào danh sách).</summary>
    MoTam,
    /// <summary>«Ba Mẹ chưa thêm Paint · Xin lại».</summary>
    ChuaThem,
    /// <summary>Hộp khác của app (hết sao / nghỉ một chút) — chỉ tính «mỗi app một hộp», không xét đúng / sai theo danh sách.</summary>
    Khac,
}

/// <summary>#963: điều khay quan sát được về một hộp qua các lượt hỏi dịch vụ (mỗi hộp một bản).</summary>
public sealed class TheoDoiHopApp
{
    public TheoDoiHopApp(DateTimeOffset mo, LoaiHopApp loai = LoaiHopApp.Khac, string khoa = "") { Mo = mo; Loai = loai; Khoa = khoa; }
    /// <summary>Lúc hộp vào trạng thái đang xét (mở hộp / gắn app / chuyển loại — vd «đang chờ» sang «đã thêm»).</summary>
    public DateTimeOffset Mo { get; }
    /// <summary>Loại hộp lúc tạo bản ghi — loại đổi ⇒ bản ghi mới.</summary>
    public LoaiHopApp Loai { get; }
    /// <summary>Khoá app lúc tạo bản ghi — hộp chọn đổi sang app khác ⇒ bản ghi mới.</summary>
    public string Khoa { get; }
    /// <summary>Lần xét đầu tiên: app có trong danh sách của con không (null = chưa xét lần nào).</summary>
    public bool? TrongDsLucDau { get; set; }
    /// <summary>Đã từng thấy app trong danh sách của con lúc hộp còn mở.</summary>
    public bool DaThayTrongDs { get; set; }
}

/// <summary>
/// #963 (Nghi 04/12, Windows 0.2.48): mỗi app trên máy Con chỉ MỘT hộp, hộp cũ tự đóng khi trạng thái đã đổi. Trước đây hộp chặn, hộp «Xin thêm …»
/// (cả hộp chọn của menu khay) và hộp kết quả của khay giữ riêng từng biến ⇒ cùng app có thể có 2–3 hộp chồng nhau («PowerShell chưa được thêm» ×3,
/// «Giáo viên AiiLab đã thêm! Paint» ×2), và hộp «đã thêm · Mở Paint» nằm lại sau khi Ba Mẹ bỏ Paint. Lớp THUẦN để test; khay gọi mỗi lượt hỏi dịch vụ.
/// </summary>
public static class HopMotApp
{
    /// <summary>Hộp «đã thêm» mà app chưa từng hiện trong danh sách của con: chờ đồng bộ tối đa chừng này rồi coi là Ba Mẹ đã bỏ lại
    /// (khay bảo dịch vụ đồng bộ ngay khi có kết quả — luật mới về trong vài giây).</summary>
    public static readonly TimeSpan ChoDongBo = TimeSpan.FromSeconds(60);

    /// <summary>Tin kết quả lời xin cũ hơn chừng này (máy ngủ / tắt rồi bật lại, khay hỏi bù) ⇒ chỉ bóng báo, không bật hộp — hộp cũ không hiện lại.</summary>
    public static readonly TimeSpan TinCuToiDa = TimeSpan.FromMinutes(10);

    /// <summary>Khoá so khớp của một app / trang: chữ thường, bỏ «.exe» («mspaint.exe» = «MSPaint»). Trống ⇒ "" (hộp chưa gắn app).</summary>
    public static string Khoa(string? muc)
    {
        var m = (muc ?? "").Trim().ToLowerInvariant();
        if (m.EndsWith(".exe", StringComparison.Ordinal)) m = m[..^4];
        return m;
    }

    /// <summary>App / trang đang có trong danh sách của con («Không tính phút» / «Tính phút», hoặc trang Ba Mẹ cho).</summary>
    public static bool TrongDs(string? muc, bool web, IReadOnlyCollection<string>? appDuocPhep, IReadOnlyCollection<string>? appTinhPhut,
        IReadOnlyCollection<string>? webCho = null, IReadOnlyCollection<string>? webChan = null)
    {
        var k = Khoa(muc);
        if (k.Length == 0) return false;
        if (web) return ManChanView.WebDaCho(muc, webCho, webChan);
        return (appDuocPhep ?? Array.Empty<string>()).Concat(appTinhPhut ?? Array.Empty<string>()).Any(a => Khoa(a) == k);
    }

    /// <summary>
    /// Hộp còn đúng với trạng thái máy không (false ⇒ khay đóng). Ghi lại điều quan sát vào <paramref name="t"/>.
    /// <list type="bullet">
    /// <item>«đã thêm» / «Mở …»: app đã ra khỏi danh sách (Ba Mẹ bỏ lại) ⇒ đóng — chỉ khi đã từng thấy app trong danh sách, hoặc quá <see cref="ChoDongBo"/>
    /// mà vẫn chưa thấy (luật mới chưa về thì không đóng vội).</item>
    /// <item>«chưa được thêm» / «chưa thêm»: lúc mở app chưa có trong danh sách, giờ đã có (Ba Mẹ thêm qua đường khác) ⇒ đóng. App vốn đã có trong danh sách
    /// lúc hộp mở (bị đóng vì lý do khác) thì không đụng.</item>
    /// <item><paramref name="khongChan"/> (Mở hết, máy bỏ khỏi gia đình, về Giám sát): «chưa thêm» hết nghĩa ⇒ đóng; «đã thêm» giữ.</item>
    /// <item>Đang chờ Ba Mẹ / mở tạm / hộp khác: giữ (hộp tự báo kết quả hoặc có luồng riêng).</item>
    /// </list>
    /// </summary>
    public static bool ConDung(LoaiHopApp loai, TheoDoiHopApp t, bool trongDs, bool khongChan, DateTimeOffset bay)
    {
        t.TrongDsLucDau ??= trongDs;
        if (trongDs) t.DaThayTrongDs = true;
        switch (loai)
        {
            case LoaiHopApp.DaThem:
                if (khongChan || trongDs) return true;
                return !t.DaThayTrongDs && bay - t.Mo < ChoDongBo;
            case LoaiHopApp.Chan:
            case LoaiHopApp.ChuaThem:
                if (khongChan) return false;
                return !(trongDs && t.TrongDsLucDau == false);
            default:
                return true;
        }
    }

    /// <summary>Bản ghi theo dõi cho lượt này: giữ bản cũ nếu hộp vẫn cùng loại và cùng app; khác ⇒ bản mới. Bản đầu tiên tính từ lúc gắn app
    /// (<paramref name="lucGan"/>); đổi loại / đổi app tính từ <paramref name="bay"/> — hộp «đang chờ» 3 phút rồi sang «đã thêm» vẫn được chờ đồng bộ đủ
    /// <see cref="ChoDongBo"/>, cờ «đã thấy trong danh sách» của app trước không dính sang app sau.</summary>
    public static TheoDoiHopApp TheoDoi(TheoDoiHopApp? cu, LoaiHopApp loai, string? muc, DateTimeOffset lucGan, DateTimeOffset bay)
    {
        var k = Khoa(muc);
        if (cu == null) return new TheoDoiHopApp(lucGan, loai, k);
        if (cu.Khoa != k) return new TheoDoiHopApp(bay, loai, k);
        if (cu.Loai == loai) return cu;
        // cùng app, chỉ đổi loại: «lúc mở app có trong danh sách không» vẫn là của lần mở hộp (Ba Mẹ từ chối rồi thêm ngay ⇒ hộp «chưa thêm» vẫn đóng)
        return new TheoDoiHopApp(bay, loai, k) { TrongDsLucDau = cu.TrongDsLucDau };
    }

    /// <summary>Mỗi app một hộp: các hộp cùng khoá ⇒ giữ hộp gắn app MỚI NHẤT, trả về những hộp cần đóng. Hộp chưa gắn app (khoá trống) không tính.</summary>
    public static List<T> HopThua<T>(IEnumerable<(T Hop, string? Muc, DateTimeOffset Luc)> ds)
    {
        var ra = new List<T>();
        foreach (var g in ds.Where(x => Khoa(x.Muc).Length > 0).GroupBy(x => Khoa(x.Muc)))
            ra.AddRange(g.OrderByDescending(x => x.Luc).Skip(1).Select(x => x.Hop));
        return ra;
    }

    /// <summary>Tin kết quả lời xin đã cũ (máy vừa thức / bật lại, khay hỏi bù) ⇒ không bật hộp, chỉ bóng báo. Tin không có giờ ⇒ coi là mới.</summary>
    public static bool TinCu(DateTimeOffset? luc, DateTimeOffset bay) => luc is { } l && bay - l > TinCuToiDa;
}
