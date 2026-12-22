import type { Line, Party, Trigger } from "@c9/model";
import { DRAFT_ORDER, type IgnoredLine, slotLabel } from "@c9/engine";
import { useDraftStore } from "../store/draftStore";
import { ChampionPicker } from "./ChampionPicker";
import { WHY_IGNORED } from "./lineText";

/** What an arrow between two containers means: the second continues from the first, if this happens. */
export function LineEditor({ line, ignored }: { line: Line; ignored?: IgnoredLine["reason"] }) {
  const boards = useDraftStore((s) => s.boards);
  const containers = useDraftStore((s) => s.containers);
  const updateLine = useDraftStore((s) => s.updateLine);
  const nameOf = (id: string) => containers[id]?.name ?? boards[id]?.name ?? "Untitled";
  const { trigger } = line;
  const set = (next: Trigger) => updateLine(line.id, { trigger: next });

  const setKind = (kind: Trigger["kind"]) => {
    const champion = trigger.kind === "always" ? "" : trigger.champion;
    if (kind === "always") set({ kind });
    else if (kind === "open-at") set({ kind, champion, step: 7 });
    else set({ kind, champion, by: "by" in trigger ? trigger.by : "them" });
  };

  return (
    <div className="panel-body">
      <h2 className="panel-title">
        {nameOf(line.fromId)} → {nameOf(line.toId)}
      </h2>
      {ignored && <p className="panel-warn">This arrow is {WHY_IGNORED[ignored]}.</p>}
      <p className="panel-hint">
        {nameOf(line.toId)} starts with everything in {nameOf(line.fromId)}. Say when you'd go there.
      </p>
      <label className="field">
        <span>When</span>
        <select value={trigger.kind} onChange={(e) => setKind(e.target.value as Trigger["kind"])}>
          <option value="always">Always</option>
          <option value="banned">A champion is banned</option>
          <option value="picked">A champion is picked</option>
          <option value="open-at">A champion is still open</option>
        </select>
      </label>
      {trigger.kind !== "always" && <ChampionPicker key={line.id} label="Champion" value={trigger.champion} onPick={(champion) => set({ ...trigger, champion })} />}
      {(trigger.kind === "banned" || trigger.kind === "picked") && (
        <label className="field">
          <span>By</span>
          <select
            value={trigger.by ?? "either"}
            onChange={(e) => set({ ...trigger, by: e.target.value === "either" ? undefined : (e.target.value as Party) })}
          >
            <option value="them">Them</option>
            <option value="us">Us</option>
            <option value="either">Either team</option>
          </select>
        </label>
      )}
      {trigger.kind === "open-at" && (
        <label className="field">
          <span>When this slot comes up</span>
          <select value={trigger.step} onChange={(e) => set({ ...trigger, step: Number(e.target.value) })}>
            {DRAFT_ORDER.map((s) => (
              <option key={s.step} value={s.step}>
                {slotLabel(s.step)}
              </option>
            ))}
          </select>
        </label>
      )}
      <label className="field">
        <span>Note</span>
        <textarea value={line.note ?? ""} onChange={(e) => updateLine(line.id, { note: e.target.value || undefined })} />
      </label>
    </div>
  );
}
