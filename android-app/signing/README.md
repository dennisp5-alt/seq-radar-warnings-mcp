# Test signing key

Every build used to be signed with a fresh debug key on GitHub's machines, so Android treated each
new APK as a different app and would not install it over the last one. This fixed key signs all
test builds from v0.1.5 on, so updates install over the top and keep the saved location.

It is for personal test builds only. A Play Store release needs its own key kept out of the repo.
