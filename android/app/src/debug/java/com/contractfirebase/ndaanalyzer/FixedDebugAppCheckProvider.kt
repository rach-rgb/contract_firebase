package com.contractfirebase.ndaanalyzer

import android.content.pm.PackageManager
import com.google.android.gms.tasks.Task
import com.google.android.gms.tasks.Tasks
import com.google.firebase.FirebaseApp
import com.google.firebase.appcheck.AppCheckProvider
import com.google.firebase.appcheck.AppCheckProviderFactory
import com.google.firebase.appcheck.AppCheckToken
import org.json.JSONObject
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors

private const val EXCHANGE_URL =
    "https://firebaseappcheck.googleapis.com/v1/projects/%s/apps/%s:exchangeDebugToken?key=%s"
private const val TIMEOUT_MS = 15_000

/** Result of `exchangeDebugToken`: the App Check token and when it expires. */
data class ExchangedToken(val token: String, val expireTimeMillis: Long)

/** Parses the `{"token": "...", "ttl": "3600s"}` response of `exchangeDebugToken`. */
fun parseExchangeResponse(body: String, nowMillis: Long): ExchangedToken {
    val json = JSONObject(body)
    val ttlSeconds = json.getString("ttl").removeSuffix("s").toDouble()
    return ExchangedToken(json.getString("token"), nowMillis + (ttlSeconds * 1000).toLong())
}

/**
 * Debug App Check provider with a fixed, pre-registered debug token (CI test builds), so that a
 * sideloaded APK reaches Cloud Gemini without registering a per-device token. The token is secret:
 * it is never logged, and failures report only the HTTP status.
 */
class FixedDebugAppCheckProviderFactory(private val debugToken: String) : AppCheckProviderFactory {
    override fun create(firebaseApp: FirebaseApp): AppCheckProvider =
        FixedDebugAppCheckProvider(firebaseApp, debugToken)
}

private class FixedDebugAppCheckProvider(
    private val app: FirebaseApp,
    private val debugToken: String,
) : AppCheckProvider {
    private val executor = Executors.newSingleThreadExecutor()

    override fun getToken(): Task<AppCheckToken> = Tasks.call(executor) {
        val exchanged = exchange()
        object : AppCheckToken() {
            override fun getToken() = exchanged.token
            override fun getExpireTimeMillis() = exchanged.expireTimeMillis
        }
    }

    private fun exchange(): ExchangedToken {
        val options = app.options
        val url = URL(EXCHANGE_URL.format(options.projectId, options.applicationId, options.apiKey))
        val conn = url.openConnection() as HttpURLConnection
        try {
            conn.requestMethod = "POST"
            conn.connectTimeout = TIMEOUT_MS
            conn.readTimeout = TIMEOUT_MS
            conn.doOutput = true
            conn.setRequestProperty("Content-Type", "application/json")
            // An API key restricted to Android apps is checked against these two headers.
            conn.setRequestProperty("X-Android-Package", app.applicationContext.packageName)
            signingCertSha1()?.let { conn.setRequestProperty("X-Android-Cert", it) }
            conn.outputStream.use {
                it.write(JSONObject().put("debugToken", debugToken).toString().toByteArray())
            }
            if (conn.responseCode !in 200..299) {
                throw IOException("exchangeDebugToken failed (HTTP ${conn.responseCode})")
            }
            return parseExchangeResponse(
                conn.inputStream.bufferedReader().use { it.readText() },
                System.currentTimeMillis(),
            )
        } finally {
            conn.disconnect()
        }
    }

    @Suppress("DEPRECATION")
    private fun signingCertSha1(): String? {
        val context = app.applicationContext
        val info = context.packageManager.getPackageInfo(
            context.packageName,
            PackageManager.GET_SIGNING_CERTIFICATES,
        )
        val cert = info.signingInfo?.apkContentsSigners?.firstOrNull() ?: return null
        return MessageDigest.getInstance("SHA-1").digest(cert.toByteArray())
            .joinToString("") { "%02X".format(it) }
    }
}
