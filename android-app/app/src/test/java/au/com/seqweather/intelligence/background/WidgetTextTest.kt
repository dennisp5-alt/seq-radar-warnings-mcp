package au.com.seqweather.intelligence.background

import org.junit.Assert.*
import org.junit.Test
import java.time.ZoneId
import java.time.ZonedDateTime

class WidgetTextTest {
    private val now = ZonedDateTime.of(2026, 11, 15, 18, 10, 0, 0, ZoneId.of("Australia/Brisbane")).toInstant().toEpochMilli()
    private fun inputs(observedAgoMin: Long? = 10, warningsKnown: Boolean = true, matches: Int = 0, precis: String? = "Shower or two. Storm.") =
        WidgetInputs(now, "Toowoomba", 24.6, 0.0, observedAgoMin?.let { now - it * 60_000 }, warningsKnown, matches,
            "Today", precis, 60, null, 18, now - 5 * 60_000)

    @Test fun currentWeatherReads() {
        val w = widgetContent(inputs())
        assertEquals("25°", w.temp)
        assertEquals("Rain since 9am 0 mm", w.rain)
        assertEquals("Today: Shower or two. Storm.", w.forecast)
        assertEquals("60% rain · min 18°", w.forecastDetail)
        assertEquals("Toowoomba · obs 6:00 pm · checked 6:05 pm", w.footer)
        assertFalse(w.stale)
    }
    @Test fun oldObservationsAreMarkedOld() {
        val w = widgetContent(inputs(observedAgoMin = 120))
        assertTrue(w.stale)
        assertTrue(w.footer.contains("(old)"))
        assertTrue(widgetContent(inputs(observedAgoMin = null)).stale)
    }
    @Test fun warningsAreNeverAnAllClear() {
        assertEquals("No matched warnings", widgetContent(inputs()).warnings)
        assertEquals("Warnings unknown · check BOM", widgetContent(inputs(warningsKnown = false)).warnings)
        val one = widgetContent(inputs(matches = 1))
        assertEquals("⚠ 1 warning for this area", one.warnings)
        assertTrue(one.warningAlert)
        assertEquals("⚠ 2 warnings for this area", widgetContent(inputs(matches = 2)).warnings)
    }
    @Test fun missingBomSaysSo() {
        assertEquals("BOM forecast unavailable", widgetContent(inputs(precis = null)).forecast)
    }
    @Test fun onlyNewWarningsAlert() {
        assertEquals(emptyList<String>(), newWarnings(listOf("a", "b"), emptySet(), initialised = false))
        assertEquals(listOf("c"), newWarnings(listOf("a", "c"), setOf("a", "b"), initialised = true))
        assertEquals(emptyList<String>(), newWarnings(listOf("a"), setOf("a"), initialised = true))
    }
    @Test fun intervalsDefaultToHalfHourly() {
        assertEquals(RefreshInterval.HALF_HOUR, RefreshInterval.fromName(null))
        assertEquals(RefreshInterval.HOUR, RefreshInterval.fromName("HOUR"))
        assertEquals(30L, RefreshInterval.HALF_HOUR.minutes)
    }

    /** Safeguard (18 Dec proposal, carried 31 Dec): a failed, unavailable or old warning check is "unknown", never "No matched warnings". */
    @Test fun warningsAreUnknownWhenTheFeedFailedOrTheCheckIsOld() {
        val now = 1_800_000_000_000L
        assertTrue(warningsCurrent("feed_retrieved", true, now - 10 * 60_000, now))
        assertTrue(warningsCurrent("partial_feed_failure", true, now - 10 * 60_000, now))
        assertFalse(warningsCurrent("unavailable_not_all_clear", false, now - 60_000, now))
        assertFalse(warningsCurrent("unavailable_not_all_clear", null, now - 60_000, now))
        assertFalse(warningsCurrent("unavailable", null, now - 60_000, now))
        assertFalse(warningsCurrent("feed_retrieved", false, now - 60_000, now))
        assertFalse(warningsCurrent("feed_retrieved", true, now - 91 * 60_000, now))
        assertFalse(warningsCurrent("feed_retrieved", true, 0, now))
        assertFalse(warningsCurrent(null, true, now - 60_000, now))
        assertEquals("Warnings unknown · check BOM", widgetContent(inputs(warningsKnown = warningsCurrent("unavailable_not_all_clear", false, now - 60_000, now))).warnings)
    }

    /** The DWIE Preview test app starts with background refresh Off; SEQ Weather keeps every 30 minutes. A choice wins. */
    @Test fun refreshDefaultsDifferOnlyWhenNothingWasChosen() {
        assertEquals(RefreshInterval.HALF_HOUR, RefreshInterval.fromName(null))
        assertEquals(RefreshInterval.OFF, RefreshInterval.fromName(null, RefreshInterval.OFF))
        assertEquals(RefreshInterval.HOUR, RefreshInterval.fromName("HOUR", RefreshInterval.OFF))
        assertEquals(RefreshInterval.OFF, RefreshInterval.fromName("unknown", RefreshInterval.OFF))
    }
}
