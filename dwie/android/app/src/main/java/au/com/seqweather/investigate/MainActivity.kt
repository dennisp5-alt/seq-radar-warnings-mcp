package au.com.seqweather.investigate

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.ui.Modifier

/**
 * DWIE Investigate — Weather Recon Australia, powered by DWIE (Deep Weather Investigation Engine); formerly SEQ Weather Intelligence (experimental, not an official forecast).
 * The manifest starts this activity with the splash (launch) theme; the app theme is applied before drawing.
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        setTheme(R.style.Theme_DwieInvestigate)
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            InvestigateTheme {
                Column(Modifier.fillMaxSize().background(Ink).systemBarsPadding()) { InvestigateScreen() }
            }
        }
    }
}
