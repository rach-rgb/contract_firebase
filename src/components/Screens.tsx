import { useState, type DragEvent } from "react";

export function Callout({
  kind,
  title,
  children,
}: {
  kind: "warn" | "err" | "info";
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`callout ${kind}`} role={kind === "info" ? undefined : "alert"}>
      <strong>{title}</strong>
      {children}
    </div>
  );
}

export function Unsupported({ reason }: { reason: string }) {
  const [copied, setCopied] = useState(false);
  async function copy() {
    try {
      await navigator.clipboard.writeText(location.href);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }
  return (
    <>
      <h1>This browser can’t mask on your device</h1>
      <p className="lead">
        Masking runs on your computer so the original contract never leaves it. We don’t offer a
        cloud fallback for masking, so without on-device AI there is no safe way to continue.
      </p>
      <ul className="reqs">
        <li>
          <span className="mark no" aria-hidden="true" />
          <span>{reason}</span>
        </li>
        <li>
          <span className="mark ok" aria-hidden="true" />
          <span>Use Chrome 139 or later on Windows, macOS, Linux or ChromeOS.</span>
        </li>
        <li>
          <span className="mark ok" aria-hidden="true" />
          <span>Phones and tablets aren’t supported yet.</span>
        </li>
      </ul>
      <div className="actions">
        <button className="btn" onClick={copy}>
          {copied ? "Link copied" : "Copy page link"}
        </button>
      </div>
    </>
  );
}

export function Setup({
  blockedNote,
  downloading,
  onStart,
}: {
  blockedNote: string | null;
  downloading: number | null;
  onStart: () => void;
}) {
  return (
    <>
      <h1>Get the on-device model ready</h1>
      <p className="lead">
        Chrome downloads Gemini Nano once, then keeps it.{" "}
        <strong>Your contract is never uploaded for this step.</strong> It can take a few minutes on
        a slow connection.
      </p>
      {blockedNote && (
        <Callout kind="warn" title="Setup is not finished">
          {blockedNote}
        </Callout>
      )}
      {downloading === null ? (
        <div className="actions">
          <button className="btn" disabled={!!blockedNote} onClick={onStart}>
            Download model
          </button>
        </div>
      ) : (
        <div className="dl" role="group" aria-label="Download progress">
          <div className="dl-top">
            <span>{downloading >= 1 ? "Model ready" : "Downloading model"}</span>
            <span>{Math.round(downloading * 100)}%</span>
          </div>
          <div
            className="track"
            role="progressbar"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(downloading * 100)}
          >
            <i style={{ width: `${downloading * 100}%` }} />
          </div>
        </div>
      )}
    </>
  );
}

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

const LINE_COUNT = 15;
// Fixed pseudo-random line shapes so the sweep looks the same on every run.
const LINES = (() => {
  let s = 7;
  const r = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  return Array.from({ length: LINE_COUNT }, () =>
    Array.from({ length: 3 + Math.floor(r() * 3) }, () => ({
      w: 36 + Math.floor(r() * 120),
      redact: r() > 0.62,
    })),
  );
})();

export function Masking({
  done,
  total,
  note,
  onCancel,
}: {
  done: number;
  total: number;
  /** Shown while reading the file, before masking has progress (PDF pages, OCR). */
  note: string;
  onCancel: () => void;
}) {
  const doneLines = total ? Math.round((done / total) * LINE_COUNT) : 0;
  return (
    <>
      <h1>Masking on this device</h1>
      <p className="lead">
        Names, numbers and amounts are being swapped for placeholders.{" "}
        <strong>Nothing leaves this computer during this step.</strong>
      </p>
      <div className="sweep" aria-hidden="true">
        {LINES.map((line, i) => (
          <div key={i} className={`ln ${i < doneLines ? "done" : i === doneLines ? "cur" : ""}`}>
            {line.map((w, j) => (
              <i key={j} className={w.redact ? "r" : ""} style={{ width: w.w }} />
            ))}
          </div>
        ))}
      </div>
      <div className="sweep-meta">
        <p role="status">
          {total ? `Part ${Math.min(done + 1, total)} of ${total}` : note || "Starting…"}
        </p>
        <button className="btn line" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  );
}

export function Analyzing({
  fallback,
  done,
  total,
}: {
  fallback: boolean;
  done: number;
  total: number;
}) {
  if (!fallback) {
    return (
      <>
        <h1>Analyzing the masked text</h1>
        <p className="lead">
          Gemini is reading the version you approved. It sees placeholders, never the real names or
          numbers.
        </p>
        <div className="dl">
          <div className="dl-top">
            <span role="status">Waiting for Gemini</span>
          </div>
          <div className="track cloud ind">
            <i />
          </div>
        </div>
      </>
    );
  }
  const pct = total ? (done / total) * 100 : 0;
  return (
    <>
      <h1>The cloud didn’t reply, so we’re analyzing on your device</h1>
      <p className="lead">
        This quick analysis is shorter and less thorough. It runs in parts, and{" "}
        <strong>nothing more is sent.</strong>
      </p>
      <div className="dl">
        <div className="dl-top">
          <span role="status">
            {total ? `Reading part ${Math.min(done + 1, total)} of ${total}` : "Starting…"}
          </span>
          <span>{Math.round(pct)}%</span>
        </div>
        <div className="track">
          <i style={{ width: `${pct}%` }} />
        </div>
      </div>
    </>
  );
}
