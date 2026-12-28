using System.Text.Json;
using System.Text.RegularExpressions;

namespace AiiGrow.Core;

/// <summary>Một bài nộp (ảnh / ghi âm / viết) Con bấm «Nộp» lúc MẤT MẠNG — lưu nguyên thân POST hoc-vien/luot/:id/nop để có mạng gửi lại.</summary>
public sealed class BaiCho
{
    public string Ma { get; set; } = Guid.NewGuid().ToString("N");
    /// <summary>Đường khay (hoc-vien/luot/&lt;id&gt;/nop).</summary>
    public string Path { get; set; } = "";
    public string Body { get; set; } = "{}";
    public DateTimeOffset Luc { get; set; }
    public int LanLoi { get; set; }
    /// <summary>#1466: bé đã nộp (máy dùng chung) — chỉ gửi khi đúng bé này đang dùng máy, bị bỏ thì chỉ báo bé này. null = máy riêng / bài lưu từ bản cũ.</summary>
    public string? BeId { get; set; }
    /// <summary>#1466: việc của bài (id, tên) — màn biết việc nào còn bài chưa gửi, báo Con gọi được tên việc. null = bài lưu từ bản cũ.</summary>
    public string? Viec { get; set; }
    public string? Ten { get; set; }
    /// <summary><see cref="LoaiXin.KieuKeHoach"/> | null (nhiệm vụ mỗi ngày).</summary>
    public string? Kieu { get; set; }
    /// <summary>Câu của máy chủ khi từ chối (không lưu).</summary>
    [System.Text.Json.Serialization.JsonIgnore] public string? LyDo { get; set; }

    /// <summary>Bài này là của bé đang dùng máy.</summary>
    public bool CuaBe(string? be) => BeId == null || BeId == be;
    /// <summary>Bài không gửi được ⇒ mục báo Con (cùng đường với lời xin bị bỏ, #684).</summary>
    public LoiXinCho ThanhMucBao() => new() { Ma = Ma, Loai = LoaiXin.NopBai, Muc = Viec, Ten = Ten, Kieu = Kieu, LyDo = LyDo, BeId = BeId };
}

/// <summary>
/// Hàng bài nộp chờ có mạng (L11: «bài nộp lúc mất mạng tự gửi khi có mạng»). Cùng luật với hàng lời xin (<see cref="HangXinCho"/>): quá
/// <see cref="HangXinCho.HetHan"/> (12 giờ) thì bỏ, lỗi đường truyền <see cref="HangXinCho.ThuToiDa"/> lần thì bỏ, máy chủ từ chối (4xx: đã nộp,
/// lượt hết hạn…) thì bỏ. Bài có ảnh / ghi âm nặng (tới ~2 MB) ⇒ mỗi bài MỘT tệp trong <c>ProgramData\AiiGrow\bai-cho</c> (chỉ SYSTEM/Administrators),
/// không nhét vào config. Cùng lượt nộp lại ⇒ thay bản cũ. Tối đa <see cref="ToiDa"/> bài.
/// </summary>
public sealed class BaiChoMang
{
    public const int ToiDa = 10;
    private static readonly Regex DuongNop = new("^hoc-vien/luot/[A-Za-z0-9_-]+/nop$", RegexOptions.Compiled, TimeSpan.FromSeconds(1));
    private readonly string _dir;

    public BaiChoMang(string dir) { _dir = dir; }

    public static string ThuMucMacDinh => System.IO.Path.Combine(Paths.DataDir, "bai-cho");

    /// <summary>Đường này là nộp bài (được lưu chờ mạng).</summary>
    public static bool LaNop(string? method, string? path) => string.Equals(method, "POST", StringComparison.OrdinalIgnoreCase) && path != null && DuongNop.IsMatch(path);

    /// <summary>#1466: gửi một bài bị lỗi thì làm gì tiếp, kèm câu nói với Con khi bỏ. da_nop chỉ là «đã gửi» khi lượt đang chờ xem / đã duyệt
    /// (<see cref="HocVienView.NopDaToi"/>); lượt đã đóng ⇒ bỏ và báo Con (LyDo null: không đưa câu «đã nộp rồi» của máy chủ, bài đâu có tới).</summary>
    public static (KetQuaGuiXin Kq, string? LyDo) PhanLoai(Exception e)
    {
        if (e is ApiException { Code: "da_nop" } a)
        {
            if (HocVienView.NopDaToi(a.Code, a.Body) != null) return (KetQuaGuiXin.DaGui, null);
            if (HocVienView.TrangThaiLuot(a.Body) != null) return (KetQuaGuiXin.Bo, null);
        }
        var kq = HangXinCho.PhanLoai(e);
        return (kq, kq == KetQuaGuiXin.Bo ? e.Message : null);
    }

    /// <summary>#1466 máy dùng chung: phần của bé đang dùng máy trong hàng — số bài + việc còn bài chưa gửi. Bài không ghi bé (máy riêng, bản cũ) tính cho mọi bé.</summary>
    public static (int So, List<string> Viec) PhanCuaBe(IEnumerable<(string? Be, string? Viec)> ds, string? be)
    {
        var cua = ds.Where(b => b.Be == null || b.Be == be).ToList();
        return (cua.Count, cua.Select(b => b.Viec).OfType<string>().Distinct().ToList());
    }

    /// <summary>#1466: bài bị bỏ ở lượt <see cref="GuiAsync"/> vừa chạy (máy chủ từ chối, quá hạn, lỗi quá số lần).</summary>
    public List<BaiCho> BiBo { get; } = new();

    private string Tep(string ma) => System.IO.Path.Combine(_dir, ma + ".json");

    public List<BaiCho> DanhSach()
    {
        var ra = new List<BaiCho>();
        if (!Directory.Exists(_dir)) return ra;
        foreach (var f in Directory.GetFiles(_dir, "*.json"))
        {
            try { if (JsonSerializer.Deserialize<BaiCho>(File.ReadAllText(f), Json.Options) is { } b) ra.Add(b); else File.Delete(f); }
            catch (JsonException) { try { File.Delete(f); } catch { } }
            catch (IOException) { }
        }
        return ra.OrderBy(b => b.Luc).ToList();
    }

    public int Dem() => Directory.Exists(_dir) ? Directory.GetFiles(_dir, "*.json").Length : 0;

    /// <summary>Lưu một bài; trả số bài đang chờ.</summary>
    private static readonly object Khoa = new();

    public int Them(string path, string body, DateTimeOffset now, string? be = null, string? viec = null, string? ten = null, string? kieu = null)
    {
        lock (Khoa) return ThemTrongKhoa(path, body, now, be, viec, ten, kieu);
    }

    private int ThemTrongKhoa(string path, string body, DateTimeOffset now, string? be, string? viec, string? ten, string? kieu)
    {
        Directory.CreateDirectory(_dir);
        var ds = DanhSach();
        foreach (var cu in ds.Where(b => b.Path == path)) Xoa(cu.Ma);
        foreach (var cu in ds.Where(b => b.Path != path).Take(Math.Max(0, ds.Count(b => b.Path != path) - (ToiDa - 1)))) Xoa(cu.Ma);
        var x = new BaiCho { Path = path, Body = body, Luc = now, BeId = be, Viec = viec, Ten = ten, Kieu = kieu };
        File.WriteAllText(Tep(x.Ma), JsonSerializer.Serialize(x, Json.Options));
        return Dem();
    }

    private void Xoa(string ma) { try { File.Delete(Tep(ma)); } catch (IOException) { } }

    /// <summary>Gửi lần lượt (cũ trước). Lỗi mạng ⇒ tăng lần lỗi, dừng, giữ phần còn lại. Trả số bài đã gửi được.
    /// #1466: bài của bé khác <paramref name="be"/> (bé đang dùng máy) để lại, chờ đúng bé; bài bị bỏ nằm trong <see cref="BiBo"/> để báo Con.</summary>
    public async Task<int> GuiAsync(Func<BaiCho, Task<KetQuaGuiXin>> gui, DateTimeOffset now, string? be = null)
    {
        var daGui = 0;
        BiBo.Clear();
        foreach (var b in DanhSach())
        {
            if (b.Luc > now) b.Luc = now;
            if (now - b.Luc > HangXinCho.HetHan) { Xoa(b.Ma); BiBo.Add(b); continue; }
            if (!b.CuaBe(be)) continue;
            var kq = await gui(b);
            if (kq == KetQuaGuiXin.TamHoan) break;   // #684: 408 / 429 ⇒ máy chủ chưa nhận, giữ nguyên bài, gửi lượt sau
            if (kq == KetQuaGuiXin.LoiMang)
            {
                b.LanLoi++;
                if (b.LanLoi >= HangXinCho.ThuToiDa) { Xoa(b.Ma); BiBo.Add(b); continue; }
                // Con vừa nộp lại cùng lượt trong lúc gửi (Them đã xoá bản này) ⇒ không ghi lại bản cũ
                lock (Khoa) { if (File.Exists(Tep(b.Ma))) try { File.WriteAllText(Tep(b.Ma), JsonSerializer.Serialize(b, Json.Options)); } catch (IOException) { } }
                break;
            }
            if (kq == KetQuaGuiXin.DaGui) daGui++;
            if (kq == KetQuaGuiXin.Bo) BiBo.Add(b);   // #1466: không bỏ im lặng («kế hoạch đã hết hạn» lúc còn mất mạng)
            Xoa(b.Ma);
        }
        return daGui;
    }
}

/// <summary>Cắt tệp WAV PCM cho vừa trần máy chủ (ghi âm ≤ 2 MB): giữ phần đầu, căn theo khối mẫu, sửa lại cỡ RIFF / data.
/// Máy ghi bỏ qua định dạng nhỏ (8 kHz) thì Con vẫn nộp được phần đầu bài đọc thay vì mất cả bản ghi.</summary>
public static class WavCat
{
    /// <summary>Trả tệp đã cắt (cùng mảng nếu đã vừa); null = không phải WAV đọc được.</summary>
    public static byte[]? CatToi(byte[] wav, int toiDa)
    {
        if (wav.Length <= toiDa) return wav;
        if (wav.Length < 12 || !Chu(wav, 0, "RIFF") || !Chu(wav, 8, "WAVE")) return null;
        int pos = 12, khoi = 1;
        while (pos + 8 <= wav.Length)
        {
            var ten = System.Text.Encoding.ASCII.GetString(wav, pos, 4);
            var co = BitConverter.ToInt32(wav, pos + 4);
            if (ten == "fmt " && pos + 8 + 14 <= wav.Length) khoi = Math.Max(1, (int)BitConverter.ToUInt16(wav, pos + 8 + 12));
            if (ten == "data")
            {
                var dau = pos + 8;
                var giu = Math.Max(0, (toiDa - dau) / khoi * khoi);
                if (giu <= 0) return null;
                var ra = new byte[dau + giu];
                Array.Copy(wav, ra, ra.Length);
                BitConverter.GetBytes(giu).CopyTo(ra, pos + 4);
                BitConverter.GetBytes(ra.Length - 8).CopyTo(ra, 4);
                return ra;
            }
            if (co < 0) return null;
            pos += 8 + co + (co & 1);
        }
        return null;
    }

    private static bool Chu(byte[] b, int i, string s) => System.Text.Encoding.ASCII.GetString(b, i, 4) == s;
}
