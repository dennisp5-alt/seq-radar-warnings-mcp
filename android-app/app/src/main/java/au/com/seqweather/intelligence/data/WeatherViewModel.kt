package au.com.seqweather.intelligence.data

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch
import au.com.seqweather.intelligence.background.WarningAlerts
import au.com.seqweather.intelligence.background.Widgets

class WeatherViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = WeatherRepository(application)
    var state by mutableStateOf(repository.cachedState(repository.selectedPlace()))
        private set
    private var fetchJob: Job? = null
    private var generation = 0

    init { refresh() }

    fun selectPlace(place: WeatherPlace) {
        if (place == state.place) return
        fetchJob?.cancel()
        generation++
        repository.savePlace(place)
        state = repository.cachedState(place)
        refresh()
    }

    /** Message about the last "use my location" attempt (null when none or it worked). */
    var locationMessage by mutableStateOf<String?>(null)
        private set
    var locating by mutableStateOf(false)
        private set

    /** Finds the place for the device's approximate location and switches to it. */
    fun useMyLocation() {
        if (locating) return
        locating = true; locationMessage = null
        viewModelScope.launch {
            try {
                val app = getApplication<Application>()
                val pos = ApproxLocation.current(app)
                if (pos == null) { locationMessage = "Location unavailable. Check location is on, or choose a place."; return@launch }
                // A saved answer from an earlier lookup is not used: it may be for somewhere else.
                val feed = repository.placeFor(pos.first, pos.second)
                val r = if (feed.isCached) null else feed.payload
                if (r == null) { locationMessage = "Couldn't reach the weather service to look up your location. Try again."; return@launch }
                val place = r?.let { WeatherPlace.fromPlaceResponse(it) }
                when {
                    place != null -> selectPlace(place)
                    r?.optString("status") == "outside_coverage" -> locationMessage = "Your location is outside Queensland. This app covers Queensland only."
                    else -> locationMessage = "Couldn't find a place for your location. Choose one from the list."
                }
            } finally { locating = false }
        }
    }

    var atmosphereRetrying by mutableStateOf(false)
        private set
    private var lastAtmosphereRetryMs = 0L

    /** Manual retry of the Atmosphere fields only; other sections are not refetched. At most once a minute. */
    fun retryAtmosphere() {
        val now = System.currentTimeMillis()
        if (atmosphereRetrying || now - lastAtmosphereRetryMs < 60_000L) return
        lastAtmosphereRetryMs = now
        atmosphereRetrying = true
        val place = state.place
        viewModelScope.launch {
            try {
                val fresh = repository.atmosphere(place, refresh = true)
                if (state.place == place) state = state.copy(atmosphere = fresh)
            } finally { atmosphereRetrying = false }
        }
    }

    /** Coming back to the app fetches fresh data once the last fetch is ten minutes old. */
    fun refreshIfStale() {
        if (ForecastRules.needsRefresh(state.lastRefreshMs, System.currentTimeMillis(), state.refreshing)) refresh()
    }

    fun refresh() {
        if (state.refreshing) return
        val place = state.place
        val currentGeneration = ++generation
        state = state.copy(refreshing = true, networkAvailable = repository.connected())
        fetchJob = viewModelScope.launch {
            try {
                coroutineScope {
                    val observation = async { repository.observations(place) }
                    val forecast = async { repository.forecast(place) }
                    val outlook = async { repository.outlook(place) }
                    val bom = async { repository.bom(place) }
                    val warnings = async { repository.warnings(place) }
                    val radar = async { repository.radar() }
                    val skill = async { repository.skill(place) }
                    val health = async { repository.health() }
                    val severe = async { repository.severe(place) }
                    val glance = async { repository.glance(place) }
                    val severeVerification = async { repository.severeVerification(place) }
                    val atmosphere = async { repository.atmosphere(place) }
                    val accuracy = async { repository.accuracy() }
                    val accuracyCase = async { repository.accuracyCase() }
                    val next = state.copy(
                        observations = observation.await(),
                        forecast = forecast.await(),
                        outlook = outlook.await(),
                        bom = bom.await(),
                        warnings = warnings.await(),
                        radar = radar.await(),
                        skill = skill.await(),
                        health = health.await(),
                        severe = severe.await(),
                        glance = glance.await(),
                        severeVerification = severeVerification.await(),
                        atmosphere = atmosphere.await(),
                        accuracy = accuracy.await(),
                        accuracyCase = accuracyCase.await(),
                        refreshing = false,
                        lastRefreshMs = System.currentTimeMillis(),
                        networkAvailable = repository.connected(),
                        place = place
                    )
                    if (generation == currentGeneration && state.place == place) {
                        state = next
                        // Widgets show what the app shows, and warnings seen here are not alerted later.
                        val app = getApplication<Application>()
                        repository.markRefreshed()
                        Widgets.updateAll(app)
                        WarningAlerts.check(app, next.warnings, place, notify = false)
                    }
                }
            } catch (cancel: CancellationException) {
                throw cancel
            } catch (_: Exception) {
                if (generation == currentGeneration && state.place == place)
                    state = state.copy(refreshing = false, networkAvailable = repository.connected())
            }
        }
    }

    /** Daily Forecast Briefing text for the selected place (Stage 3D). */
    suspend fun briefing(query: String) = repository.briefing(state.place, query)
}
