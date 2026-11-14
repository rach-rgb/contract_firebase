import type { FunctionCall, Part } from "firebase/ai";
import { generate, type ChatCapable, type ChatSessionLike } from "@/infra/modelCalls";
import { classifyModel, createAgentModel } from "@/infra/firebase";
import { classifyParams } from "@/infra/modelParams";
import { playbook, scr } from "@/infra/config";
import type { Analysis, Risk, Severity } from "@/core/types";
import type { ScrClause } from "@/core/clauses";
import {
  createCanary,
  guardOutboundText,
  type PrivacyMode,
  type PrivacyReceipt,
} from "@/core/gatekeeper";

export type Perspective = "MUTUAL" | "DISCLOSING" | "RECEIVING";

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
    allowedFunctionNames?: string[];
  }) => ChatCapable;
  askDeviceFn?: (rawText: string, checkId: string) => Promise<"YES" | "NO" | "UNCLEAR">;
  onReceipt?: (receipt: PrivacyReceipt) => void;
}

export interface AgentResult {
  analysis: Analysis;
  receipt: PrivacyReceipt;
}

const MAX_TURNS = 4;
const MAX_GET_CLAUSE = 4;
const MAX_ASK_DEVICE = 6;
const VALID_SEVERITIES = new Set<Severity>(["HIGH", "MEDIUM", "LOW"]);

function byteLen(s: string): number {
  return new TextEncoder().encode(s).byteLength;
}

async function defaultAskDevice(
  rawText: string,
  checkId: string,
): Promise<"YES" | "NO" | "UNCLEAR"> {
  const prompt = `Answer ONLY with YES, NO, or UNCLEAR. Does this NDA clause satisfy "${checkId}"?\n\nClause:\n${rawText.slice(0, 3000)}`;
  const res = await generate("classify", classifyModel, prompt, classifyParams);
  const text = res.response.text().trim().toUpperCase();
  if (text.includes("YES")) return "YES";
  if (text.includes("NO")) return "NO";
  return "UNCLEAR";
}

function normalizeSubmittedRisks(rawRisks: unknown): Risk[] {
  if (!Array.isArray(rawRisks)) return [];
  const out: Risk[] = [];
  for (const r of rawRisks) {
    if (!r || typeof r !== "object") continue;
    const item = r as Record<string, unknown>;
    const sev = String(item.severity ?? "MEDIUM").toUpperCase() as Severity;
    if (!VALID_SEVERITIES.has(sev)) continue;
    const issue = typeof item.issue === "string" ? item.issue.trim() : "";
    if (!issue) continue;
    out.push({
      clauseRef: typeof item.clauseRef === "string" ? item.clauseRef : undefined,
      severity: sev,
      issue,
      suggestion: typeof item.suggestion === "string" ? item.suggestion : undefined,
    });
  }
  const rank: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  return out.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/** Build a fallback Analysis directly from the on-device SCR when cloud agent fails. */
export function buildScrFallbackAnalysis(scrClauses: ScrClause[]): Analysis {
  const risks: Risk[] = scrClauses
    .filter((c) => c.severity !== "NONE" && c.issueCode !== "NONE")
    .map((c) => ({
      clauseRef: c.heading,
      severity: c.severity as Severity,
      issue: `${c.issueCode.replace(/_/g, " ")} detected in ${c.clauseType} clause.`,
      suggestion:
        c.issueCode === "PROMPT_INJECTION_DETECTED"
          ? "Suspected prompt injection phrase isolated on-device; review manually."
          : undefined,
    }));

  const rank: Record<Severity, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };
  risks.sort((a, b) => rank[a.severity] - rank[b.severity]);

  return {
    source: "on-device",
    summary: `On-device screening reviewed ${scrClauses.length} clauses and flagged ${risks.length} potential issues.`,
    risks,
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
      heading: c.heading,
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
    return { analysis: buildScrFallbackAnalysis(opts.scrClauses), receipt };
  }

  receipt.totalBytesSent += initialGuard.bytesSent;
  receipt.entries.push({
    step: "initial_scr",
    bytesSent: initialGuard.bytesSent,
    canaryHits: 0,
    status: "sent",
    note: `SCR for ${opts.scrClauses.length} clauses`,
  });
  opts.onReceipt?.({ ...receipt, entries: [...receipt.entries] });

  const model = factory({ allowGetClause, allowAskDevice });
  let chat: ChatSessionLike = model.startChat();
  let nextInput: string | Array<string | Part> = initialGuard.safeText;

  for (let turn = 0; turn < MAX_TURNS; turn++) {
    // On the final turn, try narrowing allowedFunctionNames to submit_review via a fresh ChatSession.
    if (turn === MAX_TURNS - 1 && turn > 0) {
      try {
        const history = await chat.getHistory();
        const finalModel = factory({
          allowGetClause,
          allowAskDevice,
          allowedFunctionNames: ["submit_review"],
        });
        chat = finalModel.startChat({ history });
      } catch {
        // Fall back to existing chat session if history/thoughtSignature transfer is rejected.
      }
    }

    const res = await chat.sendMessage(nextInput);
    const calls: FunctionCall[] = res.response.functionCalls?.() ?? [];
    if (calls.length === 0) break;

    const responseParts: Part[] = [];
    let submittedRisks: Risk[] | null = null;

    for (const call of calls) {
      const args = (call.args ?? {}) as Record<string, unknown>;
      let toolOut: Record<string, unknown>;

      if (call.name === "submit_review") {
        submittedRisks = normalizeSubmittedRisks(args.risks);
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
              note: guard.redactedCount > 0 ? `Re-masked ${guard.redactedCount} items` : undefined,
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
      } else if (call.name === "get_playbook") {
        const issue = String(args.issue ?? "");
        const perspective = String(args.perspective ?? opts.perspective);
        const entry = (playbook as Record<string, Record<string, string>>)[issue];
        receipt.entries.push({
          step: "get_playbook",
          bytesSent: 0,
          canaryHits: 0,
          status: "local-only",
          note: issue,
        });
        toolOut = entry
          ? {
              issue,
              perspective,
              standard: entry.standard,
              guidance: entry[perspective] ?? entry.standard,
            }
          : { error: `No playbook entry for ${issue}` };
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

    // If next turn is the last turn, add an explicit instruction alongside function responses.
    if (turn === MAX_TURNS - 2) {
      nextInput = [
        ...responseParts,
        "Turn limit reached. Call submit_review now with your final findings.",
      ];
    } else {
      nextInput = responseParts;
    }
  }

  return {
    analysis: buildScrFallbackAnalysis(opts.scrClauses),
    receipt,
  };
}
