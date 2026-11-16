package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import java.util.Locale
import kotlin.math.max

data class Point(val hour: String, val value: Float)
data class ForecastSeries(
    val name: String,
    val color: Color,
    val values: List<Point>,
    val isEnsemble: Boolean = false
)

fun modelRows(json: org.json.JSONObject?): List<org.json.JSONObject> {
    val array = json?.optJSONArray("models") ?: return emptyList()
    return (0 until array.length()).mapNotNull { array.optJSONObject(it) }
}

fun getForecastSeries(json: org.json.JSONObject?, variable: String): List<ForecastSeries> {
    val colorMap = mapOf("ecmwf_ifs025" to Cyan, "ncep_gfs_seamless" to Amber, "dwd_icon_global" to Teal, "ukmo_global_deterministic_10km" to Blue)
    val labelMap = mapOf("ecmwf_ifs025" to "ECMWF", "ncep_gfs_seamless" to "GFS", "dwd_icon_global" to "ICON", "ukmo_global_deterministic_10km" to "UKMO")
    return modelRows(json).filter { it.optString("status") == "ok" }.mapNotNull { model ->
        val id = model.optString("model")
        val hours: JSONArray = model.optJSONArray("hourly") ?: return@mapNotNull null
        val values = (0 until hours.length()).mapNotNull { i ->
            val row = hours.optJSONObject(i) ?: return@mapNotNull null
            val h = row.optString("time_aest").substringAfter('T', "").take(5)
            val value = row.number(variable)?.toFloat() ?: return@mapNotNull null
            if (h.length != 5) return@mapNotNull null
            Point(h, value)
        }
        val fallback = model.optString("source_kind") == "ensemble_median_fallback"
        ForecastSeries(
            (labelMap[id] ?: id) + if (fallback) " · ENS" else "",
            colorMap[id] ?: Blue,
            values,
            isEnsemble = fallback
        )
    }.filter { it.values.isNotEmpty() }
}

@Composable
fun TimeSeriesChart(series: List<ForecastSeries>, unit: String, modifier: Modifier = Modifier) {
    // The API explicitly forecasts 11:00–20:00 AEST. Keep this axis fixed even when
    // some forecast hours are missing, rather than shifting or inventing data points.
    val timeline = (11..20).map { String.format(Locale.US, "%02d:00", it) }
    val shown = series.map { it.copy(values = it.values.filter { point -> point.hour in timeline }) }
        .filter { it.values.isNotEmpty() }
    if (shown.isEmpty()) {
        Notice("Forecast chart unavailable. Missing model values are never estimated.", warning = true)
        return
    }
    val all = shown.flatMap { it.values.map(Point::value) }
    val high = max(1f, (all.maxOrNull() ?: 1f) * 1.12f)
    val tickFormat = if (high < 10f) "%.1f" else "%.0f"
    Column(modifier, verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            shown.forEach { model ->
                Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                    Canvas(Modifier.size(8.dp)) { drawCircle(model.color) }
                    Text(model.name, fontSize = 10.sp, color = TextMuted, fontWeight = FontWeight.Medium)
                }
            }
        }
        if (shown.any { it.isEnsemble }) {
            Text("ENS = ensemble-median fallback · dashed line · not the deterministic model",
                fontSize = 10.sp, color = Amber, lineHeight = 14.sp)
        }
        Row(Modifier.fillMaxWidth()) {
            Column(
                Modifier.width(43.dp).height(184.dp),
                verticalArrangement = Arrangement.SpaceBetween
            ) {
                (4 downTo 0).forEach { index ->
                    Text(String.format(Locale.US, tickFormat, high * index / 4f),
                        fontSize = 10.sp, color = TextMuted, maxLines = 1)
                }
            }
            Canvas(Modifier.weight(1f).height(184.dp)) {
                val left = 4.dp.toPx()
                val right = size.width - 5.dp.toPx()
                val top = 8.dp.toPx()
                val bottom = size.height - 8.dp.toPx()
                val xFor: (Int) -> Float = { index ->
                    left + (index / (timeline.size - 1f)) * (right - left)
                }
                val yFor: (Float) -> Float = { value ->
                    bottom - value.coerceIn(0f, high) / high * (bottom - top)
                }
                for (index in 0..4) {
                    val y = bottom - (index / 4f) * (bottom - top)
                    drawLine(Edge.copy(alpha = .65f), Offset(left, y), Offset(right, y), 1.dp.toPx())
                }
                shown.forEach { model ->
                    val byHour = model.values.associateBy { it.hour }
                    val segments = mutableListOf<Path>()
                    var path: Path? = null
                    timeline.forEachIndexed { index, hour ->
                        val value = byHour[hour]?.value
                        if (value == null) {
                            // A missing hourly value must break the line, not be interpolated.
                            path = null
                        } else {
                            val x = xFor(index)
                            val y = yFor(value)
                            if (path == null) {
                                path = Path().also { it.moveTo(x, y); segments.add(it) }
                            } else {
                                path?.lineTo(x, y)
                            }
                            drawCircle(model.color, radius = 2.7.dp.toPx(), center = Offset(x, y))
                        }
                    }
                    val dash = if (model.isEnsemble)
                        PathEffect.dashPathEffect(floatArrayOf(9.dp.toPx(), 6.dp.toPx()))
                    else null
                    segments.forEach { segment ->
                        drawPath(segment, model.color,
                            style = Stroke(width = 2.6.dp.toPx(), cap = StrokeCap.Round, pathEffect = dash))
                    }
                }
            }
        }
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text("11:00", fontSize = 10.sp, color = TextMuted)
            Text("$unit · AEST", fontSize = 10.sp, color = TextMuted)
            Text("20:00", fontSize = 10.sp, color = TextMuted)
        }
    }
}
