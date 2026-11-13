import { useState, type DragEvent } from "react";

export function Upload({
  maxKb,
  pdfMb,
  pdfPages,
  onFile,
  onSample,
}: {
  maxKb: number;
  pdfMb: number;
  pdfPages: number;
  onFile: (file: File | undefined) => void;
  onSample: () => void;
}) {
  const [over, setOver] = useState(false);
  const drag = (e: DragEvent, on: boolean) => {
    e.preventDefault();
    setOver(on);
  };
  return (
    <>
      <h1>Upload the NDA you want checked</h1>
      <p className="lead">
        The file is read inside this tab. Before anything is sent, you’ll see exactly what the cloud
        will receive.
      </p>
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
          accept=".txt,text/plain,.pdf,application/pdf"
          onChange={(e) => {
            onFile(e.target.files?.[0]);
            e.target.value = "";
          }}
        />
        <strong>Drop a .txt or PDF file here, or choose one</strong>
        <span>
          Text up to {maxKb} KB, or a PDF up to {pdfMb} MB and {pdfPages} pages. Scanned pages are
          read with on-device OCR (English).
        </span>
      </label>
      <div className="upload-foot">
        <span>No file handy?</span>
        <button className="btn line" onClick={onSample}>
          Try a sample NDA
        </button>
      </div>
    </>
  );
}
