import { useCallback, useEffect, useState } from "react";
import { diagnoseDevice, type DeviceDiagnosis } from "./env";

/** Debug (localhost only) skips the model download, so the device is treated as downloadable. */
const DEBUG_DIAGNOSIS: DeviceDiagnosis = { availability: "downloadable", reason: "", fixes: [] };

/** Diagnoses the on-device model once on mount; `null` while checking. `recheck` runs it again. */
export function useDeviceCheck(skip: boolean) {
  const [diagnosis, setDiagnosis] = useState<DeviceDiagnosis | null>(null);
  const [runs, setRuns] = useState(0);

  useEffect(() => {
    if (skip) return;
    let current = true;
    void diagnoseDevice().then((d) => {
      if (current) setDiagnosis(d);
    });
    return () => {
      current = false;
    };
  }, [skip, runs]);

  const recheck = useCallback(() => {
    setDiagnosis(null);
    setRuns((n) => n + 1);
  }, []);

  return { diagnosis: skip ? DEBUG_DIAGNOSIS : diagnosis, recheck };
}
