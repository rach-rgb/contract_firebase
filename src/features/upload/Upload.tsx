import { useState, type DragEvent } from "react";
import type { NdaGateResult } from "@/core/clauses";
import type { PrivacyMode } from "@/core/gatekeeper";
import type { Perspective } from "@/features/analysis/agent";
import { Callout } from "@/components/Callout";
import { contractTypes } from "@/infra/config";
import { ContractTabs } from "./ContractTabs";

const PERSPECTIVES: { id: Perspective; label: string }[] = [
  { id: "MUTUAL", label: "Mutual" },
  { id: "DISCLOSING", label: "Disclosing" },
  { id: "RECEIVING", label: "Receiving" },
];

export function Upload({
  maxKb,
  pdfMb,
  pdfPages,
  imageMb,
  contractType,
  perspective,
  privacyMode,
  deviceReady,
  ambiguousGate,
  onProceedAmbiguous,
  onDismissAmbiguous,
  onContractType,
  onPerspective,
  onPrivacyMode,
  onFile,
  onSample,
}: {
  maxKb: number;
  pdfMb: number;
  pdfPages: number;
  imageMb: number;
  contractType: string;
  perspective: Perspective;
  privacyMode: PrivacyMode;
  deviceReady: boolean;
  ambiguousGate: NdaGateResult | null;
  onProceedAmbiguous: () => void;
  onDismissAmbiguous: () => void;
  onContractType: (id: string) => void;
  onPerspective: (p: Perspective) => void;
  onPrivacyMode: (m: PrivacyMode) => void;
  onFile: (file: File | undefined) => void;
  onSample: () => void;
}) {
  const [over, setOver] = useState(false);
  const drag = (e: DragEvent, on: boolean) => {
    e.preventDefault();
    setOver(on);
  };
  const type = contractTypes.types.find((t) => t.id === contractType) ?? contractTypes.types[0];
  return (
    <>
      <h1>What kind of contract are you checking?</h1>
      {ambiguousGate && (
        <Callout kind="warn" title="This document might not be a standard NDA.">
          {ambiguousGate.warnings.length > 0
            ? ambiguousGate.warnings.join(" ")
            : "Few NDA-specific clauses were detected."}{" "}
          <button type="button" className="btn text" onClick={onProceedAmbiguous}>
            Analyze anyway
          </button>{" "}
          <button type="button" className="btn text" onClick={onDismissAmbiguous}>
            Dismiss
          </button>
        </Callout>
      )}
      <p className="lead">
        Pick the matching tab, then add the file. It is read inside this tab. Before anything is
        sent, you’ll see exactly what the cloud will receive.
      </p>
      <ContractTabs value={contractType} onChange={onContractType} />
      <div className="upload-opts">
        <div>
          <span className="opt-label">We are</span>
          <div className="seg" role="group" aria-label="Our perspective">
            {PERSPECTIVES.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={perspective === p.id}
                onClick={() => onPerspective(p.id)}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <span className="opt-label">Cloud privacy mode</span>
          <div className="seg" role="group" aria-label="Cloud privacy mode">
            <button
              type="button"
              aria-pressed={privacyMode === "standard"}
              disabled={!deviceReady}
              title={
                deviceReady
                  ? "Send SCR + flagged masked clauses on request"
                  : "Requires on-device AI for entity masking"
              }
              onClick={() => onPrivacyMode("standard")}
            >
              Standard
            </button>
            <button
              type="button"
              aria-pressed={privacyMode === "strict"}
              onClick={() => onPrivacyMode("strict")}
            >
              Strict (SCR only)
            </button>
          </div>
          {!deviceReady && (
            <p className="opt-hint">
              On-device AI unavailable — Strict mode enforced (no clause text leaves this tab).
            </p>
          )}
        </div>
      </div>
      <div className="folder">
        <div>
          <label
            className={`drop ${over ? "over" : ""}`}
            onDragOver={(e) => drag(e, true)}
            onDragLeave={(e) => drag(e, false)}
            onDrop={(e) => {
              drag(e, false);
              onFile(e.dataTransfer.files[0]);
            }}
          >
            <input
              type="file"
              accept=".txt,.md,.markdown,text/plain,text/markdown,.pdf,application/pdf,.jpg,.jpeg,image/jpeg"
              onChange={(e) => {
                onFile(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            <strong>Drop a text, PDF or JPG file here, or choose one</strong>
            <span>
              .txt/.md up to {maxKb} KB, a PDF up to {pdfMb} MB and {pdfPages} pages, or a JPG up to{" "}
              {imageMb} MB. Scans and photos are read with on-device OCR (English).
            </span>
          </label>
          <div className="upload-foot">
            <span>No file handy?</span>
            <button className="btn line" onClick={onSample}>
              Try a sample NDA
            </button>
          </div>
        </div>
        <aside className="covers" aria-label={`What the ${type.label} check covers`}>
          <h2>What the {type.label} check covers</h2>
          <ul>
            {type.checklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          <p>Other contract types are coming. Until then, their tabs stay locked.</p>
        </aside>
      </div>
    </>
  );
}
