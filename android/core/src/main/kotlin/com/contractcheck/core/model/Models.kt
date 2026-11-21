package com.contractcheck.core.model

import kotlinx.serialization.Serializable

@Serializable
enum class ScrSeverity {
    NONE,
    LOW,
    MEDIUM,
    HIGH
}

@Serializable
enum class Confidence {
    HIGH,
    LOW,
    UNKNOWN
}

data class Clause(
    val clauseId: String,
    val heading: String,
    val text: String,
    val injectionFlag: Boolean = false
)

data class ScrClause(
    val clauseId: String,
    val heading: String,
    val clauseType: String,
    val issueCode: String,
    val severity: ScrSeverity,
    val confidence: Confidence,
    val injectionFlag: Boolean = false
)

