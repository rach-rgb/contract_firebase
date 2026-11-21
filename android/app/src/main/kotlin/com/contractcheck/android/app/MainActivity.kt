package com.contractcheck.android.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.contractcheck.android.infra.SharedAssets
import com.contractcheck.core.model.ScrClause
import com.contractcheck.core.model.ScrSeverity
import com.contractcheck.core.shared.decodeMaskingRules

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        val assets = SharedAssets(applicationContext)
        val rulesJson = assets.read("masking-rules.json")
        val maskingRules = decodeMaskingRules(rulesJson)
        val viewModel = WorkflowViewModel(maskingRules)

        setContent {
            MaterialTheme {
                ContractCheckApp(viewModel)
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ContractCheckApp(viewModel: WorkflowViewModel) {
    val state by viewModel.uiState.collectAsState()

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Contract Check", fontWeight = FontWeight.Bold) },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = MaterialTheme.colorScheme.surfaceVariant
                ),
                actions = {
                    if (state.step != WorkflowStep.Input) {
                        TextButton(onClick = { viewModel.reset() }) {
                            Text("New Contract")
                        }
                    }
                }
            )
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(16.dp)
        ) {
            when (state.step) {
                WorkflowStep.Input -> InputScreen(
                    text = state.rawContractText,
                    onTextChanged = viewModel::onContractTextChanged,
                    onLoadSample = viewModel::loadSampleNda,
                    onNext = viewModel::proceedToMaskReview
                )
                WorkflowStep.MaskReview -> MaskReviewScreen(
                    maskedText = state.maskResult?.maskedText ?: "",
                    maskCount = state.maskResult?.map?.size ?: 0,
                    clauseCount = state.clauses.size,
                    onStartAnalysis = viewModel::runStrictAnalysis
                )
                WorkflowStep.Analyzing -> AnalyzingScreen()
                WorkflowStep.Result -> ResultScreen(
                    scrClauses = state.scrClauses,
                    bytesSent = state.rawBytesSentToCloud,
                    onReset = viewModel::reset
                )
            }
        }
    }
}

@Composable
fun InputScreen(
    text: String,
    onTextChanged: (String) -> Unit,
    onLoadSample: () -> Unit,
    onNext: () -> Unit
) {
    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("1. Enter Contract Text", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Text(
            "Paste an NDA text below or load the fictional sample agreement.",
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant
        )

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Button(onClick = onLoadSample) {
                Text("Load Sample NDA")
            }
        }

        OutlinedTextField(
            value = text,
            onValueChange = onTextChanged,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            placeholder = { Text("Paste contract agreement here...") },
            textStyle = MaterialTheme.typography.bodyMedium.copy(fontFamily = FontFamily.Monospace)
        )

        Button(
            onClick = onNext,
            modifier = Modifier.fillMaxWidth(),
            enabled = text.isNotBlank()
        ) {
            Text("Review On-Device Masking")
        }
    }
}

@Composable
fun MaskReviewScreen(
    maskedText: String,
    maskCount: Int,
    clauseCount: Int,
    onStartAnalysis: () -> Unit
) {
    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Text("2. On-Device Privacy Masking", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        Card(
            colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.secondaryContainer),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(12.dp)) {
                Text("🛡️ Privacy Protected On-Device", fontWeight = FontWeight.Bold)
                Text(
                    "$maskCount sensitive entities replaced with placeholders ([PARTY_1], [AMOUNT_1]). Found $clauseCount clauses.",
                    style = MaterialTheme.typography.bodySmall
                )
            }
        }

        OutlinedTextField(
            value = maskedText,
            onValueChange = {},
            readOnly = true,
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth(),
            textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace)
        )

        Button(
            onClick = onStartAnalysis,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Run Zero-Leakage Analysis (Strict)")
        }
    }
}

@Composable
fun AnalyzingScreen() {
    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            CircularProgressIndicator()
            Text("Analyzing clauses with Privacy Rules...", fontWeight = FontWeight.Medium)
        }
    }
}

@Composable
fun ResultScreen(
    scrClauses: List<ScrClause>,
    bytesSent: Int,
    onReset: () -> Unit
) {
    val findings = scrClauses.filter { it.severity != ScrSeverity.NONE }

    Column(
        modifier = Modifier.fillMaxSize(),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // Privacy Receipt Badge
        Card(
            colors = CardDefaults.cardColors(containerColor = Color(0xFFE8F5E9)),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("🔒", fontSize = 24.sp, modifier = Modifier.padding(end = 8.dp))
                Column {
                    Text("Privacy Receipt: Strict Mode", fontWeight = FontWeight.Bold, color = Color(0xFF1B5E20))
                    Text("Raw Contract Sent: $bytesSent Bytes (100% Zero-Leakage)", fontSize = 12.sp, color = Color(0xFF2E7D32))
                }
            }
        }

        Text(
            "Findings (${findings.size} issues detected)",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold
        )

        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(findings) { finding ->
                Card(
                    modifier = Modifier.fillMaxWidth(),
                    colors = CardDefaults.cardColors(
                        containerColor = when (finding.severity) {
                            ScrSeverity.HIGH -> Color(0xFFFFEBEE)
                            ScrSeverity.MEDIUM -> Color(0xFFFFF3E0)
                            else -> MaterialTheme.colorScheme.surfaceVariant
                        }
                    )
                ) {
                    Column(modifier = Modifier.padding(12.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(finding.heading, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                            SeverityBadge(finding.severity)
                        }
                        Spacer(modifier = Modifier.height(4.dp))
                        Text(
                            text = "Issue: ${finding.issueCode}",
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.SemiBold
                        )
                        Text(
                            text = "Type: ${finding.clauseType}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }

        Button(
            onClick = onReset,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text("Analyze Another Contract")
        }
    }
}

@Composable
fun SeverityBadge(severity: ScrSeverity) {
    val (bgColor, textColor) = when (severity) {
        ScrSeverity.HIGH -> Color(0xFFD32F2F) to Color.White
        ScrSeverity.MEDIUM -> Color(0xFFF57C00) to Color.White
        else -> Color.Gray to Color.White
    }

    Box(
        modifier = Modifier
            .background(bgColor, shape = RoundedCornerShape(4.dp))
            .padding(horizontal = 6.dp, vertical = 2.dp)
    ) {
        Text(severity.name, color = textColor, fontSize = 10.sp, fontWeight = FontWeight.Bold)
    }
}
