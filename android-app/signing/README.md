# Signing: the test key is COMPROMISED

**The test key in this folder (`seq-weather-test.jks`, certificate SHA-256 `934d7fb0…c29f90`) is permanently
compromised.** Its keystore and passwords are public in this repository's history. The file has been removed from the
working tree and no build uses it any more (signing migration, owner-approved 22 Dec 2026), but that does not undo
the exposure, so the certificate stays listed in `compromised-certs.sha256`, and `tools/android/release-gate.sh` refuses
to publish any APK signed with it, on every publication path.

Release signing (from 22 Dec 2026): the owner creates the release key on his phone with
`tools/android/new-release-key.sh` (guide: `docs/signing/NEW-KEY-ON-PHONE.md`). The key lives only in the protected
GitHub environment `android-release` (owner approval for every run; `main` and `release/*` only) and in the owner's
encrypted backup. Only its certificate fingerprint is committed, in `production-cert.sha256`. Debug and staging builds
use each machine's own debug key and are never published. Moving to the new key is a one-time clean install.

Publication rules (enforced by the gate, which fails closed):
- An APK is published only if it is signed with the production certificate pinned in `production-cert.sha256`.
- A certificate on the compromised list is never accepted, even if it is pinned.
- Published APKs must not be debuggable, must use APK Signature Scheme v2 or v3, and must have a version code higher
  than every published release.
- While `production-cert.sha256` is empty, every publication is refused.

Key-compromise policy: if any private signing key, its keystore or its passwords are exposed (repository, chat, log,
build artifact or a lost device), treat that key as compromised. Restoring the same key from backup does not make it
trustworthy again. Create a new key, pin it, add the old certificate to `compromised-certs.sha256`, and publish a notice.

The production key is created and held by the owner, outside this repository. Only its public certificate
fingerprint is committed here.

---

## History: the test signing key (compromised)

Every build used to be signed with a fresh debug key on GitHub's machines, so Android treated each
new APK as a different app and would not install it over the last one. This fixed key signs all
test builds from v0.1.5 on, so updates install over the top and keep the saved location.

It is for personal test builds only. A Play Store release needs its own key kept out of the repo.
