package au.com.seqweather.intelligence.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.BuildConfig
import au.com.seqweather.intelligence.ai.AiCoreViewModel
import au.com.seqweather.intelligence.ai.AiKind
import au.com.seqweather.intelligence.ai.AiPhase
import au.com.seqweather.intelligence.ai.SnapshotBuilder
import au.com.seqweather.intelligence.data.WeatherUiState

/**
 * Optional "Local AI analysis" (Dennis AI Core). Opt-in, on demand, never automatic. Kept separate from the
 * official warnings and the forecast above it, which it never changes. Works (as "not paired") without Core.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AiAnalysisCard(ai: AiCoreViewModel, data: WeatherUiState) {
    val context = LocalContext.current
    val snapshot = remember(data.place.id, data.severe.receivedMs, data.observations.receivedMs) {
        data.severe.payload?.let { SnapshotBuilder.build(data.place.id, data.place.label, data.observations.payload, it, System.currentTimeMillis()) }
    }
    LaunchedEffect(snapshot?.id) { ai.onSnapshot(snapshot?.id) }
    var code by remember { mutableStateOf("") }
    var tools by remember { mutableStateOf(false) }

    WeatherCard {
        Text("Local AI analysis (optional)", color = TextMain, fontWeight = FontWeight.Bold, fontSize = 16.sp)
        Text("Runs on Dennis AI Core on this phone (Gemma E2B). Advisory only: it does not change, issue or replace warnings. " +
            "Official BOM warnings and measured observations take precedence.", color = TextMuted, fontSize = 12.sp, lineHeight = 17.sp)
        val colour = when (ai.phase) { AiPhase.READY -> Teal; AiPhase.UNAVAILABLE, AiPhase.AUTH_FAILED -> Amber; else -> TextMuted }
        Text(ai.message, color = colour, fontSize = 12.sp, lineHeight = 17.sp)

        when (ai.phase) {
            AiPhase.UNPAIRED, AiPhase.AUTH_FAILED, AiPhase.UNAVAILABLE -> {
                if (ai.phase == AiPhase.UNAVAILABLE && ai.hasCode) {
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedButton(onClick = ai::connect) { Text("Reconnect") }
                        TextButton(onClick = ai::unpair) { Text("Unpair", color = Amber) }
                    }
                } else {
                    OutlinedTextField(value = code, onValueChange = { code = it.filter { c -> c.isLetterOrDigit() }.take(48) },
                        label = { Text("Pairing code (from Dennis AI Core → Companion Access)") }, singleLine = true,
                        visualTransformation = PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, autoCorrectEnabled = false),
                        modifier = Modifier.fillMaxWidth())
                    Button(enabled = code.length == 48, onClick = { ai.pair(code); code = "" }) { Text("Connect") }
                    Text("The code stays in this app's memory only and is never shown, copied or logged. You will re-enter it after the app is closed.",
                        color = TextMuted, fontSize = 11.sp, lineHeight = 15.sp)
                }
            }
            AiPhase.CONNECTING, AiPhase.AUTHORISING -> TextButton(onClick = ai::unpair) { Text("Stop", color = Amber) }
            AiPhase.READY -> {
                if (snapshot != null) {
                    Text("Snapshot ${snapshot.id}: ${snapshot.summary}", color = TextMuted, fontSize = 11.sp, lineHeight = 15.sp)
                    Text("Typed calculator input: ${snapshot.typedReason}", color = TextMuted, fontSize = 11.sp, lineHeight = 15.sp)
                } else Text("The severe weather data has not loaded, so there is nothing to analyse yet.", color = Amber, fontSize = 12.sp)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Button(enabled = !ai.busy && snapshot != null && ai.ready?.e2b == true, onClick = { snapshot?.let(ai::analyse) }) { Text("Analyse this snapshot") }
                    if (ai.busy) OutlinedButton(onClick = ai::cancel) { Text("Cancel") }
                    TextButton(onClick = ai::unpair) { Text("Unpair", color = Amber) }
                }
            }
        }

        ai.active?.let { a ->
            Text("${if (a.kind == AiKind.LIVE_ADVISORY) "Analysing ${a.placeLabel}" else "Running test"} · Core: ${a.status}. " +
                "A cold start can take tens of seconds; Cancel stops waiting.", color = Cyan, fontSize = 12.sp, lineHeight = 17.sp)
        }

        ai.outcome?.let { o ->
            val superseded = o.kind == AiKind.LIVE_ADVISORY && o.snapshotId != ai.currentSnapshotId
            if (superseded) Notice("This result belongs to an earlier snapshot (${o.snapshotSummary}). The screen now shows newer data; run the analysis again.", warning = true)
            if (o.kind != AiKind.LIVE_ADVISORY) Text(au.com.seqweather.intelligence.ai.AiFixture.LABEL.uppercase(), color = Amber, fontSize = 11.sp, fontWeight = FontWeight.Bold)
            o.error?.let { Text(it, color = Amber, fontSize = 12.sp) }
            o.result?.let { r ->
                Text("Reply: ${r.profile} · model ${r.model} · ${r.backend} · ${o.clientWallMs} ms on this phone" +
                    (r.totalMs?.let { " (Core engine $it ms${if (r.reused == true) ", reused" else ""})" } ?: ""), color = TextMuted, fontSize = 11.sp)
                o.profileMismatch?.let { Text("Check: $it", color = Amber, fontSize = 11.sp) }
                if (o.kind != AiKind.LIVE_ADVISORY) Text(if (o.checkProblems.isEmpty()) "Independent values match the expected fixture: PASS" else "Fixture check: FAIL (${o.checkProblems.joinToString("; ")})",
                    color = if (o.checkProblems.isEmpty()) Teal else Red, fontSize = 12.sp)
                if (o.kind == AiKind.TEST_CALCULATION) {
                    Text("Independent calculation (CPU maths, no AI)", color = TextMain, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                    SelectionContainer { Text(r.raw ?: "—", color = TextMain, fontSize = 11.sp, lineHeight = 15.sp) }
                } else {
                    Text("Independent calculations", color = TextMain, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                    Text(r.verifiedCalculations ?: "None: ${o.typedReason ?: "no typed values were sent"}", color = TextMuted, fontSize = 11.sp, lineHeight = 15.sp)
                    Text("AI interpretation", color = TextMain, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                    r.advisoryLabels().forEach { Text(it, color = Amber, fontSize = 11.sp) }
                    SelectionContainer { Text(r.raw ?: "—", color = TextMain, fontSize = 13.sp, lineHeight = 19.sp) }
                }
            }
            OutlinedButton(onClick = { copy(context, ai.report(BuildConfig.VERSION_NAME)) }) { Text("Copy report") }
        }

        if (ai.phase == AiPhase.READY) {
            TextButton(onClick = { tools = !tools }) { Text(if (tools) "Hide test tools" else "Test tools (hypothetical fixture)", color = TextMuted) }
            if (tools) FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(enabled = !ai.busy, onClick = ai::runTestCalculation) { Text("TEST calculator") }
                OutlinedButton(enabled = !ai.busy && ai.ready?.e2b == true, onClick = ai::runTestAdvisory) { Text("TEST advisory") }
            }
        }
    }
}

private fun copy(context: Context, text: String) {
    (context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("SEQ Weather AI report", text))
}
