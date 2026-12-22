package vn.aiilab.aiigrow.maycon.logic

/** Cột tên hẹp hơn chừng này lần cỡ chữ (~8 ký tự một dòng) thì khó đọc. */
private const val COT_TEN_TOI_THIEU = 5f

/** #1420: sao + nút xuống dưới tên khi cột tên quá hẹp VÀ tên quá 2 dòng; tên 1–2 dòng luôn giữ một hàng như cũ. */
fun xepNutXuongDuoi(cotTenPx: Int, coChuPx: Float, soDong: Int): Boolean = soDong > 2 && cotTenPx < COT_TEN_TOI_THIEU * coChuPx
