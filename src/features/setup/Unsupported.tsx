import { useState } from "react";

export function Unsupported({
  reason,
  onContinueStrict,
}: {
  reason: string;
  onContinueStrict?: () => void;
}) {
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
        {onContinueStrict && (
          <button className="btn" onClick={onContinueStrict}>
            Continue in Strict mode (SCR only)
          </button>
        )}
        <button className={onContinueStrict ? "btn line" : "btn"} onClick={copy}>
          {copied ? "Link copied" : "Copy page link"}
        </button>
      </div>
    </>
  );
}
