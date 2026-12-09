using System.Text;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1105: tắt máy ngang lúc ghi làm config.json toàn byte 0 / JSON cụt ⇒ đọc bản dự phòng, khôi phục, ghi lỗi; cả hai hỏng ⇒ «cần ghép lại».</summary>
public class ConfigStoreHongTests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "aiic-hong-" + Guid.NewGuid().ToString("N"));
    private readonly List<string> _log = new();

    public ConfigStoreHongTests()
    {
        Directory.CreateDirectory(_dir);
        ConfigStore.BaoLoi = c => { if (c.Contains(_dir)) lock (_log) _log.Add(c); };   // test khác chạy song song cũng có thể ghi
    }

    public void Dispose()
    {
        try { Directory.Delete(_dir, true); } catch { }
    }

    private ConfigStore Moi() => new(Path.Combine(_dir, "config.json"), b => b, b => b);

    private static AgentConfig Cfg(string token = "T-1") => new() { Server = "https://x.test", Token = token, ChildUser = "an" };

    [Fact]
    public void Save_GhiCaBanDuPhong_KhongDeTepTam()
    {
        var s = Moi();
        s.Save(Cfg());
        Assert.True(File.Exists(s.BackupPath));
        Assert.Equal(File.ReadAllBytes(s.FilePath), File.ReadAllBytes(s.BackupPath));
        s.Update(c => c.Token = "T-2");
        Assert.Equal("T-2", Moi().Load()!.Token);
        Assert.Contains("T-2", File.ReadAllText(s.BackupPath));
        Assert.Empty(Directory.GetFiles(_dir, "*.tmp"));
    }

    [Fact]
    public void TepToanByte0_CoBak_KhoiPhucVaGhiLoi()
    {
        var s = Moi();
        s.Save(Cfg());
        File.WriteAllBytes(s.FilePath, new byte[10342]);   // đúng hiện trạng máy test: 10.342 byte toàn số 0

        var c = Moi().Load();
        Assert.Equal("T-1", c!.Token);
        Assert.False(s.Hong);
        Assert.Contains("T-1", File.ReadAllText(s.FilePath));   // tệp chính đã được ghi lại từ bản dự phòng
        Assert.Single(_log);
        Assert.Contains("toàn số 0", _log[0]);
        Assert.Contains("khôi phục", _log[0]);
        Assert.DoesNotContain("T-1", _log[0]);   // không lộ nội dung / token vào nhật ký

        Assert.Equal("T-1", Moi().Load()!.Token);   // lần sau đọc tệp chính bình thường, không ghi thêm lỗi
        Assert.Single(_log);
    }

    [Fact]
    public void JsonCut_CoBak_KhoiPhuc()
    {
        var s = Moi();
        s.Save(Cfg());
        var du = File.ReadAllBytes(s.FilePath);
        File.WriteAllBytes(s.FilePath, du[..(du.Length / 2)]);

        Assert.Equal("T-1", Moi().Load()!.Token);
        Assert.False(s.Hong);
        Assert.Single(_log);
        Assert.Contains("JsonException", _log[0]);
    }

    [Fact]
    public void TepHong_KhongCoBak_TraNull_BaoCanGhepLai_MotLan()
    {
        var s = Moi();
        File.WriteAllBytes(s.FilePath, new byte[512]);

        Assert.Null(s.Load());
        Assert.True(s.Hong);
        Assert.True(Moi().Hong);   // dịch vụ đọc qua ConfigStore khác cùng tệp vẫn biết
        Assert.Null(s.Load());     // Load chạy mỗi vài giây — chỉ ghi lỗi một lần
        Assert.Single(_log);
        Assert.Contains("không có bản dự phòng", _log[0]);
        Assert.Contains("cần ghép lại", _log[0]);

        Assert.Null(s.Update(c => c.Token = "X"));   // không ghi đè tệp hỏng bằng cấu hình rỗng
        Assert.Equal(new byte[512], File.ReadAllBytes(s.FilePath));

        s.Save(Cfg("T-moi"));   // ghép lại ⇒ hết trạng thái hỏng
        Assert.False(s.Hong);
        Assert.Equal("T-moi", Moi().Load()!.Token);
    }

    [Fact]
    public void CaHaiHong_TraNull_CanGhepLai()
    {
        var s = Moi();
        File.WriteAllBytes(s.FilePath, Array.Empty<byte>());
        File.WriteAllText(s.BackupPath, "{\"server\":", Encoding.UTF8);

        Assert.Null(s.Load());
        Assert.True(s.Hong);
        Assert.Contains("tệp rỗng", _log.Single());
    }

    [Fact]
    public void TepChinhDangBiKhoa_UpdateKhongGhiTuBanDuPhong()
    {
        var s = Moi();
        s.Save(Cfg("T-cu"));
        File.WriteAllBytes(s.BackupPath, File.ReadAllBytes(s.FilePath));
        s.Save(Cfg("T-moi"));
        File.WriteAllBytes(s.BackupPath, Encoding.UTF8.GetBytes("{\"server\":\"https://x.test\",\"token\":\"T-cu\"}"));   // bản dự phòng cũ hơn
        using (new FileStream(s.FilePath, FileMode.Open, FileAccess.ReadWrite, FileShare.None))
        {
            try { File.ReadAllBytes(s.FilePath); return; } catch (IOException) { }   // hệ điều hành không khoá được ⇒ không kiểm được ca này
            Assert.Null(s.Update(c => c.Token = "X"));   // không đọc – sửa – ghi trên bản dự phòng cũ
            Assert.False(s.Hong);
        }
        Assert.Equal("T-moi", Moi().Load()!.Token);
    }

    [Fact]
    public void ChuaCoTep_ChuaGhep_KhongPhaiHong()
    {
        var s = Moi();
        Assert.Null(s.Load());
        Assert.False(s.Hong);
        Assert.Empty(_log);
    }

    [Fact]
    public void Delete_XoaCaBanDuPhong()
    {
        var s = Moi();
        s.Save(Cfg());
        s.Delete();
        Assert.False(File.Exists(s.FilePath));
        Assert.False(File.Exists(s.BackupPath));
        Assert.Null(Moi().Load());
    }
}

