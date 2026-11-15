import { useMemo, useState } from "react";
import type { HistoryEntry } from "@/core/types";
import { HISTORY_CAP } from "@/core/historyEntry";
import { HistoryRow } from "./HistoryRow";
import { monthLabel } from "./format";

interface Props {
  entries: HistoryEntry[];
  /** Share of the cookie in use, 0 to 1. */
  usage: number;
  onNew: () => void;
  onRemove: (id: string) => void;
  onClear: () => void;
  onDownload: (entry: HistoryEntry) => void;
  onDownloadAll: () => void;
}

export function Home({
  entries,
  usage,
  onNew,
  onRemove,
  onClear,
  onDownload,
  onDownloadAll,
}: Props) {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [detailId, setDetailId] = useState<string | null>(null);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? entries.filter((e) => e.title.toLowerCase().includes(q)) : entries;
  }, [entries, query]);

  const groups = useMemo(() => {
    const out: { month: string; items: HistoryEntry[] }[] = [];
    for (const e of shown) {
      const month = monthLabel(e.date);
      const last = out[out.length - 1];
      if (last?.month === month) last.items.push(e);
      else out.push({ month, items: [e] });
    }
    return out;
  }, [shown]);

  const toggle = (id: string) => {
    setOpenId(openId === id ? null : id);
    setDetailId(null);
  };

  return (
    <>
      <div className="pagehead">
        <div>
          <h1>Analyses</h1>
          <p className="lead">Open an earlier analysis to read its summary again.</p>
        </div>
        <button className="btn" onClick={onNew}>
          New analysis
        </button>
      </div>

      {entries.length === 0 ? (
        <div className="hempty">
          <b>No analyses yet</b>
          <p>Each finished analysis is listed here, newest first.</p>
          <button className="btn line" onClick={onNew}>
            Check a contract
          </button>
        </div>
      ) : (
        <>
          <div className="hfilter">
            <input
              type="search"
              placeholder="Filter by title"
              aria-label="Filter analyses by title"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <span>
              {shown.length} of {entries.length} analyses
            </span>
          </div>
          {groups.length === 0 && <p className="hnone">No analysis matches “{query.trim()}”.</p>}
          {groups.map((g) => (
            <section key={g.month} aria-label={g.month}>
              <h2 className="hmonth">{g.month}</h2>
              <ul className="htable">
                {g.items.map((e) => (
                  <HistoryRow
                    key={e.id}
                    entry={e}
                    open={openId === e.id}
                    detail={detailId === e.id}
                    onToggle={() => toggle(e.id)}
                    onDetail={() => setDetailId(detailId === e.id ? null : e.id)}
                    onDownload={() => onDownload(e)}
                    onRemove={() => {
                      setOpenId(null);
                      onRemove(e.id);
                    }}
                  />
                ))}
              </ul>
            </section>
          ))}
          <div className="hstore">
            <p>
              Kept in a cookie in this browser, last {HISTORY_CAP} analyses at most. It holds only
              titles, dates, risk counts and masked text, so real names never appear in it.
            </p>
            <span
              className="meter"
              role="img"
              aria-label={`${Math.round(usage * 100)} percent of the cookie is used`}
            >
              <i style={{ width: `${usage * 100}%` }} />
            </span>
            <button className="btn line sm" onClick={onDownloadAll}>
              Download all (.zip)
            </button>
            <button className="btn line sm" onClick={onClear}>
              Clear history
            </button>
          </div>
        </>
      )}
    </>
  );
}
