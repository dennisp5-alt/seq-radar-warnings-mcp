package au.com.seqweather.intelligence.ui

import androidx.activity.ComponentActivity
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.assertIsNotSelected
import androidx.compose.ui.test.junit4.createAndroidComposeRule
import androidx.compose.ui.test.onAllNodesWithTag
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.performScrollToIndex
import androidx.compose.ui.test.hasTestTag
import au.com.seqweather.intelligence.data.DeepOutcome
import au.com.seqweather.intelligence.data.DeepProfileRules
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.InvestigationSnapshot
import au.com.seqweather.intelligence.data.WeatherPlace
import au.com.seqweather.intelligence.data.WeatherUiState
import au.com.seqweather.intelligence.investigation.Format
import au.com.seqweather.intelligence.investigation.InvestigationEngine
import au.com.seqweather.intelligence.investigation.Profile
import au.com.seqweather.intelligence.investigation.ReportBuilder
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File
import java.time.Instant

/** Deep acquisition on the Investigation screen: user-initiated only, explicit outcomes, inv-8 unchanged without it. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class DeepAcquisitionTest {
    @get:Rule val compose = createAndroidComposeRule<ComponentActivity>()
    private val captures = File("../investigation/src/test/resources/captures/2026-12-27-toowoomba")
    private val deepBody = File("../investigation/src/test/resources/captures/2027-01-01-deep-profile/toowoomba.json").readText()
    private val received = 1_798_344_120_000L   // 2026-12-27T04:02:00Z, as InvestigationScreenTest
    private fun feed(name: String) = FeedData(JSONObject(File(captures, "$name.json").readText()), received, false)
    private fun state() = WeatherUiState(observations = feed("observations"), forecast = feed("forecast"), outlook = feed("outlook"),
        bom = feed("bom_forecast"), warnings = feed("warnings"), severe = feed("severe"), glance = feed("glance"), atmosphere = feed("atmosphere"),
        place = WeatherPlace.TOOWOOMBA, networkAvailable = false)
    private val at = Instant.parse("2026-12-27T04:05:00Z")

    @Test fun interpretsEveryServiceAnswerExplicitly() {
        val ok = DeepProfileRules.interpret(200, deepBody, at)
        assertTrue(ok is DeepOutcome.Added); ok as DeepOutcome.Added
        assertTrue(ok.summary.contains("4 of 4 models")); assertTrue(ok.summary.contains("assessment and warnings are unchanged"))
        assertEquals(deepBody, ok.snapshot.payloadJson)
        fun refused(code: Int, body: String?) = (DeepProfileRules.interpret(code, body, at) as DeepOutcome.Refused).message
        assertTrue(refused(502, null).contains("HTTP 502")); assertTrue(refused(502, null).contains("Nothing was added"))
        assertTrue(refused(200, "{not json").contains("malformed"))
        assertTrue(refused(200, "{\"contract\":\"other-9\"}").contains("unknown profile format"))
        assertTrue(refused(200, "{\"contract\":\"deep-profile-1\",\"status\":\"disabled\"}").contains("switched off"))
        assertTrue(refused(200, "{\"contract\":\"deep-profile-1\",\"status\":\"invalid_area\"}").contains("does not offer"))
        val exhausted = "{\"contract\":\"deep-profile-1\",\"status\":\"unavailable\",\"models\":[{\"model\":\"ecmwf_ifs025\",\"label\":\"ECMWF\",\"status\":\"budget_exhausted\",\"reason\":\"today's deep-profile budget (200 weighted) is used\"}]}"
        assertTrue(refused(200, exhausted).contains("budget_exhausted")); assertTrue(refused(200, exhausted).contains("200 weighted"))
        val partial = JSONObject(deepBody).apply { getJSONArray("models").getJSONObject(3).put("status", "run_changed").put("reason", "the model run changed") }.toString()
        val p = DeepProfileRules.interpret(200, partial, at) as DeepOutcome.Added
        assertTrue(p.summary.contains("3 of 4 models")); assertTrue(p.summary.contains("run_changed"))
        assertEquals("/api/deep-profile?area=q%3Agatton", DeepProfileRules.path(WeatherPlace.TOOWOOMBA.copy(id = "q:gatton")))
    }

    @Test fun withoutADeepProfileTheExportIsTheSameInv8() {
        val t = Instant.ofEpochMilli(received + 600_000)
        val plain = InvestigationSnapshot.from(state(), "test", t)
        val none = InvestigationSnapshot.from(state(), "test", t, deep = null)
        assertEquals(ReportBuilder.canonicalInput(plain), ReportBuilder.canonicalInput(none))
        for (p in Profile.entries) for (f in Format.entries) assertEquals(InvestigationEngine.export(plain, p, f, t).content, InvestigationEngine.export(none, p, f, t).content)
        val withDeep = InvestigationSnapshot.from(state(), "test", t, deep = (DeepProfileRules.interpret(200, deepBody, at) as DeepOutcome.Added).snapshot)
        assertTrue(InvestigationEngine.export(withDeep, Profile.DEEP, Format.JSON, t).content.contains("\"inv-9\""))
        assertFalse(InvestigationEngine.export(plain, Profile.DEEP, Format.JSON, t).content.contains("inv-9"))
    }

    @Test fun deepProfileIsRequestedOnlyOnTapAndCanBeRemoved() {
        var calls = 0
        compose.setContent { InvestigationScreen(state(), beforeExternalApp = {}, deepFetcher = { calls++; DeepProfileRules.interpret(200, deepBody, at) }) }
        waitForPreview()
        assertEquals("Standard has no deep option", 0, compose.onAllNodesWithTag("deep-section").fetchSemanticsNodes().size)
        toTop(); compose.onNodeWithTag("profile-deep").performClick()
        compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("deep-request"))
        compose.onNodeWithTag("deep-request").assertIsDisplayed()
        compose.waitForIdle()
        assertEquals("nothing is requested until the person taps", 0, calls)
        toTop(); compose.onNodeWithTag("profile-severe").performClick(); compose.onNodeWithTag("profile-deep").performClick(); compose.waitForIdle()
        assertEquals("switching profiles never requests", 0, calls)
        toTop(); compose.onNodeWithTag("format-json").performClick()
        compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("deep-request"))
        compose.onNodeWithTag("deep-request").performClick()
        compose.waitUntil(20_000) { compose.onAllNodesWithTag("deep-remove").fetchSemanticsNodes().isNotEmpty() }
        assertEquals(1, calls)
        toTop()
        compose.onNodeWithTag("detail-compact").assertIsSelected()   // Compact becomes the selected export after a deep acquisition
        compose.onNodeWithTag("detail-full").assertIsDisplayed().assertIsNotSelected()
        compose.waitUntil(20_000) { previewText().contains("\"inv-9\"") }
        compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("deep-remove"))
        compose.onNodeWithTag("deep-remove").performClick()
        compose.waitUntil(20_000) { previewText().contains("\"inv-8\"") }
        assertFalse(previewText().contains("inv-9")); assertEquals(1, calls)
    }

    @Test fun aRefusalIsShownAndTheReportStaysInv8() {
        compose.setContent { InvestigationScreen(state(), beforeExternalApp = {}, deepFetcher = { DeepOutcome.Refused("Deep profiles are switched off on the SEQ Weather service. Nothing was added; the rest of the report is unchanged.") }) }
        waitForPreview()
        toTop(); compose.onNodeWithTag("profile-deep").performClick(); compose.onNodeWithTag("format-json").performClick()
        compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("deep-request"))
        compose.onNodeWithTag("deep-request").performClick()
        compose.waitUntil(20_000) { compose.onAllNodesWithTag("deep-message").fetchSemanticsNodes().isNotEmpty() }
        assertEquals(0, compose.onAllNodesWithTag("deep-remove").fetchSemanticsNodes().size)
        compose.waitUntil(20_000) { previewText().contains("\"inv-8\"") }
    }

    @Test fun compactAndFullShareTheSameEvidenceHashAndValidation() {
        val t = Instant.ofEpochMilli(received + 600_000)
        val input = InvestigationSnapshot.from(state(), "test", t, deep = (DeepProfileRules.interpret(200, deepBody, at) as DeepOutcome.Added).snapshot)
        for (p in listOf(Profile.DEEP, Profile.SEVERE)) {
            val report = InvestigationEngine.report(input, p, t)
            val full = InvestigationEngine.exportFrom(input, report, p, Format.JSON, au.com.seqweather.intelligence.investigation.Detail.FULL)
            val compact = InvestigationEngine.exportFrom(input, report, p, Format.JSON, au.com.seqweather.intelligence.investigation.Detail.COMPACT)
            assertEquals(full.evidenceHash, compact.evidenceHash)
            val vf = au.com.seqweather.intelligence.investigation.JsonParser.parse(full.content).obj("validation")!!
            val vc = au.com.seqweather.intelligence.investigation.JsonParser.parse(compact.content).obj("validation")!!
            assertEquals(au.com.seqweather.intelligence.investigation.JsonWriter.canonical(vf), au.com.seqweather.intelligence.investigation.JsonWriter.canonical(vc))
            assertEquals(true, vf.bool("passed")); assertEquals(28L, vf.num("rules_checked")!!.value.toLong())
            assertTrue("Compact is smaller", compact.content.length < full.content.length)
            println("DEEP-EXPORT-SIZE ${p.id} full=${full.content.length} compact=${compact.content.length}")
        }
    }

    @Test fun onlyTheInvestigationScreenCanStartADeepAcquisition() {
        val src = File("src/main/java/au/com/seqweather/intelligence")
        val files = src.walkTopDown().filter { it.isFile && it.extension == "kt" }.toList()
        assertEquals(listOf("DeepProfile.kt"), files.filter { it.readText().contains("/api/deep-profile") }.map { it.name })
        assertEquals(listOf("DeepProfile.kt", "InvestigationScreen.kt"), files.filter { it.readText().contains("DeepProfileClient") }.map { it.name }.sorted())
        for (f in files.filter { it.name != "DeepProfile.kt" && it.name != "InvestigationScreen.kt" && it.name != "InvestigationSnapshot.kt" })
            assertFalse("${f.name} must not touch deep acquisition", Regex("Deep(Profile|Outcome|Acquisition)").containsMatchIn(f.readText()))
    }

    private fun toTop() { compose.onNodeWithTag("investigation-screen").performScrollToIndex(0); compose.waitForIdle() }

    /** The preview sits below the fold of the LazyColumn: scroll to it (as InvestigationScreenTest does) rather than waiting for composition. */
    private fun waitForPreview() = compose.waitUntil(30_000) {
        runCatching { compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("preview-0")); true }.getOrDefault(false)
    }

    /** The first few preview chunks (the JSON schema and hash are near the top). */
    private fun previewText(): String {
        val parts = ArrayList<String>()
        for (k in 0 until 4) {
            if (!runCatching { compose.onNodeWithTag("investigation-screen").performScrollToNode(hasTestTag("preview-$k")); true }.getOrDefault(false)) break
            parts += compose.onNodeWithTag("preview-$k").fetchSemanticsNode().config[androidx.compose.ui.semantics.SemanticsProperties.Text].joinToString("") { it.text }
        }
        return parts.joinToString("\n")
    }
}
