import {
  FunctionCallingMode,
  type Content,
  type FunctionCall,
  type GenerateContentRequest,
  type Part,
} from "firebase/ai";
import { generate, type GenerateResult, type Generator } from "@/infra/modelCalls";
import { askDeviceModel, createAgentModel } from "@/infra/firebase";
import { askDeviceParams, buildAgentDeclarations, type Perspective } from "@/infra/modelParams";
import { CLOUD_FALLBACK_MODEL, CLOUD_MODEL, playbook, scr } from "@/infra/config";
import type { Analysis, CloudFallbackReason, Risk, RiskEvidence, Severity } from "@/core/types";
import type { ScrClause } from "@/core/clauses";
import {
  createCanary,
  guardOutboundText,
  type PrivacyMode,
  type PrivacyReceipt,
  type PrivacyReceiptEntry,
} from "@/core/gatekeeper";

export type { Perspective };

export interface AgentOptions {
  scrClauses: ScrClause[];
  maskedClauses: Map<string, string>;
  rawClauses: Map<string, string>;
  knownSecrets: Iterable<string>;
  mode: PrivacyMode;
  perspective: Perspective;
  deviceReady: boolean;
  createModel?: (opts: {
    allowGetClause: boolean;
    allowAskDevice: boolean;
    perspective?: Perspective;
    allowedFunctionNames?: string[];
    model?: string;
  }) => Generator<GenerateResult>;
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
const VALID_SEVERITIES = new Set<Severity>(["HIGH", "MEDIUM", "LOW"]);

function byteLen(s: string): number {
  return new TextEncoder().encode(s).byteLength;
}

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

/** Detect HTTP 429 quota/rate-limit errors via SDK customErrorData.status first, then message text. */
export function isQuotaError(err: unknown): boolean {
  if (err && typeof err === "object") {
    const e = err as { customErrorData?: { status?: number }; status?: number };
    if (e.customErrorData?.status === 429 || e.status === 429) return true;
  }
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    /\b429\b/.test(msg) ||
    msg.includes("quota") ||
    msg.includes("rate-limit") ||
    msg.includes("rate limit")
  );
}

/** Detect client or server timeout errors. */
export function isTimeoutError(err: unknown): boolean {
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
): Promise<"YES" | "NO" | "UNCLEAR"> {
  const prompt = `Answer ONLY with JSON {"answer":"YES"|"NO"|"UNCLEAR"}. Does this NDA clause satisfy "${checkId}"?\n\nClause:\n${rawText.slice(0, 3000)}`;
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
  const needsVerification = scrClauses.some((c) => c.severity === "HIGH" || c.confidence === "LOW");
  return needsVerification ? usable : undefined;
}

/** Verify claimed evidence against actual executed tool calls in PrivacyReceipt; clamp to "SCR" if unverified. */
export function verifyEvidenceAgainstReceipt(
  claimed: unknown,
  clauseId: string,
  entries: PrivacyReceiptEntry[],
): RiskEvidence {
  const val = String(claimed ?? "SCR");
  if (val === "ask_device") {
    const ok = entries.some(
      (e) => e.step === "ask_device" && e.status === "local-only" && e.clauseId === clauseId,
    );
    return ok ? "ask_device" : "SCR";
  }
  if (val === "get_clause") {
    const ok = entries.some(
      (e) => e.step === "get_clause" && e.status === "sent" && e.clauseId === clauseId,
    );
    return ok ? "get_clause" : "SCR";
  }
  return "SCR";
}

function playbookPosition(issueCode: string, perspective: Perspective): string | undefined {
  const entry = (playbook as Record<string, Record<string, string>>)[issueCode];
  if (!entry) return undefined;
  const col = perspective === "MUTUAL" ? "standard" : perspective;
  return entry[col] ?? entry.standard;
}

function normalizeSubmittedRisks(
  rawRisks: unknown,
  perspective: Perspective,
  entries: PrivacyReceiptEntry[],
): Risk[] {
  if (!Array.isArray(rawRisks)) return [];
  const out: Risk[] = [];
  for (const r of rawRisks) {
    if (!r || typeof r !== "object") continue;
    const item = r as Record<string, unknown>;
    const sev = String(item.severity ?? "MEDIUM").toUpperCase() as Severity;
    if (!VALID_SEVERITIES.has(sev)) continue;
    const issue = typeof item.issue === "string" ? item.issue.trim() : "";
    if (!issue) continue;
    const clauseId = typeof item.clauseId === "string" ? item.clauseId.trim() : "";
    const issueCode = typeof item.issueCode === "string" ? item.issueCode.trim() : "";
    const modelSuggestion =
      typeof item.suggestion === "string" && item.suggestion.trim()
        ? item.suggestion.trim()
        : undefined;
    const suggestion = playbookPosition(issueCode, perspective) ?? modelSuggestion;
    const evidence = verifyEvidenceAgainstReceipt(item.evidence, clauseId, entries);
    out.push({
      clauseRef: typeof item.clauseRef === "string" ? item.clauseRef : clauseId || undefined,
      severity: sev,
      issue,
      suggestion,
      evidence,
    });
  }
  const rank: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/** Build a fallback Analysis directly from the on-device SCR when cloud agent fails. */
export function buildScrFallbackAnalysis(
  scrClauses: ScrClause[],
  perspective: Perspective = "MUTUAL",
  fallbackReason?: CloudFallbackReason,
): Analysis {
  const risks: Risk[] = scrClauses
    .filter((c) => c.severity !== "NONE" && c.issueCode !== "NONE")
    .map((c) => ({
      clauseRef: c.heading,
      severity: c.severity as Severity,
      issue: `${c.issueCode.replace(/_/g, " ")} detected in ${c.clauseType} clause.`,
      suggestion: playbookPosition(c.issueCode, perspective),
      evidence: "SCR",
    }));

  const rank: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  risks.sort((a, b) => rank[a.severity] - rank[b.severity]);

  const issueLabel = risks.length === 1 ? "potential issue" : "potential issues";
  return {
    source: "on-device",
    summary: `On-device screening reviewed ${scrClauses.length} clauses and flagged ${risks.length} ${issueLabel}.`,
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
  const canary = createCanary();
  const receipt: PrivacyReceipt = {
    mode: opts.mode,
    totalBytesSent: 0,
    totalCanaryHits: 0,
    clausesSent: 0,
    totalClauses: opts.scrClauses.length,
    entries: [],
  };

  const allowGetClause = opts.mode === "standard";
  const allowAskDevice = opts.deviceReady;
  const factory = opts.createModel ?? createAgentModel;
  const askDevice = opts.askDeviceFn ?? defaultAskDevice;

  const scrMap = new Map(opts.scrClauses.map((c) => [c.clauseId, c]));
  let getClauseCount = 0;
  let askDeviceCount = 0;

  const initialPayload = JSON.stringify({
    perspective: opts.perspective,
    mode: opts.mode,
    clauses: opts.scrClauses.map((c) => ({
      clauseId: c.clauseId,
      ...(opts.mode === "strict" ? {} : { heading: c.heading }),
      clauseType: c.clauseType,
      issueCode: c.issueCode,
      severity: c.severity,
      confidence: c.confidence,
      injectionFlag: c.injectionFlag,
    })),
  });

  const initialGuard = guardOutboundText(initialPayload, opts.knownSecrets, canary, 16384);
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
    return { analysis: buildScrFallbackAnalysis(opts.scrClauses, opts.perspective), receipt };
  }

  receipt.totalBytesSent += initialGuard.bytesSent;
  receipt.entries.push({
    step: "initial_scr",
    bytesSent: initialGuard.bytesSent,
    canaryHits: 0,
    status: "sent",
    note: `SCR for ${opts.scrClauses.length} clauses (contract bytes only)`,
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

  async function runWithModel(activeModel: string): Promise<AgentResult | null> {
    const model = factory({
      allowGetClause,
      allowAskDevice,
      perspective: opts.perspective,
      model: activeModel,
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
            tools: [
              { functionDeclarations: buildAgentDeclarations({ allowGetClause, allowAskDevice }) },
            ],
            toolConfig: {
              functionCallingConfig: {
                mode: FunctionCallingMode.ANY,
                ...(allowedFunctionNames ? { allowedFunctionNames } : {}),
              },
            },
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
      if (noToolsAvailable) {
        const res = await callAgentWithRetry();
        const finishReason = res.response.candidates?.[0]?.finishReason;
        const calls = res.response.functionCalls?.() ?? [];
        let rawRisks: unknown = undefined;
        if (calls[0]?.name === "submit_review") {
          rawRisks = (calls[0].args as Record<string, unknown> | undefined)?.risks;
        } else {
          let parsed: { risks?: unknown };
          try {
            parsed = JSON.parse(res.response.text()) as { risks?: unknown };
          } catch (parseErr) {
            if (finishReason === "MAX_TOKENS") {
              throw new Error(
                "MAX_TOKENS: Cloud output exceeded maxOutputTokens before completing JSON.",
              );
            }
            throw parseErr;
          }
          rawRisks = parsed.risks;
        }
        const risks = normalizeSubmittedRisks(rawRisks, opts.perspective, receipt.entries);
        return {
          analysis: {
            source: "cloud",
            summary: `Hybrid agent reviewed ${opts.scrClauses.length} clauses via SCR (${receipt.totalBytesSent} bytes sent).`,
            risks,
          },
          receipt,
        };
      }

      const forcedFirstTurn = shouldForceVerificationTurn(
        opts.scrClauses,
        allowAskDevice,
        allowGetClause,
      );

      for (let turn = 0; turn < MAX_TURNS; turn++) {
        if (Date.now() >= deadlineAt) break;

        const allowed = turn === 0 ? forcedFirstTurn : ["submit_review"];
        const res = await callAgentWithRetry(allowed);
        const modelContent = res.response.candidates?.[0]?.content;
        if (modelContent) contents.push(modelContent);

        const calls: FunctionCall[] = res.response.functionCalls?.() ?? [];
        if (calls.length === 0) break;

        const responseParts: Part[] = [];
        let submittedRisks: Risk[] | null = null;

        for (const call of calls) {
          const args = (call.args ?? {}) as Record<string, unknown>;
          let toolOut: Record<string, unknown>;

          if (call.name === "submit_review") {
            submittedRisks = normalizeSubmittedRisks(args.risks, opts.perspective, receipt.entries);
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
            const rawText = opts.rawClauses.get(clauseId);

            if (!allowAskDevice) {
              toolOut = { answer: "UNCLEAR", note: "On-device model unavailable." };
            } else if (!scr.checkIds.includes(checkId)) {
              toolOut = { error: `Unsupported checkId: ${checkId}` };
            } else if (!rawText) {
              toolOut = { error: `Unknown clauseId: ${clauseId}` };
            } else if (askDeviceCount >= MAX_ASK_DEVICE) {
              toolOut = { answer: "UNCLEAR", note: "On-device query limit reached." };
            } else if (Date.now() >= deadlineAt) {
              toolOut = { answer: "UNCLEAR", note: "Overall deadline reached." };
            } else {
              askDeviceCount++;
              const answer = await askDevice(rawText, checkId);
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
          return {
            analysis: {
              source: "cloud",
              summary: `Hybrid agent reviewed ${opts.scrClauses.length} clauses (${receipt.clausesSent} masked clauses inspected in cloud, ${byteLen(initialGuard.safeText) > 0 ? receipt.totalBytesSent : 0} bytes sent).`,
              risks: submittedRisks,
            },
            receipt,
          };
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
        analysis: buildScrFallbackAnalysis(opts.scrClauses, opts.perspective, fallbackReason),
        receipt,
      };
    }
  }

  const result = await runWithModel(CLOUD_MODEL);
  if (result) return result;

  receipt.fallbackReason = "error";
  return {
    analysis: buildScrFallbackAnalysis(opts.scrClauses, opts.perspective, "error"),
    receipt,
  };
}
