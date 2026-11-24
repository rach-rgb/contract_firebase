import {
  InferenceSource,
  type Content,
  type FunctionCall,
  type GenerateContentRequest,
  type Part,
} from "firebase/ai";
import { generate, type GenerateResult, type Generator } from "@/infra/modelCalls";
import { createAgentModel, createStrictOnDeviceModel } from "@/infra/firebase";
import {
  classifyFallbackReason,
  isQuotaError,
  isRetryableAgentError,
  isTimeoutError,
} from "@/infra/modelErrors";
import {
  buildAgentSystemInstruction,
  buildAgentTurnToolsConfig,
  buildStrictOnDeviceParams,
} from "@/infra/modelParams";
import { WHERE } from "@/core/uiText";
import { DEFAULT_PERSPECTIVE, type Perspective, DEFAULT_CONTRACT_TYPE } from "@/core/enums";
import { CLOUD_FALLBACK_MODEL, CLOUD_MODEL, ON_DEVICE_MAX_TOTAL_CHARS } from "@/infra/config";
import type { Analysis, CloudFallbackReason, InferenceSourceType } from "@/core/types";
import { countClauses, type ScrClause } from "@/core/clauses";
import {
  createCanary,
  guardOutboundText,
  type PrivacyMode,
  type PrivacyReceipt,
} from "@/core/gatekeeper";
import { getContractPack } from "@/core/packs";
import { defaultAskDevice, executeTool, type AskDeviceFn, type ToolContext } from "./agentTools";
import { createReceiptLog } from "./receiptLog";
import { buildScrPayload, MAX_SCR_PAYLOAD_BYTES, needsClauseVerification } from "./scrPayload";
import { verifyReview } from "./verify";

export { needsClauseVerification };

export interface AgentOptions {
  scrClauses: ScrClause[];
  maskedClauses: Map<string, string>;
  rawClauses: Map<string, string>;
  knownSecrets: Iterable<string>;
  canary?: string;
  contractType?: string;
  mode: PrivacyMode;
  perspective: Perspective;
  deviceReady: boolean;
  createModel?: (opts: {
    allowGetClause: boolean;
    allowAskDevice: boolean;
    perspective?: Perspective;
    model?: string;
    preferOnDevice?: boolean;
    contractType?: string;
  }) => Generator<GenerateResult>;
  createStrictDeviceModel?: (
    perspective?: Perspective,
    contractType?: string,
  ) => Generator<GenerateResult>;
  fallbackModel?: string;
  askDeviceFn?: AskDeviceFn;
  onReceipt?: (receipt: PrivacyReceipt) => void;
  deadlineMs?: number;
  requestTimeoutMs?: number;
}

export interface AgentResult {
  analysis: Analysis;
  receipt: PrivacyReceipt;
}

const MAX_TURNS = 2;
const REQUEST_TIMEOUT_MS = 15_000;
const OVERALL_DEADLINE_MS = 60_000;

/** Decide whether Turn 0 must force device/clause verification tools before submit_review. */
export function shouldForceVerificationTurn(
  scrClauses: ScrClause[],
  allowAskDevice: boolean,
  allowGetClause: boolean,
): string[] | undefined {
  const usable: string[] = [];
  if (allowAskDevice) usable.push("ask_device");
  if (allowGetClause) usable.push("get_clause");
  if (usable.length === 0) return undefined;
  return needsClauseVerification(scrClauses) ? usable : undefined;
}

/** Build a fallback Analysis directly from the on-device SCR when cloud agent fails. */
export function buildScrFallbackAnalysis(
  scrClauses: ScrClause[],
  perspective: Perspective = DEFAULT_PERSPECTIVE,
  fallbackReason?: CloudFallbackReason,
  contractType = DEFAULT_CONTRACT_TYPE,
): Analysis {
  // With no cloud claims, the verifier returns exactly the on-device findings, sorted.
  const { risks } = verifyReview([], { scrClauses, perspective, entries: [], contractType });

  return {
    source: "on-device",
    risks,
    ...(fallbackReason ? { fallbackReason } : {}),
  };
}

/**
 * Run the Hybrid Agent function-calling loop:
 * - Turn 1 sends ONLY the SCR metadata and selected perspective.
 * - Tools (get_clause, ask_device, get_playbook, submit_review) execute locally in the browser
 *   and pass through the Gatekeeper.
 */
export async function runHybridAgent(opts: AgentOptions): Promise<AgentResult> {
  const canary = opts.canary ?? createCanary();
  const contractType = opts.contractType ?? DEFAULT_CONTRACT_TYPE;
  const pack = getContractPack(contractType);
  // SCR has one row per finding; count clauses, not rows.
  const clauseCount = countClauses(opts.scrClauses);
  const receipt: PrivacyReceipt = {
    mode: opts.mode,
    totalBytesSent: 0,
    totalCanaryHits: 0,
    clausesSent: 0,
    totalClauses: clauseCount,
    entries: [],
  };

  const allowGetClause = opts.mode === "standard";
  const needsVerification = needsClauseVerification(opts.scrClauses);
  const allowAskDevice = opts.deviceReady && (opts.mode === "standard" || needsVerification);
  const factory = opts.createModel ?? createAgentModel;
  const strictDeviceFactory = opts.createStrictDeviceModel ?? createStrictOnDeviceModel;
  const askDevice: AskDeviceFn =
    opts.askDeviceFn ??
    ((rawText, checkId, timeoutMs) => defaultAskDevice(rawText, checkId, contractType, timeoutMs));
  const log = createReceiptLog(receipt, opts.onReceipt);
  // Read once: every Gatekeeper check below needs the full list, and an iterator such as
  // `map.values()` would be empty after the first check.
  const knownSecrets = [...opts.knownSecrets];

  const initialPayload = buildScrPayload(opts.scrClauses, opts.mode, opts.perspective);
  const initialGuard = guardOutboundText(
    initialPayload,
    knownSecrets,
    canary,
    MAX_SCR_PAYLOAD_BYTES,
  );
  if (!initialGuard.allowed) {
    receipt.totalCanaryHits += initialGuard.canaryHits;
    log.record({
      step: "initial_scr",
      bytesSent: 0,
      canaryHits: initialGuard.canaryHits,
      status: "blocked",
      note: initialGuard.reason,
    });
    return {
      analysis: buildScrFallbackAnalysis(
        opts.scrClauses,
        opts.perspective,
        undefined,
        contractType,
      ),
      receipt,
    };
  }

  receipt.totalBytesSent += initialGuard.bytesSent;
  log.record({
    step: "initial_scr",
    bytesSent: initialGuard.bytesSent,
    canaryHits: 0,
    status: "sent",
    note: `SCR for ${clauseCount} clauses (contract bytes only)`,
  });
  if (!opts.deviceReady && opts.mode === "strict") {
    log.record({
      step: "agent_tools",
      bytesSent: 0,
      canaryHits: 0,
      status: "local-only",
      note: "Agent tools unavailable: on-device model not ready",
    });
  }

  const deadlineAt = Date.now() + (opts.deadlineMs ?? OVERALL_DEADLINE_MS);
  const perRequestCap = opts.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;
  const noToolsAvailable = !allowAskDevice && !allowGetClause;
  const fallbackModel = opts.fallbackModel ?? CLOUD_FALLBACK_MODEL;
  // The on-device fallback review is the one-shot Strict prompt, whatever the cloud loop used.
  const strictSystemChars = buildAgentSystemInstruction(
    opts.perspective,
    "agentStrict",
    contractType,
  ).length;
  const fitsOnDeviceBudget =
    strictSystemChars + initialGuard.safeText.length <= ON_DEVICE_MAX_TOTAL_CHARS;
  const canUseOnDeviceReview = noToolsAvailable && opts.deviceReady && fitsOnDeviceBudget;
  const canFallbackToOnDevice = opts.deviceReady && fitsOnDeviceBudget;
  const toolContext: ToolContext = {
    // Any row of a clause carries its heading and injection flag.
    scrMap: new Map(opts.scrClauses.map((c) => [c.clauseId, c])),
    maskedClauses: opts.maskedClauses,
    rawClauses: opts.rawClauses,
    knownSecrets,
    canary,
    pack,
    allowGetClause,
    allowAskDevice,
    askDevice,
    deadlineAt,
    log,
    used: { getClause: 0, askDevice: 0 },
    checkAnswers: [],
  };

  /** Check the cloud or on-device review's claims against the on-device SCR before anything is shown. */
  function finish(rawRisks: unknown, rawInferenceSource?: string): AgentResult {
    const isOnDevice =
      rawInferenceSource === InferenceSource.ON_DEVICE ||
      rawInferenceSource?.toLowerCase() === "on_device";
    const inferenceSource: InferenceSourceType = isOnDevice ? "ON_DEVICE" : "IN_CLOUD";
    receipt.inferenceSource = inferenceSource;
    if (inferenceSource === "ON_DEVICE") {
      log.record({
        step: "on_device_review",
        bytesSent: 0,
        canaryHits: 0,
        status: "local-only",
        note: `Reviewed ${WHERE.device.sentence}`,
      });
    }
    const check = verifyReview(rawRisks, {
      scrClauses: opts.scrClauses,
      perspective: opts.perspective,
      entries: receipt.entries,
      checkAnswers: toolContext.checkAnswers,
      contractType,
    });
    if (check.rejected > 0 || check.restored > 0 || check.confirmed > 0) {
      log.record({
        step: "verifier",
        bytesSent: 0,
        canaryHits: 0,
        status: "local-only",
        note: `${check.rejected} cloud claim(s) rejected, ${check.restored} on-device finding(s) restored, ${check.confirmed} confirmed by on-device checks`,
      });
    }
    return {
      analysis: {
        source: "cloud",
        inferenceSource,
        risks: check.risks,
        verifier: { rejected: check.rejected, restored: check.restored },
      },
      receipt,
    };
  }

  function parseStrictResponse(res: GenerateResult): unknown {
    const finishReason = res.response.candidates?.[0]?.finishReason;
    const calls = res.response.functionCalls?.() ?? [];
    if (calls[0]?.name === "submit_review") {
      return (calls[0].args as Record<string, unknown> | undefined)?.risks;
    }
    try {
      const parsed = JSON.parse(res.response.text()) as { risks?: unknown };
      return parsed.risks;
    } catch (parseErr) {
      if (finishReason === "MAX_TOKENS") {
        throw new Error(
          "MAX_TOKENS: Cloud output exceeded maxOutputTokens before completing JSON.",
        );
      }
      throw parseErr;
    }
  }

  async function runWithModel(activeModel: string): Promise<AgentResult | null> {
    const model = factory({
      allowGetClause,
      allowAskDevice,
      perspective: opts.perspective,
      model: activeModel,
      preferOnDevice: canUseOnDeviceReview,
      contractType,
    });
    const contents: Content[] = [
      { role: "user", parts: [{ type: "text", text: initialGuard.safeText }] },
    ];
    let firstCallCompleted = false;

    async function callAgentWithRetry(allowedFunctionNames?: string[]): Promise<GenerateResult> {
      const req: GenerateContentRequest = noToolsAvailable
        ? { contents }
        : {
            contents,
            ...buildAgentTurnToolsConfig({
              allowGetClause,
              allowAskDevice,
              allowedFunctionNames,
              contractType,
            }),
          };

      for (let attempt = 0; attempt < 2; attempt++) {
        const remaining = deadlineAt - Date.now();
        if (remaining <= 0) throw new Error("Hybrid agent overall deadline exceeded.");
        const timeoutCap =
          opts.requestTimeoutMs ?? (activeModel === CLOUD_MODEL ? perRequestCap : remaining);
        try {
          const res = await generate(
            "agent",
            model,
            req,
            { model: activeModel, allowedFunctionNames },
            { timeout: Math.min(timeoutCap, remaining) },
          );
          firstCallCompleted = true;
          return res;
        } catch (err) {
          if (attempt === 0 && isRetryableAgentError(err) && deadlineAt - Date.now() > 1000) {
            continue;
          }
          throw err;
        }
      }
      throw new Error("Hybrid agent retries exhausted.");
    }

    try {
      let prefetchedFirstRes: GenerateResult | null = null;
      if (noToolsAvailable) {
        const res = await callAgentWithRetry();
        const calls = res.response.functionCalls?.() ?? [];
        if (calls.length > 0 && calls[0]?.name !== "submit_review") {
          prefetchedFirstRes = res;
        } else {
          const rawRisks = parseStrictResponse(res);
          return finish(rawRisks, res.response.inferenceSource);
        }
      }

      const forcedFirstTurn = shouldForceVerificationTurn(
        opts.scrClauses,
        allowAskDevice,
        allowGetClause,
      );

      for (let turn = 0; turn < MAX_TURNS; turn++) {
        if (Date.now() >= deadlineAt) break;

        const allowed = turn === 0 ? forcedFirstTurn : ["submit_review"];
        const res =
          turn === 0 && prefetchedFirstRes ? prefetchedFirstRes : await callAgentWithRetry(allowed);
        prefetchedFirstRes = null;

        const modelContent = res.response.candidates?.[0]?.content;
        if (modelContent) contents.push(modelContent);

        const calls: FunctionCall[] = res.response.functionCalls?.() ?? [];
        if (calls.length === 0) {
          try {
            const rawRisks = parseStrictResponse(res);
            if (Array.isArray(rawRisks)) {
              return finish(rawRisks, res.response.inferenceSource);
            }
          } catch {
            // Not a direct JSON review response; exit loop.
          }
          break;
        }

        const responseParts: Part[] = [];
        let submittedRisks: unknown[] | null = null;

        for (const call of calls) {
          const outcome = await executeTool(call, toolContext);
          if (outcome.submittedRisks) submittedRisks = outcome.submittedRisks;
          responseParts.push({
            type: "functionResponse",
            functionResponse: { name: call.name, response: outcome.response },
          });
        }

        if (submittedRisks !== null) {
          return finish(submittedRisks, res.response.inferenceSource);
        }

        if (turn === MAX_TURNS - 2) {
          responseParts.push({
            type: "text",
            text: "Turn limit reached. Call submit_review now with your final findings.",
          });
        }
        contents.push({ role: "user", parts: responseParts });
      }
      return null;
    } catch (err) {
      // Switch to fallback model ONLY when the very first call fails with quota/timeout.
      const canSwitchModel =
        !firstCallCompleted &&
        activeModel === CLOUD_MODEL &&
        Boolean(fallbackModel) &&
        fallbackModel !== activeModel &&
        (isQuotaError(err) || isTimeoutError(err)) &&
        deadlineAt - Date.now() > 3000;

      if (canSwitchModel) {
        log.record({
          step: "cloud_model_switch",
          bytesSent: 0,
          canaryHits: 0,
          status: "local-only",
          note: `${activeModel} -> ${fallbackModel} (${classifyFallbackReason(err)})`,
        });
        return runWithModel(fallbackModel);
      }

      // When the cloud review fails or times out (Strict or Standard), fall back to on-device
      // Nano directly using ONLY the initial SCR payload (never multi-turn functionCall /
      // functionResponse contents, which the on-device model cannot parse).
      if (canFallbackToOnDevice && deadlineAt - Date.now() > 1000) {
        try {
          const deviceModel = strictDeviceFactory(opts.perspective, contractType);
          const initialContents: Content[] = [
            { role: "user", parts: [{ type: "text", text: initialGuard.safeText }] },
          ];
          const deviceRes = await generate(
            "agent",
            deviceModel,
            { contents: initialContents },
            buildStrictOnDeviceParams(opts.perspective, contractType),
            { timeout: Math.max(1000, deadlineAt - Date.now()) },
          );
          const rawRisks = parseStrictResponse(deviceRes);
          return finish(rawRisks, InferenceSource.ON_DEVICE);
        } catch {
          // If the on-device review also fails, fall through to the static SCR playbook.
        }
      }

      const fallbackReason = classifyFallbackReason(err);
      receipt.fallbackReason = fallbackReason;
      log.record({
        step: "cloud_fallback",
        bytesSent: 0,
        canaryHits: 0,
        status: "local-only",
        note: err instanceof Error ? err.message : String(err),
      });
      return {
        analysis: buildScrFallbackAnalysis(
          opts.scrClauses,
          opts.perspective,
          fallbackReason,
          contractType,
        ),
        receipt,
      };
    }
  }

  const result = await runWithModel(CLOUD_MODEL);
  if (result) return result;

  receipt.fallbackReason = "error";
  return {
    analysis: buildScrFallbackAnalysis(opts.scrClauses, opts.perspective, "error", contractType),
    receipt,
  };
}
