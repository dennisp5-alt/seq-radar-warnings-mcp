package au.com.seqweather.intelligence.ui

import org.junit.Assert.*
import org.junit.Test

class SevereTextTest {
    @Test fun missingInformationIsNeverShownAsLow() {
        assertEquals("Insufficient information", SevereText.levelLabel(null))
        assertEquals(0, SevereText.filledSegments(null))
        assertEquals(SevereText.Tone.MUTED, SevereText.tone(null))
        assertNotEquals(SevereText.levelLabel(0), SevereText.levelLabel(null))
    }
    @Test fun levelsMapToTheServiceScale() {
        assertEquals("Limited evidence", SevereText.levelLabel(0))
        assertEquals("Some supportive ingredients", SevereText.levelLabel(1))
        assertEquals("Elevated potential", SevereText.levelLabel(2))
        assertEquals("Strongly supportive environment", SevereText.levelLabel(3))
        assertEquals(1, SevereText.filledSegments(0))
        assertEquals(4, SevereText.filledSegments(3))
        assertEquals(4, SevereText.filledSegments(7))
    }
    @Test fun valueTypesAreNamedPlainly() {
        assertEquals("Model value", SevereText.typeLabel("direct"))
        assertEquals("Ensemble control run", SevereText.typeLabel("direct (ensemble control)"))
        assertEquals("Calculated", SevereText.typeLabel("calculated"))
        assertEquals("Approximation", SevereText.typeLabel("approximation"))
        assertEquals("Estimate", SevereText.typeLabel("estimated"))
        assertEquals("Observed", SevereText.typeLabel("observed"))
        assertEquals("Not available", SevereText.typeLabel("unavailable"))
        assertEquals("Not available", SevereText.typeLabel(null))
        assertEquals("Ensemble control (fallback)", SevereText.sourceKindLabel("ensemble_control_fallback"))
    }
    @Test fun timesAreShownInBrisbane() {
        // 19:30 UTC Sunday is 5:30 am Monday in Brisbane.
        assertEquals("Mon 5:30 AM AEST", SevereText.aestTime("2026-11-15T19:30:00Z"))
        assertEquals("unknown", SevereText.aestTime(null))
        assertEquals("unknown", SevereText.aestTime("not a time"))
        assertEquals("run time unknown", SevereText.runAgeText(null, null))
        assertTrue(SevereText.runAgeText(30.0, true).contains("older than expected"))
    }
    @Test fun noSkillIsClaimedWithoutASample() {
        assertTrue(SevereText.verificationHeadline(null, 0, 0).startsWith("No verified days yet"))
        assertTrue(SevereText.verificationHeadline("insufficient_sample", 12, 1).contains("Too few"))
        assertTrue(SevereText.verificationHeadline("enough_for_provisional_comparison", 60, 8).contains("provisional"))
        assertEquals("—", SevereText.ratio(null))
        assertEquals("0.67", SevereText.ratio(0.667))
    }

    @Test fun activeLocalWarningsIncludeSevereWeatherAndDropFinalOnes() {
        val w = listOf(
            SevereText.WarningItem("Severe Weather Warning", "heavy rainfall which may lead to flash flooding and damaging winds", true, "before_stated_expiry_not_independently_verified"),
            SevereText.WarningItem("Severe Thunderstorm Warning", "", true, "current_status_not_verified"),
            SevereText.WarningItem("Severe Thunderstorm Warning (FINAL)", "", true, "final_or_cancellation_notice"),
            SevereText.WarningItem("Flood Watch", "", false, "current_status_not_verified"),
            SevereText.WarningItem("Severe Thunderstorm Warning", "", true, "past_stated_expiry"))
        val active = SevereText.activeLocal(w)
        assertEquals(2, active.size)
        assertEquals("Severe weather", SevereText.warningKind(active[0].title, active[0].summary))
        assertEquals("Severe thunderstorm", SevereText.warningKind(active[1].title))
    }
    @Test fun aServiceNotYetDeployedIsExplained() {
        assertTrue(SevereText.feedError("HTTP 404 from weather service")!!.contains("not switched on yet"))
        assertEquals("Weather service timed out", SevereText.feedError("Weather service timed out"))
        assertNull(SevereText.feedError(null))
    }

    @Test fun supersededWarningsCollapseToTheNewestIssue() {
        val items = listOf(
            SevereText.WarningItem("Severe Thunderstorm Warning", "", true, "current_status_not_verified", "2026-11-15T10:29:00Z"),
            SevereText.WarningItem("Severe  thunderstorm warning", "", true, "current_status_not_verified", "2026-11-15T11:26:00Z"),
            SevereText.WarningItem("Severe Weather Warning", "damaging winds", true, "current_status_not_verified", "2026-11-15T11:21:00Z"),
            SevereText.WarningItem("Severe Thunderstorm Warning (CANCELLED)", "", true, "final_or_cancellation_notice", "2026-11-15T11:40:00Z"))
        val latest = SevereText.activeLocalLatest(items)
        assertEquals(2, latest.size)
        assertEquals("2026-11-15T11:26:00Z", latest[0].issuedUtc)
        assertEquals("BOM Severe thunderstorm warning + 1 more for this area", SevereText.bannerText(latest))
        assertNull(SevereText.bannerText(emptyList()))
    }
}
