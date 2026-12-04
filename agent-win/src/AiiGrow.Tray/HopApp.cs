using AiiGrow.Core;

namespace AiiGrow.Tray;

/// <summary>#963: hộp gắn với MỘT app / trang (hộp chặn, hộp «Xin thêm …», hộp kết quả lời xin của khay) — khay giữ mỗi app một hộp và đóng hộp
/// đã sai trạng thái (<see cref="HopMotApp"/>).</summary>
internal interface IHopApp
{
    /// <summary>App / trang của hộp (exe, mã gói, tên miền); null = hộp chưa gắn app (hộp chọn chưa gửi) hoặc không thuộc luật này.</summary>
    string? MucHop { get; }
    bool WebHop { get; }
    LoaiHopApp LoaiHop { get; }
    /// <summary>Lúc hộp gắn với app — hộp mới hơn thắng khi cùng app.</summary>
    DateTimeOffset LucGanMuc { get; }
}
