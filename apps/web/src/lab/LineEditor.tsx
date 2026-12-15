import type { Party, Trigger } from "@c9/model";
import { useDraftStore } from "../store/draftStore";

export function LineEditor() {
  const lines = useDraftStore((s) => s.lines);
  const boards = useDraftStore((s) => s.boards);
  const selectedLineId = useDraftStore((s) => s.selectedLineId);
  const selectLine = useDraftStore((s) => s.selectLine);
  const updateLine = useDraftStore((s) => s.updateLine);
  const line = selectedLineId ? lines[selectedLineId] : undefined;
  const trigger = line?.trigger;

  const setTriggerKind = (kind: Trigger["kind"]) => {
    if (!line) return;
    const next: Trigger =
      kind === "always"
        ? { kind }
        : kind === "open-at"
          ? trigger?.kind === "open-at"
            ? trigger
            : { kind, champion: "", step: 1 }
          : trigger?.kind === kind
            ? trigger
            : { kind, champion: "" };
    updateLine(line.id, { trigger: next });
  };

  const updateChampion = (champion: string) => {
    if (!line || !trigger || trigger.kind === "always") return;
    updateLine(line.id, { trigger: { ...trigger, champion } });
  };

  const updateParty = (party: Party | "either") => {
    if (!line || !trigger || (trigger.kind !== "banned" && trigger.kind !== "picked")) return;
    updateLine(line.id, { trigger: { ...trigger, by: party === "either" ? undefined : party } });
  };

  const updateOpenAtStep = (step: number) => {
    if (!line || trigger?.kind !== "open-at" || !Number.isInteger(step) || step < 1 || step > 20) return;
    updateLine(line.id, { trigger: { ...trigger, step } });
  };

  return (
    <div className="line-editor">
      <p className="line-hint">Draw an arrow between two draft boards with the canvas arrow tool. Complete arrows become shared Lines.</p>
      {Object.keys(lines).length === 0 ? (
        <p className="line-empty">No connected board lines yet.</p>
      ) : (
        <label className="field">
          <span>Line</span>
          <select value={selectedLineId ?? ""} onChange={(event) => selectLine(event.target.value || null)}>
            <option value="">Choose a line</option>
            {Object.values(lines).map((item) => (
              <option key={item.id} value={item.id}>
                {boards[item.fromBoardId]?.name ?? item.fromBoardId} → {boards[item.toBoardId]?.name ?? item.toBoardId}
              </option>
            ))}
          </select>
        </label>
      )}
      {line && trigger && (
        <>
          <p className="line-endpoints">
            {boards[line.fromBoardId]?.name ?? line.fromBoardId} → {boards[line.toBoardId]?.name ?? line.toBoardId}
          </p>
          <label className="field">
            <span>When</span>
            <select value={trigger.kind} onChange={(event) => setTriggerKind(event.target.value as Trigger["kind"])}>
              <option value="always">Always</option>
              <option value="banned">Champion banned</option>
              <option value="picked">Champion picked</option>
              <option value="open-at">Champion open at step</option>
            </select>
          </label>
          {trigger.kind !== "always" && (
            <label className="field">
              <span>Champion</span>
              <input value={trigger.champion} onChange={(event) => updateChampion(event.target.value)} />
            </label>
          )}
          {(trigger.kind === "banned" || trigger.kind === "picked") && (
            <label className="field">
              <span>Team</span>
              <select value={trigger.by ?? "either"} onChange={(event) => updateParty(event.target.value as Party | "either")}>
                <option value="either">Either team</option>
                <option value="us">Us</option>
                <option value="them">Them</option>
              </select>
            </label>
          )}
          {trigger.kind === "open-at" && (
            <label className="field">
              <span>Open at step (1–20)</span>
              <input
                type="number"
                min={1}
                max={20}
                step={1}
                value={trigger.step}
                onChange={(event) => updateOpenAtStep(Number(event.target.value))}
              />
            </label>
          )}
          <label className="field">
            <span>Coach note</span>
            <textarea value={line.note ?? ""} onChange={(event) => updateLine(line.id, { note: event.target.value || undefined })} />
          </label>
        </>
      )}
    </div>
  );
}