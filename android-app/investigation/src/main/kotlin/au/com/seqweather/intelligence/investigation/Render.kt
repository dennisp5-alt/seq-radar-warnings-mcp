package au.com.seqweather.intelligence.investigation

/** A tiny document model so Markdown and plain text are rendered from the same blocks (which come from the report tree). */
sealed class Block {
    data class H(val level: Int, val text: String) : Block()
    data class P(val text: String) : Block()
    data class Bullets(val items: List<String>) : Block()
    data class Table(val headers: List<String>, val rows: List<List<String>>) : Block()
}

/**
 * Turns an inv-1 report into readable blocks. It only reads the report tree, so the human-readable formats can never
 * contain evidence that the JSON export does not.
 */
object DocBuilder {
    private fun t(j: Json?): String = when (j) {
        null, Json.Null -> "—"
        is Json.Str -> j.value
        is Json.Num -> Json.plain(j.value)
        is Json.Bool -> if (j.value) "yes" else "no"
        is Json.Arr -> j.items.joinToString(", ") { t(it) }
        is Json.Obj -> j.members.entries.joinToString("; ") { "${it.key}: ${t(it.value)}" }
    }
    private fun has(j: Json?) = j != null && j != Json.Null && !(j is Json.Str && j.value.isBlank())
    private fun compact(r: Json) = r.obj("export_detail")?.str("option") == "compact"
    /** Every finding text anywhere inside a section (findings are objects with "text"). */
    private fun texts(j: Json): Set<String> = when (j) {
        is Json.Obj -> (if (j["text"] is Json.Str && j["aspect"] != null) setOf(t(j["text"])) else emptySet()) + j.members.values.flatMap { texts(it) }
        is Json.Arr -> j.items.flatMap { texts(it) }.toSet()
        else -> emptySet()
    }

    /**
     * Compact model evidence: per category, one provenance table (one row per model) and one parameter × model value table;
     * each parameter's layer and method are stated once (methods that differ between models are all listed). Every value,
     * status and provenance item of the full records is kept.
     */
    private fun compactRecords(b: MutableList<Block>, records: List<Json>) {
        for ((cat, recs) in records.groupBy { t(it["category"]) }) {
            b += Block.H(3, "$cat (${recs.size} model record${if (recs.size == 1) "" else "s"})")
            b += Block.Table(listOf("Model", "Point", "Distance km", "Grid (0.01°)", "Elevation m", "Run (AEST)", "Valid (AEST)", "Lead h", "Selection", "Provenance not supplied"),
                recs.map { m -> listOf(t(m["label"]), t(m["point"]), t(m["distance_from_place_km"]), m.obj("grid_cell_centre_rounded")?.let { "${t(it["latitude"])}, ${t(it["longitude"])}" } ?: "—",
                    t(m["elevation_m"]), t(m["run_init_aest"]), Fmt.aest(Fmt.local((m["valid_time_aest"] as? Json.Str)?.value)) ?: "unknown", t(m["lead_hours"]), t(m["selection"]),
                    t(m["provenance_missing"]).ifBlank { "none" } + (if (has(m["note"])) "; ${t(m["note"])}" else "")) })
            val params = LinkedHashMap<String, Json>()
            recs.forEach { m -> m.arr("values").forEach { v -> params.putIfAbsent(t(v["parameter"]), v) } }
            b += Block.Table(listOf("Parameter") + recs.map { t(it["label"]) }, params.keys.map { k -> listOf(t(params.getValue(k)["name"])) + recs.map { m ->
                m.arr("values").firstOrNull { t(it["parameter"]) == k }?.let { v -> valueText(v) + (if (has(v["converted"])) " (${t(v.obj("converted")?.get("value"))} kt)" else "") +
                    (if (t(v["status"]) != "direct") " [${t(v["status"])}]" else "") } ?: "—" } })
            b += Block.Bullets(params.keys.map { k -> val v = params.getValue(k)
                val methods = recs.mapNotNull { m -> m.arr("values").firstOrNull { t(it["parameter"]) == k }?.let { x -> t(x["method"]).takeIf { has(x["method"]) }?.let { t(m["label"]) to it } } }
                val distinct = methods.map { it.second }.distinct()
                "${t(v["name"])}: ${t(v["layer"])}" + (if (has(v["height_reference"])) "; ${t(v["height_reference"])}" else "") +
                    (when { distinct.isEmpty() -> ""; distinct.size == 1 -> "; method: ${distinct[0]}"; else -> "; methods: " + methods.joinToString("; ") { "${it.first} ${it.second}" } }) })
        }
    }

    /** Cloud cover and pressure at the place's grid point (At a Glance request), every hour per model, then its evolution. */
    private fun surface(b: MutableList<Block>, sc: Json?) {
        if (sc == null) return
        b += Block.H(3, "Cloud cover and pressure (At a Glance request, place grid point)")
        if (sc.bool("available") != true) { b += Block.P(t(sc["note"])); return }
        val models = sc.arr("models")
        val valid = sc.arr("valid_aest").map { t(it) }; val utc = sc.arr("valid_utc").map { t(it) }
        b += Block.P("${t(sc["source"])}. Cells: total cloud %" + (if (sc.bool("layered_cloud_and_pressure_requested") == true) " (low/mid/high %), MSL pressure hPa [3 h change, derived from the same model]" else "") +
            "; * interpolated hour, ? unknown. ${t(sc["comparability"])}")
        if (models.any { (it.obj("values") as? Json.Obj)?.members?.isNotEmpty() == true }) {
            fun at(m: Json, k: String, i: Int) = ((m.obj("values")?.get(k) as? Json.Arr)?.items?.getOrNull(i) as? Json.Num)?.let { Json.plain(it.value) }
            b += Block.Table(listOf("Valid (AEST)", "Valid (UTC)") + models.map { t(it["label"]) }, valid.indices.map { i ->
                listOf(valid[i], utc.getOrElse(i) { "—" }) + models.map { m ->
                    val total = at(m, "cloud_cover", i) ?: "—"
                    val layers = listOf("cloud_cover_low", "cloud_cover_mid", "cloud_cover_high").map { at(m, it, i) }
                    val p = at(m, "pressure_msl", i); val pt = at(m, "pressure_tendency_3h", i)
                    total + (if (layers.any { it != null }) " (${layers.joinToString("/") { it ?: "—" }})" else "") + (p?.let { " · $it" + (pt?.let { x -> " [$x]" } ?: "") } ?: "") +
                        when (t(m["resolution"]).getOrNull(i)) { 'I' -> "*"; 'U' -> "?"; else -> "" }
                } })
        }
        sc.obj("evolution")?.let { ev -> if (ev.arr("items").isNotEmpty()) { b += Block.P(t(ev["note"])); b += Block.Bullets(ev.arr("items").map { t(it["text"]) }) } }
        b += Block.P(t(sc["note"]))
    }
    private fun classes(j: Json?) = (j as? Json.Obj)?.members?.entries?.joinToString("; ") { "${it.key} ${t(it.value)}" } ?: "—"
    /** A model value with its unit; a wind vector is written as speed and direction ("30.8 km/h from 229° (SW)"), never as raw fields. */
    private fun valueText(v: Json): String = when {
        v["value"] == Json.Null -> "not available"
        has(v["display"]) -> t(v["display"])
        else -> "${t(v["value"])} ${t(v["unit"])}".trim()
    }
    /** A table, or a sentence saying why it is empty: an export never shows an unexplained empty table. */
    private fun table(b: MutableList<Block>, headers: List<String>, rows: List<List<String>>, empty: String) {
        if (rows.isEmpty()) b += Block.P(empty) else b += Block.Table(headers, rows)
    }
    private fun findings(arr: Json?) = (arr as? Json.Arr)?.items.orEmpty().map { f -> t(f["text"]) }

    /** inv-9: the user-requested deep profile, one table per model run, with every unavailable value's reason listed. */
    private fun atmosProfile(b: MutableList<Block>, ap: Json) {
        b += Block.H(2, "Deep atmospheric profile (user-requested, environmental evidence)")
        b += Block.P(t(ap["rule"]))
        b += Block.P("Retrieved ${t(ap["retrieved_aest"])} (${t(ap["age_minutes"])} min before the snapshot reference) from ${t(ap["provider"])}; contract ${t(ap["contract"])}; response status ${t(ap["response_status"])}.")
        if (t(ap["status"]) != "included") { b += Block.P("Not usable: ${t(ap["reason"])}"); return }
        if (has(ap["independence"])) b += Block.P(t(ap["independence"]))
        val defs = ap.obj("definitions")
        fun cell(v: Json?, suffix: String = ""): String = when (v?.str("status")) {
            null -> "—"; "unavailable" -> "n/a"
            else -> (if (v["kmh"] != null) "${t(v["kmh"])} from ${t(v["from_deg"])}°" else t(v["value"])) + suffix
        }
        val motions = listOf("bunkers_left" to "L", "bunkers_right" to "R", "mean_wind_0_6km" to "mean")
        for (m in ap.arr("models")) {
            b += Block.H(3, "${t(m["label"])}: run ${t(m["run_init_utc"])} (${t(m["status"])}, ${t(m["source"])})")
            if (has(m["reason"])) b += Block.P(t(m["reason"]))
            m.obj("fields")?.let { f ->
                val vv = f.obj("levels_supplied")?.arr("vertical_velocity").orEmpty()
                b += Block.P("Surface fields not supplied by this model: ${f.arr("surface_missing").joinToString(", ") { t(it) }.ifEmpty { "none" }}. " +
                    "Vertical velocity supplied at: ${if (vv.isEmpty()) "no level" else vv.joinToString(", ") { t(it) } + " hPa"}. Grid elevation ${t(m.obj("grid")?.get("elevation_m"))} m.")
            }
            val steps = m.arr("steps")
            val rows = steps.map { st -> val v = st.obj("values")
                listOf(t(st["valid_aest"]), cell(v?.obj("dcape")), motions.joinToString(" / ") { (k, _) -> cell(v?.obj("srh_0_3km")?.obj(k)) },
                    motions.joinToString(" / ") { (k, _) -> cell(v?.obj("srh_0_1km")?.obj(k)) },
                    listOf("bulk_shear_0_1km", "bulk_shear_0_3km", "bulk_shear_0_6km").joinToString(" / ") { cell(v?.obj(it)) },
                    cell(v?.obj("lcl_height")), "${cell(v?.obj("freezing_level"))} / ${cell(v?.obj("wet_bulb_zero"))}", cell(v?.obj("lapse_700_500")),
                    cell(v?.obj("boundary_layer_height")), "${cell(v?.obj("vertical_velocity_700"))} / ${cell(v?.obj("vertical_velocity_500"))}",
                    cell(v?.obj("height_change_500_12h")), cell(v?.obj("cape_model")), (st.arr("levels_below_ground").joinToString(", ") { t(it) }).ifEmpty { "none" }) }
            table(b, listOf("Valid (AEST)", "DCAPE J/kg", "SRH 0–3 km m²/s² (assumed L / R / mean-wind motion)", "SRH 0–1 km (L / R / mean)", "Bulk shear 0–1 / 0–3 / 0–6 km, km/h",
                "LCL m AGL", "Freezing level / wet-bulb zero, m AGL", "Lapse 700–500 °C/km", "Boundary layer m", "Vertical velocity 700 / 500 Pa/s", "500 hPa height change 12 h, m",
                "Model CAPE J/kg", "Levels below ground (hPa, masked)"), rows, "No native steps in this model's profile.")
            val reasons = LinkedHashMap<String, MutableSet<String>>()
            for (st in steps) for ((k, x) in st.obj("values")?.members.orEmpty()) {
                if (x.str("status") == "unavailable") reasons.getOrPut(k) { LinkedHashSet() } += t(x["reason"])
                else if (x is Json.Obj && !x.members.containsKey("status")) for ((mk, y) in x.members) if (y.str("status") == "unavailable") reasons.getOrPut("$k ($mk)") { LinkedHashSet() } += t(y["reason"])
            }
            if (reasons.isNotEmpty()) b += Block.Bullets(reasons.map { (k, rs) -> "$k unavailable: ${rs.joinToString("; ")}" })
        }
        val notes = listOfNotNull(defs?.obj("storm_motion")?.str("note"), defs?.obj("srh_0_3km")?.str("note")?.let { "Helicity: $it" }, defs?.obj("dcape")?.str("note")?.let { "DCAPE: $it" })
        val excluded = ap.obj("notes")?.arr("not_included").orEmpty().map { t(it) }
        b += Block.Bullets(notes + listOfNotNull(excluded.takeIf { it.isNotEmpty() }?.let { "Not included: ${it.joinToString(", ")}." }))
    }

    fun blocks(r: Json.Obj): List<Block> {
        val b = ArrayList<Block>()
        b += Block.H(1, t(r["title"]))
        b += Block.P(t(r["notice"]))
        val place = r.obj("place")
        b += Block.Table(listOf("Snapshot", ""), listOf(
            listOf("Place", "${t(place?.get("label"))} (${t(place?.get("region"))}; ${t(place?.get("kind"))}, id ${t(place?.get("id"))})"),
            listOf("Place centre", r.obj("coordinates")?.let { co -> if (co.bool("exported") == true) co.obj("place_centre")?.let { "${t(it["latitude"])}, ${t(it["longitude"])} (rounded to 0.01°; orientation only)" } ?: "not in this snapshot" else t(co["reason"]) } ?: "—"),
            listOf("Profile", "${t(r["profile"])} (schema ${t(r["schema"])})"),
            listOf("Export option", r.obj("export_detail")?.let { "${t(it["title"])}: ${t(it["note"])}" } ?: "Full evidence"),
            listOf("Snapshot reference time", "${t(r["snapshot_reference_aest"])} (${t(r["snapshot_reference_utc"])})"),
            listOf("Export time (UTC)", t(r["export_utc"])),
            listOf("App version", t(r["app_version"])),
            listOf("Engine", "${t(r.obj("generator")?.get("engine"))} ${t(r.obj("generator")?.get("engine_version"))}"),
            listOf("Worker method versions", (r.obj("worker_methods") as? Json.Obj)?.members?.entries?.joinToString(", ") { "${it.key} ${t(it.value)}" }?.ifEmpty { "none stated" } ?: "none stated"),
            listOf("Evidence hash (SHA-256)", t(r.obj("evidence_hash")?.get("value"))),
        ))

        // Data sources.
        b += Block.H(2, "Data sources, freshness and completeness")
        val comp = r.obj("completeness")
        val v = r.obj("validation")
        b += Block.P(if (v?.bool("passed") == true) "Report validation: passed (${t(v["rules_checked"])} consistency rules checked before rendering)."
            else "REPORT VALIDATION PROBLEMS: " + v?.arr("problems").orEmpty().joinToString("; ") { "${t(it["rule"])} (${t(it["detail"])})" } + ".")
        b += Block.P(t(comp?.get("summary")))
        b += Block.P(t(comp?.get("complete_means")))
        comp?.obj("three_concepts")?.let { tc ->
            b += Block.Bullets(listOf("Feeds retrieved: ${t(tc["feeds_retrieved"])}.",
                "Data age: ${t(tc.obj("data_freshness_and_coverage")?.get("rule"))} Observation age: ${t(tc.obj("data_freshness_and_coverage")?.get("observation_age_minutes"))} min; model initialisation: " +
                    tc.obj("data_freshness_and_coverage")?.arr("model_initialisation").orEmpty().joinToString("; ") { "${t(it["model"])} ${t(it["run_init_utc"])} (${t(it["initialisation_age_hours_at_snapshot"])} h before the snapshot)" }.ifEmpty { "not in this snapshot" } + ".",
                "Scientific parameters: ${t(tc.obj("scientific_parameter_completeness")?.get("summary"))}"))
        }
        r.obj("export_detail")?.arr("summarised")?.takeIf { it.isNotEmpty() }?.let { sm ->
            b += Block.P("Summarised in this Compact investigation export (the Full evidence export has every value):")
            b += Block.Bullets(sm.map { "${t(it["section"])}: kept ${t(it["kept"])}." })
        }
        r.obj("evidence_inventory")?.let { inv ->
            b += Block.Table(listOf("Evidence", "Status", "Detail"), inv.arr("items").map { x -> listOf("${t(x["id"])}. ${t(x["name"])}", t(x["status"]), t(x["text"])) })
            b += Block.P(t(inv["privacy"]))
        }
        b += Block.Table(listOf("Feed", "Availability", "Retrieved (AEST)", "Age (min)", "Freshness", "Saved copy", "Note"),
            r.arr("sources").map { s -> listOf(t(s["label"]), t(s["availability"]), t(s["retrieved_aest"]), t(s["age_minutes"]),
                t(s["freshness"]) + (if (has(s["freshness_rule"])) " (rule: ${t(s["freshness_rule"])})" else ""), t(s["saved_copy"]), t(s["note"])) })

        r.obj("evidence_layers")?.let { el ->
            b += Block.P(t(el["rule"]))
            b += Block.Table(listOf("Layer", "Parts of this report"), el.arr("layers").map { l ->
                listOf("${t(l["layer"])}. ${t(l["title"])}", l.arr("parts").joinToString(", ") { t(it) }.ifEmpty { if (t(l["id"]) == "external_ai") "none: not part of this export" else "none in this profile" }) })
            b += Block.P(t(el["external_ai"]))
        }

        // Official warnings first among the weather content.
        val w = r.obj("official_warnings")
        b += Block.H(2, t(w?.get("title")))
        val ws = w?.obj("source")
        val fromFeed = ws?.bool("warning_feed_read") == true
        b += Block.P("Source: ${t(ws?.get("label"))}. ${t(w?.get("summary"))}" +
            (if (has(w?.get("checked_utc"))) " Checked ${t(w?.get("checked_utc"))};" else "") + " currency judged at the snapshot reference time ${t(w?.get("evaluated_at"))}.")
        fun warn(x: Json) = "${t(x["title"])} — ${t(x["issuer"])}; ${t(x["relevance"])}; currency: ${t(x["currency"])} (${t(x["currency_basis"])}); " +
            "issued ${t(x["issued_utc"])}" + (if (has(x["expires"])) "; expires ${t(x["expires"])}" else "") + (if (has(x["url"])) "; ${t(x["url"])}" else "") +
            (if (x.arr("malformed_fields").isNotEmpty()) "; malformed source fields: ${t(x["malformed_fields"])}" else "")
        val ir = ws?.arr("issuer_retrieval").orEmpty()
        if (ir.isNotEmpty()) b += Block.P("Retrieval by issuer: " + ir.joinToString("; ") { r -> "${t(r["issuer"])}: ${t(r["state"])}" +
            (if (has(r["entries"])) " (${t(r["entries"])} entries)" else "") + (if (has(r["error"])) " — ${t(r["error"])}" else "") } + ".")
        if (fromFeed) {
            val detailed = (w?.arr("relevant").orEmpty() + w?.arr("other_current_or_unverifiable").orEmpty() + w?.arr("not_current").orEmpty())
            val groups = w?.obj("lifecycle_groups") as? Json.Obj
            if (w?.arr("relevant")?.isEmpty() == true) b += Block.P("Relevant to this place: no matching entry among those retrieved (not confirmation that no warning exists).")
            for ((id, g) in groups?.members.orEmpty()) {
                val n = g.num("count")?.value?.toInt() ?: 0
                if (n == 0) continue
                b += Block.P("${t(g["label"])}: $n.")
                val items = detailed.filter { it.str("lifecycle") == id }
                // Entries with full detail first; any entry of the group without it (Compact view) from the group's own list.
                val shownKeys = items.map { "${t(it["title"])}|${t(it["issuer"])}" }.toMutableList()
                val rest = g.arr("entries").filter { e -> !shownKeys.remove("${t(e["title"])}|${t(e["issuer"])}") }
                b += Block.Bullets(items.map { warn(it) + (if (has(it["lifecycle_note"])) " ${t(it["lifecycle_note"])}" else "") } +
                    rest.map { e -> "${t(e["title"])} — ${t(e["issuer"])}; ${t(e["relevance"])}; issued ${t(e["issued_utc"])}" + (if (has(e["note"])) ". ${t(e["note"])}" else "") })
            }
            b += Block.P(t(w?.get("lifecycle_rule")))
            b += Block.P("Issuers in the feed: ${t(w?.get("issuers")).ifBlank { "none" }}.")
        } else if (w?.arr("relevant")?.isNotEmpty() == true) {
            b += Block.P("Warnings named in the summary (currency not independently verifiable):"); b += Block.Bullets(w.arr("relevant").map(::warn))
        } else b += Block.P("Relevant, other and expired warnings: not assessed, because the warning feed is not in this snapshot.")
        b += Block.P("${t(ws?.get("currency_note"))} ${t(w?.get("note"))} Official pages: ${t(w?.get("official_pages"))}")

        // Observations.
        val o = r.obj("observations")
        b += Block.H(2, "Current observations")
        b += Block.P(t(o?.get("role")))
        val st = o?.get("place_station")
        if (st is Json.Obj) {
            b += Block.Table(listOf("Station reading", ""), listOfNotNull(
                listOf("Station", "${t(st["station"])}${if (has(st["distance_from_place_km"])) " (${t(st["distance_from_place_km"])} km from the place)" else ""}"),
                listOf("Observed", "${t(st["observed_aest"])} (${t(st["age_minutes"])} min before the snapshot${if (st.bool("old") == true) "; OLD reading" else ""})"),
                listOf("Temperature", "${t(st["temperature_c"])} °C"), listOf("Dew point", "${t(st["dew_point_c"])} °C"),
                listOf("Relative humidity", "${t(st["relative_humidity_percent"])} %"),
                listOf("Wind", "${t(st["wind_direction"])} ${t(st["wind_kmh"])} km/h, gust ${t(st["gust_kmh"])} km/h"),
                listOf("Rain since 9 am", "${t(st["rain_since_9am_mm"])} mm" + (if (has(st["rain_period"])) " (${t(st["rain_period"])})" else " (running total since 9 am local time, not an hourly rate)")),
                listOf("MSL pressure", "${t(st["pressure_msl_hpa"])} hPa")))
            if (has(st["rain_note"])) b += Block.P("Note: ${t(st["rain_note"])}")
            st.obj("rain_alternative")?.let { ra ->
                b += Block.P(if (t(ra["status"]) == "alternative_station")
                    "Rain at another station (the place station reported none): ${t(ra["period_label"])} ${t(ra["value_mm"])} mm, measured at ${t(ra["station"])} (${t(ra["wmo"])}), " +
                        "observed ${t(ra["observed_utc"])}, ${t(ra["age_minutes"])} min old. ${t(ra["rule"])}"
                    else "No alternative rain reading: ${t(ra["reason"])}.")
            }
        } else b += Block.P("No cached station observation.")
        if (st is Json.Obj && has(st["setting"])) b += Block.P("Station setting: ${t(st["setting"])}.")
        (st as? Json.Obj)?.obj("pressure_tendency_3h")?.let { pt -> b += Block.P(if (has(pt["value_hpa"]))
            "Station MSL pressure change over 3 hours: ${t(pt["value_hpa"])} hPa (${t(pt["from_utc"])} to ${t(pt["to_utc"])}; derived: ${t(pt["method"])})."
            else "Station 3-hour pressure change: not available (${t(pt["reason"])}).") }
        val nb = o?.arr("nearby_stations").orEmpty()
        if (nb.isNotEmpty()) {
            b += Block.P(t(o?.get("nearby_note")))
            b += Block.Table(listOf("Station", "Setting", "Distance km", "Observed (AEST)", "Temp °C", "Dew point °C", "Wind", "Rain since 9 am mm (running total)"),
                nb.map { x -> listOf(t(x["station"]), t(x["setting"]), t(x["distance_from_place_km"]), t(x["observed_aest"]) + (if (x.bool("contemporaneous_with_place_station") == true) " (same time as the place station)" else ""),
                    t(x["temperature_c"]), t(x["dew_point_c"]), "${t(x["wind_direction"])} ${t(x["wind_kmh"])} km/h", t(x["rain_since_9am_mm"])) })
        }
        b += Block.P("Timing rule: ${t(o?.get("timing_rule"))} ${t(o?.obj("timing")?.get("text"))}")
        val rs = o?.get("regional_stations")
        if (rs is Json.Arr && rs.items.isNotEmpty()) {
            b += Block.P(t(o["regional_note"]))
            b += Block.Table(listOf("Station", "Observed (UTC)", "Temp °C", "Dew point °C", "Wind direction", "Wind km/h", "Gust km/h", "Rain since 9 am mm (running total)"),
                rs.items.map { x -> listOf(t(x["station"]), t(x["observed_utc"]), t(x["temperature_c"]), t(x["dew_point_c"]),
                    if (has(x["wind_direction"])) t(x["wind_direction"]) else "as supplied: ${t(x["wind_as_supplied"])}", t(x["wind_kmh"]), t(x["gust_kmh"]), t(x["rain_since_9am_mm"])) })
            val first = rs.items.first().obj("model_comparison")
            b += Block.P("Observation-to-model comparison: ${t(first?.get("method"))} Valid time: ${t(first?.get("valid_time"))}. Station-to-point distance: ${t(first?.get("station_to_point_distance_km"))}.")
            table(b, listOf("Station", "Compared point", "Model", "Model run (UTC)", "Model temp °C", "Model dew point °C", "Obs − model dew point °C"),
                rs.items.flatMap { x -> x.obj("model_comparison")?.arr("models").orEmpty().map { mc -> listOf(t(x["station"]), t(x.obj("model_comparison")?.get("point")),
                    t(mc["model"]), t(mc["model_run_init_utc"]), t(mc["model_temp_c"]), t(mc["model_dew_point_c"]), t(mc["dew_point_obs_minus_model_c"])) } },
                "The cached response has no observation-to-model comparison rows.")
        }

        // App assessment.
        val a = r.obj("app_assessment")
        b += Block.H(2, "App assessment (internally generated; not an official warning)")
        if (a?.bool("available") == true && a.bool("assessments_present") == false) {
            b += Block.P(t(a["absent_note"]))
        } else if (a?.bool("available") == true) {
            b += Block.P("${t(a["source"])}. Method ${t(a["method_version"])}, checked ${t(a["checked_utc"])}, window ${t(a.obj("window_aest")?.get("from"))} to ${t(a.obj("window_aest")?.get("to"))} AEST.")
            if (has(a["what_could_happen"])) b += Block.P("What could happen (app): ${t(a["what_could_happen"])}")
            if (has(a["period_that_matters"])) b += Block.P("Period that matters (app): ${t(a["period_that_matters"])}. Where: ${t(a["where"])}")
            b += Block.Table(listOf("Hazard", "App class", "Models requested / responding / classified", "Exact class agreement", "Reaching at least the class (Worker count)", "Class distribution (by_model, regional maximum)", "Insufficient information (not counted)"),
                a.arr("hazards").map { h -> listOf(t(h["name"]), t(h["label"]), "${t(h["models_requested"])} / ${t(h["models_responding"])} / ${t(h["models_classified"])}",
                    "${t(h.obj("exact_class_agreement")?.get("count"))} of ${t(h.obj("exact_class_agreement")?.get("of_classified"))}",
                    t(h.obj("worker_support_count")?.get("value")), classes(h["regional_class_distribution"]), t(h["insufficient_information"]).ifBlank { "none" }) })
            a.arr("hazards").filter { it.num("level")?.value?.toInt() == 0 || has(it["hazard_ingredient"]) }.forEach { h ->
                b += Block.P("${t(h["name"])}: ${t(h.obj("worker_support_count")?.get("reading"))}" + (h.obj("hazard_ingredient")?.let { ing ->
                    " Models providing ${t(ing["ingredient"])}: ${t(ing["models_providing"]).ifBlank { "none" }}; not providing: ${t(ing["models_not_providing"]).ifBlank { "none" }}. ${t(ing["note"])}" } ?: ""))
            }
            a.arr("hazards").firstOrNull()?.let { h ->
                b += Block.P("Worker support count: ${t(h.obj("worker_support_count")?.get("definition"))} Regional class distribution: ${t(h["regional_class_scope"])}. " +
                    "Local common-hour agreement: ${t(h["local_common_hour_agreement"])}. Time-aligned agreement: ${t(h["time_aligned_agreement"])}.")
            }
            if (a.arr("missing_models").isNotEmpty()) b += Block.P("Models without output: ${t(a["missing_models"])}.")
            val conf = a.obj("app_confidence")
            b += Block.P((if (has(conf?.get("label"))) "App confidence label: ${t(conf?.get("label"))} (${t(conf?.get("reasons"))}). " else "App confidence label: not in the cached response. ") + t(a["note"]))
            if (has(a["disclaimer"])) b += Block.P(t(a["disclaimer"]))
        } else b += Block.P("The app's severe assessment is not in the cache.")

        // Severe structure.
        r.obj("severe_structure")?.let { s ->
            b += Block.H(2, "Severe weather structure")
            b += Block.H(3, "1. Potential storm initiation")
            b += Block.Bullets(findings(s.obj("initiation")?.get("items")).ifEmpty { listOf("No initiation-related values in the snapshot.") } + "Observation: ${t(s.obj("initiation")?.get("observation_timing"))}" +
                s.obj("initiation")?.arr("official_forecast_comparison").orEmpty().map { "Official forecast wording: ${t(it)}" })
            b += Block.H(3, "2. Potential organisation if storms form")
            b += Block.Bullets(findings(s.obj("organisation_if_initiation")?.get("items")).ifEmpty { listOf("No organisation-related values in the snapshot.") } + t(s.obj("organisation_if_initiation")?.get("note")))
            b += Block.H(3, "3. Available hazard-relevant ingredients")
            val hz = s.obj("hazard_ingredients")
            b += Block.P("Hail:"); b += Block.Bullets(findings(hz?.get("hail")).ifEmpty { listOf("No hail-related values.") })
            b += Block.P("Heavy rain:"); b += Block.Bullets(findings(hz?.get("heavy_rain")).ifEmpty { listOf("No rain-related values.") })
            b += Block.P("Wind:"); b += Block.Bullets(findings(hz?.get("wind")).ifEmpty { listOf("No wind-related values.") })
            b += Block.P(t(hz?.get("note")))
            b += Block.H(3, "4. Factors potentially limiting development")
            b += Block.Bullets(findings(s["limiting_factors"]).ifEmpty { listOf("None identified against the app's classes.") })
            b += Block.H(3, "5. Unresolved uncertainty")
            b += Block.Bullets(findings(s["unresolved_uncertainty"]))
        }

        // Model evidence.
        if (r["local_series_available"] == Json.Bool(true)) b += Block.P("A local hourly series for every model at the place is in this snapshot; the Deep and Severe profiles show it.")
        val me = r.obj("principal_ingredients") ?: r.obj("model_evidence")
        if (me != null) {
            b += Block.H(2, if (r.obj("principal_ingredients") != null) "Principal model ingredients: ${t(me["heading"])}" else t(me["heading"]))
            val cat = me.obj("categories")
            b += Block.Bullets(listOf("Local common hour: ${t(cat?.get("local_common_hour"))}", "Most-supportive pick at the place: ${t(cat?.get("pick_at_place"))}",
                "Regional pick: ${t(cat?.get("regional_pick"))}"))
            b += Block.P("Alignment: ${t(me.obj("alignment")?.get("text"))}")
            if (has(me["shown"])) b += Block.P(t(me["shown"]))
            if (compact(r)) compactRecords(b, me.arr("records")) else
            for (m in me.arr("records")) {
                b += Block.H(3, "${t(m["label"])} — ${t(m["category"])}${if (has(m["point"])) " (${t(m["point"])})" else ""}")
                b += Block.P("Distance ${t(m["distance_from_place_km"])} km" + (m.obj("grid_cell_centre_rounded")?.let { "; grid cell centre ${t(it["latitude"])}, ${t(it["longitude"])} (rounded 0.01°)" } ?: "") + "; elevation ${t(m["elevation_m"])} m (90 m DEM, not model terrain); run ${t(m["run_init_aest"])}; " +
                    "valid ${Fmt.aest(Fmt.local((m["valid_time_aest"] as? Json.Str)?.value)) ?: "unknown"}; lead ${t(m["lead_hours"])} h; selection ${t(m["selection"])}." +
                    (if (m.arr("provenance_missing").isNotEmpty()) " Provenance not supplied: ${t(m["provenance_missing"])}." else "") + (if (has(m["note"])) " ${t(m["note"])}." else ""))
                table(b, listOf("Parameter", "Value", "Status", "Layer", "Method"), m.arr("values").map { v ->
                    listOf(t(v["name"]), valueText(v) +
                        (if (has(v["converted"])) " (${t(v.obj("converted")?.get("value"))} kt)" else ""),
                        t(v["status"]) + (if (has(v["source_type"]) && t(v["source_type"]) != t(v["status"])) " (source: ${t(v["source_type"])})" else ""),
                        t(v["layer"]) + (if (has(v["layer_depth_km"])) "; layer about ${t(v["layer_depth_km"])} km deep" else ""), t(v["method"])) },
                    "No parameter values in this record.")
                b += Block.P("Comparison key: ${t(m["comparison_key"])}")
            }
            if (has(me["continuity"])) b += Block.P(t(me["continuity"]))
            b += Block.P(t(me["definitions"]))
        }
        r.obj("local_series")?.let { ls ->
            b += Block.H(2, "Local hourly series at the place (descriptive model output)")
            if (ls.bool("available") != true) { b += Block.P(t(ls["note"])); surface(b, r.obj("surface_cloud_pressure")) } else {
                b += Block.P(t(ls["note"]))
                val models = ls.arr("models")
                b += Block.Table(listOf("Model", "Reported run (UTC)", "Grid cell distance km", "Elevation m (90 m DEM)", "Grid identity", "Hours", "Native-time / interpolated / unknown hours"),
                    models.map { m -> val rc = m.obj("resolution_counts")
                        listOf(t(m["label"]), t(m["run_init_utc"]), t(m["grid_distance_from_place_km"]), t(m["elevation_m"]), t(m.obj("grid_identity")?.get("status")), t(ls["hours"]),
                            "${t(rc?.get("N"))} / ${t(rc?.get("I"))} / ${t(rc?.get("U"))}") })
                b += Block.P("Run provenance: ${t(ls["run_provenance"])}. " + models.filter { t(it.obj("grid_identity")?.get("status")) != "verifiable" }
                    .joinToString(" ") { "${t(it["label"])}: grid identity ${t(it.obj("grid_identity")?.get("status"))} (${t(it.obj("grid_identity")?.get("basis"))})." })
                table(b, listOf("Model", "Parameter", "Min", "at (UTC)", "Max", "at (UTC)", "Unit", "Hours with values (native)"),
                    ls.arr("summary").map { x -> listOf(t(x["model"]), t(x["name"]), t(x["min"]) + (if (t(x["min_resolution"]) == "I") "*" else ""), t(x["min_valid_utc"]),
                        t(x["max"]) + (if (t(x["max_resolution"]) == "I") "*" else ""), t(x["max_valid_utc"]), t(x["unit"]), "${t(x["hours_with_values"])} (${t(x["native_hours_with_values"])})") },
                    "No values in the series.")
                val valid = ls.arr("valid_utc").map { t(it) }; val validA = ls.arr("valid_aest").map { t(it) }
                for (k in ReportBuilder.SERIES_SHOWN) {
                    val d = ls.obj("dictionary")?.obj(k) ?: continue
                    if (models.none { (it.obj("values")?.get(k) as? Json.Arr)?.items?.any { v -> v != Json.Null } == true }) continue
                    b += Block.H(3, "${t(d["name"])} (${t(d["unit"])}) — every hour")
                    b += Block.P("Layer: ${t(d["layer"])}" + (if (has(d["height_reference"])) "; height ${t(d["height_reference"])}" else "") + (if (has(d["method"])) "; method: ${t(d["method"])}" else "") +
                        (if (has(d["derivation"])) "; derivation: ${t(d["derivation"])}" else "") + (if (has(d["temporal"])) "; ${t(d["temporal"])}" else "") +
                        ". * = interpolated hour (not independent evidence), ? = unknown temporal provenance, — = not available.")
                    b += Block.Table(listOf("Valid (AEST)", "Valid (UTC)") + models.map { t(it["label"]) }, valid.indices.map { i ->
                        listOf(validA.getOrElse(i) { "—" }, valid[i]) + models.map { m ->
                            val v = (m.obj("values")?.get(k) as? Json.Arr)?.items?.getOrNull(i)
                            val code = t(m["resolution"]).getOrNull(i)
                            if (v == null || v == Json.Null) "—" else t(v) + when (code) { 'I' -> "*"; 'U' -> "?"; else -> "" }
                        } })
                }
                // 10 m wind, speed and direction together, every hour.
                if (ls.obj("dictionary")?.obj("wind_10m_speed") != null && models.any { (it.obj("values")?.get("wind_10m_from") as? Json.Arr)?.items?.any { v -> v != Json.Null } == true }) {
                    b += Block.H(3, "10 m wind (km/h, direction from) — every hour")
                    b += Block.Table(listOf("Valid (AEST)", "Valid (UTC)") + models.map { t(it["label"]) }, valid.indices.map { i ->
                        listOf(validA.getOrElse(i) { "—" }, valid[i]) + models.map { m ->
                            val sp = (m.obj("values")?.get("wind_10m_speed") as? Json.Arr)?.items?.getOrNull(i) as? Json.Num
                            val dr = (m.obj("values")?.get("wind_10m_from") as? Json.Arr)?.items?.getOrNull(i) as? Json.Num
                            val code = t(m["resolution"]).getOrNull(i)
                            if (sp == null && dr == null) "—" else "${sp?.let { Json.plain(it.value) } ?: "?"} from ${dr?.let { "${Json.plain(it.value)}° ${Fmt.compass(it.value)}" } ?: "?"}" +
                                when (code) { 'I' -> "*"; 'U' -> "?"; else -> "" }
                        } })
                }
                ls.obj("evolution")?.let { ev -> if (ev.arr("items").isNotEmpty()) {
                    b += Block.H(3, "Forecast evolution within the window (descriptive)")
                    b += Block.P(t(ev["note"]))
                    b += Block.Bullets(ev.arr("items").map { t(it["text"]) })
                } }
                b += Block.P(t(ls["common_valid_times"]))
                b += Block.P(if (r.obj("export_detail")?.str("option") == "compact")
                    "Compact investigation: hourly tables are summarised above (peaks, evolution, model metadata); every parameter at every hour is in the Full evidence export."
                    else "All ${ls.obj("dictionary")?.members?.size ?: 0} parameters at every hour, with lead times and value types, are in the JSON export (section local_series).")
                surface(b, r.obj("surface_cloud_pressure"))
                if (ls.arr("structure_problems").isNotEmpty()) b += Block.P("Structure problems in the source series: ${t(ls["structure_problems"])}.")
            }
        }
        r.obj("forecast_evolution")?.let { ev ->
            b += Block.H(2, "Snapshot changes between stored and current model evidence (on this device)")
            if (ev.bool("available") != true) b += Block.P(t(ev["note"])) else {
                b += Block.P("Stored evidence retrieved ${t(ev["previous_retrieved_utc"])} (checked ${t(ev["previous_checked_utc"])}); current checked ${t(ev["current_checked_utc"])}. " +
                    "Run-to-run claims: ${t(ev["run_to_run_claims"])}.")
                for (m in ev.arr("models")) {
                    b += Block.H(3, "${t(m["label"])}: ${t(m["category_label"])}")
                    b += Block.P("Reported runs: stored ${t(m["previous_reported_run_utc"])}, current ${t(m["current_reported_run_utc"])}; common valid hours ${t(m["common_valid_hours"])}; " +
                        "grid identity ${t(m.obj("grid_identity")?.get("status"))}." + (if (has(m["reason"])) " ${t(m["reason"])}." else ""))
                    table(b, listOf("Parameter", "Hours compared (native-time)", "Largest change", "at (UTC)", "Stored → current there", "Mean change (current − stored)", "Unit", "Exactness"),
                        m.arr("changes").map { x -> listOf(t(x["name"]), "${t(x["compared_hours"])} (${t(x["native_hours_compared"])})", t(x["largest_change"]) + (if (t(x["largest_change_resolution"]) == "I") "*" else ""),
                            t(x["largest_change_valid_utc"]), "${t(x["previous_value_there"])} → ${t(x["current_value_there"])}", t(x["mean_change_current_minus_previous"]), t(x["unit"]), t(x["exactness"])) },
                        "No comparable values.")
                    val nc = m.obj("not_comparable") as? Json.Obj
                    if (nc != null && nc.members.isNotEmpty()) b += Block.P("Not compared: " + nc.members.entries.joinToString("; ") { "${it.key} (${t(it.value)})" } + ".")
                }
            }
            b += Block.P(t(ev["rules"]))
        }
        r.obj("local_spread")?.let { sp ->
            b += Block.H(2, "Model spread (time-aligned evidence at the place only)")
            b += Block.P(t(sp["text"]))
            if (sp.arr("items").isNotEmpty()) b += Block.Table(listOf("Quantity", "Models", "Min", "Max", "Range", "Unit", "Signed values", "Comparability"),
                sp.arr("items").map { x -> listOf(t(x["quantity"]), t(x["models"]), t(x["min"]), t(x["max"]), t(x["range"]), t(x["unit"]), t(x["signed_values"]), t(x["comparability"])) })
        }
        r.obj("time_blocks")?.let { tb ->
            b += Block.H(2, "Forecast time blocks (app)")
            if (has(tb.obj("most_important_period")?.get("label"))) b += Block.P("Most important period (app): ${t(tb.obj("most_important_period")?.get("label"))}." + (if (has(tb["uncertainty"])) " ${t(tb["uncertainty"])}" else ""))
            if (has(tb.obj("window_aest")?.get("from"))) b += Block.P("Assessment window: ${t(tb.obj("window_aest")?.get("from"))} to ${t(tb.obj("window_aest")?.get("to"))} AEST " +
                "(${t(tb.obj("window_aest")?.get("from_utc"))} to ${t(tb.obj("window_aest")?.get("to_utc"))}); ${t(tb.obj("window_aest")?.get("end_rule"))}.")
            table(b, listOf("Block", "Covered (AEST)", "Covered (UTC)", "Hours", "Horizon", "App classes"), tb.arr("blocks").map { x -> listOf(t(x["display_label"]),
                "${t(x["covered_from_aest"])} – ${t(x["covered_to_aest"])}", "${t(x["covered_from_utc"])} – ${t(x["covered_to_utc"])}",
                t(x["covered_hours"]) + (if (x.bool("partial") == true) " (partial)" else ""), t(x["horizon"]), classes(x["labels"])) },
                "No time blocks in the cached severe response.")
            if (tb.arr("blocks").any { it.bool("partial") == true }) b += Block.P(t(tb["partial_rule"]))
        }
        r.obj("wind_gusts")?.let { g ->
            b += Block.H(2, "Wind gust parameters")
            val og = g.obj("observed")
            b += Block.P(if (has(og?.get("gust_kmh")) || has(og?.get("time_utc"))) "Observed gust: ${t(og?.get("gust_kmh"))} km/h at ${t(og?.get("time_utc"))}. ${t(og?.get("note"))}"
                else "Observed gust: no cached station observation.")
            table(b, listOf("Model", "Peak environmental gust km/h", "Window"),
                g.arr("model_environmental_gust").map { x -> listOf(t(x["model"]), t(x["peak_environmental_gust_kmh"]), "${t(x["day_aest"])} ${t(x["window_aest"])}") },
                "Model environmental gusts: today's model forecast is not in this snapshot.")
            b += Block.P(t(g["note"]))
        }

        // Evidence buckets.
        r.obj("evidence")?.let { e ->
            b += Block.H(2, "Evidence")
            b += Block.P("${t(e["scope"])} ${t(e["rule_note"])}")
            // Compact: a finding already listed under the severe structure above is not repeated here (same text, same evidence).
            val shownAbove = if (compact(r)) r.obj("severe_structure")?.let { texts(it) }.orEmpty() else emptySet()
            if (shownAbove.isNotEmpty()) b += Block.P("Compact investigation: findings already listed in the severe structure above are not repeated; each bucket gives its full count.")
            for (bk in Bucket.entries) {
                val all = findings(e[bk.id]); val rest = all.filter { it !in shownAbove }
                b += Block.H(3, bk.title + (if (shownAbove.isNotEmpty()) " (${all.size}; ${all.size - rest.size} listed above)" else ""))
                b += Block.Bullets(rest.ifEmpty { listOf(if (all.isEmpty()) "None." else "All listed above.") })
            }
        }

        // Forecasts.
        r.obj("forecasts")?.let { f ->
            b += Block.H(2, "Forecasts (attributed separately)")
            val ob = f.obj("official_bom")
            if (t(ob?.get("status")) == "not cached") b += Block.P("${t(ob?.get("source"))}: not in this snapshot.")
            else {
                val pr = ob?.obj("products")
                b += Block.Bullets(listOfNotNull(
                    "Official local forecast: ${t(pr?.obj("local_forecast")?.get("status"))}. ${t(pr?.obj("local_forecast")?.get("note"))}",
                    pr?.obj("representative_town_forecast")?.let { rt -> "Official representative town forecast: ${t(rt["town"])} (${t(rt["product"])}), issued ${t(rt["issued_local"])}. Why this town: ${t(rt["why"]).trimEnd('.')}." },
                    pr?.obj("district_forecast")?.let { df -> "Official district forecast: ${t(df["district"])} (${t(df["product"])}), status ${t(df["status"])}, issued ${t(df["issued_local"])}." + (if (has(df["reason"])) " ${t(df["reason"])}" else "") },
                    t(pr?.get("warnings")), t(pr?.get("app_assessment"))))
            }
            if (ob?.arr("days")?.isNotEmpty() == true) b += Block.Table(listOf("Date", "Précis (short)", "Rain chance %", "Min °C", "Max °C", "Précis storm wording", "District storm wording"),
                ob.arr("days").map { d -> listOf(t(d["date_aest"]), t(d["precis"]), t(d["chance_of_rain_percent"]), t(d["min_c"]), t(d["max_c"]),
                    t(d["town_precis_thunderstorm_wording"]), t(d["district_thunderstorm_wording"]) + d.arr("district_storm_sentences").joinToString("") { " — \"${t(it)}\"" }) })
            if (has(ob?.get("thunderstorm_wording_rule"))) b += Block.P(t(ob?.get("thunderstorm_wording_rule")))
            f.obj("official_vs_app")?.arr("comparisons")?.filter { t(it["relation"]) != "no_storm_wording_low_class" }?.takeIf { it.isNotEmpty() }?.let { cmp ->
                b += Block.P("App interpretation (layer 4), not part of the official forecast: official forecast wording compared with the app's development class:"); b += Block.Bullets(cmp.map { t(it["text"]) }) }
            val ag = f.obj("app_guidance")
            b += Block.P("${t(ag?.get("source"))}." + (if (has(ag?.get("what_could_happen"))) " What could happen (app): ${t(ag?.get("what_could_happen"))}" else ""))
            ag?.obj("today_window")?.let { tw -> if (t(tw["status"]) == "not cached") b += Block.P("Today's model forecast: not in this snapshot.") else {
                b += Block.P("Today's window ${t(tw["day_aest"])} ${t(tw["window_aest"])} (status ${t(tw["status"])}):")
                table(b, listOf("Model", "Max CAPE J/kg", "850–500 hPa shear km/h", "10 m–500 hPa difference km/h", "Peak gust km/h", "Afternoon rain mm", "Missing"),
                    tw.arr("models").map { x -> listOf(t(x["model"]), t(x["max_cape_jkg"]), t(x["max_shear_850_to_500hpa_kmh"]), t(x["max_approx_10m_to_500hpa_shear_kmh"]),
                        t(x["peak_environmental_gust_kmh"]), t(x["afternoon_precipitation_mm"]), t(x["missing_variables"])) }, "No model rows in the cached forecast.")
                if (tw.arr("guidance").isNotEmpty()) b += Block.Bullets(tw.arr("guidance").map { t(it) })
            } }
            ag?.obj("outlook")?.let { ol -> if (t(ol["status"]) == "not cached") b += Block.P("7-day model outlook: not in this snapshot.") else {
                b += Block.P("7-day model outlook (status ${t(ol["status"])}): ${t(ol["note"])}")
                table(b, listOf("Date", "Model", "Max °C", "Min °C", "Rain mm", "Gust km/h"),
                    ol.arr("days").flatMap { d -> d.arr("models").map { x -> listOf(t(d["date_aest"]), t(x["model"]), t(x["max_c"]), t(x["min_c"]), t(x["rain_mm"]), t(x["gust_kmh"])) } },
                    "No outlook rows in the cached outlook.")
            } }
            b += Block.P(t(f["note"]))
        }
        r.obj("atmosphere")?.let { at ->
            b += Block.H(2, "Atmospheric parameters (descriptive model output)")
            if (t(at["status"]) == "not cached") b += Block.P("Not in this snapshot.")
            for (k in listOf("today", "tomorrow")) at.obj(k)?.let { d -> b += Block.P("${t(d["title"])} (${t(d["date_aest"])}):"); b += Block.Bullets(d.arr("lines").map { t(it) }) }
            if (at.arr("notes").isNotEmpty()) b += Block.Bullets(at.arr("notes").map { t(it) })
            if (has(at["height_note"]) && t(at["status"]) != "not cached") b += Block.P(t(at["height_note"]))
        }
        r.obj("atmospheric_profile")?.let { ap -> atmosProfile(b, ap) }
        r.obj("verification")?.let { v ->
            b += Block.H(2, "Verification (app records)")
            fun vs(j: Json?) = if (t(j?.get("status")) == "not cached" && (j as? Json.Obj)?.members?.size == 1) "not in this snapshot" else t(j)
            b += Block.P("Severe assessment verification: ${vs(v["severe_verification"])}")
            b += Block.P("Skill history: ${vs(v["skill"])}")
            b += Block.P(t(v["note"]))
        }
        (r["unavailable_parameters"] as? Json.Arr)?.takeIf { it.items.isNotEmpty() }?.let { u ->
            b += Block.H(2, "Parameters the operational feeds do not supply")
            b += Block.Bullets(u.items.map { "${t(it["field"])}: ${t(it["reason"])}" })
        }
        (r["method_notes"] as? Json.Arr)?.takeIf { it.items.isNotEmpty() }?.let { mn ->
            b += Block.H(2, "Method notes (app Worker)"); b += Block.Bullets(mn.items.map { t(it) })
        }
        r.obj("bom_provenance")?.let { bp ->
            b += Block.H(2, "Bureau of Meteorology sources (layer 1 provenance)")
            table(b, listOf("Item", "Kind", "Product", "Published or observed", "Retrieved (UTC)", "Freshness", "Source page"),
                bp.arr("records").map { x -> listOf(t(x["item"]), t(bp.obj("kinds")?.get(x.str("kind") ?: "") ?: x["kind"]) + (if (t(x["layer"]) != "official_bom") " (app calculation, layer 3)" else ""),
                    t(x["product_id"]), t(x["published_local"] ?: x["observed_utc"] ?: x["source_checked_utc"] ?: x["calculated_from"]),
                    t(x["retrieved_utc"]), t(x["freshness"]), t(x["source_page"])) }, "No Bureau-derived item in this snapshot.")
            b += Block.Bullets(listOf(t(bp["separation"]), t(bp["official_warnings_rule"]), t(bp["no_endorsement"]), t(bp["attribution_image"]), t(bp["open_question"])) +
                (bp.obj("terms")?.members?.values.orEmpty()).map { "Reuse terms: ${t(it)}" })
        }
        r.obj("bom_viewers")?.let { bv ->
            b += Block.H(2, "Bureau charts and imagery (links only, nothing fetched)")
            b += Block.P("${t(bv["rule"])} ${t(bv["link_check"])}")
            b += Block.Bullets(bv.arr("links").map { x -> "${t(x["title"])} (${t(x["kind_label"])}" + (if (x.arr("product_ids").isNotEmpty()) ", ${x.arr("product_ids").joinToString { t(it) }}" else "") +
                "): ${t(x["page"])}" + (if (has(x["timing"])) ". ${t(x["timing"])}" else "") + (if (has(x["levels"])) " Levels: ${t(x["levels"])}." else "") })
            if (!compact(r) && bv.arr("not_collected").isNotEmpty()) {
                b += Block.P("Bureau products the app does not collect:")
                b += Block.Bullets(bv.arr("not_collected").map { x -> "${t(x["title"])}: ${t(x["reason"])} ${t(x["terms"])}" })
            }
        }
        r.obj("supplied_charts")?.let { sc ->
            b += Block.H(2, "Your Bureau chart notes (user-supplied, layer 1 source as you recorded it)")
            b += Block.P(t(sc["rule"]))
            if (sc.arr("notes").isEmpty()) b += Block.P("No chart notes were added to this investigation.")
            else b += Block.Bullets(sc.arr("notes").map { x -> "${t(x["number"])}. ${t(x["title"])}: ${t(x["chart"])}" + (if (has(x["level"])) ", ${t(x["level"])}" else "") +
                (if (has(x["initialisation_utc"])) "; base ${t(x["initialisation_utc"])}" else "") + (if (has(x["valid_utc"])) "; valid ${t(x["valid_utc"])}" else "") +
                (if (has(x["viewed_utc"])) "; viewed ${t(x["viewed_utc"])}" else "") + ". Note: \"${t(x["note"])}\" (${t(x["status"])}" +
                (if (x.arr("problems").isNotEmpty()) ": ${x.arr("problems").joinToString("; ") { t(it) }}" else "") + "). Page: ${t(x["page"])}" })
        }
        val rx = r.obj("research")
        b += Block.H(2, "Research extension")
        b += Block.P("${t(rx?.get("version"))}: ${t(rx?.get("status"))}, not included. ${t(rx?.get("note"))}")
        b += Block.P("Attribution: ${t(r["attribution"])}")
        return b
    }
}

object Renderers {
    private fun md(s: String) = s.replace("\\", "\\\\").replace("|", "\\|").replace("\n", " ")

    fun markdown(blocks: List<Block>): String = buildString {
        for (b in blocks) {
            when (b) {
                is Block.H -> append("#".repeat(b.level)).append(' ').append(b.text.replace("\n", " ")).append("\n\n")
                is Block.P -> append(b.text).append("\n\n")
                is Block.Bullets -> { b.items.forEach { append("- ").append(it.replace("\n", " ")).append('\n') }; append('\n') }
                is Block.Table -> {
                    append("| ").append(b.headers.joinToString(" | ") { md(it) }).append(" |\n")
                    append("|").append(b.headers.joinToString("|") { " --- " }).append("|\n")
                    b.rows.forEach { row -> append("| ").append(row.joinToString(" | ") { md(it) }).append(" |\n") }
                    append('\n')
                }
            }
        }
    }.trimEnd() + "\n"

    fun text(blocks: List<Block>): String = buildString {
        for (b in blocks) {
            when (b) {
                is Block.H -> {
                    val title = if (b.level == 1) b.text.uppercase(java.util.Locale.ROOT) else b.text
                    append(title).append('\n')
                    if (b.level <= 2) append((if (b.level == 1) "=" else "-").repeat(title.length.coerceAtMost(80))).append('\n')
                    append('\n')
                }
                is Block.P -> append(b.text).append("\n\n")
                is Block.Bullets -> { b.items.forEach { append("  * ").append(it).append('\n') }; append('\n') }
                is Block.Table -> {
                    val isKv = b.headers.size == 2 && b.headers[1].isEmpty()
                    if (isKv) { append(b.headers[0]).append('\n'); b.rows.forEach { append("  ").append(it[0]).append(": ").append(it[1]).append('\n') } }
                    else b.rows.forEach { row -> append("  * ").append(b.headers.zip(row).filter { it.second != "—" || it.first == b.headers[0] }
                        .joinToString("; ") { (h, v) -> "$h: $v" }).append('\n') }
                    append('\n')
                }
            }
        }
    }.trimEnd() + "\n"
}
