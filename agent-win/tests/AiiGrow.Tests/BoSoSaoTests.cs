using System.Text.Json;
using AiiGrow.Core;

namespace AiiGrow.Tests;

/// <summary>#903: bản chép C# của server/lib/quy-doi-sao.ts › tinhBoSo phải ra ĐÚNG như bảng ca chung server/lib/test-fixtures/bo-so-ca.json
/// (cùng bảng mà server, Android, iOS, Mac chạy) + đếm lùi tại máy + đọc `sao.so` / máy chủ cũ.</summary>
public class BoSoSaoTests
{
    private static string TimBang()
    {
        for (var d = new DirectoryInfo(AppContext.BaseDirectory); d != null; d = d.Parent)
        {
            var f = Path.Combine(d.FullName, "server", "lib", "test-fixtures", "bo-so-ca.json");
            if (File.Exists(f)) return f;
        }
        throw new FileNotFoundException("Không thấy server/lib/test-fixtures/bo-so-ca.json từ " + AppContext.BaseDirectory);
    }

    private static double? D(JsonElement o, string k) => o.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.Number ? v.GetDouble() : null;
    private static string? S(JsonElement o, string k) => o.TryGetProperty(k, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString() : null;

    private static GioiHanSo? GioiHan(JsonElement vao)
    {
        if (!vao.TryGetProperty("gioiHan", out var g) || g.ValueKind != JsonValueKind.Object) return null;
        return new GioiHanSo
        {
            ApDung = g.GetProperty("apDung").GetBoolean(), PhutToiDa = D(g, "phutToiDa"), ConNgay = D(g, "conNgay"), ConLuot = D(g, "conLuot"),
            NgayPhut = D(g, "ngayPhut"), LyDoKhoa = S(g, "lyDoKhoa"), NghiDenGio = S(g, "nghiDenGio"),
        };
    }

    [Fact]
    public void BangCaChung_MoiCaRaDungNhuMayChu()
    {
        using var doc = JsonDocument.Parse(File.ReadAllText(TimBang()));
        var cas = doc.RootElement.EnumerateArray().ToList();
        Assert.True(cas.Count >= 15, "bảng ca chung phải còn đủ ca");
        foreach (var ca in cas)
        {
            var ten = ca.GetProperty("ten").GetString();
            var vao = ca.GetProperty("vao");
            var ra = ca.GetProperty("ra");
            var so = BoSoSao.Tinh(D(vao, "tong")!.Value, D(vao, "no")!.Value, D(vao, "daChoi")!.Value, GioiHan(vao));
            void Co(string k, object? mong, object? that) { if (ra.TryGetProperty(k, out _)) Assert.True(Equals(mong, that), $"[{ten}] {k}: mong {mong}, ra {that}"); }
            Co("sao", (int?)D(ra, "sao"), so.Sao);
            Co("no", (int?)D(ra, "no"), so.No);
            Co("saoVayChuaTieu", (int?)D(ra, "saoVayChuaTieu"), so.SaoVayChuaTieu);
            Co("phutChoiDuoc", (int?)D(ra, "phutChoiDuoc"), so.PhutChoiDuoc);
            Co("saoBiGiu", (int?)D(ra, "saoBiGiu"), so.SaoBiGiu);
            Co("daChoi", (int?)D(ra, "daChoi"), so.DaChoi);
            Co("saoTru", (int?)D(ra, "saoTru"), so.SaoTru);
            Co("lyDo", S(ra, "lyDo"), so.LyDo);
            Co("gioiHanNgay", D(ra, "gioiHanNgay"), so.GioiHanNgay);
            Co("conNgay", (int?)D(ra, "conNgay"), so.ConNgay);
            Co("hetSao", ra.TryGetProperty("hetSao", out var hs) ? (bool?)hs.GetBoolean() : null, so.HetSao);
            Co("choiDuoc", ra.TryGetProperty("choiDuoc", out var cd) ? (bool?)cd.GetBoolean() : null, so.ChoiDuoc);
            Co("cauCon", S(ra, "cauCon"), so.Cau.Con);
            Co("cauPhut", S(ra, "cauPhut"), so.Cau.Phut);
            // `lyDo: null` trong bảng nghĩa là không có lý do — Co() bỏ qua khoá vắng, kiểm riêng khoá có mà null
            if (ra.TryGetProperty("lyDo", out var ld) && ld.ValueKind == JsonValueKind.Null) Assert.Null(so.LyDo);
        }
    }

    [Fact]
    public void DemLuiTaiMay_49Sao_GioiHanCon38_Choi5Phut_ConDuoc33Phut()
    {
        var goc = BoSoSao.Tinh(49, 0, 7, new GioiHanSo { ApDung = true, PhutToiDa = 38, ConNgay = 38, NgayPhut = 45 });
        Assert.Equal("còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)", goc.Cau.Con);
        var gh = new GioiHanMay { ApDung = true, PhutToiDa = 38, ConNgay = 38, NgayPhut = 45 };
        // d = 0 ⇒ nguyên văn bộ số máy chủ
        Assert.Same(goc, BoSoSao.TaiMay(goc, 0, gh));
        var sau = BoSoSao.TaiMay(goc, 5, gh)!;
        Assert.Equal("còn 44 sao · hôm nay chơi được 33 phút (theo giới hạn giờ chơi)", sau.Cau.Con);
        Assert.Equal(44, sau.Sao);
        Assert.Equal(33, sau.PhutChoiDuoc);
        Assert.Equal(12, sau.DaChoi);
        Assert.Equal(BoSoSao.GioiHanNgay, sau.LyDo);
        // chơi tới hết giới hạn ngày tại máy: sao còn, phút 0 ⇒ lý do khoá tại chỗ
        var het = BoSoSao.TaiMay(goc, 38, gh, GioiHanMay.HetGioNgay)!;
        Assert.Equal(11, het.Sao);
        Assert.Equal(0, het.PhutChoiDuoc);
        Assert.Equal(BoSoSao.HetGioNgay, het.LyDo);
        Assert.Equal("còn 11 sao · hôm nay đã chơi đủ 45 phút (theo giới hạn giờ chơi)", het.Cau.Con);
    }

    [Fact]
    public void DemLuiTaiMay_KhongGioiHan_SaoVaPhutCungGiam()
    {
        var goc = BoSoSao.Tinh(18, 0, 2, null);
        Assert.Equal("còn 15 sao = 15 phút chơi", BoSoSao.TaiMay(goc, 3, null)!.Cau.Con);
        Assert.Equal("còn 0 sao = 0 phút chơi", BoSoSao.TaiMay(goc, 99, null)!.Cau.Con);   // dừng ở 0, không âm
        Assert.Null(BoSoSao.TaiMay(null, 3, null));
    }

    [Fact]
    public void HaiGioiHanBangNhau_LyDoLaNgay_HetCungLucLaHetGioNgay()
    {
        var bang = BoSoSao.Tinh(50, 0, 0, new GioiHanSo { ApDung = true, PhutToiDa = 12, ConNgay = 12, ConLuot = 12, NgayPhut = 60 });
        Assert.Equal(BoSoSao.GioiHanNgay, bang.LyDo);
        Assert.Equal("còn 50 sao · hôm nay chơi được 12 phút (theo giới hạn giờ chơi)", bang.Cau.Con);
        var luot = BoSoSao.Tinh(50, 0, 0, new GioiHanSo { ApDung = true, PhutToiDa = 11, ConNgay = 12, ConLuot = 11, NgayPhut = 60 });
        Assert.Equal(BoSoSao.GioiHanLuot, luot.LyDo);
        var hetBang = BoSoSao.Tinh(50, 0, 0, new GioiHanSo { ApDung = true, PhutToiDa = 0, ConNgay = 0, ConLuot = 0, NgayPhut = 60, LyDoKhoa = GioiHanMay.HetGioNgay });
        Assert.Equal(BoSoSao.HetGioNgay, hetBang.LyDo);
        // đếm lùi tại máy với hai giới hạn bằng nhau: vẫn là giới hạn ngày
        var gh = new GioiHanMay { ApDung = true, PhutToiDa = 12, ConNgay = 12, ConLuot = 12, LuotPhut = 30, NgayPhut = 60 };
        var sau = BoSoSao.TaiMay(bang, 4, gh)!;
        Assert.Equal(BoSoSao.GioiHanNgay, sau.LyDo);
        Assert.Equal("còn 46 sao · hôm nay chơi được 8 phút (theo giới hạn giờ chơi)", sau.Cau.Con);
    }

    [Fact]
    public void DocPolicy_CoKhoiSoThiDungNguyenVan_MayChuCuThiDungTuTruongCu()
    {
        const string moi = """
            {"windows":{"mode":"hoc","allowedApps":[],"quyConPhut":38,"appTinhGio":["roblox.exe"]},
             "sao":{"sao":49,"no":0,"phutCon":38,"hetSao":false,"saoTieuDuoc":49,
              "so":{"sao":49,"no":0,"saoVayChuaTieu":0,"daChoi":7,"saoTru":7,"phutChoiDuoc":38,"saoBiGiu":11,"lyDo":"gioi_han_ngay","gioiHanNgay":45,"conNgay":38,
                    "hetSao":false,"choiDuoc":true,"cau":{"sao":"49 sao","phut":"hôm nay chơi được 38 phút (theo giới hạn giờ chơi)","con":"còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)","daChoi":"Hôm nay đã chơi 7 phút · −7 sao","no":null}}}}
            """;
        var p = PolicyParser.TuDongBo(moi);
        Assert.NotNull(p.SoSao?.So);
        Assert.Equal("còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)", BoSoSao.Goc(p)!.Cau.Con);
        Assert.Equal(38, BoSoSao.Goc(p)!.PhutChoiDuoc);

        // máy chủ cũ: có saoTieuDuoc ⇒ đó là sao khả dụng, phutCon là phút đã kẹp
        const string cu = """{"windows":{"mode":"hoc","allowedApps":[],"quyConPhut":38,"appTinhGio":[]},"sao":{"sao":49,"no":0,"phutCon":38,"hetSao":false,"saoTieuDuoc":49}}""";
        var pc = PolicyParser.TuDongBo(cu);
        Assert.Null(pc.SoSao!.So);
        Assert.Equal("còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)", BoSoSao.Goc(pc)!.Cau.Con);
        // rất cũ: phutCon = tiêu được
        var pr = PolicyParser.TuDongBo("""{"windows":{"mode":"hoc","allowedApps":[],"quyConPhut":18,"appTinhGio":[]},"sao":{"sao":18,"no":0,"phutCon":18,"hetSao":false}}""");
        Assert.Equal("còn 18 sao = 18 phút chơi", BoSoSao.Goc(pr)!.Cau.Con);
        // chỉ có windows.quyConPhut
        var pp = PolicyParser.TuDongBo("""{"mode":"hoc","allowedApps":[],"quyConPhut":7,"appTinhGio":[]}""");
        Assert.Equal("còn 7 sao = 7 phút chơi", BoSoSao.Goc(pp)!.Cau.Con);
        Assert.Null(BoSoSao.Goc(PolicyParser.TuDongBo("""{"mode":"hoc","allowedApps":[]}""")));
    }

    [Fact]
    public void SoCoDauChamNghinVaDauTruThat()
    {
        Assert.Equal("1.020", BoSoSao.So(1020));
        Assert.Equal("−7", BoSoSao.So(-7));
        Assert.Equal("1.234.567", BoSoSao.So(1234567.4));
        Assert.Equal("3", BoSoSao.So(2.5));   // làm tròn nửa lên như JS Math.round
    }

    [Fact]
    public void KhayDocSoTuTrangThai_KhongTuGhepMotSoThanhCaSaoLanPhut()
    {
        // trạng thái gửi khay mang bộ số; cũ (không có So) ⇒ dựng từ QuyConPhut bằng cùng công thức
        var moi = new TrayState { So = BoSoSao.Tinh(49, 0, 7, new GioiHanSo { ApDung = true, PhutToiDa = 38, ConNgay = 38 }), QuyConPhut = 38 };
        Assert.Equal("còn 49 sao · hôm nay chơi được 38 phút (theo giới hạn giờ chơi)", moi.SoHienThi!.Cau.Con);
        Assert.Equal("còn 38 sao = 38 phút chơi", new TrayState { QuyConPhut = 38 }.SoHienThi!.Cau.Con);   // máy chủ cũ không kẹp: sao = phút
        var qua = JsonSerializer.Deserialize<TrayState>(JsonSerializer.Serialize(moi, Json.Options), Json.Options)!;
        Assert.Equal(moi.So!.Cau.Con, qua.So!.Cau.Con);
    }
}
