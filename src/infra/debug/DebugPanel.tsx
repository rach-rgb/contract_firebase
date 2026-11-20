import { useState, useSyncExternalStore } from "react";
import {
  clearTraces,
  getDebugSnapshot,
  isLocalDebug,
  runLatencyProbe,
  setFlags,
  subscribeDebug,
  type CallTrace,
  type MockMode,
  type ProbeResult,
} from "@/infra/debug";
import type { CallLabel } from "@/infra/modelCalls";

const LABELS: CallLabel[] = ["mask", "classify", "ask_device", "agent"];

/** Pretty-print JSON (or a JSON string); fall back to the raw text. */
function pretty(v: unknown): string {
  try {
    return JSON.stringify(typeof v === "string" ? JSON.parse(v) : v, null, 2);
  } catch {
    return String(v);
  }
}

function Section({
  title,
  kind,
  children,
}: {
  title: string;
  kind?: "prompt" | "response";
  children: React.ReactNode;
}) {
  return (
    <section className={`dbg-section ${kind ?? ""}`}>
      <h5>{title}</h5>
      {children}
    </section>
  );
}

function Pre({ label, text }: { label?: string; text: string }) {
  return (
    <>
      {label && <div className="dbg-label">{label}</div>}
      <pre>{text}</pre>
    </>
  );
}

function TraceRow({ t }: { t: CallTrace }) {
  const [open, setOpen] = useState(false);
  const [reveal, setReveal] = useState(false);
  const u = t.usage;
  const tok = u
    ? `${u.prompt ?? "?"} in / ${u.output ?? "?"} out${u.thoughts ? ` / ${u.thoughts} thoughts` : ""}${u.estimated ? " (est.)" : t.skipped === "mock" ? " (mock)" : ""}`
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
        <td>
          {t.latencyMs} ms
          {t.firstChunkMs !== undefined ? ` (TTFT ${t.firstChunkMs} ms)` : ""}
        </td>
        <td>{tok}</td>
        <td>
          {t.error
            ? `error: ${t.error}`
            : `${t.inferenceSource ?? "ok"}${t.finishReason ? ` (${t.finishReason})` : ""}`}
        </td>
      </tr>
      {open && (
        <tr>
          <td colSpan={6}>
            <Section title="Params">
              {t.configured && <Pre label="configured (app)" text={pretty(t.configured)} />}
              {t.deviceParams && (
                <Pre
                  label="on-device model (LanguageModel.params())"
                  text={pretty(t.deviceParams)}
                />
              )}
              {!t.configured && !t.deviceParams && <em>(none)</em>}
            </Section>
            {hidden ? (
              <button className="btn" onClick={() => setReveal(true)}>
                Reveal prompt and response (may contain original contract text)
              </button>
            ) : (
              <>
                <Section title={`User prompt (sent, ${t.promptChars} chars)`} kind="prompt">
                  <Pre text={t.prompt} />
                </Section>
                <Section title="Response" kind="response">
                  {t.error && <p className="dbg-err">No response: the call failed. {t.error}</p>}
                  {t.rawText !== undefined && <Pre label="output text" text={pretty(t.rawText)} />}
                  {t.rawResponse && <Pre label="full response" text={pretty(t.rawResponse)} />}
                  {!t.error && t.rawText === undefined && <em>(none)</em>}
                </Section>
              </>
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
  const [probeRunning, setProbeRunning] = useState(false);
  const [probeResults, setProbeResults] = useState<ProbeResult[]>([]);
  if (!isLocalDebug) return null;
  const { traces, downloads, flags } = snap;
  const total = traces.reduce((n, t) => n + t.latencyMs, 0);
  const anyMock = LABELS.some((l) => flags.mock[l] !== "off");

  async function handleRunProbe() {
    if (probeRunning) return;
    setProbeRunning(true);
    setProbeResults([]);
    try {
      await runLatencyProbe(setProbeResults);
    } finally {
      setProbeRunning(false);
    }
  }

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
          <label>
            <input
              type="checkbox"
              checked={flags.simulateDeviceReady}
              disabled={!flags.skipSetup}
              onChange={(e) => {
                const checked = e.target.checked;
                setFlags({
                  simulateDeviceReady: checked,
                  ...(checked
                    ? {
                        mock: {
                          ...flags.mock,
                          mask: flags.mock.mask === "off" ? "mock" : flags.mock.mask,
                          classify: flags.mock.classify === "off" ? "mock" : flags.mock.classify,
                          ask_device:
                            flags.mock.ask_device === "off" ? "mock" : flags.mock.ask_device,
                        },
                      }
                    : {}),
                });
              }}
            />{" "}
            simulate on-device ready (sets mask, classify, ask_device to mock)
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
          Latency probe (P1–P4, 120s streaming){" "}
          <button onClick={handleRunProbe} disabled={probeRunning}>
            {probeRunning ? "Running probe..." : "Run probe (4 requests)"}
          </button>
        </h4>
        {probeResults.length > 0 && (
          <table>
            <thead>
              <tr>
                <th>id</th>
                <th>model</th>
                <th>TTFT</th>
                <th>total</th>
                <th>finishReason</th>
                <th>tokens</th>
                <th>parse / risks</th>
                <th>chars / tail</th>
              </tr>
            </thead>
            <tbody>
              {probeResults.map((p) => (
                <tr key={p.id}>
                  <td>{p.id}</td>
                  <td>{p.model}</td>
                  <td>{p.firstChunkMs !== undefined ? `${p.firstChunkMs} ms` : "-"}</td>
                  <td>{p.latencyMs !== undefined ? `${p.latencyMs} ms` : p.status}</td>
                  <td>{p.error ? `error: ${p.error}` : (p.finishReason ?? "-")}</td>
                  <td>
                    {p.outputTokens !== undefined || p.thoughtsTokens !== undefined
                      ? `${p.outputTokens ?? "?"} out / ${p.thoughtsTokens ?? 0} thoughts`
                      : "-"}
                  </td>
                  <td>
                    {p.parseOk === undefined
                      ? "-"
                      : p.parseOk
                        ? `OK · ${p.riskCount ?? 0} risks (${p.invalidIdCount ?? 0} bad ID)`
                        : "JSON err"}
                  </td>
                  <td>
                    {p.outputChars} chars{p.tail ? ` · ${JSON.stringify(p.tail)}` : ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
