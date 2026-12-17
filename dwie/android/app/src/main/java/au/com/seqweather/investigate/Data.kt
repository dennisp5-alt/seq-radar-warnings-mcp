package au.com.seqweather.investigate

import android.content.Context
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * Where the stored investigation records come from. The app never fetches weather data itself.
 *  BUNDLED  — the frozen-record bundle built into this APK (works offline).
 *  USB      — the local experimental preview server on the owner's computer, reached through
 *             `adb reverse tcp:8790 tcp:8790` (the phone sees it at 127.0.0.1; nothing is exposed to a network).
 *  EMULATOR — the same server seen from an Android emulator (10.0.2.2). Does not work on a physical phone.
 */
enum class Source(val label: String, val url: String?) {
    BUNDLED("Bundled frozen records (offline)", null),
    USB("Local experimental server over USB (adb reverse, 127.0.0.1:8790)", "http://127.0.0.1:8790/api/v1/bundle"),
    EMULATOR("Local experimental server from an emulator (10.0.2.2:8790)", "http://10.0.2.2:8790/api/v1/bundle"),
}

data class Loaded(val bundle: JSONObject?, val source: Source, val detail: String, val error: String? = null)

suspend fun loadBundle(context: Context, source: Source): Loaded = withContext(Dispatchers.IO) {
    try {
        if (source.url == null) {
            val b = JSONObject(context.assets.open("dwie/bundle.json").bufferedReader().readText())
            Loaded(b, source, "Built into this APK from commit ${b.optJSONObject("build")?.optString("commit")?.take(7) ?: "?"}; reference time ${b.optString("built_for")}")
        } else {
            val c = URL(source.url).openConnection() as HttpURLConnection
            c.connectTimeout = 3000; c.readTimeout = 15000
            if (c.responseCode != 200) return@withContext Loaded(null, source, "", "Server answered HTTP ${c.responseCode}")
            val b = JSONObject(c.inputStream.bufferedReader().readText())
            Loaded(b, source, "Read just now from ${source.url} (stored records; no weather data is fetched)")
        }
    } catch (e: Exception) {
        Loaded(null, source, "", if (source.url == null) "The bundled records could not be read: ${e.message}" else "Could not reach ${source.url}. On a phone, run `adb reverse tcp:8790 tcp:8790` with the preview server running, or switch back to Bundled.")
    }
}

// ---------------- JSON helpers: missing stays missing ("–"), never 0
fun JSONObject?.o(k: String): JSONObject? = this?.optJSONObject(k)
fun JSONObject?.a(k: String): JSONArray = this?.optJSONArray(k) ?: JSONArray()
fun JSONObject?.s(k: String): String? = if (this == null || !has(k) || isNull(k)) null else optString(k)
fun JSONObject?.n(k: String): Double? = if (this == null || !has(k) || isNull(k)) null else optDouble(k, Double.NaN).takeIf { it.isFinite() }
fun JSONArray.objs(): List<JSONObject> = (0 until length()).mapNotNull { optJSONObject(it) }
fun JSONArray.strs(): List<String> = (0 until length()).map { optString(it) }
fun num(v: Double?, dp: Int = 1, unit: String = ""): String = if (v == null) "–" else String.format(java.util.Locale.US, "%.${dp}f", v) + if (unit.isNotEmpty()) " $unit" else ""

// ---------------- Phase 7B (0.3.0): offline basemap and readable names
/** Natural Earth 1:10m coastline (public domain), clipped to the region and bundled in the APK; no network use. */
fun loadBasemap(context: Context): List<List<DoubleArray>> = try {
    JSONObject(context.assets.open("dwie/basemap.json").bufferedReader().readText()).a("rings").let { rs ->
        (0 until rs.length()).map { i -> val r = rs.getJSONArray(i); (0 until r.length()).map { j -> val p = r.getJSONArray(j); doubleArrayOf(p.getDouble(0), p.getDouble(1)) } } }
} catch (e: Exception) { emptyList() }

/** Readable names for internal identifiers, from the bundle's `names` block; falls back to a tidied identifier. */
object Names {
    var block: JSONObject? = null
    fun of(id: String?): String = if (id == null) "–" else block.o("models").s(id) ?: block.o("offshore").s(id) ?: block.o("places").s(id) ?: id.replace('_', ' ')
}

// ---------------- Phase 7B (0.3.0): new-investigation drafts (prepared only; nothing is run or sent)
data class DraftCheck(val ok: Boolean, val problems: List<String>, val notes: List<String>)
fun checkDraft(name: String, lat: Double?, lon: Double?, date: java.time.LocalDate?, today: java.time.LocalDate): DraftCheck {
    val p = mutableListOf<String>(); val n = mutableListOf<String>()
    if (name.isBlank()) p += "Give the place a name."
    if (lat == null || lat < -45.0 || lat > -9.0) p += "Latitude must be between 45°S and 9°S (enter it as a negative number)."
    if (lon == null || lon < 110.0 || lon > 160.0) p += "Longitude must be between 110°E and 160°E."
    if (date == null) p += "Enter the target date as YYYY-MM-DD." else {
        val lead = java.time.temporal.ChronoUnit.DAYS.between(today, date)
        if (lead < 0) p += "The target date is in the past; past dates need archive data and protected-period rules."
        else if (lead > 15) n += "Lead $lead days is beyond most ensemble horizons (15 days or less); few models would contribute."
        else if (lead > 7) n += "Lead $lead days: broad tendencies only; ICON EPS and UKMO ensembles may not reach the date."
    }
    return DraftCheck(p.isEmpty(), p, n)
}
fun draftTarget(name: String, lat: Double, lon: Double, date: java.time.LocalDate, offshore: Boolean): JSONObject = JSONObject().apply {
    put("status", "draft (not run; running needs live-data approval and ledger accounting)")
    put("name", "$name ${date}"); put("focus_day", date.toString())
    put("days_aest", JSONArray((-1..2).map { date.plusDays(it.toLong()).toString() }))
    put("places", JSONArray().put(JSONObject().put("id", name.lowercase().replace(Regex("[^a-z0-9]+"), "_").trim('_')).put("name", name).put("lat", lat).put("lon", lon).put("coords_from", "owner entry")))
    put("hazards", JSONArray(listOf("general", "heat", "heavy_rain", "thunderstorms", "tropical"))); put("offshore", offshore)
    put("fetch", JSONObject().put("start_date", date.minusDays(2).toString()).put("end_date", date.plusDays(2).toString()))
    put("api_calls_on_save", 0)
    put("cost_note", "Measured cost of the full Christmas configuration (2 places + offshore): 522 weighted calls; a one-place estimate needs the planner (tools/dwie). Limits: 1,500/day, 300/rolling hour.")
}
