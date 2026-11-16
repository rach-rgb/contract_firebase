import type { Stage } from "@/components/Rail";

interface Props {
  stage: Stage;
  onHome: () => void;
  onNew: () => void;
}

export function Header({ stage, onHome, onNew }: Props) {
  const onHomeScreen = stage === "home";
  /** Before the model is ready only the list of earlier analyses can be opened. */
  const setup = stage === "setup";
  return (
    <header className="topbar">
      <div className="topbar-in">
        <div className="brand">
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true">
            <rect
              x="3"
              y="2"
              width="20"
              height="22"
              rx="2"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            />
            <rect x="7" y="8" width="12" height="3.5" fill="var(--cloud)" />
            <rect x="7" y="14" width="8" height="2" fill="currentColor" opacity=".5" />
            <rect x="7" y="18" width="10" height="2" fill="currentColor" opacity=".5" />
          </svg>
          Contract Check
        </div>
        <nav aria-label="Main">
          <button aria-current={onHomeScreen ? "page" : undefined} onClick={onHome}>
            Past analyses
          </button>
          {!setup && (
            <button aria-current={onHomeScreen ? undefined : "page"} onClick={onNew}>
              New analysis
            </button>
          )}
        </nav>
      </div>
    </header>
  );
}
