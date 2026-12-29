import { seriesLockouts, seriesState } from "@c9/engine";
import type { FearlessMode, SeriesFormat, SeriesPlan } from "@c9/model";
import { gameSteps, StepBar, type StepId } from "./gameSteps";
import { useEffect, useState } from "react";
import { FirstUseHint } from "../FirstUseHint";
import { useNav } from "../nav";
import { useDraftStore } from "../store/draftStore";
import { Advisor } from "./Advisor";
import { Budget } from "./Budget";
import { teamName, TeamSelect, useIndex, useLeagueOf, useTeam } from "./common";
import { GameEntry } from "./GameEntry";
import { LiveDraft } from "./LiveDraft";
import { PlaybookCard } from "./PlaybookCard";
import { PlaybookEditor } from "./PlaybookEditor";
import { ShareDialog } from "../share/ShareDialog";
import { DraftStrip } from "../brand/DraftStrip";
import { SeriesReview } from "./SeriesReview";

const FEARLESS: Record<FearlessMode, { label: string; rule: string }> = {
  full: { label: "Full", rule: "Full Fearless: a champion picked by either team can't be picked again by anyone this series." },
  soft: { label: "Soft", rule: "Soft Fearless: a team can't pick a champion it picked earlier; the other team still can." },
  off: { label: "Off", rule: "No Fearless: every game drafts from the full pool." },
};

export function SeriesView({ plan }: { plan: SeriesPlan }) {
  const updateSeries = useDraftStore((s) => s.updateSeries);
  const deleteSeries = useDraftStore((s) => s.deleteSeries);
  const playbooks = useDraftStore((s) => s.playbooks);
  const scoutNote = useDraftStore((s) => (plan.opponentTeamId ? s.scoutNotes[plan.opponentTeamId] : undefined));
  const index = useIndex();
  const state = seriesState(plan);
  const target = useNav((s) => s.plannerTarget);
  const [gameNumber, setGameNumber] = useState(target?.seriesId === plan.id ? target.gameNumber : (state.nextGame ?? 1));
  const [editing, setEditing] = useState(target?.seriesId === plan.id && target.openPlaybook);
  const [liveMode, setLiveMode] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [sharing, setSharing] = useState(false);
  const [closest, setClosest] = useState<string | undefined>(undefined);
  /** The open step, pinned per game: a game opens on its first step not done, and stays put while
      the coach works in it (choosing a side doesn't swap the panel away). */
  const [stepChoice, setStepChoiceState] = useState<{ key: string; step: StepId } | null>(null);
  const anyDraft = plan.games.some((g) => (g.result?.actions.length ?? 0) > 0);
  const startLive = useDraftStore((s) => s.startLive);

  // A Promote from the Lab lands on its game.
  useEffect(() => {
    if (target?.seriesId !== plan.id) return;
    setGameNumber(target.gameNumber);
    setStepChoiceState(null);
    setEditing(target.openPlaybook);
    useNav.getState().clearPlannerTarget();
  }, [target, plan.id]);

  const ours = useTeam(plan.ourTeamId || undefined);
  const theirs = useTeam(plan.opponentTeamId || undefined);
  const league = useLeagueOf(ours ?? theirs);
  const game = plan.games.find((g) => g.gameNumber === gameNumber) ?? plan.games[0];
  if (!game) return null;
  const locks = seriesLockouts(plan, game.gameNumber);
  const playbook = game.playbookId ? playbooks[game.playbookId] : undefined;
  const steps = gameSteps(game, playbook?.name);
  const stepKey = `${plan.id}:${game.gameNumber}`;
  // A finished draft opens on its review; otherwise on the first step not done.
  const firstOpen: StepId = steps[2]?.done ? "review" : (steps.find((st) => !st.done)?.id ?? "review");
  if (stepChoice?.key !== stepKey) setStepChoiceState({ key: stepKey, step: firstOpen });
  const step: StepId = stepChoice?.key === stepKey ? stepChoice.step : firstOpen;
  const setStepChoice = (next: StepId) => setStepChoiceState({ key: stepKey, step: next });
  const nextStep = steps[steps.findIndex((st) => st.id === step) + 1];

  if (liveMode && game.side && game.drafter) {
    return (
      <LiveDraft
        plan={plan}
        game={game}
        ours={ours}
        league={league}
        onBack={() => setLiveMode(false)}
        onOpenPlaybook={(positionId) => {
          setLiveMode(false);
          setClosest(positionId);
          setEditing(true);
        }}
      />
    );
  }

  if (editing && playbook) {
    return (
      <PlaybookEditor
        plan={plan}
        game={game}
        playbook={playbook}
        league={league}
        closest={closest}
        onBack={() => {
          setEditing(false);
          setClosest(undefined);
        }}
      />
    );
  }

  return (
    <div className="series">
      {sharing && <ShareDialog seriesId={plan.id} onClose={() => setSharing(false)} />}
      <header className="series-head">
        <input
          className="series-name"
          value={plan.name ?? ""}
          placeholder={`${teamName(index, plan.ourTeamId)} vs ${plan.opponentTeamId ? teamName(index, plan.opponentTeamId) : "…"}`}
          aria-label="Series name"
          onChange={(e) => updateSeries(plan.id, { name: e.target.value })}
        />
        <div className="series-score" aria-label="Score">
          {state.us}-{state.them}
          <span>{state.over ? (state.winner === "us" ? "won" : state.winner === "them" ? "lost" : "done") : `game ${state.nextGame} next`}</span>
        </div>
        <button type="button" className="panel-button" onClick={() => setSharing(true)}>
          Share
        </button>
        <button
          type="button"
          className="link link-danger"
          onClick={() => window.confirm("Delete this series and its game plans? Lab containers stay.") && deleteSeries(plan.id)}
        >
          Delete series
        </button>
      </header>
      {!reviewing && <FirstUseHint id="planner" />}
      <div className="series-setup">
        <TeamSelect label="Our team" value={plan.ourTeamId} onChange={(id) => updateSeries(plan.id, { ourTeamId: id })} />
        <TeamSelect label="Opponent" value={plan.opponentTeamId} onChange={(id) => updateSeries(plan.id, { opponentTeamId: id })} />
        <label className="field">
          <span>Format</span>
          <select value={plan.format} onChange={(e) => updateSeries(plan.id, { format: e.target.value as SeriesFormat })}>
            <option value="bo1">Best of 1</option>
            <option value="bo3">Best of 3</option>
            <option value="bo5">Best of 5</option>
          </select>
        </label>
        <label className="field">
          <span>Fearless</span>
          <select value={plan.fearless} onChange={(e) => updateSeries(plan.id, { fearless: e.target.value as FearlessMode })}>
            {(Object.keys(FEARLESS) as FearlessMode[]).map((m) => (
              <option key={m} value={m}>
                {FEARLESS[m].label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="panel-hint series-rule">{FEARLESS[plan.fearless].rule}</p>
      {plan.opponentTeamId && (
        <div className="series-scout">
          <button type="button" className="panel-button" onClick={() => useNav.getState().scout(plan.opponentTeamId)}>
            Scout {teamName(index, plan.opponentTeamId)}
          </button>
          {scoutNote ? <p className="series-scout-note">{scoutNote}</p> : <span className="panel-hint">No scouting notes yet.</span>}
        </div>
      )}
      <nav className="game-tabs" aria-label="Games" role="tablist">
        {plan.games.map((g) => (
          <button
            key={g.gameNumber}
            type="button"
            role="tab"
            aria-selected={!reviewing && g.gameNumber === game.gameNumber}
            onClick={() => {
              setReviewing(false);
              setGameNumber(g.gameNumber);
            }}
          >
            <span className="game-tab-name">
              Game {g.gameNumber}
              {g.outcome && <span className={`outcome outcome-${g.outcome}`}>{g.outcome === "win" ? "W" : "L"}</span>}
              {g.playbookId && <span className="has-playbook" title="Has a game plan" />}
            </span>
            <DraftStrip
              height={9}
              actions={g.result?.actions ?? []}
              firstSide={g.side && g.drafter ? (g.drafter === "first" ? g.side : g.side === "blue" ? "red" : "blue") : "blue"}
              label=""
            />
          </button>
        ))}
        {anyDraft && (
          <button type="button" role="tab" className="review-tab" aria-selected={reviewing} onClick={() => setReviewing(true)}>
            Series review
          </button>
        )}
      </nav>
      {reviewing && anyDraft ? (
        <SeriesReview plan={plan} />
      ) : (
        <>
          <StepBar gameNumber={game.gameNumber} steps={steps} open={step} onOpen={setStepChoice} />
          <div role="tabpanel" aria-label={steps.find((st) => st.id === step)?.label} className="game-step-panel">
            {step === "side" && <Advisor plan={plan} game={game} ours={ours} theirs={theirs} league={league} />}
            {step === "plan" && (
              <>
                <PlaybookCard plan={plan} game={game} onOpen={() => setEditing(true)} />
                <Budget plan={plan} game={game} locks={locks.lockedOut} ours={ours} theirs={theirs} league={league} />
              </>
            )}
            {step === "live" && (
              <>
                <div className="live-start">
                  <button
                    type="button"
                    className="panel-button panel-button-strong"
                    disabled={!game.side || !game.drafter}
                    onClick={() => {
                      if (playbook && !game.live) startLive(plan.id, game.gameNumber);
                      setLiveMode(true);
                    }}
                  >
                    {game.live ? "Back to live draft" : "Start live draft"}
                  </button>
                  <span className="panel-hint">
                    {!game.side || !game.drafter
                      ? "Choose our side and pick order first (step 1)."
                      : playbook
                        ? `Follows "${playbook.name}", frozen when you start so Lab edits mid-draft change nothing.`
                        : "No game plan for this game yet. Live mode still tracks the draft and Fearless locks."}
                  </span>
                </div>
                <GameEntry plan={plan} game={game} locks={locks} />
              </>
            )}
            {step === "review" && <SeriesReview plan={plan} onlyGame={game.gameNumber} />}
            {nextStep && (
              <div className="step-next">
                <button type="button" className="panel-button" onClick={() => setStepChoice(nextStep.id)}>
                  Next: {nextStep.label}
                </button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

