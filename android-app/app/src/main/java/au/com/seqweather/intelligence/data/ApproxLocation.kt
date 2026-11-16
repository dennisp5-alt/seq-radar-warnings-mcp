package au.com.seqweather.intelligence.data

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.os.CancellationSignal
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withTimeoutOrNull
import kotlin.coroutines.resume
import kotlin.math.roundToLong

/**
 * Approximate device location for choosing a place (Phase 9). Uses only ACCESS_COARSE_LOCATION, once, while
 * the app is open; never in the background. The result is rounded to 0.1° (about 10 km) here, before it
 * leaves this class, and is not stored: only the resulting place is saved.
 */
object ApproxLocation {
    fun round(x: Double): Double = (x * 10).roundToLong() / 10.0

    fun hasPermission(c: Context): Boolean =
        c.checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED

    /** Rounded (lat, lon), or null if location is off, not permitted or not found within 20 s. */
    suspend fun current(c: Context): Pair<Double, Double>? {
        if (!hasPermission(c)) return null
        val lm = c.getSystemService(LocationManager::class.java) ?: return null
        val providers = buildList {
            if (Build.VERSION.SDK_INT >= 31) add(LocationManager.FUSED_PROVIDER)
            add(LocationManager.NETWORK_PROVIDER)
            add(LocationManager.PASSIVE_PROVIDER)
        }.filter { runCatching { lm.isProviderEnabled(it) }.getOrDefault(false) }
        val fresh = providers.firstOrNull()?.let { p -> withTimeoutOrNull(20_000) { single(c, lm, p) } }
        val loc = fresh ?: providers.mapNotNull { last(lm, it) }.maxByOrNull { it.time }
        return loc?.let { round(it.latitude) to round(it.longitude) }
    }

    @SuppressLint("MissingPermission")
    private fun last(lm: LocationManager, provider: String): Location? =
        runCatching { lm.getLastKnownLocation(provider) }.getOrNull()

    @SuppressLint("MissingPermission")
    @Suppress("DEPRECATION")
    private suspend fun single(c: Context, lm: LocationManager, provider: String): Location? =
        suspendCancellableCoroutine { cont ->
            try {
                if (Build.VERSION.SDK_INT >= 30) {
                    val cancel = CancellationSignal()
                    cont.invokeOnCancellation { cancel.cancel() }
                    lm.getCurrentLocation(provider, cancel, c.mainExecutor) { cont.resume(it) }
                } else {
                    val listener = object : android.location.LocationListener {
                        override fun onLocationChanged(location: Location) { if (cont.isActive) cont.resume(location) }
                        override fun onProviderDisabled(p: String) { if (cont.isActive) cont.resume(null) }
                        override fun onProviderEnabled(p: String) {}
                        override fun onStatusChanged(p: String?, s: Int, e: android.os.Bundle?) {}
                    }
                    cont.invokeOnCancellation { lm.removeUpdates(listener) }
                    lm.requestSingleUpdate(provider, listener, c.mainLooper)
                }
            } catch (_: Exception) { if (cont.isActive) cont.resume(null) }
        }
}
