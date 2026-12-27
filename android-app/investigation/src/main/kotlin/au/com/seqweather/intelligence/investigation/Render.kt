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
    private fun findings(arr: Json?) = (arr as? Json.Arr)?.items.orEmpty().map { f -> t(f["text"]) }

    fun blocks(r: Json.Obj): List<Block> {
        val b = ArrayList<Block>()
        b += Block.H(1, t(r["title"]))
        b += Block.P(t(r["notice"]))
        val place = r.obj("place")
        b += Block.Table(listOf("Snapshot", ""), listOf(
            listOf("Place", "${t(place?.get("label"))} (${t(place?.get("region"))}; ${t(place?.get("kind"))}, id ${t(place?.get("id"))})"),
            listOf("Profile", "${t(r["profile"])} (schema ${t(r["schema"])})"),
            listOf("Snapshot reference time", "${t(r["snapshot_reference_aest"])} (${t(r["snapshot_reference_utc"])})"),
            listOf("Export time (UTC)", t(r["export_utc"])),
            listOf("App version", t(r["app_version"])),
            listOf("Engine", "${t(r.obj("generator")?.get("engine"))} ${t(r.obj("generator")?.get("engine_version"))}"),
            listOf("Worker method versions", (r.obj("worker_methods") as? Json.Obj)?.members?.entries?.joinToString(", ") { "${it.key} ${t(it.value)}" }?.ifEmpty { "none stated" } ?: "none stated"),
            listOf("Evidence hash (SHA-256)", t(r.obj("evidence_hash")?.get("value"))),
        ))

        // Data sources.
        b += Block.H(2, "Data sources and freshness")
        val comp = r.obj("completeness")
        b += Block.P((if (comp?.bool("complete") == true) "Complete for this profile. " else "INCOMPLETE CACHE. ") + t(comp?.get("summary")))
        b += Block.Table(listOf("Feed", "Retrieved (AEST)", "Age (min)", "Freshness", "Saved copy", "Note"),
            r.arr("sources").map { s -> listOf(t(s["label"]), t(s["retrieved_aest"]), t(s["age_minutes"]), t(s["freshness"]) + (if (has(s["freshness_rule"])) " (rule: ${t(s["freshness_rule"])})" else ""),
                t(s["saved_copy"]), t(s["note"])) })

        // Official warnings first among the weather content.
        val w = r.obj("official_warnings")
        b += Block.H(2, "Official BOM warnings")
        b += Block.P(t(w?.get("summary")) + " Source: ${t(w?.get("source"))}; feed checked ${t(w?.get("checked_utc"))}.")
        fun warn(x: Json) = "${t(x["title"])} — ${t(x["relevance"])}; issued ${t(x["issued_utc"])}" + (if (has(x["expires"])) "; expires ${t(x["expires"])}" else "") +
            (if (has(x["url"])) "; ${t(x["url"])}" else "")
        if (w?.arr("matched")?.isNotEmpty() == true) { b += Block.P("Matched to this place:"); b += Block.Bullets(w.arr("matched").map(::warn)) }
        if (w?.arr("possible")?.isNotEmpty() == true) { b += Block.P("Possibly relevant (district or regional):"); b += Block.Bullets(w.arr("possible").map(::warn)) }
        if (has(w?.get("other_count"))) b += Block.P("Other Queensland warnings not matched to this place: ${t(w?.get("other_count"))}.")
        if (w?.arr("other")?.isNotEmpty() == true) b += Block.Bullets(w.arr("other").map(::warn))
        b += Block.P("${t(w?.get("note"))} Official page: ${t(w?.get("official_page"))}")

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
                listOf("Rain since 9 am", "${t(st["rain_since_9am_mm"])} mm"), listOf("MSL pressure", "${t(st["pressure_msl_hpa"])} hPa")))
            if (has(st["rain_note"])) b += Block.P("Note: ${t(st["rain_note"])}")
        } else b += Block.P("No cached station observation.")
        b += Block.P("Timing rule: ${t(o?.get("timing_rule"))} ${t(o?.obj("timing")?.get("text"))}")
        val rs = o?.get("regional_stations")
        if (rs is Json.Arr && rs.items.isNotEmpty()) {
            b += Block.P(t(o["regional_note"]))
            b += Block.Table(listOf("Station", "Observed (UTC)", "Temp °C", "Dew point °C", "Wind", "Gust km/h", "Rain since 9 am mm", "Obs − model dew point °C"),
                rs.items.map { x -> listOf(t(x["station"]), t(x["observed_utc"]), t(x["temperature_c"]), t(x["dew_point_c"]), t(x["wind"]), t(x["gust_kmh"]),
                    t(x["rain_since_9am_mm"]), x.arr("model_comparison").joinToString("; ") { "${t(it["model"])} ${t(it["dew_point_obs_minus_model_c"])}" }) })
        }

        // App assessment.
        val a = r.obj("app_assessment")
        b += Block.H(2, "App assessment (internally generated; not an official warning)")
        if (a?.bool("available") == true) {
            b += Block.P("${t(a["source"])}. Method ${t(a["method_version"])}, checked ${t(a["checked_utc"])}, window ${t(a.obj("window_aest")?.get("from"))} to ${t(a.obj("window_aest")?.get("to"))} AEST.")
            if (has(a["what_could_happen"])) b += Block.P("What could happen (app): ${t(a["what_could_happen"])}")
            if (has(a["period_that_matters"])) b += Block.P("Period that matters (app): ${t(a["period_that_matters"])}. Where: ${t(a["where"])}")
            b += Block.Table(listOf("Hazard", "App class", "By model", "Models agreeing"), a.arr("hazards").map { h ->
                listOf(t(h["name"]), t(h["label"]), t(h["by_model"]), t(h["models_agreeing"])) })
            b += Block.P("App confidence label: ${t(a.obj("app_confidence")?.get("label"))} (${t(a.obj("app_confidence")?.get("reasons"))}). ${t(a["note"])}")
            if (has(a["disclaimer"])) b += Block.P(t(a["disclaimer"]))
        } else b += Block.P("The app's severe assessment is not in the cache.")

        // Severe structure.
        r.obj("severe_structure")?.let { s ->
            b += Block.H(2, "Severe weather structure")
            b += Block.H(3, "1. Potential storm initiation")
            b += Block.Bullets(findings(s.obj("initiation")?.get("items")).ifEmpty { listOf("No initiation-related values in the snapshot.") } + "Observation: ${t(s.obj("initiation")?.get("observation_timing"))}")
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
        val me = r.obj("principal_ingredients") ?: r.obj("model_evidence")
        if (me != null) {
            b += Block.H(2, if (r.obj("principal_ingredients") != null) "Principal model ingredients" else "Model evidence (per model)")
            b += Block.P("Selection: ${t(me["local_source"])}. ${t(me.obj("alignment")?.get("text"))}")
            if (has(me["shown"])) b += Block.P(t(me["shown"]))
            for (m in me.arr("records")) {
                b += Block.H(3, "${t(m["label"])} — ${t(m["role"]).uppercase()}${if (has(m["point"])) " at ${t(m["point"])}" else ""}")
                b += Block.P("Distance ${t(m["distance_from_place_km"])} km; model terrain ${t(m["model_terrain_elevation_m"])} m; run ${t(m["run_init_aest"])}; " +
                    "valid ${Fmt.aest(Fmt.local((m["valid_time_aest"] as? Json.Str)?.value)) ?: "unknown"}; lead ${t(m["lead_hours"])} h; selection ${t(m["selection"])}." +
                    (if (m.arr("provenance_missing").isNotEmpty()) " Provenance not supplied: ${t(m["provenance_missing"])}." else "") + (if (has(m["note"])) " ${t(m["note"])}." else ""))
                b += Block.Table(listOf("Parameter", "Value", "Status", "Layer", "Method"), m.arr("values").map { v ->
                    listOf(t(v["name"]), (if (v["value"] == Json.Null) "not available" else "${t(v["value"])} ${t(v["unit"])}") +
                        (if (has(v["converted"])) " (${t(v.obj("converted")?.get("value"))} kt)" else ""),
                        t(v["status"]), t(v["layer"]) + (if (has(v["layer_depth_km"])) "; layer about ${t(v["layer_depth_km"])} km deep" else ""), t(v["method"])) })
            }
            b += Block.P(t(me["definitions"]))
        }
        r.obj("local_spread")?.let { sp ->
            b += Block.H(2, "Local model spread")
            b += Block.P(t(sp["text"]))
            if (sp.arr("items").isNotEmpty()) b += Block.Table(listOf("Parameter", "Models", "Min", "Max", "Range", "Unit"),
                sp.arr("items").map { x -> listOf(t(x["name"]), t(x["models"]), t(x["min"]), t(x["max"]), t(x["range"]), t(x["unit"])) })
        }
        r.obj("time_blocks")?.let { tb ->
            b += Block.H(2, "Forecast time blocks (app)")
            b += Block.P("Most important period (app): ${t(tb.obj("most_important_period")?.get("label"))}. ${t(tb["uncertainty"])}")
            b += Block.Table(listOf("Block", "Horizon", "App classes"), tb.arr("blocks").map { x -> listOf(t(x["label"]), t(x["horizon"]), t(x["labels"])) })
        }
        r.obj("wind_gusts")?.let { g ->
            b += Block.H(2, "Wind gust parameters")
            b += Block.P("Observed gust: ${t(g.obj("observed")?.get("gust_kmh"))} km/h at ${t(g.obj("observed")?.get("time_utc"))}. ${t(g.obj("observed")?.get("note"))}")
            if (g.arr("model_environmental_gust").isNotEmpty()) b += Block.Table(listOf("Model", "Peak environmental gust km/h", "Window"),
                g.arr("model_environmental_gust").map { x -> listOf(t(x["model"]), t(x["peak_environmental_gust_kmh"]), "${t(x["day_aest"])} ${t(x["window_aest"])}") })
            b += Block.P(t(g["note"]))
        }

        // Evidence buckets.
        r.obj("evidence")?.let { e ->
            b += Block.H(2, "Evidence")
            b += Block.P("${t(e["scope"])} ${t(e["rule_note"])}")
            for (bk in Bucket.entries) {
                b += Block.H(3, bk.title)
                b += Block.Bullets(findings(e[bk.id]).ifEmpty { listOf("None.") })
            }
        }

        // Forecasts.
        r.obj("forecasts")?.let { f ->
            b += Block.H(2, "Forecasts (attributed separately)")
            val ob = f.obj("official_bom")
            b += Block.P("${t(ob?.get("source"))}: ${t(ob?.get("town"))}, issued ${t(ob?.get("issued_local"))}; status ${t(ob?.get("status"))}.")
            if (ob?.arr("days")?.isNotEmpty() == true) b += Block.Table(listOf("Date", "Précis", "Rain chance %", "Min °C", "Max °C", "Storms mentioned"),
                ob.arr("days").map { d -> listOf(t(d["date_aest"]), t(d["precis"]), t(d["chance_of_rain_percent"]), t(d["min_c"]), t(d["max_c"]), t(d["storm_mentioned"])) })
            val ag = f.obj("app_guidance")
            b += Block.P("${t(ag?.get("source"))}." + (if (has(ag?.get("what_could_happen"))) " What could happen (app): ${t(ag?.get("what_could_happen"))}" else ""))
            ag?.obj("today_window")?.let { tw ->
                b += Block.P("Today's window ${t(tw["day_aest"])} ${t(tw["window_aest"])} (status ${t(tw["status"])}):")
                b += Block.Table(listOf("Model", "Max CAPE J/kg", "850–500 hPa shear km/h", "10 m–500 hPa difference km/h", "Peak gust km/h", "Afternoon rain mm", "Missing"),
                    tw.arr("models").map { x -> listOf(t(x["model"]), t(x["max_cape_jkg"]), t(x["max_shear_850_to_500hpa_kmh"]), t(x["max_approx_10m_to_500hpa_shear_kmh"]),
                        t(x["peak_environmental_gust_kmh"]), t(x["afternoon_precipitation_mm"]), t(x["missing_variables"])) })
                if (tw.arr("guidance").isNotEmpty()) b += Block.Bullets(tw.arr("guidance").map { t(it) })
            }
            ag?.obj("outlook")?.let { ol ->
                b += Block.P("7-day model outlook (status ${t(ol["status"])}): ${t(ol["note"])}")
                b += Block.Table(listOf("Date", "Model", "Max °C", "Min °C", "Rain mm", "Gust km/h"),
                    ol.arr("days").flatMap { d -> d.arr("models").map { x -> listOf(t(d["date_aest"]), t(x["model"]), t(x["max_c"]), t(x["min_c"]), t(x["rain_mm"]), t(x["gust_kmh"])) } })
            }
            b += Block.P(t(f["note"]))
        }
        r.obj("atmosphere")?.let { at ->
            b += Block.H(2, "Atmospheric parameters (descriptive model output)")
            for (k in listOf("today", "tomorrow")) at.obj(k)?.let { d -> b += Block.P("${t(d["title"])} (${t(d["date_aest"])}):"); b += Block.Bullets(d.arr("lines").map { t(it) }) }
            if (at.arr("notes").isNotEmpty()) b += Block.Bullets(at.arr("notes").map { t(it) })
        }
        r.obj("verification")?.let { v ->
            b += Block.H(2, "Verification (app records)")
            b += Block.P("Severe assessment verification: ${t(v["severe_verification"])}")
            b += Block.P("Skill history: ${t(v["skill"])}")
            b += Block.P(t(v["note"]))
        }
        (r["unavailable_parameters"] as? Json.Arr)?.takeIf { it.items.isNotEmpty() }?.let { u ->
            b += Block.H(2, "Parameters the operational feeds do not supply")
            b += Block.Bullets(u.items.map { "${t(it["field"])}: ${t(it["reason"])}" })
        }
        (r["method_notes"] as? Json.Arr)?.takeIf { it.items.isNotEmpty() }?.let { mn ->
            b += Block.H(2, "Method notes (app Worker)"); b += Block.Bullets(mn.items.map { t(it) })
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
