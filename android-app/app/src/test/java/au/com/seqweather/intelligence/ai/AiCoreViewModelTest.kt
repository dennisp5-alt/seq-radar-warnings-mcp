package au.com.seqweather.intelligence.ai

import android.app.Application
import androidx.test.core.app.ApplicationProvider
import com.dennis.aicore.CompanionContract.ERROR
import com.dennis.aicore.CompanionContract.READY
import com.dennis.aicore.CompanionContract.RESULT
import com.dennis.aicore.CompanionContract.STATUS
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

/**
 * Controller logic with a fake Core (JVM only; no device, no real IPC): pairing and READY checks (W02, W03), the
 * calculator and advisory fixtures (W04, W06 logic), missing E2B, one request at a time, cancel, disconnect, stale and
 * late replies, superseded snapshots (W09-W11 logic), truncation and low memory (W10 logic), and the report.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [35])
class AiCoreViewModelTest {
    private val CODE = "0123456789abcdef0123456789abcdef0123456789abcdef"
    class Fake(var connectOk: Boolean = true) : CoreGateway {
        var next = 0; val sent = mutableListOf<String>(); var closed = false; val cancelled = mutableListOf<Int>()
        override fun connect() = connectOk
        override fun ping() = (++next).also { sent += "PING" }
        override fun calculate(operation: String, measurements: String) = (++next).also { sent += "CALC $operation $measurements" }
        override fun run(profile: String, model: String, prompt: String, output: Int, measurements: String?) = (++next).also { sent += "RUN $profile $model $output ${measurements ?: "-"}" }
        override fun cancel(id: Int) { cancelled += id }
        override fun close() { closed = true }
    }
    private lateinit var vm: AiCoreViewModel
    private var fakes = mutableListOf<Fake>()
    private val fake get() = fakes.last()
    private var t = 0L

    @Before fun setUp() {
        vm = AiCoreViewModel(ApplicationProvider.getApplicationContext<Application>())
        vm.gatewayFactory = { _, _, _ -> Fake().also { fakes += it } }
        vm.clock = { t }
    }
    private fun ready(e2b: Boolean = true, version: Int = 1, core: String = "0.4.0") {
        vm.pair(CODE); vm.onConnection(true)
        vm.onReply(1, READY, mapOf("version" to version, "engineeringMath" to true, "coreVersion" to core, "e2b" to e2b, "e4b" to true, "waiting" to 0, "text" to "ready"))
    }
    private val expected = JSONObject(AiFixture.EXPECTED).toString()

    @Test fun w01NoCoreInstalledLeavesTheFeatureUnavailableWithoutCrashing() {
        vm.gatewayFactory = { _, _, _ -> Fake(connectOk = false).also { fakes += it } }
        vm.pair(CODE)
        assertEquals(AiPhase.UNAVAILABLE, vm.phase); assertTrue(fake.closed)
        assertTrue(vm.message.contains("not installed"))
        vm.runTestCalculation(); assertNull(vm.active)
    }

    @Test fun pairingCodeFormatIsCheckedAndNeverInTheReport() {
        vm.pair("1234"); assertEquals(AiPhase.UNPAIRED, vm.phase); assertTrue(fakes.isEmpty())
        ready(); vm.runTestCalculation()
        vm.onReply(2, RESULT, mapOf("profile" to "engineering", "model" to "none", "backend" to "CPU math", "validated" to true, "raw" to expected, "proposal" to expected, "loadMs" to 0L, "generationMs" to 0L))
        assertFalse(vm.report("0.9.4").contains(CODE)); assertFalse(vm.message.contains(CODE))
    }

    @Test fun w02ReadyIsCheckedBeforeAnythingElse() {
        ready()
        assertEquals(AiPhase.READY, vm.phase); assertEquals(listOf("PING"), fake.sent)
        assertTrue(vm.message.contains("Core 0.4.0") && vm.message.contains("E2B imported"))
        setUp(); ready(version = 2); assertEquals(AiPhase.UNAVAILABLE, vm.phase); assertTrue(fake.closed)
        setUp(); ready(core = "0.5.0"); assertEquals(AiPhase.READY, vm.phase); assertTrue(vm.message.contains("untested version"))
    }

    @Test fun w03AuthErrorClearsTheCodeAndShowsGuidance() {
        vm.pair(CODE); vm.onConnection(true)
        vm.onReply(1, ERROR, mapOf("text" to "AUTH_REQUIRED"))
        assertEquals(AiPhase.AUTH_FAILED, vm.phase); assertFalse(vm.hasCode); assertTrue(fake.closed)
        assertTrue(vm.message.contains("Companion Access")); assertNull(vm.outcome)
    }

    @Test fun w04CalculatorFixtureIsComparedAsParsedJson() {
        ready(); t = 100; vm.runTestCalculation()
        assertEquals("CALC weather_diagnostics ${AiFixture.INPUT}", fake.sent.last())
        t = 160; vm.onReply(2, RESULT, mapOf("profile" to "engineering", "model" to "none", "backend" to "CPU math", "validated" to true, "raw" to expected, "proposal" to expected, "loadMs" to 0L, "generationMs" to 0L))
        val o = vm.outcome!!
        assertEquals(emptyList<String>(), o.checkProblems); assertNull(o.profileMismatch); assertEquals(60L, o.clientWallMs)
        assertTrue(vm.report("0.9.4").contains("Check against expected fixture: PASS"))
    }

    @Test fun w06AdvisoryFixtureSendsTypedInputAndChecksTheIndependentValues() {
        ready(); vm.runTestAdvisory()
        assertEquals("RUN weather e2b 256 ${AiFixture.INPUT}", fake.sent.last())
        vm.onReply(2, STATUS, mapOf("text" to "loading")); assertEquals("loading", vm.active!!.status)
        vm.onReply(2, RESULT, mapOf("profile" to "weather", "model" to "e2b", "backend" to "GPU", "raw" to "Conditional storms possible…", "validated" to false,
            "verified_calculations" to expected, "possiblyTruncated" to false, "fallbackUsed" to false))
        val o = vm.outcome!!
        assertEquals(emptyList<String>(), o.checkProblems); assertNull(o.profileMismatch)
        assertTrue(vm.report("0.9.4").contains("Advisory • factual validation not performed"))
    }

    @Test fun e4bReplyToAnE2bRequestIsFlagged() {
        ready(); vm.runTestAdvisory()
        vm.onReply(2, RESULT, mapOf("profile" to "weather", "model" to "e4b", "backend" to "GPU", "raw" to "x", "validated" to false, "verified_calculations" to expected, "fallbackUsed" to true))
        assertEquals("model e4b (requested e2b)", vm.outcome!!.profileMismatch)
    }

    @Test fun missingE2bIsReportedNotSwappedForE4b() {
        ready(e2b = false); vm.runTestAdvisory()
        assertNull(vm.active); assertTrue(vm.message.contains("E2B is not imported")); assertEquals(listOf("PING"), fake.sent)
        vm.runTestCalculation(); assertNotNull("the calculator needs no model", vm.active)
    }

    @Test fun w09OneRequestAtATimeCancelAndLateReplies() {
        ready(); vm.runTestAdvisory(); vm.runTestAdvisory(); vm.runTestCalculation()
        assertEquals("repeated taps send nothing more", 2, fake.sent.size)
        vm.cancel(); assertEquals(listOf(2), fake.cancelled); assertNull(vm.active); assertTrue(vm.outcome!!.error!!.contains("Cancelled"))
        vm.onReply(2, RESULT, mapOf("profile" to "weather", "model" to "e2b", "raw" to "late"))
        assertEquals("late reply ignored", 1, vm.ignoredReplies); assertNull(vm.outcome!!.result)
    }

    @Test fun w09DisconnectRetiresTheRequestAndNeedsAFreshClient() {
        ready(); vm.runTestAdvisory(); val first = fake
        vm.onConnection(false)
        assertNull(vm.active); assertEquals(AiPhase.UNAVAILABLE, vm.phase); assertTrue(first.closed)
        assertTrue(vm.outcome!!.error!!.contains("disconnected"))
        vm.connect(); assertEquals("a new client, never the closed one", 2, fakes.size)
    }

    @Test fun w11ResultForAnOlderSnapshotIsMarkedSuperseded() {
        ready()
        val snap = WeatherSnapshot("aaaa1111", "mooloolah", "Mooloolah Valley", "2026-12-25T14:20:00Z", null, "Mooloolah Valley · data …", "LIVE SNAPSHOT aaaa1111 …", null, "Not sent: …", emptyList())
        vm.onSnapshot("aaaa1111"); vm.analyse(snap)
        assertEquals("RUN weather e2b 256 -", fake.sent.last())
        vm.onSnapshot("bbbb2222")   // place or data changed while waiting
        vm.onReply(2, RESULT, mapOf("profile" to "weather", "model" to "e2b", "raw" to "text", "validated" to false, "possiblyTruncated" to false))
        assertEquals("aaaa1111", vm.outcome!!.snapshotId)
        assertTrue(vm.report("0.9.4").contains("SUPERSEDED"))
    }

    @Test fun w10TruncationAndLowMemory() {
        ready(); vm.runTestAdvisory()
        vm.onReply(2, RESULT, mapOf("profile" to "weather", "model" to "e2b", "raw" to "Partial", "validated" to false, "possiblyTruncated" to true, "verified_calculations" to expected))
        assertTrue(vm.report("0.9.4").contains("May be incomplete"))
        vm.runTestAdvisory(); vm.onLowMemory()
        assertNull(vm.active); assertEquals(listOf(3), fake.cancelled); assertTrue(vm.message.contains("low on memory"))
        vm.onReply(3, ERROR, mapOf("text" to "queue full")); assertEquals(1, vm.ignoredReplies)
    }

    @Test fun unpairClearsEverything() {
        ready(); vm.runTestAdvisory(); vm.unpair()
        assertEquals(AiPhase.UNPAIRED, vm.phase); assertFalse(vm.hasCode); assertTrue(fake.closed); assertNull(vm.active)
    }

    @Test fun scenarioRunIsCheckedAndReportedWithItsEvidence() {
        ready()
        val snap = AiScenarios.FF98_REPLAY.snapshot()
        val w12 = javaClass.getResource("/aicore/w12-reply-ff98c4b6.txt")!!.readText()
        vm.runScenario(snap)
        assertEquals("RUN weather e2b 256 -", fake.sent.last())
        vm.onReply(2, RESULT, mapOf("profile" to "weather", "model" to "e2b", "backend" to "GPU", "raw" to w12, "validated" to false, "possiblyTruncated" to true, "max" to 256))
        val o = vm.outcome!!
        assertEquals(AiKind.TEST_SCENARIO, o.kind)
        assertTrue(o.claims!!.needsReview)
        assertEquals(Completeness.UNKNOWN_NO_STATS, o.completeness!!.state)
        val r = vm.report("0.9.4")
        println(r)
        assertTrue(r.contains("TEST SCENARIO, not live data: Frozen replay of snapshot ff98c4b6"))
        assertTrue(r.contains("Evidence used (app data, not AI)"))
        assertTrue(r.contains("App checks of the AI text (deterministic, not AI): Needs review"))
        assertTrue(r.contains("REVIEW [NUMBERS] MISLABELLED"))
        assertTrue(r.contains("Evidence attribution:"))
        assertTrue(r.contains("Reasoning quality (heuristic, not scientific validation):"))
        assertTrue(r.contains("output tokens not reported"))
        assertTrue(r.contains("Reply keys: backend, max, model, possiblyTruncated, profile, raw, validated"))
        assertTrue(r.contains("Completeness: May be incomplete: Core did not report token statistics"))
        assertTrue("verbatim AI text kept in the report", r.contains("**Ingredients and Conditional Storm Organisation:**"))
        assertFalse(r.contains(CODE))
        // A live snapshot is never sent through the TEST path.
        val sent = fake.sent.size
        vm.runScenario(SnapshotBuilder.build("mooloolah", "Mooloolah Valley", null, null, 0L)); assertEquals(sent, fake.sent.size)
    }

    @Test fun comparisonRunsTheSameEvidenceThroughEachSetting() {
        ready()
        val snap = AiScenarios.TOOWOOMBA_7368.snapshot()
        vm.runComparison(snap)
        assertEquals("RUN weather e2b 256 -", fake.sent.last())
        val reply = mapOf<String, Any?>("profile" to "weather", "model" to "e2b", "backend" to "GPU", "validated" to false, "possiblyTruncated" to true, "max" to 256,
            "raw" to "Supporting factors: GFS at Gatton has CAPE of 1160 J/kg, which could support storms there.")
        vm.onReply(2, RESULT, reply); org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle()
        assertEquals("RUN weather e2b 512 -", fake.sent.last())
        vm.onReply(3, RESULT, reply + ("max" to 512)); org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle()
        assertEquals("RUN weather e4b 512 -", fake.sent.last())
        vm.onReply(4, RESULT, reply + mapOf("model" to "e4b", "max" to 512)); org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle()
        assertEquals(3, vm.comparison.size); assertTrue(vm.comparisonPending.isEmpty())
        assertTrue(vm.comparison.all { it.profileMismatch == null })
        val r = vm.comparisonReport("0.9.4")
        println(r)
        assertTrue(r.contains("RUN weather / e2b / 256") && r.contains("RUN weather / e2b / 512") && r.contains("RUN weather / e4b / 512"))
        assertTrue(r.contains("Regional context only — no model values for Toowoomba."))
        assertTrue(r.contains("Prompt sent (identical for every run)"))
        assertFalse(r.contains(CODE))
    }
}
