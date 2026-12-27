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

    /** One line of text: control characters and runs of whitespace collapsed, trimmed, length-limited. */
    fun line(s: String?, max: Int = 600): String? =
        s?.replace(Regex("[\\u0000-\\u001F\\u007F]+"), " ")?.replace(Regex("\\s+"), " ")?.trim()?.let { if (it.length > max) it.take(max - 1) + "…" else it }?.ifBlank { null }
}
