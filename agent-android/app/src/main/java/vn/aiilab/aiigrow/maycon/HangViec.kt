package vn.aiilab.aiigrow.maycon

import android.annotation.SuppressLint
import android.content.Context
import android.view.View
import android.view.ViewGroup
import android.widget.TextView
import vn.aiilab.aiigrow.maycon.logic.xepNutXuongDuoi

/**
 * #1420 Dòng một nhiệm vụ: `trai` (tên + dòng phụ) chiếm phần còn lại, `phai` (sao + nút) bên phải, canh giữa dọc; cao theo tên.
 * Cỡ chữ hệ thống lớn / máy hẹp làm cột tên quá hẹp ⇒ `phai` xuống hàng dưới (canh phải), tên dùng cả bề ngang.
 */
@SuppressLint("ViewConstructor")
class HangViec(c: Context, private val ten: TextView, private val trai: View, private val phai: View) : ViewGroup(c) {
    private var duoi = false
    private val khe = Diu.dp(c, 8)

    init { addView(trai); addView(phai) }

    override fun onMeasure(w: Int, h: Int) {
        val rong = MeasureSpec.getSize(w)
        val trong = maxOf(0, rong - paddingLeft - paddingRight)
        val tuDo = MeasureSpec.makeMeasureSpec(0, MeasureSpec.UNSPECIFIED)
        phai.measure(MeasureSpec.makeMeasureSpec(trong, MeasureSpec.AT_MOST), tuDo)
        val cot = maxOf(0, trong - phai.measuredWidth)
        trai.measure(MeasureSpec.makeMeasureSpec(cot, MeasureSpec.EXACTLY), tuDo)
        duoi = xepNutXuongDuoi(cot, ten.textSize, ten.lineCount)
        if (duoi) trai.measure(MeasureSpec.makeMeasureSpec(trong, MeasureSpec.EXACTLY), tuDo)
        val cao = if (duoi) trai.measuredHeight + khe + phai.measuredHeight else maxOf(trai.measuredHeight, phai.measuredHeight)
        setMeasuredDimension(rong, resolveSize(maxOf(cao + paddingTop + paddingBottom, suggestedMinimumHeight), h))
    }

    override fun onLayout(doi: Boolean, l: Int, t: Int, r: Int, b: Int) {
        val phaiX = r - l - paddingRight - phai.measuredWidth
        if (duoi) {
            trai.layout(paddingLeft, paddingTop, paddingLeft + trai.measuredWidth, paddingTop + trai.measuredHeight)
            val y = paddingTop + trai.measuredHeight + khe
            phai.layout(phaiX, y, phaiX + phai.measuredWidth, y + phai.measuredHeight)
        } else {
            val trong = b - t - paddingTop - paddingBottom
            val yT = paddingTop + (trong - trai.measuredHeight) / 2
            val yP = paddingTop + (trong - phai.measuredHeight) / 2
            trai.layout(paddingLeft, yT, paddingLeft + trai.measuredWidth, yT + trai.measuredHeight)
            phai.layout(phaiX, yP, phaiX + phai.measuredWidth, yP + phai.measuredHeight)
        }
    }
}
