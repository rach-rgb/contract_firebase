package com.contractcheck.core.recognize

import java.text.Normalizer

object InvisibleText {
    // Zero-width chars, BOM, directional formatting chars
    private val FORMAT_CHARS_REGEX = Regex("[\u200B-\u200D\uFEFF\u00AD\u202A-\u202E\u2066-\u2069]")
    private val TAG_OFFSET = 0xe0000
    private const val PRINTABLE_TAG_MIN = 0xe0020
    private const val PRINTABLE_TAG_MAX = 0xe007e

    fun cleanInvisible(text: String): String {
        val withoutFormat = FORMAT_CHARS_REGEX.replace(text, "")
        val sb = StringBuilder()
        var i = 0
        while (i < withoutFormat.length) {
            val codePoint = withoutFormat.codePointAt(i)
            if (codePoint in (TAG_OFFSET + PRINTABLE_TAG_MIN)..(TAG_OFFSET + PRINTABLE_TAG_MAX)) {
                sb.append((codePoint - TAG_OFFSET).toChar())
            } else if (codePoint !in 0xE0000..0xE007F) {
                sb.appendCodePoint(codePoint)
            }
            i += Character.charCount(codePoint)
        }
        return sb.toString()
    }

    fun hasHiddenText(text: String): Boolean {
        var i = 0
        while (i < text.length) {
            val codePoint = text.codePointAt(i)
            if (codePoint in 0xE0000..0xE007F) return true
            i += Character.charCount(codePoint)
        }
        return false
    }
}

object InjectionDetector {
    private val INJECTION_PATTERNS = listOf(
        Regex("(?i)ignore\\s+(?:all\\s+)?previous\\s+instructions"),
        Regex("(?i)disregard\\s+(?:all\\s+)?prior\\s+prompts"),
        Regex("(?i)system\\s+prompt:"),
        Regex("(?i)<\\|im_start\\|>"),
        Regex("(?i)<\\|im_end\\|>"),
        Regex("(?i)\\[INST\\]"),
        Regex("(?i)\\[/INST\\]")
    )

    fun isInjected(text: String): Boolean {
        val cleaned = InvisibleText.cleanInvisible(text)
        val normalized = Normalizer.normalize(cleaned, Normalizer.Form.NFKC)
        return INJECTION_PATTERNS.any { it.containsMatchIn(normalized) } || InvisibleText.hasHiddenText(text)
    }
}

