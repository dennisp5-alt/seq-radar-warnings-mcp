package au.com.seqweather.investigate

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Phase 6 experimental Investigate screen, in its own experimental app (the production app is unchanged).
 * It reads stored investigation results in the dwie-contracts-1 format: from the local read-only DWIE preview
 * API when BuildConfig.DWIE_API is set and reachable, otherwise from the copy bundled in the experimental build.
 * It never starts a model retrieval and computes no forecast of its own.
 */
private const val CONTRACTS = "dwie-contracts-1"
private val SECTIONS = listOf("overview" to "Overview", "evolution" to "Evolution", "diagnostics" to "Atmosphere", "observations" to "Observations", "report" to "Report")

data class Loaded(val json: JSONObject?, val from: String, val error: String? = null)

suspend fun loadContract(context: Context, section: String): Loaded = withContext(Dispatchers.IO) {
    val api = BuildConfig.DWIE_API
    if (api.isNotBlank()) {
        try {
            val c = URL("$api/api/v1/$section?target=tgt-christmas-day-2026-5d7403fc").openConnection() as HttpURLConnection
            c.connectTimeout = 3000; c.readTimeout = 5000
            if (c.responseCode == 200) return@withContext Loaded(JSONObject(c.inputStream.bufferedReader().readText()), "local DWIE preview API")
        } catch (_: Exception) { /* fall back to the bundled copy */ }
    }
    try {
        Loaded(JSONObject(context.assets.open("dwie/$section.json").bufferedReader().readText()), "bundled stored result")
    } catch (e: Exception) {
        Loaded(null, "none", "Investigation data is not bundled in this build.")
    }
}

private fun JSONArray?.strings(): List<String> = if (this == null) emptyList() else (0 until length()).map { optString(it) }
private fun JSONObject.str(k: String): String? = if (isNull(k) || !has(k)) null else optString(k)

@Composable
fun InvestigateScreen() {
    val context = LocalContext.current
    var section by remember { mutableStateOf("overview") }
    var loaded by remember { mutableStateOf<Loaded?>(null) }
    LaunchedEffect(section) { loaded = null; loaded = loadContract(context, section) }
    Column(Modifier.fillMaxSize()) {
        ScrollableTabRow(selectedTabIndex = SECTIONS.indexOfFirst { it.first == section }, containerColor = Panel, edgePadding = 8.dp) {
            SECTIONS.forEach { (id, title) -> Tab(selected = section == id, onClick = { section = id }, text = { Text(title, maxLines = 1) }) }
        }
        val l = loaded
        when {
            l == null -> Box(Modifier.fillMaxSize().padding(24.dp)) { Text("Reading stored results…", color = TextMuted) }
            l.json == null -> Box(Modifier.padding(16.dp)) { Notice(l.error ?: "Unavailable", warning = true) }
            l.json.optString("version") != CONTRACTS -> Box(Modifier.padding(16.dp)) { Notice("Unsupported response version ${l.json.optString("version")}; expected $CONTRACTS.", warning = true) }
            else -> ContractView(section, l.json, l.from) { text -> copy(context, text) }
        }
    }
}

private fun copy(context: Context, text: String) {
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    cm.setPrimaryClip(ClipData.newPlainText("DWIE investigation", text))
}

@Composable
private fun ContractView(section: String, env: JSONObject, from: String, onCopy: (String) -> Unit) {
    val data = env.optJSONObject("data") ?: JSONObject()
    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Notice(env.optString("label") + " · source: $from", warning = env.optBoolean("synthetic")) }
        when (section) {
            "overview" -> overviewItems(data, onCopy)
            "evolution" -> evolutionItems(data)
            "diagnostics" -> diagnosticItems(data)
            "observations" -> observationItems(data)
            "report" -> item {
                InvCard {
                    Text(data.optString("text"), color = TextMain, fontSize = 12.sp)
                    TextButton(onClick = { onCopy(data.optString("text")) }) { Text("Copy full investigation") }
                }
            }
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.overviewItems(d: JSONObject, onCopy: (String) -> Unit) {
    val off = d.optJSONObject("official_warnings") ?: JSONObject()
    item {
        InvCard {
            Text("Official warnings — Bureau of Meteorology", color = Amber, fontWeight = FontWeight.SemiBold)
            Text(off.optString("status"), color = TextMain)
            Text(off.optString("note"), color = TextMuted, fontSize = 12.sp)
        }
    }
    val loc = d.optJSONObject("location") ?: JSONObject(); val tgt = d.optJSONObject("target") ?: JSONObject(); val ver = d.optJSONObject("version") ?: JSONObject()
    val sum = d.optJSONObject("summary") ?: JSONObject()
    item {
        InvCard {
            Heading(loc.optString("name"), eyebrow = "${tgt.str("name") ?: "Investigation"} · ${tgt.optString("focus_day")}", trailing = ver.optString("selected"))
            Text(sum.optString("statement"), color = TextMain)
            Text("Confidence: ${sum.str("confidence") ?: "not assessed"} · issued ${d.str("issue_utc") ?: "—"}", color = TextMuted, fontSize = 12.sp)
            TextButton(onClick = { onCopy("EXPERIMENTAL — independent investigation, not an official forecast. Official BOM warnings are authoritative.\n${loc.optString("name")}, ${tgt.optString("focus_day")}: ${sum.optString("statement")}\nProbabilities are raw ensemble fractions (uncalibrated). Accuracy: awaiting Phase 7 validation.") }) { Text("Copy forecast summary") }
        }
    }
    listOf("supporting" to "Supporting evidence", "limiting" to "Limiting evidence", "alternatives" to "Alternative scenarios").forEach { (k, title) ->
        item { InvCard { Text(title, color = Cyan, fontWeight = FontWeight.SemiBold); d.optJSONArray(k).strings().ifEmpty { listOf("None listed") }.forEach { Text("• $it", color = TextMain, fontSize = 13.sp) } } }
    }
    item {
        InvCard {
            Text("Confidence by dimension", color = Cyan, fontWeight = FontWeight.SemiBold)
            val c = d.optJSONArray("confidence") ?: JSONArray()
            for (i in 0 until c.length()) { val o = c.getJSONObject(i); Text("${o.optString("dimension")}: ${o.str("level") ?: "not assessed"}", color = TextMain, fontSize = 13.sp) }
            Text("Dimensions are never combined into one percentage.", color = TextMuted, fontSize = 11.sp)
        }
    }
    item {
        InvCard {
            Text("Model initialisation times", color = Cyan, fontWeight = FontWeight.SemiBold)
            val cy = d.optJSONObject("model_cycles") ?: JSONObject()
            cy.keys().forEach { Text("$it  ${cy.optString(it)}", color = TextMain, fontSize = 12.sp) }
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.evolutionItems(d: JSONObject) {
    val vs = d.optJSONArray("versions") ?: JSONArray()
    for (i in 0 until vs.length()) { val v = vs.getJSONObject(i); item { InvCard { Heading(v.optString("version"), eyebrow = v.optString("created_utc")); Text(v.optString("statement"), color = TextMain, fontSize = 13.sp) } } }
    val ch = d.optJSONArray("changes") ?: JSONArray()
    for (i in 0 until ch.length()) {
        val c = ch.getJSONObject(i); val ex = c.optJSONObject("explained") ?: JSONObject()
        item { InvCard { Text("${c.optString("from")} → ${c.optString("to")}", color = Cyan, fontWeight = FontWeight.SemiBold); ex.optJSONArray("lines").strings().forEach { Text("• $it", color = TextMain, fontSize = 13.sp) } } }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.diagnosticItems(d: JSONObject) {
    val e = d.optJSONObject("ensembles") ?: JSONObject()
    item { Notice(e.optString("probability_label")) }
    val fam = e.optJSONArray("families") ?: JSONArray()
    for (i in 0 until fam.length()) {
        val f = fam.getJSONObject(i); val t = f.optJSONObject("tmax_c"); val ex = f.optJSONObject("exceedance")?.optJSONObject("ge_5mm")
        item { InvCard {
            Heading(f.optString("id"), eyebrow = f.optString("init_utc"))
            Text("Max ${t?.number("median")?.let { pretty(it, 1) } ?: "—"} °C · P(≥5 mm) ${ex?.number("percent")?.let { pretty(it, 1) } ?: "—"} % (raw)", color = TextMain, fontSize = 13.sp)
        } }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.observationItems(d: JSONObject) {
    val st = d.optJSONArray("stations") ?: JSONArray()
    for (i in 0 until st.length()) {
        val s = st.getJSONObject(i); val l = s.optJSONObject("latest") ?: JSONObject(); val p = l.optJSONObject("pressure")
        item { InvCard {
            Heading(s.optString("name"), eyebrow = s.optString("source"), trailing = if (s.optBoolean("stale")) "stale" else null)
            Text("T ${l.number("temperature_c")?.let { pretty(it, 1) } ?: "—"} °C · Td ${l.number("dew_point_c")?.let { pretty(it, 1) } ?: "—"} °C${if (l.optBoolean("dew_point_derived")) " (derived)" else ""}", color = TextMain, fontSize = 13.sp)
            Text("Pressure ${p?.number("value_hpa")?.let { pretty(it, 1) } ?: "—"} hPa — ${p?.optString("reference") ?: "not reported"}", color = TextMuted, fontSize = 12.sp)
        } }
    }
}
