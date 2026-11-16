package au.com.seqweather.intelligence.ui

import android.annotation.SuppressLint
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
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import au.com.seqweather.intelligence.data.WeatherPlace
import au.com.seqweather.intelligence.data.WeatherRepository

object StormMapRules {
    /** The map page for a place; the page itself validates the area and falls back to Toowoomba. */
    fun url(base: String, place: WeatherPlace): String = "$base/storm-map?area=${place.id}"

    /** Only the app's own service loads inside the map; any other https link opens outside the app. */
    fun staysInApp(base: String, scheme: String?, host: String?, port: Int): Boolean {
        val b = android.net.Uri.parse(base)
        val basePort = if (b.port == -1) (if (b.scheme == "https") 443 else 80) else b.port
        val p = if (port == -1) (if (scheme == "https") 443 else 80) else port
        return scheme == b.scheme && host == b.host && p == basePort
    }
}

/** Experimental storm-environment map (the Worker's /storm-map page) in a locked-down WebView. */
@SuppressLint("SetJavaScriptEnabled")
@Composable
fun StormMapView(place: WeatherPlace, openExternal: (String) -> Unit, modifier: Modifier = Modifier) {
    var loading by remember { mutableStateOf(true) }
    var error by remember { mutableStateOf<String?>(null) }
    var webView by remember { mutableStateOf<WebView?>(null) }
    val base = WeatherRepository.APP_BASE
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(Modifier.fillMaxWidth().padding(horizontal = 18.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            StatusPill(if (error == null) "MODEL ENVIRONMENT · NOT A WARNING" else "MAP UNAVAILABLE", if (error == null) Amber else Red)
            Spacer(Modifier.weight(1f))
            TextButton(onClick = { loading = true; error = null; webView?.reload() }) { Text("Reload") }
        }
        if (loading) LinearProgressIndicator(Modifier.fillMaxWidth(), color = Cyan)
        error?.let { Box(Modifier.padding(horizontal = 18.dp)) { Notice("Storm map unavailable: $it. Use the Simple view and BOM warnings.", warning = true) } }
        val context = LocalContext.current
        AndroidView(
            modifier = Modifier.weight(1f).fillMaxWidth(),
            factory = {
                WebView(context).apply {
                    webView = this
                    setBackgroundColor(android.graphics.Color.rgb(7, 17, 31))
                    settings.javaScriptEnabled = true // Leaflet map and shading need JavaScript.
                    settings.domStorageEnabled = false
                    settings.allowFileAccess = false
                    settings.allowContentAccess = false
                    settings.javaScriptCanOpenWindowsAutomatically = false
                    settings.setSupportMultipleWindows(false)
                    settings.mixedContentMode = android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW
                    settings.setGeolocationEnabled(false)
                    if (android.os.Build.VERSION.SDK_INT >= 26) settings.safeBrowsingEnabled = true
                    CookieManager.getInstance().setAcceptThirdPartyCookies(this, false)
                    webChromeClient = WebChromeClient()
                    webViewClient = object : WebViewClient() {
                        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                            val u = request.url
                            if (StormMapRules.staysInApp(base, u.scheme, u.host, u.port)) return false
                            if (request.isForMainFrame && u.scheme == "https") runCatching { openExternal(u.toString()) }
                            return true
                        }
                        override fun onPageFinished(view: WebView, url: String) { loading = false }
                        override fun onReceivedError(view: WebView, request: WebResourceRequest, failure: android.webkit.WebResourceError) {
                            if (request.isForMainFrame) { error = failure.description?.toString() ?: "Network error"; loading = false }
                        }
                    }
                    loadUrl(StormMapRules.url(base, place))
                }
            },
            update = { webView = it }
        )
        Text("Experimental model guidance, not a forecast of storms. BOM warnings take precedence.",
            Modifier.padding(horizontal = 16.dp, vertical = 4.dp), color = TextMuted, fontSize = 11.sp)
    }
    DisposableEffect(place.id) { onDispose { webView?.destroy(); webView = null } }
}
