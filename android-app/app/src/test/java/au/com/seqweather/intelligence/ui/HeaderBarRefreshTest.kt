package au.com.seqweather.intelligence.ui

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import au.com.seqweather.intelligence.data.WeatherPlace
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** The header's Refresh button calls the refresh action once per tap and gives way to the progress spinner while
 *  a refresh runs (the view model ignores a second refresh started during one). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class HeaderBarRefreshTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Test fun tapCallsRefreshOnce() {
        var calls = 0
        compose.setContent { WeatherTheme { HeaderBar("Now", isRefreshing = false, place = WeatherPlace.MOOLOOLAH, onRefresh = { calls++ }, onPlaceChange = {}) } }
        compose.onNodeWithContentDescription("Refresh weather for selected location").assertIsDisplayed().assertHasClickAction().performClick()
        compose.waitForIdle()
        assertEquals(1, calls)
    }

    @Test fun whileRefreshingTheButtonIsReplacedBySpinner() {
        compose.setContent { WeatherTheme { HeaderBar("Now", isRefreshing = true, place = WeatherPlace.BRISBANE, onRefresh = {}, onPlaceChange = {}) } }
        compose.onAllNodesWithContentDescription("Refresh weather for selected location").assertCountEquals(0)
        compose.onNodeWithText("Brisbane").assertIsDisplayed()
    }
}
