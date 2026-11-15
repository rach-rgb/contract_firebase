import { useState, type DragEvent } from "react";
import { contractTypes } from "@/infra/config";
import { ContractTabs } from "./ContractTabs";

export function Upload({
  maxKb,
  pdfMb,
  pdfPages,
  imageMb,
  contractType,
  onContractType,
  onFile,
  onSample,
}: {
  maxKb: number;
  pdfMb: number;
  pdfPages: number;
  imageMb: number;
  contractType: string;
  onContractType: (id: string) => void;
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
      <p className="lead">
        Pick the matching tab, then add the file. It is read inside this tab. Before anything is
        sent, you’ll see exactly what the cloud will receive.
      </p>
      <ContractTabs value={contractType} onChange={onContractType} />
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
