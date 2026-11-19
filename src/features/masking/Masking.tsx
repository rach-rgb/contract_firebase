import { WHERE } from "@/core/uiText";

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
  /** Shown while reading the file, before hiding has progress (PDF pages, OCR). */
  note: string;
  onCancel: () => void;
}) {
  const doneLines = total ? Math.round((done / total) * LINE_COUNT) : 0;
  return (
    <>
      <h1>Hiding sensitive info {WHERE.device.sentence}</h1>
      <p className="lead">
        Names, numbers and amounts are being replaced with labels.
        <br />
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
