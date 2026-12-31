package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.math.BigDecimal
import java.time.Instant

/** The scientific safeguards recovered from the experimental branch, tested on real and synthetic evidence. */
class SafeguardTest {
    private val t = Instant.parse("2026-12-27T04:11:00Z")
    private fun report(i: InvestigationInput, p: Profile = Profile.DEEP) = InvestigationEngine.report(i, p, t)
    private fun texts(r: Json, bucket: String) = r.obj("evidence")!!.arr(bucket).map { it.str("text")!! }

    /** A minimal severe payload: geography centre "Here" at -27.5,152.0 and the given evidence entries. */
    private fun severe(evidence: String, extra: String = "", thresholds: Boolean = true) = """{"status":"ok","version":"test",
        "geography":[{"id":"here","name":"Here","sector":"centre","latitude":-27.5,"longitude":152.0},{"id":"there","name":"There","sector":"east","latitude":-27.5,"longitude":152.5}],
        ${if (thresholds) "\"thresholds\":" + Fixtures.text("2026-12-27-toowoomba", "severe")!!.let { JsonWriter.canonical(JsonParser.parse(it)["thresholds"]!!) } + "," else ""}
        "evidence":[$evidence]$extra}"""

    private fun entry(model: String, point: String, lat: String, lon: String, valid: String, cape: String = "1500", pw: String = "45", shear: String = "60",
                      low: String = "15", elev: String? = "500") = """{"model":"$model","label":"$model label","source_kind":"deterministic","run_init_utc":"2026-12-27T00:00:00.000Z",
        "point":"$point","grid":{"latitude":$lat,"longitude":$lon${elev?.let { ",\"elevation_m\":$it" } ?: ""}},
        "aligned":{"valid_time_aest":"$valid","cape":{"value":$cape,"type":"direct","unit":"J/kg"},"cin":{"value":null,"type":"unavailable","unit":"J/kg"},
        "temperature":{"value":25.0,"type":"direct","unit":"°C"},"dew_point":{"value":20.0,"type":"direct","unit":"°C"},
        "precipitable_water":{"value":$pw,"type":"direct","unit":"mm"},
        "bulk_shear_0_6km":{"value":$shear,"type":"calculated","unit":"km/h","method":"10 m wind vs wind interpolated to 6 km"},
        "low_level_shear":{"value":$low,"type":"approximation","unit":"km/h","method":"10 m to 850 hPa vector difference over 1.4 km above ground"}}}"""

    private fun input(severeJson: String, obs: String? = null) = InvestigationInput(PlaceRef("here", "Here", "Test", false), "test", Instant.parse("2026-12-27T04:10:00Z"),
        listOfNotNull(FeedSnapshot(FeedKind.SEVERE, severeJson, Instant.parse("2026-12-27T04:00:00Z"), false, null, 180, "180 min"),
            obs?.let { FeedSnapshot(FeedKind.OBSERVATIONS, it, Instant.parse("2026-12-27T04:00:00Z"), false, null, null, null) }), 90)

    @Test fun regionalValuesNeverEnterLocalSpreadOrAgreement() {
        val s = severe(entry("a", "Here", "-27.5", "152.0", "2026-12-28T15:00") + "," + entry("b", "There", "-27.5", "152.5", "2026-12-28T15:00", cape = "3000"))
        val r = report(input(s))
        val me = r.obj("model_evidence")!!
        assertEquals(listOf("pick_at_place", "regional_pick"), me.arr("records").map { it.str("role") })
        assertFalse(me.obj("alignment")!!.bool("comparable")!!)
        assertTrue(me.obj("alignment")!!.str("text")!!.contains("One model's most-supportive pick"))
        assertTrue(r.obj("local_spread")!!.arr("items").isEmpty())
        assertTrue(texts(r, "conflicting").none { it.contains("different app classes") })
    }

    @Test fun localModelsAtDifferentValidTimesAreNotCompared() {
        val s = severe(entry("a", "Here", "-27.5", "152.0", "2026-12-28T15:00", cape = "300") + "," + entry("b", "Here", "-27.5", "152.0", "2026-12-28T18:00", cape = "2500"))
        val r = report(input(s))
        val al = r.obj("model_evidence")!!.obj("alignment")!!
        assertFalse(al.bool("comparable")!!)
        assertTrue(al.str("text")!!.contains("different hours"))
        assertTrue(r.obj("local_spread")!!.arr("items").isEmpty())
        assertTrue(texts(r, "conflicting").none { it.contains("different app classes") })
        assertTrue(texts(r, "limitation").any { it.contains("different hours") })
    }

    @Test fun alignedLocalModelsGetASpreadAndClassDifferences() {
        val s = severe(entry("a", "Here", "-27.5", "152.0", "2026-12-28T15:00", cape = "300") + "," + entry("b", "Here", "-27.5", "152.0", "2026-12-28T15:00", cape = "2500"))
        val r = report(input(s))
        val cape = r.obj("local_spread")!!.arr("items").first { it.str("parameter") == "cape" }
        assertEquals("300", JsonWriter.canonical(cape["min"]!!)); assertEquals("2500", JsonWriter.canonical(cape["max"]!!)); assertEquals("2200", JsonWriter.canonical(cape["range"]!!))
        assertTrue(texts(r, "conflicting").any { it.contains("different app classes for CAPE") && it.contains("selectively sampled") })
        assertTrue(r.obj("local_spread")!!.str("text")!!.contains("not a probability"))
        assertEquals("coincident_picks", r.obj("local_spread")!!.str("basis"))
    }

    @Test fun regionalOnlyEvidenceIsLabelledAndNeverLocal() {
        val s = severe(entry("a", "There", "-27.5", "152.5", "2026-12-28T15:00"))
        for (p in Profile.entries) {
            val r = report(input(s), p)
            val me = (r.obj("model_evidence") ?: r.obj("principal_ingredients"))!!
            assertTrue(me.bool("regional_only")!!)
            assertTrue(me.arr("records").all { it.str("role") == "regional_pick" })
            assertTrue(me.obj("alignment")!!.str("text")!!.startsWith("Regional most-supportive picks only"))
            assertTrue(texts(r, "missing").any { it.startsWith("No local severe-assessment profile was selected at Here") })
        }
        val md = InvestigationEngine.export(input(s), Profile.STANDARD, Format.MARKDOWN, t).content
        assertTrue(md.contains("regional most-supportive pick (There)"))
        assertFalse(md.contains("LOCAL"))
    }

    @Test fun unitConversionAndLayerDefinitions() {
        val s = severe(entry("a", "Here", "-27.5", "152.0", "2026-12-28T15:00", shear = "49.7", low = "5.3"))
        val rec = report(input(s)).obj("model_evidence")!!.arr("records")[0]
        val deep = rec.arr("values").first { it.str("parameter") == "bulk_shear_0_6km" }
        val low = rec.arr("values").first { it.str("parameter") == "low_level_shear" }
        assertEquals("26.8", JsonWriter.canonical(deep.obj("converted")!!["value"]!!))
        assertEquals("2.9", JsonWriter.canonical(low.obj("converted")!!["value"]!!))
        assertEquals("Deep-layer shear (0–6 km)", deep.str("name"))
        assertEquals("10 m–850 hPa bulk vector shear", low.str("name"))
        assertTrue(low.str("layer")!!.contains("NOT 0–1 km"))
        assertEquals("1.4", low.str("layer_depth_km"))
        assertEquals("49.7", JsonWriter.canonical(deep["value"]!!)) // original value preserved
    }

    @Test fun zeroOneKmShearIsNeverClaimed() {
        for (i in listOf(Fixtures.toowoomba(), Fixtures.mooloolah(), Fixtures.pr61())) for (p in Profile.entries) for (f in Format.entries) {
            val out = InvestigationEngine.export(i, p, f, t).content
            Regex("0[–-]1 km").findAll(out).forEach { m ->
                val before = out.substring(maxOf(0, m.range.first - 60), m.range.first)
                assertTrue("unqualified 0–1 km in $p $f: …$before${m.value}", Regex("(?i)\\b(not|never|no)\\b").containsMatchIn(before))
            }
        }
    }

    @Test fun missingValuesAreNeverZeroAndNeverEvidenceAgainst() {
        val r = report(Fixtures.toowoomba())
        val ukmo = r.obj("model_evidence")!!.arr("records").first { it.str("model") == "ukmo_global_deterministic_10km" && it.str("role") == "pick_at_place" }
        val pw = ukmo.arr("values").first { it.str("parameter") == "precipitable_water" }
        assertEquals(Json.Null, pw["value"]); assertEquals("unavailable", pw.str("status"))
        // No limiting item is built from an unavailable value.
        assertTrue(texts(r, "limiting").none { it.startsWith("Precipitable water") && it.contains("UK Met Office Global 10 km (most-supportive pick") })
        assertTrue(texts(r, "missing").any { it.contains("UK Met Office Global 10 km (most-supportive pick at the place): unavailable") && it.contains("Precipitable water") })
        assertTrue(texts(r, "missing").last().contains("not evidence for or against"))
        val md = InvestigationEngine.export(Fixtures.toowoomba(), Profile.DEEP, Format.MARKDOWN, t).content
        assertTrue(md.contains("| Precipitable water | not available | unavailable |"))
    }

    @Test fun incompleteProvenanceIsNamed() {
        val noGrid = entry("a", "Here", "-27.5", "152.0", "2026-12-28T15:00", elev = null).replace("\"run_init_utc\":\"2026-12-27T00:00:00.000Z\",", "")
        val rec = report(input(severe(noGrid))).obj("model_evidence")!!.arr("records")[0]
        val missing = rec.arr("provenance_missing").map { (it as Json.Str).value }
        assertTrue(missing.containsAll(listOf("elevation", "model initialisation time", "forecast lead time")))
        assertEquals(Json.Null, rec["lead_hours"]); assertEquals(Json.Null, rec["elevation_m"])
    }

    @Test fun observationTimingAndDistanceRules() {
        val models = EvidenceReader.models(JsonParser.parse(severe(entry("a", "Here", "-27.5", "152.0", "2026-12-28T15:00"))))
        assertFalse(EvidenceReader.observationTiming("2026-12-27T03:30:00Z", BigDecimal("5"), models).comparable)
        assertTrue(EvidenceReader.observationTiming("2026-12-28T03:30:00Z", BigDecimal("5"), models).comparable) // 1.5 h before 15:00 AEST
        val far = EvidenceReader.observationTiming("2026-12-28T03:30:00Z", BigDecimal("30.2"), models)
        assertFalse(far.comparable); assertTrue(far.text.contains("30.2 km"))
        assertFalse(EvidenceReader.observationTiming(null, null, models).comparable)
        assertFalse(EvidenceReader.observationTiming("2026-12-28T03:30:00Z", null, emptyList()).comparable)
        val r = report(Fixtures.toowoomba())
        assertTrue(r.obj("observations")!!.obj("timing")!!.str("text")!!.startsWith("Current conditions only"))
        assertEquals("4.9", JsonWriter.canonical(r.obj("observations")!!.obj("place_station")!!["distance_from_place_km"]!!))
    }

    @Test fun withoutWorkerThresholdsNothingIsClassified() {
        val s = severe(entry("a", "Here", "-27.5", "152.0", "2026-12-28T15:00", cape = "4000"), thresholds = false)
        val r = report(input(s))
        assertTrue(texts(r, "supporting").isEmpty())
        assertTrue(texts(r, "limiting").isEmpty())
    }

    @Test fun workerThresholdsAreUsedVerbatim() {
        val r = report(Fixtures.toowoomba())
        val sup = r.obj("evidence")!!.arr("supporting").first { it.str("text")!!.startsWith("CAPE 2400") }
        assertTrue(sup.str("rule")!!.startsWith("thresholds.cape_jkg: some 250, elevated 1000, strong 2000"))
        assertTrue(sup.str("text")!!.contains("'strong' class (2000)"))
    }

    @Test fun prTimesLocalEvidenceIsLocalAndAligned() {
        val r = report(Fixtures.pr61())
        val me = r.obj("model_evidence")!!
        assertTrue(me.obj("categories")!!.str("local_common_hour")!!.startsWith("present"))
        assertEquals(4, me.arr("records").count { it.str("role") == "local_common_hour" })
        assertTrue(me.obj("alignment")!!.bool("comparable")!!)
        assertEquals("local_common_hour", me.obj("alignment")!!.str("basis"))
        assertTrue(me.arr("records").filter { it.str("role") == "regional_pick" }.none { it.str("point") == "Toowoomba" })
        assertTrue(me.arr("records").any { it.str("role") == "regional_pick" }) // both categories kept (this capture has no pick at the place)
        assertTrue(r.obj("local_spread")!!.arr("items").isNotEmpty())
    }

    @Test fun officialWarningsArePreservedFirstAndKeptApartFromAppClasses() {
        val warnings = """{"status":"feed_retrieved","feed_ok":true,"checked_utc":"2026-12-27T04:00:00Z","warnings":[
            {"title":"Severe Thunderstorm Warning for Toowoomba","relevance":"inside_official_polygon","issued_utc":"2026-12-27T03:50:00Z","url":"https://www.bom.gov.au/x","active":true,"validity":"current"},
            {"title":"District warning","relevance":"district_includes_place","issued_utc":"2026-12-27T03:40:00Z","active":true},
            {"title":"Far away flood","relevance":"not_matched","issued_utc":"2026-12-27T01:00:00Z","active":true}]}"""
        val input = Fixtures.toowoomba(override = mapOf(FeedKind.WARNINGS to warnings))
        for (p in Profile.entries) {
            val r = report(input, p)
            val w = r.obj("official_warnings")!!
            assertEquals("Severe Thunderstorm Warning for Toowoomba", w.arr("relevant")[0].str("title"))
            assertEquals("not verifiable", w.arr("relevant")[0].str("currency")) // no expiry: stays prominent among the relevant
            assertEquals("District warning", w.arr("relevant")[1].str("title"))
            assertEquals("Bureau of Meteorology", w.arr("relevant")[0].str("issuer"))
            assertEquals("1", JsonWriter.canonical(w["other_current_or_unverifiable_count"]!!))
            for (f in Format.entries) {
                val out = InvestigationEngine.export(input, p, f, t).content
                val wi = out.indexOf("Severe Thunderstorm Warning for Toowoomba"); val ai = out.indexOf(if (f == Format.JSON) "\"app_assessment\"" else "App assessment")
                assertTrue("$p $f warning before app assessment", wi in 0 until ai)
                if (f != Format.JSON) assertTrue(out.contains("App assessment (internally generated; not an official warning)"))
            }
        }
    }

    @Test fun malformedAndEmptyPayloadsNeverCrashAndAreReported() {
        for (bad in listOf("{not json", "[]", "{}", "{\"evidence\":{\"x\":1},\"geography\":\"no\",\"thresholds\":[1]}", "null")) {
            val input = Fixtures.toowoomba(override = mapOf(FeedKind.SEVERE to bad, FeedKind.OBSERVATIONS to "{\"latest\":[]}"))
            for (p in Profile.entries) for (f in Format.entries) assertNotNull(InvestigationEngine.export(input, p, f, t).content)
        }
        val r = report(Fixtures.toowoomba(override = mapOf(FeedKind.SEVERE to "{not json")))
        val src = r.arr("sources").first { it.str("feed") == "severe" }
        assertEquals("unreadable", src.str("availability"))
        assertFalse(r.obj("completeness")!!.bool("complete")!!)
    }

    @Test fun staleSavedAndMissingFeedsAreFlagged() {
        val late = Fixtures.toowoomba(reference = Fixtures.T_REF.plusSeconds(5 * 3600), saved = setOf(FeedKind.OUTLOOK), drop = setOf(FeedKind.WARNINGS))
        val r = report(late)
        val sev = r.arr("sources").first { it.str("feed") == "severe" }
        assertEquals("stale", sev.str("freshness"))
        assertEquals("not cached", r.arr("sources").first { it.str("feed") == "warnings" }.str("availability"))
        val comp = r.obj("completeness")!!
        assertFalse(comp.bool("complete")!!)
        assertTrue(comp.str("summary")!!.startsWith("INCOMPLETE CACHE"))
        assertTrue(texts(r, "limitation").any { it.startsWith("7-day model outlook (app): a saved copy") })
        assertTrue(texts(r, "limitation").any { it.startsWith("Severe weather ingredients (app assessment): retrieved") })
        assertTrue(r.obj("official_warnings")!!.str("summary")!!.isNotBlank())
        val txt = InvestigationEngine.export(late, Profile.STANDARD, Format.TEXT, t).content
        assertTrue(txt.contains("INCOMPLETE CACHE:"))
    }

    @Test fun officialForecastConflictWithAppClassIsReportedNeutrally() {
        val s = JsonParser.parse(Fixtures.text("2026-12-27-toowoomba", "severe")!!) as Json.Obj
        val bom = Fixtures.text("2026-12-27-toowoomba", "bom_forecast")!!
        val day = (s["daily"] as Json.Arr).items.first()
        val date = day.str("date_aest")!!
        // Raise only the first day's development class to 2 ("Elevated potential"); BOM does not mention storms that day.
        (day.obj("levels") as Json.Obj).members["development"] = Json.num(2L)
        (day.obj("labels") as Json.Obj).members["development"] = Json.Str("Elevated potential")
        val severeHigh = JsonWriter.canonical(s)
        val r = report(Fixtures.toowoomba(override = mapOf(FeedKind.SEVERE to severeHigh, FeedKind.BOM_FORECAST to bom)))
        // AR3: a précis without storm wording is not an official prediction of no storms, so it is never a contradiction.
        assertTrue(texts(r, "conflicting").none { it.startsWith(date) })
        val cmp = r.obj("forecasts")!!.obj("official_bom")!!.arr("comparison_with_app").first { it.str("date_aest") == date }
        assertEquals(false, cmp.bool("contradiction"))
        assertTrue(cmp.str("relation") ?: "", cmp.str("relation") in setOf("no_explicit_storm_wording", "consistent"))
    }

    @Test fun verificationIsSummarisedWithoutCoordinates() {
        val v = """{"status":"ok","days":30,"note":"Descriptive only","latitude":-27.56,"longitude":151.95,"nested":{"latitude":1}}"""
        val r = report(Fixtures.toowoomba(override = mapOf(FeedKind.SEVERE_VERIFICATION to v)))
        val sv = r.obj("verification")!!.obj("severe_verification")!!
        assertEquals("30", JsonWriter.canonical(sv["days"]!!)); assertNull(sv["latitude"]); assertNull(sv["nested"])
    }

    @Test fun researchExtensionIsReservedAndEmpty() {
        for (p in Profile.entries) {
            val rx = report(Fixtures.toowoomba(), p).obj("research")!!
            assertEquals("research-0", rx.str("version")); assertEquals(false, rx.bool("included")); assertTrue(rx.arr("findings").isEmpty())
        }
    }
}
