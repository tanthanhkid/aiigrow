namespace AiiGrow.Core;

/// <summary>
/// #1413: khay có đang chạy trong phiên CỦA CON không, để báo Ba Mẹ «còn thiếu». Trước đây mỗi lần đồng bộ chụp đúng một khoảnh khắc: khay đang khởi động
/// (vừa đăng nhập, vừa đổi tài khoản, vừa thức) là máy thành «chưa được bảo vệ» tới lần đồng bộ sau. Nay chỉ báo thiếu khi vắng LIÊN TỤC quá ngưỡng, đếm bằng
/// đồng hồ đơn điệu (chỉnh giờ máy không đổi được). Khay hiện lại chốc lát KHÔNG xoá phần đã đếm (tắt / mở nhịp nhàng, đăng xuất rồi vào lại vẫn bị báo):
/// phải chạy liền <see cref="OnDinhGiay"/> rồi mới trừ dần. Lớp thuần; AgentWorker gọi mỗi vòng ~5 giây.
/// </summary>
public sealed class KhayCon
{
    /// <summary>Khay bị tắt được dịch vụ bật lại sau ~20–50 giây (<see cref="KhayTuBatLai"/>); quá 2 phút là không tự phục hồi được.</summary>
    public const double NguongGiay = 120;
    /// <summary>Lần đăng nhập đầu sau khi cài: Windows dựng hồ sơ người dùng có thể mất vài phút, phiên đã «Active» mà chưa có màn hình nền.</summary>
    public const double NguongLanDauGiay = 600;

    /// <summary>Khay phải chạy liền chừng này mới bắt đầu trừ phần vắng đã đếm (mỗi giây chạy trừ <see cref="TruMoiGiay"/>) ⇒ vắng đủ 2 phút thì ~2 phút sau mới hết báo.</summary>
    public const double OnDinhGiay = 60;
    public const double TruMoiGiay = 2;

    private double _vang, _coLien;
    private int _phien = -1;
    private bool _lanDau, _daThay, _daOnDinh;

    private double Nguong => _lanDau && !_daThay ? NguongLanDauGiay : NguongGiay;
    /// <summary>Vắng quá ngưỡng khi con đang ngồi máy.</summary>
    public bool Thieu => _vang >= Nguong;
    /// <summary>Vắng chưa quá ngưỡng, hoặc vừa có lại mà chưa chạy ổn định (chưa kết luận). Máy chủ đang ghi «thiếu» thì giữ nguyên tới khi khay thật sự trở lại — dịch vụ khởi động lại không xoá cảnh báo.</summary>
    public bool ChuaRo => !Thieu && (_vang > 0 || !_daOnDinh);

    /// <param name="giay">giây đơn điệu từ vòng trước.</param>
    /// <param name="phien">phiên Windows của con (-1 = chưa đăng nhập).</param>
    /// <param name="active">con đang ngồi trước máy (phiên Active).</param>
    /// <param name="thay">khay của ĐÚNG phiên đó vừa báo trong 20 giây qua.</param>
    /// <param name="lanDau">đang chờ con đăng nhập lần đầu sau khi cài.</param>
    public void Nhip(double giay, int phien, bool active, bool thay, bool lanDau)
    {
        if (phien != _phien)
        {
            if (_lanDau && !_daThay) _vang = 0;   // phần chờ Windows dựng hồ sơ lần đầu không tính sang phiên sau
            _phien = phien; _coLien = 0; _daThay = false; _lanDau = lanDau;
        }
        if (!active) return;   // phiên bị ngắt / màn đăng nhập: không đếm, cũng không xoá phần đã đếm
        giay = Math.Max(0, giay);
        if (thay)
        {
            if (_lanDau && !_daThay) _vang = 0;
            _daThay = true;
            _coLien += giay;
            if (_coLien < OnDinhGiay) return;
            _daOnDinh = true;
            _vang = Math.Max(0, _vang - giay * TruMoiGiay);
            return;
        }
        _coLien = 0;
        _vang = Math.Min(Nguong, _vang + giay);
    }
}

/// <summary>#1413: tập quyền bảo vệ đổi so với lần máy chủ nhận gần nhất (hỏng HOẶC đã trở lại) ⇒ đồng bộ sớm, không chờ nhịp ~2 phút.
/// Hai lần gọi sớm cách nhau ít nhất <see cref="CachNhauGiay"/>.</summary>
public sealed class BaoQuyenSom
{
    public const double CachNhauGiay = 30;
    private string? _daGui;
    private double _tuLanTruoc = CachNhauGiay;

    public static string VanTay(AgentStatus s) => string.Join(",", s.Quyen.OrderBy(x => x.Key, StringComparer.Ordinal).Select(x => x.Key + "=" + (x.Value ? 1 : 0))) + "|" + s.ChoCon + "|" + s.KhayChuaRo;

    public void DaGui(AgentStatus s) => _daGui = VanTay(s);

    /// <returns>true ⇒ nên đồng bộ ngay. Chưa đồng bộ được lần nào ⇒ false (nhịp thường lo).</returns>
    public bool Can(double giay, AgentStatus hienTai)
    {
        _tuLanTruoc += Math.Max(0, giay);
        if (_daGui == null || _daGui == VanTay(hienTai) || _tuLanTruoc < CachNhauGiay) return false;
        _tuLanTruoc = 0;
        return true;
    }
}
