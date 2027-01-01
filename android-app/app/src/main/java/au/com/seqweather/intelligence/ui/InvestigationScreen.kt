package au.com.seqweather.intelligence.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.util.Log
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.FileProvider
import au.com.seqweather.intelligence.BuildConfig
import au.com.seqweather.intelligence.data.DeepOutcome
import au.com.seqweather.intelligence.data.DeepProfileClient
import au.com.seqweather.intelligence.data.InvestigationSnapshot
import au.com.seqweather.intelligence.data.WeatherPlace
import au.com.seqweather.intelligence.investigation.DeepProfileSnapshot
import au.com.seqweather.intelligence.data.WeatherRepository
import au.com.seqweather.intelligence.data.WeatherUiState
import au.com.seqweather.intelligence.investigation.Detail
import au.com.seqweather.intelligence.investigation.Format
import au.com.seqweather.intelligence.investigation.InvestigationEngine
import au.com.seqweather.intelligence.investigation.InvestigationExport
import au.com.seqweather.intelligence.investigation.Json
import au.com.seqweather.intelligence.investigation.PlaceRef
import au.com.seqweather.intelligence.investigation.Profile
import au.com.seqweather.intelligence.investigation.SuppliedChart
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import java.io.File
import java.time.Instant

/** What the screen shows about the snapshot itself, read from the same report that is exported. */
data class InvestigationResult(val export: InvestigationExport, val complete: Boolean, val summary: String,
                               val retrieved: List<String>, val unavailable: List<String>, val stale: List<String>, val generationMs: Long)

object InvestigationRunner {
    /** Builds the report once and renders the selected format from it, so the preview is exactly the exported text. */
    fun run(state: WeatherUiState, referenceMs: Long, profile: Profile, format: Format, exportTime: Instant, previous: Pair<String, Long>? = null,
            detail: Detail = Detail.FULL, notes: List<SuppliedChart> = emptyList(), deep: DeepProfileSnapshot? = null): InvestigationResult {
        val t0 = System.nanoTime()
        val input = InvestigationSnapshot.from(state, BuildConfig.VERSION_NAME, Instant.ofEpochMilli(referenceMs), previous, notes, deep)
        val report = InvestigationEngine.report(input, profile, exportTime)
        // Compact is a view of this same report (same evidence hash); Standard has no Compact option.
        val export = InvestigationEngine.exportFrom(input, report, profile, format, if (profile == Profile.STANDARD) Detail.FULL else detail)
        val ms = (System.nanoTime() - t0) / 1_000_000
        val sources = report.arr("sources")
        val comp = report.obj("completeness")
        fun label(j: Json) = j.str("label") ?: ""
        val prefix = when (comp?.str("status")) { "incomplete" -> "Incomplete cache. "; "stale" -> "Stale cache. "; else -> "" }
        return InvestigationResult(export, comp?.bool("complete") == true, prefix + screenSummary(sources),
            sources.filter { it.str("retrieved_aest") != null }.map { "${label(it)}: ${it.str("retrieved_aest")} (${shortFreshness(it.str("freshness"))})" },
            sources.filter { it.str("availability") == "not cached" || it.str("availability") == "unreadable" }.map(::label),
            sources.filter { it.str("freshness") == "stale" || it.bool("saved_copy") == true }.map(::label), ms)
    }

    /**
     * Display-only chunks of the exact export text: 30 lines each, with any line longer than 2,000 characters (the Compact
     * JSON is one line) shown in 2,000-character pieces. Copy, share and save always use the unsplit text.
     */
    fun previewChunks(content: String): List<String> =
        content.lines().flatMap { if (it.length > 2000) it.chunked(2000) else listOf(it) }.chunked(30).map { it.joinToString("\n") }

    /** "fresh (rule: …)" → "fresh"; "age only (the app has no freshness rule …)" → "age only". The report keeps the full text. */
    fun shortFreshness(f: String?): String = (f ?: "unknown").substringBefore(" (")

    /** A short on-screen status; the full availability, freshness and evidence statement is in the report itself. */
    fun screenSummary(sources: List<Json>): String {
        val missing = sources.count { it.str("availability") != "cached" }
        val fresh = sources.count { shortFreshness(it.str("freshness")) == "fresh" }
        val stale = sources.count { it.str("freshness") == "stale" || it.bool("saved_copy") == true }
        val ageOnly = sources.count { shortFreshness(it.str("freshness")) == "age only" }
        val head = if (missing == 0) "All ${sources.size} feeds cached and readable." else "$missing of ${sources.size} feeds not cached or unreadable."
        return "$head Fresh under the app's rules: $fresh; stale or saved: $stale; age only (no app rule): $ageOnly. " +
            "The report states what this does and does not cover."
    }
}

/**
 * Investigation: one screen that assembles the evidence the app already holds into a Standard, Deep or Severe report
 * and lets the person copy, share or save it. It makes no weather request. Sharing is always the person's choice.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun InvestigationScreen(data: WeatherUiState, beforeExternalApp: () -> Unit,
                        deepFetcher: suspend (WeatherPlace) -> DeepOutcome = { DeepProfileClient().fetch(it) }) {
    val context = LocalContext.current
    // The snapshot reference time is fixed when the screen opens (kept across rotation and process recreation).
    var referenceMs by rememberSaveable { mutableStateOf(System.currentTimeMillis()) }
    var profileId by rememberSaveable { mutableStateOf(Profile.STANDARD.id) }
    var formatId by rememberSaveable { mutableStateOf(Format.MARKDOWN.id) }
    var detailId by rememberSaveable { mutableStateOf(Detail.FULL.id) }
    var notes by rememberSaveable(stateSaver = ChartNotesSaver) { mutableStateOf(emptyList<SuppliedChart>()) }
    var message by remember { mutableStateOf<String?>(null) }
    val profile = Profile.entries.first { it.id == profileId }
    val format = Format.entries.first { it.id == formatId }
    val detail = Detail.entries.first { it.id == detailId }
    var result by remember { mutableStateOf<InvestigationResult?>(null) }
    var failure by remember { mutableStateOf<String?>(null) }
    // Deep acquisition: held only in this screen (never stored on the device), cleared when the place changes, and only
    // fetched when the person taps "Request deep profile". Standard reports never include it.
    var deep by remember(data.place.id) { mutableStateOf<DeepProfileSnapshot?>(null) }
    var deepBusy by remember(data.place.id) { mutableStateOf(false) }
    var deepMessage by remember(data.place.id) { mutableStateOf<String?>(null) }
    val scope = rememberCoroutineScope()
    val deepInReport = deep.takeIf { profile != Profile.STANDARD }

    LaunchedEffect(referenceMs, profileId, formatId, detailId, data.place.id, notes, deepInReport) {
        result = null; failure = null
        try {
            // On-device only (a small preferences read), no request.
            val previous = WeatherRepository(context.applicationContext).previousModelEvidence(data.place)
            val r = withContext(Dispatchers.Default) { InvestigationRunner.run(data, referenceMs, profile, format, Instant.now(), previous, detail, notes, deepInReport) }
            Log.i("SEQInvestigation", "generated profile=${profile.id} format=${format.id} detail=${r.export.detail.id} chars=${r.export.content.length} ms=${r.generationMs}")
            result = r
        } catch (e: Exception) {
            failure = "The report could not be generated (${e.javaClass.simpleName}). The weather screens are unaffected."
        }
    }

    // One system file picker per format, so the saved file gets the right type.
    val onSaved: (Uri?) -> Unit = { uri ->
        val r = result
        message = when {
            r == null -> null
            uri == null -> "Save cancelled."
            else -> try {
                context.contentResolver.openOutputStream(uri, "wt")!!.use { it.write(r.export.content.toByteArray(Charsets.UTF_8)) }
                "Saved ${r.export.fileName}."
            } catch (e: Exception) { "Could not save the file (${e.javaClass.simpleName})." }
        }
    }
    val saveText = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument(Format.TEXT.mime), onSaved)
    val saveMarkdown = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument(Format.MARKDOWN.mime), onSaved)
    val saveJson = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument(Format.JSON.mime), onSaved)

    LazyColumn(Modifier.fillMaxSize().testTag("investigation-screen"), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Text("Investigation", color = TextMain, fontSize = 22.sp, fontWeight = FontWeight.Bold, modifier = Modifier.semantics { heading() })
            Spacer(Modifier.height(4.dp))
            Text("An evidence snapshot from the data this app has already retrieved for ${data.place.label}, to read or to investigate with any tool you choose. " +
                "It is not a warning; official BOM warnings always take precedence.", color = TextMuted, fontSize = 14.sp)
        }
        item {
            Text("Profile", color = TextMain, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Profile.entries.forEach { p ->
                    FilterChip(selected = p == profile, onClick = { profileId = p.id }, label = { Text(p.title.removeSuffix(" Investigation")) },
                        modifier = Modifier.heightIn(min = 48.dp).testTag("profile-${p.id}"),
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Cyan, selectedLabelColor = Ink, labelColor = TextMain))
                }
            }
            if (profile != Profile.STANDARD) {
                Text("Export", color = TextMain, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Detail.entries.forEach { d ->
                        FilterChip(selected = d == detail, onClick = { detailId = d.id }, label = { Text(d.title) },
                            modifier = Modifier.heightIn(min = 48.dp).testTag("detail-${d.id}"),
                            colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Cyan, selectedLabelColor = Ink, labelColor = TextMain))
                    }
                }
                Text(if (detail == Detail.FULL) "Every hourly table and all provenance, for detailed scientific investigation."
                    else "The same evidence, with hourly tables summarised as changes, peaks and model differences, for an AI assistant.", color = TextMuted, fontSize = 13.sp)
            }
            Text("Format", color = TextMain, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf(Format.MARKDOWN to "Markdown", Format.TEXT to "Plain text", Format.JSON to "JSON").forEach { (f, label) ->
                    FilterChip(selected = f == format, onClick = { formatId = f.id }, label = { Text(label) },
                        modifier = Modifier.heightIn(min = 48.dp).testTag("format-${f.id}"),
                        colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Cyan, selectedLabelColor = Ink, labelColor = TextMain))
                }
            }
        }
        // Actions first, so Copy, Share and Save are reachable without scrolling at any font size or orientation.
        item {
            val r = result
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Button(enabled = r != null, onClick = {
                    val x = r ?: return@Button
                    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
                    cm.setPrimaryClip(ClipData.newPlainText(x.export.fileName, x.export.content))
                    message = "Copied the ${profile.title} (${format.id}) to the clipboard."
                }, modifier = Modifier.heightIn(min = 48.dp).testTag("action-copy"),
                    colors = ButtonDefaults.buttonColors(containerColor = Cyan, contentColor = Ink)) { Text("Copy") }
                OutlinedButton(enabled = r != null, onClick = {
                    val x = r ?: return@OutlinedButton
                    message = try { beforeExternalApp(); share(context, x.export); null } catch (e: Exception) { "Could not open sharing (${e.javaClass.simpleName})." }
                }, modifier = Modifier.heightIn(min = 48.dp).testTag("action-share")) { Text("Share", color = TextMain) }
                OutlinedButton(enabled = r != null, onClick = {
                    val x = r ?: return@OutlinedButton
                    beforeExternalApp()
                    when (x.export.format) { Format.TEXT -> saveText; Format.MARKDOWN -> saveMarkdown; Format.JSON -> saveJson }.launch(x.export.fileName)
                }, modifier = Modifier.heightIn(min = 48.dp).testTag("action-save")) { Text("Save file", color = TextMain) }
                OutlinedButton(onClick = { referenceMs = System.currentTimeMillis() },
                    modifier = Modifier.heightIn(min = 48.dp).testTag("action-resnapshot")) { Text("New snapshot", color = TextMain) }
            }
            message?.let { Text(it, color = Teal, fontSize = 13.sp, modifier = Modifier.padding(top = 6.dp).semantics { liveRegion = LiveRegionMode.Polite }.testTag("investigation-message")) }
        }
        // Deep acquisition (Deep and Severe only): one explicit request per tap; nothing happens until the person asks.
        if (profile != Profile.STANDARD) item {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp), modifier = Modifier.testTag("deep-section")) {
                Text("Deep acquisition (optional)", color = TextMain, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
                Text("Requests a deep atmospheric profile for ${data.place.label} from four models, one request each, from the SEQ Weather service " +
                    "(shared daily limit). It adds a separate section to this export only. Environmental evidence, not a forecast; the app's " +
                    "assessment and warnings do not change.", color = TextMuted, fontSize = 13.sp)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (deep == null) OutlinedButton(enabled = !deepBusy, onClick = {
                        deepBusy = true; deepMessage = null
                        scope.launch {
                            when (val o = deepFetcher(data.place)) {
                                // A deep profile makes the Full export large (about 0.6 MB of JSON), so Compact becomes the
                                // selected choice; Full stays one tap away. Both are views of the same report (same hash).
                                is DeepOutcome.Added -> { deep = o.snapshot; deepMessage = o.summary + " Compact export selected; Full remains available."; detailId = Detail.COMPACT.id }
                                is DeepOutcome.Refused -> deepMessage = o.message
                            }
                            deepBusy = false
                        }
                    }, modifier = Modifier.heightIn(min = 48.dp).testTag("deep-request")) { Text(if (deepBusy) "Requesting deep profile…" else "Request deep profile", color = TextMain) }
                    else OutlinedButton(onClick = { deep = null; deepMessage = "Deep profile removed from this export." },
                        modifier = Modifier.heightIn(min = 48.dp).testTag("deep-remove")) { Text("Remove deep profile", color = TextMain) }
                }
                if (deepBusy) CircularProgressIndicator()
                deepMessage?.let { Text(it, color = if (deep != null) Teal else Amber, fontSize = 13.sp,
                    modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }.testTag("deep-message")) }
            }
        }
        // Bureau charts: links to the Bureau's own pages and the person's chart notes (inside Investigation; no new screen).
        item {
            BomChartsPanel(PlaceRef(data.place.id, data.place.label, data.place.region, data.place.isTown), notes,
                onAdd = { notes = notes + it }, onRemove = { i -> notes = notes.filterIndexed { j, _ -> j != i } }, beforeExternalApp = beforeExternalApp)
        }
        item {
            val r = result
            when {
                failure != null -> Notice(failure!!, warning = true)
                r == null -> Column { CircularProgressIndicator(); Text("Assembling the report from cached data…", color = TextMuted) }
                else -> Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.testTag("investigation-status")) {
                    Notice(r.summary, warning = !r.complete)
                    if (r.unavailable.isNotEmpty()) Text("Unavailable: ${r.unavailable.joinToString(", ")}", color = Amber, fontSize = 13.sp)
                    if (r.stale.isNotEmpty()) Text("Stale or saved copies: ${r.stale.joinToString(", ")}", color = Amber, fontSize = 13.sp)
                    Text("Evidence retrieved:", color = TextMain, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    r.retrieved.forEach { Text(it, color = TextMuted, fontSize = 12.sp) }
                    Text("Snapshot hash ${r.export.evidenceHash.take(16)}…", color = TextMuted, fontSize = 12.sp)
                    Text("Preview (exactly what is copied, shared or saved):", color = TextMain, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
                }
            }
        }
        // The preview in chunks of lines, so long reports stay smooth to scroll and readable by TalkBack.
        val content = result?.export?.content
        if (content != null) {
            val chunks = InvestigationRunner.previewChunks(content)
            items(chunks.size) { i ->
                SelectionContainer {
                    Text(chunks[i], color = TextMain, fontSize = 12.sp, fontFamily = if (format == Format.JSON) FontFamily.Monospace else FontFamily.Default,
                        modifier = Modifier.fillMaxWidth().testTag("preview-$i"))
                }
            }
        }
    }
}

/** Share as a file through the existing FileProvider (app cache, shared/ folder); text formats also carry the text. */
private fun share(context: Context, export: InvestigationExport) {
    val dir = File(context.cacheDir, "shared").apply { mkdirs() }
    dir.listFiles()?.filter { it.name.startsWith("seq-weather-investigation-") }?.forEach { it.delete() }
    val file = File(dir, export.fileName).apply { writeText(export.content, Charsets.UTF_8) }
    val uri = FileProvider.getUriForFile(context, context.packageName + ".share", file)
    val send = Intent(Intent.ACTION_SEND).apply {
        type = export.format.mime
        putExtra(Intent.EXTRA_STREAM, uri)
        putExtra(Intent.EXTRA_SUBJECT, "SEQ Weather ${export.profile.title}")
        if (export.format != Format.JSON && export.content.length < 200_000) putExtra(Intent.EXTRA_TEXT, export.content)
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }
    context.startActivity(Intent.createChooser(send, "Share investigation"))
}
