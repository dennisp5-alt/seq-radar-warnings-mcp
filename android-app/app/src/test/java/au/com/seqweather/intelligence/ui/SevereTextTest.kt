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
}
