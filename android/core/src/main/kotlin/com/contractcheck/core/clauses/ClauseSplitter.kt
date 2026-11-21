package com.contractcheck.core.clauses

import com.contractcheck.core.model.Clause
import com.contractcheck.core.recognize.InjectionDetector
import java.nio.charset.StandardCharsets

object ClauseSplitter {
    const val MAX_CLAUSE_BYTES = 3000

    private val HEADING_RE = Regex(
        "^(?:(?:Article|Section|Clause)\\s+\\d+(?:\\.\\d+)*\\.?|(?:\\d+(?:\\.\\d+)*|[A-Z])\\.)\\s+\\S+",
        RegexOption.IGNORE_CASE
    )
    private val NUMBERED_HEADING_RE = Regex(
        "^(?:\\d+(?:\\.\\d+)+|\\d{1,2}\\)|\\(\\d{1,2}\\)|\\d{1,2}\\s+[-–—]|[IVX]{1,6}\\.|(?:ARTICLE|Article|SECTION|Section)\\s+[IVX]{1,6}\\.?)\\s+[\"']?[A-Z]"
    )

    private fun isHeading(line: String): Boolean =
        HEADING_RE.containsMatchIn(line) || NUMBERED_HEADING_RE.containsMatchIn(line)

    private fun byteLength(s: String): Int = s.toByteArray(StandardCharsets.UTF_8).size

    fun splitClauses(text: String): List<Clause> {
        val lines = text.replace("\r\n", "\n").split("\n")
        val clauses = mutableListOf<Clause>()
        var currentHeading = "Preamble"
        val currentLines = mutableListOf<String>()

        fun flush() {
            val body = currentLines.joinToString("\n").trim()
            if (body.isEmpty()) return
            val id = "C${clauses.size + 1}"
            clauses.add(
                Clause(
                    clauseId = id,
                    heading = currentHeading,
                    text = body,
                    injectionFlag = InjectionDetector.isInjected(body)
                )
            )
            currentLines.clear()
        }

        for (line in lines) {
            val trimmed = line.trim()
            if (isHeading(trimmed)) {
                flush()
                currentHeading = trimmed.take(80)
                currentLines.add(line)
            } else {
                currentLines.add(line)
            }
        }
        flush()

        if (clauses.isEmpty() && text.isNotBlank()) {
            clauses.add(
                Clause(
                    clauseId = "C1",
                    heading = "Document",
                    text = text.trim(),
                    injectionFlag = InjectionDetector.isInjected(text)
                )
            )
        }
        return clauses
    }

    fun splitLongClauses(
        clauses: List<Clause>,
        keepTogether: Iterable<String> = emptyList(),
        maxBytes: Int = MAX_CLAUSE_BYTES
    ): List<Clause> {
        val out = mutableListOf<Clause>()
        for (clause in clauses) {
            if (byteLength(clause.text) <= maxBytes) {
                out.add(clause.copy(clauseId = "C${out.size + 1}"))
                continue
            }

            // Split clause into pieces at line breaks or sentence ends
            val parts = cutLongText(clause.text, maxBytes)
            parts.forEachIndexed { i, partText ->
                val heading = if (i == 0) clause.heading else "${clause.heading.take(68)} (part ${i + 1})"
                out.add(
                    Clause(
                        clauseId = "C${out.size + 1}",
                        heading = heading,
                        text = partText,
                        injectionFlag = InjectionDetector.isInjected(partText)
                    )
                )
            }
        }
        return out
    }

    private fun cutLongText(text: String, maxBytes: Int): List<String> {
        val parts = mutableListOf<String>()
        val lines = text.split("\n")
        var currentChunk = StringBuilder()

        for (line in lines) {
            val candidate = if (currentChunk.isEmpty()) line else currentChunk.toString() + "\n" + line
            if (byteLength(candidate) <= maxBytes) {
                currentChunk = StringBuilder(candidate)
            } else {
                if (currentChunk.isNotEmpty()) {
                    parts.add(currentChunk.toString().trim())
                }
                currentChunk = StringBuilder(line)
            }
        }
        if (currentChunk.isNotEmpty()) {
            parts.add(currentChunk.toString().trim())
        }
        return parts.filter { it.isNotBlank() }
    }
}

