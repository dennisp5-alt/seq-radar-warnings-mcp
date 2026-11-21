package au.com.seqweather.intelligence.ui

import android.content.Intent
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.height
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.BuildConfig
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.ForecastRules
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONArray
import org.json.JSONObject

/**
 * A diagnostic report the user chooses to share: the Now screen's own text (built by the same functions the
 * screen uses) and each feed's age, so a reviewer can compare what the phone shows with the service's
 * read-only tools. Only made when the user taps the button; it contains the app version, the selected place's
 * name and id (no coordinates), and the weather data the app already holds. Nothing about the phone or other apps.
 */
object DiagnosticReport {
    private fun feed(f: FeedData, nowMs: Long) = JSONObject().apply {
        put("status", f.status)
        put("received_utc", if (f.receivedMs > 0) java.time.Instant.ofEpochMilli(f.receivedMs).toString() else JSONObject.NULL)
        put("age_minutes", if (f.receivedMs > 0) (nowMs - f.receivedMs) / 60000 else JSONObject.NULL)
        put("saved_data", f.isCached)
        put("error", f.error ?: JSONObject.NULL)
    }
    private fun list(xs: List<String>) = JSONArray().apply { xs.forEach { put(it) } }

    fun build(data: WeatherUiState, versionName: String, versionCode: Int, warningStatus: String?): JSONObject {
        val nowMs = ForecastRules.nowAest().toInstant().toEpochMilli()
        val g = data.glance.payload
        return JSONObject().apply {
            put("report", "SEQ Weather Intelligence diagnostic report (user-initiated)")
            put("app_version", versionName); put("app_version_code", versionCode)
            put("generated_utc", java.time.Instant.ofEpochMilli(nowMs).toString())
            put("place", JSONObject().put("id", data.place.id).put("label", data.place.label).put("station", data.place.stationLabel))
            put("feeds", JSONObject().apply {
                put("observations", feed(data.observations, nowMs)); put("bom", feed(data.bom, nowMs)); put("glance", feed(data.glance, nowMs))
                put("severe", feed(data.severe, nowMs)); put("warnings", feed(data.warnings, nowMs)); put("radar", feed(data.radar, nowMs))
                put("outlook", feed(data.outlook, nowMs)); put("models", feed(data.forecast, nowMs)); put("accuracy", feed(data.accuracy, nowMs))
            })
            put("glance_service", JSONObject().put("status", g?.optString("status") ?: "unavailable").put("checked_utc", g?.optString("checked_utc") ?: JSONObject.NULL)
                .put("models", JSONArray().apply { g?.optJSONArray("models")?.let { a -> for (i in 0 until a.length()) put(a.optJSONObject(i)?.optString("label")) } }))
            put("now_screen", JSONObject().apply {
                put("warnings_line", warningStatus ?: JSONObject.NULL)
                if (g != null) for (key in listOf("today", "tomorrow")) {
                    val d = g.optJSONObject(key) ?: continue
                    val s = stormSectionFor(g, key, data.severe, if (key == "today") warningStatus else null)
                    put(key, JSONObject().apply {
                        put("title", d.optString("title")); put("date_aest", d.optString("date_aest"))
                        put("bom_issued", bomIssuedFor(g) ?: JSONObject.NULL)
                        put("explanation", d.optString("explanation"))
                        put("thunderstorms", JSONObject().put("alert", s.alert ?: JSONObject.NULL).put("summary", s.summary ?: JSONObject.NULL)
                            .put("official", list(s.official)).put("shown", list(s.shown)).put("details", list(s.details)))
                        put("parts", JSONArray().apply {
                            val parts = d.optJSONArray("parts")
                            if (parts != null) for (i in 0 until parts.length()) parts.optJSONObject(i)?.let { p ->
                                put(JSONObject().put("label", p.optString("label")).put("span", p.optString("span")).put("summary", p.optString("summary")))
                            }
                        })
                    })
                }
            })
            put("note", "Compare with the service's read-only tools (get_app_snapshot). Contains no location coordinates, account or device information.")
        }
    }
}

@Composable
fun DiagnosticCard(data: WeatherUiState) {
    val context = LocalContext.current
    WeatherCard {
        Text("DIAGNOSTIC REPORT", color = Cyan, fontSize = 11.sp, letterSpacing = 1.5.sp)
        Text("Share what the Now screen shows, with each feed's age, so it can be checked against the service. " +
            "Only made when you tap; no coordinates, account or phone details.", color = TextMuted, fontSize = 12.sp)
        Spacer(Modifier.height(4.dp))
        OutlinedButton(onClick = {
            val text = DiagnosticReport.build(data, BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE, warningStatus(data)).toString(2)
            val send = Intent(Intent.ACTION_SEND).apply {
                type = "text/plain"
                putExtra(Intent.EXTRA_SUBJECT, "SEQ Weather Intelligence diagnostic report")
                putExtra(Intent.EXTRA_TEXT, text)
            }
            context.startActivity(Intent.createChooser(send, "Share diagnostic report"))
        }) { Text("Share diagnostic report") }
    }
}
