package com.contractfirebase.ndaanalyzer

import android.util.Log
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.firebase.Firebase
import com.google.firebase.appcheck.appCheck

/**
 * Hands a limited-use App Check token to the Firebase JS SDK in the WebView
 * (`CustomProvider` in src/infra/firebase.ts). reCAPTCHA can't attest a WebView, so the cloud
 * calls of the web code carry this native token instead.
 */
@CapacitorPlugin(name = "NativeAppCheck")
class NativeAppCheckPlugin : Plugin() {
    @PluginMethod
    fun getLimitedUseToken(call: PluginCall) {
        Firebase.appCheck.limitedUseAppCheckToken
            .addOnSuccessListener { result ->
                call.resolve(
                    JSObject()
                        .put("token", result.token)
                        .put("expireTimeMillis", result.expireTimeMillis),
                )
            }
            .addOnFailureListener { e ->
                Log.w(TAG, "App Check token failed", e)
                call.reject(e.message ?: "App Check token failed", "app-check-failed", e)
            }
    }

    private companion object {
        const val TAG = "NativeAppCheck"
    }
}
