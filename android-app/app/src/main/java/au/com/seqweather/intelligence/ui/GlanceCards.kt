package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.ExpandLess
import androidx.compose.material.icons.filled.ExpandMore
import androidx.compose.material.icons.filled.FilterDrama
import androidx.compose.material.icons.filled.Grain
import androidx.compose.material.icons.filled.NightsStay
import androidx.compose.material.icons.filled.Thunderstorm
import androidx.compose.material.icons.filled.WbSunny
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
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
private fun Label(text: String) = Text(text.uppercase(), color = Cyan, fontSize = 11.sp, letterSpacing = 1.sp, fontWeight = FontWeight.Bold)

@Composable
private fun Body(text: String, muted: Boolean = false) =
    Text(text, fontSize = if (muted) 12.sp else 14.sp, color = if (muted) TextMuted else TextMain, lineHeight = if (muted) 17.sp else 20.sp)

@Composable
private fun CardTitle(title: String, note: String? = null) {
    Row(verticalAlignment = Alignment.CenterVertically) {
        Text(title, color = Cyan, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp, modifier = Modifier.weight(1f))
        if (note != null) Text(note, fontSize = 11.sp, color = TextMuted)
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

/** One hour: time, symbol, temperature, rain (mm), chance of rain, wind. */
@Composable
private fun HourCell(r: JSONObject, showDay: Boolean) {
    val models = r.optInt("models")
    Column(Modifier.width(62.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp)) {
        Text(if (showDay) r.text("day") else " ", fontSize = 11.sp, color = Cyan, fontWeight = FontWeight.Bold)
        Text(r.text("label"), fontSize = 12.sp, color = TextMuted)
        if (models == 0) { Text("—", color = TextMuted); return@Column }
        Icon(hourIcon(r), contentDescription = null, tint = if (r.optInt("storm_models") >= 2) Amber else TextMain.copy(alpha = .85f), modifier = Modifier.size(22.dp))
        Text(r.int("temp_c")?.let { "$it°" } ?: "—", fontSize = 16.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
        val rain = r.dbl("rain_mm")
        Text(GlanceText.rainCell(rain, r.dbl("rain_max_mm")).let { if (it == "–") it else "$it mm" }, fontSize = 12.sp,
            color = if ((rain ?: 0.0) >= 0.2) Blue else TextMuted, maxLines = 1)
        Text(r.int("pop_pct")?.let { "$it%" } ?: "–", fontSize = 12.sp, color = TextMuted)
        Text(listOfNotNull(r.str("wind_dir"), r.int("wind_kmh")?.toString()).joinToString(" "), fontSize = 11.sp, color = TextMuted, maxLines = 1)
    }
}

/** Next 12 hours: what happens now and what changes later, in words. The hourly strip is shown once, below. */
@Composable
fun NextHoursCard(feed: FeedData) {
    val g = feed.payload ?: return
    val lines = g.optJSONObject("next_hours")?.optJSONArray("summary").strs()
    if (lines.isEmpty()) return
    WeatherCard(Modifier.fillMaxWidth()) {
        CardTitle("NEXT 12 HOURS", "Model guidance")
        lines.forEachIndexed { i, l -> Text(l, fontSize = if (i == 0) 16.sp else 14.sp, color = TextMain, lineHeight = if (i == 0) 22.sp else 20.sp,
            fontWeight = if (i == 0) FontWeight.SemiBold else FontWeight.Normal) }
    }
}

@Composable
private fun SourceLine(g: JSONObject, feed: FeedData) {
    val models = g.optJSONArray("models").objs()
    val fallback = models.filter { it.optString("source_kind") != "deterministic" }.map { it.text("label") }
    val text = (if (models.isEmpty()) "Model guidance unavailable." else "Models: " + models.joinToString(", ") { it.text("label") } +
        if (fallback.isNotEmpty()) " (ensemble-median fallback: ${fallback.joinToString()})" else "") +
        (if (feed.isCached) " · saved ${WeatherRepository.timeAest(feed.receivedMs)}" else " · ${WeatherRepository.timeAest(feed.receivedMs)}")
    Text(text, fontSize = 11.sp, color = if (fallback.isNotEmpty() || feed.isCached) Amber else TextMuted, lineHeight = 15.sp)
}

/** The experimental assessment for exactly this calendar day, chosen by validity interval. */
fun severeDay(severe: FeedData, date: String): GlanceText.SevereDay? {
    val list = severe.payload?.optJSONArray("daily").objs().map { d ->
        val lv = d.optJSONObject("levels")
        GlanceText.SevereDay(d.optString("date_aest"), d.optString("valid_from_utc"), d.optString("valid_to_utc"),
            lv.int("development"), lv.int("organised"), d.optJSONObject("main_period").str("label"),
            d.optJSONArray("where").strs(), d.optString("status") == "insufficient_hours" || severe.payload?.optString("status") == "insufficient_environmental_data",
            d.optJSONObject("main_period").str("from_aest"), d.optJSONObject("main_period").str("to_aest"))
    }
    return GlanceText.severeForDay(list, date)
}

/**
 * The thunderstorm section for one day, built from the glance and severe payloads exactly as the Now screen
 * shows it. Shared by DayCard and the diagnostic report, so the report is the screen's own text.
 */
fun stormSectionFor(g: JSONObject, key: String, severe: FeedData, warningStatus: String?): GlanceText.StormSection {
    val d = g.optJSONObject(key) ?: JSONObject()
    val storms = d.optJSONObject("storms")
    val sev = severeDay(severe, d.text("date_aest", ""))
    val nowAest = au.com.seqweather.intelligence.data.ForecastRules.nowAest().toLocalDateTime().toString().take(16)
    val sevPeriod = sev?.let { GlanceText.periodNow(it.periodLabel, it.periodFrom, it.periodTo, nowAest) }
    val points = severe.payload?.optJSONArray("geography").objs().map { it.text("name") }.filter { it.isNotBlank() }
    return GlanceText.stormSection(storms.str("bom"), storms.str("models"), sev?.organised, sevPeriod, 0,
        bomLines = storms?.optJSONArray("bom_lines").strs(), modelsStatus = storms?.optJSONObject("models_check").str("status"),
        where = sev?.where ?: emptyList(), severeInsufficient = sev?.insufficient == true,
        warningStatus = warningStatus, developmentLevel = sev?.development, bomStatus = storms.str("bom_status"),
        place = g.str("bom_town"), scales = GlanceText.scalesLine(g.str("bom_town"), g.str("bom_district"), points))
}

/** The BOM issue line as the Now screen shows it. */
fun bomIssuedFor(g: JSONObject): String? =
    GlanceText.issuedLine(g.str("bom_town"), g.str("bom_issued_local"), au.com.seqweather.intelligence.data.ForecastRules.nowAest().toInstant().toEpochMilli())
        ?: g.str("bom_issued_local")?.let { "Official BOM forecast · issued ${it.substring(11, 16)}" }

/**
 * A dated day: BOM first, then the plain-English story, day parts and the storm picture for this day only.
 * Today is open; Tomorrow shows its essentials and expands for model detail.
 */
@Composable
fun DayCard(feed: FeedData, key: String, severe: FeedData, startExpanded: Boolean, warningStatus: String? = null) {
    val g = feed.payload ?: return
    val d = g.optJSONObject(key) ?: return
    val bom = d.optJSONObject("bom")
    var expanded by rememberSaveable(key) { mutableStateOf(startExpanded) }
    val date = d.text("date_aest", "")
    WeatherCard(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f)) {
                Text(d.text("title", "").uppercase(), color = Cyan, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp)
                Text(d.text("label", date), fontSize = 20.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
            }
            if (bom != null) StatusPill("BOM", Teal)
        }
        if (bom != null) {
            Text(bom.str("precis") ?: "No BOM summary", fontSize = 19.sp, color = TextMain, fontWeight = FontWeight.SemiBold, lineHeight = 25.sp)
            Text(GlanceText.bomFigures(bom.int("min_c"), bom.int("max_c"), bom.int("chance_of_rain_percent"), bom.str("rain_range")),
                fontSize = 14.sp, color = TextMain, lineHeight = 20.sp)
            // The issue time with its age, so an earlier forecast never looks newly updated.
            bomIssuedFor(g)?.let { Text(it, fontSize = 11.sp, color = TextMuted) }
        } else Notice("BOM's forecast for this day is not in the feed. Model guidance only.", warning = true)
        d.str("explanation")?.let { Body(it) }

        // Storm picture for this day only: BOM, models, experimental assessment for intersecting hours.
        Label("Thunderstorms")
        val section = stormSectionFor(g, key, severe, warningStatus)
        section.alert?.let { if (section.alertStrong) Notice(it, warning = true) else Body(it, muted = true) }
        section.summary?.let { Text(it, fontSize = 15.sp, color = TextMain, fontWeight = FontWeight.SemiBold, lineHeight = 21.sp) }
        section.official.forEach { Body(it) }
        section.shown.forEach { Body(it) }
        if (section.details.isNotEmpty()) {
            var more by rememberSaveable(key + "-storm-detail") { mutableStateOf(false) }
            Row(Modifier.fillMaxWidth().clickable { more = !more }, verticalAlignment = Alignment.CenterVertically) {
                Text(if (more) "Less storm detail" else "Model and experimental detail", fontSize = 13.sp, color = Cyan, modifier = Modifier.weight(1f))
                Icon(if (more) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, contentDescription = null, tint = Cyan)
            }
            if (more) section.details.forEach { Body(it, muted = true) }
        }

        val parts = d.optJSONArray("parts").objs()
        if (expanded) {
            var lastWind: String? = null
            parts.forEach { p ->
                HorizontalDivider(color = Edge)
                Row(verticalAlignment = Alignment.Top) {
                    Column(Modifier.width(96.dp)) {
                        Text(p.text("label"), fontSize = 14.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
                        Text(p.text("span", ""), fontSize = 11.sp, color = TextMuted)
                        GlanceText.tempRange(p.int("temp_min"), p.int("temp_max"))?.let { Text(it, fontSize = 16.sp, color = TextMain) }
                    }
                    Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Body(p.str("summary") ?: "Model guidance does not cover this period.")
                        // Wind only when it changes from the previous part, to avoid repeating it.
                        p.str("wind")?.takeIf { it != lastWind }?.let { Body(it, muted = true) }
                        lastWind = p.str("wind")
                        p.str("source_note")?.let { Text(it, fontSize = 11.sp, color = Amber) }
                    }
                }
            }
            HorizontalDivider(color = Edge)
            Body("Model chance of rain: the highest hourly ensemble chance in each part (median across models), not a chance for the whole part and not BOM's daily chance. Gusts are modelled environmental gusts, not thunderstorm gusts.", muted = true)
            SourceLine(g, feed)
        }
        if (parts.isNotEmpty()) {
            Row(Modifier.fillMaxWidth().clickable { expanded = !expanded }.padding(top = 2.dp), verticalAlignment = Alignment.CenterVertically) {
                Text(if (expanded) "Show less" else "Morning, afternoon, evening & overnight", fontSize = 13.sp, color = Cyan, modifier = Modifier.weight(1f))
                Icon(if (expanded) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, contentDescription = null, tint = Cyan)
            }
        }
    }
}

/** Hour by hour for the next 48 hours, scrollable. */
@Composable
fun HourlyCard(feed: FeedData) {
    val rows = feed.payload?.optJSONArray("hourly").objs()
    if (rows.none { it.optInt("models") > 0 }) return
    WeatherCard(Modifier.fillMaxWidth()) {
        CardTitle("HOURLY · NEXT 48 HOURS", "Scroll →")
        Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            rows.forEachIndexed { i, r -> HourCell(r, i == 0 || r.text("time_aest").substring(11, 13) == "00") }
        }
        Text("Rain is the model median (wettest model in brackets). % is the models' average ensemble chance of rain in that hour. Wind km/h.",
            fontSize = 11.sp, color = TextMuted, lineHeight = 15.sp)
    }
}

/** When rain and storm ingredients are expected, listed separately. */
@Composable
fun TimingCard(feed: FeedData) {
    val g = feed.payload ?: return
    val rain = g.optJSONArray("rain_periods").objs()
    val storms = g.optJSONArray("storm_periods").objs()
    if (rain.isEmpty() && storms.isEmpty()) return
    WeatherCard(Modifier.fillMaxWidth()) {
        CardTitle("RAIN & STORM TIMING · 48 H")
        if (rain.isNotEmpty()) Label("Rain (two or more models agree)")
        rain.forEach { p ->
            val range = p.optJSONArray("rain_mm_range")
            val amt = if (range != null && range.length() == 2) GlanceText.amountRange(range.optDouble(0), range.optDouble(1)) else null
            val bits = listOfNotNull(amt, p.int("peak_pop_pct")?.let { "chance up to $it%" })
            Body(p.text("label") + if (bits.isEmpty()) "" else " · " + bits.joinToString(" · "))
        }
        if (storms.isNotEmpty()) Label("Storm ingredients (models agree on the same hours)")
        storms.forEach { p -> Text("${p.text("label")} · ${p.optInt("max_models")} models", fontSize = 14.sp, color = Amber, lineHeight = 20.sp) }
        Body("Storm ingredients are modelled instability with rain in the same hour, not a forecast that storms will occur.", muted = true)
    }
}

/** Where the guidance agrees, disagrees or lacks data. Collapsed: it supports, not leads, the forecast. */
@Composable
fun AgreementCard(feed: FeedData) {
    val g = feed.payload ?: return
    val a = g.optJSONObject("tomorrow")?.optJSONObject("agreement") ?: return
    var open by rememberSaveable { mutableStateOf(false) }
    WeatherCard(Modifier.fillMaxWidth().clickable { open = !open }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("MODEL AGREEMENT & SOURCES", color = Cyan, fontSize = 12.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp, modifier = Modifier.weight(1f))
            Icon(if (open) Icons.Filled.ExpandLess else Icons.Filled.ExpandMore, contentDescription = null, tint = Cyan)
        }
        if (open) {
            a.optJSONArray("lines").strs().forEach { Body(it) }
            val missing = a.optJSONArray("missing").strs()
            if (missing.isNotEmpty()) Body("Not supplied: " + missing.joinToString("; ") + ".", muted = true)
            g.optJSONArray("notes").strs().forEach { Body(it, muted = true) }
            SourceLine(g, feed)
        }
    }
}
