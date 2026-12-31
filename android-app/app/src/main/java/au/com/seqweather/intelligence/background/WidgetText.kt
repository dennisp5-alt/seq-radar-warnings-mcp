package au.com.seqweather.intelligence.background

import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.roundToInt

// Plain rules for background updates, widgets and warning alerts, kept free of Android for unit tests.

enum class RefreshInterval(val minutes: Long, val label: String) {
    OFF(0, "Off"), HALF_HOUR(30, "30 min"), HOUR(60, "1 hour");
    companion object {
        /** [fallback] applies when nothing was chosen yet: every 30 minutes, or Off in the DWIE Preview test app. */
        fun fromName(name: String?, fallback: RefreshInterval = HALF_HOUR) = entries.firstOrNull { it.name == name } ?: fallback
    }
}

data class WidgetInputs(
    val nowMs: Long,
    val placeLabel: String,
    val tempC: Double?,
    val rainMm: Double?,
    val observedMs: Long?,
    val warningsKnown: Boolean,
    val warningMatches: Int,
    val forecastDayLabel: String?,
    val bomPrecis: String?,
    val bomChance: Int?,
    val bomMax: Int?,
    val bomMin: Int?,
    val updatedMs: Long
)

data class WidgetContent(
    val temp: String,
    val rain: String,
    val warnings: String,
    val warningAlert: Boolean,
    val forecast: String,
    val forecastDetail: String,
    val footer: String,
    val stale: Boolean
)

/** An observation older than this is shown as old, not current. */
const val OBSERVATION_OLD_MS = 90 * 60_000L

private val ZONE: ZoneId = ZoneId.of("Australia/Brisbane")
fun clockAest(ms: Long): String = DateTimeFormatter.ofPattern("h:mm a", Locale.US).withZone(ZONE)
    .format(Instant.ofEpochMilli(ms)).replace("AM", "am").replace("PM", "pm")

fun widgetContent(i: WidgetInputs): WidgetContent {
    val stale = i.observedMs == null || i.nowMs - i.observedMs > OBSERVATION_OLD_MS
    val temp = i.tempC?.let { "${it.roundToInt()}°" } ?: "—"
    val rain = i.rainMm?.let { "Rain since 9am ${if (it == 0.0) "0" else "%.1f".format(Locale.US, it)} mm" } ?: "Rain since 9am —"
    // Never an all-clear: only how many feed entries match the area, or that it is unknown.
    val (warnings, alert) = when {
        !i.warningsKnown -> "Warnings unknown · check BOM" to false
        i.warningMatches == 1 -> "⚠ 1 warning for this area" to true
        i.warningMatches > 1 -> "⚠ ${i.warningMatches} warnings for this area" to true
        else -> "No matched warnings" to false
    }
    val forecast = if (i.bomPrecis != null) (i.forecastDayLabel?.let { "$it: " } ?: "") + i.bomPrecis
        else "BOM forecast unavailable"
    val detail = listOfNotNull(
        i.bomChance?.let { "$it% rain" },
        i.bomMax?.let { "max $it°" },
        i.bomMin?.let { "min $it°" }
    ).joinToString(" · ")
    val observed = i.observedMs?.let { "obs ${clockAest(it)}" + if (stale) " (old)" else "" } ?: "no observation"
    val footer = "${i.placeLabel} · $observed" + if (i.updatedMs > 0) " · checked ${clockAest(i.updatedMs)}" else ""
    return WidgetContent(temp, rain, warnings, alert, forecast, detail, footer, stale)
}

/**
 * Matched warnings not seen before. The first check only records what is already current,
 * so turning alerts on never sends a burst of old warnings.
 */
fun newWarnings(current: List<String>, seen: Set<String>, initialised: Boolean): List<String> =
    if (!initialised) emptyList() else current.filter { it !in seen }

/**
 * Warning data older than this is shown as unknown on the widget, never as "No matched warnings" (safeguard from the
 * 18 Dec 2026 warning-display safety proposal, carried into the maintenance line on 31 Dec 2026).
 */
const val WARNINGS_CURRENT_MS = 90 * 60_000L

/**
 * Whether the widget may state a warning count: the feed was checked successfully (no status starting "unavailable",
 * not "error" or empty, feed_ok not false) and recently. Anything else is "Warnings unknown". The Worker reports a
 * total feed failure as "unavailable_not_all_clear" with an empty list, which must never read as no warnings.
 */
fun warningsCurrent(status: String?, feedOk: Boolean?, receivedMs: Long, nowMs: Long): Boolean =
    status != null && status !in setOf("", "error") && !status.startsWith("unavailable") && feedOk != false &&
        receivedMs > 0 && nowMs - receivedMs in 0 until WARNINGS_CURRENT_MS
