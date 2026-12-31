package au.com.seqweather.intelligence.ui

// Plain display rules for the Severe Weather section, free of Android so they can be unit tested.
object SevereText {
    enum class Tone { MUTED, CALM, NOTE, ALERT }

    val HAZARDS = listOf(
        "development" to "Thunderstorm development",
        "organised" to "Organised severe storms",
        "hail" to "Large hail (2 cm+)",
        "wind" to "Damaging winds (90 km/h+)",
        "rain" to "Heavy rain / flash flooding"
    )

    /** Class 0–3 from the service; null means insufficient information, never "low". */
    fun tone(level: Int?): Tone = when (level) {
        null -> Tone.MUTED
        0 -> Tone.CALM
        1 -> Tone.CALM
        2 -> Tone.NOTE
        else -> Tone.ALERT
    }

    fun levelLabel(level: Int?): String = when (level) {
        null -> "Insufficient information"
        0 -> "Limited evidence"
        1 -> "Some supportive ingredients"
        2 -> "Elevated potential"
        else -> "Strongly supportive environment"
    }

    /** Four short segments for a level bar; insufficient shows none filled. */
    fun filledSegments(level: Int?): Int = if (level == null) 0 else (level + 1).coerceIn(1, 4)

    fun typeLabel(type: String?): String = when {
        type == null || type == "unavailable" -> "Not available"
        type == "direct" -> "Model value"
        type.startsWith("direct (ensemble") -> "Ensemble control run"
        type == "calculated" -> "Calculated"
        type == "approximation" -> "Approximation"
        type == "estimated" -> "Estimate"
        type == "observed" -> "Observed"
        else -> type.replaceFirstChar { it.uppercase() }
    }

    fun sourceKindLabel(kind: String?): String = when (kind) {
        "deterministic" -> "Deterministic run"
        "ensemble_control_fallback" -> "Ensemble control (fallback)"
        null, "" -> "Unavailable"
        else -> kind.replace('_', ' ')
    }

    fun formatValue(value: Double?, unit: String, decimals: Int = 0): String =
        if (value == null) "—" else String.format(java.util.Locale.US, "%.${decimals}f", value) + if (unit.isBlank()) "" else " $unit"

    /** A UTC ISO time shown as a Brisbane clock time with the day. */
    fun aestTime(iso: String?): String {
        if (iso.isNullOrBlank() || iso == "null") return "unknown"
        return runCatching {
            val t = java.time.Instant.parse(iso).atZone(java.time.ZoneId.of("Australia/Brisbane"))
            t.format(java.time.format.DateTimeFormatter.ofPattern("EEE h:mm a", java.util.Locale.ENGLISH)) + " AEST"
        }.getOrDefault("unknown")
    }

    fun runAgeText(ageHours: Double?, stale: Boolean?): String = when {
        ageHours == null -> "run time unknown"
        stale == true -> "run ${ageHours.toInt()} h old · older than expected"
        else -> "run ${ageHours.toInt()} h old"
    }

    /** Verification headline: never a success rate until the sample supports one. */
    fun verificationHeadline(sample: String?, cases: Int, events: Int): String = when {
        cases == 0 -> "No verified days yet. Assessments are being stored before each day, then checked against BOM warnings and station readings."
        sample != "enough_for_provisional_comparison" ->
            "$cases verified day${if (cases == 1) "" else "s"}, $events severe event${if (events == 1) "" else "s"}. Too few to judge skill yet."
        else -> "$cases verified days, $events severe events. Enough for a provisional comparison."
    }

    fun ratio(value: Double?): String = if (value == null) "—" else String.format(java.util.Locale.US, "%.2f", value)

    data class WarningItem(val title: String, val summary: String, val regionalMatch: Boolean, val validity: String,
                           val issuedUtc: String = "", val relevance: String? = null, val active: Boolean? = null)

    enum class BannerKind { LOCAL, REGIONAL, FEED_DOWN }
    val LOCAL_RELEVANCE = setOf("inside_official_polygon", "council_area_includes_place", "town_named")
    val POSSIBLE_RELEVANCE = setOf("district_includes_place", "possible_regional")
    data class Banner(val kind: BannerKind, val headline: String, val detail: String)

    /**
     * The Now-screen banner. LOCAL only when the place is inside an official polygon or named in the warning;
     * keyword-only matches are a possible regional warning; a failed feed is said plainly. Null = nothing active.
     */
    fun banner(items: List<WarningItem>, feedOk: Boolean, place: String): Banner? {
        if (!feedOk) return Banner(BannerKind.FEED_DOWN, "Warnings could not be checked", "Open BOM warnings directly. This is not an all-clear.")
        val live = items.filter { (it.active ?: activeLocal(listOf(it)).isNotEmpty()) && it.relevance != null }
        val local = live.filter { it.relevance in LOCAL_RELEVANCE }.sortedByDescending { it.issuedUtc }
        val regional = live.filter { it.relevance in POSSIBLE_RELEVANCE }.sortedByDescending { it.issuedUtc }
        fun issued(w: WarningItem) = if (w.issuedUtc.isBlank() || w.issuedUtc == "null") "issue time not given" else "issued " + aestTime(w.issuedUtc)
        return when {
            local.isNotEmpty() -> Banner(BannerKind.LOCAL, "BOM warning includes $place: " + GlanceText.cleanTitle(local[0].title) +
                if (local.size > 1) " (+${local.size - 1} more)" else "",
                when (local[0].relevance) {
                    "inside_official_polygon" -> "Inside the official warning area"
                    "council_area_includes_place" -> "Official warning area includes the $place council area"
                    else -> "$place named in the warning"
                } + " · " + issued(local[0]))
            regional.isNotEmpty() -> Banner(BannerKind.REGIONAL, "Possible regional warning: " + GlanceText.cleanTitle(regional[0].title) +
                if (regional.size > 1) " (+${regional.size - 1} more)" else "",
                (if (regional[0].relevance == "district_includes_place") "Covers parts of a district that includes $place; may not reach $place"
                else "Exact area not verified for $place") + " · " + issued(regional[0]))
            else -> null
        }
    }

    /**
     * One line on official warnings for the Now screen's storm section. No warning found is stated with the
     * time the feeds were checked and is never an all-clear; feeds that could not be checked say so.
     */
    /** A "none found" from warning data older than this is said to be not current, never an all-clear. */
    const val WARNINGS_CURRENT_MIN = 90L

    fun warningStatusLine(items: List<WarningItem>, feedOk: Boolean, place: String, checkedAest: String?, cached: Boolean,
                          ageMinutes: Long? = null): String {
        val b = banner(items, feedOk, place)
        if (b == null && feedOk && ageMinutes != null && ageMinutes > WARNINGS_CURRENT_MIN)
            return "Official warnings: not current" + (checkedAest?.let { "; last checked at $it" } ?: "") +
                (if (cached) " (saved data)" else "") + ". This is not an all-clear; check BOM warnings directly."
        return when (b?.kind) {
            BannerKind.FEED_DOWN -> "Official warnings: could not be checked. This is not an all-clear; check BOM warnings directly."
            BannerKind.LOCAL -> "Official warnings: a BOM warning includes $place (see the banner above). It takes precedence."
            BannerKind.REGIONAL -> "Official warnings: a possible regional BOM warning; check whether it reaches $place."
            else -> "Official warnings: none found for $place in the BOM feeds" + (checkedAest?.let { " checked at $it" } ?: "") +
                (if (cached) " (saved data)" else "") + ". A general chance of thunderstorms is not a warning, and no warning does not mean storms cannot develop."
        }
    }

    /** Warnings that screen to the area and are not marked final, cancelled, test or past expiry. */
    fun activeLocal(items: List<WarningItem>): List<WarningItem> = items.filter { w ->
        w.regionalMatch && !Regex("final|cancel|test|past_stated_expiry", RegexOption.IGNORE_CASE).containsMatchIn(w.validity)
    }

    /** Active local warnings with superseded copies removed: one per title, the newest issue kept. */
    fun activeLocalLatest(items: List<WarningItem>): List<WarningItem> =
        activeLocal(items).groupBy { it.title.lowercase().replace(Regex("\\s+"), " ").trim() }
            .map { (_, same) -> same.maxByOrNull { it.issuedUtc } ?: same.first() }
            .sortedByDescending { it.issuedUtc }

    /** One-line banner text for the Now screen. */
    fun bannerText(active: List<WarningItem>): String? {
        if (active.isEmpty()) return null
        val kind = warningKind(active[0].title, active[0].summary)
        return if (active.size == 1) "BOM $kind warning for this area" else "BOM $kind warning + ${active.size - 1} more for this area"
    }

    fun warningKind(title: String, summary: String = ""): String {
        val t = "$title $summary".lowercase().replace(Regex("\\s+"), " ")
        return when {
            "severe thunderstorm" in t -> "Severe thunderstorm"
            "thunderstorm" in t -> "Thunderstorm"
            Regex("severe weather|damaging wind|destructive wind|heavy rain|intense rain|flash flood").containsMatchIn(t) -> "Severe weather"
            "flood" in t -> "Flood"
            "fire" in t -> "Fire"
            else -> "Warning"
        }
    }

    /** The beta app may reach a service that has not been updated yet. */
    fun feedError(error: String?): String? = when {
        error == null -> null
        error.contains("HTTP 404") -> "The severe weather service is not switched on yet. It goes live when the backend update is merged."
        else -> error
    }

    /** Short display names for model ids; unknown ids are shown as given. */
    fun modelShort(id: String): String = when (id) {
        "ecmwf_ifs025" -> "ECMWF"
        "ncep_gfs_seamless" -> "GFS"
        "dwd_icon_global" -> "ICON"
        "ukmo_global_deterministic_10km" -> "UKMO"
        else -> id
    }

    data class BacktestLine(val day: String, val text: String)

    /**
     * Past-performance context per day from the service's daily[].backtest (Phase 8 backtest).
     * Days without context (insufficient hours, outside the tested season) are left out.
     */
    fun backtestLines(daily: List<Triple<String, String?, String?>>, today: String): List<BacktestLine> =
        daily.mapNotNull { (date, status, text) ->
            if (status != "ok" || text.isNullOrBlank()) return@mapNotNull null
            BacktestLine(if (date == today) "Today" else dayName(date), text)
        }

    private fun dayName(date: String): String = runCatching {
        java.time.LocalDate.parse(date).dayOfWeek.getDisplayName(java.time.format.TextStyle.FULL, java.util.Locale.ENGLISH)
    }.getOrDefault(date)

    /** "Also possible: …" for equal-class periods that were not chosen as the main one. */
    fun alsoPossible(labels: List<String>): String? =
        labels.filter { it.isNotBlank() }.takeIf { it.isNotEmpty() }?.let { "Equally supportive: " + it.joinToString(", ") + ". The main period has the most supporting model hours." }
}
