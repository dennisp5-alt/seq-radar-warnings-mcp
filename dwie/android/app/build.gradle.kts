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
        versionCode = 1
        versionName = "0.1.0-experimental"
        // Local read-only DWIE preview API (tools/dwie/preview-server.mjs); empty = bundled stored results only.
        buildConfigField("String", "DWIE_API", "\"" + (project.findProperty("dwieApi") ?: "http://10.0.2.2:8790") + "\"")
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
