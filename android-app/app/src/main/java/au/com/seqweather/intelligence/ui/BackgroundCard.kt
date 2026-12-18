package au.com.seqweather.intelligence.ui

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.background.BackgroundSettings
import au.com.seqweather.intelligence.background.RefreshInterval
import au.com.seqweather.intelligence.background.WarningAlerts
import au.com.seqweather.intelligence.background.Widgets

@Composable
fun BackgroundCard(openAppSettings: () -> Unit) {
    val context = LocalContext.current
    var interval by remember { mutableStateOf(BackgroundSettings.interval(context)) }
    var wifiOnly by remember { mutableStateOf(BackgroundSettings.wifiOnly(context)) }
    var alerts by remember { mutableStateOf(BackgroundSettings.warningAlerts(context) && WarningAlerts.allowed(context)) }
    val askPermission = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        alerts = granted
        BackgroundSettings.setWarningAlerts(context, granted)
    }
    WeatherCard {
        Text("UPDATE IN THE BACKGROUND", color = Cyan, fontWeight = FontWeight.Bold, fontSize = 11.sp, letterSpacing = 1.5.sp)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            RefreshInterval.entries.forEach { option ->
                FilterChip(selected = interval == option, onClick = {
                    interval = option
                    BackgroundSettings.setInterval(context, option)
                }, label = { Text(option.label) },
                    colors = FilterChipDefaults.filterChipColors(selectedContainerColor = Cyan, selectedLabelColor = Ink,
                        labelColor = TextMain))
            }
        }
        Text(if (interval == RefreshInterval.OFF) "Widgets update only when you open the app."
            else "Android groups background work to save battery, so updates can arrive a few minutes late, and later overnight.",
            fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
        SettingSwitch("Wi-Fi only", "Skip background updates on mobile data.", wifiOnly, enabled = interval != RefreshInterval.OFF) {
            wifiOnly = it
            BackgroundSettings.setWifiOnly(context, it)
        }
        SettingSwitch("Alert me to new area warnings",
            "A notification when a new BOM warning matches your area, checked at each update. Not a replacement for official alerts: severe storms can arrive between checks.",
            alerts, enabled = interval != RefreshInterval.OFF) { on ->
            if (on && Build.VERSION.SDK_INT >= 33 && !WarningAlerts.allowed(context)) askPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
            else { alerts = on; BackgroundSettings.setWarningAlerts(context, on) }
        }
        HorizontalDivider(color = Edge)
        Text("On Samsung phones, set this app's battery use to Unrestricted, or the phone may stop background updates.",
            fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
        OutlinedButton(onClick = openAppSettings) { Text("Open app battery settings", color = Cyan) }
        Text("Widgets: touch and hold your home screen, choose Widgets, then Weather Recon. Small shows temperature, rain and warnings; forecast adds BOM's outlook.",
            fontSize = 12.sp, color = TextMuted, lineHeight = 17.sp)
        TextButton(onClick = { Widgets.updateAll(context) }) { Text("Refresh widgets now", color = Amber) }
    }
}

@Composable
private fun SettingSwitch(title: String, detail: String, checked: Boolean, enabled: Boolean, onChange: (Boolean) -> Unit) {
    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f)) {
            Text(title, fontSize = 14.sp, color = if (enabled) TextMain else TextMuted, fontWeight = FontWeight.SemiBold)
            Text(detail, fontSize = 11.sp, color = TextMuted, lineHeight = 15.sp)
        }
        Spacer(Modifier.width(10.dp))
        Switch(checked = checked, onCheckedChange = onChange, enabled = enabled,
            colors = SwitchDefaults.colors(checkedTrackColor = Cyan, checkedThumbColor = Ink))
    }
}
