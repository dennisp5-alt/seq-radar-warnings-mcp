# Investigation export: architecture and data flow

```
 Worker (production, unchanged)
   /api/severe  /api/warnings  /api/observations  /api/atmosphere  /api/storm  /api/outlook  /api/glance  /api/bom-forecast …
        │  (the app's normal refreshes only)
        ▼
 ┌──────────────────────── Android app (:app) ────────────────────────┐
 │ WeatherRepository ──► cache (SharedPreferences) ──► WeatherUiState │
 │                                                     (FeedData ×11) │
 │ Header "Investigate" ─► InvestigationScreen                        │
 │        reference time fixed when opened (saved across rotation)    │
 │        InvestigationSnapshot.from(state, versionName, referenceTime)│
 │          • payload JSON text, retrieval time, saved-copy flag       │
 │          • the app's own freshness rules (ForecastRules)            │
 │          • place id/label/region only (no coordinates)              │
 │                         │ immutable InvestigationInput              │
 └─────────────────────────┼──────────────────────────────────────────┘
                           ▼
 ┌──────────── :investigation (pure Kotlin/JVM, no Android) ────────────┐
 │ JsonParser (strict) ─► EvidenceReader (local/regional, alignment,   │
 │   spread, observation timing) ─► Findings (Worker thresholds only)  │
 │   ─► ReportBuilder (inv-1 tree, evidence hash) ─► DocBuilder         │
 │   ─► Renderers: JSON (pretty) · Markdown · plain text               │
 └─────────────────────────┬────────────────────────────────────────────┘
                           ▼
   preview (the exact text) ─► Copy (clipboard) · Share (FileProvider, chooser) · Save (system file picker)
```

**Data flow**
1. The app's existing refreshes fill its cache, exactly as before.
2. Opening Investigation reads the in-memory `WeatherUiState` only. There is no request.
3. The adapter freezes an immutable snapshot with an explicit reference time.
4. The engine parses each payload with its own strict parser and builds the `inv-1` tree for the selected profile. The renderers turn that same tree into the selected format.
5. The preview shows the exact string; Copy, Share and Save write that string.
6. Returning from the share sheet or file picker skips the one resume refresh, so exporting never triggers a weather request.

**Boundaries**
- **The module:** depends on the Kotlin standard library and the JDK only. It has no network, Android, clock, AI or DWIE dependency, and a source scan in the tests enforces this.
- **The Worker:** not modified.
- **DWIE:** not imported. The `research` extension is reserved and empty.
- **Sharing:** always the person's choice. Nothing is uploaded automatically.

**Removed or absent**
- No local-AI code, assets, manifest declarations, build hooks, prompts or replies. Checked on the built APK by `tools/investigation/ai-absence-check.sh`.
- No Air section existed, so nothing was removed (see BASELINE.md).
