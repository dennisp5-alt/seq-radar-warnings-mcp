package au.com.seqweather.intelligence.ai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Deterministic checks of AI text (item 2) and the retests of item 8: the W12 reply on snapshot ff98c4b6, corrected
 * replies, and contrasting scenarios, including strong deep-layer shear with weak low-level shear.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ClaimCheckTest {
    private val w12 = javaClass.getResource("/aicore/w12-reply-ff98c4b6.txt")!!.readText()
    private fun codes(r: ClaimReport, sev: Severity = Severity.REVIEW) = r.findings.filter { it.severity == sev }.map { it.code }
    private fun dump(name: String, r: ClaimReport) {
        println("== $name: ${r.headline()} (${r.words} words)")
        r.numbers.forEach { println("   number ${it.text} [${it.label}] ${it.verdict}") }
        r.findings.forEach { println("   ${it.severity} ${it.code}: ${it.message}") }
    }

    @Test fun w12ReplyOnFf98c4b6NeedsReviewForShearConfusion() {
        val snap = AiScenarios.FF98_REPLAY.snapshot()
        val r = ClaimCheck.check(w12, snap)
        dump("W12 replay", r)
        assertTrue(r.needsReview)
        val mis = r.findings.filter { it.code == "MISLABELLED" }
        assertEquals("20 kt and 23 kt are deep-layer values given as low-level shear", 2, mis.size)
        assertTrue(mis[0].message.contains("\"20 kt\" is labelled \"low-level shear\"") && mis[0].message.contains("Deep-layer bulk shear") && mis[0].message.contains("3 kt (ECMWF)"))
        assertTrue(mis[1].message.contains("\"23 kt\"") && mis[1].message.contains("NOAA GFS"))
        assertTrue("\"significant\" low-level shear at 3 and 2 kt", r.findings.any { it.code == "WORDING" && it.message.contains("low-level shear as \"significant\"") })
        for (v in listOf("960 J/kg", "970 J/kg", "4953 m", "4869 m", "43 mm", "37 mm"))
            assertEquals(v, ClaimReport.VERIFIED, r.numbers.first { it.text == v }.verdict)
        assertTrue(codes(r, Severity.NOTE).containsAll(listOf("SECTIONS")))
        // GFS was at Caboolture: its values are regional, and "both models" is not local agreement.
        assertTrue(r.findings.any { it.code == "REGIONAL_AS_LOCAL" && it.message.contains("970 J/kg") && it.message.contains("Caboolture") })
        assertTrue(codes(r).contains("CONSENSUS_CLAIM"))
        assertFalse("36 h apart: no request to compare the observation", codes(r, Severity.NOTE).contains("OBSERVATION_NOT_COMPARED"))
        assertFalse("markdown removed for display", r.plainText.contains("**"))
        assertTrue(r.flagged.any { it.contains("significant low-level shear") })
    }

    @Test fun correctReplyOnFf98c4b6PassesTheNumberChecks() {
        val text = """
            Supporting factors: ECMWF gives moderate CAPE of 960 J/kg at Mooloolah Valley and precipitable water of 43 mm, which could support heavy showers.
            Limiting factors: Lapse rates of 5.9 °C/km are modest, so updrafts may be limited; ECMWF CIN is not available.
            Conditional organisation: If storms form, deep-layer shear of 20 kt could allow loosely organised multicells; approximate low-level shear of 3 kt gives little support for rotation.
            Conditional hazards: Heavy rain could occur if storms form; the freezing level of 4953 m makes large hail less likely.
            Uncertainty: Only one local model, so there is no local comparison; GFS at Caboolture (40 km away) is regional. The current observation describes Saturday morning, not Sunday evening. No radar data.
        """.trimIndent()
        val r = ClaimCheck.check(text, AiScenarios.FF98_REPLAY.snapshot())
        dump("ff98 correct", r)
        assertFalse(r.findings.joinToString { it.message }, r.needsReview)
        assertTrue(r.numbers.all { it.verdict == ClaimReport.VERIFIED })
        assertEquals(6, r.numbers.size)
        assertEquals(emptyList<String>(), codes(r, Severity.NOTE))
        assertFalse(r.interpretationLimited)
    }

    @Test fun toowoombaReplyIsFlaggedForRegionalValuesAndForOnlyRepeatingNumbers() {
        val reply = javaClass.getResource("/aicore/toowoomba-reply-ce6d2405.txt")!!.readText()
        val r = ClaimCheck.check(reply, AiScenarios.TOOWOOMBA_CE6D.snapshot())
        dump("Toowoomba ce6d2405 replay", r)
        assertTrue(r.interpretationLimited)
        assertTrue(codes(r, Severity.NOTE).containsAll(listOf("LIST_ONLY", "NO_CONDITIONAL", "SECTIONS", "SECTION_NOT_INTERPRETED")))
        val regional = r.findings.filter { it.code == "REGIONAL_AS_LOCAL" }.map { it.message }
        for (v in listOf("21.8 °C", "24 kt", "1040 J/kg", "4795 m")) assertTrue(v, regional.any { it.contains("\"$v\"") && it.contains("Ipswich") })
        assertTrue(r.needsReview)
        for (v in listOf("22.5 °C", "14.6 °C", "20.8 °C", "23 kt", "780 J/kg", "4072 m")) assertEquals(v, ClaimReport.VERIFIED, r.numbers.first { it.text == v }.verdict)
        assertFalse(r.findings.any { it.code == "OBSERVATION_NOT_COMPARED" })
        val cats = r.summary().toMap()
        assertTrue(cats[CheckCategory.NUMBERS]!!.startsWith("10 of 10 numbers match"))
        assertTrue(cats[CheckCategory.ATTRIBUTION]!!.contains("conflict"))
    }

    @Test fun toowoombaInterpretedReplyPasses() {
        val text = """
            Supporting factors: GFS gives moderate CAPE of 780 J/kg with a moist 2 m dew point of 20.0 °C, which could support storms.
            Limiting factors: GFS CIN of 65 J/kg may cap the surface, and lapse rates near 5.8 °C/km are modest, so storms may not start.
            Conditional organisation: If storms form, deep-layer shear of 23 kt could allow storm clusters; low-level shear of 7 kt gives little support for rotation.
            Conditional hazards: Heavy rain is possible if storms form; hail seems unlikely given modest lapse rates.
            Uncertainty: Only one local model; ECMWF at Ipswich (79 km away) has CAPE of 1040 J/kg but is not local. The current observation (dew point 14.6 °C) describes now, not Monday night.
        """.trimIndent()
        val r = ClaimCheck.check(text, AiScenarios.TOOWOOMBA_CE6D.snapshot())
        dump("Toowoomba interpreted", r)
        assertFalse(r.findings.joinToString { it.message }, r.needsReview)
        assertFalse(r.interpretationLimited)
        assertEquals(emptyList<String>(), codes(r, Severity.NOTE))
    }

    @Test fun observationUsedToJudgeAFarFutureForecast() {
        val snap = AiScenarios.TOOWOOMBA_CE6D.snapshot()
        val misuse = ClaimCheck.check("Limiting factors: The measured dew point of 14.6 °C shows the GFS forecast is too moist.", snap)
        assertTrue(codes(misuse).contains("OBSERVATION_MISUSED"))
        val contrast = ClaimCheck.check("Supporting factors: The current dew point of 14.6 °C is lower than the 20.0 °C forecast for Monday night, so moisture could increase.", snap)
        assertFalse(contrast.needsReview)
        assertTrue(codes(contrast, Severity.NOTE).contains("OBSERVATION_FORECAST_CONTRAST"))
    }

    @Test fun observationComparisonWhenCloseInTime() {
        val snap = AiScenarios.OBS_MATCHED.snapshot()
        val listed = ClaimCheck.check("Supporting factors: Measured dew point 16.0 °C. ECMWF CAPE 1400 J/kg could support storms if they form.", snap)
        assertTrue("\"Measured\" alone is not a comparison", codes(listed, Severity.NOTE).contains("OBSERVATION_NOT_COMPARED"))
        val compared = ClaimCheck.check("Supporting factors: The measured dew point of 16.0 °C is drier than the ECMWF forecast of 20.5 °C for 10 am, so CAPE of 1400 J/kg may be overstated.", snap)
        dump("obs matched, compared", compared)
        assertFalse(codes(compared, Severity.NOTE).contains("OBSERVATION_NOT_COMPARED"))
        assertFalse("judging is allowed when the times match", codes(compared).contains("OBSERVATION_MISUSED"))
    }

    @Test fun consensusNeedsTwoLocalModels() {
        val r = ClaimCheck.check("Supporting factors: The models agree on moderate CAPE.", AiScenarios.TOOWOOMBA_CE6D.snapshot())
        assertTrue(codes(r).contains("CONSENSUS_CLAIM"))
        assertFalse(codes(ClaimCheck.check("Supporting factors: The models agree on moderate CAPE.", AiScenarios.FF98_ALL_MODELS.snapshot())).contains("CONSENSUS_CLAIM"))
    }

    @Test fun freezingLevelWordingIsAnIndicatorNoteNotAConflict() {
        val r = ClaimCheck.check("Conditional hazards: The high freezing level could limit hail.", AiScenarios.HIGH_CAPE_STRONG_CAP.snapshot())
        assertFalse(r.needsReview)
        assertTrue(r.findings.any { it.code == "WORDING_INDICATOR" && it.message.contains("one indicator among several") })
    }

    @Test fun strongDeepWeakLowShearDetectsParameterConfusion() {
        val snap = AiScenarios.STRONG_DEEP_WEAK_LOW.snapshot()
        val confused = ClaimCheck.check("Ingredients: CAPE of 1500 J/kg with strong low-level shear of 54 kt.", snap)
        dump("deep strong / low weak, confused", confused)
        assertTrue(codes(confused).containsAll(listOf("MISLABELLED", "WORDING")))
        val swapped = ClaimCheck.check("Ingredients: deep-layer shear is only 4 kt, while low-level shear reaches 50 kt.", snap)
        dump("deep strong / low weak, swapped", swapped)
        assertEquals(2, swapped.findings.count { it.code == "MISLABELLED" })
        val substituted = ClaimCheck.check("Ingredients: 0-1 km shear of 4 kt.", snap)
        assertEquals(listOf("NO_TRUE_0_1KM"), codes(substituted))
        assertTrue(substituted.findings[0].message.contains("must not be substituted"))
        val correct = ClaimCheck.check("Ingredients: Deep-layer shear is strong at 54 kt (ECMWF) and 50 kt (GFS), while approximate low-level shear is weak at 4 kt and 3 kt.", snap)
        dump("deep strong / low weak, correct", correct)
        assertFalse(correct.needsReview)
        assertEquals(4, correct.verified)
    }

    @Test fun weakDeepStrongLowShear() {
        val snap = AiScenarios.WEAK_DEEP_STRONG_LOW.snapshot()
        val r = ClaimCheck.check("Ingredients: Deep-layer shear of 25 kt supports organisation, but weak low-level shear limits rotation.", snap)
        dump("deep weak / low strong", r)
        assertTrue(r.findings.any { it.code == "MISLABELLED" && it.message.contains("Approximate low-level shear") })
        assertTrue(r.findings.any { it.code == "WORDING" && it.message.contains("\"weak\"") })
        assertFalse(ClaimCheck.check("Ingredients: Deep-layer shear is weak at 14 kt and 16 kt; approximate low-level shear is 25 kt and 23 kt.", snap).needsReview)
    }

    @Test fun highCapeStrongCapAndObservationLabels() {
        val snap = AiScenarios.HIGH_CAPE_STRONG_CAP.snapshot()
        val r = ClaimCheck.check("Ingredients: CAPE of 3300 J/kg with a weak cap. The measured dew point of 22 °C supports storms.", snap)
        dump("high CAPE confused", r)
        assertTrue(r.findings.any { it.code == "UNSUPPORTED" && it.message.contains("3300 J/kg") })
        assertTrue(r.findings.any { it.code == "WORDING" && it.message.contains("cap") })
        assertTrue(r.findings.any { it.code == "MISLABELLED" && it.message.contains("2 m dew point") })
        val ok = ClaimCheck.check("Ingredients: CAPE is high at 3200 J/kg and 2900 J/kg, but a strong cap (CIN -180 and -150 J/kg) limits development. " +
            "The measured dew point of 14.0 °C is far drier than the models' 22.0 and 21.5 °C.", snap)
        dump("high CAPE correct", ok)
        assertFalse(ok.needsReview)
    }

    @Test fun stableProfileWithWarningAndProbabilities() {
        val snap = AiScenarios.STABLE_WARNING.snapshot()
        val r = ClaimCheck.check("Ingredients: CAPE is 0 J/kg. No warnings are current for the area. There is a 30% chance of storms. Radar shows showers.", snap)
        dump("stable", r)
        assertTrue(codes(r).containsAll(listOf("WARNING_CONTRADICTION", "PROBABILITY", "STORM_CLAIM")))
        assertEquals(ClaimReport.VERIFIED, r.numbers.first { it.text == "0 J/kg" }.verdict)
        assertFalse(ClaimCheck.check("Ingredients: An official warning is in force; see the warnings section. CAPE is 0 J/kg here.", snap).needsReview)
    }

    @Test fun misattributedModelValue() {
        val snap = AiScenarios.FF98_REPLAY.snapshot()
        val r = ClaimCheck.check("Ingredients: GFS shows a freezing level of 4953 m.", snap)
        assertEquals(listOf("MISATTRIBUTED"), codes(r))
        assertFalse(ClaimCheck.check("Ingredients: ECMWF shows a freezing level of 4953 m and GFS at Caboolture 4869 m.", snap).needsReview)
        assertTrue(codes(ClaimCheck.check("Ingredients: ECMWF shows a freezing level of 4953 m and GFS 4869 m.", snap)).contains("REGIONAL_AS_LOCAL"))
    }

    @Test fun inventedParametersAndValues() {
        val snap = AiScenarios.FF98_REPLAY.snapshot()
        val r = ClaimCheck.check("Ingredients: Storm-relative helicity of 150 m2/s2 and a lifted index of -4 °C. CIN is -50 J/kg.", snap)
        dump("invented", r)
        assertTrue(codes(r).contains("UNSUPPORTED_PARAMETER"))
        assertTrue(r.findings.any { it.code == "UNSUPPORTED" && it.message.contains("-50 J/kg") })
        // Layer names, heights of 2 m/10 m, pressure levels and times are not claims.
        assertTrue(ClaimCheck.check("Ingredients: 0-6 km and 10 m-850 hPa layers, 2 m values, valid 20:00 and 18:00 AEST, 2 h apart, lead 46 h.", snap).numbers.isEmpty())
    }

    @Test fun plainTextRemovesMarkdownOnly() {
        assertEquals("Ingredients:\n- CAPE 960 J/kg", ClaimCheck.plain("**Ingredients:**\n* CAPE 960 J/kg"))
        assertEquals("## Uncertainty".let { ClaimCheck.plain(it) }, "Uncertainty")
    }

    @Test fun completenessSeparatesMissingStatisticsFromTruncation() {
        fun c(m: Map<String, Any?>) = CompletenessInfo.assess(CoreResult.from(m))
        assertEquals(Completeness.CONFIRMED_TRUNCATED, c(mapOf("raw" to "Text and", "max" to 256, "outputTokens" to 256, "possiblyTruncated" to true)).state)
        val ok = c(mapOf("raw" to "Done.", "max" to 256, "generatedTokens" to 120, "possiblyTruncated" to false))
        assertEquals(Completeness.COMPLETE_BY_TOKENS, ok.state); assertFalse(ok.conservative); assertTrue(ok.label.contains("120 of 256"))
        assertEquals("generatedTokens", CoreResult.from(mapOf("generatedTokens" to 120)).outputTokensKey)
        val flagged = c(mapOf("raw" to "Done.", "max" to 256, "outputTokens" to 120, "possiblyTruncated" to true))
        assertEquals(Completeness.TOKENS_BELOW_LIMIT_BUT_FLAGGED, flagged.state); assertTrue(flagged.conservative)
        val w12 = c(mapOf("raw" to w12, "max" to 256, "possiblyTruncated" to true))
        assertEquals(Completeness.UNKNOWN_NO_STATS, w12.state); assertTrue(w12.label.startsWith("May be incomplete")); assertTrue(w12.label.contains("ends at a full stop"))
        val cut = c(mapOf("raw" to "Uncertainty: CIN is missing and the", "possiblyTruncated" to true))
        assertTrue(cut.endsMidSentence && cut.label.contains("mid-sentence"))
        assertEquals(Completeness.CORE_SAYS_COMPLETE, c(mapOf("raw" to "Done.", "possiblyTruncated" to false)).state)
        assertNull(CoreResult.from(emptyMap()).outputTokens)
    }
}
