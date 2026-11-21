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
     * The Now screen's thunderstorm section, kept apart by source: official warnings, a one-line outlook when
     * the routine and experimental checks need reconciling, BOM's own lines, the routine four-model check and
     * the experimental regional assessment, then optional detail (why they differ, the scales involved).
     * Missing data is said to be missing, never read as no risk; nothing here is a warning or a probability.
     */
    data class StormSection(val alert: String?, val alertStrong: Boolean, val summary: String?, val official: List<String>,
                            val shown: List<String>, val details: List<String>)

    fun stormSection(bom: String?, models: String?, organisedLevel: Int?, period: String?, activeWarnings: Int,
                     bomLines: List<String> = emptyList(), modelsStatus: String? = null, where: List<String> = emptyList(),
                     severeInsufficient: Boolean = false, warningStatus: String? = null, developmentLevel: Int? = null,
                     bomStatus: String? = null, place: String? = null, scales: String? = null): StormSection {
        val alert = if (activeWarnings > 0) "A BOM warning in the feed matches this area. It takes precedence: check it now." else warningStatus
        val strong = activeWarnings > 0 || (warningStatus?.contains("warning includes") == true)
        val official = bomLines.ifEmpty { listOf(bom ?: "BOM forecast unavailable.") }
        val modelLine = models?.let { if (Regex("^(Models?|One model|Some models|No storm|Insufficient|Current model|Most models|ECMWF|GFS|ICON|UKMO)").containsMatchIn(it)) it else "Models: $it" }
        val whereText = where.takeIf { it.isNotEmpty() }?.let { " Most support near ${it.joinToString(", ")}." } ?: ""
        val experimental = when {
            severeInsufficient -> "Experimental regional assessment: insufficient model data for this day, so no class is given."
            organisedLevel == null -> null
            organisedLevel >= 2 -> "Experimental regional assessment: the environment could support organised severe storms" +
                (period?.let { ", mainly $it" } ?: "") + "." + whereText + " Exact location and timing remain uncertain."
            organisedLevel == 1 -> "Experimental regional assessment: some ingredients for organised storms, but not a strong setup" +
                (period?.let { ", mainly $it" } ?: "") + "." + whereText + " It describes the environment, not a chance of storms."
            else -> "Experimental regional assessment: little support for organised severe storms."
        }
        val routineWeak = modelsStatus == "limited" || modelsStatus == "instability_only"
        val supportive = !severeInsufficient && ((organisedLevel ?: 0) >= 1 || (developmentLevel ?: 0) >= 1)
        val summary = when {
            routineWeak && supportive -> "Routine forecast models show limited agreement on thunderstorm development. The experimental regional assessment identifies " +
                "some supportive atmospheric conditions" + (period?.let { ", mainly $it" } ?: "") + ". Isolated storms remain possible, but confidence in development" +
                (place?.let { " at $it" } ?: " here") + " is limited."
            else -> null
        }
        val why = if (routineWeak && supportive) WHY_DIFFERENT else null
        // With a summary, the routine and experimental lines become detail; otherwise they are shown.
        val shown = if (summary == null) listOfNotNull(modelLine, experimental) else emptyList()
        val details = (if (summary != null) listOfNotNull(modelLine, experimental) else emptyList()) + listOfNotNull(why, scales)
        return StormSection(alert, strong, summary, official, shown, details)
    }

    /** Every line in reading order, with emphasis flags (kept for callers that list them all). */
    fun stormLines(bom: String?, models: String?, organisedLevel: Int?, period: String?, activeWarnings: Int,
                   bomLines: List<String> = emptyList(), modelsStatus: String? = null, where: List<String> = emptyList(),
                   severeInsufficient: Boolean = false, warningStatus: String? = null): List<Pair<String, Boolean>> {
        val s = stormSection(bom, models, organisedLevel, period, activeWarnings, bomLines, modelsStatus, where, severeInsufficient, warningStatus)
        return listOfNotNull(s.alert?.let { it to s.alertStrong }, s.summary?.let { it to false }) +
            (s.official + s.shown + s.details).map { it to false }
    }

    /** Why the routine model check and the experimental assessment can legitimately disagree. */
    const val WHY_DIFFERENT = "Why these differ: the routine check looks at one grid point near the town, in ECMWF, GFS, ICON and UKMO, " +
        "for hours with both CAPE ≥ 500 J/kg and rain. The experimental assessment samples several places across the region and weighs " +
        "instability, shear and lift separately, so it can find supportive conditions the routine check does not. Neither says storms will or won't form."

    /** The geographic scale of each source, so a regional signal is never read as a forecast for one suburb. */
    fun scalesLine(town: String?, district: String?, points: List<String>): String =
        "Scales: " + listOfNotNull(
            town?.let { "BOM town forecast ($it)" },
            district?.let { "BOM district forecast (the whole $it district)" },
            "routine models (one grid point near " + (town ?: "the town") + ", grids about 10–25 km)",
            points.takeIf { it.isNotEmpty() }?.let { "experimental assessment (${it.joinToString(", ")})" }
        ).joinToString("; ") + ". None is a forecast for a particular suburb or street."

    /**
     * The experimental period as it stands now: a block that has already started is "until 6 pm", so hours
     * already gone are not shown as still ahead. Times are "YYYY-MM-DDTHH:MM" in Brisbane time.
     */
    fun periodNow(label: String?, fromAest: String?, toAest: String?, nowAest: String): String? {
        if (label == null) return null
        if (fromAest == null || toAest == null || fromAest.length < 16 || toAest.length < 16) return label
        if (nowAest < fromAest) return label
        if (nowAest >= toAest) return null
        val h = toAest.substring(11, 13).toIntOrNull() ?: return label
        val clock = when (h) { 0 -> "midnight"; 12 -> "midday"; else -> "${(h + 11) % 12 + 1} ${if (h < 12) "am" else "pm"}" }
        return "until $clock"
    }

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
                         val periodLabel: String?, val where: List<String> = emptyList(), val insufficient: Boolean = false,
                         val periodFrom: String? = null, val periodTo: String? = null)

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
