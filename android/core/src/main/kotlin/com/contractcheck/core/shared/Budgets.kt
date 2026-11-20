package com.contractcheck.core.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

const val ANDROID_PLATFORM = "android"
const val BUDGETS_FILE = "budgets.json"

private val sharedJson = Json { ignoreUnknownKeys = true }

/** Mirror of shared/budgets.json. Values are read, never restated in code. */
@Serializable
data class Budgets(val onDevice: OnDeviceBudget)

@Serializable
data class OnDeviceBudget(
    val commonInputTokens: Int,
    val commonOutputTokens: Int,
    val promptReserveTokens: Int,
    val charsPerToken: Int,
    val platformLimits: Map<String, Int>,
    val languages: List<String>,
) {
    val androidInputLimit: Int
        get() = platformLimits.getValue(ANDROID_PLATFORM)
}

fun decodeBudgets(json: String): Budgets = sharedJson.decodeFromString(json)

