// Investigation Export Engine: a standalone, pure Kotlin/JVM module.
// No Android runtime, no network access, no AI dependency and no third-party runtime dependency (Kotlin stdlib only).
// The app supplies an immutable snapshot of its cached evidence; this module never retrieves data itself.
plugins {
    id("org.jetbrains.kotlin.jvm")
}

java {
    sourceCompatibility = JavaVersion.VERSION_17
    targetCompatibility = JavaVersion.VERSION_17
}

kotlin {
    compilerOptions { jvmTarget.set(org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17) }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
}

tasks.test {
    useJUnit()
    // Golden files: run with -Pinvestigation.updateGolden=true to accept an intended content change, then review the diff.
    systemProperty("investigation.updateGolden", (project.findProperty("investigation.updateGolden") as String?) ?: "false")
    testLogging { events("passed", "skipped", "failed"); showStandardStreams = true; exceptionFormat = org.gradle.api.tasks.testing.logging.TestExceptionFormat.FULL }
}
