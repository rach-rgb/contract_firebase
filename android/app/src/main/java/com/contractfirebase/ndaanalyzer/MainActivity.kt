package com.contractfirebase.ndaanalyzer

import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.view.WindowManager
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
        // Contract text is sensitive: hide it from screenshots and the recent-apps preview.
        // Debug builds stay capturable so adb screencap works for device checks.
        val debuggable = applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0
        if (!debuggable) window.setFlags(WindowManager.LayoutParams.FLAG_SECURE, WindowManager.LayoutParams.FLAG_SECURE)
    }
}
