using System.Security.Cryptography;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#1214: bộ đệm băm exe không được dùng lại kết quả của tệp cũ khi nội dung bị thay mà cỡ + giờ sửa giữ nguyên.</summary>
public class BamTepGiaMao1214Tests : IDisposable
{
    private readonly string _dir = Path.Combine(Path.GetTempPath(), "aiigrow-1214-" + Guid.NewGuid().ToString("N"));
    private static readonly DateTime Sua = new(2026, 12, 1, 8, 0, 0, DateTimeKind.Utc);

    public BamTepGiaMao1214Tests() => Directory.CreateDirectory(_dir);
    public void Dispose() { try { Directory.Delete(_dir, true); } catch { } }

    private static string Sha(byte[] b) => Convert.ToHexString(SHA256.HashData(b)).ToLowerInvariant();
    private static byte[] NoiDung(byte b) => Enumerable.Repeat(b, 4096).ToArray();

    [Fact]
    public void DauChac_UsnDoi_CoGiuCoVaGioSua_VanBamLai()
    {
        var p = Path.Combine(_dir, "game.exe");
        File.WriteAllBytes(p, NoiDung(0xAA));
        var dau = new DauTep(4096, Sua, 1, 1, 7, 42, Usn: 100, Chac: true);
        var bay = 0L;
        var c = new BamTepCache(_ => dau, () => bay);
        Assert.Equal(Sha(NoiDung(0xAA)), c.Bam(p));

        // Con thay nội dung, giữ cỡ, đặt lại giờ sửa: cỡ + giờ sửa như cũ, chỉ USN đổi
        File.WriteAllBytes(p, NoiDung(0xBB));
        dau = dau with { Usn = 180 };
        Assert.Equal(Sha(NoiDung(0xBB)), c.Bam(p));
        // nền: dấu đã khác ⇒ không trả băm cũ
        dau = dau with { Usn = 250 };
        File.WriteAllBytes(p, NoiDung(0xCC));
        Assert.Null(c.BamNen(p));
    }

    [Fact]
    public void DauChac_KhongDoi_DungLaiKhongBamLai()
    {
        var p = Path.Combine(_dir, "a.exe");
        File.WriteAllBytes(p, NoiDung(0x01));
        var dau = new DauTep(4096, Sua, 1, 1, 7, 42, 100, true);
        var bay = 0L;
        var c = new BamTepCache(_ => dau, () => bay);
        var h = c.Bam(p);
        File.WriteAllBytes(p, NoiDung(0x02));   // dấu giả giữ nguyên ⇒ bộ đệm vẫn dùng (chứng minh có đệm, không băm mỗi lần)
        bay += 10 * 60 * 1000;
        Assert.Equal(h, c.Bam(p));
        Assert.Equal(h, c.BamNen(p));
    }

    [Fact]
    public void DauKhongChac_ChiTinTrongHan_RoiBamLai()
    {
        var p = Path.Combine(_dir, "usb.exe");
        File.WriteAllBytes(p, NoiDung(0x10));
        var dau = new DauTep(4096, Sua, 0, 0, 0, 0, 0, Chac: false);
        var bay = 1_000L;
        var c = new BamTepCache(_ => dau, () => bay);
        Assert.Equal(Sha(NoiDung(0x10)), c.Bam(p));
        File.WriteAllBytes(p, NoiDung(0x20));
        bay += DauTep.HanKhongChacMs - 1;
        Assert.Equal(Sha(NoiDung(0x10)), c.Bam(p));   // trong hạn: còn dùng
        bay += 2;
        Assert.Equal(Sha(NoiDung(0x20)), c.Bam(p));   // quá hạn: băm lại
    }

    [Fact]
    public void DungLai_SoMaTepVaUsn()
    {
        var a = new DauTep(10, Sua, 1, 2, 3, 4, 5, true);
        Assert.True(DauTep.DungLai(a, 0, a, 999_999_999));
        Assert.False(DauTep.DungLai(a, 0, a with { MaTep = 9 }, 1));   // tệp khác đổi tên vào đúng đường dẫn
        Assert.False(DauTep.DungLai(a, 0, a with { Usn = 6 }, 1));
        Assert.False(DauTep.DungLai(a, 0, a with { Doi = 3 }, 1));
        var k = a with { Chac = false };
        Assert.True(DauTep.DungLai(k, 0, k, DauTep.HanKhongChacMs - 1));
        Assert.False(DauTep.DungLai(k, 0, k, DauTep.HanKhongChacMs));
    }

    /// <summary>Tệp thật trên đĩa (CI windows-latest): ghi đè nội dung cùng cỡ rồi đặt lại giờ sửa + giờ tạo như tệp cũ ⇒ băm mới.</summary>
    [Fact]
    public void TepThat_GhiDeGiuCoVaGioSua_BamMoi()
    {
        if (!OperatingSystem.IsWindows()) return;
        var p = Path.Combine(_dir, "that.exe");
        File.WriteAllBytes(p, NoiDung(0x41));
        File.SetLastWriteTimeUtc(p, Sua);
        File.SetCreationTimeUtc(p, Sua);
        var bay = 0L;
        var c = new BamTepCache(DauTep.Doc, () => bay);
        Assert.Equal(Sha(NoiDung(0x41)), c.Bam(p));
        var dauCu = DauTep.Doc(p);
        Assert.NotNull(dauCu);

        using (var s = new FileStream(p, FileMode.Open, FileAccess.Write, FileShare.None)) s.Write(NoiDung(0x42));
        File.SetLastWriteTimeUtc(p, Sua);
        File.SetCreationTimeUtc(p, Sua);
        var dauMoi = DauTep.Doc(p);
        Assert.NotNull(dauMoi);
        Assert.Equal(dauCu!.Value.Dai, dauMoi!.Value.Dai);
        Assert.Equal(dauCu.Value.SuaUtc, dauMoi.Value.SuaUtc);

        if (dauMoi.Value.Chac) Assert.NotEqual(dauCu, dauMoi);   // ổ có nhật ký USN: dấu đổi ngay
        else bay += DauTep.HanKhongChacMs;                        // ổ không có USN: hết hạn tin thì băm lại
        Assert.Equal(Sha(NoiDung(0x42)), c.Bam(p));
    }

    [Fact]
    public void TepKhongCo_TraNull()
    {
        Assert.Null(DauTep.Doc(Path.Combine(_dir, "khong-co.exe")));
        Assert.Null(new BamTepCache().Bam(Path.Combine(_dir, "khong-co.exe")));
    }
}
