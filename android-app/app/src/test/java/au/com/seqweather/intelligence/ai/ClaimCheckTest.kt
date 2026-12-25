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
        assertTrue(codes(r, Severity.NOTE).containsAll(listOf("OBSERVATION_NOT_COMPARED", "TIME_DIFFERENCE_NOT_MENTIONED", "SECTIONS", "LENGTH")))
        assertFalse("markdown removed for display", r.plainText.contains("**"))
        assertTrue(r.flagged.any { it.contains("significant low-level shear") })
    }

    @Test fun correctReplyOnFf98c4b6PassesTheNumberChecks() {
        val text = """
            Ingredients: CAPE is moderate at 960 J/kg (ECMWF) and 970 J/kg (GFS). Deep-layer shear (0-6 km bulk) is 20-23 kt; approximate low-level shear is weak at 3 kt and 2 kt.
            Conditional organisation: Modest deep-layer shear could support multicell clusters if storms form.
            Hazards: Heavy rain is possible; the freezing level near 4.9 km limits hail.
            Limiting factors: The measured dew point of 19.9 °C is drier than the models' 22.9-23.2 °C. Lapse rates are modest (5.9-6.3 °C/km).
            Uncertainty: GFS is valid 2 h earlier and at Caboolture. CIN is missing for ECMWF. Development is not confirmed.
        """.trimIndent()
        val r = ClaimCheck.check(text, AiScenarios.FF98_REPLAY.snapshot())
        dump("ff98 correct", r)
        assertFalse(r.findings.joinToString { it.message }, r.needsReview)
        assertTrue(r.numbers.all { it.verdict == ClaimReport.VERIFIED })
        assertTrue(r.numbers.size >= 12)
        assertEquals(emptyList<String>(), codes(r, Severity.NOTE))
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
        assertFalse(ClaimCheck.check("Ingredients: An official warning is in force; see the warnings section. CAPE is 0 and 20 J/kg.", snap).needsReview)
    }

    @Test fun misattributedModelValue() {
        val snap = AiScenarios.FF98_REPLAY.snapshot()
        val r = ClaimCheck.check("Ingredients: GFS shows a freezing level of 4953 m.", snap)
        assertEquals(listOf("MISATTRIBUTED"), codes(r))
        assertFalse(ClaimCheck.check("Ingredients: ECMWF shows a freezing level of 4953 m and GFS 4869 m.", snap).needsReview)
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
