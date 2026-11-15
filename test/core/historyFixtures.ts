import type { HistoryEntry } from "@/core/types";

export const entry = (i: number, findings = 6): HistoryEntry => ({
  id: `id${i}`,
  title: `Contract ${i}`,
  contractType: "nda",
  date: "2026-11-1" + (i % 10),
  source: i % 2 ? "cloud" : "on-device",
  maskCount: 9,
  counts: { HIGH: 2, MEDIUM: 3, LOW: 1 },
  summary: "[PARTY_1] and [PARTY_2] exchange information. ".repeat(12),
  findings: Array.from({ length: findings }, (_, k) => ({
    severity: (["HIGH", "MEDIUM", "LOW"] as const)[k % 3],
    clauseRef: `§${k}`,
    issue: "Fixed [AMOUNT_1] damages with no proof of loss, plus a long tail of words. ".repeat(3),
    suggestion: "Replace with actual damages or add a cap. ".repeat(3),
  })),
});
