# DWIE Preview: a separate test app beside SEQ Weather

Owner decision, 1 January 2027. Permanent production signing and the clean-install migration are deferred, so the
development candidate is reviewed as a **separate app**. SEQ Weather 0.9.2 stays installed with all its data.

## What it is

| | SEQ Weather (installed) | DWIE Preview |
|---|---|---|
| App id | `au.com.seqweather.intelligence` | `au.com.seqweather.intelligence.preview` |
| Name and icon | SEQ Weather Intelligence, usual icon | **DWIE Preview**, usual logo on amber-and-black test stripes; header reads "DWIE PREVIEW / TEST BUILD" |
| Version | 0.9.2 (28) | 0.9.4-preview (code 3000000 + build number, so each preview is higher than the last) |
| Signing | old test key (compromised) | the **dedicated DWIE Preview test key** (kept as a repository secret, so later previews update in place). Until it exists, a key made on the CI runner for that one build. Never the release key, the compromised key or any production signing secret |
| Data | its own | **entirely separate**: preferences, saved place, cache, notification history, saved briefings and exports, permissions, widgets |
| Backend | production Worker | the **same production Worker**, no new backend or route |
| Background refresh | every 30 minutes by default | **Off by default** (no extra Worker requests); can be switched on in its settings |
| Warning alerts | off unless switched on | **off by default**, so the two apps never both notify. Switch them on in the preview only to test notifications; its notifications and channel are labelled "DWIE Preview" |

The preview cannot enter the release pipeline. `tools/android/release-gate.sh` refuses any package other than
`au.com.seqweather.intelligence`, and any certificate other than the pinned production one (none is pinned yet). The
preview workflow runs the gate on every preview APK and requires the refusal.

## Signing and updates

The preview is signed outside the release pipeline, with no production secret.

- **With the dedicated preview key** (optional, one-time owner step below), every preview build is signed with the
  same test key. A newer preview installs over the older one and keeps its data. The key's public fingerprint is
  pinned in `android-app/signing/preview-cert.sha256`, and the workflow refuses a preview signed with any other key.
- **Without it**, each build is signed with a key made on the runner for that build. A newer preview then needs the
  older one uninstalled first (only the preview's test data is lost).

The emulator test proves both behaviours on every run: a higher build with the same key updates in place and keeps the
preview's data, and a build with a different key is refused.

The private key is never printed, committed or uploaded. This session cannot read repository secrets, so it never sees
the key either.

### One-time dedicated preview key (optional, about 5 minutes in Termux)

```
pkg install -y openssl-tool gh
mkdir -p ~/dwie-preview && cd ~/dwie-preview
openssl req -x509 -newkey rsa:3072 -nodes -keyout key.pem -out cert.pem -days 3650 -subj "/CN=DWIE Preview test key/O=NOT FOR RELEASE"
openssl pkcs12 -export -inkey key.pem -in cert.pem -name dwie-preview -out preview.p12   # choose a password (8+ characters)
gh auth login
base64 -w0 preview.p12 | gh secret set DWIE_PREVIEW_KEYSTORE_B64 -R dennisp5-alt/seq-radar-warnings-mcp
gh secret set DWIE_PREVIEW_KEYSTORE_PASSWORD -R dennisp5-alt/seq-radar-warnings-mcp      # enter the same password
rm key.pem
```

That's all. The next preview run prints the key's public fingerprint, and Claude pins it. It is a test key: if it is
ever lost, make a new one and reinstall the preview once.

## Delivery (owner approval only)

No APK leaves the build machine unless you approve a delivery. It is then attached to that run for 7 days, in one of
two forms:
- **encrypted** with your `age1…` delivery key (`android-app/signing/delivery-recipient.txt`; decrypt in Termux); or
- **plain APK**, if you choose. It contains only the app, but anyone signed in to GitHub can download it while it is
  kept.

## Differences from SEQ Weather 0.9.2 that you will see

- **Warning centre:** each entry shows its state: current, final or cancelled, expired, replaced, test or exercise, or
  status not stated.
- **Widget and status line:** "Warnings unknown" when the warning check failed or is over 90 minutes old. 0.9.2 can
  show "No matched warnings" when every warning feed fails.
- **Investigation screen:** Standard, Deep and Severe exports; Full and Compact; BOM provenance and the five evidence
  layers; Bureau chart links and chart notes.
- **Station context and Brisbane city station** (maintenance releases #53, #57 and #58).

## With the current production Worker

The production Worker has not been redeployed, so these features are absent until a Worker deployment is approved:
- hourly local series and model run evolution (#61, #64);
- nearby stations and the 3-hour pressure tendency;
- cloud layers and MSL pressure extras.

The preview handles their absence explicitly. Exports say the evidence is unavailable; nothing is invented. Everything
else reads the same endpoints as 0.9.2.

## Phone checklist (about 10 minutes)

1. Install DWIE Preview. SEQ Weather stays; both icons are on the home screen, and the preview's icon is striped.
2. Open the preview. The header reads DWIE PREVIEW / TEST BUILD. Choose a place (Toowoomba or Mooloolah Valley). Open
   SEQ Weather: its place and settings are unchanged.
3. Preview **Now** and **Warnings**: current warnings appear, each with its state.
4. Preview **Investigation**: make a Deep export, copy it, and paste it into ChatGPT. It starts with the schema line,
   has a "Bureau of Meteorology sources" section, and says that local hourly series are unavailable (expected until the
   Worker is deployed).
5. Optional notification test: switch on warning alerts in the preview only. Any alert is titled "DWIE Preview: …".
   Switch them off again afterwards.
6. Optional widget: add a DWIE Preview widget. It is listed as "DWIE Preview · small/forecast".
7. Remove the preview when done (Settings → Apps → DWIE Preview → Uninstall). SEQ Weather is untouched.
