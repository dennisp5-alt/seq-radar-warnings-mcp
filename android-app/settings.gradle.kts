pluginManagement {
    repositories { google(); mavenCentral(); gradlePluginPortal() }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories { google(); mavenCentral() }
}
rootProject.name = "SEQWeatherIntelligence"
include(":app")
// Standalone, pure Kotlin/JVM Investigation Export Engine (no Android, network or AI dependency).
include(":investigation")
