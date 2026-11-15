package au.com.seqweather.intelligence.data

import android.app.Application
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch

class WeatherViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = WeatherRepository(application)
    var state by mutableStateOf(repository.cachedState())
        private set

    init { refresh() }

    fun refresh() {
        if (state.refreshing) return
        state = state.copy(refreshing = true, networkAvailable = repository.connected())
        viewModelScope.launch {
            try {
                coroutineScope {
                    val observation = async { repository.observations() }
                    val forecast = async { repository.forecast() }
                    val warnings = async { repository.warnings() }
                    val radar = async { repository.radar() }
                    val skill = async { repository.skill() }
                    val health = async { repository.health() }
                    state = state.copy(
                        observations = observation.await(), forecast = forecast.await(),
                        warnings = warnings.await(), radar = radar.await(),
                        skill = skill.await(), health = health.await(),
                        refreshing = false, lastRefreshMs = System.currentTimeMillis(),
                        networkAvailable = repository.connected()
                    )
                }
            } catch (e: Exception) {
                state = state.copy(refreshing = false, networkAvailable = repository.connected())
            }
        }
    }
}
