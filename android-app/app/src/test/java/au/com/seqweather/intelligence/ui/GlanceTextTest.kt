package au.com.seqweather.intelligence.ui

import org.junit.Assert.*
import org.junit.Test

class GlanceTextTest {
    @Test fun bomTemperaturesLeadAndMissingValuesAreNotZero() {
        assertEquals("BOM: min 17°, max 27°. Warmest around 2 pm in the models.",
            GlanceText.temperatureLine(17, 27, 28, "Warmest around 2 pm in the models."))
        assertEquals("Models: around 28° at warmest.", GlanceText.temperatureLine(null, null, 28, null))
        assertEquals("Temperature guidance unavailable.", GlanceText.temperatureLine(null, null, null, null))
        assertNull(GlanceText.tempRange(null, null))
        assertEquals("Up to 27°", GlanceText.tempRange(null, 27))
    }
    @Test fun activeWarningsStayFirstAndProminent() {
        val lines = GlanceText.stormLines("BOM forecasts thunderstorms.", null, 2, "Mon afternoon (midday–6 pm)", 1)
        assertTrue(lines[0].second)
        assertTrue(lines[0].first.contains("takes precedence"))
        assertEquals("BOM forecasts thunderstorms.", lines[1].first)
    }
    @Test fun experimentalAssessmentIsSupplementaryAndNeverAChance() {
        val lines = GlanceText.stormLines("BOM does not mention thunderstorms.", "No storm ingredients in the models for this period.", 2, null, 0)
        assertFalse(lines.any { it.second })
        val exp = lines.last().first
        assertTrue(exp.startsWith("Experimental assessment"))
        assertFalse(exp.contains("%"))
        assertEquals(listOf("BOM forecast unavailable."), GlanceText.stormLines(null, null, null, null, 0).map { it.first })
    }
    @Test fun feelsLikeOnlyWhenBomSuppliesIt() {
        assertNull(GlanceText.feelsLike(null))
        assertEquals("24.3", GlanceText.feelsLike(24.3))
    }

    @Test fun hourlySymbolsNeverOverstate() {
        assertEquals(GlanceText.Symbol.STORM, GlanceText.hourSymbol(90, 2.0, 3, 3, 2, false))
        assertEquals(GlanceText.Symbol.RAIN, GlanceText.hourSymbol(90, 2.0, 3, 3, 1, false))
        assertEquals(GlanceText.Symbol.CLEAR_NIGHT, GlanceText.hourSymbol(5, 0.0, 0, 3, 0, true))
        assertEquals(GlanceText.Symbol.SUN, GlanceText.hourSymbol(5, 0.0, 0, 3, 0, false))
        assertEquals(GlanceText.Symbol.UNKNOWN, GlanceText.hourSymbol(null, 0.0, 0, 3, 0, false))
        assertEquals(GlanceText.Symbol.UNKNOWN, GlanceText.hourSymbol(50, null, 0, 0, 0, false))
    }
    @Test fun rainCellsShowMedianAndWettestModel() {
        assertEquals("–", GlanceText.rainCell(null, null))
        assertEquals("0", GlanceText.rainCell(0.0, 0.1))
        assertEquals("0 (2.5)", GlanceText.rainCell(0.0, 2.5))
        assertEquals("1.5 (6)", GlanceText.rainCell(1.5, 6.0))
        assertEquals("2", GlanceText.rainCell(2.0, 2.5))
        assertEquals("1–6 mm across models", GlanceText.amountRange(1.0, 6.0))
        assertNull(GlanceText.amountRange(Double.NaN, 2.0))
    }

    private fun day(date: String, from: String, to: String, org: Int?, label: String?) =
        GlanceText.SevereDay(date, from, to, null, org, label)
    @Test fun severeAssessmentAppearsOnlyOnTheDayItIsValidFor() {
        // 16 Nov 2026 07:00 AEST = 15 Nov 21:00 UTC. Monday's entry must never be picked for Tuesday.
        val mon = day("2026-11-16", "2026-11-15T21:00:00.000Z", "2026-11-16T14:00:00.000Z", 2, "Mon afternoon (midday–6 pm)")
        val tue = day("2026-11-17", "2026-11-16T14:00:00.000Z", "2026-11-17T14:00:00.000Z", 0, null)
        assertEquals(mon, GlanceText.severeForDay(listOf(mon, tue), "2026-11-16"))
        assertEquals(tue, GlanceText.severeForDay(listOf(mon, tue), "2026-11-17"))
        assertNull("no entry for Tuesday: nothing, not Monday's", GlanceText.severeForDay(listOf(mon), "2026-11-17"))
        // A mislabelled entry whose times are Monday's is not used for Tuesday even if its label says Tuesday.
        val wrong = day("2026-11-17", "2026-11-15T21:00:00.000Z", "2026-11-16T14:00:00.000Z", 3, "Tue afternoon")
        assertEquals(wrong, GlanceText.severeForDay(listOf(wrong), "2026-11-16"))
        assertNull(GlanceText.severeForDay(listOf(wrong), "2026-11-17"))
        assertNull(GlanceText.severeForDay(listOf(mon), "not a date"))
    }
    @Test fun rainSince9amWordingFollowsTheReset() {
        assertEquals("Rain since 9 am yesterday", GlanceText.rainSinceLabel(7))
        assertEquals("Rain since 9 am", GlanceText.rainSinceLabel(9))
        assertEquals("Rain since 9 am", GlanceText.rainSinceLabel(23))
    }
    @Test fun bomFiguresLeaveOutMissingValues() {
        assertEquals("Min 17° · Max 28° · 80% chance of rain (BOM, whole day) · rainfall 1 to 15 mm", GlanceText.bomFigures(17, 28, 80, "1 to 15 mm"))
        assertEquals("Max 24°", GlanceText.bomFigures(null, 24, null, null))
        assertEquals("BOM figures unavailable.", GlanceText.bomFigures(null, null, null, null))
    }

    @Test fun noDoubledWordingOrIssueTimePrefixes() {
        val lines = GlanceText.stormLines("BOM forecasts thunderstorms.", "Models agree storm ingredients are present, mainly early afternoon.", null, null, 0)
        assertEquals("Models agree storm ingredients are present, mainly early afternoon.", lines[1].first)
        assertEquals("Models: something else", GlanceText.stormLines(null, "something else", null, null, 0)[1].first)
        assertEquals("Minor Flood Warning for the Upper Condamine River", GlanceText.cleanTitle("15/12:21 EST Minor Flood Warning for the Upper Condamine River"))
        assertEquals("Severe Thunderstorm Warning", GlanceText.cleanTitle("Severe Thunderstorm Warning"))
        assertEquals("20°", GlanceText.tempRange(20, 20))
    }

    @Test fun feedTitlesWithLineBreaksAreTidied() {
        assertEquals("Severe Thunderstorm Warning", GlanceText.cleanTitle("16/12:32 EST\n                Severe Thunderstorm Warning\n  "))
    }
}
