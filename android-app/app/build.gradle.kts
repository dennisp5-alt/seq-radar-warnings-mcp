plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("org.jetbrains.kotlin.plugin.compose")
}
android {
    namespace = "au.com.seqweather.intelligence"
    compileSdk = 36

    defaultConfig {
        applicationId = "au.com.seqweather.intelligence"
        minSdk = 26
        targetSdk = 36
        versionCode = 30
        versionName = "0.9.4"
        // versionCodeOverride exists only for the CI install test, which builds a second, higher version.
        (project.findProperty("versionCodeOverride") as String?)?.toInt()?.let { versionCode = it }
        // The service the app reads. Production unless a staging build overrides it.
        buildConfigField("String", "API_BASE", "\"https://seq-radar-warnings-mcp.dennisp5.workers.dev\"")
        // True only in the DWIE Preview test variant (separate app, never published; see buildTypes.preview).
        buildConfigField("boolean", "PREVIEW", "false")
    }
    // Release signing comes only from the protected release job (GitHub environment "android-release"), which reads
    // the owner's keystore from environment secrets. The keystore and its passwords are never in this repository.
    // Without them a release build is unsigned and tools/android/release-gate.sh refuses it. Debug and staging builds
    // use each machine's own debug key and are never published. The old test key is compromised: see signing/README.md.
    val releaseKeystore: String? = System.getenv("SEQ_RELEASE_KEYSTORE")
    signingConfigs {
        if (!releaseKeystore.isNullOrBlank()) create("release") {
            storeFile = file(releaseKeystore)
            storeType = "pkcs12"
            storePassword = System.getenv("SEQ_RELEASE_STORE_PASSWORD")
            keyAlias = System.getenv("SEQ_RELEASE_KEY_ALIAS")
            keyPassword = System.getenv("SEQ_RELEASE_KEY_PASSWORD")
        }
    }
    buildTypes {
        release {
            isDebuggable = false
            if (!releaseKeystore.isNullOrBlank()) signingConfig = signingConfigs.getByName("release")
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
        }
        debug {
            isDebuggable = true
        }
        // DWIE Preview: the release build of the development candidate as a separate app (own id, name, icon, data),
        // installable beside SEQ Weather without touching it. Reads the same production Worker. Never published:
        // tools/android/release-gate.sh refuses any package but au.com.seqweather.intelligence and any certificate
        // but the pinned production one.
        create("preview") {
            initWith(getByName("release"))
            applicationIdSuffix = ".preview"
            versionNameSuffix = "-preview"
            matchingFallbacks += listOf("release")
            // Always unsigned here. .github/workflows/android-preview.yml signs it with a temporary key generated on the
            // runner for that one build (never the release key, never the compromised test key, never stored).
            signingConfig = null
            buildConfigField("boolean", "PREVIEW", "true")
        }
        // Test-only build pointed at a temporary local staging Worker (CI emulator). Separate app id.
        create("staging") {
            initWith(getByName("debug"))
            applicationIdSuffix = ".staging"
            versionNameSuffix = "-staging"
            matchingFallbacks += listOf("debug")
            buildConfigField("String", "API_BASE", "\"" + (project.findProperty("stagingApi") ?: "http://10.0.2.2:8787") + "\"")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    buildFeatures { compose = true; buildConfig = true }
    packaging { resources { excludes += "/META-INF/{AL2.0,LGPL2.1}" } }
    testOptions {
        unitTests {
            isIncludeAndroidResources = true
            all { it.maxHeapSize = "3g" }
        }
    }
}
dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2026.02.00")
    implementation(composeBom)
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.foundation:foundation")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.core:core-ktx:1.13.1") // FileProvider for sharing forecast images
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.10.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.2")
    implementation("androidx.work:work-runtime-ktx:2.10.1")
    // Investigation Export Engine (this repository's own pure Kotlin/JVM module; no third-party runtime dependency).
    implementation(project(":investigation"))
    debugImplementation("androidx.compose.ui:ui-tooling")
    testImplementation("junit:junit:4.13.2")
    // Rendered-screen tests only (Robolectric draws the Compose UI to PNG); nothing ships in the app.
    testImplementation(composeBom)
    testImplementation("androidx.compose.ui:ui-test-junit4")
    testImplementation("org.robolectric:robolectric:4.14.1")
    debugImplementation("androidx.compose.ui:ui-test-manifest")
}
tasks.withType<Test>().configureEach {
    testLogging {
        events("started", "passed", "failed")
        exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL
        showCauses = true
        showStackTraces = true
    }
}
