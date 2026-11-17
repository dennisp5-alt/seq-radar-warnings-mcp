package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.data.FeedData
import org.json.JSONObject

/**
 * Phase 5A: extra model fields (precipitable water, wet-bulb, ICON convective cloud, freezing level,
 * ECMWF precipitation type, convective share). Values only, each with its model; nothing is graded.
 */
object AtmosText {
    /** One row of the day card: label, the summary key, the Open-Meteo field that decides availability, and how to format. */
    data class Row(val label: String, val key: String, val field: String, val format: (JSONObject) -> String?)

    private fun value(o: JSONObject?, key: String): Double? =
        o?.optJSONObject(key)?.let { it.optDouble("value", Double.NaN) }?.takeIf { it.isFinite() }

    fun mm(x: Double) = "${Math.round(x)} mm"
    fun celsius(x: Double) = "${Math.round(x)} °C"
    fun km(metres: Double) = String.format(java.util.Locale.US, "%.1f km", metres / 1000.0)

    val ROWS = listOf(
        Row("Precipitable water · highest", "tcwv_max", "total_column_integrated_water_vapour") { s -> value(s, "tcwv_max")?.let(::mm) },
        Row("Wet-bulb temperature · highest", "wet_bulb_max", "wet_bulb_temperature_2m") { s -> value(s, "wet_bulb_max")?.let(::celsius) },
        Row("Convective cloud · hours", "convective_cloud_hours", "convective_cloud_base") { s ->
            if (s.isNull("convective_cloud_hours")) null else "${s.optInt("convective_cloud_hours")} of ${s.optInt("hours")} h" },
        Row("Convective cloud top · highest", "conv_top_max", "convective_cloud_top") { s ->
            if (!s.isNull("convective_cloud_hours") && s.optInt("convective_cloud_hours") == 0) "none" else value(s, "conv_top_max")?.let(::km) },
        Row("Freezing level · lowest", "freezing_level_min", "freezing_level_height") { s -> value(s, "freezing_level_min")?.let(::km) },
        Row("Share from convective showers", "showers_share", "showers") { s ->
            when {
                !s.isNull("showers_share") -> "${s.optInt("showers_share")}%"
                !s.isNull("precip_total_mm") && s.optDouble("precip_total_mm") < 0.1 -> "no precipitation"
                else -> null
            } },
        Row("Precipitation type", "ptype_hours", "precipitation_type") { s ->
            val p = s.optJSONObject("ptype_hours") ?: return@Row null
            if (p.length() == 0) "no precipitation" else p.keys().asSequence().joinToString(", ") { "$it ${p.optInt(it)} h" } }
    )

    /**
     * The cell for one model: "not supplied" when the model has no values for the field (never shown as
     * zero), "not split" for ECMWF showers, "—" when supplied but missing in this period.
     */
    fun cell(availability: String?, formatted: String?): String = when (availability) {
        "not_supplied" -> "not supplied"
        "not_split" -> "not split"
        else -> formatted ?: "—"
    }

    /** "ECMWF 35 mm · GFS 40 mm · ICON not supplied". Models that are unavailable are named as such. */
    fun rowLine(row: Row, models: List<Pair<String, Pair<String?, JSONObject?>>>): String =
        models.joinToString(" · ") { (label, v) ->
            val (avail, summary) = v
            "$label " + if (summary == null) "unavailable" else cell(avail, row.format(summary))
        }

    /** Day sections still current in Brisbane: a saved copy from before midnight drops its old "today". */
    fun currentSections(payload: JSONObject?, todayAest: String): List<JSONObject> =
        listOfNotNull(payload?.optJSONObject("today"), payload?.optJSONObject("tomorrow"))
            .filter { it.optString("date_aest") >= todayAest }

    /** "TODAY · MONDAY 16 NOVEMBER", the same date style as the Now screen. */
    fun heading(title: String, dateAest: String): String {
        val d = runCatching { java.time.LocalDate.parse(dateAest) }.getOrNull()
            ?: return "${title.uppercase()} · $dateAest"
        val text = d.format(java.time.format.DateTimeFormatter.ofPattern("EEEE d MMMM", java.util.Locale("en", "AU")))
        return "${title.uppercase()} · ${text.uppercase()}"
    }

    private fun clock(iso: String?): String? = iso?.takeIf { it.isNotBlank() && it != "null" }?.let {
        runCatching { au.com.seqweather.intelligence.data.WeatherRepository.timeAest(java.time.Instant.parse(it).toEpochMilli()) }.getOrNull()
    }

    /**
     * When the data was retrieved and whether it is a fallback copy (server field "retrieval").
     * Live: "Retrieved 6:42 pm". Last good: the time, its age and why the update failed.
     */
    fun retrievalLine(p: JSONObject?): String? {
        val r = p?.optJSONObject("retrieval") ?: return null
        val at = clock(r.optString("retrieved_utc"))
        return when (r.optString("mode")) {
            "live" -> at?.let { "Retrieved $it" }
            "last_good" -> "Showing the last good copy, retrieved ${at ?: "earlier"} (${r.optInt("age_minutes")} min ago). " +
                "The latest update did not complete: " + shortReason(r.optString("reason")) + "."
            "none" -> "No data in the last ${r.optInt("max_age_minutes", 180) / 60} hours" + (at?.let { " (last retrieved $it)" } ?: "") +
                ". " + shortReason(r.optString("reason")) + "."
            else -> null
        }
    }

    /** Models filled in from the last good copy because this update lacked them. */
    fun cachedModelsLine(p: JSONObject?): String? {
        if (p?.optJSONObject("retrieval")?.optString("mode") != "live") return null
        val arr = p.optJSONArray("models") ?: return null
        val cached = (0 until arr.length()).mapNotNull { arr.optJSONObject(it) }.filter { it.optBoolean("from_cache") && it.optString("status") == "ok" }
        if (cached.isEmpty()) return null
        return cached.joinToString("; ") { m -> m.optString("label") + " from the copy retrieved " + (clock(m.optString("fetched_utc")) ?: "earlier") } +
            " (missing from the latest update)."
    }

    fun shortReason(reason: String?): String = when {
        reason.isNullOrBlank() -> "reason not given"
        reason.contains("recently slow") -> "Open-Meteo was slow a few minutes ago, so updates pause for up to 5 minutes"
        reason.contains("timeout", true) || reason.contains("timed out", true) -> "Open-Meteo did not answer in time"
        else -> reason.take(120)
    }

    /** Message for a manual retry the server refused (at most one per minute). */
    fun refreshRefused(p: JSONObject?): String? {
        val r = p?.optJSONObject("refresh") ?: return null
        return if (r.optBoolean("accepted", true)) null else "Updated less than a minute ago. Try again in ${r.optInt("retry_after_s", 60)} s."
    }

    fun showRetry(feed: au.com.seqweather.intelligence.data.FeedData): Boolean {
        val p = feed.payload ?: return true
        return feed.isCached || p.optString("status") == "unavailable" || p.optJSONObject("retrieval")?.optString("mode") == "last_good"
    }

    fun runLine(models: List<JSONObject>): String? {
        val bits = models.mapNotNull { m ->
            val run = m.optJSONObject("run")?.optString("run_init_utc")?.takeIf { it.isNotBlank() && it != "null" } ?: return@mapNotNull null
            "${m.optString("label")} ${formatUtc(run)}"
        }
        return if (bits.isEmpty()) null else "Model runs: " + bits.joinToString(" · ")
    }
}

/** Rows for the Models screen. */
@Composable
fun AtmosphereSection(feed: FeedData, todayAest: String, onRetry: (() -> Unit)? = null, retrying: Boolean = false) {
    val p = feed.payload
    val retry: @Composable () -> Unit = {
        if (onRetry != null && AtmosText.showRetry(feed)) {
            androidx.compose.material3.OutlinedButton(onClick = onRetry, enabled = !retrying) {
                Text(if (retrying) "Checking…" else "Try again", fontSize = 13.sp)
            }
            AtmosText.refreshRefused(p)?.let { Text(it, fontSize = 11.sp, color = TextMuted) }
        }
    }
    if (p == null) { Notice(feed.error ?: "Extra model fields unavailable.", warning = true); retry(); return }
    val models = (0 until (p.optJSONArray("models")?.length() ?: 0)).mapNotNull { p.optJSONArray("models")?.optJSONObject(it) }
    if (p.optString("status") == "unavailable") {
        Notice("Extra model fields are temporarily unavailable. " + (AtmosText.retrievalLine(p)
            ?: (p.optJSONArray("errors")?.optString(0)?.let { AtmosText.shortReason(it) + "." } ?: "")), warning = true)
        retry()
        return
    }
    AtmosText.retrievalLine(p)?.let { line ->
        val fallback = p.optJSONObject("retrieval")?.optString("mode") == "last_good"
        if (fallback) Notice(line, warning = true) else Text(line, fontSize = 11.sp, color = TextMuted)
    }
    AtmosText.cachedModelsLine(p)?.let { Text(it, fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp) }
    if (feed.isCached) feed.error?.let { Text(it, fontSize = 11.sp, color = TextMuted) }
    retry()
    Notice("Descriptive model output only. These fields are not a risk level and do not change the severe assessment. \"Not supplied\" means the model has no such field.")
    for (section in AtmosText.currentSections(p, todayAest)) {
        WeatherCard {
            Text(AtmosText.heading(section.optString("title"), section.optString("date_aest")), fontSize = 11.sp,
                fontWeight = FontWeight.Bold, color = Cyan, letterSpacing = 1.5.sp)
            val lines = section.optJSONArray("lines")
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                for (i in 0 until (lines?.length() ?: 0)) Text(lines!!.optString(i), fontSize = 14.sp, color = TextMain, lineHeight = 20.sp)
            }
            val perModel = (0 until (section.optJSONArray("models")?.length() ?: 0)).mapNotNull { section.optJSONArray("models")?.optJSONObject(it) }
            for (row in AtmosText.ROWS) {
                val cells = models.map { m ->
                    val label = m.optString("label")
                    val summary = perModel.firstOrNull { it.optString("label") == label }?.optJSONObject("summary")
                    label to (m.optJSONObject("fields")?.optString(row.field) to summary)
                }
                // A row no model supplies is left out rather than shown as a line of gaps.
                if (cells.all { it.second.first == "not_supplied" || it.second.second == null }) continue
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(row.label.uppercase(), fontSize = 10.sp, color = TextMuted, letterSpacing = 1.sp)
                    Text(AtmosText.rowLine(row, cells), fontSize = 13.sp, color = TextMain, lineHeight = 18.sp)
                }
            }
        }
    }
    AtmosText.runLine(models)?.let { Text(it, fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp) }
    Text("Precipitable water: 1 kg/m² = 1 mm. Cloud heights and freezing level are above sea level (Toowoomba is about 600–700 m). " +
        "Convective cloud comes from ICON's convection scheme; precipitation type from ECMWF only, which has no hail category.",
        fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
}
