package com.contractcheck.core.shared

import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

private val jsonParser = Json { ignoreUnknownKeys = true }

@Serializable
data class MaskingRules(
    val entityTypes: List<String>,
    val placeholderFormat: String,
    val regexRules: List<RegexRule>
)

@Serializable
data class RegexRule(
    val type: String,
    val name: String,
    val pattern: String,
    val flags: String = "g"
)

fun decodeMaskingRules(json: String): MaskingRules = jsonParser.decodeFromString(json)

