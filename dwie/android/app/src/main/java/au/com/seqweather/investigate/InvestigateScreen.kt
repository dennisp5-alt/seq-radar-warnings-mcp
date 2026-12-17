package au.com.seqweather.investigate

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyListScope
import androidx.compose.foundation.rememberScrollState
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject

/**
 * Phase 7B experimental Investigate app. Renders the same stored dwie-contracts-1 bundle as the web preview, from the
 * APK (offline) or from the local experimental server. It computes no forecast and never fetches weather data.
 */
const val CONTRACTS = "dwie-contracts-1"
val SECTIONS = listOf("overview" to "Investigate", "atmosphere" to "Atmosphere", "soundings" to "Soundings", "models" to "Models", "ensembles" to "Ensembles",
    "evolution" to "Evolution", "observations" to "Observations", "maps" to "Map layers", "tropical" to "Tropical", "claims" to "External forecasts",
    "bom" to "Independent vs BOM", "confidence" to "Confidence", "sources" to "Sources & usage", "report" to "Full report", "accuracy" to "Accuracy")

@Composable
fun InvestigateScreen() {
    val ctx = LocalContext.current
    var source by rememberSaveable { mutableStateOf(Source.BUNDLED) }
    var loaded by remember { mutableStateOf<Loaded?>(null) }
    var section by rememberSaveable { mutableStateOf("overview") }
    var place by rememberSaveable { mutableStateOf("mooloolah_valley") }
    var version by rememberSaveable { mutableStateOf<String?>(null) }
    LaunchedEffect(source) { loaded = null; loaded = loadBundle(ctx, source) }
    Column(Modifier.fillMaxSize()) {
        SourceBar(source, loaded) { source = it }
        val b = loaded?.bundle
        when {
            loaded == null -> Box(Modifier.padding(20.dp)) { Text("Reading stored records…", color = TextMuted) }
            b == null -> Box(Modifier.padding(16.dp)) { Notice(loaded?.error ?: "Unavailable", warning = true) }
            else -> {
                val versions = b.a("versions").strs(); val v = version?.takeIf { it in versions } ?: versions.lastOrNull() ?: "v1"
                Selectors(b, place, v, versions, { place = it }, { version = it })
                ScrollableTabRow(selectedTabIndex = SECTIONS.indexOfFirst { it.first == section }.coerceAtLeast(0), containerColor = Panel, edgePadding = 8.dp) {
                    SECTIONS.forEach { (id, t) -> Tab(selected = section == id, onClick = { section = id }, text = { Text(t, maxLines = 1) }) }
                }
                LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    sectionItems(ctx, b, section, place, v) { section = it }
                }
            }
        }
    }
}

@Composable
private fun SourceBar(source: Source, loaded: Loaded?, onPick: (Source) -> Unit) {
    var open by remember { mutableStateOf(false) }
    Column(Modifier.fillMaxWidth().padding(horizontal = 12.dp, vertical = 6.dp)) {
        Row(verticalAlignment = androidx.compose.ui.Alignment.CenterVertically) {
            Text("Data: ${source.label}", color = if (source == Source.BUNDLED) Cyan else Amber, fontSize = 12.sp, modifier = Modifier.weight(1f))
            TextButton(onClick = { open = true }) { Text("Change") }
            DropdownMenu(open, onDismissRequest = { open = false }) { Source.values().forEach { s -> DropdownMenuItem(text = { Text(s.label) }, onClick = { open = false; onPick(s) }) } }
        }
        loaded?.detail?.takeIf { it.isNotEmpty() }?.let { Text(it, color = TextMuted, fontSize = 11.sp) }
    }
}

@Composable
private fun Selectors(b: JSONObject, place: String, version: String, versions: List<String>, onPlace: (String) -> Unit, onVersion: (String) -> Unit) {
    val places = b.o("places")?.keys()?.asSequence()?.toList() ?: emptyList()
    Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()).padding(horizontal = 8.dp), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        places.forEach { p -> FilterChip(selected = p == place, onClick = { onPlace(p) }, label = { Text(b.o("places").o(p).o("overview").o(version).o("data").o("location").s("name") ?: p) }) }
        versions.forEach { v -> FilterChip(selected = v == version, onClick = { onVersion(v) }, label = { Text(v) }) }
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
private fun LazyListScope.envBanner(env: JSONObject?) = item { Notice((env?.optString("label") ?: "EXPERIMENTAL") + if (env?.optBoolean("synthetic") == true) " — SYNTHETIC fixture data" else " — real stored records", warning = env?.optBoolean("synthetic") == true) }

// ---------------- sections
private fun LazyListScope.sectionItems(ctx: Context, b: JSONObject, section: String, place: String, version: String, go: (String) -> Unit) {
    val pl = b.o("places").o(place); val ov = pl.o("overview").o(version); val d = ov.o("data")
    item { // official warnings stay visible on every section
        InvCard { Text("Official warnings — Bureau of Meteorology", color = Amber, fontWeight = FontWeight.SemiBold); P(d.o("official_warnings").s("status") ?: "not retrieved"); P(d.o("official_warnings").s("note") ?: "", true) }
    }
    when (section) {
        "overview" -> overview(ctx, ov, pl.o("report").o(version), go)
        "atmosphere" -> atmosphere(pl.o("diagnostics").o(version))
        "soundings" -> soundings(b.o("soundings"))
        "models" -> models(pl.o("diagnostics").o(version))
        "ensembles" -> ensembles(pl.o("diagnostics").o(version))
        "evolution" -> evolution(ctx, pl.o("evolution"))
        "observations" -> observations(b.o("observations"), b.o("intake_demo"))
        "maps" -> maps(b.o("maps"))
        "tropical" -> tropical(b.o("tropical"))
        "claims" -> claims(ctx, pl.o("claims").o(version))
        "bom" -> bom(b.o("bom"))
        "confidence" -> confidence(pl.o("diagnostics").o(version))
        "sources" -> sources(b.o("sources"), b.o("resources"))
        "report" -> report(ctx, pl.o("report").o(version))
        "accuracy" -> { envBanner(b.o("accuracy")); card { Text(b.o("accuracy").o("data").o("dwie").s("status") ?: "Awaiting Phase 7 validation", color = TextMain, fontSize = 22.sp); P(b.o("accuracy").o("data").o("dwie").s("note") ?: "", true); P(b.o("accuracy").o("data").o("production").s("note") ?: "", true) } }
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
        H("${f.optString("id")}${if (f.optBoolean("research_only")) " (research)" else ""}")
        P("Cycle ${f.s("init_utc")} · lead ${num(f.n("lead_h"), 0, "h")} · members ${num(f.n("members_returned"), 0)}/${num(f.n("members_expected"), 0)}", true)
        P("Max °C p10/median/p90: ${num(f.o("tmax_c").n("p10"))} / ${num(f.o("tmax_c").n("median"))} / ${num(f.o("tmax_c").n("p90"))}")
        P("Rain median/p90: ${num(f.o("rain_mm").n("median"))} / ${num(f.o("rain_mm").n("p90"))} mm · raw P(≥5 mm) ${num(f.o("exceedance").o("ge_5mm").n("percent"), 1, "%")} · raw P(≥25 mm) ${num(f.o("exceedance").o("ge_25mm").n("percent"), 1, "%")}")
        P("Window (AEST): ${f.o("accumulation_window").s("start_aest") ?: "–"} → ${f.o("accumulation_window").s("end_aest") ?: "–"}", true)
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

private fun LazyListScope.maps(env: JSONObject?) {
    val m = env.o("data")
    envBanner(env)
    card { H("Schematic position plot (no basemap)"); PositionPlot(m.a("layers").objs()); P("Hollow circles: modelled sample points. Filled: observations. No street-level precision from global grids.", true) }
    card { H("Layers"); Rows(listOf("Layer", "Evidence", "Source", "Status"), m.a("layers").objs().map { listOf("${it.optString("layer")}${it.s("label")?.let { l -> " ($l)" } ?: ""}", it.optString("evidence_type"), it.s("source") ?: "–", if (it.has("available") && !it.optBoolean("available")) it.optString("reason") else "shown") }) }
    card { H("Legend rules"); P(m.o("legend").s("rule") ?: "", true) }
}

private fun LazyListScope.tropical(env: JSONObject?) {
    val t = env.o("data")
    envBanner(env)
    card { P(t.s("caution") ?: "", true) }
    card { H("Status categories"); Rows(listOf("Category", "Source", "State"), t.a("statuses").objs().map { listOf(it.optString("label"), it.optString("source"), it.optString("state")) }) }
    card { H("Offshore scenarios (never averaged)"); Rows(listOf("Point", "Kind", "Per model", "Note"), t.a("scenarios").objs().map { s -> listOf(s.optString("point"), s.optString("kind"), s.a("per_model").objs().joinToString("; ") { "${it.optString("source")} ${num(it.n("msl_min_hpa"))}" }, s.optString("note")) }) }
    card { H("Historical case programme"); P("${t.o("case_programme").s("status")}: ${t.o("case_programme").s("reason")}", true) }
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

private fun LazyListScope.sources(src: JSONObject?, res: JSONObject?) {
    val s = src.o("data"); val r = res.o("data")
    envBanner(src)
    card { H("Model sources (stored records)"); Rows(listOf("Model", "Last cycle", "Age", "Stale"), s.a("sources").objs().map { listOf(it.optString("id"), it.s("last_successful_cycle_utc") ?: "–", num(it.n("cycle_age_h"), 0, "h"), if (it.optBoolean("stale")) "yes" else "no") }) }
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
