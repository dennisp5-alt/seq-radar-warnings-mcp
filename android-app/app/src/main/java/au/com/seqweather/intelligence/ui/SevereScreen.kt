package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONArray
import org.json.JSONObject

private fun levelColour(level: Int?): Color = when (level) {
    null -> TextMuted
    0 -> Teal
    1 -> Cyan
    2 -> Amber
    else -> Red
}
private fun JSONObject.level(key: String): Int? = if (isNull(key) || !has(key)) null else optInt(key)
private fun JSONArray?.objects(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }
private fun JSONArray?.strings(): List<String> = if (this == null) emptyList() else (0 until length()).map { optString(it) }

@Composable
private fun LevelBar(level: Int?) {
    val filled = SevereText.filledSegments(level)
    Row(horizontalArrangement = Arrangement.spacedBy(3.dp)) {
        repeat(4) { i ->
            Box(Modifier.width(16.dp).height(6.dp).clip(RoundedCornerShape(3.dp))
                .background(if (i < filled) levelColour(level) else Edge))
        }
    }
}

/** A short version for the Now screen: what the experimental assessment says, one tap to the full section. */
@Composable
fun SevereSummaryCard(data: WeatherUiState, openSevere: () -> Unit) {
    val p = data.severe.payload ?: return
    val simple = p.optJSONObject("simple") ?: return
    // Today only, from the entry whose validity covers today's date; the 48 h headline is on the Severe tab.
    val today = au.com.seqweather.intelligence.data.ForecastRules.nowAest().toLocalDate().toString()
    val day = severeDay(data.severe, today)
    val dev = day?.development
    val org = day?.organised
    WeatherCard(Modifier.fillMaxWidth().clickable { openSevere() }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("SEVERE WEATHER TODAY · EXPERIMENTAL", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp)
                Text("Organised severe storms: " + SevereText.levelLabel(org ?: dev), fontSize = 15.sp, color = TextMain, fontWeight = FontWeight.SemiBold, lineHeight = 21.sp)
                day?.periodLabel?.let { Text("Main period: $it", fontSize = 12.sp, color = TextMuted) }
                Text("Environment support, not a chance of storms. Full 48 h view on the Severe tab.", fontSize = 12.sp, color = TextMuted, lineHeight = 16.sp)
            }
            Icon(Icons.Filled.ArrowForward, contentDescription = "Open severe weather", tint = Cyan)
        }
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
            LevelBar(org ?: dev)
            Text(SevereText.levelLabel(org ?: dev), fontSize = 11.sp, color = levelColour(org ?: dev))
        }
    }
}

@Composable
fun SevereScreen(data: WeatherUiState, openExternal: (String) -> Unit, openWarnings: () -> Unit,
                 aiSection: (@Composable () -> Unit)? = null) {
    var view by rememberSaveable { mutableIntStateOf(0) }
    val p = data.severe.payload
    // The map needs the whole screen for panning, so it is not inside the scrolling list.
    if (view == 3) {
        Column(Modifier.fillMaxSize().padding(top = 18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Box(Modifier.padding(horizontal = 18.dp)) { SectionHeading("Severe weather", "EXPERIMENTAL INTELLIGENCE", data.place.label) }
            Box(Modifier.padding(horizontal = 18.dp)) { SevereTabs(view) { view = it } }
            if (data.place.hasStormMap) key(data.place.id) { StormMapView(data.place, openExternal, Modifier.weight(1f)) }
            else Box(Modifier.padding(horizontal = 18.dp)) {
                Notice("The storm-environment map covers South East Queensland and the Darling Downs only. " +
                    "For ${data.place.label}, use the Overview and Detail tabs, which use the same models at points around the town.", warning = false)
            }
        }
        return
    }
    LazyColumn(contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        item { SectionHeading("Severe weather", "EXPERIMENTAL INTELLIGENCE", data.place.label) }
        p?.optJSONObject("regional_verification")?.takeIf { !it.optBoolean("verified", true) && data.place.isTown }?.let { rv ->
            item { Notice(rv.optString("text"), warning = true) }
        }
        item {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                FeedIndicator(data.severe)
                p?.optJSONObject("window_aest")?.let { w ->
                    Text("Next 48 h from ${w.optString("from").takeLast(5)}", fontSize = 11.sp, color = TextMuted)
                }
            }
        }
        SevereText.feedError(data.severe.error)?.let { item { Notice(it, warning = true) } }
        item { OfficialWarningsCard(p?.optJSONObject("official_warnings"), openWarnings) }
        if (p == null) {
            item { Notice("The severe weather assessment has not loaded. Check BOM forecasts and warnings, and refresh later.", warning = true) }
            return@LazyColumn
        }
        item { SevereTabs(view) { view = it } }
        when (view) {
            0 -> simpleView(p)
            1 -> technicalView(p)
            else -> verificationView(data.severeVerification.payload, data.place.id)
        }
        // Optional local AI (Dennis AI Core): below the warnings and the assessment, never in place of them.
        aiSection?.let { section -> item { section() } }
        item {
            Text(p.text("disclaimer", "Experimental. Not a warning or a probability. BOM warnings take precedence."),
                fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
        }
        item { Text(p.text("attribution", ""), fontSize = 10.sp, color = TextMuted, lineHeight = 15.sp) }
    }
}

@Composable
private fun SevereTabs(view: Int, onSelect: (Int) -> Unit) {
    ScrollableTabRow(selectedTabIndex = view, containerColor = Panel, contentColor = Cyan, edgePadding = 0.dp,
        modifier = Modifier.clip(RoundedCornerShape(14.dp))) {
        listOf("Simple", "Technical", "Map", "Verification").forEachIndexed { i, label ->
            // Tab order on screen: Simple, Technical, Map, Verification (indices 0, 1, 3, 2).
            val index = when (i) { 2 -> 3; 3 -> 2; else -> i }
            Tab(selected = view == index, onClick = { onSelect(index) },
                text = { Text(label, fontSize = 13.sp, color = if (view == index) Cyan else TextMuted) })
        }
    }
}

@Composable
private fun OfficialWarningsCard(w: JSONObject?, openWarnings: () -> Unit) {
    val local = w?.optJSONArray("local_warnings").objects() + w?.optJSONArray("possible_regional_warnings").objects()
    val colour = if (w?.optJSONArray("local_warnings").objects().isNotEmpty()) Red else Amber
    WeatherCard(Modifier.fillMaxWidth().clickable { openWarnings() }) {
        Text("OFFICIAL BOM WARNINGS · TAKE PRECEDENCE", color = colour, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
        Text(w?.text("text", "Warning feeds not checked yet.") ?: "Warning feeds not checked yet.",
            fontSize = 15.sp, color = TextMain, fontWeight = FontWeight.SemiBold, lineHeight = 21.sp)
        local.take(3).forEach { x ->
            Text("• " + (if (x.optString("relevance") == "possible_regional") "Possible regional · " else "") + SevereText.warningKind(x.text("title")) + ": " + x.text("title") + " · " + (if (x.isNull("issued_utc")) "issue time not given" else "issued " + SevereText.aestTime(x.optString("issued_utc"))),
                fontSize = 12.sp, color = TextMain, lineHeight = 17.sp)
        }
        Text((w?.text("coverage_note", "") ?: "") + " Checked " + SevereText.aestTime(w?.optString("checked_utc")) + ".",
            fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.simpleView(p: JSONObject) {
    val simple = p.optJSONObject("simple") ?: JSONObject()
    val conf = p.optJSONObject("confidence")
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("WHAT COULD HAPPEN?", color = Cyan, fontSize = 10.sp, letterSpacing = 1.sp)
            Text(simple.text("what_could_happen"), fontSize = 17.sp, color = TextMain, fontWeight = FontWeight.SemiBold, lineHeight = 23.sp)
            Text("WHICH PERIOD MATTERS MOST?", color = Cyan, fontSize = 10.sp, letterSpacing = 1.sp)
            Text(simple.text("period_that_matters", "No period stands out"), fontSize = 14.sp, color = TextMain)
            simple.optString("where").takeIf { it.isNotBlank() && it != "null" }?.let {
                Text("WHERE?", color = Cyan, fontSize = 10.sp, letterSpacing = 1.sp)
                Text(it, fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)
            }
            Text("MAIN POSSIBLE HAZARDS", color = Cyan, fontSize = 10.sp, letterSpacing = 1.sp)
            Text(simple.text("main_hazards"), fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)
            Text("HOW CONFIDENT?", color = Cyan, fontSize = 10.sp, letterSpacing = 1.sp)
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                StatusPill(conf?.text("label") ?: "—", when (conf?.optString("label")) { "High" -> Teal; "Moderate" -> Cyan; else -> Amber })
                Text(conf?.optJSONArray("reasons").strings().joinToString(" · "), fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
            }
            Text(conf?.text("note", "") ?: "", fontSize = 11.sp, color = TextMuted)
        }
    }
    val today = p.optJSONObject("window_aest")?.optString("from")?.take(10) ?: ""
    val past = SevereText.backtestLines(p.optJSONArray("daily").objects().map { d ->
        val b = d.optJSONObject("backtest")
        Triple(d.optString("date_aest"), b?.optString("status"), b?.optString("text"))
    }, today)
    if (past.isNotEmpty()) item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("ON PAST DAYS LIKE THIS · BACKTEST", color = Cyan, fontSize = 10.sp, letterSpacing = 1.sp)
            past.forEach { line ->
                Text(line.day, fontSize = 12.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
                Text(line.text, fontSize = 13.sp, color = TextMain, lineHeight = 19.sp)
            }
            Text("From two past storm seasons (Oct–Mar 2024–26), using model data close to analysis time, so real forecasts do somewhat worse. " +
                "Counts thunder at two airports, not severe hail, wind or flooding. Not a probability forecast.",
                fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
        }
    }
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("ENVIRONMENT BY HAZARD · NEXT 48 H", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            val a = p.optJSONObject("assessments") ?: JSONObject()
            SevereText.HAZARDS.forEach { (key, name) ->
                val h = a.optJSONObject(key) ?: JSONObject()
                val lv = h.level("level")
                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(name, fontSize = 13.sp, color = TextMain, modifier = Modifier.weight(1f))
                        LevelBar(lv)
                    }
                    Text(SevereText.levelLabel(lv) + "  ·  ${h.optInt("models_agreeing")} model(s) at this level",
                        fontSize = 11.sp, color = levelColour(lv))
                }
            }
            Text("Classes describe how supportive the forecast environment is. They are not chances of storms.",
                fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
        }
    }
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("TIMING · 6-HOUR PERIODS", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            p.optJSONObject("timing")?.optJSONArray("blocks").objects().forEach { b ->
                val lv = b.optJSONObject("levels") ?: JSONObject()
                val shown = lv.level("organised") ?: lv.level("development")
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(b.text("label"), fontSize = 12.sp, color = TextMain)
                        Text(b.text("horizon") + " ahead", fontSize = 10.sp, color = TextMuted)
                    }
                    LevelBar(shown)
                }
            }
            SevereText.alsoPossible(p.optJSONObject("timing")?.optJSONObject("most_important_period")?.optJSONArray("also_possible").strings())
                ?.let { Text(it, fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp) }
            Text(p.optJSONObject("timing")?.text("uncertainty", "") ?: "", fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
        }
    }
    item { Notice(simple.text("reminder", "Experimental. Follow BOM warnings.")) }
}

@Composable
private fun ValueRow(name: String, v: JSONObject?) {
    val value = v?.opt("value")
    val shown = when {
        v == null || value == null || value == JSONObject.NULL -> "—"
        value is JSONObject -> "${prettyNumber(value.number("speed_kmh"))} km/h from ${value.optInt("from_deg")}°"
        value is Number -> prettyNumber(value.toDouble(), if (value.toDouble() % 1.0 == 0.0) 0 else 1) + " " + v.optString("unit")
        else -> value.toString()
    }
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
        Text(name, fontSize = 12.sp, color = TextMuted, modifier = Modifier.weight(1.1f))
        Text(shown, fontSize = 12.sp, color = TextMain, modifier = Modifier.weight(1f))
        Text(SevereText.typeLabel(v?.optString("type")), fontSize = 10.sp,
            color = if (v?.optString("type") == "unavailable") Amber else Cyan, modifier = Modifier.weight(.8f))
    }
}

private val EVIDENCE = listOf(
    "cape" to "CAPE", "cin" to "CIN (signed)", "lifted_index" to "Lifted index", "dew_point" to "Dew point",
    "dew_point_850hpa" to "Dew point 850 hPa", "precipitable_water" to "Precipitable water",
    "lapse_rate_700_500" to "Lapse rate 700–500", "bulk_shear_0_6km" to "Bulk shear 0–6 km",
    "wind_difference_10m_500hpa" to "10 m–500 hPa wind diff.", "low_level_shear" to "Low-level shear",
    "freezing_level_agl" to "Freezing level (AGL)", "cloud_base_estimate" to "Cloud base",
    "mean_wind_850_300" to "Mean wind 850–300", "wind_700hpa" to "Wind 700 hPa",
    "vertical_velocity_700hpa" to "Vertical motion 700", "model_rain" to "Model rain"
)

private fun androidx.compose.foundation.lazy.LazyListScope.technicalView(p: JSONObject) {
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("MODELS & RUN TIMES", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            p.optJSONArray("models").objects().forEach { m ->
                val run = m.optJSONObject("run") ?: JSONObject()
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(m.text("label"), fontSize = 13.sp, color = TextMain, fontWeight = FontWeight.SemiBold)
                    if (m.optString("status") != "ok") Text("Unavailable: " + m.text("reason"), fontSize = 11.sp, color = Amber)
                    else {
                        Text(SevereText.sourceKindLabel(m.optString("source_kind")) + " · run " + SevereText.aestTime(run.optString("run_init_utc")) +
                            " · " + SevereText.runAgeText(run.number("age_hours"), if (run.isNull("stale")) null else run.optBoolean("stale")),
                            fontSize = 11.sp, color = if (run.optBoolean("stale")) Amber else TextMuted)
                        val cov = m.optJSONObject("field_coverage")
                        val missing = cov?.keys()?.asSequence()?.filter { cov.optString(it) != "complete" }?.toList().orEmpty()
                        if (missing.isNotEmpty()) Text("Not supplied: " + missing.joinToString(", ") { it.replace("_", " ") },
                            fontSize = 10.sp, color = TextMuted, lineHeight = 14.sp)
                        m.optString("note").takeIf { it.isNotBlank() && it != "null" }?.let { Text(it, fontSize = 10.sp, color = Amber) }
                    }
                }
            }
        }
    }
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("MODEL AGREEMENT", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            val a = p.optJSONObject("assessments") ?: JSONObject()
            SevereText.HAZARDS.forEach { (key, name) ->
                val by = a.optJSONObject(key)?.optJSONObject("by_model") ?: JSONObject()
                Text(name, fontSize = 12.sp, color = TextMain)
                Text(by.keys().asSequence().joinToString("  ·  ") { k ->
                    SevereText.modelShort(k) + ": " + by.optString(k)
                }, fontSize = 10.sp, color = TextMuted, lineHeight = 14.sp)
            }
            Text("The overall class is the one at least two models reach, so one model alone cannot raise it.",
                fontSize = 10.sp, color = TextMuted)
        }
    }
    p.optJSONArray("evidence").objects().forEach { e ->
        item {
            WeatherCard(Modifier.fillMaxWidth()) {
                val al = e.optJSONObject("aligned")
                Text(e.text("label").uppercase(), color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                if (al == null) Text("No hour stood out.", fontSize = 12.sp, color = TextMuted)
                else {
                    val grid = e.optJSONObject("grid")
                    Text("Same hour, same grid point: ${e.text("point")} · ${al.text("valid_time_aest").replace('T', ' ')} AEST" +
                        (grid?.let { " · grid ${prettyNumber(it.number("latitude"), 2)}, ${prettyNumber(it.number("longitude"), 2)}, ${prettyNumber(it.number("elevation_m"))} m" } ?: ""),
                        fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
                    EVIDENCE.forEach { (k, name) -> ValueRow(name, al.optJSONObject(k)) }
                }
                e.optJSONObject("centre_timed_peaks")?.optString("note")?.takeIf { it.isNotBlank() && it != "null" }?.let {
                    Notice(it)
                }
                e.optJSONObject("forcing")?.optJSONObject("z500_change_24h_m")?.let { z ->
                    val v = z.number("value")
                    if (v != null) Text("500 hPa height change next 24 h: ${prettyNumber(v)} m (calculated)" +
                        if (v < -20) " · falling, a trough may be approaching" else "", fontSize = 11.sp, color = TextMuted)
                }
                Text(e.text("field_owner", ""), fontSize = 10.sp, color = TextMuted)
            }
        }
    }
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("GEOGRAPHIC DIFFERENCES", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            p.optJSONArray("geography").objects().forEach { g ->
                val lv = g.optJSONObject("levels") ?: JSONObject()
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(g.text("name"), fontSize = 12.sp, color = TextMain)
                        Text(g.text("sector") + " · ${g.optInt("models_reporting")} model(s)", fontSize = 10.sp, color = TextMuted)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        LevelBar(lv.level("organised") ?: lv.level("development"))
                        Text("hail " + SevereText.levelLabel(lv.level("hail")).substringBefore(' ').lowercase() +
                            " · rain " + SevereText.levelLabel(lv.level("rain")).substringBefore(' ').lowercase(), fontSize = 9.sp, color = TextMuted)
                    }
                }
            }
            Text("Bars show organised-storm support at each sampled town. Model grids are about 25 km apart; local effects are not resolved.",
                fontSize = 10.sp, color = TextMuted, lineHeight = 14.sp)
        }
    }
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("OBSERVED NOW · BOM STATIONS", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            p.optJSONObject("observations")?.optJSONArray("stations").objects().forEach { o ->
                if (o.optString("status") != "ok") Text("${o.text("label")}: unavailable", fontSize = 11.sp, color = Amber)
                else {
                    val diffs = o.optJSONArray("model_comparison").objects().mapNotNull { c ->
                        c.number("dew_point_obs_minus_model_c")?.let { d ->
                            SevereText.modelShort(c.optString("model")) +
                                " " + (if (d > 0) "+" else "") + prettyNumber(d, 1)
                        }
                    }
                    Text("${o.text("label")} · ${prettyNumber(o.number("temperature_c"), 1)}° / Td ${prettyNumber(o.number("dew_point_c"), 1)}° · ${o.text("wind")}" +
                        " · gust ${prettyNumber(o.number("gust_kmh"))} · ${o.optInt("age_minutes")} min old", fontSize = 11.sp, color = TextMain)
                    if (diffs.isNotEmpty()) Text("Dew point observed minus model: " + diffs.joinToString(", "), fontSize = 10.sp, color = TextMuted)
                }
            }
            Text(p.optJSONObject("observations")?.text("note", "") ?: "", fontSize = 10.sp, color = TextMuted, lineHeight = 14.sp)
        }
    }
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("NOT AVAILABLE & LIMITATIONS", color = Amber, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            p.optJSONArray("unavailable").objects().forEach { u ->
                Text("${u.text("field")}: ${u.text("reason")}", fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
            }
            p.optJSONObject("radar")?.optJSONObject("storm_motion")?.let {
                Text("Storm motion: " + it.text("method"), fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
            }
            p.optJSONArray("method_notes").strings().forEach { Text("• $it", fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp) }
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.verificationView(v: JSONObject?, placeId: String) {
    if (v == null) { item { Notice("Verification history has not loaded.", warning = true) }; return }
    if (v.optString("status") == "not_verified_area") {
        item { Notice("Verification is recorded for Toowoomba first. Choose Toowoomba to see it.") }; return
    }
    val d1 = v.optJSONObject("by_lead")?.optJSONObject("d1")
    val e = d1?.optJSONObject("methods")?.optJSONObject("experimental_organised")?.optJSONObject("all_days")
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("IS THE METHOD IMPROVING?", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Text(SevereText.verificationHeadline(e?.optString("sample"), v.optInt("verified_days"), e?.optInt("observed_events") ?: 0),
                fontSize = 14.sp, color = TextMain, lineHeight = 20.sp)
            Text(v.text("note", ""), fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
            Text(v.optJSONObject("event_rules")?.text("note", "") ?: "", fontSize = 10.sp, color = TextMuted, lineHeight = 14.sp)
        }
    }
    listOf("d1" to "NEXT-DAY FORECASTS (13–37 h AHEAD)", "d0" to "SAME-DAY FORECASTS (0–18 h AHEAD)").forEach { (lead, title) ->
        val l = v.optJSONObject("by_lead")?.optJSONObject(lead) ?: return@forEach
        item {
            WeatherCard(Modifier.fillMaxWidth()) {
                Text(title, color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                Text("Same ${l.optInt("common_days")} days for every method", fontSize = 10.sp, color = TextMuted)
                val methods = l.optJSONObject("methods") ?: JSONObject()
                methods.keys().forEach { k ->
                    val m = methods.optJSONObject(k) ?: return@forEach
                    val s = m.optJSONObject("common_days") ?: JSONObject()
                    Column {
                        Text(m.text("label"), fontSize = 12.sp, color = TextMain)
                        Text("Hits ${s.optInt("hits")} · misses ${s.optInt("misses")} · false alarms ${s.optInt("false_alarms")} · correct no ${s.optInt("correct_negatives")}" +
                            "  |  POD ${SevereText.ratio(s.number("pod"))} · FAR ${SevereText.ratio(s.number("far"))} · CSI ${SevereText.ratio(s.number("csi"))}",
                            fontSize = 10.sp, color = TextMuted, lineHeight = 14.sp)
                    }
                }
                l.optJSONObject("timing_error_hours")?.let { t ->
                    if (t.optInt("cases") > 0) Text("Timing: events ${prettyNumber(t.number("mean_signed"), 1)} h from the forecast peak on average (${t.optInt("cases")} cases)",
                        fontSize = 11.sp, color = TextMuted)
                }
            }
        }
    }
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("PREVIOUS PREDICTIONS & OUTCOMES", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            val recent = v.optJSONArray("recent").objects()
            if (recent.isEmpty()) Text("None stored yet. The first records are written at 5:30 am and 11 am AEST.", fontSize = 12.sp, color = TextMuted)
            recent.take(14).forEach { r ->
                val lv = r.optJSONObject("levels") ?: JSONObject()
                val obs = if (r.isNull("observed")) "outcome pending" else if (r.optInt("observed") == 1) "SEVERE OBSERVED" else "no severe event"
                Text("${r.text("valid_day_aest")} (${if (r.optString("lead") == "d0") "same day" else "day before"}) · " +
                    SevereText.levelLabel(lv.level("organised")) + " → " + obs +
                    (r.number("max_gust_kmh")?.let { " · max gust ${prettyNumber(it)} km/h ${r.text("max_gust_station", "")}" } ?: ""),
                    fontSize = 11.sp, color = if (obs == "SEVERE OBSERVED") Amber else TextMain, lineHeight = 16.sp)
            }
        }
    }
    item {
        WeatherCard(Modifier.fillMaxWidth()) {
            Text("FORECAST ERRORS · MODELS VS BOM STATION", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            val errs = v.optJSONArray("model_errors").objects()
            if (errs.isEmpty()) Text("No model error records in this window.", fontSize = 12.sp, color = TextMuted)
            errs.forEach { m ->
                Text(m.text("model") + " · ${m.optInt("days")} days · temp ${prettyNumber(m.number("temp_mae_c"), 1)} °C · gust ${prettyNumber(m.number("gust_mae_kmh"), 1)} km/h · rain ${prettyNumber(m.number("rain_abs_error_mm"), 1)} mm",
                    fontSize = 11.sp, color = TextMain)
            }
            Text("Mean absolute errors from archived model runs against BOM readings.", fontSize = 10.sp, color = TextMuted)
        }
    }
}

/** The warning feed's items and whether it was checked successfully, as the banner reads them. */
fun warningItems(data: WeatherUiState): Pair<List<SevereText.WarningItem>, Boolean> {
    val p = data.warnings.payload
    val feedOk = p != null && !p.optString("status").startsWith("unavailable") && (!p.has("feed_ok") || p.optBoolean("feed_ok"))
    val items = p?.optJSONArray("warnings").objects().map { w ->
        SevereText.WarningItem(w.text("title", ""), w.optString("summary"),
            w.optString("regional_screen") == "possible_regional_match", w.optString("validity"),
            if (w.isNull("issued_utc")) "" else w.optString("issued_utc"),
            w.optString("relevance").takeIf { it.isNotBlank() } ?: if (w.optString("regional_screen") == "possible_regional_match") "possible_regional" else null,
            if (w.has("active")) w.optBoolean("active") else null)
    }
    return items to (feedOk || p == null && data.warnings.error == null)
}

/** The Now screen's warnings line: what the feeds showed, when they were checked, never an all-clear. */
fun warningStatus(data: WeatherUiState): String? {
    if (data.warnings.payload == null && data.warnings.error == null) return null   // not loaded yet
    val (items, ok) = warningItems(data)
    val checked = if (data.warnings.receivedMs > 0) au.com.seqweather.intelligence.data.WeatherRepository.timeAest(data.warnings.receivedMs).replace("AM", "am").replace("PM", "pm") else null
    return SevereText.warningStatusLine(items, ok && data.warnings.payload != null, data.place.label, checked, data.warnings.isCached)
}

/** A compact banner for an active warning relevant to this place, at any hour. Full details stay on Alerts. */
@Composable
fun ActiveWarningsPanel(data: WeatherUiState, openWarnings: () -> Unit) {
    val (items, ok) = warningItems(data)
    val b = SevereText.banner(items, ok, data.place.label) ?: return
    val colour = when (b.kind) { SevereText.BannerKind.LOCAL -> Red; SevereText.BannerKind.REGIONAL -> Amber; else -> TextMuted }
    androidx.compose.material3.Surface(
        modifier = Modifier.fillMaxWidth().clickable { openWarnings() },
        shape = RoundedCornerShape(16.dp), color = colour.copy(alpha = .12f),
        border = androidx.compose.foundation.BorderStroke(1.dp, colour.copy(alpha = .45f))) {
        Row(Modifier.padding(horizontal = 14.dp, vertical = 11.dp), verticalAlignment = Alignment.CenterVertically) {
            Icon(Icons.Filled.WarningAmber, contentDescription = null, tint = colour, modifier = Modifier.size(22.dp))
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Text(b.headline, color = TextMain, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, lineHeight = 19.sp)
                Text(b.detail, color = TextMuted, fontSize = 12.sp, lineHeight = 16.sp)
            }
            Icon(Icons.Filled.ArrowForward, contentDescription = "Open alerts", tint = colour)
        }
    }
}
