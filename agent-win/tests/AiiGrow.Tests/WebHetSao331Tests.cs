using System.Text.Json;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#331: hết sao tại máy (giữa hai lần đồng bộ / mất mạng) ⇒ web «Tính phút» đóng cùng lúc với app, không chờ máy chủ.</summary>
public class WebHetSao331Tests
{
    private static readonly DateTimeOffset Now = DateTimeOffset.FromUnixTimeMilliseconds(1_700_000_000_000);
    private const double ConSao = 9 * 60, HetSao = 10 * 60;   // máy chủ gửi 10 sao

    /// <summary>Phản hồi dong-bo lúc còn 10 sao: play.google.com + youtube.com «Tính phút»; google.com + kids.youtube.com «Không tính phút».</summary>
    private static string Json(string cheDoWeb = WebPolicy.ChiChoPhep, string mode = "hoc", string them = "", string cheDo = CheDoCon.TheoDanhSach,
        string quy = "\"quyConPhut\":10,", string choices = "\"playChoices\":[\"microsoft.minecraftuwp\",\"play.google.com\",\"roblox.exe\",\"youtube.com\"],") =>
        "{\"windows\":{\"mode\":\"" + mode + "\"," + quy + choices + them + "\"allowedApps\":[\"roblox.exe\",\"word.exe\"],\"appTinhGio\":[\"roblox.exe\"],"
        + "\"web\":{\"cheDo\":\"" + cheDoWeb + "\",\"chan\":[\"gamek.vn\"],\"cho\":[\"google.com\",\"kids.youtube.com\",\"play.google.com\",\"youtube.com\"]}},"
        + "\"cheDo\":\"" + cheDo + "\"}";

    /// <summary>Đúng đường dịch vụ đi: Policy + giây đã đếm ⇒ trang phải đóng ⇒ luật web áp vào trình duyệt.</summary>
    private static WebPolicy? Ap(string json, double giay, DateTimeOffset? luc = null, AgentConfig? cfg = null)
    {
        var now = luc ?? Now;
        cfg ??= new AgentConfig { Server = "https://s.vn", Token = "t", DeviceId = "d", CheDo = CheDoAgent.Chan, LienLacCuoi = Now };
        cfg.LastPolicyJson = json;
        var p = PolicyParser.TuDongBo(json);
        return WebGuard.CanAp(cfg, false, now, QuyTaiCho.WebHetSao(p, giay, now, cfg.MoTamOffline.IsUnlocked(now)));
    }

    /// <summary>Trình duyệt mở được trang không: mục khớp host dài nhất thắng, ngang nhau thì «cho» thắng (quy tắc URLBlocklist / URLAllowlist).</summary>
    private static bool MoDuoc(WebPolicy w, string host)
    {
        var (chan, cho) = WebPolicyKeys.Lap(w, "s.vn");
        int Dai(List<string> ds) => ds.Where(m => m == "*" || host == m || host.EndsWith("." + m, StringComparison.Ordinal))
            .Select(m => m == "*" ? 0 : m.Length).DefaultIfEmpty(-1).Max();
        return Dai(cho) >= Dai(chan);
    }

    [Theory]
    [InlineData(WebPolicy.ChiChoPhep, "hoc")]
    [InlineData(WebPolicy.Mo, "tu_do")]
    public void HetSao_WebTinhPhutDongCungApp_KhongTinhPhutVanMo(string cheDoWeb, string mode)
    {
        var json = Json(cheDoWeb, mode);
        var con = Ap(json, ConSao)!;
        Assert.True(MoDuoc(con, "www.youtube.com"));
        Assert.True(MoDuoc(con, "play.google.com"));

        var het = Ap(json, HetSao)!;
        Assert.False(MoDuoc(het, "www.youtube.com"));
        Assert.False(MoDuoc(het, "play.google.com"));      // tên miền cha google.com «Không tính phút» không kéo trang con mở lại
        Assert.True(MoDuoc(het, "docs.google.com"));
        Assert.True(MoDuoc(het, "kids.youtube.com"));      // mục cụ thể hơn thắng
        Assert.False(MoDuoc(het, "gamek.vn"));
        Assert.DoesNotContain("microsoft.minecraftuwp", het.Chan);   // app Store không phải tên miền

        // cùng lúc với app
        var p = PolicyParser.TuDongBo(json);
        var app = QuyTaiCho.ApDung(p, HetSao);
        Assert.True(!app.AllowedApps.Contains("roblox.exe") || app.BlockedApps.Any(b => b.Muc == "roblox.exe"));
    }

    [Fact]
    public void ThemSao_MoLai()
    {
        Assert.False(MoDuoc(Ap(Json(), HetSao)!, "youtube.com"));
        Assert.True(MoDuoc(Ap(Json(quy: "\"quyConPhut\":25,"), HetSao)!, "youtube.com"));
    }

    [Fact]
    public void MoHet_KhongDong() => Assert.True(MoDuoc(Ap(Json(WebPolicy.Mo, "tu_do", cheDo: CheDoCon.MoHet), HetSao)!, "youtube.com"));

    [Fact]
    public void MoBangMaBaMe_MoLai_HetHanThiDong()
    {
        var c = new AgentConfig { Server = "https://s.vn", Token = "t", DeviceId = "d", CheDo = CheDoAgent.Chan, LienLacCuoi = Now };
        c.MoTamOffline.UnlockFrom = Now.AddMinutes(-5);
        c.MoTamOffline.UnlockUntil = Now.AddMinutes(30);
        Assert.Null(Ap(Json(), HetSao, Now, c));
        Assert.Empty(QuyTaiCho.WebHetSao(PolicyParser.TuDongBo(Json()), HetSao, Now, moBangMa: true));
        Assert.False(MoDuoc(Ap(Json(), HetSao, Now.AddMinutes(31), c)!, "youtube.com"));
    }

    [Fact]
    public void CuaSoMoCoHan_ConHanKhongDong_HetHanThiDong()
    {
        var json = Json(mode: "tu_do", them: "\"grantEndsAt\":" + JsonSerializer.Serialize(Now.AddMinutes(20)) + ",");
        Assert.True(MoDuoc(Ap(json, HetSao)!, "youtube.com"));
        Assert.False(MoDuoc(Ap(json, HetSao, Now.AddMinutes(21))!, "youtube.com"));
    }

    [Fact]
    public void MayChuCu_ThieuTruong_GiuNguyenLuat()
    {
        Assert.True(MoDuoc(Ap(Json(quy: ""), 999_999)!, "youtube.com"));
        Assert.True(MoDuoc(Ap(Json(choices: ""), HetSao)!, "youtube.com"));
        Assert.Empty(QuyTaiCho.WebHetSao(null, 0, Now));
    }
}
