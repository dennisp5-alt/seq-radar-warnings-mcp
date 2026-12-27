package au.com.seqweather.intelligence

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.viewModels
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Analytics
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.Cloud
import androidx.compose.material.icons.filled.Map
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.ShowChart
import androidx.compose.material.icons.filled.Thunderstorm
import androidx.compose.material.icons.filled.WarningAmber
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp
import au.com.seqweather.intelligence.data.WeatherViewModel
import au.com.seqweather.intelligence.background.BackgroundSettings
import au.com.seqweather.intelligence.ui.*

enum class Screen(val title: String, val icon: ImageVector, val inBottomBar: Boolean = true) {
    NOW("Now", Icons.Filled.Cloud), RADAR("Radar", Icons.Filled.Map),
    SEVERE("Severe", Icons.Filled.Thunderstorm),
    MODELS("Models", Icons.Filled.ShowChart), ALERTS("Alerts", Icons.Filled.WarningAmber),
    INSIGHTS("Accuracy", Icons.Filled.Analytics),
    /** Reached from the header, not the bottom bar, which stays at six tabs. */
    BRIEFING("Briefing", Icons.Filled.Campaign, inBottomBar = false);
}

class MainActivity : ComponentActivity() {
    private val vm: WeatherViewModel by viewModels()
    private val ai: au.com.seqweather.intelligence.ai.AiCoreViewModel by viewModels()

    override fun onResume() {
        super.onResume()
        vm.refreshIfStale()
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        BackgroundSettings.apply(this)
        setContent {
            WeatherTheme {
                var screen by rememberSaveable { mutableStateOf(Screen.NOW) }
                val data = vm.state
                Scaffold(
                    containerColor = Ink,
                    topBar = {
                        HeaderBar(
                            section = screen.title,
                            isRefreshing = data.refreshing,
                            place = data.place,
                            onRefresh = vm::refresh,
                            onBriefing = { screen = Screen.BRIEFING },
                            onPlaceChange = vm::selectPlace,
                            onUseLocation = vm::useMyLocation,
                            locating = vm.locating,
                            locationMessage = vm.locationMessage
                        )
                    },
                    bottomBar = {
                        NavigationBar(containerColor = Panel, tonalElevation = 0.dp) {
                            Screen.entries.filter { it.inBottomBar }.forEach { destination ->
                                NavigationBarItem(
                                    selected = screen == destination,
                                    onClick = { screen = destination },
                                    icon = { Icon(destination.icon, contentDescription = destination.title) },
                                    label = { Text(destination.title, maxLines = 1) },
                                    alwaysShowLabel = true,
                                    colors = NavigationBarItemDefaults.colors(
                                        selectedIconColor = Ink, selectedTextColor = Cyan,
                                        indicatorColor = Cyan,
                                        unselectedIconColor = TextMuted,
                                        unselectedTextColor = TextMuted
                                    )
                                )
                            }
                        }
                    }
                ) { padding ->
                    Box(Modifier.fillMaxSize().padding(padding).background(Ink)) {
                        when (screen) {
                            Screen.NOW -> NowScreen(data, openRadar = { screen = Screen.RADAR },
                                openWarnings = { screen = Screen.ALERTS },
                                openSevere = { screen = Screen.SEVERE },
                                onRefresh = vm::refresh)
                            Screen.RADAR -> key(data.place.id) { RadarScreen(data.place, openExternal = ::openExternal) }
                            Screen.SEVERE -> SevereScreen(data, openExternal = ::openExternal,
                                openWarnings = { screen = Screen.ALERTS },
                                aiSection = { au.com.seqweather.intelligence.ui.AiAnalysisCard(ai, data) })
                            Screen.MODELS -> ModelsScreen(data, openExternal = ::openExternal, onRetryAtmosphere = vm::retryAtmosphere, atmosphereRetrying = vm.atmosphereRetrying)
                            Screen.ALERTS -> AlertsScreen(data, openExternal = ::openExternal)
                            Screen.INSIGHTS -> InsightsScreen(data, openExternal = ::openExternal, openAppSettings = ::openAppSettings)
                            Screen.BRIEFING -> key(data.place.id) { BriefingScreen(data.place, generate = vm::briefing) }
                        }
                    }
                }
            }
        }
    }

    /** Memory pressure: stop an optional AI request so maps, radar and warnings keep working. */
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        @Suppress("DEPRECATION")
        if (level >= android.content.ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW) ai.onLowMemory()
    }

    /** App info, where Samsung keeps the battery setting that lets background updates run. */
    private fun openAppSettings() {
        startActivity(Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
    }

    private fun openExternal(url: String) {
        val uri = Uri.parse(url)
        if (uri.scheme != "https") return
        startActivity(Intent(Intent.ACTION_VIEW, uri))
    }
}
