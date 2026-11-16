export function Callout({
  kind,
  title,
  children,
  onClose,
}: {
  kind: "warn" | "err" | "info";
  title: string;
  children?: React.ReactNode;
  /** Shows a Dismiss button that calls this. */
  onClose?: () => void;
}) {
  return (
    <div className={`callout ${kind}`} role={kind === "info" ? undefined : "alert"}>
      <strong>{title}</strong>
      {children}
      {onClose && (
        <button type="button" className="btn text callout-close" onClick={onClose}>
          Dismiss
        </button>
      )}
    </div>
  );
}
