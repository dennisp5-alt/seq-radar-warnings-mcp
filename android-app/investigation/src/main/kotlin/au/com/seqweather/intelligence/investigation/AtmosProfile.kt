package au.com.seqweather.intelligence.investigation

import java.time.Duration
import java.time.Instant

/**
 * A deep atmospheric profile the user asked for (Worker /api/deep-profile, contract deep-profile-1). Optional: the app's
 * normal refreshes never fetch it. When it is absent, the report is inv-8 exactly as before (same bytes, same evidence hash).
 */
data class DeepProfileSnapshot(val payloadJson: String, val retrievedAt: Instant)

/**
 * inv-9 extension: the atmospheric_profile section, its canonical evidence form and its four validation rules.
 * Values are copied from the Worker response without recalculation; only their presentation is arranged here.
 * Environmental evidence only: not used by the app assessment, and no hail size, track, arrival time or wind forecast.
 */
object AtmosProfile {
    const val CONTRACT = "deep-profile-1"
    const val SCHEMA = "inv-9"
    const val RULES = 4
    val MOTIONS = setOf("bunkers_left", "bunkers_right", "mean_wind_0_6km", "observed")
    private val STATUSES = setOf("direct", "calculated", "assumed", "observed", "unavailable")

    const val RULE_TEXT = "User-requested deep profile: environmental evidence from each model run separately, copied from the Worker without change. " +
        "It is not used by the app's assessment or warnings. Storm motions are assumptions unless marked observed; helicity is not a forecast of rotating storms; " +
        "DCAPE is not a wind forecast. No hail sizes, storm tracks or arrival times are produced."

    /** Canonical evidence form (part of the evidence hash only when present). */
    fun canonical(s: DeepProfileSnapshot?): Json? = s?.let {
        val payload: Json = try { JsonParser.parse(it.payloadJson) } catch (e: JsonException) { Json.Str(it.payloadJson) }
        Json.obj("retrieved_utc" to Json.Str(it.retrievedAt.toString()), "payload" to payload)
    }

    private fun line(j: Json?): Json = when (j) { is Json.Str -> Json.Str(Fmt.line(j.value) ?: ""); null -> Json.Null; else -> j }
    private fun copyValue(v: Json): Json = when (v) {
        // Every member of a value is kept (its provenance: start level, levels used, interpolation, reason); strings are single-line.
        is Json.Obj -> if (v.members.containsKey("status")) Json.Obj(LinkedHashMap(v.members.mapValues { (_, x) -> if (x is Json.Str) line(x) else x }))
            else Json.Obj(LinkedHashMap(v.members.mapValues { copyValue(it.value) }))   // a group keyed by storm motion
        else -> Json.Null
    }

    fun section(s: DeepProfileSnapshot, reference: Instant, curated: Boolean): Json.Obj {
        val age = Duration.between(s.retrievedAt, reference).toMinutes()
        val head = linkedMapOf<String, Json>("status" to Json.Str("included"), "requested" to Json.Str("user-initiated deep acquisition"),
            "provider" to Json.Str("SEQ Weather Worker /api/deep-profile, model data from Open-Meteo.com (CC BY 4.0)"),
            "retrieved_utc" to Json.Str(s.retrievedAt.toString()), "retrieved_aest" to Json.str(Fmt.aest(s.retrievedAt)), "age_minutes" to Json.num(age),
            "rule" to Json.Str(RULE_TEXT))
        val p = try { JsonParser.parse(s.payloadJson) } catch (e: JsonException) { null }
        if (p !is Json.Obj) return Json.Obj(head.also { it["status"] = Json.Str("unreadable"); it["reason"] = Json.Str("the stored deep profile is not valid JSON") })
        head["contract"] = line(p["contract"])
        if (p.str("contract") != CONTRACT) return Json.Obj(head.also { it["status"] = Json.Str("unreadable"); it["reason"] = Json.Str("unknown contract '${p.str("contract") ?: "none"}' (expected $CONTRACT)") })
        head["response_status"] = line(p["status"])
        p.obj("place")?.let { pl -> head["place"] = Json.Obj(linkedMapOf<String, Json>("id" to line(pl["id"]), "name" to line(pl["name"])).also { m ->
            if (curated) { pl.num("latitude")?.let { m["latitude"] = Json.num(Fmt.coord2(it.value)) }; pl.num("longitude")?.let { m["longitude"] = Json.num(Fmt.coord2(it.value)) } } }) }
        head["independence"] = line(p["independence"])
        head["notes"] = p["notes"] ?: Json.Null
        head["definitions"] = p["definitions"] ?: Json.Null
        head["models"] = Json.arr(p.arr("models").map { mm ->
            val m = linkedMapOf<String, Json>()
            for (k in listOf("model", "label", "product", "status", "reason", "run_init_utc", "run_available_utc", "native_step_hours", "source")) mm[k]?.let { m[k] = line(it) }
            mm.obj("grid")?.let { g -> m["grid"] = Json.Obj(linkedMapOf<String, Json>().also { gm ->
                if (curated) { g.num("latitude")?.let { gm["latitude"] = Json.num(Fmt.coord2(it.value)) }; g.num("longitude")?.let { gm["longitude"] = Json.num(Fmt.coord2(it.value)) } }
                gm["elevation_m"] = g["elevation_m"] ?: Json.Null }) }
            mm["fields"]?.let { m["fields"] = it }
            m["steps"] = Json.arr(mm.arr("steps").map { st ->
                val v = st.obj("values")
                Json.obj("valid_utc" to line(st["valid_utc"]), "valid_aest" to Json.str(st.str("valid_utc")?.let { t -> try { Fmt.aest(Instant.parse(t.replace(Regex("Z$"), ":00Z"))) } catch (e: Exception) { null } }),
                    "levels_above_ground" to (st["levels_above_ground"] ?: Json.Null), "levels_below_ground" to (st["levels_below_ground"] ?: Json.Null),
                    "values" to (v?.let { vv -> Json.Obj(LinkedHashMap(vv.members.mapValues { copyValue(it.value) })) } ?: Json.Null))
            })
            Json.Obj(m)
        })
        return Json.Obj(head)
    }

    /** The four inv-9 rules; called only when the section is present. */
    fun validate(r: Json, add: (String, String) -> Unit) {
        val ap = r.obj("atmospheric_profile") ?: return
        val defs = ap.obj("definitions")
        val labels = defs?.obj("storm_motion")?.obj("labels")?.members?.keys.orEmpty()
        val seen = HashSet<String>()
        for (m in ap.arr("models")) {
            val id = m.str("model") ?: "?"
            if (!seen.add(id)) add("profile-mixes-runs", "model $id appears more than once")
            if (m.arr("steps").isNotEmpty() && (m["run_init_utc"] !is Json.Str || m.str("run_init_utc") == null)) add("profile-mixes-runs", "model $id has steps without a single run identity")
            for (st in m.arr("steps")) {
                val v = st.obj("values") ?: continue
                for ((k, x) in v.members) {
                    if (k.startsWith("srh_")) {
                        for ((mk, sv) in (x as? Json.Obj)?.members.orEmpty()) {
                            if (mk !in MOTIONS || (mk != "observed" && mk !in labels)) add("helicity-without-motion", "$id ${st.str("valid_utc")} $k uses an unlabelled storm motion '$mk'")
                            val motion = v.obj("storm_motion")?.obj(mk)?.str("status")
                            if (sv.str("status") == "calculated" && motion !in setOf("assumed", "observed")) add("helicity-without-motion", "$id ${st.str("valid_utc")} $k for '$mk' has no stated storm motion")
                            checkValue(id, st.str("valid_utc"), "$k.$mk", sv, add)
                        }
                    } else if (k == "storm_motion") {
                        for ((mk, sv) in (x as? Json.Obj)?.members.orEmpty()) if (sv.str("status") != "unavailable" && sv.str("status") !in setOf("assumed", "observed"))
                            add("helicity-without-motion", "$id storm motion '$mk' is not labelled assumed or observed")
                    } else {
                        if (defs?.obj(k) == null) add("shear-layer-mislabelled", "$id value '$k' has no definition")
                        checkValue(id, st.str("valid_utc"), k, x, add)
                    }
                }
            }
        }
        for (km in listOf(1, 3, 6)) {
            val d = defs?.obj("bulk_shear_0_${km}km") ?: continue
            if (!(d.str("method") ?: "").contains("${km},000 m above ground")) add("shear-layer-mislabelled", "bulk_shear_0_${km}km is not defined as a layer from 10 m to ${km},000 m above ground")
        }
        if (Regex("(?i)10 ?m[^\"]{0,12}500 ?hPa").containsMatchIn(JsonWriter.canonical(defs ?: Json.Null))) add("shear-layer-mislabelled", "a 10 m to 500 hPa difference is described in the definitions")
    }

    private fun checkValue(id: String, t: String?, k: String, x: Json, add: (String, String) -> Unit) {
        val st = x.str("status")
        if (st == null || st !in STATUSES) { add("missing-as-zero", "$id $t $k has no recognised status"); return }
        if (st == "unavailable" && (x["value"] != null || x.str("reason") == null)) add("missing-as-zero", "$id $t $k is unavailable but carries a value or no reason")
        if (st in setOf("direct", "calculated") && x["value"] !is Json.Num) add("missing-as-zero", "$id $t $k is $st without a numeric value")
    }

    /** Compact view: 6-hourly steps (every second 3-hourly step) and no interpolation lists; named in 'summarised'. */
    fun compact(m: MutableMap<String, Json>, note: (String, String) -> Unit) {
        val ap = m["atmospheric_profile"] as? Json.Obj ?: return
        if (ap.str("status") != "included") return
        val x = LinkedHashMap(ap.members)
        x["models"] = Json.arr(ap.arr("models").map { mm -> Json.Obj(LinkedHashMap((mm as Json.Obj).members).also { mo ->
            mo["steps"] = Json.arr(mm.arr("steps").filterIndexed { i, _ -> i % 2 == 0 }.map { st -> Json.Obj(LinkedHashMap((st as Json.Obj).members).also { sm ->
                sm["values"] = st.obj("values")?.let { v -> Json.Obj(LinkedHashMap(v.members.mapValues { (_, y) -> strip(y) })) } ?: Json.Null }) }) }) })
        m["atmospheric_profile"] = Json.Obj(x)
        note("atmospheric_profile.models[].steps", "every second step (6-hourly) with all values, statuses and reasons; the 3-hourly steps and the interpolation lists are in the full export")
    }
    private fun strip(y: Json): Json = when (y) {
        is Json.Obj -> if (y.members.containsKey("status")) Json.Obj(LinkedHashMap(y.members).also { it.remove("interpolated") }) else Json.Obj(LinkedHashMap(y.members.mapValues { strip(it.value) }))
        else -> y
    }
}
