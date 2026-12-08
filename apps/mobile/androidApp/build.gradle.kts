import org.jetbrains.kotlin.gradle.dsl.JvmTarget
import java.net.URI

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

val nexusApiBaseUrl = providers.gradleProperty("NEXUS_API_BASE_URL").orElse(providers.environmentVariable("NEXUS_API_BASE_URL")).getOrElse("")
val nexusSupportEmail = providers.gradleProperty("NEXUS_SUPPORT_EMAIL").orElse(providers.environmentVariable("NEXUS_SUPPORT_EMAIL")).getOrElse("")
val validateReleaseEnvironment = tasks.register("validateReleaseEnvironment") {
    doLast {
        val uri = runCatching { URI(nexusApiBaseUrl) }.getOrNull()
        require(uri != null && uri.scheme == "https" && !uri.host.isNullOrBlank() && uri.host !in setOf("localhost", "127.0.0.1", "10.0.2.2", "[::1]") && !uri.host.endsWith(".localhost") && uri.rawUserInfo == null && uri.rawQuery == null && uri.rawFragment == null && uri.path in listOf("", "/")) { "Set NEXUS_API_BASE_URL to a remote HTTPS origin for release." }
        require(nexusSupportEmail.contains('@') && !nexusSupportEmail.endsWith(".test") && !nexusSupportEmail.endsWith(".example") && !nexusSupportEmail.endsWith("@example.com")) { "Set NEXUS_SUPPORT_EMAIL to the production inbox." }
    }
}
tasks.configureEach { if (name == "preReleaseBuild") dependsOn(validateReleaseEnvironment) }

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
            resValue("string", "nexus_api_base_url", nexusApiBaseUrl.ifBlank { "http://localhost:3001" })
            resValue("string", "nexus_support_email", nexusSupportEmail.ifBlank { "support@exp.test" })
        }
        release {
            resValue("string", "nexus_api_base_url", nexusApiBaseUrl)
            resValue("string", "nexus_support_email", nexusSupportEmail)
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
        resValues = true
    }
}
