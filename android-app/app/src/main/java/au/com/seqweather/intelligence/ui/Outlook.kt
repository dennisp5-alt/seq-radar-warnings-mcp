package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.ForecastRules
import java.time.LocalDate
import java.time.ZonedDateTime
import java.time.format.TextStyle
import java.util.Locale
import kotlin.math.roundToInt

// One day of the outlook: each model's values as given, nulls left out.
data class OutlookDay(
    val date: LocalDate,
    val max: List<Double>,
    val min: List<Double>,
    val rain: List<Double>,
    val gust: List<Double>
)
data class OutlookLine(val label: String, val temps: String, val rain: String, val gust: String, val wet: Boolean,
    val words: String? = null, val official: Boolean = false)

internal const val WET_MM = 1.0

internal fun median(values: List<Double>): Double? {
    if (values.isEmpty()) return null
    val s = values.sorted()
    return if (s.size % 2 == 1) s[s.size / 2] else (s[s.size / 2 - 1] + s[s.size / 2]) / 2
}

// Middle model for temperatures; the full spread for rain, since that is where models differ most.
fun summariseOutlookDay(day: OutlookDay, today: LocalDate): OutlookLine {
    val label = when (day.date) {
        today -> "Today"
        today.plusDays(1) -> "Tomorrow"
        else -> day.date.dayOfWeek.getDisplayName(TextStyle.SHORT, Locale.US) + " " + day.date.dayOfMonth
    }
    val low = median(day.min)?.roundToInt()
    val high = median(day.max)?.roundToInt()
    val temps = (low?.let { "$it°" } ?: "—") + " / " + (high?.let { "$it°" } ?: "—")
    val wetCount = day.rain.count { it >= WET_MM }
    val rain = when {
        day.rain.isEmpty() -> "Rain n/a"
        wetCount == 0 -> "Mostly dry"
        else -> {
            val lo = day.rain.minOrNull()!!.roundToInt()
            val hi = day.rain.maxOrNull()!!.roundToInt()
            (if (lo == hi) "$hi mm" else "$lo–$hi mm") + " · " + wetCount + " of " + day.rain.size
        }
    }
    val gust = median(day.gust)?.roundToInt()?.let { "$it km/h" } ?: "—"
    return OutlookLine(label, temps, rain, gust, wetCount > 0)
}

/**
 * BOM's own numbers where it gave them, the models' where it did not. Model temperatures are marked
 * with ~ so the two are never confused. Gusts always come from the models, as BOM gives none.
 */
fun mergeOutlookDay(bom: BomDay?, model: OutlookDay?, today: LocalDate): OutlookLine? {
    val date = bom?.date ?: model?.date ?: return null
    val fromModel = model?.let { summariseOutlookDay(it, today) }
    if (bom == null) return fromModel
    val label = fromModel?.label ?: summariseOutlookDay(OutlookDay(date, emptyList(), emptyList(), emptyList(), emptyList()), today).label
    val modelLow = model?.min?.let { median(it) }?.roundToInt()
    val modelHigh = model?.max?.let { median(it) }?.roundToInt()
    val low = bom.min?.let { "$it°" } ?: modelLow?.let { "~$it°" } ?: "—"
    val high = bom.max?.let { "$it°" } ?: modelHigh?.let { "~$it°" } ?: "—"
    val rain = rainWords(bom.chance, bom.rainMin, bom.rainMax)?.replace(" chance of rain", "") ?: fromModel?.rain ?: "Rain n/a"
    val wet = (bom.chance ?: 0) >= 50 || (bom.rainMax ?: 0.0) >= WET_MM
    return OutlookLine(label, "$low / $high", rain, fromModel?.gust ?: "—", wet, bom.precis, official = true)
}

private fun parseOutlook(feed: FeedData): List<OutlookDay> {
    val days = feed.payload?.optJSONArray("days") ?: return emptyList()
    fun org.json.JSONArray.values(key: String): List<Double> = (0 until length()).mapNotNull { i ->
        optJSONObject(i)?.takeIf { it.optString("status") == "ok" }
            ?.optDouble(key, Double.NaN)?.takeIf { it.isFinite() }
    }
    return (0 until days.length()).mapNotNull { i ->
        val day = days.optJSONObject(i) ?: return@mapNotNull null
        val date = runCatching { LocalDate.parse(day.optString("date_aest")) }.getOrNull() ?: return@mapNotNull null
        val models = day.optJSONArray("models") ?: return@mapNotNull null
        OutlookDay(date, models.values("max_c"), models.values("min_c"), models.values("rain_mm"), models.values("gust_kmh"))
    }
}

@Composable
fun OutlookCard(feed: FeedData, bomFeed: FeedData) {
    val today = ZonedDateTime.now(ForecastRules.ZONE).toLocalDate()
    // Saved data can start on an earlier day; days already gone are dropped, not shown.
    val models = parseOutlook(feed).filter { !it.date.isBefore(today) }
    val bom = parseBom(bomFeed).filter { !it.date.isBefore(today) }
    val dates = (bom.map { it.date } + models.map { it.date }).distinct().sorted().take(7)
    val lines = dates.mapNotNull { d -> mergeOutlookDay(bom.firstOrNull { it.date == d }, models.firstOrNull { it.date == d }, today) }
    val health = healthFor(bomFeed, feed, bom.size, models.size)
    WeatherCard {
        if (lines.isEmpty()) {
            Text("The 7-day outlook is unavailable.", fontSize = 16.sp, fontWeight = FontWeight.SemiBold, color = TextMain)
            Text("Neither BOM nor the models answered with current data. We won't guess; check the BOM forecast.", fontSize = 12.sp, color = TextMuted)
        } else {
            Row(Modifier.fillMaxWidth()) {
                Text("DAY", Modifier.weight(1.1f), fontSize = 10.sp, color = Cyan, letterSpacing = 1.sp)
                Text("MIN / MAX", Modifier.weight(1f), fontSize = 10.sp, color = Cyan, letterSpacing = 1.sp)
                Text("RAIN", Modifier.weight(1.3f), fontSize = 10.sp, color = Cyan, letterSpacing = 1.sp)
                Text("GUST", Modifier.weight(.8f), fontSize = 10.sp, color = Amber, letterSpacing = 1.sp)
            }
            lines.forEachIndexed { i, line ->
                if (i > 0) HorizontalDivider(color = Edge)
                Row(Modifier.fillMaxWidth().padding(vertical = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text(line.label, Modifier.weight(1.1f), fontSize = 13.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
                    Text(line.temps, Modifier.weight(1f), fontSize = 13.sp, color = TextMain)
                    Text(line.rain, Modifier.weight(1.3f), fontSize = 12.sp, color = if (line.wet) Cyan else TextMuted)
                    Text(line.gust, Modifier.weight(.8f), fontSize = 12.sp, color = TextMuted)
                }
                line.words?.let { Text(it, fontSize = 11.sp, color = TextMuted, lineHeight = 15.sp) }
            }
            val modelCount = feed.payload?.optJSONArray("models_with_data")?.length() ?: 0
            if (models.isNotEmpty() && modelCount in 1..2) Notice("Only $modelCount of 3 models answered for gusts and missing values.", warning = true)
        }
        Text("Words, rain chance, rain range and temperatures are BOM's official forecast where given. ~ marks the middle of the ECMWF, GFS and ICON models where BOM gives none; model rain shows the range and how many of the 3 give 1 mm or more. Gusts are modelled.",
            fontSize = 10.sp, color = TextMuted, lineHeight = 15.sp)
        SourcePills(health)
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun SourcePills(health: SourceHealth) {
    health.summary?.let { Notice(it, warning = true) }
    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        StatusPill(health.bom, if (health.bomOk) Teal else Red)
        StatusPill(health.models, if (health.modelsOk) Teal else Amber)
    }
}

@Composable
fun healthFor(bomFeed: FeedData, modelFeed: FeedData, bomDays: Int, modelDays: Int): SourceHealth = sourceHealth(
    bomDays, bomIssued(bomFeed),
    if (bomFeed.isCached) au.com.seqweather.intelligence.data.WeatherRepository.timeAest(bomFeed.receivedMs) else null,
    modelFeed.payload?.optString("status"), modelDays,
    modelFeed.payload?.optJSONArray("ensemble_fallback_models")?.length() ?: 0,
    if (modelFeed.isCached) au.com.seqweather.intelligence.data.WeatherRepository.timeAest(modelFeed.receivedMs) else null)
