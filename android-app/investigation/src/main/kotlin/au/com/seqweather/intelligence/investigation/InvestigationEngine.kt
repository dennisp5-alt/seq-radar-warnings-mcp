package au.com.seqweather.intelligence.investigation

import java.time.Instant

/**
 * Public entry point. Pure function of (snapshot, profile, format, export time): no clock, no network, no Android.
 * The export time is the only part of the output that may differ between two runs on the same snapshot, and it is
 * labelled as such and left out of the evidence hash.
 */
object InvestigationEngine {
    fun report(input: InvestigationInput, profile: Profile, exportTime: Instant?): Json.Obj =
        ReportBuilder.build(input, profile, exportTime?.toString())

    fun render(report: Json.Obj, format: Format): String = when (format) {
        Format.JSON -> JsonWriter.pretty(report)
        Format.MARKDOWN -> Renderers.markdown(DocBuilder.blocks(report))
        Format.TEXT -> Renderers.text(DocBuilder.blocks(report))
    }

    fun export(input: InvestigationInput, profile: Profile, format: Format, exportTime: Instant?): InvestigationExport =
        exportFrom(input, report(input, profile, exportTime), profile, format)

    /** Renders an already built report, so a caller can show the report's own status beside the exact exported text. */
    fun exportFrom(input: InvestigationInput, report: Json.Obj, profile: Profile, format: Format): InvestigationExport {
        val hash = report.obj("evidence_hash")?.str("value") ?: ReportBuilder.evidenceHash(input)
        val stamp = input.referenceTime.toString().replace(":", "").replace("-", "").take(13) // e.g. 20261227T0401
        val name = "seq-weather-investigation-${input.place.id.filter { it.isLetterOrDigit() || it == '-' }.take(40)}-${profile.id}-$stamp.${format.extension}"
        return InvestigationExport(profile, format, render(report, format), hash, name, report.obj("completeness")?.bool("complete") == true)
    }
}
