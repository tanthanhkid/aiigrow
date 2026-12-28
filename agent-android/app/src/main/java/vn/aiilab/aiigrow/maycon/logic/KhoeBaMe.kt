package vn.aiilab.aiigrow.maycon.logic

import org.json.JSONObject

/** #1467 nút của một việc ở trang chủ — cùng luật với màn con (mobile/src/lib/khoe-ba-me.ts › nutKhoe). Chỉ KHOE và VAO_HOC bấm được. */
enum class NutKhoe(val chu: String, val bamDuoc: Boolean) {
    KHOE("Khoe Ba Mẹ", true), CHO("Chờ Ba Mẹ xem", false), XONG("Xong", false), VAO_HOC("Vào học", true)
}

/** `x` = một việc trong hoc-vien/tong-quan. `toiDaNgay` null / máy chủ cũ không gửi ⇒ coi như không đặt số lần (chạm vào dòng vẫn mở chi tiết để khoe tiếp). */
fun nutKhoe(x: JSONObject): NutKhoe {
    val dangCho = x.optInt("dangCho")
    return when (x.optString("trangThai")) {
        "can_bo_sung" -> NutKhoe.KHOE
        "cho_duyet" -> NutKhoe.CHO
        "du_hom_nay", "du_tuan", "da_xong" -> if (dangCho > 0) NutKhoe.CHO else NutKhoe.XONG
        else -> when {
            x.optString("trangThai") == "san_sang" && x.optInt("toiDaNgay") == 0 && x.optInt("homNay") > 0 && dangCho > 0 -> NutKhoe.CHO
            x.optString("bangChung") == "tu_dong" -> NutKhoe.VAO_HOC
            else -> NutKhoe.KHOE
        }
    }
}

/** Dòng nhỏ dưới tên việc: «Chưa làm · +10 sao», «Con đã gửi bài», «Ba Mẹ nhờ làm lại · +10 sao». */
fun dongPhuViec(x: JSONObject): String {
    val sao = "+${x.optInt("sao", x.optInt("diem"))} sao"
    return when (nutKhoe(x)) {
        NutKhoe.CHO -> "Con đã gửi bài"
        NutKhoe.XONG -> "Hôm nay xong rồi"
        else -> when (x.optString("trangThai")) { "can_bo_sung" -> "Ba Mẹ nhờ làm lại"; "dang_lam" -> "Đang làm"; else -> "Chưa làm" } + " · " + sao
    }
}
