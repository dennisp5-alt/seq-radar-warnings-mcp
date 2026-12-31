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

    private fun w(title: String, rel: String?, active: Boolean? = true, issued: String = "2026-11-16T04:00:00Z") =
        SevereText.WarningItem(title, "", rel == "possible_regional", "current_status_not_verified", issued, rel, active)
    @Test fun bannerSeparatesLocalFromPossibleRegional() {
        val flood = w("Minor Flood Warning for the Upper Condamine River", "possible_regional")
        val r = SevereText.banner(listOf(flood), true, "Toowoomba")!!
        assertEquals(SevereText.BannerKind.REGIONAL, r.kind)
        assertTrue(r.headline.startsWith("Possible regional warning:"))
        assertTrue(r.detail.contains("not verified for Toowoomba"))
        val local = SevereText.banner(listOf(flood, w("Severe Thunderstorm Warning", "inside_official_polygon")), true, "Toowoomba")!!
        assertEquals(SevereText.BannerKind.LOCAL, local.kind)
        assertTrue(local.detail.startsWith("Inside the official warning area"))
        val named = SevereText.banner(listOf(w("Severe Weather Warning", "town_named")), true, "Toowoomba")!!
        assertTrue(named.detail.startsWith("Toowoomba named in the warning"))
    }
    @Test fun inactiveOutsideAndUnmatchedWarningsShowNoBanner() {
        assertNull(SevereText.banner(listOf(w("Severe Thunderstorm Warning", "town_named", active = false)), true, "Toowoomba"))
        assertNull(SevereText.banner(listOf(w("Severe Thunderstorm Warning", "outside_official_polygon")), true, "Toowoomba"))
        assertNull(SevereText.banner(listOf(w("Heatwave Warning", "not_matched")), true, "Toowoomba"))
    }
    @Test fun feedFailureIsSaidPlainlyAndIssueTimesAreNotInvented() {
        val down = SevereText.banner(emptyList(), false, "Toowoomba")!!
        assertEquals(SevereText.BannerKind.FEED_DOWN, down.kind)
        assertTrue(down.detail.contains("not an all-clear"))
        val noTime = SevereText.banner(listOf(w("Severe Weather Warning", "town_named", issued = "")), true, "Toowoomba")!!
        assertTrue(noTime.detail.contains("issue time not given"))
    }

    @Test fun councilAreaCodesAreLocalButDistrictCodesStayUncertain() {
        val council = SevereText.banner(listOf(w("Severe Thunderstorm Warning for Greater Brisbane and Surrounds", "council_area_includes_place")), true, "Toowoomba")!!
        assertEquals(SevereText.BannerKind.LOCAL, council.kind)
        assertTrue(council.detail.startsWith("Official warning area includes the Toowoomba council area"))
        val district = SevereText.banner(listOf(w("Severe Thunderstorm Warning for Darling Downs and Granite Belt", "district_includes_place")), true, "Toowoomba")!!
        assertEquals(SevereText.BannerKind.REGIONAL, district.kind)
        assertTrue(district.detail.contains("may not reach Toowoomba"))
    }

    @Test fun modelShortNamesIncludeUkmo() {
        assertEquals("UKMO", SevereText.modelShort("ukmo_global_deterministic_10km"))
        assertEquals("ECMWF", SevereText.modelShort("ecmwf_ifs025"))
        assertEquals("other_model", SevereText.modelShort("other_model"))
    }

    @Test fun backtestLinesKeepOnlyDaysWithContext() {
        val lines = SevereText.backtestLines(listOf(
            Triple("2026-11-17", "ok", "thunder was reported near Wellcamp or Amberley airport on about 1 day in 4 (41 of 151)."),
            Triple("2026-11-18", "ok", "thunder was reported near Wellcamp or Amberley airport on about 5 days in 6 (51 of 60)."),
            Triple("2026-11-19", null, null),
            Triple("2027-06-01", "outside_tested_season", "The backtest covered October to March only.")
        ), today = "2026-11-17")
        assertEquals(listOf("Today", "Wednesday"), lines.map { it.day })
        assertTrue(lines[1].text.contains("51 of 60"))
    }

    @Test fun alsoPossibleOnlyWhenThereAreOtherEqualPeriods() {
        assertEquals(null, SevereText.alsoPossible(emptyList()))
        assertTrue(SevereText.alsoPossible(listOf("Mon (12 pm-6 pm)"))!!.startsWith("Equally supportive: Mon (12 pm-6 pm)."))
    }

    // A possibility of thunderstorms without an official warning, and a warning feed that could not be checked.
    @Test fun warningStatusIsNeverAnAllClear() {
        val none = SevereText.warningStatusLine(emptyList(), true, "Toowoomba", "2:40 pm", false)
        assertTrue(none.startsWith("Official warnings: none found for Toowoomba in the BOM feeds checked at 2:40 pm."))
        assertTrue(none.contains("no warning does not mean storms cannot develop"))
        val down = SevereText.warningStatusLine(emptyList(), false, "Toowoomba", null, false)
        assertTrue(down.contains("could not be checked") && down.contains("not an all-clear"))
        val saved = SevereText.warningStatusLine(emptyList(), true, "Toowoomba", "1:05 pm", true)
        assertTrue(saved.contains("(saved data)"))
        val local = SevereText.warningStatusLine(listOf(SevereText.WarningItem("Severe Thunderstorm Warning", "", false, "current", "2026-11-21T04:00:00Z", "town_named", true)), true, "Toowoomba", "2:40 pm", false)
        assertTrue(local.contains("includes Toowoomba"))
    }

    /** Safeguard (18 Dec proposal, carried 31 Dec): an old "none found" is not current and never an all-clear. */
    @Test fun anOldNoneFoundIsNotCurrentAndNeverAnAllClear() {
        val old = SevereText.warningStatusLine(emptyList(), true, "Toowoomba", "1:05 pm", true, 240)
        assertTrue(old.startsWith("Official warnings: not current; last checked at 1:05 pm (saved data)"))
        assertTrue(old.contains("This is not an all-clear"))
        assertFalse(old.contains("none found"))
        val recent = SevereText.warningStatusLine(emptyList(), true, "Toowoomba", "2:40 pm", false, 10)
        assertTrue(recent.contains("none found for Toowoomba"))
        val oldWithWarning = SevereText.warningStatusLine(listOf(SevereText.WarningItem("Severe Thunderstorm Warning", "", false, "current", "2026-11-21T04:00:00Z", "town_named", true)), true, "Toowoomba", "1:05 pm", true, 240)
        assertFalse(oldWithWarning.contains("not current"))
    }
}
