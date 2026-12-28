using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;

namespace AiiGrow.Core;

public sealed class AppLockerOptions
{
    /// <summary>SID tài khoản Windows của con (luật chỉ áp cho SID này).</summary>
    public string ChildSid { get; set; } = "";
    /// <summary>Nhiều tài khoản (cài một chạm: mọi tài khoản không phải quản trị). Có ⇒ dùng thay <see cref="ChildSid"/>.</summary>
    public IReadOnlyList<string>? ChildSids { get; set; }
    public IReadOnlyList<string> Sids => ChildSids is { Count: > 0 } ? ChildSids : new[] { ChildSid };
    /// <summary>Tên file .exe được phép (mode "hoc").</summary>
    public IEnumerable<string> AllowedApps { get; set; } = Array.Empty<string>();
    /// <summary>Cho phép cả %PROGRAMFILES%. Mặc định tắt: nếu bật thì mọi app cài ở Program Files đều chạy được.</summary>
    public bool AllowProgramFiles { get; set; }
    /// <summary>#727: «tên.exe|thư mục cài» đã quét (<see cref="DanhSachApp.TenThuMuc"/>). Có (đã quét) ⇒ app cho phép theo tên chỉ chạy từ thư mục cài đã quét của nó
    /// (luật «thư mục\*»), KHÔNG còn «*\tên.exe» ở mọi nơi (exe lạ đổi tên ở Desktop / AppData\Roaming). null = chưa quét ⇒ luật tên như cũ.</summary>
    public IReadOnlyList<string>? ThuMucCai { get; set; }
    /// <summary>Chặn thật «chặn theo lọc»: trình duyệt được chạy cho từng SID Con (tên trong <see cref="TrinhDuyetLoc.TatCa"/>) — chỉ khi luật web đang áp cho SID đó.</summary>
    public IReadOnlyDictionary<string, IReadOnlyList<string>>? TrinhDuyetTheoSid { get; set; }
    /// <summary>#777: băm AppLocker (Data «0x…64 hex», độ dài, tên tệp) của CHÍNH bộ cài AiiGrow đã cài trên máy — thêm vào ngoại lệ của luật «Chỉ app học»
    /// để bé / Ba Mẹ chạy lại bộ cài ở tài khoản của bé không bị chính luật chặn của AiiGrow giữ lại. Theo băm nên đổi tên / chỗ để tệp khác vẫn không lọt.</summary>
    public IReadOnlyList<(string Data, long Length, string SourceFile)>? BoCaiBam { get; set; }
    /// <summary>#1015: exe phụ AppLocker đã chặn khi app được phép chạy (<see cref="ExePhuAppLocker"/>) — ngoại lệ theo chữ ký số / băm cho mục đang hiệu lực.</summary>
    public IReadOnlyList<ExePhuMuc>? ExePhu { get; set; }
    /// <summary>Tập muc được phép THÔ (cả tên gói Store — app cha có thể là gói) để xét mục <see cref="ExePhu"/> nào hiệu lực. null ⇒ theo <see cref="AllowedApps"/>.</summary>
    public ISet<string>? ChoPhepExePhu { get; set; }
    /// <summary>#1406: đường dẫn đầy đủ của bộ gõ tiếng Việt tin cậy (<see cref="BoGoTinCay"/>) — ngoại lệ đúng tệp đó, không theo tên.</summary>
    public IReadOnlyList<string>? BoGo { get; set; }
    /// <summary>#1482: tệp .exe Ba Mẹ đã đồng ý — ngoại lệ đúng băm + (trong cửa sổ cài) tệp cùng người ký.</summary>
    public LuatBoCai? BoCaiDuyet { get; set; }
    /// <summary>#1483: app ký số cài ở chỗ con ghi được ⇒ ngoại lệ theo người ký thay cho «thư mục\*».</summary>
    public IReadOnlyList<HoSoThuMuc>? HoSoAppKy { get; set; }
}

/// <summary>Một app bị chặn (trò chơi): chặn theo tên đường dẫn, và nếu có băm thì chặn cả theo băm SHA256 (đổi tên/di chuyển vẫn chặn).</summary>
public sealed record BlockedApp(string Exe, string? Sha256Hex = null, long? SizeBytes = null);

/// <summary>Tuỳ chọn cho chính sách DANH SÁCH CHẶN: cho chạy mọi thứ (Windows, Program Files…), chỉ Deny riêng các trò chơi cho SID của con.</summary>
public sealed class AppLockerBlockOptions
{
    public string ChildSid { get; set; } = "";
    public IEnumerable<BlockedApp> BlockedApps { get; set; } = Array.Empty<BlockedApp>();
}

/// <summary>
/// Sinh/gộp/gỡ chính sách AppLocker. Mọi luật của AiiGrow có Name bắt đầu bằng <see cref="Prefix"/>
/// để gỡ sạch khi rời chế độ học mà không đụng luật của người khác.
/// Cách làm: luật Allow cho Everyone mọi đường dẫn (người dùng khác không bị ảnh hưởng) + luật Deny
/// riêng SID của con cho mọi đường dẫn, trừ ngoại lệ: thư mục Windows, thư mục AiiGrow và allowedApps.
/// </summary>
public static class AppLockerXml
{
    public const string Prefix = "AiiGrow: ";
    private static readonly string[] CollectionTypes = { "Appx", "Dll", "Exe", "Msi", "Script" };
    private static readonly Regex SidRegex = new(@"^S-1-\d+(-\d+)+$", RegexOptions.Compiled, TimeSpan.FromSeconds(1));
    private static readonly Regex ExeRegex = new(@"^[A-Za-z0-9][A-Za-z0-9 ._()+\-]{0,100}\.exe$", RegexOptions.Compiled | RegexOptions.IgnoreCase, TimeSpan.FromSeconds(1));

    /// <summary>Các đường dẫn hệ thống luôn được chạy cho con.</summary>
    public static readonly string[] SystemExceptions =
    {
        @"%WINDIR%\*",
        @"%PROGRAMFILES%\AiiGrow\*",
        @"%PROGRAMFILES%\Windows Defender\*",
        @"%PROGRAMFILES%\Common Files\*",
    };

    public static bool IsValidSid(string? sid) => !string.IsNullOrEmpty(sid) && SidRegex.IsMatch(sid);

    /// <summary>Chuẩn hoá tên exe (chữ thường); trả null nếu không an toàn (có dấu \ / " * ...).</summary>
    public static string? NormalizeExe(string? name)
    {
        if (string.IsNullOrWhiteSpace(name)) return null;
        var t = name.Trim();
        if (t.Contains("..")) return null;
        return ExeRegex.IsMatch(t) ? t.ToLowerInvariant() : null;
    }

    public static string Build(AppLockerOptions o) => Merge(null, o);

    private static readonly Regex HexRegex = new("^[0-9a-fA-F]{64}$", RegexOptions.Compiled, TimeSpan.FromSeconds(1));

    /// <summary>Băm SHA256 + độ dài của một file (dùng để sinh luật chặn theo băm cho dry-run / khi áp thật).</summary>
    public static (string Sha256Hex, long SizeBytes) HashOf(string path)
    {
        using var s = File.OpenRead(path);
        var hash = System.Security.Cryptography.SHA256.HashData(s);
        return (Convert.ToHexString(hash), s.Length);
    }

    /// <summary>
    /// Chính sách DANH SÁCH CHẶN (cho mode tự do có chặn trò chơi): cho mọi người chạy (Windows, Program Files… đều chạy),
    /// chỉ thêm luật Deny riêng SID của con cho từng trò chơi — theo đường dẫn <c>*\ten.exe</c> và, nếu có băm, cả theo băm SHA256.
    /// Gộp vào chính sách sẵn có, không đụng luật của người khác.
    /// </summary>
    public static string BuildBlockList(AppLockerBlockOptions o) => MergeBlockList(null, o);

    public static string MergeBlockList(string? existingXml, AppLockerBlockOptions o)
    {
        if (!IsValidSid(o.ChildSid)) throw new ArgumentException("SID không hợp lệ: " + o.ChildSid);
        var doc = Parse(existingXml);
        StripOurs(doc);
        var exe = Collection(doc, "Exe");
        foreach (var r in BlockListRules(o)) exe.Add(r);
        exe.SetAttributeValue("EnforcementMode", "Enabled");
        GiuShellChay(doc);
        return doc.ToString();
    }

    private static IEnumerable<XElement> BlockListRules(AppLockerBlockOptions o)
    {
        // Nền: cho mọi người dùng chạy mọi đường dẫn — Windows và Program Files vì thế đều chạy được.
        yield return Rule("Cho phép mọi người dùng (nền)", "S-1-1-0", "Allow", "*", null);
        // Luật cho phép TƯỜNG MINH Windows / Program Files cho tài khoản của con (rõ ý định; Deny bên dưới vẫn thắng cho từng trò chơi).
        yield return Rule("Cho phép Windows cho con", o.ChildSid, "Allow", @"%WINDIR%\*", null);
        yield return Rule("Cho phép Program Files cho con", o.ChildSid, "Allow", @"%PROGRAMFILES%\*", null);

        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var b in o.BlockedApps)
        {
            var n = NormalizeExe(b.Exe);
            if (n == null || !seen.Add(n)) continue;
            yield return Rule("Chặn trò chơi " + n + " (đường dẫn)", o.ChildSid, "Deny", @"*\" + n, null);
            if (!string.IsNullOrWhiteSpace(b.Sha256Hex) && HexRegex.IsMatch(b.Sha256Hex!) && b.SizeBytes is > 0)
                yield return HashRule("Chặn trò chơi " + n + " (băm)", o.ChildSid, n, b.Sha256Hex!, b.SizeBytes!.Value);
        }
    }

    private static XElement HashRule(string name, string sid, string sourceFile, string sha256Hex, long size)
    {
        var full = Prefix + name;
        return new XElement("FileHashRule",
            new XAttribute("Id", StableGuid(full + "|" + sid).ToString()),
            new XAttribute("Name", full),
            new XAttribute("Description", "Do AiiGrow tạo. Chặn theo băm nên đổi tên/di chuyển vẫn chặn."),
            new XAttribute("UserOrGroupSid", sid),
            new XAttribute("Action", "Deny"),
            new XElement("Conditions",
                new XElement("FileHashCondition",
                    new XElement("FileHash",
                        new XAttribute("Type", "SHA256"),
                        new XAttribute("Data", "0x" + sha256Hex.ToUpperInvariant()),
                        new XAttribute("SourceFileName", sourceFile),
                        new XAttribute("SourceFileLength", size)))));
    }

    /// <summary>25/10 — chặn app thật (ChanAppThat.cs): gộp luật Deny theo đường dẫn / thư mục / băm cho từng SID Con vào chính sách sẵn có.
    /// <paramref name="hoc"/> có ⇒ kèm chính sách «chỉ app học» (Deny * trừ ngoại lệ — Deny riêng app bị chặn vẫn thắng); null ⇒ nền
    /// «cho mọi người chạy mọi đường dẫn» (mode tu_do) + chỉ Deny app bị chặn. Gỡ sạch luật "AiiGrow: " cũ trước khi thêm (như Merge).</summary>
    public static string MergeChanApp(string? existingXml, IReadOnlyList<string> sids, IEnumerable<LuatChanApp> chan, AppLockerOptions? hoc)
    {
        foreach (var sid in sids)
            if (!IsValidSid(sid)) throw new ArgumentException("SID không hợp lệ: " + sid);
        var doc = Parse(existingXml);
        StripOurs(doc);
        var exe = Collection(doc, "Exe");
        if (hoc != null) foreach (var r in OurRules(new AppLockerOptions { ChildSids = sids, AllowedApps = hoc.AllowedApps, AllowProgramFiles = hoc.AllowProgramFiles, ThuMucCai = hoc.ThuMucCai, TrinhDuyetTheoSid = hoc.TrinhDuyetTheoSid, BoCaiBam = hoc.BoCaiBam, ExePhu = hoc.ExePhu, ChoPhepExePhu = hoc.ChoPhepExePhu, BoGo = hoc.BoGo, BoCaiDuyet = hoc.BoCaiDuyet, HoSoAppKy = hoc.HoSoAppKy })) exe.Add(r);
        else exe.Add(Rule("Cho phép mọi người dùng (nền)", "S-1-1-0", "Allow", "*", null));
        var ds = chan.ToList();
        foreach (var sid in sids)
            foreach (var l in ds)
            {
                if (l.Path != null) exe.Add(Rule("Chặn app " + l.Ten + " [" + l.Path + "]", sid, "Deny", l.Path, null));
                else if (l.HashData != null && l.HashLength is > 0)
                    exe.Add(HashRule("Chặn app " + l.Ten + " [" + l.HashData + "]", sid, l.SourceFile ?? "app.exe", l.HashData.StartsWith("0x") ? l.HashData[2..] : l.HashData, l.HashLength.Value));
            }
        exe.SetAttributeValue("EnforcementMode", "Enabled");
        GiuShellChay(doc);
        return doc.ToString();
    }

    public static string Merge(string? existingXml, AppLockerOptions o)
    {
        foreach (var sid in o.Sids)
            if (!IsValidSid(sid)) throw new ArgumentException("SID không hợp lệ: " + sid);
        var doc = Parse(existingXml);
        StripOurs(doc);
        var exe = Collection(doc, "Exe");
        foreach (var r in OurRules(o)) exe.Add(r);
        exe.SetAttributeValue("EnforcementMode", "Enabled");
        GiuShellChay(doc);
        return doc.ToString();
    }

    /// <summary>Tên luật Appx «cho mọi gói Store có chữ ký» — luật mặc định của Windows, AiiGrow thêm khi bật Exe.</summary>
    public const string TenLuatAppx = Prefix + "Cho phép mọi gói Store có chữ ký (Start, Search, Cài đặt…)";

    /// <summary>28/10 (Start menu đơ trên máy ThinkPad): bật Exe mà nhóm Appx RỖNG ⇒ Windows chặn MỌI gói Store với MỌI tài khoản — Start
    /// (StartMenuExperienceHost), Search (SearchHost), Action Center, Widgets, ô nhập (TextInputHost, gói MicrosoftWindows.Client.CBS) đều là gói ⇒
    /// bấm phím Windows không mở được gì. Nên mỗi lần bật Exe: nhóm Appx không có luật của người khác thì thêm luật mặc định của Windows «Everyone chạy
    /// mọi gói có chữ ký» + bật nhóm Appx. Quản trị đã có luật Appx riêng ⇒ không đụng (cả luật lẫn chế độ nhóm của họ).
    /// App Store bị chặn cho Con vẫn đóng bằng ProcessGuard / ChanAppThat. Gỡ (RemoveOurs) ⇒ nhóm Appx rỗng lại về NotConfigured.</summary>
    private static void GiuShellChay(XDocument doc)
    {
        var appx = Collection(doc, "Appx");
        // StripOurs chạy trước ⇒ luật còn lại là của quản trị. Có luật Allow ⇒ không đụng. Chỉ có Deny ⇒ vẫn thêm Allow (Deny vẫn thắng) nhưng giữ
        // nguyên chế độ nhóm của họ; nhóm chưa có luật ⇒ bật Enabled (gỡ thì RemoveOurs trả về NotConfigured). Chỉ đếm phần tử luật (…Rule):
        // Get-AppLockerPolicy còn trả <RuleCollectionExtensions> (review #170).
        if (Luat(appx).Any(e => (string?)e.Attribute("Action") == "Allow")) return;
        var rong = !Luat(appx).Any();
        appx.Add(new XElement("FilePublisherRule",
            new XAttribute("Id", StableGuid(TenLuatAppx + "|S-1-1-0").ToString()),
            new XAttribute("Name", TenLuatAppx),
            new XAttribute("Description", "Do AiiGrow tạo. Không có luật này thì Start, Search, Cài đặt của Windows không mở được."),
            new XAttribute("UserOrGroupSid", "S-1-1-0"),
            new XAttribute("Action", "Allow"),
            new XElement("Conditions",
                new XElement("FilePublisherCondition",
                    new XAttribute("PublisherName", "*"), new XAttribute("ProductName", "*"), new XAttribute("BinaryName", "*"),
                    new XElement("BinaryVersionRange", new XAttribute("LowSection", "0.0.0.0"), new XAttribute("HighSection", "*"))))));
        if (rong) appx.SetAttributeValue("EnforcementMode", "Enabled");
    }

    private static IEnumerable<XElement> Luat(XElement collection) => collection.Elements().Where(e => e.Name.LocalName.EndsWith("Rule", StringComparison.Ordinal));

    /// <summary>Exe bật (Enabled, có luật) mà nhóm Appx không có luật Allow ⇒ Windows chặn mọi gói: Start / Search / Action Center không mở được.</summary>
    public static bool ExeChanShell(string? xml)
    {
        if (string.IsNullOrWhiteSpace(xml)) return false;
        XDocument d;
        try { d = XDocument.Parse(xml); } catch { return false; }
        var cs = d.Root?.Elements("RuleCollection").ToList() ?? new();
        var exe = cs.FirstOrDefault(c => (string?)c.Attribute("Type") == "Exe");
        var appx = cs.FirstOrDefault(c => (string?)c.Attribute("Type") == "Appx");
        return exe != null && (string?)exe.Attribute("EnforcementMode") == "Enabled" && Luat(exe).Any()
            && (appx == null || !Luat(appx).Any(e => (string?)e.Attribute("Action") == "Allow"));
    }

    /// <summary>Máy có luật AiiGrow đang chặn shell (<see cref="ExeChanShell"/>) — bản 0.2.10 trở về trước để lại đúng trạng thái này (28/10).
    /// Chính sách Exe chỉ của quản trị (không có luật AiiGrow) không phải việc của AiiGrow (review #170).</summary>
    public static bool ThieuAppx(string? xml) => ExeChanShell(xml) && ContainsOurs(xml);

    /// <summary>Thêm luật Appx «Everyone chạy mọi gói có chữ ký» vào chính sách sẵn có (không đụng luật nào khác) — chữa máy đã bị <see cref="ThieuAppx"/>.</summary>
    public static string SuaAppx(string xml)
    {
        var doc = Parse(xml);
        GiuShellChay(doc);
        return doc.ToString();
    }

    /// <summary>#1016 (máy test 05/12: Event Log «áp lại AppLocker» mỗi lần dịch vụ khởi động, Widgets.exe sập lặp lại): hai chính sách GIỐNG NHAU về nghĩa —
    /// cùng các nhóm luật, cùng chế độ, cùng tập luật (thứ tự luật / thuộc tính, khoảng trắng, thuộc tính rỗng không tính; nhóm rỗng «NotConfigured» coi như
    /// không có). Giống ⇒ dịch vụ không ghi lại (Set-AppLockerPolicy làm AppID nạp lại chính sách, app dạng gói đang chạy như Widgets có thể sập).
    /// Không đọc được XML ⇒ false (vẫn ghi như cũ).</summary>
    public static bool CungChinhSach(string? a, string? b)
    {
        var ca = ChuanHoa(a);
        var cb = ChuanHoa(b);
        return ca != null && cb != null && ca == cb;
    }

    private static string? ChuanHoa(string? xml)
    {
        if (string.IsNullOrWhiteSpace(xml)) return null;
        XDocument d;
        try { d = XDocument.Parse(xml.TrimStart('\uFEFF').Trim()); } catch { return null; }
        if (d.Root is not { } root || root.Name.LocalName != "AppLockerPolicy") return null;
        var nhom = root.Elements()
            .Where(e => !(e.Name.LocalName == "RuleCollection" && !e.HasElements && ((string?)e.Attribute("EnforcementMode") ?? "NotConfigured") == "NotConfigured"))
            .Select(ChuanHoaPhanTu).OrderBy(x => x, StringComparer.Ordinal);
        return ChuanHoaDau(root) + "[" + string.Join("|", nhom.Select(Boc)) + "]";
    }

    /// <summary>Chuỗi có độ dài đứng trước — giá trị chứa «,», «|», «[»… (mô tả luật của quản trị, đường dẫn) không ghép trùng được.</summary>
    private static string Boc(string s) => s.Length + ":" + s;

    private static string ChuanHoaDau(XElement e) =>
        Boc(e.Name.LocalName) + "(" + string.Join(",", e.Attributes().Where(x => !x.IsNamespaceDeclaration && x.Value.Length > 0)
            .Select(x => Boc(x.Name.LocalName) + "=" + Boc(x.Value)).OrderBy(x => x, StringComparer.Ordinal)) + ")";

    private static string ChuanHoaPhanTu(XElement e)
    {
        var con = e.Elements().Select(ChuanHoaPhanTu).OrderBy(x => x, StringComparer.Ordinal).ToList();
        var chu = e.HasElements ? "" : e.Value.Trim();
        return ChuanHoaDau(e) + (chu.Length > 0 ? "'" + Boc(chu) : "") + (con.Count > 0 ? "[" + con.Count + ":" + string.Join("|", con.Select(Boc)) + "]" : "");
    }

    public static string RemoveOurs(string? existingXml)
    {
        var doc = Parse(existingXml);
        StripOurs(doc);
        foreach (var c in doc.Root!.Elements("RuleCollection"))
            if (!Luat(c).Any()) c.SetAttributeValue("EnforcementMode", "NotConfigured");
        return doc.ToString();
    }

    public enum BuocGo { ThuLai, Xong, CanGhi }

    /// <summary>Số lần đọc chính sách lỗi liên tiếp thì thôi coi «đã gỡ» (Windows Home không có AppLocker: đọc lỗi mãi, cũng không có luật nào).</summary>
    public const int DocLoiToiDa = 5;

    /// <summary>Gỡ luật AiiGrow: đọc chính sách LỖI ⇒ thử lại (không coi là đã gỡ — luật cũ có thể còn); đọc được mà không có luật AiiGrow ⇒ xong; có ⇒ ghi bản đã bỏ.</summary>
    public static BuocGo XetGo(bool docLoi, string? xml, int soLanDocLoi) =>
        docLoi ? (soLanDocLoi >= DocLoiToiDa ? BuocGo.Xong : BuocGo.ThuLai)
               : ContainsOurs(xml) ? BuocGo.CanGhi : BuocGo.Xong;

    public static bool ContainsOurs(string? xml)
    {
        if (string.IsNullOrWhiteSpace(xml)) return false;
        try
        {
            return XDocument.Parse(xml).Descendants()
                .Any(e => ((string?)e.Attribute("Name"))?.StartsWith(Prefix, StringComparison.Ordinal) == true);
        }
        catch { return false; }
    }

    /// <summary>Thư mục cài của app <paramref name="ten"/> (từ các mục «tên|thư mục» đã quét): chuẩn hoá, không ký tự đại diện / nháy / %.</summary>
    private static IEnumerable<string> ThuMucCuaApp(IEnumerable<string> cap, string ten) =>
        cap.Select(c => c.Split('|', 2)).Where(p => p.Length == 2 && p[0].Equals(ten, StringComparison.OrdinalIgnoreCase))
           .Select(p => DanhSachApp.ChuanThuMuc(p[1]))
           .Where(d => d.Length > 3 && DanhSachApp.LaDuongTuyetDoi(d) && d.IndexOfAny(new[] { '*', '?', '"', '<', '>', '|', '%' }) < 0)
           .Distinct(StringComparer.OrdinalIgnoreCase).OrderBy(d => d, StringComparer.OrdinalIgnoreCase);

    private static IEnumerable<XElement> OurRules(AppLockerOptions o)
    {
        yield return Rule("Cho phép mọi người dùng (nền)", "S-1-1-0", "Allow", "*", null);

        var exceptions = new List<string>(SystemExceptions);
        if (o.AllowProgramFiles) exceptions.Add(@"%PROGRAMFILES%\*");
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var a in o.AllowedApps)
        {
            var n = NormalizeExe(a);
            if (n == null || !seen.Add(n)) continue;
            if (o.ThuMucCai == null) { exceptions.Add(@"*\" + n); continue; }
            // #727: chỉ dùng wildcard CUỐI đường dẫn (AppLocker không đánh giá được «dir\*\tên.exe»): cả thư mục cài đã quét của app được phép
            // (đổi thư mục phiên bản vẫn chạy). Không có thư mục quét được cho tên này ⇒ không luật theo tên (Program Files thì AllowProgramFiles / thư mục cài ở trên).
            // #1483: app ký số cài ở chỗ con ghi được ⇒ không mở cả thư mục, theo người ký ở dưới
            foreach (var d in ThuMucCuaApp(o.ThuMucCai, n)) if (!Core.HoSoAppKy.PhuThuMuc(o.HoSoAppKy, d)) exceptions.Add(d + @"\*");
        }
        exceptions.AddRange((o.BoGo ?? Array.Empty<string>()).Where(d => DanhSachApp.LaDuongTuyetDoi(d) && d.IndexOfAny(new[] { '*', '?', '"', '<', '>', '|', '%' }) < 0));   // #1406
        var exePhu = ExePhuAppLocker.NgoaiLe(o.ExePhu, o.ChoPhepExePhu ?? TapChoPhep(o.AllowedApps)).ToList();
        var them = Core.HoSoAppKy.NgoaiLe(o.HoSoAppKy, TapChoPhep(o.AllowedApps)).Concat(BoCaiNgoaiLe(o.BoCaiDuyet?.Bam)).Concat(Core.BoCaiDuyet.NgoaiLeNguoiKy(o.BoCaiDuyet?.NguoiKy)).ToList();
        foreach (var sid in o.Sids)
        {
            var td = o.TrinhDuyetTheoSid != null && o.TrinhDuyetTheoSid.TryGetValue(sid, out var t) ? t : null;
            yield return Rule("Chỉ app học cho tài khoản của con", sid, "Deny", "*", exceptions, (td is { Count: > 0 } ? TrinhDuyetLoc.NgoaiLeAppLocker(td) : Enumerable.Empty<XElement>()).Concat(BoCaiNgoaiLe(o.BoCaiBam)).Concat(exePhu.Concat(them).Select(x => new XElement(x))));
        }
    }

    /// <summary>#1015: tập muc được phép để xét exe phụ: tên exe (chuẩn hoá) + muc thô (tên gói Store).</summary>
    public static HashSet<string> TapChoPhep(IEnumerable<string> apps)
    {
        var t = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var a in apps)
        {
            if (string.IsNullOrWhiteSpace(a)) continue;
            t.Add(a.Trim());
            if (NormalizeExe(a) is { } n) t.Add(n);
        }
        return t;
    }

    private static readonly Regex AppLockerBamRegex = new("^0x[0-9A-Fa-f]{64}$", RegexOptions.Compiled, TimeSpan.FromSeconds(1));

    /// <summary>#777: ngoại lệ băm cho bộ cài AiiGrow. Chỉ nhận băm đúng dạng (0x + 64 hex) và độ dài &gt; 0; trùng băm chỉ giữ một.</summary>
    internal static IEnumerable<XElement> BoCaiNgoaiLe(IReadOnlyList<(string Data, long Length, string SourceFile)>? ds)
    {
        if (ds == null) yield break;
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var (data, len, nguon) in ds)
        {
            if (!AppLockerBamRegex.IsMatch(data) || len <= 0 || !seen.Add(data)) continue;
            yield return new XElement("FileHashCondition",
                new XElement("FileHash",
                    new XAttribute("Type", "SHA256"),
                    new XAttribute("Data", "0x" + data[2..].ToUpperInvariant()),
                    new XAttribute("SourceFileName", string.IsNullOrWhiteSpace(nguon) ? Paths.SetupExeName : nguon),
                    new XAttribute("SourceFileLength", len)));
        }
    }

    private static XElement Rule(string name, string sid, string action, string path, IEnumerable<string>? exceptions, IEnumerable<XElement>? ngoaiLeThem = null)
    {
        var full = Prefix + name;
        var el = new XElement("FilePathRule",
            new XAttribute("Id", StableGuid(full + "|" + sid).ToString()),
            new XAttribute("Name", full),
            new XAttribute("Description", "Do AiiGrow tạo. Tự gỡ khi rời chế độ Chỉ app học."),
            new XAttribute("UserOrGroupSid", sid),
            new XAttribute("Action", action),
            new XElement("Conditions", new XElement("FilePathCondition", new XAttribute("Path", path))));
        var ex = (exceptions ?? Array.Empty<string>()).Select(e => new XElement("FilePathCondition", new XAttribute("Path", e))).Concat(ngoaiLeThem ?? Array.Empty<XElement>()).ToList();
        if (ex.Count > 0) el.Add(new XElement("Exceptions", ex));
        return el;
    }

    private static Guid StableGuid(string seed) => new(MD5.HashData(Encoding.UTF8.GetBytes(seed)));

    private static XDocument Parse(string? xml)
    {
        XDocument doc;
        if (string.IsNullOrWhiteSpace(xml))
            doc = new XDocument(new XElement("AppLockerPolicy", new XAttribute("Version", "1")));
        else
            doc = XDocument.Parse(xml);
        if (doc.Root == null || doc.Root.Name.LocalName != "AppLockerPolicy")
            throw new ArgumentException("Không phải XML AppLockerPolicy");
        foreach (var t in CollectionTypes)
            if (!doc.Root.Elements("RuleCollection").Any(c => (string?)c.Attribute("Type") == t))
                doc.Root.Add(new XElement("RuleCollection", new XAttribute("Type", t), new XAttribute("EnforcementMode", "NotConfigured")));
        var ordered = doc.Root.Elements("RuleCollection")
            .OrderBy(c => (string?)c.Attribute("Type") ?? "", StringComparer.Ordinal).ToList();
        doc.Root.Elements("RuleCollection").Remove();
        doc.Root.Add(ordered);
        return doc;
    }

    private static XElement Collection(XDocument doc, string type)
        => doc.Root!.Elements("RuleCollection").First(c => (string?)c.Attribute("Type") == type);

    private static void StripOurs(XDocument doc)
    {
        foreach (var c in doc.Root!.Elements("RuleCollection"))
            c.Elements().Where(e => ((string?)e.Attribute("Name"))?.StartsWith(Prefix, StringComparison.Ordinal) == true).Remove();
    }
}
