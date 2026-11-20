package com.contractcheck.core.shared

import java.io.File
import org.junit.Assert.assertTrue
import org.junit.Test

class BudgetsTest {
    private val sharedDir = File(System.getProperty("shared.dir"))

    @Test
    fun commonOnDeviceBudgetFitsAndroidLimit() {
        val budgets = decodeBudgets(File(sharedDir, BUDGETS_FILE).readText())
        val onDevice = budgets.onDevice

        assertTrue(onDevice.commonInputTokens + onDevice.promptReserveTokens <= onDevice.androidInputLimit)
    }
}

