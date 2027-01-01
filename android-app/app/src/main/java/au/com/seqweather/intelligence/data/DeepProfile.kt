package au.com.seqweather.intelligence.data

import au.com.seqweather.intelligence.BuildConfig
import au.com.seqweather.intelligence.investigation.DeepProfileSnapshot
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.time.Instant

/** The outcome of one user-requested deep acquisition: added to this export, or refused with the reason. */
sealed class DeepOutcome {
    data class Added(val snapshot: DeepProfileSnapshot, val summary: String) : DeepOutcome()
    data class Refused(val message: String) : DeepOutcome()
}

/**
 * Deep acquisition (inv-9): an optional deep atmospheric profile from the SEQ Weather service (/api/deep-profile,
 * contract deep-profile-1), requested only when the person taps "Request deep profile" on the Investigation screen.
 * Normal refreshes, forecasts, warnings, widgets and background work never call it, and it is never cached on the device:
 * it lives only in the open Investigation screen and in the export the person chooses to copy, share or save.
 */
object DeepProfileRules {
    const val CONTRACT = "deep-profile-1"
    const val MAX_BYTES = 1_000_000
    private const val NOTHING = "Nothing was added; the rest of the report is unchanged."

    fun path(place: WeatherPlace): String = "/api/deep-profile?area=" + URLEncoder.encode(place.id, "UTF-8")

    /** Decides from the service's answer alone; never invents or repairs a profile. */
    fun interpret(httpStatus: Int, body: String?, receivedAt: Instant): DeepOutcome {
        if (httpStatus !in 200..299) return DeepOutcome.Refused("The SEQ Weather service did not provide a deep profile (HTTP $httpStatus). $NOTHING")
        val j = try { JSONObject(body ?: "") } catch (e: Exception) { return DeepOutcome.Refused("The deep profile could not be read (malformed response). $NOTHING") }
        val contract = j.optString("contract")
        if (contract != CONTRACT) return DeepOutcome.Refused("The service answered with an unknown profile format (${contract.ifEmpty { "none" }}). $NOTHING")
        when (j.optString("status")) {
            "disabled" -> return DeepOutcome.Refused("Deep profiles are switched off on the SEQ Weather service. $NOTHING")
            "invalid_area", "invalid_models" -> return DeepOutcome.Refused("The service does not offer deep profiles for this place. $NOTHING")
        }
        val models = j.optJSONArray("models") ?: return DeepOutcome.Refused("The deep profile lists no models. $NOTHING")
        val ok = ArrayList<String>(); val not = ArrayList<String>()
        for (i in 0 until models.length()) {
            val m = models.optJSONObject(i) ?: continue
            val label = m.optString("label").ifEmpty { m.optString("model") }
            if (m.optString("status") == "ok" && m.optString("run_init_utc").isNotEmpty()) ok += "$label (run ${m.optString("run_init_utc")})"
            else not += "$label: ${m.optString("status")}${m.optString("reason").takeIf { it.isNotEmpty() }?.let { " ($it)" } ?: ""}"
        }
        if (ok.isEmpty()) return DeepOutcome.Refused("No model profile was available. ${not.joinToString("; ")}. $NOTHING")
        val place = j.optJSONObject("place")?.optString("name").orEmpty()
        val summary = "Deep profile added${if (place.isNotEmpty()) " for $place" else ""}: ${ok.size} of ${ok.size + not.size} models — ${ok.joinToString(", ")}." +
            (if (not.isNotEmpty()) " Not included: ${not.joinToString("; ")}." else "") +
            " Environmental evidence only; the app's assessment and warnings are unchanged."
        return DeepOutcome.Added(DeepProfileSnapshot(body!!, receivedAt), summary)
    }
}

/** One request per tap, to the same SEQ Weather service the app already uses. */
class DeepProfileClient(private val base: String = BuildConfig.API_BASE) {
    suspend fun fetch(place: WeatherPlace): DeepOutcome = withContext(Dispatchers.IO) {
        try {
            val c = URL(base + DeepProfileRules.path(place)).openConnection() as HttpURLConnection
            try {
                c.requestMethod = "GET"; c.connectTimeout = 10_000; c.readTimeout = 60_000; c.instanceFollowRedirects = false
                c.setRequestProperty("Accept", "application/json"); c.setRequestProperty("User-Agent", "SEQWeatherIntelligence-Android/0.1 (deep acquisition)")
                val status = c.responseCode
                if (status !in 200..299) return@withContext DeepProfileRules.interpret(status, null, Instant.now())
                if (c.contentLengthLong > DeepProfileRules.MAX_BYTES) return@withContext DeepOutcome.Refused("The deep profile is larger than this app accepts. Nothing was added.")
                val body = c.inputStream.use { s ->
                    val out = ByteArrayOutputStream(); val buf = ByteArray(8192); var total = 0
                    while (true) { val n = s.read(buf); if (n < 0) break; total += n
                        if (total > DeepProfileRules.MAX_BYTES) return@withContext DeepOutcome.Refused("The deep profile is larger than this app accepts. Nothing was added.")
                        out.write(buf, 0, n) }
                    out.toString(Charsets.UTF_8.name())
                }
                DeepProfileRules.interpret(status, body, Instant.now())
            } finally { c.disconnect() }
        } catch (e: Exception) {
            DeepOutcome.Refused("Could not reach the SEQ Weather service (${e.javaClass.simpleName}). Nothing was added; the rest of the report is unchanged.")
        }
    }
}
