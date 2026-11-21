package au.com.seqweather.intelligence.ui

import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** The user-initiated diagnostic report carries the Now screen's own text and no location or device details. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class DiagnosticReportTest {
    private fun fixture(name: String) = JSONObject(javaClass.classLoader!!.getResource("fixtures/$name.json")!!.readText())

    @Test fun reportIsTheScreensOwnTextWithoutCoordinates() {
        val received = System.currentTimeMillis() - 5 * 60000
        val glance = FeedData(fixture("glance"), received)
        val severe = FeedData(fixture("severe"), received)
        val state = WeatherUiState(glance = glance, severe = severe, observations = FeedData(fixture("observations"), received))
        val r = DiagnosticReport.build(state, "0.9.0", 26, "Official warnings: none found for Toowoomba in the BOM feeds checked at 2:40 pm AEST.")
        assertEquals("0.9.0", r.getString("app_version"))
        val today = r.getJSONObject("now_screen").getJSONObject("today")
        val s = stormSectionFor(glance.payload!!, "today", severe, "Official warnings: none found for Toowoomba in the BOM feeds checked at 2:40 pm AEST.")
        val official = today.getJSONObject("thunderstorms").getJSONArray("official")
        assertEquals(s.official, (0 until official.length()).map { official.getString(it) })
        assertEquals(s.alert, today.getJSONObject("thunderstorms").getString("alert"))
        assertTrue(today.getJSONArray("parts").length() > 0)
        val text = r.toString()
        assertFalse("no coordinates", text.contains("latitude") || text.contains("longitude"))
        assertEquals(5L, r.getJSONObject("feeds").getJSONObject("glance").getLong("age_minutes"))
    }
}
