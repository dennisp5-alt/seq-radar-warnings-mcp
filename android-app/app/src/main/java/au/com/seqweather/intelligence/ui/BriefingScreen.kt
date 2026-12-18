package au.com.seqweather.intelligence.ui

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import au.com.seqweather.intelligence.data.BriefingStore
import au.com.seqweather.intelligence.data.FeedData
import au.com.seqweather.intelligence.data.WeatherPlace
import kotlinx.coroutines.launch
import android.graphics.Bitmap
import androidx.compose.foundation.Image
import androidx.compose.ui.graphics.asImageBitmap
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * Daily Forecast Briefing and Social Media Publishing (Stage 3D). One request per press of Generate; the
 * preview is then edited, copied, shared or saved on the phone only. Nothing is posted automatically.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun BriefingScreen(place: WeatherPlace, generate: suspend (String) -> FeedData) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val store = remember { BriefingStore(context) }
    var period by remember { mutableStateOf("today") }
    var mode by remember { mutableStateOf("independent") }
    var format by remember { mutableStateOf("short") }
    var emoji by remember { mutableStateOf(false) }
    var hashtags by remember { mutableStateOf(true) }
    var brand by remember { mutableStateOf("seq") }
    var loading by remember { mutableStateOf(false) }
    var error by remember { mutableStateOf<String?>(null) }
    var draft by remember { mutableStateOf<BriefingDraft?>(null) }
    var saved by remember { mutableStateOf(store.all()) }
    val curated = !place.isTown
    fun query() = "period=$period&mode=$mode&format=$format&emoji=${if (emoji) 1 else 0}&hashtags=${if (hashtags) 1 else 0}&brand=$brand"
    fun options() = listOf(period, mode, format, if (emoji) "emoji" else "no emoji", if (hashtags) "hashtags" else "no hashtags", brand).joinToString(" · ")

    LazyColumn(Modifier.fillMaxSize(), contentPadding = PaddingValues(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            SectionHeading("Forecast briefing and sharing", eyebrow = place.label)
            Notice("Text is generated from the forecasts the app already shows. Review and edit it before sharing; nothing is posted automatically. " +
                "Independent mode uses operational model guidance (ECMWF, GFS, ICON, UKMO), not an official forecast. Storm wording describes the environment, not a probability.")
        }
        if (!curated) item { Notice("Briefings are available for the app's five main places. Choose Toowoomba, Brisbane, Mooloolah Valley, Kingaroy or Warwick.", warning = true) }
        item {
            WeatherCard {
                Choice("Period", listOf("today" to "Today", "tomorrow" to "Tomorrow", "next48" to "Next 48 h", "week" to "7 days"), period) { period = it }
                Choice("Forecast", listOf("independent" to "Independent", "bom" to "Include BOM"), mode) { mode = it }
                Choice("Format", listOf("short" to "Short", "detailed" to "Detailed", "bulletin" to "Bulletin", "comparison" to "Independent vs BOM", "technical" to "Technical"), format) { format = it }
                Choice("Branding", listOf("seq" to "Weather Recon Australia", "stormdesk" to "StormDesk", "none" to "None"), brand) { brand = it }
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    FilterChip(selected = emoji, onClick = { emoji = !emoji }, label = { Text("Emojis") })
                    FilterChip(selected = hashtags, onClick = { hashtags = !hashtags }, label = { Text("Hashtags") })
                }
                Spacer(Modifier.height(8.dp))
                Button(enabled = curated && !loading, onClick = {
                    loading = true; error = null
                    scope.launch {
                        val feed = generate(query())
                        val next = feed.payload?.let { BriefingDraft.from(it) }
                        if (next != null) draft = next
                        else error = feed.error ?: "The briefing could not be generated just now."
                        loading = false
                    }
                }) { Text(if (loading) "Generating…" else "Generate") }
                error?.let { Text(it, color = Red, fontSize = 13.sp) }
            }
        }
        draft?.let { d -> item {
            WeatherCard {
                Text("Preview (editable)", fontWeight = FontWeight.SemiBold, color = TextMain)
                OutlinedTextField(value = d.edited, onValueChange = { draft = d.edit(it) }, modifier = Modifier.fillMaxWidth().heightIn(min = 220.dp),
                    textStyle = LocalTextStyle.current.copy(fontSize = 14.sp, color = TextMain))
                Text("${d.edited.length} characters" + if (d.isEdited) " · edited" else "", fontSize = 12.sp, color = TextMuted)
                FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    OutlinedButton(onClick = { copyText(context, d.edited) }) { Text("Copy") }
                    OutlinedButton(onClick = { copyText(context, d.withoutHashtags()) }) { Text("Copy without hashtags") }
                    Button(onClick = {
                        val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, d.edited)
                        context.startActivity(Intent.createChooser(send, "Share forecast"))
                    }) { Text("Share") }
                    OutlinedButton(onClick = { draft = d.reset() }) { Text("Reset") }
                    OutlinedButton(onClick = {
                        store.save(BriefingStore.Copy(System.currentTimeMillis(), place.label, options(), d.edited, d.isEdited)); saved = store.all()
                        Toast.makeText(context, "Saved with today's date and time", Toast.LENGTH_SHORT).show()
                    }) { Text("Save copy") }
                }
                Text("Check the data terms before public or commercial use (Open-Meteo free tier is non-commercial; BOM material is copyright).", fontSize = 12.sp, color = TextMuted)
            }
        } }
        draft?.card?.let { fields -> item { ImageCardSection(fields, draft?.caption.orEmpty()) } }
        if (saved.isNotEmpty()) {
            item { SectionHeading("Saved copies", trailing = "${saved.size}") }
            items(saved, key = { it.savedMs }) { c ->
                WeatherCard {
                    Text(stamp(c.savedMs) + " · " + c.place + if (c.edited) " · edited" else "", fontSize = 12.sp, color = Cyan)
                    Text(c.options, fontSize = 11.sp, color = TextMuted)
                    Text(c.text, fontSize = 13.sp, color = TextMain, maxLines = 8)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TextButton(onClick = { copyText(context, c.text) }) { Text("Copy") }
                        TextButton(onClick = { draft = draft?.edit(c.text) ?: BriefingDraft(c.text, "") }) { Text("Open in preview") }
                        TextButton(onClick = { store.delete(c.savedMs); saved = store.all() }) { Text("Delete") }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Choice(label: String, options: List<Pair<String, String>>, selected: String, onSelect: (String) -> Unit) {
    Text(label, fontSize = 12.sp, color = TextMuted)
    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        options.forEach { (value, text) -> FilterChip(selected = selected == value, onClick = { onSelect(value) }, label = { Text(text) }) }
    }
    Spacer(Modifier.height(6.dp))
}

private fun copyText(context: Context, text: String) {
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    cm.setPrimaryClip(ClipData.newPlainText("Forecast", text))
    Toast.makeText(context, "Copied", Toast.LENGTH_SHORT).show()
}

/**
 * The text being prepared: what the service generated and the person's edits. Every change here is local;
 * only Generate asks the service for text.
 */
internal data class BriefingDraft(val generated: String, val tags: String, val edited: String = generated,
                                   val card: JSONObject? = null, val caption: String = "") {
    val isEdited: Boolean get() = edited != generated
    fun edit(text: String) = copy(edited = text)
    fun reset() = copy(edited = generated)
    fun withoutHashtags() = withoutTags(edited, tags)

    companion object {
        fun from(p: JSONObject): BriefingDraft? {
            val text = p.optString("text").takeIf { it.isNotBlank() } ?: return null
            val arr = p.optJSONArray("hashtags")
            val tags = (0 until (arr?.length() ?: 0)).joinToString(" ") { arr!!.optString(it) }
            val g = p.optJSONObject("graphic")
            // A card is seen without the post text: offer it only when its own safeguards came with it.
            val fields = g?.optJSONObject("fields")?.takeIf { f ->
                f.optString("warning").isNotBlank() && (f.optJSONArray("footer")?.length() ?: 0) > 0 && f.optString("attribution").isNotBlank() }
            return BriefingDraft(text, tags, card = fields, caption = g?.optString("caption").orEmpty())
        }
    }
}

/** Removes the generated hashtag line (and any of those tags elsewhere), keeping the person's own edits. */
internal fun withoutTags(text: String, tags: String): String {
    var t = text
    tags.split(" ").filter { it.startsWith("#") }.forEach { tag -> t = t.replace(Regex("(^|\\s)" + Regex.escape(tag) + "(?=\\s|$)"), "$1") }
    return t.lines().joinToString("\n") { it.trimEnd() }.trimEnd()
}

private fun stamp(ms: Long): String = SimpleDateFormat("EEE d MMM yyyy, h:mm a 'AEST'", Locale("en", "AU"))
    .apply { timeZone = TimeZone.getTimeZone("Australia/Brisbane") }.format(Date(ms))

/** Image for TikTok, Reels, Stories and feeds: drawn on the phone from the generated forecast; no request. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun ImageCardSection(fields: JSONObject, caption: String) {
    val context = LocalContext.current
    var size by remember { mutableStateOf(BriefingCard.Size.PORTRAIT) }
    val bmp: Bitmap = remember(fields, size) { BriefingCard.render(fields, size) }
    WeatherCard {
        Text("Image for TikTok, Reels and Stories", fontWeight = FontWeight.SemiBold, color = TextMain)
        Text("TikTok takes photos and videos, not text, so share this image and paste the caption. The image uses the generated forecast; text edits change the post only.",
            fontSize = 12.sp, color = TextMuted)
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            BriefingCard.Size.entries.forEach { s -> FilterChip(selected = size == s, onClick = { size = s }, label = { Text(s.label) }) }
        }
        Image(bmp.asImageBitmap(), contentDescription = "Forecast image preview", modifier = Modifier.fillMaxWidth(0.7f))
        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Button(onClick = { BriefingCard.share(context, bmp, caption) }) { Text("Share image") }
            OutlinedButton(onClick = {
                Toast.makeText(context, if (BriefingCard.saveToPhotos(context, bmp)) "Saved to Photos (Pictures/Weather Recon)" else "Saving needs Android 10 or later; use Share image", Toast.LENGTH_SHORT).show()
            }) { Text("Save to Photos") }
            OutlinedButton(onClick = { copyText(context, caption) }) { Text("Copy caption") }
        }
    }
}
