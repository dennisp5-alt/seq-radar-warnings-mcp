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
        val lines = GlanceText.stormLines("BOM town forecast: “Partly cloudy.” Thunderstorms not mentioned.", "Models (ECMWF, GFS and ICON) show limited storm support at this grid point: no hour with both CAPE ≥ 500 J/kg and rain. That does not rule out storms.", 2, null, 0)
        assertFalse(lines.any { it.second })
        val exp = lines.last().first
        assertTrue(exp.startsWith("Experimental regional assessment"))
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

    // 21 Nov 2026: Toowoomba "Possible shower", district "chance of a thunderstorm", routine models with instability
    // but no trigger, experimental organised class 1. Outlook reconciles; sources stay separate; detail is optional.
    @Test fun townAndDistrictLinesAndLegitimateDisagreementAreExplained() {
        val bomLines = listOf(
            "BOM Toowoomba town forecast (issued 11:43 am): “Possible shower.” Thunderstorms not mentioned.",
            "BOM Darling Downs and Granite Belt district forecast (issued 11:43 am): “The chance of a thunderstorm in the afternoon and evening.”",
            "The town forecast does not mention thunderstorms but the district forecast does. The district forecast covers the whole district, so it does not say whether storms will reach Toowoomba.")
        val models = "ECMWF and UKMO show some atmospheric instability (up to 1020 J/kg); GFS and ICON show little. The routine storm trigger (CAPE ≥ 500 J/kg with rain ≥ 0.5 mm in the same hour) is not met in any model, so thunderstorm development remains uncertain."
        val scales = GlanceText.scalesLine("Toowoomba", "Darling Downs and Granite Belt", listOf("Toowoomba", "Dalby", "Millmerran", "Warwick", "Gatton", "Ipswich"))
        val s = GlanceText.stormSection(bomLines.joinToString(" "), models, 1, "until 6 pm", 0, bomLines = bomLines, modelsStatus = "instability_only",
            where = listOf("Toowoomba", "Millmerran"), developmentLevel = 1, bomStatus = "district_only", place = "Toowoomba", scales = scales,
            warningStatus = "Official warnings: none found for Toowoomba in the BOM feeds checked at 2:40 pm AEST. A general chance of thunderstorms is not a warning, and no warning does not mean storms cannot develop.")
        assertTrue(s.alert!!.startsWith("Official warnings: none found"))
        assertFalse(s.alertStrong)
        assertEquals("Routine forecast models show limited agreement on thunderstorm development. The experimental regional assessment identifies some supportive atmospheric conditions, mainly until 6 pm. Isolated storms remain possible, but confidence in development at Toowoomba is limited.", s.summary)
        assertEquals(bomLines, s.official)
        assertTrue("routine and experimental lines move to detail when the outlook sums them up", s.shown.isEmpty())
        assertEquals(models, s.details[0])
        assertTrue(s.details[1].startsWith("Experimental regional assessment: some ingredients for organised storms"))
        assertTrue(s.details[1].contains("Most support near Toowoomba, Millmerran."))
        assertEquals(GlanceText.WHY_DIFFERENT, s.details[2])
        assertTrue(s.details[3].startsWith("Scales: BOM town forecast (Toowoomba); BOM district forecast (the whole Darling Downs and Granite Belt district)"))
        assertTrue(s.details[3].endsWith("None is a forecast for a particular suburb or street."))
        val all = listOfNotNull(s.alert, s.summary) + s.official + s.details
        assertFalse("never says there are no storm ingredients", all.any { it.contains("No storm ingredients") })
        assertFalse(all.any { it.contains("%") })
        assertFalse("never turned into a warning", s.summary!!.contains("warning", ignoreCase = true))
    }
    @Test fun noOutlookSentenceWhenTheChecksDoNotNeedReconciling() {
        val calm = GlanceText.stormSection(null, "Current model guidance shows limited support for thunderstorm development: CAPE stays below 500 J/kg in ECMWF, GFS, ICON and UKMO at this grid point.",
            0, null, 0, modelsStatus = "limited", developmentLevel = 0)
        assertNull(calm.summary)
        assertEquals(2, calm.shown.size)
        assertFalse(calm.details.contains(GlanceText.WHY_DIFFERENT))
        val agree = GlanceText.stormSection(null, "Models agree storm ingredients are present, mainly late afternoon.", 1, null, 0, modelsStatus = "ingredients", developmentLevel = 1)
        assertNull(agree.summary)
    }
    @Test fun experimentalPeriodNeverShowsHoursAlreadyGone() {
        assertEquals("Sat afternoon (midday–6 pm)", GlanceText.periodNow("Sat afternoon (midday–6 pm)", "2026-11-21T12:00", "2026-11-21T18:00", "2026-11-21T09:00"))
        assertEquals("until 6 pm", GlanceText.periodNow("Sat afternoon (midday–6 pm)", "2026-11-21T12:00", "2026-11-21T18:00", "2026-11-21T15:45"))
        assertEquals("until midnight", GlanceText.periodNow("Sat evening", "2026-11-21T18:00", "2026-11-22T00:00", "2026-11-21T20:10"))
        assertNull(GlanceText.periodNow("Sat afternoon (midday–6 pm)", "2026-11-21T12:00", "2026-11-21T18:00", "2026-11-21T18:30"))
        assertEquals("Sat afternoon", GlanceText.periodNow("Sat afternoon", null, null, "2026-11-21T15:45"))
    }
    @Test fun missingModelDataIsNeverReadAsNoRisk() {
        val lines = GlanceText.stormLines(null, "Insufficient model data to judge storm ingredients: no model supplied instability (CAPE) for this period.",
            null, null, 0, modelsStatus = "insufficient_data", severeInsufficient = true).map { it.first }
        assertEquals("BOM forecast unavailable.", lines[0])
        assertTrue(lines[1].startsWith("Insufficient model data"))
        assertTrue(lines[2].startsWith("Experimental regional assessment: insufficient model data"))
        assertFalse("no 'why these differ' without two assessments", lines.contains(GlanceText.WHY_DIFFERENT))
    }
    @Test fun issueTimeShowsItsAgeAndDay() {
        val now = java.time.OffsetDateTime.parse("2026-11-21T14:44:00+10:00").toInstant().toEpochMilli()
        assertEquals("BOM Toowoomba town forecast · issued 11:43 am · 3 h ago", GlanceText.issuedLine("Toowoomba", "2026-11-21T11:43:00+10:00", now))
        assertEquals("BOM Toowoomba town forecast · issued Fri 3:10 pm · 23 h ago", GlanceText.issuedLine("Toowoomba", "2026-11-20T15:10:00+10:00", now))
        assertEquals("BOM town forecast · issued 2:30 pm · 14 min ago", GlanceText.issuedLine(null, "2026-11-21T14:30:00+10:00", now))
        assertNull(GlanceText.issuedLine("Toowoomba", null, now))
    }
}
