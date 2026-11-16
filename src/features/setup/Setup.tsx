import { Callout } from "@/components/Callout";

export function Setup({
  blockedNote,
  downloading,
  onStart,
  onContinueStrict,
  onOpenAnalyses,
}: {
  blockedNote: string | null;
  downloading: number | null;
  onStart: () => void;
  onContinueStrict?: () => void;
  /** Open the list of earlier analyses without preparing the model. */
  onOpenAnalyses: () => void;
}) {
  return (
    <>
      <h1>Get the on-device model ready</h1>
      <p className="lead">
        Chrome downloads Gemini Nano once and keeps it.
        <br />
        <strong>Your contract is never uploaded for this step.</strong>
        <br />
        It can take a few minutes.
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
          {onContinueStrict && (
            <button className="btn line" onClick={onContinueStrict}>
              Continue in Strict mode (SCR only)
            </button>
          )}
          <button className="btn text" onClick={onOpenAnalyses}>
            View past analyses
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
