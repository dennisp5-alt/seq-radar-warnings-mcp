plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}
android {
    // Separate application id: installs beside the production app, never over it.
    namespace = "au.com.seqweather.investigate"
    compileSdk = 36
    defaultConfig {
        applicationId = "au.com.seqweather.intelligence.investigate.experimental"
        minSdk = 26
        targetSdk = 36
        versionCode = 5
        versionName = "0.4.0-experimental"
        // Data comes from the bundled stored records or the local preview server (see Data.kt); GIT_COMMIT is set by CI.
        buildConfigField("String", "GIT_COMMIT", "\"" + (System.getenv("GITHUB_SHA") ?: "local") + "\"")
        buildConfigField("boolean", "DWIE_EXPERIMENTAL", "true")
    }
    buildTypes { debug { isDebuggable = true } }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true; buildConfig = true }
}
dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2026.02.00")
    implementation(composeBom)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
