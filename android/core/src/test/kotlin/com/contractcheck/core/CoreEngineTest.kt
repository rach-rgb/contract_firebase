package com.contractcheck.core

import com.contractcheck.core.clauses.ClauseSplitter
import com.contractcheck.core.masking.RegexMasker
import com.contractcheck.core.shared.decodeMaskingRules
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class CoreEngineTest {
    private val sharedDir = File(System.getProperty("shared.dir"))

    @Test
    fun testRegexMaskingAndRestore() {
        val rulesJson = File(sharedDir, "masking-rules.json").readText()
        val rules = decodeMaskingRules(rulesJson)
        val masker = RegexMasker(rules)

        val sampleText = "Please contact support@example.com or call +1 (555) 123-4567. Payment amount: $50,000 USD."
        val result = masker.mask(sampleText)

        // Email, Phone, Amount should be masked
        assertFalse(result.maskedText.contains("support@example.com"))
        assertFalse(result.maskedText.contains("$50,000"))
        assertTrue(result.map.isNotEmpty())

        // Restoration check
        val restored = RegexMasker.restore(result.maskedText, result.map)
        assertEquals(sampleText, restored)
    }

    @Test
    fun testClauseSplitting() {
        val sampleContract = """
            CONFIDENTIALITY AGREEMENT
            This agreement is made between Company A and Company B.
            
            1. Definitions
            Confidential Information means all non-public information.
            
            2. Obligations
            The receiving party shall protect information.
        """.trimIndent()

        val clauses = ClauseSplitter.splitClauses(sampleContract)
        assertTrue(clauses.size >= 2)
        assertEquals("Preamble", clauses[0].heading)
        assertTrue(clauses.any { it.heading.contains("Definitions") })
        assertTrue(clauses.any { it.heading.contains("Obligations") })
    }
}

