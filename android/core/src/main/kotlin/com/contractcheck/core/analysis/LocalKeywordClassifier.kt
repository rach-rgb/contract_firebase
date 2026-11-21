package com.contractcheck.core.analysis

import com.contractcheck.core.model.Clause
import com.contractcheck.core.model.Confidence
import com.contractcheck.core.model.ScrClause
import com.contractcheck.core.model.ScrSeverity

data class KeywordRule(
    val regex: Regex,
    val clauseType: String,
    val issueCode: String,
    val severity: ScrSeverity
)

object LocalKeywordClassifier {
    private val GOVERNING_LAW_RE = Regex("governing\\s+law|jurisdiction|exclusive\\s+venue", RegexOption.IGNORE_CASE)

    val NDA_RULES = listOf(
        KeywordRule(
            regex = Regex("(?:modif|amend|chang)\\w*[^.]{0,60}unilateral|unilateral\\w*[^.]{0,60}(?:modif|amend|chang)|sole\\s+discretion\\s+to\\s+(?:modify|amend)", RegexOption.IGNORE_CASE),
            clauseType = "AMENDMENT",
            issueCode = "UNILATERAL_AMENDMENT",
            severity = ScrSeverity.HIGH
        ),
        KeywordRule(
            regex = Regex("liquidated\\s+damages|penalty\\s+of|fixed\\s+damages", RegexOption.IGNORE_CASE),
            clauseType = "REMEDIES",
            issueCode = "EXCESSIVE_LIQUIDATED_DAMAGES",
            severity = ScrSeverity.HIGH
        ),
        KeywordRule(
            regex = Regex("perpetual|indefinite(?:ly)?|in\\s+perpetuity|without\\s+(?:any\\s+)?time\\s+limit", RegexOption.IGNORE_CASE),
            clauseType = "TERM_SURVIVAL",
            issueCode = "PERPETUAL_SURVIVAL",
            severity = ScrSeverity.MEDIUM
        ),
        KeywordRule(
            regex = Regex("residual|unaided\\s+memory", RegexOption.IGNORE_CASE),
            clauseType = "RESIDUALS",
            issueCode = "RESIDUALS_CLAUSE",
            severity = ScrSeverity.MEDIUM
        ),
        KeywordRule(
            regex = Regex("without\\s+(?:the\\s+)?(?:necessity|need|requirement)\\s+(?:of|to|for)\\s+(?:the\\s+)?(?:post(?:ing)?|furnish(?:ing)?|provid(?:e|ing)|giv(?:e|ing)|secur(?:e|ing))[^.]{0,30}\\bbond|without\\s+(?:posting|furnishing|providing)\\s+(?:a\\s+|any\\s+)?(?:bond|security)|waives?[^.]{0,80}\\bbond\\b|no\\s+bond", RegexOption.IGNORE_CASE),
            clauseType = "REMEDIES",
            issueCode = "INJUNCTIVE_RELIEF_NO_BOND",
            severity = ScrSeverity.MEDIUM
        )
    )

    fun classifyClause(clause: Clause, rules: List<KeywordRule> = NDA_RULES): List<ScrClause> {
        if (clause.injectionFlag) {
            return listOf(
                ScrClause(
                    clauseId = clause.clauseId,
                    heading = clause.heading,
                    clauseType = "OTHER",
                    issueCode = "PROMPT_INJECTION",
                    severity = ScrSeverity.HIGH,
                    confidence = Confidence.HIGH,
                    injectionFlag = true
                )
            )
        }

        val findings = mutableListOf<ScrClause>()
        for (r in rules) {
            if (r.regex.containsMatchIn(clause.text)) {
                findings.add(
                    ScrClause(
                        clauseId = clause.clauseId,
                        heading = clause.heading,
                        clauseType = r.clauseType,
                        issueCode = r.issueCode,
                        severity = r.severity,
                        confidence = Confidence.HIGH
                    )
                )
            }
        }

        if (findings.isNotEmpty()) return findings

        if (GOVERNING_LAW_RE.containsMatchIn(clause.text)) {
            return listOf(
                ScrClause(
                    clauseId = clause.clauseId,
                    heading = clause.heading,
                    clauseType = "GOVERNING_LAW",
                    issueCode = "NONE",
                    severity = ScrSeverity.NONE,
                    confidence = Confidence.HIGH
                )
            )
        }

        return listOf(
            ScrClause(
                clauseId = clause.clauseId,
                heading = clause.heading,
                clauseType = "OTHER",
                issueCode = "NONE",
                severity = ScrSeverity.NONE,
                confidence = Confidence.UNKNOWN
            )
        )
    }
}

