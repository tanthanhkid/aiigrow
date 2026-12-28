package vn.aiilab.aiigrow.maycon

import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.provider.MediaStore
import androidx.core.content.FileProvider
import vn.aiilab.aiigrow.maycon.logic.HINH_TOI_DA
import vn.aiilab.aiigrow.maycon.logic.canThuNho
import vn.aiilab.aiigrow.maycon.logic.laHeic
import vn.aiilab.aiigrow.maycon.logic.mauThuNho
import java.io.File

/** #1467: camera, bộ chọn hình của hệ thống và tệp hình tạm cho màn con (ManTre). Chỉ dùng app có sẵn của máy, luôn chỉ đích danh (không hiện hộp chọn app). */
object HinhMay {
    private const val GIU_MS = 60 * 60_000L

    private fun thuMuc(ctx: Context) = File(ctx.cacheDir, "anh").apply { mkdirs() }
    fun tepMoi(ctx: Context): File = File.createTempFile("chup-", ".jpg", thuMuc(ctx))
    fun tep(ctx: Context, ten: String) = File(thuMuc(ctx), File(ten).name)
    fun uri(ctx: Context, tep: File): Uri = FileProvider.getUriForFile(ctx, "${ctx.packageName}.tep", tep)

    /** Bỏ hình tạm cũ hơn một giờ. */
    fun donCu(ctx: Context) {
        val moc = System.currentTimeMillis() - GIU_MS
        thuMuc(ctx).listFiles()?.forEach { if (it.lastModified() < moc) it.delete() }
    }

    /** Activity có sẵn của hệ thống xử lý `i`; `uuTien` = gói máy đang đặt mặc định thì lấy trước. */
    private fun cuaHeThong(ctx: Context, i: Intent, uuTien: (ActivityInfo) -> Boolean = { false }): ActivityInfo? {
        val pm = ctx.packageManager
        val co = PackageManager.MATCH_DEFAULT_ONLY or PackageManager.MATCH_SYSTEM_ONLY
        @Suppress("DEPRECATION")
        val ds = pm.queryIntentActivities(i, co).map { it.activityInfo }.filter { it.exported }
        @Suppress("DEPRECATION")
        val macDinh = pm.resolveActivity(i, PackageManager.MATCH_DEFAULT_ONLY)?.activityInfo?.packageName
        return ds.firstOrNull(uuTien) ?: ds.firstOrNull { it.packageName == macDinh } ?: ds.firstOrNull()
    }

    private fun dichDanh(i: Intent, a: ActivityInfo) = i.setClassName(a.packageName, a.name)

    /** Mở camera chụp một hình, ghi vào `noi`. null = máy không có camera của hệ thống. */
    fun yDinhChup(ctx: Context, noi: Uri): Intent? {
        val i = Intent(MediaStore.ACTION_IMAGE_CAPTURE)
        val a = cuaHeThong(ctx, i) ?: return null
        i.putExtra(MediaStore.EXTRA_OUTPUT, noi).addFlags(QUYEN)
        i.clipData = android.content.ClipData.newRawUri("", noi)
        ctx.grantUriPermission(a.packageName, noi, QUYEN)
        return dichDanh(i, a)
    }

    fun thuQuyen(ctx: Context, noi: Uri) { try { ctx.revokeUriPermission(noi, QUYEN) } catch (_: Exception) {} }

    /**
     * Mở nơi chọn hình. Android 13+ (và 11–12 đã cập nhật): Photo Picker — không cần quyền đọc thư viện, không có đường sang app khác.
     * Android cũ: trình chọn tệp của hệ thống (OPEN_DOCUMENT, chỉ hình) — không dùng GET_CONTENT vì nó liệt kê cả app Ảnh để mở vào.
     */
    fun yDinhThuVien(ctx: Context, nhieu: Boolean): Intent? {
        val anh = Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*")
        cuaHeThong(ctx, anh)?.let { a ->
            if (nhieu) anh.putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, HINH_TOI_DA)
            return dichDanh(anh, a)
        }
        val tep = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("image/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, nhieu)
        return cuaHeThong(ctx, tep) { it.packageName.endsWith(".documentsui") }?.let { dichDanh(tep, it) }
    }

    /** Camera của máy chưa được cấp quyền Camera (con / Ba Mẹ đã từ chối) — AiiGrow không tự xin vì không dùng camera trực tiếp. */
    fun cameraChuaCoQuyen(ctx: Context, goi: String): Boolean =
        ctx.packageManager.checkPermission(android.Manifest.permission.CAMERA, goi) != PackageManager.PERMISSION_GRANTED

    /** Hình HEIC / HEIF (WebView không mở được) ⇒ JPEG trong bộ nhớ tạm, đã xoay đúng chiều; JPEG rất lớn cũng thu nhỏ theo cách đó; hình khác
     *  giữ nguyên. Luồng nền. Android 8 không có ImageDecoder, hình hỏng ⇒ trả nguyên, trang báo «Hình này chưa mở được». */
    fun sangJpeg(ctx: Context, u: Uri): Uri {
        if (Build.VERSION.SDK_INT < 28) return u
        var ra: File? = null
        return try {
            val dau = ByteArray(12)
            var n = 0
            ctx.contentResolver.openInputStream(u)?.use { s -> while (n < dau.size) { val r = s.read(dau, n, dau.size - n); if (r < 0) break; n += r } }
            if (n < dau.size) return u
            if (!laHeic(dau)) {
                val co = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                ctx.contentResolver.openInputStream(u)?.use { BitmapFactory.decodeStream(it, null, co) }
                if (!canThuNho(co.outMimeType, co.outWidth, co.outHeight)) return u
            }
            val hinh = ImageDecoder.decodeBitmap(ImageDecoder.createSource(ctx.contentResolver, u)) { d, tin, _ ->
                d.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                d.setTargetSampleSize(mauThuNho(maxOf(tin.size.width, tin.size.height)))
            }
            val moi = tepMoi(ctx)
            ra = moi
            val duoc = moi.outputStream().use { hinh.compress(Bitmap.CompressFormat.JPEG, 92, it) }
            hinh.recycle()
            if (duoc) uri(ctx, moi) else { moi.delete(); u }
        } catch (e: Exception) { NhatKy.canh("AiiGrowHinh", "đổi / thu nhỏ hình lỗi", e); ra?.delete(); u
        } catch (_: OutOfMemoryError) { ra?.delete(); u }
    }

    private const val QUYEN = Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION
}
