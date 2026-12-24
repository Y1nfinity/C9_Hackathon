import type { Container, Lockouts, Party, SeriesFormat, SeriesPlan } from "@c9/model";
import { fearlessLockouts } from "./draft";
import { DRAFT_ORDER } from "./draftOrder";
import type { LabData } from "./reading";

// Series rules: how many games, the score, and which champions Fearless has taken by game N.
// The series owns Fearless. A Lab container's own lockedOut is a sketch; the Planner adds the
// series locks on top when it reads a container for a game, and never writes them back.

export const maxGames = (format: SeriesFormat): number => ({ bo1: 1, bo3: 3, bo5: 5 })[format];
export const gamesToWin = (format: SeriesFormat): number => Math.ceil(maxGames(format) / 2);

export interface SeriesLocks {
  lockedOut: Lockouts;
  /** Earlier games with no draft entered: their picks can't be counted. */
  missing: number[];
  /** Earlier games whose draft is only partly entered: what is there is counted. */
  partial: number[];
}

/** Champions each team can't pick in `gameNumber`, from the drafts entered for earlier games. */
export function seriesLockouts(plan: SeriesPlan, gameNumber: number): SeriesLocks {
  const earlier = plan.games.filter((g) => g.gameNumber < gameNumber).sort((a, b) => a.gameNumber - b.gameNumber);
  const missing: number[] = [];
  const partial: number[] = [];
  for (const g of earlier) {
    if (!g.result || g.result.actions.length === 0) missing.push(g.gameNumber);
    else if (g.result.actions.length < DRAFT_ORDER.length) partial.push(g.gameNumber);
  }
  const boards = earlier.flatMap((g) => (g.result ? [g.result] : []));
  return { lockedOut: fearlessLockouts(boards, plan.fearless), missing, partial };
}

export interface SeriesState {
  us: number;
  them: number;
  /** The first game without a result, or null once the series is decided. */
  nextGame: number | null;
  over: boolean;
  winner?: Party;
}

export function seriesState(plan: SeriesPlan): SeriesState {
  const games = [...plan.games].sort((a, b) => a.gameNumber - b.gameNumber);
  const us = games.filter((g) => g.outcome === "win").length;
  const them = games.filter((g) => g.outcome === "loss").length;
  const need = gamesToWin(plan.format);
  const winner: Party | undefined = us >= need ? "us" : them >= need ? "them" : undefined;
  if (winner) return { us, them, nextGame: null, over: true, winner };
  const max = maxGames(plan.format);
  let next = 1;
  while (next <= max && games.some((g) => g.gameNumber === next && g.outcome)) next += 1;
  return next > max ? { us, them, nextGame: null, over: true } : { us, them, nextGame: next, over: false };
}

const union = (a: readonly string[], b: readonly string[]) => [...new Set([...a, ...b])];

/**
 * The Lab as it reads in game `gameNumber`: every container also carries the series locks.
 * Pure; returns the input unchanged when there is nothing to add.
 */
export function withSeriesLocks<T extends Pick<LabData, "containers">>(data: T, plan: SeriesPlan, gameNumber: number): T {
  const { lockedOut } = seriesLockouts(plan, gameNumber);
  if (lockedOut.us.length === 0 && lockedOut.them.length === 0) return data;
  const containers: Record<string, Container> = {};
  for (const [id, c] of Object.entries(data.containers)) {
    containers[id] = { ...c, lockedOut: { us: union(c.lockedOut.us, lockedOut.us), them: union(c.lockedOut.them, lockedOut.them) } };
  }
  return { ...data, containers };
}
