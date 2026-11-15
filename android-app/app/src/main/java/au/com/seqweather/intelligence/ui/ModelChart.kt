package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import kotlin.math.max

internal data class Point(val hour: String, val value: Float)
internal data class ForecastSeries(val name: String, val color: Color, val values: List<Point>)

fun modelRows(json: org.json.JSONObject?): List<org.json.JSONObject> {
    val array = json?.optJSONArray("models") ?: return emptyList()
    return (0 until array.length()).mapNotNull { array.optJSONObject(it) }
}

fun getForecastSeries(json: org.json.JSONObject?, variable: String): List<ForecastSeries> {
    val colorMap = mapOf("ecmwf_ifs025" to Cyan, "ncep_gfs_seamless" to Amber, "dwd_icon_global" to Teal)
    val labelMap = mapOf("ecmwf_ifs025" to "ECMWF", "ncep_gfs_seamless" to "GFS", "dwd_icon_global" to "ICON")
    return modelRows(json).filter { it.optString("status") == "ok" }.mapNotNull { model ->
        val id = model.optString("model")
        val hours: JSONArray = model.optJSONArray("hourly") ?: return@mapNotNull null
        val values = (0 until hours.length()).mapNotNull { i ->
            val row = hours.optJSONObject(i) ?: return@mapNotNull null
            val time = row.optString("time_aest")
            val h = time.substringAfter('T', "").take(5)
            val value = row.number(variable)?.toFloat() ?: return@mapNotNull null
            if (h.length < 5) return@mapNotNull null
            Point(h, value)
        }
        ForecastSeries(labelMap[id] ?: id, colorMap[id] ?: Blue, values)
    }.filter { it.values.isNotEmpty() }
}

@Composable
fun TimeSeriesChart(series: List<ForecastSeries>, unit: String, modifier: Modifier = Modifier) {
    if (series.isEmpty()) { Notice("Forecast chart unavailable. We won't estimate missing model values.", warning = true); return }
    val timeline = series.flatMap { it.values.map(Point::hour) }.distinct().sorted()
    val all = series.flatMap { it.values.map(Point::value) }
    val low = minOf(0f, all.minOrNull() ?: 0f)
    val high = max(1f, (all.maxOrNull() ?: 1f) * 1.15f)
    Column(modifier, verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(14.dp)) {
            series.forEach { m ->
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Canvas(Modifier.size(9.dp)) { drawCircle(m.color) }
                    Text(m.name, fontSize = 11.sp, color = TextMuted, fontWeight = FontWeight.Medium)
                }
            }
        }
        Canvas(Modifier.fillMaxWidth().height(182.dp)) {
            val left = 8.dp.toPx(); val right = size.width - 6.dp.toPx()
            val top = 8.dp.toPx(); val bottom = size.height - 8.dp.toPx()
            val xx: (String) -> Float = { hour -> left + ((timeline.indexOf(hour).coerceAtLeast(0).toFloat()) /
                max(1, timeline.size - 1)) * (right - left) }
            val yy: (Float) -> Float = { v -> bottom - (v - low) / (high - low) * (bottom - top) }
            for (i in 0..4) {
                val y = top + (bottom - top) * (i / 4f)
                drawLine(Edge.copy(alpha = .65f), Offset(left, y), Offset(right, y), 1.dp.toPx())
            }
            series.forEach { model ->
                val sorted = model.values.sortedBy { it.hour }
                if (sorted.isNotEmpty()) {
                    val path = Path().apply {
                        sorted.forEachIndexed { i, p ->
                            if (i == 0) moveTo(xx(p.hour), yy(p.value)) else lineTo(xx(p.hour), yy(p.value))
                        }
                    }
                    drawPath(path, model.color, style = Stroke(width = 2.6.dp.toPx(), cap = StrokeCap.Round))
                    sorted.forEach { p -> drawCircle(model.color, radius = 2.7.dp.toPx(), center = Offset(xx(p.hour), yy(p.value))) }
                }
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(timeline.firstOrNull() ?: "—", fontSize = 11.sp, color = TextMuted)
            Text("$unit · AEST", fontSize = 11.sp, color = TextMuted)
            Text(timeline.lastOrNull() ?: "—", fontSize = 11.sp, color = TextMuted)
        }
    }
}
