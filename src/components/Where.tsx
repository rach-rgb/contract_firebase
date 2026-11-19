import { WHERE } from "@/core/uiText";

export type WhereKind = keyof typeof WHERE;

const ICON_SIZE = 16;

/** Laptop for "on this device", cloud for "in the cloud". Paths use the current text colour. */
const PATHS: Record<WhereKind, string> = {
  device: "M4 6h16v10H4zM2 19h20",
  cloud: "M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17 8.5 4.75 4.75 0 0 1 17 18z",
};

export function WhereIcon({ kind }: { kind: WhereKind }) {
  return (
    <svg
      width={ICON_SIZE}
      height={ICON_SIZE}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[kind]} />
    </svg>
  );
}

/** Icon and label together, so the place is never shown by colour alone. */
export function Where({ kind }: { kind: WhereKind }) {
  return (
    <span className={`where ${kind}`}>
      <WhereIcon kind={kind} />
      {WHERE[kind].label}
    </span>
  );
}
