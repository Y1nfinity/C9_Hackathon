import { branchesOf, seriesLockouts, seriesState } from "@c9/engine";
import type { Branch, Playbook, SeriesGamePlan } from "@c9/model";
import { useMemo, useState } from "react";
import { triggerText } from "../lab/lineText";
import { labEditor, useNav } from "../nav";
import { Advisor } from "../planner/Advisor";
import { Budget } from "../planner/Budget";
import { Champ, teamName, useIndex, useLeagueOf, useTeam } from "../planner/common";
import { Strip } from "../planner/SeriesReview";
import { LegalNote } from "../LegalNote";
import { copyIntoWorkspace } from "./copyIn";
import type { SharePack } from "./pack";

// A shared series, read-only. Nothing here writes to the viewer's store: it reads the pack and
// the public bundles. The one way in is "Copy into my workspace", and only when they press it.

const FEARLESS = { full: "Full Fearless", soft: "Soft Fearless", off: "No Fearless" } as const;
const FORMAT = { bo1: "Best of 1", bo3: "Best of 3", bo5: "Best of 5" } as const;

export function SharedView({ pack }: { pack: SharePack }) {
  const index = useIndex();
  const plan = pack.series;
  const state = seriesState(plan);
  const ours = useTeam(plan.ourTeamId || undefined);
  const theirs = useTeam(plan.opponentTeamId || undefined);
  const league = useLeagueOf(ours ?? theirs);
  const [gameNumber, setGameNumber] = useState(plan.games.find((g) => g.playbookId)?.gameNumber ?? state.nextGame ?? 1);
  const [copyError, setCopyError] = useState<string | null>(null);
  const game = plan.games.find((g) => g.gameNumber === gameNumber) ?? plan.games[0];
  const lab = useMemo(
    () => ({
      tokens: Object.fromEntries(pack.tokens.map((t) => [t.id, t])),
      containers: Object.fromEntries(pack.containers.map((c) => [c.id, c])),
      lines: Object.fromEntries(pack.lines.map((l) => [l.id, l])),
    }),
    [pack],
  );
  const title = plan.name || `${teamName(index, plan.ourTeamId)} vs ${plan.opponentTeamId ? teamName(index, plan.opponentTeamId) : "…"}`;

  const close = () => {
    history.replaceState(null, "", location.pathname + location.search);
    useNav.getState().closeShared();
  };
  const copy = () => {
    const editor = labEditor();
    if (!editor) {
      setCopyError("The Lab isn't ready yet. Try again in a moment.");
      return;
    }
    const id = copyIntoWorkspace(editor, pack);
    if (!id) return;
    close();
    useNav.getState().go("planner");
  };

  return (
    <div className="shared">
      <div className="shared-bar" role="region" aria-label="Shared series">
        <span className="shared-badge">Shared · read-only</span>
        <span className="muted">Shared {new Date(pack.sharedAt).toLocaleString()}. Nothing here changes your own work.</span>
        <span className="dialog-spacer" />
        <button type="button" className="panel-button panel-button-strong" onClick={copy}>
          Copy into my workspace
        </button>
        <button type="button" className="panel-button" onClick={close}>
          Close
        </button>
      </div>
      {copyError && <p className="panel-warn shared-error">{copyError}</p>}
      <div className="series shared-body">
        <header className="series-head">
          <h1 className="shared-title">{title}</h1>
          <div className="series-score" aria-label="Score">
            {state.us}-{state.them}
            <span>{state.over ? (state.winner === "us" ? "won" : "lost") : `game ${state.nextGame} next`}</span>
          </div>
        </header>
        <p className="panel-hint">
          {FORMAT[plan.format]} · {FEARLESS[plan.fearless]}
        </p>
        {pack.scoutNote && (
          <div className="series-scout">
            <span className="list-title">Scouting note on {teamName(index, plan.opponentTeamId)}</span>
            <p className="series-scout-note">{pack.scoutNote}</p>
          </div>
        )}
        <nav className="game-tabs" aria-label="Games" role="tablist">
          {plan.games.map((g) => (
            <button key={g.gameNumber} type="button" role="tab" aria-selected={g.gameNumber === game?.gameNumber} onClick={() => setGameNumber(g.gameNumber)}>
              Game {g.gameNumber}
              {g.outcome && <span className={`outcome outcome-${g.outcome}`}>{g.outcome === "win" ? "W" : "L"}</span>}
              {g.playbookId && <span className="has-playbook" title="Has a playbook" />}
            </button>
          ))}
        </nav>
        {game && <SharedGame pack={pack} game={game} lab={lab} ours={ours} theirs={theirs} league={league} />}
        <LegalNote />
      </div>
    </div>
  );
}

type Lab = Parameters<typeof branchesOf>[0];

function SharedGame({ pack, game, lab, ours, theirs, league }: { pack: SharePack; game: SeriesGamePlan; lab: Lab } & Pick<Parameters<typeof Advisor>[0], "ours" | "theirs" | "league">) {
  const plan = pack.series;
  const playbook = pack.playbooks.find((p) => p.id === game.playbookId);
  const locks = seriesLockouts(plan, game.gameNumber);
  const sides = game.side && game.drafter ? `${game.side === "blue" ? "Blue" : "Red"} side, ${game.drafter === "first" ? "we pick first" : "they pick first"}` : "Side and pick order not chosen yet";
  return (
    <div className="shared-game">
      <p className="panel-hint">{sides}</p>
      {(game.result?.actions.length ?? 0) > 0 && <Strip game={game} />}
      <div className="game-grid">
        <section className="card" aria-labelledby="shared-playbook">
          <h2 id="shared-playbook" className="card-title">
            {playbook ? playbook.name : "No playbook for this game"}
          </h2>
          {playbook ? <PlaybookTree playbook={playbook} lab={lab} /> : <p className="no-data">Nothing prepared for this game in the share.</p>}
          {game.review && (game.review.grade !== undefined || game.review.notes) && (
            <div className="shared-review">
              <span className="list-title">Their review</span>
              {game.review.grade !== undefined && (
                <p>
                  Grade <b className="num">{game.review.grade}/{100 - game.review.grade}</b> their way
                </p>
              )}
              {game.review.notes && <p className="series-scout-note">{game.review.notes}</p>}
            </div>
          )}
        </section>
        <Advisor plan={plan} game={game} ours={ours} theirs={theirs} league={league} readOnly />
      </div>
      <Budget plan={plan} game={game} locks={locks.lockedOut} ours={ours} theirs={theirs} league={league} />
    </div>
  );
}

function PlaybookTree({ playbook, lab }: { playbook: Playbook; lab: Lab }) {
  const branches = useMemo(() => branchesOf(lab, playbook), [lab, playbook]);
  const main = new Set(playbook.mainLine);
  const kids = (id: string | null) => branches.filter((b) => b.parentId === id);
  const name = (b: Branch) => lab.containers[b.id]?.name ?? "Untitled";
  const render = (b: Branch, depth: number) => (
    <li key={b.id}>
      <div className={`shared-pos${main.has(b.id) ? " shared-pos-main" : ""}`} style={{ marginLeft: depth * 20 }}>
        <div className="shared-pos-head">
          <b>{name(b)}</b>
          {main.has(b.id) && <span className="review-main">main line</span>}
          {b.parentId !== null && <span className="muted">{triggerText(b.trigger)}</span>}
        </div>
        {b.response.length > 0 && (
          <div className="shared-pos-tokens">
            {b.response.map((t) => (
              <span key={`${t.by}-${t.champion}-${t.as}`} className={`shared-token shared-token-${t.as ?? "pick"}`} title={`${t.by === "us" ? "Our" : "Their"} ${t.as ?? "pick"}: ${t.champion}`}>
                <Champ name={t.champion} size={24} dim={t.as === "ban"} />
              </span>
            ))}
          </div>
        )}
        {lab.containers[b.id]?.note && <p className="pos-note">{lab.containers[b.id]?.note}</p>}
      </div>
      {kids(b.id).length > 0 && <ul className="plain shared-tree">{kids(b.id).map((c) => render(c, depth + 1))}</ul>}
    </li>
  );
  if (branches.length === 0) return <p className="no-data">This playbook's opening container isn't in the share.</p>;
  return <ul className="plain shared-tree">{kids(null).map((b) => render(b, 0))}</ul>;
}
