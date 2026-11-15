package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.FilterDrama
import androidx.compose.material.icons.filled.Grain
import androidx.compose.material.icons.filled.NightsStay
import androidx.compose.material.icons.filled.Thunderstorm
import androidx.compose.material.icons.filled.WbSunny
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.WeatherRepository
import org.json.JSONArray
import org.json.JSONObject

private fun JSONArray?.objs(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
private fun JSONArray?.strs(): List<String> = if (this == null) emptyList() else (0 until length()).map { optString(it) }
private fun JSONObject?.str(key: String): String? = this?.optString(key)?.takeIf { it.isNotBlank() && it != "null" }
private fun JSONObject?.int(key: String): Int? = if (this == null || isNull(key) || !has(key)) null else optDouble(key).takeIf { it.isFinite() }?.let { Math.round(it).toInt() }
private fun JSONObject?.dbl(key: String): Double? = if (this == null || isNull(key) || !has(key)) null else optDouble(key).takeIf { it.isFinite() }

@Composable
private fun Label(text: String) = Text(text.uppercase(), color = Cyan, fontSize = 10.sp, letterSpacing = 1.sp, fontWeight = FontWeight.Bold)

@Composable
private fun CardTitle(title: String, note: String? = null) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(title, color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp, modifier = Modifier.weight(1f))
        if (note != null) Text(note, fontSize = 10.sp, color = TextMuted)
    }
}

private fun hourIcon(r: JSONObject): ImageVector = when (GlanceText.hourSymbol(r.int("cloud_pct"), r.dbl("rain_mm"), r.optInt("wet_models"),
    r.optInt("models"), r.optInt("storm_models"), r.optBoolean("night"))) {
    GlanceText.Symbol.STORM -> Icons.Filled.Thunderstorm
    GlanceText.Symbol.RAIN -> Icons.Filled.Grain
    GlanceText.Symbol.CLOUD -> Icons.Filled.Cloud
    GlanceText.Symbol.PARTLY -> Icons.Filled.FilterDrama
    GlanceText.Symbol.CLEAR_NIGHT -> Icons.Filled.NightsStay
    GlanceText.Symbol.SUN -> Icons.Filled.WbSunny
    GlanceText.Symbol.UNKNOWN -> Icons.Filled.Cloud
}

/** One hour in a strip: time, symbol, temperature, rain, chance of rain, wind. */
@Composable
private fun HourCell(r: JSONObject, showDay: Boolean) {
    val models = r.optInt("models")
    Column(Modifier.width(58.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(if (showDay) r.text("day") else " ", fontSize = 10.sp, color = Cyan, fontWeight = FontWeight.Bold)
        Text(r.text("label"), fontSize = 11.sp, color = TextMuted)
        if (models == 0) { Text("—", color = TextMuted); return@Column }
        Icon(hourIcon(r), contentDescription = null, tint = if (r.optInt("storm_models") >= 2) Amber else TextMain.copy(alpha = .85f), modifier = Modifier.size(20.dp))
        Text(r.int("temp_c")?.let { "$it°" } ?: "—", fontSize = 15.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
        val rain = r.dbl("rain_mm")
        Text(GlanceText.rainCell(rain, r.dbl("rain_max_mm")), fontSize = 10.sp, color = if ((rain ?: 0.0) >= 0.2) Blue else TextMuted)
        Text(r.int("pop_pct")?.let { "$it%" } ?: "–", fontSize = 10.sp, color = TextMuted)
        Text(listOfNotNull(r.str("wind_dir"), r.int("wind_kmh")?.toString()).joinToString(" "), fontSize = 10.sp, color = TextMuted)
        Text(r.int("gust_kmh")?.let { "g$it" } ?: "", fontSize = 9.sp, color = TextMuted)
    }
}

@Composable
private fun HourStrip(rows: List<JSONObject>) {
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
        rows.forEachIndexed { i, r -> HourCell(r, i == 0 || r.text("time_aest").substring(11, 13) == "00") }
    }
}

@Composable
private fun StripLegend() = Text("Rain mm (median of models; wettest model in brackets) · chance of rain from model ensembles · wind km/h · g = modelled gust",
    fontSize = 9.sp, color = TextMuted, lineHeight = 13.sp)

/** Next 6–12 hours: the immediate outlook, what follows, and the rest of today / tonight. */
@Composable
fun NextHoursCard(feed: FeedData) {
    val g = feed.payload ?: return
    val nh = g.optJSONObject("next_hours")
    WeatherCard(Modifier.fillMaxWidth()) {
        CardTitle("NEXT 12 HOURS", "Model guidance")
        nh?.optJSONArray("summary").strs().forEach { Text(it, fontSize = 15.sp, color = TextMain, lineHeight = 21.sp) }
        nh.str("later")?.let { Text(it, fontSize = 13.sp, color = TextMain, lineHeight = 19.sp) }
        val rows = nh?.optJSONArray("rows").objs()
        if (rows.any { it.optInt("models") > 0 }) { HourStrip(rows); StripLegend() }
        g.optJSONArray("near_term").objs().forEach { p ->
            HorizontalDivider(color = Edge)
            Label(p.text("label"))
            Text(p.str("summary") ?: "—", fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)
            p.str("wind")?.let { Text(it, fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp) }
            p.str("source_note")?.let { Text(it, fontSize = 10.sp, color = Amber) }
        }
        SourceLine(g, feed)
    }
}

@Composable
private fun SourceLine(g: JSONObject, feed: FeedData) {
    val models = g.optJSONArray("models").objs()
    val fallback = models.filter { it.optString("source_kind") != "deterministic" }.map { it.text("label") }
    val text = (if (models.isEmpty()) "Model guidance unavailable." else models.joinToString(", ") { it.text("label") } +
        if (fallback.isNotEmpty()) " (ensemble-median fallback: ${fallback.joinToString()})" else "") +
        (if (feed.isCached) " · saved ${WeatherRepository.timeAest(feed.receivedMs)}" else " · checked ${WeatherRepository.timeAest(feed.receivedMs)}")
    Text(text, fontSize = 10.sp, color = if (fallback.isNotEmpty() || feed.isCached) Amber else TextMuted, lineHeight = 14.sp)
}

/** Tomorrow (or, before 6 am, today) in detail: BOM first, then what the models add. */
@Composable
fun TomorrowCard(feed: FeedData, severe: FeedData, warnings: FeedData, openWarnings: () -> Unit) {
    val g = feed.payload ?: return
    val t = g.optJSONObject("tomorrow") ?: return
    val bom = t.optJSONObject("bom")
    WeatherCard(Modifier.fillMaxWidth()) {
        Text("${t.text("title", "Tomorrow")} — ${t.text("label", "")}", fontSize = 18.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
        if (bom != null) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                StatusPill("BOM OFFICIAL", Teal)
                g.str("bom_issued_local")?.let { Text("Issued ${it.substring(11, 16)}", fontSize = 10.sp, color = TextMuted) }
            }
            Text(bom.str("precis") ?: "No BOM summary", fontSize = 20.sp, color = TextMain, fontWeight = FontWeight.SemiBold, lineHeight = 26.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                Metric("Min", bom.int("min_c")?.toString() ?: "—", "°", Modifier.weight(1f))
                Metric("Max", bom.int("max_c")?.toString() ?: "—", "°", Modifier.weight(1f))
                Metric("Rain chance", bom.int("chance_of_rain_percent")?.toString() ?: "—", "%", Modifier.weight(1f))
            }
            bom.str("rain_range")?.let { Text("BOM rainfall: $it", fontSize = 12.sp, color = TextMuted) }
        } else Notice("BOM's forecast for this day is unavailable. Model guidance only below.", warning = true)
        t.str("explanation")?.let { Text(it, fontSize = 14.sp, color = TextMain, lineHeight = 20.sp) }

        HorizontalDivider(color = Edge)
        Label("Models · temperature & sky")
        val temp = t.optJSONObject("temperature")
        Text(listOfNotNull(t.str("conditions")?.replaceFirstChar { it.uppercase() }?.plus("."), temp.str("warmest_text"),
            temp.int("model_max")?.let { "Model maximum about $it°." }).joinToString(" ").ifBlank { "Temperature guidance unavailable." },
            fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)

        val rain = t.optJSONObject("rain")
        Label("Models · rain")
        Text(rain.str("detail") ?: rain.str("models") ?: "Rain guidance unavailable.", fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)

        val wind = t.optJSONObject("wind")
        Label("Models · wind")
        Text(listOfNotNull(wind.str("text"), wind.str("strongest_text")).joinToString(" ").ifBlank { "Wind guidance unavailable." },
            fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)
        Text(wind.str("gust_note") ?: "", fontSize = 10.sp, color = TextMuted)

        val storms = t.optJSONObject("storms")
        Label("Thunderstorms")
        val sv = severe.payload
        val org = sv?.optJSONObject("assessments")?.optJSONObject("organised")
        val period = sv?.optJSONObject("timing")?.optJSONObject("most_important_period")?.str("label")
        // Warnings are shown once, in the banner at the top of the screen.
        GlanceText.stormLines(storms.str("bom"), storms.str("models"),
            if (org == null || org.isNull("level")) null else org.optInt("level"), period, 0).forEach { (line, emphasis) ->
            Text(line, fontSize = 13.sp, color = if (emphasis) Amber else TextMain, lineHeight = 19.sp)
        }
        SourceLine(g, feed)
    }
}

/** Morning, afternoon, evening and overnight for the day ahead, from the actual model hours. */
@Composable
fun DayPartsCard(feed: FeedData) {
    val parts = feed.payload?.optJSONObject("tomorrow")?.optJSONArray("parts").objs()
    if (parts.isEmpty()) return
    WeatherCard(Modifier.fillMaxWidth()) {
        CardTitle("THROUGH THE DAY")
        parts.forEachIndexed { i, p ->
            if (i > 0) HorizontalDivider(color = Edge)
            Row(verticalAlignment = Alignment.Top) {
                Column(Modifier.width(88.dp)) {
                    Text(p.text("label"), fontSize = 13.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
                    Text(p.text("span", ""), fontSize = 10.sp, color = TextMuted)
                    GlanceText.tempRange(p.int("temp_min"), p.int("temp_max"))?.let { Text(it, fontSize = 15.sp, color = TextMain) }
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(p.str("summary") ?: "—", fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)
                    p.str("wind")?.let { Text(it, fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp) }
                    p.str("source_note")?.let { Text(it, fontSize = 10.sp, color = Amber) }
                }
            }
        }
        Text("From ECMWF, GFS and ICON hourly values at the same grid point and times. Guidance, not an official forecast.",
            fontSize = 10.sp, color = TextMuted, lineHeight = 14.sp)
    }
}

/** Hour by hour for the next 48 hours, scrollable. */
@Composable
fun HourlyCard(feed: FeedData) {
    val rows = feed.payload?.optJSONArray("hourly").objs()
    if (rows.none { it.optInt("models") > 0 }) return
    WeatherCard(Modifier.fillMaxWidth()) {
        CardTitle("HOURLY · NEXT 48 HOURS", "Scroll →")
        HourStrip(rows)
        StripLegend()
        val wide = rows.filter { (it.int("temp_spread_c") ?: 0) >= 4 }
        if (wide.isNotEmpty()) Text("Models differ by 4° or more on temperature at ${wide.size} of these hours.", fontSize = 11.sp, color = TextMuted)
    }
}

/** When rain and storm ingredients are expected, listed separately. */
@Composable
fun TimingCard(feed: FeedData) {
    val g = feed.payload ?: return
    val rain = g.optJSONArray("rain_periods").objs()
    val storms = g.optJSONArray("storm_periods").objs()
    WeatherCard(Modifier.fillMaxWidth()) {
        CardTitle("RAIN & STORM TIMING · 48 H")
        Label("Rain periods (two or more models agree)")
        if (rain.isEmpty()) Text("No period where two or more models agree on rain.", fontSize = 13.sp, color = TextMain)
        rain.forEach { p ->
            val range = p.optJSONArray("rain_mm_range")
            val amt = if (range != null && range.length() == 2) GlanceText.amountRange(range.optDouble(0), range.optDouble(1)) else null
            val bits = listOfNotNull(amt, p.int("peak_pop_pct")?.let { "chance of rain up to $it%" })
            Text(p.text("label") + if (bits.isEmpty()) "" else " · " + bits.joinToString(" · "), fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)
        }
        Label("Storm ingredients (two or more models, same hours)")
        if (storms.isEmpty()) Text("None where the models agree in time.", fontSize = 13.sp, color = TextMain)
        storms.forEach { p -> Text("${p.text("label")} · ${p.optInt("max_models")} models", fontSize = 13.sp, color = Amber, lineHeight = 19.sp) }
        Text("Storm ingredients mean modelled instability with rain in the same hour. They are not a forecast that storms will occur; see the Severe tab for the full assessment.",
            fontSize = 10.sp, color = TextMuted, lineHeight = 14.sp)
    }
}

/** Where the guidance agrees, disagrees or lacks data. */
@Composable
fun AgreementCard(feed: FeedData) {
    val g = feed.payload ?: return
    val a = g.optJSONObject("tomorrow")?.optJSONObject("agreement") ?: return
    WeatherCard(Modifier.fillMaxWidth()) {
        CardTitle("MODEL AGREEMENT & UNCERTAINTY")
        a.optJSONArray("lines").strs().forEach { Text(it, fontSize = 13.sp, color = TextMain, lineHeight = 19.sp) }
        val missing = a.optJSONArray("missing").strs()
        if (missing.isNotEmpty()) Text("Not supplied: " + missing.joinToString("; ") + ".", fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
        g.optJSONArray("notes").strs().forEach { Text(it, fontSize = 10.sp, color = TextMuted, lineHeight = 14.sp) }
    }
}
