export function Callout({
  kind,
  title,
  children,
}: {
  kind: "warn" | "err" | "info";
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <div className={`callout ${kind}`} role={kind === "info" ? undefined : "alert"}>
      <strong>{title}</strong>
      {children}
    </div>
  );
}
