package au.com.seqweather.intelligence.investigation

import java.math.BigDecimal
import java.security.MessageDigest

/**
 * Builds the inv-1 structured report for one profile from one immutable snapshot. Every section is read from the
 * cached Worker payloads; nothing is fetched, and the only clock is [InvestigationInput.referenceTime].
 * The Markdown and plain-text renderers read this tree, so all three formats carry the same evidence.
 */
object ReportBuilder {
    const val SCHEMA = "inv-8"
    const val ENGINE_VERSION = "1.6.0-draft"
    const val RESEARCH_VERSION = "research-0"

    const val NOTICE = "This report is an evidence snapshot assembled from data the SEQ Weather app had already retrieved. " +
        "It is not a forecast, a warning or a probability, and it does not replace official warnings from the Bureau of Meteorology " +
        "or Queensland Government, which always take precedence. App classes are the app's own experimental categories, not universal meteorological " +
        "boundaries. Missing information is not evidence for or against any weather event."

    /** The app's warning relevance sets (SevereText.LOCAL_RELEVANCE / POSSIBLE_RELEVANCE); a test keeps them equal. */
    val LOCAL_RELEVANCE = setOf("inside_official_polygon", "council_area_includes_place", "town_named")
    val POSSIBLE_RELEVANCE = setOf("district_includes_place", "possible_regional")
    /** Relevance values the Worker uses for an entry it checked and found outside the place. Anything else is "unknown". */
    val NOT_MATCHED_RELEVANCE = setOf("not_matched", "outside_official_polygon", "region_not_confirmed_from_feed")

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
        val canon = Json.obj(
            "schema" to Json.Str("inv-1-input"), "place" to place(input.place),
            "snapshot_reference_utc" to Json.Str(input.referenceTime.toString()),
            "observation_old_minutes" to (input.observationOldMinutes?.let { Json.num(it) } ?: Json.Null),
            "feeds" to Json.arr(feeds),
            // User chart notes are part of the evidence when present; absent, the canonical form (and hash) is unchanged.
            "supplied_charts" to if (input.suppliedCharts.isEmpty()) null else Json.arr(input.suppliedCharts.map { suppliedCanonical(it) }))
        // inv-9: a user-requested deep profile is evidence when present. Absent, the key is not written at all, so the canonical
        // form and the evidence hash are byte-identical to inv-8.
        AtmosProfile.canonical(input.deepProfile)?.let { canon.members["deep_profile"] = it }
        return JsonWriter.canonical(canon)
    }

    private fun suppliedCanonical(x: SuppliedChart) = Json.obj("resource" to Json.Str(x.resourceId), "chart" to Json.Str(x.chart), "level" to Json.str(x.level),
        "init_utc" to Json.str(x.initUtc), "valid_utc" to Json.str(x.validUtc), "viewed_utc" to Json.str(x.viewedUtc), "note" to Json.Str(x.note))

    fun evidenceHash(input: InvestigationInput): String =
        MessageDigest.getInstance("SHA-256").digest(canonicalInput(input).toByteArray(Charsets.UTF_8)).joinToString("") { String.format(java.util.Locale.ROOT, "%02x", it) }

    private fun place(p: PlaceRef) = Json.obj("id" to Json.Str(p.id), "label" to Json.Str(p.label), "region" to Json.Str(p.region),
        "kind" to Json.Str(if (p.isTown) "town" else "curated area"))

    /**
     * Owner-approved exception to the privacy rule (AR3 decisions, 29 Dec 2026): for the app's predefined curated areas only,
     * the place centre and model grid cells are exported rounded to 0.01°. Town places (chosen from the device's approximate
     * location), GPS-derived positions, addresses and custom locations never get coordinates. Rounded values are for
     * orientation only; grid identity is always decided from the unrounded values, which stay on the device.
     */
    const val COORDINATE_RULE = "Place-centre and model-grid coordinates are exported only for the app's predefined curated areas, rounded to 0.01° (about 1 km). " +
        "They are for orientation only: whether two grid cells are the same is decided from the unrounded values on the device, never from these. " +
        "Town places (chosen from the device's approximate location), GPS positions, addresses and custom locations are never exported."

    fun curated(p: PlaceRef) = !p.isTown

    private fun ll(p: Pair<BigDecimal, BigDecimal>?): Json = p?.let { Json.obj("latitude" to Json.num(Fmt.coord2(it.first)), "longitude" to Json.num(Fmt.coord2(it.second))) } ?: Json.Null

    private fun coordinates(c: Ctx): Json {
        if (!curated(c.input.place)) return Json.obj("exported" to Json.Bool(false),
            "reason" to Json.Str("not exported: town places are chosen from the device's approximate location"), "rule" to Json.Str(COORDINATE_RULE))
        val centre = EvidenceReader.centre(c.severe)
        return Json.obj("exported" to Json.Bool(true), "place_centre" to ll(EvidenceReader.latLonOf(centre)),
            "place_centre_source" to Json.Str("the app's predefined place centre (Worker severe geography, sector centre)"),
            "precision_degrees" to Json.num(java.math.BigDecimal("0.01")), "rule" to Json.Str(COORDINATE_RULE))
    }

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
        m["schema"] = Json.Str(if (input.deepProfile != null) AtmosProfile.SCHEMA else SCHEMA)
        m["profile"] = Json.Str(profile.id)
        m["title"] = Json.Str("${profile.title}: ${input.place.label}")
        m["notice"] = Json.Str(NOTICE)
        m["generator"] = Json.obj("engine" to Json.Str("SEQ Weather Investigation Export Engine"), "engine_version" to Json.Str(ENGINE_VERSION))
        m["app_version"] = Json.Str(input.appVersion)
        m["place"] = place(input.place)
        m["coordinates"] = coordinates(c)
        m["snapshot_reference_utc"] = Json.Str(input.referenceTime.toString())
        m["snapshot_reference_aest"] = s(Fmt.aest(input.referenceTime))
        m["export_utc"] = s(exportUtc)
        m["evidence_hash"] = Json.obj("algorithm" to Json.Str("SHA-256"), "canonical_form" to Json.Str("inv-1-input"), "value" to Json.Str(evidenceHash(input)))
        m["worker_methods"] = workerMethods(c)
        val sources = sources(c)
        m["sources"] = sources
        m["completeness"] = completeness(c, sources)
        m["evidence_inventory"] = inventory(c)
        m["official_warnings"] = warnings(c)
        m["observations"] = observations(c)
        m["app_assessment"] = assessment(c)
        when (profile) {
            Profile.STANDARD -> {
                m["principal_ingredients"] = modelEvidence(c, compact = true)
                m["local_series_available"] = Json.Bool(SeriesReader.read(c.severe) != null)
                m["forecasts"] = forecasts(c, full = false)
                m["evidence"] = buckets(c, localOnlyWhenAvailable = true)
            }
            Profile.DEEP -> {
                m["models"] = modelRuns(c)
                m["model_evidence"] = modelEvidence(c, compact = false)
                m["local_series"] = localSeries(c)
                m["surface_cloud_pressure"] = surfaceCloudPressure(c)
                m["forecast_evolution"] = evolution(c)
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
                m["local_series"] = localSeries(c)
                m["surface_cloud_pressure"] = surfaceCloudPressure(c)
                m["forecast_evolution"] = evolution(c)
                m["local_spread"] = spread(c)
                m["time_blocks"] = timeBlocks(c)
                m["wind_gusts"] = gusts(c)
                m["evidence"] = buckets(c, localOnlyWhenAvailable = false)
                m["unavailable_parameters"] = unavailable(c)
                m["method_notes"] = methodNotes(c)
            }
        }
        input.deepProfile?.let { m["atmospheric_profile"] = AtmosProfile.section(it, input.referenceTime, curated(input.place)) }
        m["bom_provenance"] = bomProvenance(c, sources)
        if (profile != Profile.STANDARD) m["bom_viewers"] = bomViewers(c)
        if (profile != Profile.STANDARD || input.suppliedCharts.isNotEmpty()) m["supplied_charts"] = suppliedCharts(c)
        m["research"] = Json.obj("version" to Json.Str(RESEARCH_VERSION), "status" to Json.Str("reserved"), "included" to Json.Bool(false),
            "note" to Json.Str("Reserved for future research findings after explicit scientific approval. Empty in this production export."),
            "findings" to Json.arr(emptyList()))
        m["attribution"] = s(c.severe?.str("attribution") ?: "Observations, forecasts and warnings © Bureau of Meteorology. Model data © Open-Meteo.com (CC BY 4.0).")
        m["evidence_layers"] = layers(m)
        m["validation"] = Validation.toJson(Validation.validate(Json.Obj(m)), Validation.rulesFor(Json.Obj(m)))
        return Json.Obj(m)
    }

    /**
     * What kinds of model and observation evidence this snapshot holds, each named precisely (AR3): "no local profile was
     * selected" is never presented as "no local model information".
     */
    private fun inventory(c: Ctx): Json {
        val place = c.input.place.label
        val local = c.models.filter { it.role == Role.LOCAL }; val picks = c.models.filter { it.role == Role.PICK_AT_PLACE }
        val regional = c.models.filter { it.role == Role.REGIONAL }
        val obs = c.json(FeedKind.OBSERVATIONS); val fc = c.json(FeedKind.FORECAST); val ol = c.json(FeedKind.OUTLOOK)
        fun row(id: String, name: String, status: String, text: String) = Json.obj("id" to Json.Str(id), "name" to Json.Str(name), "status" to Json.Str(status), "text" to Json.Str(text))
        return Json.obj("items" to Json.arr(listOf(
            row("A", "Local severe-assessment profile", when { local.isNotEmpty() -> "present"; picks.isNotEmpty() -> "present (most-supportive pick at the place)"; c.severe == null -> "severe feed not cached"; else -> "not selected" },
                when { local.isNotEmpty() -> "${local.size} models at $place at one common hour (Worker local_evidence)."
                    picks.isNotEmpty() -> "${picks.size} model(s) whose most-supportive pick fell at $place: selectively sampled maxima, not representative local conditions."
                    c.severe == null -> "The severe feed is not in this snapshot."
                    else -> "No local severe-assessment profile was selected at $place: each model's most-supportive pick is at another sampled point." }),
            row("B", "Nearest-grid-point hourly atmospheric series", SeriesReader.read(c.severe)?.let { "present (${it.models.size} models, ${it.hours} hours)" } ?: "not in this feed",
                if (SeriesReader.read(c.severe) != null) "Every model at the nearest grid point to $place for every window hour, aligned on common valid times (Worker local_series)" +
                    (if (c.profile == Profile.STANDARD) "; shown in the Deep and Severe profiles." else "; see 'local_series' and its 'evolution'.")
                else "The severe feed has no local hourly series (Worker local_series not deployed)."),
            row("C", "Regional selected severe-weather evidence", if (regional.isNotEmpty()) "present" else "none",
                "${regional.size} regional most-supportive pick(s) at other sampled points; they describe those points, never local agreement."),
            row("D", "Representative station observations", if (obs?.obj("latest") != null) "present" else "not cached",
                (obs?.let { o -> "${o.str("station_label") ?: "station"}" + (c.stationKm?.let { " (${Fmt.plain(it)} km from the place)" } ?: "") } ?: "No place station reading") +
                    (if (c.profile != Profile.STANDARD) "; regional station readings in 'observations.regional_stations'." else ".")),
            row("E", "Regional and local daily model forecasts", listOfNotNull(fc?.let { "today's window" }, ol?.let { "7-day outlook" }).joinToString(" and ").ifEmpty { "not cached" },
                "The app's daily model guidance for $place (grid-cell values for the place, not storm forecasts); attributed in 'forecasts.app_guidance' in the Deep profile."),
        )),
            "privacy" to Json.Str("Coordinates: only for curated areas, rounded to 0.01° (see 'coordinates'); never for towns or custom locations. Distances from the place, model identity, run, valid and lead times, selection method, missing fields and per-value provenance are kept."))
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

    /**
     * Three separate indicators per feed: availability (cached / not cached / unreadable), retrieval age, and freshness
     * (fresh / stale under the app's own rule, or "age only" where the app has no rule). Feeds without a rule are never
     * described as fresh.
     */
    private fun sources(c: Ctx): Json = Json.arr(FeedKind.entries.mapNotNull { k ->
        val f = c.input.feed(k)
        val (json, err) = c.parsed[k] ?: (null to null)
        if (f == null && k !in requiredFeeds(c.profile)) return@mapNotNull null
        val age = Fmt.minutes(f?.retrievedAt, c.input.referenceTime)
        val availability = when { f?.payloadJson == null -> "not cached"; err != null -> "unreadable"; else -> "cached" }
        val freshness = when {
            availability != "cached" -> "not assessed"
            age == null -> "unknown (retrieval time not recorded)"
            f!!.staleAfterMinutes == null -> "age only (the app has no freshness rule for this feed)"
            age > f.staleAfterMinutes -> "stale"
            else -> "fresh"
        }
        Json.obj("feed" to Json.Str(k.id), "label" to Json.Str(k.label),
            "availability" to Json.Str(availability),
            "status" to s(json?.str("status")),
            "retrieved_utc" to s(f?.retrievedAt?.toString()), "retrieved_aest" to s(Fmt.aest(f?.retrievedAt)),
            "source_checked_utc" to s(json?.str("checked_utc") ?: json?.str("generated_utc")),
            "age_minutes" to n(age), "freshness" to Json.Str(freshness), "freshness_rule" to s(f?.staleRule),
            "saved_copy" to Json.Bool(f?.savedCopy == true), "note" to s(Fmt.line(err ?: f?.error)))
    })

    /** Feed availability, freshness and scientific evidence completeness, reported separately. */
    private fun completeness(c: Ctx, sources: Json): Json {
        val rows = (sources as Json.Arr).items
        val req = requiredFeeds(c.profile).map { it.id }
        val reqRows = rows.filter { it.str("feed") in req }
        val missing = reqRows.filter { it.str("availability") == "not cached" }.mapNotNull { it.str("label") }
        val unreadable = rows.filter { it.str("availability") == "unreadable" }.mapNotNull { it.str("label") }
        val stale = rows.filter { it.str("freshness") == "stale" || it.bool("saved_copy") == true }.mapNotNull { it.str("label") }
        val fresh = rows.filter { it.str("freshness") == "fresh" }.mapNotNull { it.str("label") }
        val noRule = rows.filter { it.str("freshness")?.startsWith("age only") == true }.mapNotNull { it.str("label") }
        val available = missing.isEmpty() && reqRows.none { it.str("availability") == "unreadable" }
        val freshOk = reqRows.none { it.str("freshness") == "stale" }
        // Scientific evidence completeness: what the investigation can actually rest on.
        val (wj, we) = c.parsed[FeedKind.WARNINGS] ?: (null to null)
        val wsrc = warningSource(c.input, wj, we, c.severe)
        val ev = listOf(
            "official warning feed read" to (wsrc == WarningSource.FEED_READ || wsrc == WarningSource.FEED_PARTIAL),
            "station observation for the place" to (c.json(FeedKind.OBSERVATIONS)?.obj("latest") != null),
            "model evidence" to c.models.any { it.values.any { v -> v.available } },
            "local common-hour model evidence (Worker local_evidence)" to c.models.any { it.role == Role.LOCAL && it.values.any { v -> v.available } },
            "model values at the place itself (local or most-supportive pick)" to c.models.any { it.role.atPlace && it.values.any { v -> v.available } },
            "nearest-grid-point hourly series (Worker local_series)" to (SeriesReader.read(c.severe) != null),
        )
        val complete = available && freshOk
        val staleReq = reqRows.filter { it.str("freshness") == "stale" }.mapNotNull { it.str("label") }
        val summary = buildList {
            if (available && !freshOk) add("STALE CACHE: stale under the app's rules: ${staleReq.joinToString(", ")}.")
            add(if (available) "Feed availability: every feed this profile needs is cached and readable." else "INCOMPLETE CACHE: " +
                listOfNotNull(missing.takeIf { it.isNotEmpty() }?.let { "not cached: ${it.joinToString(", ")}" },
                    unreadable.takeIf { it.isNotEmpty() }?.let { "unreadable: ${it.joinToString(", ")}" }).joinToString("; ") + ".")
            add("Freshness: " + listOfNotNull(fresh.takeIf { it.isNotEmpty() }?.let { "fresh under the app's rules: ${it.joinToString(", ")}" },
                stale.takeIf { it.isNotEmpty() }?.let { "stale or saved copies: ${it.joinToString(", ")}" },
                noRule.takeIf { it.isNotEmpty() }?.let { "age shown only, no freshness rule: ${it.joinToString(", ")}" }).joinToString("; ").ifEmpty { "nothing to assess" } + ".")
            add("Evidence: " + ev.joinToString("; ") { "${it.first} ${if (it.second) "yes" else "no"}" } + ".")
        }.joinToString(" ")
        // AR3: data age (separate from retrieval) and scientific parameter completeness (separate from feeds).
        val ref = c.input.referenceTime
        val obsAge = Fmt.minutes(Fmt.instant(c.observedUtc), ref)
        val modelAges = c.severe?.arr("models").orEmpty().map { x -> val run = x.obj("run")?.str("run_init_utc")
            Json.obj("model" to s(x.str("label") ?: x.str("model")), "run_init_utc" to s(run), "initialisation_age_hours_at_snapshot" to n(Fmt.hours(Fmt.instant(run), ref)),
                "stale_at_source" to (x.obj("run")?.get("stale") ?: Json.Null)) }
        val coverage = c.severe?.arr("models").orEmpty().map { x -> val fc = x.obj("field_coverage") as? Json.Obj
            val missingFields = fc?.members.orEmpty().filter { (_, v) -> (v as? Json.Str)?.value == "unavailable" }.keys.sorted()
            val partial = fc?.members.orEmpty().filter { (_, v) -> (v as? Json.Str)?.value.let { it != null && it != "complete" && it != "unavailable" } }.keys.sorted()
            Json.obj("model" to s(x.str("label") ?: x.str("model")), "fields_requested" to Json.num((fc?.members?.size ?: 0).toLong()),
                "fields_unavailable" to strs(missingFields), "fields_partial" to strs(partial)) }
        val paramSummary = coverage.filter { it.arr("fields_unavailable").isNotEmpty() }.joinToString("; ") { "${it.str("model")}: no ${it.arr("fields_unavailable").joinToString(", ") { f -> (f as Json.Str).value }}" }
        return Json.obj("complete" to Json.Bool(complete), "required_feeds" to strs(req),
            "three_concepts" to Json.obj(
                "feeds_retrieved" to Json.Str(if (available) "every feed this profile needs is cached and readable" else "not every required feed is cached and readable"),
                "data_freshness_and_coverage" to Json.obj(
                    "rule" to Json.Str("Retrieval age (when the app fetched a feed), observation age (when the station measured), model initialisation age (when the model run started) and forecast validity are different. A recent retrieval does not make the observation or the model run recent."),
                    "observation_age_minutes" to n(obsAge),
                    "model_initialisation" to Json.arr(modelAges)),
                "scientific_parameter_completeness" to Json.obj(
                    "summary" to Json.Str(if (paramSummary.isEmpty()) (if (coverage.isEmpty()) "Not assessable: no model field coverage in this snapshot." else "Every requested model field was supplied.") else "Missing model fields — $paramSummary."),
                    "by_model" to Json.arr(coverage),
                    "rule" to Json.Str("Missing fields are reported as missing. Feed completeness says nothing about whether every atmospheric parameter is available or whether the meteorological uncertainty is resolved."))),
            "feeds_available" to Json.Bool(available), "missing_feeds" to strs(missing), "unreadable_feeds" to strs(unreadable),
            "fresh_feeds" to strs(fresh), "stale_or_saved_feeds" to strs(stale), "freshness_not_assessed_feeds" to strs(noRule),
            "evidence" to Json.Obj(LinkedHashMap(ev.associate { it.first to (Json.Bool(it.second) as Json) })),
            "summary" to Json.Str(summary),
            "status" to Json.Str(when { complete -> "complete"; !available -> "incomplete"; else -> "stale" }),
            "complete_means" to Json.Str(if (complete) "Complete for this profile: every required feed is cached, readable and not stale under an app rule. It does not mean that every atmospheric parameter is available or that the investigation resolves the meteorological uncertainty; see 'three_concepts' and 'evidence'."
                else "Not complete" + (if (!available) " (required feeds missing or unreadable)" else " (a required feed is stale)") +
                    ". 'Complete' would require every required feed to be cached, readable and not stale under an app rule. Sections that depend on a missing feed say so."))
    }

    // ------------------------------------------------------------------ official warnings (always first in the content)

    /** Issuer from the entry's own source address. Never assumed. */
    fun issuer(source: String?, url: String?): String {
        val t = "${source ?: ""} ${url ?: ""}".lowercase()
        return when {
            "bom.gov.au" in t -> "Bureau of Meteorology"
            "publiccontent-gis-psba-qld-gov-au" in t || "disaster.qld.gov.au" in t || "qld.gov.au" in t -> "Queensland Government disaster-warning feed"
            else -> "issuer not identified"
        }
    }

    /**
     * Currency at the snapshot reference time, separate from relevance. A stated expiry is compared with the reference time
     * (not the clock); final or cancellation notices are not current; no expiry means currency cannot be verified, which
     * never hides a relevant warning.
     */
    /** [checkedAt]: when the source evaluated its own active flag (the feed's checked_utc); contradictions are judged then, currency at [ref]. */
    fun currency(x: Json, ref: java.time.Instant, checkedAt: java.time.Instant? = null): Pair<String, String> {
        val validity = (x["validity"] as? Json.Str)?.value ?: ""
        val expRaw = x["expires"]
        val expText = (expRaw as? Json.Str)?.value?.takeIf { it.isNotBlank() }
        val exp = expText?.let { e -> runCatching { java.time.OffsetDateTime.parse(e).toInstant() }.getOrNull() ?: Fmt.instant(e) }
        val active = x["active"] as? Json.Bool
        val finalNotice = Regex("(?i)final|cancel").containsMatchIn(validity) || x.bool("ended_by_final_notice") == true
        val notLive = Regex("(?i)test|exercise").containsMatchIn(validity)
        // Inactive because a newer issue of the same product replaced it (Worker superseded_by): not a contradiction.
        val superseded = x["superseded_by"].let { it is Json.Str && it.value.isNotBlank() }
        val pastExpiry = exp != null && exp.isBefore(ref)
        // The source contradicts itself at the time it evaluated the entry: say so, and do not pick a side.
        val pastAtCheck = exp != null && checkedAt != null && exp.isBefore(checkedAt)
        val contradiction = when {
            active?.value == true && (finalNotice || validity == "past_stated_expiry") -> "the source marks it active but also $validity"
            active?.value == true && pastAtCheck -> "the source marked it active although its stated expiry $expText had already passed when the source checked it"
            active?.value == false && exp != null && checkedAt != null && !pastAtCheck && !finalNotice && !notLive && !superseded && validity !in setOf("past_stated_expiry", "superseded") ->
                "the source marked it inactive although its stated expiry $expText had not passed when the source checked it"
            else -> null
        }
        return when {
            contradiction != null -> "not verifiable" to "contradictory source status: $contradiction"
            expRaw != null && expRaw != Json.Null && !(expRaw is Json.Str && expRaw.value.isBlank()) && exp == null -> "not verifiable" to "the stated expiry is unreadable (${Fmt.line(expRaw.toString())?.take(40)})"
            notLive -> "not current" to "test or exercise message, not live (source validity: $validity)"
            finalNotice -> "not current" to "final or cancellation notice (source validity: ${validity.ifBlank { "ended by a later final notice" }})"
            superseded -> "not current" to "replaced by a newer issue of the same product (issued ${(x["superseded_by"] as Json.Str).value})"
            pastExpiry -> "not current" to "past its stated expiry $expText at the snapshot time"
            exp != null -> "current" to "within its stated expiry $expText at the snapshot time"
            else -> "not verifiable" to "no expiry in the feed, so currency cannot be verified" + (if (validity.isNotBlank()) " (source validity: $validity)" else "")
        }
    }

    /**
     * Canonical lifecycle of one entry (AR3). It is derived only from the currency and relevance above, which read the same
     * source fields the app uses (SevereText.activeLocal: final, cancel, test and past_stated_expiry are not active), so it is
     * a presentation of the existing states, not a competing classification. Expired, final, superseded and test entries are
     * never grouped with active ones; a final notice keeps its issuer and meaning and is never an all-clear.
     */
    enum class Lifecycle(val id: String, val label: String, val short: String) {
        ACTIVE_RELEVANT("active_relevant", "Active per the source, and matched or possibly relevant to this place", "active and relevant"),
        STATUS_UNRESOLVED("status_unresolved", "Source status contradictory or unreadable (not resolved either way)", "status unresolved"),
        COVERAGE_UNVERIFIED("coverage_unverified", "Active per the source; whether it covers this place cannot be established from the feed", "active, local coverage unverified"),
        ACTIVE_ELSEWHERE("active_elsewhere", "Active per the source, for an area the feed names elsewhere", "active elsewhere"),
        FINAL_OR_CANCELLED("final_or_cancelled", "Final notice or cancellation (ends the named warning; not an all-clear)", "final or cancellation notice(s)"),
        EXPIRED("expired", "Expired: past its stated expiry at the snapshot time", "expired"),
        SUPERSEDED("superseded", "Replaced by a newer issue of the same product", "superseded"),
        NOT_LIVE("not_live", "Test or exercise message, not live", "test or exercise"),
    }

    /**
     * True when the feed gives no area for an entry beyond its title, and the title names Queensland as a whole or no area at
     * all (e.g. "Heatwave Warning (QLD)", "Tropical Cyclone Advice"). A text search that finds no match then cannot show that
     * the warning does not cover the place, so its coverage is unverified rather than "elsewhere".
     */
    fun coverageNotEstablished(x: Json): Boolean {
        val geometry = listOf("polygons", "geocodes", "areas").any { k -> (x[k] as? Json.Arr)?.items?.isNotEmpty() == true }
        if (geometry) return false
        val title = (x["title"] as? Json.Str)?.value ?: return true
        val statewide = Regex("(?i)\\(\\s*qld\\s*\\)|\\bqueensland\\b|[–-]\\s*qld\\b|\\bqld\\s*$").containsMatchIn(title)
        val namesArea = Regex("(?i)\\bfor\\b|\\bLGA\\b|\\bnear\\b|\\bcoast\\b|\\bdistrict\\b").containsMatchIn(title.replace(Regex("(?i)\\bfor\\s+queensland\\b"), ""))
        return statewide || !namesArea
    }

    fun lifecycle(x: Json, relevance: String, currency: String, basis: String): Lifecycle = when {
        basis.startsWith("contradictory source status") || basis.startsWith("the stated expiry is unreadable") -> Lifecycle.STATUS_UNRESOLVED
        basis.startsWith("test or exercise") -> Lifecycle.NOT_LIVE
        basis.startsWith("final or cancellation") -> Lifecycle.FINAL_OR_CANCELLED
        basis.startsWith("replaced by a newer issue") -> Lifecycle.SUPERSEDED
        currency == "not current" -> Lifecycle.EXPIRED
        relevance == "matched to this place" || relevance == "possibly relevant (district or regional)" -> Lifecycle.ACTIVE_RELEVANT
        relevance == "relevance unknown" -> Lifecycle.COVERAGE_UNVERIFIED
        coverageNotEstablished(x) -> Lifecycle.COVERAGE_UNVERIFIED
        else -> Lifecycle.ACTIVE_ELSEWHERE
    }

    /** Fields of one warning entry that are missing or of the wrong type. */
    fun malformed(x: Json): List<String> = buildList {
        if ((x["title"] as? Json.Str)?.value.isNullOrBlank()) add("title missing")
        val iu = x["issued_utc"]; if (iu != null && iu != Json.Null && (iu !is Json.Str || Fmt.instant(iu.value) == null)) add("issued_utc unreadable")
        val a = x["active"]; if (a != null && a != Json.Null && a !is Json.Bool) add("active is not true/false")
        val r = x["relevance"]; if (r != null && r != Json.Null && r !is Json.Str) add("relevance is not text")
        for (k in listOf("source", "url", "validity", "status")) { val v = x[k]; if (v != null && v != Json.Null && v !is Json.Str) add("$k is not text") }
    }

    /** Retrieval status of each issuer's feed, from the Worker's sources_retrieved and errors (never inferred from entries alone). */
    fun issuerRetrieval(w: Json?): List<Json> {
        if (w == null) return emptyList()
        val retrieved = w.arr("sources_retrieved"); val errors = w.arr("errors")
        val reported = w["sources_retrieved"] != null || w["errors"] != null
        return listOf("Bureau of Meteorology", "Queensland Government disaster-warning feed").map { name ->
            val got = retrieved.filter { issuer(it.str("source"), null) == name }
            val bad = errors.filter { issuer(it.str("source"), null) == name }
            val state = when {
                !reported -> "not reported by the source"
                bad.isNotEmpty() && got.isEmpty() -> "failed"
                got.isNotEmpty() && bad.isNotEmpty() -> "retrieved with errors"
                got.isNotEmpty() -> "retrieved"
                else -> "not reported by the source"
            }
            Json.obj("issuer" to Json.Str(name), "state" to Json.Str(state),
                "entries" to (got.firstOrNull()?.get("entries") ?: Json.Null),
                "error" to s(bad.firstOrNull()?.str("error")?.let { Fmt.line(it)?.take(160) }))
        }
    }

    /**
     * Where the warning information in this snapshot comes from. Only [FEED_READ] (and [FEED_PARTIAL], with its gap stated)
     * can support "no warning matched"; every other state says plainly that it is not confirmation that no warnings exist.
     */
    enum class WarningSource(val id: String, val label: String) {
        FEED_READ("feed_read", "Official warning feed available and read"),
        FEED_PARTIAL("feed_partial", "Official warning feed read, but part of it failed"),
        FEED_NOT_READ("feed_not_read", "Official warning feed cached, but it reports that the official feeds could not be read"),
        FEED_UNREADABLE("feed_unreadable", "Official warning feed cached, but the cached copy could not be read"),
        OTHER_ENDPOINT("summary_from_severe_feed", "Official warning feed unavailable; warning summary obtained from the cached severe-weather response"),
        UNAVAILABLE("unavailable", "Official warning feed unavailable"),
    }

    const val ELEVATION_SOURCE = "Open-Meteo 90 m digital elevation model at the requested point (statistical downscaling target), not the model's own terrain"
    const val NOT_CONFIRMATION = "Unavailable warning information is not confirmation that no warnings exist."

    fun warningSource(c: InvestigationInput, warnings: Json?, warningsError: String?, severe: Json?): WarningSource {
        val ow = severe?.obj("official_warnings")
        val cached = c.feed(FeedKind.WARNINGS)?.payloadJson != null
        return when {
            cached && warningsError != null -> if (ow != null && ow.bool("feed_ok") != false) WarningSource.OTHER_ENDPOINT else WarningSource.FEED_UNREADABLE
            warnings != null && (warnings.bool("feed_ok") == false || warnings.str("status") in setOf("unavailable_not_all_clear", "feed_error", "unavailable") ||
                (warnings["sources_retrieved"] is Json.Arr && warnings.arr("sources_retrieved").isEmpty())) -> WarningSource.FEED_NOT_READ
            warnings != null && warnings["warnings"] != null && warnings["warnings"] !is Json.Arr -> WarningSource.FEED_UNREADABLE
            warnings != null && (warnings.str("status") == "partial_feed_failure" || warnings.bool("partial") == true || warnings.arr("errors").isNotEmpty() ||
                issuerRetrieval(warnings).any { it.str("state") in setOf("failed", "retrieved with errors") }) -> WarningSource.FEED_PARTIAL
            warnings != null -> WarningSource.FEED_READ
            ow != null && ow.bool("feed_ok") != false -> WarningSource.OTHER_ENDPOINT
            else -> WarningSource.UNAVAILABLE
        }
    }

    private fun warnings(c: Ctx): Json {
        val feed = c.input.feed(FeedKind.WARNINGS)
        val (wParsed, wErr) = c.parsed[FeedKind.WARNINGS] ?: (null to null)
        val w = wParsed
        val ow = c.severe?.obj("official_warnings")
        val src = warningSource(c.input, w, wErr, c.severe)
        val title = "Official warnings (Bureau of Meteorology and Queensland Government)"
        val pages = strs(listOf(ow?.str("official_page") ?: "https://www.bom.gov.au/qld/warnings/", "https://www.disaster.qld.gov.au/current-warnings"))
        val ref = c.input.referenceTime
        val fromFeed = src == WarningSource.FEED_READ || src == WarningSource.FEED_PARTIAL
        val items = when {
            fromFeed -> (w?.get("warnings") as? Json.Arr)?.items.orEmpty().filter { it is Json.Obj }
            src == WarningSource.OTHER_ENDPOINT -> ow?.arr("local_warnings").orEmpty() + ow?.arr("possible_regional_warnings").orEmpty()
            else -> emptyList()
        }
        data class W(val x: Json, val relevance: String, val currency: String, val basis: String, val issuer: String, val life: Lifecycle)
        val all = items.map { x ->
            val rv = (x["relevance"] as? Json.Str)?.value
            val rel = when (rv) { in LOCAL_RELEVANCE -> "matched to this place"; in POSSIBLE_RELEVANCE -> "possibly relevant (district or regional)"
                in NOT_MATCHED_RELEVANCE -> "not matched"; else -> "relevance unknown" }
            val (cur, basis) = currency(x, ref, Fmt.instant((if (fromFeed) w else ow)?.str("checked_utc")))
            W(x, rel, cur, basis, issuer(x.str("source"), x.str("url")), lifecycle(x, rel, cur, basis))
        }
        fun title(v: W) = Fmt.line((v.x["title"] as? Json.Str)?.value)?.takeIf { it.isNotBlank() } ?: "(untitled entry)"
        fun lifeNote(v: W): String? = when (v.life) {
            Lifecycle.FINAL_OR_CANCELLED -> "A final or cancellation notice from ${v.issuer}. It ends the warning it names" +
                (if (v.relevance == "matched to this place" || v.relevance == "possibly relevant (district or regional)") " for this place" else "") +
                "; it is not an all-clear for other hazards, other areas or later warnings."
            Lifecycle.COVERAGE_UNVERIFIED -> if (v.relevance == "relevance unknown") "The source gives no usable relevance for this place." else
                "The feed gives only a title naming Queensland as a whole or no area, so a text search cannot show whether it covers this place. Check the official warning text."
            Lifecycle.EXPIRED -> "Past its stated expiry at the snapshot time; listed for completeness, not as a current warning."
            else -> null
        }
        fun item(v: W) = Json.obj("title" to s(title(v)), "issuer" to Json.Str(v.issuer),
            "lifecycle" to Json.Str(v.life.id), "lifecycle_label" to Json.Str(v.life.label), "lifecycle_note" to s(lifeNote(v)),
            "malformed_fields" to strs(malformed(v.x)),
            "relevance" to Json.Str(v.relevance), "source_relevance" to s(v.x.str("relevance")), "relevance_basis" to s(Fmt.line(v.x.str("relevance_basis"))),
            "currency" to Json.Str(v.currency), "currency_basis" to Json.Str(v.basis),
            "issued_utc" to s(v.x.str("issued_utc")), "issued_as_published" to s(v.x.str("issued")), "expires" to s(v.x.str("expires")),
            "source_active" to (v.x["active"] as? Json.Bool ?: Json.Null), "source_validity" to s(v.x.str("validity")),
            "source_status" to s(v.x.str("status")), "url" to s(v.x.str("url")), "feed" to s(v.x.str("source")),
            "product_id" to s(if (v.issuer == BomSources.PROVIDER) BomSources.productFromUrl(v.x.str("url")) ?: "not stated by the source" else null))
        val curOrder = mapOf("current" to 0, "not verifiable" to 1, "not current" to 2)
        val relOrder = mapOf("matched to this place" to 0, "relevance unknown" to 1, "possibly relevant (district or regional)" to 2)
        val relevant = all.filter { it.relevance != "not matched" }.sortedWith(compareBy<W>({ curOrder[it.currency] }, { relOrder[it.relevance] ?: 3 }, { -(Fmt.instant(it.x.str("issued_utc"))?.epochSecond ?: 0) }))
        val other = all.filter { it.relevance == "not matched" && it.currency != "not current" }.sortedByDescending { it.x.str("issued_utc") ?: "" }
        val notCurrent = all.filter { it.relevance == "not matched" && it.currency == "not current" }.sortedByDescending { it.x.str("issued_utc") ?: "" }
        val issuers = all.groupingBy { it.issuer }.eachCount().toSortedMap()
        val place = c.input.place.label
        val age = Fmt.minutes(feed?.retrievedAt, ref)
        val stale = feed?.payloadJson != null && (feed.savedCopy || (feed.staleAfterMinutes != null && age != null && age > feed.staleAfterMinutes))
        val failedSources = w?.arr("errors")?.size ?: 0
        val retrieval = if (fromFeed || src == WarningSource.FEED_NOT_READ) issuerRetrieval(w) else emptyList()
        val failedIssuers = retrieval.filter { it.str("state") in setOf("failed", "retrieved with errors") }.mapNotNull { it.str("issuer") }
        val malformedCount = all.count { malformed(it.x).isNotEmpty() }
        val contradictory = all.count { it.basis.startsWith("contradictory source status") }
        val unknownRel = all.count { it.relevance == "relevance unknown" }
        val retrievedAt = feed?.retrievedAt?.let { Fmt.aest(it) }
        val ageNote = if (fromFeed) " Warning information as retrieved ${retrievedAt ?: "at an unstated time"} (${age ?: "?"} minutes before the snapshot); warnings issued since then are not included." else ""
        val liveRelevant = relevant.count { it.currency != "not current" }
        val groups = Lifecycle.entries.associateWith { l -> all.filter { it.life == l } }
        val lifeCounts = groups.filterValues { it.isNotEmpty() }.entries.joinToString("; ") { (l, ws) -> "${ws.size} ${l.short}" }
        // Currency can be verified independently only for entries from the feed itself that state an expiry.
        val currencyVerifiable = fromFeed && all.isNotEmpty() && all.all { it.currency != "not verifiable" }
        val currencyNote = when {
            !fromFeed && src == WarningSource.OTHER_ENDPOINT -> "Warning currency is not independently verifiable: the summary lists only warnings the Worker treated as active, and the warning feed itself is not in this snapshot."
            !fromFeed -> "Warning currency cannot be assessed: no warning information is available."
            all.isEmpty() -> "No entries to assess."
            currencyVerifiable -> "Every entry states an expiry, so currency was checked at the snapshot time."
            else -> "Warning currency is not independently verifiable for entries without a stated expiry (BOM RSS entries have none); they are listed, not hidden."
        }
        val summary = when (src) {
            WarningSource.FEED_READ, WarningSource.FEED_PARTIAL -> {
                val gap = if (src == WarningSource.FEED_PARTIAL) " Part of the feed failed" + (if (failedIssuers.isNotEmpty()) " (${failedIssuers.joinToString(" and ")})" else " ($failedSources source error(s))") +
                    ", so a warning from it may be missing." else ""
                val staleNote = if (stale) " STALE: this is a saved or stale copy." else ""
                val quality = listOfNotNull(if (malformedCount > 0) "$malformedCount entry(ies) with malformed fields" else null,
                    if (contradictory > 0) "$contradictory with contradictory source status" else null,
                    if (unknownRel > 0) "$unknownRel with unknown relevance to this place (listed as relevant)" else null)
                (if (liveRelevant > 0) "$liveRelevant warning(s) matched, possibly relevant or of unknown relevance to $place (current or with unverifiable expiry)."
                else "No matching warning was found for $place among the entries retrieved (this is not confirmation that no warning exists).") +
                    (if (all.isNotEmpty()) " Entries by lifecycle: $lifeCounts." else "") + gap + staleNote + ageNote +
                    (if (quality.isNotEmpty()) " Source data quality: ${quality.joinToString("; ")}." else "") +
                    (if (src == WarningSource.FEED_PARTIAL || stale) " $NOT_CONFIRMATION" else "")
            }
            WarningSource.OTHER_ENDPOINT -> {
                val n = ow?.arr("local_warnings")?.size ?: 0; val m = ow?.arr("possible_regional_warnings")?.size ?: 0
                "The official warning feed is not in this snapshot. A warning summary was obtained from the cached severe-weather response (checked ${ow?.str("checked_utc") ?: "time not stated"}): " +
                    "$n matched and $m possibly regional warning(s); its text as supplied: \"${Fmt.line(ow?.str("text"))?.trimEnd('.') ?: "none"}.\" " +
                    "It is a summary, not the feed: it omits inactive and unmatched warnings, and it does not show every issuer. $NOT_CONFIRMATION"
            }
            WarningSource.FEED_NOT_READ -> "The cached warning response reports that the official warning feeds could not be read. No warning information is available. $NOT_CONFIRMATION Check the official pages."
            WarningSource.FEED_UNREADABLE -> "The cached warning response could not be read${Fmt.line(wErr)?.let { " ($it)" } ?: ""}. No warning information is available. $NOT_CONFIRMATION Check the official pages."
            WarningSource.UNAVAILABLE -> "No warning information is in this snapshot (the warning feed is not cached and no other cached response carries a warning summary). $NOT_CONFIRMATION Check the official pages."
        }
        val full = c.profile != Profile.STANDARD
        return Json.obj("title" to Json.Str(title),
            "source" to Json.obj("state" to Json.Str(src.id), "label" to Json.Str(src.label),
                "warning_feed_read" to Json.Bool(fromFeed), "summary_from_other_endpoint" to Json.Bool(src == WarningSource.OTHER_ENDPOINT),
                "other_endpoint" to if (src == WarningSource.OTHER_ENDPOINT) Json.Str("severe.official_warnings") else Json.Null,
                "failed_source_count" to if (fromFeed) Json.num(failedSources.toLong()) else Json.Null,
                "stale_or_saved_copy" to Json.Bool(stale), "retrieved_minutes_before_snapshot" to n(age),
                "currency_independently_verifiable" to Json.Bool(currencyVerifiable), "currency_note" to Json.Str(currencyNote),
                "issuer_retrieval" to Json.arr(retrieval),
                "no_match_in_retrieved_entries" to if (fromFeed) Json.Bool(liveRelevant == 0) else Json.Null,
                "confirms_no_warnings_exist" to Json.Bool(false),
                "malformed_entry_count" to Json.num(malformedCount.toLong()), "contradictory_status_count" to Json.num(contradictory.toLong()),
                "unknown_relevance_count" to Json.num(unknownRel.toLong())),
            "status" to s(w?.str("status") ?: ow?.str("status")),
            "feed_ok" to ((w ?: ow)?.get("feed_ok") as? Json.Bool ?: Json.Null), "checked_utc" to s(w?.str("checked_utc") ?: ow?.str("checked_utc")),
            "evaluated_at" to Json.Str(ref.toString()),
            "summary" to Json.Str(summary),
            "issuers" to Json.Obj(LinkedHashMap(issuers.mapValues { Json.num(it.value.toLong()) as Json })),
            "lifecycle_groups" to if (!fromFeed && src != WarningSource.OTHER_ENDPOINT) Json.Null else Json.Obj(LinkedHashMap(groups.entries.associate { (l, ws) ->
                l.id to (Json.obj("label" to Json.Str(l.label), "count" to Json.num(ws.size.toLong()),
                    "entries" to Json.arr(ws.map { v -> Json.obj("title" to Json.Str(title(v)), "issuer" to Json.Str(v.issuer), "relevance" to Json.Str(v.relevance),
                        "issued_utc" to s(v.x.str("issued_utc")), "note" to s(lifeNote(v))) })) as Json) })),
            "lifecycle_rule" to Json.Str("Each entry has one lifecycle state, derived from its source validity, stated expiry, relevance and area information " +
                "(the same fields the app uses). Active means active per the source; BOM entries state no expiry, so their currency is not independently verifiable. " +
                "Expired, final, superseded and test entries are never counted as current warnings. Source availability is reported separately in 'source'."),
            "relevant" to Json.arr(relevant.map(::item)),
            "other_current_or_unverifiable_count" to if (fromFeed) Json.num(other.size.toLong()) else Json.Null,
            "other_current_or_unverifiable" to if (full && fromFeed) Json.arr(other.map(::item)) else Json.Null,
            "not_current_count" to if (fromFeed) Json.num(notCurrent.size.toLong()) else Json.Null,
            "not_current" to if (full && fromFeed) Json.arr(notCurrent.map(::item)) else Json.Null,
            "official_pages" to pages,
            "note" to Json.Str("Warnings are reproduced as issued, each with its own issuer, relevance and currency. Relevance and currency are separate: " +
                "a relevant warning whose expiry cannot be verified stays listed with the relevant ones. Currency is judged at the snapshot reference time. " +
                "Official warnings are separate from the app's own classes. 'no_match_in_retrieved_entries' (true, false, or null when the feed was not read) describes only the entries retrieved; " +
                "'confirms_no_warnings_exist' is always false: an export can never confirm that no warning exists. Entries of unknown relevance are listed with the relevant ones."))
    }

    // ------------------------------------------------------------------ observations

    /**
     * The 9 am-to-9 am period a rain-since-9-am reading belongs to (AEST). A reading at or before 9:00 still belongs to the
     * period that began at 9 am the previous day: BOM's total resets after the 9 am reading.
     */
    fun rainPeriod(observedUtc: String?): String? {
        val t = Fmt.instant(observedUtc) ?: return null
        val local = t.atOffset(java.time.ZoneOffset.ofHours(10))
        val mins = local.hour * 60 + local.minute + (if (local.second > 0) 1 else 0)
        val start = if (mins <= 540) local.toLocalDate().minusDays(1) else local.toLocalDate()
        return "since 9 am AEST on $start (" + (if (mins <= 540) "9 am yesterday" else "9 am today") + " at the reading time); a running total, not an hourly rate"
    }

    /**
     * The Worker's field-level rain fallback (field_fallbacks.rain_since_9am_mm): another station's measured rain when the
     * place station reports none. Kept beside the place station's own (missing) value, with that station's identity,
     * time, age and reason; never written into the place station's reading and never presented as measured at the place.
     */
    private fun rainAlternative(o: Json?): Json {
        val f = o?.obj("field_fallbacks")?.obj("rain_since_9am_mm") ?: return Json.Null
        return Json.obj("status" to s(f.str("status")), "value_mm" to copyScalar(f, "value_mm"), "period_label" to s(f.str("period_label")),
            "period_start_aest" to s(f.str("period_start_aest")), "station" to s(f.str("station_label")), "station_id" to s(f.str("station")),
            "wmo" to s(f.str("wmo")), "observed_utc" to s(f.str("observed_utc")), "age_minutes" to copyScalar(f, "observation_age_minutes"),
            "source" to s(f.str("source")), "reason" to s(f.str("reason")), "note" to s(Fmt.line(f.str("note"))),
            "alternatives_checked" to Json.num(f.arr("tried").size.toLong()),
            "rule" to Json.Str("Measured at another station because the place station reported no rain since 9 am. It is not a measurement at the place " +
                "or at the place station, is never combined with another station's total and is not a forecast."))
    }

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
            "setting" to s(o.str("station_setting") ?: "not stated by the source"),
            "pressure_tendency_3h" to (o.obj("pressure_tendency_3h") ?: Json.Null),
            "rain_note" to s(Fmt.line(o.str("rain_note")) ?: "rain_since_9am_mm is a running total since 9 am local time, not an hourly rate"),
            "rain_period" to s(rainPeriod(observed)),
            "rain_alternative" to rainAlternative(o),
            "caveat" to s(Fmt.line(o.str("caveat"))))
        // Other geographically relevant stations the observation feed supplies (Worker nearby_stations), each as measured.
        val centre = EvidenceReader.centre(c.severe)
        val nearby = o?.arr("nearby_stations").orEmpty().map { x ->
            val l = x.obj("latest"); val loc = x.obj("station_location")
            val km = run { val a = loc?.num("latitude")?.value; val b = loc?.num("longitude")?.value; val p = centre?.num("latitude")?.value; val q = centre?.num("longitude")?.value
                if (a != null && b != null && p != null && q != null) Fmt.distanceKm(p, q, a, b) else null }
            val t = l?.str("time_utc") ?: x.str("observed_utc")
            val nAge = Fmt.minutes(Fmt.instant(t), c.input.referenceTime)
            val same = observed != null && t != null && Fmt.minutes(Fmt.instant(t), Fmt.instant(observed))?.let { Math.abs(it) <= 30 } == true
            Json.obj("station" to s(x.str("station_label")), "station_id" to s(x.str("station")), "setting" to s(x.str("station_setting") ?: "not stated by the source"),
                "status" to s(x.str("status")), "distance_from_place_km" to n(km), "observed_utc" to s(t), "observed_aest" to s(Fmt.aest(Fmt.instant(t))), "age_minutes" to n(nAge),
                "contemporaneous_with_place_station" to Json.Bool(same),
                "temperature_c" to copyScalar(l, "temperature_c"), "dew_point_c" to copyScalar(l, "dew_point_c"),
                "relative_humidity_percent" to copyScalar(l, "relative_humidity_percent"), "wind_direction" to copyScalar(l, "wind_direction"),
                "wind_kmh" to copyScalar(l, "wind_kmh"), "gust_kmh" to copyScalar(l, "gust_kmh"), "rain_since_9am_mm" to copyScalar(l, "rain_since_9am_mm"),
                "role" to s(x.str("role")))
        }
        val runs = c.severe?.arr("models").orEmpty().associate { (it.str("model") ?: "") to it.obj("run")?.str("run_init_utc") }
        val regional = if (c.profile == Profile.STANDARD) Json.Null else Json.arr(c.severe?.obj("observations")?.arr("stations").orEmpty().map { x ->
            val wind = x.str("wind")
            val wm = wind?.let { Regex("^(CALM|[NESW]{1,3}) ([0-9]+(?:\\.[0-9]+)?) km/h$").find(it.trim()) }
            Json.obj("station" to s(x.str("label")), "status" to s(x.str("status")), "observed_utc" to s(x.str("observed_utc")),
                "age_minutes_at_source" to copyScalar(x, "age_minutes"), "temperature_c" to copyScalar(x, "temperature_c"),
                "dew_point_c" to copyScalar(x, "dew_point_c"),
                "wind_direction" to s(wm?.groupValues?.get(1)), "wind_kmh" to (wm?.groupValues?.get(2)?.let { Json.num(java.math.BigDecimal(it)) } ?: Json.Null),
                "wind_as_supplied" to s(wind), "gust_kmh" to copyScalar(x, "gust_kmh"),
                "max_recent_gust_kmh" to copyScalar(x, "max_recent_gust_kmh"), "rain_since_9am_mm" to copyScalar(x, "rain_since_9am_mm"),
                "model_comparison" to Json.obj(
                    "point" to s(x.str("compared_with")),
                    "valid_time" to Json.Str("not supplied by the source"),
                    "station_to_point_distance_km" to Json.Str("not supplied by the source"),
                    "method" to Json.Str("The Worker compares the reading with each model's value for the current hour at its check time, at the sampled point nearest the station (Worker method, severe.js)."),
                    "models" to Json.arr(x.arr("model_comparison").map { mc -> Json.obj("model" to s(mc.str("model")),
                        "model_run_init_utc" to s(runs[mc.str("model") ?: ""]),
                        "model_run_source" to Json.Str("the same feed's models[] entry for this model"),
                        "model_temp_c" to copyScalar(mc, "model_temp_c"), "model_dew_point_c" to copyScalar(mc, "model_dew_point_c"),
                        "dew_point_obs_minus_model_c" to copyScalar(mc, "dew_point_obs_minus_model_c")) })))
        })
        return Json.obj("role" to Json.Str("Current conditions. Not conditions at a forecast valid time unless the timing rule below allows a comparison."),
            "place_station" to station,
            "timing_rule" to Json.Str("Compared with model values only within ${EvidenceReader.OBS_MATCH_HOURS} h of a local model valid time and with a station within ${EvidenceReader.OBS_MAX_KM} km."),
            "timing" to Json.obj("comparable" to Json.Bool(timing.comparable), "text" to Json.Str(timing.text)),
            "nearby_stations" to Json.arr(nearby),
            "nearby_note" to Json.Str(if (nearby.isEmpty()) "The observation feed supplies no other nearby station for this place." else
                "Other stations relevant to this place, each as measured, with its setting (coastal, hinterland or inland) and distance. Readings are never averaged or adjusted toward each other; the place station stays the one the app selected under its station rules."),
            "regional_stations" to regional,
            "regional_note" to if (c.profile == Profile.STANDARD) Json.Null else s("Station readings and the Worker's observation-to-model comparison. The comparison's valid time and station-to-point distance are not supplied by the source and are marked so."))
    }

    // ------------------------------------------------------------------ app assessment (Worker classes, verbatim)

    private fun assessment(c: Ctx): Json {
        val sv = c.severe ?: return Json.obj("source" to Json.Str("SEQ Weather app (not cached)"), "available" to Json.Bool(false))
        val simple = sv.obj("simple")
        val missingModels = sv.arr("models").filter { it.str("status") != null && it.str("status") != "ok" }.mapNotNull { it.str("label") ?: it.str("model") }
        val modelRows = sv.arr("models")
        val requested = modelRows.mapNotNull { it.str("model") }
        val responding = modelRows.filter { it.str("status") == null || it.str("status") == "ok" }.mapNotNull { it.str("model") }
        fun covered(field: String) = modelRows.filter { (it.obj("field_coverage")?.str(field) ?: "unavailable") != "unavailable" }.mapNotNull { it.str("model") }
        val hazards = (sv.obj("assessments") as? Json.Obj)?.members?.map { (id, a) ->
            val byModel = (a.obj("by_model") as? Json.Obj)?.members.orEmpty().mapValues { (_, v) -> (v as? Json.Str)?.value }
            val combined = a.str("label")
            val level = a.num("level")?.value?.toInt()
            val dist = byModel.entries.filter { it.value != null }.groupBy({ it.value!! }, { it.key }).toSortedMap()
            val insufficient = byModel.filter { it.value == null || it.value == "Insufficient information" }.keys.sorted()
            val classified = byModel.filter { it.value != null && it.value != "Insufficient information" }
            val exact = classified.filter { it.value == combined }.keys.sorted()
            val support = a.num("models_agreeing")?.value?.toInt()
            // Hazard-specific ingredient availability, from each model's own field coverage (never inferred from classes).
            val ingredient: Pair<String, List<String>>? = when (id) {
                "rain" -> "precipitable water (total_column_integrated_water_vapour)" to covered("total_column_integrated_water_vapour")
                else -> null
            }
            val supportNote = when {
                support == null -> "not supplied"
                level == 0 -> "At the lowest class every model with a classification at the point reaches it, so this count equals the number of models classified there: it is not evidence of agreement on any hazard."
                else -> "$support model(s) reach at least '${combined ?: "?"}' at a sampled point where the combined class occurs. Higher classes count as support; this is not exact class agreement."
            }
            Json.obj("id" to Json.Str(id), "name" to s(a.str("name")), "level" to (a["level"] ?: Json.Null), "label" to s(combined),
                "selected_place" to s(a.str("selected_place")),
                "models_requested" to Json.num(requested.size.toLong()), "models_responding" to Json.num(responding.size.toLong()),
                "models_classified" to Json.num(classified.size.toLong()), "models_with_insufficient_information" to strs(insufficient),
                "exact_class_agreement" to Json.obj("count" to Json.num(exact.size.toLong()), "of_classified" to Json.num(classified.size.toLong()), "models" to strs(exact),
                    "definition" to Json.Str("models whose by_model class equals the combined class '${combined ?: "?"}'. by_model is each model's highest class over the sampled area and window, so equal labels are not proof of the same point or hour.")),
                "worker_support_count" to Json.obj("value" to (a["models_agreeing"] ?: Json.Null), "field" to Json.Str("models_agreeing"),
                    "definition" to Json.Str("Models whose own class reaches AT LEAST the combined class at a sampled point where the combined class occurs. " +
                        "Any sampled point (regional), not necessarily the place; not exact class agreement; not proof of the same hour."),
                    "reading" to Json.Str(supportNote),
                    "worker_basis_text" to s(Fmt.line(a.str("basis")))),
                "hazard_ingredient" to if (ingredient == null) Json.Null else Json.obj("ingredient" to Json.Str(ingredient.first),
                    "models_providing" to strs(ingredient.second.sorted()), "models_not_providing" to strs((requested - ingredient.second.toSet()).sorted()),
                    "note" to Json.Str("From each model's field coverage. A model that does not supply the ingredient is neither agreement nor disagreement.")),
                "missing_data_rule" to Json.Str("Models with insufficient information are counted in neither agreement nor disagreement."),
                "regional_class_distribution" to Json.Obj(LinkedHashMap(dist.mapValues { strs(it.value.sorted()) as Json })),
                "regional_class_scope" to Json.Str("by_model: each model's highest class across the sampled area and window (regional maximum), not a local or time-aligned class"),
                "exact_label_matches" to Json.Str("${exact.size} of ${classified.size} classified models show exactly the combined class '${combined ?: "?"}'" +
                    (if (insufficient.isNotEmpty()) "; ${insufficient.size} with insufficient information (not counted)" else "")),
                "insufficient_information" to strs(insufficient),
                "local_common_hour_agreement" to Json.Str("not assessed: the Worker gives no per-model class at the local common hour"),
                "time_aligned_agreement" to Json.Str("not available from the payload"),
                "by_model" to Json.Obj(LinkedHashMap(byModel.mapValues { (_, v) -> s(v) })))
        }.orEmpty()
        val conf = sv.obj("confidence")
        return Json.obj("source" to Json.Str("SEQ Weather app (experimental, internally generated; not an official warning)"), "available" to Json.Bool(true),
            "assessments_present" to Json.Bool(hazards.isNotEmpty()),
            "absent_note" to if (hazards.isEmpty()) Json.Str("The cached severe response contains no app assessment ('assessments' is absent), so no app classes, support counts or confidence label can be shown. This says nothing about the weather.") else Json.Null,
            "status" to s(sv.str("status")), "method_version" to s(sv.str("version")), "checked_utc" to s(sv.str("checked_utc")),
            "window_aest" to (sv.obj("window_aest") ?: Json.Null), "phase" to s(sv.str("phase")),
            "what_could_happen" to s(Fmt.line(simple?.str("what_could_happen"))), "main_hazards" to s(Fmt.line(simple?.str("main_hazards"))),
            "period_that_matters" to s(simple?.str("period_that_matters")), "where" to s(Fmt.line(simple?.str("where"))),
            "hazards" to Json.arr(hazards),
            "interpretation_rule" to Json.Str(INGREDIENTS_NOT_PREDICTION),
            "missing_models" to strs(missingModels),
            "app_confidence" to Json.obj("label" to s(conf?.str("label")), "reasons" to strs(conf?.arr("reasons").orEmpty().mapNotNull { (it as? Json.Str)?.value }),
                "note" to s(Fmt.line(conf?.str("note")))),
            "level_scale" to strs(sv.arr("level_scale").mapNotNull { (it as? Json.Str)?.value }),
            "disclaimer" to s(Fmt.line(sv.str("disclaimer"))),
            "note" to Json.Str("Classes, support counts and the confidence label are supplied by the app's Worker exactly as shown in the app; their scope is stated beside them. " +
                "Matching regional maximum classes are not exact spatial and temporal model agreement. They are not probabilities and are not calibrated."))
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
        val vec = v.value as? Json.Obj
        val speed = vec?.num("speed_kmh")?.value; val dir = vec?.num("from_deg")?.value
        // Vector parts and the freezing-level source note appear only on the values they apply to (no repeated nulls).
        val extra = buildList<Pair<String, Json>> {
            if (vec != null) { add("speed_kmh" to n(speed)); add("from_deg" to n(dir)); add("from_compass" to s(dir?.let { Fmt.compass(it) })); add("display" to s(Fmt.windText(speed, dir))) }
            if (v.param.key == "freezing_level_agl" && v.available) add("source_value" to Json.Str("derived: the provider's freezing level is above mean sea level; " +
                "this value = provider height − elevation of the point (90 m DEM). The provider value itself is not in this record."))
        }
        return Json.obj(*(listOf("parameter" to Json.Str(v.param.key), "name" to Json.Str(v.param.name), "value" to v.value, "unit" to s(v.unit)) + extra + listOf(
            "status" to Json.Str(v.status), "source_type" to s(v.sourceType),
            "status_note" to if (v.status == "derived") Json.Str("derived from a provider value (the source labels it '${v.sourceType}'; its method describes an adjustment)") else Json.Null, "layer" to Json.Str(v.param.layer),
            "layer_depth_km" to s(depth), "height_reference" to s(v.param.heightReference), "method" to s(Fmt.line(v.method)),
            "converted" to if (knots != null) Json.obj("value" to Json.num(knots), "unit" to Json.Str("kt"), "rule" to Json.Str("km/h ÷ 1.852, one decimal")) else Json.Null,
            "retrieved_utc" to s(retrieved),
            "provenance_missing" to strs(missing))).toTypedArray())
    }

    private fun modelEvidence(c: Ctx, compact: Boolean): Json {
        val retrieved = c.input.feed(FeedKind.SEVERE)?.retrievedAt?.toString()
        val severeAge = Fmt.minutes(c.input.feed(FeedKind.SEVERE)?.retrievedAt, c.input.referenceTime)
        val local = c.models.filter { it.role == Role.LOCAL }
        val picks = c.models.filter { it.role == Role.PICK_AT_PLACE }
        val atPlace = c.models.any { it.role.atPlace }
        val list = if (!compact) c.models else when { local.isNotEmpty() -> local; picks.isNotEmpty() -> picks; else -> c.models.take(2) }
        val heading = when {
            !compact -> "Model evidence by category"
            local.isNotEmpty() -> "Local common-hour model evidence"
            picks.isNotEmpty() -> "Most-supportive model picks at ${c.input.place.label}"
            else -> "Nearest regional most-supportive picks"
        }
        val le = c.severe?.obj("local_evidence")
        return Json.obj("source" to Json.Str("Numerical weather prediction models via the app's severe feed"),
            "heading" to Json.Str(heading),
            "categories" to Json.obj(
                "local_common_hour" to Json.Str(if (le != null) "present: every model at the place itself at one common valid hour (Worker selection: ${Fmt.line(le.str("selection")) ?: "not stated"})"
                    else if (SeriesReader.read(c.severe) != null) "not in this feed (Worker local_evidence is not deployed); the nearest-grid-point hourly series ('local_series') gives every model at common valid times instead"
                    else "not in this feed (Worker local_evidence is not deployed); no time-aligned local comparison is available"),
                "pick_at_place" to Json.Str("a model's own most supportive hour and point, when that point is the place itself: a selectively sampled maximum, not representative simultaneous local conditions"),
                "regional_pick" to Json.Str("a model's own most supportive hour and point elsewhere in the sampled area; describes that place, never local agreement")),
            "regional_only" to Json.Bool(!atPlace && c.models.isNotEmpty()),
            "alignment" to Json.obj("comparable" to Json.Bool(c.align.comparable), "basis" to Json.Str(c.align.basis), "text" to Json.Str(c.align.text),
                "valid_times_aest" to strs(c.align.validTimes)),
            "retrieved_utc" to s(retrieved), "age_minutes" to n(severeAge),
            "shown" to if (compact && !atPlace && c.models.isNotEmpty()) s("No local severe-assessment profile was selected at the place: the two nearest regional picks are shown, labelled regional. Other local guidance is listed in 'evidence_inventory'.") else Json.Null,
            "records" to Json.arr(list.map { m ->
                val vals = if (compact) m.values.filter { it.param.key in COMPACT_KEYS } else m.values
                Json.obj("ref" to Json.Str(m.ref), "model" to Json.Str(m.model), "label" to Json.Str(m.label), "source_kind" to s(m.sourceKind),
                    "role" to Json.Str(m.role.id), "category" to Json.Str(m.role.label), "point" to s(m.point), "distance_from_place_km" to n(m.distanceKm),
                    "grid_cell_centre_rounded" to if (curated(c.input.place)) ll(m.gridLatLon) else Json.Null,
                    "elevation_m" to (m.elevationM ?: Json.Null), "elevation_source" to Json.Str(ELEVATION_SOURCE), "run_init_utc" to s(m.runInitUtc), "run_init_aest" to s(Fmt.aest(Fmt.instant(m.runInitUtc))),
                    "valid_time_aest" to s(m.validLocal), "lead_hours" to n(m.leadHours), "selection" to Json.Str(m.source),
                    "comparison_key" to Json.Str("${m.model} | run ${m.runInitUtc ?: "?"} | valid ${m.validLocal ?: "?"} | ${m.point ?: "?"}"),
                    "note" to s(m.note), "provenance_missing" to strs(m.provenanceMissing),
                    "values" to Json.arr(vals.map { valueJson(it, retrieved) }))
            }),
            "continuity" to Json.Str(CONTINUITY),
            "definitions" to Json.Str("Distances are from the place centre in the Worker's geography to each model grid point (great-circle, one decimal). " +
                "Elevations are Open-Meteo's 90 m digital elevation model at the requested point (its statistical downscaling target), not the model's own terrain. Lead time = valid time − model initialisation, in hours. " +
                "Heights are marked above ground level (AGL) or above mean sea level (ASL). " +
                "Deep-layer shear (0–6 km) and 10 m–850 hPa bulk vector shear are different quantities; 10 m–850 hPa shear is never 0–1 km shear."))
    }

    /** Parameters shown hour by hour in the readable formats; every parameter at every hour is in the JSON export. */
    val SERIES_SHOWN = listOf("cape", "cin", "bulk_shear_0_6km", "precipitable_water", "dew_point", "freezing_level_agl", "lapse_rate_700_500")

    /**
     * Cloud cover and pressure at the place's grid point from the At a Glance request (AR3 decisions): investigation evidence
     * only, never read by a class, rule or threshold. Layered cloud and pressure appear only when the Worker requested them.
     */
    private fun surfaceCloudPressure(c: Ctx): Json {
        val g = c.json(FeedKind.GLANCE)
        val sv = SurfaceReader.read(g) ?: return Json.obj("available" to Json.Bool(false),
            "note" to Json.Str(if (g == null) "The At a Glance feed is not cached." else "The cached At a Glance response has no investigation_surface block (Worker change not deployed)."))
        val ig = g!!.obj("investigation_surface")!!
        val obsT = c.json(FeedKind.OBSERVATIONS)?.obj("pressure_tendency_3h")
        return Json.obj("available" to Json.Bool(true), "schema" to s(sv.schema), "source" to s(ig.str("source")),
            "layered_cloud_and_pressure_requested" to (ig["requested_extras"] ?: Json.Null),
            "valid_utc" to strs(sv.validUtc), "valid_aest" to strs(ig.arr("valid_aest").mapNotNull { (it as? Json.Str)?.value }),
            "resolution_legend" to s(ig.str("resolution_legend")),
            "dictionary" to Json.Obj(LinkedHashMap(sv.dictionary.mapValues { (k, d) -> Json.obj("unit" to s(d.unit), "type" to s(d.type), "definition" to s(d.method)) as Json })),
            "models" to Json.arr(ig.arr("models").map { m -> Json.obj("model" to s(m.str("model")), "label" to s(m.str("label")), "source_kind" to s(m.str("source_kind")),
                "ensemble_model" to (m["ensemble_model"] ?: Json.Null), "fetched_utc" to s(m.str("fetched_utc")), "resolution" to s(m.str("resolution")),
                "unavailable" to (m["unavailable"] ?: Json.arr(emptyList())), "values" to (m["values"] ?: Json.Null)) }),
            "evolution" to Json.obj("note" to Json.Str(SeriesTrend.NOTE), "items" to Json.arr(SeriesTrend.describe(sv, SurfaceReader.KEYS))),
            "station_pressure_tendency_3h" to (obsT ?: Json.Null),
            "comparability" to Json.Str("A different source from the severe feed's local series (the At a Glance request at the place's grid point). Model pressure tendency " +
                "uses one model's own values three hours apart; the station tendency uses one station's own readings. The two are never combined."),
            "note" to s(ig.str("note")))
    }

    private fun localSeries(c: Ctx): Json {
        val ls = SeriesReader.read(c.severe) ?: return Json.obj("available" to Json.Bool(false),
            "note" to Json.Str("The cached severe response has no local hourly series (Worker local_series is not deployed). No hourly evolution at the place can be shown."))
        val problems = SeriesReader.problems(ls)
        fun aest(u: String) = Fmt.aest(Fmt.instant(u))
        val summary = ArrayList<Json>()
        val models = ls.models.map { m ->
            val counts = listOf('N', 'I', 'U').associate { ch -> ch.toString() to (Json.num(m.resolution.count { it == ch }.toLong()) as Json) }
            for (k in SERIES_SHOWN) {
                val v = m.values[k] ?: continue
                val idx = v.indices.filter { v[it] != null }
                if (idx.isEmpty()) continue
                val mn = idx.minByOrNull { v[it]!! }!!; val mx = idx.maxByOrNull { v[it]!! }!!
                summary += Json.obj("model" to Json.Str(m.label), "parameter" to Json.Str(k), "name" to Json.Str(Catalogue.param(k).name),
                    "unit" to s(ls.dictionary[k]?.unit), "hours_with_values" to Json.num(idx.size.toLong()),
                    "native_hours_with_values" to Json.num(idx.count { m.resolution.getOrNull(it) == 'N' }.toLong()),
                    "min" to Json.num(v[mn]!!), "min_valid_utc" to s(ls.validUtc.getOrNull(mn)), "min_resolution" to s(m.resolution.getOrNull(mn)?.toString()),
                    "max" to Json.num(v[mx]!!), "max_valid_utc" to s(ls.validUtc.getOrNull(mx)), "max_resolution" to s(m.resolution.getOrNull(mx)?.toString()))
            }
            Json.obj("model" to Json.Str(m.model), "label" to Json.Str(m.label), "source_kind" to s(m.sourceKind),
                "run_init_utc" to s(m.runInitUtc), "run_stale_at_source" to (m.runStale?.let { Json.Bool(it) } ?: Json.Null),
                "grid_distance_from_place_km" to n(m.gridDistanceKm), "elevation_m" to m.gridElevationM,
                "elevation_source" to s(m.elevationSource ?: "not stated by the source"),
                "grid" to s(m.gridDescription), "grid_identity" to GridIdentity.availability(m).let { gi -> Json.obj("status" to Json.Str(gi.status), "basis" to Json.Str(gi.basis)) },
                "grid_cell_centre_rounded" to if (curated(c.input.place) && m.gridLat != null && m.gridLon != null) ll(m.gridLat to m.gridLon) else Json.Null,
                "lead_hours" to Json.arr(m.leads.map { l -> l?.let { Json.num(it) } ?: Json.Null }),
                "resolution" to Json.Str(m.resolution), "resolution_counts" to Json.Obj(LinkedHashMap(counts)),
                "types" to Json.Obj(LinkedHashMap(m.types.mapValues { Json.Str(it.value) as Json })),
                "missing" to Json.Obj(LinkedHashMap(m.missing.mapValues { Json.Str(it.value) as Json })),
                "values" to Json.Obj(LinkedHashMap(m.values.mapValues { (_, arr) -> Json.arr(arr.map { x -> x?.let { Json.num(it) } ?: Json.Null }) as Json })))
        }
        return Json.obj("available" to Json.Bool(true), "schema" to s(ls.schema), "point" to s(ls.point), "hours" to Json.num(ls.hours.toLong()),
            "valid_utc" to strs(ls.validUtc), "valid_aest" to strs(ls.validUtc.map { aest(it) ?: it }),
            "resolution_legend" to Json.Obj(LinkedHashMap(ls.legend.mapValues { Json.Str(it.value) as Json })),
            "dictionary" to Json.Obj(LinkedHashMap(ls.dictionary.mapValues { (k, d) -> Json.obj("name" to Json.Str(Catalogue.param(k).name), "unit" to s(d.unit),
                "type" to s(d.type), "method" to s(d.method), "layer" to s(d.layer), "height_reference" to s(d.heightReference),
                "levels" to s(d.levels), "derivation" to s(d.derivation), "temporal" to s(d.temporal)) as Json })),
            "run_provenance" to s(ls.runProvenance ?: "not stated by the source"),
            "models" to Json.arr(models), "summary" to Json.arr(summary),
            "evolution" to Json.obj("note" to Json.Str(SeriesTrend.NOTE), "items" to Json.arr(SeriesTrend.describe(ls))),
            "common_valid_times" to Json.Str("Every model's values line up on the same valid_utc list, so each column index is one common forecast valid time for all models. " +
                "No value is a maximum taken from another hour."),
            "structure_problems" to strs(problems),
            "note" to Json.Str("Every model at ${ls.point ?: c.input.place.label} itself, for every valid hour of the window, exactly as the Worker supplied it (from data it had already fetched). " +
                "Values line up with valid_utc; null = not available. Resolution codes per hour: N a documented native sampling time (the value may still be derived or vertically " +
                "interpolated: see each parameter's derivation), I interpolated in time by Open-Meteo, U unknown. Interpolated hours are not independent evidence. " +
                "The reported run is the latest one at fetch time, not the verified origin of every value. Grid coordinates are not exported; grid identity is checked on the device, " +
                "and distance and elevation are descriptive only (the elevation is Open-Meteo's 90 m terrain model, not the model's own terrain). " +
                "Descriptive model output only: no class, threshold, probability or confidence is derived from it."))
    }

    private fun evolution(c: Ctx): Json {
        val cur = SeriesReader.read(c.severe)
        val prevFeed = c.input.feed(FeedKind.PREVIOUS_MODEL_EVIDENCE)
        val prevJson = c.json(FeedKind.PREVIOUS_MODEL_EVIDENCE)
        val prev = SeriesReader.read(prevJson)
        val why = when {
            cur == null -> "No current local hourly series, so no snapshot comparison."
            prevFeed?.payloadJson == null -> "No earlier model evidence is stored on this device for this place yet (one is kept when the reported model runs change)."
            prev == null -> "The stored earlier evidence has no local hourly series."
            else -> null
        }
        if (why != null) return Json.obj("available" to Json.Bool(false), "note" to Json.Str(why), "run_to_run_claims" to Json.Str("disabled: no comparison"),
            "rules" to Json.Str(Evolution.RULES))
        fun fetched(j: Json?) = j?.arr("models").orEmpty().associate { (it.str("model") ?: "") to it.str("fetched_utc") }
        val res = Evolution.compare(prev!!, cur!!, fetched(prevJson), fetched(c.severe), prevJson?.str("checked_utc"), c.severe?.str("checked_utc"))
        val perValue = cur.runProvenance?.startsWith("per value") == true && prev.runProvenance?.startsWith("per value") == true
        return Json.obj("available" to Json.Bool(true),
            "previous_retrieved_utc" to s(prevFeed?.retrievedAt?.toString()), "previous_checked_utc" to s(prevJson?.str("checked_utc")),
            "current_checked_utc" to s(c.severe?.str("checked_utc")),
            "run_provenance" to s(cur.runProvenance),
            "run_to_run_claims" to Json.Str(if (perValue) "enabled: both snapshots state per-value run provenance" else "disabled: the source does not state the originating run of each value"),
            "models" to Json.arr(res.map { e -> Json.obj("model" to Json.Str(e.model), "label" to Json.Str(e.label),
                "category" to Json.Str(e.category.id), "category_label" to Json.Str(e.category.label),
                "previous_reported_run_utc" to s(e.previousRun), "current_reported_run_utc" to s(e.currentRun), "common_valid_hours" to Json.num(e.commonHours.toLong()),
                "values_changed" to Json.Bool(e.valuesChanged), "reason" to s(e.reason),
                "grid_identity" to (e.gridIdentity?.let { Json.obj("status" to Json.Str(it.status), "basis" to Json.Str(it.basis)) } ?: Json.Null),
                "changes" to Json.arr(e.changes.map { x -> Json.obj("parameter" to Json.Str(x.key), "name" to Json.Str(Catalogue.param(x.key).name),
                    "unit" to s(cur.dictionary[x.key]?.unit), "compared_hours" to Json.num(x.compared.toLong()), "native_hours_compared" to Json.num(x.nativeCompared.toLong()),
                    "largest_change" to n(x.maxAbs), "largest_change_valid_utc" to s(x.maxAtUtc), "largest_change_resolution" to s(x.maxAtResolution),
                    "previous_value_there" to n(x.previousAtMax), "current_value_there" to n(x.currentAtMax),
                    "mean_change_current_minus_previous" to n(x.meanSigned),
                    "grid_identity" to Json.Str(x.gridIdentity), "exactness" to Json.Str(if (x.gridIdentity == "verified") "same verified grid cell" else "indicative: grid identity ${x.gridIdentity}")) }),
                "not_comparable" to Json.Obj(LinkedHashMap(e.notComparable.mapValues { Json.Str(it.value) as Json }))) }),
            "rules" to Json.Str(Evolution.RULES))
    }

    /** How values in two exports (or two records) may be compared. */
    const val CONTINUITY = "Comparing values between exports or records: (1) same model, initialisation, valid time and point = the same forecast value; " +
        "(2) same model, point and valid time from a different initialisation = forecast evolution between runs (a legitimate comparison); " +
        "(3) a different valid time or point = a different selection, not a change in the forecast; " +
        "(4) different models at the same point and time = an inter-model comparison, subject to each parameter's comparability. " +
        "Each record's comparison_key gives model, initialisation, valid time and point."

    private fun spread(c: Ctx): Json {
        val sp = EvidenceReader.spread(c.models, c.align)
        val basisText = when (c.align.basis) {
            "local_common_hour" -> "Range across local common-hour models (same place and hour)."
            "coincident_picks" -> "Range across most-supportive picks that coincide at the place and hour: selectively sampled maxima, not representative local conditions."
            else -> ""
        }
        return Json.obj("comparable" to Json.Bool(c.align.comparable), "basis" to Json.Str(c.align.basis),
            "text" to Json.Str(if (sp.isEmpty()) "Not computed: " + c.align.text else "$basisText A spread is not a probability; regional picks are excluded; each item states its comparability."),
            "items" to Json.arr(sp.map { x -> Json.obj("parameter" to Json.Str(x.key), "name" to Json.Str(Catalogue.param(x.key).name),
                "quantity" to Json.Str(x.quantity), "models" to Json.num(x.n.toLong()),
                "min" to Json.num(x.min), "max" to Json.num(x.max), "range" to Json.num(x.max.subtract(x.min)), "unit" to s(x.unit), "model_labels" to strs(x.models),
                "signed_values" to if (x.signedValues.isEmpty()) Json.Null else strs(x.signedValues),
                "comparability" to Json.Str(x.comparability)) }))
    }

    /**
     * Six-hour blocks with their actual coverage (AR3): a block that the assessment window covers only in part shows the hours it
     * really spans, in AEST and UTC, and is marked partial; its class describes only those hours and is never extended beyond them.
     */
    private fun timeBlocks(c: Ctx): Json {
        val win = c.severe?.obj("window_aest")
        val from = Fmt.local(win?.str("from")); val to = Fmt.local(win?.str("to"))
        fun hm(i: java.time.Instant?) = i?.atZone(Fmt.BRISBANE)?.toLocalTime()?.toString()
        return Json.obj(
            "most_important_period" to (c.severe?.obj("timing")?.obj("most_important_period")?.let { p -> Json.obj("label" to s(p.str("label")),
                "block_start_aest" to s(p.str("block_start_aest")), "hours_ahead" to (p["hours_ahead"] ?: Json.Null), "tie_break" to s(p.str("tie_break"))) } ?: Json.Null),
            "window_aest" to Json.obj("from" to s(win?.str("from")), "to" to s(win?.str("to")), "from_utc" to s(from?.toString()), "to_utc" to s(to?.toString()),
                "end_rule" to Json.Str("hourly values are valid before 'to' (the Worker's window is end-exclusive)")),
            "blocks" to Json.arr(c.severe?.obj("timing")?.arr("blocks").orEmpty().map { b ->
                val bs = Fmt.local(b.str("block_start_aest")); val be = Fmt.local(b.str("block_end_aest"))
                val cs = if (bs != null && from != null && from.isAfter(bs)) from else bs
                val ce = if (be != null && to != null && to.isBefore(be)) to else be
                val partial = cs != bs || ce != be
                val hours = if (cs != null && ce != null) java.time.Duration.between(cs, ce).toMinutes() / 60.0 else null
                val coverage = if (cs != null && ce != null) "${hm(cs)}–${hm(ce)} AEST" else null
                Json.obj("label" to s(b.str("label")), "start_aest" to s(b.str("block_start_aest")), "end_aest" to s(b.str("block_end_aest")),
                    "covered_from_aest" to s(cs?.let { Fmt.aest(it) }), "covered_to_aest" to s(ce?.let { Fmt.aest(it) }),
                    "covered_from_utc" to s(cs?.toString()), "covered_to_utc" to s(ce?.toString()),
                    "covered_hours" to (hours?.let { Json.num(java.math.BigDecimal.valueOf(it).stripTrailingZeros()) } ?: Json.Null),
                    "partial" to Json.Bool(partial),
                    "display_label" to s(b.str("label")?.let { l -> if (partial && coverage != null) "$l — partly covered: $coverage only" else l }),
                    "horizon" to s(b.str("horizon")), "labels" to ((b.obj("labels") as? Json.Obj) ?: Json.Null)) }),
            "partial_rule" to Json.Str("A partly covered block's class describes only its covered hours; nothing is extrapolated to hours outside the assessment window."),
            "uncertainty" to s(Fmt.line(c.severe?.obj("timing")?.str("uncertainty"))))
    }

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
        // Official forecast wording versus the app's class is a product difference, never a conflicting finding (AR3 decisions):
        // it is reported in forecasts.official_vs_app.comparisons and severe_structure.initiation instead.
        // Missing.
        val missing = out.getValue(Bucket.MISSING)
        for (k in requiredFeeds(c.profile)) if (c.input.feed(k)?.payloadJson == null)
            missing += Finding(Bucket.MISSING, Aspect.GENERAL, "${k.label}: not in the app's cache.", emptyList(), null, null)
        for (m in c.models.filter { it.role.atPlace }) {
            val un = m.values.filter { !it.available }.map { it.param.name }
            if (un.isNotEmpty()) missing += Finding(Bucket.MISSING, Aspect.GENERAL, "${m.label} (${m.role.label}): unavailable — ${un.joinToString(", ")}.", listOf(m.ref), null, m.role)
            if (m.note != null) missing += Finding(Bucket.MISSING, Aspect.GENERAL, "${m.label} (${m.role.label}): ${m.note}.", listOf(m.ref), null, m.role)
        }
        if (c.models.none { it.role.atPlace } && c.severe != null)
            missing += Finding(Bucket.MISSING, Aspect.GENERAL, "No local severe-assessment profile was selected at ${c.input.place.label}: the app's most-supportive picks are at other sampled points. " +
                "This does not mean all local model information is unavailable; see 'evidence_inventory' for the nearest-grid-point series and the daily model forecasts.", emptyList(), null, null)
        if (c.models.none { it.role == Role.LOCAL } && c.severe != null)
            missing += Finding(Bucket.MISSING, Aspect.GENERAL, if (SeriesReader.read(c.severe) != null)
                "Local common-hour model evidence (Worker local_evidence) is not in this feed; time-aligned values at the place are in the nearest-grid-point hourly series instead."
                else "Local common-hour model evidence (Worker local_evidence) is not in this feed, so no time-aligned local comparison is available.", emptyList(), null, null)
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
        if (c.models.any { it.role != Role.LOCAL })
            lim += Finding(Bucket.LIMITATION, Aspect.GENERAL, "Most-supportive picks are each model's own most supportive hour and point in the sampled area. They are selectively sampled " +
                "maxima: not one common hour, not representative conditions at the place, and they can change between exports without any change in the forecast.", emptyList(), null, null)
        val fzMethods = c.models.mapNotNull { m -> m.v("freezing_level_agl")?.takeIf { it.available }?.method }.distinct()
        if (fzMethods.size > 1) lim += Finding(Bucket.LIMITATION, Aspect.HAIL, "Freezing level methods differ between models: ${fzMethods.joinToString(" | ")}.", emptyList(), null, null)
        if (c.json(FeedKind.ATMOSPHERE) != null && c.profile == Profile.DEEP)
            lim += Finding(Bucket.LIMITATION, Aspect.HAIL, "Freezing level in the model evidence is above ground level (AGL); in the atmospheric parameters it is above mean sea level (ASL). They are not directly comparable.", emptyList(), null, null)
        val approx = c.models.flatMap { m -> m.values.filter { it.status == "approximate" }.map { it.param.name } }.distinct()
        if (approx.isNotEmpty()) lim += Finding(Bucket.LIMITATION, Aspect.GENERAL, "Approximate values (as labelled by the source): ${approx.joinToString(", ")}.", emptyList(), null, null)
        if (c.models.any { it.v("low_level_shear")?.available == true })
            lim += Finding(Bucket.LIMITATION, Aspect.ORGANISATION, "10 m–850 hPa bulk vector shear spans a variable height above ground and is not 0–1 km shear.", emptyList(), null, null)
        if (c.models.any { it.v("wind_difference_10m_500hpa")?.available == true })
            lim += Finding(Bucket.LIMITATION, Aspect.ORGANISATION, "The 10 m–500 hPa wind difference is not 0–6 km shear.", emptyList(), null, null)
        if (c.models.any { it.v("cape")?.available == true })
            lim += Finding(Bucket.LIMITATION, Aspect.INITIATION, "CAPE parcel type is not stated by the provider (surface-based or most-unstable) and may differ between models.", emptyList(), null, null)
        if (c.models.count { it.v("cin")?.number != null } >= 1)
            lim += Finding(Bucket.LIMITATION, Aspect.INITIATION, "CIN is shown with the provider's own sign; sign conventions differ between models, so inhibition strength is compared as |CIN|. The parcel definition is not stated.", emptyList(), null, null)
        return out
    }

    private fun buckets(c: Ctx, localOnlyWhenAvailable: Boolean): Json {
        val all = allBuckets(c)
        val hasLocal = c.models.any { it.role.atPlace }
        fun keep(f: Finding) = !(localOnlyWhenAvailable && hasLocal && f.role == Role.REGIONAL)
        return Json.obj(*Bucket.entries.map { b -> b.id to (Json.arr(all.getValue(b).filter(::keep).map(::findingJson)) as Json) }.toTypedArray(),
            "scope" to Json.Str(if (localOnlyWhenAvailable && hasLocal) "Model values at the place only (local common hour or most-supportive picks at the place); regional picks are in the Deep and Severe profiles."
                else "Local and regional evidence; each item states its role."),
            "rule_note" to Json.Str("Supporting and limiting items compare values with the class definitions the app's Worker publishes (thresholds); " +
                "they restate the app's own classes and are not new thresholds, probabilities or hazard predictions."))
    }

    private fun severeStructure(c: Ctx): Json {
        val all = allBuckets(c)
        // Local items first, then regional, then general notes; supporting before limiting within each role.
        fun pick(aspect: Aspect, vararg buckets: Bucket) = Json.arr(buckets.flatMapIndexed { i, b -> all.getValue(b).filter { it.aspect == aspect }.map { i to it } }
            .sortedWith(compareBy({ when (it.second.role) { Role.LOCAL -> 0; Role.PICK_AT_PLACE -> 1; Role.REGIONAL -> 2; null -> 3 } }, { it.first })).map { findingJson(it.second) })
        val uncertainty = all.getValue(Bucket.CONFLICTING) + all.getValue(Bucket.MISSING) + all.getValue(Bucket.LIMITATION).filter { it.aspect == Aspect.GENERAL }
        return Json.obj(
            "initiation" to Json.obj("title" to Json.Str(Aspect.INITIATION.title), "items" to pick(Aspect.INITIATION, Bucket.SUPPORTING, Bucket.LIMITING, Bucket.LIMITATION),
                "observation_timing" to Json.Str(c.obsTiming.text),
                "official_forecast_comparison" to strs(officialComparison(c).filter { it.relation != "no_storm_wording_low_class" }.map { it.text })),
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

    // ------------------------------------------------------------------ official forecast products (AR3)

    /** Explicit official wording that rules thunderstorms out. Absence of storm wording is never treated as this. */
    val STORM_NEGATION = Regex("(?i)\\bno\\s+(?:thunder)?storms?\\b|\\b(?:thunder)?storms?\\s+(?:are\\s+|is\\s+)?(?:not|un)likely\\b|\\b(?:thunder)?storms?\\s+(?:are\\s+|is\\s+)?not\\s+expected\\b")
    private val STORM_WORD = Regex("(?i)thunder|storm")

    data class OfficialDay(val date: String, val town: String?, val townStatus: String, val townText: String?, val townIssued: String?,
                           val district: String?, val districtStatus: String, val districtText: String?, val districtSentences: List<String>, val districtIssued: String?)

    /** Official forecast days from the BOM forecast feed, or from the copy the severe response carries when that feed is not cached. */
    private fun officialDays(c: Ctx): Pair<List<OfficialDay>, String?> {
        val bom = c.json(FeedKind.BOM_FORECAST)?.takeIf { it.arr("days").isNotEmpty() }
        val days = bom?.arr("days") ?: c.severe?.obj("bom_forecast")?.arr("days").orEmpty()
        val from = if (bom != null) "bom_forecast" else if (days.isNotEmpty()) "severe.bom_forecast" else null
        return days.mapNotNull { d ->
            val date = d.str("date_aest") ?: return@mapNotNull null
            val ss = d.obj("storm_sources"); val t = ss?.obj("town"); val di = ss?.obj("district")
            val precis = d.str("precis")
            val townStatus = t?.str("status") ?: when { precis.isNullOrBlank() -> "unavailable"; STORM_WORD.containsMatchIn(precis) -> "mentioned"; else -> "not_mentioned" }
            val dText = di?.str("text") ?: d.str("district_text")
            val dStatus = di?.str("status") ?: when { dText.isNullOrBlank() -> "unavailable"; STORM_WORD.containsMatchIn(dText) -> "mentioned"; else -> "not_mentioned" }
            val sentences = di?.arr("storm_sentences")?.mapNotNull { (it as? Json.Str)?.value }
                ?: dText?.split(Regex("(?<=[.!?])\\s+"))?.filter { STORM_WORD.containsMatchIn(it) }.orEmpty()
            OfficialDay(date, t?.str("place") ?: bom?.str("town"), townStatus, Fmt.line(precis), t?.str("issued_local") ?: bom?.str("issued_local"),
                di?.str("place") ?: bom?.str("district"), dStatus, Fmt.line(dText), sentences.mapNotNull { Fmt.line(it) }, di?.str("issued_local") ?: bom?.str("district_issued_local"))
        } to from
    }

    /** Whether the BOM town forecast is the place's own (same name) or a representative town for it. */
    private fun townIsLocal(c: Ctx, town: String?): Boolean = town != null && town.equals(c.input.place.label, ignoreCase = true)

    /** The app's classes describe model storm ingredients; they are never a forecast that storms will occur (AR3 decisions). */
    const val INGREDIENTS_NOT_PREDICTION = "The app's classes describe storm ingredients in model output. Supportive ingredients are not a prediction that storms will occur, " +
        "and weak ingredients are not a prediction that they will not; neither is a probability or a warning."
    const val PRODUCT_DIFFERENCE = "A difference between products, not a scientific contradiction: the official forecast is a public forecast of weather, " +
        "the app class describes model storm ingredients and is not a prediction that storms will occur. The official forecast takes precedence."

    data class Comparison(val date: String, val relation: String, val conflict: Boolean, val text: String, val appClass: String?)

    /**
     * The official forecast products compared with the app's development class, one entry per day. A contradiction is reported
     * only when comparable official wording explicitly supports the opposite reading: official storm wording against the app's
     * lowest class, or wording that rules storms out against an app class of 'elevated' or above. A précis that does not mention
     * thunderstorms is not an official prediction that they will not occur, so it never conflicts.
     */
    private fun officialComparison(c: Ctx): List<Comparison> {
        val (days, _) = officialDays(c)
        if (days.isEmpty()) return emptyList()
        val scale = c.severe?.arr("level_scale").orEmpty().mapNotNull { (it as? Json.Str)?.value }
        val daily = c.severe?.arr("daily").orEmpty().associateBy { it.str("date_aest") }
        return days.mapNotNull { o ->
            val d = daily[o.date] ?: return@mapNotNull null
            val lvl = d.obj("levels")?.num("development")?.value?.toInt() ?: return@mapNotNull null
            val label = d.obj("labels")?.str("development") ?: scale.getOrNull(lvl) ?: "level $lvl"
            val townName = if (townIsLocal(c, o.town)) "the official town forecast for ${o.town}" else "the representative town précis (${o.town ?: "town not stated"})"
            val districtName = "the official ${o.district ?: "district"} district forecast"
            val mention = o.townStatus == "mentioned" || o.districtStatus == "mentioned"
            val negation = listOfNotNull(o.townText, o.districtText).any { STORM_NEGATION.containsMatchIn(it) }
            val quote = o.districtSentences.firstOrNull()?.let { " (\"$it\")" } ?: ""
            val app = "the app's development class for that day is '$label'"
            // Official wording and the app's ingredient class are different products: they can differ, but they never
            // contradict each other scientifically (AR3 decisions). 'conflict' therefore stays false for every relation.
            val (relation, conflict, text) = when {
                negation && lvl >= 2 -> Triple("difference_official_rules_out_storms_app_ingredients_supportive", false,
                    "${o.date}: official wording explicitly rules out thunderstorms while $app. $PRODUCT_DIFFERENCE")
                mention && lvl == 0 -> Triple("difference_official_storm_wording_app_lowest", false,
                    "${o.date}: " + (if (o.townStatus == "mentioned") "$townName mentions thunderstorms" else "$districtName mentions thunderstorms$quote") +
                        ", while $app. $PRODUCT_DIFFERENCE")
                mention -> Triple("consistent", false,
                    "${o.date}: " + (if (o.townStatus == "mentioned") "$townName mentions thunderstorms" else
                        "${townName.replaceFirstChar { it.uppercase() }} does not explicitly mention thunderstorms; $districtName does$quote") + ". The app's development class is '$label'. Not a contradiction.")
                lvl >= 2 && o.districtStatus == "unavailable" -> Triple("district_or_local_wording_needed", false,
                    "${o.date}: ${townName.replaceFirstChar { it.uppercase() }} does not explicitly mention thunderstorms. The official district or local forecast must also be considered " +
                        "(the district forecast is not in this snapshot). The app's development class is '$label'. Absence of storm wording is not an official prediction that storms will not occur.")
                lvl >= 2 -> Triple("no_explicit_storm_wording", false,
                    "${o.date}: neither ${townName} nor $districtName explicitly mentions thunderstorms, while $app. Absence of storm wording is not an official prediction that storms will not occur, so this is not treated as a contradiction.")
                else -> Triple("no_storm_wording_low_class", false, "${o.date}: no official storm wording; the app's development class is '$label'.")
            }
            Comparison(o.date, relation, conflict, text, label)
        }
    }

    private fun forecasts(c: Ctx, full: Boolean): Json {
        val bom = c.json(FeedKind.BOM_FORECAST)
        val (allDays, _) = officialDays(c)
        val days = if (full) allDays else allDays.take(2)
        val bomDays = bom?.arr("days").orEmpty().associateBy { it.str("date_aest") }
        val town = bom?.str("town")
        val local = townIsLocal(c, town)
        val place = c.input.place.label
        val official = Json.obj("source" to Json.Str("Bureau of Meteorology (official forecast)"), "status" to s(bom?.str("status") ?: "not cached"),
            "town" to s(town), "district" to s(bom?.str("district")), "issued_local" to s(bom?.str("issued_local")),
            "next_issue_local" to s(bom?.str("next_issue_local")),
            "products" to Json.obj(
                "local_forecast" to if (local) Json.obj("status" to Json.Str("retrieved"), "product" to Json.Str("BOM town forecast (IDQ11295) for $town"),
                        "note" to Json.Str("The BOM town forecast is for the selected place itself."))
                    else Json.obj("status" to Json.Str("not retrieved"), "product" to Json.Null,
                        "note" to Json.Str("The app's BOM forecast products (town précis IDQ11295 and district forecast IDQ10606) have no entry for $place itself. " +
                            "BOM may publish a forecast for $place on its website; check the official page. The representative town and district forecasts below are attributed as such.")),
                "representative_town_forecast" to if (local || town == null) Json.Null else Json.obj("town" to Json.Str(town), "product" to Json.Str("BOM town forecast (IDQ11295): short précis"),
                    "issued_local" to s(bom?.str("issued_local")), "why" to s(Fmt.line(bom?.str("town_note")) ?: "the app's representative BOM forecast town for $place")),
                "district_forecast" to Json.obj("district" to s(bom?.str("district")), "product" to Json.Str("BOM public district forecast (IDQ10606): full official wording"),
                    "status" to s(bom?.str("district_status") ?: if (bom == null) "not cached" else "not stated"), "issued_local" to s(bom?.str("district_issued_local")),
                    "reason" to s(Fmt.line(bom?.str("district_reason")))),
                "warnings" to Json.Str("Official warnings are a separate product, in 'official_warnings'; they take precedence over every forecast."),
                "app_assessment" to Json.Str("The app's experimental environment classes are in 'app_assessment' and are never merged with official wording.")),
            "days" to Json.arr(days.map { o -> val d = bomDays[o.date]
                Json.obj("date_aest" to Json.Str(o.date), "precis" to s(o.townText), "precis_kind" to Json.Str(if (local) "official town forecast précis (short)" else "representative town précis (short)"),
                "chance_of_rain_percent" to copyScalar(d, "chance_of_rain_percent"), "rain_range" to copyScalar(d, "rain_range"),
                "min_c" to copyScalar(d, "min_c"), "max_c" to copyScalar(d, "max_c"),
                "town_precis_thunderstorm_wording" to Json.Str(o.townStatus), "district_thunderstorm_wording" to Json.Str(o.districtStatus),
                "district_storm_sentences" to strs(o.districtSentences),
                "storm_mentioned" to copyScalar(d, "storm_mentioned"),
                "district_text" to if (full) s(o.districtText) else Json.Null) }),
            "thunderstorm_wording_rule" to Json.Str("'mentioned' / 'not_mentioned' describe only whether that product's wording mentions thunderstorms. " +
                "'not_mentioned' is never an official prediction that thunderstorms will not occur; a short précis often omits them when the district wording includes them. " +
                "storm_mentioned is the town précis only (kept for continuity)."),
            "official_page" to s(bom?.str("official_page")))
        // Layer 4 (app interpretation), kept outside the official block so the Bureau's wording stands alone.
        val officialVsApp = Json.obj("layer" to Json.Str(Layer.APP_INTERPRETATION.id),
            "comparisons" to Json.arr(officialComparison(c).map { x -> Json.obj("date_aest" to Json.Str(x.date), "relation" to Json.Str(x.relation),
                "product_difference" to Json.Bool(x.relation.startsWith("difference_")), "contradiction" to Json.Bool(x.conflict),
                "app_development_class" to s(x.appClass), "text" to Json.Str(x.text)) }),
            "rule" to Json.Str("Official forecast wording and the app's environment class are compared for context only. A difference between them is reported " +
                "as a product difference, never as a scientific contradiction. $INGREDIENTS_NOT_PREDICTION"))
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
        return Json.obj("official_bom" to official, "official_vs_app" to officialVsApp, "app_guidance" to production,
            "note" to Json.Str("The official BOM forecast and the app's model guidance are attributed separately and are not merged. They are different products: " +
                "a public forecast text, a model grid-cell value and an ingredient-based class are not like-for-like measurements."))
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
                Json.obj("label" to s(v.str("label")), "unit" to s(v.str("unit")),
                    "height_reference" to s(v.str("unit")?.let { u -> when { "sea level" in u -> ASL; "above ground" in u -> AGL; else -> null } }),
                    "note" to s(Fmt.line(v.str("note")))) })) } ?: Json.Null),
            "height_note" to Json.Str("Heights in this section are as the source states them; the freezing level here is above mean sea level (ASL), unlike the above-ground (AGL) freezing level in the model evidence."),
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

    // ------------------------------------------------------------------ Bureau provenance, viewers, chart notes, layers

    /**
     * One provenance record for every Bureau-derived item in the report (owner decision, 29 Dec 2026): provider, product id,
     * source address, model and level where relevant, initialisation and valid time, observation or publication time,
     * retrieval time and freshness, and reuse terms. Values not supplied by the source are marked so, never guessed.
     */
    private fun bomProvenance(c: Ctx, sources: Json): Json {
        val rows = (sources as Json.Arr).items.associateBy { it.str("feed") }
        val records = ArrayList<Json>()
        val seen = HashSet<String>()
        val NS = "not stated by the source"
        fun rec(item: String, kind: BomKind, product: String?, page: String?, feed: String?, timeLabel: String, time: String?, valid: String?,
                fk: FeedKind, shownIn: String, layer: Layer = Layer.OFFICIAL_BOM, terms: String = BomSources.DEFAULT_TERMS, derivedFrom: String? = null) {
            listOfNotNull(page, feed).forEach { seen += it }
            val r = rows[fk.id]
            records += Json.obj("item" to Json.Str(item), "provider" to Json.Str(BomSources.PROVIDER), "kind" to Json.Str(kind.id),
                "layer" to Json.Str(layer.id), "product_id" to Json.Str(product ?: NS), "source_page" to s(page), "source_feed" to s(feed),
                "model" to Json.Str("not applicable"), "level" to Json.Str(if (kind == BomKind.OBSERVATION) "surface station" else "not applicable"),
                "initialisation_utc" to Json.Str("not applicable"), "valid" to s(valid ?: "not applicable"),
                timeLabel to s(time ?: NS),
                "retrieved_utc" to (r?.get("retrieved_utc") ?: Json.Null), "retrieval_age_minutes" to (r?.get("age_minutes") ?: Json.Null),
                "freshness" to (r?.get("freshness") ?: Json.Str("not assessed")), "retrieved_via" to Json.Str("app Worker, published BOM feed (feed '${fk.id}')"),
                "derived_from" to s(derivedFrom), "reuse_terms" to Json.Str(BomSources.termsId(terms)), "shown_in" to Json.Str(shownIn))
        }
        val bom = c.json(FeedKind.BOM_FORECAST)
        if (bom != null) {
            val dates = bom.arr("days").mapNotNull { it.str("date_aest") }
            val valid = if (dates.isEmpty()) null else "${dates.first()} to ${dates.last()} (AEST days)"
            bom.str("town")?.let { town -> rec("Town forecast précis: $town", BomKind.OFFICIAL_FORECAST, "IDQ11295", bom.str("official_page"),
                BomSources.byId("town_precis")?.feed, "published_local", bom.str("issued_local"), valid, FeedKind.BOM_FORECAST, "forecasts.official_bom") }
            bom.str("district")?.let { d -> rec("Public district forecast: $d", BomKind.OFFICIAL_FORECAST, "IDQ10606", BomSources.byId("district_forecast")?.page,
                BomSources.byId("district_forecast")?.feed, "published_local", bom.str("district_issued_local"), valid, FeedKind.BOM_FORECAST, "forecasts.official_bom") }
        }
        val w = c.json(FeedKind.WARNINGS)
        if (w != null) {
            val entries = w.arr("warnings").filter { issuer(it.str("source"), it.str("url")) == BomSources.PROVIDER }
            rec("Queensland warnings feed (${entries.size} Bureau entr${if (entries.size == 1) "y" else "ies"} in this copy; each entry's product id, issue time and address are in 'official_warnings')",
                BomKind.OFFICIAL_WARNING, "IDZ00056", BomSources.byId("qld_warnings")?.page, BomSources.byId("qld_warnings")?.feed,
                "source_checked_utc", w.str("checked_utc"), null, FeedKind.WARNINGS, "official_warnings")
            entries.forEach { e -> listOfNotNull(e.str("url")).forEach { seen += it } }
        }
        val o = c.json(FeedKind.OBSERVATIONS)
        if (o?.obj("latest") != null) {
            val page = o.str("station_page")
            rec("Station observation: ${o.str("station_label") ?: "place station"}", BomKind.OBSERVATION, BomSources.productFromUrl(page), page,
                page?.let { p -> BomSources.productFromUrl(p)?.let { pr -> Regex("/(${pr}\\.[0-9]+)\\.shtml").find(p)?.groupValues?.get(1)?.let { f -> "https://reg.bom.gov.au/fwo/$pr/$f.json" } } },
                "observed_utc", c.observedUtc, null, FeedKind.OBSERVATIONS, "observations.place_station")
            o.obj("pressure_tendency_3h")?.let { pt -> rec("3-hour pressure tendency at ${o.str("station_label") ?: "the place station"}", BomKind.OBSERVATION, null, null, null,
                "calculated_from", listOfNotNull(pt.str("from_utc"), pt.str("to_utc")).joinToString(" to ").ifEmpty { null }, null, FeedKind.OBSERVATIONS,
                "observations.place_station.pressure_tendency_3h", Layer.APP_DIAGNOSTICS, "Calculated by the app's Worker; inputs under the Bureau's default terms.",
                "difference between two Bureau readings of the same station (${BomSources.productFromUrl(page) ?: NS})") }
            o.obj("field_fallbacks")?.obj("rain_since_9am_mm")?.takeIf { it.str("status") == "alternative_station" }?.let { f ->
                rec("Rain since 9 am at an alternative station: ${f.str("station_label") ?: f.str("station") ?: "unnamed"} (${f.str("wmo") ?: NS}), because the place station reported none",
                    BomKind.OBSERVATION, null, null, null, "observed_utc", f.str("observed_utc"), f.str("period_start_aest")?.let { "9 am rain period from $it AEST" },
                    FeedKind.OBSERVATIONS, "observations.place_station.rain_alternative") }
            o.arr("nearby_stations").forEach { x -> val p = x.str("station_page")
                rec("Station observation: ${x.str("station_label") ?: x.str("station") ?: "nearby station"}", BomKind.OBSERVATION, BomSources.productFromUrl(p), p, null,
                    "observed_utc", x.obj("latest")?.str("time_utc") ?: x.str("observed_utc"), null, FeedKind.OBSERVATIONS, "observations.nearby_stations") }
        }
        val regional = c.severe?.obj("observations")?.arr("stations").orEmpty()
        if (regional.isNotEmpty() && c.profile != Profile.STANDARD)
            rec("Regional station observations in the severe feed (${regional.size} stations; each reading's observation time is in 'observations.regional_stations')",
                BomKind.OBSERVATION, null, BomSources.byId("qld_observations")?.page, null, "observed_utc", "per station", null, FeedKind.SEVERE, "observations.regional_stations")
        // Safety net: any other Bureau address in a cached payload is listed rather than left unattributed.
        for (fk in FeedKind.entries) {
            val text = c.input.feed(fk)?.payloadJson ?: continue
            Regex("https?://[a-z.]*bom\\.gov\\.au/[^\"\\s\\\\]+").findAll(text).map { it.value }.distinct().filter { it !in seen }.forEach { u ->
                seen += u
                records += Json.obj("item" to Json.Str("Bureau page referenced in the '${fk.id}' feed (a link, not data)"), "provider" to Json.Str(BomSources.PROVIDER),
                    "layer" to Json.Str(Layer.OFFICIAL_BOM.id), "product_id" to Json.Str(BomSources.productFromUrl(u) ?: NS), "source_page" to Json.Str(u),
                    "retrieved_utc" to (rows[fk.id]?.get("retrieved_utc") ?: Json.Null), "freshness" to (rows[fk.id]?.get("freshness") ?: Json.Str("not assessed")),
                    "reuse_terms" to Json.Str("bom_default"), "shown_in" to Json.Str("feed '${fk.id}'"))
            }
        }
        val used = records.mapNotNull { it.str("reuse_terms") }.toSet()
        return Json.obj("layer" to Json.Str(Layer.OFFICIAL_BOM.id), "provider" to Json.Str(BomSources.PROVIDER),
            "records" to Json.arr(records),
            "kinds" to Json.Obj(LinkedHashMap(BomKind.entries.filter { k -> records.any { it.str("kind") == k.id } }.associate { it.id to Json.Str(it.label) })),
            "terms" to Json.Obj(LinkedHashMap(used.associateWith { id -> Json.Str(BomSources.TERMS[id] ?: id) })),
            "separation" to Json.Str("Bureau observations, meteorologist-issued forecasts and warnings, analyses and ACCESS model output are named as such. " +
                "App classes, tendencies and comparisons are the app's own (layers 3 and 4) and are never presented as Bureau products or warnings."),
            "no_endorsement" to Json.Str(BomSources.NO_ENDORSEMENT),
            "attribution_image" to Json.Str(BomSources.ATTRIBUTION_IMAGE),
            "open_question" to Json.Str(BomSources.TEXT_ATTRIBUTION_OPEN),
            "official_warnings_rule" to Json.Str("Official warnings are reproduced as published and never modified; an app assessment is never shown as, or worded like, a Bureau warning."))
    }

    private fun resourceJson(x: BomResource) = Json.obj("id" to Json.Str(x.id), "title" to Json.Str(x.title), "provider" to Json.Str(BomSources.PROVIDER),
        "kind" to Json.Str(x.kind.id), "kind_label" to Json.Str(x.kind.label), "layer" to Json.Str(Layer.OFFICIAL_BOM.id),
        "access" to Json.Str(x.access.id), "product_ids" to strs(x.productIds), "page" to s(x.page), "model" to s(x.model), "levels" to s(x.levels),
        "timing" to s(x.timing), "reuse_terms" to Json.Str(BomSources.termsId(x.terms)), "note" to s(x.note))

    /** Bureau pages relevant to this place, opened only when the user taps them (Deep and Severe). Nothing here was fetched. */
    private fun bomViewers(c: Ctx): Json = Json.obj("layer" to Json.Str(Layer.OFFICIAL_BOM.id),
        "rule" to Json.Str("Links to the Bureau's own pages for charts and imagery the app does not collect. They open in the browser only when tapped; " +
            "the app fetches, caches and redistributes none of them. Check each chart's own analysis, base and valid times on the Bureau's page."),
        "link_check" to Json.Str(BomSources.LINK_CHECK),
        "links" to Json.arr(BomSources.viewers(c.input.place).map { resourceJson(it) }),
        "terms" to Json.Obj(LinkedHashMap(BomSources.viewers(c.input.place).map { BomSources.termsId(it.terms) }.toSet().associateWith { id -> Json.Str(BomSources.TERMS[id] ?: id) })),
        "not_collected" to Json.arr(BomSources.CATALOGUE.filter { it.access == Access.NOT_USED }.map { x ->
            Json.obj("id" to Json.Str(x.id), "title" to Json.Str(x.title), "product_ids" to strs(x.productIds), "reason" to s(x.note), "terms" to Json.Str(x.terms)) }))

    private val HPA = Regex("(\\d{3,4})\\s*hPa", RegexOption.IGNORE_CASE)
    private val RAIN = Regex("(?i)rain|precip")
    private val PERIOD = Regex("(?i)\\b(3|6)\\s*-?\\s*(hrly|hourly|hours?|hrs?|h)\\b")
    private val ISO_UTC = Regex("^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}(:\\d{2})?Z$")

    /** The user's notes about Bureau charts they viewed (user-supplied evidence), each validated and kept with its chart identity and times. */
    private fun suppliedCharts(c: Ctx): Json {
        // A note may be written after the snapshot time (the chart is viewed while the snapshot stays fixed), so its viewed time is not compared with it.
        val items = c.input.suppliedCharts.mapIndexed { i, x ->
            val res = BomSources.byId(x.resourceId)?.takeIf { it.access == Access.VIEWER_LINK }
            val problems = buildList {
                if (res == null) add("unknown Bureau chart '${Fmt.line(x.resourceId)}'")
                if (x.chart.isBlank()) add("chart description missing")
                if (x.note.isBlank()) add("note missing")
                for ((k, v) in listOf("init_utc" to x.initUtc, "valid_utc" to x.validUtc, "viewed_utc" to x.viewedUtc)) {
                    if (v != null && !ISO_UTC.matches(v)) add("$k must be ISO 8601 UTC (e.g. 2026-12-29T06:00Z)")
                }
                if (res?.kind == BomKind.MODEL_GUIDANCE && x.initUtc == null) add("model chart without base (initialisation) time")
                // Chart-heading checks (independent acceptance tests 3 and 4, 29 Dec 2026): a stated level must match the levels the
                // description names, and an ACCESS rainfall chart must carry its accumulation period from the heading.
                val named = HPA.findAll(x.chart).map { it.groupValues[1] }.toSet(); val lv = x.level?.let { l -> HPA.findAll(l).map { it.groupValues[1] }.toSet() }.orEmpty()
                if (named.isNotEmpty() && lv.isNotEmpty() && (lv - named).isNotEmpty())
                    add("the level (${lv.joinToString()} hPa) differs from the level the chart description names (${named.joinToString()} hPa); record the level from the chart heading")
                if (res?.id == "access_charts" && RAIN.containsMatchIn(x.chart) && !PERIOD.containsMatchIn(x.chart + " " + x.note))
                    add("rainfall chart without its accumulation period (the heading says 3 hrly or 6 hrly)")
            }
            Json.obj("number" to Json.num((i + 1).toLong()), "resource" to Json.Str(x.resourceId), "title" to s(res?.title), "provider" to Json.Str(BomSources.PROVIDER),
                "kind" to s(res?.kind?.id), "kind_label" to s(res?.kind?.label), "layer" to Json.Str(Layer.OFFICIAL_BOM.id),
                "status" to Json.Str(if (problems.isEmpty()) "user-supplied, not verified by the app" else "user-supplied, incomplete"),
                "chart" to s(Fmt.line(x.chart)?.take(160)), "model" to s(res?.model), "level" to s(Fmt.line(x.level)?.take(60)),
                "initialisation_utc" to s(x.initUtc), "valid_utc" to s(x.validUtc), "viewed_utc" to s(x.viewedUtc), "page" to s(res?.page),
                "note" to s(Fmt.line(x.note)?.take(600)), "reuse_terms" to Json.Str("bom_viewer"), "problems" to strs(problems))
        }
        return Json.obj("layer" to Json.Str(Layer.OFFICIAL_BOM.id), "rule" to Json.Str(BomSources.SUPPLIED_RULE),
            "count" to Json.num(items.size.toLong()), "notes" to Json.arr(items))
    }

    /** Report keys that describe the report itself rather than weather evidence. */
    val METADATA_KEYS = setOf("schema", "profile", "title", "notice", "generator", "app_version", "place", "coordinates", "snapshot_reference_utc",
        "snapshot_reference_aest", "export_utc", "evidence_hash", "worker_methods", "sources", "research", "attribution", "evidence_layers", "validation", "export_detail")

    /** Which parts of the report belong to which layer. A dotted path names a part inside a section that belongs to a different layer. */
    val LAYER_PARTS: Map<Layer, List<String>> = mapOf(
        Layer.OFFICIAL_BOM to listOf("official_warnings", "observations", "forecasts.official_bom", "bom_provenance", "bom_viewers", "supplied_charts"),
        Layer.MODEL_GUIDANCE to listOf("models", "model_evidence", "principal_ingredients", "local_series", "surface_cloud_pressure", "forecast_evolution",
            "local_spread", "atmosphere", "forecasts.app_guidance", "atmospheric_profile"),
        Layer.APP_DIAGNOSTICS to listOf("app_assessment", "time_blocks", "wind_gusts", "verification", "completeness", "evidence_inventory", "unavailable_parameters",
            "local_series_available", "observations.place_station.pressure_tendency_3h", "observations.timing", "observations.regional_stations[].model_comparison",
            "atmospheric_profile.models[].steps[].values"),
        Layer.APP_INTERPRETATION to listOf("evidence", "severe_structure", "forecasts.official_vs_app", "method_notes"),
        Layer.EXTERNAL_AI to emptyList(),
    )

    private fun layers(m: Map<String, Json>): Json {
        val present = m.keys
        return Json.obj("rule" to Json.Str("The report keeps five layers apart. Each section below belongs to one layer; a dotted path is a part inside a section that belongs to another layer. " +
                "Layer 1 is the Bureau's published information; layers 3 and 4 are the app's own work, which the Bureau has not endorsed."),
            "layers" to Json.arr(Layer.entries.map { l ->
                val parts = LAYER_PARTS.getValue(l).filter { it.substringBefore('.') in present }
                Json.obj("layer" to Json.num(l.number.toLong()), "id" to Json.Str(l.id), "title" to Json.Str(l.title), "rule" to Json.Str(l.rule),
                    "parts" to strs(parts), "included" to Json.Bool(l != Layer.EXTERNAL_AI && parts.isNotEmpty()))
            }),
            "external_ai" to Json.Str("No external AI interpretation is included. If you give this export to an AI system, label its answer as layer 5 (external AI interpretation) " +
                "and keep it apart from the Bureau's information and from the app's own findings."))
    }
}
