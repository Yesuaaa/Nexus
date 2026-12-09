import java.net.URI
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    alias(libs.plugins.androidApplication)
    alias(libs.plugins.composeCompiler)
}

kotlin {
    compilerOptions {
        jvmTarget = JvmTarget.JVM_11
    }
}
dependencies {
    implementation(project(":shared"))

    implementation(libs.androidx.activity.compose)

    implementation(libs.compose.uiToolingPreview)
    debugImplementation(libs.compose.uiTooling)
}

val configuredApiOrigin = providers.gradleProperty("NEXUS_API_BASE_URL")
    .orElse(providers.environmentVariable("NEXUS_API_BASE_URL"))
val configuredSupportEmail = providers.gradleProperty("NEXUS_SUPPORT_EMAIL")
    .orElse(providers.environmentVariable("NEXUS_SUPPORT_EMAIL"))

abstract class ValidateSupportEmail : DefaultTask() {
    @get:Input
    abstract val email: Property<String>

    @TaskAction
    fun validate() {
        val value = email.get().trim()
        val valid = Regex("^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$").matches(value)
        val domain = value.substringAfter('@', "").lowercase()
        val forbidden = domain.endsWith(".test") || domain.endsWith(".localhost") ||
            domain.endsWith(".local") || domain.endsWith(".invalid") ||
            domain == "example.com" || domain == "example.org"
        require(valid && !forbidden) {
            "NEXUS_SUPPORT_EMAIL must be a real support email address for Release"
        }
    }
}

abstract class ValidateApiOrigin : DefaultTask() {
    @get:Input
    abstract val origin: Property<String>

    @TaskAction
    fun validate() {
        val value = origin.get()
    val uri = runCatching { URI(value) }.getOrNull()
    val host = uri?.host?.lowercase()?.trimEnd('.') ?: ""
    val parts = host.split('.').mapNotNull { it.toIntOrNull() }
    val numeric = host.all { it.isDigit() || it == '.' } || host.startsWith("0x")
    val local = !host.contains('.') || host.endsWith(".localhost") || host.endsWith(".local") ||
        host.endsWith(".internal") || host.contains(':') ||
        (numeric && (parts.size != 4 || parts.any { it !in 0..255 } || parts.joinToString(".") != host ||
            parts[0] in listOf(0, 10, 127) || parts[0] >= 224 ||
            (parts[0] == 169 && parts[1] == 254) ||
            (parts[0] == 172 && parts[1] in 16..31) ||
            (parts[0] == 192 && parts[1] == 168)))
    require(uri != null && uri.scheme == "https" && !local && uri.rawUserInfo == null &&
        uri.rawPath in listOf("", "/") && uri.rawQuery == null && uri.rawFragment == null &&
        (uri.port == -1 || uri.port in 1..65535) &&
        Regex("^https://[A-Za-z0-9.-]+(?::[0-9]{1,5})?/?$").matches(value)) {
        "NEXUS_API_BASE_URL must be an explicit remote HTTPS origin for Release"
    }
    }
}

val releaseApiOrigin = configuredApiOrigin.orElse("")
val releaseSupportEmail = configuredSupportEmail.orElse("")
val validateReleaseApiOrigin = tasks.register<ValidateApiOrigin>("validateReleaseApiOrigin") {
    origin.set(releaseApiOrigin)
}
val validateReleaseSupportEmail = tasks.register<ValidateSupportEmail>("validateReleaseSupportEmail") {
    email.set(releaseSupportEmail)
}
tasks.configureEach {
    if (name == "preReleaseBuild") {
        dependsOn(validateReleaseApiOrigin)
        dependsOn(validateReleaseSupportEmail)
    }
}

android {
    namespace = "com.nexus.app"
    compileSdk = libs.versions.android.compileSdk.get().toInt()

    defaultConfig {
        applicationId = "com.nexus.app"
        minSdk = libs.versions.android.minSdk.get().toInt()
        targetSdk = libs.versions.android.targetSdk.get().toInt()
        versionCode = 1
        versionName = "1.0"
    }
    packaging {
        resources {
            excludes += "/META-INF/{AL2.0,LGPL2.1}"
        }
    }
    buildTypes {
        debug {
            manifestPlaceholders["nexusApiOrigin"] = configuredApiOrigin.orElse("http://localhost:3001").get()
            manifestPlaceholders["nexusSupportEmail"] = configuredSupportEmail.orElse("support@converyn.test").get()
        }
        release {
            manifestPlaceholders["nexusApiOrigin"] = releaseApiOrigin.get()
            manifestPlaceholders["nexusSupportEmail"] = releaseSupportEmail.get()
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
    buildFeatures {
        compose = true
    }
}