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
import androidx.compose.foundation.layout.width
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.getOrNull
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.ForecastRules
import au.com.seqweather.intelligence.data.InvestigationSnapshot
import au.com.seqweather.intelligence.data.WeatherPlace
import au.com.seqweather.intelligence.data.WeatherUiState
import au.com.seqweather.intelligence.investigation.FeedKind
import au.com.seqweather.intelligence.investigation.Detail
import au.com.seqweather.intelligence.investigation.Format
import au.com.seqweather.intelligence.investigation.InvestigationEngine
import au.com.seqweather.intelligence.investigation.JsonParser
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

    // The screen is a LazyColumn: items off screen are not composed, so tests scroll to what they check.
    private fun waitForResult() = compose.waitUntil(30_000) {
        runCatching { compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("investigation-status")); true }.getOrDefault(false)
    }
    private fun previewFirstChunk(): String {
        compose.waitUntil(30_000) { runCatching { compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("preview-0")); true }.getOrDefault(false) }
        val n = compose.onNodeWithTag("preview-0").fetchSemanticsNode()
        return n.config[androidx.compose.ui.semantics.SemanticsProperties.Text].joinToString("") { it.text }
    }
    private fun waitForPreviewContaining(text: String) = compose.waitUntil(30_000) { runCatching { previewFirstChunk().contains(text) }.getOrDefault(false) }

    @Test fun profilesFormatsAndCopyExportExactlyThePreview() {
        compose.setContent { WeatherTheme { InvestigationScreen(state(), beforeExternalApp = {}) } }
        waitForResult()
        compose.onNodeWithTag("investigation-screen").performScrollToIndex(0)
        compose.onNodeWithText("Investigation").assertIsDisplayed()
        compose.onNodeWithTag("profile-standard").assertIsSelected()
        compose.onNodeWithTag("profile-deep").assertHeightIsAtLeast(48.dp).performClick()
        waitForPreviewContaining("# Deep Investigation")
        compose.onNodeWithTag("investigation-screen").performScrollToIndex(0)
        compose.onNodeWithTag("format-json").performClick()
        waitForPreviewContaining("\"schema\": \"inv-8\"")
        compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("action-copy"))
        compose.onNodeWithTag("action-copy").assertIsEnabled().assertHeightIsAtLeast(48.dp).performClick()
        compose.waitForIdle()
        val cm = compose.activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val clip = cm.primaryClip!!.getItemAt(0).text.toString()
        // The copied text is exactly the engine's output for this snapshot (same reference and export time)…
        val ref = Regex("\"snapshot_reference_utc\": \"([^\"]+)\"").find(clip)!!.groupValues[1]
        val exp = Regex("\"export_utc\": \"([^\"]+)\"").find(clip)!!.groupValues[1]
        val expected = InvestigationEngine.export(InvestigationSnapshot.from(state(), au.com.seqweather.intelligence.BuildConfig.VERSION_NAME, Instant.parse(ref)),
            Profile.DEEP, Format.JSON, Instant.parse(exp)).content
        assertEquals(expected, clip)
        // …and the preview shows that same text (first chunk of 30 lines).
        assertEquals(clip.lines().take(30).joinToString("\n"), previewFirstChunk())
        compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("investigation-message"))
        compose.onNodeWithTag("investigation-message").assertTextContains("Copied", substring = true)
    }

    @Test fun compactInvestigationIsTheSameEvidenceAsFullAndCopiesExactlyThePreview() {
        compose.setContent { WeatherTheme { InvestigationScreen(state(), beforeExternalApp = {}) } }
        waitForResult()
        compose.onNodeWithTag("investigation-screen").performScrollToIndex(0)
        compose.onNodeWithTag("profile-severe").performClick()
        compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("detail-compact"))
        compose.onNodeWithTag("detail-full").assertIsSelected()
        compose.onNodeWithTag("detail-compact").assertHeightIsAtLeast(48.dp).performClick()
        compose.onNodeWithTag("investigation-screen").performScrollToIndex(0)
        compose.onNodeWithTag("format-json").performClick()
        // Compact JSON is written without indentation, so its preview starts with {" on one line (Full starts with {\n).
        waitForPreviewContaining("{\"schema\":")
        compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("action-copy"))
        compose.onNodeWithTag("action-copy").performClick()
        compose.waitForIdle()
        val cm = compose.activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        val clip = cm.primaryClip!!.getItemAt(0).text.toString()
        val ref = Regex("\"snapshot_reference_utc\":\\s*\"([^\"]+)\"").find(clip)!!.groupValues[1]
        val exp = Regex("\"export_utc\":\\s*\"([^\"]+)\"").find(clip)!!.groupValues[1]
        val input = InvestigationSnapshot.from(state(), au.com.seqweather.intelligence.BuildConfig.VERSION_NAME, Instant.parse(ref))
        val compact = InvestigationEngine.export(input, Profile.SEVERE, Format.JSON, Instant.parse(exp), Detail.COMPACT)
        val full = InvestigationEngine.export(input, Profile.SEVERE, Format.JSON, Instant.parse(exp), Detail.FULL)
        assertEquals(compact.content, clip)
        assertTrue(clip.contains("\"export_detail\":{\"option\":\"compact\""))
        assertEquals(full.evidenceHash, compact.evidenceHash)
        assertTrue(compact.fileName.contains("-severe-compact-"))
    }

    /** Every preview chunk, joined: the whole text the screen shows. */
    private fun previewAll(): String {
        val parts = ArrayList<String>()
        var k = 0
        while (runCatching { compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("preview-$k")); true }.getOrDefault(false)) {
            parts += compose.onNodeWithTag("preview-$k").fetchSemanticsNode().config[androidx.compose.ui.semantics.SemanticsProperties.Text].joinToString("") { it.text }
            k++
        }
        return parts.joinToString("\n")
    }

    @Test fun previewShowsTheSameWarningStateValidationAndCompletenessAsTheJson() {
        val s = state().copy(warnings = FeedData())
        compose.setContent { WeatherTheme { InvestigationScreen(s, beforeExternalApp = {}) } }
        waitForResult()
        compose.onNodeWithTag("investigation-screen").performScrollToIndex(0)
        compose.onNodeWithTag("profile-deep").performClick()
        waitForPreviewContaining("# Deep Investigation")
        val shown = previewAll()
        // The warning feed is missing from this snapshot: the preview must say so, never "no warnings".
        for (fact in listOf("Source: Official warning feed unavailable", "Report validation: passed", "INCOMPLETE CACHE", "Not complete (required feeds missing or unreadable)"))
            assertTrue("preview lacks: $fact", shown.contains(fact))
        assertFalse(shown.contains("No matching warning was found"))
        assertTrue(shown.contains(ReportBuilder.NOT_CONFIRMATION))
    }

    @Test fun incompleteCacheIsShownClearly() {
        val s = state().copy(warnings = FeedData(), observations = FeedData())
        compose.setContent { WeatherTheme { InvestigationScreen(s, beforeExternalApp = {}) } }
        waitForResult()
        compose.onNodeWithText("Incomplete cache", substring = true).assertExists()
        compose.onNodeWithText("Unavailable:", substring = true).assertExists()
    }

    @Test fun selectionSurvivesRecreation() {
        val restore = StateRestorationTester(compose)
        restore.setContent { WeatherTheme { InvestigationScreen(state(), beforeExternalApp = {}) } }
        waitForResult()
        compose.onNodeWithTag("investigation-screen").performScrollToIndex(0)
        compose.onNodeWithTag("profile-severe").performClick()
        compose.onNodeWithTag("format-text").performClick()
        restore.emulateSavedInstanceStateRestore()
        waitForResult()
        compose.onNodeWithTag("investigation-screen").performScrollToIndex(0)
        compose.onNodeWithTag("profile-severe").assertIsSelected()
        compose.onNodeWithTag("format-text").assertIsSelected()
        waitForPreviewContaining("SEVERE WEATHER INVESTIGATION")
    }

    @Test fun largeFontStillWorks() {
        compose.setContent {
            CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, fontScale = 2f)) {
                WeatherTheme { InvestigationScreen(state(), beforeExternalApp = {}) }
            }
        }
        waitForResult()
        compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("action-copy"))
        compose.onNodeWithTag("action-copy").assertExists().assertHasClickAction()
        compose.onNodeWithTag("investigation-screen").performScrollToIndex(0)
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

    /** At 200 % font on a narrow phone the header must not grow so tall that it squeezes the screen content out. */
    @Test fun headerStaysCompactAtLargeFont() {
        compose.setContent {
            CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density, fontScale = 2f)) {
                WeatherTheme { androidx.compose.foundation.layout.Box(androidx.compose.ui.Modifier.width(360.dp).testTag("hdr")) {
                    HeaderBar("Investigation", isRefreshing = false, place = WeatherPlace.MOOLOOLAH, onRefresh = {}, onPlaceChange = {}, onInvestigate = {}) } }
            }
        }
        val h = compose.onNodeWithTag("hdr").fetchSemanticsNode().size.height / compose.activity.resources.displayMetrics.density
        assertTrue("header height $h dp at 200 % font", h < 300f)
        compose.onNodeWithTag("investigation-entry").assertExists()
    }

    @Test
    fun onScreenStatusStaysShortAndDoesNotClaimFreshness() {
        assertEquals("fresh", InvestigationRunner.shortFreshness("fresh (rule: the app shows a saved copy for at most 180 minutes)"))
        assertEquals("age only", InvestigationRunner.shortFreshness("age only (the app has no freshness rule for this feed)"))
        val sources = JsonParser.parse("""[{"availability":"cached","freshness":"fresh (rule: x)"},
            {"availability":"cached","freshness":"age only (no rule)"},{"availability":"not cached","freshness":"not assessed"}]""")
        val text = InvestigationRunner.screenSummary((sources as au.com.seqweather.intelligence.investigation.Json.Arr).items)
        assertEquals("1 of 3 feeds not cached or unreadable. Fresh under the app's rules: 1; stale or saved: 0; age only (no app rule): 1. " +
            "The report states what this does and does not cover.", text)
        assertTrue(text.length < 200)
    }

    private fun copied(): String {
        compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("action-copy"))
        compose.onNodeWithTag("action-copy").performClick(); compose.waitForIdle()
        val cm = compose.activity.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
        return cm.primaryClip?.getItemAt(0)?.text?.toString() ?: ""
    }

    @Test fun bureauChartLinksAndNotesStayInsideInvestigationAndReachTheExport() {
        compose.setContent { WeatherTheme { InvestigationScreen(state(), beforeExternalApp = {}) } }
        waitForResult()
        val list = compose.onNodeWithTag("investigation-screen")
        list.performScrollToNode(hasTestTag("bom-panel-toggle"))
        compose.onNodeWithTag("bom-panel-toggle").assertHeightIsAtLeast(48.dp).performClick()
        // Links are chosen for the place (Toowoomba: Marburg radar, not Gympie) and are only Bureau pages.
        list.performScrollToNode(hasTestTag("bom-link-radar_marburg"))
        compose.onNodeWithTag("bom-link-radar_marburg").assertHeightIsAtLeast(48.dp)
        compose.onAllNodesWithTag("bom-link-radar_gympie").assertCountEquals(0)
        list.performScrollToNode(hasTestTag("bom-note-chart-mslp_analysis")); compose.onNodeWithTag("bom-note-chart-mslp_analysis").performClick()
        list.performScrollToNode(hasTestTag("bom-note-what")); compose.onNodeWithTag("bom-note-what").performTextInput("MSLP analysis")
        list.performScrollToNode(hasTestTag("bom-note-valid")); compose.onNodeWithTag("bom-note-valid").performTextInput("2026-12-27 00:00")
        list.performScrollToNode(hasTestTag("bom-note-text")); compose.onNodeWithTag("bom-note-text").performTextInput("High in the Tasman Sea, trough inland")
        list.performScrollToNode(hasTestTag("bom-note-add")); compose.onNodeWithTag("bom-note-add").performClick()
        list.performScrollToNode(hasTestTag("bom-note-0"))
        compose.waitUntil(30_000) { runCatching { copied().contains("High in the Tasman Sea, trough inland") }.getOrDefault(false) }
        val clip = copied()
        assertTrue(clip.contains("user-supplied, not verified by the app"))
        assertTrue(clip.contains("valid 2026-12-27T00:00Z"))
        assertTrue(clip.contains("has not reviewed, approved or endorsed"))
        // Removing the note removes it from the export.
        list.performScrollToNode(hasTestTag("bom-note-remove-0")); compose.onNodeWithTag("bom-note-remove-0").performClick()
        compose.waitUntil(30_000) { runCatching { val c = copied(); c.isNotEmpty() && !c.contains("High in the Tasman Sea") }.getOrDefault(false) }
    }

    @Test fun chartNoteTimesAreNormalisedOrKeptForTheReportToFlag() {
        assertEquals("2026-12-29T06:00Z", ChartNoteInput.utc("2026-12-29 06:00"))
        assertEquals("2026-12-29T06:00Z", ChartNoteInput.utc("2026-12-29 0600 UTC"))
        assertEquals("2026-12-29T06:00Z", ChartNoteInput.utc("2026-12-29T06:00:00Z"))
        assertNull(ChartNoteInput.utc("  "))
        assertEquals("tomorrow", ChartNoteInput.utc("tomorrow"))
        assertEquals("2026-12-29T06:05Z", ChartNoteInput.now(Instant.parse("2026-12-29T06:05:42Z")))
    }

    companion object { const val RECEIVED = 1_798_344_120_000L } // 2026-12-27T04:02:00Z
}
