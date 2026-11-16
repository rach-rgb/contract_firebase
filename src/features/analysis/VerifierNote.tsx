import type { Analysis } from "@/core/types";

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One line saying what the on-device verifier changed in the cloud review; hidden when nothing. */
export function VerifierNote({ check }: { check: Analysis["verifier"] }) {
  if (!check || (check.rejected === 0 && check.restored === 0)) return null;
  const parts = [
    check.rejected > 0 &&
      `rejected ${plural(check.rejected, "cloud claim", "cloud claims")} it could not confirm`,
    check.restored > 0 &&
      `restored ${plural(check.restored, "on-device finding", "on-device findings")} the cloud left out`,
  ].filter(Boolean);
  return <p className="verifier-note">On-device verifier {parts.join(" and ")}.</p>;
}
