namespace AiiGrow.Core;

/// <summary>Gọi một hàm không huỷ được mà chỉ chờ có hạn. Lượt trước còn treo ⇒ không gọi thêm.</summary>
public sealed class GoiCoHan
{
    private readonly object _khoa = new();
    private Task<int>? _dang;
    public int Goi(Func<int> ham, int hanMs, int neuQua)
    {
        Task<int> t;
        lock (_khoa)
        {
            if (_dang is { IsCompleted: false }) return neuQua;
            t = _dang = Task.Factory.StartNew(ham, CancellationToken.None, TaskCreationOptions.LongRunning, TaskScheduler.Default);   // luồng riêng: có thể treo lâu
        }
        try { return t.Wait(hanMs) ? t.Result : neuQua; }
        catch (AggregateException) { return neuQua; }
    }
}

/// <summary>Hỏi mạng tối đa một lần mỗi <see cref="CachMs"/> cho một tệp.</summary>
public sealed class GianMang
{
    public const long CachMs = 30 * 60_000;
    private readonly Dictionary<string, long> _luc = new(StringComparer.OrdinalIgnoreCase);
    public bool Den(string khoa, long tick) { lock (_luc) return !_luc.TryGetValue(khoa, out var l) || tick - l >= CachMs; }
    public bool Lay(string khoa, long tick)
    {
        lock (_luc)
        {
            if (_luc.TryGetValue(khoa, out var l) && tick - l < CachMs) return false;
            if (_luc.Count > 500) _luc.Clear();
            _luc[khoa] = tick;
            return true;
        }
    }
}

/// <summary>Nhớ kết quả kiểm chữ ký theo <see cref="DauTep"/>. Vòng đóng app (5 giây) chỉ dùng bộ nhớ và kiểm không mạng; lượt xét nền được hỏi mạng một lần khi thiếu gốc.</summary>
/// <param name="ma">Mã WinVerifyTrust không mạng.</param>
/// <param name="maMang">Mã khi cho tải gốc / trung gian (<see cref="Authenticode.MaTaiGoc"/>).</param>
/// <param name="docKy">Chứng chỉ + tên trong tệp đã ký hợp lệ.</param>
public sealed class BoNhoKy(Func<string, DauTep?> dauTep, Func<string, int> ma, Func<string, int> maMang, Func<string, bool> docDuoc,
    Func<string, (bool CoChungChi, (string O, string Product, string? Goc)? Kq)> docKy, Func<long> dongHo)
{
    private sealed record Muc(DauTep Dau, long Luc, int Ma, bool QuaMang, TrangThaiKy TrangThai, (string O, string Product, string? Goc)? Kq);
    private readonly Dictionary<string, Muc> _ky = new(StringComparer.OrdinalIgnoreCase);
    private readonly Dictionary<string, DauTep> _saiBam = new(StringComparer.OrdinalIgnoreCase);
    private readonly GianMang _gian = new();
    private long _taiDuocLuc = long.MinValue;

    /// <summary>Đầu mỗi lượt xét nền: quên lần kiểm lỗi, và lần thiếu gốc đã cũ.</summary>
    public void QuenLoi()
    {
        lock (_ky)
            foreach (var p in _ky.Where(x => x.Value.TrangThai == TrangThaiKy.Loi || (Authenticode.ThieuGoc(x.Value.Ma) && dongHo() - x.Value.Luc >= GianMang.CachMs)).Select(x => x.Key).ToList()) _ky.Remove(p);
    }

    /// <param name="choMang">Chỉ luồng nền: thiếu gốc thì hỏi mạng một lần (mỗi 30 phút).</param>
    public (TrangThaiKy TrangThai, (string O, string Product, string? Goc)? Kq) Xem(string path, bool choMang = false)
    {
        if (dauTep(path) is not { } dau) return (TrangThaiKy.Loi, null);
        var bay = dongHo();
        Muc? cu;
        lock (_ky)
        {
            _ky.TryGetValue(path, out cu);
            if (cu != null && DauTep.DungLai(cu.Dau, cu.Luc, dau, bay)
                && !(cu.TrangThai != TrangThaiKy.DaKy && Authenticode.ThieuGoc(cu.Ma) && (cu.Luc < _taiDuocLuc || (choMang && _gian.Den(path, bay))))) return (cu.TrangThai, cu.Kq);
        }
        var (m, quaMang, trangThai) = (Authenticode.LoiGoi, false, TrangThaiKy.Loi);
        (string O, string Product, string? Goc)? kq = null;
        try
        {
            m = ma(path);
            if (Authenticode.ThieuGoc(m))
            {
                // đã kiểm được qua mạng cho đúng tệp này ⇒ giữ, dù bộ nhớ chứng chỉ của Windows vừa hết hạn
                if (cu is { QuaMang: true, TrangThai: TrangThaiKy.DaKy } && cu.Dau == dau) (m, quaMang) = (0, true);
                else if (choMang && _gian.Lay(path, bay) && maMang(path) == 0) { (m, quaMang) = (0, true); lock (_ky) _taiDuocLuc = dongHo(); }
            }
            var ky = m == 0 ? docKy(path) : default;
            kq = ky.Kq;
            trangThai = Authenticode.XepMa(m, docDuoc(path), ky.CoChungChi);
            // nội dung không khớp chữ ký có thể vì tệp đang ghi dở ⇒ chỉ kết luận khi lượt sau tệp vẫn y như vậy
            lock (_ky)
            {
                if (m != Authenticode.SaiBam) _saiBam.Remove(path);
                else if (trangThai == TrangThaiKy.KhongTin && !(_saiBam.TryGetValue(path, out var d) && d == dau)) { if (_saiBam.Count > 500) _saiBam.Clear(); _saiBam[path] = dau; trangThai = TrangThaiKy.Loi; }
            }
        }
        catch { kq = null; trangThai = TrangThaiKy.Loi; }
        lock (_ky)
        {
            if (_ky.Count > 500) _ky.Clear();
            _ky[path] = new(dau, dongHo(), m, quaMang, trangThai, kq);
        }
        return (trangThai, kq);
    }
}
