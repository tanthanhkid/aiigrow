using System.Globalization;

namespace AiiGrow.Core;

/// <summary>Một lần giao bộ cài tự cập nhật (ProgramData\AiiGrow\cap-nhat\da-thu.txt): bản, lúc giao, số lần đã thử bản này, có bị chặn cứng
/// 24 giờ không (bộ cài sai chữ ký). Dạng tệp «ban|luc|soLan|chan»; tệp cũ «ban|luc» đọc thành một lần, không chặn cứng.</summary>
public sealed record LanThuCapNhat(string Ban, DateTimeOffset Luc, int SoLan, bool ChanCung)
{
    public string Ghi() => $"{Ban}|{Luc.ToUniversalTime().ToString("o", CultureInfo.InvariantCulture)}|{SoLan}|{(ChanCung ? 1 : 0)}";

    public static LanThuCapNhat? Doc(string? s)
    {
        var d = (s ?? "").Trim().Split('|');
        if (d.Length < 2 || d[0].Length == 0 || !DateTimeOffset.TryParse(d[1], CultureInfo.InvariantCulture, DateTimeStyles.None, out var luc)) return null;
        var soLan = d.Length > 2 && int.TryParse(d[2], out var n) && n > 0 ? n : 1;
        return new LanThuCapNhat(d[0], luc, soLan, d.Length > 3 && d[3] == "1");
    }
}

/// <summary>#683: luật thử lại tự cập nhật Windows. Trước đây ghi «đã thử» rồi chặn 24 giờ mọi lượt (kể cả «Cập nhật ngay») — một lỗi thoáng qua
/// (Task Scheduler bận, phần mềm diệt virus giữ tệp ⇒ bộ cài khôi phục bản cũ) làm máy kẹt bản cũ cả ngày mà không ai biết. Nay: nghỉ tăng dần
/// 1 giờ → 4 giờ → 24 giờ theo số lần đã thử cùng bản; «Cập nhật ngay» chỉ chờ bộ cài lượt trước chạy xong (ChoBoCai); chỉ bộ cài sai chữ ký mới
/// chặn cứng 24 giờ. Lần thử trước được coi là HỎNG khi máy vẫn ở bản cũ mà bộ cài đã chạy xong (quá ChoBoCai, hoặc dịch vụ đã khởi động lại
/// sau lúc giao — bộ cài dừng dịch vụ rồi khôi phục).</summary>
public static class LuatThuCapNhat
{
    /// <summary>#854: dịch vụ bản mới khởi động chậm (máy ảo / ổ đĩa chậm, AppLocker + Sentry nạp lần đầu) quá 60 giây vẫn là bình thường —
    /// «Start-Service» hết giờ ở 60 giây làm cập nhật hỏng rồi khôi phục bản cũ, dịch vụ dừng ~15 phút. Chờ tới 3 phút cho lệnh chạy và 3 phút cho trạng thái Running.</summary>
    public static readonly TimeSpan ChoLenhChayDichVu = TimeSpan.FromMinutes(3);
    public static readonly TimeSpan ChoDichVuRunning = TimeSpan.FromMinutes(2.5);
    /// <summary>#854: trần thời gian chạy thử exe dịch vụ mới (diệt virus quét tệp một-tệp vài chục MB lần đầu trên máy ảo chậm).</summary>
    public static readonly TimeSpan ChoLamNong = TimeSpan.FromMinutes(2);
    /// <summary>#854: trần lệnh «sc.exe start» (chỉ gửi lệnh; SCM tự bỏ sau 30 giây nếu tiến trình không nối được).</summary>
    public static readonly TimeSpan ChoLenhScStart = TimeSpan.FromSeconds(60);
    /// <summary>#854: dịch vụ báo Stopped liền nhau quá chừng này sau lệnh chạy ⇒ đã đổ, thôi chờ Running.</summary>
    public static readonly TimeSpan ChoKhiDaDung = TimeSpan.FromSeconds(20);

    /// <summary>#854: lâu nhất máy không có dịch vụ trong một lượt cập nhật hỏng: (chạy thử + 2 lần chạy) cho bản mới rồi cho bản cũ (chưa tính chép tệp).</summary>
    public static TimeSpan TranDungDichVu => 2 * ChoLamNong + 4 * (ChoLenhScStart + ChoDichVuRunning);

    /// <summary>Trần thời gian tác vụ bộ cài (ExecutionTimeLimit 30 phút) — trong khoảng này lần thử trước có thể còn đang chạy.</summary>
    public static readonly TimeSpan ChoBoCai = TimeSpan.FromMinutes(30);
    public static readonly TimeSpan ChanCung = TimeSpan.FromHours(24);

    /// <remarks>#854 (Nghi test 0.2.42 → 0.2.43: mất cả giờ vì lần đầu lỗi rồi nghỉ 1 giờ): nghỉ ngắn lại 10 phút → 30 phút → 4 giờ.
    /// Mỗi lần thử là một lượt dừng dịch vụ + khôi phục bản cũ (vài phút), không đốt băng thông — bộ cài đã tải sẵn trên máy.</remarks>
    public static TimeSpan Nghi(int soLan) => soLan <= 1 ? TimeSpan.FromMinutes(10) : soLan == 2 ? TimeSpan.FromMinutes(30) : TimeSpan.FromHours(4);

    /// <summary>Bản <paramref name="ban"/> đang trong thời gian nghỉ ⇒ không giao bộ cài lượt này. Đồng hồ bị lùi (tuổi âm) ⇒ coi như chưa thử.
    /// <paramref name="boCaiDaXong"/>: đã biết bộ cài lượt trước chạy xong (dịch vụ khởi động lại sau lúc giao) ⇒ «Cập nhật ngay» không phải chờ.</summary>
    public static bool DangNghi(LanThuCapNhat? t, string ban, DateTimeOffset now, bool epHoi = false, bool boCaiDaXong = false)
    {
        if (t == null || t.Ban != ban) return false;
        var tuoi = now - t.Luc;
        if (tuoi < TimeSpan.Zero) return false;
        if (t.ChanCung) return tuoi < ChanCung;
        if (epHoi && boCaiDaXong) return false;
        if (epHoi) return tuoi < ChoBoCai;
        // chưa biết bộ cài lượt trước đã xong ⇒ vẫn có thể đang chạy (trần 30 phút): không giao bộ cài thứ hai song song
        return tuoi < (boCaiDaXong ? Nghi(t.SoLan) : TimeSpan.FromTicks(Math.Max(Nghi(t.SoLan).Ticks, ChoBoCai.Ticks)));
    }

    /// <summary>Còn bao lâu hết nghỉ (tối thiểu 1 phút) — vòng kiểm thức đúng lúc hết nghỉ, không hỏi manifest mỗi 15 phút suốt 24 giờ.</summary>
    public static TimeSpan ConNghi(LanThuCapNhat t, DateTimeOffset now)
    {
        var het = t.Luc + (t.ChanCung ? ChanCung : Nghi(t.SoLan));
        var con = het - now;
        return con < TimeSpan.FromMinutes(1) ? TimeSpan.FromMinutes(1) : con;
    }

    /// <summary>Bản ghi cho lần giao mới: cùng bản ⇒ cộng số lần; bản khác ⇒ lần 1.</summary>
    public static LanThuCapNhat LanMoi(LanThuCapNhat? cu, string ban, DateTimeOffset now, bool chanCung = false)
        => new(ban, now, cu is { } c && c.Ban == ban ? c.SoLan + 1 : 1, chanCung);

    /// <summary>Lần giao trước của <paramref name="ban"/> đã chạy xong mà máy vẫn chưa lên bản đó ⇒ cập nhật hỏng (bộ cài lỗi / khôi phục bản cũ).</summary>
    public static bool LanTruocHong(LanThuCapNhat? t, string ban, Version hienTai, DateTimeOffset now, DateTimeOffset dichVuBatDau)
    {
        if (t == null || t.Ban != ban || t.ChanCung || CapNhat.DocBan(ban) is not { } b || b <= hienTai) return false;
        return now - t.Luc >= ChoBoCai || dichVuBatDau > t.Luc;
    }

    /// <summary>Có báo Ba Mẹ lần hỏng này không: chỉ khi chắc là lỗi thật — giao bộ cài lỗi, hoặc đã hỏng từ lần thử thứ 2 (một lần dịch vụ khởi động
    /// lại sau lúc giao có thể chỉ là tắt máy / khởi động lại trước khi bộ cài kịp chạy, không báo nhầm).</summary>
    public static bool NenBaoBaMe(int soLan) => soLan >= 2;

    /// <summary>Sự kiện «cập nhật lỗi» gửi máy chủ (Ba Mẹ thấy cảnh báo). Mã theo bản ⇒ mỗi bản báo Ba Mẹ một lần (máy chủ bỏ mã trùng), các lần
    /// thử lại sau chỉ ghi log.</summary>
    public static SuKien SuKienLoi(string ban, Version hienTai, int soLan, string lyDo) => new()
    {
        Ma = $"cap_nhat_loi:{ban}",
        Loai = "cap_nhat_loi",
        ChiTiet = new() { ["ban"] = ban, ["dangChay"] = hienTai.ToString(3), ["lan"] = soLan.ToString(CultureInfo.InvariantCulture), ["lyDo"] = lyDo },
    };
}

/// <summary>#854: chẩn đoán lần tự cập nhật hỏng. install.log nằm trên máy Con (ProgramData), máy chủ / Sentry không thấy ⇒ dịch vụ đọc các dòng
/// bộ cài ghi từ lúc giao bộ cài rồi ghi kèm dòng lỗi (may_log + Sentry) — biết bộ cài có chạy không, kẹt / lỗi ở bước nào.</summary>
public static class ChanDoanCapNhat
{
    /// <summary>Các dòng install.log («&lt;giờ ISO&gt;  &lt;nội dung&gt;») ghi từ <paramref name="tu"/> (lùi 1 phút cho lệch đồng hồ), giữ
    /// <paramref name="toiDa"/> dòng cuối, nối « | », trần <paramref name="tran"/> ký tự. Dòng không mở đầu bằng giờ (chữ nhiều dòng) đi theo dòng trước.
    /// Không có dòng nào ⇒ «install.log không có dòng nào từ lúc giao» (bộ cài không chạy tới bước ghi log đầu tiên).</summary>
    public static string DongSau(IEnumerable<string> dong, DateTimeOffset tu, int toiDa = 12, int tran = 1500)
    {
        var moc = tu - TimeSpan.FromMinutes(1);
        var giu = new List<string>();
        var dangGiu = false;
        foreach (var d in dong)
        {
            if (string.IsNullOrWhiteSpace(d)) continue;
            var cach = d.IndexOf(' ');
            // WriteLog luôn ghi giờ dạng «o» ⇒ chỉ nhận đúng dạng đó (dòng tiếp nối mở đầu «12/11», «10:30» không bị đọc nhầm là dòng mới)
            if (cach > 0 && DateTimeOffset.TryParseExact(d[..cach], "o", CultureInfo.InvariantCulture, DateTimeStyles.None, out var luc))
            {
                dangGiu = luc >= moc;
                if (dangGiu) giu.Add(luc.ToLocalTime().ToString("HH:mm:ss", CultureInfo.InvariantCulture) + " " + d[(cach + 1)..].Trim());
            }
            else if (dangGiu && giu.Count > 0) giu[^1] += " " + d.Trim();
        }
        if (giu.Count == 0) return "install.log không có dòng nào từ lúc giao bộ cài";
        // giữ dòng ĐẦU (bộ cài có chạy không, bằng ai) + các dòng cuối (bước hỏng); quá trần thì cắt giữa
        var dau = giu[0];
        var cuoi = giu.Skip(Math.Max(1, giu.Count - (toiDa - 1))).ToList();
        var kq = string.Join(" | ", cuoi.Count == 0 ? new[] { dau } : new[] { dau }.Concat(cuoi));
        if (kq.Length <= tran) return kq;
        var duoi = string.Join(" | ", cuoi);
        if (dau.Length > tran / 3) dau = dau[..(tran / 3)] + "…";
        var conLai = Math.Max(0, tran - dau.Length - 5);
        return dau + " | …" + (duoi.Length > conLai ? duoi[^conLai..] : duoi);
    }
}
