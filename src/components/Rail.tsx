export type Stage = "setup" | "home" | "upload" | "masking" | "review" | "analyzing" | "result";

const CURRENT: Record<Stage, number> = {
  setup: 0,
  home: 0,
  upload: 1,
  masking: 2,
  review: 2,
  analyzing: 3,
  result: 4,
};

interface Props {
  stage: Stage;
}

const Check = () => (
  <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">
    <path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);

export function Rail({ stage }: Props) {
  const cur = CURRENT[stage];
  const steps = ["Set up", "Add a contract", "Review masking", "Analyze", "Results"];

  const item = (i: number) => {
    const state = cur > i ? "done" : cur === i ? "active" : "";
    return (
      <li
        key={i}
        className={`step ${state}`}
        aria-current={state === "active" ? "step" : undefined}
      >
        <span className="node">{state === "done" ? <Check /> : i + 1}</span>
        <span>
          <b>{steps[i]}</b>
        </span>
      </li>
    );
  };

  return (
    <aside className="rail" aria-label="Progress">
      <div className="rail-dots" aria-hidden="true">
        {[0, 1, 2, 3, 4].map((i) => (
          <i key={i} className={i <= cur ? "on" : ""} />
        ))}
      </div>
      <ol className="steps">{steps.map((_, i) => item(i))}</ol>
    </aside>
  );
}
