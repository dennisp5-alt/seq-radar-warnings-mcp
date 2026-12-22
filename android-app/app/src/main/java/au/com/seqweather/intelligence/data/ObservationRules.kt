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
    // Centres of the curated areas (the Worker's places.js REGIONS); town places carry their own coordinates.
    private val CURATED_CENTRES = mapOf(
        "toowoomba" to (-27.56056 to 151.95386), "brisbane" to (-27.47 to 153.03),
        "mooloolah" to (-26.76551 to 152.95871), "kingaroy" to (-26.54 to 151.84), "warwick" to (-28.21 to 152.10))
    /** A station used by the curated areas: exact position (BOM station list, as in the Worker's places-data.js) and setting. */
    data class StationSite(val latitude: Double, val longitude: Double, val setting: String)
    val STATION_SITES = mapOf(
        "94569" to StationSite(-26.5990, 153.0912, "coastal"),        // Sunshine Coast Airport, Marcoola
        "95572" to StationSite(-26.6442, 152.9383, "hinterland"),     // Nambour
        "94578" to StationSite(-27.3917, 153.1292, "coastal"),        // Brisbane Airport, on Moreton Bay
        "94576" to StationSite(-27.4808, 153.0389, "inner city"),     // Brisbane
        "94575" to StationSite(-27.5715, 153.0071, "suburban"),       // Archerfield
        "95551" to StationSite(-27.5425, 151.9134, "on the range"),   // Toowoomba
        "94549" to StationSite(-26.5737, 151.8398, "inland"),         // Kingaroy
        "94555" to StationSite(-28.2061, 152.1003, "inland"))         // Warwick

    /** Great-circle distance in km. Pure. */
    fun distanceKm(lat1: Double, lon1: Double, lat2: Double, lon2: Double): Double {
        val r = Math.PI / 180
        val a = Math.sin((lat2 - lat1) * r / 2).let { it * it } +
            Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2).let { it * it }
        return 6371.0 * 2 * Math.asin(Math.sqrt(a))
    }

    /**
     * How far the reporting station is from the selected place, and its setting, e.g. "23 km away, coastal".
     * Uses the station that actually reported (during a whole-station fallback, the stand-in). Null when either
     * position is unknown, so nothing is guessed.
     */
    fun stationContext(obs: JSONObject?, place: WeatherPlace): String? {
        obs ?: return null
        val wmo = obs.optJSONObject("reporting_station")?.optString("wmo")?.takeIf { it.isNotBlank() && it != "null" }
        val site = wmo?.let { STATION_SITES[it] }
        val loc = obs.optJSONObject("station_location")
        val sLat = site?.latitude ?: loc?.optDouble("latitude") ?: Double.NaN
        val sLon = site?.longitude ?: loc?.optDouble("longitude") ?: Double.NaN
        if (sLat.isNaN() || sLon.isNaN()) return null
        val centre = if (place.latitude != null && place.longitude != null) place.latitude to place.longitude else CURATED_CENTRES[place.id]
        centre ?: return null
        val km = distanceKm(centre.first, centre.second, sLat, sLon)
        val distance = if (km < 1) "under 1 km away" else "${Math.round(km)} km away"
        return listOfNotNull(distance, site?.setting).joinToString(", ")
    }

    fun stationLine(obs: JSONObject?, placeLabel: String): String {
        val fb = obs?.optJSONObject("fallback") ?: return placeLabel
        if (!fb.optBoolean("active", false)) return placeLabel
        val got = fb.optString("reporting_label").trim().takeIf { it.isNotEmpty() && it != "null" } ?: return placeLabel
        val want = fb.optString("requested_label").trim().takeIf { it.isNotEmpty() && it != "null" }
        return "$got BOM station" + (want?.let { " (standing in for $it)" } ?: "")
    }
}
