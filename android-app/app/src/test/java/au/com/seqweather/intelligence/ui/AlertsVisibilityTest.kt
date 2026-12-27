package au.com.seqweather.intelligence.ui

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import au.com.seqweather.intelligence.background.WarningAlerts
import au.com.seqweather.intelligence.background.planNotices
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** Initialising notification history never hides a current warning in the app. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AlertsVisibilityTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    private val feed = JSONObject("""{"status":"feed_retrieved","feed_ok":true,"errors":[],"warnings":[
        {"title":"Severe Thunderstorm Warning for Darling Downs","issued":"27/14:00 EST","issued_utc":"2026-12-27T04:00:00Z",
         "source":"https://reg.bom.gov.au/fwo/IDZ00056.warnings_qld.xml","url":"https://reg.bom.gov.au/qld/warnings/sevthunder.shtml",
         "regional_screen":"possible_regional_match","relevance":"district_includes_place","active":true,"validity":"current_status_not_verified"}]}""")

    @Test fun currentWarningStaysVisibleAfterHistoryIsInitialised() {
        val data = FeedData(feed, System.currentTimeMillis())
        // First check for the place: records the warning, notifies nothing.
        val plan = planNotices("toowoomba", WarningAlerts.entries(data), System.currentTimeMillis(), emptyList(), emptySet())
        assertTrue(plan.notify.isEmpty()); assertEquals(1, plan.seen.size)
        // The warning centre still lists it, and the widget still counts it.
        assertEquals(1, WarningAlerts.matched(data, "toowoomba").size)
        compose.setContent { WeatherTheme { AlertsScreen(WeatherUiState(warnings = data), openExternal = {}) } }
        compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasText("Severe Thunderstorm Warning for Darling Downs", substring = true))
        compose.onNodeWithText("Severe Thunderstorm Warning for Darling Downs", substring = true).assertExists()
    }
}
