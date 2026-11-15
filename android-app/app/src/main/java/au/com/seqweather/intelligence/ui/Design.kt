package au.com.seqweather.intelligence.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.WeatherRepository

val Ink = Color(0xFF07111F)
val Panel = Color(0xFF0D2133)
val Raised = Color(0xFF142B40)
val Edge = Color(0xFF294358)
val TextMain = Color(0xFFEAF4FA)
val TextMuted = Color(0xFF94ADBF)
val Cyan = Color(0xFF5CE0E9)
val Teal = Color(0xFF4EE3B6)
val Amber = Color(0xFFFFC36A)
val Red = Color(0xFFFF7C8A)
val Blue = Color(0xFF7EAFFF)

@Composable
fun WeatherTheme(content: @Composable () -> Unit) {
    val colors = darkColorScheme(
        primary = Cyan, onPrimary = Ink, secondary = Teal, tertiary = Amber,
        background = Ink, onBackground = TextMain, surface = Panel,
        onSurface = TextMain, surfaceVariant = Raised, onSurfaceVariant = TextMuted,
        outline = Edge, error = Red
    )
    MaterialTheme(colorScheme = colors, typography = Typography(), content = content)
}

@Composable
fun SectionHeading(title: String, eyebrow: String? = null, trailing: String? = null) {
    Column(Modifier.fillMaxWidth()) {
        if (eyebrow != null) Text(eyebrow.uppercase(), fontSize = 10.sp, fontWeight = FontWeight.Bold,
            color = Cyan, letterSpacing = 2.sp)
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
            Text(title, fontSize = 21.sp, fontWeight = FontWeight.SemiBold,
                color = TextMain, modifier = Modifier.weight(1f))
            if (trailing != null) Text(trailing, fontSize = 11.sp, color = TextMuted)
        }
    }
}

@Composable
fun WeatherCard(modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Surface(modifier = modifier, shape = RoundedCornerShape(22.dp),
        color = Panel, border = BorderStroke(1.dp, Edge.copy(alpha = .75f))) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp), content = content)
    }
}

@Composable
fun StatusPill(label: String, colour: Color = Cyan) {
    Surface(shape = RoundedCornerShape(50), color = colour.copy(alpha = .10f),
        border = BorderStroke(1.dp, colour.copy(alpha = .28f))) {
        Text(label, modifier = Modifier.padding(horizontal = 11.dp, vertical = 6.dp),
            color = colour, fontSize = 11.sp, fontWeight = FontWeight.Medium,
            maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun FeedIndicator(feed: FeedData) {
    val label: String
    val colour: Color
    when {
        feed.payload == null -> { label = "Unavailable"; colour = Red }
        feed.isCached -> { label = "Saved · ${WeatherRepository.timeAest(feed.receivedMs)}"; colour = Amber }
        feed.status.contains("stale", true) -> { label = "Stale source"; colour = Amber }
        feed.status == "partial" -> { label = "Partial · checked ${WeatherRepository.timeAest(feed.receivedMs)}"; colour = Amber }
        feed.status == "unavailable" -> { label = "Unavailable"; colour = Red }
        else -> { label = "Checked · ${WeatherRepository.timeAest(feed.receivedMs)}"; colour = Teal }
    }
    StatusPill(label, colour)
}

@Composable
fun Metric(label: String, value: String, unit: String = "", modifier: Modifier = Modifier, colour: Color = TextMain) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(5.dp)) {
        Text(label.uppercase(), fontSize = 10.sp, color = TextMuted, letterSpacing = 1.sp,
            maxLines = 3, lineHeight = 13.sp)
        Row(verticalAlignment = Alignment.Bottom) {
            Text(value, fontSize = 27.sp, color = colour, fontWeight = FontWeight.SemiBold)
            if (unit.isNotBlank()) Text(" $unit", color = TextMuted, fontSize = 13.sp,
                modifier = Modifier.padding(bottom = 5.dp))
        }
    }
}

@Composable
fun Notice(text: String, warning: Boolean = false) {
    Surface(color = (if (warning) Amber else Cyan).copy(alpha = .08f),
        shape = RoundedCornerShape(14.dp), border = BorderStroke(1.dp,
            (if (warning) Amber else Cyan).copy(alpha = .22f))) {
        Text(text, modifier = Modifier.padding(13.dp), color = if (warning) Amber else TextMuted,
            fontSize = 12.sp, lineHeight = 18.sp)
    }
}

fun org.json.JSONObject.number(key: String): Double? = optDouble(key, Double.NaN).takeIf { it.isFinite() }
fun org.json.JSONObject.text(key: String, fallback: String = "—"): String =
    optString(key, fallback).takeIf { it.isNotBlank() && it != "null" } ?: fallback
fun prettyNumber(value: Double?, decimals: Int = 0): String = if (value == null) "—"
    else String.format(java.util.Locale.US, "% .${decimals}f", value).trim()
