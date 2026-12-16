package au.com.seqweather.investigate

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

// Same palette as the production app (android-app ui/Design.kt), copied so this project shares no code with it.
val Ink = Color(0xFF07111F); val Panel = Color(0xFF0D2133); val Edge = Color(0xFF294358)
val TextMain = Color(0xFFEAF4FA); val TextMuted = Color(0xFF94ADBF); val Cyan = Color(0xFF5CE0E9)
val Amber = Color(0xFFFFC36A); val Lilac = Color(0xFFB9A7FF)

@Composable
fun InvestigateTheme(content: @Composable () -> Unit) {
    // Dark only, like the production app.
    MaterialTheme(colorScheme = darkColorScheme(background = Ink, surface = Panel, primary = Cyan), content = content)
}

@Composable
fun InvCard(content: @Composable ColumnScope.() -> Unit) {
    Surface(color = Panel, shape = RoundedCornerShape(14.dp), border = BorderStroke(1.dp, Edge), modifier = Modifier.fillMaxWidth()) {
        Column(Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp), content = content)
    }
}

@Composable
fun Heading(title: String, eyebrow: String? = null, trailing: String? = null) {
    Column {
        if (eyebrow != null) Text(eyebrow, color = TextMuted, fontSize = 12.sp)
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            Text(title, color = TextMain, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, modifier = Modifier.weight(1f))
            if (trailing != null) Text(trailing, color = Cyan, fontSize = 13.sp)
        }
    }
}

@Composable
fun Notice(text: String, warning: Boolean = false) {
    Surface(color = (if (warning) Lilac else Cyan).copy(alpha = .08f), shape = RoundedCornerShape(10.dp), border = BorderStroke(1.dp, (if (warning) Lilac else Cyan).copy(alpha = .3f))) {
        Text(text, modifier = Modifier.padding(12.dp), color = if (warning) Lilac else TextMuted, fontSize = 12.sp, lineHeight = 18.sp)
    }
}

fun org.json.JSONObject.number(key: String): Double? = if (isNull(key) || !has(key)) null else optDouble(key, Double.NaN).takeIf { it.isFinite() }
fun pretty(value: Double?, decimals: Int = 1): String = if (value == null) "–" else String.format(java.util.Locale.US, "%.${decimals}f", value)
