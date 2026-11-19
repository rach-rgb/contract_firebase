import {
  InferenceSource,
  type Content,
  type FunctionCall,
  type GenerateContentRequest,
  type Part,
} from "firebase/ai";
import { generate, type GenerateResult, type Generator } from "@/infra/modelCalls";
import { askDeviceModel, createAgentModel, createStrictOnDeviceModel } from "@/infra/firebase";
import {
  askDeviceParams,
  buildAgentSystemInstruction,
  buildAgentTurnToolsConfig,
  buildAskDevicePrompt,
  buildStrictOnDeviceParams,
} from "@/infra/modelParams";
import { DEFAULT_PERSPECTIVE, type Perspective } from "@/core/enums";
import { CLOUD_FALLBACK_MODEL, CLOUD_MODEL, ON_DEVICE_MAX_TOTAL_CHARS } from "@/infra/config";
import type { Analysis, CloudFallbackReason, InferenceSourceType } from "@/core/types";
import { countClauses, type ScrClause } from "@/core/clauses";
import {
  createCanary,
  guardOutboundText,
  stripCanary,
  type PrivacyMode,
  type PrivacyReceipt,
} from "@/core/gatekeeper";
import { getContractPack } from "@/core/packs";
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
  askDeviceFn?: (rawText: string, checkId: string) => Promise<"YES" | "NO" | "UNCLEAR">;
  onReceipt?: (receipt: PrivacyReceipt) => void;
  deadlineMs?: number;
  requestTimeoutMs?: number;
}

export interface AgentResult {
  analysis: Analysis;
  receipt: PrivacyReceipt;
}

const MAX_TURNS = 2;
const MAX_GET_CLAUSE = 4;
const MAX_ASK_DEVICE = 3;
const REQUEST_TIMEOUT_MS = 15_000;
const OVERALL_DEADLINE_MS = 60_000;

/** Parse structured or plain-text ask_device output without substring false-positives (e.g. "NONE"). */
export function parseAskDeviceResponse(raw: string): "YES" | "NO" | "UNCLEAR" {
  const trimmed = raw.trim();
  try {
    const parsed = JSON.parse(trimmed) as { answer?: unknown };
    if (parsed && typeof parsed.answer === "string") {
      const a = parsed.answer.trim().toUpperCase();
      if (a === "YES" || a === "NO" || a === "UNCLEAR") return a;
    }
  } catch {
    // Fall back to exact word-boundary matching if response is plain text.
  }
  const upper = trimmed.toUpperCase();
  if (/\bYES\b/.test(upper)) return "YES";
  if (/\bNO\b/.test(upper)) return "NO";
  return "UNCLEAR";
}

interface SdkErrorShape {
  code?: string;
  status?: number;
  name?: string;
  customErrorData?: { status?: number; statusText?: string };
}

function extractErrorMeta(err: unknown): { status?: number; code?: string; name?: string } {
  if (!err || typeof err !== "object") return {};
  const e = err as SdkErrorShape;
  const status = e.customErrorData?.status ?? e.status;
  const code = typeof e.code === "string" ? e.code.toLowerCase() : undefined;
  const name = typeof e.name === "string" ? e.name : undefined;
  return { status, code, name };
}

/** Detect HTTP 429 quota/rate-limit errors via SDK status/code first, then message text. */
export function isQuotaError(err: unknown): boolean {
  const { status, code } = extractErrorMeta(err);
  if (status === 429) return true;
  if (code && (code.includes("quota") || code.includes("resource-exhausted"))) return true;
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    /\b429\b/.test(msg) ||
    msg.includes("quota") ||
    msg.includes("rate-limit") ||
    msg.includes("rate limit")
  );
}

/** Detect client or server timeout errors via SDK error name/status/code first, then message text. */
export function isTimeoutError(err: unknown): boolean {
  const { status, code, name } = extractErrorMeta(err);
  if (name === "AbortError" || name === "TimeoutError") return true;
  if (status === 408 || status === 504) return true;
  if (code && (code.includes("timeout") || code.includes("deadline-exceeded"))) return true;
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes("timeout has expired") ||
    msg.includes("timed out") ||
    msg.includes("deadline exceeded")
  );
}

/** Map a cloud failure to a user-facing fallback reason. */
export function classifyFallbackReason(err: unknown): CloudFallbackReason {
  if (isQuotaError(err)) return "quota";
  if (isTimeoutError(err)) return "timeout";
  return "error";
}

/** Retry only transient 503/server-deadline/network errors; never retry 400/403/429 or client timeout. */
export function isRetryableAgentError(err: unknown): boolean {
  if (isQuotaError(err) || isTimeoutError(err)) return false;
  const { status, code } = extractErrorMeta(err);
  if (status !== undefined) {
    if (status === 500 || status === 502 || status === 503) return true;
    if (status >= 400 && status < 500) return false;
  }
  if (code !== undefined) {
    if (
      code === "fetch-error" ||
      code.endsWith("/fetch-error") ||
      code === "unavailable" ||
      code.endsWith("/unavailable")
    ) {
      return true;
    }
    if (
      code.includes("invalid-argument") ||
      code.includes("permission-denied") ||
      code.includes("unauthenticated") ||
      code.includes("not-found") ||
      code.includes("app-check")
    ) {
      return false;
    }
  }
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  if (/\b(400|401|403|404)\b/.test(msg)) return false;
  return (
    msg.includes("503") ||
    msg.includes("deadline") ||
    msg.includes("unavailable") ||
    msg.includes("fetch-error") ||
    msg.includes("network")
  );
}

async function defaultAskDevice(
  rawText: string,
  checkId: string,
  contractType = "nda",
): Promise<"YES" | "NO" | "UNCLEAR"> {
  const prompt = buildAskDevicePrompt(rawText, checkId, contractType);
  const res = await generate("ask_device", askDeviceModel, prompt, askDeviceParams);
  return parseAskDeviceResponse(res.response.text());
}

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
  contractType = "nda",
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
  const contractType = opts.contractType ?? "nda";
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
  const askDevice =
    opts.askDeviceFn ??
    ((rawText: string, checkId: string) => defaultAskDevice(rawText, checkId, contractType));

  // Any row of a clause carries its heading and injection flag.
  const scrMap = new Map(opts.scrClauses.map((c) => [c.clauseId, c]));
  let getClauseCount = 0;
  let askDeviceCount = 0;

  const initialPayload = buildScrPayload(opts.scrClauses, opts.mode, opts.perspective);
  const initialGuard = guardOutboundText(
    initialPayload,
    opts.knownSecrets,
    canary,
    MAX_SCR_PAYLOAD_BYTES,
  );
  if (!initialGuard.allowed) {
    receipt.totalCanaryHits += initialGuard.canaryHits;
    receipt.entries.push({
      step: "initial_scr",
      bytesSent: 0,
      canaryHits: initialGuard.canaryHits,
      status: "blocked",
      note: initialGuard.reason,
    });
    opts.onReceipt?.({ ...receipt, entries: [...receipt.entries] });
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
  receipt.entries.push({
    step: "initial_scr",
    bytesSent: initialGuard.bytesSent,
    canaryHits: 0,
    status: "sent",
    note: `SCR for ${clauseCount} clauses (contract bytes only)`,
  });
  if (!opts.deviceReady && opts.mode === "strict") {
    receipt.entries.push({
      step: "agent_tools",
      bytesSent: 0,
      canaryHits: 0,
      status: "local-only",
      note: "Agent tools unavailable: on-device model not ready",
    });
  }
  opts.onReceipt?.({ ...receipt, entries: [...receipt.entries] });

  const deadlineAt = Date.now() + (opts.deadlineMs ?? OVERALL_DEADLINE_MS);
  const perRequestCap = opts.requestTimeoutMs ?? REQUEST_TIMEOUT_MS;
  const noToolsAvailable = !allowAskDevice && !allowGetClause;
  const fallbackModel = opts.fallbackModel ?? CLOUD_FALLBACK_MODEL;
  const strictSystemChars = buildAgentSystemInstruction(
    opts.perspective,
    true,
    contractType,
  ).length;
  const fitsOnDeviceBudget =
    strictSystemChars + initialGuard.safeText.length <= ON_DEVICE_MAX_TOTAL_CHARS;
  const canUseOnDeviceReview = noToolsAvailable && opts.deviceReady && fitsOnDeviceBudget;
  const canFallbackToOnDevice = opts.mode === "strict" && opts.deviceReady && fitsOnDeviceBudget;

  /** Check the cloud or on-device review's claims against the on-device SCR before anything is shown. */
  function finish(rawRisks: unknown, rawInferenceSource?: string): AgentResult {
    const isOnDevice =
      rawInferenceSource === InferenceSource.ON_DEVICE ||
      rawInferenceSource?.toLowerCase() === "on_device";
    const inferenceSource: InferenceSourceType = isOnDevice ? "ON_DEVICE" : "IN_CLOUD";
    receipt.inferenceSource = inferenceSource;
    if (inferenceSource === "ON_DEVICE") {
      receipt.entries.push({
        step: "on_device_review",
        bytesSent: 0,
        canaryHits: 0,
        status: "local-only",
        note: "Reviewed by Gemini Nano on this device",
      });
      opts.onReceipt?.({ ...receipt, entries: [...receipt.entries] });
    }
    const check = verifyReview(rawRisks, {
      scrClauses: opts.scrClauses,
      perspective: opts.perspective,
      entries: receipt.entries,
      contractType,
    });
    if (check.rejected > 0 || check.restored > 0) {
      receipt.entries.push({
        step: "verifier",
        bytesSent: 0,
        canaryHits: 0,
        status: "local-only",
        note: `${check.rejected} cloud claim(s) rejected, ${check.restored} on-device finding(s) restored`,
      });
      opts.onReceipt?.({ ...receipt, entries: [...receipt.entries] });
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
          const args = (call.args ?? {}) as Record<string, unknown>;
          let toolOut: Record<string, unknown>;

          if (call.name === "submit_review") {
            submittedRisks = Array.isArray(args.risks) ? args.risks : [];
            toolOut = { status: "accepted", count: submittedRisks.length };
          } else if (call.name === "get_clause") {
            const clauseId = String(args.clauseId ?? "");
            const meta = scrMap.get(clauseId);
            const maskedText = opts.maskedClauses.get(clauseId);

            if (!allowGetClause) {
              receipt.entries.push({
                step: "get_clause",
                clauseId,
                bytesSent: 0,
                canaryHits: 0,
                status: "blocked",
                note: "Strict mode blocks clause text",
              });
              toolOut = { error: "Strict mode: clause text is disabled." };
            } else if (!meta || !maskedText) {
              toolOut = { error: `Unknown clauseId: ${clauseId}` };
            } else if (meta.injectionFlag) {
              receipt.entries.push({
                step: "get_clause",
                clauseId,
                bytesSent: 0,
                canaryHits: 0,
                status: "blocked",
                note: "Injection flag detected",
              });
              toolOut = { error: "Blocked by Gatekeeper: suspected prompt injection." };
            } else if (getClauseCount >= MAX_GET_CLAUSE) {
              toolOut = { error: `Clause fetch limit (${MAX_GET_CLAUSE}) reached.` };
            } else {
              const guard = guardOutboundText(maskedText, opts.knownSecrets, canary);
              if (!guard.allowed) {
                receipt.totalCanaryHits += guard.canaryHits;
                receipt.entries.push({
                  step: "get_clause",
                  clauseId,
                  bytesSent: 0,
                  canaryHits: guard.canaryHits,
                  status: "blocked",
                  note: guard.reason,
                });
                toolOut = { error: guard.reason ?? "Blocked by Gatekeeper." };
              } else {
                getClauseCount++;
                receipt.clausesSent++;
                receipt.totalBytesSent += guard.bytesSent;
                receipt.entries.push({
                  step: "get_clause",
                  clauseId,
                  bytesSent: guard.bytesSent,
                  canaryHits: 0,
                  status: "sent",
                  note:
                    guard.redactedCount > 0 ? `Re-masked ${guard.redactedCount} items` : undefined,
                });
                toolOut = { clauseId, maskedText: guard.safeText };
              }
            }
          } else if (call.name === "ask_device") {
            const clauseId = String(args.clauseId ?? "");
            const checkId = String(args.checkId ?? "");
            const meta = scrMap.get(clauseId);
            const rawText = opts.rawClauses.get(clauseId);

            if (!allowAskDevice) {
              toolOut = { answer: "UNCLEAR", note: "On-device model unavailable." };
            } else if (!pack.checkIds.includes(checkId)) {
              toolOut = { error: `Unsupported checkId: ${checkId}` };
            } else if (!rawText) {
              toolOut = { error: `Unknown clauseId: ${clauseId}` };
            } else if (meta?.injectionFlag) {
              receipt.entries.push({
                step: "ask_device",
                clauseId,
                bytesSent: 0,
                canaryHits: 0,
                status: "blocked",
                note: "Injection flag detected",
              });
              toolOut = {
                answer: "UNCLEAR",
                note: "Blocked by Gatekeeper: suspected prompt injection.",
              };
            } else if (askDeviceCount >= MAX_ASK_DEVICE) {
              toolOut = { answer: "UNCLEAR", note: "On-device query limit reached." };
            } else if (Date.now() >= deadlineAt) {
              toolOut = { answer: "UNCLEAR", note: "Overall deadline reached." };
            } else {
              askDeviceCount++;
              const answer = await askDevice(stripCanary(rawText, canary), checkId);
              receipt.entries.push({
                step: "ask_device",
                clauseId,
                bytesSent: 0,
                canaryHits: 0,
                status: "local-only",
                note: `${checkId} -> ${answer}`,
              });
              toolOut = { clauseId, checkId, answer };
            }
          } else {
            toolOut = { error: `Unknown tool: ${call.name}` };
          }

          opts.onReceipt?.({ ...receipt, entries: [...receipt.entries] });
          responseParts.push({
            type: "functionResponse",
            functionResponse: {
              name: call.name,
              response: toolOut,
            },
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
        receipt.entries.push({
          step: "cloud_model_switch",
          bytesSent: 0,
          canaryHits: 0,
          status: "local-only",
          note: `${activeModel} -> ${fallbackModel} (${classifyFallbackReason(err)})`,
        });
        opts.onReceipt?.({ ...receipt, entries: [...receipt.entries] });
        return runWithModel(fallbackModel);
      }

      // When Strict review fails or times out (either 1-shot or multi-turn with ask_device),
      // fall back to on-device Nano directly using ONLY the initial SCR payload (never multi-turn
      // functionCall/functionResponse contents, which the on-device model cannot parse).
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
      receipt.entries.push({
        step: "cloud_fallback",
        bytesSent: 0,
        canaryHits: 0,
        status: "local-only",
        note: err instanceof Error ? err.message : String(err),
      });
      opts.onReceipt?.({ ...receipt, entries: [...receipt.entries] });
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
