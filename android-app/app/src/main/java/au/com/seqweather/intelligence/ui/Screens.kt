package au.com.seqweather.intelligence.ui

import au.com.seqweather.intelligence.BuildConfig
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowForward
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.Campaign
import androidx.compose.material.icons.filled.CloudQueue
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.ui.platform.testTag
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Place
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material3.*
import androidx.compose.runtime.getValue
import androidx.compose.runtime.setValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import au.com.seqweather.intelligence.background.WarningLifecycle
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.WeatherRepository
import au.com.seqweather.intelligence.data.WeatherPlace
import au.com.seqweather.intelligence.data.WeatherUiState
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

@Composable
fun HeaderBar(section: String, isRefreshing: Boolean, place: WeatherPlace,
              onRefresh: () -> Unit, onPlaceChange: (WeatherPlace) -> Unit,
              onBriefing: () -> Unit = {},
              onInvestigate: () -> Unit = {},
              onUseLocation: () -> Unit = {}, locating: Boolean = false, locationMessage: String? = null) {
    var expanded by remember { mutableStateOf(false) }
    // Approximate location only, asked for when the person taps "Use my location".
    val permission = androidx.activity.compose.rememberLauncherForActivityResult(
        androidx.activity.result.contract.ActivityResultContracts.RequestPermission()) { granted -> if (granted) onUseLocation() }
    val context = androidx.compose.ui.platform.LocalContext.current
    Surface(color = Ink, tonalElevation = 0.dp) {
        // The app draws edge to edge (enableEdgeToEdge, target SDK 36), so this custom header must keep clear of the
        // status bar itself; without it the top row, with Refresh and Briefing, sat under the status bar, where taps
        // go to the system instead of the app.
        Column(Modifier.statusBarsPadding()) {
            Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically) {
                Surface(color = Cyan.copy(alpha = .13f), shape = RoundedCornerShape(13.dp)) {
                    Icon(Icons.Filled.Bolt, contentDescription = null, tint = Cyan,
                        modifier = Modifier.padding(9.dp).size(24.dp))
                }
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    // DWIE Preview test app: named on every screen, so it is never mistaken for SEQ Weather.
                    Text(if (BuildConfig.PREVIEW) "DWIE PREVIEW" else "SEQ WEATHER", fontSize = 16.sp, fontWeight = FontWeight.Bold,
                        color = if (BuildConfig.PREVIEW) Amber else TextMain, letterSpacing = 1.3.sp)
                    Text((if (BuildConfig.PREVIEW) "TEST BUILD" else "INTELLIGENCE") + "  /  $section", fontSize = 10.sp,
                        color = if (BuildConfig.PREVIEW) Amber else Cyan, letterSpacing = 1.2.sp)
                }
                IconButton(onClick = onBriefing) {
                    Icon(Icons.Filled.Campaign, contentDescription = "Forecast briefing and sharing", tint = TextMain)
                }
                if (isRefreshing) CircularProgressIndicator(Modifier.size(22.dp), strokeWidth = 2.dp)
                else IconButton(onClick = onRefresh) {
                    Icon(Icons.Filled.Refresh, contentDescription = "Refresh weather for selected location", tint = TextMain)
                }
            }
            Row(Modifier.fillMaxWidth().padding(start = 18.dp, end = 18.dp, bottom = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Box {
                    OutlinedButton(onClick = { expanded = true },
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp)) {
                        Icon(Icons.Filled.Place, contentDescription = null, tint = Cyan,
                            modifier = Modifier.size(17.dp))
                        Spacer(Modifier.width(7.dp))
                        Text(place.label, color = TextMain, fontSize = 13.sp)
                        Spacer(Modifier.width(6.dp))
                        Icon(Icons.Filled.ArrowDropDown, contentDescription = "Choose location",
                            tint = TextMuted, modifier = Modifier.size(18.dp))
                    }
                    DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                        DropdownMenuItem(
                            text = {
                                Column {
                                    Text("Use my location", fontSize = 14.sp, fontWeight = FontWeight.SemiBold, color = Cyan)
                                    Text("Approximate (about 10 km) · anywhere in Queensland", color = TextMuted, fontSize = 11.sp)
                                }
                            },
                            onClick = {
                                expanded = false
                                if (au.com.seqweather.intelligence.data.ApproxLocation.hasPermission(context)) onUseLocation()
                                else permission.launch(android.Manifest.permission.ACCESS_COARSE_LOCATION)
                            },
                            leadingIcon = { Icon(Icons.Filled.MyLocation, contentDescription = null, tint = Cyan, modifier = Modifier.size(18.dp)) }
                        )
                        if (place.isTown) DropdownMenuItem(
                            text = {
                                Column {
                                    Text(place.label, fontSize = 14.sp, fontWeight = FontWeight.Bold)
                                    Text(place.region, color = TextMuted, fontSize = 11.sp)
                                }
                            },
                            onClick = { expanded = false },
                            leadingIcon = { Icon(Icons.Filled.Place, contentDescription = null, tint = Cyan, modifier = Modifier.size(18.dp)) }
                        )
                        WeatherPlace.entries.forEach { option ->
                            DropdownMenuItem(
                                text = {
                                    Column {
                                        Text(option.label, fontSize = 14.sp,
                                            fontWeight = if (option == place) FontWeight.Bold else FontWeight.Normal)
                                        Text(option.region, color = TextMuted, fontSize = 11.sp)
                                    }
                                },
                                onClick = { expanded = false; onPlaceChange(option) },
                                leadingIcon = {
                                    Icon(Icons.Filled.Place, contentDescription = null,
                                        tint = if (option == place) Cyan else TextMuted,
                                        modifier = Modifier.size(18.dp))
                                }
                            )
                        }
                    }
                }
                Text(when {
                    locating -> "Finding your area…"
                    place.fromLocation -> "From your location · approx."
                    else -> "Chosen place"
                }, fontSize = 10.sp, color = TextMuted, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.weight(1f))
                // The single Investigation entry point, on every screen: export the evidence the app already holds.
                OutlinedButton(onClick = onInvestigate, contentPadding = PaddingValues(horizontal = 12.dp, vertical = 4.dp),
                    modifier = Modifier.heightIn(min = 48.dp).testTag("investigation-entry")) {
                    Icon(Icons.Filled.Search, contentDescription = null, tint = Cyan, modifier = Modifier.size(17.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Investigate", color = TextMain, fontSize = 13.sp, maxLines = 1)
                }
            }
            if (locationMessage != null) {
                Text(locationMessage, fontSize = 11.sp, color = Amber,
                    modifier = Modifier.padding(start = 18.dp, end = 18.dp, bottom = 8.dp))
            }
        }
    }
}

@Composable
private fun FeedAlert(feed: FeedData, source: String) {
    if (feed.payload == null) Notice("$source unavailable${feed.error?.let { ": $it" } ?: ""}. No weather all-clear can be inferred.", warning = true)
    else if (feed.isCached) Notice("$source is saved data from ${WeatherRepository.timeAest(feed.receivedMs)}. The live connection did not respond. Confirm new warnings with BOM.", warning = true)
    else if (feed.status.contains("stale", ignoreCase = true)) Notice("$source observations are stale. Check timestamps before relying on them.", warning = true)
}

@Composable
fun NowScreen(data: WeatherUiState, openRadar: () -> Unit, openWarnings: () -> Unit, onRefresh: () -> Unit,
              openSevere: () -> Unit = {}) {
    val obs = data.observations.payload
    val latest = obs?.optJSONObject("latest")
    val models = modelRows(data.forecast.payload).filter { it.optString("status") == "ok" }
    val hasEnsembleFallback = models.any { it.optString("source_kind") == "ensemble_median_fallback" }
    val headerDate = au.com.seqweather.intelligence.data.ForecastRules.nowAest()
        .format(java.time.format.DateTimeFormatter.ofPattern("EEEE d MMMM · h:mm a", Locale.US))
    LazyColumn(contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        item {
            Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text(data.place.label.uppercase(Locale.US), color = TextMain, fontSize = 30.sp,
                        fontWeight = FontWeight.Bold, letterSpacing = -.8.sp)
                    Text("${data.place.region}  ·  $headerDate AEST", fontSize = 12.sp, color = TextMuted)
                }
                StatusPill(if (data.networkAvailable) "ONLINE" else "OFFLINE", if (data.networkAvailable) Teal else Amber)
            }
        }
        data.place.coverageNote?.let { note -> item { Notice(data.place.label + ": " + note, warning = false) } }
        item { ActiveWarningsPanel(data, openWarnings) }
        item {
            Surface(shape = RoundedCornerShape(25.dp),
                color = Color.Transparent,
                border = androidx.compose.foundation.BorderStroke(1.dp, Cyan.copy(alpha = .3f))) {
                Box(Modifier.fillMaxWidth().background(Brush.linearGradient(listOf(Color(0xFF123A55), Color(0xFF0B243A), Color(0xFF091726))))) {
                    Canvas(Modifier.size(230.dp).align(Alignment.TopEnd).offset(x = 65.dp, y = (-35).dp)) {
                        val centre = androidx.compose.ui.geometry.Offset(size.width * .52f, size.height * .52f)
                        listOf(.18f,.34f,.49f).forEach { scale ->
                            drawCircle(Cyan.copy(alpha = .12f), radius = size.minDimension * scale,
                                center = centre, style = Stroke(width = 1.4.dp.toPx()))
                        }
                    }
                    Column(Modifier.fillMaxWidth().padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Row(verticalAlignment = Alignment.CenterVertically) {
                            Text("BOM  ·  STATION OBSERVATION", color = Cyan, fontSize = 10.sp,
                                fontWeight = FontWeight.Bold, letterSpacing = 1.2.sp,
                                modifier = Modifier.weight(1f))
                            if (obs?.optString("status") == "ok" && !data.observations.isCached) StatusPill("MEASURED", Teal)
                            else StatusPill("CHECK AGE", Amber)
                        }
                        Row(verticalAlignment = Alignment.Bottom) {
                            Text(prettyNumber(latest?.number("temperature_c"), 1),
                                fontSize = 54.sp, fontWeight = FontWeight.Light, color = TextMain, lineHeight = 58.sp)
                            Text(" °C", fontSize = 23.sp, color = Cyan,
                                modifier = Modifier.padding(bottom = 12.dp))
                        }
                        // During a whole-station fallback the readings come from another station: name that one.
                        // Where the reporting station is, relative to the selected place (e.g. "23 km away, coastal").
                        val stationWhere = au.com.seqweather.intelligence.data.ObservationRules.stationContext(obs, data.place)
                        Text("${au.com.seqweather.intelligence.data.ObservationRules.stationLine(obs, data.place.stationLabel)}${stationWhere?.let { " — $it" } ?: ""}  ·  ${latest?.text("wind_direction", "Wind direction unavailable") ?: "No live observation"}",
                            fontSize = 12.sp, color = TextMuted)
                        HorizontalDivider(color = Color.White.copy(alpha = .1f))
                        val feels = GlanceText.feelsLike(latest?.number("apparent_temp_c"))
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            if (feels != null) Metric("Feels like", feels, "°", Modifier.weight(1f))
                            Metric("Humidity", prettyNumber(latest?.number("relative_humidity_percent")), "%", Modifier.weight(1f))
                            Metric("Dew point", prettyNumber(latest?.number("dew_point_c"), 1), "°", Modifier.weight(1f))
                        }
                        // The main station's own rain when it has one. Only when it is missing, another station's rain,
                        // named in the tile and with its own reading time below; otherwise "—" (never zero).
                        val altRain = au.com.seqweather.intelligence.data.ObservationRules.alternativeRain(obs)
                        val rainLabel = GlanceText.rainSinceLabel(au.com.seqweather.intelligence.data.ForecastRules.nowAest().hour)
                        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Metric("Wind ${latest?.text("wind_direction", "") ?: ""}".trim(), prettyNumber(latest?.number("wind_kmh")), "km/h", Modifier.weight(1f))
                            Metric("Gust", prettyNumber(latest?.number("gust_kmh")), "km/h", Modifier.weight(1f))
                            if (altRain != null) Metric("$rainLabel · ${altRain.stationLabel}", prettyNumber(altRain.valueMm, 1), "mm", Modifier.weight(1f))
                            else Metric(rainLabel, prettyNumber(latest?.number("rain_since_9am_mm"), 1), "mm", Modifier.weight(1f))
                        }
                        altRain?.let { r ->
                            Text("$rainLabel: ${prettyNumber(r.valueMm, 1)} mm · Measured at ${r.stationLabel} · ${formatUtc(r.observedUtc.toString())} (${r.ageMinutes} min old). " +
                                "${latest?.text("station_name", data.place.stationLabel) ?: data.place.stationLabel} has no rain reading right now.",
                                color = TextMuted, fontSize = 11.sp, lineHeight = 16.sp)
                        }
                        latest?.number("pressure_msl_hpa")?.let {
                            Text("Pressure ${prettyNumber(it, 1)} hPa (mean sea level)", color = TextMuted, fontSize = 11.sp)
                        }
                        val age = obs?.optInt("observation_age_minutes", -1)?.takeIf { obs.has("observation_age_minutes") }
                        Text("Measured at ${latest?.text("station_name", data.place.stationLabel) ?: data.place.stationLabel} · ${formatUtc(obs?.optString("observed_utc"))} · " +
                            au.com.seqweather.intelligence.data.ForecastRules.observationAgeLabel(obs?.optString("status"), age) +
                            ". A nearby station, not your exact address.",
                            color = if ((age ?: 999) > au.com.seqweather.intelligence.data.ForecastRules.OBSERVATION_OLD_MINUTES) Amber else TextMuted,
                            fontSize = 11.sp, lineHeight = 16.sp)
                        FeedIndicator(data.observations)
                    }
                }
            }
        }
        item { FeedAlert(data.observations, "BOM observations") }
        val forecastTomorrow = au.com.seqweather.intelligence.data.ForecastRules.isTomorrow(
            au.com.seqweather.intelligence.data.ForecastRules.forecastDay())
        val glance = data.glance.payload
        val useGlance = glance != null && glance.has("today") && au.com.seqweather.intelligence.data.ForecastRules.glanceUsable(
            glance.optString("status"), glance.optString("today_aest"))
        if (useGlance) {
            item { DayCard(data.glance, "today", data.severe, startExpanded = true, warningStatus = warningStatus(data)) }
            item { NextHoursCard(data.glance) }
            item { HourlyCard(data.glance) }
            item { DayCard(data.glance, "tomorrow", data.severe, startExpanded = false) }
            item { TimingCard(data.glance) }
        } else {
            // The previous easy-read card stays as a fallback until the new forecast service responds.
            item { SectionHeading(if (forecastTomorrow) "Tomorrow's forecast" else "Today's forecast", "EASY-READ OUTLOOK", data.place.label) }
            if (forecastTomorrow) item {
                Notice("After 8 pm this card shows tomorrow. For tonight, check BOM warnings and the Severe tab.")
            }
            item { SimpleForecastCard(data.forecast, data.bom, data.place.label, openWarnings) }
        }
        item { SectionHeading("Next 7 days", "BOM + MODEL OUTLOOK", data.place.label) }
        item { OutlookCard(data.outlook, data.bom) }
        if (useGlance) item { AgreementCard(data.glance) }
        item {
            WeatherCard(Modifier.fillMaxWidth().clickable { openRadar() }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("LIVE RADAR", color = Cyan, fontSize = 11.sp,
                            fontWeight = FontWeight.Bold, letterSpacing = 1.5.sp)
                        Text("Track developing rain cells", fontSize = 19.sp,
                            color = TextMain, fontWeight = FontWeight.SemiBold)
                        Text("Observed frames, motion & regional context", fontSize = 12.sp, color = TextMuted)
                    }
                    Icon(Icons.Filled.ArrowForward, contentDescription = "Open radar", tint = Cyan)
                }
                val age = data.radar.payload?.number("newest_frame_age_minutes")
                StatusPill(if (data.radar.isCached) "SAVED RADAR METADATA" else "LATEST FRAME · ${prettyNumber(age, 1)} min old",
                    if (data.radar.payload?.optString("status") == "ok" && !data.radar.isCached) Teal else Amber)
            }
        }
        item { SevereSummaryCard(data, openSevere) }
        item {
            WeatherCard(Modifier.fillMaxWidth().clickable { openWarnings() }) {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text("OFFICIAL WARNINGS", color = Amber, fontSize = 11.sp, fontWeight = FontWeight.Bold, letterSpacing = 1.sp)
                        Text("Check BOM warning notices", fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
                        Text("No-feed-entry does not mean all clear", fontSize = 11.sp, color = TextMuted)
                    }
                    Icon(Icons.Filled.ArrowForward, contentDescription = "Open warnings", tint = Amber)
                }
            }
        }
        item {
            Text("Forecast diagnostics: Open-Meteo · Observations/warnings: BOM · Radar: RainViewer. Not an official warning service.",
                fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
        }
    }
}

@Composable
fun ModelsScreen(data: WeatherUiState, openExternal: (String) -> Unit, onRetryAtmosphere: (() -> Unit)? = null, atmosphereRetrying: Boolean = false) {
    val forecast = data.forecast.payload
    val modelList = modelRows(forecast)
    LazyColumn(contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
        item { SectionHeading("Model laboratory", "FORECAST ANALYSIS", data.place.label) }
        item { FeedIndicator(data.forecast) }
        item { FeedAlert(data.forecast, "Forecast models") }
        if (forecast != null && data.forecast.available) item {
            Text("Model service checked ${WeatherRepository.timeAest(data.forecast.receivedMs)}. Original model-cycle times are not supplied by this feed.",
                fontSize = 11.sp, color = TextMuted, lineHeight = 16.sp)
        }
        if ((forecast?.optInt("fallback_ensemble_count", 0) ?: 0) > 0) item {
            Notice("Some deterministic forecast runs timed out. Ensemble-median fallbacks appear with separate labels. They are not interchangeable with the original model runs.", warning = true)
        }
        if (forecast?.optString("status") == "unavailable") item {
            Notice("Open-Meteo models and ensemble fallbacks are temporarily unavailable. Check the official BOM forecast and try refreshing later.", warning = true)
        }
        item { Notice("CAPE measures instability, not thunderstorm probability. Gusts are environmental forecasts, not storm downbursts. Gaps indicate unavailable data.") }
        item {
            WeatherCard {
                Text("HOURLY RAINFALL FORECAST", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Cyan, letterSpacing = 1.5.sp)
                TimeSeriesChart(getForecastSeries(forecast, "precipitation_mm"), "mm")
            }
        }
        item {
            WeatherCard {
                Text("ATMOSPHERIC INSTABILITY · CAPE", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Cyan, letterSpacing = 1.5.sp)
                TimeSeriesChart(getForecastSeries(forecast, "cape_jkg"), "CAPE J/kg")
            }
        }
        item {
            WeatherCard {
                Text("ENVIRONMENTAL WIND GUST", fontSize = 11.sp, fontWeight = FontWeight.Bold, color = Cyan, letterSpacing = 1.5.sp)
                TimeSeriesChart(getForecastSeries(forecast, "environmental_gust_kmh"), "km/h")
            }
        }
        item { SectionHeading("Atmosphere", "EXTRA MODEL FIELDS · EXPERIMENTAL") }
        item { FeedIndicator(data.atmosphere) }
        item {
            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                AtmosphereSection(data.atmosphere, au.com.seqweather.intelligence.data.ForecastRules.nowAest().toLocalDate().toString(),
                    onRetry = onRetryAtmosphere, retrying = atmosphereRetrying)
            }
        }
        item { SectionHeading("Model comparison", "DETAILED DATA") }
        items(modelList, key = { it.optString("model", it.hashCode().toString()) }) { m ->
            WeatherCard {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text(m.text("model_label", m.text("model")), fontSize = 17.sp, fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.weight(1f))
                    val isFallback = m.optString("source_kind") == "ensemble_median_fallback"
                    StatusPill(if (isFallback) "ENSEMBLE" else m.text("status").uppercase(),
                        if (isFallback || m.optString("status") != "ok") Amber else Teal)
                }
                if (m.optString("status") == "ok") {
                    if (m.optString("source_kind") == "ensemble_median_fallback") {
                        Text("Median of available ensemble members · not a deterministic run", fontSize = 11.sp, color = Amber)
                    }
                    Row {
                        Metric("Peak CAPE", prettyNumber(m.number("max_cape_jkg")), "J/kg", Modifier.weight(1f), Cyan)
                        Metric("Max gust", prettyNumber(m.number("peak_environmental_gust_kmh")), "km/h", Modifier.weight(1f), Amber)
                    }
                    Row {
                        Metric("850–500 shear", prettyNumber(m.number("max_shear_850_to_500hpa_kmh")), "km/h", Modifier.weight(1f))
                        Metric("11–20h rain", prettyNumber(m.number("afternoon_precipitation_mm"), 1), "mm", Modifier.weight(1f))
                    }
                } else Notice(m.text("reason", "Model unavailable"), warning = true)
            }
        }
        item { OutboundLink("Official ${data.place.label} forecast", data.place.bomForecastUrl, openExternal) }
    }
}

@Composable
fun AlertsScreen(data: WeatherUiState, openExternal: (String) -> Unit) {
    val warnings = data.warnings.payload
    val list = warnings?.optJSONArray("warnings")
    val sourceErrors = warnings?.optJSONArray("errors")?.length() ?: 0
    LazyColumn(contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        item { SectionHeading("Warning centre", "BOM & QUEENSLAND", data.place.label) }
        item { Notice("Regional warning screening for ${data.place.region}. Confirm exact local coverage on the official BOM map.", warning = true) }
        item { FeedIndicator(data.warnings) }
        item { FeedAlert(data.warnings, "Warning feeds") }
        item { Notice("This app displays warning feed entries, not verified emergency all-clear status. Check the BOM warning details, timestamps and affected areas.", warning = true) }
        if (sourceErrors > 0) item { Notice("$sourceErrors warning feed source(s) failed. Warning coverage is incomplete.", warning = true) }
        item { OutboundLink("Open current official BOM warnings", WeatherRepository.BOM_WARNINGS, openExternal) }
        if (list == null || list.length() == 0) item {
            WeatherCard { Text("No matching feed entries available", fontWeight = FontWeight.SemiBold)
                Text("No warning has been verified as absent. Consult BOM directly.", color = TextMuted, fontSize = 12.sp) }
        }
        if (list != null) items(list.length()) { index ->
            val w = list.optJSONObject(index)
            if (w != null) WeatherCard {
                val life = WarningLifecycle.of(if (w.has("active")) w.optBoolean("active") else null, w.optString("validity").ifBlank { null },
                    w.optString("superseded_by").ifBlank { null }, w.optBoolean("ended_by_final_notice", false))
                StatusPill(w.text("regional_screen", "Area not verified").replace('_', ' '), Amber)
                Text(life.label, color = if (life.live) Amber else TextMuted, fontSize = 12.sp, fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.testTag("warning-lifecycle-$index"))
                Text(w.text("title", "Weather warning"), color = if (life.live) TextMain else TextMuted, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                Text("Issued ${formatUtc(w.optString("issued_utc", w.optString("issued")))}", color = TextMuted, fontSize = 11.sp)
                Text("Coverage must be confirmed using the official notice.", color = TextMuted, fontSize = 12.sp)
                val url = w.optString("url", WeatherRepository.BOM_WARNINGS)
                TextButton(onClick = { openExternal(if (url.startsWith("https://")) url else WeatherRepository.BOM_WARNINGS) }) {
                    Text("Read official notice  ↗")
                }
            }
        }
    }
}

@Composable
fun InsightsScreen(data: WeatherUiState, openExternal: (String) -> Unit, openAppSettings: () -> Unit = {}) {
    val skill = data.skill.payload
    val summaries = skill?.optJSONArray("model_summaries")
    val health = data.health.payload?.optJSONObject("checks")
    var accView by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableIntStateOf(0) }
    var accLead by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf("d0") }
    var accSource by androidx.compose.runtime.saveable.rememberSaveable { androidx.compose.runtime.mutableStateOf("observed") }
    LazyColumn(contentPadding = PaddingValues(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
        accuracySection(data.accuracy, data.accuracyCase, accView, { accView = it }, accLead, { accLead = it }, accSource, { accSource = it })
        item { SectionHeading("Background & widgets", "SETTINGS", data.place.label) }
        item { BackgroundCard(openAppSettings) }
        item { DiagnosticCard(data) }
        item { SectionHeading("Forecast intelligence", "EVIDENCE & RELIABILITY", data.place.label) }
        item { FeedIndicator(data.skill) }
        item { FeedAlert(data.skill, "Verification history") }
        item {
            WeatherCard {
                Text("60-DAY MODEL SKILL", color = Cyan, fontWeight = FontWeight.Bold, fontSize = 11.sp, letterSpacing = 1.5.sp)
                Metric("Verified common days", prettyNumber(skill?.number("common_verified_days")), modifier = Modifier.fillMaxWidth(), colour = Cyan)
                val rankReady = skill?.optString("ranking_status") == "enough_days_for_provisional_skill_comparison"
                Notice(if (rankReady) "Enough matched records for a provisional model comparison. This is not severe-weather skill verification."
                else if (skill?.optInt("records", 0) == 0) "History database is ready, but no daily forecast comparisons have been saved yet. Verification begins after a successful scheduled collection."
                else "Insufficient matched multi-day evidence for a trustworthy model ranking. Models are not ranked.", warning = !rankReady)
                if (summaries != null) (0 until summaries.length()).forEach { index ->
                    val m = summaries.optJSONObject(index)
                    if (m != null) {
                        HorizontalDivider(color = Edge)
                        val name = when(m.optString("model")) {
                            "ecmwf_ifs025" -> "ECMWF IFS"
                            "ncep_gfs_seamless" -> "NOAA GFS"
                            "dwd_icon_global" -> "DWD ICON"
                            "ukmo_global_deterministic_10km" -> "UK Met Office"
                            else -> m.text("model")
                        }
                        Text(name, fontWeight = FontWeight.SemiBold, fontSize = 13.sp)
                        Row {
                            Metric("Temp MAE", prettyNumber(m.optJSONObject("temperature")?.number("mae"),1), "°C", Modifier.weight(1f))
                            Metric("Gust MAE", prettyNumber(m.optJSONObject("gust")?.number("mae"),1), "km/h", Modifier.weight(1f))
                        }
                        Text("${m.optInt("days_recorded",0)} days recorded", color = TextMuted, fontSize = 11.sp)
                    }
                }
            }
        }
        item { SectionHeading("Provider health", "DATA FEEDS") }
        if (health != null) item {
            WeatherCard {
                health.keys().asSequence().toList().sorted().forEach { key ->
                    val item = health.optJSONObject(key)
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
                        val title = when (key) {
                            "open_meteo_api" -> "Open-Meteo API"
                            "toowoomba_observations" -> "Toowoomba BOM (system check)"
                            "warnings" -> "Official warning feeds"
                            "radar" -> "RainViewer radar"
                            else -> key.replace('_', ' ').replaceFirstChar { it.uppercase() }
                        }
                        Text(title, Modifier.weight(1f), fontSize = 13.sp)
                        val raw = item?.text("status", "unknown") ?: "unknown"
                        val label = when (raw) {
                            "ok" -> "Online"
                            "feed_retrieved" -> "Feed responding"
                            "api_reachable" -> "Reachable"
                            "degraded_ensemble_available" -> "Ensemble only"
                            "unavailable" -> "Unavailable"
                            else -> raw.replace('_', ' ')
                        }
                        StatusPill(label, if (raw in listOf("ok", "feed_retrieved", "api_reachable")) Teal else Amber)
                    }
                }
            }
        } else item { Notice("Live provider-health data unavailable. A green status is not implied.", warning = true) }
        item { OutboundLink("Open full forecast dashboard", WeatherRepository.DASHBOARD, openExternal) }
        item { Notice("All model data is sourced through our Cloudflare Worker. Official weather warnings remain the responsibility of the Bureau of Meteorology.") }
    }
}

@Composable
private fun OutboundLink(text: String, url: String, onOpen: (String) -> Unit) {
    OutlinedButton(onClick = { onOpen(url) }, modifier = Modifier.fillMaxWidth()) {
        Text(text, modifier = Modifier.weight(1f), maxLines = 2)
        Icon(Icons.Filled.ArrowForward, contentDescription = null, modifier = Modifier.size(18.dp))
    }
}

fun formatUtc(iso: String?): String {
    if (iso.isNullOrBlank()) return "unknown"
    return try {
        val normal = iso.substringBefore('.').replace("Z", "")
        val parsed = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }.parse(normal)
            ?: return iso.take(16)
        SimpleDateFormat("d MMM h:mm a 'AEST'", Locale.US).apply { timeZone = TimeZone.getTimeZone("Australia/Brisbane") }.format(parsed)
    } catch (_: Exception) { iso.take(16) }
}
