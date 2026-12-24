import { continuations, type Reading, slotLabel } from "@c9/engine";
import type { Branch, PlannedToken, Playbook, SeriesGamePlan, SeriesPlan } from "@c9/model";
import { Background, Controls, type Edge, Handle, type Node, type NodeProps, Position, ReactFlow } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useMemo, useState } from "react";
import type { LeagueBundle } from "../data/bundles";
import { championEvidence } from "../lab/evidence";
import { LineEditor } from "../lab/LineEditor";
import { triggerText } from "../lab/lineText";
import { useNav } from "../nav";
import { useDraftStore } from "../store/draftStore";
import { bucketOf } from "./readouts";
import { Champ, Ev } from "./common";
import { pathTo, type PlaybookView, usePlaybook } from "./playbookData";

// The playbook as a tree, read like an opening book: the root is the position at the start, each
// arrow a variation with its trigger, the main line drawn bold. Edits go to the Lab's own records.

const NODE_W = 250;
const GAP_X = 40;
const GAP_Y = 90;
const NODE_H = 150;

interface PositionData extends Record<string, unknown> {
  branch: Branch;
  reading?: Reading;
  isMain: boolean;
  isRoot: boolean;
  isClosest?: boolean;
  sameAs: string[];
}

type PositionNode = Node<PositionData, "position">;

/** Top-down tree: each leaf gets its own column, parents sit over the middle of their children. */
function layout(branches: readonly Branch[]): Map<string, { x: number; y: number }> {
  const children = new Map<string | null, Branch[]>();
  for (const b of branches) children.set(b.parentId, [...(children.get(b.parentId) ?? []), b]);
  const at = new Map<string, { x: number; y: number }>();
  let column = 0;
  const place = (b: Branch, depth: number): number => {
    const kids = children.get(b.id) ?? [];
    const xs = kids.map((k) => place(k, depth + 1));
    const x = xs.length > 0 ? (Math.min(...xs) + Math.max(...xs)) / 2 : (column++) * (NODE_W + GAP_X);
    at.set(b.id, { x, y: depth * (NODE_H + GAP_Y) });
    return x;
  };
  const root = branches.find((b) => b.parentId === null);
  if (root) place(root, 0);
  return at;
}

function Tokens({ tokens, label }: { tokens: PlannedToken[]; label: string }) {
  if (tokens.length === 0) return null;
  return (
    <div className="pos-tokens">
      <span className="pos-tokens-label">{label}</span>
      {tokens.map((t, i) => (
        <span key={`${t.champion}-${i}`} className={`pos-token pos-${t.as}`} title={`${t.champion}: ${t.as}${t.step ? ` at ${slotLabel(t.step)}` : ""}${t.role ? `, ${t.role}` : ""}`}>
          <Champ name={t.champion} size={24} />
        </span>
      ))}
    </div>
  );
}

function PositionCard({ data, selected }: NodeProps<PositionNode>) {
  const { branch, reading, isMain, isRoot, isClosest, sameAs } = data;
  const ours = branch.response.filter((t) => t.by === "us");
  const theirs = branch.response.filter((t) => t.by === "them");
  const problems = reading?.problems.length ?? 0;
  const fearless = reading?.problems.filter((p) => p.code === "fearless-pick").length ?? 0;
  return (
    <div className={`pos${isMain ? " pos-main" : ""}${selected ? " pos-selected" : ""}${isClosest ? " pos-closest" : ""}${reading?.status === "off" ? " pos-off" : ""}`}>
      {isClosest && <span className="pos-closest-badge">Closest to the live draft</span>}
      {!isRoot && <Handle type="target" position={Position.Top} isConnectable={false} />}
      <div className="pos-head">
        <b>{reading?.container.name ?? "Missing container"}</b>
        {isMain && <span className="pos-badge">main line</span>}
      </div>
      <Tokens tokens={ours} label={isRoot ? "We" : "We add"} />
      <Tokens tokens={theirs} label={isRoot ? "They" : "They add"} />
      {branch.response.length === 0 && <p className="pos-empty">Nothing labelled yet</p>}
      <div className="pos-foot">
        {fearless > 0 && <span className="pos-warn">{fearless} Fearless</span>}
        {problems - fearless > 0 && <span className="pos-warn">{problems - fearless} to check</span>}
        {sameAs.length > 0 && <span className="pos-note">same draft as {sameAs.length} other</span>}
      </div>
      <Handle type="source" position={Position.Bottom} isConnectable={false} />
    </div>
  );
}

const nodeTypes = { position: PositionCard };

type Selection = { kind: "node"; id: string } | { kind: "edge"; lineId: string } | null;

interface Props {
  plan: SeriesPlan;
  game: SeriesGamePlan;
  playbook: Playbook;
  league: LeagueBundle | null;
  onBack: () => void;
  /** Open with this position selected and in view: live mode's "closest prepared position". */
  closest?: string;
}

export function PlaybookEditor({ plan, game, playbook, league, onBack, closest }: Props) {
  const view = usePlaybook(plan, playbook, league);
  const updatePlaybook = useDraftStore((s) => s.updatePlaybook);
  const [selection, setSelection] = useState<Selection>(closest ? { kind: "node", id: closest } : null);
  const main = useMemo(() => new Set(playbook.mainLine), [playbook.mainLine]);

  const { nodes, edges } = useMemo(() => {
    const at = layout(view.branches);
    const nodes: PositionNode[] = view.branches.map((b) => {
      const reading = view.readings.get(b.id);
      return {
        id: b.id,
        type: "position",
        position: at.get(b.id) ?? { x: 0, y: 0 },
        data: { branch: b, isMain: main.has(b.id), isRoot: b.parentId === null, isClosest: b.id === closest, sameAs: view.sameAs.get(b.id) ?? [], ...(reading ? { reading } : {}) },
        selected: selection?.kind === "node" && selection.id === b.id,
        draggable: false,
      };
    });
    const edges: Edge[] = view.branches.flatMap((b) =>
      b.parentId && b.lineId
        ? [
            {
              id: b.lineId,
              source: b.parentId,
              target: b.id,
              label: triggerText(b.trigger),
              className: main.has(b.id) && main.has(b.parentId) ? "edge-main" : "edge-side",
              selected: selection?.kind === "edge" && selection.lineId === b.lineId,
              labelBgPadding: [6, 3] as [number, number],
              labelBgBorderRadius: 4,
            },
          ]
        : [],
    );
    return { nodes, edges };
  }, [view, main, selection, closest]);

  const selectedBranch = selection?.kind === "node" ? view.branches.find((b) => b.id === selection.id) : undefined;

  return (
    <div className="playbook">
      <header className="playbook-head">
        <button type="button" className="panel-button" onClick={onBack}>
          ← Game {game.gameNumber}
        </button>
        <input className="series-name" aria-label="Playbook name" value={playbook.name} onChange={(e) => updatePlaybook(playbook.id, { name: e.target.value })} />
        <span className="panel-hint">
          {view.branches.length} positions. Read with this series' Fearless locks for game {game.gameNumber}.
        </span>
      </header>
      {view.rootMissing ? (
        <p className="panel-warn planner-empty">The opening container was deleted in the Lab. Undo there to bring it back.</p>
      ) : (
        <div className="playbook-body">
          <div className="playbook-tree">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              nodeTypes={nodeTypes}
              fitView
              fitViewOptions={closest ? { padding: 0.6, nodes: [{ id: closest }], maxZoom: 1 } : { padding: 0.2 }}
              nodesConnectable={false}
              nodesDraggable={false}
              onNodeClick={(_, n) => setSelection({ kind: "node", id: n.id })}
              onEdgeClick={(_, e) => setSelection({ kind: "edge", lineId: e.id })}
              onPaneClick={() => setSelection(null)}
              proOptions={{ hideAttribution: false }}
            >
              <Background gap={24} />
              <Controls showInteractive={false} />
            </ReactFlow>
          </div>
          <aside className="playbook-side palette" aria-label="Details">
            {selection?.kind === "edge" ? (
              <EdgeDetails lineId={selection.lineId} />
            ) : selectedBranch ? (
              <NodeDetails
                view={view}
                branch={selectedBranch}
                league={league}
                gameNumber={game.gameNumber}
                isMain={main.has(selectedBranch.id) && playbook.mainLine[playbook.mainLine.length - 1] === selectedBranch.id}
                onMain={() => updatePlaybook(playbook.id, { mainLine: pathTo(view.branches, selectedBranch.id) })}
              />
            ) : (
              <div className="panel-body">
                <h2 className="panel-title">How to read this</h2>
                <p className="panel-hint">
                  Each box is a Lab container: the draft at that point. Each arrow is a variation, taken when its trigger happens. Bold boxes are the main line.
                </p>
                <p className="panel-hint">Click a box to see it in full or make it the main line. Click an arrow to change its trigger: the Lab arrow changes too.</p>
                <p className="panel-hint">To add a variation, draw an arrow from a container in the Lab. It shows up here straight away.</p>
              </div>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

function EdgeDetails({ lineId }: { lineId: string }) {
  const lines = useDraftStore((s) => s.lines);
  const containers = useDraftStore((s) => s.containers);
  const line = lines[lineId];
  if (!line) return <p className="panel-body panel-hint">This arrow was deleted in the Lab.</p>;
  return <LineEditor line={line} ignored={continuations({ containers, lines }).ignored.find((i) => i.lineId === lineId)?.reason} />;
}

function NodeDetails({ view, branch, league, gameNumber, isMain, onMain }: { view: PlaybookView; branch: Branch; league: LeagueBundle | null; gameNumber: number; isMain: boolean; onMain: () => void }) {
  const reading = view.readings.get(branch.id);
  const trigger = branch.trigger.kind === "always" ? undefined : branch.trigger.champion;
  const evidence = league && trigger ? championEvidence(league, trigger) : undefined;
  const bucket = bucketOf(gameNumber);
  const inGame = evidence?.byGame.find((g) => g.bucket === bucket)?.present;
  return (
    <div className="panel-body">
      <h2 className="panel-title">{reading?.container.name ?? "Missing container"}</h2>
      {branch.note && <p className="plain">{branch.note}</p>}
      {branch.parentId && <p className="panel-hint">Taken {triggerText(branch.trigger)}.</p>}
      <div className="panel-actions-inline">
        <button type="button" className="panel-button" aria-pressed={isMain} onClick={onMain}>
          {isMain ? "Main line ends here" : "Make this the main line"}
        </button>
        <button type="button" className="panel-button" onClick={() => useNav.getState().showInLab(branch.id)}>
          Show in Lab
        </button>
      </div>
      <div className="panel-section">
        <p className="list-title">{branch.parentId ? "What this position adds" : "The opening position"}</p>
        {branch.response.length === 0 ? (
          <p className="no-data">Nothing labelled yet. Label icons in the Lab with team and pick or ban.</p>
        ) : (
          <ul className="plain planned">
            {branch.response.map((t) => (
              <li key={`${t.by}-${t.as}-${t.champion}`}>
                <Champ name={t.champion} size={22} /> {t.by === "us" ? "We" : "They"} {t.as === "maybe" ? "might pick" : t.as} {t.champion}
                {t.step ? ` at ${slotLabel(t.step)}` : ""}
                {t.role ? `, ${t.role}` : ""}
              </li>
            ))}
          </ul>
        )}
      </div>
      {reading && reading.problems.length > 0 && (
        <div className="panel-section">
          <p className="list-title">To check</p>
          <ul className="plain">
            {reading.problems.map((p) => (
              <li key={`${p.code}-${p.tokenIds.join(",")}-${p.lineId ?? ""}`} className="panel-warn">
                {p.message}
              </li>
            ))}
          </ul>
        </div>
      )}
      {trigger && (
        <div className="panel-section">
          <p className="list-title">
            {trigger} in {league?.league ?? "the league"}
          </p>
          {evidence ? (
            <table className="stats">
              <tbody>
                <tr>
                  <th>Banned</th>
                  <td>
                    <Ev e={evidence.banned} />
                  </td>
                </tr>
                <tr>
                  <th>Picked</th>
                  <td>
                    <Ev e={evidence.picked} />
                  </td>
                </tr>
                <tr>
                  <th>Picked or banned in game {bucket === "G3+" ? "3+" : gameNumber}</th>
                  <td>
                    <Ev e={inGame} />
                  </td>
                </tr>
              </tbody>
            </table>
          ) : (
            <p className="no-data">Not picked or banned in this league's window.</p>
          )}
        </div>
      )}
    </div>
  );
}
