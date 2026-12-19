@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)
package au.com.seqweather.investigate

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * DWIE Investigate (experimental), 0.4.0. Renders the stored dwie-contracts-1 bundle from the APK (offline) or from the
 * local experimental server. It computes no forecast and never fetches weather data.
 * Five principal destinations; every earlier screen is kept as a secondary tab.
 */
const val CONTRACTS = "dwie-contracts-1"
data class Dest(val id: String, val label: String, val subs: List<Pair<String, String>>)
val DESTS = listOf(
    Dest("overview", "Overview", listOf("overview" to "Summary", "confidence" to "Confidence", "accuracy" to "Accuracy")),
    Dest("investigate", "Investigate", listOf("atmosphere" to "Atmosphere", "soundings" to "Soundings", "models" to "Models", "ensembles" to "Ensembles", "evolution" to "Evolution")),
    Dest("regional", "Regional", listOf("maps" to "Map", "observations" to "Observations")),
    Dest("tropical", "Tropical", listOf("tropical" to "Scenarios", "tropical_evolution" to "Evolution")),
    Dest("reports", "Reports", listOf("report" to "Full report", "claims" to "External forecasts", "bom" to "Independent vs BOM", "sources" to "Sources & usage", "draft" to "New investigation")),
)
/** Every screen of the 0.2 app (15) is still reachable. */
val SECTIONS: List<String> = DESTS.flatMap { d -> d.subs.map { it.first } }

/** What kind of information a screen or value is. */
enum class Prov(val label: String, val color: Color, val meaning: String) {
    STORED("Stored", Color(0xFF5CE0E9), "frozen record built from retrieved model data"),
    SYNTHETIC("Synthetic", Color(0xFFFF8FB8), "test fixture, not real weather"),
    LIVE("Live", Color(0xFF4EE3B6), "retrieved now from a live source (not available in this build)"),
    UNAVAILABLE("Unavailable", Color(0xFF8193A6), "not present; the reason is shown"),
    UNVALIDATED("Unvalidated", Color(0xFFC9B8FF), "experimental output; accuracy awaiting Phase 7 validation"),
}
@Composable fun ProvChip(p: Prov) = Surface(color = p.color.copy(alpha = .12f), shape = RoundedCornerShape(50), border = BorderStroke(1.dp, p.color.copy(alpha = .55f))) {
    Text(p.label, color = p.color, fontSize = 11.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp))
}

private val AEST: ZoneId = ZoneId.of("Australia/Brisbane")
private fun longDate(d: String?) = try { LocalDate.parse(d).format(DateTimeFormatter.ofPattern("EEE d MMM yyyy", Locale.ENGLISH)) } catch (e: Exception) { d ?: "–" }
private fun aest(utc: String?): String { if (utc == null) return "–"
    val inst = listOf(utc, utc.replace(Regex("Z$"), ":00Z")).firstNotNullOfOrNull { runCatching { java.time.Instant.parse(it) }.getOrNull() } ?: return utc
    return inst.atZone(AEST).format(DateTimeFormatter.ofPattern("d MMM HH:mm", Locale.ENGLISH)) + " AEST" }

@Composable
fun InvestigateScreen() {
    val ctx = LocalContext.current
    var source by rememberSaveable { mutableStateOf(Source.BUNDLED) }
    var loaded by remember { mutableStateOf<Loaded?>(null) }
    var dest by rememberSaveable { mutableStateOf("overview") }
    var section by rememberSaveable { mutableStateOf("overview") }
    var place by rememberSaveable { mutableStateOf("mooloolah_valley") }
    var version by rememberSaveable { mutableStateOf<String?>(null) }
    val land = remember { loadBasemap(ctx) }
    LaunchedEffect(source) { loaded = null; loaded = loadBundle(ctx, source).also { Names.block = it.bundle.o("names") } }
    val b = loaded?.bundle
    val versions = b.a("versions").strs(); val v = version?.takeIf { it in versions } ?: versions.lastOrNull() ?: "v1"
    Column(Modifier.fillMaxSize()) {
        Header(b, loaded, source, place, v, versions, { source = it }, { place = it }, { version = it })
        Box(Modifier.weight(1f)) {
            when {
                loaded == null -> Box(Modifier.padding(20.dp)) { Text("Reading stored records…", color = TextMuted) }
                b == null -> Column(Modifier.padding(16.dp)) { Notice(loaded?.error ?: "Unavailable", warning = true) }
                else -> Column {
                    val d = DESTS.first { it.id == dest }
                    // 0.4.0: sub-tabs wrap onto a second line instead of scrolling off screen, so every screen is visible.
                    FlowRow(Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 2.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        d.subs.forEach { (id, t) -> FilterChip(selected = section == id, onClick = { section = id }, label = { Text(t, fontSize = 13.sp) }) }
                    }
                    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(start = 12.dp, end = 12.dp, bottom = 16.dp, top = 4.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        sectionItems(ctx, b, section, place, v, land) { s -> dest = DESTS.first { x -> x.subs.any { it.first == s } }.id; section = s }
                    }
                }
            }
        }
        NavigationBar(containerColor = Panel, tonalElevation = 0.dp) {
            DESTS.forEach { x -> NavigationBarItem(selected = dest == x.id, onClick = { dest = x.id; section = x.subs.first().first },
                icon = { NavGlyph(x.id, if (dest == x.id) Ink else TextMuted) }, label = { Text(x.label, fontSize = 11.sp, maxLines = 1) },
                colors = NavigationBarItemDefaults.colors(indicatorColor = Cyan, selectedTextColor = Cyan, unselectedTextColor = TextMuted)) }
        }
    }
}

@Composable
private fun Header(b: JSONObject?, loaded: Loaded?, source: Source, place: String, version: String, versions: List<String>, onSource: (Source) -> Unit, onPlace: (String) -> Unit, onVersion: (String) -> Unit) {
    var srcOpen by remember { mutableStateOf(false) }; var placeOpen by remember { mutableStateOf(false) }; var verOpen by remember { mutableStateOf(false) }
    val ov = b.o("places").o(place).o("overview").o(version).o("data")
    Column(Modifier.fillMaxWidth().background(Panel).padding(start = 14.dp, end = 8.dp, top = 6.dp, bottom = 6.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text("DWIE Investigate", color = TextMain, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
            Spacer(Modifier.width(8.dp))
            Surface(color = Lilac.copy(alpha = .14f), shape = RoundedCornerShape(50), border = BorderStroke(1.dp, Lilac.copy(alpha = .6f))) { Text("EXPERIMENTAL", color = Lilac, fontSize = 10.sp, fontWeight = FontWeight.Bold, modifier = Modifier.padding(horizontal = 7.dp, vertical = 1.dp)) }
            Spacer(Modifier.weight(1f))
            Box {
                Text(when (source) { Source.BUNDLED -> "Bundled · offline"; Source.USB -> "Local server · USB"; Source.EMULATOR -> "Local server · emulator" } + " ▾",
                    color = if (source == Source.BUNDLED) Cyan else Amber, fontSize = 12.sp, modifier = Modifier.clickable { srcOpen = true }.padding(6.dp))
                DropdownMenu(srcOpen, onDismissRequest = { srcOpen = false }) { Source.values().forEach { s -> DropdownMenuItem(text = { Text(s.label) }, onClick = { srcOpen = false; onSource(s) }) } }
            }
        }
        if (b != null) {
            Row(verticalAlignment = Alignment.Bottom) {
                Text(longDate(ov.o("target").s("focus_day")), color = Cyan, fontWeight = FontWeight.Bold, fontSize = 21.sp)
                Spacer(Modifier.width(8.dp))
                Text("target date · lead ${num(ov.o("summary").n("lead_days"), 0)} days", color = TextMuted, fontSize = 12.sp, modifier = Modifier.padding(bottom = 3.dp))
            }
            Row(Modifier.padding(top = 2.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box {
                    AssistChip(onClick = { placeOpen = true }, label = { Text("${Names.of(place)} ▾", fontSize = 13.sp) })
                    DropdownMenu(placeOpen, onDismissRequest = { placeOpen = false }) { (b.o("places")?.keys()?.asSequence()?.toList() ?: emptyList()).forEach { p -> DropdownMenuItem(text = { Text(Names.of(p)) }, onClick = { placeOpen = false; onPlace(p) }) } }
                }
                Box {
                    AssistChip(onClick = { verOpen = true }, label = { Text("$version · issued ${aest(ov.s("issue_utc"))} ▾", fontSize = 13.sp) })
                    DropdownMenu(verOpen, onDismissRequest = { verOpen = false }) { versions.forEach { x -> val o = b.o("places").o(place).o("overview").o(x).o("data")
                        DropdownMenuItem(text = { Text("$x — frozen, issued ${aest(o.s("issue_utc"))}${if (x == versions.last()) " (latest)" else ""}") }, onClick = { verOpen = false; onVersion(x) }) } }
                }
            }
        }
    }
}

// ---------------- small building blocks
@Composable private fun H(t: String) = Text(t, color = Cyan, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
@Composable private fun P(t: String, muted: Boolean = false) = Text(t, color = if (muted) TextMuted else TextMain, fontSize = if (muted) 12.sp else 14.sp)
@Composable private fun Bullets(items: List<String>, empty: String = "None listed") { if (items.isEmpty()) P(empty, true) else items.forEach { P("• $it") } }
/** Phone-friendly table: each row is a block of "label: value" lines. */
@Composable private fun Rows(header: List<String>, rows: List<List<String>>) {
    rows.forEach { r -> Column(Modifier.fillMaxWidth().padding(vertical = 4.dp)) {
        Text(r.first(), color = TextMain, fontWeight = FontWeight.Medium, fontSize = 13.sp)
        r.drop(1).forEachIndexed { i, c -> Text("${header.getOrElse(i + 1) { "" }}: $c", color = TextMuted, fontSize = 12.sp) }
        HorizontalDivider(color = Edge, modifier = Modifier.padding(top = 4.dp))
    } }
}
private fun copy(ctx: Context, text: String) { (ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager).setPrimaryClip(ClipData.newPlainText("DWIE investigation", text)); Toast.makeText(ctx, "Copied", Toast.LENGTH_SHORT).show() }
private fun share(ctx: Context, title: String, text: String) = ctx.startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply { type = "text/plain"; putExtra(Intent.EXTRA_SUBJECT, title); putExtra(Intent.EXTRA_TEXT, text) }, "Export investigation"))
private const val HEAD = "EXPERIMENTAL — independent investigation, not an official forecast. Official BOM warnings are authoritative."

private fun LazyListScope.card(content: @Composable ColumnScope.() -> Unit) = item { InvCard(content) }
/** Provenance line: stored or synthetic, plus unvalidated for scientific outputs. */
private fun LazyListScope.envBanner(env: JSONObject?, scientific: Boolean = true) = item {
    val syn = env?.optBoolean("synthetic") == true
    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        ProvChip(if (syn) Prov.SYNTHETIC else Prov.STORED); if (scientific) ProvChip(Prov.UNVALIDATED)
        Text(if (syn) "Synthetic test fixture — not real weather" else "Stored frozen records", color = TextMuted, fontSize = 12.sp)
    }
}

// ---------------- sections
private fun LazyListScope.sectionItems(ctx: Context, b: JSONObject, section: String, place: String, version: String, land: List<List<DoubleArray>>, go: (String) -> Unit) {
    val pl = b.o("places").o(place); val ov = pl.o("overview").o(version); val d = ov.o("data")
    item { // official warnings stay visible and separate on every screen
        Surface(color = Amber.copy(alpha = .07f), shape = RoundedCornerShape(10.dp), border = BorderStroke(1.dp, Amber.copy(alpha = .5f)), modifier = Modifier.fillMaxWidth()) {
            Column(Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
                Text("Official BOM warnings: ${d.o("official_warnings").s("status") ?: "not retrieved"}", color = Amber, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                Text(d.o("official_warnings").s("note") ?: "Check the Bureau of Meteorology for current warnings. Official warnings are authoritative.", color = TextMuted, fontSize = 11.sp)
            }
        }
    }
    when (section) {
        "overview" -> overview(ctx, ov, pl.o("report").o(version), go)
        "atmosphere" -> atmosphere(pl.o("diagnostics").o(version))
        "soundings" -> soundings(b.o("soundings"))
        "models" -> models(pl.o("diagnostics").o(version))
        "ensembles" -> ensembles(pl.o("diagnostics").o(version))
        "evolution" -> evolution(ctx, pl.o("evolution"))
        "observations" -> observations(b.o("observations"), b.o("intake_demo"))
        "maps" -> maps(b.o("maps"), b.o("tropical_by_version").o(version) ?: b.o("tropical"), b.o("windows").o(version), land, version)
        "tropical" -> tropical(b.o("tropical_by_version").o(version) ?: b.o("tropical"), b.o("windows").o(version), version)
        "tropical_evolution" -> tropicalEvolution(b.o("tropical_by_version"), b.a("versions").strs())
        "claims" -> claims(ctx, pl.o("claims").o(version))
        "bom" -> bom(b.o("bom"))
        "confidence" -> confidence(pl.o("diagnostics").o(version))
        "sources" -> sources(b.o("sources"), b.o("resources"), b)
        "report" -> report(ctx, pl.o("report").o(version))
        "draft" -> item { NewInvestigationDraft(ctx) }
        "accuracy" -> { envBanner(b.o("accuracy"), scientific = false); card { Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { ProvChip(Prov.UNVALIDATED) }; Text(b.o("accuracy").o("data").o("dwie").s("status") ?: "Awaiting Phase 7 validation", color = TextMain, fontSize = 22.sp); P(b.o("accuracy").o("data").o("dwie").s("note") ?: "", true); P(b.o("accuracy").o("data").o("production").s("note") ?: "", true) } }
    }
}

private fun LazyListScope.overview(ctx: Context, env: JSONObject?, rep: JSONObject?, go: (String) -> Unit) {
    val d = env.o("data"); val s = d.o("summary")
    envBanner(env)
    card {
        Text("${d.o("location").s("name")} · ${d.o("target").s("focus_day")} · ${d.o("version").s("selected")} (issued ${d.s("issue_utc")})", color = TextMuted, fontSize = 12.sp)
        Text(s.s("labelled_statement") ?: s.s("statement") ?: "–", color = TextMain, fontSize = 19.sp, lineHeight = 26.sp)
        if (s.s("labelled_statement") != null) P("Frozen wording: ${s.s("statement")}", true)
        P("Lead ${num(s.n("lead_days"))} days (${s.s("lead_band") ?: "–"}) · confidence ${s.s("confidence") ?: "not assessed"} · ${if (d.o("freshness")?.optBoolean("mixed_cycles") == true) "models from different cycles" else "one model cycle"}", true)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            TextButton(onClick = { copy(ctx, listOf(HEAD, "${d.o("location").s("name")}, ${d.o("target").s("focus_day")} (${d.o("version").s("selected")}, issued ${d.s("issue_utc")}):", s.s("labelled_statement") ?: s.s("statement"), "Confidence: ${s.s("confidence") ?: "not assessed"}.", "Probabilities are raw ensemble fractions (uncalibrated). Accuracy: awaiting Phase 7 validation.").joinToString("\n")) }) { Text("Copy forecast summary") }
            TextButton(onClick = { copy(ctx, rep.o("data").s("text") ?: "") }) { Text("Copy full investigation") }
        }
    }
    card { H("Supporting evidence"); Bullets(d.a("supporting").strs()) }
    card { H("Limiting evidence"); Bullets(d.a("limiting").strs()) }
    card { H("Alternative scenarios"); Bullets(d.a("alternatives").strs()) }
    card { H("Important model disagreements"); Bullets(d.o("disagreements").a("deterministic").strs(), "No deterministic model outside the ensemble range") }
    card { H("Confidence by dimension"); d.a("confidence").objs().forEach { P("${it.s("dimension")}: ${it.s("level") ?: "not assessed"}") }; P("Never combined into one percentage.", true) }
    card { H("Regional monitoring areas"); Rows(listOf("Point", "Spread", "Classification"), d.a("monitoring_areas").objs().map { listOf(it.optString("id"), num(it.n("spread_hpa"), 1, "hPa"), it.optString("classification")) }) }
    card { H("Model initialisation times"); d.o("freshness").a("cycle_ages_h").objs().forEach { P("${it.s("id")}  ${it.s("init_utc")}  (${num(it.n("age_h"), 0, "h")} old at the reference time)", true) } }
    card { H("Go deeper"); listOf("report" to "View full investigation", "atmosphere" to "View atmospheric analysis", "evolution" to "View forecast evolution", "models" to "View model comparisons", "observations" to "View observations", "claims" to "View external forecast comparison").forEach { (id, t) -> TextButton(onClick = { go(id) }) { Text(t) } } }
}

private fun LazyListScope.atmosphere(env: JSONObject?) {
    val d = env.o("data"); val syn = d.o("synoptic")
    envBanner(env)
    card { H("Mean sea-level pressure (point samples)"); Rows(listOf("Model", "Initialised", "At place", "Coral Sea N", "Coral Sea C", "Tasman N"), syn.a("mean_sea_level_pressure").objs().map { listOf(it.optString("model"), it.s("init_utc") ?: "–", num(it.n("place_min"), 1, "hPa"), num(it.o("offshore_min").n("coral_sea_north")), num(it.o("offshore_min").n("coral_sea_central")), num(it.o("offshore_min").n("tasman_north"))) }); P(syn.s("rule") ?: "", true) }
    card { H("Synoptic features"); listOf("fronts" to "Fronts", "surface_troughs" to "Surface troughs", "southerly_changes" to "Southerly changes", "circulation_850" to "850 hPa circulation", "geopotential_500" to "500 hPa pattern", "jet" to "Jet", "ascent_subsidence" to "Ascent / subsidence", "moisture_transport" to "Moisture transport").forEach { (k, t) -> P("$t: ${syn.o(k).s("reason") ?: "–"}", true) } }
    card { H("Regional triggers"); P(d.o("triggers").s("resolution_note") ?: "", true); Rows(listOf("Ingredient", "Value", "Stance", "Basis"), d.o("triggers").a("ingredients").objs().map { listOf(it.optString("ingredient"), num(it.n("value"), 0, it.optString("unit")), it.optString("stance"), it.optString("basis")) }) }
    card { H("Severe-weather environment"); P(d.o("severe").s("rule") ?: "", true); Rows(listOf("Hazard", "Environmental support", "Occurrence", "Evidence"), d.o("severe").a("hazards").objs().map { listOf(it.optString("hazard"), it.optString("environmental_support"), it.optString("occurrence"), it.optString("evidence")) }) }
}

private fun LazyListScope.soundings(env: JSONObject?) {
    val p = env.o("data").a("profiles").objs().firstOrNull()
    envBanner(env)
    if (p == null) { card { P("No stored profiles.", true) }; return }
    val dg = p.o("diagnostics")
    card { H(p.s("label") ?: "Profile"); SkewT(p); P("Temperature (orange) and dew point (green) on a skewed log-pressure chart. Masked below-ground levels: ${p.a("masked_below_ground_hpa").strs().joinToString(", ").ifEmpty { "none" }} hPa.", true) }
    card { H("Hodograph"); Hodograph(p.a("hodograph").objs()) }
    card { H("Parcel diagnostics (validated module ${dg.s("method") ?: "–"})")
        Rows(listOf("Quantity", "Value"), listOf(listOf("Mixed-layer CAPE", num(dg.n("mlcape_jkg"), 0, "J/kg")), listOf("Surface-based CAPE", num(dg.n("sbcape_jkg"), 0, "J/kg")),
            listOf("SB CAPE envelope (Td ±1 °C)", dg.a("sbcape_envelope_jkg").let { if (it.length() == 2) "${it.optInt(0)}–${it.optInt(1)} J/kg" else "–" }), listOf("Most-unstable CAPE", num(dg.n("mucape_jkg"), 0, "J/kg")),
            listOf("CIN", num(dg.n("cin_jkg"), 0, "J/kg")), listOf("LCL", num(dg.n("lcl_hpa"), 0, "hPa")), listOf("LFC", num(dg.n("lfc_hpa"), 0, "hPa")),
            listOf("Equilibrium level", dg.n("el_hpa")?.let { num(it, 0, "hPa") } ?: (dg.s("el_note") ?: "–")), listOf("Entraining CAPE", num(dg.n("entraining_cape_jkg"), 0, "J/kg")),
            listOf("Elevated instability", dg.s("elevated_instability") ?: "–"))) }
}

private fun LazyListScope.models(env: JSONObject?) {
    val m = env.o("data").o("models")
    envBanner(env)
    card { H("Conventional models"); Rows(listOf("Model", "Status", "In this investigation", "Max °C", "Rain mm", "Missing"), m.a("conventional").objs().map { listOf(it.optString("name"), it.optString("registry_status"), if (it.optBoolean("in_this_investigation")) "yes (${it.s("init_utc")})" else "no — no guidance shown", num(it.o("values").n("tmax_c")), num(it.o("values").n("rain_mm")), it.a("missing_variables").strs().joinToString(", ").ifEmpty { "–" }) }) }
    card { H("AI models"); Rows(listOf("Model", "Status", "Parent analysis", "In this investigation", "Independence"), m.a("ai").objs().map { listOf(it.optString("name"), it.optString("registry_status"), it.optString("parent_analysis"), if (it.optBoolean("in_this_investigation")) "yes" else "no", it.optString("independence")) }); P("${m.s("rule")} Independent families: ${num(m.o("independence").n("independent_count"), 0)}.", true) }
}

private fun LazyListScope.ensembles(env: JSONObject?) {
    val e = env.o("data").o("ensembles")
    envBanner(env)
    card { P("Probabilities are ${e.s("probability_label")}.", true) }
    e.a("families").objs().forEach { f -> card {
        H("${Names.of(f.optString("id"))}${if (f.optBoolean("research_only")) " (research only — excluded from summaries)" else ""}")
        P("Cycle ${f.s("init_utc")} · lead ${num(f.n("lead_h"), 0, "h")} · members ${num(f.n("members_returned"), 0)}/${num(f.n("members_expected"), 0)}", true)
        P("Max temperature: P10 ${num(f.o("tmax_c").n("p10"), 1, "°C")} · median ${num(f.o("tmax_c").n("median"), 1, "°C")} · P90 ${num(f.o("tmax_c").n("p90"), 1, "°C")}")
        P("P10–P90 holds the central 80 % of this ensemble's members (raw, uncalibrated).", true)
        P("Rain median/p90: ${num(f.o("rain_mm").n("median"))} / ${num(f.o("rain_mm").n("p90"))} mm · raw P(≥5 mm) ${num(f.o("exceedance").o("ge_5mm").n("percent"), 1, "%")} · raw P(≥25 mm) ${num(f.o("exceedance").o("ge_25mm").n("percent"), 1, "%")}")
        P("Rain window (AEST): ${f.o("accumulation_window").s("start_aest") ?: "–"} → ${f.o("accumulation_window").s("end_aest") ?: "–"}${if (f.optBoolean("exact_window")) "" else " (shifted to the model's native steps)"}", true)
    } }
}

private fun LazyListScope.evolution(ctx: Context, env: JSONObject?) {
    val d = env.o("data"); val xs = d.a("versions").objs().map { it.optString("version") }
    envBanner(env)
    card { H("Raw chance of 5 mm or more"); VersionLineChart(d.a("series").objs().firstOrNull { it.optString("variable") == "rain_ge5_pct" }.a("lines").objs(), xs, "% of members (raw, uncalibrated)") }
    card { H("Ensemble median maximum temperature"); VersionLineChart(d.a("series").objs().firstOrNull { it.optString("variable") == "tmax_median_c" }.a("lines").objs(), xs, "°C"); P("Gaps mean the model was not in that version. ${d.s("method")}.", true) }
    d.a("versions").objs().forEach { v -> card { H("${v.optString("version")} — ${v.optString("created_utc")}"); P("Frozen wording: ${v.s("statement") ?: "–"}") } }
    d.a("changes").objs().forEach { c -> card {
        H("${c.optString("from")} → ${c.optString("to")}"); Bullets(c.o("explained").a("lines").strs(), "No material change")
        c.a("newly_available").strs().takeIf { it.isNotEmpty() }?.let { P("Newly available (not a forecast change): ${it.joinToString(", ")}", true) }
        c.a("dropped_scenarios").objs().forEach { P("No longer supported: ${it.optString("alternative")} — ${it.optString("why")}") }
    } }
    card { P(d.o("persistence").s("caution") ?: "", true); TextButton(onClick = { share(ctx, "DWIE forecast evolution", listOf(HEAD, d.a("versions").objs().joinToString("\n") { "${it.optString("version")}: ${it.optString("statement")}" }).joinToString("\n")) }) { Text("Export forecast evolution") } }
}

private fun LazyListScope.observations(env: JSONObject?, demo: JSONObject?) {
    envBanner(env)
    env.o("data").a("stations").objs().forEach { s -> card {
        val l = s.o("latest"); H("${s.optString("name")}${if (s.optBoolean("synthetic")) " — SYNTHETIC" else ""}")
        P("${s.optString("source")} · elevation ${num(s.n("elevation_m"), 0, "m")} · observed ${s.s("observed_utc")}${if (s.optBoolean("stale")) " · stale" else ""}", true)
        P("Temperature ${num(l.n("temperature_c"), 1, "°C")} (3 h ${num(s.o("trends").n("temperature_3h"), 1)}) · dew point ${num(l.n("dew_point_c"), 1, "°C")}${if (l?.optBoolean("dew_point_derived") == true) " (derived)" else ""}")
        P("Pressure ${num(l.o("pressure").n("value_hpa"), 1, "hPa")} — ${l.o("pressure").s("reference") ?: "not reported"} · wind/gust ${num(l.n("wind_kmh"), 0)}/${num(l.n("gust_kmh"), 0)} km/h")
        s.a("quality_flags").objs().forEach { P("Quality flag (${it.optString("variable")}): ${it.optString("flag")}", true) }
    } }
    val a = demo.o("after")
    card { H("Screenshot intake — SYNTHETIC demonstration")
        a.a("current_values").objs().forEachIndexed { i, r -> P("${r.optString("time")}: ${num(r.n("temperature_c"), 1, "°C")}, RH ${num(r.n("relative_humidity_percent"), 0, "%")}, station ${num(r.n("pressure_hpa"), 1, "hPa")}, derived dew point ${num(a.a("derived").optJSONObject(i).n("dew_point_c"), 1, "°C")}") }
        P("Moisture check: ${a.o("moisture_check").s("interpretation") ?: "–"}")
        a.a("sensor_flags").objs().forEach { P("Sensor flag (${it.optString("variable")}): ${it.optString("flag")}", true) }
        P("Corrections are logged and the original extraction is kept: ${a.a("corrections").length()} correction(s).", true) }
}

private fun shortName(id: String) = Names.of(id).substringBefore(" (")
private fun minRange(s: JSONObject?): String { val v = s.a("per_model").objs().mapNotNull { it.n("msl_min_hpa") }; return if (v.isEmpty()) "–" else "${num(v.min(), 0)}–${num(v.max(), 0)} hPa" }
private fun windowText(w: JSONObject?): String { val pm = w.o("offshore_minima").a("per_model").objs()
    return if (pm.isEmpty()) (w.o("offshore_minima").s("note") ?: "window not recorded") else "from ${pm.first().optString("first_step_aest")} to ${pm.joinToString(", ") { "${shortName(it.optString("id"))} ${it.optString("last_step_aest").takeLast(5)}" }} (last step by model), AEST — minimum over the whole fetched period, not only the target day" }

private fun LazyListScope.maps(env: JSONObject?, trop: JSONObject?, windows: JSONObject?, land: List<List<DoubleArray>>, version: String) {
    val m = env.o("data"); val layers = m.a("layers").objs(); val scen = trop.o("data").a("scenarios").objs().associateBy { it.optString("point") }
    item { Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) { ProvChip(Prov.STORED); ProvChip(Prov.SYNTHETIC); Text("Modelled points are stored records; stations are synthetic fixtures", color = TextMuted, fontSize = 12.sp) } }
    card {
        H("Regional map — frozen $version")
        RegionalMap(layers.filter { it.optString("evidence_type") != "observed" }, land) { p -> val id = p.optString("id")
            when { id.startsWith("offshore-") -> { val k = id.removePrefix("offshore-"); "${shortName(k)} · min ${minRange(scen[k])}" }
                p.optString("source").contains("synthetic") -> "${p.optString("label")} (synthetic)"
                else -> p.optString("label") } }
        Text("South-east Queensland detail", color = TextMuted, fontSize = 12.sp, modifier = Modifier.padding(top = 6.dp))
        RegionalMap(layers, land, west = 151.0, east = 153.8, north = -26.0, south = -28.3, grid = 0.5) { p -> if (p.optString("source").contains("synthetic")) "${p.optString("label")} (synthetic)" else p.optString("label") }
        P(if (land.isEmpty()) "Coastline unavailable in this build." else "Coastline: Natural Earth 1:10m land (public domain), generalised to about 1–2 km and bundled offline. Schematic: global-model points carry no street-level precision.", true)
    }
    card { H("Legend")
        P("○ hollow cyan circle — modelled sampling place (stored, unvalidated)"); P("◇ hollow cyan diamond — modelled offshore pressure sample (stored minimum, unvalidated)")
        P("□ dashed pink square — synthetic observation fixture (not real weather)"); P("● filled green circle — genuine stored observation (none in this record)")
        P("Grid: 2° latitude and longitude. Pressure in hPa.", true) }
    card { H("Offshore pressure samples (minimum MSLP, hPa)"); P(windowText(windows), true)
        Rows(listOf("Point", "Agreement", "Minimum by model"), scen.values.map { s -> listOf(Names.of(s.optString("point")), s.optString("kind"), s.a("per_model").objs().joinToString("; ") { "${Names.of(it.optString("source"))} ${num(it.n("msl_min_hpa"), 1, "hPa")}" }) }) }
    item { InvCard { H("Layers")
        layers.forEach { l -> val unavailable = l.has("available") && !l.optBoolean("available"); val syn = l.optString("source").contains("synthetic")
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) { ProvChip(if (unavailable) Prov.UNAVAILABLE else if (syn) Prov.SYNTHETIC else Prov.STORED)
                Text("${l.optString("layer")}${l.s("label")?.let { " — ${if (it.contains('_')) Names.of(it) else it}" } ?: ""}${if (unavailable) ": ${l.optString("reason")}" else ""}", color = TextMain, fontSize = 13.sp) } } } }
    card { H("Legend rules"); P(m.o("legend").s("rule") ?: "Observed, modelled, inferred and experimental evidence are drawn differently; official warning colours are reserved.", true) }
}

private fun LazyListScope.tropical(env: JSONObject?, windows: JSONObject?, version: String) {
    val t = env.o("data")
    envBanner(env)
    card { P(t.s("caution") ?: "", true) }
    card { H("Status categories"); Rows(listOf("Category", "Source", "State"), t.a("statuses").objs().map { listOf(it.optString("label"), it.optString("source"), it.optString("state")) }) }
    card { H("Offshore scenarios — frozen $version (never averaged)"); P("Values are minimum mean sea-level pressure in hPa, ${windowText(windows)}.", true)
        Rows(listOf("Point", "Agreement", "Minimum by model", "Note"), t.a("scenarios").objs().map { s -> listOf(Names.of(s.optString("point")), s.optString("kind"),
            s.a("per_model").objs().joinToString("; ") { "${Names.of(it.optString("source"))} ${num(it.n("msl_min_hpa"), 1, "hPa")}" }, s.optString("note")) }) }
    card { H("Historical case programme"); Row { ProvChip(Prov.UNAVAILABLE) }; P("${t.o("case_programme").s("status")}: ${t.o("case_programme").s("reason")}", true) }
}

private fun LazyListScope.tropicalEvolution(byVersion: JSONObject?, versions: List<String>) {
    item { Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) { ProvChip(Prov.STORED); ProvChip(Prov.UNVALIDATED); Text("Offshore minima across frozen versions", color = TextMuted, fontSize = 12.sp) } }
    val points = versions.flatMap { v -> byVersion.o(v).o("data").a("scenarios").objs().map { it.optString("point") } }.distinct()
    points.forEach { pt -> card {
        H(Names.of(pt))
        val models = versions.flatMap { v -> byVersion.o(v).o("data").a("scenarios").objs().filter { it.optString("point") == pt }.flatMap { it.a("per_model").objs().map { m -> m.optString("source") } } }.distinct()
        val lines = models.map { mdl -> JSONObject().put("source", mdl).put("points", JSONArray(versions.map { v ->
            val x = byVersion.o(v).o("data").a("scenarios").objs().firstOrNull { it.optString("point") == pt }?.a("per_model")?.objs()?.firstOrNull { it.optString("source") == mdl }?.n("msl_min_hpa")
            JSONObject().apply { if (x != null) put("value", x) } })) }
        VersionLineChart(lines, versions, "minimum MSLP (hPa)")
        versions.forEach { v -> val s = byVersion.o(v).o("data").a("scenarios").objs().firstOrNull { it.optString("point") == pt }
            P("$v: ${s?.optString("kind") ?: "not in this version"}${s?.let { " · ${minRange(it)}" } ?: ""}", true) }
        P("Gaps: model not in that version. Fetch windows differ by version, so changes mix forecast changes with window changes.", true)
    } }
}

private fun LazyListScope.claims(ctx: Context, env: JSONObject?) {
    val c = env.o("data")
    envBanner(env)
    card { P(c.s("rule") ?: "", true) }
    c.a("claims").objs().forEach { x -> card {
        H("${x.optString("source")} — ${x.optString("status")}"); P(x.s("summary") ?: "–")
        P("Class ${x.s("source_class")} · published ${x.s("published_utc") ?: "missing"}${x.s("model_init_utc")?.let { " · model run $it" } ?: ""}${x.s("forecast_valid_stated")?.let { " · valid $it" } ?: ""}", true)
        P("Origin: ${x.s("origin")}", true); x.a("problems").strs().takeIf { it.isNotEmpty() }?.let { P("Incomplete: ${it.joinToString("; ")}", true) }
    } }
    c.a("comparisons").objs().forEach { r -> card {
        H("Comparison with frozen ${r.optString("investigation")}"); r.a("results").objs().forEach { P("${it.optString("variable")}: ${it.optString("support")}") }
        P("${r.s("verification")} · ${r.s("note")}", true)
        TextButton(onClick = { share(ctx, "DWIE external forecast comparison", listOf(HEAD, r.a("results").objs().joinToString("\n") { "${it.optString("variable")}: ${it.optString("support")}" }, c.s("rule")).joinToString("\n")) }) { Text("Export comparison") }
    } }
}

private fun LazyListScope.bom(env: JSONObject?) {
    val d = env.o("data")
    envBanner(env)
    card { H("Required sequence"); d.a("sequence").objs().forEach { P("${it.optInt("step")}. ${it.optString("name")}: ${it.optString("status")}") } }
    card { H("Comparison: ${d.o("comparison").s("status")}"); P(d.o("comparison").s("reason") ?: "", true); P(d.o("comparison").s("note") ?: "", true) }
}

private fun LazyListScope.confidence(env: JSONObject?) {
    val c = env.o("data").o("confidence")
    envBanner(env)
    card { Rows(listOf("Dimension", "Level", "Why"), c.a("dimensions").objs().map { listOf(it.optString("dimension"), it.s("level") ?: "not assessed", it.optString("reason")) }); P(c.s("rule") ?: "", true) }
    card { H("What would strengthen or weaken it"); Bullets(c.a("strengthen_or_weaken").strs()) }
}

private fun LazyListScope.sources(src: JSONObject?, res: JSONObject?, b: JSONObject) {
    val s = src.o("data"); val r = res.o("data")
    card { H("This app")
        P("DWIE Investigate — SEQ Weather Intelligence — Deep Weather Investigation Engine")
        P("Version ${BuildConfig.VERSION_NAME} (code ${BuildConfig.VERSION_CODE}) · commit ${BuildConfig.GIT_COMMIT.take(7)} · app id ${BuildConfig.APPLICATION_ID}", true)
        P("Experimental, separate from the production SEQ Weather app. Signed with a temporary CI debug key (not persistent): uninstall before installing a later build.", true)
        P("Bundled records built from commit ${b.o("build").s("commit")?.take(7) ?: "?"} for reference time ${b.s("built_for") ?: "?"}.", true) }
    item { InvCard { H("Information labels"); Prov.values().forEach { p -> Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) { ProvChip(p); Text(p.meaning, color = TextMuted, fontSize = 12.sp) } } } }
    envBanner(src, scientific = false)
    card { H("Model sources (stored records)"); Rows(listOf("Model", "Last cycle", "Age", "Stale"), s.a("sources").objs().map { listOf(Names.of(it.optString("id")), it.s("last_successful_cycle_utc") ?: "–", num(it.n("cycle_age_h"), 0, "h"), if (it.optBoolean("stale")) "yes" else "no") }) }
    card { H("Integrations"); s.a("integrations").objs().forEach { P("${it.optString("id")}: ${if (it.optBoolean("enabled")) "enabled" else "off (approval required)"}", true) } }
    card { H("Resources (stored ledger snapshot)")
        P("DWIE weighted calls on ${r.o("consumption").s("day")}: ${num(r.o("consumption").n("dwie_weighted"))} of ${num(r.o("limits").n("standard_daily_weighted"), 0)}")
        P("Rolling-hour peak: ${num(r.o("rolling_hour_peak").n("reserved"), 0)} reserved / ${num(r.o("rolling_hour_peak").n("actual"), 0)} actual of ${num(r.o("limits").n("rolling_hour"), 0)}")
        P("Open reservations ${r.o("reservations").a("open").length()} · abandoned ${r.o("reservations").a("abandoned").length()} · halt ${r.s("halt") ?: "none"}")
        P("Archive remaining ${num(r.o("archive").n("remaining_bytes")?.div(1e9), 2, "GB")} of 20 GB · gridded allowance ${num(r.o("limits").n("gridded_daily_weighted"), 0)}")
        P(r.o("consumption").o("shared_provider_ip").s("note") ?: "", true) }
}

private fun LazyListScope.report(ctx: Context, env: JSONObject?) {
    val d = env.o("data")
    envBanner(env)
    card { P(d.s("spec_note") ?: "", true)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) { TextButton(onClick = { copy(ctx, d.s("text") ?: "") }) { Text("Copy full investigation") }; TextButton(onClick = { share(ctx, "DWIE investigation report", d.s("text") ?: "") }) { Text("Export") } } }
    d.a("parts").objs().forEach { p -> card { H("${p.optInt("n")}. ${p.optString("title")}"); p.a("lines").strs().forEach { Text(it, color = TextMain, fontSize = 13.sp, fontFamily = FontFamily.Default) } } }
    d.a("appendices").objs().forEach { p -> card { H("Appendix ${p.optString("id")}. ${p.optString("title")}"); p.a("lines").strs().forEach { Text(it, color = TextMain, fontSize = 13.sp) } } }
    card { P("Renderer ${d.s("report_version") ?: "report15-1"}: presentation corrections only; frozen records unchanged.", true) }
}


/** Prepared only: builds a target definition the owner can share; nothing is run, saved remotely or fetched. */
@Composable
private fun NewInvestigationDraft(ctx: Context) {
    val today = LocalDate.now(AEST)
    var name by rememberSaveable { mutableStateOf("") }; var lat by rememberSaveable { mutableStateOf("") }; var lon by rememberSaveable { mutableStateOf("") }
    var date by rememberSaveable { mutableStateOf(today.plusDays(7).toString()) }; var offshore by rememberSaveable { mutableStateOf(true) }
    var checked by remember { mutableStateOf<DraftCheck?>(null) }
    InvCard {
        H("New investigation (draft)")
        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) { ProvChip(Prov.UNAVAILABLE) }
        P("Any place and target date can be drafted here. Running it needs separate approval for live-data retrieval and is accounted in the weighted-call ledger (1,500 a day, 300 per rolling hour). This build never runs it.", true)
        OutlinedTextField(name, { name = it; checked = null }, label = { Text("Place name") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlinedTextField(lat, { lat = it; checked = null }, label = { Text("Latitude (e.g. -27.56)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
            OutlinedTextField(lon, { lon = it; checked = null }, label = { Text("Longitude (e.g. 151.95)") }, singleLine = true, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number), modifier = Modifier.weight(1f))
        }
        OutlinedTextField(date, { date = it; checked = null }, label = { Text("Target date (YYYY-MM-DD)") }, singleLine = true, modifier = Modifier.fillMaxWidth())
        Row(verticalAlignment = Alignment.CenterVertically) { Checkbox(offshore, { offshore = it }); Text("Include offshore pressure points", color = TextMain, fontSize = 13.sp) }
        Button(onClick = { checked = checkDraft(name, lat.toDoubleOrNull(), lon.toDoubleOrNull(), runCatching { LocalDate.parse(date) }.getOrNull(), today) }) { Text("Check draft") }
        checked?.let { c ->
            c.problems.forEach { Text("• $it", color = Amber, fontSize = 13.sp) }
            c.notes.forEach { P("• $it", true) }
            if (c.ok) {
                val t = draftTarget(name.trim(), lat.toDouble(), lon.toDouble(), LocalDate.parse(date), offshore).toString(2)
                Text(t, color = TextMuted, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
                TextButton(onClick = { share(ctx, "DWIE investigation draft", "$HEAD\nDRAFT — not run.\n$t") }) { Text("Share draft") }
            }
        }
    }
}
