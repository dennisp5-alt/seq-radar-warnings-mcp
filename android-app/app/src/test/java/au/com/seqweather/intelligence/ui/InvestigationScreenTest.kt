package au.com.seqweather.intelligence.ui

import android.content.ClipboardManager
import android.content.Context
import androidx.activity.ComponentActivity
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.StateRestorationTester
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.semantics.getOrNull
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.ForecastRules
import au.com.seqweather.intelligence.data.InvestigationSnapshot
import au.com.seqweather.intelligence.data.WeatherPlace
import au.com.seqweather.intelligence.data.WeatherUiState
import au.com.seqweather.intelligence.investigation.FeedKind
import au.com.seqweather.intelligence.investigation.Format
import au.com.seqweather.intelligence.investigation.InvestigationEngine
import au.com.seqweather.intelligence.investigation.Profile
import au.com.seqweather.intelligence.investigation.ReportBuilder
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.time.Instant

/** The Investigation screen and the app's snapshot adapter, on the frozen real captures (cache only, no network). */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class InvestigationScreenTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()

    private val captures = File("../investigation/src/test/resources/captures/2026-12-27-toowoomba")
    private fun feed(name: String, received: Long = RECEIVED, cached: Boolean = false) =
        FeedData(JSONObject(File(captures, "$name.json").readText()), received, cached)

    private fun state() = WeatherUiState(observations = feed("observations"), forecast = feed("forecast"), outlook = feed("outlook"),
        bom = feed("bom_forecast"), warnings = feed("warnings"), severe = feed("severe"), glance = feed("glance"), atmosphere = feed("atmosphere"),
        place = WeatherPlace.TOOWOOMBA, networkAvailable = false)

    @Test fun adapterUsesTheAppsOwnRulesAndNoCoordinates() {
        assertEquals(ForecastRules.SEVERE_SAVED_MAX_MS / 60_000, InvestigationSnapshot.STALE_AFTER_MINUTES[FeedKind.SEVERE])
        assertEquals(ForecastRules.BOM_SAVED_MAX_MS / 60_000, InvestigationSnapshot.STALE_AFTER_MINUTES[FeedKind.BOM_FORECAST])
        assertNull(InvestigationSnapshot.STALE_AFTER_MINUTES[FeedKind.WARNINGS])
        val input = InvestigationSnapshot.from(state(), "test", Instant.ofEpochMilli(RECEIVED + 600_000))
        assertEquals("toowoomba", input.place.id)
        assertEquals(ForecastRules.OBSERVATION_OLD_MINUTES.toLong(), input.observationOldMinutes)
        assertTrue(input.feed(FeedKind.SEVERE)!!.payloadJson!!.contains("\"evidence\""))
        assertNull(input.feed(FeedKind.SKILL)!!.payloadJson) // not cached → stays missing
        // The place reference has no coordinate fields at all.
        assertFalse(input.place.toString().contains("latitude"))
    }

    @Test fun warningRelevanceMatchesTheApp() {
        assertEquals(SevereText.LOCAL_RELEVANCE, ReportBuilder.LOCAL_RELEVANCE)
        assertEquals(SevereText.POSSIBLE_RELEVANCE, ReportBuilder.POSSIBLE_RELEVANCE)
    }

    @Test fun cachedCopiesAreReportedAsSaved() {
        val s = state().copy(severe = feed("severe", cached = true).copy(error = "Live models unavailable; showing the last good assessment"))
        val r = InvestigationEngine.report(InvestigationSnapshot.from(s, "test", Instant.ofEpochMilli(RECEIVED + 60_000)), Profile.DEEP, null)
        assertEquals(true, r.arr("sources").first { it.str("feed") == "severe" }.bool("saved_copy"))
    }

    private fun waitForPreview() = compose.waitUntil(15_000) { compose.onAllNodesWithTag("preview-0").fetchSemanticsNodes().isNotEmpty() }

    private fun previewText(): String {
        val nodes = compose.onAllNodes(hasTestTagStartingWith("preview-")).fetchSemanticsNodes()
        return nodes.sortedBy { it.config[androidx.compose.ui.semantics.SemanticsProperties.TestTag].removePrefix("preview-").toInt() }
            .joinToString("\n") { n -> n.config[androidx.compose.ui.semantics.SemanticsProperties.Text].joinToString("") { it.text } }
    }

    private fun hasTestTagStartingWith(prefix: String) = SemanticsMatcher("tag starts with $prefix") {
        it.config.getOrNull(androidx.compose.ui.semantics.SemanticsProperties.TestTag)?.startsWith(prefix) == true
    }

    @Test fun profilesFormatsAndCopyExportExactlyThePreview() {
        compose.setContent { WeatherTheme { InvestigationScreen(state(), beforeExternalApp = {}) } }
        waitForPreview()
        compose.onNodeWithText("Investigation").assertIsDisplayed()
        compose.onNodeWithTag("profile-standard").assertIsSelected()
        compose.onNodeWithTag("profile-deep").assertHeightIsAtLeast(48.dp).performClick()
        compose.waitUntil(15_000) { runCatching { compose.onNodeWithTag("preview-0").assertTextContains("# Deep Investigation", substring = true); true }.getOrDefault(false) }
        compose.onNodeWithTag("format-json").performClick()
        compose.waitUntil(15_000) { runCatching { compose.onNodeWithTag("preview-0").assertTextContains("\"schema\": \"inv-1\"", substring = true); true }.getOrDefault(false) }
        compose.onNodeWithTag("action-copy").assertHeightIsAtLeast(48.dp).performClick()
        compose.waitForIdle()
        val cm = compose.activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val clip = cm.primaryClip!!.getItemAt(0).text.toString()
        compose.onNodeWithTag("action-copy").performScrollTo()
        // The preview is the exported text (lines are chunked for display only).
        assertEquals(clip.trimEnd(), previewText().trimEnd())
        assertTrue(clip.contains("\"profile\": \"deep\""))
        compose.onNodeWithTag("investigation-message").assertTextContains("Copied", substring = true)
    }

    @Test fun incompleteCacheIsShownClearly() {
        val s = state().copy(warnings = FeedData(), observations = FeedData())
        compose.setContent { WeatherTheme { InvestigationScreen(s, beforeExternalApp = {}) } }
        waitForPreview()
        compose.onNodeWithText("Incomplete cache", substring = true).assertExists()
        compose.onNodeWithText("Unavailable:", substring = true).assertExists()
    }

    @Test fun selectionSurvivesRecreation() {
        val restore = StateRestorationTester(compose)
        restore.setContent { WeatherTheme { InvestigationScreen(state(), beforeExternalApp = {}) } }
        waitForPreview()
        compose.onNodeWithTag("profile-severe").performClick()
        compose.onNodeWithTag("format-text").performClick()
        restore.emulateSavedInstanceStateRestore()
        waitForPreview()
        compose.onNodeWithTag("profile-severe").assertIsSelected()
        compose.onNodeWithTag("format-text").assertIsSelected()
        compose.waitUntil(15_000) { runCatching { compose.onNodeWithTag("preview-0").assertTextContains("SEVERE WEATHER INVESTIGATION", substring = true); true }.getOrDefault(false) }
    }

    @Test fun largeFontStillWorks() {
        compose.setContent {
            CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, fontScale = 2f)) {
                WeatherTheme { InvestigationScreen(state(), beforeExternalApp = {}) }
            }
        }
        waitForPreview()
        compose.onNodeWithTag("action-copy").assertExists().assertHasClickAction()
        compose.onNodeWithTag("profile-severe").assertHeightIsAtLeast(48.dp)
    }

    @Test fun headerHasOneLabelledInvestigateEntry() {
        var opened = 0
        compose.setContent { WeatherTheme { HeaderBar("Now", isRefreshing = false, place = WeatherPlace.TOOWOOMBA, onRefresh = {}, onPlaceChange = {}, onInvestigate = { opened++ }) } }
        compose.onAllNodesWithTag("investigation-entry").assertCountEquals(1)
        compose.onNodeWithTag("investigation-entry").assertTextContains("Investigate").assertHeightIsAtLeast(48.dp).performClick()
        compose.waitForIdle()
        assertEquals(1, opened)
    }

    companion object { const val RECEIVED = 1_798_344_120_000L } // 2026-12-27T04:02:00Z
}
