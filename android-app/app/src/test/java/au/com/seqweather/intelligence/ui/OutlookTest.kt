package au.com.seqweather.intelligence.ui

import org.junit.Assert.*
import org.junit.Test
import java.time.LocalDate

class OutlookTest {
    private val today = LocalDate.of(2026, 11, 16)

    @Test fun dryDaysUseTheMiddleModel() {
        val line = summariseOutlookDay(OutlookDay(today, listOf(28.0, 30.4, 29.0), listOf(15.0, 17.0, 16.2),
            listOf(0.0, 0.4, 0.2), listOf(40.0, 52.0, 45.0)), today)
        assertEquals("Today", line.label)
        assertEquals("16° / 29°", line.temps)
        assertEquals("Mostly dry", line.rain)
        assertEquals("45 km/h", line.gust)
        assertFalse(line.wet)
    }
    @Test fun rainShowsTheSpreadAndHowManyModelsAreWet() {
        val line = summariseOutlookDay(OutlookDay(today.plusDays(1), listOf(25.0), listOf(14.0),
            listOf(0.2, 3.6, 12.4), emptyList()), today)
        assertEquals("Tomorrow", line.label)
        assertEquals("0–12 mm · 2 of 3", line.rain)
        assertEquals("—", line.gust)
        assertTrue(line.wet)
    }
    @Test fun missingDataIsNeverShownAsDry() {
        val line = summariseOutlookDay(OutlookDay(today.plusDays(3), emptyList(), emptyList(), emptyList(), emptyList()), today)
        assertEquals("Thu 19", line.label)
        assertEquals("— / —", line.temps)
        assertEquals("Rain n/a", line.rain)
    }
}
