package au.com.seqweather.intelligence.ui

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.graphics.*
import android.os.Build
import android.provider.MediaStore
import android.text.Layout
import android.text.StaticLayout
import android.text.TextPaint
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File

/**
 * Forecast image card for TikTok, Reels, Stories and feeds, drawn on the phone from the briefing's graphic
 * fields (no service, no AI). A card is seen without the post text, so it always carries the issue time, the
 * guidance label, the BOM warning line, the "not a warning / not a probability" footer and attribution.
 */
object BriefingCard {
    enum class Size(val label: String, val w: Int, val h: Int) {
        PORTRAIT("TikTok / Stories 9:16", 1080, 1920), FEED("Instagram / Facebook 4:5", 1080, 1350), SQUARE("Square 1:1", 1080, 1080)
    }

    private val INK = Color.rgb(7, 17, 31); private val PANEL = Color.rgb(13, 33, 51); private val RAISED = Color.rgb(20, 43, 64)
    private val EDGE = Color.rgb(41, 67, 88); private val TEXT = Color.rgb(234, 244, 250); private val MUTED = Color.rgb(148, 173, 191)
    private val CYAN = Color.rgb(92, 224, 233); private val TEAL = Color.rgb(78, 227, 182); private val AMBER = Color.rgb(255, 195, 106)

    fun render(fields: JSONObject, size: Size): Bitmap {
        val bmp = Bitmap.createBitmap(size.w, size.h, Bitmap.Config.ARGB_8888)
        val c = Canvas(bmp)
        c.drawPaint(Paint().apply { shader = LinearGradient(0f, 0f, 0f, size.h.toFloat(), INK, PANEL, Shader.TileMode.CLAMP) })
        // Largest text scale at which everything fits; the footer is always drawn at the bottom.
        // Full layout first; if it only fits very small, drop the secondary model-rain lines (compact) instead.
        var compact = false; var scale = 1f
        while (draw(null, fields, size, scale, compact) > size.h) {
            scale -= 0.05f
            if (scale < 0.7f && !compact) { compact = true; scale = 1f }
            if (scale < 0.45f) break
        }
        draw(c, fields, size, scale, compact)
        return bmp
    }

    /** Lays out (and, with a canvas, draws) the card. Returns the height used, footer included. */
    private fun draw(c: Canvas?, f: JSONObject, size: Size, s: Float, compact: Boolean = false): Int {
        val pad = 84f; val width = (size.w - 2 * pad).toInt()
        var y = pad
        fun text(t: String?, px: Float, colour: Int, bold: Boolean = false, spacing: Float = 0f, gapAfter: Float = 18f, x: Float = pad, w: Int = width): Float {
            if (t.isNullOrBlank()) return 0f
            val p = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { textSize = px * s; color = colour; typeface = Typeface.create(Typeface.SANS_SERIF, if (bold) Typeface.BOLD else Typeface.NORMAL); letterSpacing = spacing }
            val l = StaticLayout.Builder.obtain(t, 0, t.length, p, w).setAlignment(Layout.Alignment.ALIGN_NORMAL).setLineSpacing(0f, 1.12f).build()
            c?.let { it.save(); it.translate(x, y); l.draw(it); it.restore() }
            val h = l.height + gapAfter * s; y += h; return h
        }
        f.optString("brand").takeIf { it.isNotBlank() && it != "null" }?.let { text(it.uppercase(), 32f, CYAN, bold = true, spacing = 0.12f, gapAfter = 10f) }
        text(f.optString("place"), 112f, TEXT, bold = true, gapAfter = 8f)
        text("Issued " + f.optString("issued") + " · " + f.optString("mode_label"), 34f, MUTED, gapAfter = 44f)

        val days = f.optJSONArray("days")
        for (i in 0 until (days?.length() ?: 0)) {
            val d = days!!.getJSONObject(i)
            text(d.optString("label"), 40f, CYAN, bold = true, gapAfter = 4f)
            val max = d.opt("max")
            if (max != null && max != JSONObject.NULL) {
                val top = y
                val big = text(Math.round(d.optDouble("max")).toString() + "°", if (compact) 140f else 190f, TEXT, bold = true, gapAfter = 0f, w = (width * 0.45).toInt())
                val min = d.opt("min").takeIf { it != null && it != JSONObject.NULL }?.let { " · min " + Math.round(d.optDouble("min")) + "°" } ?: ""
                y = top + big * 0.38f
                text("max$min\n" + d.optString("temp_source"), 34f, MUTED, x = pad + width * 0.42f, w = (width * 0.58).toInt(), gapAfter = 0f)
                y = top + big + 6f * s
            }
            text(d.optString("conditions"), 46f, TEXT, gapAfter = 12f)
            if (!compact) text(d.optString("rain_text").takeIf { it != "null" }, 34f, MUTED, gapAfter = 22f) else y += 10f * s
            d.optString("storm_text").takeIf { it.isNotBlank() && it != "null" }?.let { st ->
                val level = d.optInt("storm_level", 0)
                val tint = if (level >= 2) AMBER else TEAL
                val top = y; val inner = 30f * s
                // Measure first, then draw the panel behind the text.
                val saved = y; y += inner
                val measure = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 40f * s }
                val est = StaticLayout.Builder.obtain(st, 0, st.length, measure, (width - 2 * inner).toInt()).setLineSpacing(0f, 1.12f).build().height + 44f * s
                val box = RectF(pad, top, pad + width, top + est + 2 * inner)
                c?.drawRoundRect(box, 30f * s, 30f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = RAISED })
                c?.drawRoundRect(box, 30f * s, 30f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = tint; alpha = 30 })
                c?.drawRoundRect(RectF(pad, top, pad + 10f * s, box.bottom), 5f * s, 5f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = tint })
                text("STORM ENVIRONMENT · EXPERIMENTAL", 28f, tint, bold = true, spacing = 0.08f, gapAfter = 8f, x = pad + inner, w = (width - 2 * inner).toInt())
                text(st, 40f, TEXT, gapAfter = 0f, x = pad + inner, w = (width - 2 * inner).toInt())
                y = saved + est + 2 * inner + 26f * s
            }
            y += 18f * s
        }
        val week = f.optJSONArray("week_lines")
        for (i in 0 until (week?.length() ?: 0)) text(week!!.getString(i), 38f, TEXT, gapAfter = 14f)

        // Official warnings line, boxed.
        f.optString("warning").takeIf { it.isNotBlank() }?.let { w ->
            val inner = 28f * s; val top = y
            val m = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 34f * s }
            val h = StaticLayout.Builder.obtain(w, 0, w.length, m, (width - 2 * inner).toInt()).setLineSpacing(0f, 1.12f).build().height + 2 * inner
            c?.drawRoundRect(RectF(pad, top, pad + width, top + h), 26f * s, 26f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = RAISED })
            c?.drawRoundRect(RectF(pad, top, pad + width, top + h), 26f * s, 26f * s, Paint(Paint.ANTI_ALIAS_FLAG).apply { color = EDGE; style = Paint.Style.STROKE; strokeWidth = 2f })
            y += inner; text(w, 34f, TEXT, gapAfter = 0f, x = pad + inner, w = (width - 2 * inner).toInt()); y = top + h + 30f * s
        }
        // Footer pinned to the bottom (measured into the total so the content never overlaps it).
        val footer = buildList { f.optJSONArray("footer")?.let { a -> for (i in 0 until a.length()) add(a.getString(i)) }; add(f.optString("attribution")) }.joinToString("\n")
        val fp = TextPaint(Paint.ANTI_ALIAS_FLAG).apply { textSize = 27f * s; color = MUTED; typeface = Typeface.SANS_SERIF }
        val fl = StaticLayout.Builder.obtain(footer, 0, footer.length, fp, width).setLineSpacing(0f, 1.15f).build()
        val footerTop = size.h - pad - fl.height
        c?.let { it.save(); it.translate(pad, footerTop); fl.draw(it); it.restore() }
        return (y + 24f * s + fl.height + pad).toInt()
    }

    /** Writes the card to the app's cache and returns a content URI another app can read. */
    fun shareUri(context: Context, bmp: Bitmap): android.net.Uri {
        val dir = File(context.cacheDir, "shared").apply { mkdirs() }
        dir.listFiles()?.forEach { it.delete() }
        val file = File(dir, "forecast-${System.currentTimeMillis()}.png")
        file.outputStream().use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) }
        return FileProvider.getUriForFile(context, context.packageName + ".share", file)
    }

    /** Android share sheet with the image (TikTok, Instagram, Facebook and others accept it) and the caption. */
    fun share(context: Context, bmp: Bitmap, caption: String) {
        val uri = shareUri(context, bmp)
        val send = Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, uri).putExtra(Intent.EXTRA_TEXT, caption)
            .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        context.startActivity(Intent.createChooser(send, "Share forecast image"))
    }

    /** Saves to Photos (Pictures/Weather Recon; images saved earlier stay in Pictures/SEQ Weather) so it can be picked inside TikTok. Android 10+ needs no permission. */
    fun saveToPhotos(context: Context, bmp: Bitmap): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) return false
        val values = ContentValues().apply {
            put(MediaStore.Images.Media.DISPLAY_NAME, "SEQ-forecast-${System.currentTimeMillis()}.png")
            put(MediaStore.Images.Media.MIME_TYPE, "image/png")
            put(MediaStore.Images.Media.RELATIVE_PATH, "Pictures/Weather Recon")
        }
        val uri = context.contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values) ?: return false
        return context.contentResolver.openOutputStream(uri)?.use { bmp.compress(Bitmap.CompressFormat.PNG, 100, it) } ?: false
    }
}
