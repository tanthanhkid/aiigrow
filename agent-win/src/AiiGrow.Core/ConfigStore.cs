using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;

namespace AiiGrow.Core;

/// <summary>
/// Lưu cấu hình + token máy ở %ProgramData%\AiiGrow\config.json, mã hoá DPAPI (LocalMachine),
/// thư mục chỉ SYSTEM/Administrators đọc được. Kèm Policy cuối để chạy khi mất mạng.
/// Mọi lần ghi trong tiến trình đi qua MỘT khoá tĩnh; ai cần «đọc – sửa – ghi» thì dùng <see cref="Update"/> / <see cref="UpdateIf"/>
/// (đọc bản trên đĩa ngay trong khoá) để không ghi đè phần worker khác vừa lưu. Mỗi lần ghi dùng tệp tạm riêng rồi thay tệp chính.
/// </summary>
public sealed class ConfigStore
{
    private static readonly byte[] Entropy = Encoding.UTF8.GetBytes("AiiGrow.config.v1");
    private static readonly object WriteLock = new();
    /// <summary>Thư mục đã khoá ACL trong tiến trình này — icacls chỉ chạy một lần, không chạy mỗi lần lưu.</summary>
    private static readonly ConcurrentDictionary<string, bool> DaBaoVe = new(StringComparer.OrdinalIgnoreCase);

    private readonly Action<string>? _secureDir;
    private readonly Func<byte[], byte[]> _protect;
    private readonly Func<byte[], byte[]> _unprotect;

    public string FilePath { get; }

    public ConfigStore(string? path = null)
        : this(path ?? Paths.ConfigFile, Dpapi.Protect, Dpapi.Unprotect, path == null ? Paths.SecureDirectory : null) { }

    /// <summary>Cho test: đổi cách mã hoá và bỏ phần ACL (chạy được ngoài Windows).</summary>
    public ConfigStore(string path, Func<byte[], byte[]> protect, Func<byte[], byte[]> unprotect, Action<string>? secureDir = null)
    {
        FilePath = path;
        _protect = protect;
        _unprotect = unprotect;
        _secureDir = secureDir;
    }

    public DateTime LastWriteUtc => File.Exists(FilePath) ? File.GetLastWriteTimeUtc(FilePath) : DateTime.MinValue;

    /// <summary>Bản dự phòng: luôn là bản ghi tốt gần nhất (ghi sau tệp chính, cùng nội dung).</summary>
    public string BackupPath => FilePath + ".bak";

    /// <summary>#1105: nơi ghi lỗi đọc cấu hình (dịch vụ gắn vào ILogger ⇒ tệp nhật ký + Sentry). null = không ghi.</summary>
    public static Action<string>? BaoLoi { get; set; }

    /// <summary>Lý do lỗi đọc gần nhất theo đường dẫn — chỉ báo khi đổi (Load chạy mỗi vài giây, không làm ngập nhật ký).</summary>
    private static readonly ConcurrentDictionary<string, string> LoiDaBao = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Đường dẫn các tệp đang ở trạng thái «hỏng không khôi phục được» (theo lần <see cref="Load"/> gần nhất).</summary>
    private static readonly ConcurrentDictionary<string, bool> TepHong = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>#1105: tệp cấu hình CÓ mà không đọc được, cả bản dự phòng cũng hỏng / không có ⇒ máy cần ghép lại
    /// (theo lần <see cref="Load"/> gần nhất của tệp này, ở bất kỳ ConfigStore nào trong tiến trình; dịch vụ gửi cho khay).</summary>
    public bool Hong => TepHong.ContainsKey(FilePath);

    /// <summary>→ cấu hình, hoặc null nếu chưa có tệp (chưa ghép) / không đọc được cả tệp chính lẫn bản dự phòng.
    /// Tệp chính hỏng (tắt máy ngang lúc ghi, toàn byte 0, JSON cụt) mà bản dự phòng tốt ⇒ khôi phục tệp chính từ bản dự phòng.</summary>
    public AgentConfig? Load() => Load(true);

    /// <param name="dungBakKhiKhoa">Tệp chính chỉ đang bị khoá / không có quyền đọc (nội dung chưa chắc hỏng) thì có tạm dùng bản dự phòng không.
    /// Đọc – sửa – ghi (<see cref="UpdateIf"/>) truyền false: bản dự phòng có thể cũ hơn, ghi lại từ nó sẽ làm mất phần mới.</param>
    private AgentConfig? Load(bool dungBakKhiKhoa)
    {
        if (!File.Exists(FilePath)) { DatTrangThai(null); return null; }
        var (cfg, loi, hongNoiDung) = DocTep(FilePath);
        if (cfg != null) { DatTrangThai(null); return cfg; }

        var (bak, loiBak, bakHongNoiDung) = File.Exists(BackupPath) ? DocTep(BackupPath) : (null, "không có bản dự phòng", true);
        if (!hongNoiDung)
        {
            // tệp đang bị khoá / không có quyền đọc lúc này (không phải nội dung hỏng) ⇒ không ghi đè tệp chính, không báo «cần ghép lại»
            DatTrangThai($"Chưa đọc được cấu hình {FilePath} ({loi}), bản dự phòng " + (bak != null ? "đọc được." : "cũng chưa đọc được."));   // cùng câu cho Load / Update ⇒ không báo lặp
            return dungBakKhiKhoa ? bak : null;
        }
        if (bak != null)
        {
            string khoiPhuc;
            try
            {
                lock (WriteLock)
                {
                    // đọc lại trong khoá: luồng khác / bộ cài vừa ghi bản mới thì dùng bản đó, không chép bản dự phòng cũ đè lên
                    var (moi, _, _) = DocTep(FilePath);
                    if (moi != null) { DatTrangThai(null); return moi; }
                    GhiTep(FilePath, File.ReadAllBytes(BackupPath));
                }
                khoiPhuc = "đã khôi phục tệp chính từ bản dự phòng";
            }
            catch (Exception ex) { khoiPhuc = "dùng bản dự phòng, chưa ghi lại được tệp chính (" + ex.GetType().Name + ")"; }
            DatTrangThai($"Cấu hình {FilePath} hỏng ({loi}) — {khoiPhuc}.");
            return bak;
        }

        if (!bakHongNoiDung)   // bản dự phòng chỉ đang bị khoá (diệt virus quét…) ⇒ chưa kết luận, lần Load sau thử lại
        {
            DatTrangThai($"Cấu hình {FilePath} hỏng ({loi}), chưa đọc được bản dự phòng ({loiBak}) — sẽ thử lại.");
            return null;
        }
        DatTrangThai($"Cấu hình {FilePath} hỏng ({loi}), bản dự phòng cũng không dùng được ({loiBak}) — máy cần ghép lại.", hong: true);
        return null;
    }

    /// <summary>Đọc + giải mã + đọc JSON một tệp. → (cấu hình, null, _) hoặc (null, lý do ngắn — không chứa nội dung tệp,
    /// true = nội dung hỏng / false = chưa đọc được tệp: bị khoá, không có quyền).</summary>
    private (AgentConfig? Cfg, string? Loi, bool HongNoiDung) DocTep(string tep)
    {
        byte[] enc;
        try { enc = File.ReadAllBytes(tep); }
        catch (Exception ex) { return (null, ex.GetType().Name, false); }
        if (enc.Length == 0) return (null, "tệp rỗng", true);
        if (Array.TrueForAll(enc, b => b == 0)) return (null, $"tệp {enc.Length} byte toàn số 0, thường do tắt máy ngang lúc đang ghi", true);
        try
        {
            var cfg = JsonSerializer.Deserialize<AgentConfig>(_unprotect(enc), Json.Options);
            return cfg == null ? (null, "nội dung rỗng", true) : (cfg, null, false);
        }
        catch (Exception ex) { return (null, ex.GetType().Name, true); }
    }

    /// <param name="loi">null = đọc tốt; khác null = câu báo lỗi (chỉ báo khi khác lần trước của tệp này).</param>
    private void DatTrangThai(string? loi, bool hong = false)
    {
        if (hong) TepHong[FilePath] = true; else TepHong.TryRemove(FilePath, out _);
        if (loi == null) { LoiDaBao.TryRemove(FilePath, out _); return; }
        if (LoiDaBao.TryGetValue(FilePath, out var cu) && cu == loi) return;
        LoiDaBao[FilePath] = loi;
        Bao(loi);
    }

    private static void Bao(string cau)
    {
        try { BaoLoi?.Invoke(cau); } catch { }
    }

    /// <summary>Ghi đè toàn bộ cấu hình (bộ cài, ghép máy). Worker đang chạy thì dùng <see cref="Update"/>.</summary>
    public void Save(AgentConfig cfg)
    {
        EnsureDir();
        lock (WriteLock) Write(cfg);
    }

    /// <summary>Đọc bản trên đĩa – sửa – ghi, nguyên khối. → bản đã ghi, hoặc null nếu chưa có / không đọc được cấu hình (khi đó không ghi gì).
    /// Lỗi ghi thì ném ra cho người gọi xử lý.</summary>
    public AgentConfig? Update(Action<AgentConfig> change) => UpdateIf(c => { change(c); return true; });

    /// <summary>Như <see cref="Update"/>, nhưng chỉ ghi khi <paramref name="change"/> trả true.</summary>
    public AgentConfig? UpdateIf(Func<AgentConfig, bool> change)
    {
        EnsureDir();
        lock (WriteLock)
        {
            var cfg = Load(false);
            if (cfg == null) return null;
            if (change(cfg)) Write(cfg);
            return cfg;
        }
    }

    public void Delete()
    {
        lock (WriteLock)
        {
            try { if (File.Exists(BackupPath)) File.Delete(BackupPath); } catch { }
            try { if (File.Exists(FilePath)) File.Delete(FilePath); } catch { }
            TepHong.TryRemove(FilePath, out _);
        }
    }

    private void EnsureDir()
    {
        var dir = Path.GetDirectoryName(FilePath)!;
        if (_secureDir != null && (!Directory.Exists(dir) || DaBaoVe.TryAdd(dir, true)))
        {
            _secureDir(dir);
            DaBaoVe.TryAdd(dir, true);
        }
        else Directory.CreateDirectory(dir);
    }

    /// <summary>#1105: ghi tệp chính rồi bản dự phòng, mỗi tệp qua tệp tạm đã xả xuống đĩa (Flush(true)) rồi đổi tên đè.
    /// Tắt máy ngang ở bất kỳ bước nào vẫn còn ít nhất một tệp đọc được (tệp chính cũ/mới, hoặc bản dự phòng).</summary>
    private void Write(AgentConfig cfg)
    {
        var enc = _protect(JsonSerializer.SerializeToUtf8Bytes(cfg, Json.Options));
        GhiTep(FilePath, enc);
        TepHong.TryRemove(FilePath, out _);   // ghép lại / bộ cài ghi bản mới ⇒ hết «cần ghép lại»
        LoiDaBao.TryRemove(FilePath, out _);
        try { GhiTep(BackupPath, enc); LoiDaBao.TryRemove(BackupPath, out _); }
        catch (Exception ex)
        {
            var cau = $"Không ghi được bản dự phòng {BackupPath} ({ex.GetType().Name}).";
            if (!LoiDaBao.TryGetValue(BackupPath, out var cu) || cu != cau) { LoiDaBao[BackupPath] = cau; Bao(cau); }   // ghi mỗi vài giây — chỉ báo khi đổi
        }
    }

    private static void GhiTep(string dich, byte[] enc)
    {
        var tmp = $"{dich}.{Guid.NewGuid():N}.tmp";
        try
        {
            using (var fs = new FileStream(tmp, FileMode.CreateNew, FileAccess.Write, FileShare.None, 4096, FileOptions.WriteThrough))
            {
                fs.Write(enc, 0, enc.Length);
                fs.Flush(true);
            }
            File.Move(tmp, dich, true);
        }
        catch
        {
            try { File.Delete(tmp); } catch { }
            throw;
        }
    }

    private static class Dpapi
    {
        public static byte[] Protect(byte[] b) => ProtectedData.Protect(b, Entropy, DataProtectionScope.LocalMachine);
        public static byte[] Unprotect(byte[] b) => ProtectedData.Unprotect(b, Entropy, DataProtectionScope.LocalMachine);
    }
}
