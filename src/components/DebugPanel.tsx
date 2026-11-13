import { useState, useSyncExternalStore } from "react";
import {
  clearTraces,
  getDebugSnapshot,
  isLocalDebug,
  setFlags,
  subscribeDebug,
  type CallLabel,
  type CallTrace,
  type MockMode,
} from "../lib/debug";

const LABELS: CallLabel[] = ["mask", "cloud", "fallback"];

function TraceRow({ t }: { t: CallTrace }) {
  const [open, setOpen] = useState(false);
  const [reveal, setReveal] = useState(false);
  const u = t.usage;
  const tok = u
    ? `${u.prompt ?? "?"} in / ${u.output ?? "?"} out${u.estimated ? " (est.)" : ""}`
    : "-";
  const hidden = t.sensitive && !reveal;
  return (
    <>
      <tr onClick={() => setOpen(!open)} className="dbg-row">
        <td>{t.id}</td>
        <td>
          {t.label}
          {t.skipped && <span className="dbg-badge">{t.skipped === "mock" ? "MOCK" : "FAIL"}</span>}
        </td>
        <td>{t.modelVersion ? `${t.model} (${t.modelVersion})` : t.model}</td>
        <td>{t.latencyMs} ms</td>
        <td>{tok}</td>
        <td>{t.error ? `error: ${t.error}` : (t.inferenceSource ?? "ok")}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={6}>
            <div>prompt: {t.promptChars} chars (not stored)</div>
            {hidden ? (
              <button className="btn" onClick={() => setReveal(true)}>
                Reveal raw output (may contain original contract text)
              </button>
            ) : (
              <pre>{t.rawResponse ?? t.rawText ?? "(none)"}</pre>
            )}
          </td>
        </tr>
      )}
    </>
  );
}

/** Developer diagnostics. Renders only on localhost. */
export function DebugPanel() {
  const snap = useSyncExternalStore(subscribeDebug, getDebugSnapshot);
  if (!isLocalDebug) return null;
  const { traces, downloads, flags } = snap;
  const total = traces.reduce((n, t) => n + t.latencyMs, 0);
  const anyMock = LABELS.some((l) => flags.mock[l] !== "off");

  return (
    <details className="debug-panel">
      <summary>
        Debug {anyMock && <span className="dbg-badge">MOCK</span>} ({traces.length} calls, {total}{" "}
        ms)
      </summary>
      <div className="dbg-body">
        <fieldset>
          <legend>Skip / mock model calls (default: off)</legend>
          {LABELS.map((l) => (
            <label key={l}>
              {l}{" "}
              <select
                value={flags.mock[l]}
                onChange={(e) =>
                  setFlags({ mock: { ...flags.mock, [l]: e.target.value as MockMode } })
                }
              >
                <option value="off">real</option>
                <option value="mock">mock result</option>
                <option value="fail">simulate failure</option>
              </select>
            </label>
          ))}
          <label>
            <input
              type="checkbox"
              checked={flags.skipSetup}
              onChange={(e) => setFlags({ skipSetup: e.target.checked })}
            />{" "}
            skip device checks and model download
          </label>
        </fieldset>

        <h4>On-device model download</h4>
        {downloads.length === 0 ? (
          <p>No downloads recorded.</p>
        ) : (
          downloads.map((d, i) => {
            const last = d.samples[d.samples.length - 1];
            return (
              <p key={i}>
                {d.name}: availability {d.availabilityBefore ?? "?"}, progress{" "}
                {Math.round((last?.p ?? 0) * 100)}% (
                {d.endedAt ? `${Math.round(d.endedAt - d.startedAt)} ms total` : "in progress"},{" "}
                {d.samples.length} samples){d.error ? `, error: ${d.error}` : ""}
              </p>
            );
          })
        )}

        <h4>
          Model calls <button onClick={clearTraces}>Clear</button>
        </h4>
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>step</th>
              <th>model</th>
              <th>latency</th>
              <th>tokens</th>
              <th>result</th>
            </tr>
          </thead>
          <tbody>
            {traces.map((t) => (
              <TraceRow key={t.id} t={t} />
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
