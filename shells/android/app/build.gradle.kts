plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Version name: "<web version>+shell.<shell version>", e.g. 0.17.52+shell.0.1.0. The web version is written by tools/android-assets.mjs
// (web-version.txt); the shell version is shells/android/SHELL_VERSION and changes only when the Kotlin code does.
val webVersion = file("web-version.txt").readText().trim()
val shellVersion = file("../SHELL_VERSION").readText().trim()
// Android wants an integer that always rises: web major * 1e9 + web minor * 1e6 + web patch * 1e3 + shell minor * 100 + shell patch.
val web = webVersion.split(".").map { it.toInt() }
val shell = shellVersion.split(".").map { it.toInt() }

android {
    namespace = "org.serita.shell"
    compileSdk = 34
    defaultConfig {
        applicationId = "org.serita.shell"
        minSdk = 26
        targetSdk = 34
        versionCode = web[0] * 1_000_000_000 + web[1] * 1_000_000 + web[2] * 1_000 + shell[1] * 100 + shell[2]
        versionName = "$webVersion+shell.$shellVersion"
    }
    // One signing key for every build, so a new APK installs over the old one and keeps its data. It comes from the environment
    // (the GitHub workflow sets it from repository secrets); a build without it stops rather than using another key.
    signingConfigs {
        create("release") {
            val path = System.getenv("SERITA_KEYSTORE") ?: throw GradleException("SERITA_KEYSTORE is not set: the build needs the signing key (see shells/android/README.md)")
            storeFile = file(path)
            storePassword = (System.getenv("SERITA_KEYSTORE_PASSWORD") ?: throw GradleException("SERITA_KEYSTORE_PASSWORD is not set")).trim() // a pasted secret often ends in a newline
            keyAlias = "serita"
            keyPassword = storePassword
        }
    }
    buildFeatures { buildConfig = true }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.getByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}
// No dependencies: the shell uses the platform's own classes only.
