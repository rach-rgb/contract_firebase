package com.contractfirebase.ndaanalyzer

import android.util.Log
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.google.firebase.Firebase
import com.google.firebase.ai.DownloadStatus
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.OnDeviceExtension
import com.google.firebase.ai.OnDeviceModelStatus
import com.google.firebase.ai.ai
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.generationConfig
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.concurrent.ConcurrentHashMap

/**
 * The on-device model for the web code in the WebView (src/infra/onDevice/native.ts).
 *
 * Every model is ONLY_ON_DEVICE: the SDK throws instead of falling back to the cloud, so contract
 * text passed to [generate] never leaves the phone. Prompts and JSON schemas come from the web code
 * (shared/), so this file holds no prompt or rule of its own. Prompt text is never logged.
 */
@OptIn(PublicPreviewAPI::class)
@CapacitorPlugin(name = "OnDeviceModel")
class OnDeviceModelPlugin : Plugin() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val models = ConcurrentHashMap<String, GenerativeModel>()

    @PluginMethod
    fun status(call: PluginCall) = launch(call) {
        call.resolve(JSObject().put("status", statusName(extension(call).checkStatus())))
    }

    /** Downloads the model (AICore keeps one copy per phone), then warms it up for the first call. */
    @PluginMethod
    fun download(call: PluginCall) = launch(call) {
        val ext = extension(call)
        var bytesToDownload = 0L
        ext.download().collect { event ->
            when (event) {
                is DownloadStatus.DownloadStarted -> {
                    bytesToDownload = event.bytesToDownload
                    progress(0.0)
                }
                is DownloadStatus.DownloadInProgress -> if (bytesToDownload > 0) {
                    progress(event.totalBytesDownloaded.toDouble() / bytesToDownload)
                }
                is DownloadStatus.DownloadCompleted -> progress(1.0)
                is DownloadStatus.DownloadFailed -> throw event.exception
                else -> Unit
            }
        }
        ext.warmUp()
        call.resolve()
    }

    @PluginMethod
    fun generate(call: PluginCall) = launch(call) {
        val prompt = call.getString("prompt") ?: return@launch call.reject("prompt is required")
        val model = modelFor(modelName(call), call.getString("responseSchema"))
        val response = withBusyRetry { model.generateContent(prompt) }
        if (response.inferenceSource != InferenceSource.ON_DEVICE) {
            return@launch call.reject("Response did not come from the on-device model", "not-on-device")
        }
        call.resolve(JSObject().put("text", response.text ?: ""))
    }

    override fun handleOnDestroy() {
        scope.cancel()
        super.handleOnDestroy()
    }

    /** `modelName` is required by the SDK even in ONLY_ON_DEVICE mode; that cloud model is never called. */
    private fun modelName(call: PluginCall): String =
        call.getString("modelName") ?: throw IllegalArgumentException("modelName is required")

    private fun extension(call: PluginCall): OnDeviceExtension =
        modelFor(modelName(call), null).onDeviceExtension
            ?: throw IllegalStateException("On-device extension is missing")

    private fun modelFor(modelName: String, schema: String?): GenerativeModel =
        models.getOrPut("$modelName|${schema.orEmpty()}") {
            Firebase.ai(backend = GenerativeBackend.googleAI()).generativeModel(
                modelName = modelName,
                generationConfig = schema?.let {
                    generationConfig {
                        responseMimeType = JSON_MIME
                        responseJsonSchema = JsonSchemaConverter.convert(it)
                    }
                },
                onDeviceConfig = OnDeviceConfig(mode = InferenceMode.ONLY_ON_DEVICE),
            )
        }

    /** AICore answers BUSY when this app's per-app quota is momentarily used up: back off and retry. */
    private suspend fun <T> withBusyRetry(block: suspend () -> T): T {
        var wait = BUSY_FIRST_WAIT_MS
        repeat(BUSY_RETRIES) {
            try {
                return block()
            } catch (e: Exception) {
                if (!isBusy(e)) throw e
                Log.i(TAG, "On-device model busy, retrying in ${wait}ms")
                delay(wait)
                wait *= 2
            }
        }
        return block()
    }

    private fun isBusy(e: Throwable): Boolean =
        generateSequence(e) { it.cause }.any { it.message?.contains("BUSY") == true }

    /** The names src/infra/onDevice/native.ts expects (NATIVE_STATUSES). */
    private fun statusName(s: OnDeviceModelStatus): String = when (s) {
        OnDeviceModelStatus.AVAILABLE -> "AVAILABLE"
        OnDeviceModelStatus.DOWNLOADING -> "DOWNLOADING"
        OnDeviceModelStatus.DOWNLOADABLE -> "DOWNLOADABLE"
        else -> "UNAVAILABLE"
    }

    private fun progress(value: Double) =
        notifyListeners("downloadProgress", JSObject().put("progress", value.coerceIn(0.0, 1.0)))

    private fun launch(call: PluginCall, block: suspend () -> Unit) {
        scope.launch {
            try {
                block()
            } catch (e: CancellationException) {
                throw e
            } catch (t: Throwable) {
                Log.w(TAG, "${call.methodName} failed: ${t.javaClass.simpleName}")
                call.reject(
                    t.message ?: t.javaClass.simpleName,
                    t.javaClass.simpleName,
                    t as? Exception ?: Exception(t),
                )
            }
        }
    }

    private companion object {
        const val TAG = "OnDeviceModel"
        const val JSON_MIME = "application/json"
        const val BUSY_RETRIES = 3
        const val BUSY_FIRST_WAIT_MS = 500L
    }
}
