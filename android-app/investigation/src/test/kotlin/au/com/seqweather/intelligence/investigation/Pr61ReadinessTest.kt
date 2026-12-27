package au.com.seqweather.intelligence.investigation

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

/** Acceptance Review 2, stage C: integrated export behaviour on a complete, production-shaped PR #61 capture. */
class Pr61ReadinessTest {
    private val t = Instant.parse("2026-12-27T09:26:00Z")
    private fun r(i: InvestigationInput, p: Profile = Profile.DEEP) = InvestigationEngine.report(i, p, t)
    private fun withoutLocalEvidence(area: String): InvestigationInput {
        val folder = if (area == "toowoomba") "2026-12-27-pr61-full-toowoomba" else "2026-12-27-pr61-full-mooloolah"
        val sev = JsonParser.parse(Fixtures.text(folder, "severe")!!) as Json.Obj
        val stripped = Json.Obj(LinkedHashMap(sev.members.filterKeys { it != "local_evidence" }))
        return Fixtures.pr61Full(area, override = mapOf(FeedKind.SEVERE to JsonWriter.pretty(stripped))) // member order kept
    }

    @Test fun completeCaptureIsCompleteWithEveryFeedAttributed() {
        for (area in listOf("toowoomba", "mooloolah")) {
            val rep = r(Fixtures.pr61Full(area))
            val c = rep.obj("completeness")!!
            assertEquals(area, "complete", c.str("status"))
            assertTrue(rep.arr("sources").all { it.str("availability") == "cached" })
            assertEquals("feed_read", rep.obj("official_warnings")!!.obj("source")!!.str("state"))
            assertTrue(rep.str("attribution")!!.contains("Open-Meteo"))
        }
    }

    @Test fun localCommonHourAndRegionalPicksAreBothPresentAndSeparate() {
        val me = r(Fixtures.pr61Full()).obj("model_evidence")!!
        val roles = me.arr("records").groupingBy { it.str("role") }.eachCount()
        assertEquals(4, roles["local_common_hour"])
        assertTrue((roles["regional_pick"] ?: 0) + (roles["pick_at_place"] ?: 0) >= 1)
        assertEquals("local_common_hour", me.obj("alignment")!!.str("basis"))
        val local = me.arr("records").filter { it.str("role") == "local_common_hour" }
        assertEquals(1, local.map { it.str("valid_time_aest") }.toSet().size)
        assertTrue(local.all { it.str("selection") == "local_evidence" })
    }

    @Test fun withoutLocalEvidenceTheExportFallsBackToTheProductionShape() {
        for (area in listOf("toowoomba", "mooloolah")) {
            val rep = r(withoutLocalEvidence(area))
            val me = rep.obj("model_evidence")!!
            assertTrue(me.arr("records").none { it.str("role") == "local_common_hour" })
            assertTrue(me.obj("categories")!!.str("local_common_hour")!!.startsWith("not in this feed"))
            assertFalse(rep.obj("completeness")!!.obj("evidence")!!.bool("local common-hour model evidence (Worker local_evidence)")!!)
            // Everything that does not depend on local_evidence is identical.
            val full = r(Fixtures.pr61Full(area))
            for (k in listOf("official_warnings", "app_assessment", "forecasts", "atmosphere", "sources"))
                assertEquals("$area $k", JsonWriter.canonical(full[k]!!), JsonWriter.canonical(rep[k]!!))
            // Observations are identical except the observation-to-model timing note, which depends on which model values are at the place.
            for (k in listOf("place_station", "regional_stations"))
                assertEquals("$area observations.$k", JsonWriter.canonical(full.obj("observations")!![k]!!), JsonWriter.canonical(rep.obj("observations")!![k]!!))
        }
    }

    @Test fun missingParametersAndMethodMetadataAreStated() {
        val rep = r(Fixtures.pr61Full())
        val local = rep.obj("model_evidence")!!.arr("records").filter { it.str("role") == "local_common_hour" }
        for (m in local) for (v in m.arr("values")) {
            if (v["value"] == Json.Null) assertEquals("unavailable", v.str("status"))
            if (v.str("status") in setOf("calculated", "approximate")) assertTrue("${m.str("model")} ${v.str("parameter")}", v.str("method") != null || v.arr("provenance_missing").isNotEmpty())
        }
        val missing = rep.obj("evidence")!!.arr("missing").mapNotNull { it.str("text") }
        assertTrue(missing.any { it.contains("(local common hour): unavailable") })
    }

    @Test fun warningsAreReadWithIssuerAndCurrency() {
        val w = r(Fixtures.pr61Full()).obj("official_warnings")!!
        val all = w.arr("relevant") + w.arr("other_current_or_unverifiable") + w.arr("not_current")
        assertTrue(all.isNotEmpty())
        assertTrue(all.all { it.str("issuer") != null && it.str("currency") in setOf("current", "not verifiable", "not current") })
        assertEquals(all.size, (w.obj("issuers") as Json.Obj).members.values.sumOf { (it as Json.Num).value.toInt() })
    }

    @Test fun everyProfileAndFormatPassesBothAudits() {
        for (i in listOf(Fixtures.pr61Full("toowoomba"), Fixtures.pr61Full("mooloolah"), withoutLocalEvidence("toowoomba"))) for (p in Profile.entries) {
            val rep = r(i, p)
            assertEquals(emptySet<String>(), ExportAudit.defects(rep))
            assertEquals(emptySet<String>(), ExportAudit.contradictions(rep, InvestigationEngine.render(rep, Format.MARKDOWN)))
        }
    }
}
