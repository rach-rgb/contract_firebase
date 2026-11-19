package com.contractfirebase.ndaanalyzer

import android.os.Bundle
import com.getcapacitor.BridgeActivity
import com.google.firebase.FirebaseApp

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // App Check must be set before any Firebase call (debug or Play Integrity, by build type).
        // Without android/app/google-services.json Firebase never starts; the plugins then reject.
        if (FirebaseApp.getApps(this).isNotEmpty()) AppCheckSetup.install()
        registerPlugin(OnDeviceModelPlugin::class.java)
        registerPlugin(NativeAppCheckPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}
