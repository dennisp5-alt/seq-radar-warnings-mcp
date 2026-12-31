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

    /** Every lifecycle state stays listed and is labelled; only the live entry is labelled current; nothing is hidden. */
    @Test fun endedAndTestEntriesStayListedButAreNeverLabelledCurrent() {
        fun e(title: String, extra: String) = """{"title":"$title","issued_utc":"2026-12-27T04:00:00Z","source":"bom-cap","regional_screen":"possible_regional_match",$extra}"""
        val feed = JSONObject("""{"status":"feed_retrieved","feed_ok":true,"errors":[],"warnings":[
            ${e("Live warning A", "\"active\":true,\"validity\":\"before_stated_expiry_not_independently_verified\"")},
            ${e("Exercise warning B", "\"active\":false,\"validity\":\"test_or_exercise_not_live\"")},
            ${e("Cancelled warning C", "\"active\":false,\"validity\":\"final_or_cancellation_notice\"")},
            ${e("Expired warning D", "\"active\":false,\"validity\":\"past_stated_expiry\"")},
            ${e("Older warning E", "\"active\":false,\"validity\":\"current_status_not_verified\",\"superseded_by\":\"2026-12-27T05:00:00Z\"")},
            ${e("Unstated warning F", "\"validity\":\"\"")}]}""")
        compose.setContent { WeatherTheme { AlertsScreen(WeatherUiState(warnings = FeedData(feed, System.currentTimeMillis())), openExternal = {}) } }
        val expected = listOf("Current: status not independently verified", "Test or exercise message: not a live warning", "Final or cancellation notice",
            "Past its stated expiry", "Replaced by a newer issue", "Status not stated by the feed")
        expected.forEachIndexed { i, label ->
            compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasTestTag("warning-lifecycle-$i"))
            compose.onNodeWithTag("warning-lifecycle-$i").assertTextEquals(label)
        }
        // Exactly one entry (index 0) is labelled current: the checks above assert every entry's exact label.
        assertEquals(1, expected.count { it.startsWith("Current") })
    }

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
