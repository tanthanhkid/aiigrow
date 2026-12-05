namespace AiiGrow.Core;

/// <summary>
/// #996 (test 05/12): hộp báo quà tới máy Con chậm ~1 phút vì khay chỉ hỏi tin của Con mỗi 30 giây. Dịch vụ đã giữ kênh «chờ thay đổi»
/// (ChoThayDoiWorker — máy chủ trả ngay khi Ba Mẹ ghi gì đó) và đếm số lần nghe được vào <see cref="TrayState.BaMeDoiRev"/>; khay hỏi dịch vụ
/// 3 giây/lần, thấy số đổi ⇒ hỏi tin ngay. Lần đầu chỉ ghi nhớ; số lùi (dịch vụ chạy lại, có thể Ba Mẹ vừa đổi ngay sau đó) cũng hỏi — thừa một lượt hỏi rẻ hơn lỡ hộp quà.
/// </summary>
public sealed class NhipBaMeDoi
{
    private int? _da;

    /// <summary>true = Ba Mẹ vừa đổi gì đó kể từ lượt trước ⇒ hỏi tin của Con ngay.</summary>
    public bool Thay(int rev)
    {
        var cu = _da;
        _da = rev;
        return cu is int c && rev != c;
    }
}

/// <summary>
/// #996: hộp báo (quà Ba Mẹ trao, «Ba Mẹ đã huỷ quà»…) tới lúc bé đang mở hộp «Xin thêm app / web» thì KHÔNG nằm chồng lên hộp đó — xếp hàng,
/// bé đóng hộp xin thì mới hiện (theo thứ tự tới). Giữ tối đa <see cref="ToiDa"/> mục mới nhất (quá thì bỏ mục cũ nhất).
/// </summary>
public sealed class HangChoSauXin<T>
{
    public const int ToiDa = 20;
    private readonly List<T> _ds = new();

    public int SoMuc => _ds.Count;

    /// <summary>Xếp một hộp chờ hiện sau.</summary>
    public void Them(T muc)
    {
        _ds.Add(muc);
        if (_ds.Count > ToiDa) _ds.RemoveAt(0);
    }

    /// <summary>Lấy mục cũ nhất ra khỏi hàng (false = hàng rỗng).</summary>
    public bool LayDau(out T muc)
    {
        if (_ds.Count == 0) { muc = default!; return false; }
        muc = _ds[0];
        _ds.RemoveAt(0);
        return true;
    }

    /// <summary>Lấy hết hộp đang chờ (cũ trước) và làm rỗng hàng.</summary>
    public List<T> LayHet()
    {
        var ra = _ds.ToList();
        _ds.Clear();
        return ra;
    }

    /// <summary>Bỏ hết (đổi bé / máy khoá): hộp của bé trước không hiện cho bé sau.</summary>
    public void Bo() => _ds.Clear();
}

/// <summary>#996: «Ba Mẹ đã huỷ quà» (tin huy_qua) không chỉ là bóng báo vài giây — hiện thành hộp ở lại tới khi bé bấm «Đã hiểu» (hoặc 5 phút).</summary>
public static class BaoHuyQua
{
    /// <summary>Hộp «đã huỷ» tự đóng sau chừng này nếu bé không bấm (hộp không giành phím của game / bài đang làm).</summary>
    public static readonly TimeSpan ODuoc = TimeSpan.FromMinutes(5);

    public const string NutDong = "Đã hiểu";

    /// <summary>Mọi tin «huỷ / từ chối quà» trong lượt, mới trước (không bỏ tin nào — mỗi tin là một khoản sao hoàn khác nhau).</summary>
    public static List<HvTin> Tat(IEnumerable<HvTin> moi)
        => moi.Where(t => t.Loai == "huy_qua").OrderByDescending(t => t.Luc ?? DateTimeOffset.MinValue).ToList();

    /// <summary>Chữ của hộp cho các tin huỷ bé chưa đọc (mới trước): một tin ⇒ tiêu đề + tên quà; nhiều tin ⇒ «Ba Mẹ đã huỷ / từ chối N quà»
    /// + mỗi tin một dòng (không mất khoản sao hoàn nào).</summary>
    public static (string Tieu, string Phu) Chu(IReadOnlyList<HvTin> ds)
    {
        if (ds.Count == 1) return (ds[0].Tieu, ds[0].Noi);
        var dong = ds.Take(DongToiDa).Select(t => $"{t.Noi}: {t.Tieu}").ToList();
        if (ds.Count > DongToiDa) dong.Add($"… và {ds.Count - DongToiDa} quà khác (xem ở Sao & quà)");
        return ($"Ba Mẹ đã huỷ / từ chối {ds.Count} quà", string.Join("\n", dong));
    }

    /// <summary>Hộp không cao quá màn hình: tối đa chừng này dòng tin, còn lại gộp một dòng.</summary>
    public const int DongToiDa = 4;

    /// <summary>Tin còn lại cho bóng báo khi đã có hộp «huỷ quà» (không báo hai lần cùng một việc).</summary>
    public static List<HvTin> ConLai(IEnumerable<HvTin> moi) => moi.Where(t => t.Loai != "huy_qua").ToList();
}
