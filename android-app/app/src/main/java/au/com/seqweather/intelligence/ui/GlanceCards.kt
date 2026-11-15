package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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

@Composable
private fun Label(text: String) = Text(text.uppercase(), color = Cyan, fontSize = 10.sp, letterSpacing = 1.sp, fontWeight = FontWeight.Bold)

/** Next few hours: short trend statements, an hourly strip, and the rest of today / tonight. */
@Composable
fun NextHoursCard(feed: FeedData) {
    val g = feed.payload ?: return
    val nh = g.optJSONObject("next_hours")
    WeatherCard(Modifier.fillMaxWidth()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("NEXT FEW HOURS", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp, modifier = Modifier.weight(1f))
            Text("Model guidance", fontSize = 10.sp, color = TextMuted)
        }
        nh?.optJSONArray("summary").strs().forEach { Text(it, fontSize = 14.sp, color = TextMain, lineHeight = 20.sp) }
        val rows = nh?.optJSONArray("rows").objs()
        if (rows.any { it.optInt("models") > 0 }) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                rows.forEach { r ->
                    Column(horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text(r.text("label"), fontSize = 11.sp, color = TextMuted)
                        Text(r.int("temp_c")?.let { "$it°" } ?: "—", fontSize = 15.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
                        val models = r.optInt("models"); val wet = r.optInt("wet_models")
                        Text(if (models == 0) "—" else if (wet == 0) "dry" else "$wet/$models rain", fontSize = 10.sp,
                            color = if (wet * 2 >= models && wet > 0) Blue else TextMuted)
                        Text(r.int("gust_kmh")?.let { "$it" } ?: "—", fontSize = 10.sp, color = TextMuted)
                    }
                }
            }
            Text("Temperature · models showing rain · modelled gust km/h", fontSize = 9.sp, color = TextMuted)
        }
        g.optJSONArray("near_term").objs().forEach { p ->
            HorizontalDivider(color = Edge)
            Text(p.text("label").uppercase(), fontSize = 10.sp, color = Cyan, letterSpacing = 1.sp)
            Text(p.str("summary") ?: "—", fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)
            val bits = listOfNotNull(p.int("temp_min")?.let { "Down to $it°" }, p.str("wind"))
            if (bits.isNotEmpty()) Text(bits.joinToString(" · "), fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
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

/** Tomorrow (or, before 6 am, today) at a glance: BOM first, then what the models add. */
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
        } else Notice("BOM's forecast for this day is unavailable. Model guidance only below.", warning = true)
        t.str("explanation")?.let { Text(it, fontSize = 13.sp, color = TextMain, lineHeight = 19.sp) }

        val temp = t.optJSONObject("temperature")
        Label("Temperature")
        Text(GlanceText.temperatureLine(temp.int("bom_min"), temp.int("bom_max"), temp.int("model_max"), temp.str("warmest_text")),
            fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)

        val rain = t.optJSONObject("rain")
        Label("Rainfall")
        listOfNotNull(rain.str("bom"), rain.str("models")?.let { "Models: $it" }).ifEmpty { listOf("Rain guidance unavailable.") }
            .forEach { Text(it, fontSize = 13.sp, color = TextMain, lineHeight = 19.sp) }

        val wind = t.optJSONObject("wind")
        Label("Wind")
        Text(listOfNotNull(wind.str("text"), wind.str("strongest_text")).joinToString(" ").ifBlank { "Wind guidance unavailable." },
            fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)
        Text(wind.str("gust_note") ?: "", fontSize = 10.sp, color = TextMuted)

        val storms = t.optJSONObject("storms")
        Label("Thunderstorms")
        val sv = severe.payload
        val org = sv?.optJSONObject("assessments")?.optJSONObject("organised")
        val period = sv?.optJSONObject("timing")?.optJSONObject("most_important_period")?.str("label")
        GlanceText.stormLines(storms.str("bom"), storms.str("models"),
            if (org == null || org.isNull("level")) null else org.optInt("level"), period,
            activeWarnings(warnings)).forEach { (line, emphasis) ->
            Text(line, fontSize = 13.sp, color = if (emphasis) Amber else TextMain, lineHeight = 19.sp)
        }
        SourceLine(g, feed)
    }
}

private fun activeWarnings(warnings: FeedData): Int = warnings.payload?.optJSONArray("warnings").objs().count { w ->
    SevereText.activeLocal(listOf(SevereText.WarningItem(w.optString("title"), w.optString("summary"),
        w.optString("regional_screen") == "possible_regional_match", w.optString("validity")))).isNotEmpty()
}

/** Morning, afternoon, evening and overnight for the day ahead, from the actual model hours. */
@Composable
fun DayPartsCard(feed: FeedData) {
    val parts = feed.payload?.optJSONObject("tomorrow")?.optJSONArray("parts").objs()
    if (parts.isEmpty()) return
    WeatherCard(Modifier.fillMaxWidth()) {
        Text("THROUGH THE DAY", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp)
        parts.forEachIndexed { i, p ->
            if (i > 0) HorizontalDivider(color = Edge)
            Row(verticalAlignment = Alignment.Top) {
                Column(Modifier.width(92.dp)) {
                    Text(p.text("label"), fontSize = 13.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
                    Text(p.text("span", ""), fontSize = 10.sp, color = TextMuted)
                }
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(p.str("summary") ?: "—", fontSize = 12.sp, color = TextMain, lineHeight = 17.sp)
                    val bits = listOfNotNull(GlanceText.tempRange(p.int("temp_min"), p.int("temp_max")), p.str("wind"))
                    if (bits.isNotEmpty()) Text(bits.joinToString(" · "), fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
                    p.str("source_note")?.let { Text(it, fontSize = 10.sp, color = Amber) }
                }
            }
        }
        Text("From ECMWF, GFS and ICON hourly values at one grid point. Guidance, not an official forecast.",
            fontSize = 10.sp, color = TextMuted, lineHeight = 14.sp)
    }
}
