package au.com.seqweather.intelligence.ai

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Revision 5: comparative validation, descriptors after values, role notes, regional naming, shear terminology and prompt.
 * Regressions use the preserved original replies and the exact evidence that was transmitted at the time.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class RevisionFiveTest {
    private fun res(name: String) = javaClass.getResource("/aicore/$name")!!.readText()
    private fun codes(r: ClaimReport, sev: Severity = Severity.REVIEW) = r.findings.filter { it.severity == sev }.map { it.code }
    private fun dump(name: String, r: ClaimReport) {
        println("== $name: ${r.headline()} (${r.words} words)")
        r.summary().forEach { (c, l) -> println("   [${c.name}] $l") }
        r.numbers.forEach { println("   number ${it.text} [${it.label}] ${it.verdict}") }
        r.findings.forEach { println("   ${it.severity} ${it.code}: ${it.message}") }
    }

    /** The evidence exactly as transmitted at the time of each preserved run. */
    private val sent336 get() = AiScenarios.TOOWOOMBA_336.snapshot().copy(regionalInPrompt = 1)
    private val sent7368 get() = AiScenarios.TOOWOOMBA_7368.snapshot().copy(regionalInPrompt = 2, regionalPromptParams = setOf(Param.CAPE, Param.DEEP_SHEAR, Param.LOW_SHEAR, Param.TD2M))
    private val sentCe6d get() = AiScenarios.TOOWOOMBA_CE6D.snapshot().copy(regionalInPrompt = 1)
    private val sentW12 get() = AiScenarios.FF98_REPLAY.snapshot().copy(regionalInPrompt = 1)

    private fun asPrompt(v: EvidenceValue): String = when (v.param) {
        Param.CAPE, Param.CIN -> "${SnapshotBuilder.fmt(v.value)} J/kg"
        Param.T2M, Param.TD2M, Param.OBS_T, Param.OBS_TD -> "${SnapshotBuilder.fmt(v.value, 1)} °C"
        Param.PWAT -> "${SnapshotBuilder.fmt(v.value)} mm"
        Param.DEEP_SHEAR, Param.LOW_SHEAR -> "${SnapshotBuilder.fmt(v.knots!!)} kt"
        Param.OBS_WIND -> "${SnapshotBuilder.fmt(v.value)} km/h"
        Param.FREEZING -> "${SnapshotBuilder.fmt(v.value)} m"
        Param.LAPSE -> "${SnapshotBuilder.fmt(v.value, 1)} °C/km"
    }

    @Test fun preservedPromptsContainExactlyTheEvidenceTheReplaysTreatAsTransmitted() {
        for ((name, s) in listOf("prompt-336a3fd0.txt" to sent336, "prompt-7368f5ab.txt" to sent7368, "prompt-ce6d2405.txt" to sentCe6d, "prompt-ff98c4b6.txt" to sentW12)) {
            val original = res(name)
            val values = s.transmitted().flatMap { (m, ps) -> m.values.filter { it.param in ps } } + (s.observation?.values ?: emptyList())
            for (v in values) assertTrue("$name: ${v.param} ${asPrompt(v)}", original.contains(asPrompt(v)))
            println("$name: ${values.size} transmitted values all present in the original prompt")
        }
    }

    @Test fun reply336OnItsExactEvidence() {
        val r = ClaimCheck.check(res("toowoomba-reply-336a3fd0.txt"), sent336)
        dump("336a3fd0 replay", r)
        assertEquals(9, r.numbers.size); assertTrue(r.numbers.all { it.verdict == ClaimReport.VERIFIED })
        val cmp = r.findings.single { it.code == "COMPARISON_FALSE" }
        assertTrue(cmp.message, cmp.message.contains("Deep-layer bulk shear") && cmp.message.contains("27 kt (NOAA GFS)") && cmp.message.contains("higher"))
        assertEquals(Severity.REVIEW, cmp.severity)
        assertFalse("CAPE 1950 > 1280 is correct", r.findings.any { it.code == "COMPARISON_FALSE" && it.message.contains("CAPE") })
        val notes = codes(r, Severity.NOTE)
        assertTrue(notes.toString(), notes.containsAll(listOf("WORDING", "CIN_AS_SUPPORT", "SHEAR_AS_LIMIT", "REGIONAL_PLACE_NOT_NAMED", "SECTION_NOT_CONDITIONAL", "SHEAR_LAYER_NOT_NAMED")))
        assertTrue(r.findings.first { it.code == "WORDING" }.message.contains("not universal meteorological boundaries"))
        assertFalse(codes(r).contains("REGIONAL_AS_LOCAL"))
        assertTrue(r.needsReview)
    }

    @Test fun comparisonsCorrectFalseAmbiguousRoundingAndLayers() {
        val s = AiScenarios.TOOWOOMBA_336.snapshot()
        val ok = ClaimCheck.check("Uncertainty: Regional ECMWF at Gatton shows higher CAPE (1950 J/kg) but weaker deep-layer shear (21 kt) than GFS at Toowoomba.", s)
        dump("comparison correct", ok)
        assertTrue(ok.findings.none { it.code.startsWith("COMPARISON") })
        // Unit conversion: 40 km/h is about 21.6 kt, weaker than 27 kt.
        assertTrue(ClaimCheck.check("Uncertainty: ECMWF at Gatton has weaker deep-layer shear (40 km/h) than GFS at Toowoomba (27 kt).", s).findings.none { it.code.startsWith("COMPARISON") })
        // Same layer, false direction: GFS 2 kt is not stronger than ECMWF 8 kt.
        assertTrue(codes(ClaimCheck.check("Uncertainty: GFS at Toowoomba has stronger 10 m–850 hPa shear than ECMWF at Gatton.", s)).contains("COMPARISON_FALSE"))
        // Different layers are never compared as one quantity.
        val layers = ClaimCheck.check("Conditional organisation: Deep-layer shear of 27 kt is stronger than the low-level shear of 2 kt.", s)
        assertTrue(codes(layers, Severity.NOTE).contains("SHEAR_LAYERS_COMPARED")); assertFalse(codes(layers).contains("COMPARISON_FALSE"))
        // Ambiguous scope: a local model compared with nothing named is a note, not a conflict.
        val amb = ClaimCheck.check("Supporting factors: ECMWF shows higher CAPE.", AiScenarios.FF98_ALL_MODELS.snapshot())
        assertTrue(codes(amb, Severity.NOTE).contains("COMPARISON_AMBIGUOUS")); assertFalse(codes(amb).contains("COMPARISON_FALSE"))
        // Within rounding: UKMO 20.1 kt vs GFS 21.0 kt.
        val round = ClaimCheck.check("Uncertainty: UK Met Office at Ipswich has stronger deep-layer shear than GFS at Gatton.", AiScenarios.TOOWOOMBA_7368.snapshot())
        dump("rounding", round)
        assertTrue(codes(round, Severity.NOTE).contains("COMPARISON_WITHIN_ROUNDING")); assertFalse(codes(round).contains("COMPARISON_FALSE"))
        assertFalse("a comparative is not a level word", round.findings.any { it.code == "WORDING" })
        // Idioms are not comparisons of a parameter.
        assertTrue(ClaimCheck.check("Conditional hazards: The freezing level of 4102 m makes large hail less likely if storms form.", s).findings.none { it.code.startsWith("COMPARISON") })
        // An observation-to-forecast contrast whose direction is right passes.
        assertTrue(ClaimCheck.check("Supporting factors: The current dew point of 19.1 °C is lower than the 20.1 °C forecast for Monday evening.", s).findings.none { it.code == "COMPARISON_FALSE" })
    }

    @Test fun descriptorsAfterValuesAreHeuristicNotes() {
        val s = AiScenarios.TOOWOOMBA_336.snapshot()
        val r = ClaimCheck.check("Limiting factors: Deep-layer shear is 27 kt, which is significant, so it may limit organisation.", s)
        assertTrue(r.findings.any { it.code == "WORDING" && it.severity == Severity.NOTE })
        assertFalse(r.needsReview)
        assertFalse(ClaimCheck.check("Limiting factors: Deep-layer shear is 27 kt, which is moderate, so it may limit organisation.", s).findings.any { it.code == "WORDING" })
    }

    @Test fun cinAndShearRoles() {
        val s = AiScenarios.TOOWOOMBA_336.snapshot()
        assertTrue(codes(ClaimCheck.check("Supporting factors: CAPE of 1280 J/kg and CIN of 30 J/kg suggest convection is possible.", s), Severity.NOTE).contains("CIN_AS_SUPPORT"))
        assertFalse(codes(ClaimCheck.check("Supporting factors: CIN of 30 J/kg is weak, so little inhibition stands in the way.", s), Severity.NOTE).contains("CIN_AS_SUPPORT"))
        val org = ClaimCheck.check("Limiting factors: Modest deep-layer shear of 27 kt may limit storm organisation and longevity.", s)
        assertFalse(codes(org, Severity.NOTE).contains("SHEAR_AS_LIMIT")); assertFalse(codes(org, Severity.NOTE).contains("SHEAR_INITIATION"))
        assertTrue(codes(ClaimCheck.check("Limiting factors: Deep-layer shear of 27 kt limits storms.", s), Severity.NOTE).contains("SHEAR_AS_LIMIT"))
    }

    @Test fun regionalNamingCompletenessVersusExplicitMisattribution() {
        val s = AiScenarios.TOOWOOMBA_336.snapshot()
        val generic = ClaimCheck.check("Uncertainty: ECMWF shows CAPE of 1950 J/kg elsewhere.", s)
        assertTrue(codes(generic, Severity.NOTE).contains("REGIONAL_PLACE_NOT_NAMED")); assertFalse(generic.needsReview)
        val explicit = ClaimCheck.check("Supporting factors: Toowoomba has CAPE of 1950 J/kg.", s)
        assertTrue(explicit.findings.any { it.code == "REGIONAL_AS_LOCAL" && it.message.contains("as if it applied to Toowoomba") })
        assertFalse(ClaimCheck.check("Uncertainty: ECMWF at Gatton shows CAPE of 1950 J/kg, a lowland point 30 km away.", s).findings.any { it.code.startsWith("REGIONAL") })
    }

    @Test fun conditionalSectionsAndCompleteness() {
        val s = AiScenarios.TOOWOOMBA_336.snapshot()
        val good = """
            Supporting factors: GFS gives CAPE of 1280 J/kg at Toowoomba and precipitable water of 45 mm, which could support heavy showers.
            Limiting factors: CIN of 30 J/kg (sign as supplied) may delay initiation, and a 5.9 °C/km lapse rate is modest.
            Conditional organisation: If storms form, deep-layer shear of 27 kt could support some organisation; 10 m–850 hPa shear of 2 kt gives little support for rotation.
            Conditional hazards: If storms form, heavy rain is the main risk given the moist column.
            Uncertainty: Only one local model, so there is no local comparison; ECMWF at Gatton has higher CAPE (1950 J/kg) but weaker deep-layer shear (21 kt). True 0-1 km shear is missing, not unfavourable.
        """.trimIndent()
        val r = ClaimCheck.check(good, s)
        dump("336 interpreted", r)
        assertFalse(r.findings.joinToString { it.message }, r.needsReview)
        assertFalse(codes(r, Severity.NOTE).contains("SECTION_NOT_CONDITIONAL"))
        assertFalse(codes(r, Severity.NOTE).contains("COMPARISON_FALSE"))
    }

    @Test fun shearTerminologyAndLayerDepthFromGeopotential() {
        val s = AiScenarios.TOOWOOMBA_336.snapshot()
        assertTrue(s.prompt.contains("10 m–850 hPa SHEAR 2 kt"))
        assertTrue(s.prompt.contains("10 m–850 hPa shear = bulk vector shear from 10 m to the 850 hPa level, variable height above ground, never true 0-1 km shear"))
        assertFalse(s.prompt.contains("LOW-LEVEL SHEAR")); assertFalse(Regex("0-1 km[^,)]*=").containsMatchIn(s.prompt))
        val sev = JSONObject(AiScenarios.TOOWOOMBA_336.severe.toString())
        sev.getJSONArray("evidence").getJSONObject(0).getJSONObject("aligned").getJSONObject("low_level_shear").put("method", "10 m to 850 hPa vector difference over 0.9 km above ground")
        val d = SnapshotBuilder.build("toowoomba", "Toowoomba", AiScenarios.TOOWOOMBA_336.observations, sev, AiScenarios.TOOWOOMBA_336.frozenNow, scenario = "x")
        assertTrue(d.prompt.contains("10 m–850 hPa SHEAR (layer about 0.9 km deep) 2 kt"))
        assertTrue(Evidence.text(d).contains("10 m–850 hPa bulk vector shear [variable height above ground (to the 850 hPa level); NOT true 0-1 km shear]: 2 kt (3.4 km/h) · approximation"))
    }

    @Test fun promptAsksForInitiationVersusOrganisationAndMissingVersusUnfavourable() {
        for (sc in AiScenarios.ALL) {
            val p = sc.snapshot().prompt
            assertTrue(sc.key, p.contains("Keep initiation (whether storms start) separate from organisation (how they behave if they form); state organisation and hazards as conditional on storms forming."))
            assertTrue(sc.key, p.contains("Explain what the strongest ingredients mean; mention precipitable water and lapse rates when relevant."))
            assertTrue(sc.key, p.contains("Say whether evidence is missing or unfavourable; they differ."))
            assertTrue(sc.key, p.length <= SnapshotBuilder.MAX_PROMPT)
            println("PROMPT ${sc.key}: ${p.length} chars; local ${sc.snapshot().models.size}, regional in prompt ${sc.snapshot().regionalInPrompt}")
        }
        assertTrue(AiScenarios.TOOWOOMBA_336.snapshot().prompt.contains("name the place each time"))
    }
}
