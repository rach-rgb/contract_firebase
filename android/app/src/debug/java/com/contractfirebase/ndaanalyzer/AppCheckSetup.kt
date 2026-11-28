package com.contractfirebase.ndaanalyzer

import com.google.firebase.Firebase
import com.google.firebase.appcheck.appCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory

/**
 * Debug builds: the App Check debug provider.
 *
 * - With `ANDROID_APPCHECK_DEBUG_TOKEN` set at build time (CI test builds), a fixed, pre-registered
 *   token is used, so every device reaches Cloud Gemini without registration.
 * - Without it, the SDK provider creates a per-device token on first run and logs
 *   "Enter this debug secret into the allow list in the Firebase Console ..." to Logcat; register
 *   that token in Firebase console > App Check > Apps > Manage debug tokens.
 *
 * Never commit a token.
 */
object AppCheckSetup {
    fun install() {
        val fixedToken = BuildConfig.APP_CHECK_DEBUG_TOKEN
        val factory = if (fixedToken.isNotBlank()) {
            FixedDebugAppCheckProviderFactory(fixedToken)
        } else {
            DebugAppCheckProviderFactory.getInstance()
        }
        Firebase.appCheck.installAppCheckProviderFactory(factory)
    }
}
