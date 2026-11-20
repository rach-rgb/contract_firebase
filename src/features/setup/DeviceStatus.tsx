import type { DeviceAvailability, DeviceDiagnosis } from "./env";

const HEADLINE: Record<DeviceAvailability, string> = {
  available: "Private analysis on this device: ready",
  downloadable: "Private analysis on this device: needs a one-time download",
  unavailable: "Private analysis on this device: not available",
};

/** The first thing the user sees: whether this device can run the on-device model, and what to do. */
export function DeviceStatus({ diagnosis }: { diagnosis: DeviceDiagnosis | null }) {
  if (!diagnosis) return <p className="lead">Checking this device…</p>;
  const ok = diagnosis.availability !== "unavailable";
  return (
    <ul className="reqs" aria-label="Device check">
      <li>
        <span className={`mark ${ok ? "ok" : "no"}`} aria-hidden="true" />
        <span>
          <strong>{HEADLINE[diagnosis.availability]}</strong>
          {diagnosis.reason && (
            <>
              <br />
              {diagnosis.reason}
            </>
          )}
        </span>
      </li>
      {diagnosis.fixes.map((fix) => (
        <li key={fix}>
          <span className="mark fix" aria-hidden="true" />
          <span>{fix}</span>
        </li>
      ))}
    </ul>
  );
}
