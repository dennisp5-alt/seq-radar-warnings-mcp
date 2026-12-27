package au.com.seqweather.intelligence.ui

import android.app.Application
import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onNodeWithTag
import androidx.test.core.app.ApplicationProvider
import au.com.seqweather.intelligence.ai.AiCoreViewModel
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/** W01 on the JVM: without Dennis AI Core the card shows "not paired" and nothing else changes. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AiAnalysisCardTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    @Test fun unpairedCardRendersWithoutCore() {
        val ai = AiCoreViewModel(ApplicationProvider.getApplicationContext<Application>())
        compose.setContent { WeatherTheme { AiAnalysisCard(ai, WeatherUiState()) } }
        compose.onNodeWithText("Local AI analysis (optional)").assertIsDisplayed()
        compose.onNodeWithText("Connect").assertIsNotEnabled()
        compose.onNodeWithText("Not paired. Optional: pair with Dennis AI Core to use local AI analysis.").assertIsDisplayed()
    }

    @Test fun severeScreenStillRendersTheSameWithoutTheAiSection() {
        val severe = JSONObject().put("status", "ok").put("disclaimer", "Experimental. Not a warning or a probability. BOM warnings take precedence.")
            .put("official_warnings", JSONObject().put("text", "No active BOM warning matched this area in the feed.").put("feed_ok", true))
        compose.setContent { WeatherTheme { SevereScreen(WeatherUiState(severe = FeedData(severe, 1794779880000L)), {}, {}) } }
        compose.onNodeWithText("Severe weather").assertIsDisplayed()
    }
}
