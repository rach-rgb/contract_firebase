package com.contractfirebase.ndaanalyzer

import android.util.Log
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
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
        if (FirebaseApp.getApps(context).isEmpty()) {
            Log.w(TAG, "FirebaseApp is not initialized")
            call.reject("Firebase is not initialized", "firebase-not-initialized")
            return
        }
        try {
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
        } catch (t: Throwable) {
            Log.w(TAG, "App Check call threw ${t.javaClass.simpleName}")
            call.reject(
                t.message ?: "App Check token failed",
                "app-check-failed",
                t as? Exception ?: Exception(t),
            )
        }
    }

    private companion object {
        const val TAG = "NativeAppCheck"
    }
}
