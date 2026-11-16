package au.com.seqweather.intelligence.ui

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.WeatherPlace
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class StormMapTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Test fun mapUrlCarriesThePlace() {
        assertEquals("https://x.workers.dev/storm-map?area=toowoomba", StormMapRules.url("https://x.workers.dev", WeatherPlace.TOOWOOMBA))
    }

    @Test fun onlyTheAppsOwnServiceLoadsInside() {
        val base = "https://seq-radar-warnings-mcp.dennisp5.workers.dev"
        assertTrue(StormMapRules.staysInApp(base, "https", "seq-radar-warnings-mcp.dennisp5.workers.dev", -1))
        assertTrue(StormMapRules.staysInApp(base, "https", "seq-radar-warnings-mcp.dennisp5.workers.dev", 443))
        assertFalse(StormMapRules.staysInApp(base, "https", "www.bom.gov.au", -1))
        assertFalse(StormMapRules.staysInApp(base, "http", "seq-radar-warnings-mcp.dennisp5.workers.dev", -1))
        assertTrue("staging build", StormMapRules.staysInApp("http://10.0.2.2:8787", "http", "10.0.2.2", 8787))
        assertFalse(StormMapRules.staysInApp("http://10.0.2.2:8787", "http", "10.0.2.2", 8080))
    }

    @Test fun severeTabOffersTheMapBetweenTechnicalAndVerification() {
        val severe = JSONObject(javaClass.classLoader!!.getResource("fixtures/severe.json")!!.readText())
        compose.setContent { WeatherTheme { SevereScreen(WeatherUiState(severe = FeedData(severe, 1794779880000L)), {}, {}) } }
        compose.onNodeWithText("Map").assertExists()
        compose.onNodeWithText("Simple").assertExists()
        compose.onNodeWithText("Verification").assertExists()
        val x = { t: String -> compose.onNodeWithText(t).fetchSemanticsNode().boundsInRoot.left }
        assertTrue("order Simple < Technical < Map < Verification", x("Simple") < x("Technical") && x("Technical") < x("Map") && x("Map") < x("Verification"))
    }
}
