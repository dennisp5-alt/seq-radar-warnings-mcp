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
