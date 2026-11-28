package com.contractfirebase.ndaanalyzer

import android.content.pm.ApplicationInfo
import android.os.Bundle
import android.view.WindowManager
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import com.getcapacitor.BridgeActivity
import com.google.firebase.FirebaseApp

class MainActivity : BridgeActivity() {
    private var lastBackAt = 0L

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

        // Prevent accidental single-swipe back from wiping in-memory contract text and analysis.
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                val webView = bridge?.webView
                if (webView != null && webView.canGoBack()) {
                    webView.goBack()
                    return
                }
                val now = System.currentTimeMillis()
                if (now - lastBackAt < BACK_EXIT_WINDOW_MS) {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                } else {
                    lastBackAt = now
                    Toast.makeText(this@MainActivity, R.string.press_back_again_to_exit, Toast.LENGTH_SHORT).show()
                }
            }
        })
    }

    private companion object {
        const val BACK_EXIT_WINDOW_MS = 2000L
    }
}
