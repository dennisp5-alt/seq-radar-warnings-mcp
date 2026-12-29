package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/**
 * Acceptance Review 3 corrections (29 Dec 2026), on deterministic fixtures only: official forecast products, warning lifecycle,
 * model agreement, freezing-level direction, local and regional terminology, partial blocks, observations, units and
 * completeness. The 27 Dec Mooloolah capture reproduces the reviewed defect (Nambour précis "Shower or two.", Southeast
 * Coast district wording "The chance of a thunderstorm in the afternoon and evening.").
 */
class Ar3CorrectionsTest {
    private val t = Instant.parse("2026-12-27T04:11:00Z")
    private fun r(i: InvestigationInput, p: Profile = Profile.DEEP) = InvestigationEngine.report(i, p, t)
    private fun texts(rep: Json, bucket: String) = rep.obj("evidence")!!.arr(bucket).map { it.str("text")!! }
    private fun all(i: InvestigationInput, p: Profile) = Format.entries.associateWith { InvestigationEngine.export(i, p, it, t).content }

    // ---------------------------------------------------------------- 2. official forecast products

    /** The Mooloolah severe capture with one day's development class raised (the reviewed export had 'elevated' that day). */
    private fun mooloolahWithClass(date: String, level: Long, label: String, bom: String? = null): InvestigationInput {
        val s = JsonParser.parse(Fixtures.text("2026-12-27-mooloolah", "severe")!!) as Json.Obj
        val day = s.arr("daily").first { it.str("date_aest") == date }
        (day.obj("levels") as Json.Obj).members["development"] = Json.num(level)
        (day.obj("labels") as Json.Obj).members["development"] = Json.Str(label)
        val over = mutableMapOf<FeedKind, String?>(FeedKind.SEVERE to JsonWriter.canonical(s))
        if (bom != null) over[FeedKind.BOM_FORECAST] = bom
        return Fixtures.snapshot("2026-12-27-mooloolah", "mooloolah", "Mooloolah Valley", "Sunshine Coast hinterland", Fixtures.T_RETRIEVED, Fixtures.T_REF, override = over)
    }

    private fun bomWith(mutate: (Json.Obj) -> Unit): String {
        val b = JsonParser.parse(Fixtures.text("2026-12-27-mooloolah", "bom_forecast")!!) as Json.Obj
        mutate(b); return JsonWriter.canonical(b)
    }

    @Test fun localForecastIsDistinguishedFromTheRepresentativeTownPrecis() {
        val moo = r(Fixtures.mooloolah()).obj("forecasts")!!.obj("official_bom")!!.obj("products")!!
        assertEquals("not retrieved", moo.obj("local_forecast")!!.str("status"))
        assertTrue(moo.obj("local_forecast")!!.str("note")!!.contains("no entry for Mooloolah Valley itself"))
        assertEquals("Nambour", moo.obj("representative_town_forecast")!!.str("town"))
        assertTrue(moo.obj("representative_town_forecast")!!.str("why")!!.contains("Nambour is the nearest listed town"))
        assertEquals("Southeast Coast", moo.obj("district_forecast")!!.str("district"))
        assertTrue(moo.obj("district_forecast")!!.str("product")!!.contains("full official wording"))
        val too = r(Fixtures.toowoomba()).obj("forecasts")!!.obj("official_bom")!!.obj("products")!!
        assertEquals("retrieved", too.obj("local_forecast")!!.str("status"))
        assertEquals(Json.Null, too["representative_town_forecast"])
    }

    @Test fun precisWithoutStormWordingIsNotAContradictionWhenTheDistrictMentionsStorms() {
        val rep = r(mooloolahWithClass("2026-12-28", 2, "Elevated potential"), Profile.DEEP)
        assertTrue(texts(rep, "conflicting").none { it.contains("2026-12-28") })
        val day = rep.obj("forecasts")!!.obj("official_bom")!!.arr("days").first { it.str("date_aest") == "2026-12-28" }
        assertEquals("not_mentioned", day.str("town_precis_thunderstorm_wording"))
        assertEquals("mentioned", day.str("district_thunderstorm_wording"))
        assertTrue(day.arr("district_storm_sentences").any { (it as Json.Str).value.contains("thunderstorm in the afternoon and evening") })
        val cmp = rep.obj("forecasts")!!.obj("official_bom")!!.arr("comparison_with_app").first { it.str("date_aest") == "2026-12-28" }
        assertEquals("consistent", cmp.str("relation")); assertEquals(false, cmp.bool("contradiction"))
        assertTrue(cmp.str("text")!!, cmp.str("text")!!.contains("The representative town précis (Nambour) does not explicitly mention thunderstorms; the official Southeast Coast district forecast does"))
        // Severe profile carries the same comparison in the initiation section.
        val sev = r(mooloolahWithClass("2026-12-28", 2, "Elevated potential"), Profile.SEVERE)
        assertTrue(sev.obj("severe_structure")!!.obj("initiation")!!.arr("official_forecast_comparison").any { (it as Json.Str).value.contains("Not a contradiction") })
        assertTrue(sev.obj("validation")!!.bool("passed")!!)
    }

    @Test fun withoutDistrictWordingTheSuggestedReplacementWordingIsUsed() {
        val bom = bomWith { b -> b.arr("days").forEach { d -> (d as Json.Obj).members.remove("storm_sources"); d.members.remove("district_text") } }
        val cmp = r(mooloolahWithClass("2026-12-28", 2, "Elevated potential", bom)).obj("forecasts")!!.obj("official_bom")!!.arr("comparison_with_app").first { it.str("date_aest") == "2026-12-28" }
        assertEquals("district_or_local_wording_needed", cmp.str("relation"))
        assertTrue(cmp.str("text")!!.contains("The representative town précis (Nambour) does not explicitly mention thunderstorms. The official district or local forecast must also be considered"))
        assertTrue(cmp.str("text")!!.contains("not an official prediction that storms will not occur"))
    }

    @Test fun forecastAndAppClassDifferencesAreProductDifferencesNeverContradictions() {
        // Explicit official wording ruling storms out, against an 'elevated' ingredient class: a difference between products.
        val neg = bomWith { b -> b.arr("days").forEach { d -> val o = d as Json.Obj
            o.members["precis"] = Json.Str("Sunny. No thunderstorms expected."); o.members.remove("storm_sources"); o.members.remove("district_text") } }
        val rep = r(mooloolahWithClass("2026-12-28", 2, "Elevated potential", neg))
        assertTrue(texts(rep, "conflicting").none { it.contains("2026-12-28") })
        val c1 = rep.obj("forecasts")!!.obj("official_bom")!!.arr("comparison_with_app").first { it.str("date_aest") == "2026-12-28" }
        assertEquals("difference_official_rules_out_storms_app_ingredients_supportive", c1.str("relation"))
        assertEquals(true, c1.bool("product_difference")); assertEquals(false, c1.bool("contradiction"))
        assertTrue(c1.str("text")!!.contains("not a scientific contradiction") && c1.str("text")!!.contains("not a prediction that storms will occur"))
        // Official storm wording against the app's lowest class: also a product difference.
        val low = r(mooloolahWithClass("2026-12-28", 0, "Limited evidence"))
        assertTrue(texts(low, "conflicting").none { it.contains("2026-12-28") })
        val c2 = low.obj("forecasts")!!.obj("official_bom")!!.arr("comparison_with_app").first { it.str("date_aest") == "2026-12-28" }
        assertEquals("difference_official_storm_wording_app_lowest", c2.str("relation")); assertEquals(false, c2.bool("contradiction"))
        assertTrue(low.obj("severe_structure")?.obj("initiation")?.arr("official_forecast_comparison")?.isNotEmpty() ?: true)
        // Neither product mentions storms while the app class is elevated: noted, never a contradiction.
        val none = bomWith { b -> b.arr("days").forEach { d -> val o = d as Json.Obj; o.members.remove("storm_sources"); o.members["district_text"] = Json.Str("Partly cloudy. Light winds.") } }
        val rn = r(mooloolahWithClass("2026-12-28", 2, "Elevated potential", none))
        assertEquals("no_explicit_storm_wording", rn.obj("forecasts")!!.obj("official_bom")!!.arr("comparison_with_app").first { it.str("date_aest") == "2026-12-28" }.str("relation"))
        for (x in listOf(rep, low, rn)) {
            assertTrue(x.obj("validation")!!.bool("passed")!!)
            assertTrue(x.obj("forecasts")!!.obj("official_bom")!!.arr("comparison_with_app").all { it.bool("contradiction") == false })
            assertTrue(x.obj("app_assessment")!!.str("interpretation_rule")!!.contains("Supportive ingredients are not a prediction that storms will occur"))
        }
    }

    // ---------------------------------------------------------------- coordinates (owner exception, 29 Dec)

    @Test fun curatedPlacesExportRoundedCoordinatesAndTownsNone() {
        val rep = r(Fixtures.mooloolah())
        val co = rep.obj("coordinates")!!
        assertEquals(true, co.bool("exported"))
        val centre = co.obj("place_centre")!!
        val sev = JsonParser.parse(Fixtures.text("2026-12-27-mooloolah", "severe")!!)
        val g = EvidenceReader.centre(sev)!!
        assertEquals(Fmt.coord2(g.num("latitude")!!.value).toPlainString(), JsonWriter.canonical(centre["latitude"]!!))
        assertEquals(Fmt.coord2(g.num("longitude")!!.value).toPlainString(), JsonWriter.canonical(centre["longitude"]!!))
        assertTrue(co.str("rule")!!.contains("never from these"))
        val rec = rep.obj("model_evidence")!!.arr("records").first()
        val grid = rec.obj("grid_cell_centre_rounded")!!
        assertTrue(Regex("^-?[0-9]+\\.[0-9]{1,2}$").matches(JsonWriter.canonical(grid["latitude"]!!)))
        val txt = InvestigationEngine.export(Fixtures.mooloolah(), Profile.DEEP, Format.TEXT, t).content
        assertTrue(txt.contains("rounded to 0.01°; orientation only"))
        // A town place (chosen from the device's approximate location) never gets coordinates.
        val town = Fixtures.mooloolah().copy(place = PlaceRef("q:roma", "Roma", "Maranoa", true))
        val tr = r(town)
        assertEquals(false, tr.obj("coordinates")!!.bool("exported"))
        for (f in Format.entries) assertFalse(f.name, Regex("\"(latitude|longitude)\"|rounded to 0.01°; orientation").containsMatchIn(InvestigationEngine.export(town, Profile.DEEP, f, t).content))
        assertTrue(tr.obj("validation")!!.bool("passed")!!); assertTrue(rep.obj("validation")!!.bool("passed")!!)
    }

    // ---------------------------------------------------------------- 3. warning lifecycle

    private val qld = "https://publiccontent-gis-psba-qld-gov-au.s3.ap-southeast-2.amazonaws.com/content/Feeds/StormFloodCycloneWarnings/StormWarnings_capau.xml"
    private val bomSrc = "https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml"
    private fun w(title: String, rel: String, validity: String, active: Boolean, src: String = bomSrc, more: String = "") =
        """{"title":"$title","relevance":"$rel","validity":"$validity","active":$active,"source":"$src","url":"https://reg.bom.gov.au/x","issued_utc":"2026-12-27T01:00:00Z"$more}"""
    private val mixed = listOf(
        w("Severe Thunderstorm Warning for people in the Darling Downs", "town_named", "current_status_not_verified", true),
        w("Final Flood Warning for the Burdekin River", "not_matched", "final_or_cancellation_notice", false),
        w("Final Flood Warning for the Condamine River", "district_includes_place", "final_or_cancellation_notice", false),
        w("Heatwave Warning (QLD)", "not_matched", "current_status_not_verified", true),
        w("Flood Watch for parts of the Eastern Cape York Peninsula", "not_matched", "current_status_not_verified", true),
        w("EMERGENCY WARNING - Burdekin LGA - Flood", "outside_official_polygon", "past_stated_expiry", false, qld,
            ""","expires":"2026-02-22T17:00:00+10:00","polygons":["-19,147 -19,148 -20,148 -19,147"]"""),
        w("Severe Weather Warning for the Darling Downs", "town_named", "before_stated_expiry_not_independently_verified", false, bomSrc,
            ""","expires":"2026-12-27T12:00:00Z","superseded_by":"2026-12-27T03:00:00Z""""),
    )
    private fun feed(entries: List<String>) = """{"status":"feed_retrieved","feed_ok":true,"checked_utc":"2026-12-27T04:01:51Z","errors":[],""" +
        """"sources_retrieved":[{"source":"$qld","entries":1},{"source":"$bomSrc","entries":6}],"warnings":[${entries.joinToString(",")}]}"""

    @Test fun expiredFinalAndUnverifiedCoverageAreNeverGroupedAsActiveWarnings() {
        val rep = r(Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to feed(mixed))))
        val ow = rep.obj("official_warnings")!!
        val items = ow.arr("relevant") + ow.arr("other_current_or_unverifiable") + ow.arr("not_current")
        fun life(title: String) = items.first { it.str("title") == title }.str("lifecycle")
        assertEquals("active_relevant", life("Severe Thunderstorm Warning for people in the Darling Downs"))
        assertEquals("final_or_cancelled", life("Final Flood Warning for the Burdekin River"))
        assertEquals("final_or_cancelled", life("Final Flood Warning for the Condamine River"))
        assertEquals("coverage_unverified", life("Heatwave Warning (QLD)"))
        assertEquals("active_elsewhere", life("Flood Watch for parts of the Eastern Cape York Peninsula"))
        assertEquals("expired", life("EMERGENCY WARNING - Burdekin LGA - Flood"))
        assertEquals("superseded", life("Severe Weather Warning for the Darling Downs"))
        // A superseded issue is not a contradiction (inactive with its expiry still ahead).
        assertTrue(items.none { it.str("currency_basis")!!.startsWith("contradictory") })
        // The final notice for this place keeps its issuer and meaning, and is never an all-clear.
        val fin = items.first { it.str("title") == "Final Flood Warning for the Condamine River" }
        assertEquals("Bureau of Meteorology", fin.str("issuer")); assertEquals("not current", fin.str("currency"))
        assertTrue(fin.str("lifecycle_note")!!.contains("for this place") && fin.str("lifecycle_note")!!.contains("not an all-clear"))
        // Only the one active, relevant warning is counted as live.
        assertTrue(ow.str("summary")!!, ow.str("summary")!!.startsWith("1 warning(s) matched"))
        val g = ow.obj("lifecycle_groups")!!
        assertEquals(listOf(1, 0, 1, 1, 2, 1, 1, 0), listOf("active_relevant", "status_unresolved", "coverage_unverified", "active_elsewhere", "final_or_cancelled", "expired", "superseded", "not_live")
            .map { g.obj(it)!!.num("count")!!.value.toInt() })
        assertTrue(rep.obj("validation")!!.bool("passed")!!)
        // Markdown and plain text group the same way.
        for ((f, txt) in all(Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to feed(mixed))), Profile.DEEP)) {
            if (f == Format.JSON) continue
            assertTrue(f.name, txt.contains("Final notice or cancellation (ends the named warning; not an all-clear): 2."))
            assertTrue(f.name, txt.contains("Expired: past its stated expiry at the snapshot time: 1."))
            assertTrue(f.name, txt.contains("whether it covers this place cannot be established from the feed: 1."))
        }
    }

    @Test fun everyWarningSourceStateKeepsItsMeaning() {
        val cases = mapOf(
            "feed_read" to Fixtures.toowoomba(),
            "feed_partial" to Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to feed(mixed).replace("\"errors\":[]", "\"errors\":[{\"source\":\"$qld\",\"error\":\"HTTP 503\"}]"))),
            "feed_not_read" to Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to """{"status":"unavailable_not_all_clear","feed_ok":false,"warnings":[]}""")),
            "feed_unreadable" to Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to "{not json", FeedKind.SEVERE to
                JsonWriter.canonical((JsonParser.parse(Fixtures.text("2026-12-27-toowoomba", "severe")!!) as Json.Obj).also { it.members.remove("official_warnings") }))),
            "unavailable" to Fixtures.toowoomba(drop = setOf(FeedKind.WARNINGS), override = mapOf(FeedKind.SEVERE to
                JsonWriter.canonical((JsonParser.parse(Fixtures.text("2026-12-27-toowoomba", "severe")!!) as Json.Obj).also { it.members.remove("official_warnings") }))),
            "summary_from_severe_feed" to Fixtures.toowoomba(drop = setOf(FeedKind.WARNINGS)),
        )
        for ((state, input) in cases) {
            val rep = r(input); val ow = rep.obj("official_warnings")!!
            assertEquals(state, ow.obj("source")!!.str("state"))
            assertEquals(false, ow.obj("source")!!.bool("confirms_no_warnings_exist"))
            if (state !in setOf("feed_read", "feed_partial", "summary_from_severe_feed")) {
                assertTrue(state, ow["lifecycle_groups"] == null || ow["lifecycle_groups"] == Json.Null)
                assertTrue(state, ow.str("summary")!!.contains(ReportBuilder.NOT_CONFIRMATION))
            }
            assertTrue(state, rep.obj("validation")!!.bool("passed")!!)
        }
    }

    @Test fun coverageRuleNeedsATitleOnlyEntryNamingNoSpecificArea() {
        fun e(title: String, more: String = "") = JsonParser.parse("""{"title":"$title"$more}""")
        assertTrue(ReportBuilder.coverageNotEstablished(e("Heatwave Warning (QLD)")))
        assertTrue(ReportBuilder.coverageNotEstablished(e("Marine Wind Warning Summary for Queensland")))
        assertTrue(ReportBuilder.coverageNotEstablished(e("Tropical Cyclone Advice")))
        assertFalse(ReportBuilder.coverageNotEstablished(e("Flood Watch for parts of the Eastern Cape York Peninsula")))
        assertFalse(ReportBuilder.coverageNotEstablished(e("Heatwave Warning (QLD)", ""","polygons":["x"]""")))
    }

    // ---------------------------------------------------------------- 4. model agreement

    @Test fun agreementSeparatesExactClassSupportCountAndMissingIngredients() {
        val hz = r(Fixtures.mooloolah()).obj("app_assessment")!!.arr("hazards").associateBy { it.str("id") }
        val rain = hz.getValue("rain")
        assertEquals(4, rain.num("models_requested")!!.value.toInt()); assertEquals(4, rain.num("models_responding")!!.value.toInt())
        assertEquals(2, rain.num("models_classified")!!.value.toInt())
        assertEquals(listOf("dwd_icon_global", "ukmo_global_deterministic_10km"), rain.arr("models_with_insufficient_information").map { (it as Json.Str).value })
        assertEquals(0, rain.obj("exact_class_agreement")!!.num("count")!!.value.toInt()) // both classified models are 'elevated', the combined class is 'some'
        assertEquals(2, rain.obj("worker_support_count")!!.num("value")!!.value.toInt())
        assertTrue(rain.obj("worker_support_count")!!.str("reading")!!.contains("this is not exact class agreement"))
        val ing = rain.obj("hazard_ingredient")!!
        assertEquals(listOf("ecmwf_ifs025", "ncep_gfs_seamless"), ing.arr("models_providing").map { (it as Json.Str).value })
        assertEquals(listOf("dwd_icon_global", "ukmo_global_deterministic_10km"), ing.arr("models_not_providing").map { (it as Json.Str).value })
        assertTrue(rain.str("exact_label_matches")!!.contains("2 with insufficient information (not counted)"))
        val hail = hz.getValue("hail")
        assertEquals(4, hail.obj("exact_class_agreement")!!.num("count")!!.value.toInt())
        assertTrue(hail.obj("worker_support_count")!!.str("reading")!!.startsWith("At the lowest class every model with a classification"))
    }

    // ---------------------------------------------------------------- 5. freezing level

    private fun fzSevere(fz: String) = """{"status":"ok","version":"test",
        "geography":[{"id":"here","name":"Here","sector":"centre","latitude":-27.5,"longitude":152.0}],
        "thresholds":{"freezing_level_agl_m":{"favourable_below":4300,"note":"Lower freezing level above ground helps hail reach the ground unmelted."}},
        "evidence":[{"model":"m","label":"M","source_kind":"deterministic","run_init_utc":"2026-12-27T00:00:00.000Z","point":"Here","grid":{"latitude":-27.5,"longitude":152.0,"elevation_m":600},
        "aligned":{"valid_time_aest":"2026-12-27T15:00","freezing_level_agl":{"value":$fz,"type":"direct","unit":"m","method":"provider freezing level minus ground height"},
        "mean_wind_850_300":{"value":{"speed_kmh":30.8,"from_deg":229},"type":"estimated","unit":"km/h / from°","method":"mean of 850, 700, 500, 300 hPa winds"}}}]}"""
    private fun fzInput(fz: String) = InvestigationInput(PlaceRef("here", "Here", "Test", false), "test", Instant.parse("2026-12-27T04:10:00Z"),
        listOf(FeedSnapshot(FeedKind.SEVERE, fzSevere(fz), Instant.parse("2026-12-27T04:00:00Z"), false, null, 180, "180 min")), 90)

    @Test fun freezingLevelBoundaryMatchesTheWorkerAndTheWordingFollowsTheDirection() {
        fun bucketOf(fz: String): Pair<String, String> { val rep = r(fzInput(fz))
            val sup = texts(rep, "supporting").firstOrNull { it.startsWith("Freezing level") }; val lim = texts(rep, "limiting").firstOrNull { it.startsWith("Freezing level") }
            assertTrue(rep.obj("validation")!!.bool("passed")!!)
            return if (sup != null) "supporting" to sup else "limiting" to lim!! }
        assertEquals("supporting", bucketOf("4299").first)
        val at = bucketOf("4300"); assertEquals("supporting", at.first) // Worker: fzl_agl_m <= favourable_below
        assertTrue(at.second.contains("at or below the app's favourable limit (4300 m AGL)") && at.second.contains("less depth for hail to melt"))
        val above = bucketOf("4301"); assertEquals("limiting", above.first)
        assertTrue(above.second.contains("above the app's favourable limit (4300 m AGL)") && above.second.contains("more depth for hail to melt"))
        assertFalse(above.second.contains("at or above"))
        assertTrue(above.second.contains("does not determine hail size"))
    }

    @Test fun derivedFreezingLevelKeepsItsProvenance() {
        val v = r(fzInput("4100")).obj("model_evidence")!!.arr("records")[0].arr("values").first { it.str("parameter") == "freezing_level_agl" }
        assertEquals("derived", v.str("status")); assertEquals("direct", v.str("source_type"))
        assertEquals("above ground level (AGL)", v.str("height_reference"))
        assertTrue(v.str("source_value")!!.contains("above mean sea level") && v.str("source_value")!!.contains("provider height − elevation"))
    }

    // ---------------------------------------------------------------- 10. wind formatting

    @Test fun meanWindIsWrittenAsSpeedAndDirection() {
        val v = r(fzInput("4100")).obj("model_evidence")!!.arr("records")[0].arr("values").first { it.str("parameter") == "mean_wind_850_300" }
        assertEquals("30.8", JsonWriter.canonical(v["speed_kmh"]!!)); assertEquals("229", JsonWriter.canonical(v["from_deg"]!!)); assertEquals("SW", v.str("from_compass"))
        assertEquals("30.8 km/h from 229° (southwest)", v.str("display"))
        for ((f, txt) in all(fzInput("4100"), Profile.DEEP)) if (f != Format.JSON) {
            assertTrue(f.name, txt.contains("30.8 km/h from 229° (southwest)"))
            assertFalse(f.name, txt.contains("speed_kmh: 30.8"))
        }
        assertEquals("N", Fmt.compass(java.math.BigDecimal("359"))); assertEquals("E", Fmt.compass(java.math.BigDecimal("90")))
        assertEquals("speed not available from 10° (north)", Fmt.windText(null, java.math.BigDecimal("10")))
    }

    // ---------------------------------------------------------------- 6. local and regional terminology

    @Test fun regionalOnlySnapshotSaysNoLocalProfileWasSelectedNotThatLocalDataIsMissing() {
        val rep = r(Fixtures.mooloolah())
        val inv = rep.obj("evidence_inventory")!!.arr("items").associateBy { it.str("id") }
        assertEquals(setOf("A", "B", "C", "D", "E"), inv.keys)
        assertTrue(inv.getValue("D").str("text")!!.contains("Sunshine Coast Airport"))
        assertTrue(inv.getValue("E").str("status")!!.contains("today's window"))
        assertTrue(texts(rep, "missing").none { it.startsWith("No model values for") })
        val txt = InvestigationEngine.export(Fixtures.mooloolah(), Profile.DEEP, Format.TEXT, t).content
        assertFalse(txt.contains("No model values for Mooloolah Valley itself"))
        assertTrue(txt.contains("Nearest-grid-point hourly atmospheric series"))
        assertTrue(rep.obj("evidence_inventory")!!.str("privacy")!!.contains("only for curated areas, rounded to 0.01°"))
    }

    // ---------------------------------------------------------------- 8. partial blocks

    @Test fun partlyCoveredBlocksShowTheirRealCoverage() {
        val tb = r(Fixtures.mooloolah()).obj("time_blocks")!! // window 27 Dec 14:00 to 29 Dec 14:00 AEST
        val blocks = tb.arr("blocks")
        val first = blocks.first(); val last = blocks.last()
        assertEquals(true, first.bool("partial")); assertEquals(true, last.bool("partial"))
        assertTrue(first.str("display_label")!!, first.str("display_label")!!.endsWith("partly covered: 14:00–18:00 AEST only"))
        assertTrue(last.str("display_label")!!, last.str("display_label")!!.endsWith("partly covered: 12:00–14:00 AEST only"))
        assertEquals("2", JsonWriter.canonical(last["covered_hours"]!!))
        assertEquals("2026-12-29T04:00:00Z", last.str("covered_to_utc"))
        assertTrue(blocks.drop(1).dropLast(1).all { it.bool("partial") == false && it.str("display_label") == it.str("label") })
        val md = InvestigationEngine.export(Fixtures.mooloolah(), Profile.SEVERE, Format.MARKDOWN, t).content
        assertTrue(md.contains("partly covered: 12:00–14:00 AEST only") && md.contains("nothing is extrapolated"))
    }

    // ---------------------------------------------------------------- 9. observations

    private val nearby = ""","station_setting":"coastal (airport)","nearby_stations":[{"station":"nambour","station_label":"Nambour","station_setting":"hinterland","status":"ok","role":"hinterland alternative",""" +
        """"station_location":{"latitude":-26.64,"longitude":152.94},"observed_utc":"2026-12-27T03:30:00Z","latest":{"time_utc":"2026-12-27T03:30:00Z","temperature_c":29.7,"dew_point_c":24.1,"wind_direction":"NE","wind_kmh":9,"rain_since_9am_mm":0.2}}]}"""

    @Test fun nearbyStationsAreShownAsMeasuredWithSettingAndDistance() {
        val obs = Fixtures.text("2026-12-27-mooloolah", "observations")!!.trimEnd().removeSuffix("}") + nearby
        val input = Fixtures.snapshot("2026-12-27-mooloolah", "mooloolah", "Mooloolah Valley", "Sunshine Coast hinterland", Fixtures.T_RETRIEVED, Fixtures.T_REF,
            override = mapOf(FeedKind.OBSERVATIONS to obs))
        val o = r(input).obj("observations")!!
        assertEquals("coastal (airport)", o.obj("place_station")!!.str("setting"))
        val nb = o.arr("nearby_stations").single()
        assertEquals("Nambour", nb.str("station")); assertEquals("hinterland", nb.str("setting"))
        assertEquals("14.1", JsonWriter.canonical(nb["distance_from_place_km"]!!))
        assertEquals(true, nb.bool("contemporaneous_with_place_station"))
        assertEquals("29.7", JsonWriter.canonical(nb["temperature_c"]!!)); assertEquals("24.1", JsonWriter.canonical(nb["dew_point_c"]!!))
        for ((f, txt) in all(input, Profile.DEEP)) if (f != Format.JSON) {
            assertTrue(f.name, txt.contains("Nambour") && txt.contains("hinterland") && txt.contains("never averaged"))
            assertTrue(f.name, txt.contains("running total since 9 am local time, not an hourly rate"))
        }
    }

    @Test fun observationComparisonKeepsTheThreeHourAnd25KmRules() {
        assertEquals(3, EvidenceReader.OBS_MATCH_HOURS); assertEquals(25, EvidenceReader.OBS_MAX_KM)
        val m = EvidenceReader.models(JsonParser.parse(fzSevere("4100")))
        val near = EvidenceReader.observationTiming("2026-12-27T03:30:00Z", java.math.BigDecimal("22.6"), m)
        assertTrue(near.text, near.comparable)
        val far = EvidenceReader.observationTiming("2026-12-27T03:30:00Z", java.math.BigDecimal("25.1"), m)
        assertFalse(far.comparable); assertTrue(far.text.contains("more than 25 km"))
        val late = EvidenceReader.observationTiming("2026-12-26T23:59:00Z", java.math.BigDecimal("13.7"), m)
        assertFalse(late.comparable); assertTrue(late.text.contains("Current conditions only"))
    }

    // ---------------------------------------------------------------- 11. completeness

    @Test fun completenessSeparatesRetrievalAgeAndParameters() {
        val c = r(Fixtures.mooloolah()).obj("completeness")!!
        val tc = c.obj("three_concepts")!!
        assertTrue(tc.str("feeds_retrieved")!!.isNotBlank())
        val df = tc.obj("data_freshness_and_coverage")!!
        assertTrue(df.str("rule")!!.contains("A recent retrieval does not make the observation or the model run recent"))
        assertEquals(40, df.num("observation_age_minutes")!!.value.toInt())
        assertTrue(df.arr("model_initialisation").all { it["initialisation_age_hours_at_snapshot"] != Json.Null })
        val pc = tc.obj("scientific_parameter_completeness")!!
        assertTrue(pc.str("summary")!!, pc.str("summary")!!.contains("convective_inhibition"))
        assertTrue(pc.arr("by_model").any { it.arr("fields_unavailable").any { f -> (f as Json.Str).value == "total_column_integrated_water_vapour" } })
    }

    // ---------------------------------------------------------------- export options (owner decision, 29 Dec)

    @Test fun compactIsAViewOfTheSameEvidenceAndNamesWhatItSummarises() {
        val input = Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to feed(mixed)))
        for (p in listOf(Profile.DEEP, Profile.SEVERE)) {
            val full = InvestigationEngine.export(input, p, Format.JSON, t, Detail.FULL)
            val compact = InvestigationEngine.export(input, p, Format.JSON, t, Detail.COMPACT)
            assertEquals(full.evidenceHash, compact.evidenceHash)
            assertTrue(compact.fileName.contains("-${p.id}-compact-")); assertFalse(full.fileName.contains("compact"))
            val f = JsonParser.parse(full.content); val c = JsonParser.parse(compact.content)
            assertEquals("full", f.obj("export_detail")!!.str("option")); assertEquals("compact", c.obj("export_detail")!!.str("option"))
            // Every finding, assessment, validation result and warning state is identical.
            for (k in listOf("evidence", "app_assessment", "validation", "evidence_inventory", "coordinates", "completeness"))
                assertEquals("${p.id} $k", JsonWriter.canonical(f[k] ?: Json.Null), JsonWriter.canonical(c[k] ?: Json.Null))
            assertEquals(JsonWriter.canonical(f.obj("official_warnings")!!["lifecycle_groups"]!!), JsonWriter.canonical(c.obj("official_warnings")!!["lifecycle_groups"]!!))
            assertTrue(compact.content.length < full.content.length)
            val sm = c.obj("export_detail")!!.arr("summarised").map { it.str("section")!! }
            assertTrue(sm.toString(), sm.contains("official_warnings.not_current"))
        }
        val md = InvestigationEngine.export(input, Profile.DEEP, Format.MARKDOWN, t, Detail.COMPACT).content
        assertTrue(md.contains("Compact investigation") && md.contains("Summarised in this Compact investigation export"))
        assertTrue(md.contains("Final notice or cancellation (ends the named warning; not an all-clear): 2.") && md.contains("Final Flood Warning for the Burdekin River"))
        // The district's storm sentences stay verbatim in the compact view.
        val moo = InvestigationEngine.export(Fixtures.mooloolah(), Profile.DEEP, Format.MARKDOWN, t, Detail.COMPACT).content
        assertTrue(moo.contains("The chance of a thunderstorm in the afternoon and evening."))
    }

    @Test fun compactRendersEachFindingOnceAndEveryModelValueInOneTable() {
        val input = Fixtures.pr61Full("mooloolah")
        val full = InvestigationEngine.export(input, Profile.SEVERE, Format.MARKDOWN, t, Detail.FULL).content
        val md = InvestigationEngine.export(input, Profile.SEVERE, Format.MARKDOWN, t, Detail.COMPACT).content
        val rep = r(input, Profile.SEVERE)
        // Every supporting finding appears exactly once in the compact text (severe structure or evidence bucket).
        for (f in rep.obj("evidence")!!.arr("supporting").map { it.str("text")!! }) assertEquals(f, 1, Regex(Regex.escape(f)).findAll(md).count())
        assertTrue(md.contains("findings already listed in the severe structure above are not repeated"))
        // Every model value of the full records is in the compact parameter × model table.
        for (rec in rep.obj("model_evidence")!!.arr("records")) for (v in rec.arr("values")) if (v["value"] is Json.Num)
            assertTrue("${rec.str("label")} ${v.str("parameter")}", md.contains(JsonWriter.canonical(v["value"]!!)))
        assertTrue(md.length < full.length)
        // Compact JSON has no indentation but the same content as the compact view.
        val js = InvestigationEngine.export(input, Profile.SEVERE, Format.JSON, t, Detail.COMPACT).content
        assertFalse(js.trimEnd().contains("\n"))
        assertEquals(JsonWriter.canonical(Compact.view(ReportBuilder.build(input, Profile.SEVERE, t.toString()))), JsonWriter.canonical(JsonParser.parse(js)))
    }

    @Test fun prettyJsonKeepsPlainArraysOnOneLineWithoutChangingValues() {
        val v = JsonParser.parse("""{"a":[1,2.5,null,"x",true],"b":[{"c":[3,4]}]}""")
        val pretty = JsonWriter.pretty(v)
        assertTrue(pretty, pretty.contains("\"a\": [1, 2.5, null, \"x\", true]") && pretty.contains("\"c\": [3, 4]"))
        assertEquals(JsonWriter.canonical(v), JsonWriter.canonical(JsonParser.parse(pretty)))
    }

    // ---------------------------------------------------------------- 13. consistency and validation

    @Test fun keyAr3FactsAgreeAcrossFormatsAndValidationPassesOnEveryFixture() {
        val input = mooloolahWithClass("2026-12-28", 2, "Elevated potential")
        val out = all(input, Profile.DEEP)
        val json = JsonParser.parse(out.getValue(Format.JSON))
        val cmpText = json.obj("forecasts")!!.obj("official_bom")!!.arr("comparison_with_app").first { it.str("date_aest") == "2026-12-28" }.str("text")!!
        for (f in listOf(Format.TEXT, Format.MARKDOWN)) assertTrue(f.name, out.getValue(f).contains(cmpText.take(120)))
        for (i in listOf(Fixtures.toowoomba(), Fixtures.mooloolah(), Fixtures.pr61(), Fixtures.pr61Full("toowoomba"), Fixtures.pr61Full("mooloolah")))
            for (p in Profile.entries) { val v = r(i, p).obj("validation")!!; assertTrue("${i.place.id} ${p.id}: ${JsonWriter.canonical(v)}", v.bool("passed")!!) }
        assertEquals(19, ReportBuilder.build(input, Profile.DEEP, null).obj("validation")!!.num("rules_checked")!!.value.toInt())
    }

    @Test fun validationCatchesTheReviewedDefectsIfTheyReappear() {
        val rep = ReportBuilder.build(Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to feed(mixed))), Profile.DEEP, null)
        val m = LinkedHashMap((rep as Json.Obj).members)
        val ev = (m["evidence"] as Json.Obj).members
        ev["conflicting"] = Json.arr(listOf(Json.obj("text" to Json.Str("Official BOM forecast for 2026-12-28 does not mention storms, while the app's development class is elevated."))))
        ev["limiting"] = Json.arr(listOf(Json.obj("text" to Json.Str("Freezing level 4200 m above ground — X: at or below the app's favourable limit (4300 m AGL)"))))
        val ow = (m["official_warnings"] as Json.Obj).members
        val nc = (ow["not_current"] as Json.Arr).items.map { it as Json.Obj }.map { o -> Json.Obj(LinkedHashMap(o.members).also { it["currency"] = Json.Str("current") }) }
        ow["not_current"] = Json.arr(nc)
        val rules = Validation.validate(Json.Obj(m)).map { it.rule }.toSet()
        assertTrue(rules.toString(), rules.containsAll(setOf("absence-as-contradiction", "product-difference-as-contradiction", "freezing-level-direction", "ended-warning-as-current")))
    }
}
