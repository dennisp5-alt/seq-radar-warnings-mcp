package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.data.FeedData
import org.json.JSONArray
import org.json.JSONObject

/** Wording for the Forecast Accuracy section. Plain functions so they can be unit tested. */
object AccuracyText {
    val HAZARDS = linkedMapOf("development" to "Thunderstorms", "organised" to "Severe storms", "hail" to "Large hail",
        "wind" to "Damaging wind", "rain" to "Heavy rain")
    val MODELS = linkedMapOf("ecmwf_ifs025" to "ECMWF", "ncep_gfs_seamless" to "GFS", "dwd_icon_global" to "ICON", "ukmo_global_deterministic_10km" to "UKMO")
    val LEVELS = listOf("Limited evidence", "Some supportive ingredients", "Elevated potential", "Strongly supportive environment")

    fun counts(s: JSONObject): String =
        "${s.optInt("hits")} hit${if (s.optInt("hits") == 1) "" else "s"} · ${s.optInt("misses")} missed · " +
            "${s.optInt("false_alarms")} false alarm${if (s.optInt("false_alarms") == 1) "" else "s"} · ${s.optInt("correct_negatives")} correct no-event"

    /** Scores only when the sample allows; otherwise how far the sample is from the minimum. */
    fun scoreLine(s: JSONObject, minCases: Int, minEvents: Int): String =
        if (s.optString("status") != "provisional")
            "Insufficient evidence: ${s.optInt("cases")} of $minCases cases, ${s.optInt("observed_events")} of $minEvents observed events"
        else listOf("POD" to "pod", "FAR" to "far", "CSI" to "csi", "Bias" to "bias")
            .joinToString(" · ") { (l, k) -> "$l " + String.format(java.util.Locale.US, "%.2f", s.optDouble(k)) } + " (provisional)"

    /** Observed outcome: true, false or unknown, never assumed. */
    fun observed(o: JSONObject?): String = when {
        o == null || o.isNull("observed") -> "unknown"
        o.optBoolean("observed") -> "observed"
        else -> "not observed"
    }

    fun level(v: Int?): String = if (v == null || v < 0 || v > 3) "not available" else LEVELS[v]

    fun timing(t: JSONObject?): String = when (t?.optString("status")) {
        "scored" -> t.optDouble("signed_hours").let { h -> if (h == 0.0) "Inside the forecast peak period" else
            String.format(java.util.Locale.US, "%s%.1f h %s the forecast peak period", if (h > 0) "+" else "", h, if (h > 0) "after" else "before") }
        "no_measured_event" -> "No measured severe event to time"
        "approximate_not_scored" -> "Event time approximate: not scored"
        else -> "Outcome pending"
    }

    fun modelCell(m: JSONObject?, units: String): String = if (m == null || m.optInt("days") == 0) "no scored days" else
        String.format(java.util.Locale.US, "MAE %.1f %s · bias %+.1f · %d day%s", m.optDouble("mae"), units, m.optDouble("bias"), m.optInt("days"), if (m.optInt("days") == 1) "" else "s")

    fun ranking(r: JSONObject?): String = when (r?.optString("status")) {
        "provisional" -> "Provisional order: " + (0 until (r.optJSONArray("ranking")?.length() ?: 0))
            .joinToString(" < ") { MODELS[r.getJSONArray("ranking").getJSONObject(it).optString("model")] ?: "?" }
        else -> "Not ranked: ${r?.optInt("days") ?: 0} of ${r?.optInt("needed") ?: 7} days with identical samples"
    }
}

private fun JSONArray?.objs(): List<JSONObject> = if (this == null) emptyList() else (0 until length()).mapNotNull { optJSONObject(it) }

@Composable
private fun Pill(text: String, colour: Color) = StatusPill(text, colour)

@Composable
private fun Chips(options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { (k, label) ->
            FilterChip(selected = selected == k, onClick = { onSelect(k) }, label = { Text(label, fontSize = 12.sp) },
                colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Cyan, selectedLabelColor = Ink, labelColor = TextMuted))
        }
    }
}

@Composable
private fun Bar(fraction: Double?) {
    Box(Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(6.dp)).background(TextMuted.copy(alpha = .18f))) {
        if (fraction != null) Box(Modifier.fillMaxWidth(fraction.toFloat().coerceIn(0f, 1f)).fillMaxHeight().background(Teal))
    }
}

/**
 * Forecast Accuracy: at a glance, severe-weather scores, model comparison, review, the 16 Nov case and
 * evidence quality. Every number comes from /api/accuracy; nothing is placeholder.
 */
fun LazyListScope.accuracySection(feed: FeedData, case: FeedData, view: Int, onView: (Int) -> Unit,
                                  lead: String, onLead: (String) -> Unit, source: String, onSource: (String) -> Unit) {
    val p = feed.payload
    item { SectionHeading("Forecast accuracy", "VERIFICATION · TOOWOOMBA") }
    item { FeedIndicator(feed) }
    // The report is Toowoomba's whichever place is selected; say so before any number.
    item {
        val scope = feed.payload?.optJSONObject("scope")
        Notice((scope?.optString("label")?.takeIf { it.isNotBlank() } ?: "Toowoomba verification only") + ". " +
            (scope?.optString("note")?.takeIf { it.isNotBlank() } ?: "Every score here is for Toowoomba. It is not a measure of accuracy for any other place."))
    }
    if (p == null || p.optString("status") !in setOf("ok", "no_records_yet")) {
        item { Notice(feed.error ?: "Accuracy report unavailable" + (p?.optString("status")?.let { " ($it)" } ?: "") + ".", warning = true) }
        return
    }
    val g = p.optJSONObject("at_a_glance") ?: JSONObject()
    val crit = g.optJSONObject("criteria") ?: JSONObject()
    val minCases = crit.optInt("min_cases", 30); val minEvents = crit.optInt("min_events", 5)
    item {
        WeatherCard {
            Text("AT A GLANCE", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp)
            Row {
                Metric("Archived forecasts", g.optInt("archived_forecasts").toString(), modifier = Modifier.weight(1f))
                Metric("Verified", g.optInt("verified_forecasts").toString(), modifier = Modifier.weight(1f), colour = Teal)
            }
            Row {
                Metric("Awaiting outcome", g.optInt("awaiting_outcome").toString(), modifier = Modifier.weight(1f))
                Metric("Days of station data", g.optInt("observation_days").toString(), modifier = Modifier.weight(1f))
            }
            val s = g.optJSONObject("storm_forecasts") ?: JSONObject()
            HorizontalDivider(color = Edge)
            Text("Thunderstorm forecasts, same day", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
            Text(AccuracyText.counts(s), fontSize = 13.sp, color = TextMain)
            Pill(if (s.optString("status") == "provisional") "PROVISIONAL" else "INSUFFICIENT EVIDENCE", if (s.optString("status") == "provisional") Teal else Amber)
        }
    }
    item {
        ScrollableTabRow(selectedTabIndex = view, containerColor = Panel, contentColor = Cyan, edgePadding = 0.dp,
            modifier = Modifier.clip(RoundedCornerShape(14.dp))) {
            listOf("Severe", "Models", "Review", "Case study", "Evidence").forEachIndexed { i, label ->
                Tab(selected = view == i, onClick = { onView(i) }, text = { Text(label, fontSize = 13.sp, color = if (view == i) Cyan else TextMuted) })
            }
        }
    }
    when (view) {
        0 -> severeView(p, lead, onLead, source, onSource, minCases, minEvents)
        1 -> modelsView(p, lead, onLead)
        2 -> reviewView(p)
        3 -> caseView(case.payload)
        else -> evidenceView(p)
    }
    item { diagnosticsCard(p) }
}

private fun LazyListScope.severeView(p: JSONObject, lead: String, onLead: (String) -> Unit, source: String, onSource: (String) -> Unit, minCases: Int, minEvents: Int) {
    val l = p.optJSONObject("severe")?.optJSONObject(lead) ?: return
    item { Chips(listOf("d0" to "Same day", "d1" to "Next day"), lead, onLead) }
    item { Chips(listOf("observed" to "Against observed", "warned" to "Against warnings"), source, onSource) }
    item {
        Notice(if (source == "observed") "Observed = BOM measurements and reports. Unknown outcomes are skipped, never counted as correct."
        else "Compared with BOM severe thunderstorm warnings for the area. A warning is not proof that severe weather occurred.")
    }
    item {
        WeatherCard {
            Text("${l.optString("label").uppercase()} · ${l.optInt("records")} ARCHIVED", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            AccuracyText.HAZARDS.forEach { (k, label) ->
                val s = l.optJSONObject("hazards")?.optJSONObject(k)?.optJSONObject(source) ?: return@forEach
                HorizontalDivider(color = Edge)
                Text(label, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                Text(AccuracyText.counts(s), fontSize = 12.sp, color = TextMain)
                Text(AccuracyText.scoreLine(s, minCases, minEvents), fontSize = 12.sp, color = if (s.optString("status") == "provisional") Teal else Amber, lineHeight = 17.sp)
            }
        }
    }
    item {
        val t = l.optJSONObject("timing") ?: JSONObject()
        WeatherCard {
            Text("TIMING OF THE PEAK PERIOD", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Text("${t.optInt("scored_cases")} case(s) with a measured event time" + (t.optJSONArray("cases")?.let { a ->
                if (a.length() == 0) "" else ": " + (0 until a.length()).joinToString(", ") { String.format(java.util.Locale.US, "%+.1f h", a.optDouble(it)) } } ?: "") + ".",
                fontSize = 13.sp, lineHeight = 18.sp)
            Text(if (t.optString("status") == "provisional") String.format(java.util.Locale.US, "Mean %+.1f h, mean absolute %.1f h.", t.optDouble("mean_signed_hours"), t.optDouble("mean_absolute_hours"))
                else "Insufficient evidence for an average. Eyewitness and approximate times are not scored.", fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
        }
    }
}

private fun LazyListScope.modelsView(p: JSONObject, lead: String, onLead: (String) -> Unit) {
    item { Chips(listOf("d0" to "Same day", "d1" to "Next day"), lead, onLead) }
    item { Notice("ECMWF, GFS, ICON and UKMO at the Toowoomba station, compared only on hours every model has. Rainfall uses the 9 am rainfall day after it closes.") }
    listOf("temperature" to "TEMPERATURE", "gust" to "WIND GUST", "rainfall_day" to "RAINFALL · 9 AM DAY").forEach { (v, title) ->
        val m = p.optJSONObject("models")?.optJSONObject("$lead:$v") ?: return@forEach
        item {
            WeatherCard {
                Text("$title (${m.optString("units")})", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                AccuracyText.MODELS.forEach { (k, label) ->
                    Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
                        Text(label, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.width(64.dp))
                        Text(AccuracyText.modelCell(m.optJSONObject("models")?.optJSONObject(k), m.optString("units")), fontSize = 12.sp, color = TextMain, modifier = Modifier.weight(1f))
                    }
                }
                Text(AccuracyText.ranking(m.optJSONObject("ranking")), fontSize = 12.sp, color = if (m.optJSONObject("ranking")?.optString("status") == "provisional") Teal else Amber, lineHeight = 17.sp)
            }
        }
    }
}

private fun LazyListScope.reviewView(p: JSONObject) {
    val list = p.optJSONArray("review").objs()
    if (list.isEmpty()) { item { Notice("No archived forecasts yet.") }; return }
    list.take(20).forEach { c ->
        item {
            WeatherCard {
                Text("${c.optString("day")} · ${if (c.optString("lead") == "d0") "SAME DAY" else "NEXT DAY"}", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                val o = c.optJSONObject("outcomes")
                AccuracyText.HAZARDS.forEach { (k, label) ->
                    val lv = c.optJSONObject("levels")?.let { if (it.isNull(k)) null else it.optInt(k) }
                    val oo = o?.optJSONObject(k)
                    Text("$label: forecast ${AccuracyText.level(lv).lowercase()} · " + (if (o == null) "outcome pending" else AccuracyText.observed(oo)) +
                        (if (oo?.optBoolean("warned") == true) " · BOM warning" else ""), fontSize = 12.sp, color = TextMain, lineHeight = 17.sp)
                }
                Text(AccuracyText.timing(c.optJSONObject("timing")) + (c.optJSONArray("tied_peak_blocks")?.let { " · peak tied across ${it.length()} blocks" } ?: ""),
                    fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
            }
        }
    }
}

private fun LazyListScope.caseView(c: JSONObject?) {
    if (c == null || c.optString("status") != "ok") { item { Notice("Case study has not loaded.", warning = true) }; return }
    item {
        WeatherCard {
            Text(c.optString("title"), fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
            Pill("LOCAL REPORTED EVENT", Amber)
            Text(c.optString("label"), fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
            c.optJSONArray("assessment").objs().forEach { a ->
                HorizontalDivider(color = Edge)
                Text((AccuracyText.HAZARDS[a.optString("hazard")] ?: "Timing") + " — " + a.optString("result"), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, lineHeight = 18.sp)
                Text("Forecast: " + a.optString("forecast"), fontSize = 12.sp, color = TextMain, lineHeight = 17.sp)
                Text("Observed: " + a.optString("observed"), fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
            }
        }
    }
    item {
        WeatherCard {
            Text("FINDINGS", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            c.optJSONArray("findings").objs().forEach { f ->
                Text(f.optString("title"), fontSize = 13.sp, fontWeight = FontWeight.SemiBold, lineHeight = 18.sp)
                Text(f.optString("evidence"), fontSize = 12.sp, color = TextMain, lineHeight = 17.sp)
                Text(f.optString("status"), fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
            }
        }
    }
    item {
        WeatherCard {
            Text("EVIDENCE", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            c.optJSONObject("measured")?.optJSONArray("facts")?.let { a -> (0 until a.length()).forEach { Text("• Measured: " + a.optString(it), fontSize = 12.sp, lineHeight = 17.sp) } }
            c.optJSONArray("reports").objs().forEach { r ->
                Text("• " + r.optString("verification").replace('_', ' ').replaceFirstChar { it.uppercase() } + " (" + r.optString("confidence") + "): " + r.optString("description"),
                    fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
            }
            c.optJSONArray("not_scored")?.let { a -> (0 until a.length()).forEach { Text("Not scored: " + a.optString(it), fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp) } }
        }
    }
}

private fun LazyListScope.evidenceView(p: JSONObject) {
    val q = p.optJSONObject("evidence_quality") ?: return
    item {
        WeatherCard {
            Text("BOM STATION COVERAGE", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            Text("${q.optInt("area_stations")} stations within about 80 km count for Toowoomba; the rest are archived for other areas.", fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
            q.optJSONArray("stations").objs().forEach { s ->
                val cov = if (s.isNull("coverage")) null else s.optDouble("coverage")
                Text(s.optString("label", s.optString("station")) + (if (s.optBoolean("in_area")) " · Toowoomba area" else "") + " · ${s.optInt("readings")} readings" +
                    (cov?.let { " · ${Math.round(it * 100)}%" } ?: "") + (if (s.optInt("flagged") > 0) " · ${s.optInt("flagged")} flagged" else ""),
                    fontSize = 12.sp, lineHeight = 17.sp)
                Bar(cov)
            }
            val w = q.optJSONObject("warning_feed") ?: JSONObject()
            Text("Warning feed: ${w.optInt("checks")} checks over ${w.optInt("days")} days, ${w.optInt("failures")} failed. Days with fewer than 24 checks: ${w.optInt("days_under_24_checks")}.",
                fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
        }
    }
    item {
        WeatherCard {
            Text("HOW TO READ THIS", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
            q.optJSONArray("notes")?.let { a -> (0 until a.length()).forEach { Text("• " + a.optString(it), fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp) } }
        }
    }
}

@Composable
private fun diagnosticsCard(p: JSONObject) {
    WeatherCard {
        Text("RECURRING ERRORS", color = Cyan, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
        p.optJSONArray("diagnostics").objs().forEach { d ->
            val n = d.optInt("count")
            Text(d.optString("title") + if (n == 0) ": not seen" else ": $n case(s), " + if (d.optString("status") == "repeated_pattern") "repeated" else "too few to call a pattern",
                fontSize = 12.sp, color = if (n == 0) TextMuted else TextMain, lineHeight = 17.sp)
        }
        p.optJSONObject("proposals")?.optJSONArray("candidates").objs().forEach { c ->
            HorizontalDivider(color = Edge)
            Text("Proposal: " + c.optString("title"), fontSize = 12.sp, fontWeight = FontWeight.SemiBold, lineHeight = 17.sp)
            Text(c.optString("result"), fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
        }
    }
}
