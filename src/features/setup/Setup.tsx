import { Callout } from "@/components/Callout";
import { DeviceStatus } from "./DeviceStatus";
import type { DeviceDiagnosis } from "./env";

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
      <h1>Check this device</h1>
      <p className="lead">
        The on-device model masks your contract without uploading it. It is optional.
        <br />
        <strong>Your contract is never uploaded for this step.</strong>
      </p>
      {blockedNote && (
        <Callout kind="warn" title="Setup is not finished">
          {blockedNote}
        </Callout>
      )}
      <DeviceStatus diagnosis={diagnosis} />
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
            {state !== "unavailable" && (
              <button className="btn" disabled={!!blockedNote} onClick={onStart}>
                {state === "available" ? "Continue" : "Download model"}
              </button>
            )}
            <button
              className={state === "unavailable" ? "btn" : "btn line"}
              onClick={onContinueStrict}
            >
              Continue in Strict mode (SCR only)
            </button>
            {state === "unavailable" && (
              <button className="btn line" onClick={onRecheck}>
                Check again
              </button>
            )}
          </div>
        )
      )}
    </>
  );
}
