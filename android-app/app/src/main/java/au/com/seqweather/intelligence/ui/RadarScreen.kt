package au.com.seqweather.intelligence.ui

import android.annotation.SuppressLint
import android.content.Intent
import android.net.Uri
import android.webkit.CookieManager
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import au.com.seqweather.intelligence.data.WeatherRepository
import au.com.seqweather.intelligence.data.WeatherPlace

private const val APP_HOST = "seq-radar-warnings-mcp.dennisp5.workers.dev"

@SuppressLint("SetJavaScriptEnabled")
@Composable
fun RadarScreen(place: WeatherPlace, openExternal: (String) -> Unit) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var webView by remember { mutableStateOf<WebView?>(null) }

    Column(Modifier.fillMaxSize(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StatusPill(if (error == null) "OBSERVED RADAR" else "RADAR UNAVAILABLE", if (error == null) Cyan else Red)
            Spacer(Modifier.weight(1f))
            TextButton(onClick = { loading = true; error = null; webView?.reload() }) { Text("Reload") }
            TextButton(onClick = { openExternal(WeatherRepository.BOM_RADAR) }) { Text("BOM") }
        }
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = Cyan)
        if (error != null) {
            Box(Modifier.padding(horizontal = 18.dp)) { Notice("Radar map unavailable: $error. Use official BOM radar.", warning = true) }
        }
        val context = LocalContext.current
        AndroidView(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            factory = {
                WebView(context).apply {
                    webView = this
                    setBackgroundColor(android.graphics.Color.rgb(7, 17, 31))
                    settings.javaScriptEnabled = true // Leaflet animated map requires JavaScript.
                    settings.domStorageEnabled = false
                    settings.allowFileAccess = false
                    settings.allowContentAccess = false
                    settings.javaScriptCanOpenWindowsAutomatically = false
                    settings.setSupportMultipleWindows(false)
                    settings.mediaPlaybackRequiresUserGesture = true
                    settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    settings.setGeolocationEnabled(false)
                    if (android.os.Build.VERSION.SDK_INT >= 26) settings.safeBrowsingEnabled = true
                    CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)
                    webChromeClient = WebChromeClient()
                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                            val uri = request.url
                            if (uri.scheme == "https" && uri.host == APP_HOST) return false
                            if (request.isForMainFrame && uri.scheme == "https") {
                                try { openExternal(uri.toString()) } catch (_: Exception) { }
                            }
                            return true
                        }
                        override fun onPageFinished(view: WebView, url: String) {
                            loading = false
                            // The embedded radar page starts with the selected station.
                            if (!place.isTown) {
                                val js = "(function(){var s=document.getElementById('station');" +
                                    "if(s){s.value='${place.stationId}';s.dispatchEvent(new Event('change'));}})();"
                                view.evaluateJavascript(js, null)
                            }
                        }
                        override fun onReceivedError(view: WebView, request: WebResourceRequest,
                            failure: android.webkit.WebResourceError) {
                            if (request.isForMainFrame) {
                                error = failure.description?.toString() ?: "Network error"
                                loading = false
                            }
                        }
                    }
                    loadUrl(radarUrl(place))
                }
            },
            update = { webView = it }
        )
        Text("Historical radar frames only · Not a predicted storm track · RainViewer / OpenStreetMap",
            Modifier.padding(horizontal = 16.dp, vertical = 6.dp),
            color = TextMuted, style = MaterialTheme.typography.labelSmall)
    }
    DisposableEffect(Unit) { onDispose { webView?.destroy(); webView = null } }
}

/** Radar page for a place: curated areas by name; a town by its id, centre and nearest station (all validated). */
fun radarUrl(place: WeatherPlace): String {
    if (!place.isTown || place.latitude == null || place.longitude == null)
        return WeatherRepository.RADAR_MAP + "?place=" + place.radarPlace
    val enc = { v: String -> java.net.URLEncoder.encode(v, "UTF-8") }
    return WeatherRepository.RADAR_MAP + "?area=" + enc(place.id) + "&lat=" + place.latitude + "&lon=" + place.longitude +
        "&label=" + enc(place.label) + (if (place.stationId.isNotBlank()) "&station=" + enc(place.stationId) +
        "&station_label=" + enc(place.stationLabel.substringBefore(" BOM station")) else "")
}
