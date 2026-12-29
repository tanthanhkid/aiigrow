using System.Text;
using System.Xml.Linq;

namespace AiiGrow.Core;

/// <summary>Chữ ký một exe theo cách AppLocker đọc (nhà phát hành / sản phẩm / tên gốc).</summary>
public sealed class ExeKy
{
    public string Publisher { get; set; } = "";
    public string Product { get; set; } = "";
    public string Binary { get; set; } = "";
}

/// <summary>#1506: một exe cùng người ký mà chữ ký thiếu sản phẩm / tên gốc ⇒ AppLocker nhận đúng tệp này theo băm.</summary>
public sealed class ExeBam
{
    public string Data { get; set; } = "";
    public long Dai { get; set; }
    public string Ten { get; set; } = "";
}

/// <summary>#1483: thư mục cài (con ghi được) của một app ký số Ba Mẹ đã thêm.</summary>
public sealed class HoSoThuMuc
{
    public string ThuMuc { get; set; } = "";
    /// <summary>Mục Ba Mẹ đã thêm nằm ở thư mục này.</summary>
    public List<string> Ten { get; set; } = new();
    /// <summary>Người ký + sản phẩm của exe chính LẦN ĐẦU nhận — giữ nguyên tới khi Ba Mẹ bỏ app (exe chính bị thay bằng game không đổi được).</summary>
    public string O { get; set; } = "";
    public string Product { get; set; } = "";
    /// <summary>Exe trong thư mục có chữ ký hợp lệ cùng người ký — ngoại lệ AppLocker.</summary>
    public List<ExeKy> Exe { get; set; } = new();
    /// <summary>#1506: exe cùng người ký nhưng không viết được luật theo chữ ký (Zalo.exe không ghi tên sản phẩm) — app cập nhật thì lượt quét sau thêm băm mới.</summary>
    public List<ExeBam> Bam { get; set; } = new();
}

/// <summary>#1506: đọc người ký của app vừa thêm bị lỗi ⇒ app còn đóng, nên thử lại sớm: 5, 10, 20… giây, tối đa 5 phút một lần, tới khi xong.</summary>
public sealed class LichThuLaiKy
{
    public const long DauMs = 5_000, TranMs = 5 * 60_000;
    private int _lan;
    private long _luc = long.MinValue;
    public bool Den(long tick) => tick >= _luc;
    public void Loi(long tick) { _luc = tick + Math.Min(TranMs, DauMs << Math.Min(_lan, 10)); _lan++; }
    /// <summary>Còn bao lâu tới lượt thử lại (ms), 0 = tới rồi.</summary>
    public long ConLai(long tick) => Den(tick) ? 0 : _luc - tick;
    public void Xong() { _lan = 0; _luc = long.MinValue; }
}

/// <summary>Kiểm chữ ký một tệp tới kết luận chưa.</summary>
public enum TrangThaiKy { DaKy, KhongKy, Loi, KhongTin }

/// <summary>Luật thư mục của một nhịp, mọi phần từ cùng một danh sách app đã quét.</summary>
/// <param name="TheoTen">«tên|thư mục» đã quét.</param>
/// <param name="Mo">Phần được mở cả thư mục.</param>
/// <param name="Cho">Thư mục chưa xét xong người ký ⇒ còn thử lại, báo con «đợi một chút».</param>
/// <param name="Dong">Mọi thư mục còn đóng: <paramref name="Cho"/> + thư mục phải xin riêng.</param>
public sealed record ThuMucApp(IReadOnlyList<string>? TheoTen, IReadOnlyList<HoSoThuMuc>? HoSo, IReadOnlyList<string>? Mo, IReadOnlyList<string> Cho, IReadOnlyList<string> Dong)
{
    public static readonly ThuMucApp Trong = new(null, null, null, Array.Empty<string>(), Array.Empty<string>());
}

/// <summary>Kiểm chữ ký lỗi mãi: từ lần lỗi đầu quá <see cref="SauMs"/> ⇒ thôi chờ, coi như không tin được chữ ký (con xin riêng, Ba Mẹ được báo).</summary>
public sealed class HanLoiKy
{
    public const long SauMs = 5 * 60_000;
    public const string LoaiSuKien = "app_chua_mo";
    private readonly Dictionary<string, long> _tu = new(StringComparer.OrdinalIgnoreCase);
    private readonly HashSet<string> _hoi = new(StringComparer.OrdinalIgnoreCase);

    /// <summary>Thư mục / tệp này đang lỗi: đã quá hạn chờ chưa.</summary>
    public bool Qua(string khoa, long tick)
    {
        lock (_tu) { _hoi.Add(khoa); return _tu.TryGetValue(khoa, out var tu) ? tick - tu >= SauMs : !_tu.TryAdd(khoa, tick); }
    }

    /// <summary>Hết một lượt xét: chỗ nào lượt này không lỗi thì lần sau tính giờ lại từ đầu.</summary>
    public void HetLuot() { lock (_tu) { foreach (var k in _tu.Keys.Where(k => !_hoi.Contains(k)).ToList()) _tu.Remove(k); _hoi.Clear(); } }

    /// <summary>Bỏ mốc của chỗ không còn lỗi.</summary>
    public void Don(Func<string, bool> conLoi)
    {
        List<string> ds; lock (_tu) ds = _tu.Keys.ToList();
        foreach (var k in ds.Where(k => !conLoi(k))) Xong(k);
    }

    public void Xong(string khoa) { lock (_tu) _tu.Remove(khoa); }
}

/// <summary>
/// #1483: app cài trong hồ sơ con (AppData\Local\Programs\Zalo) — con chép được tệp vào thư mục đó. Trước đây luật mở CẢ thư mục («thư mục\*»): game chép vào hoặc
/// đổi tên thành Zalo.exe chạy được. Nay chỉ exe CÙNG THƯ MỤC CÀI và CÙNG NGƯỜI KÝ số hợp lệ với exe chính (ZaloCap, Update…), không phải xin riêng; bỏ app thì
/// chương trình phụ bị chặn theo. App không ký số hoặc cài ở Program Files (con không ghi được): giữ luật thư mục như cũ.
/// </summary>
public static class HoSoAppKy
{
    public const int ToiDaExe = 60;
    public const int ToiDaBam = 20;
    private static readonly StringComparison Oic = StringComparison.OrdinalIgnoreCase;

    /// <summary>Một người ký có nhiều app không liên quan nhau ⇒ cùng người ký chưa đủ, phải cùng sản phẩm.</summary>
    public static bool NguoiKyNhieuApp(string? o) => BoCaiDuyet.NguoiKyRong(o) || o!.Contains("GOOGLE", Oic);

    /// <summary>Exe này được nhận là của app người ký <paramref name="o"/>, sản phẩm <paramref name="product"/>. #1506: không ghi tên sản phẩm (Zalo.exe) vẫn nhận
    /// theo người ký; riêng người ký nhiều app thì không.</summary>
    private static bool CungKy((string O, string Product, string? Goc) k, HoSoThuMuc h) =>
        BoCaiDuyet.CungO(k.O, h.O) && (string.IsNullOrWhiteSpace(k.Product) || !ExePhuAppLocker.SanPhamQuaRong(k.Product))
        // người ký nhiều app (Microsoft, Google): thêm cùng sản phẩm — pwsh.exe chép vào thư mục VS Code không chạy
        && (!NguoiKyNhieuApp(h.O) || !ExePhuAppLocker.SanPhamQuaRong(k.Product) && string.Equals(k.Product.Trim(), h.Product.Trim(), Oic));

    /// <summary>Dựng hồ sơ từ kết quả quét. Đọc chữ ký AppLocker lỗi ⇒ giữ hồ sơ cũ; chưa có hồ sơ ⇒ chưa đổi luật (<paramref name="thieu"/> = true để thử lại).</summary>
    /// <param name="theoTen">«tên.exe|thư mục cài» (<see cref="DanhSachApp.TenThuMuc"/>).</param>
    /// <param name="tenDuyet">Mục Ba Mẹ đã thêm (cả «Tính phút» đang hết sao).</param>
    /// <param name="lietKe">Exe trong thư mục, nông trước.</param>
    /// <param name="ky">Chữ ký HỢP LỆ của tệp.</param>
    /// <param name="chuKyAppLocker">Chữ ký theo AppLocker, khoá = đường dẫn. Máy không có AppLocker ⇒ null.</param>
    /// <param name="bam">#1506: người ký hợp lệ + băm AppLocker, đọc từ CÙNG một bản chép riêng của dịch vụ.</param>
    /// <param name="xetDuoc">Kiểm được chữ ký của tệp tới kết luận không (<see cref="TrangThaiKy"/>): «chưa đọc được / kiểm lỗi» không phải là «không ký».</param>
    /// <param name="daXet">Nhận thêm các cặp <see cref="KhoaXet"/> đã xét xong và theo luật thư mục, chỗ cài chỉ quản trị ghi được, và dấu «đã duyệt» của từng mục.</param>
    /// <param name="so">Sổ các lượt trước.</param>
    /// <param name="chinhCua">Tên gộp (bí danh) → mục Ba Mẹ đã thêm; mục Ba Mẹ thêm thẳng ⇒ null.</param>
    /// <param name="xinRieng">Nhận thư mục mang tên app đã thêm nhưng không phải app đó, hoặc không tin được chữ ký ⇒ không mở cả thư mục, con xin riêng theo tệp.</param>
    /// <param name="khongTin">Tệp có chữ ký mà Windows không tin (<see cref="TrangThaiKy.KhongTin"/>).</param>
    /// <param name="quaHan">Thư mục đã xét lỗi quá lâu (<see cref="HanLoiKy"/>) ⇒ thôi chờ, chuyển sang <paramref name="xinRieng"/>.</param>
    /// <param name="loiKy">Nhận app Ba Mẹ đã cho mà vì chữ ký nên chưa mở được ở chỗ nào ⇒ báo Ba Mẹ.</param>
    public static List<HoSoThuMuc> Tao(IEnumerable<HoSoThuMuc>? cu, IEnumerable<string>? theoTen, ISet<string> tenDuyet, string? winDir,
        Func<string, IReadOnlyList<string>> lietKe, Func<string, (string O, string Product, string? Goc)?> ky,
        Func<IReadOnlyList<string>, IReadOnlyDictionary<string, ExeKy>>? chuKyAppLocker, out bool thieu,
        Func<string, (string O, string Product, string Data, long Dai)?>? bam = null, Func<string, bool>? xetDuoc = null, ICollection<string>? daXet = null,
        IReadOnlyCollection<string>? so = null, Func<string, string?>? chinhCua = null, ICollection<string>? xinRieng = null,
        Func<string, bool>? khongTin = null, Func<string, bool>? quaHan = null, ICollection<string>? loiKy = null)
    {
        void Ghi(IEnumerable<string> ten, string thuMuc) { foreach (var t in ten) daXet?.Add(KhoaXet(t, thuMuc)); }
        thieu = false;
        var ho = (cu ?? Enumerable.Empty<HoSoThuMuc>()).Where(h => h.O.Length > 0 && h.Ten.Any(tenDuyet.Contains))
            .ToDictionary(h => h.ThuMuc, h => h, StringComparer.OrdinalIgnoreCase);
        var cap = Cap(theoTen).Where(x => tenDuyet.Contains(x.Ten) && x.ThuMuc.Length > 3).ToList();
        var conGhi = cap.Select(x => x.ThuMuc).Distinct(StringComparer.OrdinalIgnoreCase)
            .ToDictionary(d => d, d => ExePhuAppLocker.NguoiDungGhiDuoc(d + @"\x.exe", winDir), StringComparer.OrdinalIgnoreCase);
        var nhom = cap.Where(x => conGhi[x.ThuMuc]).GroupBy(x => x.ThuMuc, StringComparer.OrdinalIgnoreCase)
            .Select(g => (ThuMuc: g.Key, Ten: g.Select(x => x.Ten.ToLowerInvariant()).Distinct().ToList(), Tep: lietKe(g.Key))).ToList();

        var soCu = (so ?? Array.Empty<string>()).ToHashSet(StringComparer.OrdinalIgnoreCase);
        // người ký của từng tên: đã nhớ trước ⇒ giữ; rồi tới bản ở chỗ chỉ quản trị ghi được; chưa có ⇒ bản con ghi được, lần đầu thấy
        var biet = new Dictionary<string, (string O, string Product)>(StringComparer.OrdinalIgnoreCase);
        foreach (var h in ho.Values) foreach (var t in h.Ten) biet.TryAdd(t, (h.O, h.Product));
        var chuaRo = new HashSet<string>(StringComparer.OrdinalIgnoreCase);   // bản ở chỗ chỉ quản trị ghi được mà chưa đọc được chữ ký
        var coCho = new HashSet<string>(cap.Where(x => !conGhi[x.ThuMuc]).Select(x => x.Ten), StringComparer.OrdinalIgnoreCase);
        foreach (var t in nhom.SelectMany(g => g.Ten).Distinct().Where(t => coCho.Contains(t) && !biet.ContainsKey(t)).ToList())
            foreach (var p in cap.Where(x => !conGhi[x.ThuMuc] && x.Ten.Equals(t, Oic)).SelectMany(x => lietKe(x.ThuMuc)).Where(p => BoCaiDuyet.TenTep(p) == t))
                if (KyRiengDuoc(ky(p)) is { } k) { biet[t] = k; chuaRo.Remove(t); break; }
                else if (xetDuoc?.Invoke(p) == false) chuaRo.Add(t);

        var cho = new HashSet<string>(StringComparer.OrdinalIgnoreCase);      // tên còn thư mục chưa xét xong
        // app Ba Mẹ đã cho mà chưa mở được ở chỗ nào khác
        void Bao(IEnumerable<string> ten) { foreach (var t in ten) if (loiKy != null && !loiKy.Contains(t) && !biet.ContainsKey(t) && !coCho.Contains(t) && !CoCho(t)) loiKy.Add(t); }
        void Treo(string thuMuc, List<string> ten, List<string> coExe)
        {
            // chưa kết luận (chữ ký, luật hoặc băm AppLocker chưa đọc được) mà chưa có chỗ nào khác cùng tên đứng trước ⇒ ghi là chỗ có trước
            foreach (var t in coExe.Where(t => !soCu.Contains(KhoaXet(t, thuMuc)) && !DongOChoKhac(t, thuMuc) && CoTruoc(t, thuMuc).Count == 0)) daXet?.Add(KhoaCho(t, thuMuc));
            if (quaHan?.Invoke(thuMuc) != true) { cho.UnionWith(ten); return; }
            xinRieng?.Add(thuMuc);
            Bao(ten);
            GhiDong(ten.Where(t => coExe.Contains(t) && !DongOChoKhac(t, thuMuc) && CoTruoc(t, thuMuc).Count == 0), thuMuc);
        }
        bool CoCho(string t) => soCu.Any(x => x.StartsWith(t + "|", Oic) && x.Length > t.Length + 1 && x[t.Length + 1] is not (DauDong or DauCho));
        void GhiDong(IEnumerable<string> ten, string thuMuc) { foreach (var t in ten) daXet?.Add(KhoaDong(t, thuMuc)); }
        // app đã cho nằm ở thư mục KHÁC mà máy không tin được chữ ký (kể cả thư mục đó đã bị xoá) ⇒ thư mục này không phải chỗ Ba Mẹ đã thấy
        // (hai thư mục cùng bị đóng từ đầu ⇒ không loại lẫn nhau)
        bool DongOChoKhac(string t, string thuMuc) => !soCu.Contains(KhoaDong(t, thuMuc)) && soCu.Any(x => x.StartsWith(t + "|" + DauDong, Oic) && !x.Equals(KhoaDong(t, thuMuc), Oic));
        // chỗ cùng tên có TRƯỚC thư mục này mà lúc đó chưa kết luận xong; cùng thấy một lượt ⇒ không chỗ nào có trước
        List<string> CoTruoc(string t, string thuMuc) => soCu.Contains(KhoaCho(t, thuMuc)) ? new() : soCu.Where(x => x.StartsWith(t + "|" + DauCho, Oic)).ToList();
        bool TepLoi(string t, IEnumerable<string> tep) => xetDuoc != null && tep.Any(p => BoCaiDuyet.TenTep(p) == t && ky(p) == null && !xetDuoc(p));
        bool ConCho(string t, string khoa) => nhom.FirstOrDefault(g => KhoaCho(t, g.ThuMuc) == khoa) is { ThuMuc: not null } g && !ho.ContainsKey(g.ThuMuc) && !soCu.Contains(KhoaXet(t, g.ThuMuc))
            && (!g.Tep.Any(p => BoCaiDuyet.TenTep(p) == t) || TepLoi(t, g.Tep) || g.Tep.Any(p => BoCaiDuyet.TenTep(p) == t && ky(p) != null)) && quaHan?.Invoke(g.ThuMuc) != true;
        KetQuaTen XetTen(string t, string thuMuc, IReadOnlyList<string> tep)
        {
            var cua = tep.Where(p => BoCaiDuyet.TenTep(p) == t).ToList();
            bool Loi() => TepLoi(t, cua);
            if (biet.TryGetValue(t, out var b))
                return cua.Any(p => ky(p) is { } k && CungKy(k, new HoSoThuMuc { O = b.O, Product = b.Product })) ? KetQuaTen.DungKy : Loi() ? KetQuaTen.ChuaRo : KetQuaTen.Khac;
            if (chuaRo.Contains(t)) return KetQuaTen.ChuaRo;
            if (DongOChoKhac(t, thuMuc)) return KetQuaTen.Khac;
            // Ba Mẹ duyệt từ trước lượt này mà app đã có chỗ cài khác (tên gộp: app chính đã có) ⇒ thư mục mới trùng tên không phải chỗ Ba Mẹ đã thấy
            var chinh = chinhCua?.Invoke(t);
            if (soCu.Contains(KhoaXet(chinh ?? t, "")) && (chinh != null || coCho.Contains(t) || CoCho(t))) return KetQuaTen.Khac;
            foreach (var p in cua) if (KyRiengDuoc(ky(p)) is { } k) { biet[t] = k; return KetQuaTen.DungKy; }
            // không ký, mà chỗ có trước chưa kết luận ⇒ đợi; chỗ đó kết luận xong hoặc mất đi ⇒ đây là app khác. Chỗ có trước không đợi chỗ sau
            if (!Loi() && cua.All(p => ky(p) == null && khongTin?.Invoke(p) != true) && CoTruoc(t, thuMuc) is { Count: > 0 } truoc)
                return truoc.Any(k => ConCho(t, k)) ? KetQuaTen.ChuaRo : KetQuaTen.Khac;
            return Loi() ? KetQuaTen.ChuaRo : khongTin == null ? KetQuaTen.KhongKy : cua.Any(khongTin) ? KetQuaTen.KhongTin
                : nhom.Any(g => !g.ThuMuc.Equals(thuMuc, Oic) && g.Ten.Contains(t) && g.Tep.Any(p => BoCaiDuyet.TenTep(p) == t && khongTin(p))) ? KetQuaTen.Khac : KetQuaTen.KhongKy;
        }

        foreach (var g in nhom)
        {
            var coTep = g.Ten.Where(t => g.Tep.Any(p => BoCaiDuyet.TenTep(p) == t)).ToList();
            HoSoThuMuc h;
            if (ho.TryGetValue(g.ThuMuc, out var c)) h = new HoSoThuMuc { ThuMuc = c.ThuMuc, O = c.O, Product = c.Product, Ten = c.Ten.Union(g.Ten).Where(tenDuyet.Contains).ToList(), Exe = c.Exe, Bam = c.Bam };
            else
            {
                var dangMo = g.Ten.Any(t => soCu.Contains(KhoaXet(t, g.ThuMuc)));   // đã theo luật thư mục từ trước ⇒ chỉ siết khi có người ký để thay, không đóng app đang dùng
                if (coTep.Count == 0 && (dangMo || xetDuoc == null)) { Ghi(g.Ten, g.ThuMuc); continue; }
                var kq = coTep.Select(t => (Ten: t, Kq: XetTen(t, g.ThuMuc, g.Tep))).ToList();
                if (coTep.Count == 0 || kq.Any(x => x.Kq == KetQuaTen.ChuaRo)) {
                    thieu = true;
                    if (dangMo) continue;
                    Treo(g.ThuMuc, g.Ten, coTep);
                    continue;
                }   // chưa đọc được exe / chữ ký ⇒ chưa xét xong
                if (dangMo && kq.Any(x => x.Kq != KetQuaTen.DungKy)) { Ghi(g.Ten, g.ThuMuc); continue; }
                var dung = kq.Where(x => x.Kq is not (KetQuaTen.Khac or KetQuaTen.KhongTin)).ToList();
                Bao(kq.Where(x => x.Kq == KetQuaTen.KhongTin).Select(x => x.Ten));
                GhiDong(kq.Where(x => x.Kq == KetQuaTen.KhongTin).Select(x => x.Ten), g.ThuMuc);
                if (dung.Count == 0)
                {
                    xinRieng?.Add(g.ThuMuc);
                    if (coTep.Where(biet.ContainsKey).Select(t => biet[t]).ToList() is { Count: > 0 } nho) ho[g.ThuMuc] = new HoSoThuMuc { ThuMuc = g.ThuMuc, O = nho[0].O, Product = nho[0].Product, Ten = g.Ten };
                    continue;
                }
                // có app KHÔNG ký cùng ở thư mục này (Ba Mẹ cũng đã thêm) ⇒ không siết theo người ký, app đó sẽ bị chặn oan
                var nhan = g.Ten.Where(t => !kq.Any(x => x.Ten == t && x.Kq is (KetQuaTen.Khac or KetQuaTen.KhongTin))).ToList();
                if (dung.Any(x => x.Kq == KetQuaTen.KhongKy)) { Ghi(nhan, g.ThuMuc); continue; }
                var b = biet[dung[0].Ten];
                h = new HoSoThuMuc { ThuMuc = g.ThuMuc, O = b.O, Product = b.Product, Ten = nhan };
            }
            // exe chính của mục Ba Mẹ đã thêm trước, để không bị trần ToiDaExe cắt mất
            var tep = g.Tep.Where(p => ky(p) is { } k && CungKy(k, h)).OrderByDescending(p => g.Ten.Contains(BoCaiDuyet.TenTep(p))).Take(ToiDaExe).ToList();
            // đã kết luận «app khác» ở lượt trước, nay vẫn vậy ⇒ giữ trong danh sách con xin riêng (chữ ký đang lỗi tạm thì chưa nói gì)
            if (tep.Count == 0 && h.Exe.Count == 0 && h.Bam.Count == 0 && coTep.Count > 0 && !coTep.Any(t => TepLoi(t, g.Tep))) xinRieng?.Add(g.ThuMuc);
            if (chuKyAppLocker != null && tep.Count > 0)
            {
                var al = chuKyAppLocker(tep);
                var exe = tep.Select(p => al.TryGetValue(p, out var e) ? e : null).Where(e => e != null && HopLe(e, h)).Select(e => e!).ToList();
                exe = Gop(exe);
                var docThieu = tep.Any(p => !al.ContainsKey(p));   // tệp ký hợp lệ mà không có dòng nào ⇒ lô PowerShell lỗi, thử lại
                thieu |= docThieu;
                // exe chính thiếu tên gốc trong chữ ký, hoặc chưa đọc được ⇒ không viết được luật theo người ký cho nó: app mới giữ luật cũ, không để app Ba Mẹ đã thêm bị chặn
                var chinh = tep.Where(p => g.Ten.Contains(BoCaiDuyet.TenTep(p))).ToList();
                bool CoLuatKy(string p) => al.TryGetValue(p, out var e) && HopLe(e, h);
                // #1506: exe cùng người ký mà chữ ký thiếu sản phẩm / tên gốc ⇒ ngoại lệ đúng tệp theo băm; băm và người ký lấy từ một bản chép, con đổi tệp giữa chừng không lọt
                var tepBam = bam == null ? new List<string>() : tep.Where(p => !CoLuatKy(p)).Take(ToiDaBam).ToList();
                var dsBam = new List<ExeBam>();
                var bamDuoc = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
                foreach (var p in tepBam)
                {
                    if (bam!(p) is not { } b || string.IsNullOrEmpty(b.Data) || b.Dai <= 0) { docThieu = thieu = true; continue; }
                    if (!CungKy((b.O, b.Product, null), h)) continue;
                    bamDuoc.Add(p);
                    dsBam.Add(new ExeBam { Data = b.Data, Dai = b.Dai, Ten = BoCaiDuyet.TenTep(p) });
                }
                if (c == null && chinh.Count > 0 && !chinh.Any(p => CoLuatKy(p) || bamDuoc.Contains(p)))
                {
                    if (docThieu || bam != null) { thieu = true; Treo(g.ThuMuc, g.Ten, coTep); } else Ghi(g.Ten, g.ThuMuc);   // bản chép khác người ký ⇒ tệp vừa đổi, xét lại
                    continue;
                }
                if (bam != null) h.Bam = (docThieu ? dsBam.Concat(h.Bam) : dsBam).DistinctBy(b => b.Data, StringComparer.OrdinalIgnoreCase).Take(ToiDaBam).ToList();
                if (exe.Count > 0) h.Exe = docThieu ? Gop(h.Exe.Concat(exe)) : exe;
                if (h.Exe.Count == 0 && h.Bam.Count == 0) { if (docThieu) Treo(g.ThuMuc, g.Ten, coTep); continue; }
            }
            ho[g.ThuMuc] = h;
        }
        foreach (var x in cap.Where(x => !conGhi[x.ThuMuc])) daXet?.Add(KhoaXet(x.Ten, x.ThuMuc));
        foreach (var t in tenDuyet.Where(t => chinhCua?.Invoke(t) == null && !cho.Contains(t) && !cho.Any(x => t.Equals(chinhCua?.Invoke(x), Oic)))) daXet?.Add(KhoaXet(t, ""));
        return ho.Values.OrderBy(h => h.ThuMuc, StringComparer.OrdinalIgnoreCase).ToList();
    }

    /// <summary>Một app («tên|thư mục cài») đã xét người ký.</summary>
    public static string KhoaXet(string ten, string thuMuc) => ten.Trim().ToLowerInvariant() + "|" + DanhSachApp.ChuanThuMuc(thuMuc).ToLowerInvariant();

    private const char DauDong = '!', DauCho = '?';
    /// <summary>Mục trong sổ: chỗ này từng chưa kết luận xong khi chưa có chỗ nào khác cùng tên.</summary>
    private static string KhoaCho(string ten, string thuMuc) => KhoaXet(ten, thuMuc).Insert(ten.Trim().Length + 1, DauCho.ToString());
    /// <summary>Mục trong sổ: app đã cho ở thư mục này còn đóng vì không tin được chữ ký.</summary>
    private static string KhoaDong(string ten, string thuMuc) => KhoaXet(ten, thuMuc).Insert(ten.Trim().Length + 1, DauDong.ToString());

    private static IEnumerable<(string Ten, string ThuMuc)> Cap(IEnumerable<string>? theoTen) =>
        (theoTen ?? Enumerable.Empty<string>()).Select(c => c.Split('|', 2)).Where(p => p.Length == 2).Select(p => (p[0], DanhSachApp.ChuanThuMuc(p[1])));

    private enum KetQuaTen { DungKy, KhongKy, ChuaRo, Khac, KhongTin }

    /// <summary>Người ký + sản phẩm đủ để nhận riêng app này (người ký nhiều app thì phải có tên sản phẩm).</summary>
    private static (string O, string Product)? KyRiengDuoc((string O, string Product, string? Goc)? k) =>
        k is { } x && CungKy(x, new HoSoThuMuc { O = x.O, Product = x.Product }) ? (x.O, x.Product) : null;

    /// <summary>#1506: thư mục (con ghi được) của app Ba Mẹ đã thêm mà chưa vào sổ và chưa có hồ sơ người ký ⇒ chưa mở cả thư mục (<see cref="ThuMucMo"/>).
    /// <paramref name="daXet"/> = null: vừa lên từ bản cũ, chưa có sổ ⇒ mọi app đang có coi như đã xét.</summary>
    public static List<string> ChuaXet(IEnumerable<string>? theoTen, IEnumerable<HoSoThuMuc>? hoSo, IReadOnlyCollection<string>? daXet, ISet<string> tenDuyet, string? winDir)
    {
        if (daXet == null) return new();
        var xong = daXet.ToHashSet(StringComparer.OrdinalIgnoreCase);
        var cap = Cap(theoTen).Where(x => tenDuyet.Contains(x.Ten) && x.ThuMuc.Length > 3).ToList();
        // thư mục đã có app khác xét xong (app không ký đang dùng) ⇒ đã mở sẵn, kể cả thư mục con; không đóng app đó giữa chừng
        var mo = cap.Where(x => xong.Contains(KhoaXet(x.Ten, x.ThuMuc))).Select(x => x.ThuMuc).Distinct(StringComparer.OrdinalIgnoreCase).ToList();
        return cap.Select(x => x.ThuMuc).Distinct(StringComparer.OrdinalIgnoreCase)
            .Where(d => !TrongDs(d + "\\", mo) && !PhuThuMuc(hoSo, d) && ExePhuAppLocker.NguoiDungGhiDuoc(d + @"\x.exe", winDir)).ToList();
    }

    /// <summary>«tên|thư mục» cho luật thư mục: bỏ thư mục còn đóng, kể cả qua tên khác cùng thư mục (bí danh, unins000.exe).</summary>
    public static IReadOnlyList<string>? ThuMucMo(IReadOnlyList<string>? theoTen, IReadOnlyCollection<string> dong) =>
        theoTen == null || dong.Count == 0 ? theoTen : theoTen.Where(c => !(c.Split('|', 2) is { Length: 2 } p && dong.Contains(DanhSachApp.ChuanThuMuc(p[1]), StringComparer.OrdinalIgnoreCase))).ToList();

    /// <summary>Tệp / thư mục nằm trong một thư mục của <paramref name="ds"/>.</summary>
    public static bool TrongDs(string duong, IEnumerable<string> ds) => ds.Any(d => DanhSachApp.Trong(duong.Replace('/', '\\'), d));

    /// <summary>Mọi luật thư mục của một nhịp tính từ CÙNG một danh sách <paramref name="theoTen"/>.</summary>
    public static ThuMucApp Chup(IReadOnlyList<string>? theoTen, IReadOnlyList<HoSoThuMuc>? hoSo, IReadOnlyCollection<string>? so, IReadOnlyCollection<string> xinRieng, ISet<string> tenDuyet, string? winDir)
    {
        var dong = ChuaXet(theoTen, hoSo, so, tenDuyet, winDir);
        return new(theoTen, hoSo, ThuMucMo(theoTen, dong), dong.Where(d => !xinRieng.Contains(d, StringComparer.OrdinalIgnoreCase)).ToList(), dong);
    }

    /// <summary>Tên app đã thêm có thư mục nằm trong <paramref name="thuMuc"/>.</summary>
    public static List<string> TenTrong(IEnumerable<string>? theoTen, IReadOnlyCollection<string> thuMuc, ISet<string> tenDuyet) =>
        Cap(theoTen).Where(x => tenDuyet.Contains(x.Ten) && thuMuc.Contains(x.ThuMuc, StringComparer.OrdinalIgnoreCase)).Select(x => x.Ten.ToLowerInvariant()).Distinct().ToList();

    /// <summary>Đánh dấu sổ có đủ dấu «đã duyệt» và chỗ cài chỉ quản trị ghi được; sổ của bản trước không có.</summary>
    public const string DauSo = "|";

    /// <summary>Sổ sau một lượt: kết quả lượt này + mọi cặp cũ của mục Ba Mẹ còn cho (thư mục tạm mất vẫn nhớ; đọc lỗi không đóng lại). Bỏ app ⇒ bỏ khỏi sổ, thêm lại thì xét lại.</summary>
    public static List<string> SoDaXet(IEnumerable<string>? cu, IEnumerable<string> luotNay, ISet<string> tenDuyet) =>
        (cu ?? Enumerable.Empty<string>()).Concat(luotNay).Where(x => x == DauSo || tenDuyet.Contains(x.Split('|', 2)[0])).Distinct(StringComparer.Ordinal).OrderBy(x => x, StringComparer.Ordinal).ToList();

    /// <summary>Lên từ bản cũ ⇒ app đang dùng coi như đã xét. <paramref name="cu"/> = null: chưa có sổ, mọi app Ba Mẹ đang cho. Có sổ bản trước: chỉ thêm phần bản đó chưa ghi
    /// (tên gộp đang mở, chỗ cài chỉ quản trị ghi được); thư mục bản đó còn đóng thì vẫn chờ xét.</summary>
    public static List<string> SoLucNangCap(IEnumerable<string>? theoTen, ISet<string> tenDuyet, IReadOnlyCollection<string>? cu = null, Func<string, string?>? chinhCua = null,
        IEnumerable<HoSoThuMuc>? hoSo = null, string? winDir = null)
    {
        if (cu != null && cu.Contains(DauSo)) return SoDaXet(cu, Array.Empty<string>(), tenDuyet);
        var cap = Cap(theoTen).Where(x => tenDuyet.Contains(x.Ten)).ToList();
        var goc = tenDuyet.Where(t => chinhCua?.Invoke(t) == null).ToHashSet(StringComparer.OrdinalIgnoreCase);
        var dong = ChuaXet(theoTen, hoSo, cu, goc, winDir);
        var cho = cap.Where(x => dong.Contains(x.ThuMuc, StringComparer.OrdinalIgnoreCase)).Select(x => x.Ten).ToHashSet(StringComparer.OrdinalIgnoreCase);
        return SoDaXet(cu, cap.Where(x => !dong.Contains(x.ThuMuc, StringComparer.OrdinalIgnoreCase)).Select(x => KhoaXet(x.Ten, x.ThuMuc))
            .Concat(goc.Where(t => !cho.Contains(t)).Select(t => KhoaXet(t, ""))).Append(DauSo), tenDuyet);
    }

    private static List<ExeKy> Gop(IEnumerable<ExeKy> ds) =>
        ds.GroupBy(e => e.Publisher + "|" + e.Product + "|" + e.Binary, StringComparer.OrdinalIgnoreCase).OrderBy(x => x.Key, StringComparer.OrdinalIgnoreCase).Select(x => x.First()).ToList();

    private static bool HopLe(ExeKy e, HoSoThuMuc h) =>
        !ExePhuAppLocker.SanPhamQuaRong(e.Product) && !string.IsNullOrWhiteSpace(e.Binary) && !e.Binary.Contains('*') && !e.Publisher.Contains('*') && ExePhuAppLocker.GiaTriO(e.Publisher) is { } o && CungKy((o, e.Product, e.Binary), h);

    /// <summary>true = exe của app đã thêm (cùng thư mục, cùng người ký); false = KHÔNG được nhận theo tên / thư mục (tệp lạ trong thư mục app, hoặc mang tên app mà
    /// khác người ký ở chỗ con ghi được); null = không thuộc app ký số nào, theo luật cũ.</summary>
    public static bool? Xet(string path, IEnumerable<HoSoThuMuc>? ds, ISet<string> allowed, string? winDir, Func<string, (string O, string Product, string? Goc)?> ky)
    {
        if (ds == null || string.IsNullOrWhiteSpace(path)) return null;
        var hl = ds.Where(h => h.Ten.Any(allowed.Contains)).ToList();
        if (hl.Count == 0) return null;
        var p = path.Replace('/', '\\');
        if (hl.Where(h => DanhSachApp.Trong(p, h.ThuMuc)).OrderByDescending(h => h.ThuMuc.Length).FirstOrDefault() is { } trong)
            return !p.Contains(@"\..\") && ky(path) is { } k && CungKy(k, trong);
        var ten = BoCaiDuyet.TenTep(p);
        var cungTen = hl.Where(h => h.Ten.Contains(ten, StringComparer.OrdinalIgnoreCase)).ToList();
        if (cungTen.Count == 0 || !ExePhuAppLocker.NguoiDungGhiDuoc(p, winDir)) return null;
        return ky(path) is { } k2 && cungTen.Any(h => CungKy(k2, h)) ? null : false;
    }

    /// <summary>Đóng-app dự phòng: cùng luật với AppLocker. false = không nhận theo tên / thư mục; null = theo luật thường.</summary>
    public static bool? XetDuong(string path, ThuMucApp a, ISet<string> allowed, string? winDir, Func<string, (string O, string Product, string? Goc)?> ky)
    {
        var p = path.Replace('/', '\\');
        var mo = Cap(a.Mo).Where(x => allowed.Contains(x.Ten) && DanhSachApp.Trong(p, x.ThuMuc) && !PhuThuMuc(a.HoSo, x.ThuMuc)).Select(x => x.ThuMuc.Length).DefaultIfEmpty(0).Max();
        var dong = a.Dong.Where(d => DanhSachApp.Trong(p, d)).Select(d => d.Length).DefaultIfEmpty(0).Max();
        // thư mục đang mở (app không ký dùng từ trước) ⇒ như AppLocker, dù chỗ khác có bản cùng tên theo người ký
        if (mo > 0 && dong <= mo && !p.Contains(@"\..\") && !(a.HoSo ?? Array.Empty<HoSoThuMuc>()).Any(h => DanhSachApp.Trong(p, h.ThuMuc))) return null;
        if (Xet(path, a.HoSo, allowed, winDir, ky) is { } r) return r;
        if (dong > mo) return false;
        // mang tên app đã thêm mà nằm ngoài mọi thư mục của app đã thêm (thư mục đã quét của app khác) ⇒ tên không đủ, trừ khi đúng người ký đã nhớ
        var ten = BoCaiDuyet.TenTep(p);
        if (mo > 0 || !allowed.Contains(ten) || ChanAppThat.TenChung.Contains(ten) || ProcessGuard.TenGoiStore(p) != null || !Cap(a.TheoTen).Any(x => x.Ten.Equals(ten, Oic))
            || !ExePhuAppLocker.NguoiDungGhiDuoc(p, winDir)) return null;
        return (a.HoSo ?? Array.Empty<HoSoThuMuc>()).Any(h => h.Ten.Contains(ten, StringComparer.OrdinalIgnoreCase)) ? null : false;
    }

    /// <summary>Tệp mang tên app đã thêm mà không được nhận là app đó ⇒ con xin riêng đúng tệp. Còn đang xét (thư mục chờ, tệp vừa kiểm lỗi) ⇒ chưa.</summary>
    /// <param name="quaHan">Tệp này kiểm lỗi đã quá lâu.</param>
    public static bool PhaiXinRieng(string path, ThuMucApp a, ISet<string> allowed, string? winDir, Func<string, (string O, string Product, string? Goc)?> ky, Func<string, TrangThaiKy> trangThai, Func<string, bool> quaHan)
    {
        if (TrongDs(path, a.Cho) || XetDuong(path, a, allowed, winDir, ky) != false) return false;
        return trangThai(path) != TrangThaiKy.Loi || TrongDs(path, a.Dong) || quaHan(path);
    }

    /// <summary>Thư mục đã theo người ký ⇒ không còn luật «thư mục\*» cho nó, kể cả qua tên khác cùng thư mục (unins000.exe).</summary>
    public static bool PhuThuMuc(IEnumerable<HoSoThuMuc>? ds, string thuMuc) =>
        ds != null && ds.Any(h => string.Equals(h.ThuMuc.TrimEnd('\\'), thuMuc.TrimEnd('\\'), Oic) || DanhSachApp.Trong(thuMuc, h.ThuMuc));

    /// <summary>Ngoại lệ AppLocker: đúng nhà phát hành + sản phẩm + tên gốc của từng exe, mọi phiên bản (app cập nhật vẫn chạy).</summary>
    public static IEnumerable<XElement> NgoaiLe(IEnumerable<HoSoThuMuc>? ds, ISet<string> allowed) =>
        (ds ?? Enumerable.Empty<HoSoThuMuc>()).Where(h => h.Ten.Any(allowed.Contains)).SelectMany(h => h.Exe.Where(e => HopLe(e, h)))
            .GroupBy(e => e.Publisher + "|" + e.Product + "|" + e.Binary, StringComparer.OrdinalIgnoreCase).Select(g => g.First())
            .Select(e => new XElement("FilePublisherCondition", new XAttribute("PublisherName", e.Publisher), new XAttribute("ProductName", e.Product), new XAttribute("BinaryName", e.Binary),
                new XElement("BinaryVersionRange", new XAttribute("LowSection", "*"), new XAttribute("HighSection", "*"))))
            .Concat(AppLockerXml.BoCaiNgoaiLe((ds ?? Enumerable.Empty<HoSoThuMuc>()).Where(h => h.Ten.Any(allowed.Contains)).SelectMany(h => h.Bam).Select(b => (b.Data, b.Dai, b.Ten)).ToList()));

    public static string VanTay(IEnumerable<HoSoThuMuc>? ds, ISet<string> allowed) =>
        string.Join(";", (ds ?? Enumerable.Empty<HoSoThuMuc>()).Select(h => h.ThuMuc)) + "#" + string.Join(";", NgoaiLe(ds, allowed).Select(x => x.ToString(SaveOptions.DisableFormatting)));

    /// <summary>Đọc kết quả PowerShell: mỗi dòng base64 của «đường dẫn⏎nhà phát hành⏎sản phẩm⏎tên gốc». Chỉ bắt buộc hai phần đầu; ngoại lệ của app
    /// đòi đủ (<see cref="HopLe"/>).</summary>
    public static Dictionary<string, ExeKy> DocChuKy(string? output)
    {
        var kq = new Dictionary<string, ExeKy>(StringComparer.OrdinalIgnoreCase);
        foreach (var dong in (output ?? "").Split('\n', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
        {
            string[] p;
            try { p = Encoding.UTF8.GetString(Convert.FromBase64String(dong)).Split('\n'); } catch (FormatException) { continue; }
            if (p.Length == 4 && p.Take(2).All(x => !string.IsNullOrWhiteSpace(x))) kq[p[0]] = new ExeKy { Publisher = p[1].Trim(), Product = p[2].Trim(), Binary = p[3].Trim() };
        }
        return kq;
    }
}
