package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal
import java.math.RoundingMode
import java.time.Duration
import java.time.Instant
import java.time.LocalDateTime
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Locale-independent formatting. Brisbane has no daylight saving, so local labels are stable. */
object Fmt {
    val BRISBANE: ZoneId = ZoneId.of("Australia/Brisbane")
    private val LABEL = DateTimeFormatter.ofPattern("EEE d MMM yyyy HH:mm", Locale.ROOT)

    fun instant(s: String?): Instant? = s?.let { runCatching { Instant.parse(it) }.getOrNull() }
    /** Worker local times ("2026-12-28T20:00") are Brisbane wall-clock times without an offset. */
    fun local(s: String?): Instant? = s?.let { runCatching { LocalDateTime.parse(it).atZone(BRISBANE).toInstant() }.getOrNull() }

    fun aest(i: Instant?): String? = i?.let { LABEL.withLocale(Locale.ENGLISH).format(it.atZone(BRISBANE)) + " AEST" }
    fun utc(i: Instant?): String? = i?.toString()

    /** Whole minutes from [from] to [to], or null when either is unknown. */
    fun minutes(from: Instant?, to: Instant?): Long? = if (from == null || to == null) null else Duration.between(from, to).toMinutes()

    /** Hours between two instants, one decimal, half-up. */
    fun hours(from: Instant?, to: Instant?): BigDecimal? =
        if (from == null || to == null) null
        else BigDecimal.valueOf(Duration.between(from, to).toMinutes()).divide(BigDecimal(60), 1, RoundingMode.HALF_UP)

    fun round(v: BigDecimal, places: Int): BigDecimal = v.setScale(places, RoundingMode.HALF_UP)
    fun round(v: Double, places: Int): BigDecimal = BigDecimal.valueOf(v).setScale(places, RoundingMode.HALF_UP)

    /** km/h → knots, one decimal (exact divisor 1.852). */
    fun knots(kmh: BigDecimal): BigDecimal = kmh.divide(BigDecimal(Catalogue.KMH_PER_KNOT), 1, RoundingMode.HALF_UP)

    /** Great-circle distance in km (one decimal) between two points given as decimal degrees. */
    fun distanceKm(lat1: BigDecimal, lon1: BigDecimal, lat2: BigDecimal, lon2: BigDecimal): BigDecimal {
        // StrictMath gives bit-identical results on every JVM and on Android, so distances never differ between platforms.
        val r = 6371.0
        val dLat = StrictMath.toRadians(lat2.toDouble() - lat1.toDouble()); val dLon = StrictMath.toRadians(lon2.toDouble() - lon1.toDouble())
        val a = StrictMath.sin(dLat / 2).let { it * it } +
            StrictMath.cos(StrictMath.toRadians(lat1.toDouble())) * StrictMath.cos(StrictMath.toRadians(lat2.toDouble())) * StrictMath.sin(dLon / 2).let { it * it }
        return round(2 * r * StrictMath.asin(StrictMath.sqrt(a)), 1)
    }

    fun plain(v: BigDecimal) = Json.plain(v)
    /** A coordinate rounded to 0.01° (about 1 km) for export; never used for any comparison. */
    fun coord2(v: BigDecimal): BigDecimal = v.setScale(2, java.math.RoundingMode.HALF_UP)

    private val COMPASS = listOf("N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE", "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW")
    /** 16-point compass name for the direction a wind blows FROM (meteorological convention, degrees clockwise from north). */
    fun compass(fromDeg: BigDecimal): String = COMPASS[(((fromDeg.toDouble() % 360 + 360) % 360 + 11.25) / 22.5).toInt() % 16]
    private val COMPASS_WORDS = mapOf("N" to "north", "NNE" to "north-northeast", "NE" to "northeast", "ENE" to "east-northeast", "E" to "east",
        "ESE" to "east-southeast", "SE" to "southeast", "SSE" to "south-southeast", "S" to "south", "SSW" to "south-southwest", "SW" to "southwest",
        "WSW" to "west-southwest", "W" to "west", "WNW" to "west-northwest", "NW" to "northwest", "NNW" to "north-northwest")
    /** "30.8 km/h from 229° (southwest)"; either part may be missing and is then named as missing. */
    fun windText(speedKmh: BigDecimal?, fromDeg: BigDecimal?): String =
        (speedKmh?.let { "${plain(it)} km/h" } ?: "speed not available") + " " +
            (fromDeg?.let { "from ${plain(it)}° (${COMPASS_WORDS[compass(it)]})" } ?: "direction not available")

    /** One line of text: control characters and runs of whitespace collapsed, trimmed, length-limited. */
    fun line(s: String?, max: Int = 600): String? =
        s?.replace(Regex("[\\u0000-\\u001F\\u007F]+"), " ")?.replace(Regex("\\s+"), " ")?.trim()?.let { if (it.length > max) it.take(max - 1) + "…" else it }?.ifBlank { null }
}
