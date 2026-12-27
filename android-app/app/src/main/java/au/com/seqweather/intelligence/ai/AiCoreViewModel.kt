package au.com.seqweather.intelligence.ai

import android.app.Application
import android.content.Context
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import com.dennis.aicore.CompanionContract
import com.dennis.aicore.client.CoreClient

/** The calls the app makes to Core; the real one wraps the supplied CoreClient unchanged, tests use a fake. */
interface CoreGateway {
    fun connect(): Boolean
    fun ping(): Int
    fun calculate(operation: String, measurements: String): Int
    fun run(profile: String, model: String, prompt: String, output: Int, measurements: String?): Int
    fun cancel(id: Int)
    fun close()
}

interface GatewayListener {
    fun onConnection(connected: Boolean)
    fun onReply(id: Int, type: Int, data: Map<String, Any?>)
}

class CoreClientGateway(context: Context, pairingCode: String, listener: GatewayListener) : CoreGateway {
    private val client = CoreClient(context, pairingCode, object : CoreClient.Listener {
        override fun onConnection(connected: Boolean) = listener.onConnection(connected)
        override fun onReply(requestId: Int, responseType: Int, result: Bundle) = listener.onReply(requestId, responseType, result.toMap())
    })
    override fun connect() = client.connect()
    override fun ping() = client.ping()
    override fun calculate(operation: String, measurements: String) = client.calculate(operation, measurements)
    // No image for weather (null). Explicit model; the helper enables Core's model fallback, which is reported if used.
    override fun run(profile: String, model: String, prompt: String, output: Int, measurements: String?) = client.run(profile, model, prompt, output, null, measurements)
    override fun cancel(id: Int) = client.cancel(id)
    override fun close() = client.close()
}

@Suppress("DEPRECATION")
private fun Bundle.toMap(): Map<String, Any?> = keySet().associateWith { get(it) }

enum class AiPhase { UNPAIRED, CONNECTING, AUTHORISING, READY, UNAVAILABLE, AUTH_FAILED }
/** The local-AI integration revision, shown in every report so test results can be matched to the build. */
const val AI_REVISION = 5

enum class AiKind { TEST_CALCULATION, TEST_ADVISORY, TEST_SCENARIO, LIVE_ADVISORY }

data class AiRequest(val id: Int, val kind: AiKind, val snapshotId: String, val placeLabel: String, val startedMs: Long, val status: String = "Sent", val output: Int = 256, val model: String = "e2b")

data class AiOutcome(
    val kind: AiKind,
    val snapshotId: String,
    val snapshotSummary: String,
    val placeLabel: String,
    val requested: String,
    val result: CoreResult?,
    val error: String?,
    val clientWallMs: Long,
    val checkProblems: List<String> = emptyList(),
    val profileMismatch: String? = null,
    val prompt: String? = null,
    val typedSent: String? = null,
    val typedReason: String? = null,
    /** The snapshot the request was built from: the non-AI evidence shown beside the AI text. */
    val snapshot: WeatherSnapshot? = null,
    /** Deterministic checks of the AI text against that snapshot. */
    val claims: ClaimReport? = null,
    val completeness: CompletenessInfo? = null,
)

/**
 * Optional local AI controller. One per activity (survives rotation without duplicate requests); closes the connection
 * when the activity really finishes. The pairing code is kept in memory only (first milestone) and never logged,
 * copied or shown. All weather functions work without it.
 */
class AiCoreViewModel(app: Application) : AndroidViewModel(app), GatewayListener {
    var gatewayFactory: (Context, String, GatewayListener) -> CoreGateway = { c, code, l -> CoreClientGateway(c, code, l) }
    var clock: () -> Long = { SystemClock.elapsedRealtime() }

    var phase by mutableStateOf(AiPhase.UNPAIRED); private set
    var message by mutableStateOf("Not paired. Optional: pair with Dennis AI Core to use local AI analysis."); private set
    var ready by mutableStateOf<ReadyInfo?>(null); private set
    var active by mutableStateOf<AiRequest?>(null); private set
    var outcome by mutableStateOf<AiOutcome?>(null); private set
    var currentSnapshotId by mutableStateOf<String?>(null); private set
    var ignoredReplies = 0; private set
    /** Output allowance for snapshot and scenario runs: 256 (default) or 512, to compare the same evidence. */
    var outputAllowance by mutableStateOf(256); private set
    fun setOutput(n: Int) { outputAllowance = CompanionContract.output(n) }
    /** Model slot for snapshot and scenario runs: "e2b" (default) or "e4b" for controlled comparisons. */
    var modelChoice by mutableStateOf("e2b"); private set
    fun setModel(m: String) { if (CompanionContract.validModel(m) && m != "auto") modelChoice = m }
    /** A controlled comparison: the same frozen evidence through several model/output settings, one request at a time. */
    var comparison by mutableStateOf<List<AiOutcome>>(emptyList()); private set
    var comparisonPending by mutableStateOf<List<Pair<String, Int>>>(emptyList()); private set
    private var comparisonSnapshot: WeatherSnapshot? = null
    fun runComparison(snapshot: WeatherSnapshot) {
        val info = ready ?: return
        if (active != null) return
        comparison = emptyList(); comparisonSnapshot = snapshot
        comparisonPending = listOfNotNull("e2b" to 256, "e2b" to 512, if (info.e4b) "e4b" to 512 else null)
        nextComparison()
    }
    private fun nextComparison() {
        val snap = comparisonSnapshot ?: return
        val next = comparisonPending.firstOrNull() ?: run { comparisonSnapshot = null; return }
        comparisonPending = comparisonPending.drop(1)
        modelChoice = next.first; outputAllowance = next.second
        submit(if (snap.scenario != null) AiKind.TEST_SCENARIO else AiKind.LIVE_ADVISORY, snap)
        if (active == null) { comparisonPending = emptyList(); comparisonSnapshot = null }
    }

    private var code: String? = null
    private var gateway: CoreGateway? = null
    private var pingId = -1
    private var pending: Pair<AiRequest, WeatherSnapshot?>? = null
    private val handler = Handler(Looper.getMainLooper())
    private val connectTimeout = Runnable { if (phase == AiPhase.CONNECTING) fail("Dennis AI Core did not respond. Is it installed, with companion access on?") }
    private val readyTimeout = Runnable { if (phase == AiPhase.AUTHORISING) fail("No READY reply from Dennis AI Core.") }
    private val requestTimeout = Runnable { active?.let { finish(it, null, "No reply within 8 minutes; stopped waiting (Core may still be busy).") } }

    val hasCode: Boolean get() = code != null
    val busy: Boolean get() = active != null

    fun pair(input: String) {
        val trimmed = input.trim()
        if (!trimmed.matches(Regex("[0-9a-fA-F]{48}"))) { message = "That is not a 48-character pairing code. Copy it from Dennis AI Core → Companion Access."; return }
        code = trimmed
        connect()
    }

    /** Bounded: a new connection only when asked (Connect or Reconnect), never an automatic loop. */
    fun connect() {
        val c = code ?: return
        closeGateway()
        ready = null
        phase = AiPhase.CONNECTING; message = "Connecting to Dennis AI Core…"
        val g = try { gatewayFactory(getApplication(), c, this) } catch (e: IllegalArgumentException) { fail("Pairing code rejected."); return }
        gateway = g
        val ok = try { g.connect() } catch (e: SecurityException) { false } catch (e: IllegalStateException) { false }
        if (!ok) { fail("Dennis AI Core is not installed or its companion access is not reachable. Weather functions are unaffected."); return }
        handler.postDelayed(connectTimeout, 10_000)
    }

    fun unpair() {
        cancelActive(quiet = true)
        closeGateway(); code = null; ready = null
        phase = AiPhase.UNPAIRED; message = "Unpaired. The pairing code has been cleared from this app."
    }

    override fun onConnection(connected: Boolean) {
        if (!connected) {
            val a = active
            closeGateway()
            if (a != null) finish(a, null, "Dennis AI Core disconnected; the request was retired.")
            ready = null
            phase = AiPhase.UNAVAILABLE; message = "Disconnected from Dennis AI Core. Tap Reconnect to try again."
            return
        }
        handler.removeCallbacks(connectTimeout)
        phase = AiPhase.AUTHORISING; message = "Connected; checking pairing…"
        pingId = try { gateway?.ping() ?: -1 } catch (e: Exception) { fail("Could not send to Dennis AI Core."); return }
        handler.postDelayed(readyTimeout, 10_000)
    }

    override fun onReply(id: Int, type: Int, data: Map<String, Any?>) {
        val text = data["text"] as? String
        if (id == pingId && (phase == AiPhase.AUTHORISING || phase == AiPhase.READY)) {
            handler.removeCallbacks(readyTimeout)
            when (type) {
                CompanionContract.READY -> {
                    val info = ReadyInfo.from(data)
                    if (!info.compatible) { fail("Dennis AI Core replied, but not with protocol 1 and engineering maths (version ${info.version}, Core ${info.coreVersion})."); return }
                    ready = info; phase = AiPhase.READY
                    message = "Ready · Core ${info.coreVersion ?: "?"}" + (if (info.tested) "" else " (untested version; built for 0.4.0)") +
                        " · E2B ${if (info.e2b) "imported" else "NOT imported"} · E4B ${if (info.e4b) "imported" else "not imported"}"
                }
                CompanionContract.ERROR -> authOrFail(text)
                else -> fail("Unexpected reply to the pairing check.")
            }
            return
        }
        val a = active
        if (a == null || id != a.id) { ignoredReplies++; return }   // late or stale reply: never shown as current
        when (type) {
            CompanionContract.STATUS -> active = a.copy(status = text ?: "Working")
            CompanionContract.RESULT -> finish(a, CoreResult.from(data), null)
            CompanionContract.ERROR -> { finish(a, null, text ?: "Error from Dennis AI Core"); if (isAuth(text)) authOrFail(text) }
            else -> ignoredReplies++
        }
    }

    /** Context from the screen: the place and data now shown. A result for an older snapshot is labelled superseded. */
    fun onSnapshot(id: String?) { currentSnapshotId = id }

    fun runTestCalculation() = submit(AiKind.TEST_CALCULATION, null)
    fun runTestAdvisory() = submit(AiKind.TEST_ADVISORY, null)
    fun analyse(snapshot: WeatherSnapshot) = submit(AiKind.LIVE_ADVISORY, snapshot)
    /** A TEST scenario or frozen replay (never live data), checked the same way as a live snapshot. */
    fun runScenario(snapshot: WeatherSnapshot) { if (snapshot.scenario != null) submit(AiKind.TEST_SCENARIO, snapshot) }

    private fun submit(kind: AiKind, snapshot: WeatherSnapshot?) {
        val g = gateway; val info = ready
        if (active != null) return                                   // one request at a time; repeated taps ignored
        if (g == null || phase != AiPhase.READY || info == null) { message = "Not ready: pair with Dennis AI Core first."; return }
        val slot = if (kind == AiKind.LIVE_ADVISORY || kind == AiKind.TEST_SCENARIO) modelChoice else "e2b"
        if (kind != AiKind.TEST_CALCULATION && slot == "e2b" && !info.e2b) { message = "Gemma E2B is not imported in Dennis AI Core. This version does not switch to E4B automatically."; return }
        if (kind != AiKind.TEST_CALCULATION && slot == "e4b" && !info.e4b) { message = "Gemma E4B is not imported in Dennis AI Core."; return }
        val snapId = snapshot?.id ?: "TEST-FIXTURE"
        val label = snapshot?.placeLabel ?: AiFixture.LABEL
        val id = try {
            when (kind) {
                AiKind.TEST_CALCULATION -> { check(Diagnostics.validate(AiFixture.INPUT).ok); g.calculate(Diagnostics.OPERATION, AiFixture.INPUT) }
                AiKind.TEST_ADVISORY -> g.run("weather", "e2b", AiFixture.PROMPT, 256, AiFixture.INPUT)
                AiKind.LIVE_ADVISORY, AiKind.TEST_SCENARIO -> g.run("weather", slot, snapshot!!.prompt, outputAllowance, snapshot.typedJson?.takeIf { Diagnostics.validate(it).ok })
            }
        } catch (e: Exception) { message = "Could not send to Dennis AI Core (${e.javaClass.simpleName})."; return }
        val req = AiRequest(id, kind, snapId, label, clock(), output = if (kind == AiKind.LIVE_ADVISORY || kind == AiKind.TEST_SCENARIO) outputAllowance else 256, model = slot)
        active = req; pending = req to snapshot
        handler.postDelayed(requestTimeout, 485_000)
    }

    fun cancel() { comparisonPending = emptyList(); comparisonSnapshot = null; cancelActive(quiet = false) }

    private fun cancelActive(quiet: Boolean) {
        val a = active ?: return
        if (a.kind != AiKind.TEST_CALCULATION) runCatching { gateway?.cancel(a.id) }
        finish(a, null, if (quiet) "Cancelled." else "Cancelled by you. Core may finish its current step before accepting the next request.")
    }

    /** Android memory pressure: stop the AI request and keep the weather screens. */
    fun onLowMemory() { if (active?.kind != AiKind.TEST_CALCULATION && active != null) { cancelActive(quiet = true); message = "Stopped the AI request because the phone is low on memory. Weather screens are unaffected." } }

    private fun finish(a: AiRequest, result: CoreResult?, error: String?) {
        handler.removeCallbacks(requestTimeout)
        val snapshot = pending?.takeIf { it.first.id == a.id }?.second
        val expectedProfile = if (a.kind == AiKind.TEST_CALCULATION) "engineering" else "weather"
        val mismatch = result?.let {
            listOfNotNull(
                if (it.profile != expectedProfile) "profile ${it.profile} (expected $expectedProfile)" else null,
                if (a.kind != AiKind.TEST_CALCULATION && it.model != a.model) "model ${it.model} (requested ${a.model})" else null,
            ).joinToString("; ").ifEmpty { null }
        }
        val checks = when {
            result == null -> emptyList()
            a.kind == AiKind.TEST_CALCULATION -> CalcCheck.compare(result.raw, AiFixture.EXPECTED)
            a.kind == AiKind.TEST_ADVISORY -> if (result.verifiedCalculations == null) listOf("verified_calculations missing") else CalcCheck.compare(result.verifiedCalculations, AiFixture.EXPECTED)
            else -> emptyList()
        }
        outcome = AiOutcome(a.kind, a.snapshotId, snapshot?.summary ?: AiFixture.LABEL, a.placeLabel,
            when (a.kind) { AiKind.TEST_CALCULATION -> "CALCULATE weather_diagnostics (TEST)"; else -> "RUN weather / ${a.model} / ${a.output}" },
            result, error, clock() - a.startedMs, checks, mismatch,
            prompt = when (a.kind) { AiKind.LIVE_ADVISORY, AiKind.TEST_SCENARIO -> snapshot?.prompt; AiKind.TEST_ADVISORY -> AiFixture.PROMPT; else -> null },
            typedSent = when (a.kind) { AiKind.LIVE_ADVISORY, AiKind.TEST_SCENARIO -> snapshot?.typedJson; else -> AiFixture.INPUT },
            typedReason = snapshot?.typedReason,
            snapshot = snapshot,
            claims = if (result != null && snapshot != null && a.kind != AiKind.TEST_CALCULATION) ClaimCheck.check(result.raw, snapshot) else null,
            completeness = result?.takeIf { a.kind != AiKind.TEST_CALCULATION }?.let { CompletenessInfo.assess(it) })
        active = null; pending = null
        if (comparisonSnapshot != null && snapshot === comparisonSnapshot) {
            comparison = comparison + outcome!!
            if (error != null) { comparisonPending = emptyList(); comparisonSnapshot = null }
            else handler.post { nextComparison() }
        }
    }

    /** One line per run of a comparison, then each reply verbatim. Never includes the pairing code. */
    fun comparisonReport(appVersion: String): String {
        if (comparison.isEmpty()) return "No comparison yet."
        val s = comparison.first().snapshot
        return buildString {
            appendLine("SEQ Weather $appVersion · AI revision $AI_REVISION · controlled comparison (Dennis AI Core ${ready?.coreVersion ?: "?"}), identical evidence for every run")
            appendLine("Snapshot: ${comparison.first().snapshotId} · ${comparison.first().snapshotSummary}${s?.scenario?.let { " · TEST SCENARIO: $it" } ?: ""}")
            if (s?.regionalOnly == true) appendLine(Evidence.regionalOnlyBanner(s))
            for (o in comparison) {
                val r = o.result; val c = o.claims
                appendLine("- ${o.requested}: " + (o.error?.let { "ERROR $it" } ?: "reply ${r?.model}/${r?.backend} · wall ${o.clientWallMs} ms · load ${r?.loadMs} ms · generation ${r?.generationMs} ms · reused ${r?.reused} · chars ${r?.chars}" +
                    " · ${c?.words ?: 0} words · ${o.completeness?.state ?: "-"}"))
                c?.let { appendLine("    ${it.headline()}"); it.summary().forEach { (cat, line) -> appendLine("    ${cat.title}: $line") } }
                c?.findings?.forEach { appendLine("    ${it.severity} [${it.category.name}] ${it.code}: ${it.message}") }
            }
            for (o in comparison) appendLine("\n${o.requested} — AI text verbatim:\n${o.result?.raw ?: o.error}")
            s?.let { appendLine("\nPrompt sent (identical for every run):\n${it.prompt}") }
            append("Advisory only. Official BOM warnings and measured observations take precedence.")
        }
    }

    private fun isAuth(text: String?) = text?.contains("AUTH", ignoreCase = true) == true || text?.contains("pair", ignoreCase = true) == true
    private fun authOrFail(text: String?) {
        if (isAuth(text)) {
            closeGateway(); code = null; ready = null; phase = AiPhase.AUTH_FAILED
            message = "Pairing refused (the code may have been rotated or companion access turned off). Copy a fresh code from Dennis AI Core → Companion Access."
        } else fail(text ?: "Dennis AI Core returned an error.")
    }

    private fun fail(why: String) {
        handler.removeCallbacks(connectTimeout); handler.removeCallbacks(readyTimeout)
        closeGateway(); ready = null; phase = AiPhase.UNAVAILABLE; message = why
    }

    private fun closeGateway() {
        handler.removeCallbacks(connectTimeout); handler.removeCallbacks(readyTimeout)
        gateway?.let { runCatching { it.close() } }   // never reused after close; a new one is made on the next connect
        gateway = null; pingId = -1
    }

    /** Plain-text report for copying. Never includes the pairing code. */
    fun report(appVersion: String): String {
        val o = outcome ?: return "No AI result yet."
        val r = o.result
        val stale = o.kind == AiKind.LIVE_ADVISORY && o.snapshotId != currentSnapshotId
        return buildString {
            appendLine("SEQ Weather $appVersion · AI revision $AI_REVISION · local AI report (Dennis AI Core ${ready?.coreVersion ?: "?"}, protocol 1)")
            if (o.kind == AiKind.TEST_SCENARIO) appendLine("TEST SCENARIO, not live data: ${o.snapshot?.scenario}")
            o.snapshot?.takeIf { it.regionalOnly }?.let { appendLine(Evidence.regionalOnlyBanner(it)) }
            appendLine("Snapshot: ${o.snapshotId} · ${o.snapshotSummary}${if (stale) " · SUPERSEDED (the screen now shows newer data)" else ""}")
            appendLine("Request: ${o.requested} · client wall time ${o.clientWallMs} ms")
            if (o.error != null) appendLine("Error: ${o.error}")
            if (r != null) {
                appendLine("Reply: profile ${r.profile} · model ${r.model} · backend ${r.backend} · validated ${r.validated} · possiblyTruncated ${r.possiblyTruncated} · fallbackUsed ${r.fallbackUsed}")
                appendLine("Timing: load ${r.loadMs} ms · generation ${r.generationMs} ms · total ${r.totalMs} ms · reused ${r.reused} · context ${r.context} · max ${r.max}" +
                    " · output tokens ${r.outputTokens?.let { "$it (key ${r.outputTokensKey})" } ?: "not reported"} · chars ${r.chars}")
                appendLine("Reply keys: ${r.keys.joinToString(", ")}")
                o.completeness?.let { appendLine("Completeness: ${it.label} [${it.state}]") }
                o.profileMismatch?.let { appendLine("Mismatch: $it") }
                if (o.checkProblems.isNotEmpty()) appendLine("Check against expected fixture: FAIL (${o.checkProblems.joinToString("; ")})")
                else if (o.kind == AiKind.TEST_CALCULATION || o.kind == AiKind.TEST_ADVISORY) appendLine("Check against expected fixture: PASS")
                if (o.kind == AiKind.TEST_CALCULATION) appendLine("Independent calculation (CPU maths):\n${r.raw}")
                else {
                    appendLine("Typed measurements sent: ${o.typedSent ?: "none — ${o.typedReason ?: ""}"}")
                    appendLine("Independent calculations: ${r.verifiedCalculations ?: "none"}")
                    o.snapshot?.let { appendLine(Evidence.text(it)) }
                    o.claims?.let { c ->
                        appendLine("App checks of the AI text (deterministic, not AI): ${c.headline()}")
                        c.summary().forEach { (cat, line) -> appendLine("  ${cat.title}: $line") }
                        c.numbers.forEach { appendLine("  number ${it.text}${it.label?.let { l -> " [$l]" } ?: ""}: ${it.verdict}") }
                        c.findings.forEach { appendLine("  ${it.severity} [${it.category.name}] ${it.code}: ${it.message}${if (it.quote.isNotEmpty()) " — \"${it.quote}\"" else ""}") }
                    }
                    appendLine("AI interpretation (${r.advisoryLabels().joinToString(" · ")}), verbatim:\n${r.raw}")
                    o.prompt?.let { appendLine("Prompt sent:\n$it") }
                }
            }
            append("Advisory only. Official BOM warnings and measured observations take precedence.")
        }
    }

    override fun onCleared() {
        cancelActive(quiet = true)
        closeGateway()
        handler.removeCallbacksAndMessages(null)
    }
}
