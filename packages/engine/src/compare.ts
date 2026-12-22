import type { ChampionId, Token } from "@c9/model";
import { slotLabel } from "./experiment";
import type { Reading } from "./reading";

// Laying 2-4 readings side by side. It marks what differs and never says which is better.

export interface CompareCell {
  text: string;
  /** Not the same in every reading. */
  differs: boolean;
}

export interface CompareRow {
  label: string;
  /** One list per reading, in the order given. */
  cells: CompareCell[][];
}

export function compareReadings(readings: readonly Reading[]): CompareRow[] {
  const row = (label: string, read: (r: Reading) => { key: string; text: string }[]): CompareRow => {
    const columns = readings.map(read);
    const everywhere = (key: string) => columns.every((c) => c.some((item) => item.key === key));
    return { label, cells: columns.map((c) => c.map(({ key, text }) => ({ text, differs: !everywhere(key) }))) };
  };
  const tokens = (from: (r: Reading) => Token[]) => (r: Reading) =>
    from(r).map((t) => {
      const text = t.step === undefined ? t.champion : `${slotLabel(t.step)} ${t.champion}`;
      return { key: text, text };
    });
  const names = (from: (r: Reading) => ChampionId[]) => (r: Reading) => from(r).map((c) => ({ key: c, text: c }));
  const locks = (r: Reading) => {
    const { us, them } = r.resolved.lockedOut;
    return [...new Set([...us, ...them])].map((c) => (us.includes(c) && them.includes(c) ? c : `${c} (${us.includes(c) ? "us" : "them"})`));
  };

  return [
    row("Our picks", tokens((r) => r.us.picks.map((p) => p.token))),
    row("Their picks", tokens((r) => r.them.picks.map((p) => p.token))),
    row("Our bans", tokens((r) => r.us.bans)),
    row("Their bans", tokens((r) => r.them.bans)),
    row("No team yet", tokens((r) => r.noTeam)),
    row("Maybes", tokens((r) => r.maybes)),
    row("We bring", (r) => r.us.tags.map(({ tag }) => ({ key: tag.id, text: tag.opinion ? `${tag.label} (opinion)` : tag.label }))),
    row("We lack", (r) => r.us.missing.map(({ tag }) => ({ key: tag.id, text: tag.label }))),
    row("Already picked", names(locks)),
    row("To check", (r) => r.problems.map((p) => ({ key: p.message, text: p.message }))),
  ].filter((r) => r.cells.some((c) => c.length > 0));
}
