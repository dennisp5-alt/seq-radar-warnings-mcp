package au.com.seqweather.intelligence.data

import org.json.JSONObject
import java.time.Duration
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZonedDateTime

/**
 * Which station measured what on the Now screen's observation card (server PR #47 and #52).
 *
 * - A whole-station fallback (`fallback.active`) means every reading came from another station: the card's station
 *   line names that station instead of the place's built-in label.
 * - A field fallback (`field_fallbacks.rain_since_9am_mm`) means only the rain value came from another station: it is
 *   shown with that station's own name and reading time, and only when the main station's own rain value is missing.
 *
 * The app repeats the server's safeguards, because a saved copy of the response can be shown later: another station's
 * rain is shown only while its reading is at most 90 minutes old, not in the future, and in the same 9 am rain period
 * as now and as the main station's reading. A missing value is never shown as zero.
 */
object ObservationRules {
    const val ALT_RAIN_MAX_AGE_MINUTES = 90L
    private val NINE: LocalTime = LocalTime.of(9, 0)

    data class AlternativeRain(val valueMm: Double, val stationLabel: String, val wmo: String?,
                               val observedUtc: Instant, val ageMinutes: Long)

    /** Start date (AEST) of the 9 am-to-9 am rain period a reading belongs to. A 9:00 reading closes the old period. */
    fun rainPeriodStart(instant: Instant): LocalDate {
        val t = instant.atZone(ForecastRules.ZONE)
        return if (!t.toLocalTime().isAfter(NINE)) t.toLocalDate().minusDays(1) else t.toLocalDate()
    }

    private fun JSONObject.doubleOrNull(key: String): Double? =
        if (!has(key) || isNull(key)) null else optDouble(key).takeIf { it.isFinite() }

    private fun parseInstant(s: String?): Instant? =
        s?.takeIf { it.isNotBlank() && it != "null" }?.let { runCatching { Instant.parse(it) }.getOrNull() }

    /** Another station's rain since 9 am, when the main station's own value is missing and every safeguard passes. */
    fun alternativeRain(obs: JSONObject?, now: ZonedDateTime = ForecastRules.nowAest()): AlternativeRain? {
        if (obs == null) return null
        val latest = obs.optJSONObject("latest") ?: return null
        if (latest.doubleOrNull("rain_since_9am_mm") != null) return null          // own value present: use it
        val f = obs.optJSONObject("field_fallbacks")?.optJSONObject("rain_since_9am_mm") ?: return null
        if (f.optString("status") != "alternative_station") return null
        val value = f.doubleOrNull("value_mm")?.takeIf { it in 0.0..1000.0 } ?: return null
        val label = f.optString("station_label").trim().takeIf { it.isNotEmpty() && it != "null" } ?: return null
        val observed = parseInstant(f.optString("observed_utc")) ?: return null
        val nowInstant = now.toInstant()
        val age = Duration.between(observed, nowInstant).toMinutes()
        if (age > ALT_RAIN_MAX_AGE_MINUTES || observed.isAfter(nowInstant.plusSeconds(300))) return null
        if (rainPeriodStart(observed) != rainPeriodStart(nowInstant)) return null
        val main = parseInstant(latest.optString("time_utc")) ?: parseInstant(obs.optString("observed_utc"))
        if (main != null && rainPeriodStart(main) != rainPeriodStart(observed)) return null
        val wmo = f.optString("wmo").takeIf { it.isNotBlank() && it != "null" }
        return AlternativeRain(value, label, wmo, observed, maxOf(0L, age))
    }

    /** The card's station line: the reporting station during a whole-station fallback, else the place's own label. */
    fun stationLine(obs: JSONObject?, placeLabel: String): String {
        val fb = obs?.optJSONObject("fallback") ?: return placeLabel
        if (!fb.optBoolean("active", false)) return placeLabel
        val got = fb.optString("reporting_label").trim().takeIf { it.isNotEmpty() && it != "null" } ?: return placeLabel
        val want = fb.optString("requested_label").trim().takeIf { it.isNotEmpty() && it != "null" }
        return "$got BOM station" + (want?.let { " (standing in for $it)" } ?: "")
    }
}
