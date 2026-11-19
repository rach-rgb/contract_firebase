import { useState, type DragEvent } from "react";
import type { NdaGateResult } from "@/core/contractGate";
import type { PrivacyMode } from "@/core/gatekeeper";
import type { Perspective } from "@/core/enums";
import { Callout } from "@/components/Callout";
import { MODE_TEXT, modeInSentence } from "@/core/uiText";
import { contractTypes } from "@/infra/config";
import { ContractTabs } from "./ContractTabs";

const DEFAULT_PERSPECTIVES: { id: Perspective; label: string }[] = [
  { id: "MUTUAL", label: "Mutual" },
  { id: "DISCLOSING", label: "Disclosing" },
  { id: "RECEIVING", label: "Receiving" },
];

const PERSPECTIVES_BY_TYPE: Record<string, { id: Perspective; label: string }[]> = {
  nda: DEFAULT_PERSPECTIVES,
  msa: [
    { id: "MUTUAL", label: "Mutual" },
    { id: "DISCLOSING", label: "Customer" },
    { id: "RECEIVING", label: "Provider" },
  ],
};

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
  const perspectives = PERSPECTIVES_BY_TYPE[contractType] ?? DEFAULT_PERSPECTIVES;
  const sampleLabel = type.id === "nda" ? "NDA" : type.label.toLowerCase();
  return (
    <>
      <h1>Check a contract</h1>
      {ambiguousGate && (
        <Callout kind="warn" title={`This document might not be a standard ${type.label}.`}>
          {ambiguousGate.warnings.length > 0
            ? ambiguousGate.warnings.join(" ")
            : `Few ${type.label}-specific clauses were detected.`}{" "}
          <button type="button" className="btn text" onClick={onProceedAmbiguous}>
            Analyze anyway
          </button>{" "}
          <button type="button" className="btn text" onClick={onDismissAmbiguous}>
            Dismiss
          </button>
        </Callout>
      )}
      <p className="lead">
        Choose the contract type and add your file.
        <br />
        Before anything is sent, you check which names, numbers and amounts are hidden.
      </p>
      <ContractTabs value={contractType} onChange={onContractType} />
      <div className="upload-opts">
        <div>
          <span className="opt-label">Our role</span>
          <div className="seg" role="group" aria-label="Our role">
            {perspectives.map((p) => (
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
          <span className="opt-label">What can the online AI read?</span>
          <div className="seg" role="group" aria-label="What can the online AI read?">
            <button
              type="button"
              aria-pressed={privacyMode === "strict"}
              title={MODE_TEXT.strict.tip}
              onClick={() => onPrivacyMode("strict")}
            >
              {MODE_TEXT.strict.name}
            </button>
            <button
              type="button"
              aria-pressed={privacyMode === "standard"}
              disabled={!deviceReady}
              title={
                deviceReady
                  ? MODE_TEXT.standard.tip
                  : "Not available: this device can't run private analysis"
              }
              onClick={() => onPrivacyMode("standard")}
            >
              {MODE_TEXT.standard.name}
            </button>
          </div>
          <p className="opt-hint">
            {deviceReady
              ? MODE_TEXT[privacyMode].summary
              : `Using ${modeInSentence("strict")} because this device can't run private analysis.`}
          </p>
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
            <strong>Drop a file here or choose one</strong>
            <span>
              Text up to {maxKb} KB, PDF up to {pdfMb} MB ({pdfPages} pages) or JPG up to {imageMb}{" "}
              MB. Scans and photos are read on this device (English only).
            </span>
          </label>
          <div className="upload-foot">
            <span>No file handy?</span>
            <button className="btn line" onClick={onSample}>
              Try a sample {sampleLabel}
            </button>
          </div>
        </div>
        <aside className="covers" aria-label={`What the ${type.label} check covers`}>
          <h2>What we check</h2>
          <ul>
            {type.checklist.map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </aside>
      </div>
    </>
  );
}
