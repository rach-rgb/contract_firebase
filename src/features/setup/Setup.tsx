import { Callout } from "@/components/Callout";
import type { PrivacyMode } from "@/core/gatekeeper";
import { MODE_TEXT, modeInSentence } from "@/core/uiText";
import { DeviceStatus } from "./DeviceStatus";
import type { DeviceDiagnosis } from "./env";

const MODES: PrivacyMode[] = ["strict", "standard"];

export function Setup({
  diagnosis,
  blockedNote,
  downloading,
  onStart,
  onContinueStrict,
  onRecheck,
}: {
  /** `null` while the device is being checked. */
  diagnosis: DeviceDiagnosis | null;
  blockedNote: string | null;
  downloading: number | null;
  onStart: () => void;
  onContinueStrict: () => void;
  onRecheck: () => void;
}) {
  const state = diagnosis?.availability;
  return (
    <>
      <h1>Set up private analysis</h1>
      {blockedNote && (
        <Callout kind="warn" title="Setup is not finished">
          {blockedNote}
        </Callout>
      )}
      <DeviceStatus diagnosis={diagnosis} />
      <section className="modes" aria-label="Sharing options">
        <h2>Two ways to share your contract</h2>
        <p>
          On the next screen, you choose one of these under “What can the online AI read?”. If this
          device can't run private analysis, only <b>{MODE_TEXT.strict.name}</b> is available.
        </p>
        <ul>
          {MODES.map((mode) => (
            <li key={mode}>
              <span className="mode-name">{MODE_TEXT[mode].name}</span>
              <span>{MODE_TEXT[mode].detail}</span>
            </li>
          ))}
        </ul>
        <p className="opt-hint">
          With either option, names, numbers and amounts are never sent as written.
        </p>
      </section>
      {downloading !== null ? (
        <div className="dl" role="group" aria-label="Download progress">
          <div className="dl-top">
            <span>{downloading >= 1 ? "Model ready" : "Preparing model"}</span>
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
      ) : (
        diagnosis && (
          <div className="actions">
            {state === "unavailable" ? (
              <>
                <button className="btn" onClick={onContinueStrict}>
                  {`Continue with ${modeInSentence("strict")}`}
                </button>
                <button className="btn line" onClick={onRecheck}>
                  Check again
                </button>
              </>
            ) : (
              <>
                <button className="btn" disabled={!!blockedNote} onClick={onStart}>
                  {state === "available" ? "Continue" : "Download model"}
                </button>
                {state === "downloadable" && (
                  <button className="btn line" onClick={onContinueStrict}>
                    {`Use ${modeInSentence("strict")} for now`}
                  </button>
                )}
              </>
            )}
          </div>
        )
      )}
    </>
  );
}
