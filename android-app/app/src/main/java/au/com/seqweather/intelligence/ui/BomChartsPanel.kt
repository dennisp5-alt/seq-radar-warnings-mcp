package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.investigation.BomSources
import au.com.seqweather.intelligence.investigation.PlaceRef
import au.com.seqweather.intelligence.investigation.SuppliedChart
import java.time.Instant

/** Chart notes survive rotation and process recreation; they are never written to storage and never leave the device unless exported. */
val ChartNotesSaver = listSaver<List<SuppliedChart>, String>(
    save = { notes -> notes.flatMap { listOf(it.resourceId, it.chart, it.level ?: "", it.initUtc ?: "", it.validUtc ?: "", it.viewedUtc ?: "", it.note) } },
    restore = { flat -> flat.chunked(7).filter { it.size == 7 }.map { f ->
        SuppliedChart(f[0], f[1], f[2].ifBlank { null }, f[3].ifBlank { null }, f[4].ifBlank { null }, f[5].ifBlank { null }, f[6]) } },
)

object ChartNoteInput {
    /**
     * "2026-12-29 06:00", "2026-12-29 0600", "2026-12-29T06:00Z" or "2026-12-29T06:00:00Z" → "2026-12-29T06:00Z".
     * Blank → null. Anything else is kept as typed, so the report shows the problem instead of the app guessing a time.
     */
    fun utc(text: String): String? {
        val s = text.trim().removeSuffix("UTC").removeSuffix("Z").trim()
        if (s.isEmpty()) return null
        val m = Regex("^(\\d{4}-\\d{2}-\\d{2})[ T](\\d{2}):?(\\d{2})(:\\d{2})?$").find(s) ?: return text.trim()
        return "${m.groupValues[1]}T${m.groupValues[2]}:${m.groupValues[3]}Z"
    }

    private val MINUTE = java.time.format.DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm'Z'").withZone(java.time.ZoneOffset.UTC)
    fun now(at: Instant = Instant.now()): String = MINUTE.format(at)

    fun shortTitle(title: String) = title.substringBefore(" (").let { if (it.length > 32) it.take(31) + "…" else it }
}

/**
 * Bureau charts inside the Investigation screen (no new main screen): links that open the Bureau's own pages only when
 * tapped, and the person's own notes about a chart they looked at, which become user-supplied evidence in the export.
 * Nothing here makes a network request or stores a chart image.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BomChartsPanel(place: PlaceRef, notes: List<SuppliedChart>, onAdd: (SuppliedChart) -> Unit, onRemove: (Int) -> Unit, beforeExternalApp: () -> Unit) {
    val uri = LocalUriHandler.current
    var open by rememberSaveable { mutableStateOf(false) }
    val viewers = BomSources.viewers(place)
    Column(verticalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.testTag("bom-panel")) {
        TextButton(onClick = { open = !open }, modifier = Modifier.heightIn(min = 48.dp).testTag("bom-panel-toggle")) {
            Text((if (open) "Hide " else "Show ") + "Bureau charts and chart notes" + (if (notes.isEmpty()) "" else " (${notes.size} note${if (notes.size == 1) "" else "s"})"),
                color = Cyan, fontWeight = FontWeight.SemiBold)
        }
        if (!open) return@Column
        Text("Opens the Bureau of Meteorology's own pages in your browser. The app downloads nothing from them; only the notes you add here go into the export, marked as yours.",
            color = TextMuted, fontSize = 13.sp)
        viewers.forEach { v ->
            OutlinedButton(onClick = { try { beforeExternalApp(); uri.openUri(v.page!!) } catch (_: Exception) { } },
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp).testTag("bom-link-${v.id}")) {
                Column(Modifier.fillMaxWidth()) {
                    Text(v.title, color = TextMain, fontSize = 14.sp)
                    Text(v.kind.label, color = TextMuted, fontSize = 12.sp)
                }
            }
        }

        Text("Add a chart note", color = TextMain, fontWeight = FontWeight.SemiBold, modifier = Modifier.semantics { heading() })
        var chartId by rememberSaveable { mutableStateOf("access_charts") }
        var chart by rememberSaveable { mutableStateOf("") }
        var level by rememberSaveable { mutableStateOf("") }
        var base by rememberSaveable { mutableStateOf("") }
        var valid by rememberSaveable { mutableStateOf("") }
        var note by rememberSaveable { mutableStateOf("") }
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            viewers.forEach { v ->
                FilterChip(selected = v.id == chartId, onClick = { chartId = v.id }, label = { Text(ChartNoteInput.shortTitle(v.title)) },
                    modifier = Modifier.heightIn(min = 48.dp).testTag("bom-note-chart-${v.id}"),
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Cyan, selectedLabelColor = Ink, labelColor = TextMain))
            }
        }
        OutlinedTextField(chart, { chart = it.take(160) }, label = { Text("What the chart heading shows (e.g. 850 hPa wind)") }, singleLine = true,
            modifier = Modifier.fillMaxWidth().testTag("bom-note-what"))
        OutlinedTextField(level, { level = it.take(60) }, label = { Text("Level, as the chart heading shows it (optional)") }, singleLine = true,
            modifier = Modifier.fillMaxWidth().testTag("bom-note-level"))
        OutlinedTextField(base, { base = it.take(25) }, label = { Text("Model run (base) time from the heading, UTC") }, singleLine = true,
            modifier = Modifier.fillMaxWidth().testTag("bom-note-base"))
        OutlinedTextField(valid, { valid = it.take(25) }, label = { Text("Valid or analysis time from the heading, UTC") }, singleLine = true,
            modifier = Modifier.fillMaxWidth().testTag("bom-note-valid"))
        OutlinedTextField(note, { note = it.take(600) }, label = { Text("What you saw") }, minLines = 2,
            modifier = Modifier.fillMaxWidth().testTag("bom-note-text"))
        Button(enabled = chart.isNotBlank() && note.isNotBlank(), onClick = {
            onAdd(SuppliedChart(chartId, chart.trim(), level.trim().ifBlank { null }, ChartNoteInput.utc(base), ChartNoteInput.utc(valid),
                ChartNoteInput.now(), note.trim()))
            chart = ""; level = ""; base = ""; valid = ""; note = ""
        }, modifier = Modifier.heightIn(min = 48.dp).testTag("bom-note-add"), colors = ButtonDefaults.buttonColors(containerColor = Cyan, contentColor = Ink)) { Text("Add note to the export") }
        notes.forEachIndexed { i, n ->
            Column(Modifier.fillMaxWidth().testTag("bom-note-$i")) {
                Text("${i + 1}. ${BomSources.byId(n.resourceId)?.let { ChartNoteInput.shortTitle(it.title) } ?: n.resourceId}: ${n.chart}" +
                    listOfNotNull(n.level, n.validUtc?.let { "valid $it" }).joinToString(", ", prefix = if (n.level != null || n.validUtc != null) " (" else "", postfix = if (n.level != null || n.validUtc != null) ")" else ""),
                    color = TextMain, fontSize = 13.sp)
                Text(n.note, color = TextMuted, fontSize = 12.sp)
                TextButton(onClick = { onRemove(i) }, modifier = Modifier.heightIn(min = 48.dp).testTag("bom-note-remove-$i")) { Text("Remove", color = Amber) }
            }
        }
    }
}
