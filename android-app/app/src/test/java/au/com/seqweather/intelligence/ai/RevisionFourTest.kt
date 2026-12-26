package au.com.seqweather.intelligence.ai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Revision 4: attribution with model identities, reasoning review notes, regional-only mode, support in the evidence actually
 * transmitted, and compact evidence selection. Regression: the exact 7368f5ab reply on the exact evidence it was given.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class RevisionFourTest {
    private val reply7368 = javaClass.getResource("/aicore/toowoomba-reply-7368f5ab.txt")!!.readText()
    private fun codes(r: ClaimReport, sev: Severity = Severity.REVIEW) = r.findings.filter { it.severity == sev }.map { it.code }
    private fun dump(name: String, r: ClaimReport) {
        println("== $name: ${r.headline()} (${r.words} words)")
        r.summary().forEach { (c, l) -> println("   [${c.name}] $l") }
        r.numbers.forEach { println("   number ${it.text} [${it.label}] ${it.verdict}") }
        r.findings.forEach { println("   ${it.severity} ${it.code}: ${it.message}") }
    }

    /** What the AI was actually given at 10:09: two regional lines with CAPE, the two shears and dew point only. */
    private fun as7368WasSent(): WeatherSnapshot {
        val s = AiScenarios.TOOWOOMBA_7368.snapshot()
        return s.copy(regionalInPrompt = 2, regionalPromptParams = setOf(Param.CAPE, Param.DEEP_SHEAR, Param.LOW_SHEAR, Param.TD2M))
    }

    @Test fun reply7368OnItsExactEvidence() {
        val s = as7368WasSent()
        assertTrue(s.regionalOnly)
        assertEquals(listOf("Gatton", "Ipswich"), s.transmitted().map { it.first.point })
        assertTrue(Param.FREEZING in s.omittedParams())
        val r = ClaimCheck.check(reply7368, s)
        dump("7368f5ab replay", r)
        // A: the bracketed "(UK Met Office Global at Ipswich)" and "(NOAA GFS at Gatton)" are correct; no false conflicts.
        assertFalse(codes(r).contains("MISATTRIBUTED"))
        assertFalse(codes(r, Severity.NOTE).contains("ATTRIBUTION_AMBIGUOUS"))
        for (v in listOf("1160 J/kg", "21 kt", "20 kt", "4 kt", "8 kt")) assertEquals(v, ClaimReport.VERIFIED, r.numbers.first { it.text == v }.verdict)
        // D: no freezing level was sent to the AI, so "High freezing level" is unsupported.
        val fz = r.findings.first { it.code == "UNSUPPORTED_CHARACTERISATION" }
        assertTrue(fz.message, fz.message.contains("freezing level") && fz.message.contains("not transmitted") && fz.message.contains("4580 m"))
        // B: review notes on reasoning, not conflicts.
        assertTrue(codes(r, Severity.NOTE).containsAll(listOf("SHEAR_INITIATION", "LOW_SHEAR_ORGANISATION")))
        assertTrue(r.findings.first { it.code == "SHEAR_INITIATION" }.message.contains("Heuristic"))
        // Vocabulary: "suggests potential", "indicate sufficient buoyancy" now count as interpretation.
        assertFalse(codes(r, Severity.NOTE).contains("SECTION_NOT_INTERPRETED"))
        assertEquals(CheckCategory.EVIDENCE, fz.category)
    }

    @Test fun samePlaceWithRevisionFourPromptSendsTheFreezingLevel() {
        val s = AiScenarios.TOOWOOMBA_7368.snapshot()
        println(s.prompt)
        assertTrue("all nine ingredients for at least two regional points fit", s.regionalInPrompt >= 2)
        assertTrue(s.prompt.contains("LOCAL MODELS: none. REGIONAL CONTEXT ONLY: no model values for Toowoomba itself in this snapshot; the place's own elevation is not in the data, and the regional points are at 39-110 m elevation."))
        assertTrue(s.prompt.contains("REGIONAL NOAA GFS at Gatton, 27 km away (elevation 110 m), run Fri 25 Dec 22:00 AEST, valid Mon 28 Dec 09:00 AEST (lead 59 h):"))
        assertTrue(s.prompt.contains("CAPE 1160 J/kg; CIN 12 J/kg; 2 m temperature 28.5 °C; 2 m dew point 22.0 °C; precipitable water 40 mm; DEEP-LAYER SHEAR (0-6 km) 21 kt; 10 m–850 hPa SHEAR 4 kt; freezing level 4580 m; 700-500 hPa lapse rate 6.2 °C/km"))
        assertTrue(s.prompt.contains("never as a forecast for Toowoomba or as model agreement"))
        assertTrue(s.prompt.length <= SnapshotBuilder.MAX_PROMPT)
        assertTrue(s.omittedParams().isEmpty())
        assertTrue(Evidence.text(s).contains("Regional (shown here only, not sent to the AI) · DWD ICON Global"))
        val ev = Evidence.text(s)
        assertTrue(ev.contains("Regional context only — no model values for Toowoomba."))
        assertTrue(ev.contains("Transmitted to the AI (its DATA block)"))
        // With freezing levels sent (4580-4766 m), the same sentence is a supported level word, not an unsupported one.
        assertFalse(codes(ClaimCheck.check("Conditional hazards: High freezing level at Gatton may increase hail melting.", s)).contains("UNSUPPORTED_CHARACTERISATION"))
    }

    @Test fun regionalOnlyNeverBecomesALocalForecastOrConsensus() {
        val s = AiScenarios.TOOWOOMBA_7368.snapshot()
        assertTrue(codes(ClaimCheck.check("Supporting factors: Toowoomba will see storms on Monday morning.", s)).contains("LOCAL_FORECAST_CLAIM"))
        assertTrue(codes(ClaimCheck.check("Supporting factors: Toowoomba has CAPE of 1160 J/kg.", s)).contains("REGIONAL_AS_LOCAL"))
        assertTrue(codes(ClaimCheck.check("Supporting factors: The models agree on CAPE near 1160 J/kg at Gatton and Ipswich.", s)).contains("CONSENSUS_CLAIM"))
        assertFalse(ClaimCheck.check("Supporting factors: GFS at Gatton has CAPE of 1160 J/kg, which could support storms there.", s).needsReview)
    }

    @Test fun attributionUsesModelIdentitiesNotLooseTokens() {
        val s = AiScenarios.TOOWOOMBA_7368.snapshot()
        // A confident, bracketed attribution to the wrong model is a conflict.
        assertTrue(codes(ClaimCheck.check("Supporting factors: CAPE 1160 J/kg (UK Met Office Global at Ipswich) could support storms there.", s)).contains("MISATTRIBUTED"))
        // The right model, wrong place: ECMWF has 1160 J/kg only at Ipswich, GFS at Gatton.
        assertFalse(codes(ClaimCheck.check("Supporting factors: CAPE 670 J/kg (UK Met Office Global at Ipswich) could support storms there.", s)).contains("MISATTRIBUTED"))
        // Two models named in one clause for a value neither has: ambiguous, a note, not a conflict.
        val all = AiScenarios.FF98_ALL_MODELS.snapshot()
        val amb = ClaimCheck.check("Supporting factors: ECMWF and GFS show CAPE of 360 J/kg, which could support storms.", all)
        dump("ambiguous", amb)
        assertFalse(codes(amb).contains("MISATTRIBUTED")); assertTrue(codes(amb, Severity.NOTE).contains("ATTRIBUTION_AMBIGUOUS"))
        // GEFS, AIGFS and a bare NOAA are not GFS; an ensemble mention is not the deterministic model.
        val w12 = AiScenarios.FF98_REPLAY.snapshot()
        for (t in listOf("GEFS shows a freezing level of 4953 m.", "AIGFS shows a freezing level of 4953 m.", "NOAA shows a freezing level of 4953 m.", "The ECMWF ensemble mean freezing level is 4953 m."))
            assertFalse(t, codes(ClaimCheck.check("Supporting factors: $t", w12)).contains("MISATTRIBUTED"))
        assertTrue(codes(ClaimCheck.check("Supporting factors: NOAA GFS shows a freezing level of 4953 m.", w12)).contains("MISATTRIBUTED"))
    }

    @Test fun valueInTheCompleteDataButNotTransmitted() {
        val s = as7368WasSent()
        val r = ClaimCheck.check("Conditional hazards: The freezing level of 4580 m at Gatton could limit hail.", s)
        dump("not transmitted", r)
        assertTrue(codes(r).contains("NOT_TRANSMITTED"))
        assertTrue(r.findings.first { it.code == "NOT_TRANSMITTED" }.message.contains("not in the DATA block sent to the AI"))
    }

    @Test fun trendsNeedSupportingEvidence() {
        val w12 = AiScenarios.FF98_REPLAY.snapshot()
        assertTrue(codes(ClaimCheck.check("Supporting factors: CAPE is increasing through the day.", w12)).contains("UNSUPPORTED_TREND"))
        assertFalse(codes(ClaimCheck.check("Conditional hazards: A high freezing level may increase hail melting.", w12)).contains("UNSUPPORTED_TREND"))
        val too = AiScenarios.TOOWOOMBA_CE6D.snapshot()
        val ok = ClaimCheck.check("Supporting factors: The dew point is forecast to rise from 14.6 °C now to 20.0 °C by Monday night, which could support storms.", too)
        dump("supported trend", ok)
        assertFalse(codes(ok).contains("UNSUPPORTED_TREND"))
    }

    @Test fun reasoningNotesSeparateInitiationFromOrganisation() {
        val s = AiScenarios.STRONG_DEEP_WEAK_LOW.snapshot()
        assertTrue(codes(ClaimCheck.check("Limiting factors: Deep-layer shear of 54 kt will suppress convective initiation.", s), Severity.NOTE).contains("SHEAR_INITIATION"))
        assertFalse(codes(ClaimCheck.check("Limiting factors: CIN of -20 J/kg may inhibit initiation, while deep-layer shear of 54 kt could organise storms if they form.", s), Severity.NOTE).contains("SHEAR_INITIATION"))
        assertTrue(codes(ClaimCheck.check("Conditional organisation: Weak low-level shear of 4 kt will allow storms to organise.", s), Severity.NOTE).contains("LOW_SHEAR_ORGANISATION"))
        assertFalse(codes(ClaimCheck.check("Conditional organisation: Low-level shear of 4 kt gives little support for rotation.", s), Severity.NOTE).contains("LOW_SHEAR_ORGANISATION"))
        assertTrue(codes(ClaimCheck.check("Conditional organisation: Deep-layer shear of 54 kt means supercells.", s), Severity.NOTE).contains("STORM_MODE_FROM_SHEAR"))
        assertFalse(codes(ClaimCheck.check("Conditional organisation: With CAPE of 1500 J/kg, deep-layer shear of 54 kt could support supercells if storms form.", s), Severity.NOTE).contains("STORM_MODE_FROM_SHEAR"))
        // Notes, never conflicts.
        assertFalse(ClaimCheck.check("Limiting factors: Deep-layer shear of 54 kt will suppress convective initiation.", s).findings.any { it.code == "SHEAR_INITIATION" && it.severity == Severity.REVIEW })
    }

    @Test fun compactPromptsStayInsideTheBudget() {
        for (sc in AiScenarios.ALL) {
            val s = sc.snapshot()
            println("PROMPT ${sc.key}: ${s.prompt.length} chars, about ${s.prompt.length / 3.5} tokens; local ${s.models.size}, regional in prompt ${s.regionalInPrompt}/${s.regional.size}, omitted ${s.omittedParams().map { it.name }}")
            assertTrue(sc.key, s.prompt.length <= SnapshotBuilder.MAX_PROMPT)
            assertTrue(sc.key, s.transmitted().all { (m, ps) -> m.missing.none { it in ps } })   // missing values are never sent as numbers
        }
    }

    @Test fun alignedLocalEvidenceFromTheWorkerBranch() {
        val s = AiScenarios.TOOWOOMBA_ALIGNED_PR61.snapshot()
        println(s.prompt); println(Evidence.text(s))
        assertEquals("local_evidence", s.localSource)
        assertTrue("at least two local models fit the prompt; the rest are listed as not sent", s.models.size >= 2)
        assertEquals(4, s.models.size + s.excluded.count { it.contains("at Toowoomba") })
        assertTrue(s.models.all { it.point == "Toowoomba" && it.validAest == "2026-12-28T09:00" })
        assertTrue(s.prompt.contains("All local models below: point Toowoomba, valid Mon 28 Dec 09:00 AEST."))
        assertTrue(s.alignment!!.aligned)
        assertTrue(s.alignment!!.text, s.alignment!!.text.contains("valid Mon 28 Dec 09:00 AEST at Toowoomba"))
        assertFalse(s.regionalOnly)
        assertTrue(s.models.all { (it.distanceKm ?: 99.0) < 10.0 })
        assertTrue(s.prompt.contains("all at Toowoomba at a common valid hour"))
        assertTrue(s.prompt.length <= SnapshotBuilder.MAX_PROMPT)
    }
}
