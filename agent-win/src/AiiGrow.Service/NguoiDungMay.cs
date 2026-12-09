using System.Text.Json;
using AiiGrow.Core;

namespace AiiGrow.Service;

/// <summary>
/// 06/11 (L13 — docs/API.md mục «S3»): máy dùng chung — chọn tên + PIN, quên PIN, Ba Mẹ nhập mã, đổi bé / khoá lại.
/// Khay (phiên Con) gọi qua named pipe; dịch vụ gọi /api/device/* bằng token máy. Mất mạng ⇒ tự kiểm PIN (vân PIN) / mã Ba Mẹ (TOTP — #1095: chỉ đăng xuất)
/// tại máy; có mạng lại thì báo máy chủ trước lượt dong-bo (<see cref="TruocDongBoAsync"/>) và sửa lệch sau lượt đó (<see cref="SauDongBoAsync"/>).
/// Trạng thái + quyết định thuần ở <see cref="DangNhapView"/> (Core, có test).
/// </summary>
public sealed class NguoiDungMay
{
    private readonly AgentRuntime _rt;
    private readonly ILogger _log;

    public NguoiDungMay(AgentRuntime rt, ILogger log) { _rt = rt; _log = log; }

    private static PipeResponse Loi(string? ma, string cau, int? conLan = null, int? choGiay = null)
        => new() { Ok = false, Status = ma, Error = cau, Message = cau, ConLan = conLan, ChoGiay = choGiay };

    private static bool LaMatMang(Exception e) => e is ApiException a ? a.LaLoiDuongTruyen : e is HttpRequestException or TimeoutException or IOException;

    private ApiClient? Api()
    {
        var cfg = _rt.Config;
        return cfg is { Paired: true } ? new ApiClient(cfg.Server, cfg.Token) : null;
    }

    private string HoSoChoKhay(HoSoMay hs) => JsonSerializer.Serialize(hs.ChoKhay(), Json.Options);

    /// <summary>«Ai đang dùng máy?» — hỏi máy chủ (lưu lại cho lúc mất mạng); mất mạng ⇒ danh sách đã lưu.</summary>
    public async Task<PipeResponse> HoSoAsync(CancellationToken ct)
    {
        using var api = Api();
        if (api == null) return Loi("chua_ghep", "Máy chưa ghép với Ba Mẹ");
        try
        {
            var hs = await api.HoSoAsync(ct);
            LuuHoSo(hs);
            return new PipeResponse { Ok = true, Status = "ok", Data = HoSoChoKhay(hs) };
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            var cu = _rt.DangNhap().HoSo;
            if (cu != null) return new PipeResponse { Ok = true, Status = "cache", Data = HoSoChoKhay(cu) };
            _log.LogWarning("Chưa lấy được danh sách bé (ho-so): {m}", e.Message);
            return Loi(LaMatMang(e) ? "mat_mang" : "loi", ManChonTenView.ChuaCoDs);
        }
    }

    /// <summary>Lưu danh sách bé — chỉ ghi cấu hình (DPAPI) khi danh sách đổi; lúc hỏi giữ trong bộ nhớ.</summary>
    /// <param name="sauDongBo">Ngay sau lượt dong-bo thành công (phút đã đếm đã gửi) ⇒ gói luật mới thay gói cũ; ngoài lượt ⇒ chỉ thêm gói còn thiếu.</param>
    private void LuuHoSo(HoSoMay hs, bool sauDongBo = false)
    {
        var luc = DateTimeOffset.Now;
        _rt.HoSoHoiLuc = luc;
        var mayChuLuc = hs.OfflineLuc;
        _rt.LuuGoiLuat(hs, luc, sauDongBo);   // #337: luật theo từng bé (ho-so?offline=1) — tách khỏi danh sách bé trước khi so / lưu
        var moi = JsonSerializer.Serialize(hs, Json.Options);
        _rt.CapNhatDangNhap(d =>
        {
            if (d.HoSo != null && JsonSerializer.Serialize(d.HoSo, Json.Options) == moi) return false;
            d.HoSo = hs; d.HoSoLuc = luc; d.HoSoMayChuLuc = mayChuLuc;
            return true;
        });
    }

    /// <summary>Bé chạm tên + PIN. Có mạng ⇒ máy chủ kiểm (đếm sai 5 lần / 15 giây ở máy chủ); mất mạng ⇒ máy tự kiểm bằng vân PIN đã lưu.</summary>
    public async Task<PipeResponse> DangNhapBeAsync(string? conId, string? pin, CancellationToken ct)
    {
        var now = DateTimeOffset.Now;
        conId = (conId ?? "").Trim();
        pin = string.IsNullOrWhiteSpace(pin) ? null : pin.Trim();
        if (conId.Length == 0) return Loi("khong_thay", "Chọn tên của con nhé.");
        if (pin != null && !DangNhapView.PinHopLe(pin)) return Loi("pin_sai_dang", "PIN gồm đúng 4 chữ số.");
        var be = _rt.DangNhap().HoSo?.Con.FirstOrDefault(c => c.Id == conId);
        using var api = Api();
        if (api == null) return Loi("chua_ghep", "Máy chưa ghép với Ba Mẹ");
        if (!await _rt.KhoaDoiNguoi.WaitAsync(TimeSpan.FromSeconds(6), ct)) return Loi("ban", "Máy đang bận một chút — con thử lại nhé.");
        try
        {
            var kq = await api.DangNhapBeAsync(conId, pin, ct);
            // #1029: mốc đổi người = lúc máy chủ ĐÃ ghi bé (sau await), không phải lúc bắt đầu: lượt dong-bo gửi trong lúc chờ khoá / chờ máy chủ còn mang
            // «chưa ai» (bé trước vừa đăng xuất) — mốc cũ hơn lúc gửi lượt đó thì NhanTuMayChu áp «chưa ai» và đẩy bé vừa vào về màn chọn tên
            var vao = DateTimeOffset.Now;
            _rt.CapNhatDangNhap(d => { DangNhapView.VaoCon(d, conId, kq.Con?.Ten ?? be?.Ten, kq.Con?.Avatar ?? be?.Avatar, vao); return true; });
            _log.LogInformation("Bé {ten} vào máy (PIN {pin})", kq.Con?.Ten ?? be?.Ten, kq.CoPin ? "có" : "chưa đặt");
            _rt.RequestSyncSoon();   // Policy / quỹ / sao của bé này
            return new PipeResponse { Ok = true, Status = kq.CanDatPin ? "can_dat_pin" : "ok", Message = kq.CanDatPin ? ManChonTenView.ChuaDatPin : null };
        }
        catch (ApiException e) when (!e.LaLoiDuongTruyen && e.StatusCode is >= 400 and < 500)
        {
            return Loi(e.Code, e.Message, e.SoPhu("conLan"), e.SoPhu("choGiay"));
        }
        catch (Exception e) when (e is not OperationCanceledException && LaMatMang(e))
        {
            if (be == null) return Loi("mat_mang", "Chưa có mạng — máy chưa nhớ tên này. Nhờ Ba Mẹ mở máy nhé.");
            var biMat = _rt.Config?.MaOfflineBiMat;
            var kq = KetQuaPinOffline.KhongKiemDuoc;
            int conLan = 0, cho = 0;
            _rt.CapNhatDangNhap(d =>
            {
                kq = DangNhapView.ThuPinOffline(d, be, biMat, pin, now, out conLan, out cho);
                if (kq == KetQuaPinOffline.Dung)
                    DangNhapView.VaoCon(d, be.Id, be.Ten, be.Avatar, now, new DangNhapCho { ConId = be.Id, Pin = be.CoPin ? pin : null, Luc = now });
                return true;
            });
            _log.LogInformation("Mất mạng: thử PIN tại máy cho {ten} — {kq}", be.Ten, kq);
            return kq switch
            {
                KetQuaPinOffline.Dung => new PipeResponse { Ok = true, Status = "ok" },
                KetQuaPinOffline.Sai => Loi("pin_sai", ManChonTenView.ChuaDung(conLan), conLan),
                KetQuaPinOffline.TamKhoa => Loi("pin_tam_khoa", ManChonTenView.TieuTamKhoa, null, cho),
                _ when be.CoPin && string.IsNullOrEmpty(pin) => Loi("can_pin", ManChonTenView.PhuPin),
                _ => Loi("mat_mang", "Chưa có mạng — máy chưa nhớ PIN của con. Nhờ Ba Mẹ mở máy nhé."),
            };
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            return Loi("loi", e.Message);
        }
        finally { _rt.KhoaDoiNguoi.Release(); }
    }

    /// <summary>«Báo Ba Mẹ giúp con» (quên PIN).</summary>
    public async Task<PipeResponse> QuenPinAsync(string? conId, CancellationToken ct)
    {
        using var api = Api();
        if (api == null) return Loi("chua_ghep", "Máy chưa ghép với Ba Mẹ");
        try
        {
            var kq = await api.QuenPinAsync((conId ?? "").Trim(), ct);
            return new PipeResponse { Ok = true, Status = kq.LapLai ? "lap_lai" : "da_gui" };
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            return LaMatMang(e) ? Loi("mat_mang", "Chưa có mạng — con nhờ Ba Mẹ trực tiếp nhé.") : Loi((e as ApiException)?.Code, e.Message);
        }
    }

    /// <summary>#1095 «Ba Mẹ nhập mã» ⇒ chỉ «Đăng xuất»: kết thúc phiên Con, máy về màn chọn tên (không mở tạm, không «Ba Mẹ đang dùng máy»).
    /// Có mạng ⇒ máy chủ kiểm + dùng mã + đăng xuất trong một lời gọi (ba-me-dang-xuat; sai 5 lần ⇒ chờ, mỗi mã một lượt); mất mạng ⇒ máy tự kiểm
    /// (<see cref="AgentRuntime.TryMaDangXuatOffline"/>), báo máy chủ khi có mạng lại. Mã sai / đã dùng / đang chờ ⇒ giữ nguyên phiên Con.</summary>
    public async Task<PipeResponse> BaMeDangXuatAsync(string? ma, CancellationToken ct)
    {
        var now = DateTimeOffset.Now;
        var sach = new string((ma ?? "").Where(char.IsDigit).ToArray());
        if (sach.Length != MaOffline.SoChuSo) return Loi("ma_sai", "Mã có 6 số.");
        using var api = Api();
        if (api == null) return Loi("chua_ghep", "Máy chưa ghép với Ba Mẹ");
        if (!await _rt.KhoaDoiNguoi.WaitAsync(TimeSpan.FromSeconds(6), ct)) return Loi("ban", "Máy đang bận một chút — thử lại nhé.");
        try
        {
            await api.BaMeDangXuatAsync(sach, ct);
            var ra = DateTimeOffset.Now;   // #1029: mốc đổi người sau khi máy chủ ghi (như DangNhapBeAsync)
            // máy chủ đã đăng xuất ⇒ tại máy chỉ về màn chọn tên, không cần báo bù dang-xuat
            _rt.CapNhatDangNhap(d => { DangNhapView.Roi(d, ra, baoMayChu: false); return true; });
            _log.LogInformation("Ba Mẹ nhập mã: đăng xuất phiên Con — máy về màn chọn tên");
            _rt.RequestSyncSoon();
            return new PipeResponse { Ok = true, Status = "ok", Message = DangXuatBangMa.DaDangXuat };
        }
        catch (ApiException e) when (!e.LaLoiDuongTruyen && e.StatusCode is >= 400 and < 500)
        {
            return Loi(e.Code, e.Message, e.SoPhu("conLan"), e.SoPhu("choGiay"));
        }
        catch (Exception e) when (e is not OperationCanceledException && LaMatMang(e))
        {
            var (ok, cau) = _rt.TryMaDangXuatOffline(sach, now);
            _log.LogInformation("Mất mạng: Ba Mẹ nhập mã tại máy — {kq}", ok ? "đăng xuất" : cau);
            if (ok) _rt.RequestSyncSoon();
            // câu của máy (sai / mã đã dùng / đang chờ vì sai nhiều / máy chưa có bí mật) hiện nguyên văn; «sai» để khay vẽ trạng thái mã sai
            return ok ? new PipeResponse { Ok = true, Status = "ok", Message = cau }
                      : Loi(_rt.KetQuaMaCuoi == KetQuaMoOffline.Sai ? "sai" : "ma_offline", cau);
        }
        catch (Exception e) when (e is not OperationCanceledException)
        {
            return Loi("loi", e.Message);
        }
        finally { _rt.KhoaDoiNguoi.Release(); }
    }

    /// <summary>«Đổi người / Đăng xuất» / «Khoá lại»: máy về màn chọn tên NGAY; báo máy chủ ở lượt đồng bộ kế (≤5 giây) — lượt đó gửi nốt phút dùng của bé
    /// vừa ra trước khi máy chủ thả bé (<see cref="SauDongBoAsync"/>). Mất mạng ⇒ báo khi có mạng.</summary>
    /// <param name="lyDo">#1006: khay tự đăng xuất trên máy chung (khong_dung | khoa_man | ngu) — chỉ nhận khi bé đang dùng máy chung; gửi kèm dang-xuat.</param>
    /// <param name="conId">#1006: bé khay đã đếm (tự đăng xuất) — bé khác vừa vào ⇒ không đá ra.</param>
    public PipeResponse Roi(bool khoaLai, string? lyDo = null, string? conId = null)
    {
        var now = DateTimeOffset.Now;
        var truoc = _rt.NguoiDung(now);
        if (lyDo != null)
        {
            // tự đăng xuất chỉ cho bé trên máy chung (khay cũ / lệnh lạc không đá Ba Mẹ đang dùng hay bé máy riêng ra)
            if (khoaLai || !LyDoTuDangXuat.HopLe(lyDo)) return Loi("ly_do_sai", "Lý do không hợp lệ");
            if (!_rt.DangNhapApDung(now) || truoc != LoaiNguoiDung.Con || _rt.MayRieng || string.IsNullOrEmpty(_rt.DangNhap().ConId)
                || !string.IsNullOrEmpty(conId) && conId != _rt.DangNhap().ConId) return new PipeResponse { Ok = true, Status = "khong_ap" };
        }
        _rt.CapNhatDangNhap(d => { DangNhapView.Roi(d, now, baoMayChu: true, lyDo: khoaLai ? null : lyDo); return true; });
        _log.LogInformation("{ai} — máy về màn chọn tên", khoaLai ? "Ba Mẹ khoá lại" : lyDo != null ? "Máy chung tự đăng xuất (" + lyDo + ")" : truoc == LoaiNguoiDung.Con ? "Bé đăng xuất" : "Đăng xuất");
        _rt.RequestSyncSoon();
        return new PipeResponse { Ok = true, Status = "ok" };
    }

    /// <summary>Trước lượt dong-bo: bé đăng nhập lúc mất mạng ⇒ báo máy chủ (giờ, sao tính đúng bé). PIN Ba Mẹ vừa đổi (máy chủ từ chối) ⇒ bé ra màn chọn tên.</summary>
    public async Task TruocDongBoAsync(ApiClient api, CancellationToken ct)
    {
        if (_rt.DangNhap().ChoMang == null) return;
        // khoá đổi người: không chạy song song lượt bé khác vào qua màn khoá (bận ⇒ để lượt đồng bộ sau, không chặn vòng thực thi)
        if (!await _rt.KhoaDoiNguoi.WaitAsync(0, ct)) return;
        var d = _rt.DangNhap();
        var cho = d.ChoMang;
        try
        {
            if (cho == null || d.Loai != LoaiNguoiDung.Con || d.ConId != cho.ConId) return;
            await api.DangNhapBeAsync(cho.ConId, cho.Pin, ct);
            _rt.CapNhatDangNhap(x => { if (x.ChoMang?.ConId != cho.ConId) return false; x.ChoMang = null; return true; });
            _log.LogInformation("Có mạng: đã báo máy chủ bé {ten} đang dùng máy (vào lúc mất mạng)", d.TenCon);
        }
        catch (ApiException e) when (!e.LaLoiDuongTruyen && e.StatusCode is >= 400 and < 500 && !e.LaTokenSai)
        {
            _log.LogWarning("Có mạng: máy chủ không nhận lượt vào của {ten} lúc mất mạng ({m}) — về màn chọn tên", d.TenCon, e.Message);
            _rt.CapNhatDangNhap(x => { if (x.ChoMang?.ConId != cho!.ConId) return false; DangNhapView.Roi(x, DateTimeOffset.Now, baoMayChu: false); return true; });
        }
        catch (Exception e) when (e is not OperationCanceledException) { _log.LogDebug("Báo bé vào máy lỗi, để lần sau: {m}", e.Message); }
        finally { _rt.KhoaDoiNguoi.Release(); }
    }

    /// <summary>Sau lượt dong-bo thành công: áp «ai đang dùng» của máy chủ, báo đăng xuất còn treo, làm mới danh sách bé (vân PIN cho lúc mất mạng).</summary>
    public async Task SauDongBoAsync(ApiClient api, string raw, DateTimeOffset guiLuc, CancellationToken ct)
    {
        var now = DateTimeOffset.Now;
        var nd = NguoiDungMayChu.Doc(raw);
        var viec = ViecSauDongBo.KhongCo;
        var mayRieng = _rt.MayRieng;
        _rt.CapNhatDangNhap(d =>
        {
            var (doi, v) = DangNhapView.NhanTuMayChu(d, nd, guiLuc, mayRieng, now);
            viec = v;
            return doi;
        });
        if (viec == ViecSauDongBo.BaoRoi)
        {
            // giữ khoá đổi người suốt lượt báo: bé / Ba Mẹ vào trong lúc này chờ dang-xuat xong rồi mới tới máy chủ (không bị đá ra)
            // bận (bé đang vào qua màn khoá) ⇒ để lượt sau (CanBaoRoi / lệch vẫn còn), không chặn vòng thực thi
            if (!await _rt.KhoaDoiNguoi.WaitAsync(0, ct)) return;
            try
            {
                // vừa có bé / Ba Mẹ vào lúc lượt đồng bộ đang chạy ⇒ thôi báo
                if (!DangNhapView.CanBaoRoiSau(_rt.DangNhap(), DateTimeOffset.Now)) return;
                var lyDo = _rt.DangNhap().LyDoRoi;
                await api.RoiMayAsync(khoaLai: false, ct, lyDo);
                _rt.CapNhatDangNhap(d => { if (!d.CanBaoRoi && d.LyDoRoi == null) return false; d.CanBaoRoi = false; d.LyDoRoi = null; return true; });
                _log.LogInformation("Đã báo máy chủ: máy về màn chọn tên");
            }
            catch (Exception e) when (e is not OperationCanceledException) { _log.LogDebug("Báo đăng xuất lỗi, để lần sau: {m}", e.Message); }
            finally { _rt.KhoaDoiNguoi.Release(); }
        }
        // #339: Ba Mẹ đổi gán máy (thêm / bỏ bé, riêng ↔ chung) ⇒ dsCon lệch danh sách đang nhớ ⇒ tải lại ho-so NGAY (không chờ 30 phút);
        // bé đang dùng bị bỏ gán ⇒ về màn chọn tên ngay. «Chờ thay đổi» đánh thức lượt dong-bo này khi Ba Mẹ đổi ⇒ khoảng 5 giây.
        var dsCon = DangNhapView.DocDsCon(raw);
        var (taiLai, dayRa) = DangNhapView.SoDsCon(_rt.DangNhap(), dsCon, now);
        if (dayRa && _rt.CapNhatDangNhap(d =>
            {
                if (!DangNhapView.SoDsCon(d, dsCon, now).DayRa) return false;
                DangNhapView.Roi(d, now, baoMayChu: false);
                return true;
            }))
            _log.LogInformation("Bé không còn được gán máy này — máy về màn chọn tên");
        // không hỏi dồn khi máy chủ trả danh sách khác dsCon (vd lỗi tạm): ít nhất 10 giây giữa hai lần
        if (taiLai && _rt.HoSoHoiLuc is { } hl && now - hl < TimeSpan.FromSeconds(10)) taiLai = false;
        if (taiLai || dayRa || DangNhapView.CanHoiHoSo(_rt.DangNhap(), now, _rt.HoSoHoiLuc))
        {
            try { LuuHoSo(await api.HoSoAsync(ct), sauDongBo: true); }
            catch (Exception e) when (e is not OperationCanceledException) { _log.LogDebug("Làm mới danh sách bé lỗi: {m}", e.Message); }
        }
    }
}
