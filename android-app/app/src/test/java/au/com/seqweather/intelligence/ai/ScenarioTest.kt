package au.com.seqweather.intelligence.ai

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Items 1, 3, 4, 5, 6 on frozen and hypothetical snapshots: structure, alignment, typed rejection, prompt, evidence. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ScenarioTest {
    @Test fun ff98ReplaySeparatesShearLayersAndStatesTheTimeAndPointDifference() {
        val s = AiScenarios.FF98_REPLAY.snapshot()
        println(s.prompt); println(Evidence.text(s))
        assertEquals(listOf("ECMWF IFS 0.25°", "NOAA GFS"), s.models.map { it.label })
        val e = s.models[0]; val g = s.models[1]
        assertEquals(37.8, e.value(Param.DEEP_SHEAR)!!.value, 1e-9); assertEquals(6.0, e.value(Param.LOW_SHEAR)!!.value, 1e-9)
        assertEquals("approximation", e.value(Param.LOW_SHEAR)!!.kind)
        assertTrue(s.prompt.contains("DEEP-LAYER SHEAR, 0-6 km bulk = 20 kt (38 km/h, calculated)"))
        assertTrue(s.prompt.contains("LOW-LEVEL SHEAR, approx. 10 m-850 hPa (about 0-1.5 km, not 0-1 km) = 3 kt (6 km/h, approximation)"))
        assertTrue(s.prompt.contains("DEEP-LAYER SHEAR, 0-6 km bulk = 23 kt (43 km/h, calculated)"))
        assertTrue(s.prompt.contains("= 2 kt (3 km/h, approximation)"))
        val a = s.alignment!!
        assertFalse(a.aligned); assertFalse(a.samePoint); assertEquals(2.0, a.hoursApart!!, 1e-9)
        assertTrue(a.text, a.text.contains("Valid times NOT aligned: ECMWF valid Sun 27 Dec 20:00 AEST, NOAA GFS valid Sun 27 Dec 18:00 AEST (2 h earlier)"))
        assertTrue(a.text, a.text.contains("NOAA GFS at Caboolture (grid 40 km from Mooloolah Valley)"))
        assertEquals(39.5, g.distanceKm!!, 0.1)
        assertTrue(s.prompt.contains("Comparison: Valid times NOT aligned"))
        assertTrue(s.summary.contains("times differ by 2 h"))
        assertTrue(s.prompt.startsWith("TEST SCENARIO \"Frozen replay of snapshot ff98c4b6 (26 Dec 2026 data)\" (not live data)"))
        assertTrue(s.id.startsWith("T-"))
        assertTrue(s.prompt.length <= SnapshotBuilder.MAX_PROMPT)
    }

    @Test fun alignmentPrefersTheSameValidTimeAndPoint() {
        val s = AiScenarios.FF98_ALL_MODELS.snapshot()
        println(s.prompt)
        assertEquals(listOf("ECMWF IFS 0.25°", "DWD ICON Global"), s.models.map { it.label })
        assertTrue(s.alignment!!.aligned && s.alignment!!.samePoint)
        assertTrue(s.prompt.contains("Valid times aligned: ECMWF and DWD ICON Global both valid Sun 27 Dec 20:00 AEST. Same point: Mooloolah Valley."))
        assertTrue(s.prompt.contains("Not included: NOAA GFS (valid 18:00 AEST at Caboolture), UK Met Office Global 10 km (valid 18:00 AEST at Caboolture)."))
        assertTrue(s.prompt.contains("Precipitable water not available"))
        assertTrue(s.missing.contains("Precipitable water (DWD ICON Global)"))
        assertEquals(2, s.models.size)
        assertTrue(s.prompt.length <= SnapshotBuilder.MAX_PROMPT)
    }

    @Test fun everyScenarioRejectsTypedMeasurementsAndNeverCallsLowLevelShearZeroToOneKm() {
        for (sc in AiScenarios.ALL) {
            val s = sc.snapshot()
            assertNull(sc.key, s.typedJson)
            assertTrue(sc.key, s.typedReason.contains("no 0-1 km bulk shear"))
            assertFalse(sc.key, s.prompt.contains("shear_0_1km"))
            assertFalse(sc.key, Regex("0-1 km[^,)]*=").containsMatchIn(s.prompt))
            assertTrue(sc.key, s.prompt.contains("not 0-1 km"))
            assertTrue(sc.key, s.prompt.length <= SnapshotBuilder.MAX_PROMPT)
            assertEquals(sc.key, 2, s.models.size)
            assertTrue(sc.key, s.scenario != null && s.prompt.startsWith("TEST SCENARIO"))
        }
    }

    @Test fun stableScenarioStatesTheFiveHourDifferenceAndTheWarning() {
        val s = AiScenarios.STABLE_WARNING.snapshot()
        assertEquals(1, s.warnings.matched)
        assertTrue(s.prompt.contains("1 matched; feed text: \"TEST: Severe Weather Warning for damaging winds.\""))
        assertTrue(s.alignment!!.text.contains("(5 h earlier)"))
        assertTrue(s.alignment!!.text.contains("Points differ"))
    }

    @Test fun promptAsksForFiveSectionsAndTheObservationComparison() {
        val p = AiScenarios.STRONG_DEEP_WEAK_LOW.snapshot().prompt
        assertTrue(p.contains("TASK: Plain text, at most 100 words, five short sections with these headings: Ingredients: Conditional organisation: Hazards: Limiting factors: Uncertainty:"))
        assertTrue(p.contains("Compare the measured observation with the models' 2 m values."))
        assertTrue(p.contains("Deep-layer shear and low-level shear are different quantities; never call one the other."))
        assertTrue(p.contains("DEEP-LAYER SHEAR, 0-6 km bulk = 54 kt (100 km/h, calculated)"))
        assertTrue(p.contains("LOW-LEVEL SHEAR, approx. 10 m-850 hPa (about 0-1.5 km, not 0-1 km) = 4 kt (7 km/h, approximation)"))
    }

    @Test fun evidenceIsRenderedFromStructuredValuesWithLayersAndUnits() {
        val t = Evidence.text(AiScenarios.FF98_REPLAY.snapshot())
        assertTrue(t.startsWith("Evidence used (app data, not AI) — TEST SCENARIO"))
        assertTrue(t.contains("Deep-layer bulk shear [0-6 km above ground: 10 m wind vs wind at 6 km]: 20 kt (37.8 km/h) · calculated"))
        assertTrue(t.contains("Approximate low-level shear [10 m to 850 hPa, about 0-1.5 km above ground; NOT 0-1 km bulk shear]: 3 kt (6 km/h) · approximation"))
        assertTrue(t.contains("CIN [sign as supplied by the provider]: not available"))
        assertTrue(t.contains("NOAA GFS (deterministic) · run Fri 25 Dec 22:00 AEST · valid Sun 27 Dec 18:00 AEST · lead 44 h · point Caboolture · grid -27.120,152.930 (21 m) · 40 km from Mooloolah Valley"))
        assertTrue(t.contains("Measured dew point [weather station, measured]: 19.9 °C · measured"))
        assertTrue(t.contains("Measured wind [weather station, measured]: NW 9 km/h · measured"))
    }
}
