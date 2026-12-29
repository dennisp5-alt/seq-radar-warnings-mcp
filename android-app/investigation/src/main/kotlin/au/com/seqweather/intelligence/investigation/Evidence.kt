package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal
import java.time.Instant

/**
 * Evidence categories. LOCAL is the Worker's `local_evidence`: every model at the place itself at one common valid hour.
 * PICK_AT_PLACE and REGIONAL are `evidence[]` entries: each model's own most supportive hour and point in the sampled area,
 * at the place or elsewhere. Picks are selectively sampled maxima, never representative simultaneous local conditions.
 */
enum class Role(val id: String, val label: String) {
    LOCAL("local_common_hour", "local common hour"),
    PICK_AT_PLACE("pick_at_place", "most-supportive pick at the place"),
    REGIONAL("regional_pick", "regional most-supportive pick");
    val atPlace: Boolean get() = this != REGIONAL
}

/** One model value exactly as the Worker supplied it. A missing value stays missing (Json.Null), never zero. */
data class ValueRec(
    val param: Param,
    /** Json.Num, or Json.Obj for vector values (mean wind), or Json.Null when unavailable. */
    val value: Json,
    val unit: String?,
    val sourceType: String?,
    val status: String,
    val method: String?,
) {
    val number: BigDecimal? get() = (value as? Json.Num)?.value
    val available: Boolean get() = status != "unavailable"
}

/** One model at one point and one valid time, with provenance and the provenance fields the source did not give. */
data class ModelRec(
    val ref: String,
    val model: String,
    val label: String,
    val sourceKind: String?,
    val role: Role,
    val point: String?,
    val distanceKm: BigDecimal?,
    val elevationM: Json.Num?,
    val runInitUtc: String?,
    val validLocal: String?,
    val leadHours: BigDecimal?,
    val values: List<ValueRec>,
    val provenanceMissing: List<String>,
    /** "local_evidence" (every model at the place, one common hour) or "evidence" (each model's own most-supportive hour and point). */
    val source: String,
    val note: String?,
    /** The model grid cell centre exactly as the Worker returned it: internal only (grid identity); exported rounded, curated places only. */
    val gridLatLon: Pair<BigDecimal, BigDecimal>? = null,
) {
    fun v(key: String): ValueRec? = values.firstOrNull { it.param.key == key }
    val valid: Instant? get() = Fmt.local(validLocal)
}

/** The Worker's own class definitions, read verbatim from the severe feed. Nothing here is a default or an invention. */
class WorkerThresholds(val root: Json?) {
    /** Ordered classes for a threshold object: e.g. cape_jkg → [some=250, elevated=1000, strong=2000]. */
    fun classes(key: String): List<Pair<String, BigDecimal>> {
        val o = root?.obj(key) ?: return emptyList()
        return listOf("some", "elevated", "strong").mapNotNull { k -> o.num(k)?.let { k to it.value } }
    }
    fun single(key: String, field: String = "value"): BigDecimal? = root?.obj(key)?.num(field)?.value
    fun note(key: String): String? = root?.obj(key)?.str("note")
    val present: Boolean get() = root is Json.Obj
}

object EvidenceReader {
    /** Parse a payload; malformed JSON is reported, never guessed at. */
    fun parse(feed: FeedSnapshot?): Pair<Json?, String?> {
        val text = feed?.payloadJson ?: return null to null
        return try { JsonParser.parse(text) to null } catch (e: JsonException) { null to "unreadable payload (${e.message})" }
    }

    /** The place centre from the Worker's own geography (sector "centre", or the first point when none is marked). */
    fun centre(severe: Json?): Json? {
        val geo = severe?.arr("geography") ?: return null
        return geo.firstOrNull { it.str("sector") == "centre" } ?: geo.firstOrNull()
    }

    fun latLonOf(o: Json?): Pair<BigDecimal, BigDecimal>? = latLon(o)
    private fun latLon(o: Json?): Pair<BigDecimal, BigDecimal>? {
        val la = o?.num("latitude")?.value ?: return null
        val lo = o.num("longitude")?.value ?: return null
        return la to lo
    }

    private fun values(aligned: Json?): List<ValueRec> {
        val a = aligned as? Json.Obj ?: return emptyList()
        val keys = a.members.keys.filter { it != "valid_time_aest" }
        // Catalogue order first, then any unknown fields in the Worker's order.
        val ordered = Catalogue.PARAMS.map { it.key }.filter { it in keys } + keys.filter { !Catalogue.known(it) }
        return ordered.mapNotNull { k ->
            val o = a[k] as? Json.Obj ?: return@mapNotNull null
            val raw = o["value"] ?: Json.Null
            val has = raw is Json.Num || raw is Json.Obj
            ValueRec(Catalogue.param(k), if (has) raw else Json.Null, o.str("unit"), o.str("type"),
                Catalogue.status(o.str("type"), has, o.str("method")), o.str("method"))
        }
    }

    /**
     * Local and regional model evidence. With `local_evidence` (Worker PR #61) every model at the place itself is local and
     * evidence[] entries at other points are regional. Without it, an evidence[] entry is local only when its point is the
     * place centre; every other point is regional. Regional values are never counted as local agreement.
     */
    fun models(severe: Json?, retrievedNote: String? = null): List<ModelRec> {
        if (severe == null) return emptyList()
        val centre = centre(severe)
        val centreName = centre?.str("name")
        val centreLL = latLon(centre)
        val out = ArrayList<ModelRec>()
        val le = severe.obj("local_evidence")
        val localModels = le?.arr("models").orEmpty()
        fun rec(e: Json, role: Role, source: String, pointOverride: String?, n: Int): ModelRec {
            val grid = e.obj("grid")
            val gridLL = latLon(grid)
            val dist = if (gridLL != null && centreLL != null) Fmt.distanceKm(centreLL.first, centreLL.second, gridLL.first, gridLL.second) else null
            val aligned = e["aligned"]
            val validLocal = (aligned as? Json.Obj)?.str("valid_time_aest") ?: e.str("valid_time_aest")
            val run = e.str("run_init_utc")
            val lead = Fmt.hours(Fmt.instant(run), Fmt.local(validLocal))
            val point = pointOverride ?: e.str("point")
            val missing = buildList {
                if (point == null) add("sampled point")
                if (dist == null) add("distance from the selected place")
                if (grid?.num("elevation_m") == null) add("elevation")
                if (run == null) add("model initialisation time")
                if (validLocal == null) add("forecast valid time")
                if (lead == null) add("forecast lead time")
                if (aligned !is Json.Obj) add("values at this hour")
            }
            return ModelRec("${when (role) { Role.LOCAL -> "local"; Role.PICK_AT_PLACE -> "pick-at-place"; Role.REGIONAL -> "regional-pick" }}-${n + 1}-${e.str("model") ?: "unknown"}", e.str("model") ?: "unknown", e.str("label") ?: e.str("model") ?: "unknown model",
                e.str("source_kind"), role, point, dist, grid?.num("elevation_m"), run, validLocal, lead, values(aligned), missing, source,
                if (aligned !is Json.Obj) (e.str("note") ?: "no output at this hour") else null, gridLL)
        }
        // local_evidence (when present) is the local common-hour category; every evidence[] entry is a most-supportive pick,
        // at the place or regional. Both categories are kept, never merged.
        localModels.forEachIndexed { n, e -> out += rec(e, Role.LOCAL, "local_evidence", le?.str("point") ?: centreName, n) }
        var p = 0; var r = 0
        severe.arr("evidence").forEach { e ->
            if (centreName != null && e.str("point") == centreName) out += rec(e, Role.PICK_AT_PLACE, "evidence", null, p++)
            else out += rec(e, Role.REGIONAL, "evidence", null, r++)
        }
        // Stable order: local common hour, picks at the place (feed order), regional picks nearest first then by model id.
        val regional = out.filter { it.role == Role.REGIONAL }
            .sortedWith(compareBy<ModelRec>({ it.distanceKm ?: BigDecimal("1e9") }, { it.model }, { it.point ?: "" }))
        return out.filter { it.role == Role.LOCAL } + out.filter { it.role == Role.PICK_AT_PLACE } + regional
    }

    // ---------------------------------------------------------------- safeguards recovered from the experimental branch

    /**
     * Time alignment. Basis "local_common_hour": local_evidence models at one valid hour (a genuine time-aligned local
     * comparison). Basis "coincident_picks": most-supportive picks that happen to share the place and the hour; the
     * alignment is factual, but the values are selectively sampled maxima and do not establish representative conditions.
     */
    data class Alignment(val comparable: Boolean, val basis: String, val text: String, val validTimes: List<String>, val members: List<ModelRec>)

    private fun aligned(ms: List<ModelRec>): Boolean = ms.size >= 2 && ms.all { it.validLocal != null } && ms.map { it.validLocal }.distinct().size == 1

    fun alignment(models: List<ModelRec>, place: String): Alignment {
        val local = models.filter { it.role == Role.LOCAL && it.values.any { v -> v.available } }
        val picks = models.filter { it.role == Role.PICK_AT_PLACE && it.values.any { v -> v.available } }
        val regional = models.count { it.role == Role.REGIONAL }
        fun times(ms: List<ModelRec>) = ms.mapNotNull { it.validLocal }.distinct().sorted()
        fun list(ms: List<ModelRec>) = ms.joinToString("; ") { "${it.label} ${Fmt.aest(it.valid) ?: "valid time unknown"}" }
        return when {
            aligned(local) -> Alignment(true, "local_common_hour",
                "${local.size} models at $place itself at one common hour (${Fmt.aest(Fmt.local(times(local)[0]))}, local evidence): a time-aligned local comparison.", times(local), local)
            local.size == 1 -> Alignment(false, "none", "Local common-hour evidence has one model (${local[0].label}) at $place: no local multi-model comparison is possible.", times(local), local)
            local.size > 1 -> Alignment(false, "none", "Local common-hour models at $place are not valid at one hour (${list(local)}); not compared.", times(local), local)
            aligned(picks) -> Alignment(true, "coincident_picks",
                "${picks.size} models' most-supportive picks fall at $place at the same hour (${Fmt.aest(Fmt.local(times(picks)[0]))}). " +
                    "The alignment is factual, but each value is that model's selectively sampled maximum: it does not establish representative " +
                    "conditions at $place through the forecast period.", times(picks), picks)
            picks.size == 1 -> Alignment(false, "none", "One model's most-supportive pick (${picks[0].label}) is at $place; the other models' picks are elsewhere. " +
                "No local multi-model comparison is possible, and the pick is not representative simultaneous local conditions.", times(picks), picks)
            picks.size > 1 -> Alignment(false, "none", "Most-supportive picks at $place are at different hours (${list(picks)}): differences may reflect " +
                "the selected hours, so they are not treated as agreement or disagreement.", times(picks), picks)
            regional > 0 -> Alignment(false, "none", "Regional most-supportive picks only: no local severe-assessment profile was selected at $place. " +
                "Regional values describe their own places and are not local model agreement.", emptyList(), emptyList())
            else -> Alignment(false, "none", "No model evidence in the cached data.", emptyList(), emptyList())
        }
    }

    /**
     * Spread across the aligned members only (local common hour, or coincident picks, labelled). Never regional, never a
     * probability. Comparability is assessed per parameter: matching place and hour alone does not make values comparable.
     */
    data class Spread(val key: String, val n: Int, val min: BigDecimal, val max: BigDecimal, val unit: String?, val models: List<String>,
                      val basis: String, val quantity: String, val signedValues: List<String>, val comparability: String)

    fun spread(models: List<ModelRec>, align: Alignment): List<Spread> {
        if (!align.comparable) return emptyList()
        return Catalogue.PARAMS.mapNotNull { p ->
            val vs = align.members.mapNotNull { m -> m.v(p.key)?.takeIf { it.number != null }?.let { m to it } }
            if (vs.size < 2) return@mapNotNull null
            val units = vs.map { it.second.unit }.distinct()
            if (units.size != 1) return@mapNotNull null // never mix units
            val cinMagnitude = p.key == "cin" && vs.all { it.second.method?.contains("magnitude") == true }
            if (p.key == "cin" && !cinMagnitude) return@mapNotNull null // sign conventions not established: no CIN spread
            val nums = vs.map { if (cinMagnitude) it.second.number!!.abs() else it.second.number!! }
            Spread(p.key, vs.size, nums.min(), nums.max(), units[0], vs.map { it.first.label }, align.basis,
                if (cinMagnitude) "|CIN| (inhibition magnitude; provider sign conventions differ)" else p.name,
                if (p.key == "cin") vs.map { "${it.first.label} ${Fmt.plain(it.second.number!!)}" } else emptyList(),
                Comparability.assess(p, vs.map { it.second }))
        }
    }

    /** Observation timing and distance rule (recovered): compare only within 3 h of a local valid time and within 25 km. */
    const val OBS_MATCH_HOURS = 3
    const val OBS_MAX_KM = 25

    data class ObsTiming(val comparable: Boolean, val text: String)

    fun observationTiming(observedUtc: String?, stationKm: BigDecimal?, models: List<ModelRec>): ObsTiming {
        val obs = Fmt.instant(observedUtc) ?: return ObsTiming(false, "Observation time unknown: treated as current conditions only.")
        val local = models.filter { it.role.atPlace && it.valid != null }
        if (stationKm != null && stationKm > BigDecimal(OBS_MAX_KM))
            return ObsTiming(false, "The station is ${Fmt.plain(stationKm)} km from the place (more than $OBS_MAX_KM km): current regional context only, not compared with model values.")
        if (local.isEmpty()) return ObsTiming(false, "The observation describes current conditions; there is no model valid time at the place to compare it with.")
        val nearest = local.minByOrNull { Math.abs(java.time.Duration.between(obs, it.valid).toMinutes()) }!!
        val h = Fmt.hours(obs, nearest.valid)!!
        return if (h.abs() <= BigDecimal(OBS_MATCH_HOURS))
            ObsTiming(true, "The observation is ${Fmt.plain(h.abs())} h from ${nearest.label}'s valid time at the place (${nearest.role.label}), within the $OBS_MATCH_HOURS-hour rule, so a direct comparison with its 2 m values is reasonable.")
        else ObsTiming(false, "Current conditions only: the observation is ${Fmt.plain(h.abs())} h ${if (h.signum() > 0) "before" else "after"} the nearest model valid time at the place " +
            "(${Fmt.aest(nearest.valid)}). It describes now, not the forecast time.")
    }
}
