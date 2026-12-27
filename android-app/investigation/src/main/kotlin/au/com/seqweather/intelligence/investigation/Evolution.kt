package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal
import java.math.MathContext
import java.math.RoundingMode

/**
 * Forecast evolution (AR2 stage E, client-side): the current local hourly series compared with a previous one the app
 * stored on this device when a newer model run arrived. Only records that match on model and source, grid point,
 * valid time, parameter definition, unit and method are compared; everything else is listed as not comparable, with
 * the reason. Initialisation times are kept so a change can be attributed to a new run, or to a revision of the same
 * run where the source metadata shows it.
 */
object Evolution {
    data class ParamChange(val key: String, val compared: Int, val maxAbs: BigDecimal?, val maxAtUtc: String?, val meanSigned: BigDecimal?,
                           val previousAtMax: BigDecimal?, val currentAtMax: BigDecimal?)
    data class ModelEvolution(val model: String, val label: String, val relation: String, val previousRun: String?, val currentRun: String?,
                              val commonHours: Int, val changes: List<ParamChange>, val notComparable: Map<String, String>, val reason: String?)

    private val MC = MathContext(12, RoundingMode.HALF_EVEN)
    private fun r(x: BigDecimal, d: Int = 2) = x.setScale(d, RoundingMode.HALF_EVEN).stripTrailingZeros().let { if (it.scale() < 0) it.setScale(0) else it }

    /** previousFetched / currentFetched: the models[].fetched_utc of each payload, when the source supplies it. */
    fun compare(prev: LocalSeries, cur: LocalSeries, previousFetched: Map<String, String?> = emptyMap(), currentFetched: Map<String, String?> = emptyMap()): List<ModelEvolution> =
        cur.models.map { c ->
            val p = prev.models.firstOrNull { it.model == c.model }
            fun none(relation: String, reason: String) = ModelEvolution(c.model, c.label, relation, p?.runInitUtc, c.runInitUtc, 0, emptyList(), emptyMap(), reason)
            when {
                p == null -> return@map none("not comparable", "the model is not in the stored previous series")
                p.sourceKind != c.sourceKind -> return@map none("not comparable", "source changed (${p.sourceKind} → ${c.sourceKind})")
                p.gridLat != c.gridLat || p.gridLon != c.gridLon || p.gridElevationM != c.gridElevationM ->
                    return@map none("not comparable", "a different grid point (the provider's grid cell or terrain height differs)")
                p.runInitUtc == null || c.runInitUtc == null -> return@map none("not comparable", "initialisation time not supplied")
            }
            p!!
            val relation = when {
                c.runInitUtc!! > p.runInitUtc!! -> "new forecast run"
                c.runInitUtc < p.runInitUtc -> return@map none("not comparable", "the stored series is from a newer run than the current one")
                previousFetched[c.model] != null && currentFetched[c.model] != null && previousFetched[c.model] != currentFetched[c.model] -> "same run, fetched again (any difference is a revision of the same run)"
                else -> "same run"
            }
            val pIdx = prev.validUtc.withIndex().associate { it.value to it.index }
            val common = cur.validUtc.withIndex().mapNotNull { (ci, t) -> pIdx[t]?.let { pi -> Triple(t, pi, ci) } }
            val notComparable = LinkedHashMap<String, String>()
            val changes = ArrayList<ParamChange>()
            for ((k, cv) in c.values) {
                val pv = p.values[k] ?: run { notComparable[k] = "not in the previous series"; null } ?: continue
                val pd = prev.dictionary[k]; val cd = cur.dictionary[k]
                if (pd == null || cd == null) { notComparable[k] = "parameter definition not supplied"; continue }
                if (pd.unit != cd.unit) { notComparable[k] = "unit changed (${pd.unit} → ${cd.unit})"; continue }
                if (pd.method != cd.method || pd.type != cd.type || pd.layer != cd.layer || pd.heightReference != cd.heightReference) { notComparable[k] = "parameter definition or method changed"; continue }
                val pt = p.types[k]; val ct = c.types[k]
                if (pt != ct) { notComparable[k] = "value type changed (${pt ?: "default"} → ${ct ?: "default"})"; continue }
                val pairs = common.mapNotNull { (t, pi, ci) -> val a = pv.getOrNull(pi); val b = cv.getOrNull(ci); if (a != null && b != null) Triple(t, a, b) else null }
                if (pairs.isEmpty()) { notComparable[k] = "no common valid hour with values in both"; continue }
                val diffs = pairs.map { (t, a, b) -> Triple(t, b.subtract(a), a to b) }
                val mx = diffs.maxByOrNull { it.second.abs() }!!
                val mean = diffs.fold(BigDecimal.ZERO) { s, d -> s.add(d.second) }.divide(BigDecimal(diffs.size), MC)
                changes += ParamChange(k, pairs.size, r(mx.second.abs()), mx.first, r(mean), mx.third.first, mx.third.second)
            }
            ModelEvolution(c.model, c.label, relation, p.runInitUtc, c.runInitUtc, common.size, changes, notComparable, null)
        }

    const val RULES = "Compared only when model and source, grid point (provider grid cell and terrain height), valid time, parameter definition, " +
        "unit, value type and method all match. A change between two initialisations is forecast evolution; values from the same initialisation " +
        "fetched again are a revision of that run. Differences in valid time or place are never reported as changes. Changes are descriptive " +
        "(current − previous), not skill, probability or a trend forecast. Native and interpolated hours are compared alike; see each series' resolution codes."
}
