package au.com.seqweather.investigate

import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.unit.dp
import org.json.JSONObject
import kotlin.math.*

// Drawing only: every value comes from the stored contracts; gaps are left as gaps.
private val SERIES = listOf(Color(0xFF5CE0E9), Color(0xFF4EE3B6), Color(0xFFFFC36A), Color(0xFFB9A7FF), Color(0xFF7EAFFF), Color(0xFFFF9EC7))
private fun DrawScope.label(t: String, x: Float, y: Float, c: Color = TextMuted, size: Float = 26f, align: Paint.Align = Paint.Align.LEFT) {
    drawContext.canvas.nativeCanvas.drawText(t, x, y, Paint().apply { color = c.toArgb(); textSize = size; isAntiAlias = true; textAlign = align })
}

/** One line per model across frozen versions (evolution series). Research models dashed. */
@Composable
fun VersionLineChart(lines: List<JSONObject>, xs: List<String>, yLabel: String) {
    val vals = lines.flatMap { l -> l.a("points").objs().mapNotNull { it.n("value") } }
    if (vals.isEmpty()) { Notice("No values to plot."); return }
    val lo = floor(vals.min() / 5) * 5; val hi = max(lo + 5, ceil(vals.max() / 5) * 5)
    Canvas(Modifier.fillMaxWidth().height(230.dp)) {
        val l = 80f; val r = size.width - 250f; val t = 30f; val b = size.height - 40f
        fun x(i: Int) = if (xs.size > 1) l + (r - l) * i / (xs.size - 1) else (l + r) / 2
        fun y(v: Double) = (t + (b - t) * (1 - (v - lo) / (hi - lo))).toFloat()
        for (k in 0..4) { val v = lo + (hi - lo) * k / 4; drawLine(Edge, Offset(l, y(v)), Offset(r, y(v)), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 8f))); label("${v.roundToInt()}", l - 10, y(v) + 8, align = Paint.Align.RIGHT) }
        xs.forEachIndexed { i, s -> label(s, x(i), size.height - 6, align = Paint.Align.CENTER) }
        label(yLabel, l, 22f)
        lines.forEachIndexed { k, line ->
            val c = SERIES[k % SERIES.size]; val research = line.optString("source").contains("weathernext")
            val pts = line.a("points").objs().mapIndexed { i, p -> p.n("value")?.let { Offset(x(i), y(it)) } }
            var path: Path? = null
            pts.forEach { p -> if (p == null) { path?.let { drawPath(it, c, style = Stroke(4f, pathEffect = if (research) PathEffect.dashPathEffect(floatArrayOf(12f, 8f)) else null)) }; path = null }
                else { if (path == null) path = Path().apply { moveTo(p.x, p.y) } else path!!.lineTo(p.x, p.y); drawCircle(c, 6f, p) } }
            path?.let { drawPath(it, c, style = Stroke(4f, pathEffect = if (research) PathEffect.dashPathEffect(floatArrayOf(12f, 8f)) else null)) }
            pts.lastOrNull { it != null }?.let { label(line.optString("source").replace("_", " ").take(24), r + 10, it.y + 8, c, 22f) }
        }
    }
}

/** Skew-T/log-P from stored levels; the masked below-ground band is shaded and labelled. */
@Composable
fun SkewT(profile: JSONObject) {
    val levels = profile.a("levels").objs(); val sfc = profile.n("surface_hpa")
    Canvas(Modifier.fillMaxWidth().aspectRatio(0.95f)) {
        val l = 70f; val bm = 40f; val top = 200.0; val bot = 1050.0
        fun y(p: Double) = (10 + (size.height - 10 - bm) * (ln(p / top) / ln(bot / top))).toFloat()
        fun x(t: Double, p: Double) = (l + 20 + (t + 40) * (size.width - l) / 110 + (size.height - bm - y(p)) * 0.85).toFloat()
        for (p in listOf(1000.0, 850.0, 700.0, 500.0, 300.0, 200.0)) { drawLine(Edge, Offset(l, y(p)), Offset(size.width, y(p))); label("${p.toInt()}", l - 8, y(p) + (if (p == 200.0) 22 else 8), align = Paint.Align.RIGHT) }
        if (sfc != null) { drawRect(Color.White.copy(alpha = .06f), Offset(l, y(sfc)), androidx.compose.ui.geometry.Size(size.width - l, y(bot) - y(sfc))); label("below ground (masked)", size.width - 8, y(sfc) + 30, align = Paint.Align.RIGHT) }
        for ((key, c) in listOf("t" to Color(0xFFFF9E7A), "td" to Color(0xFF4EE3B6))) {
            val pts = levels.mapNotNull { lv -> lv.n(key)?.let { Offset(x(it, lv.optDouble("p")), y(lv.optDouble("p"))) } }
            if (pts.size > 1) drawPath(Path().apply { moveTo(pts[0].x, pts[0].y); pts.drop(1).forEach { lineTo(it.x, it.y) } }, c, style = Stroke(5f))
        }
    }
}

/** Hodograph (km/h) from stored u/v points. */
@Composable
fun Hodograph(points: List<JSONObject>) {
    if (points.isEmpty()) { Notice("No wind profile."); return }
    val m = max(20.0, points.maxOf { hypot(it.optDouble("u"), it.optDouble("v")) })
    Canvas(Modifier.size(220.dp)) {
        val c = Offset(size.width / 2, size.height / 2); val k = (size.minDimension / 2 - 16) / m.toFloat()
        drawCircle(Edge, size.minDimension / 2 - 16, c, style = Stroke(2f))
        drawLine(Edge, Offset(0f, c.y), Offset(size.width, c.y)); drawLine(Edge, Offset(c.x, 0f), Offset(c.x, size.height))
        val pts = points.map { Offset(c.x + it.optDouble("u").toFloat() * k, c.y - it.optDouble("v").toFloat() * k) }
        drawPath(Path().apply { moveTo(pts[0].x, pts[0].y); pts.drop(1).forEach { lineTo(it.x, it.y) } }, Cyan, style = Stroke(5f))
        label("${m.roundToInt()} km/h ring", 8f, 26f)
    }
}

/** Schematic position plot (no basemap): hollow circles modelled, filled circles observed. */
@Composable
fun PositionPlot(layers: List<JSONObject>) {
    val pts = layers.filter { it.n("lat") != null && it.n("lon") != null }
    Canvas(Modifier.fillMaxWidth().aspectRatio(1.3f)) {
        val n = -14.0; val s = -30.0; val w = 148.0; val e = 160.0
        fun x(lon: Double) = (60 + (lon - w) / (e - w) * (size.width - 80)).toFloat()
        fun y(lat: Double) = (20 + (n - lat) / (n - s) * (size.height - 60)).toFloat()
        for (lat in listOf(-14.0, -18.0, -22.0, -26.0, -30.0)) { drawLine(Edge, Offset(60f, y(lat)), Offset(size.width - 20, y(lat)), pathEffect = PathEffect.dashPathEffect(floatArrayOf(4f, 8f))); label("${(-lat).toInt()}°S", 52f, y(lat) + 8, align = Paint.Align.RIGHT) }
        pts.forEach { p ->
            val o = Offset(x(p.optDouble("lon")), y(p.optDouble("lat"))); val observed = p.optString("evidence_type") == "observed"
            if (observed) drawCircle(Color(0xFF4EE3B6), 9f, o) else drawCircle(Cyan, 10f, o, style = Stroke(3f))
            label(p.optString("label"), o.x + 14, o.y + if (observed) 28 else -10, size = 22f)
        }
    }
}
