package au.com.seqweather.intelligence.data

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

private val BASE_URL = au.com.seqweather.intelligence.BuildConfig.API_BASE
private const val MAX_RESPONSE_BYTES = 900_000

data class FeedData(
    val payload: JSONObject? = null,
    val receivedMs: Long = 0L,
    val isCached: Boolean = false,
    val error: String? = null
) {
    val available: Boolean get() = payload != null
    val status: String get() = payload?.optString("status")?.takeIf { it.isNotBlank() } ?: "unknown"
    val isHealthy: Boolean get() = available && !isCached && status !in setOf("error", "unavailable")
}

data class WeatherUiState(
    val observations: FeedData = FeedData(),
    val forecast: FeedData = FeedData(),
    val outlook: FeedData = FeedData(),
    val bom: FeedData = FeedData(),
    val warnings: FeedData = FeedData(),
    val radar: FeedData = FeedData(),
    val skill: FeedData = FeedData(),
    val health: FeedData = FeedData(),
    val severe: FeedData = FeedData(),
    val glance: FeedData = FeedData(),
    val severeVerification: FeedData = FeedData(),
    val atmosphere: FeedData = FeedData(),
    val accuracy: FeedData = FeedData(),
    val accuracyCase: FeedData = FeedData(),
    val refreshing: Boolean = false,
    val lastRefreshMs: Long = 0L,
    val networkAvailable: Boolean = true,
    val place: WeatherPlace = WeatherPlace.TOOWOOMBA
)

class WeatherRepository(private val context: Context) {
    private val prefs = context.getSharedPreferences("seq_readonly_weather_cache", Context.MODE_PRIVATE)
    private val evolutionPrefs = context.getSharedPreferences("seq_investigation_previous", Context.MODE_PRIVATE)

    /** The earlier model evidence kept on this device for [place] (see [EvolutionStore]); no request is made. */
    fun previousModelEvidence(place: WeatherPlace): Pair<String, Long>? = runCatching { EvolutionStore.read(evolutionPrefs, "severe_${place.id}") }.getOrNull()

    companion object {
        val RADAR_MAP = "$BASE_URL/map"
        val DASHBOARD = "$BASE_URL/dashboard"
        val STORM_MAP = "$BASE_URL/storm-map"
        val APP_BASE: String get() = BASE_URL
        const val BOM_WARNINGS = "https://www.bom.gov.au/weather-and-climate/warnings-and-alerts"
        const val BOM_RADAR = "https://www.bom.gov.au/weather-and-climate/rain-radar-and-weather-maps"
        fun currentDateAest(): String = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("Australia/Brisbane")
        }.format(Date())
        fun timeAest(epoch: Long): String {
            if (epoch <= 0) return "Not yet loaded"
            return SimpleDateFormat("h:mm a", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("Australia/Brisbane")
            }.format(Date(epoch)) + " AEST"
        }
    }

    fun connected(): Boolean {
        val mgr = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
        val network = mgr.activeNetwork ?: return false
        val capabilities = mgr.getNetworkCapabilities(network) ?: return false
        return capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
            capabilities.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
    }

    // Request parameters come from the curated list or a validated town place from /api/place; never free text.
    fun selectedPlace(): WeatherPlace {
        val id = prefs.getString("selected_place", null)
        if (id != null && id.startsWith("q:"))
            return runCatching { WeatherPlace.fromJson(org.json.JSONObject(prefs.getString("selected_place_json", "{}")!!)) }.getOrNull()
                ?: WeatherPlace.TOOWOOMBA
        return WeatherPlace.fromId(id)
    }
    fun savePlace(place: WeatherPlace) {
        prefs.edit().putString("selected_place", place.id)
            .putString("selected_place_json", if (place.isTown) place.toJson().toString() else null).apply()
    }
    /** Place for an approximate location (already rounded to 0.1° by [ApproxLocation]). Not cached. */
    suspend fun placeFor(lat: Double, lon: Double): FeedData = load("place_lookup", "/api/place?lat=$lat&lon=$lon")
    /** When the app or a background run last fetched, shared so widgets show one time. */
    fun markRefreshed() { prefs.edit().putLong("last_refresh", System.currentTimeMillis()).apply() }
    fun lastRefreshedMs(): Long = prefs.getLong("last_refresh", 0L)
    suspend fun observations(place: WeatherPlace) =
        // nearby=1 (AR3): the Worker adds the place's configured alternative station(s) as measured (Mooloolah Valley: Nambour);
        // a Worker without the parameter ignores it, and the app's own views read only the place station.
        if (place.stationId.isBlank()) FeedData() else load("observations_${place.id}", "/api/observations?station=${place.stationId}&nearby=1")
    suspend fun forecast(place: WeatherPlace): FeedData {
        val day = ForecastRules.forecastDay()
        return load("forecast_${place.id}", "/api/storm?area=${place.id}&date=$day", forecastDay = day.toString())
    }
    suspend fun bom(place: WeatherPlace) = load("bom_${place.id}", "/api/bom-forecast?area=${place.id}")
    suspend fun outlook(place: WeatherPlace) = load("outlook_${place.id}", "/api/outlook?area=${place.id}&days=7")
    suspend fun warnings(place: WeatherPlace) = load("warnings_${place.id}", "/api/warnings?area=${place.warningArea}")
    suspend fun radar() = load("radar_global", "/api/radar")
    suspend fun skill(place: WeatherPlace) =
        place.skillStation?.let { load("skill_${place.id}", "/api/skill-history?station=$it&days=60") } ?: FeedData()
    suspend fun health() = load("health_global", "/api/system-health")
    suspend fun glance(place: WeatherPlace) = load("glance_${place.id}", "/api/glance?area=${place.id}")
    suspend fun severe(place: WeatherPlace) = load("severe_${place.id}", "/api/severe?area=${place.id}")
    /** One request per press of Generate; editing, copying and sharing never call the service. */
    suspend fun briefing(place: WeatherPlace, query: String) = load("briefing_${place.id}", "/api/briefing?area=${place.id}&$query")
    // Verification is recorded for Toowoomba; it is the same report whichever place is selected.
    suspend fun accuracy() = load("accuracy_toowoomba", "/api/accuracy?area=toowoomba&days=90")
    suspend fun accuracyCase() = load("accuracycase_2026-11-16", "/api/accuracy/case?id=2026-11-16-toowoomba")
    /** refresh = a manual retry; the service allows one a minute per area and still respects its slow-host pause. */
    suspend fun atmosphere(place: WeatherPlace, refresh: Boolean = false) =
        load("atmos_${place.id}", "/api/atmosphere?area=${place.id}" + if (refresh) "&refresh=1" else "")
    suspend fun severeVerification(place: WeatherPlace) = if (place.isTown) FeedData() else load("severeverify_${place.id}", "/api/severe-verification?area=${place.id}&days=90")

    private suspend fun load(cacheKey: String, path: String, forecastDay: String? = null): FeedData = withContext(Dispatchers.IO) {
        val previous = readCache(cacheKey, forecastDay)
        try {
            val connection = URL(BASE_URL + path).openConnection() as HttpURLConnection
            try {
                connection.requestMethod = "GET"
                connection.connectTimeout = 10_000
                connection.readTimeout = 35_000
                connection.instanceFollowRedirects = false
                connection.setRequestProperty("Accept", "application/json")
                connection.setRequestProperty("User-Agent", "SEQWeatherIntelligence-Android/0.1")
                val statusCode = connection.responseCode
                if (statusCode !in 200..299) throw IllegalStateException("HTTP $statusCode from weather service")
                if (connection.contentLengthLong > MAX_RESPONSE_BYTES) throw IllegalStateException("Weather response exceeds safe limit")
                val stream = connection.inputStream
                val body = stream.use { source ->
                    val out = ByteArrayOutputStream()
                    val buffer = ByteArray(8192)
                    var total = 0
                    while (true) {
                        val count = source.read(buffer)
                        if (count < 0) break
                        total += count
                        if (total > MAX_RESPONSE_BYTES) throw IllegalStateException("Weather response exceeds safe limit")
                        out.write(buffer, 0, count)
                    }
                    out.toString(StandardCharsets.UTF_8.name())
                }
                val parsed = JSONObject(body)
                if (forecastDay != null) {
                    val day = java.time.LocalDate.parse(forecastDay)
                    // Never present one day's forecast as another's if an upstream cache is stale.
                    if (!ForecastRules.matchesDay(parsed.optString("target_day_aest"), day)) {
                        throw IllegalStateException("Forecast date mismatch; rejecting stale forecast")
                    }
                    // A transient upstream outage must not overwrite a valid forecast for the same day.
                    if (ForecastRules.keepSaved(parsed.optString("status"), previous.payload?.optString("target_day_aest"),
                            previous.payload?.optString("status"), day)) {
                        return@withContext previous.copy(
                            isCached = true,
                            error = "Live model feeds unavailable; showing saved forecast for the same day"
                        )
                    }
                }
                if (cacheKey.startsWith("glance_") &&
                    ForecastRules.keepSavedFeed(parsed.optString("status"), previous.payload?.optString("status")) &&
                    previous.payload?.optString("tomorrow_aest") == parsed.optString("tomorrow_aest")) {
                    return@withContext previous.copy(isCached = true, error = "Live models unavailable; showing the last good forecast")
                }
                if (cacheKey.startsWith("severe_") &&
                    ForecastRules.keepSavedSevere(parsed.optString("status"), previous.payload?.optString("status"))) {
                    return@withContext previous.copy(isCached = true, error = "Live models unavailable; showing the last good assessment")
                }
                if ((cacheKey.startsWith("outlook_") || cacheKey.startsWith("bom_") || cacheKey.startsWith("atmos_")) &&
                    ForecastRules.keepSavedFeed(parsed.optString("status"), previous.payload?.optString("status"))) {
                    return@withContext previous.copy(isCached = true, error = "Live source unavailable; showing the last good copy")
                }
                val now = System.currentTimeMillis()
                // Keep the replaced response's model evidence when a newer model run arrives (local only; never fails a load).
                if (cacheKey.startsWith("severe_")) runCatching { EvolutionStore.remember(evolutionPrefs, cacheKey, previous.payload, previous.receivedMs, parsed, now) }
                prefs.edit().putString("${cacheKey}_json", body)
                    .putLong("${cacheKey}_time", now).apply()
                FeedData(payload = parsed, receivedMs = now)
            } finally { connection.disconnect() }
        } catch (e: Exception) {
            val message = when (e) {
                is java.net.SocketTimeoutException -> "Weather service timed out"
                is java.net.UnknownHostException -> "Internet or weather service unavailable"
                else -> e.message?.take(140) ?: "Weather source unavailable"
            }
            if (previous.payload != null) previous.copy(isCached = true, error = message)
            else FeedData(error = message)
        }
    }

    private fun issuedMs(payload: JSONObject): Long? = runCatching {
        java.time.OffsetDateTime.parse(payload.optString("issued_local")).toInstant().toEpochMilli()
    }.getOrNull()

    private fun readCache(key: String, forecastDay: String? = null): FeedData {
        val raw = prefs.getString("${key}_json", null) ?: return FeedData()
        return try {
            val payload = JSONObject(raw)
            val day = forecastDay ?: if (key.startsWith("forecast_")) ForecastRules.forecastDay().toString() else null
            if (day != null && payload.optString("target_day_aest") != day) return FeedData()
            val received = prefs.getLong("${key}_time", 0L)
            // Expired copies are never offered, even if they were good when saved.
            if (!ForecastRules.savedStillUsable(key, received, System.currentTimeMillis(), issuedMs(payload))) return FeedData()
            FeedData(
                payload = payload,
                receivedMs = received,
                isCached = true
            )
        } catch (_: Exception) { FeedData() }
    }

    fun cachedState(place: WeatherPlace): WeatherUiState = WeatherUiState(
        observations = readCache("observations_${place.id}"),
        forecast = readCache("forecast_${place.id}"),
        outlook = readCache("outlook_${place.id}"),
        bom = readCache("bom_${place.id}"),
        warnings = readCache("warnings_${place.id}"),
        radar = readCache("radar_global"),
        skill = readCache("skill_${place.id}"),
        health = readCache("health_global"),
        severe = readCache("severe_${place.id}"),
        glance = readCache("glance_${place.id}"),
        severeVerification = readCache("severeverify_${place.id}"),
        atmosphere = readCache("atmos_${place.id}"),
        accuracy = readCache("accuracy_toowoomba"),
        accuracyCase = readCache("accuracycase_2026-11-16"),
        networkAvailable = connected(),
        place = place
    )
}
