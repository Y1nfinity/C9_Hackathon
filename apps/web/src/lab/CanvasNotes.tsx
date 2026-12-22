import { useEffect, useMemo } from "react";
import { getArrowInfo, stopEventPropagation, type TLShapeId, useEditor, useValue } from "tldraw";
import { continuations } from "@c9/engine";
import { loadTeam, useBundles } from "../data/bundles";
import { useDraftStore } from "../store/draftStore";
import { inkPair, pairEvidence, pairShort, pairText } from "./evidence";
import { showContainer } from "./labActions";
import { needsChampion, triggerText, WHY_IGNORED } from "./lineText";
import { useLeague, useReadings } from "./readings";

// Small labels drawn over the canvas from the store: what each arrow says, and how often two
// champions joined by ink were played together. Nothing here is copied into a shape.

interface Spot {
  id: TLShapeId;
  x: number;
  y: number;
}

export function CanvasNotes() {
  return (
    <div className="canvas-notes">
      <ArrowLabels />
      <InkStats />
    </div>
  );
}

function ArrowLabels() {
  const editor = useEditor();
  const lines = useDraftStore((s) => s.lines);
  const containers = useDraftStore((s) => s.containers);
  const ignored = useMemo(() => new Map(continuations({ containers, lines }).ignored.map((i) => [i.lineId, i.reason])), [containers, lines]);
  const spots = useValue(
    "arrow labels",
    () =>
      editor.getCurrentPageShapes().flatMap((s): (Spot & { lineId: string })[] => {
        if (s.type !== "arrow" || typeof s.meta.lineId !== "string") return [];
        const info = getArrowInfo(editor, s);
        const middle = info && "middle" in info ? info.middle : editor.getShapeGeometry(s).bounds.center;
        const { x, y } = editor.getShapePageTransform(s).applyToPoint(middle);
        return [{ id: s.id, lineId: s.meta.lineId, x, y }];
      }),
    [editor],
  );

  return spots.map(({ id, lineId, x, y }) => {
    const line = lines[lineId];
    if (!line || line.removed) return null;
    const reason = ignored.get(lineId);
    const unfinished = needsChampion(line.trigger);
    const text = reason ? WHY_IGNORED[reason] : triggerText(line.trigger);
    return (
      <button
        key={id}
        type="button"
        className={`canvas-note arrow-label${reason || unfinished ? " arrow-label-warn" : ""}${line.trigger.kind === "always" && !reason ? " arrow-label-quiet" : ""}`}
        style={{ left: x, top: y }}
        title={[unfinished && "Choose a champion", line.note].filter(Boolean).join(". ") || "Edit this arrow"}
        onPointerDown={stopEventPropagation}
        onPointerUp={stopEventPropagation}
        onClick={() => {
          editor.select(id);
          editor.getContainer().focus();
        }}
      >
        {text}
        {line.note && <span className="arrow-note">{line.note}</span>}
      </button>
    );
  });
}

function InkStats() {
  const editor = useEditor();
  const links = useDraftStore((s) => s.inkLinks);
  const tokens = useDraftStore((s) => s.tokens);
  const readings = useReadings();
  const teams = useBundles((s) => s.teams);
  const { league } = useLeague();
  const usIds = [...new Set([...readings.values()].flatMap((r) => r.resolved.teams.us ?? []))].join(" ");
  useEffect(() => {
    for (const id of usIds.split(" ").filter(Boolean)) loadTeam(id);
  }, [usIds]);
  const spots = useValue(
    "ink places",
    () =>
      Object.keys(links).flatMap((id): Spot[] => {
        const shape = editor.getShape(id as TLShapeId);
        const box = shape && !editor.isShapeHidden(shape) && editor.getAncestorPageId(shape) === editor.getCurrentPageId() && editor.getShapePageBounds(shape);
        return box ? [{ id: id as TLShapeId, x: box.midX, y: box.midY }] : [];
      }),
    [editor, links],
  );

  return spots.map(({ id, x, y }) => {
    const link = links[id];
    const pair = link && inkPair(link, tokens, readings);
    const stat = pair && league && pairEvidence(league, pair.a.champion, pair.b.champion);
    if (!pair || !stat || !league) return null;
    const usId = pair.a.containerId ? readings.get(pair.a.containerId)?.resolved.teams.us : undefined;
    const team = usId ? teams[usId] : undefined;
    const ours = team && pairEvidence(team, pair.a.champion, pair.b.champion, team.teamId);
    return (
      <button
        key={id}
        type="button"
        className="canvas-note ink-stat"
        style={{ left: x, top: y }}
        title={[
          `${pair.a.champion} + ${pair.b.champion}. ${pairText(stat)}, ${league.league} patches ${league.window.label}.`,
          team && ours && `${team.name}: ${pairText(ours).toLowerCase()}, patches ${team.window.label}.`,
        ]
          .filter(Boolean)
          .join("\n")}
        onPointerDown={stopEventPropagation}
        onPointerUp={stopEventPropagation}
        onClick={() => {
          if (!pair.a.containerId) return;
          showContainer(editor, pair.a.containerId);
          useDraftStore.getState().setTab("reading");
          editor.getContainer().focus();
        }}
      >
        {pairShort(stat)}
      </button>
    );
  });
}
