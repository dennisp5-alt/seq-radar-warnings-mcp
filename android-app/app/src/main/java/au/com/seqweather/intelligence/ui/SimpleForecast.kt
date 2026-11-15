package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.ForecastRules
import au.com.seqweather.intelligence.data.WeatherRepository
import org.json.JSONObject
import java.time.ZoneId
import java.time.ZonedDateTime
import kotlin.math.roundToInt

// Human-readable interpretation of model output, not an official BOM forecast.
data class PlainHour(
    val hour: Int,
    val temperature: Double? = null,
    val rain: Double? = null,
    val cape: Double? = null,
    val gust: Double? = null
)
data class PlainModel(val isFallback: Boolean, val hours: List<PlainHour>)
data class PlainSummary(
    val headline: String, val rainText: String, val temperature: String,
    val gusts: String, val storms: String, val limited: Boolean,
    val stormIngredients: Boolean = false
)

private fun JSONObject.validNumber(key: String): Double? =
    optDouble(key, Double.NaN).takeIf { it.isFinite() }

private fun parseForecastModels(root: JSONObject): List<PlainModel> =
    modelRows(root).filter { it.optString("status") == "ok" }.mapNotNull { model ->
        val hoursJson = model.optJSONArray("hourly") ?: return@mapNotNull null
        val hours = (0 until hoursJson.length()).mapNotNull { i ->
            val row = hoursJson.optJSONObject(i) ?: return@mapNotNull null
            val hour = row.optString("time_aest").substringAfter('T', "").take(2)
                .toIntOrNull()?.takeIf { it in 11..20 } ?: return@mapNotNull null
            PlainHour(
                hour = hour,
                temperature = row.validNumber("temp_c"),
                rain = row.validNumber("precipitation_mm"),
                cape = row.validNumber("cape_jkg"),
                gust = row.validNumber("environmental_gust_kmh")
            )
        }
        if (hours.isEmpty()) null
        else PlainModel(model.optString("source_kind") == "ensemble_median_fallback", hours)
    }

private fun rangeText(values: List<Double>, unit: String): String {
    if (values.isEmpty()) return "Unavailable"
    val low = values.minOrNull()!!.roundToInt()
    val high = values.maxOrNull()!!.roundToInt()
    return (if (low == high) "About $high" else "About $low–$high") + " " + unit
}

private fun hourLabel(hour: Int): String {
    val clock = if (hour % 12 == 0) 12 else hour % 12
    return clock.toString() + if (hour < 12) " am" else " pm"
}

// Only use future hours; agreement describes signals, not a calculated rain probability.
fun summarisePlainForecast(models: List<PlainModel>, currentHour: Int): PlainSummary? {
    if (currentHour > 20) return null
    val remaining = models.map { m ->
        m.copy(hours = m.hours.filter { it.hour in currentHour.coerceAtLeast(11)..20 })
    }.filter { it.hours.isNotEmpty() }
    if (remaining.isEmpty()) return null

    val limited = remaining.size < 3 || remaining.any { it.isFallback }
    val rainModels = remaining.filter { it.hours.any { h -> h.rain != null } }
    val wet = rainModels.filter { m ->
        m.hours.any { (it.rain ?: 0.0) >= 0.3 } ||
            m.hours.mapNotNull { it.rain }.sum() >= 0.6
    }
    val wetHours = wet.flatMap { model ->
        model.hours.filter { (it.rain ?: 0.0) >= 0.3 }.map { it.hour }
    }
    val bestHour = wetHours.groupingBy { it }.eachCount().entries
        .sortedWith(compareByDescending<Map.Entry<Int, Int>> { it.value }.thenBy { it.key })
        .firstOrNull()?.key
    val timing = if (bestHour == null) "" else " around " + hourLabel(bestHour)

    // Middle model's total for the hours left, so a soaking afternoon reads differently from a sprinkle.
    val totals = rainModels.map { m -> m.hours.mapNotNull { it.rain }.sum() }.sorted()
    val middleTotal = totals.getOrNull(totals.size / 2) ?: 0.0
    val headline = when {
        rainModels.isEmpty() -> "Rain forecast unavailable"
        wet.isEmpty() -> "Mostly dry in the available forecasts"
        wet.size == 1 -> "A shower is possible"
        wet.size == rainModels.size && rainModels.size >= 2 && middleTotal >= 5.0 -> "Rain likely"
        wet.size == rainModels.size -> "Showers are possible"
        else -> "Showers possible, but forecasts disagree"
    }
    val rainText = when {
        rainModels.isEmpty() -> "Rain data is missing. Check radar and the BOM forecast."
        wet.isEmpty() -> "Little rain is shown for the remaining hours, but a local shower is still possible."
        wet.size == 1 -> "One model suggests rain" + timing + "; other available models are drier."
        wet.size == rainModels.size -> "Available models show some rain" + timing + ". Timing and amounts may vary locally."
        else -> wet.size.toString() + " of " + rainModels.size +
            " available forecasts show rain" + timing + "."
    }
    val temperatures = remaining.mapNotNull { m -> m.hours.mapNotNull { it.temperature }.maxOrNull() }
    val gusts = remaining.mapNotNull { m -> m.hours.mapNotNull { it.gust }.maxOrNull() }
    val someCape = remaining.any { m -> m.hours.any { it.cape != null } }
    val ingredients = remaining.any { m -> m.hours.any { h ->
        (h.cape ?: 0.0) >= 1000.0 && (h.rain ?: 0.0) >= 0.3
    } }
    val stormText = when {
        ingredients -> "Some storm ingredients are present, but storms may not form."
        someCape -> "These models cannot confirm or rule out thunderstorms."
        else -> "Storm information is limited. Check radar and BOM warnings."
    }
    return PlainSummary(headline, rainText, rangeText(temperatures, "°C"),
        rangeText(gusts, "km/h"), stormText, limited, ingredients)
}

@Composable
fun SimpleForecastCard(feed: FeedData, bomFeed: FeedData, locationLabel: String, openWarnings: () -> Unit) {
    val now = ZonedDateTime.now(ZoneId.of("Australia/Brisbane"))
    val day = ForecastRules.forecastDay(now)
    val tomorrow = ForecastRules.isTomorrow(day, now)
    val source = feed.payload
    val usable = source != null &&
        ForecastRules.matchesDay(source.optString("target_day_aest"), day) &&
        source.optString("status") !in setOf("unavailable", "error")
    // Tomorrow's hours are all still ahead, so none are dropped.
    val models = if (usable) summarisePlainForecast(parseForecastModels(source!!), if (tomorrow) 0 else now.hour) else null
    val bomDay = parseBom(bomFeed).firstOrNull { it.date == day }
    val glance = combineGlance(bomDay, models)
    val town = bomFeed.payload?.optString("town")?.takeIf { it.isNotBlank() }

    WeatherCard {
        Text((if (tomorrow) "TOMORROW AT A GLANCE" else "TODAY AT A GLANCE") + if (glance?.official == true) "  ·  BOM" else "",
            color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.1.sp)
        if (glance == null) {
            Text(if (tomorrow) "Tomorrow's forecast is unavailable." else "Today's forecast is unavailable.",
                fontSize = 18.sp, fontWeight = FontWeight.SemiBold, color = TextMain)
            Text("We won't guess from missing or old data. Check the BOM forecast and warnings.",
                fontSize = 12.sp, color = TextMuted)
        } else {
            Text(glance.headline, fontSize = 21.sp, fontWeight = FontWeight.SemiBold,
                color = TextMain, lineHeight = 27.sp)
            Text(glance.detail, fontSize = 13.sp, color = TextMuted, lineHeight = 19.sp)
            HorizontalDivider(color = Edge)
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                Column(Modifier.weight(1f)) {
                    Text("TEMPERATURE", fontSize = 10.sp, color = Cyan, letterSpacing = 1.sp)
                    Text(glance.temperature, fontSize = 16.sp, color = TextMain,
                        fontWeight = FontWeight.SemiBold)
                    Text(glance.temperatureNote, fontSize = 10.sp, color = TextMuted)
                }
                Column(Modifier.weight(1f)) {
                    Text("WIND GUSTS", fontSize = 10.sp, color = Amber, letterSpacing = 1.sp)
                    Text(glance.gusts, fontSize = 16.sp, color = TextMain,
                        fontWeight = FontWeight.SemiBold)
                    Text("Modelled, not storm gusts", fontSize = 10.sp, color = TextMuted)
                }
            }
            Text("THUNDERSTORMS", fontSize = 10.sp, color = Cyan, letterSpacing = 1.sp)
            Text(glance.storms, fontSize = 12.sp, color = TextMuted, lineHeight = 18.sp)
            bomDay?.districtText?.let {
                Text("BOM district forecast: $it", fontSize = 12.sp, color = TextMuted, lineHeight = 18.sp)
            }
            if (!glance.official) Notice("BOM forecast unavailable, so this is a model-only estimate.", warning = true)
            if (glance.official && bomFeed.isCached) Notice("Saved BOM forecast from " + WeatherRepository.timeAest(bomFeed.receivedMs) +
                ". Newer forecasts may differ.", warning = true)
            if (feed.isCached && models != null) Notice("Model details saved from " + WeatherRepository.timeAest(feed.receivedMs) + ".", warning = true)
        }
        val sourceLine = if (glance?.official == true)
            "BOM forecast for " + (town ?: locationLabel) + (bomIssued(bomFeed)?.let { ", issued $it" } ?: "") +
                (bomFeed.payload?.optString("town_note")?.takeIf { it.isNotBlank() && it != "null" }?.let { ". $it" } ?: "")
        else locationLabel + " · " + (if (tomorrow) "Tomorrow 11 am–8 pm" else if (now.hour < 11) "11 am–8 pm" else "Remaining hours to 8 pm") +
            " AEST · Model guidance, not an official forecast."
        Text(sourceLine, color = TextMuted, fontSize = 10.sp, lineHeight = 15.sp)
        FeedIndicator(if (glance?.official == true) bomFeed else feed)
        Text("View official BOM warnings", color = Amber, fontSize = 12.sp,
            fontWeight = FontWeight.SemiBold,
            modifier = Modifier.clickable { openWarnings() }.padding(vertical = 5.dp))
    }
}
