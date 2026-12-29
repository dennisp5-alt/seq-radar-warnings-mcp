package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal

enum class Bucket(val id: String, val title: String) {
    SUPPORTING("supporting", "Supporting evidence"),
    LIMITING("limiting", "Limiting evidence"),
    CONFLICTING("conflicting", "Conflicting evidence"),
    MISSING("missing", "Missing evidence"),
    LIMITATION("limitation", "Data limitations"),
}

/** Which part of a storm investigation an item informs. Initiation and organisation are always kept apart. */
enum class Aspect(val id: String, val title: String) {
    INITIATION("initiation", "Potential storm initiation"),
    ORGANISATION("organisation", "Potential organisation if storms form"),
    HAIL("hail", "Hail-relevant ingredients"),
    RAIN("rain", "Heavy-rain-relevant ingredients"),
    WIND("wind", "Wind-relevant ingredients"),
    GENERAL("general", "General"),
}

/**
 * One organised piece of evidence. [rule] names the Worker-supplied definition it was compared with, verbatim, so a
 * reader can see that the comparison uses the app's own published classes and nothing invented here.
 */
data class Finding(val bucket: Bucket, val aspect: Aspect, val text: String, val refs: List<String>, val rule: String?, val role: Role?)

/**
 * Sorts model values into supporting and limiting evidence using ONLY the class definitions the Worker publishes in
 * its own `thresholds` object (the app's operational classes). Where the Worker defines no class for a parameter, the
 * value is reported without any judgement. These comparisons restate the app's classes; they are not new thresholds,
 * probabilities or hazard classifications, and they are not universal meteorological boundaries.
 */
object Findings {
    private fun who(m: ModelRec): String {
        val valid = m.validLocal?.let { ", valid ${Fmt.aest(Fmt.local(it))}" } ?: ""
        return when (m.role) {
            Role.LOCAL -> "${m.label} (local common hour${m.point?.let { ", $it" } ?: ""}$valid)"
            Role.PICK_AT_PLACE -> "${m.label} (most-supportive pick at ${m.point ?: "the place"}$valid)"
            Role.REGIONAL -> "${m.label} (regional pick: ${m.point ?: "unnamed point"}${m.distanceKm?.let { ", ${Fmt.plain(it)} km away" } ?: ""}$valid)"
        }
    }

    private fun show(v: ValueRec): String = "${v.number?.let { Fmt.plain(it) } ?: "?"} ${v.unit ?: ""}".trim()

    /** Highest Worker class the value reaches (ascending scales), or null below the lowest class. */
    private fun classAscending(x: BigDecimal, classes: List<Pair<String, BigDecimal>>): Pair<String, BigDecimal>? =
        classes.lastOrNull { x >= it.second }

    /** Lifted index: lower is more unstable, so classes are reached at or below each value. */
    private fun classDescending(x: BigDecimal, classes: List<Pair<String, BigDecimal>>): Pair<String, BigDecimal>? =
        classes.lastOrNull { x <= it.second }

    private data class ClassRule(val key: String, val threshold: String, val aspect: Aspect, val meaning: String)

    private val CLASS_RULES = listOf(
        ClassRule("cape", "cape_jkg", Aspect.INITIATION, "instability"),
        ClassRule("bulk_shear_0_6km", "bulk_shear_0_6km_kmh", Aspect.ORGANISATION, "organisation if storms form"),
        ClassRule("lapse_rate_700_500", "lapse_rate_700_500_c_per_km", Aspect.HAIL, "hail growth"),
        ClassRule("precipitable_water", "precipitable_water_mm", Aspect.RAIN, "heavy rain"),
        ClassRule("wind_700hpa", "wind_700hpa_kmh", Aspect.WIND, "damaging wind"),
    )

    fun classify(models: List<ModelRec>, th: WorkerThresholds): List<Finding> {
        if (!th.present) return emptyList()
        val out = ArrayList<Finding>()
        for (m in models) {
            for (r in CLASS_RULES) {
                val v = m.v(r.key) ?: continue
                val x = v.number ?: continue
                val classes = th.classes(r.threshold)
                if (classes.isEmpty()) continue
                val rule = "thresholds.${r.threshold}: " + classes.joinToString(", ") { "${it.first} ${Fmt.plain(it.second)}" } + (th.note(r.threshold)?.let { " — $it" } ?: "")
                val c = classAscending(x, classes)
                out += if (c != null) Finding(Bucket.SUPPORTING, r.aspect,
                    "${v.param.name} ${show(v)} — ${who(m)}: at or above the app's '${c.first}' class (${Fmt.plain(c.second)}) for ${r.meaning}.", listOf(m.ref), rule, m.role)
                else Finding(Bucket.LIMITING, r.aspect,
                    "${v.param.name} ${show(v)} — ${who(m)}: below the app's lowest class ('${classes[0].first}', ${Fmt.plain(classes[0].second)}) for ${r.meaning}; the app counts no support from it.",
                    listOf(m.ref), rule, m.role)
            }
            // Lifted index: the Worker uses it only when CAPE is missing.
            val cape = m.v("cape")
            val li = m.v("lifted_index")
            if ((cape == null || !cape.available) && li?.number != null) {
                val classes = th.classes("lifted_index_c")
                if (classes.isNotEmpty()) {
                    val rule = "thresholds.lifted_index_c: " + classes.joinToString(", ") { "${it.first} ${Fmt.plain(it.second)}" } + (th.note("lifted_index_c")?.let { " — $it" } ?: "")
                    val c = classDescending(li.number!!, classes)
                    out += if (c != null) Finding(Bucket.SUPPORTING, Aspect.INITIATION,
                        "Lifted index ${show(li)} — ${who(m)}: at or below the app's '${c.first}' value (${Fmt.plain(c.second)}); used because CAPE is unavailable for this model.", listOf(m.ref), rule, m.role)
                    else Finding(Bucket.LIMITING, Aspect.INITIATION,
                        "Lifted index ${show(li)} — ${who(m)}: above the app's lowest value ('${classes[0].first}', ${Fmt.plain(classes[0].second)}); CAPE is unavailable for this model.", listOf(m.ref), rule, m.role)
                }
            }
            // CIN: only a strong cap counts (the Worker never raises a class from CIN).
            val cin = m.v("cin")?.number
            val cap = th.single("cin_strong_cap_jkg")
            if (cin != null && cap != null && cin.abs() > cap)
                out += Finding(Bucket.LIMITING, Aspect.INITIATION,
                    "CIN ${show(m.v("cin")!!)} — ${who(m)}: magnitude above the app's strong-cap value (${Fmt.plain(cap)} J/kg), which lowers the app's development class by one.",
                    listOf(m.ref), "thresholds.cin_strong_cap_jkg: ${Fmt.plain(cap)}" + (th.note("cin_strong_cap_jkg")?.let { " — $it" } ?: ""), m.role)
            // Surface dew point minimum.
            val td = m.v("dew_point")?.number
            val tdMin = th.single("dew_point_min_c")
            if (td != null && tdMin != null && td < tdMin)
                out += Finding(Bucket.LIMITING, Aspect.INITIATION,
                    "2 m dew point ${show(m.v("dew_point")!!)} — ${who(m)}: below the app's minimum (${Fmt.plain(tdMin)} °C), which caps the app's development class at 'some'.",
                    listOf(m.ref), "thresholds.dew_point_min_c: ${Fmt.plain(tdMin)}" + (th.note("dew_point_min_c")?.let { " — $it" } ?: ""), m.role)
            // Freezing level above ground: the Worker counts it favourable for hail reaching the ground when AT OR BELOW its limit
            // (severe-core.js: fzl_agl_m <= favourable_below). A higher freezing level gives hail more depth to melt in.
            val fz = m.v("freezing_level_agl")?.number
            val fzMax = th.single("freezing_level_agl_m", "favourable_below")
            if (fz != null && fzMax != null) {
                val rule = "thresholds.freezing_level_agl_m: favourable at or below ${Fmt.plain(fzMax)} m AGL (Worker: fzl_agl_m <= favourable_below)" + (th.note("freezing_level_agl_m")?.let { " — $it" } ?: "")
                val caveat = " Freezing level alone does not determine hail size or whether severe hail occurs."
                out += if (fz <= fzMax) Finding(Bucket.SUPPORTING, Aspect.HAIL,
                    "Freezing level ${show(m.v("freezing_level_agl")!!)} above ground — ${who(m)}: at or below the app's favourable limit (${Fmt.plain(fzMax)} m AGL), " +
                        "so less depth for hail to melt before reaching the ground.$caveat", listOf(m.ref), rule, m.role)
                else Finding(Bucket.LIMITING, Aspect.HAIL,
                    "Freezing level ${show(m.v("freezing_level_agl")!!)} above ground — ${who(m)}: above the app's favourable limit (${Fmt.plain(fzMax)} m AGL), " +
                        "so more depth for hail to melt before reaching the ground.$caveat", listOf(m.ref), rule, m.role)
            }
            // Dry sub-cloud layer (surface T − Td), calculated from the model's own 2 m values.
            val t = m.v("temperature")?.number
            val spreadC = th.single("dry_subcloud_spread_c")
            if (t != null && td != null && spreadC != null && t.subtract(td) >= spreadC)
                out += Finding(Bucket.SUPPORTING, Aspect.WIND,
                    "2 m temperature minus dew point ${Fmt.plain(t.subtract(td))} °C (calculated from the model's 2 m values) — ${who(m)}: at or above the app's dry sub-cloud value (${Fmt.plain(spreadC)} °C).",
                    listOf(m.ref), "thresholds.dry_subcloud_spread_c: ${Fmt.plain(spreadC)}" + (th.note("dry_subcloud_spread_c")?.let { " — $it" } ?: ""), m.role)
            // Slow storm motion from the mean 850–300 hPa wind.
            val mw = (m.v("mean_wind_850_300")?.value as? Json.Obj)?.num("speed_kmh")?.value
            val slow = th.single("slow_storm_motion_kmh")
            if (mw != null && slow != null && mw <= slow)
                out += Finding(Bucket.SUPPORTING, Aspect.RAIN,
                    "Mean 850–300 hPa wind ${Fmt.plain(mw)} km/h — ${who(m)}: at or below the app's slow-storm value (${Fmt.plain(slow)} km/h).",
                    listOf(m.ref), "thresholds.slow_storm_motion_kmh: ${Fmt.plain(slow)}" + (th.note("slow_storm_motion_kmh")?.let { " — $it" } ?: ""), m.role)
            // Ascent and model rain at this hour.
            val w = m.v("vertical_velocity_700hpa")?.number
            val ascent = th.single("ascent_700hpa_ms")
            if (w != null && ascent != null && w >= ascent)
                out += Finding(Bucket.SUPPORTING, Aspect.INITIATION,
                    "700 hPa vertical velocity ${show(m.v("vertical_velocity_700hpa")!!)} — ${who(m)}: at or above the app's ascent value (${Fmt.plain(ascent)} m/s).",
                    listOf(m.ref), "thresholds.ascent_700hpa_ms: ${Fmt.plain(ascent)}" + (th.note("ascent_700hpa_ms")?.let { " — $it" } ?: ""), m.role)
            val rain = m.v("model_rain")?.number
            val rainSig = th.single("model_rain_signal_mm")
            if (rain != null && rainSig != null && rain >= rainSig)
                out += Finding(Bucket.SUPPORTING, Aspect.INITIATION,
                    "Model rain ${show(m.v("model_rain")!!)} at this hour — ${who(m)}: at or above the app's model-rain signal (${Fmt.plain(rainSig)} mm).",
                    listOf(m.ref), "thresholds.model_rain_signal_mm: ${Fmt.plain(rainSig)}" + (th.note("model_rain_signal_mm")?.let { " — $it" } ?: ""), m.role)
        }
        return out
    }

    /**
     * Local models valid at the same time that fall in different app classes for one parameter. Only when the local
     * models are directly comparable; regional values never take part.
     */
    fun localClassConflicts(models: List<ModelRec>, align: EvidenceReader.Alignment, th: WorkerThresholds): List<Finding> {
        if (!align.comparable || !th.present) return emptyList()
        val members = align.members
        val what = if (align.basis == "local_common_hour") "Local common-hour models (same place and hour)"
            else "Most-supportive picks that coincide at the place and hour (selectively sampled maxima)"
        return CLASS_RULES.mapNotNull { r ->
            val classes = th.classes(r.threshold)
            if (classes.isEmpty()) return@mapNotNull null
            val byModel = members.mapNotNull { m -> m.v(r.key)?.number?.let { x -> Triple(m, x, classAscending(x, classes)?.first ?: "below '${classes[0].first}'") } }
            if (byModel.size < 2 || byModel.map { it.third }.distinct().size < 2) return@mapNotNull null
            val p = Catalogue.param(r.key)
            Finding(Bucket.CONFLICTING, r.aspect,
                "$what fall in different app classes for ${p.name}: " +
                    byModel.joinToString("; ") { "${it.first.label} ${Fmt.plain(it.second)} (${it.third})" } + "." +
                    (Comparability.note(r.key)?.let { " Comparability: $it." } ?: ""),
                byModel.map { it.first.ref }, "thresholds.${r.threshold}", members.first().role)
        }
    }
}
