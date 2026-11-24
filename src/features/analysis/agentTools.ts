import type { FunctionCall } from "firebase/ai";
import { generate } from "@/infra/modelCalls";
import { askDeviceModel } from "@/infra/firebase";
import { askDeviceParams, buildAskDevicePrompt } from "@/infra/modelParams";
import { DOC_CLAUSE_ID, type ScrClause } from "@/core/clauses";
import { guardOutboundText, stripCanary } from "@/core/gatekeeper";
import type { ContractPack } from "@/core/packs";
import type { ReceiptLog } from "./receiptLog";

const MAX_GET_CLAUSE = 4;
const MAX_ASK_DEVICE = 3;

export type AskDeviceAnswer = "YES" | "NO" | "UNCLEAR";
/** One on-device answer to a check, kept so the Verifier can act on it. */
export interface CheckAnswer {
  clauseId: string;
  checkId: string;
  answer: AskDeviceAnswer;
}

export type AskDeviceFn = (
  rawText: string,
  checkId: string,
  timeoutMs?: number,
) => Promise<AskDeviceAnswer>;

/** Everything the browser-local tools need; shared by all tool calls of one agent run. */
export interface ToolContext {
  scrMap: Map<string, ScrClause>;
  maskedClauses: Map<string, string>;
  rawClauses: Map<string, string>;
  /** A list, not an iterator: every get_clause call checks against all of it. */
  knownSecrets: readonly string[];
  canary: string;
  pack: ContractPack;
  allowGetClause: boolean;
  allowAskDevice: boolean;
  askDevice: AskDeviceFn;
  deadlineAt: number;
  log: ReceiptLog;
  /** Calls made so far in this run; the tools enforce their limits against these. */
  used: { getClause: number; askDevice: number };
  /** Every answer the device gave in this run. */
  checkAnswers: CheckAnswer[];
}

export interface ToolOutcome {
  response: Record<string, unknown>;
  /** Set by submit_review: the risks the model submitted. */
  submittedRisks?: unknown[];
}

/** Parse structured or plain-text ask_device output without substring false-positives (e.g. "NONE"). */
export function parseAskDeviceResponse(raw: string): AskDeviceAnswer {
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

/** Ask the on-device model one yes/no question about a raw clause. */
export async function defaultAskDevice(
  rawText: string,
  checkId: string,
  contractType: string,
  timeoutMs?: number,
): Promise<AskDeviceAnswer> {
  const prompt = buildAskDevicePrompt(rawText, checkId, contractType);
  const res = await generate(
    "ask_device",
    askDeviceModel,
    prompt,
    askDeviceParams,
    timeoutMs !== undefined ? { timeout: timeoutMs } : undefined,
  );
  return parseAskDeviceResponse(res.response.text());
}

function getClause(args: Record<string, unknown>, ctx: ToolContext): ToolOutcome {
  const { log } = ctx;
  const clauseId = String(args.clauseId ?? "");
  const meta = ctx.scrMap.get(clauseId);
  const maskedText = ctx.maskedClauses.get(clauseId);
  const blocked = (note: string | undefined, canaryHits = 0) =>
    log.record({
      step: "get_clause",
      clauseId,
      bytesSent: 0,
      canaryHits,
      status: "blocked",
      note,
    });

  if (!ctx.allowGetClause) {
    blocked("Strict mode blocks clause text");
    return { response: { error: "Strict mode: clause text is disabled." } };
  }
  if (clauseId === DOC_CLAUSE_ID) {
    return { response: { error: "DOC represents the whole document, not a single clause." } };
  }
  if (!meta || !maskedText) return { response: { error: `Unknown clauseId: ${clauseId}` } };
  if (meta.injectionFlag) {
    blocked("Injection flag detected");
    return { response: { error: "Blocked by Gatekeeper: suspected prompt injection." } };
  }
  if (ctx.used.getClause >= MAX_GET_CLAUSE) {
    return { response: { error: `Clause fetch limit (${MAX_GET_CLAUSE}) reached.` } };
  }

  const guard = guardOutboundText(maskedText, ctx.knownSecrets, ctx.canary);
  if (!guard.allowed) {
    log.receipt.totalCanaryHits += guard.canaryHits;
    blocked(guard.reason, guard.canaryHits);
    return { response: { error: guard.reason ?? "Blocked by Gatekeeper." } };
  }
  ctx.used.getClause++;
  log.receipt.clausesSent++;
  log.receipt.totalBytesSent += guard.bytesSent;
  log.record({
    step: "get_clause",
    clauseId,
    bytesSent: guard.bytesSent,
    canaryHits: 0,
    status: "sent",
    note: guard.redactedCount > 0 ? `Re-masked ${guard.redactedCount} items` : undefined,
  });
  return { response: { clauseId, maskedText: guard.safeText } };
}

async function askDevice(args: Record<string, unknown>, ctx: ToolContext): Promise<ToolOutcome> {
  const clauseId = String(args.clauseId ?? "");
  const checkId = String(args.checkId ?? "");
  const meta = ctx.scrMap.get(clauseId);
  const rawText = ctx.rawClauses.get(clauseId);

  if (!ctx.allowAskDevice) {
    return { response: { answer: "UNCLEAR", note: "On-device model unavailable." } };
  }
  if (!ctx.pack.checkIds.includes(checkId)) {
    return { response: { error: `Unsupported checkId: ${checkId}` } };
  }
  if (clauseId === DOC_CLAUSE_ID) {
    return {
      response: {
        answer: "UNCLEAR",
        note: "DOC represents the whole document, not a single clause.",
      },
    };
  }
  if (!rawText) return { response: { error: `Unknown clauseId: ${clauseId}` } };
  if (meta?.injectionFlag) {
    ctx.log.record({
      step: "ask_device",
      clauseId,
      bytesSent: 0,
      canaryHits: 0,
      status: "blocked",
      note: "Injection flag detected",
    });
    return {
      response: {
        answer: "UNCLEAR",
        note: "Blocked by Gatekeeper: suspected prompt injection.",
      },
    };
  }
  if (ctx.used.askDevice >= MAX_ASK_DEVICE) {
    return { response: { answer: "UNCLEAR", note: "On-device query limit reached." } };
  }
  const remaining = ctx.deadlineAt - Date.now();
  if (remaining <= 0) {
    return { response: { answer: "UNCLEAR", note: "Overall deadline reached." } };
  }

  ctx.used.askDevice++;
  const answer = await ctx.askDevice(stripCanary(rawText, ctx.canary), checkId, remaining);
  ctx.checkAnswers.push({ clauseId, checkId, answer });
  ctx.log.record({
    step: "ask_device",
    clauseId,
    bytesSent: 0,
    canaryHits: 0,
    status: "local-only",
    note: `${checkId} -> ${answer}`,
  });
  return { response: { clauseId, checkId, answer } };
}

/** Run one model-requested tool locally. Every outbound text passes through the Gatekeeper. */
export async function executeTool(call: FunctionCall, ctx: ToolContext): Promise<ToolOutcome> {
  const args = (call.args ?? {}) as Record<string, unknown>;
  switch (call.name) {
    case "submit_review": {
      const submittedRisks = Array.isArray(args.risks) ? args.risks : [];
      return { response: { status: "accepted", count: submittedRisks.length }, submittedRisks };
    }
    case "get_clause":
      return getClause(args, ctx);
    case "ask_device":
      return askDevice(args, ctx);
    default:
      return { response: { error: `Unknown tool: ${call.name}` } };
  }
}
