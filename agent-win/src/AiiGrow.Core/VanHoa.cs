using System.Globalization;

namespace AiiGrow.Core;

/// <summary>#1475: khay và bộ cài (WinForms) phải TẮT InvariantGlobalization — đổi bàn phím sang tiếng Việt thì WinForms gọi CultureInfo.GetCultureInfo(1066), chế độ
/// đó ném CultureNotFoundException. Tắt rồi thì văn hoá mặc định thành của Windows (vi-VN: «1.234,5», ngày dd/MM) ⇒ ghim lại văn hoá bất biến để chữ số, ngày,
/// đọc số không đổi theo máy. Gọi ở dòng đầu Main, trước khi có luồng khác.</summary>
public static class VanHoa
{
    public static void GhimBatBien()
    {
        CultureInfo.DefaultThreadCurrentCulture = CultureInfo.DefaultThreadCurrentUICulture = CultureInfo.InvariantCulture;
        CultureInfo.CurrentCulture = CultureInfo.CurrentUICulture = CultureInfo.InvariantCulture;
    }
}
