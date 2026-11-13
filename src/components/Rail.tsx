export type Stage = "setup" | "upload" | "masking" | "review" | "analyzing" | "result";

const CURRENT: Record<Stage, number> = {
  setup: 0,
  upload: 1,
  masking: 2,
  review: 2,
  analyzing: 3,
  result: 4,
};

interface Props {
  stage: Stage;
  /** True while analyzing on the device because the cloud call failed. */
  fallingBack: boolean;
  source: "cloud" | "on-device" | null;
  maskedKb: string | null;
}

const Check = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

export function Rail({ stage, fallingBack, source, maskedKb }: Props) {
  const cur = CURRENT[stage];
  const device =
    (stage === "analyzing" && fallingBack) || (stage === "result" && source === "on-device");

  const steps: { label: string; note: (state: string) => string }[] = [
    { label: "Prepare the model", note: (s) => (s === "done" ? "Ready" : "") },
    { label: "Upload a .txt file", note: (s) => (s === "done" ? "Read in this tab" : "") },
    {
      label: "Mask and review",
      note: (s) =>
        stage === "masking"
          ? "Masking…"
          : stage === "review"
            ? "Waiting for you"
            : s === "done"
              ? "Approved"
              : "",
    },
    {
      label: device ? "Analyze on this device" : "Analyze with Gemini",
      note: (s) =>
        stage === "analyzing"
          ? fallingBack
            ? "Cloud didn’t reply"
            : "Masked text only"
          : s === "done"
            ? source === "on-device"
              ? "Quick analysis"
              : "Done"
            : "",
    },
    { label: "Results", note: (s) => (s === "active" ? "Originals restored here" : "") },
  ];

  const item = (i: number) => {
    const state = cur > i ? "done" : cur === i ? "active" : "";
    return (
      <li
        key={i}
        className={`step ${state}`}
        aria-current={state === "active" ? "step" : undefined}
      >
        <span className="node">{state === "done" ? <Check /> : i + 1}</span>
        <span>
          <b>{steps[i].label}</b>
          <small>{steps[i].note(state)}</small>
        </span>
      </li>
    );
  };

  const mapReady = stage === "review" || stage === "analyzing" || stage === "result";
  const sent = stage === "analyzing" || stage === "result";

  return (
    <aside className="rail" aria-label="Progress">
      <div className="brand">
        <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
          <rect
            x="3"
            y="2"
            width="20"
            height="22"
            rx="2"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
          />
          <rect x="7" y="8" width="12" height="3.5" fill="var(--cloud)" />
          <rect x="7" y="14" width="8" height="2" fill="currentColor" opacity=".5" />
          <rect x="7" y="18" width="10" height="2" fill="currentColor" opacity=".5" />
        </svg>
        NDA Analyzer
      </div>

      <div className="rail-dots" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} className={`${i <= cur ? "on" : ""} ${i === 3 && !device ? "cloud" : ""}`} />
        ))}
      </div>
      <div className="zone">
        <div className="zone-cap">On this device</div>
        <ol className="steps">{[0, 1, 2].map(item)}</ol>
      </div>
      <div className={`zone ${device ? "" : "cloud"}`}>
        <div className="zone-cap">{device ? "On this device, as a fallback" : "In the cloud"}</div>
        <ol className="steps" start={4}>
          {item(3)}
        </ol>
      </div>
      <div className="zone">
        <div className="zone-cap">On this device</div>
        <ol className="steps" start={5}>
          {item(4)}
        </ol>
      </div>

      <details className="ledger" open={typeof window !== "undefined" && window.innerWidth > 900}>
        <summary>Where your data is</summary>
        <dl>
          <div>
            <dt>Original text</dt>
            <dd>
              <span className={`dot ${cur >= 2 ? "local" : ""}`} />
              {cur >= 2 ? "This tab’s memory only" : "Not loaded yet"}
            </dd>
          </div>
          <div>
            <dt>Placeholder map</dt>
            <dd>
              <span className={`dot ${mapReady ? "local" : ""}`} />
              {mapReady ? "This tab’s memory only" : "Not created yet"}
            </dd>
          </div>
          <div>
            <dt>Sent to the cloud</dt>
            <dd>
              <span className={`dot ${sent ? "sent" : ""}`} />
              {sent && maskedKb ? `Masked text, ${maskedKb} KB` : "Nothing"}
            </dd>
          </div>
        </dl>
      </details>
    </aside>
  );
}
