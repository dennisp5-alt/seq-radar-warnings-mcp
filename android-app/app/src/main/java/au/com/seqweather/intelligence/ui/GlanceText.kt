package au.com.seqweather.intelligence.ui

// Plain wording rules for the Now screen, free of Android so they can be unit tested.
object GlanceText {
    fun tempRange(min: Int?, max: Int?): String? = when {
        min != null && max != null -> if (min == max) "$max°" else "$min–$max°"
        max != null -> "Up to $max°"
        min != null -> "Down to $min°"
        else -> null
    }

    /** BOM's min/max lead; the model maximum is added only when BOM has none. */
    fun temperatureLine(bomMin: Int?, bomMax: Int?, modelMax: Int?, warmest: String?): String {
        val main = when {
            bomMin != null && bomMax != null -> "BOM: min $bomMin°, max $bomMax°."
            bomMax != null -> "BOM: max $bomMax°."
            modelMax != null -> "Models: around $modelMax° at warmest."
            else -> "Temperature guidance unavailable."
        }
        return listOfNotNull(main, warmest).joinToString(" ")
    }

    /**
     * Thunderstorm lines with emphasis flags, in a fixed order: official warnings, BOM's outlook (town and
     * district forecasts, each with its issue time), the routine model check, the experimental severe
     * assessment, and why the last two can differ. The experimental assessment is supplementary and never
     * stated as a chance of storms. Missing data is said to be missing, never read as no risk.
     */
    fun stormLines(bom: String?, models: String?, organisedLevel: Int?, period: String?, activeWarnings: Int,
                   bomLines: List<String> = emptyList(), modelsStatus: String? = null, where: List<String> = emptyList(),
                   severeInsufficient: Boolean = false, warningStatus: String? = null): List<Pair<String, Boolean>> {
        val out = mutableListOf<Pair<String, Boolean>>()
        if (activeWarnings > 0) out += "A BOM warning in the feed matches this area. It takes precedence: check it now." to true
        else warningStatus?.let { out += it to false }
        if (bomLines.isNotEmpty()) bomLines.forEach { out += it to false } else out += (bom ?: "BOM forecast unavailable.") to false
        models?.let { out += (if (Regex("^(Models?|One model|Some models|No storm|Insufficient)").containsMatchIn(it)) it else "Models: $it") to false }
        val whereText = where.takeIf { it.isNotEmpty() }?.let { " Most support near ${it.joinToString(", ")}." } ?: ""
        when {
            severeInsufficient -> out += "Experimental severe assessment: insufficient model data for this day, so no class is given." to false
            organisedLevel == null -> {}
            organisedLevel >= 2 -> out += ("Experimental severe assessment: the environment could support organised severe storms" +
                (period?.let { ", mainly $it" } ?: "") + "." + whereText + " Exact location and timing remain uncertain.") to false
            organisedLevel == 1 -> out += ("Experimental severe assessment: some ingredients for organised storms, but not a strong setup" +
                (period?.let { ", mainly $it" } ?: "") + "." + whereText + " It describes the environment, not a chance of storms.") to false
            else -> out += "Experimental severe assessment: little support for organised severe storms." to false
        }
        if (modelsStatus == "limited" && (organisedLevel ?: 0) >= 1 && !severeInsufficient)
            out += WHY_DIFFERENT to false
        return out
    }

    /** Why the routine model line and the experimental assessment can legitimately disagree. */
    const val WHY_DIFFERENT = "Why these differ: the routine check looks at one grid point for hours with both CAPE ≥ 500 J/kg and rain, " +
        "in ECMWF, GFS and ICON. The experimental assessment samples several places across the region with four models (including UKMO) " +
        "and weighs instability, shear and lift separately, so it can find ingredients the routine check misses. Neither says storms will or won't form."

    /** "BOM Toowoomba town forecast · issued 11:43 am · 3 h ago"; the weekday is added when it is not today. */
    fun issuedLine(town: String?, issuedLocal: String?, nowMs: Long): String? {
        val t = runCatching { java.time.OffsetDateTime.parse(issuedLocal) }.getOrNull() ?: return null
        val zone = java.time.ZoneId.of("Australia/Brisbane")
        val local = t.atZoneSameInstant(zone)
        val today = java.time.Instant.ofEpochMilli(nowMs).atZone(zone).toLocalDate()
        val clock = local.format(java.time.format.DateTimeFormatter.ofPattern("h:mm a", java.util.Locale.US)).replace("AM", "am").replace("PM", "pm")
        val day = if (local.toLocalDate() == today) "" else local.format(java.time.format.DateTimeFormatter.ofPattern("EEE ", java.util.Locale.US))
        val mins = ((nowMs - t.toInstant().toEpochMilli()) / 60000).coerceAtLeast(0)
        val age = when { mins < 60 -> "$mins min ago"; mins < 48 * 60 -> "${mins / 60} h ago"; else -> "${mins / 1440} days ago" }
        return "BOM ${town?.let { "$it " } ?: ""}town forecast · issued $day$clock · $age"
    }

    /** Only show feels-like when BOM supplies it; it is never calculated here. */
    fun feelsLike(apparent: Double?): String? = apparent?.let { String.format(java.util.Locale.US, "%.1f", it) }

    enum class Symbol { SUN, CLEAR_NIGHT, PARTLY, CLOUD, RAIN, STORM, UNKNOWN }

    /**
     * A restrained hourly symbol from model values at that hour. Storm only when two or more models show
     * storm ingredients; rain only when the median rain is at least 0.2 mm; otherwise from cloud cover.
     */
    fun hourSymbol(cloud: Int?, rainMedian: Double?, wetModels: Int, models: Int, stormModels: Int, night: Boolean): Symbol = when {
        models == 0 -> Symbol.UNKNOWN
        stormModels >= 2 -> Symbol.STORM
        (rainMedian ?: 0.0) >= 0.2 -> Symbol.RAIN
        cloud == null -> Symbol.UNKNOWN
        cloud >= 80 -> Symbol.CLOUD
        cloud >= 20 -> Symbol.PARTLY
        night -> Symbol.CLEAR_NIGHT
        else -> Symbol.SUN
    }

    /** Hourly rain: the median, with the wettest model in brackets when it is notably wetter. */
    fun rainCell(median: Double?, max: Double?): String = when {
        median == null -> "–"
        median < 0.2 && (max ?: 0.0) < 0.2 -> "0"
        median < 0.2 -> "0 (${fmt(max!!)})"
        max != null && max >= median * 2 && max - median >= 1 -> "${fmt(median)} (${fmt(max)})"
        else -> fmt(median)
    }

    fun amountRange(min: Double, max: Double): String? = when {
        !min.isFinite() || !max.isFinite() -> null
        min == max -> "${fmt(min)} mm"
        else -> "${fmt(min)}–${fmt(max)} mm across models"
    }

    private fun fmt(x: Double): String = if (x >= 10 || x % 1.0 == 0.0) Math.round(x).toString() else String.format(java.util.Locale.US, "%.1f", x)

    /** BOM's rain since 9 am resets at 9 am local time; before then it covers since 9 am yesterday. */
    fun rainSinceLabel(hourAest: Int): String = if (hourAest < 9) "Rain since 9 am yesterday" else "Rain since 9 am"

    data class SevereDay(val date: String, val fromUtc: String, val toUtc: String, val development: Int?, val organised: Int?,
                         val periodLabel: String?, val where: List<String> = emptyList(), val insufficient: Boolean = false)

    /**
     * The severe-assessment entry for one calendar day, chosen by its validity interval intersecting that
     * day in Brisbane time. Labels are never used to decide the day.
     */
    fun severeForDay(entries: List<SevereDay>, date: String): SevereDay? {
        val day = runCatching { java.time.LocalDate.parse(date) }.getOrNull() ?: return null
        val zone = java.time.ZoneId.of("Australia/Brisbane")
        val start = day.atStartOfDay(zone).toInstant()
        val end = day.plusDays(1).atStartOfDay(zone).toInstant()
        return entries.firstOrNull { e ->
            val f = runCatching { java.time.Instant.parse(e.fromUtc) }.getOrNull()
            val t = runCatching { java.time.Instant.parse(e.toUtc) }.getOrNull()
            f != null && t != null && f.isBefore(end) && t.isAfter(start) && !f.isBefore(start) && !t.isAfter(end)
        }
    }

    /** BOM's day figures in one line; missing values are left out, never shown as zero. */
    fun bomFigures(min: Int?, max: Int?, chance: Int?, range: String?): String {
        val bits = listOfNotNull(min?.let { "Min $it°" }, max?.let { "Max $it°" },
            chance?.let { "$it% chance of rain (BOM, whole day)" }, range?.let { "rainfall $it" })
        return if (bits.isEmpty()) "BOM figures unavailable." else bits.joinToString(" · ")
    }

    /** BOM titles in the RSS feed start with the issue time ("15/12:21 EST "); it is shown separately. */
    fun cleanTitle(title: String): String = title.replace(Regex("\\s+"), " ").trim()
        .replace(Regex("^\\d{1,2}/\\d{1,2}:\\d{2}\\s*[A-Z]{3,4}\\s+"), "").trim()
}
