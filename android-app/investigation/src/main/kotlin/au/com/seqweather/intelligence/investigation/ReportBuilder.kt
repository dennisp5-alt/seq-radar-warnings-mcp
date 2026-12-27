package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal
import java.security.MessageDigest

/**
 * Builds the inv-1 structured report for one profile from one immutable snapshot. Every section is read from the
 * cached Worker payloads; nothing is fetched, and the only clock is [InvestigationInput.referenceTime].
 * The Markdown and plain-text renderers read this tree, so all three formats carry the same evidence.
 */
object ReportBuilder {
    const val SCHEMA = "inv-1"
    const val ENGINE_VERSION = "1.0.0"
    const val RESEARCH_VERSION = "research-0"

    const val NOTICE = "This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. " +
        "It is not a forecast, a warning or a probability, and it does not replace official Bureau of Meteorology warnings, " +
        "which always take precedence. App classes are the app's own experimental categories, not universal meteorological " +
        "boundaries. Missing information is not evidence for or against any weather event."

    /** The app's warning relevance sets (SevereText.LOCAL_RELEVANCE / POSSIBLE_RELEVANCE); a test keeps them equal. */
    val LOCAL_RELEVANCE = setOf("inside_official_polygon", "council_area_includes_place", "town_named")
    val POSSIBLE_RELEVANCE = setOf("district_includes_place", "possible_regional")

    /** Feeds an investigation needs to be called complete, per profile. */
    fun requiredFeeds(p: Profile): List<FeedKind> = when (p) {
        Profile.STANDARD -> listOf(FeedKind.WARNINGS, FeedKind.OBSERVATIONS, FeedKind.SEVERE, FeedKind.BOM_FORECAST)
        Profile.DEEP -> listOf(FeedKind.WARNINGS, FeedKind.OBSERVATIONS, FeedKind.SEVERE, FeedKind.BOM_FORECAST,
            FeedKind.ATMOSPHERE, FeedKind.FORECAST, FeedKind.OUTLOOK)
        Profile.SEVERE -> listOf(FeedKind.WARNINGS, FeedKind.OBSERVATIONS, FeedKind.SEVERE)
    }

    // ------------------------------------------------------------------ canonical evidence hash

    /**
     * Evidence hash: SHA-256 (lower-case hex) of the canonical JSON (JsonWriter.canonical) of
     * {"schema":"inv-1-input","place":{id,label,region,kind},"snapshot_reference_utc":…,
     *  "observation_old_minutes":…,"feeds":[{feed,retrieved_utc,saved_copy,error,stale_after_minutes,payload}…]}
     * with feeds sorted by feed id and each payload parsed and re-written canonically (null when absent; the raw text
     * as a string when it is not valid JSON). It identifies the evidence, so it is the same for every profile and format.
     */
    fun canonicalInput(input: InvestigationInput): String {
        val feeds = input.feeds.sortedBy { it.kind.id }.map { f ->
            val payload: Json = f.payloadJson?.let { t -> try { JsonParser.parse(t) } catch (e: JsonException) { Json.Str(t) } } ?: Json.Null
            Json.obj("feed" to Json.Str(f.kind.id), "retrieved_utc" to Json.str(f.retrievedAt?.toString()),
                "saved_copy" to Json.Bool(f.savedCopy), "error" to Json.str(f.error),
                "stale_after_minutes" to (f.staleAfterMinutes?.let { Json.num(it) } ?: Json.Null), "payload" to payload)
        }
        return JsonWriter.canonical(Json.obj(
            "schema" to Json.Str("inv-1-input"), "place" to place(input.place),
            "snapshot_reference_utc" to Json.Str(input.referenceTime.toString()),
            "observation_old_minutes" to (input.observationOldMinutes?.let { Json.num(it) } ?: Json.Null),
            "feeds" to Json.arr(feeds)))
    }

    fun evidenceHash(input: InvestigationInput): String =
        MessageDigest.getInstance("SHA-256").digest(canonicalInput(input).toByteArray(Charsets.UTF_8)).joinToString("") { String.format(java.util.Locale.ROOT, "%02x", it) }

    private fun place(p: PlaceRef) = Json.obj("id" to Json.Str(p.id), "label" to Json.Str(p.label), "region" to Json.Str(p.region),
        "kind" to Json.Str(if (p.isTown) "town" else "curated area"))

    // ------------------------------------------------------------------ helpers

    private fun s(v: String?): Json = Json.str(v)
    private fun n(v: BigDecimal?): Json = v?.let { Json.num(it) } ?: Json.Null
    private fun n(v: Long?): Json = v?.let { Json.num(it) } ?: Json.Null
    private fun strs(l: List<String>) = Json.arr(l.map { Json.Str(it) })
    private fun copyScalar(src: Json?, key: String): Json = when (val v = src?.get(key)) {
        null -> Json.Null
        is Json.Str -> Json.Str(Fmt.line(v.value) ?: "")
        is Json.Num, is Json.Bool, Json.Null -> v
        else -> Json.Null
    }

    private class Ctx(val input: InvestigationInput, val profile: Profile) {
        val parsed = FeedKind.entries.associateWith { EvidenceReader.parse(input.feed(it)) }
        fun json(k: FeedKind): Json? = parsed[k]?.first
        val severe = json(FeedKind.SEVERE)
        val models = EvidenceReader.models(severe)
        val align = EvidenceReader.alignment(models, input.place.label)
        val th = WorkerThresholds(severe?.get("thresholds"))
        val findings = Findings.classify(models, th)
        val conflicts = Findings.localClassConflicts(models, align, th)
        /** Station-to-place distance from the observation feed's station location and the Worker's place centre (never exported as coordinates). */
        val stationKm: BigDecimal? = run {
            val st = json(FeedKind.OBSERVATIONS)?.obj("station_location"); val ce = EvidenceReader.centre(severe)
            val a = st?.num("latitude")?.value; val b = st?.num("longitude")?.value; val x = ce?.num("latitude")?.value; val y = ce?.num("longitude")?.value
            if (a != null && b != null && x != null && y != null) Fmt.distanceKm(x, y, a, b) else null
        }
        val observedUtc: String? = json(FeedKind.OBSERVATIONS)?.let { it.obj("latest")?.str("time_utc") ?: it.str("observed_utc") }
        val obsTiming = EvidenceReader.observationTiming(observedUtc, stationKm, models)
    }

    // ------------------------------------------------------------------ build

    fun build(input: InvestigationInput, profile: Profile, exportUtc: String?): Json.Obj {
        val c = Ctx(input, profile)
        val m = LinkedHashMap<String, Json>()
        m["schema"] = Json.Str(SCHEMA)
        m["profile"] = Json.Str(profile.id)
        m["title"] = Json.Str("${profile.title}: ${input.place.label}")
        m["notice"] = Json.Str(NOTICE)
        m["generator"] = Json.obj("engine" to Json.Str("SEQ Weather Investigation Export Engine"), "engine_version" to Json.Str(ENGINE_VERSION))
        m["app_version"] = Json.Str(input.appVersion)
        m["place"] = place(input.place)
        m["snapshot_reference_utc"] = Json.Str(input.referenceTime.toString())
        m["snapshot_reference_aest"] = s(Fmt.aest(input.referenceTime))
        m["export_utc"] = s(exportUtc)
        m["evidence_hash"] = Json.obj("algorithm" to Json.Str("SHA-256"), "canonical_form" to Json.Str("inv-1-input"), "value" to Json.Str(evidenceHash(input)))
        m["worker_methods"] = workerMethods(c)
        val sources = sources(c)
        m["sources"] = sources
        m["completeness"] = completeness(c, sources)
        m["official_warnings"] = warnings(c)
        m["observations"] = observations(c)
        m["app_assessment"] = assessment(c)
        when (profile) {
            Profile.STANDARD -> {
                m["principal_ingredients"] = modelEvidence(c, compact = true)
                m["forecasts"] = forecasts(c, full = false)
                m["evidence"] = buckets(c, localOnlyWhenAvailable = true)
            }
            Profile.DEEP -> {
                m["models"] = modelRuns(c)
                m["model_evidence"] = modelEvidence(c, compact = false)
                m["local_spread"] = spread(c)
                m["time_blocks"] = timeBlocks(c)
                m["evidence"] = buckets(c, localOnlyWhenAvailable = false)
                m["forecasts"] = forecasts(c, full = true)
                m["atmosphere"] = atmosphere(c)
                m["verification"] = verification(c)
                m["unavailable_parameters"] = unavailable(c)
                m["method_notes"] = methodNotes(c)
            }
            Profile.SEVERE -> {
                m["severe_structure"] = severeStructure(c)
                m["model_evidence"] = modelEvidence(c, compact = false)
                m["local_spread"] = spread(c)
                m["time_blocks"] = timeBlocks(c)
                m["wind_gusts"] = gusts(c)
                m["evidence"] = buckets(c, localOnlyWhenAvailable = false)
                m["unavailable_parameters"] = unavailable(c)
                m["method_notes"] = methodNotes(c)
            }
        }
        m["research"] = Json.obj("version" to Json.Str(RESEARCH_VERSION), "status" to Json.Str("reserved"), "included" to Json.Bool(false),
            "note" to Json.Str("Reserved for future research findings after explicit scientific approval. Empty in this production export."),
            "findings" to Json.arr(emptyList()))
        m["attribution"] = s(c.severe?.str("attribution") ?: "Observations, forecasts and warnings © Bureau of Meteorology. Model data © Open-Meteo.com (CC BY 4.0).")
        return Json.Obj(m)
    }

    private fun workerMethods(c: Ctx): Json {
        val m = LinkedHashMap<String, Json>()
        for (k in FeedKind.entries) {
            val j = c.json(k) ?: continue
            val v = j.str("version") ?: j.str("method_version") ?: j.str("engine_version") ?: continue
            m[k.id] = Json.Str(v)
        }
        return Json.Obj(m)
    }

    private fun sources(c: Ctx): Json = Json.arr(FeedKind.entries.mapNotNull { k ->
        val f = c.input.feed(k)
        val (json, err) = c.parsed[k] ?: (null to null)
        if (f == null && k !in requiredFeeds(c.profile)) return@mapNotNull null
        val age = Fmt.minutes(f?.retrievedAt, c.input.referenceTime)
        val freshness = when {
            f?.payloadJson == null -> "not cached"
            err != null -> "unreadable"
            age == null -> "unknown (retrieval time not recorded)"
            f.staleAfterMinutes == null -> "no app freshness rule"
            age > f.staleAfterMinutes -> "stale"
            else -> "fresh"
        }
        Json.obj("feed" to Json.Str(k.id), "label" to Json.Str(k.label),
            "status" to s(json?.str("status") ?: if (f?.payloadJson == null) "not cached" else null),
            "retrieved_utc" to s(f?.retrievedAt?.toString()), "retrieved_aest" to s(Fmt.aest(f?.retrievedAt)),
            "source_checked_utc" to s(json?.str("checked_utc") ?: json?.str("generated_utc")),
            "age_minutes" to n(age), "freshness" to Json.Str(freshness), "freshness_rule" to s(f?.staleRule),
            "saved_copy" to Json.Bool(f?.savedCopy == true), "note" to s(Fmt.line(err ?: f?.error)))
    })

    private fun completeness(c: Ctx, sources: Json): Json {
        val rows = (sources as Json.Arr).items
        val req = requiredFeeds(c.profile).map { it.id }
        val missing = rows.filter { it.str("feed") in req && it.str("freshness") == "not cached" }.mapNotNull { it.str("label") }
        val unreadable = rows.filter { it.str("freshness") == "unreadable" }.mapNotNull { it.str("label") }
        val stale = rows.filter { it.str("freshness") == "stale" || it.bool("saved_copy") == true }.mapNotNull { it.str("label") }
        val complete = missing.isEmpty() && unreadable.isEmpty() && rows.filter { it.str("feed") in req }.none { it.str("freshness") == "stale" }
        val summary = when {
            complete && stale.isEmpty() -> "All feeds this profile needs were in the app's cache and within the app's freshness rules."
            complete -> "All feeds this profile needs were cached; some other feeds are stale or saved copies."
            else -> "Incomplete cache: " + listOfNotNull(
                missing.takeIf { it.isNotEmpty() }?.let { "not cached: ${it.joinToString(", ")}" },
                unreadable.takeIf { it.isNotEmpty() }?.let { "unreadable: ${it.joinToString(", ")}" },
                stale.takeIf { it.isNotEmpty() }?.let { "stale or saved copies: ${it.joinToString(", ")}" }).joinToString("; ") + "."
        }
        return Json.obj("complete" to Json.Bool(complete), "required_feeds" to strs(req), "missing_feeds" to strs(missing),
            "unreadable_feeds" to strs(unreadable), "stale_or_saved_feeds" to strs(stale), "summary" to Json.Str(summary))
    }

    // ------------------------------------------------------------------ official warnings (always first in the content)

    private fun warnings(c: Ctx): Json {
        val w = c.json(FeedKind.WARNINGS)
        val ow = c.severe?.obj("official_warnings")
        if (w == null && ow == null) return Json.obj("source" to Json.Str("Bureau of Meteorology"), "status" to Json.Str("not cached"),
            "summary" to Json.Str("No cached warning feed. Check the BOM warnings page directly."), "official_page" to Json.Str("https://www.bom.gov.au/qld/warnings/"),
            "matched" to Json.arr(emptyList()), "possible" to Json.arr(emptyList()), "other_count" to Json.Null)
        val items = w?.arr("warnings").orEmpty()
        fun item(x: Json) = Json.obj("title" to s(Fmt.line(x.str("title"))), "relevance" to s(x.str("relevance")),
            "relevance_basis" to s(Fmt.line(x.str("relevance_basis"))), "issued_utc" to s(x.str("issued_utc")),
            "expires" to s(x.str("expires")), "active" to (x["active"] as? Json.Bool ?: Json.Null),
            "validity" to s(x.str("validity")), "url" to s(x.str("url")))
        val matched = items.filter { it.str("relevance") in LOCAL_RELEVANCE }.sortedByDescending { it.str("issued_utc") ?: "" }
        val possible = items.filter { it.str("relevance") in POSSIBLE_RELEVANCE }.sortedByDescending { it.str("issued_utc") ?: "" }
        val other = items.filter { it.str("relevance") !in LOCAL_RELEVANCE && it.str("relevance") !in POSSIBLE_RELEVANCE }
        val summary = when {
            w == null -> Fmt.line(ow?.str("text")) ?: "Warning status taken from the severe feed."
            matched.isNotEmpty() -> "${matched.size} official warning(s) matched to ${c.input.place.label}."
            possible.isNotEmpty() -> "No warning matched ${c.input.place.label} directly; ${possible.size} may be relevant (district or regional)."
            w.bool("feed_ok") == false -> "The warning feed was not read successfully; check the BOM warnings page."
            else -> "No active BOM warning matched ${c.input.place.label} in the cached feed."
        }
        val full = c.profile != Profile.STANDARD
        return Json.obj("source" to Json.Str("Bureau of Meteorology (official)"), "status" to s(w?.str("status") ?: ow?.str("status")),
            "feed_ok" to ((w ?: ow)?.get("feed_ok") as? Json.Bool ?: Json.Null), "checked_utc" to s(w?.str("checked_utc") ?: ow?.str("checked_utc")),
            "summary" to Json.Str(summary), "matched" to Json.arr(matched.map(::item)), "possible" to Json.arr(possible.map(::item)),
            "other_count" to Json.num(other.size.toLong()),
            "other" to if (full) Json.arr(other.map(::item)) else Json.Null,
            "official_page" to s(ow?.str("official_page") ?: "https://www.bom.gov.au/qld/warnings/"),
            "note" to Json.Str("Official warnings are reproduced from the BOM feed and are separate from the app's own classes."))
    }

    // ------------------------------------------------------------------ observations

    private fun observations(c: Ctx): Json {
        val o = c.json(FeedKind.OBSERVATIONS)
        val latest = o?.obj("latest")
        val km = c.stationKm
        val observed = c.observedUtc
        val age = Fmt.minutes(Fmt.instant(observed), c.input.referenceTime)
        val oldRule = c.input.observationOldMinutes
        val timing = c.obsTiming
        val station = if (latest == null) Json.Null else Json.obj(
            "station" to s(o.str("station_label") ?: latest.str("station_name")), "station_id" to s(o.str("station")),
            "type" to Json.Str("measured (BOM automatic weather station)"), "observed_utc" to s(observed), "observed_aest" to s(Fmt.aest(Fmt.instant(observed))),
            "age_minutes" to n(age), "old" to if (age != null && oldRule != null) Json.Bool(age > oldRule) else Json.Null,
            "old_rule" to s(oldRule?.let { "the app marks a reading older than $it minutes as old" }),
            "distance_from_place_km" to n(km),
            "temperature_c" to copyScalar(latest, "temperature_c"), "dew_point_c" to copyScalar(latest, "dew_point_c"),
            "relative_humidity_percent" to copyScalar(latest, "relative_humidity_percent"), "wind_direction" to copyScalar(latest, "wind_direction"),
            "wind_kmh" to copyScalar(latest, "wind_kmh"), "gust_kmh" to copyScalar(latest, "gust_kmh"),
            "rain_since_9am_mm" to copyScalar(latest, "rain_since_9am_mm"), "pressure_msl_hpa" to copyScalar(latest, "pressure_msl_hpa"),
            "rain_note" to s(Fmt.line(o.str("rain_note"))), "caveat" to s(Fmt.line(o.str("caveat"))))
        val regional = if (c.profile == Profile.STANDARD) Json.Null else Json.arr(c.severe?.obj("observations")?.arr("stations").orEmpty().map { x ->
            Json.obj("station" to s(x.str("label")), "status" to s(x.str("status")), "observed_utc" to s(x.str("observed_utc")),
                "age_minutes_at_source" to copyScalar(x, "age_minutes"), "temperature_c" to copyScalar(x, "temperature_c"),
                "dew_point_c" to copyScalar(x, "dew_point_c"), "wind" to copyScalar(x, "wind"), "gust_kmh" to copyScalar(x, "gust_kmh"),
                "max_recent_gust_kmh" to copyScalar(x, "max_recent_gust_kmh"), "rain_since_9am_mm" to copyScalar(x, "rain_since_9am_mm"),
                "compared_with" to s(x.str("compared_with")),
                "model_comparison" to Json.arr(x.arr("model_comparison").map { mc -> Json.obj("model" to s(mc.str("model")),
                    "model_temp_c" to copyScalar(mc, "model_temp_c"), "model_dew_point_c" to copyScalar(mc, "model_dew_point_c"),
                    "dew_point_obs_minus_model_c" to copyScalar(mc, "dew_point_obs_minus_model_c")) }))
        })
        return Json.obj("role" to Json.Str("Current conditions. Not conditions at a forecast valid time unless the timing rule below allows a comparison."),
            "place_station" to station,
            "timing_rule" to Json.Str("Compared with model values only within ${EvidenceReader.OBS_MATCH_HOURS} h of a local model valid time and with a station within ${EvidenceReader.OBS_MAX_KM} km."),
            "timing" to Json.obj("comparable" to Json.Bool(timing.comparable), "text" to Json.Str(timing.text)),
            "regional_stations" to regional,
            "regional_note" to if (c.profile == Profile.STANDARD) Json.Null else s("Station readings and the app's model comparison as supplied by the severe feed (model values at the comparison time the Worker chose)."))
    }

    // ------------------------------------------------------------------ app assessment (Worker classes, verbatim)

    private fun assessment(c: Ctx): Json {
        val sv = c.severe ?: return Json.obj("source" to Json.Str("SEQ Weather app (not cached)"), "available" to Json.Bool(false))
        val simple = sv.obj("simple")
        val hazards = (sv.obj("assessments") as? Json.Obj)?.members?.map { (id, a) ->
            Json.obj("id" to Json.Str(id), "name" to s(a.str("name")), "level" to (a["level"] ?: Json.Null), "label" to s(a.str("label")),
                "selected_place" to s(a.str("selected_place")), "models_agreeing" to (a["models_agreeing"] ?: Json.Null),
                "by_model" to ((a.obj("by_model") as? Json.Obj)?.let { o -> Json.Obj(LinkedHashMap(o.members.mapValues { (_, v) -> if (v is Json.Str) v else Json.Null })) } ?: Json.Null),
                "basis" to s(Fmt.line(a.str("basis"))))
        }.orEmpty()
        val conf = sv.obj("confidence")
        return Json.obj("source" to Json.Str("SEQ Weather app (experimental, internally generated; not an official warning)"), "available" to Json.Bool(true),
            "status" to s(sv.str("status")), "method_version" to s(sv.str("version")), "checked_utc" to s(sv.str("checked_utc")),
            "window_aest" to (sv.obj("window_aest") ?: Json.Null), "phase" to s(sv.str("phase")),
            "what_could_happen" to s(Fmt.line(simple?.str("what_could_happen"))), "main_hazards" to s(Fmt.line(simple?.str("main_hazards"))),
            "period_that_matters" to s(simple?.str("period_that_matters")), "where" to s(Fmt.line(simple?.str("where"))),
            "hazards" to Json.arr(hazards),
            "app_confidence" to Json.obj("label" to s(conf?.str("label")), "reasons" to strs(conf?.arr("reasons").orEmpty().mapNotNull { (it as? Json.Str)?.value }),
                "note" to s(Fmt.line(conf?.str("note")))),
            "level_scale" to strs(sv.arr("level_scale").mapNotNull { (it as? Json.Str)?.value }),
            "disclaimer" to s(Fmt.line(sv.str("disclaimer"))),
            "note" to Json.Str("Classes and the confidence label are supplied by the app's Worker exactly as shown in the app. They are not probabilities and are not calibrated."))
    }

    // ------------------------------------------------------------------ models and per-model evidence

    private fun modelRuns(c: Ctx): Json = Json.arr(c.severe?.arr("models").orEmpty().map { x ->
        val run = x.obj("run")
        Json.obj("model" to s(x.str("model")), "label" to s(x.str("label")), "status" to s(x.str("status")), "source_kind" to s(x.str("source_kind")),
            "run_init_utc" to s(run?.str("run_init_utc")), "run_age_hours_at_source" to (run?.get("age_hours") ?: Json.Null),
            "run_stale_at_source" to (run?.get("stale") ?: Json.Null), "fetched_utc" to s(x.str("fetched_utc")),
            "reason" to s(Fmt.line(x.str("reason"))),
            "field_coverage" to ((x.obj("field_coverage") as? Json.Obj)?.let { o -> Json.Obj(LinkedHashMap(o.members.toSortedMap().mapValues { (_, v) -> if (v is Json.Str) v else Json.Null })) } ?: Json.Null))
    })

    private val COMPACT_KEYS = listOf("cape", "cin", "temperature", "dew_point", "precipitable_water", "bulk_shear_0_6km", "low_level_shear", "freezing_level_agl", "lapse_rate_700_500")

    private fun valueJson(v: ValueRec, retrieved: String?): Json {
        val depth = if (v.param.key == "low_level_shear") Catalogue.depthKm(v.method) else null
        val knots = if (v.param.dim == Dim.SPEED && v.unit == "km/h" && v.number != null) Fmt.knots(v.number!!) else null
        val missing = buildList {
            if (v.unit == null && v.available) add("unit")
            if ((v.status == "calculated" || v.status == "approximate") && v.method == null) add("calculation method")
            if (v.sourceType == null) add("value type")
        }
        return Json.obj("parameter" to Json.Str(v.param.key), "name" to Json.Str(v.param.name), "value" to v.value, "unit" to s(v.unit),
            "status" to Json.Str(v.status), "source_type" to s(v.sourceType), "layer" to Json.Str(v.param.layer),
            "layer_depth_km" to s(depth), "method" to s(Fmt.line(v.method)),
            "converted" to if (knots != null) Json.obj("value" to Json.num(knots), "unit" to Json.Str("kt"), "rule" to Json.Str("km/h ÷ 1.852, one decimal")) else Json.Null,
            "retrieved_utc" to s(retrieved),
            "provenance_missing" to strs(missing))
    }

    private fun modelEvidence(c: Ctx, compact: Boolean): Json {
        val retrieved = c.input.feed(FeedKind.SEVERE)?.retrievedAt?.toString()
        val severeAge = Fmt.minutes(c.input.feed(FeedKind.SEVERE)?.retrievedAt, c.input.referenceTime)
        val hasLocal = c.models.any { it.role == Role.LOCAL }
        val list = if (compact) (if (hasLocal) c.models.filter { it.role == Role.LOCAL } else c.models.take(2)) else c.models
        val localSource = when {
            c.severe?.obj("local_evidence") != null -> "local_evidence: every model at the place itself at one common valid hour (Worker selection: ${Fmt.line(c.severe.obj("local_evidence")?.str("selection")) ?: "not stated"})"
            else -> "evidence: each model's own most supportive hour and point within the sampled area; a model is local only when that point is the place itself"
        }
        return Json.obj("source" to Json.Str("Numerical weather prediction models via the app's severe feed"),
            "local_source" to Json.Str(localSource),
            "regional_only" to Json.Bool(!hasLocal && c.models.isNotEmpty()),
            "alignment" to Json.obj("comparable" to Json.Bool(c.align.comparable), "text" to Json.Str(c.align.text), "valid_times_aest" to strs(c.align.validTimes)),
            "retrieved_utc" to s(retrieved), "age_minutes" to n(severeAge),
            "shown" to if (compact && !hasLocal && c.models.isNotEmpty()) s("No local model: the two nearest regional models are shown, labelled regional.") else Json.Null,
            "records" to Json.arr(list.map { m ->
                val vals = if (compact) m.values.filter { it.param.key in COMPACT_KEYS } else m.values
                Json.obj("ref" to Json.Str(m.ref), "model" to Json.Str(m.model), "label" to Json.Str(m.label), "source_kind" to s(m.sourceKind),
                    "role" to Json.Str(m.role.id), "point" to s(m.point), "distance_from_place_km" to n(m.distanceKm),
                    "model_terrain_elevation_m" to (m.elevationM ?: Json.Null), "run_init_utc" to s(m.runInitUtc), "run_init_aest" to s(Fmt.aest(Fmt.instant(m.runInitUtc))),
                    "valid_time_aest" to s(m.validLocal), "lead_hours" to n(m.leadHours), "selection" to Json.Str(m.source),
                    "note" to s(m.note), "provenance_missing" to strs(m.provenanceMissing),
                    "values" to Json.arr(vals.map { valueJson(it, retrieved) }))
            }),
            "definitions" to Json.Str("Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). " +
                "Elevations are the provider's terrain height at the grid point. Lead time = valid time − model initialisation, in hours. " +
                "Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear."))
    }

    private fun spread(c: Ctx): Json {
        val sp = EvidenceReader.spread(c.models, c.align)
        return Json.obj("comparable" to Json.Bool(c.align.comparable), "text" to Json.Str(if (sp.isEmpty()) "Not computed: " + c.align.text
                else "Range across local models valid at the same time. A spread is not a probability, and regional models are excluded."),
            "items" to Json.arr(sp.map { x -> Json.obj("parameter" to Json.Str(x.key), "name" to Json.Str(Catalogue.param(x.key).name), "models" to Json.num(x.n.toLong()),
                "min" to Json.num(x.min), "max" to Json.num(x.max), "range" to Json.num(x.max.subtract(x.min)), "unit" to s(x.unit), "model_labels" to strs(x.models)) }))
    }

    private fun timeBlocks(c: Ctx): Json = Json.obj(
        "most_important_period" to (c.severe?.obj("timing")?.obj("most_important_period")?.let { p -> Json.obj("label" to s(p.str("label")),
            "block_start_aest" to s(p.str("block_start_aest")), "hours_ahead" to (p["hours_ahead"] ?: Json.Null), "tie_break" to s(p.str("tie_break"))) } ?: Json.Null),
        "blocks" to Json.arr(c.severe?.obj("timing")?.arr("blocks").orEmpty().map { b ->
            Json.obj("label" to s(b.str("label")), "start_aest" to s(b.str("block_start_aest")), "end_aest" to s(b.str("block_end_aest")),
                "horizon" to s(b.str("horizon")), "labels" to ((b.obj("labels") as? Json.Obj) ?: Json.Null)) }),
        "uncertainty" to s(Fmt.line(c.severe?.obj("timing")?.str("uncertainty"))))

    private fun gusts(c: Ctx): Json {
        val fc = c.json(FeedKind.FORECAST)
        val obs = c.json(FeedKind.OBSERVATIONS)?.obj("latest")
        return Json.obj(
            "observed" to Json.obj("gust_kmh" to copyScalar(obs, "gust_kmh"), "time_utc" to s(obs?.str("time_utc")), "note" to Json.Str("Measured at the place's station; current conditions.")),
            "model_environmental_gust" to Json.arr(fc?.arr("models").orEmpty().map { x -> Json.obj("model" to s(x.str("model_label") ?: x.str("model")),
                "peak_environmental_gust_kmh" to copyScalar(x, "peak_environmental_gust_kmh"), "window_aest" to s(fc?.str("time_window_aest")),
                "day_aest" to s(fc?.str("target_day_aest"))) }),
            "note" to Json.Str("Model environmental gusts are grid-cell values for the forecast window, not storm gust forecasts."))
    }

    // ------------------------------------------------------------------ evidence buckets

    private fun findingJson(f: Finding) = Json.obj("aspect" to Json.Str(f.aspect.id), "role" to s(f.role?.id), "text" to Json.Str(f.text),
        "refs" to strs(f.refs), "rule" to s(f.rule))

    private fun allBuckets(c: Ctx): Map<Bucket, List<Finding>> {
        val out = LinkedHashMap<Bucket, MutableList<Finding>>()
        Bucket.entries.forEach { out[it] = ArrayList() }
        c.findings.forEach { out.getValue(it.bucket) += it }
        // Conflicting: the Worker's own model disagreement, local class differences, official forecast vs app class.
        c.severe?.obj("simple")?.arr("model_disagreement").orEmpty().forEach { d ->
            out.getValue(Bucket.CONFLICTING) += Finding(Bucket.CONFLICTING, Aspect.GENERAL,
                "The app reports model disagreement for ${d.str("hazard") ?: "a hazard"}: ${d.str("kind") ?: "kind not stated"}, models " +
                    d.arr("models").mapNotNull { (it as? Json.Str)?.value }.joinToString(", ").ifEmpty { "not listed" } + ".", emptyList(), "simple.model_disagreement (Worker)", null)
        }
        out.getValue(Bucket.CONFLICTING) += c.conflicts
        val bomDays = c.json(FeedKind.BOM_FORECAST)?.arr("days").orEmpty().associateBy { it.str("date_aest") }
        val scale = c.severe?.arr("level_scale").orEmpty().mapNotNull { (it as? Json.Str)?.value }
        c.severe?.arr("daily").orEmpty().forEach { d ->
            val date = d.str("date_aest") ?: return@forEach
            val lvl = d.obj("levels")?.num("development")?.value?.toInt() ?: return@forEach
            val bom = bomDays[date] ?: return@forEach
            val mentioned = bom.bool("storm_mentioned") ?: return@forEach
            val label = d.obj("labels")?.str("development") ?: scale.getOrNull(lvl) ?: "level $lvl"
            if (!mentioned && lvl >= 2) out.getValue(Bucket.CONFLICTING) += Finding(Bucket.CONFLICTING, Aspect.INITIATION,
                "Official BOM forecast for $date does not mention storms, while the app's development class for that day is '$label'. The official forecast takes precedence.",
                emptyList(), "bom_forecast.days[].storm_mentioned vs severe.daily[].levels.development", null)
            if (mentioned && lvl == 0) out.getValue(Bucket.CONFLICTING) += Finding(Bucket.CONFLICTING, Aspect.INITIATION,
                "Official BOM forecast for $date mentions storms, while the app's development class for that day is '$label'. The official forecast takes precedence.",
                emptyList(), "bom_forecast.days[].storm_mentioned vs severe.daily[].levels.development", null)
        }
        // Missing.
        val missing = out.getValue(Bucket.MISSING)
        for (k in requiredFeeds(c.profile)) if (c.input.feed(k)?.payloadJson == null)
            missing += Finding(Bucket.MISSING, Aspect.GENERAL, "${k.label}: not in the app's cache.", emptyList(), null, null)
        for (m in c.models.filter { it.role == Role.LOCAL }) {
            val un = m.values.filter { !it.available }.map { it.param.name }
            if (un.isNotEmpty()) missing += Finding(Bucket.MISSING, Aspect.GENERAL, "${m.label} (local): unavailable — ${un.joinToString(", ")}.", listOf(m.ref), null, Role.LOCAL)
            if (m.note != null) missing += Finding(Bucket.MISSING, Aspect.GENERAL, "${m.label} (local): ${m.note}.", listOf(m.ref), null, Role.LOCAL)
        }
        if (c.models.none { it.role == Role.LOCAL } && c.severe != null)
            missing += Finding(Bucket.MISSING, Aspect.GENERAL, "No local model values for ${c.input.place.label} in this snapshot.", emptyList(), null, null)
        c.severe?.arr("models").orEmpty().filter { it.str("status") != null && it.str("status") != "ok" }.forEach { x ->
            missing += Finding(Bucket.MISSING, Aspect.GENERAL, "${x.str("label") ?: x.str("model")}: status ${x.str("status")}${Fmt.line(x.str("reason"))?.let { " ($it)" } ?: ""}.", emptyList(), null, null)
        }
        c.severe?.arr("unavailable").orEmpty().forEach { u ->
            missing += Finding(Bucket.MISSING, Aspect.GENERAL, "${u.str("field") ?: "A field"}: ${(Fmt.line(u.str("reason")) ?: "not supplied").trimEnd('.')}.", emptyList(), "severe.unavailable (Worker)", null)
        }
        if (c.profile == Profile.SEVERE) missing += Finding(Bucket.MISSING, Aspect.HAIL,
            "Hail-growth-zone parameters: not supplied by the operational feeds in this snapshot.", emptyList(), null, null)
        missing += Finding(Bucket.MISSING, Aspect.GENERAL, "Missing information is not evidence for or against any weather event.", emptyList(), null, null)
        // Limitations.
        val lim = out.getValue(Bucket.LIMITATION)
        c.input.feeds.filter { it.savedCopy && it.payloadJson != null }.forEach {
            lim += Finding(Bucket.LIMITATION, Aspect.GENERAL, "${it.kind.label}: a saved copy (the live request failed${Fmt.line(it.error)?.let { e -> ": $e" } ?: ""}).", emptyList(), null, null)
        }
        c.input.feeds.forEach { f ->
            val age = Fmt.minutes(f.retrievedAt, c.input.referenceTime)
            if (f.payloadJson != null && f.staleAfterMinutes != null && age != null && age > f.staleAfterMinutes)
                lim += Finding(Bucket.LIMITATION, Aspect.GENERAL, "${f.kind.label}: retrieved $age minutes before the snapshot, beyond the app's rule (${f.staleRule ?: "${f.staleAfterMinutes} minutes"}).", emptyList(), null, null)
        }
        if (!c.align.comparable && c.models.isNotEmpty()) lim += Finding(Bucket.LIMITATION, Aspect.GENERAL, c.align.text, emptyList(), null, null)
        if (c.severe != null && c.severe.obj("local_evidence") == null && c.models.isNotEmpty())
            lim += Finding(Bucket.LIMITATION, Aspect.GENERAL, "Model values are each model's most supportive hour and point within the sampled area, not one common hour at the place.", emptyList(), null, null)
        val approx = c.models.flatMap { m -> m.values.filter { it.status == "approximate" }.map { it.param.name } }.distinct()
        if (approx.isNotEmpty()) lim += Finding(Bucket.LIMITATION, Aspect.GENERAL, "Approximate values (as labelled by the source): ${approx.joinToString(", ")}.", emptyList(), null, null)
        if (c.models.any { it.v("low_level_shear")?.available == true })
            lim += Finding(Bucket.LIMITATION, Aspect.ORGANISATION, "10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.", emptyList(), null, null)
        if (c.models.any { it.v("wind_difference_10m_500hpa")?.available == true })
            lim += Finding(Bucket.LIMITATION, Aspect.ORGANISATION, "The 10 m–500 hPa wind difference is not 0–6 km shear.", emptyList(), null, null)
        if (c.models.any { it.v("cape")?.available == true })
            lim += Finding(Bucket.LIMITATION, Aspect.INITIATION, "CAPE parcel type is not stated by the provider (surface-based or most-unstable).", emptyList(), null, null)
        return out
    }

    private fun buckets(c: Ctx, localOnlyWhenAvailable: Boolean): Json {
        val all = allBuckets(c)
        val hasLocal = c.models.any { it.role == Role.LOCAL }
        fun keep(f: Finding) = !(localOnlyWhenAvailable && hasLocal && f.role == Role.REGIONAL)
        return Json.obj(*Bucket.entries.map { b -> b.id to (Json.arr(all.getValue(b).filter(::keep).map(::findingJson)) as Json) }.toTypedArray(),
            "scope" to Json.Str(if (localOnlyWhenAvailable && hasLocal) "Local models only (regional evidence is in the Deep and Severe profiles)."
                else "Local and regional evidence; each item states its role."),
            "rule_note" to Json.Str("Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); " +
                "they restate the app's own classes and are not new thresholds, probabilities or hazard predictions."))
    }

    private fun severeStructure(c: Ctx): Json {
        val all = allBuckets(c)
        // Local items first, then regional, then general notes; supporting before limiting within each role.
        fun pick(aspect: Aspect, vararg buckets: Bucket) = Json.arr(buckets.flatMapIndexed { i, b -> all.getValue(b).filter { it.aspect == aspect }.map { i to it } }
            .sortedWith(compareBy({ when (it.second.role) { Role.LOCAL -> 0; Role.REGIONAL -> 1; null -> 2 } }, { it.first })).map { findingJson(it.second) })
        val uncertainty = all.getValue(Bucket.CONFLICTING) + all.getValue(Bucket.MISSING) + all.getValue(Bucket.LIMITATION).filter { it.aspect == Aspect.GENERAL }
        return Json.obj(
            "initiation" to Json.obj("title" to Json.Str(Aspect.INITIATION.title), "items" to pick(Aspect.INITIATION, Bucket.SUPPORTING, Bucket.LIMITING, Bucket.LIMITATION),
                "observation_timing" to Json.Str(c.obsTiming.text)),
            "organisation_if_initiation" to Json.obj("title" to Json.Str(Aspect.ORGANISATION.title), "items" to pick(Aspect.ORGANISATION, Bucket.SUPPORTING, Bucket.LIMITING, Bucket.LIMITATION),
                "note" to Json.Str("Organisation applies only if storms form; it says nothing about whether they form.")),
            "hazard_ingredients" to Json.obj(
                "hail" to pick(Aspect.HAIL, Bucket.SUPPORTING, Bucket.LIMITING, Bucket.MISSING),
                "heavy_rain" to pick(Aspect.RAIN, Bucket.SUPPORTING, Bucket.LIMITING),
                "wind" to pick(Aspect.WIND, Bucket.SUPPORTING, Bucket.LIMITING),
                "note" to Json.Str("Ingredients only; not hazard predictions. Official warnings take precedence.")),
            "limiting_factors" to Json.arr(all.getValue(Bucket.LIMITING).map(::findingJson)),
            "unresolved_uncertainty" to Json.arr(uncertainty.map(::findingJson)))
    }

    // ------------------------------------------------------------------ forecasts, atmosphere, verification

    private fun forecasts(c: Ctx, full: Boolean): Json {
        val bom = c.json(FeedKind.BOM_FORECAST)
        val bomDays = bom?.arr("days").orEmpty().let { if (full) it else it.take(2) }
        val official = Json.obj("source" to Json.Str("Bureau of Meteorology (official forecast)"), "status" to s(bom?.str("status") ?: "not cached"),
            "town" to s(bom?.str("town")), "district" to s(bom?.str("district")), "issued_local" to s(bom?.str("issued_local")),
            "next_issue_local" to s(bom?.str("next_issue_local")),
            "days" to Json.arr(bomDays.map { d -> Json.obj("date_aest" to s(d.str("date_aest")), "precis" to s(Fmt.line(d.str("precis"))),
                "chance_of_rain_percent" to copyScalar(d, "chance_of_rain_percent"), "rain_range" to copyScalar(d, "rain_range"),
                "min_c" to copyScalar(d, "min_c"), "max_c" to copyScalar(d, "max_c"), "storm_mentioned" to copyScalar(d, "storm_mentioned"),
                "district_text" to if (full) s(Fmt.line(d.str("district_text"))) else Json.Null) }),
            "official_page" to s(bom?.str("official_page")))
        val outlook = c.json(FeedKind.OUTLOOK)
        val fc = c.json(FeedKind.FORECAST)
        val production = Json.obj("source" to Json.Str("SEQ Weather app model guidance (not an official forecast)"),
            "outlook" to if (!full) Json.Null else Json.obj("status" to s(outlook?.str("status") ?: "not cached"), "checked_utc" to s(outlook?.str("checked_utc")),
                "days" to Json.arr(outlook?.arr("days").orEmpty().map { d -> Json.obj("date_aest" to s(d.str("date_aest")),
                    "models" to Json.arr(d.arr("models").map { x -> Json.obj("model" to s(x.str("model_label") ?: x.str("model")), "status" to s(x.str("status")),
                        "max_c" to copyScalar(x, "max_c"), "min_c" to copyScalar(x, "min_c"), "rain_mm" to copyScalar(x, "rain_mm"), "gust_kmh" to copyScalar(x, "gust_kmh")) })) }),
                "note" to s(Fmt.line(outlook?.str("note")))),
            "today_window" to if (!full) Json.Null else Json.obj("status" to s(fc?.str("status") ?: "not cached"), "day_aest" to s(fc?.str("target_day_aest")),
                "window_aest" to s(fc?.str("time_window_aest")),
                "models" to Json.arr(fc?.arr("models").orEmpty().map { x -> Json.obj("model" to s(x.str("model_label") ?: x.str("model")), "status" to s(x.str("status")),
                    "max_cape_jkg" to copyScalar(x, "max_cape_jkg"),
                    "max_shear_850_to_500hpa_kmh" to copyScalar(x, "max_shear_850_to_500hpa_kmh"),
                    "max_approx_10m_to_500hpa_shear_kmh" to copyScalar(x, "max_approx_10m_to_500hpa_shear_kmh"),
                    "peak_environmental_gust_kmh" to copyScalar(x, "peak_environmental_gust_kmh"),
                    "afternoon_precipitation_mm" to copyScalar(x, "afternoon_precipitation_mm"),
                    "missing_variables" to strs(x.arr("missing_variables").mapNotNull { (it as? Json.Str)?.value })) }),
                "guidance" to strs(fc?.arr("guidance").orEmpty().mapNotNull { (it as? Json.Str)?.value?.let { g -> Fmt.line(g) } })),
            "glance" to if (!full) Json.Null else (c.json(FeedKind.GLANCE)?.let { g -> Json.obj("status" to s(g.str("status")), "checked_utc" to s(g.str("checked_utc"))) } ?: Json.Null),
            "what_could_happen" to s(Fmt.line(c.severe?.obj("simple")?.str("what_could_happen"))))
        return Json.obj("official_bom" to official, "app_guidance" to production,
            "note" to Json.Str("The official BOM forecast and the app's model guidance are attributed separately and are not merged."))
    }

    private fun atmosphere(c: Ctx): Json {
        val a = c.json(FeedKind.ATMOSPHERE) ?: return Json.obj("status" to Json.Str("not cached"))
        fun day(k: String) = a.obj(k)?.let { d -> Json.obj("title" to s(d.str("title")), "date_aest" to s(d.str("date_aest")),
            "lines" to strs(d.arr("lines").mapNotNull { (it as? Json.Str)?.value?.let { l -> Fmt.line(l) } })) } ?: Json.Null
        return Json.obj("status" to s(a.str("status")), "generated_utc" to s(a.str("generated_utc")),
            "today" to day("today"), "tomorrow" to day("tomorrow"),
            "models" to Json.arr(a.arr("models").map { x -> Json.obj("model" to s(x.str("label") ?: x.str("model")), "status" to s(x.str("status")),
                "fields" to ((x.obj("fields") as? Json.Obj)?.let { o -> Json.Obj(LinkedHashMap(o.members.toSortedMap().mapValues { (_, v) -> if (v is Json.Str) v else Json.Null })) } ?: Json.Null)) }),
            "field_info" to ((a.obj("field_info") as? Json.Obj)?.let { o -> Json.Obj(LinkedHashMap(o.members.toSortedMap().mapValues { (_, v) ->
                Json.obj("label" to s(v.str("label")), "unit" to s(v.str("unit")), "note" to s(Fmt.line(v.str("note")))) })) } ?: Json.Null),
            "notes" to strs(a.arr("notes").mapNotNull { (it as? Json.Str)?.value?.let { l -> Fmt.line(l) } }))
    }

    /** Verification feeds are reproduced as the Worker summarises them (top-level scalar fields and notes only). */
    private fun verification(c: Ctx): Json {
        fun summary(k: FeedKind): Json {
            val j = c.json(k) as? Json.Obj ?: return Json.obj("status" to Json.Str("not cached"))
            val m = LinkedHashMap<String, Json>()
            j.members.toSortedMap().forEach { (key, v) ->
                if (key.contains("latitude") || key.contains("longitude")) return@forEach
                when (v) { is Json.Str -> m[key] = Json.Str(Fmt.line(v.value) ?: ""); is Json.Num, is Json.Bool -> m[key] = v; else -> {} }
            }
            return Json.Obj(m)
        }
        return Json.obj("severe_verification" to summary(FeedKind.SEVERE_VERIFICATION), "skill" to summary(FeedKind.SKILL),
            "note" to Json.Str("Verification is reproduced from the app's own records as summarised by its Worker; it is descriptive, not a skill claim."))
    }

    private fun unavailable(c: Ctx): Json = Json.arr(c.severe?.arr("unavailable").orEmpty().map { u ->
        Json.obj("field" to s(u.str("field")), "reason" to s(Fmt.line(u.str("reason")))) })

    private fun methodNotes(c: Ctx): Json = strs(c.severe?.arr("method_notes").orEmpty().mapNotNull { (it as? Json.Str)?.value?.let { l -> Fmt.line(l) } })
}
