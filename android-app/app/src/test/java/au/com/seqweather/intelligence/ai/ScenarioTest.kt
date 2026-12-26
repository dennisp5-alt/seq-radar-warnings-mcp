package au.com.seqweather.intelligence.ai

import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Local/regional model selection, observation timing, typed rejection, prompt and evidence, on frozen and hypothetical snapshots. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class ScenarioTest {
    @Test fun toowoombaReplaySendsOneLocalModelAndIpswichOnlyAsRegional() {
        val s = AiScenarios.TOOWOOMBA_CE6D.snapshot()
        println(s.prompt); println(Evidence.text(s))
        assertEquals(listOf("NOAA GFS"), s.models.map { it.label })
        assertEquals(listOf("Ipswich"), s.regional.map { it.point })
        assertEquals(79.0, s.regional[0].distanceKm!!, 1.0)
        assertTrue(s.prompt.contains("LOCAL MODEL for Toowoomba"))
        assertTrue(s.prompt.contains("Comparison: Only one local model (NOAA GFS) at Toowoomba: no local multi-model comparison."))
        assertTrue(s.prompt.contains("REGIONAL SUPPORTING EVIDENCE (other places; NOT values for Toowoomba and NOT local model agreement):"))
        assertTrue(s.prompt.contains("REGIONAL ECMWF IFS 0.25° at Ipswich, 79 km away (elevation 39 m vs local 598 m), run Fri 25 Dec 22:00 AEST, valid Mon 28 Dec 00:00 AEST (lead 50 h):"))
        assertTrue(s.prompt.contains("CAPE 1040 J/kg; CIN not available; 2 m temperature 21.8 °C; 2 m dew point 21.8 °C; precipitable water 32 mm; DEEP-LAYER SHEAR (0-6 km) 24 kt; 10 m–850 hPa SHEAR 7 kt; freezing level 4795 m; 700-500 hPa lapse rate 5.9 °C/km"))
        assertFalse("no full Ipswich model block", s.prompt.contains("MODEL ECMWF"))
        val t = s.obsTiming!!
        assertFalse(t.comparable); assertEquals(41.0, t.hoursToValid!!, 0.01)
        assertTrue(s.prompt.contains("Observation timing: CURRENT conditions only: the observation is 41 h before the local forecast valid time (Mon 28 Dec 02:00 AEST)."))
        assertTrue(s.prompt.contains("Treat the observation as current conditions only; never use it to judge a forecast."))
        assertTrue(s.prompt.contains("never treat them as local model agreement"))
        assertTrue(s.summary.contains("1 local model") && s.summary.contains("1 regional"))
        assertTrue(s.prompt.length <= SnapshotBuilder.MAX_PROMPT)
        val ev = Evidence.text(s)
        assertTrue(ev.contains("Local · NOAA GFS (deterministic)") && ev.contains("grid -27.589,151.992 · elevation 598 m"))
        assertTrue(ev.contains("Regional supporting evidence (other places; not local values, not local model agreement)"))
        assertTrue(ev.contains("Regional · ECMWF IFS 0.25° (deterministic) · run Fri 25 Dec 22:00 AEST · valid Mon 28 Dec 00:00 AEST · lead 50 h · point Ipswich · grid -27.500,152.750 · elevation 39 m · 79 km from Toowoomba"))
        assertTrue(ev.contains("Timing: CURRENT conditions only"))
    }

    @Test fun w12ReplayKeepsEcmwfLocalAndCabooltureRegional() {
        val s = AiScenarios.FF98_REPLAY.snapshot()
        println(s.prompt)
        assertEquals(listOf("ECMWF IFS 0.25°"), s.models.map { it.label })
        assertEquals(listOf("Caboolture"), s.regional.map { it.point })
        assertTrue(s.prompt.contains("DEEP-LAYER SHEAR (0-6 km) 20 kt"))
        assertTrue(s.prompt.contains("10 m–850 hPa SHEAR 3 kt"))
        assertTrue(s.prompt.contains("NOAA GFS at Caboolture, 40 km away"))
        assertFalse(s.obsTiming!!.comparable); assertEquals(36.0, s.obsTiming!!.hoursToValid!!, 0.01)
        assertTrue(s.prompt.startsWith("TEST SCENARIO \"Frozen replay of snapshot ff98c4b6 (26 Dec 2026 data)\" (not live data)"))
    }

    @Test fun multipleAlignedLocalModels() {
        val s = AiScenarios.FF98_ALL_MODELS.snapshot()
        println(s.prompt)
        assertEquals(listOf("ECMWF IFS 0.25°", "DWD ICON Global"), s.models.map { it.label })
        assertTrue(s.alignment!!.aligned)
        assertTrue(s.prompt.contains("Comparison: Valid times aligned: ECMWF and DWD ICON Global both valid Sun 27 Dec 20:00 AEST at Mooloolah Valley."))
        assertEquals(setOf("NOAA GFS", "UK Met Office Global 10 km"), s.regional.map { it.label }.toSet())
        assertTrue(s.regionalInPrompt in 0..2)
        assertEquals(s.regionalInPrompt > 0, s.prompt.contains("REGIONAL SUPPORTING EVIDENCE"))
        assertTrue(Evidence.text(s).contains("NOAA GFS (deterministic)") && Evidence.text(s).contains("UK Met Office Global 10 km (deterministic)"))
        assertTrue(s.prompt.contains("Precipitable water not available"))
        assertTrue(s.prompt.length <= SnapshotBuilder.MAX_PROMPT)
    }

    @Test fun localModelsWithDifferentValidTimes() {
        val s = AiScenarios.LOCAL_DIFFERENT_TIMES.snapshot()
        assertEquals(2, s.models.size); assertTrue(s.regional.isEmpty())
        assertFalse(s.alignment!!.aligned)
        assertTrue(s.alignment!!.text, s.alignment!!.text.contains("NOAA GFS valid Sun 27 Dec 17:00 AEST (3 h earlier), both at Test Valley"))
        assertTrue(s.summary.contains("times differ by 3 h"))
    }

    @Test fun observationCloseInTimeAndPlaceIsCompared() {
        val s = AiScenarios.OBS_MATCHED.snapshot()
        println(s.prompt)
        val t = s.obsTiming!!
        assertTrue(t.comparable); assertEquals(1.0, t.hoursToValid!!, 0.01)
        assertTrue(s.prompt.contains("within 1.0 h of ECMWF's valid time at the same place"))
        assertTrue(s.prompt.contains("Compare the measured observation with ECMWF's 2 m values."))
        // Configurable tolerance: with 0.5 h the same data is current context only.
        assertFalse(SnapshotBuilder.build("test", "Test Valley", AiScenarios.OBS_MATCHED.observations, AiScenarios.OBS_MATCHED.severe,
            AiScenarios.OBS_MATCHED.frozenNow, scenario = "x", obsMatchHours = 0.5).obsTiming!!.comparable)
    }

    @Test fun distantStationIsNotComparedEvenAtTheSameTime() {
        val obs = JSONObject(AiScenarios.OBS_MATCHED.observations.toString()).put("station_location", JSONObject().put("latitude", -27.6).put("longitude", 152.9))
        val s = SnapshotBuilder.build("test", "Test Valley", obs, AiScenarios.OBS_MATCHED.severe, AiScenarios.OBS_MATCHED.frozenNow, scenario = "x")
        assertFalse(s.obsTiming!!.comparable)
        assertTrue(s.obsTiming!!.text.contains("too far for a direct comparison"))
    }

    @Test fun noLocalModelMeansNoLocalComparison() {
        val sev = JSONObject(AiScenarios.TOOWOOMBA_CE6D.severe.toString())
        sev.put("evidence", JSONArray().put(sev.getJSONArray("evidence").getJSONObject(1)))   // Ipswich only
        val s = SnapshotBuilder.build("toowoomba", "Toowoomba", AiScenarios.TOOWOOMBA_CE6D.observations, sev, AiScenarios.TOOWOOMBA_CE6D.frozenNow, scenario = "x")
        assertTrue(s.models.isEmpty()); assertEquals(1, s.regional.size)
        assertTrue(s.prompt.contains("LOCAL MODELS: none. REGIONAL CONTEXT ONLY: no model values for Toowoomba itself"))
        assertTrue(s.missing.contains("local model values"))
    }

    @Test fun localEvidenceFromTheWorkerIsPreferredWhenPresent() {
        val sev = JSONObject(AiScenarios.TOOWOOMBA_CE6D.severe.toString())
        val ec = JSONObject(sev.getJSONArray("evidence").getJSONObject(1).toString())
        ec.getJSONObject("aligned").put("valid_time_aest", "2026-12-28T02:00")
        ec.put("grid", JSONObject().put("latitude", -27.5).put("longitude", 152.0).put("elevation_m", 640))
        sev.put("local_evidence", JSONObject().put("point", "Toowoomba").put("common_valid_aest", "2026-12-28T02:00")
            .put("models", JSONArray().put(sev.getJSONArray("evidence").getJSONObject(0)).put(ec)))
        val s = SnapshotBuilder.build("toowoomba", "Toowoomba", AiScenarios.TOOWOOMBA_CE6D.observations, sev, AiScenarios.TOOWOOMBA_CE6D.frozenNow, scenario = "x")
        assertEquals("local_evidence", s.localSource)
        assertEquals(listOf("Toowoomba", "Toowoomba"), s.models.map { it.point })
        assertTrue(s.alignment!!.aligned)
        assertTrue(s.prompt.contains("all at Toowoomba at a common valid hour"))
        assertEquals("evidence[] at other places stays regional", listOf("Ipswich"), s.regional.map { it.point })
    }

    @Test fun everyScenarioRejectsTypedMeasurementsAndNeverCallsLowLevelShearZeroToOneKm() {
        for (sc in AiScenarios.ALL) {
            val s = sc.snapshot()
            assertNull(sc.key, s.typedJson)
            assertTrue(sc.key, s.typedReason.contains("no 0-1 km bulk shear"))
            assertFalse(sc.key, s.prompt.contains("shear_0_1km"))
            assertFalse(sc.key, Regex("0-1 km[^,)]*=").containsMatchIn(s.prompt))
            assertTrue(sc.key, s.prompt.contains("never true 0-1 km shear"))
            assertTrue(sc.key, s.prompt.length <= SnapshotBuilder.MAX_PROMPT)
            assertTrue(sc.key, s.models.all { it.point == sc.placeLabel })
            assertTrue(sc.key, s.regional.none { it.point == sc.placeLabel })
            assertTrue(sc.key, s.scenario != null && s.prompt.startsWith("TEST SCENARIO"))
        }
    }

    @Test fun promptAsksForInterpretationNotRepetition() {
        val p = AiScenarios.STRONG_DEEP_WEAK_LOW.snapshot().prompt
        assertTrue(p.contains("Interpret, don't list; quote only numbers that support a point"))
        assertTrue(p.contains("five sections: Supporting factors: Limiting factors: Conditional organisation: Conditional hazards: Uncertainty:"))
        assertTrue(p.contains("Keep initiation (whether storms start) separate from organisation (how they behave if they form)"))
        assertTrue(p.contains("Under Uncertainty give missing information and conflicting guidance."))
        assertTrue(p.contains("never a decisive threshold"))
        assertTrue(p.contains("at most 120 words"))
        assertTrue(p.contains("DEEP-LAYER SHEAR (0-6 km) 54 kt"))
    }

    @Test fun stableScenarioShowsTheWarningAndKeepsTheRidgeRegional() {
        val s = AiScenarios.STABLE_WARNING.snapshot()
        assertEquals(1, s.warnings.matched)
        assertTrue(s.prompt.contains("1 matched; feed text: \"TEST: Severe Weather Warning for damaging winds.\""))
        assertEquals(1, s.models.size); assertEquals(listOf("Test Ridge"), s.regional.map { it.point })
        assertTrue(s.prompt.contains("at Test Ridge, 22 km away") || s.prompt.contains("at Test Ridge,"))
        assertTrue(s.prompt.contains("valid Sun 27 Dec 15:00 AEST"))
    }
}
