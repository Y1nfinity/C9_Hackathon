import { useEffect, useMemo, useState } from "react";
import { useDraftStore } from "../store/draftStore";
import { MAX_LINK_CHARS, packSeries, shareFragment } from "./pack";

// Share a series with the rest of the staff: a link that carries the plan in its #fragment (never
// sent to a server), or a file when it's too big for a link. Whoever opens it sees it read-only.

export function ShareDialog({ seriesId, onClose }: { seriesId: string; onClose: () => void }) {
  const state = useDraftStore();
  const pack = useMemo(
    () => packSeries({ seriesPlans: state.seriesPlans, playbooks: state.playbooks, containers: state.containers, tokens: state.tokens, lines: state.lines, scoutNotes: state.scoutNotes }, seriesId),
    [state.seriesPlans, state.playbooks, state.containers, state.tokens, state.lines, state.scoutNotes, seriesId],
  );
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!pack) return;
    let current = true;
    void shareFragment(pack).then((hash) => {
      if (current) setLink(`${location.origin}${location.pathname}${hash}`);
    });
    return () => {
      current = false;
    };
  }, [pack]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!pack) return null;
  const tooLong = link !== null && link.length > MAX_LINK_CHARS;
  const what = `${pack.playbooks.length} ${pack.playbooks.length === 1 ? "playbook" : "playbooks"}, ${pack.containers.length} Lab ${pack.containers.length === 1 ? "container" : "containers"}${pack.scoutNote ? ", your scouting note" : ""}`;

  const download = () => {
    const blob = new Blob([JSON.stringify(pack)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `draftgraph-share-${(pack.series.name || "series").replace(/[^\w-]+/g, "-").toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="dialog-backdrop" onClick={onClose}>
      <div className="dialog" role="dialog" aria-modal="true" aria-labelledby="share-title" onClick={(e) => e.stopPropagation()}>
        <h2 id="share-title" className="card-title">
          Share this series
        </h2>
        <p className="panel-hint">
          Read-only for whoever opens it: they see the series, the playbooks and the advisor, and can copy it into their own workspace if they choose. Nothing is uploaded; the plan travels inside the link or the file.
        </p>
        <p className="share-what">Includes the series, {what}.</p>
        {link === null ? (
          <p className="panel-hint">Packing…</p>
        ) : tooLong ? (
          <p className="panel-warn">This series is too big for a link ({Math.round(link.length / 1000)}k characters). Send the file instead.</p>
        ) : (
          <div className="share-link">
            <input readOnly value={link} aria-label="Share link" onFocus={(e) => e.currentTarget.select()} />
            <button
              type="button"
              className="panel-button panel-button-strong"
              onClick={() => {
                void navigator.clipboard?.writeText(link).then(() => setCopied(true));
              }}
            >
              {copied ? "Copied" : "Copy link"}
            </button>
          </div>
        )}
        <div className="dialog-actions">
          <button type="button" className="panel-button" onClick={download}>
            Download as a file
          </button>
          <span className="dialog-spacer" />
          <button type="button" className="panel-button panel-button-quiet" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
