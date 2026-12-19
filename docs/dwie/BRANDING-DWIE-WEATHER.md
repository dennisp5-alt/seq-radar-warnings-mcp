# DWIE naming under the DWIE Weather product name

Branch `dwie/rebrand-dwie-weather`, from `dwie/phase7b` 05c76f6. Not merged.
Pairs with the production candidate `rebrand/dwie-weather-candidate`.

- The experimental app keeps its name, **DWIE Investigate**, and its app id `au.com.seqweather.intelligence.investigate.experimental`.
- The product name in the app's About card, its strings and the local preview header changes from "SEQ Weather Intelligence"
  to "DWIE Weather", with a "formerly" note.
- The About card states that the app is separate from the production DWIE Weather app, and that its investigations do not feed
  production forecasts.
- No scientific file changed. Algorithms, models, thresholds, candidate manifests, frozen methods, report renderers (report15-3
  remains the served version), ledger, approvals, hold-out protections and archives are untouched. Historical reports keep their
  original names.
- The Weather Recon DWIE branch `dwie/rebrand-weather-recon` (report15-4) is preserved unmerged in the archive and is not the basis here.
- The development phase is unchanged (Phase 7B). This branch authorises nothing new.
