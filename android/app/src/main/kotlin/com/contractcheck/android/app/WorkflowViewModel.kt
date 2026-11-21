package com.contractcheck.android.app

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.contractcheck.core.analysis.LocalKeywordClassifier
import com.contractcheck.core.clauses.ClauseSplitter
import com.contractcheck.core.masking.MaskResult
import com.contractcheck.core.masking.RegexMasker
import com.contractcheck.core.model.Clause
import com.contractcheck.core.model.ScrClause
import com.contractcheck.core.shared.Budgets
import com.contractcheck.core.shared.MaskingRules
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface WorkflowStep {
    data object Input : WorkflowStep
    data object MaskReview : WorkflowStep
    data object Analyzing : WorkflowStep
    data object Result : WorkflowStep
}

data class WorkflowUiState(
    val step: WorkflowStep = WorkflowStep.Input,
    val contractType: String = "nda",
    val rawContractText: String = "",
    val maskResult: MaskResult? = null,
    val clauses: List<Clause> = emptyList(),
    val scrClauses: List<ScrClause> = emptyList(),
    val isAnalyzing: Boolean = false,
    val rawBytesSentToCloud: Int = 0 // In Strict mode, always 0
)

const val SAMPLE_NDA_TEXT = """MUTUAL NON-DISCLOSURE AGREEMENT

This Agreement is made on March 3, 2026 between Acme Robotics Co., Ltd. ("Party A"), located at 123 Teheran-ro, Gangnam-gu, Seoul, represented by Minji Kim, and Orbit Labs Inc. ("Party B"), represented by John Park.

1. Confidential Information
Confidential Information means all non-public information relating to Project Falcon disclosed by either party, in any form, without limitation and without time limit.

2. Obligations
The receiving party shall not disclose Confidential Information to any third party and may use it only to evaluate a potential transaction. Notices go to minji.kim@acme-robotics.example or +82 10-1234-5678.

3. Remedies
In case of breach, the breaching party shall pay liquidated damages of USD 500,000 to account 110-123-456789. This Agreement survives indefinitely and may be modified by Party A unilaterally.

4. Governing Law
This Agreement is governed by the laws of the Republic of Korea."""

class WorkflowViewModel(
    private val maskingRules: MaskingRules
) : ViewModel() {

    private val _uiState = MutableStateFlow(WorkflowUiState())
    val uiState: StateFlow<WorkflowUiState> = _uiState.asStateFlow()

    private val masker = RegexMasker(maskingRules)

    fun onContractTextChanged(text: String) {
        _uiState.update { it.copy(rawContractText = text) }
    }

    fun loadSampleNda() {
        _uiState.update { it.copy(rawContractText = SAMPLE_NDA_TEXT) }
    }

    fun proceedToMaskReview() {
        val raw = _uiState.value.rawContractText
        if (raw.isBlank()) return

        val maskResult = masker.mask(raw)
        val initialClauses = ClauseSplitter.splitClauses(raw)
        val finalClauses = ClauseSplitter.splitLongClauses(initialClauses, maskResult.map.values)

        _uiState.update {
            it.copy(
                step = WorkflowStep.MaskReview,
                maskResult = maskResult,
                clauses = finalClauses
            )
        }
    }

    fun runStrictAnalysis() {
        _uiState.update { it.copy(step = WorkflowStep.Analyzing, isAnalyzing = true) }

        viewModelScope.launch {
            // Local on-device SCR generation
            val clauses = _uiState.value.clauses
            val findings = clauses.flatMap { LocalKeywordClassifier.classifyClause(it) }

            _uiState.update {
                it.copy(
                    step = WorkflowStep.Result,
                    isAnalyzing = false,
                    scrClauses = findings,
                    rawBytesSentToCloud = 0 // Strict privacy invariant
                )
            }
        }
    }

    fun reset() {
        _uiState.update { WorkflowUiState() }
    }
}

