package com.contractfirebase.ndaanalyzer

import com.google.firebase.Firebase
import com.google.firebase.appcheck.appCheck
import com.google.firebase.appcheck.debug.DebugAppCheckProviderFactory

/**
 * Debug builds: the App Check debug provider. On first run it logs
 * "Enter this debug secret into the allow list in the Firebase Console ..." to Logcat; register
 * that token in Firebase console > App Check > Apps > Manage debug tokens. Never commit it.
 */
object AppCheckSetup {
    fun install() {
        Firebase.appCheck.installAppCheckProviderFactory(DebugAppCheckProviderFactory.getInstance())
    }
}
