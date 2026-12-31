package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode

/**
 * Snapshot changes between a previous model-evidence snapshot stored on this device and the current one (AR2 stage E,
 * client-side, with the AR2 corrections).
 *
 * Open-Meteo's live series may combine successive runs, and the Worker's run_init_utc is the latest run reported when it
 * fetched, so the originating run of each value is not verified. Run-to-run claims are therefore made only when both
 * series state per-value run provenance. Otherwise each model gets one of these categories:
 *  1 verified_new_run              per-value provenance: a newer run in the current snapshot
 *  2 same_verified_run_unchanged   per-value provenance: the same run, identical values
 *  3 refetched_identical           identical values at every compared hour; only the retrieval differs
 *  4 changed_uncertain_cause       values changed, the reported latest run did not: the cause is not known
 *  5 uncertain_run_provenance      the reported latest run changed, but values are not attributable to a run
 *  6 not_comparable                identity, definition, method or time order does not allow a comparison
 * A changed retrieval time alone is never described as a model-run revision.
 */
object Evolution {
    enum class Category(val id: String, val label: String) {
        VERIFIED_NEW_RUN("verified_new_run", "verified new forecast run"),
        SAME_VERIFIED_RUN_UNCHANGED("same_verified_run_unchanged", "same verified run, values unchanged"),
        REFETCHED_IDENTICAL("refetched_identical", "re-fetched evidence: identical values"),
        CHANGED_UNCERTAIN_CAUSE("changed_uncertain_cause", "served data changed; cause uncertain"),
        UNCERTAIN_RUN_PROVENANCE("uncertain_run_provenance", "originating run of the values not verified"),
        NOT_COMPARABLE("not_comparable", "not comparable"),
    }

    data class ParamChange(val key: String, val compared: Int, val nativeCompared: Int, val maxAbs: BigDecimal?, val maxAtUtc: String?, val maxAtResolution: String?,
                           val meanSigned: BigDecimal?, val previousAtMax: BigDecimal?, val currentAtMax: BigDecimal?, val gridIdentity: String)
    data class ModelEvolution(val model: String, val label: String, val category: Category, val previousRun: String?, val currentRun: String?,
                              val commonHours: Int, val changes: List<ParamChange>, val notComparable: Map<String, String>, val reason: String?,
                              val gridIdentity: GridIdentity.Result?, val valuesChanged: Boolean)

    private val MC = MathContext(12, RoundingMode.HALF_EVEN)
    private fun r(x: BigDecimal, d: Int = 2) = x.setScale(d, RoundingMode.HALF_EVEN).stripTrailingZeros().let { if (it.scale() < 0) it.setScale(0) else it }
    private fun perValue(ls: LocalSeries) = ls.runProvenance?.startsWith("per value") == true

    /**
     * previousFetched / currentFetched: models[].fetched_utc of each payload, when supplied. previousChecked / currentChecked:
     * each payload's checked_utc, used to refuse comparisons where the stored snapshot is not older than the current one.
     */
    fun compare(prev: LocalSeries, cur: LocalSeries, previousFetched: Map<String, String?> = emptyMap(), currentFetched: Map<String, String?> = emptyMap(),
                previousChecked: String? = null, currentChecked: String? = null): List<ModelEvolution> {
        val pc = Fmt.instant(previousChecked); val cc = Fmt.instant(currentChecked)
        val olderOk = pc == null || cc == null || pc.isBefore(cc)
        return cur.models.map { c ->
            val p = prev.models.firstOrNull { it.model == c.model }
            fun none(reason: String, gi: GridIdentity.Result? = null) =
                ModelEvolution(c.model, c.label, Category.NOT_COMPARABLE, p?.runInitUtc, c.runInitUtc, 0, emptyList(), emptyMap(), reason, gi, false)
            if (!olderOk) return@map none("the stored snapshot (checked $previousChecked) is not older than the current one (checked $currentChecked)")
            if (p == null) return@map none("the model is not in the stored snapshot")
            if (p.sourceKind != c.sourceKind) return@map none("source changed (${p.sourceKind} → ${c.sourceKind})")
            if (prev.schema != cur.schema) return@map none("series format changed (${prev.schema} → ${cur.schema})")
            if (prev.methodVersion != null && cur.methodVersion != null && prev.methodVersion != cur.methodVersion)
                return@map none("calculation method version changed (${prev.methodVersion} → ${cur.methodVersion})")
            val gi = GridIdentity.compare(p, c)
            if (gi.status == "unavailable" || gi.status == "different") return@map none("grid identity ${gi.status}: ${gi.basis}", gi)
            if (p.runInitUtc != null && c.runInitUtc != null && c.runInitUtc < p.runInitUtc)
                return@map none("the stored snapshot reports a newer run (${p.runInitUtc}) than the current one (${c.runInitUtc})", gi)

            val pIdx = prev.validUtc.withIndex().associate { it.value to it.index }
            val common = cur.validUtc.withIndex().mapNotNull { (ci, t) -> pIdx[t]?.let { pi -> Triple(t, pi, ci) } }
            val notComparable = LinkedHashMap<String, String>()
            val changes = ArrayList<ParamChange>()
            var anyChange = false
            for ((k, cv) in c.values) {
                val pv = p.values[k]
                if (pv == null) { notComparable[k] = "not in the stored snapshot"; continue }
                val pd = prev.dictionary[k]; val cd = cur.dictionary[k]
                if (pd == null || cd == null) { notComparable[k] = "parameter definition not supplied"; continue }
                if (pd.unit != cd.unit) { notComparable[k] = "unit changed (${pd.unit} → ${cd.unit})"; continue }
                if (pd.temporal != cd.temporal) { notComparable[k] = "temporal meaning or accumulation interval changed"; continue }
                if (pd.method != cd.method || pd.type != cd.type || pd.layer != cd.layer || pd.heightReference != cd.heightReference ||
                    pd.derivation != cd.derivation || pd.levels != cd.levels) { notComparable[k] = "parameter definition or method changed"; continue }
                if (p.types[k] != c.types[k]) { notComparable[k] = "value type changed (${p.types[k] ?: "default"} → ${c.types[k] ?: "default"})"; continue }
                val pairs = common.mapNotNull { (t, pi, ci) -> val a = pv.getOrNull(pi); val b = cv.getOrNull(ci); if (a != null && b != null) listOf(t, a, b, ci) else null }
                if (pairs.isEmpty()) { notComparable[k] = "no common valid hour with values in both"; continue }
                val diffs = pairs.map { q -> Triple(q[0] as String, (q[2] as BigDecimal).subtract(q[1] as BigDecimal), q) }
                if (diffs.any { it.second.signum() != 0 }) anyChange = true
                val mx = diffs.maxByOrNull { it.second.abs() }!!
                val mean = diffs.fold(BigDecimal.ZERO) { s, d -> s.add(d.second) }.divide(BigDecimal(diffs.size), MC)
                val ci = mx.third[3] as Int
                val nat = pairs.count { c.resolution.getOrNull(it[3] as Int) == 'N' }
                changes += ParamChange(k, pairs.size, nat, r(mx.second.abs()), mx.first, c.resolution.getOrNull(ci)?.toString(), r(mean),
                    mx.third[1] as BigDecimal, mx.third[2] as BigDecimal, gi.status)
            }
            val runChanged = p.runInitUtc != c.runInitUtc
            val fetchedDiffers = previousFetched[c.model] != currentFetched[c.model] || previousChecked != currentChecked
            val category = when {
                changes.isEmpty() && notComparable.isNotEmpty() -> Category.NOT_COMPARABLE
                perValue(prev) && perValue(cur) && runChanged -> Category.VERIFIED_NEW_RUN
                perValue(prev) && perValue(cur) && !runChanged && !anyChange -> Category.SAME_VERIFIED_RUN_UNCHANGED
                runChanged -> Category.UNCERTAIN_RUN_PROVENANCE
                anyChange -> Category.CHANGED_UNCERTAIN_CAUSE
                else -> Category.REFETCHED_IDENTICAL
            }
            val reason = when (category) {
                Category.UNCERTAIN_RUN_PROVENANCE -> "the reported latest run changed (${p.runInitUtc} → ${c.runInitUtc}), but the source does not state which run each value came from, " +
                    "so the differences are not attributed to the new run" + (if (!anyChange) " (no compared value changed)" else "")
                Category.CHANGED_UNCERTAIN_CAUSE -> "values changed while the reported latest run stayed ${c.runInitUtc}; the cause (late data, a partial run, provider processing) is not known"
                Category.REFETCHED_IDENTICAL -> if (fetchedDiffers) "fetched again; every compared value is identical" else "the same evidence"
                else -> null
            }
            ModelEvolution(c.model, c.label, category, p.runInitUtc, c.runInitUtc, common.size, changes, notComparable, reason, gi, anyChange)
        }
    }

    const val RULES = "Compared only when model and source, grid identity (provider grid cell and elevation, checked on the device), valid time, " +
        "parameter definition, unit, temporal accumulation, value type, calculation method and version all match, and the stored snapshot is older. " +
        "The source does not state which run each value came from (a live series may combine runs), so differences are described as snapshot changes, " +
        "never as a model-run revision; a run-to-run claim needs per-value run provenance. A changed retrieval time alone is not a revision. " +
        "Where grid identity is uncertain (a product that combines grids), changes are indicative, not an exact grid-level comparison. " +
        "Interpolated hours are not independent evidence: each change says how many compared hours were native. Changes are current − previous, " +
        "descriptive only: not skill, probability or a trend forecast."
}
