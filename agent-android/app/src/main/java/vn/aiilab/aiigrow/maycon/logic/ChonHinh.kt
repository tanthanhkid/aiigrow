package vn.aiilab.aiigrow.maycon.logic

// #1467 — lấy hình cho ô chọn tệp của màn con (ManTre.kt). Thuần để test.

/** Một bài gửi nhiều nhất 3 hình (mobile/src/lib/anh-bang-chung.ts › ANH_TOI_DA_LUOT). */
const val HINH_TOI_DA = 3

/**
 * Hình nhận được từ camera / bộ chọn. Chụp: tệp AiiGrow giao cho camera (`tepChup`, null = camera chưa ghi gì). Thư viện: `clip` trước rồi mới tới
 * `data` — nhiều máy trả cả hai khi chọn nhiều hình, `data` chỉ có một. Chỉ nhận content:// (file:// có thể trỏ vào tệp riêng của AiiGrow).
 */
fun gopHinhChon(tepChup: String?, clip: List<String?>, data: String?): List<String> =
    if (tepChup != null) listOf(tepChup)
    else (clip + data).filterNotNull().filter { it.startsWith("content://") }.distinct()

private val HIEU_HEIC = setOf("heic", "heix", "heim", "heis", "hevc", "hevx", "hevm", "hevs", "mif1", "msf1")

/** 12 byte đầu của tệp là HEIC / HEIF (WebView không mở được ⇒ đổi sang JPEG). Xét nội dung, không tin tên hay kiểu tệp khai báo. */
fun laHeic(dau: ByteArray): Boolean =
    dau.size >= 12 && String(dau, 4, 4, Charsets.ISO_8859_1) == "ftyp" && String(dau, 8, 4, Charsets.ISO_8859_1) in HIEU_HEIC

/** Trang con đang xem ⇒ đường mở lại sau khi hệ thống dựng lại màn (bỏ phiên cũ trên URL). Không phải màn con của đúng máy chủ ⇒ null. */
fun duongMoLai(url: String?, goc: String): String? {
    if (url == null || !cungMayChu(url, goc)) return null
    val u = try { java.net.URI(url) } catch (_: Exception) { return null }
    val duong = u.rawPath?.takeIf { it.startsWith("/tre/") } ?: return null
    val hoi = u.rawQuery?.split('&')?.filter { it.isNotEmpty() && it.substringBefore('=') != "phien" }.orEmpty()
    return duong + if (hoi.isEmpty()) "" else "?" + hoi.joinToString("&")
}

/** Đường (chỉ có trong WebView của AiiGrow Con) để trang đọc hình đang chờ. */
const val DUONG_HINH = "/tre/hinh-tu-may/"

/** «/tre/hinh-tu-may/2» ⇒ 2; đường khác ⇒ null. */
fun soHinhChoTu(duong: String?): Int? = duong?.takeIf { it.startsWith(DUONG_HINH) }?.removePrefix(DUONG_HINH)?.toIntOrNull()?.takeIf { it >= 0 }

/**
 * Màn bị hệ thống dựng lại trong lúc con chọn hình ⇒ ô chọn tệp cũ không còn: đưa hình vào đúng ô của trang mới (gui-hinh.tsx: `tre-anh` = chụp,
 * `tre-anh-thu-vien` = thư viện) rồi báo `change` như con vừa chọn. Trả "cho" khi trang chưa vẽ tới màn gửi hình, "xong" khi đã nhận.
 */
fun jsDuaHinh(chup: Boolean, so: Int): String {
    val id = if (chup) "tre-anh" else "tre-anh-thu-vien"
    val ds = (0 until so).joinToString(",") { "'$DUONG_HINH$it'" }
    return "(function(){var o=document.getElementById('$id');if(!o)return 'cho';" +
        "Promise.all([$ds].map(function(u){return fetch(u).then(function(r){if(!r.ok)throw 0;return r.blob()})})).then(function(bs){" +
        "var d=new DataTransfer();bs.forEach(function(b,i){d.items.add(new File([b],'hinh-'+i+'.jpg',{type:'image/jpeg'}))});" +
        "o.files=d.files;o.dispatchEvent(new Event('change'))}).catch(function(){});return 'xong'})()"
}
