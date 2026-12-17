package au.com.seqweather.investigate

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            InvestigateTheme {
                Column(Modifier.fillMaxSize().background(Ink).systemBarsPadding()) {
                    Text("Investigate ${BuildConfig.VERSION_NAME} — experimental, not an official forecast · ${BuildConfig.GIT_COMMIT.take(7)}", color = Lilac, fontSize = 13.sp, modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp))
                    InvestigateScreen()
                }
            }
        }
    }
}
