package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** inv-9 (1 Jan 2027 acceptance review): the optional user-requested deep profile. */
class AtmosProfileTest {
    private val t = Instant.parse("2026-12-27T04:11:00Z")
    private val payload = Fixtures.text("2027-01-01-deep-profile", "toowoomba")!!
    private val deep = DeepProfileSnapshot(payload, Instant.parse("2026-12-27T04:05:00Z"))
    private fun with(i: InvestigationInput, d: DeepProfileSnapshot? = deep) = i.copy(deepProfile = d)

    @Test fun absentDeepProfileLeavesInv8ByteIdentical() {
        for (base in listOf(Fixtures.toowoomba(), Fixtures.mooloolah(), Fixtures.pr61())) {
            assertEquals(ReportBuilder.canonicalInput(base), ReportBuilder.canonicalInput(base.copy(deepProfile = null)))
            assertFalse(ReportBuilder.canonicalInput(base).contains("deep_profile"))
            for (p in Profile.entries) for (f in Format.entries) for (d in Detail.entries) {
                val a = InvestigationEngine.export(base, p, f, t, d).content
                assertFalse("$p $f $d", a.contains("atmospheric_profile") || a.contains("inv-9") || a.contains("Deep atmospheric profile"))
                assertTrue("$p $f $d schema", f != Format.JSON || a.contains("\"inv-8\""))
            }
            val r = InvestigationEngine.report(base, Profile.DEEP, t)
            assertEquals(24L, r.obj("validation")!!.num("rules_checked")!!.value.toLong())
        }
    }

    @Test fun presentDeepProfileIsInv9WithItsOwnHashAndSection() {
        val base = Fixtures.toowoomba(); val i = with(base)
        assertNotEquals(ReportBuilder.evidenceHash(base), ReportBuilder.evidenceHash(i))
        for (p in Profile.entries) {
            val r = InvestigationEngine.report(i, p, t)
            assertEquals("inv-9", r.str("schema"))
            val ap = r.obj("atmospheric_profile")!!
            assertEquals("included", ap.str("status")); assertEquals("deep-profile-1", ap.str("contract"))
            assertEquals(4, ap.arr("models").size)
            assertEquals(28L, r.obj("validation")!!.num("rules_checked")!!.value.toLong())
            assertEquals("validation: " + JsonWriter.canonical(r.obj("validation")!!), true, r.obj("validation")!!.bool("passed"))
            assertTrue(r.obj("evidence_layers")!!.arr("layers").any { l -> l.arr("parts").any { (it as Json.Str).value == "atmospheric_profile" } })
        }
        // The app's own assessment is unchanged by the deep profile.
        val a = InvestigationEngine.report(base, Profile.SEVERE, t); val b = InvestigationEngine.report(i, Profile.SEVERE, t)
        for (k in listOf("app_assessment", "severe_structure", "evidence", "official_warnings", "model_evidence", "time_blocks", "research"))
            assertEquals(k, JsonWriter.canonical(a[k]!!), JsonWriter.canonical(b[k]!!))
    }

    @Test fun valuesAreCopiedWithTheirRunIdentityMissingStatesAndMasking() {
        val ap = InvestigationEngine.report(with(Fixtures.toowoomba()), Profile.DEEP, t).obj("atmospheric_profile")!!
        val byModel = ap.arr("models").associateBy { it.str("model") }
        assertEquals("2026-12-31T18:00Z", byModel["dwd_icon_global"]!!.str("run_init_utc"))
        val icon = byModel["dwd_icon_global"]!!.arr("steps")[0].obj("values")!!
        assertEquals("unavailable", icon.obj("vertical_velocity_700")!!.str("status")); assertNull(icon.obj("vertical_velocity_700")!!["value"])
        val ukmo = byModel["ukmo_global_deterministic_10km"]!!.arr("steps")
        assertTrue(ukmo.all { s -> s.arr("levels_below_ground").any { (it as Json.Num).value.toInt() == 1000 } })
        val s0 = ukmo[0].obj("values")!!
        assertEquals("assumed", s0.obj("storm_motion")!!.obj("bunkers_left")!!.str("status"))
        assertTrue(s0.obj("srh_0_1km")!!.members.values.all { it.str("status") == "unavailable" && it.str("reason")!!.contains("too coarse") })
        val worker = JsonParser.parse(payload).arr("models").first { it.str("model") == "ukmo_global_deterministic_10km" }.arr("steps")[0].obj("values")!!
        assertEquals(JsonWriter.canonical(worker.obj("dcape")!!), JsonWriter.canonical(s0.obj("dcape")!!))
        assertEquals(JsonWriter.canonical(worker.obj("srh_0_3km")!!), JsonWriter.canonical(s0.obj("srh_0_3km")!!))
    }

    @Test fun coordinatesOnlyForCuratedPlacesAndRounded() {
        val curated = InvestigationEngine.report(with(Fixtures.toowoomba()), Profile.DEEP, t).obj("atmospheric_profile")!!
        assertTrue(Fixtures.toowoomba().place.isTown.not())
        assertEquals("-27.56", curated.obj("place")!!.num("latitude")!!.text)
        val town = Fixtures.toowoomba().let { it.copy(place = it.place.copy(isTown = true), deepProfile = deep) }
        val r = InvestigationEngine.report(town, Profile.DEEP, t)
        val tp = r.obj("atmospheric_profile")!!
        assertNull(tp.obj("place")!!["latitude"]); assertTrue(tp.arr("models").all { it.obj("grid")!!["latitude"] == null })
        assertFalse(r.obj("validation")!!.arr("problems").any { it.str("rule") == "coordinates-for-town" })
    }

    @Test fun rulesCatchMixedRunsUnlabelledMotionMislabelledShearAndMissingAsZero() {
        val ap = InvestigationEngine.report(with(Fixtures.toowoomba()), Profile.DEEP, t).obj("atmospheric_profile")!!
        fun problems(edit: (String) -> String): Set<String> {
            val bad = JsonParser.parse(edit(JsonWriter.canonical(Json.obj("atmospheric_profile" to ap))))
            val out = ArrayList<String>(); AtmosProfile.validate(bad) { r, _ -> out += r }; return out.toSet()
        }
        assertEquals(emptySet<String>(), problems { it })
        assertTrue(problems { it.replaceFirst("\"run_init_utc\":\"2026-12-31T12:00Z\"", "\"run_init_utc\":null") }.contains("profile-mixes-runs"))
        assertTrue(problems { it.replaceFirst("\"bunkers_right\":{\"interpolated\"", "\"made_up\":{\"interpolated\"") }.contains("helicity-without-motion"))
        assertTrue(problems { it.replace("10 m wind to the wind at 6,000 m above ground", "10 m wind to the 500 hPa wind") }.contains("shear-layer-mislabelled"))
        assertTrue(problems { it.replaceFirst("\"reason\":\"vertical_velocity_700hPa not supplied by this model\",\"status\":\"unavailable\"", "\"reason\":\"x\",\"status\":\"unavailable\",\"value\":0") }.contains("missing-as-zero"))
    }

    @Test fun unreadableOrForeignPayloadIsStatedNotGuessed() {
        val bad = InvestigationEngine.report(with(Fixtures.toowoomba(), DeepProfileSnapshot("not json", t)), Profile.DEEP, t).obj("atmospheric_profile")!!
        assertEquals("unreadable", bad.str("status"))
        val foreign = InvestigationEngine.report(with(Fixtures.toowoomba(), DeepProfileSnapshot("{\"contract\":\"other-1\"}", t)), Profile.DEEP, t).obj("atmospheric_profile")!!
        assertTrue(foreign.str("reason")!!.contains("unknown contract"))
    }

    @Test fun rendersInEveryFormatAndCompactSummarisesNamedSteps() {
        val i = with(Fixtures.toowoomba())
        val md = InvestigationEngine.export(i, Profile.DEEP, Format.MARKDOWN, t).content
        assertTrue(md.contains("## Deep atmospheric profile (user-requested, environmental evidence)"))
        assertTrue(md.contains("assumed L / R / mean-wind motion")); assertTrue(md.contains("Not a forecast that storms will form or rotate"))
        assertTrue(md.contains("vertical_velocity_700 unavailable: vertical_velocity_700hPa not supplied by this model"))
        assertFalse(Regex("(?i)hail size[^,.]*:").containsMatchIn(md))
        val txt = InvestigationEngine.export(i, Profile.SEVERE, Format.TEXT, t).content
        assertTrue(txt.contains("Deep atmospheric profile"))
        val full = JsonParser.parse(InvestigationEngine.export(i, Profile.DEEP, Format.JSON, t).content)
        val compact = JsonParser.parse(InvestigationEngine.export(i, Profile.DEEP, Format.JSON, t, Detail.COMPACT).content)
        assertEquals(full.obj("evidence_hash")!!.str("value"), compact.obj("evidence_hash")!!.str("value"))
        assertEquals(17, full.obj("atmospheric_profile")!!.arr("models")[0].arr("steps").size)
        assertEquals(9, compact.obj("atmospheric_profile")!!.arr("models")[0].arr("steps").size)
        assertTrue(compact.obj("export_detail")!!.arr("summarised").any { it.str("section") == "atmospheric_profile.models[].steps" })
    }
}
