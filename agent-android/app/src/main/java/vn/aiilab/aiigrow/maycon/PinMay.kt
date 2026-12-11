package vn.aiilab.aiigrow.maycon

import android.content.Context
import org.json.JSONObject
import vn.aiilab.aiigrow.maycon.logic.BeHoSo
import vn.aiilab.aiigrow.maycon.logic.Cong
import vn.aiilab.aiigrow.maycon.logic.DemPin
import vn.aiilab.aiigrow.maycon.logic.HoSoMay
import vn.aiilab.aiigrow.maycon.logic.KetQuaMoOffline
import vn.aiilab.aiigrow.maycon.logic.KetQuaPin
import vn.aiilab.aiigrow.maycon.logic.LoaiNguoiDung
import vn.aiilab.aiigrow.maycon.logic.NguoiDung
import vn.aiilab.aiigrow.maycon.logic.ViecCho
import vn.aiilab.aiigrow.maycon.logic.KetQuaGui
import vn.aiilab.aiigrow.maycon.logic.guiLanLuot
import vn.aiilab.aiigrow.maycon.logic.viecConHan
import vn.aiilab.aiigrow.maycon.logic.boViecCho
import vn.aiilab.aiigrow.maycon.logic.denTheoGioMay
import vn.aiilab.aiigrow.maycon.logic.viecConLai
import vn.aiilab.aiigrow.maycon.logic.viecSauRoi
import vn.aiilab.aiigrow.maycon.logic.cauPin
import vn.aiilab.aiigrow.maycon.logic.docHoSo
import vn.aiilab.aiigrow.maycon.logic.docLoiPin
import vn.aiilab.aiigrow.maycon.logic.docNguoiDung
import vn.aiilab.aiigrow.maycon.logic.thuPinOffline
import vn.aiilab.aiigrow.maycon.logic.xetCong
import vn.aiilab.aiigrow.maycon.logic.docDsCon
import vn.aiilab.aiigrow.maycon.logic.docGoiOffline
import vn.aiilab.aiigrow.maycon.logic.goiOfflineJson
import vn.aiilab.aiigrow.maycon.logic.tachGoiOffline
import vn.aiilab.aiigrow.maycon.logic.xetDsCon
import vn.aiilab.aiigrow.maycon.logic.CAU_VE_HET
import vn.aiilab.aiigrow.maycon.logic.PHUT_BA_ME_TOI_DA
import vn.aiilab.aiigrow.maycon.logic.VeBaMe
import vn.aiilab.aiigrow.maycon.logic.cauLoiMaBaMe
import vn.aiilab.aiigrow.maycon.logic.chiTietBaMeMoOffline
import vn.aiilab.aiigrow.maycon.logic.hanBaMe
import vn.aiilab.aiigrow.maycon.logic.giuBaMeCucBo
import vn.aiilab.aiigrow.maycon.logic.khoaLucMoSau
import java.io.IOException

/**
 * PIN theo bé trên máy Android (L13): chọn tên → PIN 4 số → `dang-nhap-be`; «Quên PIN», «Ba Mẹ nhập mã» (#1093: `ba-me-xac-thuc` ⇒ `ba-me-mo {ve}` / `ba-me-go-may`, hoặc tự kiểm mã offline),
 * «Đổi người / Đăng xuất» (`dang-xuat`), «Khoá lại» (`khoa-lai`). MẤT MẠNG: kiểm PIN bằng `vanPin` nhớ từ `ho-so`, tự đếm 5 lần / 15 giây,
 * việc tại máy gửi bù khi có mạng (ViecCho). Mọi hàm gọi mạng chạy trên luồng nền. Logic thuần: logic/PinBe.kt.
 */
object PinMay {
    private const val TAG = "AiiGrowPin"
    private val khoa = Any()
    /** #1093: máy vừa gỡ bằng mã Ba Mẹ (đặt dưới `khoa` cùng lúc xoá Kho — DichVuNhip.thucHienGo) ⇒ các lần ghi của nhịp / hồ sơ đang bay bỏ qua.
     *  Ghép lại (quen) ⇒ bỏ cờ. */
    @Volatile private var daGo = false

    /** Chạy `f` (xoá Kho khi gỡ máy) dưới khoá PinMay và đánh dấu đã gỡ — lần ghi nào của PinMay vào sau cũng thấy cờ. */
    fun goDuoiKhoa(f: () -> Unit) = synchronized(khoa) { daGo = true; f() }

    fun nguoiDung(k: Kho) = NguoiDung.doc(k.nguoiDung)
    /** Hồ sơ nhớ; hạn chờ suy từ `choGiay` tính theo LÚC NHẬN (k.lanHoSo), không theo lúc đọc lại. */
    fun hoSo(k: Kho): HoSoMay? = try { k.hoSo?.let { docHoSo(JSONObject(it), k.lanHoSo) } } catch (_: Exception) { null }

    /** Ảnh chụp cổng một lần đọc Kho (vòng nhịp / màn vẽ dùng chung, khỏi parse JSON nhiều lần). Mọi mốc theo GIỜ MÁY. */
    data class AnhCong(val nd: NguoiDung?, val hs: HoSoMay?, val cong: Cong, val baMeDen: Long, val tenDangDung: String?)

    fun anh(k: Kho, now: Long = System.currentTimeMillis()): AnhCong {
        val nd = nguoiDung(k); val hs = hoSo(k)
        val baMe = maxOf(k.baMeDen, if (nd?.loai == LoaiNguoiDung.BA_ME) nd.baMeDen ?: 0 else 0).takeIf { it > now } ?: 0
        val ten = nd?.takeIf { it.loai == LoaiNguoiDung.CON }?.let { it.tenCon ?: hs?.be(it.conId)?.ten }
        return AnhCong(nd, hs, xetCong(nd, hs, k.baMeDen, now), baMe, ten)
    }

    fun cong(k: Kho, now: Long = System.currentTimeMillis()): Cong = anh(k, now).cong
    /** Hạn «Ba Mẹ đang dùng» hiệu lực (giờ máy), 0 nếu không. */
    fun baMeDen(k: Kho, now: Long = System.currentTimeMillis()): Long = anh(k, now).baMeDen
    /** Tên bé đang dùng máy (chip «Bảo Anh ▾»). */
    fun tenDangDung(k: Kho): String? = anh(k).tenDangDung

    /** Đổi người dùng tại máy (ghi lạc quan; nhịp đang bay về sau đó không ghi đè — xem sauNhip). */
    private fun datNguoi(k: Kho, nd: NguoiDung, dangDung: String?) {
        k.nguoiDung = nd.json(); k.lanDoiNguoi = System.currentTimeMillis()
        // hồ sơ nhớ: bé đang dùng (máy riêng dựa vào đây để biết đã vào bằng PIN)
        k.hoSo?.let { s -> try { k.hoSo = JSONObject(s).apply { if (dangDung != null) put("dangDung", JSONObject().put("id", dangDung)) else put("dangDung", JSONObject.NULL) }.toString() } catch (_: Exception) {} }
    }

    // ------------------------------------------------------------------ đồng bộ với nhịp (luồng nhịp của DichVuNhip)

    /** Khoá GỬI riêng (không phải khoá Kho): chỉ luồng nền (nhịp, roiMay) giữ qua lời gọi mạng ⇒ việc chờ tới máy chủ tuần tự, «roi» luôn sau «vao». */
    private val khoaGui = Any()

    /** Gửi bù việc làm lúc mất mạng (bé vào bằng PIN kiểm offline / đăng xuất / khoá lại) — trước mỗi nhịp và ngay sau «rời máy».
     *  Khoá Kho chỉ giữ lúc đọc / ghi (luồng UI cũng lấy — giữ qua mạng 35 giây ⇒ ANR). Chỉ bỏ việc khi máy chủ từ chối nghiệp vụ (4xx);
     *  5xx / mạng ⇒ giữ, lần sau thử lại. Trong lúc gửi có việc mới ⇒ gửi tiếp việc mới (logic/PinBe.kt › guiLanLuot).
     *  Trả false nếu MẤT MẠNG (nhịp vòng này bỏ luôn, khỏi chờ thêm một lần hết hạn kết nối). Chỉ gọi trên luồng nền. */
    fun guiViecCho(k: Kho): Boolean = synchronized(khoaGui) {
        if (synchronized(khoa) { k.viecCho } == null) return@synchronized true
        var matMang = false
        val may = MayChu(k.mayChu, k.token)
        guiLanLuot(
            doc = {
                synchronized(khoa) {
                    // quá 24 giờ ⇒ bỏ (việc «vao» mang PIN thô — không giữ lâu); nhịp sau máy chủ quyết người dùng
                    ViecCho.doc(k.viecCho)?.let { v -> if (viecConHan(v, System.currentTimeMillis())) v else { k.viecCho = null; null } }
                }
            },
            gui = { v ->
                try {
                    when (v.loai) { "vao" -> v.conId?.let { may.dangNhapBe(it, v.pin) }; else -> may.dangXuat(v.lyDo) }
                    KetQuaGui.XONG
                } catch (e: MayChu.Loi) {
                    if (boViecCho(e.http)) { NhatKy.canh(TAG, "việc chờ ${v.loai} bị máy chủ từ chối: ${e.ma}"); KetQuaGui.BO } else KetQuaGui.GIU
                } catch (_: IOException) { matMang = true; KetQuaGui.GIU }
            },
            ghi = { v, kq ->
                synchronized(khoa) {
                    if (daGo) return@synchronized
                    val conLai = viecConLai(ViecCho.doc(k.viecCho), v)
                    k.viecCho = conLai?.json()
                    // PIN đã đổi / bé bị gỡ khỏi máy ⇒ về màn chọn tên (chỉ khi chưa có việc mới chen vào)
                    if (kq == KetQuaGui.BO && v.loai == "vao" && conLai == null) datNguoi(k, NguoiDung(LoaiNguoiDung.CHUA), null)
                }
            },
        )
        !matMang
    }

    /** Sau nhịp thành công: nhận `nguoiDung` (trừ khi tại máy vừa đổi người sau lúc nhịp bắt đầu, hoặc còn việc chưa gửi), lấy lại hồ sơ khi cần.
     *  Hạn Ba Mẹ của máy chủ đổi sang giờ máy. «Ba Mẹ dùng» mở tại máy lúc mất mạng (k.baMeDen): xem giuBaMeCucBo (#1093). */
    private fun khoaNgay(r: JSONObject) = try { vn.aiilab.aiigrow.maycon.logic.docPhanHoiNhip(r.toString()).chinhSach.khoaNgay } catch (_: Exception) { false }

    fun sauNhip(k: Kho, r: JSONObject, batDau: Long) {
        val nd = docNguoiDung(r)?.let { if (it.loai == LoaiNguoiDung.BA_ME) it.copy(baMeDen = denTheoGioMay(it.baMeDen, k.lechGioMs)) else it }
        synchronized(khoa) {
            if (daGo) return
            if (k.lanDoiNguoi < batDau && k.viecCho == null) {
                val cu = nguoiDung(k)
                k.nguoiDung = nd?.json()
                // #1093: phiên Ba Mẹ mở tại máy lúc mất mạng: máy chủ chỉ biết máy trống («chua» — đã nhận «roi» báo bù, không có vé để mở phiên
                //     Ba Mẹ) ⇒ giữ tới «Kết thúc phiên» / hết thời lượng Ba Mẹ chọn; máy chủ báo trạng thái khác (bé đang dùng, phiên Ba Mẹ của máy
                //     chủ) ⇒ máy chủ là nguồn đúng, bỏ phiên tại máy (logic/MaBaMe.kt › giuBaMeCucBo)
                val nowSau = System.currentTimeMillis()
                val kn = khoaNgay(r)
                if (k.baMeDen != 0L && !giuBaMeCucBo(k.baMeDen, nd, kn, k.baMeKhoaLucMo, nowSau)) {
                    NhatKy.tin(TAG, when {
                        k.baMeDen <= nowSau -> "hết thời lượng «Ba Mẹ dùng» mở tại máy"
                        kn && !k.baMeKhoaLucMo -> "Ba Mẹ vừa «Khoá ngay» — hết «Ba Mẹ dùng» mở tại máy"
                        else -> "có mạng lại — máy chủ báo trạng thái khác, hết «Ba Mẹ dùng» mở tại máy"
                    })
                    k.baMeDen = 0
                }
                k.baMeKhoaLucMo = k.baMeDen != 0L && khoaLucMoSau(k.baMeKhoaLucMo, kn)
                if (nd?.loai != LoaiNguoiDung.BA_ME && k.baMeDen == 0L) k.baMeVoHan = false
                if (nd?.loai != cu?.loai || nd?.conId != cu?.conId) k.lanHoSo = 0   // đổi người ⇒ lấy hồ sơ mới
            }
        }
        if (nd == null) return
        val now = System.currentTimeMillis()
        val canGap = cong(k, now) == Cong.CHON_TEN && now - k.lanHoSo > 60_000
        // #1008: máy chung có bé đang dùng ⇒ hồ sơ (có `tuDangXuat` Ba Mẹ chọn) mới mỗi 2 phút — Ba Mẹ đặt «Tắt» / đổi N tới máy nhanh
        val a = anh(k, now)
        val chuKy = if (a.cong == Cong.CON && vn.aiilab.aiigrow.maycon.logic.laMayChung(a.hs)) 2 * 60_000L else 10 * 60_000L
        if (canGap || now - k.lanHoSo > chuKy || k.hoSo == null) napHoSo(k)
    }

    fun napHoSo(k: Kho): Boolean = try {
        val truoc = k.lanDoiNguoi
        val r = MayChu(k.mayChu, k.token).hoSo()
        val now = System.currentTimeMillis()
        synchronized(khoa) {
            if (daGo) return false
            // #337: gói luật theo bé (máy chung) lưu riêng, bỏ khỏi hồ sơ nhớ (hồ sơ đọc mỗi vòng — giữ gọn)
            k.goiOffline = goiOfflineJson(tachGoiOffline(r, docGoiOffline(k.goiOffline)))
            // trong lúc tải, tại máy vừa đổi người (vào / rời / Ba Mẹ) hoặc còn việc chưa gửi ⇒ giữ «ai đang dùng» cục bộ, không lấy bản máy chủ cũ hơn
            if (k.lanDoiNguoi != truoc || k.viecCho != null) try {
                val cu = k.hoSo?.let { JSONObject(it) }
                r.put("dangDung", cu?.opt("dangDung") ?: JSONObject.NULL); r.put("baMeDung", cu?.opt("baMeDung") ?: JSONObject.NULL)
            } catch (_: Exception) {}
            k.hoSo = r.toString(); k.lanHoSo = now
            // bé đang bị chờ ở máy chủ ⇒ nhớ để mất mạng ngay sau đó vẫn chờ đúng
            var d = DemPin.doc(k.demPin)
            docHoSo(r, now).con.forEach { b -> b.khoaDen?.let { d = d.khoaTheoMayChu(b.id, it) } }
            k.demPin = d.json()
        }
        true
    } catch (e: Exception) { NhatKy.tin(TAG, "chưa lấy được hồ sơ: ${e.message}"); false }

    /**
     * #339: nhịp có `dsCon` (bé được gán máy). Lệch danh sách hồ sơ đang nhớ ⇒ tải lại ho-so NGAY (Ba Mẹ đổi gán ⇒ «chờ thay đổi» ép nhịp
     * ⇒ máy nhận trong ~5 giây, không chờ chu kỳ 10 phút); bé đang dùng không còn được gán ⇒ về màn chọn tên (như «Đăng xuất»).
     * Gọi sau sauNhip, trên luồng mạng của DichVuNhip (napHoSo gọi máy chủ).
     */
    fun sauDsCon(ctx: Context, k: Kho, r: JSONObject) {
        if (daGo) return
        val ds = docDsCon(r) ?: return
        val nd = nguoiDung(k)
        val conDung = nd?.takeIf { it.loai == LoaiNguoiDung.CON }?.conId
        val x = xetDsCon(ds, hoSo(k)?.con?.map { it.id }, conDung)
        if (x.taiLai && System.currentTimeMillis() - k.lanHoSo > 5_000) { NhatKy.tin(TAG, "Ba Mẹ đổi bé của máy — tải lại hồ sơ"); napHoSo(k) }
        if (x.dayRa) { NhatKy.tin(TAG, "bé đang dùng không còn được gán máy — về màn chọn tên"); roiMay(ctx, false) }
    }

    // ------------------------------------------------------------------ hành động trên màn (gọi trên luồng nền)

    sealed class KetQuaVao {
        object Vao : KetQuaVao()
        data class Loi(val kq: KetQuaPin?, val cau: String) : KetQuaVao()
    }

    /** Bé chạm tên (+ PIN). Có mạng ⇒ máy chủ kiểm; mất mạng ⇒ kiểm bằng vân PIN đã nhớ. */
    fun dangNhap(ctx: Context, be: BeHoSo, pin: String?): KetQuaVao {
        val k = Kho(ctx)
        if (k.cheDoThu) {
            datNguoi(k, NguoiDung(LoaiNguoiDung.CON, be.id, be.ten, be.coPin), be.id)
            HoiNhiemVuMay.coSuKien(ctx, vn.aiilab.aiigrow.maycon.logic.SuKienHoi.DANG_NHAP, be.id)   // #1136
            DichVuNhip.apNgay(ctx); return KetQuaVao.Vao
        }
        try {
            // dưới khoá GỬI: việc chờ («roi» của bé trước) tới máy chủ TRƯỚC dang-nhap-be, không bao giờ sau
            synchronized(khoaGui) {
                guiViecCho(k)
                MayChu(k.mayChu, k.token).dangNhapBe(be.id, if (be.coPin) pin else null)
                synchronized(khoa) {
                    k.viecCho = null; k.baMeDen = 0; k.baMeVoHan = false
                    k.demPin = DemPin.doc(k.demPin).xoa(be.id).json()   // máy chủ nhận PIN ⇒ xoá hẳn khoá cục bộ của bé
                    datNguoi(k, NguoiDung(LoaiNguoiDung.CON, be.id, be.ten, be.coPin), be.id)
                }
            }
            NhatKy.tin(TAG, "bé vào máy (máy chủ kiểm)")
            HoiNhiemVuMay.coSuKien(ctx, vn.aiilab.aiigrow.maycon.logic.SuKienHoi.DANG_NHAP, be.id)   // #1136
            DichVuNhip.apNgay(ctx); DichVuNhip.lamMoi(ctx)   // mở cổng ngay theo Kho, nhịp chạy sau
            return KetQuaVao.Vao
        } catch (e: MayChu.Loi) {
            if (e.http < 500) {   // 5xx / 502 (máy chủ hỏng) ⇒ như mất mạng: kiểm tại máy
                val kq = docLoiPin(e.ma, e.than, hoSo(k)?.pinSaiToiDa ?: 5)
                if (kq is KetQuaPin.TamKhoa) synchronized(khoa) {
                    k.demPin = DemPin.doc(k.demPin).khoaTheoMayChu(be.id, System.currentTimeMillis() + kq.choGiay * 1000L).json()
                }
                return KetQuaVao.Loi(kq, if (kq != null) cauPin(kq) else e.cau)
            }
        } catch (_: IOException) { /* mất mạng ⇒ kiểm tại máy */ }
        val now = System.currentTimeMillis()
        val hs = hoSo(k)
        val (kq, d) = synchronized(khoa) {
            thuPinOffline(DemPin.doc(k.demPin), k.maOfflineBiMat, hs?.be(be.id) ?: be, pin ?: "", now,
                hs?.pinSaiToiDa ?: 5, hs?.pinChoGiay ?: 15).also { k.demPin = it.second.json() }
        }
        if (kq != KetQuaPin.Dung) return KetQuaVao.Loi(kq, cauPin(kq))
        synchronized(khoa) {
            k.baMeDen = 0; k.baMeVoHan = false
            k.viecCho = ViecCho("vao", be.id, if (be.coPin) pin else null, now).json()   // có mạng lại ⇒ báo máy chủ bé đang dùng
            datNguoi(k, NguoiDung(LoaiNguoiDung.CON, be.id, be.ten, be.coPin), be.id)
        }
        NhatKy.tin(TAG, "bé vào máy lúc mất mạng (kiểm PIN tại máy), d=${d.khoaDen.size}")
        HoiNhiemVuMay.coSuKien(ctx, vn.aiilab.aiigrow.maycon.logic.SuKienHoi.DANG_NHAP, be.id)   // #1136
        DichVuNhip.apNgay(ctx)
        return KetQuaVao.Vao
    }

    /** «Đổi người / Đăng xuất» (bé) hoặc «Khoá lại» (Ba Mẹ): máy về màn chọn tên ngay, báo máy chủ (mất mạng ⇒ gửi bù).
     *  #1008 máy tự đăng xuất: `lyDo` (khong_dung / khoa_man) theo dang-xuat; `chiCon` = chỉ đăng xuất khi bé này vẫn đang dùng
     *  (bé đã tự đăng xuất / bé khác / Ba Mẹ vào giữa chừng ⇒ bỏ). */
    fun roiMay(ctx: Context, @Suppress("UNUSED_PARAMETER") baMe: Boolean, lyDo: String? = null, chiCon: String? = null) {
        val k = Kho(ctx)
        // chạy nền hết: ghi Kho + gửi máy chủ. Việc chờ thành «roi» (thay «vao» đang chờ) rồi gửi ngay; mất mạng / 5xx ⇒ nhịp sau gửi lại.
        // «Khoá lại» và «Đăng xuất» cùng một tác dụng ở máy chủ (pin-be.ts › roiMay) ⇒ đều gửi dang-xuat.
        Thread {
            if (chiCon != null && cong(k) != Cong.CON || chiCon != null && nguoiDung(k)?.conId != chiCon) {
                NhatKy.tin(TAG, "tự đăng xuất ($lyDo) bỏ — máy đã đổi người"); return@Thread
            }
            if (lyDo != null) NhatKy.tin(TAG, "máy dùng chung tự đăng xuất bé ($lyDo)")
            // 15/11 (#267): chốt phút bé đang dùng TRƯỚC khi máy về chọn tên ⇒ phút bé trước dừng tính, gửi dong-bo có `con` của bé đó
            try { DichVuNhip.chotPhut(ctx) } catch (e: Exception) { NhatKy.canh(TAG, "chốt phút bé trước lỗi", e) }
            synchronized(khoa) {
                if (daGo) return@Thread
                k.baMeDen = 0; k.baMeVoHan = false; datNguoi(k, NguoiDung(LoaiNguoiDung.CHUA), null)
                if (!k.cheDoThu) k.viecCho = viecSauRoi(ViecCho.doc(k.viecCho), System.currentTimeMillis(), lyDo).json()
            }
            // cửa sổ mở bằng mã offline (của bé trước) kết thúc — bé sau không hưởng (vượt giờ ngủ)
            MoMaOffline.dongCuaSo(ctx)
            DichVuNhip.apNgay(ctx)
            if (!k.cheDoThu) guiViecCho(k)
        }.start()
    }

    /** «Báo Ba Mẹ giúp con». */
    fun quenPin(ctx: Context, conId: String): String {
        val k = Kho(ctx)
        if (k.cheDoThu) return "Đã báo Ba Mẹ (chế độ thử)."
        return try {
            val r = MayChu(k.mayChu, k.token).quenPin(conId)
            if (r.optBoolean("lapLai")) "Ba Mẹ đã nhận báo rồi. Chờ Ba Mẹ đặt PIN mới nhé." else "Đã báo Ba Mẹ. Ba Mẹ đặt PIN mới là con vào được."
        } catch (e: MayChu.Loi) { e.cau } catch (_: IOException) { "Máy đang mất mạng — chưa báo được. Nhờ Ba Mẹ đọc mã mở máy nhé." }
    }

    // ------------------------------------------------------------------ #1091 / #1093 mã Ba Mẹ: xác thực ⇒ Ba Mẹ chọn

    /** Kết quả bước «Xác nhận mã»: `ve` ≠ null = mã đúng (sang bước chọn); ngược lại `loi` là câu báo, máy giữ nguyên. */
    data class KetQuaXacThuc(val ve: VeBaMe?, val loi: String?)

    /** «Xác nhận mã»: có mạng ⇒ `ba-me-xac-thuc` (vé máy chủ, máy chưa đổi gì); mất mạng / 5xx ⇒ tự kiểm mã offline (mọi biến thể 60/30/15,
     *  mỗi mã một lượt, sai 5 lần chờ) ⇒ vé tại máy. Mã sai / hết hạn / đã dùng ⇒ giữ nguyên phiên Con. */
    fun baMeXacThuc(ctx: Context, ma: String): KetQuaXacThuc {
        val k = Kho(ctx)
        val sach = ma.filter { it.isDigit() }
        if (sach.length != 6) return KetQuaXacThuc(null, "Mã gồm đúng 6 chữ số.")
        if (k.cheDoThu) return KetQuaXacThuc(VeBaMe.taiMay(System.currentTimeMillis()), null)
        try {
            val r = synchronized(khoaGui) { guiViecCho(k); MayChu(k.mayChu, k.token).baMeXacThuc(sach) }   // việc chờ tới trước
            val ve = r.optString("ve")
            if (ve.isNotBlank()) { NhatKy.tin(TAG, "mã Ba Mẹ đúng (máy chủ) — chờ Ba Mẹ chọn"); return KetQuaXacThuc(VeBaMe.mayChu(ve, r.optInt("hetGiay"), System.currentTimeMillis()), null) }
        } catch (e: MayChu.Loi) {
            if (e.http < 500) return KetQuaXacThuc(null, cauLoiMaBaMe(e.ma, e.than.optInt("conLan"), e.than.optInt("choGiay", 600)) ?: e.cau)
        } catch (_: IOException) { /* mất mạng ⇒ tự kiểm */ }
        val (kq, cau) = MoMaOffline.xacThucBaMe(ctx, sach)
        return if (kq == KetQuaMoOffline.DA_MO) KetQuaXacThuc(VeBaMe.taiMay(System.currentTimeMillis()), null) else KetQuaXacThuc(null, cau)
    }

    /** «Mở máy cho Ba Mẹ» (`phut` 1–720, null = «Đến khi kết thúc»): tạm dừng phiên Con, phiên Ba Mẹ không trừ giờ Con. null = đã mở.
     *  Vé máy chủ ⇒ `ba-me-mo {ve, phut}`; vé tại máy (hoặc mạng rớt sau khi máy chủ đã xác thực mã) ⇒ mở tại máy theo lựa chọn của Ba Mẹ,
     *  sự kiện `mo_ma_offline {baMe:1, phut | denKhiKetThuc}` + «roi» gửi bù khi có mạng. */
    fun baMeMoTheoVe(ctx: Context, ve: VeBaMe, phut: Int?): String? {
        val k = Kho(ctx)
        if (phut != null && phut !in 1..PHUT_BA_ME_TOI_DA) return "Thời lượng từ 1 đến $PHUT_BA_ME_TOI_DA phút."
        if (!ve.conHan(System.currentTimeMillis())) return CAU_VE_HET
        val v = ve.ve
        if (v != null && !k.cheDoThu) try {
            val r = synchronized(khoaGui) { guiViecCho(k); MayChu(k.mayChu, k.token).baMeMoTheoVe(v, phut) }
            val den = r.optJSONObject("baMeDung")?.optString("den")?.let { try { java.time.Instant.parse(it).toEpochMilli() } catch (_: Exception) { null } }
                ?: hanBaMe(System.currentTimeMillis() + k.lechGioMs, phut)
            synchronized(khoa) { k.viecCho = null; k.baMeDen = 0; k.baMeVoHan = phut == null; datNguoi(k, NguoiDung(LoaiNguoiDung.BA_ME, baMeDen = denTheoGioMay(den, k.lechGioMs)), null) }
            MoMaOffline.dongCuaSo(ctx)
            NhatKy.tin(TAG, "Ba Mẹ mở máy (máy chủ), ${phut ?: "đến khi kết thúc"}")
            DichVuNhip.apNgay(ctx); DichVuNhip.lamMoi(ctx)
            return null
        } catch (e: MayChu.Loi) {
            if (e.http < 500) return cauLoiMaBaMe(e.ma, e.than.optInt("conLan"), e.than.optInt("choGiay", 600)) ?: e.cau
        } catch (_: IOException) { /* mã đã được máy chủ xác thực ⇒ mở tại máy */ }
        val now = System.currentTimeMillis()
        val den = hanBaMe(now, phut)
        synchronized(khoa) {
            k.baMeDen = den; k.baMeVoHan = phut == null
            k.baMeKhoaLucMo = try { k.phanHoi?.let { vn.aiilab.aiigrow.maycon.logic.docPhanHoiNhip(it).chinhSach.khoaNgay } ?: false } catch (_: Exception) { false }
            datNguoi(k, NguoiDung(LoaiNguoiDung.CHUA), null)   // phiên Con dừng (máy chủ làm vậy khi Ba Mẹ mở)
            if (!k.cheDoThu) k.viecCho = ViecCho("roi", luc = now).json()
        }
        MoMaOffline.dongCuaSo(ctx)
        if (!k.cheDoThu) NhatKy.suKien(ctx, "mo_ma_offline", chiTietBaMeMoOffline(android.os.Build.MODEL ?: "Android", phut, den))
        NhatKy.tin(TAG, "Ba Mẹ mở máy tại máy (mất mạng), ${phut ?: "đến khi kết thúc"}")
        DichVuNhip.apNgay(ctx)
        return null
    }

    /** «Gỡ máy» (Ba Mẹ đã xác nhận trong hộp «Gỡ máy này khỏi AiiGrow?»). null = đã gỡ. Vé máy chủ ⇒ `ba-me-go-may {ve}` (máy chủ kết thúc
     *  phiên Con + gỡ ghép) rồi máy ngừng quản lý; vé tại máy / mạng rớt ⇒ ngừng quản lý ngay, giữ token cũ tới khi báo được `da-go`. */
    fun baMeGoMay(ctx: Context, ve: VeBaMe): String? {
        val k = Kho(ctx)
        if (!ve.conHan(System.currentTimeMillis())) return CAU_VE_HET
        if (k.cheDoThu) return "Chế độ thử: không gỡ máy."
        var baoBu = true
        val v = ve.ve
        if (v != null) try {
            synchronized(khoaGui) { guiViecCho(k); MayChu(k.mayChu, k.token).baMeGoMay(v) }
            baoBu = false
        } catch (e: MayChu.Loi) {
            if (e.http < 500) return cauLoiMaBaMe(e.ma, e.than.optInt("conLan"), e.than.optInt("choGiay", 600)) ?: e.cau
        } catch (_: IOException) { /* mã đã được máy chủ xác thực ⇒ gỡ tại máy, báo bù */ }
        try { DichVuNhip.chotPhut(ctx) } catch (e: Exception) { NhatKy.canh(TAG, "chốt phút trước khi gỡ lỗi", e) }
        DichVuNhip.goMayBangMaBaMe(ctx, baoBu, k)
        return null
    }

    /** Máy rời gia đình / ghép lại ⇒ quên hồ sơ, người dùng, bộ đếm. */
    fun quen(k: Kho) = synchronized(khoa) {
        daGo = false
        k.baMeKhoaLucMo = false
        k.hoSo = null; k.lanHoSo = 0; k.goiOffline = null; k.nguoiDung = null; k.baMeDen = 0; k.baMeVoHan = false; k.demPin = null; k.viecCho = null; k.lanDoiNguoi = 0; k.mocBe = null
    }
}
