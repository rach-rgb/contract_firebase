package com.contractcheck.android.infra

import android.content.Context
import com.contractcheck.core.shared.BUDGETS_FILE
import com.contractcheck.core.shared.Budgets
import com.contractcheck.core.shared.decodeBudgets

private const val SHARED_ASSET_DIR = "shared"

/** Reads shared/ files bundled into assets/shared/ by the syncSharedAssets Gradle task. */
class SharedAssets(private val context: Context) {
    fun budgets(): Budgets = decodeBudgets(read(BUDGETS_FILE))

    private fun read(name: String): String =
        context.assets.open("$SHARED_ASSET_DIR/$name").bufferedReader().use { it.readText() }
}

