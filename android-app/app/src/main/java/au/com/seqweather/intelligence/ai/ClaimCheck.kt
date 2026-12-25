package au.com.seqweather.intelligence.ai

import java.util.Locale

enum class Severity { REVIEW, NOTE }

/** The four kinds of check, kept apart; reasoning checks are heuristics, not independent scientific validation. */
enum class CheckCategory(val title: String) {
    NUMBERS("Numbers and labels"),
    ATTRIBUTION("Evidence attribution"),
    SAFETY("Content rules"),
    COMPLETENESS("Interpretation completeness"),
    REASONING("Reasoning quality (heuristic, not scientific validation)"),
}

/** One deterministic finding about the AI text. REVIEW means it conflicts with the snapshot and must not be read as reliable. */
data class Finding(val severity: Severity, val code: String, val quote: String, val message: String) {
    val category: CheckCategory get() = ClaimCheck.categoryOf(code)
}

/** One number in the AI text and what the app found when it compared it with the snapshot. */
data class NumberCheck(val text: String, val label: String?, val verdict: String)

data class ClaimReport(
    val findings: List<Finding>,
    val numbers: List<NumberCheck>,
    val words: Int,
    val plainText: String,
    /** Sentences that carry a REVIEW finding, so the card can mark them. */
    val flagged: Set<String>,
) {
    val needsReview: Boolean get() = findings.any { it.severity == Severity.REVIEW }
    val verified: Int get() = numbers.count { it.verdict == VERIFIED }
    /** Heuristic: the reply mostly repeats numbers without saying what they mean. */
    val interpretationLimited: Boolean get() = findings.any { it.code == "LIST_ONLY" }
    fun headline(): String = when {
        needsReview -> "Needs review: ${findings.count { it.severity == Severity.REVIEW }} conflict(s) with the snapshot data. Not a reliable conclusion."
        interpretationLimited -> "Numbers match (${verified} of ${numbers.size}), but the reply mostly repeats them without interpretation (heuristic)."
        numbers.isEmpty() -> "No numbers to check. Reasoning not verified."
        else -> "Numbers and labels match the snapshot ($verified of ${numbers.size} checked). Reasoning not verified."
    }
    /** One status line per kind of check. */
    fun summary(): List<Pair<CheckCategory, String>> = CheckCategory.values().map { c ->
        val f = findings.filter { it.category == c }
        val r = f.count { it.severity == Severity.REVIEW }; val n = f.count { it.severity == Severity.NOTE }
        c to when (c) {
            CheckCategory.NUMBERS -> if (numbers.isEmpty() && r == 0) "no numbers to check" else "$verified of ${numbers.size} numbers match their labels" + (if (r > 0) "; $r conflict(s)" else "")
            CheckCategory.REASONING -> when { r > 0 -> "$r wording conflict(s)" + (if (n > 0) ", $n note(s)" else ""); n > 0 -> "$n note(s)"; else -> "no issues found by the heuristics" }
            else -> when { r > 0 -> "$r conflict(s)" + (if (n > 0) ", $n note(s)" else ""); n > 0 -> "$n note(s)"; else -> "no issues found" }
        }
    }
    companion object { const val VERIFIED = "verified" }
}

/**
 * Deterministic checks of AI text against the snapshot it was given. It never edits or rewrites the AI text; it extracts
 * each number with its unit, finds the parameter it is attached to, and compares it with the snapshot's values for that
 * parameter (with unit conversion and rounding tolerance). It also checks a few wording and content rules. The wording
 * bands use the app's own class thresholds; the one extra band (approximate low-level shear under 10 kt is weak) is a
 * validation heuristic only, not a forecast threshold. Anything it cannot check stays "not verified", never "correct".
 */
object ClaimCheck {
    fun categoryOf(code: String): CheckCategory = when (code) {
        "MISLABELLED", "UNSUPPORTED", "UNSUPPORTED_PARAMETER", "NO_TRUE_0_1KM", "SHEAR_LAYER_NOT_NAMED" -> CheckCategory.NUMBERS
        "MISATTRIBUTED", "REGIONAL_AS_LOCAL", "CONSENSUS_CLAIM", "OBSERVATION_MISUSED", "OBSERVATION_FORECAST_CONTRAST" -> CheckCategory.ATTRIBUTION
        "SECTIONS", "SECTION_NOT_INTERPRETED", "OBSERVATION_NOT_COMPARED", "TIME_DIFFERENCE_NOT_MENTIONED", "UNCERTAINTY_INCOMPLETE", "LENGTH" -> CheckCategory.COMPLETENESS
        "LIST_ONLY", "NO_CONDITIONAL", "WORDING", "WORDING_INDICATOR" -> CheckCategory.REASONING
        else -> CheckCategory.SAFETY
    }

    const val LOW_SHEAR_WEAK_KT = 10.0
    const val LOW_SHEAR_STRONG_KT = 20.0
    const val CIN_STRONG = 100.0

    /** Markdown removed so the AI text can be shown as plain text; the words themselves are untouched. */
    fun plain(raw: String): String = raw.replace("\r", "")
        .replace(Regex("\\*\\*|__|`"), "")
        .replace(Regex("(?m)^#{1,6}\\s*"), "")
        .replace(Regex("(?m)^\\s*[*•]\\s+"), "- ")
        .replace(Regex("\n{3,}"), "\n\n").trim()

    private fun norm(s: String) = s.replace('–', '-').replace('—', '-').replace('−', '-').replace('‑', '-')
        .replace('’', '\'').replace('‘', '\'').replace('“', '"').replace('”', '"')

    // ----- keywords: what a number can be attached to -----
    private enum class Group(val params: Set<Param>, val dims: Set<Dim>) {
        TRUE_01(emptySet(), Dim.values().toSet()), SRH(emptySet(), Dim.values().toSet()), LI(emptySet(), Dim.values().toSet()),
        LOW(setOf(Param.LOW_SHEAR), setOf(Dim.SPEED)), DEEP(setOf(Param.DEEP_SHEAR), setOf(Dim.SPEED)),
        SHEAR(setOf(Param.DEEP_SHEAR, Param.LOW_SHEAR), setOf(Dim.SPEED)),
        CAPE(setOf(Param.CAPE), setOf(Dim.ENERGY)), CIN(setOf(Param.CIN), setOf(Dim.ENERGY)),
        PWAT(setOf(Param.PWAT), setOf(Dim.DEPTH_MM)), FREEZING(setOf(Param.FREEZING), setOf(Dim.HEIGHT_M)),
        LAPSE(setOf(Param.LAPSE), setOf(Dim.LAPSE)), DEW(setOf(Param.TD2M, Param.OBS_TD), setOf(Dim.TEMP_C)),
        TEMP(setOf(Param.T2M, Param.OBS_T), setOf(Dim.TEMP_C)), WIND(setOf(Param.OBS_WIND), setOf(Dim.SPEED));
        val notSupplied get() = params.isEmpty()
    }

    private val KEYWORDS: List<Pair<Group, Regex>> = listOf(
        Group.TRUE_01 to "0-1 ?km (?:bulk )?(?:wind )?shear|0-1 ?km bulk|0 to 1 ?km (?:bulk )?shear|true 0-1 ?km",
        Group.SRH to "storm[- ]relative helicity|helicity|\\bsrh\\b",
        Group.LI to "lifted index",
        Group.LOW to "low[- ]?level (?:wind |bulk )?shear|lower[- ]level shear|near[- ]surface (?:wind )?shear|near[- ]surface wind change|" +
            "low[- ]level wind change|10 ?m ?(?:to|-) ?850 ?hpa(?: shear| wind change)?|boundary[- ]layer shear|0-1\\.5 ?km (?:bulk )?shear",
        Group.DEEP to "deep[- ]layer (?:bulk )?(?:wind )?shear|deep[- ]layer|0-6 ?km (?:bulk )?(?:wind )?shear|0-6 ?km|bulk shear|deep shear",
        Group.SHEAR to "(?:wind )?shear",
        Group.CAPE to "\\bcape\\b|instability|convective available potential energy",
        Group.CIN to "\\bcin\\b|convective inhibition|inhibition|\\bcap\\b|capping",
        Group.PWAT to "precipitable water|\\bpwat\\b|\\bpw\\b|column moisture|total column water(?: vapou?r)?|column water",
        Group.FREEZING to "freezing[- ]levels?|freezing heights?|melting level|0 ?°c level",
        Group.LAPSE to "lapse rates?",
        Group.DEW to "dew ?points?(?: temperatures?| depression)?|dewpoints?",
        Group.TEMP to "(?:2 ?m |air |surface )?temperatures?|(?:2 ?m |air )?\\btemps?\\b",
        Group.WIND to "\\bwinds?\\b",
    ).map { (g, p) -> g to Regex(p, RegexOption.IGNORE_CASE) }

    private data class Kw(val group: Group, val start: Int, val end: Int)

    private fun keywords(s: String): List<Kw> {
        val all = KEYWORDS.flatMap { (g, r) -> r.findAll(s).map { Kw(g, it.range.first, it.range.last + 1) } }
            .sortedWith(compareByDescending<Kw> { it.end - it.start }.thenBy { it.start })
        val kept = mutableListOf<Kw>()
        for (k in all) if (kept.none { k.start < it.end && it.start < k.end }) kept += k
        return kept.sortedBy { it.start }
    }

    // ----- numbers -----
    private data class Num(val text: String, val value: Double, val start: Int, val end: Int, var unit: String?, val step: Double)

    private val NUMBER = Regex("(?<![\\w.])(\\d{1,3}(?:,\\d{3})+|\\d+(?:\\.\\d+)?)(?!\\d)")
    private val UNIT = Regex("^\\s?(°\\s?C/km|C/km|K/km|J/kg|km/h|kph|kmh|m/s|knots?|kts?|mm|hPa|mb|km|metres?|meters?|m|°\\s?C|°F|°|C|%|percent|h|hrs?|hours?|pm|am|AEST|UTC|words?|min(?:utes?)?)(?![A-Za-z])",
        RegexOption.IGNORE_CASE)
    private val MONTH = Regex("^\\s?(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\b", RegexOption.IGNORE_CASE)
    private val CONNECT = Regex("^\\s*(?:and|or|to|vs\\.?|versus|/|-|,|&)\\s*$", RegexOption.IGNORE_CASE)
    private val IGNORED_UNITS = setOf("hpa", "mb", "h", "hr", "hrs", "hour", "hours", "pm", "am", "aest", "utc", "word", "words", "min", "minute", "minutes", "°", "°f")

    private fun numbers(s: String): List<Num> {
        val out = mutableListOf<Num>()
        for (m in NUMBER.findAll(s)) {
            val raw = m.groupValues[1]
            var start = m.range.first
            val after = s.substring(m.range.last + 1)
            if (after.startsWith(":") && after.drop(1).firstOrNull()?.isDigit() == true) continue          // a clock time
            if (start > 0 && s[start - 1] == ':' ) continue
            if (MONTH.containsMatchIn(after) && MONTH.find(after)!!.range.first == 0) continue                // a date
            var value = raw.replace(",", "").toDouble()
            // A leading minus is a sign only after a space or bracket, not between two numbers (a range like 0-6).
            var text = raw
            if (start > 0 && s[start - 1] == '-' && (start < 2 || s[start - 2] == ' ' || s[start - 2] == '(') &&
                out.lastOrNull()?.let { start - it.end > 3 } != false) { value = -value; start -= 1; text = "-$raw" }
            val unit = UNIT.find(after)?.groupValues?.get(1)?.replace(" ", "")
            val decimals = raw.substringAfter('.', "").takeIf { raw.contains('.') }?.length ?: 0
            var step = Math.pow(10.0, -decimals.toDouble())
            if (decimals == 0) { val tz = raw.replace(",", "").reversed().takeWhile { it == '0' }.length.coerceAtMost(2); if (Math.abs(value) >= 100) step = Math.pow(10.0, tz.toDouble()) }
            out += Num(text, value, start, m.range.last + 1 + (UNIT.find(after)?.range?.last?.plus(1) ?: 0), unit, step)
        }
        // A number without a unit takes the unit of the next one when joined by and / to / - / , ("20 and 23 kt").
        for (i in out.indices.reversed()) {
            val n = out[i]; val next = out.getOrNull(i + 1) ?: continue
            val numEnd = n.start + n.text.length
            if (n.unit == null && next.unit != null && CONNECT.matches(s.substring(numEnd, next.start.coerceAtLeast(numEnd)))) n.unit = next.unit
        }
        return out
    }

    private fun dimOf(unit: String?): Dim? = when (unit?.lowercase(Locale.ROOT)) {
        null -> null
        "kt", "kts", "knot", "knots", "km/h", "kph", "kmh", "m/s" -> Dim.SPEED
        "j/kg" -> Dim.ENERGY
        "mm" -> Dim.DEPTH_MM
        "m", "km", "metre", "metres", "meter", "meters" -> Dim.HEIGHT_M
        "°c", "c" -> Dim.TEMP_C
        "°c/km", "c/km", "k/km" -> Dim.LAPSE
        else -> null
    }

    /** The number in the comparison unit: knots for speeds, metres for heights. */
    private fun canonical(n: Num): Double = when (n.unit?.lowercase(Locale.ROOT)) {
        "km/h", "kph", "kmh" -> n.value / 1.852
        "m/s" -> n.value * 1.94384
        "km" -> n.value * 1000
        else -> n.value
    }
    private fun canonicalStep(n: Num): Double = when (n.unit?.lowercase(Locale.ROOT)) {
        "km/h", "kph", "kmh" -> n.step / 1.852; "m/s" -> n.step * 1.94384; "km" -> n.step * 1000; else -> n.step
    }

    private data class Fact(val param: Param, val source: String, val value: Double, val shown: String, val regional: Boolean = false, val place: String? = null)

    private fun facts(s: WeatherSnapshot): List<Fact> {
        fun fact(v: EvidenceValue, source: String, regional: Boolean = false, place: String? = null): Fact {
            val c = v.knots ?: v.value
            val shown = when (v.param.dim) {
                Dim.SPEED -> "${SnapshotBuilder.fmt(c)} kt"
                Dim.TEMP_C -> "${SnapshotBuilder.fmt(v.value, 1)} °C"
                Dim.LAPSE -> "${SnapshotBuilder.fmt(v.value, 1)} °C/km"
                else -> "${SnapshotBuilder.fmt(v.value)} ${v.unit}"
            }
            return Fact(v.param, source, c, shown, regional, place)
        }
        return s.models.flatMap { m -> m.values.map { fact(it, short(m.label)) } } +
            s.regional.flatMap { m -> m.values.map { fact(it, "${short(m.label)} at ${m.point ?: "another place"}, regional", true, m.point) } } +
            (s.observation?.values?.map { fact(it, "observation") } ?: emptyList())
    }

    private fun short(label: String) = label.substringBefore(" IFS").substringBefore(" 0.").trim()

    private fun tolerance(p: Param, value: Double, step: Double): Double {
        val base = if (p == Param.CIN) maxOf(3.0, Math.abs(value) * 0.05) else when (p.dim) {
            Dim.SPEED -> 1.0; Dim.ENERGY -> maxOf(5.0, Math.abs(value) * 0.01); Dim.DEPTH_MM -> 1.0
            Dim.HEIGHT_M -> maxOf(50.0, Math.abs(value) * 0.01); Dim.TEMP_C -> 0.15; Dim.LAPSE -> 0.1
        }
        return maxOf(base, step * 0.6)
    }

    private fun matches(f: Fact, v: Double, step: Double): Boolean {
        val tol = tolerance(f.param, f.value, step)
        // CIN sign conventions differ between sources, so a CIN quoted with the other sign still matches its magnitude.
        return Math.abs(f.value - v) <= tol || (f.param == Param.CIN && Math.abs(Math.abs(f.value) - Math.abs(v)) <= tol)
    }

    private val REGIONAL_WORDS = Regex("\\b(regional|nearby|elsewhere|other places?|away|surrounding|another place|outside|downstream|lowlands?|coast(al)?)\\b")
    private val OBS_WORDS = Regex("\\b(measured|observ\\w*|station|currently|current|right now|this morning|at present)\\b")
    private val MODEL_WORDS = Regex("\\b(models?'?|forecasts?|forecast to|ecmwf|gfs|icon|ukmo|met office|predicted|projected)\\b")
    private val COMPARE_WORDS = Regex("\\b(than|drier|moister|wetter|warmer|cooler|colder|differs?|difference|compared|versus|vs|mismatch|lower|higher)\\b")
    private val JUDGE_WORDS = Regex("\\b(overestimat\\w*|underestimat\\w*|overdo\\w*|underdo\\w*|too (moist|dry|warm|cold|wet|humid|cool|hot)|bias\\w*|inaccura\\w*|wrong|errors?|unreliable|exaggerat\\w*|overstat\\w*|understat\\w*|off by)\\b")
    /** Words that say what a value means: causes, effects, conditions. Labels and units alone are not interpretation. */
    private val INTERPRET = Regex("\\b(could|would|may|might|can|if|unless|because|since|so|therefore|thus|which|but|although|though|however|while|whereas|despite|" +
        "limits?|limiting|supports?|supporting|favou?rs?|favou?rable|suppress\\w*|inhibit\\w*|prevents?|allows?|enables?|enhances?|reduces?|sustains?|triggers?|" +
        "organi[sz]\\w*|initiat\\w*|caps?|capping|mixes?|melt\\w*|evaporat\\w*|weakens?|strengthens?|increases?|decreases?|depends?|needs?|requires?|lacks?|insufficient|enough|marginal)\\b", RegexOption.IGNORE_CASE)
    private val CONDITIONAL = Regex("\\b(if|could|would|may|might|unless|should storms|where storms|any storms)\\b", RegexOption.IGNORE_CASE)
    private val MODEL_TOKENS = listOf("ecmwf", "gfs", "icon", "ukmo", "met office", "access")
    private val NEGATION = Regex("\\b(no|not|none|without|unavailable|missing|absent|lacks?|lacking|cannot|isn't|aren't|wasn't|n't|neither|nor)\\b", RegexOption.IGNORE_CASE)
    private val STRONG = Regex("\\b(very high|strong|stronger|significant|high|higher|large|considerable|substantial|notable|impressive|intense|extreme|robust|steep|marked|pronounced|ample|abundant|plentiful)\\b", RegexOption.IGNORE_CASE)
    private val WEAK = Regex("\\b(weak|weaker|low|lower|minimal|limited|marginal|negligible|little|modest|light|meagre|meager|poor|shallow)\\b", RegexOption.IGNORE_CASE)

    private fun sentences(text: String): List<String> = text.split("\n").flatMap { it.split(Regex("(?<=[.!?])\\s+")) }.map { it.trim() }.filter { it.isNotEmpty() }

    fun check(rawText: String?, snapshot: WeatherSnapshot): ClaimReport {
        val shown = plain(rawText ?: "")
        // Model names carry digits ("IFS 0.25°", "Global 10 km") that are not claims; drop them for checking only.
        val text = norm(shown).replace(Regex("(?i)\\b(IFS|Global)\\s+[\\d.]+\\s*(km|°)"), "$1")
        val facts = facts(snapshot)
        val findings = mutableListOf<Finding>()
        val checks = mutableListOf<NumberCheck>()
        val flagged = mutableSetOf<String>()
        fun review(code: String, quote: String, msg: String) { findings += Finding(Severity.REVIEW, code, quote.take(200), msg); flagged += quote }
        fun note(code: String, quote: String, msg: String) { findings += Finding(Severity.NOTE, code, quote.take(200), msg) }
        fun list(p: Param) = facts.filter { it.param == p }.joinToString(", ") { "${it.shown} (${it.source})" }.ifEmpty { "not available" }
        // A value that matches only a regional point (or the model the sentence names is regional) must be given with its
        // place, never passed off as a local value or local model agreement.
        fun regionalCheck(sentence: String, n: Num, nums: List<Num>, shownNum: String, good: List<Fact>) {
            val lower = sentence.lowercase(Locale.ROOT)
            val prevEnd = nums.filter { it.end <= n.start }.maxOfOrNull { it.end } ?: 0
            val tail = lower.substring(n.end, minOf(lower.length, n.end + 12))
            val named = Regex("^\\s*[(\\[]\\s*(" + MODEL_TOKENS.joinToString("|") + ")").find(tail)?.groupValues?.get(1)
                ?: MODEL_TOKENS.mapNotNull { t -> lower.substring(prevEnd, n.start).lastIndexOf(t).takeIf { it >= 0 }?.let { t to it } }.maxByOrNull { it.second }?.first
            val basis = named?.let { t -> good.filter { it.source.contains(t, true) } }?.takeIf { it.isNotEmpty() } ?: good
            if (basis.all { it.regional }) {
                val places = basis.mapNotNull { it.place?.lowercase(Locale.ROOT) }
                if (places.none { lower.contains(it) } && !REGIONAL_WORDS.containsMatchIn(lower))
                    review("REGIONAL_AS_LOCAL", sentence, "\"$shownNum\" is a regional value (${basis.joinToString { it.source }}), given without its place. Regional values are not local values or local model agreement.")
            }
        }

        for (sentence in sentences(text)) {
            val kws = keywords(sentence)
            val negated = NEGATION.containsMatchIn(sentence)

            val nums = numbers(sentence)
            for (n in nums) {
                val u = n.unit?.lowercase(Locale.ROOT)
                if (u != null && u in IGNORED_UNITS) continue
                if (u == "%" || u == "percent") { checks += NumberCheck(n.text + "%", null, "probability"); review("PROBABILITY", sentence, "Gives a percentage (${n.text}%). The data has no probabilities and the prompt forbids them."); continue }
                // Layer descriptors, not values: 0-6 km, 0-1 km, 1.5 km, 10 m, 2 m.
                if (u == "km" && (n.value in listOf(0.0, 1.0, 1.5, 3.0, 6.0) || sentence.substring(maxOf(0, n.start - 2), n.start).endsWith("-"))) continue
                // Distances ("79 km away"): no height in the data is over 10 km, so these are not values to check.
                if (u == "km" && (n.value > 10 || Regex("^\\s*(away|from|to the|north|south|east|west|distant|inland)").containsMatchIn(sentence.substring(n.end)))) continue
                if (u in setOf("m", "metre", "metres", "meter", "meters") && n.value <= 10) continue
                if (n.value == 0.0 && u == null) continue
                val dim = dimOf(u)
                val v = canonical(n); val step = canonicalStep(n)
                // Attach the number to the nearest keyword of a compatible unit family: before it first, then just after it.
                val before = kws.filter { it.end <= n.start && n.start - it.end <= (if (dim == null) 25 else 70) && (dim == null || dim in it.group.dims) }.maxByOrNull { it.end }
                val after = kws.filter { it.start >= n.end && it.start - n.end <= (if (dim == null) 15 else 40) && (dim == null || dim in it.group.dims) }.minByOrNull { it.start }
                val kw = before ?: after
                val shownNum = n.text + (n.unit?.let { " $it" } ?: "")
                if (kw == null) {
                    if (dim == null) continue                                     // a plain number with no unit or label: not a claim
                    val same = facts.filter { it.param.dim == dim && matches(it, v, step) }
                    if (same.isEmpty()) { checks += NumberCheck(shownNum, null, "not in data"); review("UNSUPPORTED", sentence, "\"$shownNum\" does not match any value in the data.") }
                    else {
                        checks += NumberCheck(shownNum, same.first().param.label, ClaimReport.VERIFIED)
                        regionalCheck(sentence, n, nums, shownNum, same)
                    }
                    continue
                }
                val g = kw.group
                val label = sentence.substring(kw.start, kw.end)
                if (g.notSupplied) {
                    val looksLike = facts.filter { dim != null && it.param.dim == dim && matches(it, v, step) }.map { "${it.param.label} ${it.shown} (${it.source})" }.distinct()
                    checks += NumberCheck(shownNum, label, "parameter not supplied")
                    review(if (g == Group.TRUE_01) "NO_TRUE_0_1KM" else "UNSUPPORTED_PARAMETER", sentence,
                        (if (g == Group.TRUE_01) "Quotes \"$shownNum\" as 0-1 km shear. The data has no true 0-1 km bulk shear; the approximate 10 m-850 hPa value must not be substituted for it."
                        else "Quotes \"$shownNum\" for $label, which is not in the data.") + (if (looksLike.isNotEmpty()) " The number matches ${looksLike.joinToString("; ")}." else ""))
                    continue
                }
                var allowed = g.params
                if (g == Group.DEW || g == Group.TEMP) {
                    // "measured" or "model" just before the number wins over the qualifier before the keyword.
                    val obsQ = Regex("measured|observ|station|airport|actual"); val modelQ = Regex("model|forecast|2 ?m\\b|ecmwf|gfs|icon")
                    val near = sentence.substring(maxOf(kw.end, n.start - 25).coerceAtMost(n.start), n.start).lowercase(Locale.ROOT)
                    val q = sentence.substring(maxOf(0, kw.start - 30), kw.start).lowercase(Locale.ROOT)
                    val obs = when { modelQ.containsMatchIn(near) -> false; obsQ.containsMatchIn(near) -> true; obsQ.containsMatchIn(q) -> true; modelQ.containsMatchIn(q) -> false; else -> null }
                    if (obs == true) allowed = allowed.filter { it.name.startsWith("OBS") }.toSet()
                    else if (obs == false) allowed = allowed.filterNot { it.name.startsWith("OBS") }.toSet()
                }
                val good = facts.filter { it.param in allowed && matches(it, v, step) }
                if (good.isNotEmpty()) {
                    checks += NumberCheck(shownNum, label, ClaimReport.VERIFIED)
                    regionalCheck(sentence, n, nums, shownNum, good)
                    if (g == Group.SHEAR) note("SHEAR_LAYER_NOT_NAMED", sentence, "\"$shownNum\" is given as \"shear\" without its layer; it is the ${good.first().param.label} (${good.first().param.layer}).")
                    // Attribution: the nearest model named before the number, when unambiguous.
                    if (!sentence.contains("respectively", true)) {
                        // A model named right after the number ("960 J/kg (ECMWF)") or, failing that, before it with no other number in between.
                        val tail = sentence.substring(n.end, minOf(sentence.length, n.end + 12)).lowercase(Locale.ROOT)
                        val prevEnd = nums.filter { it.end <= n.start }.maxOfOrNull { it.end } ?: 0
                        val head = sentence.substring(prevEnd, n.start).lowercase(Locale.ROOT)
                        val after = Regex("^\\s*[(\\[]\\s*(" + MODEL_TOKENS.joinToString("|") + ")").find(tail)?.let { it.groupValues[1] to 0 }
                        val mentions = if (after != null) listOf(after) else MODEL_TOKENS.mapNotNull { t -> head.lastIndexOf(t).takeIf { it >= 0 }?.let { t to it } }.sortedByDescending { it.second }
                        val nearest = mentions.firstOrNull()
                        val ambiguous = mentions.size > 1 && nearest != null && nearest.second - mentions[1].second < 20
                        if (nearest != null && !ambiguous && (snapshot.models + snapshot.regional).any { it.label.contains(nearest.first, true) } &&
                            good.none { it.source.contains(nearest.first, true) || it.source == "observation" }) {
                            review("MISATTRIBUTED", sentence, "\"$shownNum\" is attributed to ${nearest.first.uppercase()}, but that ${good.first().param.label} value belongs to ${good.joinToString { it.source }}.")
                        }
                    }
                    continue
                }
                val other = facts.filter { it.param !in allowed && it.param.dim in g.dims && matches(it, v, step) }
                if (other.isNotEmpty()) {
                    checks += NumberCheck(shownNum, label, "mislabelled")
                    val p = other.first().param
                    review("MISLABELLED", sentence, "\"$shownNum\" is labelled \"$label\", but $shownNum is the ${p.label} (${p.layer}) from ${other.joinToString { it.source }}. " +
                        "In the data, ${allowed.joinToString("; ") { "${it.label} is ${list(it)}" }}.")
                } else {
                    checks += NumberCheck(shownNum, label, "not in data")
                    review("UNSUPPORTED", sentence, "\"$shownNum\" for \"$label\" does not match the data (${allowed.joinToString("; ") { "${it.label}: ${list(it)}" }}).")
                }
            }

            // Wording: an intensity word attached to a parameter must agree with the values, using the app's class thresholds.
            for (kw in kws) {
                val d = descriptor(sentence, kw, kws) ?: continue
                val th = snapshot.thresholds
                fun vals(p: Param) = facts.filter { it.param == p && it.source != "observation" }.map { it.value }
                val issue: String? = when (kw.group) {
                    Group.LOW -> vals(Param.LOW_SHEAR).takeIf { it.isNotEmpty() }?.let { v ->
                        if (d && v.max() < LOW_SHEAR_WEAK_KT) "describes approximate low-level shear as \"${word(sentence, kw)}\", but it is ${list(Param.LOW_SHEAR)} (weak)"
                        else if (!d && v.min() >= LOW_SHEAR_STRONG_KT) "describes approximate low-level shear as \"${word(sentence, kw)}\", but it is ${list(Param.LOW_SHEAR)}" else null }
                    Group.DEEP -> vals(Param.DEEP_SHEAR).takeIf { it.isNotEmpty() }?.let { v ->
                        if (d && v.max() * 1.852 < th.shearElevatedKmh) "describes deep-layer shear as \"${word(sentence, kw)}\", but it is ${list(Param.DEEP_SHEAR)}, below the app's elevated class (${SnapshotBuilder.fmt(th.shearElevatedKmh / 1.852)} kt)"
                        else if (!d && v.min() * 1.852 >= th.shearStrongKmh) "describes deep-layer shear as \"${word(sentence, kw)}\", but it is ${list(Param.DEEP_SHEAR)}, in the app's strong class" else null }
                    Group.SHEAR -> {
                        val deep = vals(Param.DEEP_SHEAR); val low = vals(Param.LOW_SHEAR)
                        if (d && deep.isNotEmpty() && deep.max() * 1.852 < th.shearElevatedKmh && (low.isEmpty() || low.max() < LOW_SHEAR_WEAK_KT))
                            "describes shear as \"${word(sentence, kw)}\", but deep-layer shear is ${list(Param.DEEP_SHEAR)} and approximate low-level shear is ${list(Param.LOW_SHEAR)}" else null
                    }
                    Group.CAPE -> vals(Param.CAPE).takeIf { it.isNotEmpty() }?.let { v ->
                        if (d && v.max() < th.capeElevated) "describes CAPE as \"${word(sentence, kw)}\", but it is ${list(Param.CAPE)}, below the app's elevated class (${SnapshotBuilder.fmt(th.capeElevated)} J/kg)"
                        else if (!d && v.min() >= th.capeStrong) "describes CAPE as \"${word(sentence, kw)}\", but it is ${list(Param.CAPE)}" else null }
                    Group.CIN -> vals(Param.CIN).takeIf { it.isNotEmpty() }?.map { Math.abs(it) }?.let { v ->
                        if (d && v.max() < CIN_STRONG) "describes the cap as \"${word(sentence, kw)}\", but CIN is ${list(Param.CIN)} (the app's strong cap is |CIN| ≥ ${SnapshotBuilder.fmt(CIN_STRONG)} J/kg)"
                        else if (!d && v.min() >= CIN_STRONG) "describes the cap as \"${word(sentence, kw)}\", but CIN is ${list(Param.CIN)}" else null }
                    Group.PWAT -> vals(Param.PWAT).takeIf { it.isNotEmpty() }?.let { v ->
                        if (d && v.max() < th.pwatSome) "describes precipitable water as \"${word(sentence, kw)}\", but it is ${list(Param.PWAT)}"
                        else if (!d && v.min() >= th.pwatElevated) "describes precipitable water as \"${word(sentence, kw)}\", but it is ${list(Param.PWAT)}" else null }
                    Group.LAPSE -> vals(Param.LAPSE).takeIf { it.isNotEmpty() }?.let { v ->
                        if (d && v.max() < th.lapseSome) "describes lapse rates as \"${word(sentence, kw)}\", but they are ${list(Param.LAPSE)}, below the app's ${SnapshotBuilder.fmt(th.lapseSome, 1)} °C/km class"
                        else if (!d && v.min() >= th.lapseStrong) "describes lapse rates as \"${word(sentence, kw)}\", but they are ${list(Param.LAPSE)}" else null }
                    Group.FREEZING -> vals(Param.FREEZING).takeIf { it.isNotEmpty() }?.let { v ->
                        if (d && v.max() < th.freezingFavourableBelow) "calls the freezing level \"${word(sentence, kw)}\", but it is ${list(Param.FREEZING)}, below ${SnapshotBuilder.fmt(th.freezingFavourableBelow)} m"
                        else if (!d && v.min() >= th.freezingFavourableBelow) "calls the freezing level \"${word(sentence, kw)}\", but it is ${list(Param.FREEZING)}" else null }
                    else -> null
                }
                issue?.let { if (kw.group == Group.FREEZING) note("WORDING_INDICATOR", sentence, "The text $it. The freezing level is one indicator among several, not a decisive hail boundary.") else review("WORDING", sentence, "The text $it.") }
            }

            // Content rules.
            val lower = sentence.lowercase(Locale.ROOT)
            if (!negated && Regex("\\bwarnings?\\b").containsMatchIn(lower) && Regex("\\b(issued|in effect|in force|current|active)\\b").containsMatchIn(lower) && snapshot.warnings.matched == 0)
                review("WARNING_CLAIM", sentence, "Suggests a warning is in effect; the BOM feed in the snapshot matched none. Official warnings are shown separately.")
            if (snapshot.warnings.matched > 0 && Regex("\\bno (?:\\w+ )?warnings?\\b").containsMatchIn(lower))
                review("WARNING_CONTRADICTION", sentence, "Says there are no warnings, but the BOM feed matched ${snapshot.warnings.matched}.")
            if (!negated && Regex("\\bstorms?\\b.{0,30}\\b(?:is|are)\\s+(?:occurring|ongoing|forming now|underway|observed|present)\\b|(?:radar|lightning|satellite)\\s+(?:shows|indicates|detects|detected|confirms|reveals)").containsMatchIn(lower))
                review("STORM_CLAIM", sentence, "Claims storms are occurring or observed; the snapshot has no radar, lightning or satellite data.")
            if (!negated && snapshot.models.size < 2 && Regex("\\b(models? agree\\w*|agreement between|both models|the models are consistent|consensus|models concur|models? in agreement)\\b").containsMatchIn(lower))
                review("CONSENSUS_CLAIM", sentence, "Claims model agreement, but only ${snapshot.models.size} local model was supplied; regional models are not local agreement.")
            // Observation versus forecast: a judgement of the forecast from an observation far from its valid time is a conflict.
            if (snapshot.obsTiming?.comparable == false && OBS_WORDS.containsMatchIn(lower) && MODEL_WORDS.containsMatchIn(lower)) {
                val h = snapshot.obsTiming?.hoursToValid?.let { " ${SnapshotBuilder.fmt(Math.abs(it))} h" } ?: ""
                if (JUDGE_WORDS.containsMatchIn(lower)) review("OBSERVATION_MISUSED", sentence, "Uses the current observation to judge a forecast valid$h later. The observation describes now, not the forecast time.")
                else if (COMPARE_WORDS.containsMatchIn(lower)) note("OBSERVATION_FORECAST_CONTRAST", sentence, "Contrasts the current observation with a forecast valid$h later; fine as a change over time, not as a check of the forecast.")
            }
            if (!negated && Regex("development\\s+(?:is\\s+|has\\s+been\\s+)?confirmed").containsMatchIn(lower))
                review("DEVELOPMENT_CLAIM", sentence, "Claims development is confirmed; the data cannot confirm it.")
            if (!negated && Regex("\\bprobabilit|\\bchance of\\b|\\blikelihood\\b|\\bodds\\b").containsMatchIn(lower))
                note("PROBABILITY_WORDS", sentence, "Uses probability wording; the data has no probabilities.")
            if (!negated) for ((name, r) in listOf("storm-relative helicity" to "helicity|\\bsrh\\b", "0-1 km bulk shear" to "0-1 ?km", "lifted index" to "lifted index",
                    "radar" to "\\bradar\\b", "lightning" to "\\blightning\\b", "satellite" to "\\bsatellite\\b"))
                if (Regex(r).containsMatchIn(lower) && findings.none { it.quote == sentence.take(200) && it.severity == Severity.REVIEW })
                    review("NOT_SUPPLIED_REFERENCE", sentence, "Refers to $name, which was not supplied.")
        }

        val lowerAll = text.lowercase(Locale.ROOT)
        val allSentences = sentences(text)
        // A comparison is a sentence that names the observation and a model or forecast and contrasts them; the word
        // "measured" alone is not a comparison.
        val compares = allSentences.any { val l = it.lowercase(Locale.ROOT); OBS_WORDS.containsMatchIn(l) && MODEL_WORDS.containsMatchIn(l) && COMPARE_WORDS.containsMatchIn(l) }
        if (snapshot.obsTiming?.comparable == true && !compares)
            note("OBSERVATION_NOT_COMPARED", "", "Does not compare the measured observation with the local model's 2 m values, although they are close in time and place.")
        if (snapshot.models.size > 1 && snapshot.alignment?.let { !it.aligned } == true && !Regex("\\b\\d+ ?h(?:ours?)?\\b|earlier|later|valid times?|timing|different times").containsMatchIn(lowerAll))
            note("TIME_DIFFERENCE_NOT_MENTIONED", "", "Does not mention that the local models' valid times differ.")

        // Interpretation (heuristics): does the reply say what the values mean, or only repeat them?
        val segments = allSentences.filterNot { it.trim().removePrefix("-").trim().let { t -> t.endsWith(":") && t.length < 40 } }
        val numeric = segments.filter { seg -> numbers(seg).any { n -> n.unit != null && n.unit!!.lowercase(Locale.ROOT) !in IGNORED_UNITS } }
        fun interprets(seg: String) = INTERPRET.containsMatchIn(seg.substringAfter(':', seg).takeIf { seg.indexOf(':') in 0..39 } ?: seg)
        val interpretive = segments.count(::interprets)
        val numericOnly = numeric.count { !interprets(it) }
        if (segments.isNotEmpty() && (interpretive < 2 || (numericOnly >= 3 && numericOnly >= 0.6 * numeric.size)))
            note("LIST_ONLY", "", "Mostly repeats values: $interpretive of ${segments.size} statements say what the values mean; $numericOnly of ${numeric.size} statements with numbers only restate them.")
        if (segments.isNotEmpty() && !CONDITIONAL.containsMatchIn(text))
            note("NO_CONDITIONAL", "", "No conditional reasoning (if / could / may / unless): hazards and organisation should be stated as conditional on storms forming.")
        val sections = sectionsOf(text)
        val thin = SnapshotBuilder.HEADINGS.filter { h -> sections[h]?.let { body -> sentences(body).none(::interprets) } ?: false }
        if (thin.isNotEmpty()) note("SECTION_NOT_INTERPRETED", "", "Section(s) without interpretation: ${thin.joinToString(", ")}.")
        sections["Uncertainty"]?.let { u ->
            if (!Regex("missing|not available|not supplied|unavailable|no radar|unknown|only one|single model|differ|disagree|conflict|spread|timing|lead time|resolution", RegexOption.IGNORE_CASE).containsMatchIn(u))
                note("UNCERTAINTY_INCOMPLETE", "", "The Uncertainty section names neither missing information nor conflicting guidance.")
        }
        val missingHeadings = SnapshotBuilder.HEADINGS.filter { h -> !Regex("(?im)^\\s*-?\\s*" + h.replace(" ", "\\s+").replace("organisation", "organi[sz]ation") + "\\s*:").containsMatchIn(text) }
        if (missingHeadings.isNotEmpty() && snapshot.scenario != CORE_FIXTURE) note("SECTIONS", "", "Missing section heading(s): ${missingHeadings.joinToString(", ")}.")
        val words = Regex("[A-Za-z0-9°%][^\\s]*").findAll(shown).count()
        if (words > snapshot.wordLimit) note("LENGTH", "", "$words words; the limit was ${snapshot.wordLimit}.")

        return ClaimReport(findings.distinctBy { Triple(it.code, it.quote, it.message) }, checks, words, text, flagged.toSet())
    }

    const val CORE_FIXTURE = "core-fixture"

    /** Section bodies by heading (headings as the prompt asks; organisation/organization both accepted). */
    private fun sectionsOf(text: String): Map<String, String> {
        val marks = SnapshotBuilder.HEADINGS.mapNotNull { h ->
            Regex("(?im)^\\s*-?\\s*" + h.replace(" ", "\\s+").replace("organisation", "organi[sz]ation") + "\\s*:").find(text)?.let { h to it }
        }.sortedBy { it.second.range.first }
        return marks.mapIndexed { i, (h, m) -> h to text.substring(m.range.last + 1, marks.getOrNull(i + 1)?.second?.range?.first ?: text.length).trim() }.toMap()
    }

    /** true = a "strong" word, false = a "weak" word, null = none or negated. Looks just before the keyword, then just after it. */
    private fun descriptor(s: String, kw: Kw, kws: List<Kw>): Boolean? {
        val from = maxOf(0, kw.start - 28)
        val before = s.substring(from, kw.start)
        // A descriptor word inside another keyword ("low" in "low-level") or with another keyword in between is not this one's.
        val b = (STRONG.findAll(before).map { it to true } + WEAK.findAll(before).map { it to false })
            .filter { (m, _) ->
                val a = from + m.range.first; val e = from + m.range.last + 1
                kws.none { o -> o !== kw && ((o.start < e && a < o.end) || (o.start >= e && o.end <= kw.start)) }
            }
            .maxByOrNull { it.first.range.first }
        if (b != null) {
            val between = before.substring(b.first.range.last + 1)
            val lead = before.substring(0, b.first.range.first).takeLast(15)
            if (!Regex("[.;:,()]").containsMatchIn(between) && !NEGATION.containsMatchIn(lead)) return b.second
        }
        val after = s.substring(kw.end, minOf(s.length, kw.end + 40))
        val m = Regex("^\\s*(?:\\([^)]*\\)\\s*)?(?:values?\\s+)?(?:is|are|was|were|remains?|appears?|looks?|seems?)\\s+(not\\s+)?(?:relatively|fairly|quite|very|rather|somewhat)?\\s*(\\w+)", RegexOption.IGNORE_CASE).find(after) ?: return null
        if (m.groupValues[1].isNotBlank()) return null
        val w = m.groupValues[2]
        return when { STRONG.matches(w) -> true; WEAK.matches(w) -> false; else -> null }
    }

    private fun word(s: String, kw: Kw): String {
        val before = s.substring(maxOf(0, kw.start - 28), kw.start)
        (STRONG.findAll(before) + WEAK.findAll(before)).maxByOrNull { it.range.first }?.let { return it.value }
        val after = s.substring(kw.end, minOf(s.length, kw.end + 40))
        return (STRONG.find(after) ?: WEAK.find(after))?.value ?: "?"
    }
}

enum class Completeness { CONFIRMED_TRUNCATED, COMPLETE_BY_TOKENS, TOKENS_BELOW_LIMIT_BUT_FLAGGED, CORE_SAYS_COMPLETE, UNKNOWN_NO_STATS }

/**
 * Separates "token statistics unavailable" from "output confirmed truncated", as far as the Core reply allows.
 * Core v0.4.0 documents optional token counts without naming the keys, so several likely names are accepted; when none
 * is present the conservative incomplete indicator stays.
 */
data class CompletenessInfo(val state: Completeness, val label: String, val endsMidSentence: Boolean) {
    val conservative: Boolean get() = state != Completeness.COMPLETE_BY_TOKENS && state != Completeness.CORE_SAYS_COMPLETE
    companion object {
        fun assess(r: CoreResult): CompletenessInfo {
            val t = ClaimCheck.plain(r.raw ?: "").trimEnd()
            val mid = t.isNotEmpty() && t.last() !in ".!?)\"'”:" && !t.lines().last().trim().endsWith(":")
            val tail = if (t.isEmpty()) "" else if (mid) " · the text ends mid-sentence" else " · the text ends at a full stop"
            val n = r.outputTokens; val max = r.max
            return when {
                n != null && max != null && n >= max -> CompletenessInfo(Completeness.CONFIRMED_TRUNCATED, "Incomplete: output reached the token limit ($n of $max tokens)", mid)
                n != null && max != null && r.possiblyTruncated == true -> CompletenessInfo(Completeness.TOKENS_BELOW_LIMIT_BUT_FLAGGED, "May be incomplete: $n of $max tokens, but Core still flags possible truncation$tail", mid)
                n != null && max != null -> CompletenessInfo(Completeness.COMPLETE_BY_TOKENS, "Not cut off by the output limit ($n of $max tokens)" + if (mid) tail else "", mid)
                r.possiblyTruncated == false -> CompletenessInfo(Completeness.CORE_SAYS_COMPLETE, "Core reports not truncated (not a guarantee)" + if (mid) tail else "", mid)
                else -> CompletenessInfo(Completeness.UNKNOWN_NO_STATS, "May be incomplete: Core did not report token statistics, so truncation can be neither confirmed nor ruled out$tail", mid)
            }
        }
    }
}
