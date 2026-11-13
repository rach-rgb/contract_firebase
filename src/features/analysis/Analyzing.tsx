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
