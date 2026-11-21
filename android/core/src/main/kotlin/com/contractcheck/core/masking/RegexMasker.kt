package com.contractcheck.core.masking

import com.contractcheck.core.shared.MaskingRules
import java.util.regex.Pattern

data class MaskResult(
    val maskedText: String,
    val map: Map<String, String>, // Placeholder -> Original
    val items: Map<String, MaskItem> // Placeholder -> MaskItem
)

data class MaskItem(
    val type: String,
    val source: String = "regex"
)

class RegexMasker(private val rules: MaskingRules) {
    private val placeholderFormat = rules.placeholderFormat // "[{TYPE}_{N}]"

    fun mask(text: String): MaskResult {
        val placeholderToOrig = mutableMapOf<String, String>()
        val origToPlaceholder = mutableMapOf<String, String>()
        val placeholderToItem = mutableMapOf<String, MaskItem>()
        val typeCounters = mutableMapOf<String, Int>()

        var currentText = text

        fun getOrCreatePlaceholder(type: String, original: String): String {
            origToPlaceholder[original]?.let { return it }
            val count = (typeCounters[type] ?: 0) + 1
            typeCounters[type] = count
            val ph = placeholderFormat.replace("{TYPE}", type).replace("{N}", count.toString())
            placeholderToOrig[ph] = original
            origToPlaceholder[original] = ph
            placeholderToItem[ph] = MaskItem(type = type, source = "regex")
            return ph
        }

        // Apply regex rules in order
        for (rule in rules.regexRules) {
            val flags = if (rule.flags.contains("i", ignoreCase = true)) {
                Pattern.CASE_INSENSITIVE or Pattern.UNICODE_CASE
            } else {
                0
            }
            val pattern = try {
                Pattern.compile(rule.pattern, flags)
            } catch (e: Exception) {
                continue
            }

            val matcher = pattern.matcher(currentText)
            val matches = mutableListOf<String>()
            while (matcher.find()) {
                val hit = try {
                    matcher.group("value") ?: matcher.group()
                } catch (e: IllegalArgumentException) {
                    matcher.group()
                }
                if (hit.isNotBlank()) {
                    matches.add(hit)
                }
            }

            // Replace longest matches first to prevent partial replacements
            matches.distinct().sortedByDescending { it.length }.forEach { hit ->
                val placeholder = getOrCreatePlaceholder(rule.type, hit)
                currentText = currentText.replace(hit, placeholder)
            }
        }

        return MaskResult(
            maskedText = currentText,
            map = placeholderToOrig,
            items = placeholderToItem
        )
    }

    companion object {
        fun restore(text: String, map: Map<String, String>): String {
            var restored = text
            // Sort by placeholder length or replace all matches of placeholder regex
            val placeholderRegex = Regex("\\[[A-Z_]+_\\d+\\]")
            return placeholderRegex.replace(restored) { matchResult ->
                map[matchResult.value] ?: matchResult.value
            }
        }

        fun applyMaskMap(text: String, map: Map<String, String>): String {
            if (map.isEmpty()) return text
            val pairs = map.entries
                .filter { it.value.isNotBlank() }
                .sortedByDescending { it.value.length }

            var result = text
            for ((placeholder, orig) in pairs) {
                result = result.replace(orig, placeholder)
            }
            return result
        }
    }
}

