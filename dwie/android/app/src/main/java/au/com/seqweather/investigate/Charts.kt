package au.com.seqweather.investigate

import android.graphics.Paint
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.drawscope.clipRect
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
            pts.lastOrNull { it != null }?.let { label(Names.of(line.optString("source")).take(24), r + 10, it.y + 8, c, 22f) }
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

/** Small drawn icons for the bottom navigation (no icon library dependency). */
@Composable
fun NavGlyph(kind: String, color: Color) {
    Canvas(Modifier.size(24.dp)) {
        val c = Offset(size.width / 2, size.height / 2); val r = size.minDimension / 2 - 3f; val st = Stroke(2.6f, cap = androidx.compose.ui.graphics.StrokeCap.Round)
        when (kind) {
            "overview" -> { drawCircle(color, r, c, style = st); drawCircle(color, 3.5f, c) }
            "investigate" -> { drawCircle(color, r * .62f, Offset(c.x - 3, c.y - 3), style = st); drawLine(color, Offset(c.x + r * .35f, c.y + r * .35f), Offset(c.x + r, c.y + r), 3f, cap = androidx.compose.ui.graphics.StrokeCap.Round) }
            "regional" -> { drawRect(color, Offset(3f, 5f), androidx.compose.ui.geometry.Size(size.width - 6, size.height - 10), style = st); drawLine(color, Offset(size.width / 3, 5f), Offset(size.width / 3, size.height - 5), 2f); drawLine(color, Offset(3f, c.y), Offset(size.width - 3, c.y), 2f) }
            "tropical" -> { drawArc(color, -150f, 235f, false, Offset(c.x - r, c.y - r), androidx.compose.ui.geometry.Size(2 * r, 2 * r), style = st); drawArc(color, 30f, 235f, false, Offset(c.x - r * .55f, c.y - r * .55f), androidx.compose.ui.geometry.Size(1.1f * r, 1.1f * r), style = st); drawCircle(color, 2.5f, c) }
            else -> { drawRect(color, Offset(5f, 3f), androidx.compose.ui.geometry.Size(size.width - 10, size.height - 6), style = st); for (k in 1..3) drawLine(color, Offset(9f, 3f + k * (size.height - 6) / 4.5f), Offset(size.width - 9, 3f + k * (size.height - 6) / 4.5f), 2f) }
        }
    }
}

/**
 * Regional map: offline Natural Earth coastline (public domain), 2° latitude/longitude graticule with labels,
 * readable names, and labels placed so they do not overlap each other or the markers.
 * Hollow cyan circle = modelled sampling place; hollow cyan diamond = modelled offshore pressure sample;
 * dashed pink square = SYNTHETIC observation fixture; filled green circle = genuine stored observation.
 */
@Composable
fun RegionalMap(layers: List<JSONObject>, land: List<List<DoubleArray>>, west: Double = 148.0, east: Double = 160.5, north: Double = -14.0, south: Double = -30.5, grid: Double = 2.0, labelOf: (JSONObject) -> String) {
    val w = west; val e = east; val n = north; val s = south
    val pts = layers.filter { val la = it.n("lat"); val lo = it.n("lon"); la != null && lo != null && la <= n && la >= s && lo >= w && lo <= e }
    fun deg(v: Double, pos: String, neg: String) = (if (grid < 1) String.format(java.util.Locale.US, "%.1f", abs(v)) else "${abs(v).roundToInt()}") + "°" + if (v < 0) neg else pos
    fun first(lo: Double) = ceil(lo / grid) * grid
    val k = cos(Math.toRadians((n + s) / 2))
    val SynPink = Color(0xFFFF8FB8); val Obs = Color(0xFF4EE3B6); val LandFill = Color(0xFF14283D); val Coast = Color(0xFF3C6A8E)
    Canvas(Modifier.fillMaxWidth().aspectRatio(((e - w) * k / (n - s)).toFloat() * 1.12f)) {
        val ml = 70f; val mb = 44f; val mt = 12f; val mr = 12f
        fun x(lon: Double) = (ml + (lon - w) / (e - w) * (size.width - ml - mr)).toFloat()
        fun y(lat: Double) = (mt + (n - lat) / (n - s) * (size.height - mt - mb)).toFloat()
        clipRect(ml, mt, size.width - mr, size.height - mb) {
            land.forEach { ring -> if (ring.size > 2) { val path = Path().apply { moveTo(x(ring[0][0]), y(ring[0][1])); ring.drop(1).forEach { lineTo(x(it[0]), y(it[1])) }; close() }
                drawPath(path, LandFill); drawPath(path, Coast, style = Stroke(2f)) } }
            var lat = first(s); while (lat <= n) { drawLine(Edge, Offset(ml, y(lat)), Offset(size.width - mr, y(lat)), pathEffect = PathEffect.dashPathEffect(floatArrayOf(3f, 9f))); lat += grid }
            var lon = first(w); while (lon <= e) { drawLine(Edge, Offset(x(lon), mt), Offset(x(lon), size.height - mb), pathEffect = PathEffect.dashPathEffect(floatArrayOf(3f, 9f))); lon += grid }
        }
        drawRect(Edge, Offset(ml, mt), androidx.compose.ui.geometry.Size(size.width - ml - mr, size.height - mt - mb), style = Stroke(1.5f))
        var la = first(s); while (la <= n) { label(deg(la, "N", "S"), ml - 8, y(la) + 8, size = 22f, align = Paint.Align.RIGHT); la += grid }
        var lo = first(w); while (lo <= e) { label(deg(lo, "E", "W"), x(lo), size.height - 12, size = 22f, align = Paint.Align.CENTER); lo += grid }
        val placed = mutableListOf<Rect>()
        val bounds = Rect(ml + 2, mt + 2, size.width - mr - 2, size.height - mb - 2)
        val marks = pts.map { p -> p to Offset(x(p.optDouble("lon")), y(p.optDouble("lat"))) }
        marks.forEach { (p, o) ->
            val synthetic = p.optString("source").contains("synthetic"); val observed = p.optString("evidence_type") == "observed"; val offshore = p.optString("id").startsWith("offshore")
            when {
                observed && synthetic -> drawRect(SynPink, Offset(o.x - 9, o.y - 9), androidx.compose.ui.geometry.Size(18f, 18f), style = Stroke(3f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(5f, 4f))))
                observed -> drawCircle(Obs, 9f, o)
                offshore -> drawPath(Path().apply { moveTo(o.x, o.y - 11); lineTo(o.x + 11, o.y); lineTo(o.x, o.y + 11); lineTo(o.x - 11, o.y); close() }, Cyan, style = Stroke(3f))
                else -> drawCircle(Cyan, 9f, o, style = Stroke(3f))
            }
            placed += Rect(o.x - 12, o.y - 12, o.x + 12, o.y + 12)
        }
        val paint = Paint().apply { textSize = 23f; isAntiAlias = true }
        marks.sortedBy { it.second.y }.forEach { (p, o) ->
            val text = labelOf(p); val tw = paint.measureText(text); val th = 26f
            val synthetic = p.optString("source").contains("synthetic")
            val cands = listOf(Offset(16f, -th / 2), Offset(-16f - tw, -th / 2), Offset(-tw / 2, -18f - th), Offset(-tw / 2, 18f), Offset(16f, -th - 8), Offset(16f, 10f), Offset(-16f - tw, 10f), Offset(-16f - tw, -th - 8),
                Offset(-tw / 2, 44f), Offset(-tw / 2, -44f - th), Offset(16f, 40f), Offset(-16f - tw, 40f))
            var chosen: Rect? = null
            for (c in cands) { val r = Rect(o.x + c.x, o.y + c.y, o.x + c.x + tw, o.y + c.y + th); if (r.left >= bounds.left && r.right <= bounds.right && r.top >= bounds.top && r.bottom <= bounds.bottom && placed.none { it.overlaps(r) }) { chosen = r; break } }
            val r = chosen ?: Rect(o.x + 16, o.y - th / 2, o.x + 16 + tw, o.y + th / 2)
            if (chosen != null && (abs(r.center.y - o.y) > 30 || (r.left > o.x + 20 && abs(r.center.y - o.y) > 14) || (r.right < o.x - 20 && abs(r.center.y - o.y) > 14))) drawLine(TextMuted.copy(alpha = .6f), o, Offset(r.center.x.coerceIn(r.left, r.right), if (r.center.y > o.y) r.top else r.bottom), 1.5f)
            drawRect(Ink.copy(alpha = .78f), Offset(r.left - 3, r.top), androidx.compose.ui.geometry.Size(r.width + 6, r.height))
            label(text, r.left, r.bottom - 6, if (synthetic) SynPink else TextMain, 23f)
            placed += r
        }
    }
}
