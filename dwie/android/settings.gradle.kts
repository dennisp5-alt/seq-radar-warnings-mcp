// Phase 6 experimental Investigate app: a separate Android project so the production app (android-app/) stays
// byte-identical. Not distributed; built only by the manual dwie-android-experimental workflow or locally.
pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "DWIEInvestigateExperimental"
include(":app")
